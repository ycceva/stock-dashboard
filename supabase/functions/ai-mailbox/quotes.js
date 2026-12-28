// 주제를 열 때 찍는 시세와, 첫 판정 뒤에 여는 자료 묶음(순수 계산과 받기. 시험 tests/ai-mailbox.test.mjs)
//  - 한국은 네이버 일봉(야후의 한국 일봉은 등락률이 틀린다), 미국은 야후 일봉. 장중에는 마지막 봉이 지금 값이다
//  - 네이버 일봉의 마지막 값은 저녁 8시까지의 시간외(거래소 애프터마켓) 값이라 정규장 종가와 다르다(12/28 확인, 1~3%). NOTE로 둘에게 알린다
//  - 지수 대비는 한국은 코스피, 미국은 S&P500과 견준다(관심 목록에 코스닥 구분이 없다)
const H = 3600_000, N = 21;
const UA = { "User-Agent": "Mozilla/5.0 (stock-dashboard ai mailbox)" };
export const INDEX = [{ mk: "KR", c: "KOSPI", n: "코스피" }, { mk: "KR", c: "KOSDAQ", n: "코스닥" }, { mk: "US", c: "^GSPC", n: "S&P500" }, { mk: "US", c: "^IXIC", n: "나스닥" }];
export const NOTE = "연 시각에 서버가 찍은 값이다. 한국 종목은 저녁 8시까지의 시간외 거래가 들어가 정규장 종가와 1~3% 다를 수 있다. 지수는 정규장 값이다. 정규장 종가를 쓸 때는 그렇다고 적는다.";
const BASE = { KR: "KR:KOSPI", US: "US:^GSPC" };
const kstYmd = (t) => new Date(t + 9 * H).toISOString().slice(0, 10).replaceAll("-", "");
const r1 = (x) => Math.round(x * 10) / 10;

export const urlOf = (s, now) => s.mk === "KR"
  ? `https://fchart.stock.naver.com/siseJson.nhn?symbol=${s.c}&requestType=1&startTime=${kstYmd(now - 50 * 24 * H)}&endTime=${kstYmd(now)}&timeframe=day`
  : `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s.c)}?range=3mo&interval=1d`;

// 받은 글 → [[날짜, 종가]] 최근 21개
export function parse(mk, text) {
  if (mk === "KR") return [...text.matchAll(/\["(\d{8})",\s*[\d.]+,\s*[\d.]+,\s*[\d.]+,\s*([\d.]+),/g)].map((m) => [`${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6)}`, +m[2]]).slice(-N);
  const r = JSON.parse(text)?.chart?.result?.[0], q = r?.indicators?.quote?.[0]?.close ?? [];
  return (r?.timestamp ?? []).map((t, i) => [new Date((t + (r.meta.gmtoffset ?? 0)) * 1000).toISOString().slice(0, 10), q[i] == null ? null : Math.round(q[i] * 100) / 100]).filter((b) => b[1] != null).slice(-N);
}
const back = (bars, n) => (bars.length > n ? r1((bars.at(-1)[1] / bars.at(-1 - n)[1] - 1) * 100) : null);
export const quote = (bars) => ({ px: bars.at(-1)[1], d: bars.at(-1)[0], d1: back(bars, 1), d5: back(bars, 5), d20: back(bars, 20), bars });

// 관심종목과 지수를 한꺼번에. 못 받은 종목은 miss에 이름을 남긴다
export async function snapshot(stocks, now, get = (u) => fetch(u, { headers: UA, signal: AbortSignal.timeout(8000) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); })) {
  const all = [...INDEX, ...stocks], q = {}, miss = [];
  for (let i = 0; i < all.length; i += 12) await Promise.all(all.slice(i, i + 12).map(async (s) => {
    try { q[`${s.mk}:${s.c}`] = quote(parse(s.mk, await get(urlOf(s, now)))); } catch { miss.push(s.n); }
  }));
  return { at: new Date(now).toISOString(), q, miss };
}

// 첫 판정 전에 보이는 시세: 지수와 관심종목의 값과 등락만
export const brief = (Q, stocks) => ({ at: Q.at, note: NOTE, miss: Q.miss, list: [...INDEX, ...stocks].flatMap((s) => { const q = Q.q?.[`${s.mk}:${s.c}`]; return q ? [{ c: s.c, n: s.n, px: q.px, d: q.d, d1: q.d1 }] : []; }) });

// 첫 판정 뒤에 보이는 자료 묶음. D = {fish(data/fish.json), events, reports}. 없는 자료는 없다고 적는다
export function pack(stocks, Q, D) {
  return stocks.map((s) => {
    const q = Q.q?.[`${s.mk}:${s.c}`], b = Q.q?.[BASE[s.mk]], f = D.fish?.[s.mk.toLowerCase()]?.fish?.find((x) => x.c === s.c);
    const vs = (k) => (q?.[k] != null && b?.[k] != null ? r1(q[k] - b[k]) : null);
    return {
      c: s.c, n: s.n, why: s.story?.why ?? null, on: s.story?.on ?? [], off: s.story?.off ?? [],
      price: q ? { px: q.px, d1: q.d1, d5: q.d5, d20: q.d20, vsIndex5: vs("d5"), vsIndex20: vs("d20"), index: s.mk === "KR" ? "코스피" : "S&P500", bars: q.bars } : "없음",
      flow: f?.ftxt?.length ? { asof: D.fish[s.mk.toLowerCase()].asof?.flow, text: f.ftxt } : "없음",
      profitForecast: f?.cons ? { asof: f.consAt ?? f.at, month1: f.cons.m1, month3: f.cons.m3, note: "이익 전망이 한 달, 석 달 새 바뀐 폭(%)" } : "없음",
      events: (D.events ?? []).filter((e) => e.stk?.c === s.c).map((e) => ({ d: e.event_date, end: e.end_date, title: e.title, so: e.stk.so, src: e.stk.url ?? e.stk.src })),
      reports: (D.reports ?? []).filter((r) => r.code === s.c).slice(0, 5).map((r) => ({ d: r.d, broker: r.broker, title: r.title, op: r.op, goal: r.goal, brief: r.brief || r.sum })),
    };
  });
}
