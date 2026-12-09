import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CC = require('../ch-core.js');

// 한국 시각 → UTC ISO
const at = (d, h) => new Date(Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00+09:00`)).toISOString();
const v = (channel, d, h, mood, stocks = [], title = 't') => ({ channel, uploaded_at: at(d, h), mood, stocks, title });

test('하루 태도: 그날 가장 늦은 말, 의견 없음은 안 셈, 목록 밖 채널은 뺌', () => {
  const vids = [v('체슬리TV', '2026-12-04', 9, '낙관'), v('체슬리TV', '2026-12-04', 18, '조심스러운 낙관'), v('체슬리TV', '2026-12-04', 21, '의견 없음'),
    v('효친클럽', '2026-12-03', 23, '중립'), v('딴채널', '2026-12-04', 9, '경계')];
  const G = CC.toneDays(vids, '2026-12-05', 30);
  assert.equal(G.days.length, 30);
  assert.equal(G.days.at(-1), '2026-12-05');
  assert.equal(G.grid['체슬리TV']['2026-12-04'].tone, '조심스러운 낙관');
  assert.equal(G.grid['효친클럽']['2026-12-03'].tone, '중립');  // 밤 11시(한국)는 그날
  assert.equal(G.first, '2026-12-03');
  assert.ok(!('딴채널' in G.grid));
});

test('태도 낱말: "신중: 주제" 모양도 읽는다', () => {
  assert.equal(CC.toneOf('신중: 현금 확보'), '신중');
  assert.equal(CC.toneOf('조심스러운 낙관'), '조심스러운 낙관');
  assert.equal(CC.toneOf('새 영상 없음'), null);
});

test('쪽 세기와 바뀐 곳: 최근 7일 태도만, 효친클럽 따로', () => {
  const vids = [
    v('체슬리TV', '2026-12-03', 18, '낙관'), v('체슬리TV', '2026-12-04', 18, '조심스러운 낙관'),
    v('한국경제TV', '2026-12-04', 18, '낙관'), v('효친클럽', '2026-12-05', 11, '신중'),
    v('메리츠증권', '2026-11-20', 18, '경계'), v('삼프로TV', '2026-12-04', 18, '경계'),  // 7일 밖, 뺀 채널
  ];
  const M = CC.build({ today: '2026-12-05', videos: vids, shiftView: null, kospi: null, weekly: null });
  assert.deepEqual(M.cnt, { up: 2, mid: 0, dn: 1 });
  assert.equal(M.hyo.tone, '신중');
  assert.deepEqual(M.moved.map(m => [m.c, m.from, m.to]), [['체슬리TV', '낙관', '조심스러운 낙관']]);
  assert.deepEqual(M.careful, ['효친클럽']);
  assert.match(M.head, /낙관 쪽 2곳.*효친클럽은 신중/);
  assert.equal(M.chip[0], '낙관 쪽 2곳');
});

test('어디서 갈리나: 채널끼리 긍정과 부정이 갈린 것만, 한 채널 안에서만 갈리면 뺌', () => {
  const s = (name, stance, shift) => ({ name, stance, shift, scope: 'sector' });
  const vids = [
    v('효친클럽', '2026-12-04', 18, '중립', [s('반도체', '부정', '메모리 가격 하락'), s('전력기기', '긍정', '수주'), s('전력기기', '부정', '추격 금지')]),
    v('메리츠증권', '2026-12-03', 18, '낙관', [s('반도체', '긍정', '이익 상향 99%')]),
    v('한국경제TV', '2026-12-03', 18, '낙관', [s('반도체(국내)', '긍정', 'HBM')]),
  ];
  const sp = CC.splits(vids, '2026-12-05', null, null);
  assert.deepEqual(sp.map(x => x.name), ['반도체']);
  assert.equal(sp[0].n, 3);  // 괄호 뺀 같은 이름으로 묶음
  assert.deepEqual(sp[0].neg.map(x => x.ch), ['효친클럽']);
});

test('흐름 변화: 여러 곳이 말한 것과 한 곳만, 코스피는 일별 반응', () => {
  const S = { market: [{ name: '코스피', scope: 'market', dir: 'up', channels: ['효친클럽', '체슬리TV'], all: ['반등'], text: '반등', score: 9 }],
    sectors: [{ name: '조선', scope: 'sector', dir: 'down', channels: ['깨비증권 마블TV'], all: ['발주 감소'], text: '발주 감소', score: 3 }], stocks: [], us: [], pending: false };
  const kospi = [['2026-11-27', 5000], ['2026-11-28', 5100], ['2026-12-01', 5200], ['2026-12-02', 5300], ['2026-12-03', 5518], ['2026-12-04', 5241]];
  const sh = CC.shifts(S, kospi);
  assert.equal(sh.multi[0].name, '코스피');
  assert.equal(sh.multi[0].react.d1, -5);
  assert.equal(sh.single[0].name, '조선');
});

test('스냅샷: 화면 1층과 2층 글, 30일 태도 흐름, 흐름 변화의 시장 반응', () => {
  const vids = [v('체슬리TV', '2026-12-03', 18, '낙관'), v('체슬리TV', '2026-12-04', 18, '조심스러운 낙관'), v('효친클럽', '2026-12-05', 11, '신중')];
  const S = { market: [{ name: '코스피', scope: 'market', dir: 'up', channels: ['효친클럽', '체슬리TV'], all: ['반등'], text: '반등', score: 9 }], sectors: [], stocks: [], us: [], pending: false };
  const kospi = [['2026-11-27', 5000], ['2026-11-28', 5100], ['2026-12-01', 5200], ['2026-12-02', 5300], ['2026-12-03', 5518], ['2026-12-04', 5241]];
  const T = CC.snapshot(CC.build({ today: '2026-12-05', videos: vids, shiftView: S, kospi, weekly: null }));
  assert.match(T.head, /효친클럽은 신중/);
  assert.ok(T.sideLine && T.shiftLine);
  assert.deepEqual(T.toneFlow30d['체슬리TV'], ['12/3 낙관', '12/4 조심스러운 낙관']);
  assert.deepEqual(T.shiftsMulti[0].channels, ['효친', '체슬리']);
  assert.equal(T.shiftsMulti[0].market, '코스피 12/4 -5%, 5일 4.8%');
});
