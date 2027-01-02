// 시장 판정(market-core.js)과 새 자료의 해석: node --test tests/v2-market.test.mjs. 지어낸 자료만 쓴다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as P from '../supabase/functions/v2-collect/parse.js';
const R = createRequire(import.meta.url), J = R('../v2/judge-core.js'), M = R('../v2/market-core.js'), T = '2027-03-10T23:30:00Z';   // 한국 3/11(목) 08:30
const back = (m, n) => { const L = []; for (let i = 0; i < n; i++) L.unshift(J.lastSession(m, T, i)); return L; }, kr = back('kr', 260), us = back('us', 260), ym = (n, e = '2027-01-01') => M.mon(e, -n);
const row = (k, period, v) => ({ k, period, rev: 1, v }), wk = (() => { const L = []; for (let d = '2025-09-01'; d < '2027-03-11'; d = J.addDays(d, 1)) if (new Date(d).getUTCDay() % 6) L.push(d); return L; })();
// 편한 시장: S&P는 오르고, 금리는 4.5%에서 내리고, 물가는 느려진다
function world(o = {}) {
  const f = { spx: i => 5000 + i * 5, cr: () => .5, y10: i => 4.6 - i / 1e3, hy: () => 3, core: i => 100 * 1.002 ** i, pre: i => 100 * 1.002 ** i, ks: i => 5000 + i, fo: () => 1000, krw: () => 1300, oil: () => 70, lead: i => 100 + i / 10, coin: i => 100 + i / 10, aa: () => 4.1, k10: () => 3.5, ...o }, out = [];
  us.forEach((d, i) => out.push(row('us.spx', d, f.spx(i)), row('us.credit20', d, f.cr(i)), row('us.y10', d, f.y10(i)), row('us.hy', d, f.hy(i)))); kr.forEach((d, i) => out.push(row('kr.kospi', d, f.ks(i)), row('kr.foreign', d, f.fo(i)), row('kr.cap', d, 4e7), row('kr.vol', d, 1e5)));
  wk.forEach((d, i) => out.push(row('fx.krw', d, f.krw(i)), row('oil.wti', d, f.oil(i)), row('kr.y10', d, f.k10(i)), row('kr.y3', d, 3.4), row('kr.aa3', d, f.aa(i))));
  for (let n = 30; n >= 0; n--) { const d = ym(n), i = 30 - n; out.push(row('us.cpce', d, f.core(i)), row('us.ccpi', d, f.pre(i)), row('kr.ccpi', M.mon(d, 1), f.core(i)), row('kr.lead', d, f.lead(i)), row('kr.coin', d, f.coin(i)), row('us.cli', d, f.lead(i)), row('us.ip', d, f.coin(i))); }
  return out.filter(r => r.v != null);
}
const inv = Object.fromEntries(kr.slice(-30).map((d, i) => [d, { KOSPI: [1000, -50, i > 27 ? 30 : -10] }])), at = (w, o = {}, prev = null) => M.more(w, T, { inv, us: { weight: '유지' }, ...o }, prev);

test('미국의 새로 사기: 세 조건이 모두 맞으면 허용, 하나씩 어긋나면 선별, 비면 미확정', () => {
  const s = at(world()); assert.equal(s.us.entry, '허용'); assert.deepEqual([s.us.crash.on, s.us.crash.p], [false, null]);
  for (const [o, k] of [[{ spx: i => 9000 - i * 3 }, 'spx200'], [{ cr: () => -3.01 }, 'credit20'], [{ y10: () => 5 }, 'y10']]) { const r = at(world(o)).us; assert.deepEqual([r.entry, r.raw.by], ['선별', [k]], k); }
  assert.equal(at(world({ cr: () => -3 })).us.conds[1].ok, true); assert.equal(at(world({ spx: i => (i === 259 ? null : 5000 + i) })).us.entry, '미확정'); assert.equal(at(world({ spx: i => 9000 - i })).us.crash.p, 23);
});
test('미국도 10% 넘게 빠지면 이름이 있어야 열리고, 무너지는 중과 비중 축소는 돌아올 때까지 멈춘다', () => {
  const w = world({ spx: i => (i === 230 ? 9000 : 6000 + i) }), s = at(w); assert.equal(s.us.must, true); assert.equal(s.us.entry, '미확정'); assert.equal(at(w, { us: { weight: '유지', crash: '흔들림' } }).us.entry, '허용'); const bad = at(w, { us: { weight: '유지', crash: '무너지는 중' } }); assert.equal(bad.us.entry, '중단');
  assert.equal(at(world(), {}, { more: bad }).us.entry, '중단'); assert.equal(at(world(), { us: { weight: '유지', crash: '회복 시도' } }, { more: bad }).us.entry, '허용'); const c = at(world(), { us: { weight: '축소' } }); assert.equal(c.us.entry, '중단'); assert.equal(at(world(), { us: { weight: '보류' } }, { more: c }).us.entry, '중단'); assert.equal(at(world(), {}, { more: c }).us.entry, '허용');
});
test('물가와 금리: 석 달 변화 0.2%p로 재가속과 둔화를 가르고, 근원 PCE와 근원 CPI가 반대면 엇갈림이다', () => {
  const p = (w1, w2, o = {}) => M.price({ core: w1 && { w: w1 }, pre: w2 && { w: w2 }, burden: false, rate20: -.1, wide: false, ...o }).v; assert.deepEqual([p('둔화', '둔화'), p('그대로', '둔화'), p('재가속', '그대로'), p('둔화', '둔화', { burden: true }), p('둔화', '둔화', { rate20: .1, wide: true }), p(null, null), p('둔화', '둔화', { wide: null })], ['완화', '중립', '부담', '부담', '위험', null, null]);
  assert.equal(M.price({ core: { w: '재가속' }, pre: { w: '둔화' }, burden: false, rate20: 0, wide: false }).inf, '엇갈림'); assert.equal(M.price({ core: { w: '그대로' }, burden: false, rate20: -.1, wide: true }).weak, true);
  const s = [...Array(16)].map((_, i) => [ym(15 - i), i < 15 ? 100 : 100]), q = s.map(([d], i) => [d, i >= 12 ? 100 * (1 + [.02, .02, .02, .022][i - 12]) : 100]); assert.equal(M.turn(q).w, '재가속'); assert.equal(M.turn(s).w, '그대로'); assert.equal(M.turn(s.slice(-14)), null);
});
test('경기: 선행지수의 수준과 석 달 변화, 실물 평균으로 여섯 이름이 정해진다', () => {
  const S = (a, b) => [...Array(8)].map((_, i) => [ym(7 - i), i < 5 ? a : b]), up = [...Array(8)].map((_, i) => [ym(7 - i), i]), dn = up.map(([d, v]) => [d, -v]), v = (l, r) => M.cycle(l, r).v;
  assert.deepEqual([v(S(100, 100.2), up), v(S(100.5, 100.3), up), v(S(100.5, 100.3), dn), v(S(99, 99.3), up), v(S(99.9, 99.6), dn), v(S(100, 100.1), up), v(S(100.5, 100.3), []), v([], up)], ['확장', '둔화 예고', '둔화 확정', '회복', '수축', '횡보', '둔화', null]);
});
test('정세의 부담: 하나면 주의, 둘이면 부담, 결과가 갈릴 만큼 모르면 모름', () => { const b = (...a) => M.burden(...a).v; assert.deepEqual([b(5, 20), b(5, 0, false), b(1, 1, false), b(1, 1), b(5, null), b(5, 20, null), b(5, 1, null)], ['부담', '주의', '없음', null, null, '부담', null]); });
test('수급은 세 주체를 따로 더하고, 하루라도 비면 말하지 않는다. 미국 판정과 한국 판정은 서로 바꾸지 않는다', () => {
  const s = at(world()); assert.deepEqual(s.flows.sum, { foreign: 20000, pension: -1000, pef: -120 }); assert.deepEqual(s.flows.run, { foreign: 20, pension: -20, pef: 2 }); const g = { ...inv }; delete g[kr.at(-3)]; const z = at(world(), { inv: g }); assert.equal(z.flows, null); assert.ok(z.late.some(x => x.k === 'kr.invest')); assert.equal(z.us.entry, '허용');
  assert.equal(J.judge(world({ spx: () => null }), T, { weight: '유지' }).kr.entry, '허용');
});
test('20거래일 뒤: 상태마다 센 범위를 지금 값에 곱한다. 평소와 함께 준다', () => {
  const s = at(world()); assert.deepEqual([s.way.kr.state, s.way.us.state], ['위위삼', '5% 위']); assert.equal(s.way.kr.q[2], Math.round(1.0054 * s.way.kr.now)); assert.equal(s.way.kr.q.length, 5); assert.ok(s.way.kr.sep < s.way.kr.n); assert.equal(M.after('kr', '2026-12-30', 20), '2027-01-29'); assert.equal(M.after('us', '2026-12-31', 20), '2027-02-01'); assert.equal(M.way('kr', '없는상태', 1), null);
  for (const m of ['kr', 'us']) for (const [q, up, n, sep] of Object.values(M.WAY[m].s)) assert.ok(q.every((x, i) => !i || x > q[i - 1]) && up > 0 && up < 100 && sep * 20 <= n + 20 * sep);
});
test('늦은 월별 자료와 낡은 환율은 늦음으로 나오고 값에는 낡음 표시가 붙는다', () => {
  const s = at(world().filter(r => !(r.k === 'us.cpce' && r.period >= '2026-12-01') && !(r.k === 'fx.krw' && r.period > '2027-03-01'))); assert.ok(s.late.some(x => x.k === 'us.cpce' && /2027-01 값이 있어야/.test(x.why))); assert.ok(s.late.some(x => x.k === 'fx.krw')); assert.equal(s.facts.pceCore.old, true); assert.equal(s.facts.krw.old, true); assert.equal(s.facts.krw3, undefined);
});
test('새 자료의 해석: 환율 날짜는 그 시장의 시차로, 끝나지 않은 날과 주말은 빼고, 월별은 첫날이 주말이어도 받는다', () => {
  const now = Date.parse('2027-03-10T23:30:00Z'), ts = d => Date.parse(d + 'T00:00:00Z') / 1e3, y = { chart: { result: [{ meta: { symbol: 'KRW=X', gmtoffset: 0 }, timestamp: ['2027-03-05', '2027-03-06', '2027-03-09', '2027-03-10'].map(ts), indicators: { quote: [{ close: [1300, 1301, 1302.123456, 1303] }] } }] } };
  assert.deepEqual(P.fx('fx.krw', y, now, 'KRW=X', '원', '2027-01-01').map(r => [r.d, r.v]), [['2027-03-05', 1300], ['2027-03-09', 1302.1235]]); assert.throws(() => P.fx('fx.krw', y, now, 'JPY=X', '엔', '2027-01-01'), /다른 종목/);
  const f = P.fred('us.ccpi', { observations: [{ date: '2026-08-01', value: '330.1' }, { date: '2026-11-01', value: '.' }] }, '2026-01-01', '지수', 'FRED'); assert.deepEqual(f.map(r => r.d), ['2026-08-01']); assert.equal(P.check(f, now, J.open).length, 1);
  assert.equal(P.check([{ k: 'kr.y10', d: '2027-03-11', v: 3 }], Date.parse('2027-03-11T05:00:00Z'), J.open).length, 0); assert.throws(() => P.check([{ k: 'us.spx', d: '2027-01-18', v: 7000 }], now, J.open), /휴장/); assert.throws(() => P.check([{ k: 'fx.krw', d: '2027-03-09', v: 13 }], now, J.open), /크기/);
  assert.equal(P.treasury('Date,"2 Yr","10 Yr"\n03/09/2027,4.9,5.1', [], '2027-01-01', 'us.y2', /^2 yr$/i)[0].v, 4.9);
});
test('검증에서 나온 경계: 미국의 멈춤은 글을 못 쓴 날에도 이어지고, 낡은 실물은 확인이 아니며, 거래일로 세고, 꼭 20%도 넘은 것이다', () => {
  const on = at(world(), { us: { weight: '축소' } }), gap = at(world(), { us: null }, { more: on }), back2 = at(world(), { us: { weight: '보류' } }, { more: gap }); assert.deepEqual([gap.us.stops[1].on, back2.us.stops[1].on, back2.us.entry], [true, true, '중단']); assert.equal(at(world(), {}, { more: on }).us.freed[0].n, '비중 축소'); assert.equal(at(world(), { us: { weight: '확대', crash: '무너지는 중' } }).us.moved, '확대|중단');
  const old = at([...world(), ...[...Array(16)].map((_, i) => row('kr.exvol.comm', M.mon('2025-12-01', -i), 200 - i))]); assert.equal(old.facts.volComm.old, true); assert.equal(R('../v2/pick-core.js').real('광네트워크', 'kr', old.facts), null);
  assert.equal(M.burden(0, (72 / 60 - 1) * 100, false).v, '주의'); assert.equal(M.price({ core: { w: '재가속', d: '2026-12-01' }, pre: { w: '둔화', d: '2026-12-01' }, burden: false, rate20: 0, wide: false }).inf, '재가속'); assert.equal(M.price({ core: { w: '재가속', d: '2026-11-01' }, pre: { w: '둔화', d: '2026-12-01' }, burden: false, rate20: 0, wide: false }).inf, '엇갈림');
  const hole = at(world().filter(r => !(r.k === 'us.y10' && r.period === us.at(-11)))); assert.ok(Math.abs(hole.facts.y10d20.v - -.02) < .001);
});
