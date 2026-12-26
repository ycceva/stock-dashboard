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
const run = ops => A.build({ ops, row, src, today: '2026-12-27', S: R.build(ops, src, '2026-12-27') });
const base = [op('2026-12-11', '비중 유지'), op('2026-12-12', '경계'), op('2026-12-22', '비중 유지', { sched: exp('일평균 54억 달러 이상: 유지') }), op('2026-12-25', '비중 유지'), op('2026-12-26', '비중 유지')];

test('오류와 모순: 살 수 없는 조건, 기준 이동, 화면끼리 어긋남, 빈칸', () => {
  const a = run(base), g = id => a.bad.find(f => f.id === id);
  assert.deepEqual(a.bad.map(f => f.id), ['price-gap', 'line-moved', 'flow-word', 'rel-blank']);
  assert.match(g('price-gap').no, /LG씨엔에스는 그보다 1\d% 위다. 3일째/); assert.match(g('line-moved').no, /54억 달러에서 51억 달러로/);
  assert.match(g('flow-word').no, /2.2조를 팔았다/); assert.match(g('rel-blank').no, /\(PCE\)/);
});
test('지난 의견: 틀린 까닭은 크게 움직인 다음 날 따라 바꾼 것. 토요일 반박은 겹치면 하나로', () => {
  const a = run(base);
  assert.equal(a.past.v, '빗나감'); assert.match(a.past.text, /12\/12~12\/21 "경계". 5.4% 떨어진 다음 날 바꿨는데, 그 뒤 코스피가 4.5% 올랐다/);
  assert.match(a.judged[0].no, /최근 판정을 바꾼 2번 모두/); assert.deepEqual(a.judged.map(f => f.id), ['chase', 'x']);
});
test('저장 전 채점: 고친 초안은 걸리지 않고, 다음 날 고친 것으로 나온다', () => {
  const bad = { stance: '비중 유지', body: { picks: pick('눌림에서', 'L'), top: { todo: ['보안: 가격 미정'] }, conds: [{ label: '경계로 복귀', items: [{ t: '코스피 20일선 아래 종가', ok: false, now: '5,246, 20일선 5,400 위' }] }] } };
  assert.deepEqual(A.draft(bad, base, src, '2026-12-27').map(f => f.id), ['wrong-num', 'price-gap', 'alert-missed', 'answers']);
  const ok = { picks: pick('90,000원까지 눌림에서'), sched: exp('일평균 51억 달러 이상: 유지').map(s => ({ ...s, w: '20일까지 실적이 나와 기준을 낮췄다' })), conds: [{ label: '경계로 복귀', items: [{ t: '코스피 20일선 아래 종가', ok: false, now: `5,246, 20일선 ${ma20} 위` }] }], audited: '2026-12-26', fixes: ['price-gap', 'line-moved', 'chase', 'x'].map(id => ({ id, did: '반영', t: '했다' })) };
  assert.deepEqual(A.draft({ stance: '비중 유지', body: { say: '10년물', ...ok } }, base, src, '2026-12-27', row), []);
  const a = run([...base, op('2026-12-27', '비중 유지', ok)]);
  assert.deepEqual(a.fixed.map(f => f.id), ['price-gap', 'line-moved']); assert.equal(a.judged[1].did, '반영');
  assert.deepEqual(A.draft({ stance: '경계', body: { say: '10년물', conds: [{ label: '비중 축소', items: [{ t: '가', ok: true }] }] } }, [], src, '2026-12-27').map(f => f.id), ['cond-late']);
});
test('읽고 썼나: 답을 직전 채점과 맞춰 본다', () => {
  const ids = ['price-gap', 'line-moved', 'chase', 'x'], ans = L => L.map(id => ({ id, did: '반영', t: '가' })), r = b => run([...base, op('2026-12-27', '비중 유지', b)]).read, fix = { picks: pick('90,000원까지 눌림에서'), sched: [] };
  assert.deepEqual(run(base.slice(0, -1)).ask.map(x => x.id), ids);
  const ok = r({ ...fix, audited: '2026-12-26', fixes: ans(ids) }); assert.deepEqual([ok.st, ok.n, ok.did], ['ok', 4, 4]);
  const lie = r({ audited: '2026-12-26', fixes: ans(ids) }); assert.equal(lie.st, 'part'); assert.deepEqual(lie.same.map(x => x.id), ['price-gap', 'line-moved']);
  assert.deepEqual(r({ ...fix, audited: '2026-12-26', fixes: ans(['x']) }).miss.map(x => x.id), ['price-gap', 'line-moved', 'chase']);
  assert.equal(r({}).st, 'no'); assert.equal(r({ audited: '2026-12-25', fixes: ans(ids) }).st, 'no');
  const w = late => A.build({ ops: base, row, src, today: '2026-12-27', late, S: R.build(base, src, '2026-12-27') }).read.st; assert.deepEqual([w(false), w(true)], ['wait', 'none']);
  assert.equal(A.build({ ops: base, row, src, today: '2026-12-26', S: R.build(base, src, '2026-12-26') }).read.st, 'old');
  const late = { ...row, written_at: '2026-12-27T05:00:00Z' }; assert.ok(!A.asks(base, late, src, R.build(base, src, '2026-12-27'), '2026-12-27T00:00:00Z').some(x => x.id === 'x'));   // 의견보다 늦게 나온 반박은 묻지 않는다
});
test('화면: 물음 넷과 고칠 점만, 글은 esc', () => {
  const h = V.layer(run(base), { cls: 'up', probs: [] });
  assert.equal((h.match(/<section>/g) || []).length, 4); assert.match(h, /다 돌았음/); assert.match(h, /&lt;b&gt;반박/); assert.doesNotMatch(h, /undefined|NaN|null/);
  assert.match(V.layer(run(base), { cls: 'dn', probs: [{ name: '채널 정리', now: '마지막 정리 12/25', todo: '지금 실행' }] }), /1개 빠짐.*채널 정리: 마지막 정리/);
  assert.match(V.layer(run([...base, op('2026-12-27', '비중 유지')])), /안 읽고 씀.*읽었다는 답이 없음/);
  assert.equal(V.layer(null), '');
});
