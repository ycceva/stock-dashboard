import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const FC = require('../flow-core.js');
const DC = require('../dash-core.js');

// flow-core 테스트와 같은 45거래일: 40일 동안 하루 1조씩 팔다가 마지막 5일은 하루 2조씩 산다
const N = 45;
const days = Array.from({ length: N }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
const flow = {
  dates: days,
  korea: { EEM: 20, IEMG: 10 },
  series: {
    FNB: days.map((_, i) => (i < 40 ? -10000 : 20000)),
    MCAP: days.map(() => 1e7),
    FX: days.map((_, i) => 1400 - i),
    EWY_SH: days.map((_, i) => 100e6 + (i >= 40 ? (i - 39) * 1e6 : 0)),
    EWY_NAV: days.map(() => 50),
    EEM_SH: days.map(() => 500e6),
    EEM_NAV: days.map(() => 40),
    IEMG_SH: days.map((_, i) => 1000e6 - i * 1e6),
    IEMG_NAV: days.map(() => 60),
  },
};

test('cutInputs: 날짜(포함)까지만 남기고 공매도, 대차, 당일 집계도 같이 자른다', () => {
  const short = { dates: days, bal: days.map(() => 1), forShort: days.map(() => 2), totShort: days.map(() => 3), lend: { dates: days, bal: days.map(() => 4), shares: days.map(() => 5), ccl: days.map(() => 6), rdpt: days.map(() => 7) } };
  const today = { dates: [days[10], days[44]], foreign: [1, 2] };
  const [f, s, t] = DC.cutInputs(flow, short, today, days[20]);
  assert.equal(f.dates.length, 21);
  assert.equal(f.series.FNB.length, 21);
  assert.equal(s.bal.length, 21);
  assert.equal(s.lend.ccl.length, 21);
  assert.deepEqual(t.dates, [days[10]]);
});

test('prevWeek: 5거래일 전까지 자료로 다시 계산한 판정', () => {
  const F = FC.build(flow, null, null);
  const P = DC.prevWeek(FC, flow, null, null, F);
  assert.equal(P.asOf, days[N - 6]);
  assert.equal(P.state, 'out'); // 그때는 계속 팔던 중
  assert.equal(P.label, '유출');
  assert.notEqual(F.state, P.state);
});

test('flowTriggers: 판정 바뀜과 외국인 연속 순매수', () => {
  const F = FC.build(flow, null, null);
  const P = DC.prevWeek(FC, flow, null, null, F);
  const tr = DC.flowTriggers(F, P, FC.STATES);
  const chips = tr.map(x => x.chip);
  assert.ok(chips.includes('판정 바뀜'));
  assert.ok(chips.includes('5일 연속'));
  const run = tr.find(x => x.chip === '5일 연속');
  assert.equal(run.tone, 'up');
  assert.match(run.t, /5거래일 연속 순매수/);
});

test('chartEvents: 미국 발표는 다음 거래일로, 한국 일정은 그날, 범위 밖과 중복은 뺀다', () => {
  const dates = ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01'];
  const vals = [1, 2, 3, 4, 5, 6];
  const ev = [
    { d: '2026-11-24', end: '2026-11-25', t: 'FOMC(점도표)' }, // 결정 11/25 → 한국 11/26
    { d: '2026-11-26', t: '韓 금통위(기준금리)' },
    { d: '2026-11-28', t: 'MSCI 리밸런싱 적용', a: 1 }, // 토요일 → 다음 거래일 11/30
    { d: '2026-11-26', t: '韓 금통위(기준금리)' }, // 중복
    { d: '2026-10-01', t: '美 CPI' }, // 범위 밖
    { d: '2026-11-27', t: '美 옵션만기' }, // 핵심 일정 아님
  ];
  const out = DC.chartEvents(ev, dates, vals, 25);
  assert.deepEqual(out.map(e => [e.d, e.t, e.v]), [['2026-11-26', 'FOMC', 3], ['2026-11-26', '금통위', 3], ['2026-11-30', 'MSCI', 5]]);
  assert.match(out[0].long, /다음 날/);
  assert.match(out[2].long, /예상일/);
});

test('upcoming, tagOf, nextFomc: 2주 안 일정과 근거 번호, FOMC까지 남은 날', () => {
  const ev = [
    { d: '2026-12-04', t: '美 고용보고서', c: 'm' },
    { d: '2026-12-08', end: '2026-12-09', t: 'FOMC(점도표)', c: 'm' },
    { d: '2026-12-11', t: 'KOSPI200 정기변경 적용', c: 'x' },
    { d: '2026-12-25', t: '美·韓 크리스마스 휴장', c: 'f' },
    { d: '2026-11-30', end: '2026-12-04', t: 'AWS re:Invent', c: 'e' },
  ];
  const up = DC.upcoming(ev, '2026-12-03', 14);
  assert.deepEqual(up.map(e => [e.d, e.tag]), [['2026-11-30', '4'], ['2026-12-04', '1'], ['2026-12-08', '1, 3'], ['2026-12-11', '3, 4']]);
  assert.deepEqual(DC.nextFomc(ev, '2026-12-03'), { date: '2026-12-09', days: 6, sep: true });
  assert.equal(DC.nextFomc(ev, '2026-12-10'), null);
});

test('channelView: 새 영상 없음은 건너뛴 채널 방향, 겹친 종목, 요약 없는 기간', () => {
  const runs = [
    { run_at: '2026-12-10T23:00:00Z', window_start: '2026-12-08T23:00:00Z', window_end: '2026-12-10T23:00:00Z', channel_moods: { 효친클럽: '새 글 없음', 삼프로TV: '중립' } },
    { run_at: '2026-12-03T00:00:00Z', window_start: '2026-12-02T12:00:00Z', window_end: '2026-12-03T00:00:00Z', channel_moods: { 효친클럽: '조심스러운 낙관' } },
  ];
  const videos = [
    { channel: '효친클럽', uploaded_at: '2026-12-02T22:00:00Z', stocks: [{ name: '삼성전자', reason: '실적', stance: '긍정' }] },
    { channel: '체슬리TV', uploaded_at: '2026-12-02T23:00:00Z', stocks: [{ name: '삼성전자', reason: '목표주가 상향', stance: '긍정' }, { name: 'SK하이닉스', stance: '중립' }] },
    { channel: '김열매TV', uploaded_at: '2026-12-02T21:00:00Z', stocks: [{ name: '삼성전자', reason: '뺀 채널', stance: '긍정' }] },
  ];
  const v = DC.channelView(runs, videos);
  assert.equal(v.moods['효친클럽'].text, '조심스러운 낙관'); // 최근 정리의 '새 글 없음'은 건너뜀
  assert.equal(v.moods['삼프로TV'].text, '중립');
  assert.equal(v.moods['한국경제TV'], null);
  assert.equal(v.moods['김열매TV'], undefined); // 목록에서 뺀 채널
  assert.deepEqual(v.stocks[0], { name: '삼성전자', channels: ['효친클럽', '체슬리TV'], n: 2, reasons: ['실적', '목표주가 상향'], stance: '긍정', last: '2026-12-02T23:00:00Z', shifts: [], scope: 'stock', signaled: false });
  assert.equal(v.gaps.length, 1); // 12/3 00시 ~ 12/8 23시: 노트북 꺼짐
  assert.equal(v.gaps[0].hours, 143);
  assert.equal(v.byCh['체슬리TV'].length, 1);
});

test('moodOf와 channelView: 태도 형식(v7), 의견 없음, 겹친 회차', () => {
  assert.deepEqual(DC.moodOf('중립: PQC 보안 강조, FOMC 매파 경계'), { tone: '중립', topic: 'PQC 보안 강조, FOMC 매파 경계', cls: 'mid', old: false }); // 주제 속 '경계'에 끌리지 않음
  assert.equal(DC.moodOf('조심스러운 낙관: 5,500 안착').cls, 'up');
  assert.equal(DC.moodOf('신중: 현금 병행').cls, 'dn');
  assert.equal(DC.moodOf('새 의견 없음'), null);
  assert.equal(DC.moodOf('의견 없음'), null);
  assert.equal(DC.moodOf('텔레그램 로그인 필요'), null);
  assert.equal(DC.moodOf('새 영상 없음(아침 방송 진행 중)'), null);
  assert.deepEqual(DC.moodOf('반등 우호, FOMC 확인'), { tone: '', topic: '반등 우호, FOMC 확인', cls: 'info', old: true }); // 옛 자유 문장
  const runs = [
    { run_at: '2026-12-04T02:57:00Z', slot: '12/4 11시', channel_moods: { 효친클럽: '새 의견 없음' } },
    { run_at: '2026-12-04T00:08:39Z', slot: '12/4 09시', channel_moods: { 효친클럽: '중립: FOMC 경계', 한국경제TV: '중립: FOMC 확인 후' } },
    { run_at: '2026-12-04T00:07:59Z', slot: '12/4 09시', channel_moods: { 효친클럽: '경계: 겹친 실행', 메리츠증권: '낙관: 겹친 실행' } },
  ];
  const v = DC.channelView(runs, []);
  assert.equal(v.moods['효친클럽'].tone, '중립'); // '새 의견 없음'은 건너뜀
  assert.equal(v.moods['메리츠증권'], null); // 같은 회차의 앞선 줄은 버림
});

// ── 투자의견 ──
test('kst, weekMonday, isWeekday: 한국 날짜와 그 주 월요일', () => {
  assert.deepEqual(DC.kst('2026-12-02T23:05:00Z'), { key: '2026-12-03', dow: 4, min: 485 });
  assert.equal(DC.weekMonday('2026-12-03'), '2026-11-30');
  assert.equal(DC.weekMonday('2026-12-06'), '2026-11-30'); // 일요일은 그 앞 월요일
  assert.equal(DC.weekMonday('2026-12-07'), '2026-12-07');
  assert.equal(DC.isWeekday('2026-12-05'), false);
  assert.equal(DC.isWeekday('2026-12-04'), true);
});

test('opinionsView: 이번 주 의견, 오늘 업데이트, 의견 없는 날, 돌아보기', () => {
  const rows = [
    { id: 1, kind: 'weekly', for_date: '2026-11-30', written_at: '2026-11-30T12:00:00Z', body: {} },
    { id: 6, kind: 'daily', for_date: '2026-12-01', written_at: '2026-11-30T23:00:00Z', body: {} },
    { id: 3, kind: 'daily', for_date: '2026-12-07', written_at: '2026-12-06T23:00:00Z', body: {} },
    { id: 2, kind: 'weekly', for_date: '2026-12-07', written_at: '2026-12-07T12:00:00Z', body: { review: { hit: '반도체 강세 맞음', miss: '환율 급등 놓침' } } },
    { id: 4, kind: 'daily', for_date: '2026-12-08', written_at: '2026-12-07T23:00:00Z', body: {} },
    { id: 5, kind: 'daily', for_date: '2026-12-10', written_at: '2026-12-09T23:00:00Z', body: {} },
  ];
  const v = DC.opinionsView(rows, '2026-12-10');
  assert.equal(v.week.row.id, 2);
  assert.equal(v.week.current, true);
  assert.equal(v.prevWeek.id, 1);
  assert.equal(v.today.row.id, 5);
  assert.equal(v.today.current, true);
  assert.deepEqual(v.reviews[1], { by: '2026-12-07', hit: '반도체 강세 맞음', miss: '환율 급등 놓침' });
  assert.deepEqual(v.history.map(h => h.date), ['2026-12-10', '2026-12-09', '2026-12-08', '2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01', '2026-11-30']);
  assert.equal(v.history[4].missing, true); // 오늘 업데이트는 주말에도 씀
  assert.equal(v.history[1].missing, true); // 12/9 수요일 오늘 업데이트 없음
  assert.deepEqual(v.history[3].items.map(r => r.id), [2, 3]); // 같은 날은 이번 주 의견 먼저
  assert.equal(v.history[0].missing, false); // 오늘은 없음 표시 안 함
  // 월요일 아침: 이번 주 의견은 아직, 지난주 의견을 보여 준다
  const m = DC.opinionsView(rows, '2026-12-14');
  assert.equal(m.week.row.id, 2);
  assert.equal(m.week.current, false);
  assert.equal(m.today.row.id, 5);
  assert.equal(m.today.current, false);
  // 수요일 주간 의견: 그날부터 최신 주간 의견, 직전 의견은 월요일 것
  const wed = [...rows, { id: 7, kind: 'weekly', for_date: '2026-12-09', written_at: '2026-12-09T12:20:00Z', body: { review: { hit: '월 조건 유지', miss: '' } } }];
  const w = DC.opinionsView(wed, '2026-12-10');
  assert.equal(w.week.row.id, 7);
  assert.equal(w.week.current, true);
  assert.equal(w.prevWeek.id, 2);
  assert.equal(w.reviews[2].by, '2026-12-09');
  assert.equal(DC.opinionsView(wed, '2026-12-08').week.row.id, 2); // 수요일 전에는 월요일 의견
  assert.equal(DC.opinionsView(wed, '2026-12-14').week.current, false); // 다음 주 월요일 아침
  // 의견이 없으면 빈 목록
  assert.deepEqual(DC.opinionsView([], '2026-12-10').history, []);
});

test('sinceMove: 장 마감 전에 쓴 의견은 전날 종가가 기준', () => {
  const d = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'], v = [100, 102, null, 105];
  const a = DC.sinceMove(d, v, '2026-12-02T23:05:00Z'); // 12/3 08:05
  assert.equal(a.from, '2026-12-02');
  assert.equal(a.to, '2026-12-04');
  assert.equal(a.pct.toFixed(2), '2.94');
  const b = DC.sinceMove(d, v, '2026-12-04T07:00:00Z'); // 12/4 16:00, 그날 종가가 기준이라 아직 변화 없음
  assert.equal(b.from, '2026-12-04');
  assert.equal(b.pct, null);
});

test('picksMove: 의견 직전 주 종가 대비 주봉 종가 변화, 종목이 아니면 null', () => {
  const D = { dates: ['20261127', '20261204', '20261211'], stocks: [{ c: '005930', n: '삼성전자', p: [100, 110, 121] }] };
  const out = DC.picksMove(D, [{ name: '삼성 전자' }, { name: '반도체' }], '2026-12-07');
  assert.equal(out[0].pct.toFixed(1), '10.0');
  assert.equal(out[0].from, '20261204');
  assert.equal(out[1].pct, null);
});

test('gcSummary: 이번 주 새 돌파, 찜 종목, 채널 언급 종목의 주봉 상태', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../gc-core.js', import.meta.url), 'utf8') + '\n;this.GC = GC;', ctx);
  const GC = ctx.GC;
  const W = 52;
  const dates = Array.from({ length: W }, (_, i) => new Date(Date.UTC(2025, 11, 12 + i * 7)).toISOString().slice(0, 10).replace(/-/g, ''));
  // 알파: 30주까지 100, 그 뒤 내리다가 마지막 주에 거래량 2배로 급등 → 이번 주 돌파
  const alpha = Array.from({ length: W }, (_, i) => (i < 30 ? 100 : i < 50 ? 100 - (i - 30) * 2 : i === 50 ? 62 : 200));
  const D = {
    updated: '2026-12-02 14:27', partialWeek: false, dates,
    stocks: [
      { c: 'A', n: '알파', m: 'P', cap: 50000, p: alpha, r: alpha.map((_, i) => (i === W - 1 ? 2 : 1)) },
      { c: 'B', n: '베타', m: 'P', cap: 90000, p: Array.from({ length: W }, (_, i) => 50 + i), r: [] },
      { c: 'C', n: '감마', m: 'Q', cap: 10000, p: Array.from({ length: W }, (_, i) => 200 - i), r: [] },
    ],
  };
  const g = DC.gcSummary(GC, D, [{ c: 'B', n: '베타', at: dates[40] }], ['알파', '베타', '감마', '없는종목']);
  assert.equal(g.fresh.n, 1);
  assert.deepEqual(g.fresh.top[0], { name: '알파', capJo: 5, weekPct: 222.6, volX: 2 });
  assert.deepEqual(g.mentioned.map(x => [x.name, x.state]), [['알파', '이번 주 돌파'], ['베타', '20주선 위, 12주 안 거래량 동반 돌파 없음'], ['감마', '20주선 아래']]);
  assert.deepEqual(g.watch, [{ name: '베타', state: '위', sinceWatchPct: 12.2 }]);
  assert.deepEqual(g.recent4, { hold: 0, re: 0, down: 0 });
});

test('lastPts: 끝에서 값이 있는 n개', () => {
  assert.deepEqual(DC.lastPts(['a', 'b', 'c', 'd'], [1, null, 3.14159, null], 2), [['a', 1], ['c', 3.14]]);
});

test('shiftView: 흐름 변화로 판정된 것만, 종목은 국내 상장만, 업종과 시장은 따로, 단순 언급은 뺌', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../gc-core.js', import.meta.url), 'utf8') + '\n;this.GC = GC;', ctx);
  const W = 52;
  const dates = Array.from({ length: W }, (_, i) => new Date(Date.UTC(2025, 11, 12 + i * 7)).toISOString().slice(0, 10).replace(/-/g, ''));
  const alpha = Array.from({ length: W }, (_, i) => (i < 30 ? 100 : i < 50 ? 100 - (i - 30) * 2 : i === 50 ? 62 : 200));
  const D = { dates, stocks: [
    { c: 'A', n: '알파', cap: 50000, p: alpha, r: alpha.map((_, i) => (i === W - 1 ? 2 : 1)) }, // 이번 주 돌파
    { c: 'C', n: '감마', cap: 10000, p: Array.from({ length: W }, (_, i) => 200 - i), r: [] },  // 내림세
    { c: 'E', n: '델타', cap: 20000, p: Array.from({ length: W }, (_, i) => 50 + i), r: [] },
  ] };
  const videos = [
    { channel: '삼프로TV', uploaded_at: '2026-12-03T22:00:00Z', stocks: [
      { name: '알파·감마', reason: '언급', stance: '중립', signal: 'mention' },
      { name: '포드', reason: '리콜', stance: '부정', signal: 'shift', scope: 'stock', dir: 'down', shift: '유럽 판매 둔화 지속' },
      { name: '델타', reason: '시황', stance: '긍정', signal: 'mention' },
      { name: '메모리 반도체', signal: 'shift', scope: 'sector', dir: 'up', shift: 'D램 고정가 하락 멈춤, 재고 4주로 줄어 업황 바닥 통과' }] },
    { channel: '체슬리TV', uploaded_at: '2026-12-03T23:00:00Z', stocks: [
      { name: '알파', reason: '보고서', stance: '긍정', signal: 'shift', scope: 'stock', dir: 'up', shift: '이익 추정치가 3개월 만에 상향으로 돌아섬' },
      { name: '감마', reason: '실적', stance: '부정', signal: 'shift', scope: 'stock', dir: 'down', shift: '수주 잔고가 처음 줄어듦' }] },
    { channel: '효친클럽', uploaded_at: '2026-12-03T21:00:00Z', stocks: [
      { name: '외국인 수급', signal: 'shift', scope: 'market', dir: 'up', shift: '외국인 코스피 순매도가 4주 만에 순매수로' },
      { name: '알파', reason: '증설', stance: '긍정', signal: 'shift', scope: 'stock', dir: 'up', shift: '기판 증설로 점유율 반등' }] },
  ];
  const V = DC.channelView([], videos);
  assert.deepEqual(V.stocks.find(s => s.name === '감마').channels, ['삼프로TV', '체슬리TV']); // 묶어 적은 이름도 나눠 셈
  const out = DC.shiftView(ctx.GC, D, V.stocks);
  assert.deepEqual(out.stocks.map(s => [s.name, s.dir]), [['알파', 'up'], ['감마', 'down']]); // 델타는 단순 언급, 포드는 해외 종목 칸으로
  assert.equal(out.stocks[0].text, '이익 추정치가 3개월 만에 상향으로 돌아섬'); // 가장 최근 판정
  assert.deepEqual(out.stocks[0].channels, ['체슬리TV', '효친클럽']);
  assert.deepEqual(out.stocks[0].chart, ['주봉 이번 주 돌파', '4주 +203%']);
  assert.deepEqual(out.stocks[1].chart, ['주봉 20주선 아래', '4주 −2.6%']);
  assert.deepEqual(out.sectors.map(s => [s.name, s.dir]), [['메모리 반도체', 'up']]);
  assert.deepEqual(out.market.map(s => s.text), ['외국인 코스피 순매도가 4주 만에 순매수로']);
  assert.deepEqual(out.us.map(s => [s.name, s.mkt, s.dir]), [['포드', '해외', 'down']]); // 티커 없는 해외 이름
  assert.deepEqual(out.us[0].chart, []);
  assert.equal(out.pending, false);
  // 판정 칸이 없는 예전 자료뿐이면 pending
  assert.equal(DC.shiftView(ctx.GC, D, DC.channelView([], [{ channel: '삼프로TV', stocks: [{ name: '알파', reason: 'x' }] }]).stocks).pending, true);
});

test('차트 판정 칩: 금리, 선행지수, 수출, 뉴스심리, 적정 시총 규칙', () => {
  assert.deepEqual(DC.verdictRates(0.61, 3.6), ['안정', 'up', '미국 10년−3개월 +0.61%p, 하이일드 3.60%p']);
  assert.equal(DC.verdictRates(-0.1, 3.6)[0], '장단기 역전');
  assert.equal(DC.verdictRates(0.5, 5.3)[0], '신용 경고');
  assert.equal(DC.verdictRates(0.5, 4.6)[0], '신용 주의');
  const cyc = vs => vs.map((v, i) => [`2026-0${i + 4}-01`, v]);
  assert.deepEqual(DC.verdictCycle(cyc([100.5, 100.8, 101.0, 101.2])), ['확장 지속', 'up', '2026-07 101.2, 3개월 +0.7']);
  assert.equal(DC.verdictCycle(cyc([101.4, 101.3, 101.1, 101.0]))[0], '정점 통과');
  assert.equal(DC.verdictCycle(cyc([98.0, 98.2, 98.4, 98.5]))[0], '회복 중');
  assert.equal(DC.verdictCycle(cyc([99.0, 99.1, 99.0, 99.05]))[0], '횡보');
  assert.deepEqual(DC.verdictExport([['2025-11-01', 25], ['2026-10-01', 27], ['2026-11-01', 28]]), ['증가', 'up', '2026-11 일평균 28.0억$, 전년 같은 달 +12.0%']);
  assert.equal(DC.verdictExport([['2026-11-01', 28]]), null); // 전년 같은 달이 없으면 판정 안 함
  assert.equal(DC.verdictNews(104, 105)[0], '낙관 약해짐');
  assert.equal(DC.verdictNews(96, 95)[0], '비관 누그러짐');
  assert.deepEqual(DC.verdictValuation([-15.5, -14.8, -16.4]), ['추세보다 쌈', 'up', '기준 3개 평균, 시총이 적정보다 −16%']);
  assert.equal(DC.verdictValuation([20, 18, null])[0], '추세보다 비쌈');
});
