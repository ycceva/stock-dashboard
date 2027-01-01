// 수치 맞대기 시험: node --test tests/num-core.test.mjs (숫자는 2026년 12월 24일 자료를 줄인 것)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const N = createRequire(import.meta.url)('../num-core.js');

const Z = {
  kospi: { close: 5246.43, chg20dPct: 11.36 }, indices: { kospi: { close: 5246.43, ma20: 5208.9, ma60: 5501.8 }, kosdaq: { close: 737.23, chg20d: 12.43 } },
  price: { long10y: { v: 5.04 }, market: { us2y: 4.85 }, scorecard: [{ name: '엔/달러', now: '161.81' }] },
  flow: { foreign: { week: -2.23 }, foreignWeeks: { thisWeek: ['2026-12-21', -1.96] }, shortBalance: { week: -0.39 }, lending: { week: -3.49 }, chart: { asOf: '2026-12-24', investors: { inst: 1.54, inst5d: 4.25 } }, dailyGrid: { days: ['2026-12-23', '2026-12-24'], rows: [{ name: '외국인 순매수', values: [0.03, -0.39] }, { name: '대차 상환', values: [-0.6, 2.35] }] } },
  cycle: { aiTracker: { cards: [{ labs: [{ name: 'Anthropic', now: '$110B', chg4wPct: 20.56 }] }] } },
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
  assert.deepEqual(bad('실스크 2.63달러'), [['실스크', '2.63달러', 2.36]]);
});
test('자료에 없는 숫자는 틀렸다고 하지 않고 남긴다. 기준과 날짜는 세지 않는다', () => {
  assert.deepEqual(st('도쿄에서 어드반테스트 −2.20%, 평균 목표가 149.08달러를 넘었다'), ['ask', 'ask']);
  assert.deepEqual(st('10년물이 5% 위, 12/24 뒤 20일 동안 1조 넘게 팔면'), []);
  assert.deepEqual(st('2027년 코스피를 5,000~7,000으로 잡았다').includes('bad'), false);
  assert.deepEqual(N.scan({}, {}), []);
});
// 12/27~12/30에 잡은 14건이 모두 헛경보였다. 종목과 숫자를 지어낸 같은 꼴의 글로 시험한다
const Q = { ...Z, indices: { kospi: { close: 5238.44, ma20: 5221, ma60: 5445 } }, flow: { ...Z.flow, foreign: { week: -1.35 }, chart: { asOf: '2026-12-29', investors: { inst: -0.09, inst5d: 4.14 } } },
  stock: { ...Z.stock, stocks: [{ name: '가나시스템', price: 187500 }, { name: '다라클라우드', price: 141.37 }, { name: '마바네트워크', price: 342.19 }, { name: '사아렌즈', price: 5.24 }, { name: '자차백신', price: 70000 }] } };
const badQ = b => N.scan(b, Q).filter(x => x.st === 'bad').map(x => [x.name, x.n, x.is]);
test('기다리는 가격은 오류가 아니다. 견주려고 댄 지금 값은 맞댄다', () => {
  const cond = '지금은 사지 않음. 가나시스템 184,000원(12/29 187,500원보다 −1.9%), 20일선인 다라클라우드 133달러(141.37달러보다 −5.9%), 마바네트워크 312달러(342.19달러보다 −8.8%)에 올 때 조금';
  assert.deepEqual(badQ({ picks: [{ name: '사이버보안', cond }] }), []);
  assert.deepEqual(badQ({ top: { todo: ['가나시스템: 184,000원에 오면 조금, 지금은 사지 않음', '사아렌즈 5.24달러: 줄이고 7달러를 되찾기 전엔 사지 않음'] } }), []);
  assert.deepEqual(badQ({ picks: [{ name: '사이버보안', cond: cond.replace('187,500원보다', '194,500원보다') }] }), [['가나시스템', '194,500원', 187500]]);
  assert.deepEqual(badQ({ say: '가나시스템 184,000원, 사아렌즈 5.42달러다' }), [['가나시스템', '184,000원', 187500], ['사아렌즈', '5.42달러', 5.24]]);   // 지금 값으로 쓴 것은 그대로 잡는다
});
test('외국인과 기관의 합계, 종목의 20주선, 오늘 센 이동평균을 다른 값과 맞대지 않는다', () => {
  assert.deepEqual(badQ({ say: '외국인과 기관 5일 합계 +2.79조가 들어왔다' }), []);
  assert.deepEqual(badQ({ say: '외국인과 기관 5일 합계 +3.79조가 들어왔다' }).length, 1);
  assert.deepEqual(badQ({ say: '국내 사이버보안 소형주는 자차백신 20주선 +194.8%처럼 과열이다' }), []);
  assert.deepEqual(badQ({ say: '코스피 20일선 5,224가 시험이다' }), []);
  assert.deepEqual(badQ({ say: '코스피 20일선 5,400이 시험이다' }).map(x => x[1]), ['5,400']);
});
// 1/1에 다시 돌려 보고 찾은 꼴(종목과 숫자는 지어냈다)
test('살 값과 나란히 적은 지금 값은 맞대고, 장중 시각을 적은 값은 종가와 맞대지 않는다', () => {
  const two = (a, b) => ({ picks: [{ name: '사이버보안', cond: `지금은 사지 않음. 다라클라우드는 12/29 ${a}달러이고 살 값은 20일선 134달러(−5.2%), 가나시스템는 ${b}원이고 살 값은 급등 전 가격대 184,000원(−1.9%). 그 값에 올 때 조금` }] });
  assert.deepEqual(badQ(two('141.37', '187,500')), []);
  assert.deepEqual(badQ(two('114.37', '287,500')), [['다라클라우드', '114.37달러', 141.37], ['가나시스템', '287,500원', 187500]]);
  assert.deepEqual(badQ({ picks: [{ name: '사이버보안', cond: '가나시스템 184,000원(오늘 10:22 193,000원보다 −4.7%)에 올 때 조금' }] }), []);
});
test('제목에만 외국인과 기관이 있어도 합계로 읽는다', () => {
  const i = n => ({ issues: [{ head: '외국인과 기관이 팔았는데 올랐다', body: `방향을 읽기 어려운 때라 5일 합계 ${n}조와 20일선을 함께 본다.` }] });
  assert.deepEqual(badQ(i('+2.79')), []); assert.equal(badQ(i('+3.79')).length, 1);
});
// 1/1 아스트라의 반례
test('제목이 본문의 주어를 덮지 않고, 지금이라고 밝힌 값은 맞대고, 몇 원부터 사라는 값은 기다리는 값이다', () => {
  const i = t => badQ({ issues: [{ head: '외국인과 기관의 수급', body: t }] }); assert.deepEqual(i('외국인 5일 합계 −1.35조가 나갔다'), []); assert.equal(i('외국인 5일 합계 +2.79조가 들어왔다').length, 1);
  for (const t of ['가나시스템 지금 184,000원에 거래된다', '가나시스템 현재 184,000원이다']) assert.equal(badQ({ say: t }).length, 1, t);
  assert.deepEqual(badQ({ say: '가나시스템 184,000원부터 분할 매수한다' }), []);
});
// 1/1 밤 아스트라의 두 번째 반례
test('아직 오지 않은 값과 지금 값을 말끝으로 가린다. 뒤에 나오는 기관이 앞의 합계를 덮지 않는다', () => {
  for (const t of ['184,000원에 거래될 때까지 기다린다', '현재 184,000원까지 하락하면 매수', '지금 184,000원에 오면 산다', '현재 184,000원에 올 경우 매수한다', '184,000원까지 내려갈 경우에만 산다']) assert.deepEqual(badQ({ say: `가나시스템 ${t}` }), [], t);
  for (const t of ['지금 184,000원에 거래되면서 버틴다', '현재 184,000원까지 하락했다', '184,000원에 마감했다', '현재 184,000원에 거래되고 있기 때문이다', '현재 184,000원까지 하락했기 때문에 관망한다', '현재 184,000원에 거래되는 드문 경우다', '현재 184,000원에 거래되고 경우에 따라 추가 매수한다']) assert.equal(badQ({ say: `가나시스템 ${t}` }).length, 1, t);
  assert.deepEqual(N.scan({ say: '가나시스템 184,000원부터 체결되고 있다' }, Q).map(x => x.st), ['ask']);
  const i = n => badQ({ issues: [{ head: '외국인과 기관의 수급', body: `5일 합계 ${n}조 중 기관 몫은 +4.14조다` }] }); assert.deepEqual(i('+2.79'), []); assert.equal(i('−1.35').length, 1);
});
