// ★ 새 시스템의 시장 판정(최종 설계 3.1, 3.2, 4.3): 미국의 새로 사기, 물가와 금리, 경기, 정세의 부담, 세 주체의 수급, 20거래일 뒤의 범위. 계산만 한다
//  한국의 새로 사기와 급락 신호는 judge-core.js가 낸다. 여기 것은 그 판정을 바꾸지 않는다. 숫자 문턱은 모두 시험하지 않은 시작값이다. 모르면 null이고, 모름은 좋음도 나쁨도 아니다
(function (root) {
  'use strict';
  const J = root.JudgeCore || (typeof require !== 'undefined' ? require('./judge-core.js') : null), { addDays } = J, near = (a, b) => Math.abs(a - b) < 1e-9, sum = a => a.reduce((s, x) => s + x, 0), mean = a => sum(a) / a.length, r2 = x => Math.round(x * 100) / 100;
  const mon = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCMonth(t.getUTCMonth() + n); return t.toISOString().slice(0, 10); };

  // ── 지수의 20거래일 뒤(3.2 시장 방향). 지금과 같은 상태였던 날들을 센 것이다(strand/hist.py, 2027-01-02). q 10·25·50·75·90% 자리의 비율, up 오른 비율 %, n 센 날, sep 겹치지 않는 횟수
  //  상태의 정의는 세기 전에 정했다. 코스피: 60일선 위·아래, 20일선 위·아래, 외국인 20거래일 순매수. 미국: 200일선과의 거리 넷
  const WAY = {
    kr: { base: 57, from: '2009년 4월', s: { '아래아래삼': [[.9343, .9656, 1.0091, 1.0351, 1.0728], 57, 275, 49], '아래아래팜': [[.9474, .9818, 1.0123, 1.0406, 1.0719], 61, 1035, 95], '아래위삼': [[.9567, .9764, 1.0019, 1.0361, 1.0621], 54, 135, 31], '아래위팜': [[.9435, .9772, 1.0026, 1.0323, 1.0525], 54, 330, 54], '위아래삼': [[.9523, .9715, 1.0009, 1.025, 1.0547], 51, 319, 57], '위아래팜': [[.952, .9793, 1.0115, 1.0425, 1.0749], 56, 235, 43], '위위삼': [[.9553, .9792, 1.0054, 1.0301, 1.0611], 55, 1488, 119], '위위팜': [[.946, .9808, 1.0107, 1.0464, 1.1071], 59, 533, 69] } },
    us: { base: 63, from: '2000년', s: { '−5% 아래': [[.909, .9639, 1.0147, 1.0572, 1.0872], 58, 1031, 69], '−5~0%': [[.9269, .9623, 1.0054, 1.0419, 1.0652], 53, 848, 88], '0~5%': [[.9622, .9897, 1.0145, 1.0332, 1.0469], 67, 1770, 155], '5% 위': [[.9639, .9887, 1.011, 1.0269, 1.041], 65, 3121, 191] } },
  };
  const US_CRASH = { below: 23, base: 9, sep: 32 };   // S&P 500이 200일선 아래일 때 40거래일 안에 10% 이상 빠진 비율(12/30 시험)
  const CLUES = { 0: 95, 1: 69, 2: 32, 3: 16 };        // 한국 신호 수마다 서로 다른 때 몇 번이었나
  function way(m, key, now) { const s = WAY[m].s[key]; return s && now > 0 ? { now, q: s[0].map(x => Math.round(x * now * (m === 'kr' ? 1 : 10)) / (m === 'kr' ? 1 : 10)), up: s[1], base: WAY[m].base, n: s[2], sep: s[3], state: key, from: WAY[m].from } : null; }
  // 20거래일 뒤의 날짜
  function after(m, d, n) { for (let i = 0; i < n;) { d = addDays(d, 1); if (J.open(m, d)) i++; } return d; }

  // ── 물가와 금리(3.1). 한국과 미국을 따로 ──
  //  turn: 근원물가 전년비의 석 달 변화. 미국은 PCE로 정하고 CPI는 예고다. 더 새 달의 CPI가 반대로 가면 그 달 PCE가 나올 때까지 ‘엇갈림’이다
  const yoy = (s, d) => { const M = new Map(s.map(x => [x[0], x[1]])), a = M.get(d), b = M.get(mon(d, -12)); return a == null || !(b > 0) ? null : (a / b - 1) * 100; };
  const turn = s => { const d = s?.at(-1)?.[0], a = d && yoy(s, d), b = d && yoy(s, mon(d, -3)); return a == null || b == null ? null : { d, v: a, ch: a - b, w: a - b >= .2 - 1e-9 ? '재가속' : a - b <= -.2 + 1e-9 ? '둔화' : '그대로' }; };
  const ago = (s, days) => { const e = s?.at(-1); if (!e) return null; const at = addDays(e[0], -days), L = s.filter(x => x[0] <= at); return L.length && L.at(-1)[0] >= addDays(at, -10) ? e[1] - L.at(-1)[1] : null; };
  //  n거래일 전과의 차이. 줄의 수가 아니라 그 시장의 장이 선 날로 센다. 그날 값이 비었으면 사흘 안의 앞 값을 쓰고, 그것도 없으면 모름이다
  const back = (s, n, m = 'us') => { const e = s?.at(-1); if (!e) return null; let d = e[0]; for (let i = 0; i < n;) { d = addDays(d, -1); if (J.open(m, d)) i++; } const L = s.filter(x => x[0] <= d); return L.length && L.at(-1)[0] >= addDays(d, -4) ? e[1] - L.at(-1)[1] : null; };
  function price({ core, pre, burden, rate20, wide }) {
    const inf = core && pre && !(core.d >= pre.d) && ((core.w === '재가속' && pre.w === '둔화') || (core.w === '둔화' && pre.w === '재가속')) ? '엇갈림' : core?.w ?? null;
    const v = rate20 > 0 && wide === true ? '위험' : inf === '재가속' || burden === true ? '부담' : inf == null || burden == null || wide == null || rate20 == null ? null : inf === '둔화' && rate20 < 0 && !wide ? '완화' : '중립';
    return { v, inf, burden, rate20, wide, weak: rate20 < 0 && wide === true };   // weak: 금리가 내리는데 신용이 벌어짐. 경기 악화 후보
  }

  // ── 경기(3.1). 선행지수의 수준과 석 달 변화, 실물의 석 달 평균. 비중을 정하지 않고 설명에만 쓴다 ──
  const avg3 = (s, d) => { const M = new Map(s.map(x => [x[0], x[1]])), L = [0, -1, -2].map(i => M.get(mon(d, i))); return L.some(x => x == null) ? null : mean(L); };
  function cycle(lead, real) {
    const d = lead?.at(-1)?.[0], a = d && lead.at(-1)[1], b = d && new Map(lead.map(x => [x[0], x[1]])).get(mon(d, -3)), e = real?.at(-1)?.[0], r = e && avg3(real, e), p = e && avg3(real, mon(e, -3)); if (a == null || b == null) return { v: null };
    const ch = a - b, up = r == null || p == null ? null : near(r, p) ? null : r > p, hi = a >= 100;
    return { v: ch >= .2 - 1e-9 ? (hi ? '확장' : '회복') : ch <= -.2 + 1e-9 ? (!hi ? '수축' : up === true ? '둔화 예고' : up === false ? '둔화 확정' : '둔화') : '횡보', lead: a, ch, up, d };
  }
  // 일평균 수출: 월 수출액(천 달러)을 조업일로 나눈다(exports-core.js와 같은 식은 E가 준다). G 석 달 평균의 전년비와 그 석 달 전과의 차이
  function exportsOf(s) { const d = s?.at(-1)?.[0], g = x => { const a = avg3(s, x), b = avg3(s, mon(x, -12)); return a == null || !(b > 0) ? null : (a / b - 1) * 100; }; if (!d) return null; const G = g(d), P = g(mon(d, -3)); return { d, v: s.at(-1)[1], G, dG: G == null || P == null ? null : G - P }; }

  // ── 시장 전체의 부담(정세). 원/달러 석 달 +5%, 유가 석 달 +20%, 확정된 규제가 큰 섹터에 닿음(글쓴이가 판단). 하나면 주의, 둘 이상이면 부담 ──
  const rel = (s, days) => { const e = s?.at(-1); if (!e) return null; const L = s.filter(x => x[0] <= addDays(e[0], -days)); return L.length ? (e[1] / L.at(-1)[1] - 1) * 100 : null; };
  function burden(krw3, oil3, law) { const L = [krw3 == null ? null : krw3 >= 5 - 1e-9, oil3 == null ? null : oil3 >= 20 - 1e-9, law ?? null], on = L.filter(x => x === true).length, un = L.filter(x => x == null).length; return { v: on >= 2 ? '부담' : on + un >= 2 && un ? null : on === 1 ? '주의' : un ? null : '없음', krw3, oil3, law: law ?? null }; }

  // ── 세 주체의 수급(합치지 않는다). inv {날짜: {KOSPI: [외국인, 연기금, 사모]}} 억 원 ──
  const WHO = ['foreign', 'pension', 'pef'];
  function flows(inv, t, n = 20) {
    const want = J.lastSession('kr', t), D = []; for (let d = want; D.length < n; d = addDays(d, -1)) { if (!J.open('kr', d)) continue; if (!inv?.[d]?.KOSPI) return { ok: false, gap: d }; D.unshift(d); }
    return { ok: true, d: want, sum: Object.fromEntries(WHO.map((w, i) => [w, sum(D.map(d => inv[d].KOSPI[i]))])), run: Object.fromEntries(WHO.map((w, i) => { const L = D.map(d => inv[d].KOSPI[i]), s = Math.sign(L.at(-1)); let k = 0; while (k < L.length && Math.sign(L.at(-1 - k)) === s) k++; return [w, s * k]; })) };
  }

  // ── 하나로. rows는 v2_snapshot의 줄, t 마감, o {inv, us {weight, crash}, law}, prev 지난 마지막 글의 state ──
  function more(rows, t, o = {}, prev = null) {
    const O = J.series(rows, t), today = J.kst(t).slice(0, 10), F = {}, bad = {}, L = k => O[k] || [], jo = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v / 1e4).toFixed(2)}조 원`, pc = (v, n = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(n)}%`, pp = (v, n = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(n)}%p`, num = (v, n = 0) => v.toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n });
    const W = (k, n) => { const w = J.windowOf(k, O, t, n); if (w.gap) bad[k] ||= w.gap; return w.L; }, fact = (k, v, tx, d, from, old) => { if (v != null && Number.isFinite(v)) F[k] = { v, t: tx, d, from, ...(old ? { old: true } : {}) }; };
    for (const k of Object.keys(J.MORE)) { const w = J.MORE[k].m ? J.windowOf(k, O, t, 1).gap : J.due(k, O, t); if (w) bad[k] = w; }
    const ok = k => (bad[k] ? [] : L(k)), last = (k, name, f) => { const x = L(k).at(-1); if (x) fact(name, x[1], f(x[1]), x[0], [x[2]], !!bad[k]); };
    // 미국의 새로 사기
    const sp = W('us.spx', 200), cr = J.windowOf('us.credit20', O, t, 1).L, y10 = J.windowOf('us.y10', O, t, 1).L; let gap = null, must = null; last('us.spx', 'spx', v => num(v));
    if (sp) { const v = sp.map(x => x[1]), m = mean(v), hi = Math.max(...v.slice(-60)); gap = (v.at(-1) / m - 1) * 100; must = v.at(-1) <= hi * .9 + 1e-9; fact('spx200', r2(m), num(m), sp.at(-1)[0], sp.map(x => x[2])); fact('spx200gap', r2(gap), pc(gap), sp.at(-1)[0], sp.map(x => x[2])); fact('spxDown', r2((v.at(-1) / hi - 1) * 100), pc((v.at(-1) / hi - 1) * 100), sp.at(-1)[0], sp.slice(-60).map(x => x[2])); }
    const conds = [{ k: 'spx200', n: 'S&P 500이 200일선 위', ok: gap == null ? null : gap > 0 && !near(gap, 0) }, { k: 'credit20', n: '미국 신용 안정(HYG÷IEF가 20거래일에 3% 넘게 내리지 않음)', ok: cr ? cr[0][1] >= J.CRASH.credit : null }, { k: 'y10', n: '미국 10년물 5% 미만', ok: y10 ? y10[0][1] < 5 : null }];
    const U = o.us || {}, pu = prev?.more?.us || null, name = J.NAMES.includes(U.crash) ? U.crash : null, weight = J.WEIGHTS.includes(U.weight) ? U.weight : null, since = (k, on) => { const x = pu?.stops?.find(s => s.k === k); return on === true ? (x?.on === true ? x.since : today) : null; };
    const had = k => pu?.stops?.find(s => s.k === k)?.on === true, falling = name ? name === '무너지는 중' : pu?.name === '무너지는 중' || had('falling') ? true : must === false ? false : null, cut = weight ? weight === '축소' || (weight === '보류' && had('cut')) : had('cut') ? true : null;   // 미국 글을 못 쓴 날에도 켜진 멈춤은 켜진 채다
    const stops = [{ k: 'falling', n: '무너지는 중', on: falling, since: since('falling', falling), free: falling ? '급락 판단의 이름이 바뀜' : '' }, { k: 'cut', n: '비중 축소', on: cut, since: since('cut', cut), free: cut ? '비중이 유지나 확대로 돌아옴' : '' }], raw = J.entry(stops, conds), mx = weight ? J.mix(weight, raw.st) : null;
    const us = { entry: mx?.entry || raw.st, raw, weight: mx?.weight || null, moved: mx?.moved || null, conds, stops: stops.map(x => ({ ...x, id: x.on ? `us.${x.k}|${x.since}` : null })), freed: (pu?.stops || []).filter(o => o.on === true && !stops.find(x => x.k === o.k)?.on).map(o => ({ id: o.id || null, n: o.n, now: stops.find(x => x.k === o.k)?.on == null ? '모름' : '풀림', at: today })), must, name: name || (falling ? pu?.name : null) || null, prevName: pu?.name || null, crash: gap == null ? null : { on: gap < 0, p: gap < 0 ? US_CRASH.below : null, base: US_CRASH.base, sep: US_CRASH.sep } };
    // 물가와 금리
    const inf = (k, n1, n2) => { const x = turn(ok(k)), s = L(k), d = s.at(-1)?.[0], v = d && yoy(s, d); if (v != null) fact(n1, r2(v), `${v.toFixed(2)}%`, d, [s.at(-1)[2]], !!bad[k]); if (x && n2) fact(n2, r2(x.ch), pp(x.ch), x.d, [s.at(-1)[2]]); return x; };
    const cp = inf('us.cpce', 'pceCore', 'pceCore3'), cc = inf('us.ccpi', 'cpiCore', 'cpiCore3'), kc = inf('kr.ccpi', 'krCpiCore', 'krCpiCore3'); inf('us.cpi', 'cpi'); inf('us.pce', 'pce'); inf('kr.cpi', 'krCpi');
    last('us.y2', 'y2', v => `${v.toFixed(2)}%`); last('us.tip10', 'real10', v => `${v.toFixed(2)}%`); last('us.vix', 'vix', v => v.toFixed(1)); last('kr.y10', 'kr10', v => `${v.toFixed(2)}%`);
    const sp3 = (() => { const a = new Map(ok('kr.y3').map(x => [x[0], x[1]])); return ok('kr.aa3').filter(x => a.has(x[0])).map(x => [x[0], x[1] - a.get(x[0])]); })(), hyOk = !J.windowOf('us.hy', O, t, 1).gap, hy20 = hyOk ? back(L('us.hy'), 20) : null, kw = back(sp3, 20, 'kr'), k3 = ago(ok('kr.y10'), 91), y20 = y10 ? back(L('us.y10'), 20) : null;
    if (sp3.length) fact('krAA', r2(sp3.at(-1)[1]), `${sp3.at(-1)[1].toFixed(2)}%p`, sp3.at(-1)[0], []); if (k3 != null) fact('kr10m3', r2(k3), pp(k3), L('kr.y10').at(-1)[0], []); if (y20 != null) fact('y10d20', r2(y20), pp(y20), L('us.y10').at(-1)[0], []); if (hy20 != null) fact('hyd20', r2(hy20), pp(hy20), L('us.hy').at(-1)[0], []);
    const pu2 = price({ core: cp, pre: cc, burden: y10 ? y10[0][1] >= 5 : null, rate20: y20, wide: hy20 == null ? null : hy20 >= .3 - 1e-9 }), pk = price({ core: kc, burden: k3 == null ? null : k3 >= .3 - 1e-9, rate20: back(ok('kr.y10'), 20, 'kr'), wide: kw == null ? null : kw >= .1 - 1e-9 });
    // 경기와 수출
    const cu = cycle(ok('us.cli'), ok('us.ip')), ck = cycle(ok('kr.lead'), ok('kr.coin')); last('us.cli', 'usLead', v => v.toFixed(1)); last('kr.lead', 'krLead', v => v.toFixed(1)); if (ck.ch != null) fact('krLead3', r2(ck.ch), `${ck.ch > 0 ? '+' : '−'}${Math.abs(ck.ch).toFixed(1)}`, ck.d, []); if (cu.ch != null) fact('usLead3', r2(cu.ch), `${cu.ch > 0 ? '+' : '−'}${Math.abs(cu.ch).toFixed(1)}`, cu.d, []);
    const ex = o.exday?.length ? exportsOf(o.exday) : null; if (ex) { fact('exday', r2(ex.v), `${ex.v.toFixed(1)}억 달러`, ex.d, [], !!bad['kr.exp']); if (ex.G != null) fact('exdayYoy', r2(ex.G), pc(ex.G), ex.d, [], !!bad['kr.exp']); }
    const px = L('kr.expx.semi'), y1 = (s, n, k) => { const d = s.at(-1)?.[0], a = d && avg3(s, d), b = d && avg3(s, mon(d, -12)); if (a != null && b > 0) fact(n, (a / b - 1) * 100, pc((a / b - 1) * 100, 0), d, s.slice(-15).map(x => x[2]), !!bad[k]); }; y1(px, 'semiPx', 'kr.expx.semi'); for (const [k, n] of [['pcb', 'volPcb'], ['semieq', 'volSemieq'], ['comm', 'volComm'], ['power', 'volPower'], ['batt', 'volBatt'], ['cable', 'volCable']]) y1(L(`kr.exvol.${k}`), n, `kr.exvol.${k}`);
    // 정세
    last('fx.krw', 'krw', v => `${num(v)}원`); last('fx.dxy', 'dxy', v => v.toFixed(1)); last('fx.jpy', 'jpy', v => `${v.toFixed(1)}엔`); last('oil.wti', 'wti', v => `${v.toFixed(2)}달러`); const k3m = rel(ok('fx.krw'), 91), o3m = rel(ok('oil.wti'), 91); if (k3m != null) fact('krw3', r2(k3m), pc(k3m), L('fx.krw').at(-1)[0], []); if (o3m != null) fact('wti3', r2(o3m), pc(o3m), L('oil.wti').at(-1)[0], []);
    // 수급과 20거래일 뒤
    const fl = flows(o.inv, t); if (fl.ok) { fact('pension20', fl.sum.pension, jo(fl.sum.pension), fl.d, []); fact('pef20', fl.sum.pef, jo(fl.sum.pef), fl.d, []); } else bad['kr.invest'] = fl.gap ? `${fl.gap} 값이 비었다` : '자료가 없다';
    const ks = J.windowOf('kr.kospi', O, t, 60).L, fo = J.windowOf('kr.foreign', O, t, 20).L; let wk = null, wu = null;
    if (ks && fo) { const c = ks.at(-1)[1], m = n => mean(ks.slice(-n).map(x => x[1])); wk = way('kr', (c > m(60) ? '위' : '아래') + (c > m(20) ? '위' : '아래') + (sum(fo.map(x => x[1])) > 0 ? '삼' : '팜'), c); if (wk) wk.at = after('kr', ks.at(-1)[0], 20); fact('kospi20', r2(m(20)), num(m(20)), ks.at(-1)[0], ks.slice(-20).map(x => x[2])); }
    if (sp) { const c = sp.at(-1)[1]; wu = way('us', gap < -5 - 1e-9 ? '−5% 아래' : gap < -1e-9 ? '−5~0%' : gap < 5 - 1e-9 ? '0~5%' : '5% 위', c); if (wu) wu.at = after('us', sp.at(-1)[0], 20); }
    const N = { ...J.MORE, 'kr.invest': { n: '연기금과 사모 순매수' } };
    return { us, areas: { price: { us: pu2, kr: pk }, cycle: { us: cu, kr: ck }, exports: ex, macro: burden(k3m, o3m, o.law) }, flows: fl.ok ? { d: fl.d, sum: fl.sum, run: fl.run } : null, way: { kr: wk, us: wu }, facts: F, late: Object.entries(bad).filter(([k]) => N[k]).map(([k, why]) => ({ k, n: N[k].n, why })) };
  }
  const api = { WAY, US_CRASH, CLUES, way, after, turn, price, cycle, exportsOf, burden, flows, more, yoy, mon, avg3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MarketCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
