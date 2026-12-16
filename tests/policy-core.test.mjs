import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const PC = require('../policy-core.js');

const row = (id, o = {}) => ({ id, region: 'kr', cat: '시장 개입', name: id, stage: '발표', dir: 'up', what: 'w', impact: 'i', sectors: [],
  next: null, next_date: null, first_date: '2026-11-01', changed: '2026-11-20', updated_at: '2026-11-20T00:00:00Z', ...o });

test('끝난 정책은 화면에서 빠지고 기록 수에는 남는다', () => {
  const P = PC.build([row('a'), row('b', { stage: '끝' })], '2026-12-10');
  assert.deepEqual(P.live.map(r => r.id), ['a']);
  assert.equal(P.count, 2);
});

test('순서: 새로 바뀐 것, 확인 날이 가까운 것, 날짜 없는 것', () => {
  const P = PC.build([
    row('none'),
    row('far', { next_date: '2027-03-01' }),
    row('near', { next_date: '2026-12-20' }),
    row('new', { changed: '2026-12-09' }),
  ], '2026-12-10');
  assert.deepEqual(P.live.map(r => r.id), ['new', 'near', 'far', 'none']);
  assert.equal(P.live[1].dday, 10);
  assert.ok(P.live[0].fresh && !P.live[1].fresh);
});

test('판정: 받침과 부담을 세고 칩은 많은 쪽', () => {
  const P = PC.build([row('a'), row('b'), row('c', { dir: 'down' })], '2026-12-10');
  assert.equal(P.head, '받치는 정책 2개, 누르는 정책 1개가 함께 간다');
  assert.deepEqual(P.chip, ['받침 우세', 'up']);
  assert.deepEqual(PC.build([row('a'), row('c', { dir: 'down' })], '2026-12-10').chip, ['엇갈림', 'mid']);
  assert.equal(PC.build([], '2026-12-10').chip, null);
});

test('30일 안 확인 날, 스냅샷', () => {
  const P = PC.build([row('a', { next_date: '2026-12-31' }), row('b', { next_date: '2027-02-01' }), row('c', { next_date: '2026-12-01' })], '2026-12-10');
  assert.deepEqual(P.soon.map(r => r.id), ['a']);
  const S = PC.snapshot(P);
  assert.equal(S.live.length, 3);
  assert.equal(S.live.find(r => r.name === 'c').dday, -9);
  assert.equal(S.soon30d[0].nextDate, '2026-12-31');
});

test('화면 표는 최근 7일 안에 바뀐 정책만, 판정과 스냅샷은 진행 중 전부(12/16 사용자)', () => {
  const P = PC.build([row('old', { changed: '2026-12-02' }), row('wk', { changed: '2026-12-09' }), row('now', { changed: '2026-12-16' })], '2026-12-16');
  assert.deepEqual(P.shown.map(r => r.id).sort(), ['now', 'wk']);
  assert.equal(P.live.length, 3);
  assert.equal(PC.snapshot(P).live.length, 3);
  // 오래 안 바뀌었어도 다음 확인 날이 7일 안이면 남긴다
  const Q = PC.build([row('soon', { changed: '2026-11-01', next_date: '2026-12-20' }), row('far', { changed: '2026-11-01', next_date: '2027-01-30' })], '2026-12-16');
  assert.deepEqual(Q.shown.map(r => r.id), ['soon']);
});
