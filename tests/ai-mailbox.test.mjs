import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mailbox } from '../supabase/functions/ai-mailbox/mailbox.js';
import { alertReady, bad, expired, overLimit } from '../supabase/functions/ai-mailbox/rules.js';
import { pack, parse, quote, snapshot } from '../supabase/functions/ai-mailbox/quotes.js';

const FOLLOW = [{ mk: 'KR', c: '011070', n: 'LG이노텍', story: { why: '기판', on: ['계약'], off: ['적자'] } }, { mk: 'US', c: 'PLTR', n: '팔란티어', story: null }];
const TEN = v => Object.fromEntries([...Array(10)].map((_, i) => [i + 1, v]));
const BAR = { source: 'ㄱ', path: '10억 원', vsIndex: '+3%p', story: 'ㄴ', wrong: '1월' };
const p = (side, c = '011070', pct = 55) => ({ c, side, pct });
const verdict = (o = {}) => ({ claim: '기판은 먼 이야기다', evidence: { text: '비중 19%', src: 'https://dart.fss.or.kr/a' }, predict: { best: '없음', worst: p('아래') }, breaks: '계약 공시', official: '여러 곳 보도',
  stance: '지켜봄', lean: '아래', until: '4분기 실적', conf: '낮음', answers: TEN('긴 답'.repeat(40)), quotes_at: 'x', bar: BAR,
  stocks: [{ c: '011070', rel: '직접', why: 'ㄱ', when: 'ㄴ', risk: 'ㄷ' }], sources: [{ url: 'https://a.kr/1', used: true }], ...o });
const rebut = { points: [{ t: '근거', why: '합계만 읽었다' }, { t: '기간', why: '기간이 다르다' }], checked: '원문을 열어 맞음' };
const reply = (...n) => ({ replies: n.map(to => ({ to, how: '받아침', basis: '논리만', why: '까닭' })) });
const final = (o = {}) => ({ conclusion: '아래로 기움', answers: TEN('한 줄 답'), bar: BAR, stance: '지켜봄', lean: '아래', until: '실적', conf: '보통', evidence: { text: '이익 증가분', src: 'https://a.kr/2' }, predict: { best: '없음', worst: p('아래') },
  claims: [{ claim: '기판은 먼 이야기다', how: '지킴', why: '그대로' }], held: '전망에 들어 있다', decide: [{ what: '영업이익 1,900억', date: '1월 말' }], ...o });

// 지어낸 DB. 진짜(index.ts makeStore)와 같은 약속: 겹치면 null, 조건에 안 맞으면 false
function world({ bell = true, ringOut = () => ({ ok: true }), follow = FOLLOW } = {}) {
  const topics = [], letters = [], rings = []; let S = {};
  const w = { t: Date.parse('2026-12-28T05:00:00Z'), topics, letters, rings, get S() { return S; }, set S(v) { S = v; } };  // 한국 14시
  const at = id => topics.find(t => t.id === id), copy = x => (x ? structuredClone(x) : null);
  const store = {
    state: async () => ({ ...S }), setState: async q => { S = { ...S, ...q }; }, follow: async () => follow,
    topic: async id => copy(at(id)), topicByKey: async k => copy(topics.find(t => t.key === k)), open: async () => copy(topics.filter(t => t.status === 'open')),
    recent: async () => topics, closed: async n => topics.filter(t => t.status !== 'open').sort((a, b) => b.closed_at.localeCompare(a.closed_at)).slice(0, n),
    addTopic: async r => { const T = { id: topics.length + 1, status: 'open', ...r }; topics.push(T); return copy(T); },
    letters: async id => copy(letters.filter(l => l.topic_id === id)), letterByKey: async k => copy(letters.find(l => l.key === k)),
    addLetter: async r => (letters.some(l => l.key === r.key || (l.topic_id === r.topic_id && l.who === r.who && l.step === r.step)) ? null : (letters.push(copy(r)), r)),
    claimRing: async (id, n, t) => { const T = at(id); if (T.status !== 'open' || T[`ring${n}_at`]) return false; T[`ring${n}_at`] = t; return true; },
    closeTopic: async (id, q) => { const T = at(id); if (T.status !== 'open') return false; Object.assign(T, q); return true; },
    takeAlert: async (id, t) => { const T = at(id); if (T.alert_taken_at) return false; T.alert_taken_at = t; return true; },
    noteRing: async (id, n) => { at(id).ring_note = n; }, untaken: async () => topics.filter(t => t.status === 'done' && !t.alert_taken_at), pick: async (id, q) => { Object.assign(at(id), q); },
  };
  const run = mailbox({ store, bell, link: 'https://x.test', now: () => w.t, ring: async id => { rings.push(id); return ringOut(); },
    snapshot: async () => ({ at: 'x', miss: [], q: { 'KR:011070': quote([['2026-12-24', 100], ['2026-12-28', 110]]), 'KR:KOSPI': quote([['2026-12-24', 100], ['2026-12-28', 102]]) } }), material: async () => ({ fish: null, events: [], reports: [] }) });
  let k = 0;
  w.do = async (who, op, b = {}, want = 200) => { const r = await run(who, { op, ...b }); assert.equal(r.status, want, JSON.stringify(r.body)); return r.body; };
  w.open = (o = {}, want) => w.do('muse', 'open', { key: `open-${++k}-xxxx`, title: 'LG이노텍 반등', what: '기관이 샀다', when: '12/28', links: ['https://a.kr/1'], stocks: ['011070'], ...o }, want);
  w.send = (who, step, body, want, topic = topics.length, key = `mail-${++k}-xxxx`) => w.do(who, 'send', { topic, step, body, key }, want);
  w.run = async (o = {}) => {
    const topic = (await w.open(o.open)).topic;
    for (const [who, step, body] of [['muse', 'verdict', o.mv ?? verdict()], ['claude', 'verdict', o.cv ?? verdict()], ['claude', 'rebut', rebut], ['muse', 'rebut', rebut], ['muse', 'reply', reply(1, 2)], ['claude', 'reply', o.cr ?? reply(1, 2)], ['claude', 'final', o.cf ?? final()], ['muse', 'final', o.mf ?? final()]]) await w.send(who, step, body, 200, topic);
    return topic;
  };
  return w;
}
const steps = r => r.letters.map(l => l.who + l.name).join(' ');

test('한 토의: 차례마다 볼 수 있는 것만 보이고, 클로드는 두 번만 깬다', async () => {
  const w = world(); await w.open();
  assert.deepEqual((await w.do('muse', 'list')).topics[0].next, 'verdict');
  assert.equal(w.rings.length, 0);                                   // 주제만으로는 깨우지 않는다
  await w.send('muse', 'verdict', verdict()); assert.equal(w.rings.length, 1);
  let r = await w.do('claude', 'read', { topic: 1 });
  assert.equal(steps(r), ''); assert.equal(r.material, undefined);   // 상대 판정도 자료 묶음도 아직 안 보인다
  assert.deepEqual(r.waiting, ['클로드']); assert.ok(r.form.claim && r.quotes.list.length);
  await w.send('claude', 'rebut', rebut, 409);
  await w.send('claude', 'verdict', verdict());
  r = await w.do('claude', 'read', { topic: 1 });
  assert.equal(steps(r), '뮤즈판정 클로드판정'); assert.equal(r.material[0].price.vsIndex5, null); assert.deepEqual(r.material[0].on, ['계약']);
  await w.send('claude', 'rebut', rebut);
  assert.equal(steps(await w.do('muse', 'read', { topic: 1 })), '뮤즈판정 클로드판정');  // 클로드가 반박한 것은 아직 안 보인다
  await w.send('muse', 'rebut', rebut);
  assert.match(steps(await w.do('muse', 'read', { topic: 1 })), /클로드반박/);
  await w.send('claude', 'final', final(), 409);
  await w.send('muse', 'reply', reply(1, 2)); assert.equal(w.rings.length, 2);
  await w.send('claude', 'reply', reply(1, 2)); await w.send('claude', 'final', final());
  r = await w.do('muse', 'read', { topic: 1 });
  assert.match(steps(r), /클로드답/); assert.doesNotMatch(steps(r), /최종/); assert.equal(r.alert, undefined);
  const end = await w.send('muse', 'final', final());
  assert.equal(end.status, 'done'); assert.equal(w.rings.length, 2); assert.equal(w.S.status, 'done');
  assert.match(steps(await w.do('claude', 'read', { topic: 1 })), /클로드최종 뮤즈최종/);
  await w.send('muse', 'final', final(), 409);
});

test('같은 편지가 두 번 오면 버리고, 저장한 뒤 끊긴 벨은 다시 부를 때 이어진다', async () => {
  const w = world(); await w.open(); const key = 'same-key-1';
  await w.send('muse', 'verdict', verdict(), 200, 1, key);
  assert.equal((await w.send('muse', 'verdict', verdict(), 200, 1, key)).dup, true);
  assert.deepEqual([w.letters.length, w.rings.length], [1, 1]);
  delete w.topics[0].ring1_at;                                       // 저장만 되고 벨은 못 누른 상태
  await w.send('muse', 'verdict', verdict(), 200, 1, key);
  assert.deepEqual([w.letters.length, w.rings.length], [1, 2]);
});

test('빈 칸이 있으면 받지 않고 어느 칸인지 알린다', async () => {
  const codes = new Set(['011070', 'PLTR']), at = 'x';
  assert.deepEqual(bad('verdict', verdict(), { codes, at }), []);
  assert.deepEqual(bad('verdict', verdict({ claim: ' ', until: '', evidence: { text: 'ㄱ', src: '기사에서 봄' }, predict: { best: p('위', '005930'), worst: p('아래', 'PLTR', 0.55) } }), { codes, at }),
    ['claim', 'evidence.src', 'predict.best.c(관심종목 코드 또는 "없음")', 'predict.worst.pct(1~99)', 'until']);
  assert.deepEqual(bad('reply', { replies: [{ to: 1, how: '주장을 다듬음', basis: '논리만', why: 'ㄱ' }] }, { codes, at }), ['replies[0].fixed']);
  for (const v of [null, [], 'x', {}]) for (const s of ['verdict', 'rebut', 'reply', 'final']) assert.ok(bad(s, v, { codes, at }).length);
  const w = world(); await w.open(); const r = await w.send('muse', 'verdict', { claim: 'ㄱ' }, 422);
  assert.ok(r.bad.includes('answers.10') && r.form.answers); assert.equal(w.letters.length, 0);
});

test('까닭 없이 의견을 바꾸면 받지 않는다', () => {
  const o = { codes: new Set(['011070']), mine: [{ step: 'verdict', body: verdict() }] }, own = { cause: '내 잘못', wrong: 'ㄷ' }, c = x => ({ claims: [{ claim: 'ㄱ', how: '바꿈', why: 'ㄴ', ...x }] });
  assert.match(bad('final', final({ stance: '나쁨' }), o)[0], /판정이 바뀌었는데/);
  assert.match(bad('final', final({ predict: { best: p('위'), worst: '없음' } }), o)[0], /예측이 바뀌었는데/);
  assert.match(bad('final', final(c({})), o)[0], /cause/);
  assert.match(bad('final', final(c({ cause: '새 사실', src: 'https://a.kr/3' })), o)[0], /opened/);
  assert.deepEqual(bad('final', final({ stance: '나쁨', ...c({ cause: '새 사실', src: 'https://a.kr/3', opened: true }) }), o), []);
  assert.deepEqual(bad('final', final(c({ cause: '내 잘못', basis: '논리만' })), o), ['claims[0].wrong']);
  assert.match(bad('final', final(c(own)), o)[0], /basis/);
  assert.match(bad('final', final(c({ ...own, basis: '못 엶' })), o)[0], /확인하지 못했으면/);
  assert.deepEqual(bad('final', final(c({ ...own, basis: '원문 확인' })), o), ['claims[0].src']);
});

test('확인하지 못한 반박은 받아들이지 못하고 보류한다', async () => {
  const one = o => ({ replies: [{ to: 1, how: '받아들임', basis: '못 엶', why: 'ㄱ', ...o }] }), x = { codes: new Set() };
  assert.match(bad('reply', one(), x)[0], /받아들이거나 다듬지 못한다/);
  assert.deepEqual(bad('reply', one({ basis: '원문 확인' }), x), ['replies[0].src']);
  for (const o of [{ how: '보류' }, { how: '받아침' }, { basis: '논리만' }, { basis: '원문 확인', src: 'https://a.kr/1' }]) assert.deepEqual(bad('reply', one(o), x), []);
  const w = world(); await w.run({ cr: { replies: [{ to: 1, how: '보류', basis: '못 엶', why: 'ㄱ' }, { to: 2, how: '받아침', basis: '논리만', why: 'ㄴ' }] } });
  assert.match(w.topics[0].alert, /클로드가 확인하지 못해 보류한 뮤즈의 반박: "근거"/);
});

test('우체통 시세를 읽지 않으면 판정을 받지 않는다', () => {
  const o = { codes: new Set(['011070']), at: '2026-12-28T13:58:39Z' };
  assert.match(bad('verdict', verdict(), o)[0], /quotes_at/);
  assert.deepEqual(bad('verdict', verdict({ quotes_at: o.at }), o), []);
});

test('합격선: 빈 칸은 돌려보내고, 없으면 "자료 부족"이라고 써야 한다', () => {
  const o = { codes: new Set(['011070']), at: 'x' }, no = { ...BAR, path: '없음' };
  assert.match(bad('verdict', verdict({ bar: { ...BAR, vsIndex: '' } }), o)[0], /bar.vsIndex/);
  assert.match(bad('verdict', verdict({ bar: no }), o)[0], /claim\(합격선 path/);
  assert.deepEqual(bad('verdict', verdict({ bar: no, claim: '자료 부족. 방향은 맞다' }), o), []);
  assert.match(bad('final', final({ bar: no }), o)[0], /conclusion\(합격선 path/);
  assert.deepEqual(bad('verdict', verdict({ stocks: [], bar: { ...BAR, story: undefined } }), o), []);  // 닿는 종목이 없는 주제
});

test('최종에는 열 가지 답이 다 있어야 한다. 길이로는 돌려보내지 않고, 확신은 셋 중 하나', () => {
  const o = { codes: new Set(['011070']) };
  assert.deepEqual(bad('final', final({ answers: { ...TEN('ㄱ'), 7: '' } }), o), ['answers.7']);
  assert.deepEqual(bad('final', final({ answers: TEN('ㄱ'.repeat(300)), conclusion: 'ㄱ'.repeat(300) }), o), []);
  assert.match(bad('final', final({ conf: '중간. 발표문을 직접 열어 확인했다' }), o)[0], /conf/);
});

test('알림 글: 두 최종을 원문 그대로, 갈리거나 바꾸거나 직접 닿으면 바로', async () => {
  const w = world(), changed = { claim: '기판은 먼 이야기다', how: '바꿈', why: '내년 증가분이 기판이다', cause: '새 사실', src: 'https://a.kr/3', opened: true };
  await w.run({ cf: final({ stance: '나쁨', answers: { ...TEN('한 줄 답'), 5: '상당히 반영됐다' }, conclusion: '클로드 결론 문장', claims: [changed] }), mf: final({ conclusion: '뮤즈 결론 문장' }), cr: reply(1) });
  const { alerts: [a] } = await w.do('muse', 'alert');
  for (const x of ['뮤즈 결론 문장', '클로드 결론 문장', '판정: 나쁨. 이 판단의 확신: 보통', '판정: 지켜봄. 관련 관심종목의 20거래일 수익률은 지수보다 낮을 것으로 봄. 이 판단의 확신: 보통', '5. 이미 주가에 반영됐나\n뮤즈: 한 줄 답\n클로드: 상당히 반영됐다', '10. 그래서 지금 어떻게 보나', '가장 다칠 종목: LG이노텍. 수익률이 지수보다 낮을 확률 55%', '클로드가 거둔 처음 주장: "기판은 먼 이야기다"\n  까닭: 내년 증가분이 기판이다', '클로드가 답하지 않은 뮤즈의 반박: "기간"', '영업이익 1,900억 (1월 말)', 'https://x.test#ai-1']) assert.ok(a.text.includes(x), x + '\n' + a.text);
  assert.equal((await w.do('muse', 'alert')).alerts.length, 0);      // 한 번만 준다
  await w.do('claude', 'alert', {}, 403);
  await w.do('muse', 'mark', { topic: 1, pick: '클로드', note: '근거가 분명' }); assert.equal(w.topics[0].pick, '클로드');
});

test('판정 이름만 다르고 기운 쪽이 같으면 갈린 것이 아니다', async () => {
  const far = (o = {}) => verdict({ stocks: [{ c: '011070', rel: '간접', why: 'ㄱ', when: 'ㄴ', risk: 'ㄷ' }], ...o }), early = { stance: '방향은 맞지만 이르다', until: undefined };
  const a = world(); await a.run({ mv: far(), cv: far(early), cf: final(early) }); assert.equal(a.topics[0].alert_when, 'evening');
  const b = world(), up = { ...early, lean: '위' }; await b.run({ mv: far(), cv: far(up), cf: final(up) }); assert.equal(b.topics[0].alert_when, 'now');
});

test('알림 때: 급하지 않은 것은 저녁에 모으고, 밤 12시부터 아침 7시에는 보내지 않는다', async () => {
  const far = verdict({ stocks: [{ c: '011070', rel: '약함', why: 'ㄱ', when: 'ㄴ', risk: 'ㄷ' }] }), w = world();
  await w.run({ mv: far, cv: far });
  assert.equal(w.topics[0].alert_when, 'evening'); assert.equal((await w.do('muse', 'list')).alerts, 0);
  w.t = Date.parse('2026-12-28T10:00:00Z'); assert.equal((await w.do('muse', 'list')).alerts, 1);
  const t = s => Date.parse(s + '+09:00'), T = (alert_when, closed) => ({ alert_when, closed_at: new Date(t(closed)).toISOString() });
  assert.deepEqual(['2026-12-28T23:59', '2026-12-29T00:01', '2026-12-29T06:59', '2026-12-29T07:00'].map(x => alertReady(T('now', '2026-12-28T23:50'), t(x))), [true, false, false, true]);
  assert.equal(alertReady(T('evening', '2026-12-29T02:00'), t('2026-12-29T07:01')), true);
  assert.equal(alertReady(T('evening', '2026-12-29T09:00'), t('2026-12-29T12:00')), false);
});

test('고장: 답이 없으면 닫고, 벨 답을 모르면 다시 누르지 않고, 세 번 내리 실패하면 끈다', async () => {
  const w = world({ ringOut: () => ({ ok: false, unknown: true }) });
  await w.open(); await w.send('muse', 'verdict', verdict());
  assert.equal(w.topics[0].status, 'open'); assert.match(w.topics[0].ring_note, /모름/);
  w.t += 14 * 60_000; await w.do('cron', 'sweep'); assert.equal(w.topics[0].status, 'open');
  w.t += 2 * 60_000; await w.do('cron', 'sweep'); assert.match(w.topics[0].fail_why, /클로드가 15분/); assert.equal(w.rings.length, 1);
  await w.open(); w.t += 31 * 60_000; await w.do('cron', 'sweep'); assert.match(w.topics[1].fail_why, /뮤즈가 30분/); assert.ok(!w.S.off);
  await w.open(); w.t += 31 * 60_000; await w.do('cron', 'sweep'); assert.equal(w.S.off, true);
  await w.open({}, 409);
  assert.match((await w.do('muse', 'list')).notice, /3번 내리 실패/); assert.equal((await w.do('muse', 'list')).notice, undefined);
  w.S = { ...w.S, off: false, on_at: new Date(w.t).toISOString() }; w.t += 1000;
  await w.open(); w.t += 31 * 60_000; await w.do('cron', 'sweep'); assert.equal(w.S.off, false);  // 다시 켠 뒤로 센다
  const no = world({ ringOut: () => ({ ok: false, why: '401' }) }); await no.open(); await no.send('muse', 'verdict', verdict());
  assert.match(no.topics[0].fail_why, /거절됨: 401/);
  await no.do('cron', 'list', {}, 403); await no.do('muse', 'constructor', {}, 400);
});

test('벨을 달기 전에는 클로드를 기다려도 닫지 않는다', () => {
  const T = { opened_at: '2026-12-28T00:00:00Z' }, L = [{ who: 'muse', step: 'verdict', at: '2026-12-28T00:10:00Z' }], t = Date.parse('2026-12-28T05:00:00Z');
  assert.equal(expired(T, L, t, false), null); assert.match(expired(T, L, t, true), /클로드/);
});

test('하루 한도: 넷까지, 다섯째는 큰일만, 시킨 토의는 따로', () => {
  const now = Date.parse('2026-12-28T05:00:00Z'), n = (k, o = {}) => Array.from({ length: k }, () => ({ opened_at: '2026-12-28T01:00:00Z', asked: false, ...o }));
  assert.equal(overLimit(n(3), {}, now), null); assert.match(overLimit(n(4), {}, now), /큰일/); assert.equal(overLimit(n(4), { big: true }, now), null);
  assert.match(overLimit(n(5), { big: true }, now), /다 썼다/); assert.equal(overLimit(n(5), { asked: true }, now), null);
  assert.equal(overLimit(n(5, { opened_at: '2026-12-27T14:00:00Z' }), {}, now), null);  // 한국 어제 23시
});

test('시세: 네이버와 야후 일봉, 못 받은 종목은 이름을 남긴다', async () => {
  const nv = `[['날짜', '시가'],\n["20261224", 1, 2, 3, 100, 5, 26.1],\n["20261228", 1, 2, 3, 110.5, 5, 26.2]]`;
  assert.deepEqual(parse('KR', nv), [['2026-12-24', 100], ['2026-12-28', 110.5]]);
  const yh = JSON.stringify({ chart: { result: [{ meta: { gmtoffset: -18000 }, timestamp: [1798122600, 1798209000], indicators: { quote: [{ close: [10, null] }] } }] } });
  assert.equal(parse('US', yh).length, 1);
  const s = await snapshot(FOLLOW, Date.now(), async u => { if (u.includes('PLTR')) throw new Error('막힘'); return u.includes('naver') ? nv : yh; });
  assert.deepEqual(s.miss, ['팔란티어']); assert.equal(s.q['KR:011070'].d1, 10.5);
});

test('자료 묶음: 지수 대비를 계산하고, 메모는 넘기지 않고, 없는 자료는 없다고 적는다', () => {
  const bars = (a, z) => [...Array(20)].map((_, i) => ['d' + i, a]).concat([['z', z]]);
  const Q = { q: { 'KR:011070': quote(bars(100, 120)), 'KR:KOSPI': quote(bars(100, 105)) } };
  const [a, b] = pack(FOLLOW.map(s => ({ ...s, memo: '비밀 메모' })), Q, { fish: { kr: { asof: { flow: '20261224' }, fish: [{ c: '011070', ftxt: ['외국인 −335억'], cons: { m1: -5.1, m3: -27.8 } }] } }, events: [{ event_date: '2027-01-26', title: '실적', stk: { c: '011070' } }], reports: [] });
  assert.equal(a.price.vsIndex20, 15); assert.equal(a.profitForecast.month3, -27.8); assert.equal(a.events.length, 1);
  assert.deepEqual([b.price, b.flow, b.profitForecast], ['없음', '없음', '없음']); assert.doesNotMatch(JSON.stringify([a, b]), /비밀/);
});
