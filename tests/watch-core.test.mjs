import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const W = require('../watch-core.js');

const at = (d, h) => new Date(Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00+09:00`)).toISOString();

test('점검: 상태별 신호등, 건너뛴 항목은 숨김', () => {
  const now = Date.parse(at('2026-12-11', 10));
  const row = { run_at: at('2026-12-11', 9), slot: 'morning', status: 'warn',
    items: [{ name: '아침 자료 수집', st: 'skip', why: '일요일' }, { name: '08:10 채널 정리', st: 'warn', why: '영상 0건' }] };
  const h = W.health(row, now);
  assert.equal(h.cls, 'mid');
  assert.equal(h.label, '점검 주의');
  assert.deepEqual(h.items.map((i) => i.name), ['08:10 채널 정리']);
  assert.equal(W.health({ ...row, status: 'fail' }, now).cls, 'dn');
  assert.equal(W.health({ ...row, status: 'ok' }, now).label, '점검 정상');
});

test('점검: 기록이 없거나 26시간 넘게 멈추면 알린다', () => {
  assert.equal(W.health(null).label, '점검 기록 없음');
  const h = W.health({ run_at: at('2026-12-10', 9), status: 'ok', items: [] }, Date.parse(at('2026-12-11', 12)));
  assert.equal(h.label, '점검 멈춤');
  assert.equal(h.items[0].name, '점검');
});
