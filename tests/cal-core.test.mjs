import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CC = require('../cal-core.js');

const cal = { asof: '2026-12-05', head: 'h', cells: [
  { ym: '2026-12', one: 'a', items: [{ d: '12/10', end: '2026-12-10', t: 'FOMC', w: 'x' }], prep: 'p1' },
  { ym: '2027-01', one: 'b', items: [], prep: 'p2' },
  { ym: '2027-02', to: '2027-06', one: 'c', items: [], prep: 'p3' },
] };

test('세 칸 이름은 오늘 기준: 같은 달 이달, 다음 달, 그 뒤는 몇 달 후', () => {
  const C = CC.cells(cal, '2026-12-05');
  assert.deepEqual(C.map(c => [c.when, c.month]), [['이달', '12월'], ['다음 달', '1월'], ['몇 달 후', '2~6월']]);
  assert.equal(C[0].items[0].past, false);
});

test('달이 바뀌면 지난 칸은 빠지고 지난 일정은 흐리게', () => {
  const C = CC.cells(cal, '2027-01-03');
  assert.deepEqual(C.map(c => c.when), ['이달', '다음 달']);
  assert.equal(CC.cells(cal, '2026-12-11')[0].items[0].past, true);
});

test('기록이 9일 넘게 지나면 stale, 다음 큰 일정', () => {
  const ev = [{ d: '2026-12-04', t: '美 고용보고서' }, { d: '2026-12-08', end: '2026-12-09', t: 'FOMC(점도표)' }, { d: '2026-12-10', t: '美 OECD 경기선행지수' }];
  const M = CC.build({ today: '2026-12-15', cal, events: ev });
  assert.equal(M.stale, true);
  assert.equal(CC.build({ today: '2026-12-07', cal, events: ev }).next.t, 'FOMC(점도표)');
  assert.equal(CC.build({ today: '2026-12-07', cal: null, events: [] }).cells.length, 0);
});

test('큰 일정 고르기: 전략 회의 FOMC와 경기 지표는 금색 아님', () => {
  assert.ok(CC.BIG.test('FOMC(점도표)'));
  assert.ok(!CC.BIG.test('FOMC(전략 논의 회의·금리결정 없음)'));
  assert.ok(!CC.BIG.test('美 OECD 경기선행지수'));
  assert.ok(CC.BIG.test('일본은행(전망 보고서)'));
  const S = CC.snapshot(CC.build({ today: '2026-12-05', cal, events: [] }), [{ d: '2026-12-17', end: '2026-12-18', t: '일본은행' }, { d: '2027-09-01', t: '美 CPI' }], '2026-12-05');
  assert.deepEqual(S.bigNext7m.map(e => e.t), ['일본은행']);
  // 화면 세 칸 본문도 같이(12/6 대조)
  assert.equal(S.cells.length, CC.build({ today: '2026-12-05', cal, events: [] }).cells.length);
  if (S.cells.length) { assert.ok('one' in S.cells[0]); assert.ok(Array.isArray(S.cells[0].items)); }
});
