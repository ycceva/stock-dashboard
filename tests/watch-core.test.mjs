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

test('트리거: 오늘과 어제만, 오늘 먼저, 큰 것과 관심 것 먼저', () => {
  const rows = [
    { id: 1, created_at: at('2026-12-11', 10), size: '중간', interest: true, dir: '좋음' },
    { id: 2, created_at: at('2026-12-11', 12), size: '큼', interest: false, dir: '나쁨' },
    { id: 3, created_at: at('2026-12-10', 14), size: '큼', interest: true, dir: '좋음' },
    { id: 4, created_at: at('2026-12-09', 14), size: '큼', interest: true, dir: '좋음' },
    { id: 5, created_at: at('2026-12-11', 0) , size: '중간', interest: false, dir: '?' },  // 한국 0시는 오늘
  ];
  const T = W.triggers(rows, '2026-12-11');
  assert.deepEqual(T.map((t) => t.id), [2, 1, 5, 3]);
  assert.equal(T[0].dirCls, 'dn');
  assert.equal(T[2].dirCls, 'ph');
  assert.equal(T[3].isToday, false);
});
