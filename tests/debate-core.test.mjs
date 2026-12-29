// AI토의 진행결과 시험: node --test tests/debate-core.test.mjs (지어낸 자료)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ASK } from '../supabase/functions/ai-mailbox/rules.js';
const require = createRequire(import.meta.url);
const C = require('../debate-core.js'), V = require('../debate-view.js');

const TEN = v => Object.fromEntries([...Array(10)].map((_, i) => [i + 1, v])), p = (c, side, pct) => ({ c, side, pct });
const body = (o = {}) => ({ stance: '지켜봄', lean: '아래', conf: '보통', predict: { best: '없음', worst: p('BE', '아래', 55) }, answers: TEN('답'), stocks: [{ c: 'AMZN', rel: '약함', why: 'ㄱ', risk: 'ㄴ' }, { c: 'BE', rel: '직접', why: 'ㄷ', risk: 'ㄹ' }], sources: [{ url: 'https://a.kr/1', used: true, note: 'n' }], conclusion: '결론', decide: [{ what: '실적', date: '2월' }], ...o });
const T = { id: 4, title: '주제', status: 'done', opened_at: '2026-12-29T00:42:08Z', closed_at: '2026-12-29T00:50:04Z', pick: null, body: { what: '무슨 일', links: ['https://a.kr/1'], stocks: [{ c: 'BE', n: '블룸에너지' }] } };
const letters = (o = {}) => [
  { who: 'muse', step: 'verdict', body: body(o.mv) }, { who: 'claude', step: 'verdict', body: body(o.cv) },
  { who: 'claude', step: 'rebut', body: { points: [{ t: '첫째', why: '까닭' }, { t: '둘째', why: '까닭' }] } }, { who: 'muse', step: 'rebut', body: { points: [{ t: '셋째', why: '까닭' }] } },
  { who: 'muse', step: 'reply', body: { replies: [{ to: 2, how: '보류', basis: '못 엶', why: '못 열었다' }] } }, { who: 'claude', step: 'reply', body: { replies: [{ to: 1, how: '받아들임', basis: '원문 확인', why: '맞다', fixed: '고친 글' }] } },
  { who: 'claude', step: 'final', body: body(o.cf) }, { who: 'muse', step: 'final', body: body(o.mf) }];
const row = (M, label) => M.compare.find(r => r.label === label);
const layer = (M, o = {}) => V.layer({ topics: C.topics([T]), cur: 4, model: M, tab: 'ans', ...o });

test('질문 열 가지는 뮤즈 알림과 같다', () => assert.deepEqual(C.ASK, ASK));

test('주제 목록: 확인용은 빼고 새것부터, 가장 새 결과는 끝난 것에서', () => {
  const rows = [{ id: 1, title: '[시험] 확인', status: 'done' }, { id: 2, title: 'ㄱ', status: 'done' }, { id: 3, title: 'ㄴ', status: 'fail' }, { id: 5, title: 'ㄷ', status: 'open' }];
  assert.deepEqual(C.topics(rows).map(t => t.id), [5, 3, 2]); assert.equal(C.newest(rows), 2); assert.equal(C.newest(null), null);
});

test('비교: 바뀐 칸은 처음 값을 남기고, 확률만 달라진 것은 바뀐 것으로 보지 않는다', () => {
  const M = C.build(T, letters({ mv: { predict: { best: '없음', worst: p('SPCX', '아래', 55) } }, cf: { predict: { best: '없음', worst: p('BE', '아래', 54) } } }), { SPCX: '스페이스X' }), r = row(M, '가장 다칠 종목');
  assert.deepEqual(r.now, ['블룸에너지. 지수보다 낮을 확률 55%', '블룸에너지. 지수보다 낮을 확률 54%']);
  assert.deepEqual(r.was, ['스페이스X. 지수보다 낮을 확률 55%', null]); assert.equal(r.same, true); assert.equal(M.min, 8);
});

test('비교: 한쪽이 적지 않은 칸은 같다 다르다를 말하지 않고, 긴 확신은 첫 마디만', () => {
  const early = { stance: '방향은 맞지만 이르다', lean: undefined, conf: '중간. 발표문을 열었다' }, M = C.build(T, letters({ cv: early, cf: early }));
  assert.equal(row(M, '판정').same, false); assert.equal(row(M, '관련 종목의 20거래일 수익률').same, null);
  assert.equal(row(M, '관련 종목의 20거래일 수익률').now[1], '적지 않음'); assert.equal(row(M, '이 판단의 확신').now[1], '중간');
});

test('반박은 답과 짝짓고, 답이 없으면 없다고 하고, 종목은 직접 닿는 것부터', () => {
  const M = C.build(T, letters()), [c, m] = M.rebuts;
  assert.deepEqual([c.by, c.points[0].reply, c.points[1].reply.how, m.points[0].reply.fixed], ['claude', null, '보류', '고친 글']);
  assert.deepEqual(M.stocks.map(s => s.name), ['블룸에너지', 'AMZN']);
  const h = layer(M, { tab: 'reb' }); assert.match(h, /답하지 않음/); assert.match(h, /원문을 못 엶/);
});

test('최종에 열 가지 답이 없던 토의는 첫 판정의 답을 쓰고 그렇다고 적는다', () => {
  const M = C.build(T, letters({ mv: { answers: TEN('처음 답') }, cf: { answers: undefined }, mf: { answers: undefined } }));
  assert.equal(M.late, false); assert.equal(M.answers[0].a[0], '처음 답'); assert.match(layer(M), /첫 판정 때의 답/);
  assert.equal(C.build(T, letters().slice(0, 5)), null);  // 글이 빠진 토의
});

test('창: AI가 쓴 글의 태그와 위험한 링크를 막고, 고른 답과 못 받은 까닭을 보인다', () => {
  const x = '<img src=x onerror=alert(1)>', M = C.build({ ...T, pick: '둘 다', body: { ...T.body, what: x, links: ['javascript:alert(1)', 'https://b.kr/"><script>'] } }, letters({ mf: { conclusion: x, answers: TEN(x), sources: [{ url: 'javascript:alert(2)', used: false, note: x }] }, mv: { stocks: [{ c: x, rel: x, why: x, risk: x }] } }));
  for (const tab of ['ans', 'reb', 'stk', 'src']) { const h = layer(M, { tab }); assert.doesNotMatch(h, /<img|<script|href="javascript/); assert.match(h, /AI토의 진행결과/); }
  assert.match(layer(M), /data-ai-pick="둘 다" class="on"/);
  assert.match(layer(null, { err: '막힘' }), /못 불러왔습니다: 막힘/); assert.match(layer(null), /불러오는 중/); assert.match(V.layer({ topics: [], cur: null, tab: 'ans' }), /아직 끝난 토의가 없습니다/);
});
