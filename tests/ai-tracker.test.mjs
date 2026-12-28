import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.Frame = require('../frame.js');
const A = require('../ai-tracker.js');

// 주 단위 계열: 마지막 날부터 7일 간격으로 n개, 4주 전 값 a에서 지금 b로
const wk = (a, b, n = 8) => Array.from({ length: n }, (_, i) => [new Date(Date.UTC(2026, 11, 4) - (n - 1 - i) * 7 * 864e5).toISOString().slice(0, 10), i >= n - 4 ? b : a]);
const J = {
  revenue: { anthropic: { range: [80, 110], rep: [['2025-11-20', 8, 'in', 'A', 'https://a.com'], ['2026-09-30', 71, 'co', 'S', 'https://s.com'], ['2026-10-31', 81, 'co', 'S', 'https://s.com']], est: wk(80, 93.55), fc: [['2026-12-31', 101.8], ['2027-12-31', 250.22]] },
    openai: { range: [44, 61], rep: [['2026-08-12', 40, 'in', 'B', 'https://b.com'], ['2026-09-30', 50, 'in', 'R', 'https://r.com'], ['2026-11-30', 50, 'in', 'W', 'https://w.com']], est: wk(60, 51.4), fc: [['2026-12-31', 55.46], ['2027-12-31', 124.62]] } },
};

test('AI 회사 매출 차트와 GPU 임대료 사이트 버튼', () => {
  const r = A.build(J);
  assert.deepEqual(r.cards.map(c => c.name), ['AI 회사 매출']);
  const [rev] = r.cards;
  assert.deepEqual(rev.labs.map(l => [l.name, l.big, l.est, l.rep.by, l.rep.word]), [['Anthropic', '$81B', '$94B', '회사 발표', '늘지만 느려지는 중'], ['OpenAI', '$50B', '$51B', '보도', '멈춤']]);
  const h = A.render(r);
  assert.match(h, /\$81B<\/span> <small class="t3">10\/31 <a href="https:\/\/s\.com"[^>]*>회사 발표<\/a> · 지금 추정 \$94B \(\$80B~\$110B\)/);
  assert.match(h, /Anthropic 2026년 \$102B, 2027년 \$250B · OpenAI 2026년 \$55B, 2027년 \$125B/);
  for (const u of ['getdeploying.com', 'unitedcompute.ai', '06.ai/trackers/gpu', 'computedesk.com', 'data.ornn.com']) assert.match(h, new RegExp(`class="ai-btn" href="https://[^"]*${u}`), u);
  assert.match(h, /<code>silicondata\.com\/products\/silicon-index\/b300<\/code>/); assert.doesNotMatch(h, /href="[^"]*silicondata/);
  assert.doesNotMatch(h, /지금 \$94B/);
  assert.equal((h.match(/<svg/g) || []).length, 1);
});

test('매출 판정은 발표값끼리만: 가까운 값은 건너뛰고, 45일 넘게 새 값이 없으면 판정하지 않는다', () => {
  const R = (t, ...v) => A.reported(v.map(([d, x]) => [d, x, 'co', '', '']), t);
  const s = [['2026-07-31', 65], ['2026-09-30', 71], ['2026-10-31', 81]];
  assert.equal(R('2026-11-15', ...s).word, '점점 빨리 느는 중');
  assert.deepEqual([R('2026-12-27', ...s).word, Math.round(R('2026-12-27', ...s).now)], ['새 발표 없음', 14]);
  assert.equal(R('2026-06-01', ['2026-04-06', 30], ['2026-04-29', 40], ['2026-05-07', 47]).from, '2026-04-06');
  assert.equal(R('2026-11-15', ['2026-09-30', 80], ['2026-10-31', 70]).word, '줄어드는 중');
  assert.equal(R('2026-11-15', ['2026-10-31', 70]).word, '비교할 값 없음');
  assert.equal(A.reported([], '2026-11-15'), null);
});

test('자료가 없으면 null, 빈 화면', () => {
  assert.equal(A.build(null), null);
  assert.equal(A.render(null), '');
});
