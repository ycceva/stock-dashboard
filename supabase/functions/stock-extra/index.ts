// 4 종목과 섹터의 재료 중 저장소 수집에 없는 둘을 받아 public.stock_extra에 둔다(2026-12-06).
//  - 미국 종목 주봉: Yahoo 차트 주소(비공식, 2년 주봉 종가와 거래량). 막히면 Stooq 주봉 CSV.
//    거래량 배수 r = 그 주 거래량 / 직전 20주 평균(국내 data/weekly.json의 r과 같은 뜻, 골든크로스 거래량 조건용).
//  - 미국 관심종목 공시: SEC 회사별 목록에서 주가를 바꿀 것만(sec.js, 12/26). 못 받으면 지난번 것을 그대로 둔다.
//  - 국내 종목 주봉: data/weekly.json(시총 1000억 이상)에 없는 종목만 네이버에서 받아 wk에 둔다(wk.js, 12/28). 있는 종목은 화면이 weekly.json을 쓴다.
//  - 국내 종목 리포트 목표가: 여섯 증권사의 1년 안 가장 최근 리포트에서 목표가가 있는 첫 건(사용자 12/5: 목표가는 리포트에 있는 것만).
//    목록 m.stock.naver.com/api/research/stock/<코드>, 목표가는 상세 stock.naver.com/api/stockSecurity/researches/v2/company/<nid>.
//  - 대상: study_notes 'follow'의 stocks(관심종목)와 reps(섹터 대표 종목).
//    body {only:[{mk,c}]}면 그 종목만(화면에서 별을 새로 눌렀을 때).
//  - 부르는 곳: 자료 수집 예약(collect-morning, collect-evening)의 call_run_all()이 call_stock_extra()로(x-cron-key), 또는 로그인한 사용자.
import { createClient } from "npm:@supabase/supabase-js@2";
import { CIK, pick, url as secUrl } from "./sec.js";
import { parse as wkParse, url as wkUrl, WEEKLY } from "./wk.js";

const SIX = new Set(["신한투자증권", "KB증권", "삼성증권", "메리츠증권", "대신증권", "미래에셋증권"]);
const NH = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Referer": "https://stock.naver.com/research/company",
};
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const num = (v: unknown) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) && n !== 0 ? n : null; };
const ymd = (t: number) => new Date(t * 1000).toISOString().slice(0, 10).replace(/-/g, "");
const brk = (b: string) => b.replace("투자증권", "").replace("증권", "");

// 거래량 배수: 직전 20주 평균 대비(앞 20주는 null)
function ratios(v: (number | null)[]) {
  return v.map((x, i) => {
    if (i < 20 || !x) return null;
    const pv = v.slice(i - 20, i).filter((y): y is number => !!y);
    return pv.length ? Math.round((x / (pv.reduce((a, b) => a + b, 0) / pv.length)) * 100) / 100 : null;
  });
}
// 진행 중인 주: 마지막 주의 금요일 미국 장 마감(한국 토요일 06시 무렵) 전이면 true
function partialOf(lastYmd: string) {
  const d = new Date(`${lastYmd.slice(0, 4)}-${lastYmd.slice(4, 6)}-${lastYmd.slice(6, 8)}T00:00:00Z`);
  const mon = new Date(d); mon.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Date.now() < mon.getTime() + (4 * 24 + 22) * 3600_000;  // 금요일 22시 UTC
}

async function yahoo(t: string) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t)}?range=2y&interval=1wk`, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error("yahoo " + r.status);
  const d = (await r.json())?.chart?.result?.[0];
  if (!d?.timestamp) throw new Error("yahoo 빈 응답");
  const q = d.indicators.quote[0];
  let rows = d.timestamp.map((s: number, i: number) => [ymd(s), q.close[i], q.volume[i]]).filter((x: any[]) => x[1] != null);
  // 진행 중인 주는 마지막 날이 한 칸 더 붙는다(같은 주 두 칸). 뒤 칸 값으로 앞 칸을 덮고 하나로
  if (rows.length > 1) {
    const a = rows.at(-2), b = rows.at(-1);
    const gap = (Date.parse(`${b[0].slice(0, 4)}-${b[0].slice(4, 6)}-${b[0].slice(6, 8)}`) - Date.parse(`${a[0].slice(0, 4)}-${a[0].slice(4, 6)}-${a[0].slice(6, 8)}`)) / 86400_000;
    if (gap < 7) rows = [...rows.slice(0, -2), [a[0], b[1], (a[2] ?? 0) + (b[2] ?? 0)]];
  }
  return { src: "yahoo", name: d.meta?.shortName ?? t, rows };
}
async function stooq(t: string) {
  const r = await fetch(`https://stooq.com/q/d/l/?s=${t.toLowerCase()}.us&i=w`, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error("stooq " + r.status);
  const lines = (await r.text()).trim().split("\n").slice(1).map((l) => l.split(","));
  if (!lines.length || lines[0].length < 6) throw new Error("stooq 빈 응답");
  const rows = lines.slice(-104).map((c) => [c[0].replace(/-/g, ""), num(c[4]), num(c[5])]).filter((x) => x[1] != null);
  return { src: "stooq", name: t, rows };
}
async function usWeekly(t: string) {
  let w;
  try { w = await yahoo(t); } catch (e) { w = await stooq(t).catch(() => { throw e; }); }
  const dates = w.rows.map((x: any[]) => x[0]), p = w.rows.map((x: any[]) => Math.round(x[1] * 100) / 100), v = w.rows.map((x: any[]) => x[2] ?? null);
  return { src: w.src, name: w.name, dates, p, r: ratios(v), partial: partialOf(dates.at(-1)) };
}

// 공시: { at 받은 때, list }. 회사 번호를 모르는 종목은 { no: true }(화면에 "공시 연결 전")
async function filings(t: string) {
  if (!(t in CIK)) return { no: true };
  const r = await fetch(secUrl(t), { headers: { "User-Agent": "filing-reader/1.0", "Accept": "application/json" } });
  if (!r.ok) throw new Error("SEC " + r.status);
  return { at: new Date().toISOString(), list: pick(await r.json(), new Date().toISOString().slice(0, 10)) };
}

async function nget(url: string) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: NH }).catch(() => null);
    if (r && r.ok) return await r.json();
    await sleep(800 * (i + 1));
  }
  throw new Error("네이버 응답 실패");
}
// 여섯 증권사 1년 안 리포트 중 가장 최근, 목표가가 있으면 그 첫 건(앞 6건 안). 지난번과 같은 리포트면 상세를 다시 받지 않는다
async function target(code: string, prev: any) {
  const cut = new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10);
  const list = ((await nget(`https://m.stock.naver.com/api/research/stock/${code}?pageSize=40`)) ?? [])
    .filter((x: any) => SIX.has(x.brokerName) && String(x.writeDate) >= cut);
  if (!list.length) return null;
  if (prev && prev.top === String(list[0].researchId)) return prev;
  let got: any = null;
  for (const x of list.slice(0, 6)) {
    const d = await nget(`https://stock.naver.com/api/stockSecurity/researches/v2/company/${x.researchId}`);
    await sleep(300);
    const g = num(d?.goalPrice);
    const cur = { nid: String(x.researchId), broker: brk(x.brokerName), d: x.writeDate, title: String(x.title ?? "").trim(), goal: g, op: String(d?.opinionText ?? "").trim() };
    if (!got) got = cur;
    if (g) { got = cur; break; }
  }
  return { ...got, top: String(list[0].researchId) };
}

// weekly.json에 있는 종목 코드. 못 받으면 null(주봉은 지난번 것을 그대로 둔다)
async function weeklyCodes(): Promise<Set<string> | null> {
  const r = await fetch(WEEKLY).catch(() => null);
  const d = r?.ok ? await r.json().catch(() => null) : null;
  return d?.stocks?.length ? new Set(d.stocks.map((x: any) => x.c)) : null;
}
async function krWeekly(c: string) {
  const r = await fetch(wkUrl(c), { headers: NH });
  if (!r.ok) throw new Error("네이버 주봉 " + r.status);
  const w = wkParse(new TextDecoder("euc-kr").decode(await r.arrayBuffer()));
  if (!w) throw new Error("네이버 주봉 빈 응답");
  return w;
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
    let want: { mk: string; c: string }[] = Array.isArray(body?.only) ? body.only : [];
    if (!want.length) {
      const { data } = await admin.from("study_notes").select("content").eq("id", "follow").maybeSingle();
      const F = JSON.parse(data?.content || "{}");
      want = [...(F.stocks ?? []), ...Object.values(F.reps ?? {}).flat().map((x: any) => ({ mk: x[0], c: x[1] }))];
    }
    const keys = [...new Set(want.filter((x) => x && (x.mk === "US" || x.mk === "KR") && /^[A-Za-z0-9.\-]{1,12}$/.test(x.c)).map((x) => `${x.mk}:${x.c}`))].slice(0, 120);
    const { data: old } = keys.length ? await admin.from("stock_extra").select("k, data").in("k", keys) : { data: [] };
    const prev = new Map((old ?? []).map((r: any) => [r.k, r.data]));
    const out: Record<string, unknown> = {}, fail: string[] = [];
    const codes = keys.some((k) => k.startsWith("KR:")) ? await weeklyCodes() : null;
    if (!codes && keys.some((k) => k.startsWith("KR:"))) fail.push("국내 주봉 목록(weekly.json)을 못 받음");
    for (const k of keys) {
      const [mk, c] = k.split(":");
      try {
        if (mk === "US") {
          const w = await usWeekly(c);
          const sec = await filings(c).catch((e) => { fail.push(`${k} 공시 ${String((e as Error).message ?? e)}`); return (prev.get(k) as any)?.sec; });
          out[k] = { ...w, sec };
        } else {
          const old = prev.get(k) as any;
          const keep = (what: string, v: unknown) => (e: unknown) => { fail.push(`${k} ${what} ${String((e as Error).message ?? e)}`); return v; };
          const tg = await target(c, old?.tg).catch(keep("목표가", old?.tg));
          const wk = !codes ? old?.wk : codes.has(c) ? undefined : await krWeekly(c).catch(keep("주봉", old?.wk));
          if (tg !== undefined || wk) out[k] = { tg, wk };
        }
      } catch (e) { fail.push(`${k} ${String((e as Error).message ?? e)}`); }
      await sleep(250);
    }
    const rows = Object.entries(out).map(([k, data]) => ({ k, data, at: new Date().toISOString() }));
    if (rows.length) {
      const { error } = await admin.from("stock_extra").upsert(rows, { onConflict: "k" });
      if (error) throw new Error("저장 실패: " + error.message);
    }
    return json({ ok: true, got: rows.length, fail, data: Array.isArray(body?.only) ? out : undefined });
  } catch (e) {
    console.error("stock-extra 실패:", String((e as Error).message ?? e));
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
