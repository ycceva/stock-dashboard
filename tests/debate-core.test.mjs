// AI토의 진행결과 시험: node --test tests/debate-core.test.mjs (지어낸 자료)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ASK } from '../supabase/functions/ai-mailbox/rules.js';
const require = createRequire(import.meta.url);
const C = require('../debate-core.js'), V = require('../debate-view.js');

const TEN = v => Object.fromEntries([...Array(10)].map((_, i) => [i + 1, v])), at = '2026-12-29T00:42:08Z';
const letters = (o = {}) => [['muse', 'verdict', 'mv'], ['claude', 'verdict', 'cv'], ['claude', 'final', 'cf'], ['muse', 'final', 'mf']].map(([who, step, k]) => ({ who, step, body: { stance: '지켜봄', conclusion: who + ' 결론', answers: TEN(k), ...o[k] } }));
const topic = (id, o = {}) => ({ id, title: '주제' + id, status: 'done', opened_at: at, ...o });

test('질문 열 가지는 뮤즈 알림과 같다', () => assert.deepEqual(C.ASK, ASK));

test('목록: 확인용과 끝까지 못 간 것은 빼고 새것부터. 가장 새 결과는 끝난 것에서', () => {
  const rows = [topic(1, { title: '[시험] 확인' }), topic(2), topic(3, { status: 'fail' }), topic(5, { status: 'open' })];
  assert.deepEqual(C.topics(rows).map(t => t.id), [5, 2]); assert.equal(C.newest(rows), 2); assert.equal(C.newest(null), null);
});

test('결론과 열 가지 답은 최종에서. 최종에 답이 없던 토의는 첫 판정의 답을 쓰고 그렇다고 적는다', () => {
  const M = C.build(letters()); assert.deepEqual([M.ends[0].text, M.ends[1].text, M.answers[9].a], ['muse 결론', 'claude 결론', ['mf', 'cf']]);
  const old = C.build(letters({ mf: { answers: undefined }, cf: { answers: undefined } })); assert.deepEqual([old.late, old.answers[0].a], [false, ['mv', 'cv']]);
  assert.match(V.layer({ topics: [topic(4)], cur: 4, model: old }), /첫 판정 때의 답/); assert.equal(C.build(letters().slice(0, 3)), null);
});

test('창: 목록은 셋까지, 그 앞은 지난 토의에서. 토의 중인 것은 누르지 못한다', () => {
  const h = V.layer({ topics: C.topics([topic(1), topic(2), topic(3), topic(4), topic(5, { status: 'open' })]), cur: 4, model: C.build(letters()) });
  assert.equal(h.match(/data-ai-t=/g).length, 3); assert.match(h, /data-ai-t="5" class="" disabled/); assert.match(h, /data-ai-t="4" class="on"/); assert.match(h, /지난 토의 2건/);
});

test('창: AI가 쓴 글의 태그를 막고, 못 받으면 까닭을 적는다', () => {
  const x = '<img src=x onerror=alert(1)>', h = V.layer({ topics: [topic(4, { title: x })], cur: 4, model: C.build(letters({ mf: { stance: x, conclusion: x, answers: TEN(x) } })) });
  assert.doesNotMatch(h, /<img/); assert.match(h, /AI토의 진행결과/);
  const no = o => V.layer({ topics: [topic(4)], cur: 4, model: null, ...o });
  assert.match(no({ err: '막힘' }), /못 불러왔습니다: 막힘/); assert.match(no(), /불러오는 중/); assert.match(no({ topics: [], cur: null }), /아직 끝난 토의가 없습니다/);
});

test('창의 클래스 이름이 AI 트래커와 겹치지 않는다', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../ai-tracker.js', import.meta.url), 'utf8');
  const h = V.layer({ topics: C.topics([1, 2, 3, 4].map(i => topic(i))), cur: 4, model: C.build(letters()) }), mine = new Set([...h.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(' ')).filter(c => /^(ai|tk)/.test(c)));
  assert.ok(mine.size > 4); for (const c of mine) assert.doesNotMatch(src, new RegExp(`["' ]${c}["' ]`), c);
});
