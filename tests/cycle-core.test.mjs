import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const CC = createRequire(import.meta.url)('../cycle-core.js');

// 월별 표 { dates, series } 만들기: start 'YYYY-MM'부터 값 배열
const monthly = (start, cols) => {
  const n = Math.max(...Object.values(cols).map(a => a.length));
  const dates = Array.from({ length: n }, (_, i) => { const t = new Date(Date.UTC(+start.slice(0, 4), +start.slice(5) - 1 + i, 1)); return t.toISOString().slice(0, 10); });
  return { dates, series: cols };
};
const row = (rows, key) => rows.find(r => r.key === key);

test('checks: 삼의 법칙 0.5 이상이면 경보, 0.3 이상이면 주의', () => {
  const us = v => monthly('2025-01', { SAHM: [...new Array(12).fill(0.1), v] });
  assert.equal(row(CC.checks({ us: us(0.55) }), 'SAHM').state, 'alarm');
  assert.equal(row(CC.checks({ us: us(0.35) }), 'SAHM').state, 'warn');
  assert.equal(row(CC.checks({ us: us(0.0) }), 'SAHM').state, 'ok');
});

test('checks: 고용은 화면에 그달 값, 판정은 3개월 평균(천 명)', () => {
  const r = row(CC.checks({ us: monthly('2026-07', { PAYEMS: [1000, 1186, 1189, 1333, 1327] }) }), 'JOBS');
  assert.equal(r.value, -6);           // 11월 한 달
  assert.equal(r.now, '−0.6만');
  assert.equal(r.avg3, 47);            // (3 + 144 − 6) / 3
  assert.equal(r.state, 'warn');       // 한 달 마이너스여도 3개월 평균이 5만 아래라 주의(경보 아님)
  assert.deepEqual(r.series.map(x => x[1]), [186, 3, 144, -6]);
  assert.equal(r.line, 0);
});

test('checks: 금리차는 역전이 풀린 뒤 6개월 안이면 경보, 2년 안이면 주의', () => {
  const daily = (lastNeg, today) => ({ dates: [lastNeg, today], series: { T10Y3M: [-0.1, 0.5] } });
  assert.equal(row(CC.checks({ us: daily('2026-09-01', '2026-12-01') }), 'SPREAD').state, 'alarm');
  assert.equal(row(CC.checks({ us: daily('2025-10-16', '2026-12-04') }), 'SPREAD').state, 'warn');
  assert.equal(row(CC.checks({ us: daily('2023-01-01', '2026-12-04') }), 'SPREAD').state, 'ok');
});

test('checks: 하이일드는 5%p 경보, 3개월 새 +0.5%p 넘게 벌어지면 주의', () => {
  const hy = (a, b) => ({ dates: ['2026-09-01', '2026-12-01'], series: { HY: [a, b] } });
  assert.equal(row(CC.checks({ hy: hy(4.8, 5.1) }), 'HY').state, 'alarm');
  assert.equal(row(CC.checks({ hy: hy(2.7, 3.5) }), 'HY').state, 'warn');
  assert.equal(row(CC.checks({ hy: hy(3.3, 3.5) }), 'HY').state, 'ok');
});

test('checks: 자료가 없는 줄은 state 없이 자료 없음', () => {
  const rows = CC.checks({});
  assert.equal(rows.length, 6);
  assert.ok(rows.every(r => r.state === null && r.sub === '자료 없음'));
});

test('exportGrowth: 일평균 수출 3개월 평균의 전년비', () => {
  const dates = [], values = [];
  for (let i = 0; i < 15; i++) { const t = new Date(Date.UTC(2025, i, 1)); dates.push(t.toISOString().slice(0, 10)); values.push(i < 12 ? 10 : 20); }
  const g = CC.exportGrowth({ dates, values });
  assert.equal(g.g3, 100);
  assert.equal(g.g1, 100);
});

test('direction: 꼭대기는 처음 닿은 달, 그 뒤 몇 달째 아래인가', () => {
  const cy = [...new Array(20).fill(101), 103, 104.2, 104.2, 104.1, 103.7];
  const d = CC.direction({ krm: monthly('2024-10', { CYCLE: cy }) }).krLead;
  assert.equal(d.peak.value, 104.2);
  assert.equal(d.monthsBelowPeak, 3);
  assert.equal(d.chip, '꺾임');
  assert.equal(d.quadrant, '둔화');
  assert.match(d.text, /꼭대기 104.2 뒤 석 달째 아래/);
});

test('build: 침체 신호가 없고 선행지수가 100 위에서 꺾이면 확장 후반', () => {
  const krm = monthly('2024-10', { CYCLE: [...new Array(21).fill(101), 104.2, 104.1, 103.9, 103.7] });
  const us = monthly('2025-11', { SAHM: new Array(13).fill(0.1) });
  const C = CC.build({ krm, us, today: '2026-12-05' });
  assert.equal(C.phase.alarms, 0);
  assert.equal(C.verdict.v, '확장 후반');
  assert.equal(C.speed.chip, '느려짐');
});

test('build: 침체 신호가 둘 넘으면 침체 경고', () => {
  const krm = monthly('2024-10', { CYCLE: new Array(25).fill(101) });
  const us = monthly('2025-11', { SAHM: [...new Array(12).fill(0.2), 0.6] });
  const hy = { dates: ['2026-09-01', '2026-12-01'], series: { HY: [4.8, 5.3] } };
  const C = CC.build({ krm, us, hy, today: '2026-12-05' });
  assert.equal(C.phase.alarms, 2);
  assert.equal(C.verdict.v, '침체 경고');
  assert.equal(C.verdict.tone, 'dn');
});

test('yardsticks: PER, PBR 잣대는 코스피 × 중앙값 ÷ 지금 배수', () => {
  const val = { dates: ['2026-12-04'], series: { MCAP: [100], FAIR_GDP: [50], FAIR_M2: [50], FAIR_EXP: [200], R_GDP: [2], TREND_GDP: [1], R_M2: [1], TREND_M2: [0.5] },
    trend: { GDP: { perYear: 0.03 }, M2: { perYear: 0.01 }, EXP: { perYear: 0.04 } } };
  const kv = { dates: ['2026-12-03', '2026-12-04'], close: [5000, 5000], per: [20, 10], pbr: [1, 2] };
  const Y = CC.yardsticks({ val, kv });
  const f = k => Y.rows.find(r => r.key === k).fair;
  assert.equal(f('GDP'), 2500);
  assert.equal(f('EXP'), 10000);
  assert.equal(f('PER'), 7500);     // 중앙값 15 ÷ 10
  assert.equal(f('PBR'), 3750);     // 중앙값 1.5 ÷ 2
  assert.equal(Y.bodySide, '비싸다');
  assert.equal(Y.earnSide, '싸다');
  assert.equal(Y.chip, '잣대마다 다름');
});

