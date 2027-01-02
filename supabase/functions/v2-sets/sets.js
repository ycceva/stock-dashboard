// 날마다 쌓을 묶음을 만든다(최종 설계 7절 1번). 받은 파일의 모양과 값을 확인하고, 이상한 종목은 빼고 까닭을 남긴다. 시험은 tests/v2-sets.test.mjs
const day = (s) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s), num = (x) => typeof x === "number" && Number.isFinite(x), isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d);
const need = (ok, why) => { if (!ok) throw new Error(why); }, pick = (o, f) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => f(v, k)));
const age = (d, today) => (Date.parse(today) - Date.parse(d)) / 864e5;

// 주체별 수급. 장이 선 날만. 지수나 종목 어느 쪽만 온 날도 받은 것은 쌓는다(나머지는 다음 판이 채운다)
export function invest(inv, open, src = "KRX") {
  const out = Object.entries(inv || {}).filter(([d]) => isDay(d)).map(([d, v]) => ({ k: "kr.invest", d, src, v: pick(v, (x, c) => /^(KOSPI|\d[\dA-Z]{5})$/.test(c) && Array.isArray(x) && x.length === 3 && x.every(num) && x.every((n) => Math.abs(n) < 2e5)) })).filter((s) => Object.keys(s.v).length);
  need(out.length, "수급이 비었다"); for (const s of out) need(open("kr", s.d), `휴장으로 아는 ${s.d}에 수급이 있다`); return out;
}
// 이익 전망. 평균은 꼭 있고 최저·최고는 비어 있을 수 있다. 평균이 그 사이에 없으면 그 종목은 뺀다
const est1 = (n) => (v) => Array.isArray(v) && v.length === n && num(v[0]) && v[0] !== 0 && (v[1] === null && v[2] === null || num(v[1]) && num(v[2]) && v[1] <= v[0] + 0.01 && v[0] <= v[2] + 0.01);
export function estimates(est, today, src = { kr: "와이즈리포트", us: "야후" }) {
  need(est?.at && isDay(est.at), "이익 전망을 받은 날이 없다"); need(est.at === today, `이익 전망이 ${est.at} 것이다`);
  const one = (m, key, n) => ({ k: `est.${m}`, d: est.at, src: src[m], v: pick(Object.fromEntries(Object.entries(est[m] || {}).map(([c, y]) => [c, pick(y, (v, k) => key.test(k) && est1(n)(v))])), (y) => Object.keys(y).length) });
  const out = [one("kr", /^\d{4}$/, 3), one("us", /^\d{4}-\d\d$/, 4), { ...one("eps", /^\d{4}$/, 3), k: "eps.kr", src: src.kr }].filter((s) => Object.keys(s.v).length); need(out.some((s) => s.k === "est.kr") && out.some((s) => s.k === "est.us"), `이익 전망이 한쪽뿐이다(${out.map((s) => s.k).join() || "없음"})`); return out;
}
// 섹터와 종목의 자리. 셈법은 지금 화면과 같다(fish-core.js의 breadth, bySector). 어장 기준을 넘은 종목(in)만 세고, 내 관심종목인지는 넣지 않는다
//  wk 주봉 {나라: {종목: [[yymmdd, 시, 고, 저, 종, 거래량]]}}, ix 지수 {나라: [[날짜, 종가]]}. 13주 동안 시장보다 얼마나 더 올랐나와 4주 등락은 여기서 낸다. 이익 전망의 변화(cons)는 어장이 받은 것이다
//  rev 국내 이익 전망의 변화 {종목: [해, 한 달, 석 달]}(scan_log.py). 어장의 cons는 해가 바뀌면 보는 해가 달라져 국내에는 쓰지 않는다. rev를 못 받으면 비운다
//  tab 일봉 종가 {나라: {d: [yyyymmdd], c: {종목: [종가]}}}(fish_day.json). 4주가 아니라 20거래일 등락을 낸다. J 휴장일과 마지막 장(judge-core.js), now 지금
//  px는 어장 기준 밖으로 나간 종목도 종가를 이어 쌓는다(마지막 칸 0). 가상 경로에서 명단 탈락 때문에 결과가 사라지지 않게 하려는 것이다. 후보와 섹터 계산에는 쓰지 않는다
export function sectors(fish, F, today, wk = {}, ix = {}, rev = null, tab = {}, J = null, now = null) {
  need(fish?.kr && fish?.us && fish.intraday === false, "어장 파일이 없거나 장중 값이다"); const out = [], got = String(fish.updated || "");
  for (const m of ["kr", "us"]) {
    const d = day(fish[m].asof?.chart || ""), at = (fish[m].fish || []).reduce((a, f) => (f.at > a ? f.at : a), ""), all = (fish[m].fish || []).filter((f) => f.at === at && num(f.px) && f.px > 0), L = all.filter((f) => f.in && num(f.x) && num(f.y));
    if (J) { const last = J.lastSession(m, new Date(now).toISOString()), edge = m === "kr" ? `${d}T15:45` : `${new Date(Date.parse(d + "T00:00:00Z") + 864e5).toISOString().slice(0, 10)}T06:15`; need(J.open(m, d), `${m} 어장의 날짜 ${d}은 휴장으로 아는 날이다`); need(d <= last, `${m} 어장의 ${d}은 아직 끝나지 않은 장이다`); need(got.slice(0, 16) >= edge, `${m} 어장을 ${d} 장이 끝나기 전에 받았다`); }   // 이번에 못 받아 지난 값이 남은 종목은 뺀다
    need(isDay(d) && age(d, today) <= 12, `${m} 어장의 날짜가 ${d || "없음"}이다`); need(L.length >= 30, `${m} 어장이 ${L.length}종목뿐이다`);
    const av = (g, k) => Math.round(g.reduce((a, f) => a + f[k], 0) / g.length * 10) / 10;
    const week = (s) => `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4)}`, asof = (D, t) => { let v = null; for (const [x, c] of D || []) { if (x > t) break; v = c; } return v; }, r1 = (x) => Math.round(x * 10) / 10;
    const move = (c, n) => { const w = wk[m]?.[c]; if (!w || w.length <= n) return [null, null]; const a = w.at(-1 - n), b = w.at(-1), i = asof(ix[m], week(a[0])), j = asof(ix[m], week(b[0])), g = (b[4] / a[4] - 1) * 100; return [r1(g), i > 0 && j > 0 ? r1(g - (j / i - 1) * 100) : null]; };
    const T = tab[m], ti = T?.d?.map(day).indexOf(d) ?? -1, chg20 = (c) => { const v = T?.c?.[c], a = v?.[ti - 20], b = v?.[ti]; return ti >= 20 && a > 0 && b > 0 ? r1((b / a - 1) * 100) : null; };
    const P = Object.fromEntries(all.map((f) => [f.c, [f.px, move(f.c, 13)[1], chg20(f.c), f.gW ?? null, ...(m === "kr" ? [rev?.[f.c]?.[1] ?? null, rev?.[f.c]?.[2] ?? null] : [num(f.cons?.m1) ? r1(f.cons.m1) : null, num(f.cons?.m3) ? r1(f.cons.m3) : null]), f.sec, f.n, m === "kr" ? rev?.[f.c]?.[0] ?? null : null, f.in ? 1 : 0]]));
    const mid = (a) => { const b = a.filter(num).sort((x, y) => x - y), k = b.length >> 1; return b.length ? r1(b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2) : null; };
    out.push({ k: `sector.${m}`, d, src: "어장", v: Object.fromEntries(F.SECS.map((s) => [s, L.filter((f) => f.sec === s)]).filter(([, g]) => g.length).map(([s, g]) => { const b = F.breadth(g), E = g.map((f) => P[f.c][5]).filter(num); return [s, { n: g.length, up: b.upTrend, vs20w: b.vs20w, chart: av(g, "x"), flow: av(g, "y"), rel13: mid(g.map((f) => P[f.c][1])), chg4: mid(g.map((f) => P[f.c][2])), estUp: E.filter((x) => x > 0).length, estN: E.length }]; })) });
    out.push({ k: `px.${m}`, d, src: "어장", v: P });
    out.push({ k: `fish.${m}`, d, src: "어장", v: Object.fromEntries(L.map((f) => [f.c, [f.x, f.y, f.gW ?? null, (f.cw || "").startsWith("상승") ? 1 : 0]])) });
  }
  return out;
}
// 처음 한 번 넣는 지난 값(scan_log.py back). 이익 전망은 달마다의 값이다. 최근 열흘 것은 날마다 받는 쪽이 맡으므로 뺀다
export function past(j, open, today) {
  const old = (d) => isDay(d) && age(d, today) > 10, est = Object.entries(j?.est || {}).filter(([d]) => old(d)).map(([d, v]) => ({ k: "est.kr", d, src: "와이즈리포트", v: pick(Object.fromEntries(Object.entries(v).map(([c, y]) => [c, pick(y, (x, k) => /^\d{4}$/.test(k) && est1(3)(x))])), (y) => Object.keys(y).length) })).filter((s) => Object.keys(s.v).length);
  need(est.length, "지난 이익 전망이 비었다"); return [...invest(pick(j?.inv, (_, d) => old(d)), (m, d) => d < "2024-10-01" || open(m, d)), ...est];   // 휴장일 목록은 2024년 10월부터 있다
}
// 분기 실적은 토요일마다(또는 처음에) 한 묶음, 제목으로 거른 공시와 기사는 날마다. 본문은 쌓지 않는다
export function corp(j, today, full) {
  need(j?.at === today, `실적과 소식이 ${j?.at || "없음"} 것이다`); const q = (v) => v && typeof v === "object" && Object.keys(v.q || {}).length + (v.s || []).length > 0, out = [];
  for (const m of ["kr", "us"]) {
    const f = pick(j.fin?.[m], q), w = Object.fromEntries(Object.entries(j.news?.[m] || {}).map(([c, L]) => [c, L.filter((x) => Array.isArray(x) && x.length === 5 && isDay(x[1]) && x[1] <= today && /^https:\/\//.test(x[3]) && x[2])]).filter(([, L]) => L.length));
    if (full) { need(Object.keys(f).length >= 30, `${m} 분기 실적이 ${Object.keys(f).length}종목뿐이다`); out.push({ k: `fin.${m}`, d: today, src: m === "kr" ? "네이버" : "야후", v: f }); } if (Object.keys(w).length) out.push({ k: `news.${m}`, d: today, src: m === "kr" ? "네이버" : "야후", v: w });
  }
  need(out.length, "실적도 소식도 없다"); return out;
}
