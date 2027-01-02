// 기존 화면(price-view.js)을 지울 때 함께 지운다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const PC = require('../price-core.js');

// 2024-01부터 36개월, 매달 0.25%씩 오르는 지수. 2025-10은 발표되지 않은 달(null)
const months = Array.from({ length: 36 }, (_, i) => PC.addMonths('2024-01', i) + '-01');
const idx = months.map((_, i) => 100 * 1.0025 ** i);
const withGap = idx.map((v, i) => (months[i].startsWith('2025-10') ? null : v));






const d = (v, m1, m3, y1 = null) => ({ d: '2026-12-01', v, m1: { abs: m1, pct: m1 }, m3: { abs: m3, pct: m3 }, y1: { abs: y1, pct: y1 }, lo: v, hi: v });





// ── 1층, 2층 (top) ──
const days2 = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2025, 10, 1) + i * 86400000).toISOString().slice(0, 10));
const line = (a, b) => days2.map((_, i) => a + (b - a) * i / (days2.length - 1));
const flat2 = v => days2.map(() => v);
const priceM = { dates: months, series: { CPI: idx, CORECPI: idx, PCE: idx, COREPCE: idx, AHE: idx },
  sep: { years: [[2026, 4.1], [2027, 4.1], [2028, 3.9]], longRun: 3.2, date: '2026-09-16' } };
// 2년물과 10년물이 1년 새 오르고 9/17에 한 번 올린 경우
const macroUp = { dates: days2, series: { DGS3MO: line(3.9, 4.34), DGS2: line(3.8, 4.86), DGS10: line(4.2, 5.08),
  FEDU: days2.map(d => (d >= '2026-09-17' ? 4 : 3.75)), FEDL: days2.map(d => (d >= '2026-09-17' ? 3.75 : 3.5)), HY: line(3, 3.5), DOLLAR: line(115, 124), JPY: flat2(159.3), WTI: flat2(70) } };






test('VIX 계기판: 20 아래 평소, 20부터 흔들림, 30부터 공포. 바늘은 눈금 밖으로 나가지 않는다', () => {
  assert.deepEqual([15.7, 19.9, 20, 29.9, 30, 80].map(v => PC.vixZone(v).word), ['평소', '평소', '흔들림', '흔들림', '공포', '공포']);
  const o = PC.build(null, { dates: ['2026-11-20', '2026-12-22', '2026-12-23'], series: { VIX: [35.89, 17.35, 15.68] } }, '2026-12-26');
  assert.equal(o.vix.v, 15.68); assert.equal(o.vix.ago, 35.89); assert.equal(o.vix.d, '2026-12-23');
  const PV = require('../price-view.js'), at = v => PV.vixGauge({ ...o.vix, v }, false).match(/<polygon points="[^"]* ([\d.]+),([\d.]+)"/).slice(1).map(Number);
  assert.deepEqual(at(80), at(50)); assert.ok(at(15.68)[0] < 100 && at(40)[0] > 100);
  assert.match(PV.vixGauge(null, true), /받지 못했습니다/); assert.equal(PV.vixGauge(null, false), '');
});
