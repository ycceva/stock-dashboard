// 수치 맞대기 시험: node --test tests/num-core.test.mjs (숫자는 2026년 12월 24일 자료를 줄인 것)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const N = createRequire(import.meta.url)('../num-core.js');

const Z = {
  kospi: { close: 5246.43, chg20dPct: 11.36 }, indices: { kospi: { close: 5246.43, ma20: 5208.9, ma60: 5501.8 }, kosdaq: { close: 737.23, chg20d: 12.43 } },
  price: { long10y: { v: 5.04 }, market: { us2y: 4.85 }, scorecard: [{ name: '엔/달러', now: '161.81' }] },
  flow: { foreign: { week: -2.23 }, foreignWeeks: { thisWeek: ['2026-12-21', -1.96] }, shortBalance: { week: -0.39 }, lending: { week: -3.49 }, chart: { asOf: '2026-12-24', investors: { inst: 1.54, inst5d: 4.25 } }, dailyGrid: { days: ['2026-12-23', '2026-12-24'], rows: [{ name: '외국인 순매수', values: [0.03, -0.39] }, { name: '대차 상환', values: [-0.6, 2.35] }] } },
  cycle: { aiTracker: { cards: [{ labs: [{ name: 'B300', now: '$8.44', chg4wPct: 64.81 }, { name: 'Anthropic', now: '$110B', chg4wPct: 20.56 }] }] } },
  stock: { stocks: [{ name: '실스크', price: 2.36 }], fish: { kr: { bySector: [{ sector: '사이버보안', n: 12, upTrend: 11, vs20w: 33.6, flow: 72 }] }, us: { bySector: [{ sector: '사이버보안', n: 12, upTrend: 12, vs20w: 17.8, flow: 86 }, { sector: '전력 ESS 원전', n: 17, upTrend: 2, vs20w: -11.9, flow: 80 }] } } } };
const st = say => N.scan({ say }, Z).map(x => x.st), bad = say => N.scan({ say }, Z).filter(x => x.st === 'bad').map(x => [x.name, x.n, x.is]);

test('맞는 숫자는 자릿수, 단위, 부호까지 맞댄다', () => {
  assert.deepEqual(st('코스피 5,246은 20일선 5,209 위다. 미 10년물은 5.04%, 2년물 4.85%다'), ['ok', 'ok', 'ok', 'ok']);
  assert.deepEqual(st('외국인은 12/24에도 −0.39조, 이번 주 −1.96조. 기관 5일 +4.25조, 대차 상환 5일 3.49조'), ['ok', 'ok', 'ok', 'ok']);
  assert.deepEqual(st('국내 사이버보안은 12개 중 11개 상승 추세(20주선 +33.6%, 수급 72), 미국은 12개 모두(+17.8%, 수급 86)'), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok']);
  assert.deepEqual(st('앤트로픽 ARR 1,100억 달러, 실스크 2.36달러, 엔 161.80엔'), ['ok', 'ok', 'ok']);
});
test('틀린 숫자는 무엇이 얼마여야 하는지 댄다', () => {
  assert.deepEqual(bad('미 10년물은 5.40%다'), [['10년물', '5.40%', 5.04]]);
  assert.deepEqual(bad('외국인은 12/24 +0.39조를 샀다'), [['외국인', '+0.39조', -0.39]]);                         // 부호
  assert.deepEqual(bad('공매도 −0.60조, 대차 −3.49조'), [['공매도', '−0.60조', -0.39]]);                          // 다른 대상(대차)의 같은 숫자로 맞다고 하지 않는다
  assert.deepEqual(bad('미국 전력은 17개 중 5개만 상승 추세다'), [['전력 ESS 원전', '5개', 2]]);
  assert.deepEqual(bad('실스크 2.63달러, B300 임대료 8.44달러 4주 +30.2%'), [['실스크', '2.63달러', 2.36], ['B300', '+30.2%', 64.81]]);
});
test('자료에 없는 숫자는 틀렸다고 하지 않고 남긴다. 기준과 날짜는 세지 않는다', () => {
  assert.deepEqual(st('도쿄에서 어드반테스트 −2.20%, 평균 목표가 149.08달러를 넘었다'), ['ask', 'ask']);
  assert.deepEqual(st('10년물이 5% 위, 12/24 뒤 20일 동안 1조 넘게 팔면'), []);
  assert.deepEqual(st('2027년 코스피를 5,000~7,000으로 잡았다').includes('bad'), false);
  assert.deepEqual(N.scan({}, {}), []);
});
