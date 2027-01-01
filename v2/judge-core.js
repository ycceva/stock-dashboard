// ★ 새 시스템의 판정(최종 설계 3.1~3.3, 4.1~4.3). 한 줄기(7절 0번): 한국 시장과 메모리. 계산만 하고 글은 쓰지 않는다.
//  서버 함수 v2-call과 화면이 함께 쓴다. 재료는 DB 함수 v2_snapshot이 준 줄 [{k, period, rev, v}] 하나뿐이다(그때까지 쌓인 마지막 판. upto 번호로 묶음이 정확히 고정된다).
//  값은 참·거짓·모름(null) 셋이다. 빠지거나 낡은 값은 모름이고, 모름은 좋음도 나쁨도 아니다. 숫자 문턱은 모두 시험하지 않은 시작값이다.
(function (root) {
  'use strict';   // 서버에서는 ES 모듈이라 늘 엄격하다. 시험도 같게 돌린다
  const RULES = '2027-01-02.3';   // 판정 규칙의 판. 문턱이나 순서를 바꾸면 올린다
  const DAY = 86400e3, ts = d => Date.parse(d + 'T00:00:00Z'), iso = t => new Date(t).toISOString().slice(0, 10), addDays = (d, n) => iso(ts(d) + n * DAY);
  const kst = t => new Date(Date.parse(t) + 9 * 3600e3).toISOString(), sum = a => a.reduce((s, x) => s + x, 0), mean = a => sum(a) / a.length, near = (a, b) => Math.abs(a - b) < 1e-9;

  // ── 장이 선 날. 지난 휴장은 실제 시세에서 확인한 것, 앞날은 확실한 것만 적는다 ──
  //  여기 없는 휴장이 오면 그날 값이 빈 것으로 보고 판정이 ‘모름’이 된다(late에 그 날짜가 나온다). 자료원들이 함께 비었다고 휴장으로 여기지 않는다: 함께 빠진 것과 가를 수 없다. 휴장이 맞으면 여기에 더하고 RULES를 올린다
  const OFF = {
    kr: new Set(('2024-10-03 2024-10-09 2024-12-25 2024-12-31 2025-01-01 2025-01-27 2025-01-28 2025-01-29 2025-01-30 2025-03-03 2025-05-01 2025-05-05 2025-05-06 2025-06-03 2025-06-06 2025-08-15 2025-10-03 2025-10-06 2025-10-07 2025-10-08 2025-10-09 2025-12-25 2025-12-31 ' +
      '2026-01-01 2026-02-16 2026-02-17 2026-02-18 2026-03-02 2026-05-01 2026-05-05 2026-05-25 2026-06-03 2026-07-17 2026-08-17 2026-09-24 2026-09-25 2026-10-05 2026-10-09 2026-12-25 2026-12-31 ' +
      '2027-01-01 2027-02-08 2027-02-09 2027-03-01 2027-05-05 2027-05-13 2027-08-16 2027-09-14 2027-09-15 2027-09-16 2027-10-04 2027-10-11 2027-12-31').split(' ')),
    us: new Set(('2025-01-01 2025-01-09 2025-01-20 2025-02-17 2025-04-18 2025-05-26 2025-06-19 2025-07-04 2025-09-01 2025-11-27 2025-12-25 ' +
      '2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 ' +
      '2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24').split(' ')),
  };
  const open = (m, d) => new Date(ts(d)).getUTCDay() % 6 !== 0 && !OFF[m].has(d);
  // 그 시장의 지금 날짜와 시각(뉴욕은 서머타임이 있다)
  const NY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function local(m, t) { if (m === 'kr') { const s = kst(t); return [s.slice(0, 10), s.slice(11, 16)]; } const p = Object.fromEntries(NY.formatToParts(new Date(t)).map(x => [x.type, x.value])); return [`${p.year}-${p.month}-${p.day}`, `${p.hour}:${p.minute}`]; }
  const CLOSE = { kr: '15:45', us: '16:15' };   // 이 시각이 지나야 그날 종가다
  function lastSession(m, t, n = 0) { let [d, hm] = local(m, t); if (hm < CLOSE[m]) d = addDays(d, -1); for (;; d = addDays(d, -1)) if (open(m, d) && n-- <= 0) return d; }
  // 그 시각 뒤 처음 열리는 한국 정규장(09:00). 이때부터 쓴 글은 늦은 글이다
  function nextOpen(t) { for (let d = kst(t).slice(0, 10); ; d = addDays(d, 1)) { const at = `${d}T00:00:00.000Z`; if (open('kr', d) && Date.parse(at) > Date.parse(t)) return at; } }
  const opensFor = d => nextOpen(new Date(ts(d) - 9 * 3600e3).toISOString());   // 그날 0시(한국) 뒤 처음 열리는 장

  // ── 자료. lag: 마지막 장에서 몇 번까지 늦어도 되나. month·quarter: 대상 기간이 끝나고 며칠 안에 나와야 하나. from: 같은 곳에서 온 자료끼리 묶는 이름 ──
  const SRC = {
    'kr.kospi': { n: '코스피', m: 'kr', lag: 0, from: 'naver' }, 'kr.foreign': { n: '외국인 코스피 순매수', m: 'kr', lag: 0, from: 'naver' }, 'kr.vol': { n: '코스피 거래량', m: 'kr', lag: 0, from: 'naver' }, 'kr.cap': { n: '코스피 시가총액', m: 'kr', lag: 5, from: 'bok' },
    'us.sox': { n: '미국 반도체지수', m: 'us', lag: 0, from: 'yahoo' }, 'us.credit20': { n: 'HYG÷IEF 20거래일 변화', m: 'us', lag: 0, from: 'yahoo' }, 'us.y10': { n: '미국 10년물', m: 'us', lag: 1, from: 'fred' }, 'us.hy': { n: '미국 하이일드 가산금리', m: 'us', lag: 2, from: 'fred' },
    'kr.exvol.semi': { n: '반도체 수출물량지수', month: 50 }, 'kr.stock.elec': { n: '전자업종 재고지수', month: 40 }, 'kr.opm.hynix': { n: 'SK하이닉스 영업이익률', quarter: 95 },
    'mem.ship': { n: '메모리 출하량', month: 40 }, 'mem.stock': { n: '메모리 재고량', month: 40 },
  };
  function series(rows, t) {
    const M = {};
    for (const r of rows) { const q = SRC[r.k]; if (!q || typeof +r.v !== 'number' || !Number.isFinite(+r.v)) continue; if (q.m && r.period > lastSession(q.m, t)) continue;   // 아직 끝나지 않은 장의 값은 없는 것과 같다
      const K = (M[r.k] ||= new Map()), o = K.get(r.period); if (!o || r.rev > o.rev) K.set(r.period, r); }
    return Object.fromEntries(Object.entries(M).map(([k, m]) => [k, [...m.values()].sort((a, b) => (a.period < b.period ? -1 : 1)).map(r => [r.period, +r.v, `${r.k}|${r.period}|${r.rev}`])]));
  }
  // 마지막 장까지 꼭 이어진 n거래일의 값. 하루라도 비면 null이고 어느 날이 비었는지 준다
  function windowOf(k, O, t, n) {
    const m = SRC[k].m, M = new Map((O[k] || []).map(x => [x[0], x])), want = lastSession(m, t, SRC[k].lag), out = []; let d = lastSession(m, t); if (!M.size) return { L: null, gap: '자료가 없다' };
    while (d >= want && !M.has(d)) d = addDays(d, -1); if (d < want) return { L: null, gap: `${want} 값이 있어야 하는데 ${O[k].at(-1)[0]}까지다` };   // 늦어도 되는 만큼만 봐준다
    for (; out.length < n; d = addDays(d, -1)) { if (!open(m, d)) { if (M.has(d)) return { L: null, gap: `휴장으로 아는 ${d}에 값이 있다` }; continue; } if (!M.has(d)) return { L: null, gap: `${d} 값이 비었다(휴장이면 휴장일 목록에 더한다)` }; out.unshift(M.get(d)); if (d < '1990') return { L: null, gap: '자료가 짧다' }; }
    return { L: out, gap: '' };
  }
  // 달마다, 분기마다 나오는 것이 제때 왔나
  function due(k, O, t) {
    const q = SRC[k], d = O[k]?.at(-1)?.[0], today = kst(t).slice(0, 10), step = q.quarter ? 3 : 1, days = q.month || q.quarter; if (!d) return '자료가 없다';
    const x = new Date(ts(today.slice(0, 8) + '01')); if (step === 3) x.setUTCMonth(Math.floor(x.getUTCMonth() / 3) * 3);
    for (;;) { x.setUTCMonth(x.getUTCMonth() - step); const e = new Date(x); e.setUTCMonth(e.getUTCMonth() + step); if (e.getTime() + days * DAY <= ts(today)) break; }
    return d >= iso(x) ? '' : `${iso(x).slice(0, 7)} 값이 있어야 하는데 ${d.slice(0, 7)}까지다`;
  }

  // ── 급락 신호 셋(과거 연구 1/1). 등호는 연구에서 센 그대로다: 시총의 0.3% 이상 순매도, 200일선 미만, −3% 이하 ──
  const CRASH = { base: 16, p: [9, 24, 31, 43], foreign: -0.3, credit: -3, warned: { n: 30, wrong: 20, p: 33 }, fell: { n: 21, missed: 13 } };   // warned 새로 켜진 경고 30번 가운데 20번이 헛경보, fell 급락 21번 가운데 13번을 놓침
  const warnOf = L => { const on = L.filter(x => x === true).length, un = L.filter(x => x == null).length; return on >= 2 ? true : on + un <= 1 ? false : null; };
  // 앞으로 n거래일: 최근 hist 거래일의 이어진 n일을 그대로 대 본다. 다른 두 신호는 지금 그대로라고 친다. N 대 본 횟수, sep 그 가운데 겹치지 않는 횟수
  function ahead(v, cap, others, n, hist = 120) {
    if (v.length < hist || !(cap > 0) || others.some(x => x == null)) return null;
    const on = others.filter(x => x === true).length, W = v.slice(-hist), need = CRASH.foreign / 100 * cap, end = v.slice(-19); let hit = 0, off = 0, N = 0;
    for (let i = 0; i + n <= W.length; i++, N++) { const run = [...end, ...W.slice(i, i + n)]; let any = false, last = false; for (let k = 0; k < n; k++) { last = on + (sum(run.slice(k, k + 20)) <= need ? 1 : 0) >= 2; any ||= last; } hit += any; off += !last; }
    const sep = Math.floor(hist / n); return { days: n, hit, off, N, sep, pct: sep >= 10 };   // 겹치지 않는 횟수가 10번이 안 되면 비율로 말하지 않는다
  }

  // ── 돈줄 위험. 켜진 날 넘은 고점을 기억해야 하므로 처음부터 날마다 다시 잇는다 ──
  //  켜짐: 하이일드 4.5 초과 또는 10년물이 앞 1년 고점을 넘음(하나만 확인돼도). 꺼짐: 그날 두 값을 모두 확인했고, 하이일드 4.5 이하이며 10년물이 켜진 날 넘은 그 고점 아래로 마감
  //  하이일드 자료가 시작되기 전의 날은 10년물만으로 본다
  function money(y, hy) {
    const H = new Map(hy.map(x => [x[0], x[1]])), Y = new Map(y.map(x => [x[0], x[1]])), D = [...new Set([...Y.keys(), ...H.keys()])].sort(), h0 = hy[0]?.[0] || '9999', past = []; let on = false, since = null, level = null, why = null, freed = null;
    for (const d of D) {
      const yv = Y.get(d), h = H.get(d), from = addDays(d, -365); while (past.length && past[0][0] < addDays(from, -10)) past.shift();
      const full = y[0] && y[0][0] <= addDays(from, 7), peak = full ? Math.max(...past.filter(x => x[0] >= from).map(x => x[1])) : null, over = yv != null && Number.isFinite(peak) && yv > peak, wide = h != null && h > 4.5;
      if (!on && (over || wide)) { on = true; since = d; level = over ? peak : null; why = over ? '10년물이 1년 고점을 넘음' : '하이일드가 4.5%p를 넘음'; freed = null; } else if (on && over && level == null) level = peak;
      else if (on && yv != null && (h != null ? h <= 4.5 : d < h0) && (level == null || yv < level)) { on = false; freed = d; since = level = why = null; }
      if (yv != null) past.push([d, yv]);
    }
    const end = y.at(-1)?.[0], yr = y.filter(x => x[0] >= addDays(end || '2000-01-01', -365)); return { on, since, level, why, freed, start: D[0] || null, peak: y.length && y[0][0] <= addDays(end, -358) ? Math.max(...yr.map(x => x[1])) : null };
  }

  // ── 진입 상태(4.3의 다섯 줄). stops의 on, conds의 ok는 참·거짓·모름 ──
  function entry(stops, conds) {
    const on = stops.filter(s => s.on === true), un = stops.filter(s => s.on == null), no = conds.filter(c => c.ok === false), q = conds.filter(c => c.ok == null);
    const r = on.length ? ['중단', on] : un.length ? ['미확정', un] : no.length ? ['선별', no] : q.length ? ['미확정', q] : ['허용', []];
    const hold = un.length + q.length > 0; return { st: r[0], by: r[1].map(x => x.k), share: hold || !r[1].length ? null : +(1 / r[1].length).toFixed(4), unknown: [...un, ...q].map(x => x.k) };   // 막은 것이 k개면 1/k씩. 모르는 값이 있으면 나누지 않는다(5.1)
  }
  const MIX = { '확대|중단': '유지|중단', '확대|미확정': '유지|미확정', '축소|허용': '축소|중단', '축소|미확정': '축소|중단', '축소|선별': '축소|중단', '보류|허용': '보류|미확정', '보류|선별': '보류|미확정' };
  const mix = (w, e, exception = false) => { const k = `${w}|${e}`, to = k === '축소|선별' && exception ? null : MIX[k], [a, b] = (to || k).split('|'); return { weight: a, entry: b, moved: to ? k : null }; };
  const WEIGHTS = ['확대', '유지', '축소', '보류'], NAMES = ['흔들림', '무너지는 중', '투매', '회복 시도'], MATS = ['빠진 정도', '거래량', '수급', '내러티브'];

  // ── 메모리(실물형) 국면 3.3. 부호 그대로 본다. 0.04%도 늘어난 것이다(표시할 때만 반올림) ──
  const dir = (v, good = 1) => (v == null ? null : near(v, 0) ? '보합' : Math.sign(v) === good ? '개선' : '악화');
  function phase(D, S, E, prev = {}) {
    const was = ['진입', '확산'].includes(prev.ph);
    if (D == null || S == null || (D === '악화' && S !== '악화' && E == null)) return { ph: '판단 보류' };
    if (D === '개선' && S === '개선' && E === '개선' && prev.D === '개선' && prev.S === '개선') return { ph: '확산' };
    if (D === '개선' && S === '개선') return { ph: '진입', note: E === '악화' ? '이익이 나빠지는 중이라 기업은 기다린다' : E == null ? '실적 미확인' : '' };
    if (D === '악화' && (S === '악화' || E === '악화')) return { ph: was ? '꺾임' : '위축' };
    if (D === '보합' && S === '개선' && ['꺾임', '위축', '바닥 후보'].includes(prev.ph)) return { ph: '바닥 후보' };
    const nm = { '개선|보합': ['수요 먼저', '재고가 줄기 시작하는가'], '개선|악화': ['재고도 늘어남', '고객이 쌓아 두는 주문인가'], '보합|개선': ['공급만 줄어듦', '주문이 돌아오는가'], '보합|보합': ['움직임 없음', '다음 발표'], '보합|악화': ['재고가 쌓임', '감산이나 값 인하'] }[`${D}|${S}`] || ['수요가 먼저 꺾임', '다음 분기 이익률'];
    return { ph: '혼조', name: nm[0], next: nm[1] };
  }
  const mon = (d, n) => { const t = new Date(ts(d)); t.setUTCMonth(t.getUTCMonth() + n); return iso(t); };
  // 석 달 평균의 전년비 %. 한 달이라도 빠지면 그 달은 모름이다
  function yoy3(s, d = s?.at(-1)?.[0]) { if (!d) return null; const M = new Map(s.map(x => [x[0], x[1]])), a = at => { const L = [0, -1, -2].map(i => M.get(mon(at, i))); return L.some(x => x == null) ? null : mean(L); }, n = a(d), p = a(mon(d, -12)); return n == null || !(p > 0) ? null : (n / p - 1) * 100; }
  // 그 달의 숫자가 나온 때(다음 달 말)까지 알려져 있던 마지막 분기의 이익률 변화. 분기가 끝나고 45일(4분기는 90일) 뒤에 안 것으로 친다
  const known = q => addDays(mon(q, 3), q.slice(5, 7) === '10' ? 90 : 45);
  //  지금의 판정(by 없음)은 실제로 받은 마지막 분기로 한다. 일찍 나온 실적을 두고 지난 분기의 차이를 붙이지 않는다
  function profitAt(e, by) { const E = new Map(e.map(x => [x[0], x[1]])), q = [...E.keys()].filter(x => !by || known(x) <= by).sort().at(-1); return q && E.has(mon(q, -12)) ? E.get(q) - E.get(mon(q, -12)) : null; }
  function memory(O, bad) {
    const d = O['mem.ship'] || [], s = O['mem.stock'] || [], e = O['kr.opm.hynix'] || [], P = [...new Set([...d, ...s].map(x => x[0]))].sort(); let prev = {}, now = { ph: '판단 보류', D: null, S: null };
    // 직전 국면은 지난 달들을 처음부터 다시 이어서 정한다. 판단 보류와 혼조는 직전 국면을 지우지 않는다
    for (const p of P) { const D = dir(yoy3(d, p)), S = dir(yoy3(s, p), -1), last = p === P.at(-1), r = phase(D, S, dir(profitAt(e, last ? null : addDays(mon(p, 2), -1))), prev); now = { ...r, D, S, prev: prev.ph || null }; if (!last) prev = { D, S, ph: ['판단 보류', '혼조'].includes(r.ph) ? prev.ph : r.ph }; }
    const diff = bad['kr.opm.hynix'] ? null : profitAt(e, null), D = bad['mem.ship'] ? null : now.D, S = bad['mem.stock'] ? null : now.S;
    return { D, S, E: dir(diff), ...phase(D, S, dir(diff), prev), prev: prev.ph || null, eDiff: diff };
  }

  // ── 하루의 판정. ai {crash 급락 판단의 이름, weight 비중}은 글쓴이가 정한 것이고 나머지는 코드가 낸다. prev는 지난 마지막 글의 state ──
  function judge(rows, t, ai = {}, prev = null) {
    const O = series(rows, t), today = kst(t).slice(0, 10), F = {}, bad = {}, L = k => O[k] || [], r2 = x => Math.round(x * 100) / 100, W = (k, n) => { const w = windowOf(k, O, t, n); if (w.gap) bad[k] ||= w.gap; return w.L; };
    // from: 이 값을 만든 관측의 번호. of: 다른 값들에서 나온 값이면 그 이름들
    const fact = (k, v, tx, use, o = {}) => { F[k] = { v, t: tx, d: o.d || use.at(-1)[0], ...(o.of ? { of: o.of } : { from: use.map(x => x[2]) }), ...(o.old ? { old: true } : {}) }; };
    const jo = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v / 1e4).toFixed(2)}조 원`, pc = (v, n = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(n)}%`, num = v => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    for (const k of Object.keys(SRC)) if (!SRC[k].m) { const w = due(k, O, t); if (w) bad[k] = w; } else W(k, 1);
    const last = (k, name, f) => { const x = L(k).at(-1); if (x) fact(name, x[1], f(x[1]), [x], { old: !!bad[k] }); };   // 낡은 값은 보이되 낡았다고 적는다. 판정에는 쓰지 않는다
    last('kr.kospi', 'kospi', num); last('us.y10', 'y10', v => `${v.toFixed(2)}%`); last('us.hy', 'hy', v => `${v.toFixed(2)}%p`); last('us.credit20', 'credit20', v => pc(v));
    // 사도 됨의 세 조건
    const ks = W('kr.kospi', 60), fo = W('kr.foreign', 20), vo = W('kr.vol', 20), cap = bad['kr.cap'] ? null : L('kr.cap').at(-1), y = L('us.y10'), hy = L('us.hy'); let c1 = null, c2 = null, c3 = null, must = null, f20 = null;
    if (ks) { const v = ks.map(x => x[1]), m = mean(v), hi = Math.max(...v), c = v.at(-1); c1 = c > m && !near(c, m); must = Math.round(c * 100) * 10 <= Math.round(hi * 100) * 9; fact('kospi60', r2(m), num(Math.round(m)), ks); fact('drawdown', r2((c / hi - 1) * 100), pc((c / hi - 1) * 100), ks); }   // 꼭 −10%도 10% 빠진 것이다. 반올림하지 않고 종가끼리 견준다
    if (fo) { f20 = sum(fo.map(x => x[1])); c2 = f20 > 0; fact('foreign20', f20, jo(f20), fo); }
    if (vo) fact('volume', r2(vo.at(-1)[1] / mean(vo.map(x => x[1]))), `20거래일 평균의 ${(vo.at(-1)[1] / mean(vo.map(x => x[1]))).toFixed(1)}배`, vo);
    if (y.length && !bad['us.y10']) c3 = y.at(-1)[1] < 5;
    const conds = [{ k: 'kospi60', n: '코스피가 60일선 위', ok: c1 }, { k: 'foreign20', n: '외국인 20거래일 순매수', ok: c2 }, { k: 'y10', n: '미국 10년물 5% 미만', ok: c3 }];
    // 급락 신호 셋
    let s1 = null, s2 = null, s3 = null; const C = cap?.[1], sox = W('us.sox', 200);
    if (f20 != null && C > 0) { const p = f20 / C * 100; s1 = p <= CRASH.foreign || near(p, CRASH.foreign); fact('foreignCap', Math.round(p * 1e4) / 1e4, `시총의 ${pc(p, 3)}`, [...fo, cap], { d: fo.at(-1)[0] }); }
    if (sox) { const m = mean(sox.map(x => x[1])), g = (sox.at(-1)[1] / m - 1) * 100; s2 = g < 0 && !near(g, 0); fact('sox200', r2(g), pc(g), sox); }
    if (L('us.credit20').length && !bad['us.credit20']) s3 = L('us.credit20').at(-1)[1] <= CRASH.credit;
    const sig = [{ k: 'foreignCap', n: '외국인 20거래일 순매도가 시총의 0.3% 이상', on: s1 }, { k: 'sox200', n: '미국 반도체지수가 200일선 아래', on: s2 }, { k: 'credit20', n: '미국 신용 악화(HYG÷IEF 20거래일 −3% 이하)', on: s3 }];
    const warn = warnOf([s1, s2, s3]), n = sig.filter(x => x.on).length, all = sig.every(x => x.on != null), crash = { warn, on: n, p: all ? CRASH.p[n] : null, base: CRASH.base, sig, ...{ warned: CRASH.warned, fell: CRASH.fell } };
    if (all) fact('crashP', CRASH.p[n], `${CRASH.p[n]}%`, [], { of: ['foreignCap', 'sox200', 'credit20'], d: fo.at(-1)[0] });
    if (s1 != null) {   // 다음 거래일에 20일 계산에서 빠지는 날의 값 때문에 저절로 켜지거나 꺼진다. 얼마를 넘게 사야 꺼진 채로 남나
      const need = CRASH.foreign / 100 * C - sum(fo.slice(1).map(x => x[1])), f120 = windowOf('kr.foreign', O, t, 120).L; crash.next = { drop: fo[0].slice(0, 2), need }; fact('crashNeed', Math.round(need), jo(need), [], { of: ['foreignCap'], d: fo.at(-1)[0] });
      if (f120) { crash.in2 = ahead(f120.map(x => x[1]), C, [s2, s3], 2); crash.in8 = ahead(f120.map(x => x[1]), C, [s2, s3], 8); crash.from = [f120[0][2], f120.at(-1)[2]]; }
    }
    // 멈춤 사유. 켜진 것은 풀린 것을 확인할 때까지 켜진 채다. 꺼졌다고 말하려면 두 값이 모두 제때 와 있어야 한다
    const M = money(y, hy), okM = !bad['us.y10'] && !bad['us.hy'] && M.peak != null; if (M.peak != null) fact('y10peak', M.peak, `${M.peak.toFixed(2)}%`, y.filter(x => x[0] >= addDays(y.at(-1)[0], -365)));
    for (const [k, v, tx] of [['y10line', 5, '5%'], ['hyline', 4.5, '4.5%p']]) fact(k, v, tx, [], { of: [], d: today });   // 규칙의 기준값도 이름으로 쓴다. 외워서 적으면 규칙이 바뀐 날 글이 틀린다
    if (M.on && M.level != null) fact('moneyLevel', M.level, `${M.level.toFixed(2)}%`, y.filter(x => x[0] >= addDays(M.since, -365) && x[0] <= M.since));
    const p0 = prev?.kr?.name || null, name = NAMES.includes(ai.crash) ? ai.crash : null, weight = WEIGHTS.includes(ai.weight) ? ai.weight : null, sid = (k, on, since) => { const o = prev?.kr?.stops?.find(x => x.k === k); return on === true ? since || (o?.on === true ? o.since : today) : null; };
    const falling = name ? name === '무너지는 중' : p0 === '무너지는 중' ? true : must === false ? false : null;   // 이름을 안 적은 것은 풀린 것이 아니다
    const stops = [
      { k: 'money', n: '돈줄 위험', on: M.on ? true : okM ? false : null, since: sid('money', M.on, M.since), why: M.why, free: M.on ? `하이일드 4.5%p 이하${M.level ? `이고 10년물이 ${M.level.toFixed(2)}% 아래로 마감` : ''}` : '' },
      { k: 'warn', n: '한국 급락 경고', on: warn, since: sid('warn', warn), free: warn ? '켜진 신호가 하나 이하' : '' },
      { k: 'falling', n: '무너지는 중', on: falling, since: sid('falling', falling), free: falling ? '급락 판단의 이름이 바뀜' : '' },
      { k: 'cut', n: '비중 축소', on: weight ? weight === '축소' : null, since: sid('cut', weight === '축소'), free: weight === '축소' ? '비중이 유지나 확대로 돌아옴' : '' },
    ].map(s => ({ ...s, id: s.on ? `${s.k}|${s.since}` : null }));
    const was = (prev?.kr?.stops || []).filter(o => o.on === true && !stops.find(s => s.k === o.k)?.on).map(o => ({ id: o.id, n: o.n, now: stops.find(s => s.k === o.k)?.on == null ? '모름' : o.k === 'money' && !(M.freed >= o.since) ? '정정으로 켜진 근거가 사라짐' : '풀림', at: today }));   // 지난 값이 고쳐져 처음부터 켜지지 않은 것이 된 때는 풀린 것과 나눠 적는다
    const en = entry(stops, conds), mx = weight ? mix(weight, en.st) : null, mem = memory(O, bad);
    for (const [k, id] of [['semiVol', 'kr.exvol.semi'], ['elecStock', 'kr.stock.elec']]) { const v = yoy3(L(id)); if (v != null) fact(k, r2(v), pc(v, 0), L(id).slice(-15), { old: !!bad[id] }); }
    last('kr.opm.hynix', 'hynixOpm', v => `${v.toFixed(1)}%`); if (mem.eDiff != null) fact('hynixOpmDiff', r2(mem.eDiff), pc(mem.eDiff).replace('%', '%p'), L('kr.opm.hynix').slice(-5));
    const val = k => F[k] && !F[k].old ? F[k].v : null;
    return { rules: RULES, at: t, kr: { entry: mx?.entry || en.st, raw: en, weight: mx?.weight || null, moved: mx?.moved || null, conds, stops, freed: was, must, name: name || (falling ? p0 : null), prevName: p0, mats: { '빠진 정도': val('drawdown'), 거래량: val('volume'), 수급: val('foreign20') }, prevMats: prev?.kr?.mats || null },
      crash, memory: mem, money: { start: M.start, freed: M.freed }, facts: F, late: Object.entries(bad).filter(([k]) => !/^mem\./.test(k)).map(([k, why]) => ({ k, n: SRC[k].n, why })), missing: Object.keys(bad).filter(k => /^mem\./.test(k)).map(k => SRC[k].n) };
  }
  const api = { RULES, SRC, OFF, CRASH, WEIGHTS, NAMES, MATS, kst, series, windowOf, due, lastSession, nextOpen, opensFor, warnOf, ahead, money, entry, mix, phase, open, local, CLOSE, dir, yoy3, profitAt, memory, judge, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.JudgeCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
