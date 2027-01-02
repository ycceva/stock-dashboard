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
  const out = [one("kr", /^\d{4}$/, 3), one("us", /^\d{4}-\d\d$/, 4)].filter((s) => Object.keys(s.v).length); need(out.length === 2, `이익 전망이 한쪽뿐이다(${out.map((s) => s.k).join() || "없음"})`); return out;
}
// 섹터와 종목의 자리. 셈법은 지금 화면과 같다(fish-core.js의 breadth, bySector). 어장 기준을 넘은 종목(in)만 세고, 내 관심종목인지는 넣지 않는다
export function sectors(fish, F, today) {
  need(fish?.kr && fish?.us && fish.intraday === false, "어장 파일이 없거나 장중 값이다"); const out = [];
  for (const m of ["kr", "us"]) {
    const d = day(fish[m].asof?.chart || ""), at = (fish[m].fish || []).reduce((a, f) => (f.at > a ? f.at : a), ""), L = (fish[m].fish || []).filter((f) => f.in && f.at === at && num(f.x) && num(f.y));   // 이번에 못 받아 지난 값이 남은 종목은 뺀다
    need(isDay(d) && age(d, today) <= 12, `${m} 어장의 날짜가 ${d || "없음"}이다`); need(L.length >= 30, `${m} 어장이 ${L.length}종목뿐이다`);
    const av = (g, k) => Math.round(g.reduce((a, f) => a + f[k], 0) / g.length * 10) / 10;
    out.push({ k: `sector.${m}`, d, src: "어장", v: Object.fromEntries(F.SECS.map((s) => [s, L.filter((f) => f.sec === s)]).filter(([, g]) => g.length).map(([s, g]) => { const b = F.breadth(g); return [s, { n: g.length, up: b.upTrend, vs20w: b.vs20w, chart: av(g, "x"), flow: av(g, "y") }]; })) });
    out.push({ k: `fish.${m}`, d, src: "어장", v: Object.fromEntries(L.map((f) => [f.c, [f.x, f.y, f.gW ?? null, (f.cw || "").startsWith("상승") ? 1 : 0]])) });
  }
  return out;
}
// 처음 한 번 넣는 지난 값(scan_log.py back). 이익 전망은 달마다의 값이다. 최근 열흘 것은 날마다 받는 쪽이 맡으므로 뺀다
export function past(j, open, today) {
  const old = (d) => isDay(d) && age(d, today) > 10, est = Object.entries(j?.est || {}).filter(([d]) => old(d)).map(([d, v]) => ({ k: "est.kr", d, src: "와이즈리포트", v: pick(Object.fromEntries(Object.entries(v).map(([c, y]) => [c, pick(y, (x, k) => /^\d{4}$/.test(k) && est1(3)(x))])), (y) => Object.keys(y).length) })).filter((s) => Object.keys(s.v).length);
  need(est.length, "지난 이익 전망이 비었다"); return [...invest(pick(j?.inv, (_, d) => old(d)), (m, d) => d < "2024-10-01" || open(m, d)), ...est];   // 휴장일 목록은 2024년 10월부터 있다
}
