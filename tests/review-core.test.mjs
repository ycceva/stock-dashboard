// 투자의견 채점과 반박 시험: node --test tests/review-core.test.mjs (지어낸 자료)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../review-core.js'), V = require('../review-view.js');

// 12/1부터 평일 종가. 지수는 100에서 하루 1씩
const days = []; for (let d = '2026-12-01'; d <= '2026-12-25'; d = R.addDays(d, 1)) if (new Date(d + 'T00:00:00Z').getUTCDay() % 6) days.push(d);
const line = f => days.map((d, i) => [d, f(i)]), z = d => d.replace(/-/g, '');
const ix = { kospi: line(i => 100 + i), kosdaq: line(i => 100 + i) };
const day = { kr: { d: days.map(z), c: { A: days.map((_, i) => 100 + 3 * i), B: days.map((_, i) => 100 + 3 * i), C: days.map((_, i) => 100 - i) } }, us: { d: days.map(z), c: { SPY: days.map(() => 100), NET: days.map((_, i) => 100 + i) } } };
const fish = { kr: { fish: [{ c: 'A', n: '가나보안', sec: '보안', in: true }, { c: 'B', n: '가나', sec: '보안', in: true }, { c: 'C', n: '반도체사', sec: 'AI HW', in: true }] }, us: { fish: [{ c: 'NET', n: '클라우드', sec: '보안', in: true }, { c: 'AI', n: 'C3', sec: '보안', in: false }] } };
const op = (d, stance, body = {}) => ({ kind: 'daily', for_date: d, stance, written_at: d, body });
const src = { ix, day, fish };

test('지수 판정: 구간마다 그날 아침 직전 종가부터, 끝난 구간은 짧아도 매긴다', () => {
  const S = R.build([op('2026-12-02', '경계'), op('2026-12-09', '경계'), op('2026-12-10', '비중 유지'), op('2026-12-24', '분할 매수'), { ...op('2026-12-24', '비중 확대'), kind: 'weekly' }], src, '2026-12-26');
  const [a, b, c] = S.stances;
  assert.deepEqual([a.from, a.to, a.ks, a.v], ['2026-12-02', '2026-12-09', 6, '빗나감']);   // 12/1 100 → 12/9 106
  assert.deepEqual([b.v, b.n], ['늦음', 10]);
  assert.deepEqual([c.stance, c.to, c.v], ['분할 매수', null, '아직 이름']);
  assert.equal(S.now, c); assert.equal(R.build([], src, '2026-12-26'), null);
});
test('돈이 가는 곳: 주도는 지수보다 나아야, 소외는 못해야 맞음. 이레 넘게 안 나오면 끝', () => {
  const lead = (...L) => ({ top: { lead: L.map(([name, v, mk]) => ({ name, v, mk })) } });
  const S = R.build([op('2026-12-02', '관망', lead(['보안', '주도 시작'], ['AI HW', '소외'], ['보안', '주도', 'US'])), op('2026-12-03', '관망', lead(['보안', '주도'])), op('2026-12-10', '관망', lead(['보안', '꺾임'])), op('2026-12-11', '관망')], src, '2026-12-26').themes;
  const g = (n, s, mk = 'KR') => S.find(x => x.name === n && x.side === s && x.mk === mk);
  assert.deepEqual([g('보안', 'up').to, g('보안', 'up').ret, g('보안', 'up').count, g('보안', 'up').res], ['2026-12-09', 18, 2, '맞음']);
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
  assert.match(V.condText(S), /"경계" 조건이 다 맞았는데 2일 동안.*2개 모두 맞아.*2개 중 1개만 맞아/);
  assert.equal(R.build([op('2026-12-07', '관망')], src, '2026-12-26').conds.res, '자료 없음');
});
test('고칠 점: 산 것 셋까지, 날마다 남긴 답을 센다, 맨 위 두 줄', () => {
  const f = (id, state = 'live') => ({ id, t: id + ' 고치기', state, from: '2026-12-26', until: '2027-01-23' });
  const row = R.latest([{ for_date: '2026-12-19', body: {} }, { for_date: '2026-12-26', body: { headline: 'h', rebut: [{ said: '<b>말', but: '반박' }], fixes: [f('a'), f('b', 'bad'), f('c'), f('d'), f('e')] } }]);
  assert.deepEqual(R.liveFixes(row).map(x => x.id), ['a', 'c', 'd']);
  const ops = [op('2026-12-26', '관망'), op('2026-12-27', '관망', { fixes: [{ id: 'a', did: '반영', t: '가격을 적었다' }], skip: [{ k: '공매도 잔고', why: '자료가 멈춤' }] }), op('2026-12-28', '관망')];
  const a = R.answers('a', ops, '2026-12-26'); assert.deepEqual([a.days, a.did, a.silent], [2, 1, 1]);
  const h = V.notes(R.notes(ops[1], row)); assert.match(h, /공매도 잔고<\/b> 자료가 멈춤/); assert.match(h, /고칠 점 반영.*a 고치기/);
  assert.equal(V.notes(R.notes(ops[0], row)), '');
  const s = V.section({ score: R.build(ops, src, '2026-12-28'), row, fixes: [{ ...f('a'), a }], today: '2026-12-28' });
  assert.match(s, /&lt;b&gt;말/); assert.match(s, /1\/23에 확인/); assert.match(s, /반영 1일, 답 없음 1일/); assert.doesNotMatch(s, /undefined|NaN/);
  assert.match(V.section({ score: null, row: null, fixes: [] }), /첫 반박은 토요일에/);
});
