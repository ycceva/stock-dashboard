// 기존 화면(ch-view.js)을 지울 때 함께 지운다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CC = require('../ch-core.js');

// 한국 시각 → UTC ISO
const at = (d, h) => new Date(Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00+09:00`)).toISOString();
const v = (channel, d, h, mood, stocks = [], title = 't') => ({ channel, uploaded_at: at(d, h), mood, stocks, title });

test('짧은 요약: 결론, 근거, 볼 것을 나누고 투자 내용 없는 글은 최근 방송에서 건너뛴다', () => {
  const CV = require('../ch-view.js');
  const b = { brief: '코스피는 위쪽이다.\n- 근거 하나 3.4%\n- 근거 둘\n볼 것: 1월 FOMC', summary: '긴 글' };
  assert.deepEqual(CC.brief(b), { one: '코스피는 위쪽이다.', why: ['근거 하나 3.4%', '근거 둘'], see: '1월 FOMC', none: false });
  assert.equal(CC.brief({ summary: '긴 글' }), null);
  assert.equal(CC.oneOf({ summary: '첫 줄\n둘째' }), '첫 줄');
  const vids = [{ ...v('효친클럽', '2026-12-05', 9, '', [], '방송'), ...b }, { ...v('효친클럽', '2026-12-05', 20, '', [], '<인사>'), brief: '투자 내용 없음. 크리스마스 인사' }];
  assert.equal(CC.build({ today: '2026-12-05', videos: vids, shiftView: null, kospi: null, weekly: null }).latest['효친클럽'].title, '방송');
  const h = CV.items(vids, '효친클럽');
  assert.match(h, /투자 내용 없는 글 1개: &lt;인사&gt;/); assert.ok(!h.includes('긴 글'));
  assert.match(CV.items([{ ...vids[0], brief: null }], '효친클럽'), /긴 글/);
});
