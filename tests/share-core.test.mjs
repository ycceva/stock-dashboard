import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SH = require('../share-core.js');

// 계산 파일 대역: 칸마다 따로 돌아 하나가 실패해도 나머지 칸은 나와야 한다(공유 쪽 서버가 일부 자료를 못 받아도 글은 나옴)
const C = {
  ChartCore: { indexState: d => (d ? { close: d.at(-1)[4], asOf: d.at(-1)[0] } : null), indexLead: () => ({ text: '코스닥이 앞선다' }), build: () => { throw new Error('차트 깨짐'); } },
  FlowCore: { build: () => ({ asOf: '2026-12-21', rows: [{ key: 'FOREIGN', dates: ['2026-12-21'], values: [-0.42], today: -0.42 }] }), detail: () => null },
  FlowView: { verdict: () => ({ v: '약함', tone: 'dn', why: '빠짐' }) },
  StockCore: { build: () => ({}), snapshot: () => ({ sectors: [{ name: '보안', word: '주도', reps: [{ name: '지니언스', mk: 'KR', chgWeekPct: -4.6, extra: 1 }] }], stocks: [{ name: '루닛', mk: 'KR', price: 19730, reports: ['빼는 칸'] }] }) },
  FishCore: { build: () => { throw new Error('어장 깨짐'); }, snapshot: () => null },
  ReviewCore: { build: () => null, answers: () => ({ did: 2 }) },
  GC: {},
};
const kc = { day: [['2026-12-21', 0, 0, 0, 5290.34]], kq: [['2026-12-21', 0, 0, 0, 759.19]] };

test('칸마다 따로: 차트와 어장이 깨져도 지수, 수급, 관심은 나오고 깨진 칸은 errors에', () => {
  const m = SH.market({ kc, flow: {}, follow: { stocks: [] }, fish: {}, ops: [] }, C, '2026-12-22');
  assert.equal(m.indices.kospi.close, 5290.34);
  assert.equal(m.flow.foreign.today, -0.42);
  assert.equal(m.flow.verdict, null); // 수급 세부(detail)가 없으면 판정 문장도 없음(화면과 같음)
  assert.equal(m.chart, null);
  assert.equal(m.fish, null);
  assert.deepEqual(m.sectors, [{ name: '보안', word: '주도', reps: [{ name: '지니언스', mk: 'KR', chgWeekPct: -4.6 }] }]);
  assert.deepEqual(m.stocks, [{ name: '루닛', mk: 'KR', price: 19730 }]);
  assert.deepEqual(m.errors, ['코스피 차트: 차트 깨짐', '어장: 어장 깨짐']);
});

test('자료가 하나도 없어도 죽지 않는다', () => {
  const m = SH.market({}, C, '2026-12-22');
  assert.deepEqual([m.indices, m.flow, m.chart, m.fish, m.score, m.sectors.length, m.stocks.length], [null, null, null, null, null, 0, 0]);
});

test('반박과 고칠 점의 답이 함께 나간다', () => {
  const m = SH.market({ kc, review: { for_date: '2026-12-26', body: { headline: '늦었다', rebut: [{ said: 'a', but: 'b' }], fixes: [{ id: 'f1', t: '가격을 적는다', state: 'live', until: '2027-01-23' }] } } }, C, '2026-12-26');
  assert.deepEqual([m.review.date, m.review.headline, m.review.fixes[0].t, m.review.fixes[0].a.did, m.review.fixes[0].id], ['2026-12-26', '늦었다', '가격을 적는다', 2, undefined]);
});
