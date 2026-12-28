import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const SC = require('../stock-core.js');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../gc-core.js', import.meta.url), 'utf8') + '\n;this.GC = GC;', ctx);
const GC = ctx.GC;

// 주봉 40주: 30주 동안 100에서 천천히 내리다가 마지막 10주 오른다. 마지막 주 거래량 3배
const dates = Array.from({ length: 40 }, (_, i) => { const d = new Date(Date.UTC(2026, 1, 27 + 7 * i)); return d.toISOString().slice(0, 10).replace(/-/g, ''); });
const down = i => 100 - i * 0.5;
function kr(c, n, p, r) { return { c, n, m: 'Q', cap: 5000, p, r: r || p.map(() => 1) }; }
const pFlat = dates.map((_, i) => 100 + i * 0.3);  // 꾸준히 오름: 5주선이 늘 20주선 위, 주가도 20주선 위(약 +2.7%)
const pTurn = dates.map((_, i) => (i < 30 ? down(i) : down(30) + (i - 29) * 3));
const weekly = { dates, partialWeek: false, stocks: [kr('000001', '조용', pFlat), kr('000002', '돌다', pTurn)] };
weekly.byCode = new Map(weekly.stocks.map(s => [s.c, s]));

test('월요일과 날짜 모양', () => {
  assert.equal(SC.monday('20261204'), '20261130');
  assert.equal(SC.monday('2026-11-30'), '20261130');
  assert.equal(SC.monday('20261206'), '20261130');
  assert.equal(SC.md('20261204'), '12/4');
});

test('관심종목 신호: 큰 등락, 리포트, 소식이 있으면 펼치고 조용한 종목은 접는다', () => {
  const p = pFlat.slice(); p[39] = p[38] * 1.2;  // 마지막 주 +20%
  const w = { ...weekly, stocks: [kr('000001', '조용', pFlat.map(x => x + 50)), kr('000003', '급등', p)] };
  w.byCode = new Map(w.stocks.map(s => [s.c, s]));
  const M = SC.build(GC, {
    weekly: w, extra: {},
    follow: { sectors: ['AI'], stocks: [{ mk: 'KR', c: '000001', n: '조용', s: 'AI' }, { mk: 'KR', c: '000003', n: '급등', s: 'AI' }] },
    weeks: [], reports: [],
  });
  assert.deepEqual(M.sig.map(r => r.n), ['급등']);
  assert.ok(M.sig[0].sig.includes('큰 등락'));
  assert.equal(M.quiet[0].n, '조용');
  assert.equal(M.head, '관심섹터 기록 전');
});

test('주가가 20주선 아래 5% 안이면 신호(위에서는 아님), 리포트와 소식도 신호', () => {
  const p = pFlat.slice(); p[39] = 106.5;  // 20주선(약 108.7) 아래 약 2%, 5주선은 아직 위
  const w = { ...weekly, stocks: [kr('000001', '조용', p), kr('000004', '위', pFlat)] };
  w.byCode = new Map(w.stocks.map(s => [s.c, s]));
  const M0 = SC.build(GC, { weekly: w, extra: {}, follow: { stocks: [{ mk: 'KR', c: '000004', n: '위' }] }, weeks: [], reports: [] });
  assert.ok(!M0.stocks[0].hasSig);
  const M = SC.build(GC, {
    weekly: w, extra: {},
    follow: { sectors: [], stocks: [{ mk: 'KR', c: '000001', n: '조용' }] },
    weeks: [{ for_date: '2026-11-30', sectors: [], stock_news: [{ name: '조용', news: '12/3 계약 발표' }] }],
    reports: [{ kind: 'company', code: '000001', d: dates[39], broker: '신한투자증권', title: 't' }],
  });
  const r = M.stocks[0];
  assert.ok(r.sig.includes('20주선 바로 아래'));
  assert.ok(r.sig.includes('소식'));
  assert.equal(r.news, '12/3 계약 발표');
});

test('미국 종목은 stock_extra 주봉으로 같은 판정, 없으면 자료 없음', () => {
  const M = SC.build(GC, {
    weekly, extra: { 'US:AAA': { name: 'A', dates, p: pTurn, r: pTurn.map((_, i) => (i === 39 ? 3 : 1)), partial: true } },
    follow: { sectors: [], stocks: [{ mk: 'US', c: 'AAA', n: '에이' }, { mk: 'US', c: 'ZZZ', n: '없음' }] },
    weeks: [], reports: [],
  });
  const a = M.stocks.find(r => r.c === 'AAA'), z = M.stocks.find(r => r.c === 'ZZZ');
  assert.ok(a.above);
  assert.equal(a.partial, true);
  assert.equal(z.missing, true);
  assert.equal(SC.stateText(z), '주가 자료 없음');
});

test('섹터: 달라진 곳이 앞, 판정 줄은 방향마다 묶고, 8주 기록은 오른쪽이 최근', () => {
  const weeks = [
    { for_date: '2026-11-30', sectors: [{ name: '전력', dir: '강화', one: '송전망 법' }, { name: 'AI', dir: '갈림', one: '메모리 좋고 돈줄 걱정' }, { name: '로봇', dir: '그대로', one: '새 근거 없음' }],
      candidates: [{ kind: '섹터', name: 'K뷰티' }, { kind: '종목', name: 'B' }, { kind: '종목', name: 'C' }, { kind: '종목', name: 'D' }] },
    { for_date: '2026-11-16', sectors: [{ name: '전력', dir: '약화', one: '' }] },
  ];
  const M = SC.build(GC, { weekly, extra: {}, follow: { sectors: ['로봇', 'AI', '전력'], stocks: [] }, weeks, reports: [] });
  assert.deepEqual(M.sectors.map(s => s.name), ['전력', 'AI', '로봇']);
  assert.equal(M.head, '이번 주 달라진 섹터 2곳');
  assert.deepEqual(M.groups.map(g => g.word), ['강해짐', '갈림']);
  assert.equal(M.cands.length, 3);  // 많아야 3개
  const h = M.sectors[0].hist;
  assert.equal(h.length, 8);
  assert.equal(h[7].d, '20261130'); assert.equal(h[7].dir, '강화');
  assert.equal(h[6].dir, null);     // 11/23 기록 없음
  assert.equal(h[5].dir, '약화');   // 11/16
  assert.deepEqual(M.chip, ['전력 강화', 'up']);
});

test('골든크로스 새 돌파: 거래량 동반만, 내 섹터 표시', () => {
  const r = pTurn.map((_, i) => (i >= 30 ? 3 : 1));
  const w = { ...weekly, stocks: [kr('000002', '돌다', pTurn, r)] };
  w.byCode = new Map(w.stocks.map(s => [s.c, s]));
  // 마지막 주에 막 돌파하도록 맞춘 자료가 아니면 비어 있을 수 있어, 돌파 주를 직접 찾는다
  const a = GC.analyze(w.stocks[0]), e = a.events.at(-1);
  const M = SC.build(GC, { weekly: w, extra: {}, follow: { sectors: ['AI'], stocks: [], reps: { AI: [['KR', '000002', '돌다']] } }, weeks: [], reports: [] });
  if (e && e.up && e.i === a.last) { assert.equal(M.fresh.length, 1); assert.equal(M.fresh[0].s, 'AI'); }
  else assert.equal(M.fresh.length, 0);
});

test('산업 리포트: 인뎁스만, 투자의견이 뺀 nid는 빼고, 이번 주와 지난주로', () => {
  const reports = [
    { kind: 'industry', nid: '1', d: '2026-12-03', indepth: true, title: '깊은 것' },
    { kind: 'industry', nid: '2', d: '2026-12-02', indepth: false, title: 'Weekly' },
    { kind: 'industry', nid: '3', d: '2026-12-01', indepth: true, title: '이슈 노트' },
    { kind: 'industry', nid: '4', d: '2026-11-25', indepth: true, title: '지난주' },
    { kind: 'company', nid: '9', d: '2026-12-04', code: '000001', title: 'c' },
  ];
  const M = SC.build(GC, { weekly, extra: {}, follow: {}, weeks: [{ for_date: '2026-11-30', sectors: [], ind_skip: ['3'], picks: [{ nid: '9', name: 'x' }] }], reports });
  assert.deepEqual(M.indThis.map(r => r.nid), ['1']);
  assert.deepEqual(M.indPrev.map(r => r.nid), ['4']);
  assert.equal(M.picks[0].rep.title, 'c');
  assert.equal(M.compWeek, 1);
});

test('좋은 종목 리포트: 이번 주 매일 고른 것이 앞, 주간 기록이 뒤, 같은 nid는 한 번, 지난주 매일 것은 뺌', () => {
  const daily = [
    { kind: 'daily', for_date: '2026-12-08', body: { reps: [{ nid: '20', name: '오늘' }, { nid: '9', name: '겹침' }] } },
    { kind: 'daily', for_date: '2026-12-07', body: { reps: [{ nid: '21', name: '어제' }] } },
    { kind: 'daily', for_date: '2026-12-05', body: { reps: [{ nid: '22', name: '지난주' }] } },
    { kind: 'daily', for_date: '2026-12-06', body: {} },
  ];
  const M = SC.build(GC, { weekly, extra: {}, follow: {}, weeks: [{ for_date: '2026-12-07', sectors: [], picks: [{ nid: '9', name: '주간' }] }], reports: [], daily });
  assert.deepEqual(M.picks.map(p => p.name), ['오늘', '겹침', '어제']);
});

test('스냅샷: 종목마다 상태와 신호, 섹터 방향', () => {
  const M = SC.build(GC, { weekly, extra: {}, follow: { sectors: ['AI'], stocks: [{ mk: 'KR', c: '000002', n: '돌다', s: 'AI' }] },
    weeks: [{ for_date: '2026-11-30', sectors: [{ name: 'AI', dir: '갈림', one: 'x' }] }], reports: [] });
  const S = SC.snapshot(M);
  assert.equal(S.sectors[0].dir, '갈림');
  assert.equal(S.stocks[0].name, '돌다');
  assert.match(S.stocks[0].state, /^(위|아래) /);
  assert.equal(S.sectorWeek, '20261130');
  // 화면 1층 판정 줄과 2층 섹터 상세, 3층 목록도 같이(12/6 대조)
  assert.equal(S.head, M.head);
  assert.deepEqual(S.lines, ['갈림: AI']);
  assert.deepEqual(S.sectors[0].log8w, ['11/30 갈림: x']);
  assert.ok(Array.isArray(S.freshAll) && Array.isArray(S.reportPicks) && Array.isArray(S.industryThisWeek));
});

test('공부 리포트: 올해가 든 단계를 고르고, 강연자 종목에 내 관심종목과 섹터 대표 표시, 스냅샷은 판정 기준이 아니라고 밝힘', () => {
  const lens = { items: [{ title: 'T', one: '한 줄', made: '2025-10-22', added: '2026-12-13',
    stages: [{ from: 2026, to: 2027, k: '용광로', what: 'w1', key: 'k1' }, { from: 2028, to: 2029, k: '속도전', what: 'w2', key: 'k2' }],
    picks: [{ mk: 'KR', c: '000001', n: '조용', g: '코어', why: 'a' }, { mk: 'US', c: 'NVDA', n: '엔비디아', g: '코어', why: 'b' }, { mk: 'US', c: 'EQIX', n: '에퀴닉스', g: '코어', why: 'c' }],
    sectors: [{ s: 'AI', role: '코어', why: 'x' }, { s: '우주', role: '없음', why: 'y' }] }] };
  const follow = { sectors: ['AI'], stocks: [{ mk: 'KR', c: '000001', n: '조용', s: 'AI' }], reps: { AI: [['US', 'NVDA', '엔비디아']] } };
  const M = SC.build(GC, { weekly, extra: {}, follow, weeks: [], reports: [], lens, today: '2026-12-13' });
  const it = M.lens[0];
  assert.equal(it.stageNow.k, '용광로');
  assert.deepEqual(it.picks.map(p => [p.n, p.mine, p.rep]), [['조용', true, false], ['엔비디아', false, true], ['에퀴닉스', false, false]]);
  assert.deepEqual(it.sectors.map(s => s.my), [true, false]);
  assert.equal(SC.build(GC, { weekly, extra: {}, follow, weeks: [], reports: [], lens, today: '2028-03-01' }).lens[0].stageNow.k, '속도전');
  const S = SC.snapshot(M).lens;
  assert.match(S.note, /판정 기준이 아니라/);
  assert.doesNotMatch(S.note, /분류하고/);
  assert.equal(S.items[0].stageNow, '2026~2027 용광로: w1. k1');
  assert.deepEqual(S.items[0].stagesNext, ['2028~2029 속도전: k2']);
  assert.equal(S.items[0].picks[0], '조용(000001) 코어: a, mine');
  // 공부 리포트가 없으면 빈 목록, 스냅샷에도 없음
  const M0 = SC.build(GC, { weekly, extra: {}, follow, weeks: [], reports: [] });
  assert.deepEqual(M0.lens, []);
  assert.equal(SC.snapshot(M0).lens, undefined);
});

test('담은 이유(story): 주간 기록의 판정을 붙이고 스냅샷에 넘긴다, 없으면 빈칸', () => {
  const st = { d: '20261218', why: '피지컬 AI 말단 칩', on: ['MHS 제품 탑재'], off: ['로봇 매출 공개 없음'] };
  const M = SC.build(GC, {
    weekly, extra: {},
    follow: { sectors: ['피지컬 AI'], stocks: [{ mk: 'KR', c: '000001', n: '조용', s: '피지컬 AI', story: st }, { mk: 'KR', c: '000002', n: '돌다', s: '피지컬 AI' }] },
    weeks: [{ for_date: '2026-12-21', sectors: [], stock_news: [{ name: '조용', news: '', story: '이어짐', sw: 'NXP eIQ에 MHS 탑재' }] }], reports: [],
  });
  const r = M.stocks.find(x => x.n === '조용');
  assert.equal(r.story.now.word, '이어짐');
  assert.equal(M.stocks.find(x => x.n === '돌다').story, null);
  const S = SC.snapshot(M).stocks;
  assert.equal(S[0].story.why, '피지컬 AI 말단 칩');
  assert.equal(S[0].story.since, '12/18');
  assert.equal(S[0].story.lastWeek, '이어짐: NXP eIQ에 MHS 탑재');
  assert.equal(S[1].story, undefined);
});

test('섹터 방향: 매일 투자의견이 주간 기록보다 새로우면 그것, 예약이 읽는 요약의 dir은 주간 기록 그대로', () => {
  const o = { weekly, extra: {}, follow: { sectors: ['AI HW'], stocks: [] }, weeks: [{ for_date: '2026-12-21', sectors: [{ name: 'AI HW', dir: '갈림', one: '주간' }] }], reports: [] };
  const day = d => [{ kind: 'daily', for_date: d, body: { secs: [{ name: 'AI HW', dir: '약화', one: '수출통제법' }] } }];
  const M = SC.build(GC, { ...o, daily: day('2026-12-24') }), s = M.sectors[0];
  assert.deepEqual([s.word, s.one, s.wkDir, M.secOf, M.chip], ['약해짐', '수출통제법', '갈림', '20261224', ['AI HW 약화', 'dn']]);
  const q = SC.snapshot(M).sectors[0];
  assert.deepEqual([q.dir, q.one, q.daily], ['갈림', '주간', { d: '12/24', dir: '약화', one: '수출통제법' }]);
  const old = SC.build(GC, { ...o, daily: day('2026-12-20') });
  assert.deepEqual([old.sectors[0].word, old.sectors[0].one, old.secOf], ['갈림', '주간', '20261221']);
});

test('미국 공시: 주가를 바꿀 것만 고르고, 최근 30일 안 마지막 날 것만 한 줄로', async () => {
  const { pick, CIK, url } = await import('../supabase/functions/stock-extra/sec.js');
  const R = [['2026-12-22', '424B7', '', 'a.htm'], ['2026-12-22', '8-K', '3.02,9.01', 'b.htm'], ['2026-12-20', '4', '', 'x.xml'], ['2026-12-01', '8-K', '2.02,9.01', 'e.htm'],
    ['2026-11-13', '8-K', '3.02,5.02', 'c.htm'], ['2026-08-01', '8-K', '1.01', 'old.htm']];
  const sub = { cik: '0001824920', filings: { recent: { filingDate: R.map(r => r[0]), form: R.map(r => r[1]), items: R.map(r => r[2]), primaryDocument: R.map(r => r[3]), accessionNumber: R.map((_, i) => `0001824920-26-00000${i}`) } } };
  const list = pick(sub, '2026-12-26');
  assert.deepEqual(list.map(x => x.d + x.f), ['2026-12-22424B7', '2026-12-228-K', '2026-11-138-K']);
  assert.equal(list[1].u, 'https://www.sec.gov/Archives/edgar/data/1824920/000182492026000001/b.htm');
  assert.throws(() => pick({}, '2026-12-26'), /모양이 바뀜/);
  assert.equal(url('IONQ'), 'https://data.sec.gov/submissions/CIK0001824920.json'); assert.ok(CIK.PLTR);
  const sec = { at: '2026-12-26T00:00:00Z', list }, f = SC.filings(sec, '2026-12-26');
  assert.deepEqual(f.items.map(x => x.t), ['주식 발행', '기존 주주가 주식을 팔 수 있게 하는 서류']);
  assert.equal(f.issue, 2); assert.equal(f.week, true); assert.equal(f.stale, null);
  assert.equal(SC.filings(sec, '2026-12-30').week, false);
  assert.equal(SC.filings({ at: '2027-02-20T00:00:00Z', list }, '2027-02-20'), null);  // 30일이 지나면 안 보인다
  assert.equal(SC.filings(sec, '2027-02-20').stale, '20261226');  // 확인이 멈추면 알린다
  assert.deepEqual(SC.filings({ no: true }, '2026-12-26'), { no: true });
});

// ── 시총 1000억 아래 관심종목: weekly.json에 없어 stock_extra의 wk를 끼운다(12/28) ──
const wkOf = (n, p, d = dates, v = p.map(() => 100)) => ({ 'KR:900001': { tg: null, wk: { n, d, p, v } } });
const freshWeekly = o => { const w = { ...weekly, ...o, stocks: weekly.stocks.slice() }; w.byCode = new Map(w.stocks.map(s => [s.c, s])); return w; };
const small = { stocks: [{ mk: 'KR', c: '900001', n: '작은' }] };

test('작은 종목: 끼우면 다른 종목과 같은 주봉 신호가 나오고, 전 종목 목록에는 안 들어간다', () => {
  const w = freshWeekly(), p = pFlat.slice(); p[39] = p[38] * 1.2;
  const r = SC.build(GC, { weekly: w, extra: wkOf('작은', p), follow: small, weeks: [], reports: [] }).stocks[0];
  assert.ok(!r.missing);
  assert.ok(r.sig.includes('큰 등락'));
  assert.equal(r.week, dates[39]);
  assert.equal(w.stocks.length, 2);
});

test('작은 종목: 주 안의 날짜가 달라도 같은 주로 맞추고, 빈 주는 앞 종가로 채운다', () => {
  const w = freshWeekly(), d = dates.slice(); d[39] = String(+d[39] - 1);
  const keep = d.map((_, i) => i).filter(i => i !== 20);
  GC.join(w, wkOf('작은', keep.map(i => pFlat[i]), keep.map(i => d[i])));
  const st = w.byCode.get('900001');
  assert.equal(st.p[39], pFlat[39]);
  assert.equal(st.p[20], pFlat[19]);
});

test('작은 종목: 이번 주 봉이 아직 없으면 지난 값을 이번 주처럼 보이지 않는다', () => {
  const w = freshWeekly();
  GC.join(w, wkOf('작은', pFlat.slice(0, 39), dates.slice(0, 39)));
  assert.equal(SC.build(GC, { weekly: w, extra: {}, follow: small, weeks: [], reports: [] }).stocks[0].missing, true);
});

test('작은 종목: 진행 중인 주의 거래량은 한 주 치로 늘리고, weekly.json에 있는 종목은 덮지 않는다', () => {
  const w = freshWeekly({ partialWeek: true, weekDays: 2 }), v = pFlat.map(() => 100), was = w.byCode.get('000001');
  GC.join(w, { ...wkOf('작은', pFlat, dates, v), 'KR:000001': { wk: { n: 'x', d: dates, p: pTurn, v } } });
  assert.equal(w.byCode.get('900001').r[39], 2.5);
  assert.equal(w.byCode.get('900001').r[38], 1);
  assert.equal(w.byCode.get('900001').r[19], null);
  assert.equal(w.byCode.get('000001'), was);
});

test('네이버 주봉 읽기: 이름, 날짜, 종가, 거래량. 비어 있으면 null', async () => {
  const { parse } = await import('../supabase/functions/stock-extra/wk.js');
  assert.deepEqual(parse('<chartdata symbol="900001" name="작은" count="2"><item data="20261218|1|2|3|100|7" /><item data="20261224|1|2|3|110|0" /></chartdata>'),
    { n: '작은', d: ['20261218', '20261224'], p: [100, 110], v: [7, 0] });
  assert.equal(parse('<chartdata name="x"></chartdata>'), null);
});
