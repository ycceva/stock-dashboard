// 기존 화면(check-view.js)을 지울 때 함께 지운다
// 자료 점검 시험: node --test tests/check-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import C from '../check-core.js';
import V from '../check-view.js';

const DAYS = ['2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'], z = d => d.replace(/-/g, '');
const fish = (at, n = 100, miss = 0) => Array.from({ length: n }, (_, i) => ({ c: String(i), consAt: i < miss ? '20261220' : at }));
const files = () => ({
  foreign_today: { dates: DAYS }, futures: { dates: DAYS }, credit: { dates: DAYS, kospi: [1, 1, 1, 1, 1, null] },
  short: { dates: DAYS, bal: [1, 1, 1, 1, null, null], lend: { dates: DAYS } }, kospi_val: { dates: DAYS, per: [7, 7, 7, 7, 7, 7.25] },
  kospi_chart: { day: DAYS.map(d => [d]) }, weekly: { dates: ['20261218', '20261224'] },
  fish: { updated: '2026-12-26T08:10:00+09:00', kr: { asof: { chart: '20261224' }, fish: fish('20261226') }, us: { asof: { chart: '20261224' } } }, fish_day: { kr: { krx: ['20261223', '20261224'] } }, risk: { asof: '2026-12-24' },
  research: { items: [{ d: '2026-12-24' }] }, ai_tracker: { revenue: { openai: { est: [['2026-12-24', 1]] } } }, cape: { dates: ['2026-12-01'] },
});
const run = (f, o = {}) => C.judge(f, { today: '2026-12-26', steps: {}, ...o }), get = (L, id) => L.find(i => i.id === id);

const now = Date.parse('2026-12-26T09:30:00+09:00'), chk = (items, o = {}) => ({ at: '2026-12-26T08:20:00+09:00', phase: 'done', items, ...o });
const base = { now, loaded: { ch: true, op: true }, chAt: '2026-12-25T23:17:00Z', opDate: '2026-12-26', parts: {} };

test('레이어: 글은 모두 esc를 거치고 멈춘 자료에만 복사 단추가 있다', () => {
  const h = V.layer({ title: 't', at: '', probs: [{ st: 'stop', name: '<b>x', where: '', now: '', why: '', todo: '', fix: true }, { st: 'part', name: 'y', where: '', now: '', why: '', todo: '' }], good: [] });
  assert.ok(h.includes('&lt;b&gt;x')); assert.equal(h.split('ck-copy').length, 2);
});
