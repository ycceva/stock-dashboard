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
  assert.equal(o.infl.short, '고착'); // 3.0%대에서 그대로
  assert.equal(o.verdict.v, '엇갈림');
  assert.equal(o.v.path[0], '동결 반영');
  assert.ok(o.charts.infl.dates.length > 0 && o.charts.exp.dates.length > 0);
  assert.ok(o.text.infl && o.text.yen);
  // 나우캐스트: 지금 줄의 다음 달 것을 발표별로 고른다
  const ym = o.infl.rows[0].ym, nx = PC.addMonths(ym, 1);
  const nc = PC.build({ ...price, nowcast: { asOf: '2026-06-30', months: { [nx]: { CPI: { mom: 0.1, yoy: 3 }, CORECPI: { mom: 0.2, yoy: 2.9 }, PCE: { mom: 0.15, yoy: 2.8 }, COREPCE: { mom: 0.25, yoy: 2.7 } } } } }, macro, '2026-07-01');
  assert.deepEqual(nc.infl.nowcast.PCE, { ym: nx, asOf: '2026-06-30', head: { mom: 0.15, yoy: 2.8 }, core: { mom: 0.25, yoy: 2.7 } });
  assert.equal(nc.infl.nowcast.CPI.core.mom, 0.2);
  assert.equal(o.infl.nowcast.PCE, null); // 나우캐스트 없으면 비움
  const noMacro = PC.build(price, null, '2026-07-01');
  assert.equal(noMacro.path, null);
  assert.ok(noMacro.infl && noMacro.mkt === null && noMacro.chain.length === 2); // 물가 두 줄(CPI, PCE)만
  const noPrice = PC.build(null, macro, '2026-07-01');
  assert.equal(noPrice.infl, null);
  assert.equal(noPrice.v.path[0], '동결 반영');
});

// ── 1층, 2층 (top) ──
const days2 = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2025, 10, 1) + i * 86400000).toISOString().slice(0, 10));
const line = (a, b) => days2.map((_, i) => a + (b - a) * i / (days2.length - 1));
const flat2 = v => days2.map(() => v);
const priceM = { dates: months, series: { CPI: idx, CORECPI: idx, PCE: idx, COREPCE: idx, AHE: idx },
  sep: { years: [[2026, 4.1], [2027, 4.1], [2028, 3.9]], longRun: 3.2, date: '2026-09-16' } };
// 2년물과 10년물이 1년 새 오르고 9/17에 한 번 올린 경우
const macroUp = { dates: days2, series: { DGS3MO: line(3.9, 4.34), DGS2: line(3.8, 4.86), DGS10: line(4.2, 5.08),
  FEDU: days2.map(d => (d >= '2026-09-17' ? 4 : 3.75)), FEDL: days2.map(d => (d >= '2026-09-17' ? 3.75 : 3.5)), HY: line(3, 3.5), DOLLAR: line(115, 124), JPY: flat2(159.3), WTI: flat2(70) } };

test('시장: 2년물을 기준금리 중간, 연준 예고와 비교', () => {
  const o = PC.build(priceM, macroUp, '2026-12-05'), m = o.mkt;
  assert.equal(m.y2, 4.86);
  assert.ok(Math.abs(m.gap - (4.86 - 3.875)) < 1e-9);
  assert.ok(Math.abs(m.vsDots - (4.86 - 4.1)) < 1e-9);
  assert.equal(m.vsWord, '연준보다 더 올릴 쪽');
  assert.equal(m.chip[0], '인상 반영');
  assert.ok(Math.abs(o.gap - m.vsDots) < 1e-9);
});

test('연준: 마지막 변경, 점도표 목표와 남은 인상, 실질정책금리(근원 PCE)', () => {
  const o = PC.build(priceM, macroUp, '2026-12-05'), f = o.fed;
  assert.deepEqual(f.last, { d: '2026-09-17', dir: 'up' });
  assert.equal(f.ups, 1);
  assert.equal(f.range, '3.75~4.00%');
  assert.equal(f.peak, 4.1);
  assert.equal(f.peakYear, 2026);
  assert.equal(f.peakRange, '4.00~4.25%');
  assert.equal(f.steps, '한 번 더 인상');
  assert.equal(f.cutFrom, 2028);
  assert.ok(Math.abs(f.real - (3.875 - o.L.COREPCE.yoy)) < 1e-9);
  assert.equal(o.verdict.v, '긴축 부담');
  assert.match(o.verdict.why, /^연준 3\.75~4\.00%, 26년 말 4\.1%까지 한 번 더 인상 예고\. 시장\(2년물 4\.86%\)은 연준보다 더 올릴 쪽/);
});

test('FOMC 다음 날 FRED가 늦으면 연준 발표문 범위를 쓴다', () => {
  // 12/10 실제: FRED는 12/9까지 3.75~4.00, 발표문은 4~4.25, 점도표 26말 4.1, 27말 4.6
  const pr = { ...priceM, sep: { years: [[2026, 4.1], [2027, 4.6], [2028, 4.1]], longRun: 3.4, date: '2026-12-05' } };
  const stale = PC.build(pr, macroUp, '2026-12-06');
  assert.equal(stale.fed.steps, '세 번 더 인상'); // 옛 값에서 세면 하나 더 나온다
  const o = PC.build(pr, { ...macroUp, fomc: { d: '2026-12-05', lo: 4, hi: 4.25 } }, '2026-12-06'), f = o.fed;
  assert.equal(f.range, '4.00~4.25%');
  assert.equal(f.d, '2026-12-06');
  assert.deepEqual(f.last, { d: '2026-12-06', dir: 'up' });
  assert.equal(f.ups, 2);
  assert.equal(f.steps, '두 번 더 인상');
  assert.equal(f.peakRange, '4.50~4.75%');
  assert.ok(f.fromStatement);
  assert.equal(o.card[0].big, '4.00~4.25%');
  assert.match(o.card[0].sub, /12\/6 인상, 올해 두 번째/);
  // FRED가 따라잡으면(발표문 적용일 이후 자료가 있으면) 그대로 둔다
  assert.equal(PC.withFomc({ ...macroUp, fomc: { d: '2026-11-01', lo: 9, hi: 9.25 } }).series.FEDU.at(-1), 4);
});

test('장기금리, 신용, 금리 성적표', () => {
  const o = PC.build(priceM, macroUp, '2026-12-05');
  assert.equal(o.long.chip[0], '부담');
  assert.ok(o.long.since && o.long.since > '2026-10-01');
  assert.equal(o.credit.chip[0], '안정');
  assert.deepEqual(o.card.map(r => r.key), ['fed', 'dots', 'y2', 'y10', 'curve', 'cpi', 'pce', 'real', 'dxy', 'yen', 'hy']);
  const yen = o.card.find(r => r.key === 'yen');
  assert.equal(yen.pos, '개입선 바로 아래');
  assert.equal(yen.tone, 'dn');
  assert.equal(o.card.find(r => r.key === 'dxy').name, '달러 (연준 광의)'); // src 없으면 광의
  assert.equal(PC.build(priceM, { ...macroUp, src: { DOLLAR: 'DXY' } }, '2026-12-05').card.find(r => r.key === 'dxy').name, '달러인덱스 DXY');
  assert.equal(o.chain.length, o.card.length);
  assert.deepEqual(Object.keys(o.chain[0]), ['key', 'name', 'big', 'sub', 'tone', 'asOf', 'spark', 'ref']);
  const cv = o.card.find(r => r.key === 'curve');
  assert.match(cv.big, /^[+−]?\d\.\d\d \/ [+−]?\d\.\d\d$/);
  assert.equal(cv.spark.length, 2);
  assert.ok(cv.spark[0].length > 1 && cv.ref === 0);
  assert.ok(o.chain.every(n => Array.isArray(n.spark)));
  // 1층 표 칸(12/16): 묶음, 1년 전, 발표
  const fedR = o.card.find(r => r.key === 'fed');
  assert.equal(fedR.grp, '미국 금리');
  assert.equal(fedR.y1, '3.50~3.75%');
  assert.deepEqual(fedR.rel, { cal: 'FOMC' });
  assert.deepEqual(o.card.find(r => r.key === 'y10').rel, { every: '매 영업일' });
  assert.match(o.card.find(r => r.key === 'y10').y1, /^\d\.\d\d%$/);
  assert.ok(o.card.every(r => r.grp));
});

test('한국은행: 1년 안 변경, 소비자물가 전년비, 실질정책금리 부호가 바뀐 달', () => {
  const km = Array.from({ length: 24 }, (_, i) => PC.addMonths('2025-01', i) + '-01');
  const rate = km.map(d => (d >= '2026-11' ? 3.25 : d >= '2026-08' ? 3 : d >= '2026-07' ? 2.75 : 2.5));
  const cpi = km.map((_, i) => 100 * 1.0024 ** i); // 전년비 약 2.9%
  const o = PC.build(priceM, macroUp, '2026-12-05', { dates: km, series: { BOKRATE: rate, KCPI: cpi } });
  const B = o.bok;
  assert.equal(B.rate, 3.25);
  assert.deepEqual(B.moves.map(m => m.ym), ['2026-07', '2026-08', '2026-11']);
  assert.equal(B.movesText, '7, 8, 11월 인상');
  assert.equal(B.flip, '2026-08');
  assert.ok(B.real > 0 && B.chip[0] === '인상 중');
});

test('VIX 계기판: 20 아래 평소, 20부터 흔들림, 30부터 공포. 바늘은 눈금 밖으로 나가지 않는다', () => {
  assert.deepEqual([15.7, 19.9, 20, 29.9, 30, 80].map(v => PC.vixZone(v).word), ['평소', '평소', '흔들림', '흔들림', '공포', '공포']);
  const o = PC.build(null, { dates: ['2026-11-20', '2026-12-22', '2026-12-23'], series: { VIX: [35.89, 17.35, 15.68] } }, '2026-12-26');
  assert.equal(o.vix.v, 15.68); assert.equal(o.vix.ago, 35.89); assert.equal(o.vix.d, '2026-12-23');
  const PV = require('../price-view.js'), at = v => PV.vixGauge({ ...o.vix, v }, false).match(/<polygon points="[^"]* ([\d.]+),([\d.]+)"/).slice(1).map(Number);
  assert.deepEqual(at(80), at(50)); assert.ok(at(15.68)[0] < 100 && at(40)[0] > 100);
  assert.match(PV.vixGauge(null, true), /받지 못했습니다/); assert.equal(PV.vixGauge(null, false), '');
});
