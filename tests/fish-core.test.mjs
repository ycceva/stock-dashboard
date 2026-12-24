import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const FC = require('../fish-core.js');

const fishRow = (o) => ({ c: '000001', n: '가나전자', sec: '전력 ESS 원전', cap: 5000, in: true, x: 70, y: 70, x5: 70, y5: 70, vr: 1, chg: 1, new: 0, cons: {}, ...o });
const weeks = [
  { for_date: '2026-12-07', sectors: [{ name: '전력, ESS, 원전', dir: '강화', one: '송전망 법', view: '두세 문장' }, { name: '피지컬 AI', dir: '그대로' }] },
  { for_date: '2026-11-30', sectors: [{ name: '전력, ESS, 원전', dir: '갈림' }] },
];
const data = (fish, us = []) => ({ updated: 'x', kr: { asof: { chart: '20261210', flow: '20261209', d5: '20261203' }, fish }, us: { asof: { chart: '20261209', d5: '20261202' }, fish: us } });

test('섹터 점수는 그 날짜에 쓰여 있던 주간 기록의 방향, 이름은 띄어쓰기와 쉼표를 무시하고 맞춘다', () => {
  assert.equal(FC.sector(weeks, '전력 ESS 원전', '20261210').z, 70);
  assert.equal(FC.sector(weeks, '전력 ESS 원전', '20261203').z, 55);   // 12/3에는 11/30 기록(갈림)
  assert.equal(FC.sector(weeks, '엔터', '20261210').z, 50);      // 기록 없음 = 중립
  assert.equal(FC.sector(weeks, '피지컬 AI', '20261210').z, 50); // 그대로
});

test('핫이슈 = 섹터 + 리포트 + 채널 + 컨센서스, 5일 전 값은 그날까지 나온 것만', () => {
  const reports = [{ kind: 'company', code: '000001', d: '2026-12-08', goal: 120, prev: 100, broker: '신한', title: 't' }];
  const yt = [{ uploaded_at: '2026-12-09T01:00:00Z', title: '가나전자 수주' }, { uploaded_at: '2026-12-02T01:00:00Z', title: '없음' }];
  const m = FC.build(data([fishRow({ cons: { m1: 10, m3: 10, p1: 0, p3: 0 } })]), { weeks, reports, yt, follow: {}, today: '20261210' });
  const f = m.kr.fish[0];
  // 섹터 70 + 리포트 상향 6 + 채널 평소 0에서 1번 2 + 컨센서스 10·tanh(1) ≈ 7.6
  assert.equal(f.zb.리포트, 6); assert.equal(f.zb.채널, 2); assert.ok(Math.abs(f.zb.컨센서스 - 7.6) < 0.1);
  assert.ok(Math.abs(f.z - 85.6) < 0.2);
  assert.equal(f.z5, 55);   // 12/3: 섹터 갈림 55, 리포트(12/8)와 채널(12/9)은 아직, 컨센서스 0
  assert.equal(f.g[1], 1);  // 핫이슈 5일 +34 → 꽉
});

test('팔딱: 세 재료 합이 1.2 이상이어야 한다', () => {
  const base = { weeks: [], reports: [], yt: [], follow: {}, today: '20261210' };
  const onlyChart = FC.build(data([fishRow({ x: 90, y: 90, x5: 50, y5: 50 })]), base).kr.fish[0];
  assert.equal(onlyChart.g[0], 1); assert.ok(!FC.isHot(onlyChart));          // 차트+수급만 꽉 = 1.0
  const plusVol = FC.build(data([fishRow({ x: 90, y: 90, x5: 50, y5: 50, vr: 1.5 })]), base).kr.fish[0];
  assert.ok(FC.isHot(plusVol));                                               // + 거래량 1.5배(0.23)
  const downDay = FC.build(data([fishRow({ x: 90, y: 90, x5: 50, y5: 50, vr: 1.5, chg: -2 })]), base).kr.fish[0];
  assert.ok(!FC.isHot(downDay));                                              // 내린 날 거래량은 30%만
});

test('보이는 물고기: 어장 기준을 넘었거나 내 관심종목. 엔터처럼 명단 밖 섹터는 뺀다', () => {
  const m = FC.build(data([fishRow({ c: 'A', in: false }), fishRow({ c: 'B', in: false }), fishRow({ c: 'C', sec: '엔터' })]),
    { weeks: [], reports: [], yt: [], follow: { stocks: [{ mk: 'KR', c: 'B' }] }, today: '20261210' });
  assert.deepEqual(m.kr.fish.map(f => [f.c, f.show, f.fav]), [['A', false, false], ['B', true, true]]);
});

test('미국 티커는 흔한 낱말이면 이름으로만 찾는다', () => {
  const yt = [{ uploaded_at: '2026-12-09T01:00:00Z', title: 'AI 시대 NET 이익' }, { uploaded_at: '2026-12-09T01:00:00Z', title: 'CRWD 실적' }];
  const us = [fishRow({ c: 'NET', n: '클라우드플레어', sec: '사이버보안' }), fishRow({ c: 'CRWD', n: '크라우드 스트라이크', sec: '사이버보안' })];
  const m = FC.build(data([], us), { weeks: [], reports: [], yt, follow: {}, today: '20261210' });
  assert.deepEqual(m.us.fish.map(f => f.mc), [0, 1]);
});

test('요약: 명당, 핫이슈만 모자란 상자, 팔딱을 나눈다', () => {
  const m = FC.build(data([fishRow({ c: 'A', n: '명당', x: 80, y: 80 }), fishRow({ c: 'B', n: '조용', sec: '피지컬 AI', x: 80, y: 80 })]),
    { weeks, reports: [], yt: [], follow: {}, today: '20261210' });
  const s = FC.snapshot(m);
  assert.deepEqual(s.kr.zone.map(r => r.name), ['명당']);
  assert.deepEqual(s.kr.quietBox.map(r => r.name), ['조용']);
  assert.equal(s.sectorScore['전력 ESS 원전'].score, 70);
});

test('매일 투자의견의 섹터 판단(body.secs)이 있으면 주간 기록보다 먼저 쓰고, 그 날짜 전에는 주간 기록', () => {
  const daily = [{ for_date: '2026-12-09', body: { secs: [{ name: '피지컬 AI', dir: '강화', one: 'CES 기대' }] } }];
  const recs = FC.records(weeks, daily);
  assert.equal(FC.sector(recs, '피지컬 AI', '20261210').z, 70);
  assert.equal(FC.sector(recs, '피지컬 AI', '20261210').daily, true);
  assert.equal(FC.sector(recs, '피지컬 AI', '20261208').z, 50);   // 12/8엔 아직 주간(그대로)
  assert.equal(FC.sector(recs, '전력 ESS 원전', '20261210').z, 70);     // 매일 기록에 없는 섹터는 주간 기록
});

test('종목 재료: 3일 안 호재 +8, 7일 안 +4, 악재는 빼고, 5일 전 값엔 그 뒤 재료가 안 들어간다', () => {
  const daily = [{ for_date: '2026-12-09', body: { cats: [{ mk: 'KR', code: '000001', dir: '호재', what: '수주' }] } },
    { for_date: '2026-12-05', body: { cats: [{ mk: 'KR', code: '000001', dir: '악재', what: '유상증자' }] } }];
  assert.equal(FC.catBonus(daily, 'kr', '000001', '20261210').b, 8 - 4);
  const f = FC.build(data([fishRow()]), { weeks, daily, reports: [], yt: [], follow: {}, today: '20261210' }).kr.fish[0];
  assert.equal(f.zb.재료, 4); assert.equal(f.cats.length, 2);
  assert.equal(FC.catBonus(daily, 'kr', '000001', '20261203').b, 0);
});

test('뉴스 급증: 평소보다 늘어야 가점, 평소 건수를 모르거나 크게 내린 날은 0', () => {
  assert.equal(FC.newsBonus(6, 0.5, 2), Math.round(4 * Math.log2(7 / 1.5) * 10) / 10);
  assert.equal(FC.newsBonus(20, 20, 1), 0);      // 늘 많은 종목(삼성전자)
  assert.equal(FC.newsBonus(9, null, 1), 0);     // 평소 건수 쌓이기 전
  assert.equal(FC.newsBonus(9, 0.2, -5), 0);     // 크게 내린 날
  assert.equal(FC.newsBonus(1, 0, 1), 0);        // 한 건은 소식이 아님
});

test('채널은 언급 수가 아니라 평소보다 는 만큼: 늘 언급되는 종목은 0', () => {
  const v = (d, t) => ({ uploaded_at: `${d}T01:00:00Z`, title: t });
  const yt = [];
  for (const d of ['2026-11-27', '2026-11-29', '2026-12-01', '2026-12-03', '2026-12-04']) yt.push(v(d, '가나전자'), v(d, '가나전자'));
  for (const d of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) yt.push(v(d, '가나전자'), v(d, '다라로봇 첫 언급'));
  const f = FC.build(data([fishRow(), fishRow({ c: '000002', n: '다라로봇' })]), { weeks: [], reports: [], yt, follow: {}, today: '20261210' }).kr.fish;
  assert.equal(f[0].zb.채널, 0);   // 최근 5일 4번, 그 전 10일 10번(평소 5일에 5번)
  assert.equal(f[1].zb.채널, 8);   // 새로 4번
  // 자료가 12/2부터면 그 전은 0이 아니라 모름: 12/2~12/5 나흘 6번 → 5일치 7.5번이 평소, 최근 5일 10번은 1.5배(11.25)를 못 넘음
  const yt2 = [];
  for (const d of ['2026-12-02', '2026-12-03', '2026-12-04']) yt2.push(v(d, '가나전자'), v(d, '가나전자'));
  for (const d of ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) yt2.push(v(d, '가나전자'), v(d, '가나전자'));
  const g = FC.build(data([fishRow()]), { weeks: [], reports: [], yt: yt2, follow: {}, today: '20261210' }).kr.fish[0];
  assert.equal(g.mcBase, 7.5); assert.equal(g.zb.채널, 0);
});

test('섹터 폭: 상승 추세 종목 수, 20주선 대비 중간값, 그날 평균 등락', () => {
  const b = FC.breadth([{ cw: '상승 추세', gW: 30, chg: 2 }, { cw: '하락 추세', gW: -10, chg: -1 }, { cw: '상승 추세', gW: 40, chg: 5 }, { cw: '반등 중, 주봉은 아직 아래', gW: null, chg: null }]);
  assert.deepEqual(b, { upTrend: 2, vs20w: 30, day: 2 });
  assert.deepEqual(FC.breadth([{ cw: null, gW: null, chg: null }]), { upTrend: 0, vs20w: null, day: null });
});

test('특이점이 생긴 종목: 이유를 댈 수 있는 것만, 확인된 재료가 기사 제목보다 앞', () => {
  const f = (n, o) => ({ n, sec: '전력', show: true, chg: 0, vr: 1, ...o });
  const m = { kr: { fish: [
    f('기사만', { chg: 9, vr: 2, news: { t: ['12/23 14:25 기사만, 희토류 양산 추진'] } }), f('재료', { chg: 9.8, vr: 2.7, catNow: '12/23 수주 공시' }), f('이유없음', { chg: 20 }),
    f('안움직임', { chg: 1, news: { t: ['12/23 10:00 안움직임 행사'] } }), f('안보임', { show: false, chg: 30, catNow: 'x' }), f('다른섹터', { sec: '우주', chg: 30, catNow: 'x' })] }, us: { fish: [] } };
  assert.deepEqual(FC.odd(m, ['전력']).map(x => [x.n, x.why, x.news]), [['재료', '12/23 수주 공시', false], ['기사만', '희토류 양산 추진', true]]);
  const u = { kr: { fish: [] }, us: { fish: [f('앤트로픽', { chg: 10.9 }), f('딴것', { chg: 12 })] }, sectors: { 전력: { one: '12/24 앤트로픽 신모델 호평' } } };
  assert.deepEqual(FC.odd(u, ['전력']).map(x => [x.n, x.why]), [['앤트로픽', '12/24 앤트로픽 신모델 호평']]);
  assert.deepEqual(FC.odd(null, ['전력']), []);
  assert.equal(FC.catBonus([{ for_date: '2026-12-21', body: { cats: [{ mk: 'KR', code: '1', what: '옛 재료' }] } }], 'kr', '1', '20261224').now, '');
});
