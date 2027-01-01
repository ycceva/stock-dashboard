// 자료 점검 시험: node --test tests/check-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import C from '../check-core.js';
import V from '../check-view.js';

const DAYS = ['2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'], z = d => d.replace(/-/g, '');
const fish = (at, n = 100, miss = 0) => Array.from({ length: n }, (_, i) => ({ c: String(i), consAt: i < miss ? '20261220' : at }));
const files = () => ({
  foreign_today: { dates: DAYS }, futures: { dates: DAYS }, credit: { dates: DAYS, kospi: [1, 1, 1, 1, 1, null] },
  short: { dates: DAYS, bal: [1, 1, 1, 1, null, null], lend: { dates: DAYS } }, kospi_val: { dates: DAYS, per: [7, 7, 7, 7, 7, 7.25] },
  kospi_chart: { day: DAYS.map(d => [d]) }, weekly: { dates: ['20261218', '20261224'] },
  fish: { updated: '2026-12-26T08:10:00+09:00', kr: { asof: { chart: '20261224' }, fish: fish('20261226') }, us: { asof: { chart: '20261224' } } }, fish_day: { kr: { krx: ['20261223', '20261224'] } }, risk: { asof: '2026-12-24' },
  research: { items: [{ d: '2026-12-24' }] }, ai_tracker: { revenue: { openai: { est: [['2026-12-24', 1]] } } }, cape: { dates: ['2026-12-01'] },
});
const run = (f, o = {}) => C.judge(f, { today: '2026-12-26', steps: {}, ...o }), get = (L, id) => L.find(i => i.id === id);

test('휴장일과 토요일에 새 자료가 없어도 모두 최신이다', () => assert.deepEqual(run(files()).filter(i => i.st !== 'ok'), []));
test('12/26의 KRX 고장: 단계가 성공이라 해도 공매도 잔고와 PER을 잡는다', () => {
  const f = files(); f.short.bal[3] = null; f.kospi_val.per[5] = null;
  const L = run(f, { steps: { short: 'success' } });
  assert.deepEqual(L.filter(i => i.st === 'stop').map(i => [i.name, i.have, i.want]), [['공매도 잔고', '2026-12-21', '2026-12-22'], ['코스피 PER', '2026-12-23', '2026-12-24']]);
  assert.deepEqual(C.retryList(L).map(r => r.re), ['scan_short.py', 'scan_kospi_val.py']);
});
test('단계가 실패해도 있어야 할 날짜를 이미 가졌으면 알리지 않고 다시 받기만 한다', () => {
  const L = run(files(), { steps: { credit: 'failure' } });
  assert.equal(get(L, 'credit').st, 'ok'); assert.deepEqual(C.retryList(L).map(r => r.re), ['scan_credit.py']);
});
test('정규장 종가를 못 받은 날은 드러내되 다시 받지 않는다(다음 수집이 채움). 급락 위험은 다시 받는다', () => {
  const f = files(); f.fish_day.kr.krx.pop(); f.risk = null; const L = run(f);
  assert.deepEqual(L.filter(i => i.st === 'stop').map(i => i.id), ['krxClose', 'risk']); assert.deepEqual(C.retryList(L).map(r => r.re), ['scan_risk.py']);
});
test('코스피 차트가 멈춰도 다른 시세로 거래일을 알아 잡는다', () => { const f = files(); f.kospi_chart.day.pop(); assert.equal(get(run(f), 'kchart').st, 'stop'); });
test('이익 전망: 조금 빠지면 다시 받기만, 열에 하나를 넘으면 일부 빠짐', () => {
  const f = files(); f.fish.kr.fish = fish('20261226', 100, 5);
  let L = run(f); assert.equal(get(L, 'cons').st, 'ok'); assert.deepEqual(C.retryList(L).map(r => r.re), ['scan_fish.py --cons']);
  f.fish.kr.fish = fish('20261226', 100, 30); assert.equal(get(run(f), 'cons').st, 'part');
  L = run(f, { steps: { fish: 'failure' } }); assert.deepEqual(C.retryList(L).map(r => r.re), ['scan_fish.py']);
  f.fish.kr.fish = fish(null); L = run(f); assert.equal(get(L, 'cons').st, 'part'); assert.deepEqual(C.retryList(L).map(r => r.re), ['scan_fish.py --cons']);
  f.fish.kr.fish = [{ c: '1' }]; assert.equal(get(run(f), 'cons'), undefined);
});
test('언제부터 멈췄는지는 지난 점검에서 이어받는다', () => {
  const f = files(); f.kospi_val.per[5] = null;
  assert.equal(get(run(f, { prev: { items: [{ id: 'per', st: 'stop', since: '2026-12-25' }] } }), 'per').since, '2026-12-25');
  assert.equal(get(run(f, { prev: { items: [{ id: 'per', st: 'ok' }] } }), 'per').since, '2026-12-26');
});
test('까닭은 정해 둔 말로만 남긴다', () => {
  assert.equal(C.whyOf('KRX 로그인 실패 (코드 CD005)'), '사이트가 로그인을 막음');
  assert.equal(C.whyOf('URLError <urlopen error timed out>'), '사이트가 응답하지 않음');
  assert.equal(C.whyOf('Traceback\n    r = open(u, timeout=30)\nURLError: <urlopen error [Errno 61] Connection refused>'), '사이트에 연결되지 않음');
  assert.equal(C.whyOf('KRX 건너뜀(점검 중이거나 응답 이상): URLError <urlopen error [Errno 61] Connection refused>'), '사이트에 연결되지 않음');
  assert.equal(C.whyOf('serviceKey=abc'), '까닭을 더 찾아봐야 함');
});
test('끝났어야 할 수집: 토요일은 아침만, 일요일은 토요일 것', () => {
  const at = s => new Date(C.dueCollect(Date.parse(s)) + 9 * 3600e3).toISOString().slice(0, 16);
  assert.equal(at('2026-12-26T21:00:00+09:00'), '2026-12-26T08:00'); assert.equal(at('2026-12-27T12:00:00+09:00'), '2026-12-26T08:00');
  assert.equal(at('2026-12-28T08:30:00+09:00'), '2026-12-26T08:00'); assert.equal(at('2026-12-28T16:40:00+09:00'), '2026-12-28T15:45');
});
const now = Date.parse('2026-12-26T09:30:00+09:00'), chk = (items, o = {}) => ({ at: '2026-12-26T08:20:00+09:00', phase: 'done', items, ...o });
const base = { now, loaded: { ch: true, op: true }, chAt: '2026-12-25T23:17:00Z', opDate: '2026-12-26', parts: {} };
test('칩은 멈춘 자료의 이름을 말한다', () => {
  const f = files(); f.short.bal[3] = null; f.kospi_val.per[5] = null; const items = run(f);
  let M = C.model({ ...base, check: chk(items) });
  assert.equal(M.label, '공매도 잔고, 코스피 PER 멈춤'); assert.equal(M.cls, 'dn'); assert.ok(M.probs.every(p => p.fix));
  assert.match(C.askText(M.probs[0]), /공매도 잔고.*12\/21까지/);
  M = C.model({ ...base, check: chk(items, { phase: 'retry' }), now: Date.parse('2026-12-26T08:25:00+09:00') });
  assert.equal(M.cls, 'info'); assert.match(M.label, /다시 받는 중$/);
  assert.equal(C.model({ ...base, check: chk(items, { phase: 'retry' }) }).cls, 'dn'); // 다시 받다가 끊긴 채 40분이 지나면 멈춤
});
test('정상, 수집이 안 돎, 의견이 안 나옴, 파일 없음', () => {
  assert.equal(C.model({ ...base, check: chk(run(files())) }).label, '자료 정상');
  assert.equal(C.model({ ...base, check: chk([], { at: '2026-12-25T18:54:00+09:00' }) }).label, '자료 수집 멈춤');
  assert.equal(C.model({ ...base, check: chk([]), opDate: '2026-12-25' }).label, '투자의견 멈춤');
  assert.equal(C.model({ ...base, check: chk([]), opDate: '2026-12-25', now: Date.parse('2026-12-26T08:52:00+09:00') }).label, '자료 정상');
  assert.equal(C.model({ ...base, checkErr: '404' }).label, '점검 기록 멈춤'); assert.equal(C.model({ now }).cls, 'ph');
});
test('레이어: 글은 모두 esc를 거치고 멈춘 자료에만 복사 단추가 있다', () => {
  const h = V.layer({ title: 't', at: '', probs: [{ st: 'stop', name: '<b>x', where: '', now: '', why: '', todo: '', fix: true }, { st: 'part', name: 'y', where: '', now: '', why: '', todo: '' }], good: [] });
  assert.ok(h.includes('&lt;b&gt;x')); assert.equal(h.split('ck-copy').length, 2);
});
test('반박: 토요일 11시까지 새것이 없으면 멈춤, 첫 토요일 전에는 말하지 않는다', () => {
  const at = s => C.dueReview(Date.parse(s));
  assert.deepEqual(['2027-01-02T10:30:00+09:00', '2027-01-02T11:00:00+09:00', '2027-01-03T09:00:00+09:00', '2027-01-08T09:00:00+09:00'].map(at), ['2026-12-26', '2027-01-02', '2027-01-02', '2027-01-02']);
  const M = (rvDate, s) => C.model({ ...base, now: Date.parse(s), loaded: { rv: true }, rvDate, check: chk([]) });
  const has = m => m.probs.some(p => p.name === '투자의견 반박');
  assert.equal(has(M(null, '2026-12-26T10:30:00+09:00')), false); assert.equal(has(M(null, '2026-12-26T11:30:00+09:00')), true);
  assert.equal(has(M('2026-12-26', '2027-01-02T10:30:00+09:00')), false); assert.equal(has(M('2026-12-26', '2027-01-03T10:00:00+09:00')), true);
});
test('공시 일정: 평일 19:15가 지나도 그날 기록이 없으면 멈춤, 주말은 금요일 것', () => {
  const M = (dart, s) => C.model({ ...base, now: Date.parse(s), loaded: { dart: true }, dart, check: chk([]) }).probs.filter(p => p.name === '공시 일정').map(p => p.st);
  const fri = { at: '2026-12-25T10:06:00Z', n: 12, added: 0, fail: [] };
  assert.deepEqual(M(fri, '2026-12-27T20:00:00+09:00'), []); assert.deepEqual(M(fri, '2026-12-28T19:10:00+09:00'), []); assert.deepEqual(M(fri, '2026-12-28T19:20:00+09:00'), ['stop']);
  assert.deepEqual(M({ ...fri, fail: ['가나 list: 시간 초과'] }, '2026-12-27T20:00:00+09:00'), ['part']); assert.deepEqual(M(undefined, '2026-12-28T19:20:00+09:00'), []);
});
test('채널 정리가 돌았어도 유튜브를 통째로 못 읽었으면 알린다', () => {
  const M = chYt => C.model({ ...base, chYt, check: chk([]) }).probs.map(p => p.name).includes('유튜브 채널');
  assert.equal(M({ n: 0, report: '읽기 실패: 유튜브 전체' }), true); assert.equal(M({ n: 0, report: '새 영상 없음' }), false); assert.equal(M({ n: 3, report: '읽기 실패: 유튜브 한 곳' }), false);
});

test('상단 점검칩: 화면끼리 어긋난 것과 오늘 돈 예약을 함께 본다', () => {
  const now = Date.parse('2026-12-27T10:00:00+09:00'), o = { check: { at: '2026-12-26T00:30:00Z', items: [] }, loaded: { op: true }, opDate: '2026-12-27', now };
  const ok = C.model(o); assert.equal(ok.title, '오늘 돌 것이 다 돌았습니다'); assert.ok(ok.good.some(g => g.name === '투자의견' && g.job));
  const m = C.model({ ...o, screens: [{ id: 'flow-word', name: '3번 탭 문구', where: '3번 탭 수급', no: '어긋난 말', t: '고칠 말' }] });
  assert.deepEqual([m.cls, m.label, m.probs[0].st], ['mid', '3번 탭 문구 어긋남', 'wrong']); assert.match(C.askText(m.probs[0]), /어긋나. 어긋난 말. 고칠 방향: 고칠 말/);
});
