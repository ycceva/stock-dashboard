import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const EC = require('../ev-core.js'), EV = require('../ev-view.js');

const follow = { stocks: [{ mk: 'KR', c: '000001', n: '가나' }, { mk: 'US', c: 'ABC', n: '에이비' }] };
const row = (id, event_date, end_date, title, stk, approx = false) => ({ id, event_date, end_date, title, approx, stk: { mk: 'KR', c: '000001', k: '매물', ...stk } });
const rows = [
  row(1, '2026-12-21', '2027-01-19', '대주주 매도', { pct: 4.9, of: '발행 대비' }),
  row(2, '2027-01-04', '2027-02-02', '임원 매도', { pct: 1.1, of: '발행 대비' }),
  row(3, '2027-01-05', null, '보호예수 해제', { mk: 'US', c: 'ABC', pct: 21, of: '유통 대비', url: 'javascript:alert(1)' }),
  row(4, '2027-02-09', null, '실적', { mk: 'US', c: 'ABC', k: '실적' }, true),
  row(5, '2027-03-31', null, '단계 해제', { mk: 'US', c: 'ABC', dtxt: '실적 뒤' }),
  row(6, '2027-01-02', null, '남의 종목', { c: '999999' }),
  row(7, '2026-12-20', null, '지난 일', {}),
  { id: 8, event_date: '2026-12-28', end_date: null, title: '美 CPI', approx: false, stk: null },
];
const M = EC.build({ rows, follow, today: '2026-12-25' });

test('관심종목의 남은 일정만, 매크로와 지난 일은 빠진다', () => {
  assert.deepEqual(M.list.map(x => x.id), [1, 2, 3, 4, 5]);
  assert.deepEqual(M.groups.map(g => [g.t, g.items.map(x => x.id)]), [['지금부터 2주', [1, 2, 3]], ['그다음 석 달', [4]], ['더 뒤와 날짜 미정', [5]]]);
});
test('시작이 지났어도 끝나지 않은 매도는 진행 중', () => {
  assert.equal(M.list[0].live, true);
  assert.equal(EC.build({ rows, follow, today: '2027-01-20' }).list.some(x => x.id === 1), false);
});
test('띠는 종목마다 한 줄, 분모가 같고 기간이 겹치면 비중을 더한다', () => {
  assert.deepEqual(M.strip.map(x => [x.n, x.pct, x.end]), [['가나', 6, '2027-02-02'], ['에이비', 21, null]]);
  assert.match(M.strip[0].so, /1\/4부터 임원 매도/);
  const two = EC.build({ rows: [row(1, '2027-01-02', null, 'a', { pct: 21, of: 'x' }), row(2, '2027-01-05', null, 'b', { pct: 24, of: 'x' })], follow, today: '2026-12-25' });
  assert.equal(two.strip[0].pct, 24);
  assert.equal(two.strip[0].left, 8);
});
test('못 불러온 것과 없는 것은 다르다', () => {
  const bad = EC.build({ rows: null, follow, today: '2026-12-25' }), none = EC.build({ rows: [], follow, today: '2026-12-25' });
  assert.match(EV.strip(bad), /못 불러왔어요/); assert.equal(EV.strip(none), '');
  assert.match(EV.all(none), /잡힌 일정이 없습니다/);
  assert.ok(EC.snapshot(bad).error);
});
test('화면: 오늘, 날짜 미정, 위험한 링크 거르기', () => {
  const h = EV.all(M);
  assert.match(h, /날짜 미정/); assert.match(h, /D-11/); assert.ok(!h.includes('javascript:'));
  assert.match(EV.all(EC.build({ rows, follow, today: '2027-01-05' })), /<b>오늘<\/b>/);
});
test('스냅샷은 날짜 미정을 날짜로 넘기지 않는다', () => {
  const S = EC.snapshot(M); assert.equal(S.items.length, 5);
  assert.deepEqual([S.items[4].d, S.items[4].when], [null, '실적 뒤']);
});
