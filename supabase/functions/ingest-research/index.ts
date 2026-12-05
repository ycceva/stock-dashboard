// 네이버 증권 리포트를 research_reports 테이블에 쌓는 함수(사용자 12/5: 리포트 누적, 3개월 정기 점검 때 정리).
//  - 여섯 증권사만: 신한투자증권, KB증권, 삼성증권, 메리츠증권, 대신증권, 미래에셋증권. 종목 리포트와 산업 리포트.
//  - 부르는 곳: 자료 수집 예약(collect-morning, collect-evening)의 call_run_all()이 call_ingest_research()로 함께 부른다
//    (x-cron-key = 금고 run_all_cron_key). 또는 로그인한 사용자.
//  - body {from, to}(YYYY-MM-DD)로 기간을 줄 수 있다. 없으면 한국 날짜로 최근 5일(빠진 날을 다시 채움. 월요일 아침에도 금요일 저녁 리포트를 받게).
//  - 목표가가 있는 종목 리포트는 상세에서 직전 목표가(prev)와 쓴 날 주가(px)를 받는다. 이미 받은 것은 다시 받지 않는다.
//  - 산업 리포트 indepth는 제목으로만 거른 1차 값이다. 짧은 이슈 노트까지는 못 거른다(주간의견 예약이 읽고 판단).
import { createClient } from "npm:@supabase/supabase-js@2";

const BASE = "https://stock.naver.com/api/stockSecurity/researches/v2";
const SIX = new Set(["신한투자증권", "KB증권", "삼성증권", "메리츠증권", "대신증권", "미래에셋증권"]);
const SKIP = ["Weekly", "weekly", "WEEKLY", "Daily", "daily", "데일리", "주간", "판매 실적", "판매실적", "코멘트", "Comment", "후기"];
const H = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Referer": "https://stock.naver.com/research/company",
};
const OP: Record<string, string> = { buy: "Buy", "매수": "Buy", "strong buy": "Buy", outperform: "Buy", overweight: "Buy", "trading buy": "Buy",
  hold: "Hold", "중립": "Hold", neutral: "Hold", marketperform: "Hold", "market perform": "Hold", "보유": "Hold",
  sell: "Sell", "매도": "Sell", underperform: "Sell", reduce: "Sell", "비중축소": "Sell", "없음": "", nr: "", "not rated": "" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const num = (v: unknown) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) && n !== 0 ? n : null; };
const op = (t: unknown) => { const s = String(t ?? "").trim(); return OP[s.toLowerCase()] ?? s; };
const clean = (h: unknown) => {
  const t = String(h ?? "").replace(/<br\s*\/?>|<\/p>/gi, " ").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ").trim();
  return t.length > 1500 ? t.slice(0, 1500) + "…" : t;
};

async function get(url: string) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: H }).catch(() => null);
    if (r && r.ok) return await r.json();
    await sleep(1000 * (i + 1));
  }
  throw new Error("네이버 응답 실패: " + url);
}
async function list(kind: "company" | "industry", day: string) {
  const rows: any[] = [];
  for (let index = 0; index < 20; index++) {
    const p = await get(`${BASE}/${kind}?index=${index}&size=50&startDate=${day}&endDate=${day}`);
    rows.push(...(p.items ?? []));
    await sleep(300);
    if (!p.hasNext) break;
  }
  return rows;
}
function days(from: string, to: string) {
  const out: string[] = [];
  for (let d = new Date(from + "T00:00:00Z"); d <= new Date(to + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) {
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

async function allowed(req: Request, admin: any) {
  const k = req.headers.get("x-cron-key");
  if (k) { const { data } = await admin.rpc("check_run_all_key", { k }); return data === true; }
  const auth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await auth.auth.getUser();
  return !!user;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    if (!(await allowed(req, admin))) return json({ error: "로그인이 필요합니다" }, 401);
    const body = await req.json().catch(() => ({}));
    const kst = new Date(Date.now() + 9 * 3600_000);
    const to = body?.to ?? kst.toISOString().slice(0, 10);
    const from = body?.from ?? new Date(kst.getTime() - 4 * 86400_000).toISOString().slice(0, 10);
    const counts: Record<string, { company: number; industry: number }> = {};
    for (const day of days(from, to)) {
      const comp = (await list("company", day)).filter((x) => SIX.has(x.brokerName));
      const ind = (await list("industry", day)).filter((x) => SIX.has(x.brokerName));
      // 이미 상세(prev, px)를 받은 종목 리포트는 다시 받지 않는다
      const nids = comp.map((x) => String(x.nid));
      const { data: have } = nids.length ? await admin.from("research_reports").select("nid, px").eq("kind", "company").in("nid", nids) : { data: [] };
      const done = new Set((have ?? []).filter((r: any) => r.px != null).map((r: any) => r.nid));
      const rows: any[] = [];
      for (const x of comp) {
        const r: any = { kind: "company", nid: String(x.nid), d: x.writeDate, broker: x.brokerName, analyst: x.analystName ?? null,
          code: x.itemCode ?? null, name: x.itemName ?? null, title: String(x.title ?? "").trim(), op: op(x.opinionText),
          goal: num(x.goalPrice), sum: clean(x.content), reads: num(x.readCount), updated_at: new Date().toISOString() };
        if (!done.has(r.nid)) {
          try {
            const d = await get(`${BASE}/company/${r.nid}`);
            r.prev = num(d.prevGoalPrice); r.px = num(d.priceAtWriteDate); r.analyst = r.analyst ?? d.analystName ?? null;
            if (!r.goal) r.goal = num(d.goalPrice);
            if (!r.op) r.op = op(d.opinionText);
          } catch (_) { /* 상세 실패는 다음 실행 때 다시 */ }
          await sleep(300);
        }
        rows.push(r);
      }
      for (const x of ind) {
        const title = String(x.title ?? "").trim();
        rows.push({ kind: "industry", nid: String(x.nid), d: x.writeDate, broker: x.brokerName, analyst: x.analystName ?? null,
          ind: x.industryKoreanName ?? null, title, sum: clean(x.content), reads: num(x.readCount),
          indepth: !SKIP.some((w) => title.includes(w)), updated_at: new Date().toISOString() });
      }
      if (rows.length) {
        const { error } = await admin.from("research_reports").upsert(rows, { onConflict: "kind,nid" });
        if (error) throw new Error("저장 실패: " + error.message);
      }
      counts[day] = { company: comp.length, industry: ind.length };
    }
    return json({ ok: true, from, to, counts });
  } catch (e) {
    console.error("ingest-research 실패:", String((e as Error).message ?? e));
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
