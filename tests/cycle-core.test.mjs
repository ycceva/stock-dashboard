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

test('checks: 영상 표 9줄 순서와 이름, 경보 신호 글 그대로', () => {
  const rows = CC.checks({});
  assert.deepEqual(rows.map(r => r.name), ['긴축', '장기금리', '인플레이션', '장기 밸류에이션', '선행 밸류에이션', '신용 스프레드', '장단기 금리차', '노동시장', '성장']);
  assert.equal(rows[3].alarm, 'CAPE 30 이상');
  assert.ok(rows.every(r => r.state === null && r.label === '자료 없음'));
  assert.deepEqual(rows.map(r => r.side), ['tight', 'tight', 'tight', 'tight', 'tight', 'rec', 'rec', 'rec', 'rec']);
});

test('checks: 긴축은 1년 안의 마지막 변경이 인상이면 경고, 2년물이 기준금리보다 0.25%p 넘게 높으면 주의', () => {
  const m = (moves, two) => ({ dates: ['2026-01-01', '2026-09-17', '2026-12-01'], series: { FEDU: moves, FEDL: moves.map(x => x - 0.25), DGS2: [null, null, two] } });
  const r = row(CC.checks({ macro: m([3.75, 4.0, 4.0], 4.5) }), 'TIGHT');
  assert.equal(r.state, 'alarm');
  assert.equal(r.label, '경고');
  assert.match(r.sub, /26년 9월 인상이 마지막/);
  assert.equal(row(CC.checks({ macro: m([4.0, 3.75, 3.75], 4.2) }), 'TIGHT').state, 'warn');
  assert.equal(row(CC.checks({ macro: m([4.0, 3.75, 3.75], 3.6) }), 'TIGHT').state, 'ok');
});

test('checks: 장기금리는 10년물 5% 경고, 4.5% 주의', () => {
  const m = v => ({ dates: ['2026-12-01'], series: { DGS10: [v] } });
  assert.equal(row(CC.checks({ macro: m(5.03) }), 'LONGRATE').state, 'alarm');
  assert.equal(row(CC.checks({ macro: m(4.7) }), 'LONGRATE').state, 'warn');
  assert.equal(row(CC.checks({ macro: m(4.2) }), 'LONGRATE').state, 'ok');
});

test('checks: 인플레이션은 3% 위 주의, 6개월 고착에 PCE가 기준금리 이상이면 경고', () => {
  // 2025-01부터 19개월: 1년 전 100, 그 뒤 103.7(전년비 3.7%)
  const cpi = [...new Array(12).fill(100), ...new Array(7).fill(103.7)];
  const price = pce => monthly('2025-01', { CPI: cpi, PCE: [...new Array(12).fill(100), ...new Array(7).fill(100 + pce)], AHE: [...new Array(12).fill(30), ...new Array(7).fill(30.93)] });
  const macro = { dates: ['2026-07-01'], series: { FEDU: [4.0] } };
  const warn = row(CC.checks({ price: price(3.8), macro }), 'INFL');
  assert.equal(warn.state, 'warn');               // PCE 3.8% < 기준금리 4%: 경고 아님(영상)
  assert.match(warn.sub, /임금 3.1%로 실질임금 감소/);
  assert.equal(row(CC.checks({ price: price(4.2), macro }), 'INFL').state, 'alarm');
});

test('checks: CAPE 30 이상이면 고평가', () => {
  const cape = v => ({ dates: ['2026-11-01', '2026-12-01'], cape: [v, v], mean: 17.8, meanFrom: '1881' });
  const r = row(CC.checks({ cape: cape(38.3) }), 'CAPE');
  assert.equal(r.state, 'alarm');
  assert.equal(r.label, '고평가');
  assert.equal(row(CC.checks({ cape: cape(25) }), 'CAPE').state, 'ok');
});

test('checks: 신용은 하이일드 5% 경고, CCC가 1년 저점보다 5%p 넘게 벌어지면 하위 등급에 균열', () => {
  const hy = v => ({ dates: ['2026-12-01'], series: { HY: [v] } });
  const ccc = (lo, now) => ({ dates: ['2026-03-01', '2026-12-01'], series: { CCC: [lo, now] } });
  assert.equal(row(CC.checks({ hy: hy(5.1) }), 'HY').state, 'alarm');
  const w = row(CC.checks({ hy: hy(3.24), us: ccc(5, 10.2) }), 'HY');
  assert.equal(w.state, 'warn');
  assert.equal(w.label, '하위 등급에 균열');
  assert.equal(row(CC.checks({ hy: hy(3.24), us: ccc(5, 7) }), 'HY').state, 'ok');
  const n = row(CC.checks({ hy: hy(3.24) }), 'HY');   // CCC가 없으면 양호라고 쓰지 않는다
  assert.equal(n.state, null);
  assert.equal(n.label, '확인 못함');
});

test('checks: 금리차는 역전이 풀린 뒤 6개월 안이면 경고, 역전 중이거나 2년 안이면 역사적 주의 구간', () => {
  const daily = (lastNeg, today, now = 0.5) => ({ dates: [lastNeg, today], series: { T10Y3M: [-0.1, now], T10Y2Y: [0.1, 0.29] } });
  assert.equal(row(CC.checks({ us: daily('2026-09-01', '2026-12-01') }), 'SPREAD').state, 'alarm');
  const w = row(CC.checks({ us: daily('2025-10-16', '2026-12-04') }), 'SPREAD');
  assert.equal(w.label, '역사적 주의 구간');
  assert.match(w.sub, /10년−2년 \+0.29%p/);
  assert.equal(row(CC.checks({ us: daily('2023-01-01', '2026-12-04') }), 'SPREAD').state, 'ok');
  assert.equal(row(CC.checks({ us: daily('2026-11-01', '2026-12-04', -0.2) }), 'SPREAD').label, '역전 중');
});

test('checks: 노동시장은 삼의 법칙 0.5, 성장은 GDP 마이너스면 경고', () => {
  const us = monthly('2025-01', { SAHM: [...new Array(12).fill(0.1), 0.55], USGDP: [...new Array(12).fill(null), -0.3] });
  assert.equal(row(CC.checks({ us }), 'SAHM').state, 'alarm');
  assert.equal(row(CC.checks({ us }), 'USGDP').state, 'alarm');
  const ok = monthly('2025-01', { SAHM: [...new Array(12).fill(0.1), 0.35], USGDP: [...new Array(12).fill(null), 3.4] });
  assert.equal(row(CC.checks({ us: ok }), 'SAHM').state, 'ok');
  assert.equal(row(CC.checks({ us: ok }), 'USGDP').state, 'ok');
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

test('build: 경고가 긴축과 밸류 쪽에만 있으면 침체 경고가 아니다', () => {
  const krm = monthly('2024-10', { CYCLE: new Array(25).fill(101) });
  const macro = { dates: ['2026-01-01', '2026-09-17', '2026-12-01'], series: { FEDU: [3.75, 4.0, 4.0], DGS10: [null, null, 5.03] } };
  const cape = { dates: ['2026-12-01'], cape: [40] };
  const C = CC.build({ krm, macro, cape, today: '2026-12-05' });
  assert.equal(C.phase.tightAlarms, 3);
  assert.equal(C.phase.recAlarms, 0);
  assert.equal(C.phase.chip, '확장, 조정 위험');
  assert.match(C.phase.text, /긴축과 밸류 쪽\(긴축, 장기금리, CAPE\)에 몰려/);
  assert.equal(C.verdict.v, '확장');
});

test('build: 침체 쪽 경고가 둘 이상이면 침체 경고', () => {
  const krm = monthly('2024-10', { CYCLE: new Array(25).fill(101) });
  const us = monthly('2025-11', { SAHM: [...new Array(12).fill(0.2), 0.6] });
  const hy = { dates: ['2026-09-01', '2026-12-01'], series: { HY: [4.8, 5.3] } };
  const C = CC.build({ krm, us, hy, today: '2026-12-05' });
  assert.equal(C.phase.recAlarms, 2);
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

