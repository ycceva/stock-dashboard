import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CC = require('../ch-core.js');

// 한국 시각 → UTC ISO
const at = (d, h) => new Date(Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00+09:00`)).toISOString();
const v = (channel, d, h, mood, stocks = [], title = 't') => ({ channel, uploaded_at: at(d, h), mood, stocks, title });

test('최근 방송: 채널마다 가장 늦게 올라온 것, 목록 밖 채널(한국경제TV, 체슬리TV)은 뺌', () => {
  const vids = [v('효친클럽', '2026-12-04', 9, '', [], '아침 글'), v('효친클럽', '2026-12-05', 11, '', [], '점심 글'),
    v('체슬리TV', '2026-12-05', 18, '', [], '뺀 채널'), v('한국경제TV', '2026-12-05', 18, '', [], '뺀 채널')];
  const M = CC.build({ today: '2026-12-05', videos: vids, shiftView: null, kospi: null, weekly: null });
  assert.equal(M.latest['효친클럽'].title, '점심 글');
  assert.deepEqual(Object.keys(M.latest), ['효친클럽', '깨비증권 마블TV', '메리츠증권']);
  assert.equal(M.latest['메리츠증권'], null);
});

test('어디서 갈리나: 채널끼리 긍정과 부정이 갈린 것만, 한 채널 안에서만 갈리면 뺌', () => {
  const s = (name, stance, shift) => ({ name, stance, shift, scope: 'sector' });
  const vids = [
    v('효친클럽', '2026-12-04', 18, '중립', [s('반도체', '부정', '메모리 가격 하락'), s('전력기기', '긍정', '수주'), s('전력기기', '부정', '추격 금지')]),
    v('메리츠증권', '2026-12-03', 18, '낙관', [s('반도체', '긍정', '이익 상향 99%')]),
    v('깨비증권 마블TV', '2026-12-03', 18, '낙관', [s('반도체(국내)', '긍정', 'HBM')]),
  ];
  const sp = CC.splits(vids, '2026-12-05', null, null);
  assert.deepEqual(sp.map(x => x.name), ['반도체']);
  assert.equal(sp[0].n, 3);  // 괄호 뺀 같은 이름으로 묶음
  assert.deepEqual(sp[0].neg.map(x => x.ch), ['효친클럽']);
});

test('흐름 변화: 여러 곳이 말한 것과 한 곳만, 코스피는 일별 반응', () => {
  const S = { market: [{ name: '코스피', scope: 'market', dir: 'up', channels: ['효친클럽', '메리츠증권'], all: ['반등'], text: '반등', score: 9 }],
    sectors: [{ name: '조선', scope: 'sector', dir: 'down', channels: ['깨비증권 마블TV'], all: ['발주 감소'], text: '발주 감소', score: 3 }], stocks: [], us: [], pending: false };
  const kospi = [['2026-11-27', 5000], ['2026-11-28', 5100], ['2026-12-01', 5200], ['2026-12-02', 5300], ['2026-12-03', 5518], ['2026-12-04', 5241]];
  const sh = CC.shifts(S, kospi);
  assert.equal(sh.multi[0].name, '코스피');
  assert.equal(sh.multi[0].react.d1, -5);
  assert.equal(sh.single[0].name, '조선');
});

test('스냅샷: 흐름 변화와 시장 반응, 태도 집계는 없음', () => {
  const S = { market: [{ name: '코스피', scope: 'market', dir: 'up', channels: ['효친클럽', '메리츠증권'], all: ['반등'], text: '반등', score: 9 }], sectors: [], stocks: [], us: [], pending: false };
  const kospi = [['2026-11-27', 5000], ['2026-11-28', 5100], ['2026-12-01', 5200], ['2026-12-02', 5300], ['2026-12-03', 5518], ['2026-12-04', 5241]];
  const T = CC.snapshot(CC.build({ today: '2026-12-05', videos: [], shiftView: S, kospi, weekly: null }));
  assert.ok(T.shiftLine);
  assert.equal(T.toneFlow30d, undefined);
  assert.deepEqual(T.shiftsMulti[0].channels, ['효친', '메리츠']);
  assert.equal(T.shiftsMulti[0].market, '코스피 12/4 -5%, 5일 4.8%');
});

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

test('최근 2일: 2일 전 날짜까지. 자정이 지나도, 정리가 멈춘 날도, 자료가 없어도 맞다', () => {
  const v = t => ({ uploaded_at: new Date(Date.parse(t + '+09:00')).toISOString() });
  const L = [v('2026-12-26T07:00:00'), v('2026-12-25T09:00:00'), v('2026-12-24T00:00:00'), v('2026-12-23T23:59:00'), { uploaded_at: null }];
  assert.equal(CC.recent(L, '2026-12-26').length, 3);  // 12/24 0시까지, 12/23과 날짜 없는 줄은 밖
  assert.equal(CC.recent(L, '2026-12-27').length, 2);  // 자정이 지나도 어제 아침에 정리한 12/25 9시 영상은 남는다
  assert.equal(CC.recent(L, '2026-12-29').length, 0);  // 정리가 멈춰 새것이 없으면 빈칸(화면은 마지막 영상을 적는다)
  assert.deepEqual(CC.recent(undefined, '2026-12-26'), []);
});
