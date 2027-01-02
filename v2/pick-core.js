// ★ 섹터 판정과 미인주(최종 설계 3.3): 섹터의 자리, 네 판정, 거르기, 업사이드, 지금 값이 비싼가. 계산만 한다. 이야기와 인수·합병 확인은 글쓴이(AI)가 기사와 공시를 붙여 한다
//  숫자 문턱은 시험하지 않은 시작값이다. 업사이드는 시험한 적 없는 식이라 확률이 아니다. 모르면 비운다
(function (root) {
  'use strict';
  const num = x => typeof x === 'number' && Number.isFinite(x), r1 = x => Math.round(x * 10) / 10, med = a => { const b = a.filter(num).sort((x, y) => x - y), k = b.length >> 1; return b.length ? (b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2) : null; };
  // 섹터마다 재는 것(3.3). 실물은 한국 수출물량만 있다. 없는 섹터는 ‘확인 못 함’이다
  const TYPE = { 'AI HW': '실물형', 광네트워크: '실물형', '전력 ESS 원전': '실물형', 사이버보안: '계약형', 'AI SW': '계약형', 우주: '계약형', 양자: '사건형', 'AI 바이오': '사건형', '피지컬 AI': '사건형' };
  const REAL = { 'AI HW': ['semiVol', 'volPcb', 'volSemieq'], 광네트워크: ['volComm'], '전력 ESS 원전': ['volPower', 'volBatt', 'volCable'] };
  // 업황을 타는 회사는 이익 배수로 재지 않는다(이익이 가장 좋을 때 배수가 가장 낮다). AI HW와 전지는 업황형으로 보고, 아래는 예외다. 목록은 사람이 붙인다
  const STEADY = new Set(['NVDA', 'AVGO', 'MRVL', 'ANET', 'ARM', 'TSM', 'VRT', 'ALAB', 'CRDO']), CYCLIC = new Set(['006400', '373220', '247540', '003670', '066970', '051910', '096770']);
  const cyclic = (c, sec) => CYCLIC.has(c) || (sec === 'AI HW' && !STEADY.has(c));
  const STOCK = { 'AI HW': 'elecStock' };   // 재고(전자업종 전체). 수출이 늘어도 재고가 함께 쌓이면 실물이 확인된 것이 아니라 혼조다(3.3 ‘재고도 늘어남’)
  //  실물: 그 섹터의 수출물량 가운데 절반 넘게 1년 전보다 늘었나. 낡은 값은 모름이다. true, false, null(모름), '혼조'
  function real(sec, m, F) { const K = m === 'kr' && REAL[sec]; if (!K) return null; const L = K.map(k => (F[k] && !F[k].old ? F[k].v : null)); if (L.some(x => x == null)) return null; const up = L.filter(x => x > 0).length * 2 > L.length, s = STOCK[sec] && F[STOCK[sec]]; return up && STOCK[sec] ? (!s || s.old ? null : s.v > 0 ? '혼조' : true) : up; }
  // ahead: 주가가 앞섬(20거래일 +20% 이상 또는 20주선보다 25% 이상 위). 미국은 앞섰다는 까닭으로 기다리지 않는다
  function verdict(m, s, re) {
    const est = s.estN >= 3 ? s.estUp / s.estN >= .5 : null, ahead = s.chg4 >= 20 || s.vs20w >= 25 ? true : num(s.chg4) && num(s.vs20w) ? false : null, good = re === true;   // chg4 20거래일 등락의 가운데 값. 모르면 과하지 않다고 하지 않는다
    const v = m === 'kr' && ahead && (good || est === true) ? '눌림목 대기' : good && est === true && ahead !== null ? '매수 준비' : good || est === true ? '실적 확인' : '길게 지켜봄';
    return { v, real: re, est, ahead, chase: v === '길게 지켜봄' && s.rel13 > 20 };   // chase: 이익 전망 없이 뛴 것. 따라 사지 않는다
  }
  // ── 거르기(코드가 하는 1번). 이유를 모두 남긴다 ──
  //  c {m1, m3 이익 전망의 한 달·석 달 변화 %}, e 이익 전망 {해: [평균, 최저, 최고]}, f 분기 실적
  //  올해(실적이 아직 안 나온 첫 해)와 바로 다음 해. 한 해라도 비면 그다음 해를 당겨 쓰지 않는다. want 이익 전망의 변화를 잰 해와도 같아야 한다
  const years = (e, want = null) => { const Y = Object.keys(e || {}).filter(y => num(e[y]?.[0])).sort(); if (Y.length < 2) return Y; const [a, b] = Y, n = `${+a.slice(0, 4) + 1}${a.slice(4)}`; return b !== n || (want && b !== String(want)) ? [] : [a, b]; };
  function beats(m, f) {
    if (m === 'us') { const L = (f?.s || []).slice(-2); return L.length < 2 ? { ok: null, why: '최근 두 분기의 예상치를 못 받음' } : { ok: L.every(x => x[1] >= x[2]), why: `최근 두 분기 실적이 예상 ${L.every(x => x[1] >= x[2]) ? '이상' : '아래인 때가 있음'}` }; }
    const q = Object.keys(f?.q || {}).sort(), y = k => `${+k.slice(0, 4) - 1}${k.slice(4)}`, L = q.slice(-2).map(k => (f.q[y(k)] ? f.q[k][1] > f.q[y(k)][1] : null)); if (!q.length || L.at(-1) == null) return { ok: null, why: '1년 전 분기 실적을 못 받음' };
    return { ok: L.some(x => x === false) ? false : true, one: L[0] == null, why: L.some(x => x === false) ? '영업이익이 1년 전보다 준 분기가 있음(국내 기준)' : `영업이익이 1년 전보다 늘었음(국내 기준${L[0] == null ? ', 마지막 한 분기만 확인' : ', 두 분기'})` };
  }
  function screen(m, { c, e, f, want }) {
    const no = [], un = [], Y = years(e, want), b = beats(m, f); if (!num(c?.m3) || !num(c?.m1)) un.push('이익 전망의 변화를 못 받음'); else { if (c.m3 < 5) no.push(`이익 전망이 석 달 새 ${r1(c.m3)}%`); if (c.m1 < 0) no.push('최근 한 달 이익 전망이 꺾임'); }
    if (Y.length < 2) un.push('올해와 내년 이익 전망이 다 있지 않음'); else if (!(e[Y[0]][0] > 0 && e[Y[1]][0] > e[Y[0]][0])) no.push('올해와 내년 모두 흑자이고 늘어나는 것이 아님'); if (b.ok === false) no.push(b.why); if (b.ok == null) un.push(b.why);
    return { ok: !no.length && !un.length, no, un, note: b.why, one: !!b.one };
  }
  // ── 업사이드: 다음 회계연도 말까지. 배수 = 주가 ÷ 올해 이익. ref 미국은 섹터의 가운데 배수, 국내는 그 회사의 지난 3년 가운데 ──
  function upside(m, { px, e, ref, cyc, want }) {
    const Y = years(e, want); if (cyc) return { no: '업황을 타는 회사라 재지 않음' }; if (!(px > 0) || Y.length < 2) return { no: '주가나 이익 전망을 못 받음' }; const a = e[Y[0]][0], [b, lo, hi] = e[Y[1]]; if (!(a > 0) || !(b > 0)) return { no: '적자라 재지 않음' };
    const pe = px / a; if (pe > 100) return { no: '지금 배수가 100배를 넘어 재지 않음' }; const up = (eps, x) => Math.round((eps * x / px - 1) * 100), mid = num(ref) && ref > 0 ? Math.min(pe, (pe + ref) / 2) : null;
    return { y: [Y[0], Y[1]], eps: [a, b], pe: r1(pe), ref: num(ref) ? r1(ref) : null, best: num(hi) ? up(hi, pe) : null, base: mid == null ? null : up(b, mid), worst: up(m === 'kr' ? b * .8 : num(lo) ? lo : b * .8, pe * 2 / 3), broken: -33, lowBy: m === 'kr' || !num(lo) ? '평균보다 20% 낮게' : '최저 전망' };
  }
  // 지금 비싼가: 지금 값이 이미 기대하는 연 성장률을 거꾸로 낸다. 3년 뒤에도 기준 배수를 받을 때와 배수가 3분의 1 낮아질 때
  function value({ px, e, ref, cyc, want }) {
    const Y = years(e, want); if (cyc) return { v: '따로 봄', why: '업황을 타는 회사' }; if (!(px > 0) || Y.length < 2 || !num(ref) || ref <= 0) return { v: '계산 전', why: '주가, 이익 전망, 기준 배수 가운데 못 받은 것이 있음' }; const a = e[Y[0]][0], b = e[Y[1]][0]; if (!(a > 0)) return { v: '따로 봄', why: '적자' };
    const need = p => (Math.cbrt(px / a * 1.1 ** 3 / p) - 1) * 100, g = (b / a - 1) * 100, n1 = need(ref), n2 = need(ref * 2 / 3); return { v: g > n2 ? '여유 있음' : g > n1 ? '적당' : '비쌈', need: r1(n1), hard: r1(n2), grow: r1(g) };
  }
  const perKr = f => { if (num(f?.p3)) return f.p3; const Y = Object.keys(f?.y || {}).sort().filter(y => !(f.ye || []).includes(y) && f.y[y][1] > 0).slice(-3); return Y.length >= 2 ? med(Y.map(y => f.y[y][1])) : null; };
  // ── 하나로. S: v2_sets의 마지막 판 {sector.kr, sector.us, px.kr, px.us, est.us, eps.kr, fin.kr, fin.us, news.kr, news.us}. F: 판정의 facts ──
  //  px {종목: [주가, 13주 동안 시장보다 %, 20거래일 등락 %, 20주선 대비 %, 이익 전망 한 달 %, 석 달 %, 섹터, 이름, 전망의 해, 어장 안 1]}
  function board(S, F) {
    const sectors = {}, pass = [], near = []; for (const m of ['kr', 'us']) {
      for (const [n, s] of Object.entries(S[`sector.${m}`] || {})) (sectors[n] ||= { type: TYPE[n] || null })[m] = { ...s, ...verdict(m, s, real(n, m, F || {})) };
      const P = S[`px.${m}`] || {}, E = m === 'kr' ? S['eps.kr'] || {} : S['est.us'] || {}, FN = S[`fin.${m}`] || {}, NW = S[`news.${m}`] || {}, mid = {};
      for (const n of Object.keys(TYPE)) { const L = Object.entries(P).filter(([, p]) => p[6] === n && p[9] !== 0).map(([c, p]) => { const Y = years(E[c]), a = Y.length && E[c][Y[0]][0]; return a > 0 && p[0] / a < 200 ? p[0] / a : null; }).filter(num); mid[n] = L.length >= 5 ? med(L) : null; }   // 견줄 회사가 다섯이 안 되면 기준 배수를 내지 않는다(3.3)
      for (const [c, p] of Object.entries(P)) {
        if (p[9] === 0 || !(p[0] > 0)) continue; const sec = p[6], want = m === 'kr' ? p[8] : null, r = screen(m, { c: { m1: p[4], m3: p[5] }, e: E[c], f: FN[c], want }); if (r.no.length > 1 || (r.no.length && r.un.length)) continue; const ref = m === 'kr' ? perKr(FN[c]) : mid[sec], cyc = cyclic(c, sec), x = { c, m, n: p[7], sec, px: p[0], rel13: p[1], gap20w: p[3], m1: p[4], m3: p[5], why: r.note, one: r.one, up: upside(m, { px: p[0], e: E[c], ref, cyc, want }), value: value({ px: p[0], e: E[c], ref, cyc, want }), news: NW[c] || [], deal: (NW[c] || []).some(z => z[0] === '인수·합병') };
        if (r.ok) pass.push(x); else if (r.no.length + r.un.length === 1) near.push({ c, m, n: p[7], sec, miss: [...r.no, ...r.un][0] });
      }
    }
    //  이익 전망이 퍼지는 섹터의 것을 먼저 본다. 점수로 더하지 않고, 이 순서는 읽는 차례일 뿐이다
    const spread = x => { const s = sectors[x.sec]?.[x.m]; return s?.estN ? s.estUp / s.estN : 0; }; pass.sort((a, b) => spread(b) - spread(a) || b.m3 - a.m3); return { sectors, pass, near: near.slice(0, 20) };
  }
  const api = { TYPE, REAL, STEADY, CYCLIC, cyclic, real, verdict, beats, screen, upside, value, perKr, board, med };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PickCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
