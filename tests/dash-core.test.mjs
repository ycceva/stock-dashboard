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
  ];
  const v = DC.channelView(runs, videos);
  assert.equal(v.moods['효친클럽'].text, '조심스러운 낙관'); // 최근 정리의 '새 글 없음'은 건너뜀
  assert.equal(v.moods['삼프로TV'].text, '중립');
  assert.equal(v.moods['김열매TV'], null);
  assert.deepEqual(v.stocks[0], { name: '삼성전자', channels: ['효친클럽', '체슬리TV'], n: 2, reasons: ['실적', '목표주가 상향'], stance: '긍정', last: '2026-12-02T23:00:00Z' });
  assert.equal(v.gaps.length, 1); // 12/3 00시 ~ 12/8 23시: 노트북 꺼짐
  assert.equal(v.gaps[0].hours, 143);
  assert.equal(v.byCh['체슬리TV'].length, 1);
});
