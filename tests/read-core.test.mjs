// 투자의견이 1~6번 탭 자료를 끝까지 받아 갔나: node --test tests/read-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../read-core.js');

const D = '2026-12-28', paths = Object.values(C.SCREEN).flatMap(([, L]) => L.flatMap(([, p]) => p.split(' ')));
const total = Object.values(C.SCREEN).reduce((n, [, L]) => n + L.length, 0);
// 칸 목록의 모든 자리에 값이 있는 스냅숏. 값마다 다른 글을 넣어 글에 다 실렸는지 본다
function snap() {
  const S = { v: 1, ready: true, auth: true, builtAt: '2026-12-28 08:38 KST', units: '조', parts: {}, audit: { of: '지난 의견' }, check: { bad: [] }, alerts: { on: [] }, review: { score: 1 }, kospi: { close: 5246 } };
  for (const p of paths.filter(p => !p.startsWith('db:'))) { const ks = p.split('.'), last = ks.pop(); let o = S; for (const k of ks) o = o[k] ??= {}; o[last] = { is: `값<${p}>`, pad: '가나다라 '.repeat(120) }; }
  S.price.note = '읽는 법 설명'; S.newbox = { x: '새로 생긴 묶음' };
  return S;
}
const DB = () => ({ videos: [{ title: '영상' }], people: [], hyo: [], company: [{ title: '리포트' }], industry: [] });
const markOf = t => t.match(/\[끝 표시 (\w{4})\]$/)?.[1];
// 끝까지 읽는다. see(글, 몇 번째) => 돌려줄 표시
function run(S, db, see = t => markOf(t), opt = {}) {
  const R = C.start(S, db, { date: D, size: 5000, ...opt }), got = []; let t = C.next(R), n = 0;
  while (!t.startsWith('{') && n < 500) { got.push(t); t = C.next(R, see(t, n++)); }
  return { R, got, end: JSON.parse(t), text: got.map(x => x.split('\n').slice(1, -1).join('\n')).join('') };
}

test('다 읽으면 빠진 칸이 없고, 모든 값이 글에 실린다', () => {
  const { got, end, text } = run(snap(), DB());
  assert.ok(got.length > 5); assert.deepEqual([end.done, end.miss, end.none, end.open], [true, [], [], undefined]);
  assert.equal(Object.values(end.tabs).reduce((n, [g, a]) => n + (g === a ? g : NaN), 0), total);
  for (const p of paths.filter(p => !p.startsWith('db:'))) assert.ok(text.includes(`값<${p}>`), p);
  // 칸 목록에 없는 설명과 새 묶음도 버리지 않는다. 지난 의견의 점검은 싣지 않는다
  assert.match(text, /읽는 법 설명/); assert.match(text, /공통 \| newbox/); assert.doesNotMatch(text, /지난 의견/);
});
test('한 조각이라도 표시가 안 돌아오면 다 읽음이 아니다. 줄여서 네 번 준 뒤에야 넘어간다', () => {
  const seen = []; let from = null;
  const { end } = run(snap(), DB(), (t, i) => { if (i === 2) from = t.split('%')[0]; if (from && t.split('%')[0] === from) { seen.push(t.length); return '없음'; } return markOf(t); });
  assert.equal(seen.length, 4); assert.ok(seen[1] < seen[0]); assert.ok(end.miss.length > 0);
  const { end: none, got } = run(snap(), DB(), () => undefined); assert.ok(Object.values(none.tabs).every(([g]) => g === 0)); assert.ok(got.length > 4);
  // 한 번 잘려도 다시 받으면 다 읽음이다
  assert.deepEqual(run(snap(), DB(), (t, i) => (i === 1 ? '잘림' : markOf(t))).end.miss, []);
  // 앞 조각의 표시를 다시 내도 읽은 것이 아니다
  let first; const { end: old } = run(snap(), DB(), t => (first ??= markOf(t))); assert.ok(old.miss.length >= total - 6);
});
test('자료가 빈 칸은 못 읽음과 이름을 나누되 읽은 수에서 빼고, DB를 못 받은 칸은 못 읽음이다', () => {
  const S = snap(); S.cycle.aiTracker = null; S.price.vix = { error: '실패' }; S.flow.credit = { missing: true };
  const { end } = run(S, { ...DB(), videos: null });
  assert.deepEqual(end.none, [[1, 'VIX 계기판'], [2, 'AI 추적'], [3, '개인 빚']]); assert.deepEqual(end.miss, [[5, '채널 새 영상과 글']]);
  assert.deepEqual([end.tabs[2], end.tabs[5]], [[4, 5], [3, 4]]);
  assert.deepEqual(run(snap(), { ...DB(), videos: [] }).end.miss, []);   // 새 글이 없는 날은 읽은 것이다
});
test('도장: 읽다 만 것, 고친 기록, 다른 날 기록은 맞지 않는다', () => {
  const R = C.start(snap(), DB(), { date: D, size: 5000 }), t = C.next(R); C.next(R, markOf(t));
  const half = C.log(R); assert.equal(half.open, true); assert.ok(C.valid(half, D));
  assert.equal(C.valid({ ...half, open: undefined, miss: [] }, D), null); assert.equal(C.valid(half, '2026-12-29'), null); assert.equal(C.valid(null, D), null); assert.equal(C.valid({ key: 'x' }, D), null);
  // DB(jsonb)를 다녀오면 키 순서가 바뀐다
  const back = o => (Array.isArray(o) ? o.map(back) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().reverse().map(k => [k, back(o[k])])) : o);
  assert.ok(C.valid(back(half), D));
});
test('칸 목록: 같은 자리를 두 번 적지 않는다', () => {
  assert.equal(new Set(paths).size, paths.length);
  for (const a of paths) for (const b of paths) assert.ok(a === b || !b.startsWith(a + '.'), `${a} 안에 ${b}`);
});

// 화면 제목 → 칸 목록. 탭에 새 칸이 생기면 여기서 걸린다: read-core.js SCREEN에 넣고(스냅숏에도) 아래에 적는다. '-'는 층 이름이거나 판단에 안 쓰는 칸
const HEADS = {
  '#price': { '2층 지표별 차트': '지표별 차트', '미국 물가 4선': '지표별 차트', '기대인플레': '지표별 차트', '시간당 임금': '지표별 차트', WTI: '지표별 차트', '장단기 금리차': '지표별 차트', '금리 경로': '지표별 차트', '달러인덱스': '지표별 차트', '엔/달러': '지표별 차트', '5. 장단기 금리차': '지표별 차트', '이 탭 보는 법': '-' },
  '#cycle': {}, '#flow': {}, '#stock': { '4층 내 메모': '-', '월별 분석': '-', '자유노트 1': '-', '자유노트 2': '-' }, '#ch': { '2층 원문': '채널 새 영상과 글' }, '#cal': { '12개월 전체 일정': '전체 일정' },
  price: {}, cycle: { '미국 증시 급락 조건 점검': '급락 조건 8줄', '한국 선행지수 순환변동치': '방향(선행지수, 수출)', '일평균 수출': '방향(선행지수, 수출)', '미국 선행지수 (OECD)': '방향(선행지수, 수출)', '코스피는 비싼가': '적정 코스피', '김영익': '방향(선행지수, 수출)', '문남중': '급락 조건 8줄', '2층 근거': '-', '적정 코스피는 어디인가': '적정 코스피' },
  flow: { '2층 근거: 차트': '-', '2층 근거: 수급': '-', '코스피, 코스닥 차트': '코스피, 코스닥 차트', '외국인: 현물과 선물이 같은 쪽인가': '외국인 현물과 선물', '숏 세력은 물러나나': '숏 세력', '개인 빚은 과열인가': '개인 빚', '해외 ETF로 들어오는 돈': '해외 ETF' },
  stock: { '2층 관심섹터 상세': '관심섹터', '3층 따로 볼 자료': '-', '주봉 골든크로스 이번 주 새 돌파': '골든크로스', '좋은 종목 리포트': '종목 리포트', '산업 리포트': '산업 리포트' },
  ev: { '내 종목 일정': '내 종목 일정' }, ch: { '1층 채널별': '채널 새 영상과 글' }, cal: {},
};
test('탭에 새 칸을 만들고 읽을 목록에 안 넣으면 걸린다', () => {
  const file = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), html = file('index.html');
  const RE = /(?:\w*(?:sec|card|Card|colh)\(\s*['"`]|title:\s*['"`]|class="(?:d-ct|f-sec|h2|cy-ctyh)"[^>]*>|<h2>|data-pt="\w+"[^>]*>)([가-힣A-Z0-9][^'"`<$\n]{1,60})/g;
  const tab = { price: 1, cycle: 2, flow: 3, stock: 4, ev: 4, ch: 5, cal: 6 };
  for (const k in HEADS) {
    const src = k[0] === '#' ? html.split(`id="p-${k.slice(1)}"`)[1].split('</section>')[0] : file(`${k}-view.js`);
    const on = [...new Set([...src.matchAll(RE)].map(m => m[1].trim()))];
    assert.deepEqual(on.filter(h => !(h in HEADS[k])), [], `${k}에 새 칸이 생겼다. read-core.js SCREEN에 넣고 이 시험의 HEADS에 적는다`);
    assert.deepEqual(Object.keys(HEADS[k]).filter(h => !on.includes(h)), [], `${k}에서 없어진 칸이다. SCREEN에서도 뺀다`);
    const names = C.SCREEN[tab[k.replace('#', '')]][1].map(x => x[0]);
    for (const h in HEADS[k]) if (HEADS[k][h] !== '-') assert.ok(names.includes(HEADS[k][h]), `${h} → ${HEADS[k][h]}이 칸 목록에 없다`);
  }
});
