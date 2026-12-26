// FRED 미국 국채 금리(10년·2년·3개월)를 대시보드에 넘겨주는 함수.
// 본문에 lead: true를 주면 OECD 경기선행지수(미국·한국, 월별)와 S&P500(일별, FRED에는 최근 10년치만 있다)을 준다.
// risk: true를 주면 하이일드 스프레드·하이일드 금리(최근 3년치만 있다)·10년물·달러 인덱스(일별, 2006년~)를 준다.
// price: true를 주면 1번 물가 칸의 월별 자료(CPI, PCE와 근원, 시간당 임금, 미시간대 기대인플레, 2000년~)와
//   다음 발표일 releases와 지난 발표일 releasesLast(CPI, PCE, 고용보고서, 미시간대, 달러와 엔 H10),
//   최신 점도표(sep: 연말별 중간값과 장기, 발표일, 연말 근원 PCE와 PCE 전망 corePce, pce),
//   클리블랜드 연은 물가 나우캐스트(nowcast: 아직 발표 안 된 달의 CPI, 근원 CPI, PCE, 근원 PCE 전월비와 전년비 모형 추정)를 준다.
// cycle: true를 주면 2번 경기 탭 급락 조건 점검(문남중)의 자료(삼의 법칙, 성장률 연율, 10년−3개월과 10년−2년 금리차, CCC 이하 스프레드, 2018년~)를 준다.
//   같은 점검의 기준금리, 10년물, 2년물은 macro, 물가는 price, 하이일드는 risk에서 받는다.
// macro: true를 주면 1번 칸의 일별 자료(3개월, 2년, 10년물, 기준금리 범위, 5Y5Y와 10년 기대인플레, WTI, 달러인덱스 DXY, 엔/달러,
//   하이일드 스프레드, 최근 3년)를 준다. DXY와 엔은 야후 파이낸스 일별 종가(못 받으면 FRED 광의 달러와 DEXJPUS, 출처는 src),
//   fomc는 연준 발표문에서 읽은 최근 FOMC 결정(FRED 기준금리 범위가 하루쯤 늦어 그사이를 화면이 채운다).
// FRED는 브라우저 직접 호출(CORS)을 막고, API 키를 공개 페이지에 둘 수 없어서 여기서 대신 받아온다.
// 키는 Supabase 함수 비밀값 FRED_API_KEY에 둔다. 로그인한 사용자만 부를 수 있다.
// (verify_jwt는 페이지에 공개된 anon 키도 통과시키므로 사용자 세션을 따로 확인한다)

import { createClient } from "npm:@supabase/supabase-js@2";

// 대시보드에서 쓰는 이름 → FRED 계열 코드
const RATES: Record<string, string> = { DGS10: "DGS10", DGS2: "DGS2", DGS3MO: "DGS3MO" };
const LEAD: Record<string, string> = {
  CLI: "USALOLITOAASTSAM", // OECD 경기선행지수(진폭조정), 월별
  KRCLI: "KORLOLITOAASTSAM", // OECD 한국 경기선행지수(같은 방식), 월별
  SP500: "SP500",
};
const RISK: Record<string, string> = {
  HY: "BAMLH0A0HYM2", // 하이일드 스프레드(ICE BofA OAS, 국채 대비 %p)
  HYY: "BAMLH0A0HYM2EY", // 하이일드 채권 금리(%)
  DGS10: "DGS10",
  DOLLAR: "DTWEXBGS", // 광의 달러 인덱스(교역 상대국 통화 대비, 2006=100)
};
const RISK_START = "2006-01-01";
// 물가(월별, 지수 수준이라 전년비는 화면에서 계산한다)
const PRICE: Record<string, string> = {
  CPI: "CPIAUCSL", // 소비자물가(계절조정)
  CORECPI: "CPILFESL", // 근원 소비자물가(식품과 에너지 제외)
  PCE: "PCEPI", // 개인소비지출 물가
  COREPCE: "PCEPILFE", // 근원 PCE(연준 목표 기준)
  AHE: "CES0500000003", // 민간 시간당 평균 임금(달러)
  MICH: "MICH", // 미시간대 1년 기대인플레(%, FRED에는 한 달 늦게 올라온다)
};
const PRICE_START = "2000-01-01";
// 지난 발표일과 다음 발표일을 볼 FRED 발표 번호(H10 = 달러 인덱스와 엔/달러, 매주 월요일)
const RELEASES: Record<string, number> = { CPI: 10, PCE: 54, JOBS: 50, MICH: 91, H10: 17 };
// 금리 경로, 기대인플레, 유가, 달러(일별)
const MACRO: Record<string, string> = {
  DGS3MO: "DGS3MO",
  DGS2: "DGS2",
  DGS10: "DGS10",
  FEDU: "DFEDTARU", // 기준금리 범위 상단
  FEDL: "DFEDTARL", // 기준금리 범위 하단
  B5Y5Y: "T5YIFR", // 5년 뒤 5년 기대인플레(국채와 물가연동채 차이)
  BEI10: "T10YIE", // 10년 기대인플레(BEI)
  WTI: "DCOILWTICO", // 야후를 못 받을 때만: 서부텍사스유 현물(달러/배럴, FRED는 EIA 자료라 일주일쯤 늦다)
  DOLLAR: "DTWEXBGS", // 야후 DXY를 못 받을 때만: 광의 달러 인덱스(연준, 교역 상대국 통화 대비)
  JPY: "DEXJPUS", // 야후를 못 받을 때만: 엔/달러(1달러당 엔, FRED는 주 1회 올라와 5~10일 늦다)
  HY: "BAMLH0A0HYM2", // 하이일드 스프레드(%p)
  VIX: "VIXCLS", // 미국 공포지수 종가(투자의견 제목 칸의 계기판)
};
// 달러인덱스 DXY(ICE)는 FRED에 없고 엔/달러는 FRED가 주 1회 늦게 올려, 야후 파이낸스 일별 종가로 받는다(12/10 사용자: DXY로).
// 유가도 FRED 현물이 일주일쯤 늦어 야후 WTI 근월물 선물 일별 종가로 받는다(12/14: 대시보드가 12/8 값에 멈춰 의견이 채널 숫자로 대신함).
// 비공식 주소라 막히면 위 FRED 값을 그대로 쓴다
const YAHOO: Record<string, string> = { DOLLAR: "DX-Y.NYB", JPY: "JPY=X", WTI: "CL=F" };
// 점도표(FOMC 경제전망) 중간값: 연말별(FEDTARMD, 최신 발표 것만 나온다)과 장기(FEDTARMDLR, 날짜가 발표일)
// 같은 경제전망의 연말 물가 전망 중간값: 근원 PCE(JCXFEMD)와 PCE(PCECTPIMD). 1번 탭 '물가가 다시 붙나'의 앞으로(12/7)
async function fetchSep(key: string) {
  const y = new Date().getFullYear();
  const yrs = (s: readonly (readonly [string, number | null])[]) => s.filter(([, v]) => v != null).map(([d, v]) => [+d.slice(0, 4), v]);
  const [md, lr, core, pce] = await Promise.all([fetchSeries("FEDTARMD", key, `${y - 1}-01-01`), fetchSeries("FEDTARMDLR", key, `${y - 2}-01-01`),
    fetchSeries("JCXFEMD", key, `${y - 1}-01-01`).catch(() => []), fetchSeries("PCECTPIMD", key, `${y - 1}-01-01`).catch(() => [])]);
  const last = lr.filter(([, v]) => v != null).at(-1);
  return { years: yrs(md), longRun: last?.[1] ?? null, date: last?.[0] ?? null, corePce: yrs(core), pce: yrs(pce) };
}
// 2번 경기 탭 급락 조건 점검(문남중, 영상 표 9줄) 중 다른 묶음에 없는 것
const CYCLE: Record<string, string> = {
  SAHM: "SAHMREALTIME", // 삼의 법칙(실시간, %p), 월별
  USGDP: "A191RL1Q225SBEA", // 실질 GDP 성장률(전기비 연율, %), 분기
  T10Y3M: "T10Y3M", // 10년 − 3개월 금리차(%p), 일별
  T10Y2Y: "T10Y2Y", // 10년 − 2년 금리차(%p), 일별
  CCC: "BAMLH0A3HYC", // CCC 이하 등급 스프레드(ICE BofA OAS, %p, 최근 3년치만 있다), 일별
};
const CYCLE_START = "2018-01-01";
// 화면은 최근 2년만 그리고 1년 범위를 계산하므로 3년치면 된다
const macroStart = () => new Date(Date.now() - 3 * 365 * 86400000).toISOString().slice(0, 10);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function fetchSeries(id: string, key: string, start?: string) {
  const url = new URL("https://api.stlouisfed.org/fred/series/observations");
  url.searchParams.set("series_id", id);
  url.searchParams.set("api_key", key);
  url.searchParams.set("file_type", "json");
  if (start) url.searchParams.set("observation_start", start);
  // FRED는 키마다 1분 120번까지. 화면이 이 함수를 한꺼번에 여러 번 부르다 걸리면 429를 준다(12/16 macro 전체가 실패해 1번 칸이 물가 두 줄만 남음).
  // 429면 2초, 4초 쉬고 두 번까지 다시 받는다
  let res = await fetch(url);
  for (let wait = 2000; res.status === 429 && wait <= 4000; wait *= 2) {
    await res.body?.cancel();
    await new Promise((r) => setTimeout(r, wait));
    res = await fetch(url);
  }
  if (!res.ok) {
    const detail = await res.json().then((j) => j.error_message).catch(() => "");
    throw new Error(`FRED ${id} ${res.status} ${detail ?? ""}`.trim());
  }
  const json = await res.json();
  // 휴일 등 값이 없는 날은 "." → null
  return (json.observations as { date: string; value: string }[]).map(
    (o) => [o.date, o.value === "." ? null : Number(o.value)] as const,
  );
}

// 클리블랜드 연은 물가 나우캐스트(매 영업일 갱신하는 모형 추정, 키 없음). 파일 둘이 각 7MB 넘어 6시간 동안 함수 안에 들고 있는다.
// 돌려주는 모양: { asOf: "YYYY-MM-DD", months: { "YYYY-MM": { CPI: {mom, yoy}, CORECPI, PCE, COREPCE } } } (실제 값이 아직 없는 달만)
const NOWCAST_URL = "https://www.clevelandfed.org/-/media/files/webcharts/inflationnowcasting/nowcast_";
const NOWCAST_NAME: Record<string, string> = { "CPI Inflation": "CPI", "Core CPI Inflation": "CORECPI", "PCE Inflation": "PCE", "Core PCE Inflation": "COREPCE" };
type NowRow = { chart: { _comment?: string; subcaption: string }; dataset: { seriesname: string; data: { value?: string }[] }[] };
let nowcastMemo: { at: number; v: unknown } | null = null;
async function fetchNowcast() {
  if (nowcastMemo && Date.now() - nowcastMemo.at < 6 * 3600000) return nowcastMemo.v;
  const get = async (k: string) => {
    const res = await fetch(`${NOWCAST_URL}${k}.json?sc_lang=en`, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`nowcast ${k} ${res.status}`);
    return (await res.json()) as NowRow[];
  };
  const [mo, yr] = await Promise.all([get("month"), get("year")]);
  const last = (r: NowRow | undefined, name: string) => {
    const d = r?.dataset.find((x) => x.seriesname === name)?.data ?? [];
    const v = d.at(-1)?.value;
    return v == null || v === "" ? null : Math.round(Number(v) * 1000) / 1000;
  };
  const months: Record<string, Record<string, { mom: number | null; yoy: number | null }>> = {};
  let asOf: string | null = null;
  for (const r of mo.slice(-3)) {
    const [y, m] = r.chart.subcaption.split("-"), ym = `${y}-${m.padStart(2, "0")}`;
    if (last(r, "Actual PCE Inflation") != null || last(r, "Actual CPI Inflation") != null) continue;
    const ry = yr.find((x) => x.chart.subcaption === r.chart.subcaption);
    months[ym] = Object.fromEntries(Object.entries(NOWCAST_NAME).map(([n, k]) => [k, { mom: last(r, n), yoy: last(ry, n) }]));
    asOf = (r.chart._comment || "").slice(0, 10) || asOf;
  }
  const v = Object.keys(months).length ? { asOf, months } : null;
  nowcastMemo = { at: Date.now(), v };
  return v;
}

// 국채 3개월, 2년, 10년: FRED는 재무부가 그날 저녁 올린 값을 하루 늦게 옮긴다(12/24 사용자: 정말 최신이 맞나). 같은 값의 원본인 재무부 표에서 FRED에 아직 없는 날만 잇는다
const TREASURY: Record<string, string> = { DGS3MO: "3 Mo", DGS2: "2 Yr", DGS10: "10 Yr" };
async function fetchTreasury() {
  const y = new Date().getUTCFullYear();
  const res = await fetch(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`, {
    headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`재무부 ${res.status}`);
  const [head, ...rows] = (await res.text()).trim().split(/\r?\n/).map((l) => l.split(",").map((c) => c.replaceAll('"', "")));
  return Object.fromEntries(Object.entries(TREASURY).map(([k, name]) => {
    const i = head.indexOf(name);
    return [k, rows.slice(0, 10).map((r) => [r[0].replace(/^(\d+)\/(\d+)\/(\d+)$/, "$3-$1-$2"), Number(r[i])] as const).filter(([, v]) => i > 0 && v > 0)];
  }));
}

async function fetchYahoo(sym: string, start: string) {
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5y&interval=1d`, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  if (!res.ok) throw new Error(`yahoo ${sym} ${res.status}`);
  const r = (await res.json())?.chart?.result?.[0];
  const ts: number[] = r?.timestamp ?? [], cl: (number | null)[] = r?.indicators?.quote?.[0]?.close ?? [], off: number = r?.meta?.gmtoffset ?? 0;
  // 거래소 시간대로 날짜를 정한다. 마지막 줄은 오늘 장중 값일 수 있다
  const m = new Map<string, number>();
  ts.forEach((t, i) => { const v = cl[i]; if (v != null) m.set(new Date((t + off) * 1000).toISOString().slice(0, 10), Math.round(v * 1000) / 1000); });
  const out = [...m].filter(([d]) => d >= start).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (out.length < 100) throw new Error(`yahoo ${sym} 자료 ${out.length}일뿐`);
  return out;
}

// 최근 FOMC 결정: 연준 통화정책 보도자료 RSS에서 가장 최근 'FOMC statement' → 발표문의 기준금리 범위 문장(키 없음, 1시간 메모)
// "raise the target range for the federal funds rate by 1/4 percentage point to 4 to 4-1/4 percent" → { d, lo: 4, hi: 4.25 }
const frac = (s: string) => { const [w, f] = s.split("-"); let v = Number(w); if (f) { const [a, b] = f.split("/").map(Number); v += a / b; } return v; };
let fomcMemo: { at: number; v: unknown } | null = null;
async function fetchFomc() {
  if (fomcMemo && Date.now() - fomcMemo.at < 3600000) return fomcMemo.v;
  const rss = await (await fetch("https://www.federalreserve.gov/feeds/press_monetary.xml")).text();
  const item = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]).find((x) => /FOMC statement/i.test(x));
  const link = item?.match(/https:\/\/www\.federalreserve\.gov\/newsevents\/pressreleases\/monetary(\d{8})a\.htm/);
  if (!link) return null;
  const page = (await (await fetch(link[0])).text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const m = page.match(/target range for the federal funds rate[^.]*?(?:at|to) (\d+(?:-\d+\/\d+)?) to (\d+(?:-\d+\/\d+)?) percent/);
  if (!m) return null;
  const d = link[1], v = { d: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, lo: frac(m[1]), hi: frac(m[2]), url: link[0] };
  fomcMemo = { at: Date.now(), v };
  return v;
}

// 지난 발표일(오늘 전 가장 최근)과 다음 발표일(오늘 이후 가장 가까운). 없으면 null. 못 받아도 자료는 그대로 준다.
async function releaseDates(id: number, key: string) {
  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 70 * 86400000).toISOString().slice(0, 10);
  const url = new URL("https://api.stlouisfed.org/fred/release/dates");
  url.searchParams.set("release_id", String(id));
  url.searchParams.set("api_key", key);
  url.searchParams.set("file_type", "json");
  url.searchParams.set("realtime_start", from);
  url.searchParams.set("realtime_end", "9999-12-31");
  url.searchParams.set("include_release_dates_with_no_data", "true");
  url.searchParams.set("sort_order", "asc");
  url.searchParams.set("limit", "20");
  try {
    const res = await fetch(url);
    if (!res.ok) return { next: null, last: null };
    const json = await res.json();
    const ds = (json.release_dates as { date: string }[]).map((x) => x.date);
    return { next: ds.find((x) => x >= today) ?? null, last: ds.filter((x) => x < today).at(-1) ?? null };
  } catch {
    return { next: null, last: null };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await auth.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "로그인이 필요합니다" }), {
        status: 401,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    // 비밀값을 넣을 때 따옴표·공백이 같이 들어가도 동작하도록 앞뒤를 떼어낸다
    const key = Deno.env.get("FRED_API_KEY")?.trim().replace(/^["']|["']$/g, "");
    if (!key) throw new Error("FRED_API_KEY 비밀값이 없습니다");
    const body = await req.json().catch(() => ({}));
    const risk = body?.risk === true, price = body?.price === true, macro = body?.macro === true, cycle = body?.cycle === true;
    const start = /^\d{4}-\d{2}-\d{2}$/.test(body?.start ?? "")
      ? body.start
      : risk ? RISK_START : price ? PRICE_START : macro ? macroStart() : cycle ? CYCLE_START : undefined;
    const table = body?.lead === true ? LEAD : risk ? RISK : price ? PRICE : macro ? MACRO : cycle ? CYCLE : RATES;
    const ids = Object.keys(table);

    const [all, rel, sep, nowcast, yahoo, fomc, tsy] = await Promise.all([
      Promise.all(ids.map((id) => fetchSeries(table[id], key, start))),
      price
        ? Promise.all(Object.entries(RELEASES).map(async ([k, n]) => [k, await releaseDates(n, key)] as const))
        : Promise.resolve(null),
      price ? fetchSep(key).catch(() => null) : Promise.resolve(null),
      price ? fetchNowcast().catch((e) => { console.error("나우캐스트 실패:", String(e)); return null; }) : Promise.resolve(null),
      macro
        ? Promise.all(Object.entries(YAHOO).map(([k, sym]) =>
          fetchYahoo(sym, start!).then((v) => [k, v] as const).catch((e) => { console.error("야후 실패:", String(e)); return null; })))
        : Promise.resolve(null),
      macro ? fetchFomc().catch((e) => { console.error("FOMC 발표문 실패:", String(e)); return null; }) : Promise.resolve(null),
      macro ? fetchTreasury().catch((e) => { console.error("재무부 실패:", String(e)); return null; }) : Promise.resolve(null),
    ]);
    // 야후를 받았으면 FRED 값 대신 쓴다
    const src: Record<string, string> = {};
    for (const y of yahoo ?? []) {
      const k = y ? ids.indexOf(y[0]) : -1;
      if (y && k >= 0) { all[k] = y[1]; src[y[0]] = y[0] === "DOLLAR" ? "DXY" : "yahoo"; }
    }

    for (const [id, rows] of Object.entries(tsy ?? {})) {
      const k = ids.indexOf(id), last = all[k]?.filter(([, v]) => v != null).at(-1)?.[0] ?? "";
      const add = rows.filter(([d]) => d > last).sort((a, b) => (a[0] < b[0] ? -1 : 1));
      if (last && add.length) all[k] = [...all[k].filter(([d]) => d <= last), ...add];
    }

    // 날짜를 하나로 맞춘 표: dates[i]일 때 각 금리 값
    const dates = [...new Set(all.flatMap((s) => s.map(([d]) => d)))].sort();
    const index = new Map(dates.map((d, i) => [d, i]));
    const series: Record<string, (number | null)[]> = {};
    ids.forEach((id, k) => {
      const arr = new Array(dates.length).fill(null);
      for (const [d, v] of all[k]) arr[index.get(d)!] = v;
      series[id] = arr;
    });

    const out: Record<string, unknown> = { dates, series };
    // releases는 다음 발표일(예전 모양 그대로), releasesLast는 지난 발표일
    if (rel) { out.releases = Object.fromEntries(rel.map(([k, r]) => [k, r.next])); out.releasesLast = Object.fromEntries(rel.map(([k, r]) => [k, r.last])); }
    if (sep) out.sep = sep;
    if (nowcast) out.nowcast = nowcast;
    if (macro) { out.src = src; if (fomc) out.fomc = fomc; }
    return new Response(JSON.stringify(out), {
      headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "max-age=3600" },
    });
  } catch (e) {
    // 키 값은 남기지 않고 길이만 남긴다(정상 키는 32자)
    console.error("fred-rates 실패:", String((e as Error).message ?? e), "키 길이:", Deno.env.get("FRED_API_KEY")?.length ?? 0);
    return new Response(JSON.stringify({ error: String((e as Error).message ?? e) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
