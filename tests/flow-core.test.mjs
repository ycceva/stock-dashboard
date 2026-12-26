import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const FC = createRequire(import.meta.url)('../flow-core.js');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

// 45거래일: 외국인은 40일 동안 하루 1조(1만 억 원)씩 팔다가 마지막 5일은 하루 2조씩 산다
const N = 45;
const days = Array.from({ length: N }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
const base = (over = {}) => ({
  dates: days,
  korea: { EEM: 20, IEMG: 10 },
  series: {
    FNB: days.map((_, i) => (i < 40 ? -10000 : 20000)),
    MCAP: days.map(() => 1e7),
    FX: days.map((_, i) => 1400 - i), // 하루 1원씩 내림
    EWY_SH: days.map((_, i) => 100e6 + (i >= 40 ? (i - 39) * 1e6 : 0)), // 마지막 5일 하루 100만 주씩 늘어남
    EWY_NAV: days.map(() => 50),
    EEM_SH: days.map(() => 500e6),
    EEM_NAV: days.map(() => 40),
    IEMG_SH: days.map((_, i) => 1000e6 - i * 1e6), // 매일 100만 주 환매
    IEMG_NAV: days.map(() => 60),
    ...over,
  },
});
const row = (r, key) => r.rows.find(x => x.key === key);

test('외국인 순매수: 이번 주, 이번 달 합계를 지난주, 지난달과 비교', () => {
  const f = row(FC.build(base()), 'FOREIGN');
  near(f.today, 2);
  near(f.week, 10);
  near(f.prevWeek, -5);
  near(f.month, 15 * -1 + 10); // 최근 20일 = 매도 15일 + 매수 5일
  near(f.prevMonth, -20);
});

test('해외 펀드 자금: 주식 수 변화 × NAV × 한국 비중을 더한다', () => {
  const r = FC.build(base());
  assert.deepEqual(r.weights, { EWY: 1, EEM: 0.2, IEMG: 0.1 });
  const f = row(r, 'FUND');
  // 마지막 날: EWY +100만 주 × 50달러 = 5,000만$, IEMG -100만 주 × 60달러 × 0.1 = -600만$ → 0.44억$
  near(f.today, 0.44);
  near(f.week, 0.44 * 5);
  near(f.prevWeek, -0.06 * 5);
});

test('해외 펀드 자금: 신흥국 ETF의 과거 한국 비중은 상대 성과로 추정', () => {
  // EWY NAV가 마지막 5일에만 25 → 50으로 두 배. 그 전에는 한국이 지금보다 상대적으로 쌌으니 IEMG의 한국 비중도 절반(0.1 → 0.05)
  const r = FC.build(base({ EWY_NAV: days.map((_, i) => (i < 40 ? 25 : 50)) }));
  const f = row(r, 'FUND');
  near(f.today, 0.44); // 오늘은 오늘 비중 그대로
  near(f.prevWeek, -0.03 * 5); // IEMG −100만 주 × 60달러 × 0.05 = −300만$ 하루
});

test('원/달러: 기간 동안의 변화, 내리면 들어오는 쪽', () => {
  const x = row(FC.build(base()), 'FX');
  near(x.now, 1400 - 44);
  near(x.today, -1);
  near(x.week, -5);
  near(x.month, -20);
  assert.equal(x.good, -1);
});

test('공매도 자료가 없으면 수집 중 표시, 신호는 3개로 판정', () => {
  const r = FC.build(base(), null);
  assert.equal(row(r, 'BAL').missing, true);
  assert.equal(r.n, 3);
  assert.equal(r.on, 3); // 외국인 주간 +, 펀드 주간 +, 환율 하락
  assert.equal(r.state, 'turn'); // 이번 달 외국인 합계는 아직 마이너스
});

test('공매도와 대차: 하루 순증(조), 신호 5개, 줄마다 해석', () => {
  // 공매도 잔고 금액: 매일 1,000억씩 감소, 마지막 2일은 아직 안 나옴. 시총은 1,000조로 고정 → 순증 = 하루 −1,000억
  const bal = days.map((_, i) => (i < 43 ? 100000 - i * 1000 : null));
  const forShort = days.map((_, i) => (i < 35 ? 4000 : i < 40 ? 6000 : 3000));
  // 대차: 매일 체결 100만 주, 상환 300만 주, 잔고 1억 주에 금액 1만 억 원(주당 1만 원) → 순증 = 하루 −200억
  const lend = { dates: days, shares: days.map(() => 1e8), bal: days.map(() => 10000), ccl: days.map(() => 1e6), rdpt: days.map(() => 3e6) };
  const r = FC.build(base(), { dates: days, bal, forShort, totShort: days.map(() => 9000), lend });
  const b = row(r, 'BAL');
  assert.equal(b.asOf, days[42]);
  near(b.today, -0.1);
  near(b.week, -0.5);
  assert.equal(b.note.badge, '숏커버링');
  const l = row(r, 'LEND');
  near(l.today, -0.02);
  near(l.week, -0.1);
  assert.equal(l.note.badge, '대차 상환');
  const s = row(r, 'FSHORT');
  near(s.weekPct, -50);
  assert.equal(s.note.badge, '약해짐');
  assert.equal(r.n, 5);
  assert.equal(r.on, 5);
  assert.match(row(r, 'FOREIGN').note.text, /순매수으로 돌아섬|순매수로 돌아섬|돌아섬/);
  assert.ok(r.summary.head && r.summary.action);
  assert.ok(r.summary.notes.some(t => t.text.includes('숏커버링') && t.tone === 'up'));
  // 질문 카드 4장: 제목, 결론, 칩, 숫자 3개, 해석, 차트
  assert.deepEqual(r.themes.map(t => t.key), ['FLOW', 'FUEL', 'SHORT', 'FX']);
  for (const t of r.themes) {
    assert.equal(t.tiles.length, 3);
    assert.ok(t.title && t.chip?.text && t.insight, t.key);
    assert.ok(t.chart.dates.length && t.chart.series.every(x => x.values.length === t.chart.dates.length), t.key);
  }
  const sh = r.themes.find(t => t.key === 'SHORT');
  assert.equal(sh.chip.text, '숏커버링'); // 공매도도 대차도 줄어듦
  assert.equal(r.themes[0].chip.text, '유입 시작');
});

test('판정: 신호가 절반 이하이고 이번 달 외국인 합계가 플러스면 유입 둔화', () => {
  const r = FC.build(base({
    FNB: days.map((_, i) => (i < 40 ? 10000 : -1000)),
    FX: days.map((_, i) => 1300 + i),
    EWY_SH: days.map(() => 100e6),
    IEMG_SH: days.map(() => 1000e6),
  }));
  assert.equal(r.on, 0);
  assert.equal(r.state, 'fade');
});

test('연료 표: 1개월, 6개월, 1년 합계와 1년 고점 대비, 해외 ETF는 원화로', () => {
  const r = FC.build(base());
  const f = r.fuel.find(x => x.key === 'FOREIGN');
  near(f.y1, -40 + 10); // 45일 전체가 1년 안
  near(f.m1, -26 * 1 + 10); // 마지막 31일 = 매도 26일 + 매수 5일
  near(f.fromHi, -29);
  const etf = r.fuel.find(x => x.key === 'ETF');
  const v = etf.spark.values, n = v.length;
  near(v[n - 1] - v[n - 2], 0.44e8 * 1356 / 1e12); // 마지막 날 0.44억$ × 1,356원
  assert.equal(r.fuel.find(x => x.key === 'BAL').missing, true);
});

test('연료 표: 공매도와 대차도 기간 누적 순증(조), 지금 잔고는 상태 칸에', () => {
  const bal = days.map((_, i) => 100000 - i * 1000);
  const lend = { dates: days, shares: days.map(() => 1e8), bal: days.map(() => 10000), ccl: days.map(() => 3e6), rdpt: days.map(() => 1e6) };
  const r = FC.build(base(), { dates: days, bal, forShort: days.map(() => 1), totShort: days.map(() => 1), lend });
  const b = r.fuel.find(x => x.key === 'BAL');
  near(b.y1, -4.4); // 45일 중 44번 감소 × 0.1조
  assert.equal(b.status, '지금 잔고 5.6조');
  const l = r.fuel.find(x => x.key === 'LEND');
  near(l.y1, 45 * 0.02);
  assert.equal(l.note.badge, '숏 쌓임');
  assert.equal(r.fuel.find(x => x.key === 'FOREIGN').note.badge, '연료 큼');
});

test('당일 집계: ECOS에 아직 없는 날만 외국인 순매수에 붙이고, 겹치는 날은 ECOS 값을 쓴다', () => {
  const last = days[N - 1];
  const next = new Date(Date.parse(last) + 86400000).toISOString().slice(0, 10);
  const today = { dates: [last, next], foreign: [99999, 30000] }; // last는 ECOS에 이미 있으므로 무시
  const r = FC.build(base(), null, today);
  const f = row(r, 'FOREIGN');
  assert.deepEqual(r.todayDates, [next]);
  assert.equal(r.asOf, next);
  near(f.today, 3); // 당일 집계 3만 억 원 = 3조
  near(f.week, 2 * 4 + 3); // 최근 5거래일 = ECOS 2조 4일 + 당일 3조
  assert.equal(f.dates[f.dates.length - 2], last);
  near(f.values[f.values.length - 2], 2); // 겹친 날은 ECOS 2조 그대로
});

test('당일 집계가 없거나 비어 있으면 ECOS만 쓴다', () => {
  for (const today of [undefined, null, { dates: [] }]) {
    const r = FC.build(base(), null, today);
    assert.deepEqual(r.todayDates, []);
    assert.equal(r.asOf, days[N - 1]);
  }
});

test('detail: 바둑판은 최근 20거래일, 공매도와 대차는 부호를 바꿔 상환으로', () => {
  const short = { dates: days, bal: days.map((_, i) => 50000 - i * 100), forShort: days.map(() => 1000),
    lend: { dates: days.slice(0, -1), bal: days.slice(0, -1).map(() => 1e5), shares: days.slice(0, -1).map(() => 1e3), ccl: days.slice(0, -1).map(() => 12), rdpt: days.slice(0, -1).map(() => 10) } };
  const F = FC.build(base(), short);
  const D = FC.detail(F, short);
  assert.equal(D.grid.days.length, 20);
  assert.equal(D.grid.days.at(-1), days.at(-1));
  const lend = D.grid.rows.find(r => r.key === 'LEND').cells;
  assert.equal(lend.at(-1), 'wait');           // 대차는 하루 늦게 나옴
  assert.ok(lend.at(-2) < 0);                   // 빌림이 갚음보다 많으면 상환은 마이너스
  assert.ok(D.grid.rows.find(r => r.key === 'BAL').cells.at(-1) > 0); // 공매도 잔고 비율이 줄면 상환 +
  assert.equal(D.foreign.run.pos, true);
  assert.equal(D.foreign.run.n, 5);
  assert.equal(D.foreign.run.prev.n, 40);
  assert.match(D.money, /40일 연속 팔다가\(−40\.0조\) .+부터 5일째 사고 있다\(\+10\.0조\)/);
  assert.match(D.risk, /대차\)은 최근 20일 중 20일 늘었다/);
  assert.equal(D.fx.place, '3개월 최저');
  assert.deepEqual(D.fx.chip, ['우호', 'up']);
});

test('detail: 공매도 자료가 없으면 숏 칸은 비우고 바둑판은 빈 칸', () => {
  const F = FC.build(base(), null);
  const D = FC.detail(F, null);
  assert.equal(D.shorts, null);
  assert.ok(D.grid.rows.find(r => r.key === 'BAL').cells.every(c => c === 'wait'));
});

// 외국인 선물(12/22부터 쌓음): 수집 전 날은 'pre', 이번 주 현물과 짝
test('detail: 선물 줄은 수집 전 날을 pre로, 이번 주 현물과 견줘 칩을 정한다', () => {
  const fut = { dates: days.slice(-3), foreign: [-5000, -3000, -2000] }; // 억 원
  const D = FC.detail(FC.build(base(), null), null, { fut });
  const cells = D.grid.rows.find(r => r.key === 'FUT').cells;
  assert.equal(cells[0], 'pre');
  assert.deepEqual(cells.slice(-3), [-0.5, -0.3, -0.2]);
  assert.ok(D.foreign.thisWeek[1] > 0);          // 이번 주 현물은 순매수
  near(D.foreign.fut.week, -1);
  assert.deepEqual(D.foreign.chip, ['엇갈림', 'mid']);
  assert.match(D.foreign.futLine, /현물은 사면서 선물은 팔고/);
  // 현물을 계속 팔고 선물은 사면 헤지성 매도, 둘 다 팔면 걸리는 점에 올린다
  const sell = base({ FNB: days.map(() => -10000) });
  assert.deepEqual(FC.detail(FC.build(sell, null), null, { fut: { dates: days.slice(-2), foreign: [5000, 5000] } }).foreign.chip, ['헤지성 매도', 'mid']);
  // 선물이 현물의 10%와 0.1조보다 작으면 짝을 따지지 않는다
  assert.deepEqual(FC.detail(FC.build(sell, null), null, { fut: { dates: days.slice(-2), foreign: [100, 100] } }).foreign.chip, ['현물 매도, 선물 미미', 'dn']);
  const both = FC.detail(FC.build(sell, null), null, { fut: { dates: days.slice(-2), foreign: [-5000, -5000] } });
  assert.deepEqual(both.foreign.chip, ['둘 다 매도', 'dn']);
  assert.ok(both.risks.some(r => /현물과 선물을 함께 팔고/.test(r)));
  // 선물 자료가 없으면 예전 칩 그대로, 선물 줄은 모두 pre
  const none = FC.detail(FC.build(base(), null), null);
  assert.deepEqual(none.foreign.chip, ['순매수 주', 'up']);
  assert.ok(none.grid.rows.find(r => r.key === 'FUT').cells.every(c => c === 'pre'));
});

test('개인 빚: 코스피 신용 ÷ 시가총액 자리로 과열, 반대매매 5일 평균 상위 10%면 급증', () => {
  const n = days.length, credit = (over = {}) => ({ dates: days, kospi: days.map((_, i) => 100000 + i * 1000), kosdaq: days.map((_, i) => 60000 - i * 100),
    total: days.map(() => 160000), deposit: days.map(() => 800000), forced: days.map(() => 100), forcedPct: days.map(() => 1), ...over });
  const F = FC.build(base(), null);
  const hot = FC.detail(F, null, { credit: credit() });
  assert.deepEqual(hot.credit.level, ['과열', 'dn']);              // 시가총액은 그대로인데 잔고가 매일 늘어 지금이 가장 높음
  near(hot.credit.kospi.ratio, (100000 + (n - 1) * 1000) / 1e7 * 100);
  assert.ok(hot.credit.kosdaq.posPct <= 30);
  assert.match(hot.risk, /코스피 신용잔고가 시가총액 대비/);
  const spike = FC.detail(F, null, { credit: credit({ kospi: days.map(() => 100000), forced: days.map((_, i) => (i >= n - 5 ? 3000 : 100)) }) });
  assert.deepEqual(spike.credit.chip, ['반대매매 급증', 'dn']);
  assert.deepEqual(spike.credit.level, ['보통', 'mid']);
  assert.match(spike.risk, /반대매매가 최근 5일 평균 3000억/);
  assert.equal(FC.detail(F, null, {}).credit, null);
});

test('수급 요약 하나: 5일 합, 부호는 바둑판과 같고 판정 문장도 이 말을 쓴다', async () => {
  const FV = (await import('../flow-view.js')).default;
  const short = { dates: days, bal: days.map((_, i) => 50000 - i * 100), forShort: days.map(() => 1000) };
  const F = FC.build(base(), short), g = F.digest, D = FC.detail(F, short);
  for (const r of g.rows) {
    const src = F.rows.find(x => x.key === r.key);
    assert.ok(Math.abs(r.s5 - src.week * src.good) < 1e-9);
    // 바둑판 칸과 카드 막대가 같은 날, 같은 부호
    D.grid.rows.find(x => x.key === r.key).cells.forEach((v, i) => assert.equal(r.vals[i], typeof v === 'number' ? v : null));
  }
  assert.ok(g.line.startsWith(`외국인은 ${g.rows[0].word}`));
  assert.ok(FV.verdict(F, null).why.startsWith(g.line));
});

test('수급 요약 낱말: 오래 팔다 하루 거의 안 사면 멈춤, ETF가 앞 주의 10분의 1이면 멈춤', () => {
  const w = (tail, over) => FC.build(base({ FNB: days.map((_, i) => (i < N - tail.length ? -10000 : tail[i - N + tail.length])), ...over }), null).digest;
  const word = tail => w(tail).rows[0].word;
  assert.equal(word([200]), `${N - 1}일 팔다 하루 멈춤`);
  assert.equal(word([5000]), `${N - 1}일 팔다 하루 삼`);
  assert.equal(word([5000, 5000]), '2일째 사는 중');
  assert.equal(word([]), `${N}일째 파는 중`);
  const sh = days.map((_, i) => 100e6 + (i < 35 ? 0 : i < 40 ? (i - 34) * 1e7 : 5e7 + (i - 39) * 1e4));
  const etf = w([], { EWY_SH: sh, IEMG_SH: days.map(() => 1e9) }).rows.find(r => r.key === 'FUND');
  assert.deepEqual([etf.word, etf.tone], ['들어오다 멈춤', 'mid']);
});

test('맨 위 결론: 신호가 늘어도 외국인이 이번 주 팔았으면 돌아온다고 쓰지 않는다', () => {
  const r = FC.build(base({ FNB: days.map(() => -10000) }));
  assert.equal(r.state, 'turn');
  assert.match(r.summary.head, /외국인은 이번 주에도 5\.0조를 팔았어요/); assert.doesNotMatch(r.summary.head + r.summary.action, /돌아오기 시작|나눠서 비중을 늘리고/);
  assert.match(FC.build(base()).summary.head, /돌아오기 시작/);
});
