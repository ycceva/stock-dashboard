// 트리거 1단: 30분마다 "새로 생긴 것"만 trigger_candidates에 넣는다. 판단은 하지 않는다(2단 클라우드 예약이 판단).
//  - 부르는 곳: Supabase 예약(pg_cron) 한국 09:00~16:30, 18:00~06:30 30분마다. x-cron-key(run-all과 같은 금고 값)
//  - 정책: scanner/scan_policy.py와 같은 출처(정책브리핑 8개 부처, 한국은행 기준금리, 백악관, USTR, 연준, 연방관보 BIS와 USTR). 어제와 오늘 것만
//  - 시세: 관심 종목(study_notes follow의 stocks와 reps)의 등락 ±7%, ±15%, 거래량 20일 평균의 3배. 한국은 네이버 일봉, 미국은 야후 일봉
//  - 섹터: 한 섹터에서 3종목 이상이 같은 방향으로 4% 넘게 움직이면 한 건
//  - DART: 함수 비밀값 DART_API_KEY가 있을 때만. 오늘 공시 중 관심 한국 종목 것. 받기는 DB 함수 dart_get(아래 dart 설명)
//  같은 것은 key가 같아 두 번 들어가지 않는다. 대신 판단 전 시세, 섹터 후보는 돌 때마다 지금 값으로 다시 맞춘다(recheck).
//  판단 예약(10, 12, 14시)은 같은 시각에 도는 이 함수 뒤에 읽으므로 그 시각 최신 값을 본다.

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Cand = { key: string; src: string; title: string; url?: string; code?: string; meta?: Record<string, unknown> };
const H = 3600_000;
const kst = (t = Date.now()) => new Date(t + 9 * H).toISOString();
const today = () => kst().slice(0, 10);
const yesterday = () => kst(Date.now() - 24 * H).slice(0, 10);
const UA = { "User-Agent": "Mozilla/5.0 (stock-dashboard trigger scan)" };

// 오류 문장에 주소가 통째로 실리므로 키(crtfc_key 등)는 가린다(12/13 DART)
const hideKey = (s: string) => s.replace(/(crtfc_key|api_key|key)=[^&)\s]+/gi, "$1=***");

async function get(url: string, tries = 2): Promise<string> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(`${r.status}`);
      return await r.text();
    } catch (e) {
      // 잘려서 안 보이던 원인(cause)까지 붙이고 키는 가린다
      if (i >= tries - 1) {
        const c = (e as Error & { cause?: unknown }).cause;
        throw new Error(hideKey(`${(e as Error).message ?? e}${c ? ` / ${(c as Error).message ?? c}` : ""}`));
      }
      await new Promise((ok) => setTimeout(ok, 2000));
    }
  }
}
const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#039;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
// 빈 값(null)도 받는다. 연방관보 공고는 요약(abstract)이 null인 것이 있어 수집 전체가 실패했다(12/13)
const clean = (s?: string | null, n?: number) => {
  const t = unesc(unesc(s ?? "").replace(/<[^>]+>/g, " ")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return n ? t.slice(0, n) : t;
};

// ---------- 정책 ----------
const KR_DEPTS: Record<string, string> = {
  C00003: "금융위원회", A00041: "재정경제부", A00040: "기획예산처", A00015: "산업통상부",
  A00033: "과학기술정보통신부", A00004: "국무조정실", A00006: "국토교통부", A00019: "기후에너지환경부",
};

async function koreaKr(): Promise<Cand[]> {
  const out: Cand[] = [];
  await Promise.all(Object.entries(KR_DEPTS).map(async ([code, dept]) => {
    const q = new URLSearchParams({ repCodeType: "", repCode: code, startDate: yesterday(), endDate: today(), pageIndex: "1" });
    const h = await get(`https://www.korea.kr/briefing/pressReleaseList.do?${q}`);
    const re = /<a href="\/briefing\/pressReleaseView\.do\?newsId=(\d+)[^"]*">([\s\S]*?)(?=<a href="\/briefing\/pressReleaseView|<div class="paging|$)/g;
    for (const m of h.matchAll(re)) {
      const t = m[2].match(/<strong>([\s\S]*?)<\/strong>/);
      const lead = m[2].match(/<span class="lead">([\s\S]*?)<\/span>/);
      if (!t) continue;
      out.push({ key: `kr:${m[1]}`, src: "policy", title: clean(t[1]), url: `https://www.korea.kr/briefing/pressReleaseView.do?newsId=${m[1]}`, meta: { from: dept, lead: clean(lead?.[1], 200) } });
    }
  }));
  return out;
}

async function bok(): Promise<Cand[]> {
  const h = await get("https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643");
  const row = h.slice(h.indexOf("<tbody")).match(/<tr>([\s\S]*?)<\/tr>/);
  if (!row) return [];
  const c = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => clean(x[1]));
  const md = (c[1] ?? "").match(/\d+/g);
  if (!md || md.length !== 2) return [];
  const d = `${c[0]}-${md[0].padStart(2, "0")}-${md[1].padStart(2, "0")}`;
  if (d < yesterday()) return [];
  return [{ key: `bok:${d}`, src: "policy", title: `한국은행 기준금리 ${c[2]}%로 변경(${d})`, url: "https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643", meta: { from: "한국은행" } }];
}

async function rss(url: string, from: string): Promise<Cand[]> {
  const x = await get(url);
  const cd = (s?: string) => (s ?? "").replace("<![CDATA[", "").replace("]]>", "").trim();
  const out: Cand[] = [];
  for (const it of x.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const f = (k: string) => cd(it[1].match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`))?.[1]);
    const [t, l, p, desc] = ["title", "link", "pubDate", "description"].map(f);
    if (!t || !l || !p) continue;
    const d = kst(Date.parse(p)).slice(0, 10);
    if (d < yesterday()) continue;
    out.push({ key: `us:${clean(l)}`, src: "policy", title: clean(t), url: clean(l), meta: { from, lead: clean(desc, 200) } });
  }
  return out;
}

async function fedRegister(): Promise<Cand[]> {
  const q = new URLSearchParams([["per_page", "40"], ["order", "newest"],
    ["conditions[agencies][]", "industry-and-security-bureau"], ["conditions[agencies][]", "trade-representative-office-of-united-states"],
    ["conditions[publication_date][gte]", yesterday()],
    ...["title", "html_url", "type", "abstract", "document_number", "agencies"].map((f) => ["fields[]", f])]);
  const j = JSON.parse(await get(`https://www.federalregister.gov/api/v1/documents.json?${q}`));
  return (j.results ?? []).map((r: { document_number: string; title: string; html_url: string; type: string; abstract?: string; agencies?: { name?: string }[] }) => ({
    key: `fr:${r.document_number}`, src: "policy", title: r.title, url: r.html_url,
    meta: { from: `연방관보 ${r.agencies?.some((a) => (a.name ?? "").includes("Trade Representative")) ? "USTR" : "상무부 BIS"} (${r.type})`, lead: clean(r.abstract, 200) },
  }));
}

// ---------- 시세 ----------
type Stock = { mk: string; c: string; n: string; sectors: string[] };
type Day = { chg: number; vr: number | null };
type Move = Stock & { d: string; chg: number; vr: number | null; px: number; hist: Record<string, Day> };

async function yahoo(sym: string) {
  const t = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1mo&interval=1d`, 1);
  const r = JSON.parse(t)?.chart?.result?.[0];
  if (!r?.timestamp?.length) throw new Error("no data");
  return r;
}

// 한국 일봉은 네이버(오늘 봉 포함). 야후 한국 일봉은 전날 봉이 늦게 고쳐져 등락률이 틀린다(12/11 한국피아이엠 야후 +44%, 실제 +19%)
async function naver(code: string) {
  const start = kst(Date.now() - 45 * 24 * H).slice(0, 10).replaceAll("-", "");
  const t = await get(`https://fchart.stock.naver.com/siseJson.nhn?symbol=${code}&requestType=1&startTime=${start}&endTime=${today().replaceAll("-", "")}&timeframe=day`, 1);
  const rows = [...t.matchAll(/\["(\d{8})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*(\d+)/g)];
  return rows.map((m) => ({ d: `${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6)}`, close: +m[5], vol: +m[6] }));
}

async function bars(s: Stock) {
  if (s.mk === "KR") return await naver(s.c);
  const r = await yahoo(s.c);
  const q = r.indicators.quote[0];
  // 미국 장중 봉은 빼고 끝난 봉만 쓴다. 판단(10, 12, 14시 KST)은 늘 장 마감 뒤라 장중 값이 후보에 굳으면 틀린다
  // (12/12 아이온큐: 장 초반 -7%로 잡혀 알림, 종가는 -3.4%)
  const reg = r.meta.currentTradingPeriod?.regular, now = Date.now() / 1000, last = r.timestamp.length - 1;
  const open = reg && now >= reg.start && now < reg.end && r.timestamp[last] >= reg.start - 3600;
  return r.timestamp.slice(0, open ? last : undefined).map((t: number, i: number) => ({ d: new Date((t + (r.meta.gmtoffset ?? 0)) * 1000).toISOString().slice(0, 10), close: q.close[i], vol: q.volume[i] }))
    .filter((b: { close: number | null }) => b.close != null);
}

async function move(s: Stock): Promise<Move | null> {
  const b: { d: string; close: number; vol: number }[] = await bars(s).catch(() => []);
  if (b.length < 3) return null;
  // 봉 i의 등락률과 거래량 배수(앞 20봉 평균 대비). 장중에는 마지막 봉의 종가가 현재가다
  const day = (i: number): Day => {
    const vols = b.slice(Math.max(0, i - 20), i).map((x) => x.vol).filter((v) => v > 0);
    const avg = vols.length ? vols.reduce((a, v) => a + v, 0) / vols.length : 0;
    const vr = avg && b[i].vol ? b[i].vol / avg : null;
    return { chg: Math.round((b[i].close / b[i - 1].close - 1) * 1000) / 10, vr: vr ? Math.round(vr * 10) / 10 : null };
  };
  const hist: Record<string, Day> = {};
  for (let i = Math.max(1, b.length - 4); i < b.length; i++) hist[b[i].d] = day(i);  // 지난 며칠 후보를 다시 맞춰 볼 때 쓴다
  const L = b[b.length - 1];
  return { ...s, d: L.d, ...hist[L.d], px: L.close, hist };
}

// deno-lint-ignore no-explicit-any
async function prices(db: any): Promise<{ cands: Cand[]; kr: Set<string>; names: Map<string, string>; moves: Move[] }> {
  const { data } = await db.from("study_notes").select("content").eq("id", "follow").single();
  const f = JSON.parse(data?.content ?? "{}");
  const map = new Map<string, Stock>();
  const add = (mk: string, c: string, n: string, sec: string) => {
    const k = `${mk}:${c}`;
    const s = map.get(k) ?? { mk, c, n, sectors: [] };
    if (sec && !s.sectors.includes(sec)) s.sectors.push(sec);
    map.set(k, s);
  };
  for (const s of f.stocks ?? []) add(s.mk, s.c, s.n, s.s);
  for (const [sec, list] of Object.entries(f.reps ?? {})) for (const [mk, c, n] of list as string[][]) add(mk, c, n, sec);
  const all = [...map.values()];
  const moves: Move[] = [];
  for (let i = 0; i < all.length; i += 10) {
    const got = await Promise.all(all.slice(i, i + 10).map((s) => move(s).catch(() => null)));
    moves.push(...got.filter((m): m is Move => !!m));
  }
  const cands: Cand[] = [];
  const link = (m: Move) => m.mk === "KR" ? `https://finance.naver.com/item/main.naver?code=${m.c}` : `https://finance.yahoo.com/quote/${m.c}`;
  for (const m of moves) {
    const dir = m.chg > 0 ? "up" : "down";
    const meta = { name: m.n, mk: m.mk, chg: m.chg, vr: m.vr, sectors: m.sectors, d: m.d };
    // 7%에서 한 번, 15%를 넘으면 한 번 더(같은 날 같은 단계는 한 번)
    if (Math.abs(m.chg) >= 7) {
      const lv = Math.abs(m.chg) >= 15 ? 15 : 7;
      cands.push({ key: `px${lv}:${m.mk}:${m.c}:${m.d}:${dir}`, src: "price", code: m.c, url: link(m), meta, title: `${m.n} ${m.chg > 0 ? "+" : ""}${m.chg}% (${m.d})` });
    }
    if (m.vr && m.vr >= 3) cands.push({ key: `vol:${m.mk}:${m.c}:${m.d}`, src: "price", code: m.c, url: link(m), meta, title: `${m.n} 거래량 20일 평균의 ${m.vr}배, ${m.chg > 0 ? "+" : ""}${m.chg}% (${m.d})` });
  }
  // 섹터: 같은 날 같은 방향 4% 이상 3종목 이상
  const bySec = new Map<string, Move[]>();
  for (const m of moves) if (Math.abs(m.chg) >= 4) for (const s of m.sectors) {
    const k = `${s}|${m.d}|${m.chg > 0 ? "up" : "down"}`;
    bySec.set(k, [...(bySec.get(k) ?? []), m]);
  }
  for (const [k, ms] of bySec) if (ms.length >= 3) {
    const [sec, d, dir] = k.split("|");
    cands.push({ key: `sec:${sec}:${d}:${dir}`, src: "sector", title: `${sec} ${ms.length}종목 ${dir === "up" ? "동반 상승" : "동반 하락"} (${d})`,
      meta: { sector: sec, d, stocks: ms.map((m) => ({ c: m.c, n: m.n, mk: m.mk, chg: m.chg })) } });
  }
  const kr = new Set(all.filter((s) => s.mk === "KR").map((s) => s.c));
  const names = new Map(all.map((s) => [s.c, s.n]));
  return { cands, kr, names, moves };
}

// 판단 전 후보를 지금 값으로 다시 맞춘다. 후보는 처음 잡힌 값으로 들어가는데, 판단(10, 12, 14시)은 그 뒤라
// 장중에 -8%였다가 -2%로 돌아온 종목이 처음 값으로 알림이 나갔다(12/12 아이온큐).
//  - 아직 판단 전(new)인 시세, 섹터 후보: 지금 값으로 meta와 제목을 고친다. 조건 밑으로 돌아왔으면 skip, meta.faded에 기록
//  - 이 함수가 skip으로 돌린 것(meta.faded)이 다시 조건을 넘으면 new로 되살린다
// deno-lint-ignore no-explicit-any
async function recheck(db: any, moves: Move[]): Promise<{ fresh: number; faded: number; back: number }> {
  const res = { fresh: 0, faded: 0, back: 0 };
  const { data } = await db.from("trigger_candidates").select("id, key, src, status, meta")
    .in("src", ["price", "sector"]).in("status", ["new", "skip"]).gte("found_at", new Date(Date.now() - 4 * 24 * H).toISOString());
  const at = new Map(moves.map((m) => [`${m.mk}:${m.c}`, m]));
  const sign = (x: number) => (x > 0 ? "+" : "");
  for (const c of data ?? []) {
    const meta = c.meta ?? {};
    if (c.status === "skip" && !meta.faded) continue;  // 판단 예약이 버린 것은 건드리지 않는다
    const p = String(c.key).split(":");
    let ok: boolean, title: string, next: Record<string, unknown>;
    if (c.src === "price") {
      // px7:KR:005930:2026-12-12:down, vol:US:IONQ:2026-12-12
      const [kind, mk, code, d, dir] = p;
      const m = at.get(`${mk}:${code}`), h = m?.hist[d];
      if (!m || !h) continue;  // 값을 못 받았으면 그대로 둔다
      const first = meta.first ?? meta.chg;
      ok = kind === "vol" ? (h.vr ?? 0) >= 3
        : (dir === "up" ? h.chg > 0 : h.chg < 0) && Math.abs(h.chg) >= +kind.slice(2);
      const was = first !== h.chg ? `, 처음 잡힐 때 ${sign(first)}${first}%` : "";
      title = kind === "vol" ? `${m.n} 거래량 20일 평균의 ${h.vr}배, ${sign(h.chg)}${h.chg}% (${d}${was})` : `${m.n} ${sign(h.chg)}${h.chg}% (${d}${was})`;
      next = { ...meta, chg: h.chg, vr: h.vr, first, checked: kst().slice(0, 16) };
      if (!ok) next.faded = `처음 ${sign(first)}${first}%, ${kst().slice(5, 16).replace("T", " ")} 지금 ${sign(h.chg)}${h.chg}%로 조건 밑`;
    } else {
      // sec:섹터:2026-12-12:down
      const dir = p.pop()!, d = p.pop()!, sec = p.slice(1).join(":");
      const ms = moves.filter((m) => m.sectors.includes(sec) && m.hist[d]).map((m) => ({ c: m.c, n: m.n, mk: m.mk, chg: m.hist[d].chg }));
      if (!ms.length) continue;
      const hit = ms.filter((m) => (dir === "up" ? m.chg >= 4 : m.chg <= -4));
      ok = hit.length >= 3;
      title = `${sec} ${hit.length}종목 ${dir === "up" ? "동반 상승" : "동반 하락"} (${d})`;
      next = { ...meta, stocks: hit, first: meta.first ?? (meta.stocks ?? []).length, checked: kst().slice(0, 16) };
      if (!ok) next.faded = `처음 ${next.first}종목, 지금 ${hit.length}종목으로 조건 밑`;
    }
    if (ok) delete next.faded;
    const status = ok ? "new" : "skip";
    const { error } = await db.from("trigger_candidates").update({ title, meta: next, status, judged_at: ok ? null : new Date().toISOString() })
      .eq("id", c.id).eq("status", c.status);  // 그 사이 판단 예약이 바꿨으면 건드리지 않는다
    if (error) throw new Error(error.message);
    if (c.status === "new") ok ? res.fresh++ : res.faded++;
    else if (ok) res.back++;
  }
  return res;
}

// ---------- DART(열쇠가 있을 때만) ----------
// DART 서버는 TLS 1.2 RSA 키 교환만 받아 이 함수(Deno, rustls)에서 직접 부르면 'HandshakeFailure'로 끊긴다(12/13).
// 그래서 DB 함수 dart_get(http 확장, OpenSSL)이 대신 받는다. opendart 주소만, service_role만 부를 수 있다
// deno-lint-ignore no-explicit-any
async function dartGet(db: any, url: string): Promise<string> {
  const { data, error } = await db.rpc("dart_get", { url });
  if (error) throw new Error(hideKey(error.message));
  return data as string;
}
// deno-lint-ignore no-explicit-any
async function dart(db: any, kr: Set<string>, names: Map<string, string>): Promise<Cand[]> {
  const key = Deno.env.get("DART_API_KEY")?.trim();
  if (!key) return [];
  const d = today().replaceAll("-", "");
  const out: Cand[] = [];
  for (let p = 1; p <= 20; p++) {
    const j = JSON.parse(await dartGet(db, `https://opendart.fss.or.kr/api/list.json?crtfc_key=${key}&bgn_de=${d}&end_de=${d}&page_no=${p}&page_count=100`));
    if (j.status === "013") break;  // 조회된 데이터 없음(주말, 이른 아침)
    if (j.status !== "000") throw new Error(`DART ${j.status} ${j.message ?? ""}`);  // 010 키 오류, 020 한도 초과 등은 실패로 남긴다
    for (const x of j.list ?? []) if (kr.has(x.stock_code)) {
      out.push({ key: `dart:${x.rcept_no}`, src: "dart", code: x.stock_code, title: `${names.get(x.stock_code) ?? x.corp_name} 공시: ${x.report_nm.trim()}`,
        url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${x.rcept_no}`, meta: { name: x.corp_name, by: x.flr_nm } });
    }
    if (p >= (j.total_page ?? 1)) break;
  }
  return out;
}

async function caller(req: Request) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = req.headers.get("x-cron-key");
  if (key) {
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data } = await admin.rpc("check_run_all_key", { k: key });
    return data === true;
  }
  const auth = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await auth.auth.getUser();
  return !!user;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await caller(req))) return json({ error: "로그인이 필요합니다" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const fail: string[] = [];
  const run = async (name: string, fn: () => Promise<Cand[]>) => { try { return await fn(); } catch (e) { fail.push(`${name}: ${String((e as Error).message ?? e).slice(0, 300)}`); return []; } };

  let px = { cands: [] as Cand[], kr: new Set<string>(), names: new Map<string, string>(), moves: [] as Move[] };
  try { px = await prices(db); } catch (e) { fail.push(`price: ${String((e as Error).message ?? e).slice(0, 80)}`); }
  const lists = await Promise.all([
    run("korea.kr", koreaKr), run("bok", bok),
    run("whitehouse", async () => [...await rss("https://www.whitehouse.gov/presidential-actions/feed/", "백악관 대통령 조치"), ...await rss("https://www.whitehouse.gov/fact-sheets/feed/", "백악관 팩트시트")]),
    run("ustr", () => rss("https://ustr.gov/rss.xml", "USTR")),
    run("fed", async () => [...await rss("https://www.federalreserve.gov/feeds/press_monetary.xml", "연준 통화정책 발표"), ...await rss("https://www.federalreserve.gov/feeds/speeches.xml", "연준 연설")]),
    run("fedreg", fedRegister),
    run("dart", () => dart(db, px.kr, px.names)),
  ]);
  const all = [...px.cands, ...lists.flat()];
  const uniq = [...new Map(all.map((c) => [c.key, c])).values()];
  let added = 0;
  for (let i = 0; i < uniq.length; i += 200) {
    const { data, error } = await db.from("trigger_candidates").upsert(uniq.slice(i, i + 200), { onConflict: "key", ignoreDuplicates: true }).select("id");
    if (error) fail.push(`저장: ${error.message}`);
    added += data?.length ?? 0;
  }
  let re = { fresh: 0, faded: 0, back: 0 };
  if (px.moves.length) try { re = await recheck(db, px.moves); } catch (e) { fail.push(`다시 맞추기: ${String((e as Error).message ?? e).slice(0, 80)}`); }
  const res = { seen: uniq.length, added, recheck: re, fail, dart: Deno.env.get("DART_API_KEY") ? "on" : "off" };  // 키 값은 내보내지 않고 있는지만
  if (fail.length) console.error("trigger-scan 일부 실패:", JSON.stringify(fail));
  return json(res);
});
