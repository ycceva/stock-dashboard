// 새 시스템의 수집(최종 설계 7절 0번): 한국 시장과 메모리의 재료를 받아 v2_obs에 쌓는다. 해석은 parse.js, 같은 값을 두 번 넣지 않는 일은 DB 함수 v2_put_obs가 한다.
//  - 부르는 곳: Supabase 예약 v2-collect(x-cron-key. run-all과 같은 열쇠). 몇 번을 불러도 결과가 같다. body {dry:true}면 넣지 않고 무엇을 받았는지만 돌려준다
//  - 자료원 하나가 실패해도 나머지는 넣는다. 결과는 v2_runs에 남기고, 빠진 자료는 판정(judge-core.js)에서 '모름'이 된다
//  - 국내 시세와 수급은 아침 수집(collect.yml)이 올린 파일에서 읽는다. 열쇠는 기존 비밀값 FRED_API_KEY, ECOS_API_KEY, DART_API_KEY
import { createClient } from "npm:@supabase/supabase-js@2";
import "../../../v2/judge-core.js";
import { addDays, check, credit, ecos, foreign, fred, fx, index, kospi, opm, sox, treasury, yahoo } from "./parse.js";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
// 오류 글에 주소의 열쇠가 섞여 나가지 않게 한다
const hide = (s: string) => s.replace(/(crtfc_key|api_key)=[^&)\s]+/gi, "$1=***").replace(/(StatisticSearch\/)[^/]+/g, "$1***").slice(0, 200);
const env = (k: string) => { const v = Deno.env.get(k)?.trim().replace(/^["']|["']$/g, ""); if (!v) throw new Error(`${k} 없음`); return v; };
const UA = { headers: { "User-Agent": "Mozilla/5.0" } };
async function get(url: string, name: string, text = false) {
  for (let i = 1; ; i++) {
    const r = await fetch(url, { ...UA, signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (r?.ok) return text ? await r.text() : await r.json();
    await r?.body?.cancel(); if (i === 3) throw new Error(`${name} ${r ? r.status : "연결 실패"}`);
    await new Promise((ok) => setTimeout(ok, 1500 * i));
  }
}
// deno-lint-ignore no-explicit-any
const open = (m: string, d: string) => (globalThis as any).JudgeCore.open(m, d);   // 휴장일은 판정과 같은 목록을 쓴다. 올리는 법은 v2-call과 같다
const PAGES = "https://ycceva.github.io/stock-dashboard/data/", HYNIX = "00164779";

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ok } = await db.rpc("check_run_all_key", { k: req.headers.get("x-cron-key") ?? "" });
  if (ok !== true) return json({ error: "부를 수 없습니다" }, 401);
  const body = await req.json().catch(() => ({})), dry = body?.dry === true, now = Date.now(), today = new Date(now + 9 * 3600e3).toISOString().slice(0, 10), year = +today.slice(0, 4);
  // 처음 잇는 자료는 길게, 그 뒤로는 최근만 받는다(고쳐 발표된 값을 잡으려고 45일을 겹쳐 본다)
  const start = async (k: string, first: number, again = 45) => {
    const { data, error } = await db.from("v2_obs").select("period").eq("k", k).order("period", { ascending: false }).limit(1); if (error) throw new Error(error.message);
    return data.length ? addDays(data[0].period < addDays(today, -again) ? data[0].period : today, -again) : addDays(today, -first);   // 오래 멈췄다 다시 돌면 멈춘 날 앞부터 받는다
  };
  const ecosUrl = (t: string, c: string, a: string, b: string, it: string) => `https://ecos.bok.or.kr/api/StatisticSearch/${encodeURIComponent(env("ECOS_API_KEY"))}/json/kr/1/2000/${t}/${c}/${a}/${b}/${it}`;
  const month = (k: string, t: string, it: string) => async () => { const from = addDays(today, -1300).slice(0, 8) + "01"; return ecos(k, await get(ecosUrl(t, "M", from.slice(0, 7).replace("-", ""), today.slice(0, 7).replace("-", ""), it), k), from, "지수", { stat: t, item: it.split("/"), unit: "2020=100" }); };
  const fredUrl = (id: string, from: string) => `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&file_type=json&observation_start=${from}&api_key=${env("FRED_API_KEY")}`;
  // deno-lint-ignore no-explicit-any
  const JOBS: Record<string, () => Promise<any[]>> = {
    "코스피": async () => kospi(await get(`${PAGES}kospi_chart.json?t=${now}`, "코스피 파일"), await start("kr.kospi", 900), now),
    "외국인 순매수": async () => { const j = await get(`${PAGES}daily_log.json?t=${now}`, "수급 파일"), old = body?.back === true ? foreign((await get(`${PAGES}log_back.json?t=${now}`, "지난 수급")).inv, j.updated, now).filter((r) => r.d >= "2024-10-02") : []; const L = foreign(j.inv, j.updated, now), has = new Set(L.map((r) => r.d)); return [...old.filter((r) => !has.has(r.d)), ...L]; },
    "코스피 시총": async () => { const from = await start("kr.cap", 400); return ecos("kr.cap", await get(ecosUrl("802Y001", "D", from.replaceAll("-", ""), today.replaceAll("-", ""), "0183000"), "시총"), from, "억 원", { stat: "802Y001", item: ["0183000"], unit: "억원", daily: true }); },
    "미국 반도체지수": async () => sox(yahoo(await get("https://query1.finance.yahoo.com/v8/finance/chart/%5ESOX?range=2y&interval=1d", "SOX"), now, false, "^SOX"), await start("us.sox", 800)),
    "미국 신용": async () => {
      const [h, i] = await Promise.all(["HYG", "IEF"].map((s) => get(`https://query1.finance.yahoo.com/v8/finance/chart/${s}?range=2y&interval=1d`, s)));
      return credit(yahoo(h, now, true, "HYG"), yahoo(i, now, true, "IEF"), await start("us.credit20", 800), (d: string) => open("us", d));
    },
    "미국 10년물": async () => {
      const from = await start("us.y10", 4400), L = fred("us.y10", await get(fredUrl("DGS10", from), "DGS10"), from, "%", "FRED"); // 재무부 표는 해마다 따로다. 1월 첫 열흘에는 지난해 표에서 마지막 날들을 잇는다. 한 해를 못 받아도 나머지로 간다(하루 늦게 갈 뿐이다)
      // deno-lint-ignore no-explicit-any
      const t: any[] = []; for (const y of today.slice(5) <= "01-10" ? [year - 1, year] : [year]) try {
        t.push(...treasury(await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`, "재무부", true), L, from));
      } catch (e) { console.error(`재무부 ${y}:`, hide(String((e as Error).message))); }
      return [...L, ...t];
    },
    "하이일드": async () => { const from = await start("us.hy", 1200); return fred("us.hy", await get(fredUrl("BAMLH0A0HYM2", from), "하이일드"), from, "%p", "FRED"); },
    "반도체 수출물량": month("kr.exvol.semi", "403Y002", "30911AA"),
    "전자 재고": month("kr.stock.elec", "901Y032", "I11ACQ/5"),
    "SK하이닉스 이익률": async () => {
      // DART는 서버 함수에서 바로 안 열려 DB가 대신 받는다(20261213_dart_get.sql). 한 해에 보고서 넷
      // deno-lint-ignore no-explicit-any
      const one = async (y: number, code: string): Promise<any[]> => {
        const url = `https://opendart.fss.or.kr/api/fnlttSinglAcnt.json?crtfc_key=${env("DART_API_KEY")}&corp_code=${HYNIX}&bsns_year=${y}&reprt_code=${code}`;
        for (let i = 1; ; i++) { const g = await db.rpc("dart_get", { url }); if (!g.error) { const j = JSON.parse(g.data); if (j.status === "013") return []; if (j.status !== "000") throw new Error(`DART ${j.status}`); return j.list; } if (i === 3) throw new Error(g.error.message); await new Promise((ok) => setTimeout(ok, 1000 * i)); }
      };
      const out = []; for (const y of [year - 2, year - 1, year]) { const R: Record<number, unknown[]> = {}; for (const [q, c] of [[1, "11013"], [2, "11012"], [3, "11014"], [4, "11011"]] as [number, string][]) R[q] = await one(y, c); out.push(...opm(y, R, { corp_code: HYNIX, stock_code: "000660" })); } return out;
    },
  };
  // 시장의 나머지 영역(market-core.js)이 쓰는 자료. 하나가 실패해도 한국의 새로 사기 판정은 그대로라 collect의 성공과 실패를 가르지 않는다(CORE만 본다)
  const CORE = Object.keys(JOBS), yh = (s: string, n: string) => get(`https://query1.finance.yahoo.com/v8/finance/chart/${s}?range=2y&interval=1d`, n);
  const day = (k: string, t: string, it: string) => async () => { const from = await start(k, 1100); return ecos(k, await get(ecosUrl(t, "D", from.replaceAll("-", ""), today.replaceAll("-", ""), it), k), from, "%", { stat: t, item: [it], unit: "연%", daily: true }); };
  const fd = (k: string, id: string, unit: string, first: number, again = 45) => async () => { const from = await start(k, first, again); return fred(k, await get(fredUrl(id, from), id), from, unit, "FRED"); };
  Object.assign(JOBS, {
    "S&P 500": async () => index("us.spx", yahoo(await yh("%5EGSPC", "S&P 500"), now, false, "^GSPC"), await start("us.spx", 800)),
    "VIX": fd("us.vix", "VIXCLS", "지수", 800),
    "미국 2년물": async () => {
      const from = await start("us.y2", 1100), L = fred("us.y2", await get(fredUrl("DGS2", from), "DGS2"), from, "%", "FRED");
      // deno-lint-ignore no-explicit-any
      const t: any[] = []; for (const y of today.slice(5) <= "01-10" ? [year - 1, year] : [year]) try { t.push(...treasury(await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`, "재무부", true), L, from, "us.y2", /^2 yr$/i)); } catch { /* 하루 늦게 갈 뿐이다 */ }
      return [...L, ...t];
    },
    "미국 실질금리": fd("us.tip10", "DFII10", "%", 1100),
    "국고 10년": day("kr.y10", "817Y002", "010210000"), "국고 3년": day("kr.y3", "817Y002", "010200000"), "회사채 AA−": day("kr.aa3", "817Y002", "010300000"),
    ...Object.fromEntries(([["원/달러", "fx.krw", "KRW=X", "원"], ["달러인덱스", "fx.dxy", "DX-Y.NYB", "지수"], ["엔/달러", "fx.jpy", "USDJPY=X", "엔"], ["유가", "oil.wti", "CL=F", "달러"]] as string[][]).map(([n, k, s, u]) => [n, async () => fx(k, await yh(encodeURIComponent(s), n), now, s, u, await start(k, 800, 12))])),
    // 월별은 고쳐 발표되는 일이 잦아 넉 달을 겹쳐 본다
    ...Object.fromEntries(([["미국 물가", "us.cpi", "CPIAUCSL"], ["미국 근원물가", "us.ccpi", "CPILFESL"], ["미국 PCE", "us.pce", "PCEPI"], ["미국 근원 PCE", "us.cpce", "PCEPILFE"], ["미국 산업생산", "us.ip", "INDPRO"], ["미국 선행지수", "us.cli", "USALOLITOAASTSAM"]] as string[][]).map(([n, k, id]) => [n, fd(k, id, "지수", 1300, 130)])),
    "한국 물가": month("kr.cpi", "901Y009", "0"), "한국 근원물가": month("kr.ccpi", "901Y010", "DB"), "한국 선행지수": month("kr.lead", "901Y067", "I16E"), "한국 동행지수": month("kr.coin", "901Y067", "I16D"),
    "한국 수출": async () => { const from = addDays(today, -1300).slice(0, 8) + "01"; return ecos("kr.exp", await get(ecosUrl("901Y118", "M", from.slice(0, 7).replace("-", ""), today.slice(0, 7).replace("-", ""), "T002"), "수출"), from, "천 달러", { stat: "901Y118", item: ["T002"], unit: "천불" }); },
    ...Object.fromEntries(([["기판", "pcb", "30931AA"], ["반도체장비", "semieq", "31124AA"], ["통신장비", "comm", "30951AA"], ["전력기기", "power", "31012AA"], ["전지", "batt", "31013AA"], ["전선", "cable", "31014AA"]] as string[][]).map(([n, k, c]) => [`${n} 수출물량`, month(`kr.exvol.${k}`, "403Y002", c)])),
    "반도체 수출물가": month("kr.expx.semi", "402Y014", "30911AA/D"),
  });
  const only: string[] | null = Array.isArray(body?.only) ? body.only : null;   // 몇 가지만 다시 받을 때
  // deno-lint-ignore no-explicit-any
  const res: Record<string, any> = {};
  const todo = Object.entries(JOBS).filter(([n]) => !only || only.includes(n)); let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < todo.length) { const [name, job] = todo[i++]; await one(name, job); } }));   // 한꺼번에 여덟까지만(한국은행과 야후가 막지 않게)
  // deno-lint-ignore no-explicit-any
  async function one(name: string, job: () => Promise<any[]>) {
    try {
      const rows = check(await job(), now, open); if (!rows.length) throw new Error("받은 값이 없음");
      const last: Record<string, string> = {}; for (const r of rows) if (!(last[r.k] >= r.d)) last[r.k] = r.d;
      if (dry) { res[name] = { ok: true, n: rows.length, last, tail: rows.slice(-3) }; return; }
      const { data, error } = await db.rpc("v2_put_obs", { rows }); if (error) throw new Error(`저장 실패: ${error.message}`);
      res[name] = { ok: true, last, ...data };
    } catch (e) { res[name] = { ok: false, why: hide(String((e as Error).message ?? e)) }; }
  }
  const fine = CORE.every((n) => !res[n] || res[n].ok);
  if (!dry) { const { error } = await db.rpc("v2_log", { p_date: today, p_step: "collect", p_ok: fine, p_detail: res }); if (error) console.error("실행 기록 저장 실패:", error.message); }
  if (Object.values(res).some((r) => !r.ok)) console.error("v2-collect 일부 실패:", JSON.stringify(res));
  return json({ dry, ok: fine, res });
});
