// 의견 채점 시험: node --test tests/audit-core.test.mjs (숫자는 2026년 12월 의견과 시세를 줄인 것)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../review-core.js'), A = require('../audit-core.js'), V = require('../review-view.js'), C = require('../read-core.js');

const days = []; for (let d = '2026-09-01'; d <= '2026-12-24'; d = R.addDays(d, 1)) if (new Date(d + 'T00:00:00Z').getUTCDay() % 6) days.push(d);
const last = { '2026-12-10': 5351, '2026-12-11': 5064, '2026-12-14': 5131, '2026-12-15': 5010, '2026-12-16': 5040, '2026-12-17': 5154, '2026-12-18': 5150, '2026-12-21': 5290, '2026-12-22': 5173, '2026-12-23': 5223, '2026-12-24': 5246 };
const ks = days.map(d => [d, last[d] || 5300]), ma20 = Math.round(ks.slice(-20).reduce((a, x) => a + x[1], 0) / 20).toLocaleString('en-US');
const day = { kr: { d: days.map(d => d.replace(/-/g, '')), c: { L: days.map((_, i) => (i > days.length - 9 ? 104700 : 87000)), N: days.map(() => 100) } }, us: { d: [], c: {} } };
const src = { ix: { kospi: ks, kosdaq: ks }, day, fish: null, alerts: [{ k: 'us10y', name: '미 10년물' }], snap: { indices: { kospi: { ma20: +ma20.replace(',', ''), close: 5246 } } }, flow: { head: '외국인 돈이 막 돌아오기 시작했어요', week: -2.23 }, rel: { CPI: { next: '2027-01-13' }, PCE: { next: null } } };
const pick = (cond, c = 'L') => [{ name: '보안', tone: 'up', cond, items: [{ mk: 'KR', c, n: 'LG씨엔에스' }] }];
const exp = good => [{ d: '2027-01-01', t: '韓 12월 수출입동향', good, w: '' }];
const op = (d, stance, b = {}) => ({ kind: 'daily', for_date: d, written_at: d + 'T00:00:00Z', stance, body: { say: '미 10년물 5% 위', picks: pick('20일선 눌림에서 조금'), sched: exp('일평균 51억 달러 이상: 유지'), ...b } });
const row = { for_date: '2026-12-26', written_at: '2026-12-26T01:00:00Z', body: { fixes: [{ id: 'price-gap', no: '겹침', t: '겹침', state: 'live', from: '2026-12-26' }, { id: 'x', no: '<b>반박', t: '고칠 말', state: 'live', from: '2026-12-26' }] } };
const run = (ops, r = row) => A.build({ ops, row: r, src, today: '2026-12-27', S: R.build(ops, src, '2026-12-27') });
const base = [op('2026-12-11', '비중 유지'), op('2026-12-12', '경계'), op('2026-12-22', '비중 유지', { sched: exp('일평균 54억 달러 이상: 유지') }), op('2026-12-25', '비중 유지'), op('2026-12-26', '비중 유지')];
// 1~6번 탭을 끝까지 읽은 기록(read-core.js)
const full = () => { const S = { builtAt: '', units: '' }; for (const [, L] of Object.values(C.SCREEN)) for (const [, ps] of L) for (const p of ps.split(' ')) if (!p.startsWith('db:')) { const k = p.split('.'), last = k.pop(); let o = S; for (const x of k) o = o[x] ??= {}; o[last] = { x: 1 }; } return S; };
const readAll = (date, bad = 0, S = full()) => { const X = C.start(S, { videos: [], people: [], hyo: [], company: [], industry: bad ? null : [] }, { date }); let t = C.next(X); while (!t.startsWith('{')) t = C.next(X, t.match(/표시 (\w+)\]$/)[1]); return C.log(X); };
const RD27 = readAll('2026-12-27');
const row3 = (a, n) => a.rows.find(r => r.name === n), ids = L => L.map(x => x.id), draft = (body, more) => A.draft({ stance: '비중 유지', body, read: RD27, ...more }, base, src, '2026-12-27', row);
const D1 = { say: '10년물', picks: pick('눌림에서'), top: { todo: ['보안: 가격 미정'] }, sched: exp('일평균 51억 달러 이상: 유지'), conds: [{ label: '경계로 복귀', items: [{ t: '코스피 20일선 아래 종가', ok: false, now: '5,246, 20일선 5,400 위' }] }] };
const D2 = { say: '10년물', picks: pick('90,000원까지 눌림에서'), sched: exp('일평균 51억 달러 이상: 유지').map(s => ({ ...s, w: '20일까지 실적이 나와 기준을 낮췄다' })), conds: [{ label: '경계로 복귀', items: [{ t: '코스피 20일선 아래 종가', ok: false, now: `5,246, 20일선 ${ma20} 위` }] }] };
const ans = (L, did = '반영') => L.map(id => ({ id, did, t: `${id} 고침` }));

test('오류, 모순, 지난 의견으로 나눈다. 글 쓰는 규칙은 화면에 없고, 화면끼리 어긋난 것은 상단 점검칩 몫', () => {
  const a = run(base);
  assert.deepEqual(a.rows.map(r => [r.name, ids(r.items)]), [['오류', []], ['모순', []], ['지난 의견', ['chase', 'x']]]);
  assert.equal(a.old, true); assert.ok(a.rows.every(r => r.seen === null));
  const F = A.find(base, src, '2026-12-26'); assert.deepEqual(ids(F), ['price-gap', 'line-moved']); assert.ok(F.every(f => f.kind === '규칙'));
  assert.match(F[0].no, /LG씨엔에스는 그보다 1\d% 위다. 3일째/); assert.match(F[1].no, /54억 달러에서 51억 달러로/);
  assert.deepEqual(ids(A.screens(src)), ['flow-word', 'rel-blank']); assert.match(A.screens(src)[0].no, /2.2조를 팔았다/);
  assert.equal(a.past.v, '무난'); assert.match(a.past.text, /12\/12~12\/21 "경계". 5.4% 떨어진 다음 날 바꿨는데, 그 뒤 코스피가 0.8% 올랐다/);   // 12/14 종가 5,131 → 12/22 종가 5,173
  assert.match(row3(a, '지난 의견').items[0].no, /최근 판정을 바꾼 2번 모두/);
});
// 1차: 20일선을 틀리게 적고 규칙 둘에 걸림. 다른 Claude가 모순 하나와 틀린 밖의 숫자 하나를 찾음
const found = { list: [{ id: 'c1', no: '줄임 조건이 켜졌다면서 할 일에 없다', t: '할 일에 넣는다', a: '글', b: '자료' }, { no: '근거를 못 댄 것', t: '뺀다', a: '글' }], out: [{ n: '목표가 149달러', v: '다름', is: '139달러', src: '가 12/26' }, { n: '수출', v: '확인 못 함' }, { n: '반격 예고', v: '다름', is: '12/22', in: 'c1' }] };
const L1 = ['n1', 'c1', 'o1', 'chase', 'x'], go = (b, more = {}) => draft(b, { found, ...more }), day27 = (b, r) => run([...base, op('2026-12-27', '비중 유지', b)], r);
test('1차 → 점검 → 다시 쓰기: 볼 것을 받아 답하고 고쳐야 남은 것이 없다', () => {
  const one = go(D1); assert.deepEqual(ids(one.seen.list), L1); assert.match(one.seen.list[0].no, /20일선 숫자가 다르다\. 글 5,400, 자료 5\d{3}/);
  assert.deepEqual([one.seen.nums.all > 0, one.seen.out, one.seen.alone], [true, [3, 2], undefined]); assert.ok(ids(one.left).includes('price-gap'));
  assert.deepEqual(ids(go({ ...D2, seen: one.seen }).left), ['answers']);                                                    // 고쳤어도 답이 없으면 남는다
  assert.ok(ids(go({ ...D1, seen: one.seen, fixes: ans(L1) }).left).includes('n1'));                                         // 답만 하고 숫자를 안 고치면 남는다
  assert.deepEqual(ids(go({ ...D2, seen: one.seen, fixes: ans(L1) }, { again: { c1: 'same' } }).left), ['c1']);              // 찾은 Claude가 그대로라 하면 남는다
  const two = go({ ...D2, seen: one.seen, fixes: ans(L1) }, { again: { c1: 'ok' } }); assert.deepEqual(two.left, []); assert.deepEqual(two.seen, { ...one.seen, again: { c1: 'ok', n1: 'ok' } });
  assert.deepEqual(ids(go({ ...D2, say: '10년물. 코스피 20일선 5,600 아래', seen: one.seen, fixes: ans(L1) }).left), ['new1']);                  // 다시 쓰며 새로 틀린 숫자도 남는다
  assert.ok(ids(A.draft({ stance: '비중 유지', body: { ...D2, say: '없음' } }, base, src, '2026-12-27', row).left).includes('alert-missed'));
  assert.equal(A.draft({ stance: '경계', body: { say: '10년물', conds: [{ label: '비중 축소', items: [{ t: '가', ok: true }] }] } }, [], src, '2026-12-27').left[0].id, 'cond-late');
});
test('보고 썼나: 항목마다 체크하고, 다시 확인한 결과로 고침을 정한다', () => {
  const seen = { ...go(D1).seen, again: { c1: 'ok', n1: 'ok' } }, st = (a, n) => row3(a, n).items.map(x => x.st);
  const ok = day27({ ...D2, seen, fixes: ans(L1) }); assert.equal(ok.cls, 'up'); assert.ok(ok.rows.every(r => r.seen === 'ok')); assert.deepEqual([st(ok, '오류'), st(ok, '모순'), st(ok, '지난 의견')], [['ok', 'did'], ['ok'], ['did', 'did']]);
  assert.equal(row3(ok, '모순').items[0].how, 'c1 고침');
  const lie = day27({ ...D1, seen: { ...seen, again: { c1: 'same', n1: 'same' } }, fixes: ans(L1) }); assert.deepEqual([st(lie, '오류')[0], st(lie, '모순')[0], row3(lie, '모순').seen, row3(lie, '지난 의견').seen], ['same', 'same', 'part', 'ok']);
  assert.equal(st(day27({ ...D2, seen, fixes: ans(L1.slice(0, 4)) }), '지난 의견')[1], 'miss');
  const none = day27(D2); assert.equal(none.cls, 'dn'); assert.ok(none.rows.every(r => r.seen === 'no'));
  assert.ok(day27({ ...D2, seen: { ...seen, list: seen.list.slice(1) }, fixes: ans(L1) }).rows.every(r => r.seen === 'no'));   // 걸린 것을 빼고 적으면 도장이 안 맞는다
  assert.equal(st(day27({ ...D1, seen, fixes: ans(L1, '반영 안 함') }), '오류')[0], 'no');
  // 의견 뒤에 나온 토요일 반박은 다음 의견이 볼 것이다
  const more = day27({ ...D2, seen, fixes: ans(L1) }, { ...row, body: { fixes: [...row.body.fixes, { id: 'y', no: '새 반박', t: '새로', state: 'live', from: '2026-12-27' }] } });
  assert.deepEqual([st(more, '지난 의견').at(-1), more.cls], ['next', 'up']);
});
test('다른 Claude가 못 돌면 모순이 없다고 하지 않는다', () => {
  const s = draft(D1).seen; assert.equal(s.alone, true); const a = day27({ ...D2, seen: s, fixes: ans(ids(s.list)) }); assert.deepEqual([row3(a, '모순').off, a.cls], [true, 'mid']);
  const h = V.layer(a); assert.match(h, /못 봄/); assert.match(h, /찾지 못함/);
});
test('화면: 네 항목과 체크만, 확인한 개수를 적고, 글은 esc', () => {
  const h = V.layer(run(base)); assert.equal((h.match(/<section>/g) || []).length, 4); assert.match(h, /투자의견 점검/); assert.match(h, /&lt;b&gt;반박/); assert.match(h, /확인 전/); assert.doesNotMatch(h, /undefined|NaN|null|보고 썼음|다 돌았/);
  const seen = go(D1).seen, k = V.layer(day27({ ...D2, seen, fixes: ans(L1) })); assert.equal((k.match(/✓ 보고 썼음/g) || []).length, 3); assert.match(k, /숫자 \d+개 가운데 \d+개를 자료와 맞댐/); assert.match(k, /c1 고침/); assert.doesNotMatch(k, /undefined|NaN|null|살 가격/);
  assert.equal((V.layer(day27({})).match(/>안 보고 씀</g) || []).length, 3); assert.match(V.layer(day27({})), /확인 전/); assert.equal(V.layer(null), '');
});
test('읽은 자료: 안 읽었으면 저장 전에 걸리고, 기록은 seen에 남아 화면에 나온다', () => {
  const day = d => ({ ...D2, seen: { ...go(D1).seen, again: { c1: 'ok', n1: 'ok' } }, fixes: ans(L1), ...d });
  assert.ok(ids(go(D1, { read: null }).left).includes('read')); assert.match(go(D1, { read: { ...RD27, open: true } }).left.find(x => x.id === 'read').no, /읽다 말았다/);
  assert.deepEqual(go(D1).seen.read, RD27); assert.ok(!ids(go(D1).left).includes('read'));
  assert.ok(!ids(go(D1, { read: readAll('2026-12-27', 1) }).left).includes('read'));                                       // 끝까지 갔는데 못 읽은 칸은 저장을 막지 않고 화면에 남긴다
  assert.ok(!ids(go(day({}), { read: null }).left).includes('read'));                                                       // 다시 쓴 글에 든 기록도 받는다
  // 12/27 의견부터 기록이 있어야 한다. 도장은 날짜와 묶인다
  const at28 = read => { const one = A.draft({ stance: '비중 유지', body: D2, read, found: { list: [], out: [] } }, base, src, '2026-12-28', row); return A.build({ ops: [...base, op('2026-12-28', '비중 유지', { ...D2, seen: { ...one.seen, ...(read ? {} : { read: undefined }) }, fixes: ans(ids(one.seen.list)) })], row, src, today: '2026-12-28', S: R.build(base, src, '2026-12-28') }); };
  const ok = at28(readAll('2026-12-28')), part = at28(readAll('2026-12-28', 1)), no = at28(null), fake = at28(RD27);
  assert.deepEqual([ok.read.st, ok.cls, part.read.st, part.cls, no.read.st, no.cls], ['ok', 'up', 'part', 'mid', 'no', 'dn']);
  assert.equal(fake.read.st, 'no');                                                                                         // 어제 기록을 넣으면 안 맞는다
  assert.match(V.layer(ok), /✓ 다 읽음/); assert.match(V.layer(part), /4번 탭 산업 리포트: 끝까지 못 읽음/); assert.match(V.layer(part), /일부 못 읽음/); assert.match(V.layer(no), /읽은 기록 없음/);
  // 자료가 빈 칸도 못 읽은 칸처럼 4/5로 세고 칩이 노랑이다
  const S = full(); S.cycle.aiTracker = null; const gap = at28(readAll('2026-12-28', 0, S)); assert.deepEqual([gap.read.st, gap.cls], ['part', 'mid']); assert.match(V.layer(gap), /<b>2<\/b>4\/5/); assert.match(V.layer(gap), /31칸 중 30칸/); assert.match(V.layer(gap), /2번 탭 AI 추적: 자료가 비어 있음/);
  assert.match(V.layer(run(base)), /다음 의견부터 확인/); assert.doesNotMatch(V.layer(part) + V.layer(ok) + V.layer(no), /undefined|NaN|null/);
});
test('조건이 덜 켜졌는데 판정을 바꾸면 막고, 확인한 사실을 적으면 통과한다. 확률은 급락 위험 자료를 받은 날부터 본다', () => {
  const c = ok => ({ conds: [{ label: '경계로 복귀', items: [{ t: '20일선 아래', ok }, { t: '외국인 1조 매도', ok: true }] }] });
  const two = (ok, b = {}, s = src) => ids(A.find([op('2026-12-23', '비중 유지', c(ok)), op('2026-12-24', '경계', { ...c(false), ...b })], s, '2026-12-24'));
  assert.ok(two(false).includes('early-flip')); assert.ok(!two(true).includes('early-flip'));
  assert.ok(two(false, { flip: { why: '짧다' } }).includes('early-flip')); assert.ok(!two(false, { flip: { why: '새벽 연준 긴급 인상 0.25%p, 10년물 5.4%' } }).includes('early-flip'));
  const rk = { ...src, risk: { p: 27 } }, fc = [{ k: 'drop10', p: 30, why: '신호 둘' }, { k: 'up20', p: 55, why: '금리' }], pp = [{ ...pick('90,000원에')[0], p: 50 }];
  assert.ok(!two(true).includes('no-prob')); assert.ok(two(true, {}, rk).includes('no-prob'));
  assert.ok(two(true, { fc }, rk).includes('no-prob')); assert.ok(!two(true, { fc, picks: pp }, rk).includes('no-prob'));
});
// 1/1 사용자: 헛경보를 없앤다. 한 종목의 살 가격을 닷새 내리 오류로 올렸다
test('한 번 해당 없음으로 끝난 숫자는 2주 동안 오류로 올리지 않고 물을 것으로 넘긴다', () => {
  const snap = { stock: { stocks: [{ name: '가나보안', price: 300000 }] } }, body = { say: '가나보안 290,000원이다' };
  const past = (d, did, no = '가나보안 숫자가 다르다. 글 290,000원, 자료 300000원') => ({ for_date: d, body: { seen: { list: [{ id: 'n1', kind: '오류', no, t: '고친다', n: '290,000원' }] }, fixes: [{ id: 'n1', did, t: '살 가격' }] } });
  const n = (was, b = body) => { const M = A.numbersFor(b, snap, was, '2027-01-10'); return [M.bad.length, M.hush, M.ask.filter(x => x.where === '전에 해당 없음').length]; };
  assert.deepEqual(n([]), [1, 0, 0]);
  assert.deepEqual(n([past('2027-01-08', '해당 없음')]), [0, 1, 1]);
  assert.deepEqual(n([past('2027-01-08', '반영')]), [1, 0, 0]);                                                            // 진짜 오류였던 것은 또 잡는다
  assert.deepEqual(n([past('2026-12-20', '해당 없음')]), [1, 0, 0]);                                                       // 2주가 지나면 다시 본다
  assert.deepEqual(n([past('2027-01-08', '해당 없음')], { say: '가나보안 280,000원이다' }), [1, 0, 0]);                     // 숫자가 다르면 새것이다
  assert.deepEqual(n([past('2027-01-08', '해당 없음', '다른회사 숫자가 다르다. 글 290,000원, 자료 1원')]), [1, 0, 0]);      // 대상이 다르면 새것이다
  // 같은 숫자라도 다른 종목의 오류는 숨기지 않고, 쉼표만 다른 같은 숫자는 같은 것으로 본다
  const two = { stock: { stocks: [{ name: '가나보안', price: 300000 }, { name: '다라전자', price: 400000 }] } }, M2 = A.numbersFor({ say: '가나보안 290,000원이다. 다라전자 290,000원이다' }, two, [past('2027-01-08', '해당 없음')], '2027-01-10');
  assert.deepEqual([M2.bad.length, M2.hush, /다라전자/.test(M2.bad[0]?.no)], [1, 1, true]); assert.deepEqual(n([past('2027-01-08', '해당 없음')], { say: '가나보안 290000원이다' }), [0, 1, 1]);
  assert.deepEqual(A.alarmScore([past('2027-01-08', '해당 없음'), past('2027-01-09', '반영')], '2027-01-01'), { from: '2027-01-01', n: 2, real: 1, fake: 1 });
});
