import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.Frame = require('../frame.js');
const A = require('../ai-tracker.js');

// 주 단위 계열: 마지막 날부터 7일 간격으로 n개, 4주 전 값 a에서 지금 b로
const wk = (a, b, n = 8) => Array.from({ length: n }, (_, i) => [new Date(Date.UTC(2026, 11, 4) - (n - 1 - i) * 7 * 864e5).toISOString().slice(0, 10), i >= n - 4 ? b : a]);
const J = {
  revenue: { anthropic: { est: wk(80, 93.55), fc: [['2026-12-31', 101.8], ['2027-12-31', 250.22]] },
    openai: { est: wk(60, 51.4), fc: [['2026-12-31', 55.46], ['2027-12-31', 124.62]] } },
  spot: { B300: { avg7: wk(6, 5.3527), on_demand: 9.5 }, H100: { avg7: wk(1.3, 0.9039), on_demand: 4.5 } },
};

test('06.ai 차트 둘: ARR과 GPU 스팟 가격, 범례 표기 그대로', () => {
  const r = A.build(J);
  assert.deepEqual(r.cards.map(c => c.name), ['AI 회사 매출', 'GPU 스팟 가격']);
  const [rev, sp] = r.cards;
  assert.deepEqual(rev.labs.map(l => [l.name, l.big, l.dir]), [['Anthropic', '$94B', 'up'], ['OpenAI', '$51B', 'dn']]);
  assert.deepEqual(sp.labs.map(l => [l.name, l.big, Math.round(l.ofOd)]), [['B300', '$5.35', 56], ['H100', '$0.90', 20]]);
  const h = A.render(r);
  assert.match(h, /지금 · 2026년 말 \$100B · 2027년 말 \$250B/);
  assert.match(h, /지금 · 2026년 말 \$55B · 2027년 말 \$125B/);
  assert.match(h, /GPU 1시간 · on-demand의 56%/);
  assert.match(h, /GPU 1시간 · on-demand의 20%/);
  assert.equal((h.match(/<svg/g) || []).length, 2);
  assert.equal((h.match(/<path d=/g) || []).length, 6);   // 매출: 회사마다 실선과 예측 점선, 스팟: 두 선
});

test('자료가 없으면 null, 빈 화면', () => {
  assert.equal(A.build(null), null);
  assert.equal(A.render(null), '');
});
