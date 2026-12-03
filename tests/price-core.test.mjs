import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const PC = require('../price-core.js');

// 2024-01부터 36개월, 매달 0.25%씩 오르는 지수. 2025-10은 발표되지 않은 달(null)
const months = Array.from({ length: 36 }, (_, i) => PC.addMonths('2024-01', i) + '-01');
const idx = months.map((_, i) => 100 * 1.0025 ** i);
const withGap = idx.map((v, i) => (months[i].startsWith('2025-10') ? null : v));

test('전년비: 12개월 전 같은 달과 비교', () => {
  const ys = PC.yoySeries(months, idx);
  assert.equal(ys[0].ym, '2025-01');
  assert.ok(Math.abs(ys[0].v - (1.0025 ** 12 - 1) * 100) < 1e-9);
  assert.ok(ys.every(x => !x.est));
});

test('전년비: 빠진 달은 결과에서 빠지고, 1년 뒤는 앞뒤 달 기하평균으로 추정', () => {
  const ys = PC.yoySeries(months, withGap);
  assert.ok(!ys.some(x => x.ym === '2025-10'));
  const oct = ys.find(x => x.ym === '2026-10');
  assert.ok(oct.est);
  // 일정하게 오르는 지수라 기하평균이 원래 값과 같다
  assert.ok(Math.abs(oct.v - (1.0025 ** 12 - 1) * 100) < 1e-9);
});

test('3개월 연율', () => {
  const a = PC.annualized(months, idx, '2026-06', 3);
  assert.ok(Math.abs(a - (1.0025 ** 12 - 1) * 100) < 1e-9);
});

test('inflLine: 지난달, 3개월 전, 전월비', () => {
  const L = PC.inflLine({ dates: months, series: { X: idx } }, 'X');
  assert.equal(L.ym, '2026-12');
  assert.ok(Math.abs(L.mom - 0.25) < 1e-9);
  assert.ok(L.prev != null && L.prev3 != null);
});

test('근원 PCE 판정', () => {
  const base = { ym: '2026-10' };
  assert.equal(PC.verdictInfl({ ...base, yoy: 3.26, prev3: 3.0, ann3: 3.6 })[0], '물가 재가속');
  assert.equal(PC.verdictInfl({ ...base, yoy: 2.6, prev3: 2.4, ann3: 2.6 })[0], '물가 재가속'); // 3개월 +0.2
  assert.equal(PC.verdictInfl({ ...base, yoy: 2.8, prev3: 3.1, ann3: 2.5 })[0], '물가 둔화');
  assert.equal(PC.verdictInfl({ ...base, yoy: 2.3, prev3: 2.4, ann3: 2.3 })[0], '목표 근접');
  assert.equal(PC.verdictInfl({ ...base, yoy: 2.9, prev3: 2.9, ann3: 2.9 })[0], '물가 고착');
});

const d = (v, m1, m3, y1 = null) => ({ d: '2026-12-01', v, m1: { abs: m1, pct: m1 }, m3: { abs: m3, pct: m3 }, y1: { abs: y1, pct: y1 }, lo: v, hi: v });

test('기대인플레, 임금, 유가 판정', () => {
  assert.equal(PC.verdictExp(d(2.7, 0, 0), null)[0], '기대 불안');
  assert.equal(PC.verdictExp(d(2.3, 0.2, 0), null)[0], '기대 오르는 중');
  assert.equal(PC.verdictExp(d(2.1, -0.06, 0), { v: 4.7 })[0], '시장 안정, 소비자 불안');
  assert.equal(PC.verdictExp(d(2.1, 0, 0), { v: 3 })[0], '기대 안정');
  assert.equal(PC.verdictWage({ ym: '2026-10', yoy: 4.2, ann3: 4 })[0], '임금 압력');
  assert.equal(PC.verdictWage({ ym: '2026-10', yoy: 3.1, ann3: 3.9 })[0], '임금 다시 오름');
  assert.equal(PC.verdictWage({ ym: '2026-10', yoy: 3.1, ann3: 3.2 })[0], '임금 안정');
  assert.equal(PC.verdictOil(d(90, 5, 25))[0], '유가 급등');
  assert.equal(PC.verdictOil(d(86, -19, -5))[0], '유가 하락');
  assert.equal(PC.verdictOil(d(70, 2, 3))[0], '유가 보합');
});

test('금리 경로, 달러, 엔 판정', () => {
  const y2 = v => ({ v, m1: { abs: 0 } });
  assert.equal(PC.verdictPath({ y2: y2(4.84), fedL: 3.75, fedU: 4, gap: 0.965 })[0], '인상 반영');
  assert.equal(PC.verdictPath({ y2: y2(3.4), fedL: 3.75, fedU: 4, gap: -0.475 })[0], '인하 반영');
  assert.equal(PC.verdictPath({ y2: y2(3.9), fedL: 3.75, fedU: 4, gap: 0.025 })[0], '동결 반영');
  assert.equal(PC.verdictDollar(d(124, 1.8, 4.4))[0], '달러 강세');
  assert.equal(PC.verdictDollar(d(118, -2.5, -1))[0], '달러 약세');
  assert.equal(PC.verdictDollar(d(120, 0.5, 1))[0], '달러 보합');
  assert.equal(PC.verdictYen(d(150, -4, -4))[0], '엔 급강세');
  assert.equal(PC.verdictYen(d(161, 1, 1))[0], '개입 경계');
  assert.equal(PC.verdictYen(d(155, 2.5, 1))[0], '엔 약세');
});

test('다음 발표일: 오늘 이후만, 날짜순, 전달분 표시', () => {
  const r = PC.releases({ CPI: '2026-12-10', PCE: '2026-12-23', JOBS: '2026-12-04', MICH: '2026-11-20' }, '2026-12-03');
  assert.deepEqual(r.map(x => x.key), ['JOBS', 'CPI', 'PCE']);
  assert.equal(r[1].of, '11월');
});

test('build: 자료 일부가 없어도 멈추지 않는다', () => {
  const price = { dates: months, series: { CPI: idx, CORECPI: idx, PCE: idx, COREPCE: idx, AHE: idx, MICH: months.map(() => 3) }, releases: { CPI: '2026-07-10' } };
  const days = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2025, 5, 1) + i * 86400000).toISOString().slice(0, 10));
  const flat = v => days.map(() => v);
  const macro = { dates: days, series: { DGS2: flat(4), DGS10: flat(4.5), FEDU: flat(4), FEDL: flat(3.75), B5Y5Y: flat(2.2), BEI10: flat(2.3), WTI: flat(70), DOLLAR: flat(120), JPY: flat(150) } };
  const o = PC.build(price, macro, '2026-07-01');
  assert.equal(o.summary.label, '물가 고착'); // 3.0%대에서 그대로
  assert.equal(o.v.path[0], '동결 반영');
  assert.ok(o.charts.infl.dates.length > 0 && o.charts.exp.dates.length > 0);
  assert.ok(o.text.infl && o.text.yen);
  const noMacro = PC.build(price, null, '2026-07-01');
  assert.equal(noMacro.path, null);
  assert.ok(noMacro.summary);
  const noPrice = PC.build(null, macro, '2026-07-01');
  assert.equal(noPrice.summary, undefined);
  assert.equal(noPrice.v.path[0], '동결 반영');
});
