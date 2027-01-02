// 예측 기록과 채점 시험: node --test tests/predict-core.test.mjs (지어낸 자료)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const P = createRequire(import.meta.url)('../predict-core.js');
const days = []; for (let d = '2026-12-01'; days.length < 90; d = P.addDays(d, 1)) if (new Date(d + 'T00:00:00Z').getUTCDay() % 6) days.push(d);
const S = f => days.map((d, i) => [d, f(i)]), SAT = '2027-01-02', at = days.filter(d => d < SAT).length - 1;   // at: 잠글 때의 마지막 종가 자리
const flat = S(() => 100), fish = { kr: { fish: ['A', 'B', 'C', 'D'].map(c => ({ c, sec: '보안', in: true })) }, us: { fish: [] } };
const AT = '2027-01-02T08:07:00+09:00', src = (ks, sp = flat, kr = {}) => ({ ix: { kospi: ks, spx: sp }, day: { kr }, fish, cal: { kr: days, us: days }, at: { kospi: AT, spx: AT, fish: AT, list: AT } });
const four = [['ks_drop10', 20], ['sp_drop10', 12], ['ks_up20', 55], ['sp_up20', 60]].map(([k, p]) => ({ k, p, why: '시험용 까닭' }));
const stock = { A: S(() => 50), B: S(i => 50 + i), C: S(i => 50 + i), D: S(i => 50 - i / 10) };

test('잠글 때 기준값은 그날 아침까지 알 수 있던 마지막 종가다', () => {
  const r = P.lock(four, src(S(i => 100 + i)), SAT); assert.deepEqual(r.bad, []); assert.equal(r.rows.length, 4);
  assert.deepEqual(r.rows[0].px, { d: days[at], v: 100 + at }); assert.ok(r.rows[0].px.d < SAT); assert.deepEqual([r.rows[0].base, r.rows[0].days], [16, 40]);
});
test('빠지거나 모호한 예측은 잠그지 않는다. 하나라도 걸리면 아무것도 저장하지 않는다', () => {
  const no = (L, s = src(flat), d = SAT) => { const r = P.lock(L, s, d); assert.equal(r.rows.length, 0); return r.bad.join(' / '); };
  assert.match(no(four.slice(1)), /코스피가 40거래일.*빠졌다/); assert.match(no(four, src(flat), '2027-01-04'), /토요일/);
  const one = x => [{ ...four[0], ...x }, ...four.slice(1)];
  assert.match(no(one({ p: 0 })), /1~99/); assert.match(no(one({ p: 20.5 })), /1~99/); assert.match(no(one({ why: '' })), /까닭/); assert.match(no(one({ p: 60 })), /벗어나려면/); assert.match(no([...four, four[0]]), /두 번/);
  assert.equal(P.lock(one({ p: 60, fact: '신용 경색 확인' }), src(flat), SAT).rows.length, 4);
  for (const k of ['kospi', 'spx']) assert.match(no(four, { ...src(flat), at: { ...src(flat).at, [k]: '2026-12-31 18:55' } }), /끝난 뒤에 받지 않았다/);   // 낡은 지수
  assert.match(no(four, { ...src(flat), at: {} }), /받은 때 없음/);
  assert.match(no([...four, { k: 'sec_kr', name: '보안', p: 55, why: '이익 전망 상향' }], src(flat, flat, { A: stock.A })), /4곳 가운데 1곳/);
});
const lock1 = (k, s, x = {}) => P.lock([...four.filter(f => f.k !== k), { ...(four.find(f => f.k === k) || { k, p: 50, why: '시험용 까닭' }), ...x }], s, SAT).rows.find(r => r.k === k);
test('급락: 40거래일 안에 닿았으면 맞음, 창이 끝난 뒤에 매기고, 닿은 날과 창이 끝난 날을 함께 남긴다', () => {
  const dip = n => S(i => (i === at + n ? 90 : 100)), g = s => P.grade(lock1('ks_drop10', src(s)), src(s));
  assert.deepEqual(g(dip(7)), { hit: 1, d: days[at + 7], end: days[at + 40], v: g(dip(7)).v }); assert.ok(Math.abs(g(dip(7)).v + 10) < 1e-9);   // 정확히 −10%도 센다
  assert.deepEqual([g(dip(40)).hit, g(dip(41)).hit], [1, 0]); assert.equal(g(S(i => (i > at ? 90.1 : 100))).hit, 0);
  const part = { ...src(dip(3).slice(0, at + 11)), cal: { kr: days.slice(0, at + 11) } }, w = P.grade(lock1('ks_drop10', src(dip(3))), part); assert.match(w.wait, /10\/40/); assert.equal(w.hold, false);
});
test('방향: 꼭 20거래일 뒤 종가로, 그대로면 오른 것이 아니다', () => {
  const g = s => P.grade(lock1('ks_up20', src(s)), src(s));
  assert.equal(g(S(i => (i === at + 20 ? 101 : 100))).hit, 1); assert.equal(g(S(i => (i === at + 20 ? 100 : i > at ? 120 : 100))).hit, 0); assert.equal(g(S(i => (i === at + 19 || i === at + 21 ? 150 : 100))).hit, 0);
});
test('섹터: 잠근 명단의 가운데 값이 지수보다 나은가. 명단이 나중에 바뀌어도 잠근 것으로, 같으면 나은 것이 아니다', () => {
  const s = src(flat, flat, stock), p = lock1('sec_kr', s, { name: '보안' }); assert.equal(p.items.length, 4);
  const g = P.grade(p, s); assert.deepEqual([g.hit, g.n], [1, 4]); assert.deepEqual(P.grade(p, { ...s, fish: { kr: { fish: [] } } }), g);
  assert.equal(P.grade(p, { ...s, ix: { ...s.ix, kospi: S(i => (i > at ? 200 : 100)) } }).wait, undefined);
  const end = v => S(i => (i > at ? v : 100)), tie = { A: end(70), B: end(90), C: end(110), D: end(130) }, t = src(flat, flat, tie); assert.equal(P.grade(lock1('sec_kr', t, { name: '보안' }), t).hit, 0);
});
test('섹터: 값이 없는 종목이 답을 바꿀 수 있으면 매기지 않는다. 분할된 종목도 모르는 종목이다', () => {
  const F = { kr: { fish: ['A', 'B', 'C', 'D', 'E'].map(c => ({ c, sec: '보안', in: true })) } }, end = v => S(i => (i > at ? v : 100)), T = { A: end(70), B: end(90), C: end(111), D: end(130), E: end(60) };
  const s = { ...src(flat, flat, T), fish: F }, p = lock1('sec_kr', s, { name: '보안' }); assert.equal(P.grade(p, s).hit, 0);
  const { E: _, ...gone } = T; assert.match(P.grade(p, { ...s, day: { kr: gone } }).wait, /1곳의 값이 없거나 고쳐져 답이 갈린다/);
  const up = { A: end(120), B: end(121), C: end(122), D: end(123) }, q = { ...s, day: { kr: { ...up, E: end(60) } } }; assert.equal(P.grade(lock1('sec_kr', q, { name: '보안' }), { ...q, day: { kr: up } }).hit, 1);   // 하나가 어떻게 됐든 답이 같다
  const miss = { ...s, day: { kr: gone } }, pm = lock1('sec_kr', miss, { name: '보안' }); assert.deepEqual(pm.items.at(-1), { c: 'E', v: null });                       // 못 받은 종목도 명단에 남긴다
  const split = { ...s, day: { kr: { ...T, C: T.C.map(([d, v]) => [d, v / 2]) } } }; assert.equal(P.grade(p, split).hit, 0); const far = { ...s, day: { kr: { ...T, E: T.E.map(([d, v]) => [d, v / 2]) } } }; assert.match(P.grade(p, far).wait, /갈린다/); const low = { ...T, C: end(91) }; assert.equal(P.grade(p, { ...s, day: { kr: { ...low, E: low.E.map(([d, v]) => [d, v / 2]) } } }).hit, 0);
});
test('확정 종가만: 장중에 받은 값, 미국 그날 밤 값, 오늘 뒤의 날짜를 버린다', () => {
  const L = [['2027-01-28', 1], ['2027-01-29', 2], ['2027-02-01', 3]], n = (at, us, today = '2027-02-10') => P.settle(L, at, us, today).length;
  assert.deepEqual([n('2027-02-01T11:30:00+09:00', false), n('2027-02-01 15:44', false), n('2027-02-01 15:45', false)], [2, 2, 3]);
  assert.deepEqual([n('2027-02-02 06:14', true), n('2027-02-02 06:15', true), n('2027-02-03 08:00', false, '2027-01-29'), n(null, false)], [2, 3, 2, 0]);
});
test('빈 값, 고쳐진 기준값은 매기지 않고 바로 드러낸다. 결과는 한 번만', () => {
  const s = src(flat), p = lock1('ks_up20', s), why = ks => P.due([p], [], src(ks), '2027-02-10').stuck[0]?.why;
  assert.match(why(S(i => (i === at + 9 ? null : i === at + 21 ? 90 : 100))), /비어 있다/); assert.match(why(S(i => (i === at ? 100.1 : 100))), /바뀌었다/); assert.match(why(flat.slice(at + 1)), /기준 날짜가/);
  const d = P.due([p], [], s, '2027-03-30'); assert.equal(d.rows.length, 1); assert.equal(d.rows[0].end_d, days[at + 20]); assert.equal(P.due([p], d.rows, src(S(() => 90)), '2027-03-30').rows.length, 0);
});
const mk = (d, px, x = {}) => ({ id: P.id({ for_date: d, k: 'ks_up20' }), for_date: d, k: 'ks_up20', name: '', p: 70, base: 56, days: 20, px: { d: px, v: 1 }, ...x });
test('대표는 앞 창이 실제로 끝난 뒤에 시작한 것만. 휴장으로 길어진 창도 겹치지 않는다', () => {
  const L = [mk('2027-01-02', '2026-12-30'), mk('2027-01-30', '2027-01-29'), mk('2027-02-06', '2027-02-05')], R = [[L[0], '2027-02-01'], [L[1], '2027-03-05'], [L[2], '2027-03-10']].map(([p, e]) => ({ id: p.id, hit: 1, v: 1, d: e, end_d: e }));
  assert.deepEqual(P.score(L, R).rows.map(r => r.rep), [true, false, true]);                                              // 28일 뒤라도 창이 안 끝났으면 겹친다
  assert.deepEqual(P.score(L, []).rows.map(r => r.rep), [true, false, false]); assert.equal(P.score(L, []).all.brier, null);
  const back = P.score([...L, mk('2026-12-19', '2026-12-18', { restored: true })], R); assert.deepEqual([back.restored, back.all.n], [1, 3]);   // 나중에 되돌려 넣은 것은 성적에서 뺀다
});
test('성적은 반올림하기 전 값으로 견주고, 같으면 같다고 한다', () => {
  const L = [...Array(30)].map((_, i) => { const d = P.addDays('2020-01-04', 70 * i); return mk(d, P.addDays(d, -1), { p: i < 2 ? 55 : 56 }); }), R = L.map((p, i) => ({ id: p.id, hit: i ? 1 : 0, v: i ? 1 : -1, d: P.addDays(p.for_date, 28), end_d: P.addDays(p.for_date, 28) }));
  const s = P.score(L, R); assert.equal(s.rep.done, 30); assert.equal(s.res, s.rep.gain > 0 ? '평소 비율보다 나음' : '평소 비율보다 못함'); assert.notEqual(s.rep.gain, 0);
  assert.equal(P.score(L.map(p => ({ ...p, p: 56 })), R).res, '평소 비율과 같음'); assert.equal(P.score(L.slice(1), R.slice(1)).res, '아직 이름');
});
test('조심한 값: 놓친 상승과 피한 하락을 같은 자로, 판정이 바뀐 뒤 첫 종가까지', () => {
  const op = (d, stance) => ({ for_date: d, stance }), up = S(i => 100 + i), dn = S(i => 200 - i);
  const ops = [op(days[0], '비중 유지'), op(days[2], '경계'), op(days[5], '경계'), op(days[8], '비중 유지')];
  const a = P.care(ops, up), b = P.care(ops, dn); assert.deepEqual([a.rows.length, a.rows[0].from, a.rows[0].end], [1, days[2], days[8]]);
  assert.equal(a.missed, 5.88); assert.equal(a.saved, 0); assert.equal(a.net, -5.88); assert.equal(b.saved, 3.03); assert.equal(b.missed, 0); assert.equal(a.res, '아직 이름'); assert.equal(a.rows[0].open, false);
  const wait = P.care([op(days[2], '경계'), op(days[8], '비중 유지')], up.slice(0, 8)); assert.deepEqual([wait.rows[0].open, wait.missed > 0], [true, true]);   // 끝 종가가 아직 없어도 지금까지의 값을 잠정으로
  assert.deepEqual(P.care([op(days[0], '비중 유지')], up).rows, []);
});
test('내 답: 하루의 마지막 것만, 모름은 맞고 틀림에 넣지 않는다', () => {
  const v = P.votes([{ for_date: 'a', v: 'yes', at: '1' }, { for_date: 'a', v: 'no', at: '2' }, { for_date: 'b', v: 'yes', at: '1' }, { for_date: 'c', v: 'dk', at: '1' }, { for_date: 'd', v: '?', at: '1' }], [{ for_date: 'a', hit: 0 }, { for_date: 'b', hit: 0 }, { for_date: 'c', hit: 1 }]);
  assert.deepEqual([v.n, v.win, v.days], [{ yes: 1, no: 1, dk: 1 }, { yes: [0, 1], no: [1, 1] }, 3]); assert.equal(v.today('a'), 'no');
});
// 1/1 밤 아스트라의 두 번째 반례
test('마지막 장이 금요일이 아니면 종목 표와 맞을 때만 잠근다', () => {
  const n = at + 1, cut = S(() => 100).slice(0, n - 1), go = (k, c, d = SAT) => P.lock(four, { ...src(k), ix: { kospi: k, spx: k }, cal: { kr: c, us: c } }, d);
  assert.equal(days[at], '2027-01-01'); assert.equal(go(flat.slice(0, n), []).rows.length, 4);                                   // 금요일 값이 있으면 확실하다
  assert.match(go(cut, days.slice(0, n)).bad.join(), /확인되지 않는다/); assert.match(go(cut, []).bad.join(), /종목 없음/);           // 금요일 값이 빠졌다
  assert.equal(go(cut, days.slice(0, n - 1)).rows.length, 4);                                                                    // 둘 다 목요일까지면 휴장이다
  assert.match(P.lock([...four, { k: 'sec_kr', name: '보안', p: 50, why: '시험용 까닭' }], { ...src(flat, flat, stock), at: { ...src(flat).at, list: '2026-12-30 20:56' } }, SAT).bad.join(), /명단/);
});
test('지수에서 하루가 통째로 빠지면 매기지 않는다. 만기가 됐는데 지수가 끊겼으면 바로 까닭을 낸다', () => {
  const s = S(i => (i === at + 20 ? 105 : i > at + 20 ? 95 : 100)), p = lock1('ks_up20', src(s)), g = (k, c = days) => P.grade(p, { ...src(k), cal: { kr: c } }, '2027-02-10');
  assert.equal(g(s).hit, 1); assert.match(g(s.filter((_, i) => i !== at + 10)).wait, new RegExp(`${days[at + 10]} 지수 값이 빠졌다`)); assert.equal(g(s.filter((_, i) => i !== at + 10)).hold, true);
  assert.equal(g(s.slice(0, at + 20)).hold, true); assert.match(g(s, days.slice(0, at + 15)).wait, /확인하기 전/); assert.match(g(s, days.slice(at + 5)).wait, /지나갔다/);
  assert.match(P.grade(p, { ...src(s.slice(0, at + 5)), cal: { kr: days.slice(0, at + 5) } }, '2027-02-10').wait, /멈췄다/);
  assert.match(P.due([p], [], { ...src(s), cal: { kr: days.slice(0, at + 20) } }, '2027-02-10').stuck[0].why, /확인하기 전/);                // 종목 표만 늦어도 까닭을 보인다
  const thu = { ...p, px: { ...p.px, d: days[at - 1] } }; assert.match(P.grade(thu, src(s)).wait, /잠그기 전에 장이 선 날/);                      // 잠근 뒤에 금요일이 나타났다
});
test('시작 값이 0.01이라도 달라졌으면 모르는 종목이고, 지수면 멈춘다', () => {
  const F = { kr: { fish: ['A', 'B', 'C', 'D', 'E'].map(c => ({ c, sec: '보안', in: true })) } }, two = (a, b) => S(i => (i > at ? b : a)), T = { A: two(100, 90), B: two(100, 99), C: two(100, 101), D: two(100, 103), E: two(100, 105) };
  const s = { ...src(flat, flat, T), fish: F }, p = lock1('sec_kr', s, { name: '보안' }), g = C => P.grade(p, { ...s, day: { kr: { ...T, C } } });
  assert.equal(P.grade(p, s).hit, 1); for (const C of [two(102, 101), two(100.01, 101), two(50, 50.5), two(50, 101)]) assert.equal(g(C).hold, true);
  const q = lock1('ks_up20', src(S(() => 5000))); for (const v of [5000.2, 5000.01]) assert.match(P.grade(q, src(S(i => (i === at ? v : 5000.1)))).wait, /바뀌었다/); assert.equal(globalThis.v, undefined);
});
test('동률과 경계는 저장하는 값과 같은 자로 판정한다', () => {
  const two = b => S(i => (i > at ? b : 100)), s = src(two(113), flat, { A: two(90), B: two(101), C: two(125), D: two(130) }), g = P.grade(lock1('sec_kr', s, { name: '보안' }), s); assert.deepEqual([g.hit, g.v], [0, 0]);
  const e = S(i => (i > at ? 90.0000005 : 100)), d = P.grade(lock1('ks_drop10', src(e)), src(e)); assert.equal(d.hit, d.v <= -10 ? 1 : 0);
});
test('잘못된 기록 한 줄이 나머지를 막지 않고, 되돌린 결과가 붙은 예측은 성적에서 뺀다', () => {
  const s = src(flat, flat, stock), ok = lock1('ks_up20', s), D = P.due([{ ...ok, id: 'x', k: 'sec_kr', items: [null, null, null] }, { ...ok, id: 'y', px: null }, { ...ok, id: 'z', px: { v: 1, get d() { throw new Error('깨짐'); } } }, ok], [], s, '2027-03-30');
  assert.equal(D.rows.length, 1); assert.deepEqual(D.stuck.map(x => x.id), ['x', 'y', 'z']);
  const r = P.score([ok], [{ id: ok.id, hit: 1, v: 1, d: 'a', end_d: 'b', restored: true }]); assert.deepEqual([r.all.n, r.restored], [0, 1]);
});
test('수집 파일에서 자료 만들기: 정규장 값이 아닌 날과 종목은 빼고, 장이 선 날은 표 전체로 센다', () => {
  const T = { d: ['20261229', '20261230', '20261231'], c: { A: [1, 2, null], B: [3, 4, 5], C: [6, 7, null] } }, f = { kospi: { updated: '2026-12-30 18:55', day: [['2026-12-30', 0, 0, 0, 9]] }, spx: { updated: '2027-01-02 08:05', day: [['2026-12-31', 7]] }, day: { updated: '2027-01-02T08:07:00+09:00', kr: { ...T, krx: ['20261229', '20261230'], odd: { B: ['20261230'] } }, us: T }, fish: { updated: 'u' } };
  const s = P.source(f, '2027-01-02'); assert.deepEqual(s.cal, { kr: ['2026-12-29', '2026-12-30', '2026-12-31'], us: ['2026-12-29', '2026-12-30', '2026-12-31'] });   // 한 종목이라도 값이 있으면 장이 선 날이다
  assert.deepEqual([s.day.kr.A[1][1], s.day.kr.B[1][1], s.day.kr.B[0][1], s.day.us.B[2][1], s.at.list], [2, null, 3, 5, 'u']); assert.deepEqual(s.ix, { kospi: [['2026-12-30', 9]], spx: [['2026-12-31', 7]] });
});

test('지수와 종목 표에서 같은 거래일이 함께 빠지면 매기지 않는다(휴장일 목록과 견준다)', async () => {
  const { createRequire } = await import('node:module'), Q = createRequire(import.meta.url), P = Q('../predict-core.js'), J = Q('../v2/judge-core.js'), D = ['2027-01-08']; while (D.length < 23) { let d = D.at(-1); do d = J.addDays(d, 1); while (!J.open('kr', d)); D.push(d); }
  const S = D.map((d, i) => [d, i === 20 ? 98 : i === 21 ? 102 : 100]), p = { k: 'ks_up20', for_date: '2027-01-09', px: { d: D[0], v: 100 }, days: 20 }, g = (ix, open) => P.grade(p, { ix: { kospi: ix }, cal: { kr: ix.map(x => x[0]) }, open }, '2027-03-01'), less = S.filter((_, i) => i !== 9); assert.equal(g(S, J.open).hit, 0); assert.equal(g(less).hit, 1, '목록이 없으면 답이 뒤집힌다'); assert.match(g(less, J.open).wait, /어긋난다/);
});
