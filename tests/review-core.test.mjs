// 투자의견 채점과 반박 시험: node --test tests/review-core.test.mjs (지어낸 자료)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../review-core.js');

// 12/1부터 평일 종가. 지수는 100에서 하루 1씩
const days = []; for (let d = '2026-12-01'; d <= '2026-12-25'; d = R.addDays(d, 1)) if (new Date(d + 'T00:00:00Z').getUTCDay() % 6) days.push(d);
const line = f => days.map((d, i) => [d, f(i)]), z = d => d.replace(/-/g, '');
const ix = { kospi: line(i => 100 + i), kosdaq: line(i => 100 + i) };
const day = { kr: { d: days.map(z), c: { A: days.map((_, i) => 100 + 3 * i), B: days.map((_, i) => 100 + 3 * i), C: days.map((_, i) => 100 - i) } }, us: { d: days.map(z), c: { SPY: days.map(() => 100), NET: days.map((_, i) => 100 + i) } } };
const fish = { kr: { fish: [{ c: 'A', n: '가나보안', sec: '보안', in: true }, { c: 'B', n: '가나', sec: '보안', in: true }, { c: 'C', n: '반도체사', sec: 'AI HW', in: true }] }, us: { fish: [{ c: 'NET', n: '클라우드', sec: '보안', in: true }, { c: 'AI', n: 'C3', sec: '보안', in: false }] } };
const op = (d, stance, body = {}) => ({ kind: 'daily', for_date: d, stance, written_at: d, body });
const src = { ix, day, fish };

test('지수 판정: 구간마다 그날 아침 뒤 첫 종가부터, 끝난 구간은 짧아도 매긴다', () => {
  const S = R.build([op('2026-12-02', '경계'), op('2026-12-09', '경계'), op('2026-12-10', '비중 유지'), op('2026-12-24', '분할 매수'), { ...op('2026-12-24', '비중 확대'), kind: 'weekly' }], src, '2026-12-26');
  const [a, b, c] = S.stances;
  assert.deepEqual([a.from, a.to, a.ks, a.v], ['2026-12-02', '2026-12-09', 5.9, '빗나감']);   // 12/2 101 → 12/10 107
  assert.deepEqual([b.v, b.n], ['늦음', 10]);
  assert.deepEqual([c.stance, c.to, c.v], ['분할 매수', null, '아직 이름']);
  assert.equal(S.now, c); assert.equal(R.build([], src, '2026-12-26'), null);
});
test('돈이 가는 곳: 주도는 지수보다 나아야, 소외는 못해야 맞음. 이레 넘게 안 나오면 끝', () => {
  const lead = (...L) => ({ top: { lead: L.map(([name, v, mk]) => ({ name, v, mk })) } });
  const S = R.build([op('2026-12-02', '관망', lead(['보안', '주도 시작'], ['AI HW', '소외'], ['보안', '주도', 'US'])), op('2026-12-03', '관망', lead(['보안', '주도'])), op('2026-12-10', '관망', lead(['보안', '꺾임'])), op('2026-12-11', '관망')], src, '2026-12-26').themes;
  const g = (n, s, mk = 'KR') => S.find(x => x.name === n && x.side === s && x.mk === mk);
  assert.deepEqual([g('보안', 'up').to, g('보안', 'up').ret, g('보안', 'up').count, g('보안', 'up').res], ['2026-12-09', 17.5, 2, '맞음']);   // 12/2 103 → 12/10 121
  assert.equal(g('보안', 'dn').res, '빗나감');        // 꺾인다고 했는데 더 올랐다
  assert.deepEqual([g('AI HW', 'dn').res, g('AI HW', 'dn').to], ['맞음', '2026-12-02']);  // 12/11에 이레를 넘겨 끝난 것으로
  assert.deepEqual([g('보안', 'up', 'US').ret, g('보안', 'up', 'US').idx], [1, 0]);
});
test('주목 종목: 좋게 본 것만 처음 고른 날부터, 이름에서 긴 종목 먼저, 낱말 AI는 종목이 아니다', () => {
  assert.deepEqual(R.pickItems({ name: '보안(가나보안, NET), 피지컬 AI, HD현대' }, fish).map(x => x.c), ['A', 'NET']);
  const S = R.build([op('2026-12-02', '관망', { picks: [{ name: '가나보안', tone: 'up' }, { name: '반도체사', tone: 'dn' }, { name: '지주사', tone: 'up' }] }), op('2026-12-09', '관망', { picks: [{ name: '가나보안', tone: 'up' }] })], src, '2026-12-26').picks;
  assert.deepEqual([S.n, S.rows[0].d, S.beat, S.none, S.res], [1, '2026-12-02', 1, ['지주사'], '아직 이름']);
});
test('바뀌는 조건: 다 맞았는데 안 바꾼 날, 바꾼 날의 전날 조건, 까닭 없이 바꾼 글', () => {
  const c = (label, ...ok) => ({ conds: [{ label, if: 'x', items: ok.map((o, i) => ({ t: (o.t || '조건') + i, ok: o.ok ?? o })) }] });
  const S = R.build([op('2026-12-07', '비중 유지', c('경계로 복귀', true, true)), op('2026-12-08', '비중 유지', c('경계로 복귀', true, true)), op('2026-12-09', '경계', c('비중 유지로 복귀', true, false)), op('2026-12-10', '비중 유지', c('경계로 복귀', false)), op('2026-12-11', '비중 유지', c('경계로 복귀', { t: '다른 조건', ok: false }))], src, '2026-12-26').conds;
  assert.deepEqual(S.late.map(l => [l.to, l.from, l.days]), [['경계', '2026-12-07', 2]]); assert.ok(S.late[0].cost > 0);
  assert.deepEqual(S.flips.map(f => [f.d, f.done, f.all]), [['2026-12-09', 2, 2], ['2026-12-10', 1, 2]]);
  assert.deepEqual([S.moved, S.res], [['2026-12-11'], '안 지킴']);
  assert.equal(R.build([op('2026-12-07', '관망')], src, '2026-12-26').conds.res, '자료 없음');
});
test('고칠 점: 산 것 셋까지, 날마다 남긴 답을 센다', () => {
  const f = (id, state = 'live') => ({ id, no: '<b>' + id + ' 반박', t: id + ' 고치기', how: '세는 법', state, from: '2026-12-26', until: '2027-01-23' });
  const row = R.latest([{ for_date: '2026-12-19', body: {} }, { for_date: '2026-12-26', body: { headline: 'h', rebut: [{ said: '<b>말', but: '반박' }], fixes: [f('a'), f('b', 'bad'), f('c'), f('d'), f('e')] } }]);
  assert.deepEqual(R.liveFixes(row).map(x => x.id), ['a', 'c', 'd']);
  const ops = [op('2026-12-26', '관망'), op('2026-12-27', '관망', { fixes: [{ id: 'a', did: '반영', t: '가격을 적었다' }], skip: [{ k: '공매도 잔고', why: '자료가 멈춤' }] }), op('2026-12-28', '관망')];
  const a = R.answers('a', ops, '2026-12-26'); assert.deepEqual([a.days, a.did, a.silent], [2, 1, 1]);
});
test('−15%로 마감하면 그 건은 끝나고, 다시 고르면 새 건이다. 살 수 없던 전날 종가로 재지 않는다', () => {
  const px = [100, 200, 190, 165, 180, 190, 200, 210, 220, 230], d10 = days.slice(0, 10);
  const s2 = { ix, fish, day: { kr: { d: d10.map(z), c: { A: px } }, us: { d: [], c: {} } } }, pk = p => ({ picks: [{ name: '가나보안', tone: 'up', items: [{ mk: 'KR', c: 'A', n: '가나보안' }], ...p }] });
  const S = R.build([op(d10[1], '관망', pk()), op(d10[2], '관망', pk()), op(d10[4], '관망', pk())], s2, d10[9]).picks;
  assert.equal(S.n, 2); assert.equal(S.stops, 1);
  const [a, b] = [...S.rows].sort((x, y) => x.d.localeCompare(y.d));
  assert.deepEqual([a.d, a.ret, a.stop], [d10[1], -17.5, d10[3]]);   // 200에 사서 165에 끝남. 전날 100부터 재면 +120%로 보인다
  assert.deepEqual([b.d, b.ret, b.stop], [d10[4], 27.8, null]);
});
test('확률: 한 주에 하나, 기한이 되면 센다. 10% 하락은 닿은 날 맞음', () => {
  const long = []; for (let d = '2026-09-01'; long.length < 60; d = R.addDays(d, 1)) if (new Date(d + 'T00:00:00Z').getUTCDay() % 6) long.push(d);
  const K = long.map((d, i) => [d, i < 10 ? 100 : i < 20 ? 88 : 120]), s2 = { ix: { kospi: K, kosdaq: K }, fish, day };
  const f = (a, b) => ({ fc: [{ k: 'drop10', p: a, why: 'x' }, { k: 'up20', p: b, why: 'x' }] });
  const P = R.build([op(long[0], '관망', f(30, 60)), op(long[1], '관망', f(90, 90)), op(long[55], '관망', f(20, 60))], s2, long[59]).probs;
  assert.deepEqual([P.n, P.done], [4, 2]);                                   // 둘째 날은 같은 주라 세지 않고, 마지막 것은 기한 전
  assert.deepEqual(P.rows.filter(x => x.hit != null).map(x => [x.k, x.p, x.hit]), [['drop10', 30, 1], ['up20', 60, 1]]);
  assert.equal(P.brier, 0.325); assert.equal(P.res, '아직 이름');            // (0.7² + 0.4²) ÷ 2
  assert.equal(R.build([op(long[0], '관망', { fc: [{ k: 'drop10', p: 130 }, { k: '없는 것', p: 10 }] })], s2, long[59]).probs.n, 0);
});
// 1/1 사용자: 놓친 상승도 손실과 똑같이 채점한다
test('경계 뒤 오른 것과 사자 뒤 내린 것을 같은 크기에서 빗나감으로 친다', () => {
  const v = (stance, r) => { const L = line(i => (i <= 1 ? 100 : 100 + r)); return R.build([op('2026-12-02', stance)], { ...src, ix: { kospi: L, kosdaq: L } }, '2026-12-26').stances[0].v; };
  assert.deepEqual([v('경계', 2.5), v('비중 확대', -2.5), v('경계', -2.5), v('비중 확대', 2.5)], ['빗나감', '빗나감', '맞음', '맞음']);
  assert.deepEqual([v('경계', 1.5), v('비중 확대', -1.5)], ['무난', '무난']);
  const w = (x, y) => R.build([op('2026-12-02', '경계')], { ...src, ix: { kospi: line(i => (i <= 1 ? 100 : x)), kosdaq: line(i => (i <= 1 ? 100 : y)) } }, '2026-12-26').stances[0].v;
  assert.deepEqual([w(101.87, 102.13), w(101.95, 101.95)], ['빗나감', '무난']);   // 평균이 정확히 2%면 빗나감, 1.95%는 아니다
});
