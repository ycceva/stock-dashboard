// 의견 채점 시험: node --test tests/audit-core.test.mjs (숫자는 2026년 12월 의견과 시세를 줄인 것)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../review-core.js'), A = require('../audit-core.js'), V = require('../review-view.js');

const days = []; for (let d = '2026-09-01'; d <= '2026-12-24'; d = R.addDays(d, 1)) if (new Date(d + 'T00:00:00Z').getUTCDay() % 6) days.push(d);
const last = { '2026-12-10': 5351, '2026-12-11': 5064, '2026-12-14': 5131, '2026-12-15': 5010, '2026-12-16': 5040, '2026-12-17': 5154, '2026-12-18': 5150, '2026-12-21': 5290, '2026-12-22': 5173, '2026-12-23': 5223, '2026-12-24': 5246 };
const ks = days.map(d => [d, last[d] || 5300]), ma20 = Math.round(ks.slice(-20).reduce((a, x) => a + x[1], 0) / 20).toLocaleString('en-US');
const day = { kr: { d: days.map(d => d.replace(/-/g, '')), c: { L: days.map((_, i) => (i > days.length - 9 ? 104700 : 87000)), N: days.map(() => 100) } }, us: { d: [], c: {} } };
const src = { ix: { kospi: ks, kosdaq: ks }, day, fish: null, alerts: [{ k: 'us10y', name: '미 10년물' }], flow: { head: '외국인 돈이 막 돌아오기 시작했어요', week: -2.23 }, rel: { CPI: { next: '2027-01-13' }, PCE: { next: null } } };
const pick = (cond, c = 'L') => [{ name: '보안', tone: 'up', cond, items: [{ mk: 'KR', c, n: 'LG씨엔에스' }] }];
const exp = good => [{ d: '2027-01-01', t: '韓 12월 수출입동향', good, w: '' }];
const op = (d, stance, b = {}) => ({ kind: 'daily', for_date: d, written_at: d + 'T00:00:00Z', stance, body: { say: '미 10년물 5% 위', picks: pick('20일선 눌림에서 조금'), sched: exp('일평균 51억 달러 이상: 유지'), ...b } });
const row = { for_date: '2026-12-26', written_at: '2026-12-26T01:00:00Z', body: { fixes: [{ id: 'price-gap', no: '겹침', t: '겹침', state: 'live', from: '2026-12-26' }, { id: 'x', no: '<b>반박', t: '고칠 말', state: 'live', from: '2026-12-26' }] } };
const run = (ops, r = row) => A.build({ ops, row: r, src, today: '2026-12-27', S: R.build(ops, src, '2026-12-27') });
const base = [op('2026-12-11', '비중 유지'), op('2026-12-12', '경계'), op('2026-12-22', '비중 유지', { sched: exp('일평균 54억 달러 이상: 유지') }), op('2026-12-25', '비중 유지'), op('2026-12-26', '비중 유지')];
const row3 = (a, n) => a.rows.find(r => r.name === n), ids = L => L.map(x => x.id), draft = body => A.draft({ stance: '비중 유지', body }, base, src, '2026-12-27', row);
const D1 = { say: '10년물', picks: pick('눌림에서'), top: { todo: ['보안: 가격 미정'] }, sched: exp('일평균 51억 달러 이상: 유지'), conds: [{ label: '경계로 복귀', items: [{ t: '코스피 20일선 아래 종가', ok: false, now: '5,246, 20일선 5,400 위' }] }] };
const D2 = { say: '10년물', picks: pick('90,000원까지 눌림에서'), sched: exp('일평균 51억 달러 이상: 유지').map(s => ({ ...s, w: '20일까지 실적이 나와 기준을 낮췄다' })), conds: [{ label: '경계로 복귀', items: [{ t: '코스피 20일선 아래 종가', ok: false, now: `5,246, 20일선 ${ma20} 위` }] }] };
const ans = (L, did = '반영') => L.map(id => ({ id, did, t: `${id} 고침` }));

test('오류, 모순, 지난 의견으로 나눈다. 화면끼리 어긋난 것은 상단 점검칩 몫', () => {
  const a = run(base);
  assert.deepEqual(a.rows.map(r => [r.name, ids(r.items)]), [['오류', []], ['모순', ['price-gap', 'line-moved']], ['지난 의견', ['chase', 'x']]]);
  assert.match(row3(a, '모순').items[0].no, /LG씨엔에스는 그보다 1\d% 위다. 3일째/); assert.match(row3(a, '모순').items[1].no, /54억 달러에서 51억 달러로/);
  assert.equal(a.old, true); assert.ok(a.rows.every(r => r.seen === null));
  assert.deepEqual(ids(A.screens(src)), ['flow-word', 'rel-blank']); assert.match(A.screens(src)[0].no, /2.2조를 팔았다/);
  assert.equal(a.past.v, '빗나감'); assert.match(a.past.text, /12\/12~12\/21 "경계". 5.4% 떨어진 다음 날 바꿨는데, 그 뒤 코스피가 4.5% 올랐다/);
  assert.match(row3(a, '지난 의견').items[0].no, /최근 판정을 바꾼 2번 모두/);
});
test('1차 → 점검 → 다시 쓰기: 볼 것을 받아 답하고 고쳐야 남은 것이 없다', () => {
  const one = draft(D1), L = ids(one.seen.list);
  assert.deepEqual(L, ['wrong-num', 'price-gap', 'line-moved', 'chase', 'x']); assert.ok(one.left.length);
  assert.deepEqual(ids(draft({ ...D2, seen: one.seen }).left), ['answers']);                             // 고쳤어도 답이 없으면 남는다
  assert.ok(ids(draft({ ...D1, seen: one.seen, fixes: ans(L) }).left).includes('wrong-num'));             // 답만 하고 안 고치면 남는다
  const two = draft({ ...D2, seen: one.seen, fixes: ans(L) }); assert.deepEqual(two.left, []); assert.deepEqual(two.seen, one.seen);
  assert.deepEqual(ids(A.draft({ stance: '비중 유지', body: { ...D2, say: '없음' } }, base, src, '2026-12-27', row).seen.list).includes('alert-missed'), true);
  assert.equal(A.draft({ stance: '경계', body: { say: '10년물', conds: [{ label: '비중 축소', items: [{ t: '가', ok: true }] }] } }, [], src, '2026-12-27').seen.list[0].id, 'cond-late');
});
test('보고 썼나: 항목마다 체크하고, 저장된 글을 다시 점검해 확인한다', () => {
  const seen = draft(D1).seen, L = ids(seen.list), go = b => run([...base, op('2026-12-27', '비중 유지', b)]);
  const ok = go({ ...D2, seen, fixes: ans(L) }); assert.equal(ok.cls, 'up'); assert.ok(ok.rows.every(r => r.seen === 'ok')); assert.equal(row3(ok, '모순').items[0].how, 'price-gap 고침');
  const lie = go({ ...D1, seen, fixes: ans(L) }); assert.equal(row3(lie, '모순').seen, 'part'); assert.equal(row3(lie, '오류').items[0].st, 'same'); assert.equal(row3(lie, '지난 의견').seen, 'ok');
  assert.equal(row3(go({ ...D2, seen, fixes: ans(L.slice(0, 4)) }), '지난 의견').items[1].st, 'miss');
  const none = go(D2); assert.equal(none.cls, 'dn'); assert.ok(none.rows.every(r => r.seen === 'no'));
  assert.ok(go({ ...D2, seen: { ...seen, list: seen.list.slice(1) }, fixes: ans(L) }).rows.every(r => r.seen === 'no'));   // 걸린 것을 빼고 적으면 도장이 안 맞는다
  const kept = go({ ...D1, seen, fixes: ans(L, '반영 안 함') }); assert.equal(row3(kept, '모순').items[0].st, 'no'); assert.equal(kept.cls, 'up');
  // 의견 뒤에 나온 토요일 반박은 다음 의견이 볼 것이다
  const more = run([...base, op('2026-12-27', '비중 유지', { ...D2, seen, fixes: ans(L) })], { ...row, body: { fixes: [...row.body.fixes, { id: 'y', no: '새 반박', t: '새로', state: 'live', from: '2026-12-27' }] } });
  assert.deepEqual([row3(more, '지난 의견').items.at(-1).st, more.cls], ['next', 'up']);
});
test('화면: 세 항목과 체크만, 글은 esc', () => {
  const h = V.layer(run(base)); assert.equal((h.match(/<section>/g) || []).length, 3); assert.match(h, /투자의견 점검/); assert.match(h, /&lt;b&gt;반박/); assert.doesNotMatch(h, /undefined|NaN|null|보고 썼음|다 돌았/);
  const seen = draft(D1).seen, k = V.layer(run([...base, op('2026-12-27', '비중 유지', { ...D2, seen, fixes: ans(ids(seen.list)) })])); assert.equal((k.match(/✓ 보고 썼음/g) || []).length, 3); assert.match(k, /price-gap 고침/); assert.doesNotMatch(k, /undefined|NaN|null/);
  assert.equal((V.layer(run([...base, op('2026-12-27', '비중 유지')])).match(/>안 보고 씀</g) || []).length, 3);
  assert.equal(V.layer(null), '');
});
