// 새 화면(v2/app.html)의 계산(load-core), 받기(load), 그리기(app) 시험. 자료는 모두 지어낸 것
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const L = require('../v2/load-core.js');
const App = require('../v2/app.js');
const read = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

// n일 전의 날짜 'YYYY-MM-DD' (2027-01-02 기준)
const day = n => new Date(Date.UTC(2027, 0, 2) - n * 86400e3).toISOString().slice(0, 10);
const months = n => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2027, i - n, 1)).toISOString().slice(0, 10));
const obs = (k, values, rev = 1) => months(values.length).map((period, i) => ({ k, period, rev, v: values[i], unit: '2020=100', src: '지어냄' }));

test('계열: 빈 값은 빼고, 전년비는 같은 달과 견준다', () => {
  assert.deepEqual(L.pick({ dates: ['2026-01-01', '2026-02-01'], series: { A: [null, 3] } }, 'A'), [['20260201', 3]]);
  assert.deepEqual(L.yoy([['20250101', 100], ['20260101', 110], ['20260201', 120]]), [['20260101', 10]]);
});

test('v2_obs: 같은 기간은 판이 가장 큰 것을 쓴다', () => {
  const rows = [...obs('x', [1, 2]), { ...obs('x', [1, 2])[1], rev: 2, v: 9 }, ...obs('y', [7])];
  assert.deepEqual(L.obsSeries(rows, 'x').map(r => r[1]), [1, 9]);
});

test('반도체 수출 가격·물량은 전년비, 섹터 실물은 석 달 평균과 1년 전 차이', () => {
  const flat = [...Array(12).fill(100), ...Array(3).fill(150)];
  const D = L.build({ obs: [...obs('kr.expx.semi', flat), ...obs('kr.exvol.semi', flat)] });
  assert.equal(D.series.exPrice.at(-1)[1], 50);
  assert.equal(D.series.exVol.at(-1)[1], 50);
  assert.equal(D.series['rx반도체'].at(-1)[1], 150);
  assert.deepEqual(D.T.real['AI HW'].names, ['반도체 +50%', '기판 못 받음', '반도체장비 못 받음']);
  assert.equal(D.T.real['AI HW'].m, '12월');
  assert.deepEqual(D.series['rx전선'], []);
});

test('석 달 평균은 빠진 달을 건너뛰어 만들지 않는다', () => {
  const rows = obs('kr.exvol.semi', [100, 100, 100, 100, 100]).filter((_, i) => i !== 2);
  assert.deepEqual(L.build({ obs: rows }).series['rx반도체'], []);
});

test('아무것도 못 받아도 만들어지고 지난 값으로 메우지 않는다', () => {
  const D = L.build({});
  assert.deepEqual(D.series.y10, []);
  assert.deepEqual(D.kospi, []);
  assert.equal(D.chAt, null);
  assert.ok(D.T.charts.find(c => c.t === '미국 금리').names.every(n => n.includes('못 받음')));
});

test('수급 20일 합은 하루라도 비면 비운다. 세 주체는 따로 둔다', () => {
  const dates = Array.from({ length: 30 }, (_, i) => day(40 - i));
  const kospiVal = { dates, close: dates.map(() => 3000) };
  const invest = dates.map(d => ({ d, rev: 1, kospi: [1, 2, 3] })).filter((_, i) => i !== 29);
  const { kospi, kospiW } = L.build({ kospiVal, invest });
  assert.deepEqual(kospi.at(-2).slice(4, 7), [1, 2, 3]);
  assert.deepEqual(kospi.at(-1).slice(4, 7), [null, null, null]);
  assert.deepEqual(kospiW.at(-1).slice(4, 7), [null, null, null]);
  assert.deepEqual(kospiW.at(-2).slice(4, 7), [20, 40, 60]);
});

test('채널의 마지막 정리 시각은 yt_runs에서 읽는다(v2_runs가 아니다)', () => {
  const D = L.build({
    runs: [{ id: 'r', at: '2027-01-02T00:00:00Z' }],
    ytRuns: [{ run_at: '2027-01-02T00:00:00Z' }],
    videos: [{ kind: 'video', channel: '메리츠증권', title: '지어낸 글', uploaded_at: '2027-01-01T20:00:00Z', summary: '지어낸 요지' }],
  });
  assert.equal(D.chAt, '2027-01-02T00:00:00Z');
  assert.equal(D.T.rest.length, 1);
});

const blank = (extra = {}) => ({ ...L.build({}), today: '2027-01-02', fail: [], picks: [], memo: { ok: false }, notes: [{ ok: false }, { ok: false }], votes: [], ...extra });

test('전략 글이 비어도 다섯 쪽이 그려진다', () => {
  App.draw(blank());
  for (let i = 0; i < 5; i++) assert.doesNotMatch(App.pageHTML(i), /undefined|NaN|\[object/);
  assert.match(App.pageHTML(0), /아직 없음/);
  assert.equal(App.state().mode, 'sat'); // 2027-01-02는 토요일
  for (const body of [App.rebutBody(), App.checkBody(), App.backupBody()]) assert.equal(typeof body, 'string');
});

test('토요일은 지난주와 다음 주 네 칸뿐이고 같은 예측을 두 번 보이지 않는다', () => {
  const T = { ...L.build({}).T, date: '2027-01-02', locked: [['지어낸 예측', '26%', '까닭', '3월 3일']], past: [{ t: '지어낸 예측', for_date: '2027-01-02', p: 26, base: 16, due: '2027-03-03', hit: null, why: '' }, { t: '지난주 예측', for_date: '2026-12-26', p: 60, base: 50, due: '2027-01-29', hit: null, why: '' }],
    sched: [{ d: '2027-01-05', when: '', t: '다음 주 일정', good: '', bad: '', exp: '', why: '' }, { d: '2027-01-28', when: '', t: '먼 일정', good: '', bad: '', exp: '', why: '' }], questions: ['외국인이 돌아왔나'] };
  globalThis.V2Review = createRequire(import.meta.url)('../v2/review.js');
  {
    App.setMode(null); App.draw(blank({ T })); const x = App.pageHTML(0);
    assert.deepEqual([...x.matchAll(/<section[^>]* id="(\w+)"/g)].map(m => m[1]), ['overview', 'score', 'comparison', 'nextweek']);
    assert.equal(x.split('<th>지어낸 예측').length + x.split('<th scope="row">지어낸 예측').length - 2, 1); assert.match(x, /지난주 예측/); assert.match(x, /다음 주 일정/); assert.doesNotMatch(x, /먼 일정/); assert.match(x, /외국인이 돌아왔나\?/);
  }
});

test('일요일은 평일처럼 열리고, 토요일을 누르면 지난 토요일 글이 열렸다가 평일을 누르면 돌아온다', async () => {
  const days = ['2027-01-03', '2027-01-02', '2026-12-31'], t = d => ({ ...L.build({}).T, days, date: d, dayDate: d }), D = blank({ today: '2027-01-03', T: t('2027-01-03') }), asked = [];
  App.setMode(null); App.draw(D, { reopen: async (d, at) => { asked.push(at); d.T = t(at || days[0]); return d; } }); assert.equal(App.state().mode, 'day'); assert.match(App.pageHTML(0), /id="schedule"/);
  await App.goMode('sat'); assert.equal(App.state().mode, 'sat'); await App.goMode('day'); assert.equal(App.state().mode, 'day'); assert.deepEqual(asked, ['2027-01-02', null]);
  App.setMode(null); App.draw(blank());
});

test('메모를 못 불러왔으면 칸을 잠그고 저장하지 않는다. 다시 불러오면 이어진다', async () => {
  const saved = [];
  App.draw(blank(), { saveMemo: async v => { saved.push(v); return new Date().toISOString(); } });
  App.setMode('day');
  assert.match(App.pageHTML(0), /<textarea[^>]*id="memo"[^>]*disabled/);
  App.memoInput('덮으면 안 되는 글');
  await App.saveMemo();
  assert.deepEqual(saved, []);
  App.draw(blank({ memo: { ok: true, v: '지어낸 메모', at: null } }));
  assert.match(App.pageHTML(0), /지어낸 메모<\/textarea>/);
  App.memoInput('고친 메모');
  await App.saveMemo();
  assert.deepEqual(saved, ['고친 메모']);
});

test('내 답은 덧붙이기만 하고 마지막 것이 답이다', async () => {
  const sent = [];
  const T = { date: '2027-01-02', satConclusion: ['지어낸 결론', ''] };
  App.draw(blank({ T: { ...L.build({}).T, ...T }, votes: [{ id: 1, for_date: '2027-01-02', v: 'yes' }] }),
    { vote: async (d, v) => { sent.push([d, v]); return { id: sent.length + 1, for_date: d, v }; } });
  App.setMode('sat');
  assert.match(App.pageHTML(0), /data-value="yes" aria-pressed="true"/);
  await App.vote('no');
  assert.deepEqual(sent, [['2027-01-02', 'no']]);
  assert.equal(App.state().votes.rows.length, 2);
  assert.match(App.pageHTML(0), /data-value="no" aria-pressed="true"/);
});

test('메모와 노트는 전략 글 만들기와 서버 함수에 넘기지 않는다', async () => {
  const sent = [];
  const query = table => {
    let one = false;
    const q = new Proxy({}, {
      get(_, name) {
        if (name === 'then') {
          const data = table === 'study_notes' ? { content: '새면안되는글', updated_at: null } : [];
          return (ok, no) => Promise.resolve({ data: one ? data : Array.isArray(data) ? data : [], error: null }).then(ok, no);
        }
        return () => { if (name === 'maybeSingle') one = true; return q; };
      },
    });
    return q;
  };
  const db = { from: query, functions: { invoke: async (n, o) => { sent.push([n, o]); return { data: { dates: [], series: {} }, error: null }; } } };
  const c = { console: { warn() {} }, setTimeout, clearTimeout, fetch: async () => ({ ok: false, status: 404 }), LoadCore: L, StrategyCore: { toT: async a => { sent.push(['toT', a]); return {}; } } };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(read('../v2/load.js'), c);
  const D = await c.V2Load.load(db);
  assert.equal(D.memo.v, '새면안되는글');
  assert.ok(sent.some(x => x[0] === 'toT'));
  assert.doesNotMatch(JSON.stringify(sent), /새면안되는글/);
});

test('바깥 자료가 늦어도 첫 화면은 그려지고, 그사이 고친 것은 다음 그림이 덮지 않는다', async () => {
  const query = () => { let one = false; const q = new Proxy({}, { get(_, n) { if (n === 'then') return (ok, no) => Promise.resolve({ data: one ? null : [], error: null }).then(ok, no); return () => { if (n === 'maybeSingle') one = true; return q; }; } }); return q; };
  let open; const gate = new Promise(r => { open = r; }), db = { from: query, functions: { invoke: async () => { await gate; return { data: null, error: { message: '막힘' } }; } } };
  const c = { console: { warn() {} }, setTimeout, clearTimeout, fetch: async () => ({ ok: false, status: 404 }), LoadCore: L, GC: { loadData: async () => null, loadFollow: async () => ({ stocks: [] }) } }; c.window = c; vm.createContext(c); vm.runInContext(read('../v2/load.js'), c);
  const steps = [], mine = { stocks: [{ c: '고친 것' }] }, all = c.V2Load.load(db, D => { steps.push([...D.wait]); if (!D.wait.includes('rest')) { D.DB.follow = mine; setTimeout(open, 0); } });
  const D = await all; assert.deepEqual(steps, [['rest', 'outside'], ['outside']]); assert.deepEqual([...D.wait], []); assert.equal(D.DB.follow, mine); assert.ok(D.fail.includes('원/달러(ECOS)'));
  App.draw(blank({ wait: ['rest', 'outside'] })); App.setMode('day'); assert.match(App.pageHTML(0), /지난 기록은 불러오는 중/); assert.match(App.pageHTML(3), /불러오는 중/); assert.match(App.pageHTML(0), /id="secbox"><div class="empty">불러오는 중/); assert.doesNotMatch(App.pageHTML(0), /failline/); App.draw(blank());
});

test('페이지를 옮기면 주소가 바뀐다. 브라우저의 이름(history 따위)을 가리는 선언이 없다', () => {
  const src = read('../v2/app.js'), top = new Set([...src.matchAll(/^(?:const|let|var|(?:async )?function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
  for (const n of ['history', 'location', 'document', 'caches', 'fetch', 'performance', 'navigator', 'scrollTo', 'scrollY', 'confirm', 'alert', 'prompt']) assert.ok(!top.has(n), n);
});

test('오늘 글이 없으면 때에 맞게 알린다', () => {
  const at = (clock, days, runs = [], o = {}) => { App.draw(blank({ today: '2027-01-04', clock, T: { ...L.build({}).T, days, date: days[0], dayDate: days[0], ...o }, raw: { runs: runs.map(step => ({ for_date: '2027-01-04', step, ok: true, at: step })) } })); App.setPage(0); return App.notice(); }, old = ['2027-01-03', '2027-01-02'];
  assert.match(at('07:50', old), /8시 20분에 쓰기 시작/); assert.match(at('08:40', old), /쓰는 중/); assert.match(at('09:30', old), /notice dn.*오늘 글이 없다.*예약이 돌지 않았다.*1\. 3\. \(일\)에 쓴 글/); assert.match(at('09:30', old, ['read']), /자료는 읽었는데/); assert.match(at('09:30', old, ['read', 'draft']), /1차 글까지/);
  assert.match(App.pageHTML(0), /1\. 3\. \(일\)의 결론/); assert.equal(at('09:30', ['2027-01-04']), ''); assert.match(at('09:30', ['2027-01-04'], [], { late: true }), /장이 열린 뒤/); assert.equal(at('09:30', ['2027-01-04', '2027-01-02'], [], { date: '2027-01-02' }), '');
  App.draw(blank());
});

test('다른 기기에서 먼저 고친 메모를 덮지 않고, 고른 대로 저장한다', async () => {
  const row = { id: 'op_memo', content: '처음', updated_at: 't1' }, c = { console, setTimeout, clearTimeout, LoadCore: L }; c.window = c; vm.createContext(c); vm.runInContext(read('../v2/load.js'), c); let n = 1;
  const db = { from: () => { const w = {}; let set = null; const q = { update: x => (set = x, q), select: () => q, eq: (k, v) => (w[k] = v, q), is: (k, v) => (w[k] = v, q), maybeSingle: () => q, insert: async () => ({ error: { code: '23505' } }), then: (ok, no) => { const hit = Object.entries(w).every(([k, v]) => row[k] === v); let data; if (set) { if (hit) Object.assign(row, set, { updated_at: `t${++n}` }); data = hit ? [{ updated_at: row.updated_at }] : []; } else data = { ...row }; return Promise.resolve({ data, error: null }).then(ok, no); } }; return q; } };
  const save = (v, was, at) => c.V2Load.saveText(db, 'op_memo', v, was, at), start = () => { const s = App.state().memo; Object.assign(s, { state: 'loading', clash: null }); App.draw(blank({ memo: { ok: true, v: row.content, at: row.updated_at } }), { saveMemo: save }); return s; };
  let m = start(); App.memoInput('내가 고침'); await App.saveMemo(); assert.equal(row.content, '내가 고침');
  for (const [how, want] of [['both', '저쪽 글\n\n이쪽 글'], ['mine', '이쪽 글'], ['theirs', '저쪽 글']]) { m = start(); App.memoInput('이쪽 글'); Object.assign(row, { content: '저쪽 글', updated_at: `t${++n}` }); await App.saveMemo(); assert.equal(row.content, '저쪽 글'); App.setMode('day'); assert.match(App.pageHTML(0), /먼저 고쳤습니다/); App.memoInput('이쪽 글'); await App.saveMemo(); assert.equal(row.content, '저쪽 글'); await App.settleClash(-1, how); assert.equal(row.content, want, how); assert.equal(App.dirty(), false); row.content = '다음'; }
  m = start(); const same = row.content; row.updated_at = `t${++n}`; App.memoInput('시각만 달라짐'); await App.saveMemo(); assert.equal(row.content, '시각만 달라짐'); assert.notEqual(same, row.content);
  App.draw(blank({ memo: { ok: true, v: '더 새 글', at: '2099-01-01T00:00:00Z' } })); m.at = '2027-01-01T00:00:00Z'; App.draw(blank({ memo: { ok: true, v: '더 새 글', at: '2099-01-01T00:00:00Z' } })); assert.equal(m.v, '더 새 글'); clearTimeout(0); App.draw(blank());
});

test('app.html이 적은 차례대로 읽으면 전략 글과 계산 파일이 선다', () => {
  const srcs = [...read('../v2/app.html').matchAll(/<script src="(?!https)([^"?]+)/g)].map(m => m[1]);
  const c = { console };
  c.window = c;
  vm.createContext(c);
  for (const s of srcs.filter(s => /core\.js$/.test(s))) vm.runInContext(read(new URL(s, new URL('../v2/', import.meta.url))), c, { filename: s });
  assert.equal(typeof c.StrategyCore?.toT, 'function');
  assert.equal(typeof c.LoadCore?.build, 'function');
  function read(u) { return fs.readFileSync(typeof u === 'string' ? new URL(u, import.meta.url) : u, 'utf8'); }
});

test('예약이 부르는 window.V2는 새 화면에 있고, 처음 만든 주소는 새 화면으로 이어진다', () => {
  const app = read('../v2/app.html'), old = read('../v2/index.html');
  assert.match(app, /window\.V2 = async b =>/); assert.match(app, /functions\.invoke\('v2-call'/); assert.match(app, /로그인이 필요합니다/); assert.match(old, /app\.html/);
});
