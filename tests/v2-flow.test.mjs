// v2-call의 본체(flow.js) 시험: node --test tests/v2-flow.test.mjs. DB 대신 메모리. 진짜 표와 함수로 도는 시험은 저장소 밖에 있다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { flow } from '../supabase/functions/v2-call/flow.js';
const R = createRequire(import.meta.url), J = R('../v2/judge-core.js'), K = R('../v2/call-core.js');
const MEMO = '가족만남은 토요일 저녁이다';
function make(o = {}) {
  let t = '2027-01-05T23:40:00Z', n = 0; const DB = { calls: [], runs: [], obs: [], notes: [{ id: 'op_memo', content: MEMO }, { id: 'follow', content: JSON.stringify({ stocks: [{ n: 'LS ELECTRIC', c: '010120', s: '전력', memo: '조금씩만 담자고 했다' }] }) }], ...o };
  const day = (m, k, v, c) => { for (let i = 0; i < c; i++) DB.obs.push([k, J.lastSession(m, t, i), 1, v(i)]); };
  day('kr', 'kr.kospi', i => 5300 - i, 130); day('kr', 'kr.foreign', () => 1000, 130); day('kr', 'kr.vol', () => 1e5, 130); day('kr', 'kr.cap', () => 4e7, 130); day('us', 'us.sox', i => 9000 - i, 240); day('us', 'us.credit20', () => 0.5, 240); day('us', 'us.y10', i => 4.5 + i / 1e3, 420); day('us', 'us.hy', () => 3, 420);
  const run = (s, d) => DB.runs.find(r => r.step === s && r.for_date === d);
  const store = { snapshot: async u => ({ upto: u ?? DB.obs.length, at: t, seen: '2027-01-05T23:24:00Z', rows: DB.obs.slice(0, u ?? DB.obs.length) }), notes: async () => DB.notes, entries: async () => [{ macro: '', company: null, top_pick: '' }],
    log: async (for_date, step, ok, detail) => { if (step === 'send' && run('send', for_date)) return null; const id = 'r' + n++; DB.runs.unshift({ id, for_date, step, ok, detail, at: t }); return id; }, run: async id => DB.runs.find(r => r.id === id) || null, runs: async () => DB.runs,
    calls: async () => JSON.parse(JSON.stringify(DB.calls)).sort((a, b) => b.for_date.localeCompare(a.for_date) || a.stage.localeCompare(b.stage)),
    save: async c => {   // v2_save의 마무리 권한과 같은 규칙
      const id = `${c.for_date}|${c.kind}|${c.stage}`; if (DB.calls.some(x => x.id === id)) return { had: true, late: false };
      if (c.stage === 'final') { const s = run('send', c.for_date), f = c.rebut.fail; if (s ? s.id !== c.token && !(f && Date.parse(t) - Date.parse(s.at) > 18e5) : !(f && run('block', c.for_date))) throw new Error('마무리할 수 없다'); }
      DB.calls.push({ id, ...JSON.parse(JSON.stringify(c)), late: false }); return { had: false, late: false };
    } };
  return { DB, go: flow(store, J, K, () => t), set: x => { t = x; } };
}
const body = { weight: '유지', act: '산다', cond: '조건이 깨지면 다시 본다', why: '{foreign20}로 돌아섰다', market: '{kospi}이 기준선 위다', next: '1/7 실적을 본다', weightWhy: '세 조건이 모두 맞는다', risk: '외국인이 돌아서면 틀린다', issue: { q: '외국인이 계속 살까?', answer: '그렇다고 본다', go: ['{foreign20}이다'], stop: ['{y10}이 부담이다'], where: '1/13 미국 물가' }, ext: [] }, prompt = '2027-01-02.6';
const rebut = { verdict: '대체로 맞다', list: [{ said: '조건', flaw: '기준이 모호하다', fix: '분명히', weight: '큼' }] }, did = [{ did: '고침', note: '기준을 분명히 했다' }], b2 = { ...body, cond: '{y10line}을 넘으면 다시 본다' };
const draft = async w => { const r = await w.go({ do: 'read' }); assert.equal(r.judge.kr.raw.unknown.join(), 'cut'); const g = await w.go({ do: 'weigh', ref: r.ref, weight: body.weight, crash: null }); assert.deepEqual([g.entry, g.act.includes(body.act), g.need], ['허용', true, undefined]); const d = await w.go({ do: 'draft', ref: r.ref, prompt, body }); assert.equal(d.bad, undefined); return d; };
const send = async (w, id) => { const s = await w.go({ do: 'send', id }); assert.ok(s.text?.startsWith(K.HEADER)); return s.token; }, end = (w, id, token, o = {}) => w.go({ do: 'final', id, token, body: b2, rebut, did, ...o });

test('한 번에 끝까지: 읽기 → 1차 → 보낼 글 → 마지막. 끝난 뒤에는 더 할 일이 없다', async () => {
  const w = make(), d = await draft(w), k = await send(w, d.id), f = await end(w, d.id, k); assert.deepEqual([f.ok, f.entry, f.act], [true, '허용', '산다']); assert.equal(w.DB.calls.length, 2); assert.deepEqual(w.DB.calls[0].state.facts, w.DB.calls[1].state.facts);
  assert.equal((await w.go({ do: 'read' })).done, true); assert.equal((await end(w, d.id, k)).had, true); assert.equal(w.DB.calls.length, 2); assert.equal((await w.go({ do: 'x' })).ok, false); assert.equal((await w.go({ do: 'constructor' })).ok, false);
});
test('읽은 뒤에 들어온 자료는 1차에도 마지막에도 섞이지 않는다', async () => {
  const w = make(), r = await w.go({ do: 'read' }), add = v => w.DB.obs.push(['kr.kospi', '2027-01-05', w.DB.obs.length, v]); add(100); const d = await w.go({ do: 'draft', ref: r.ref, prompt, body }); add(200); await end(w, d.id, await send(w, d.id)); assert.deepEqual(w.DB.calls.map(c => c.state.facts.kospi.v), [5300, 5300]);
});
test('메모와 겹친 글은 저장도, 되돌려주기도, 보내기도 하지 않는다. 오류에도 나오지 않는다', async () => {
  const w = make(), r = await w.go({ do: 'read' }); for (const o of [{ why: `{foreign20}. ${MEMO}` }, { why: `종가 < 기준선. ${MEMO}. 지수 > 기준선` }, { 가족만남은: '토요일' }, { why: `{${MEMO}}` }, { act: MEMO }, { crash: { name: MEMO } }]) { const x = await w.go({ do: 'draft', ref: r.ref, prompt, body: { ...body, ...o } }); assert.equal(x.ok, false); assert.ok(!JSON.stringify(x).includes('가족')); } assert.equal(w.DB.calls.length, 0);
  const d = await draft(w), k = await send(w, d.id), y = await end(w, d.id, k, { did: [{ did: '고침', note: '조금씩만 담자고 했다는 것을 더했다' }] }); assert.equal(y.ok, false); assert.equal(w.DB.calls.length, 1); assert.equal((await end(w, d.id, k)).ok, true);
  for (const notes of [[], [{ id: 'follow', content: '{' }]]) { const v = make({ notes }), q = await v.go({ do: 'read' }); assert.match((await v.go({ do: 'draft', ref: q.ref, prompt, body })).bad.join(), /맞대어 보지 못함/); }   // 메모를 못 읽으면 통과가 아니다
});
test('1차 뒤에 같은 메모가 생기면 글을 보여 주지도 보내지도 않지만 마무리는 된다. 코드의 정해진 말은 메모와 같아도 막지 않는다', async () => {
  const w = make(), d = await draft(w); w.DB.notes[0].content = '조건이 깨지면 다시 본다'; const z = (await w.go({ do: 'read' })).resume; assert.deepEqual([z.body, z.lines, z.hidden], [undefined, undefined, true]); assert.deepEqual(await w.go({ do: 'send', id: d.id }), { ok: false, fail: 'blocked' }); assert.equal((await w.go({ do: 'final', id: d.id, rebut: { fail: 'blocked' } })).ok, true);
  w.set('2027-01-06T23:40:00Z'); assert.deepEqual((await w.go({ do: 'read' })).last, { for_date: '2027-01-06', hidden: true });
  const c = make({ notes: [{ id: 'op_memo', content: '판단 보류<br>오늘의 판정<br>급락 신호' }, { id: 'follow', content: '{"stocks":[]}' }] }); await send(c, (await draft(c)).id);
});
test('보낼 글은 하루에 한 번만 내주고, 받은 쪽만 마무리한다. 답을 잃어버리면 30분 뒤에 닫는다', async () => {
  const w = make(), d = await draft(w), L = await Promise.all([1, 2, 3].map(() => w.go({ do: 'send', id: d.id }))), s = L.find(x => x.text); assert.deepEqual([L.filter(x => x.text).length, L.filter(x => x.busy).length], [1, 2]); assert.ok((await w.go({ do: 'read' })).busy);
  await assert.rejects(w.go({ do: 'final', id: d.id, rebut: { fail: 'lost' } }), /마무리할 수 없다/); assert.equal((await end(w, d.id, s.token)).ok, true); assert.equal(w.DB.calls.length, 2);
  const v = make(), e = await draft(v); await assert.rejects(v.go({ do: 'final', id: e.id, rebut: { fail: 'noanswer' } }), /마무리할 수 없다/); await send(v, e.id); v.set('2027-01-06T00:11:00Z'); const r = (await v.go({ do: 'read' })).resume; assert.deepEqual([r.next, r.fail], ['final', 'lost']); assert.deepEqual(await v.go({ do: 'send', id: e.id }), { ok: false, fail: 'lost' });
  assert.equal((await v.go({ do: 'final', id: e.id, rebut: { fail: 'lost' } })).ok, true); assert.deepEqual(v.DB.calls[1].body, v.DB.calls[0].body);
});
test('밤을 넘기면 전날 글부터 마무리하고, 그다음 오늘 것을 쓴다. 되돌린 글은 다시 보내지 않는다', async () => {
  const w = make(), d = await draft(w), ref = w.DB.runs.at(-1).id; w.set('2027-01-06T23:40:00Z'); const r = (await w.go({ do: 'read' })).resume; assert.deepEqual([r.id, r.next], ['2027-01-06|day|draft', 'send']); assert.equal((await end(w, d.id, await send(w, d.id))).ok, true); assert.equal(w.DB.calls[1].for_date, '2027-01-06'); assert.equal(w.DB.calls[1].cutoff, w.DB.calls[0].cutoff);
  const n = await w.go({ do: 'read' }); assert.deepEqual([n.today, n.last.for_date], ['2027-01-07', '2027-01-06']); assert.equal((await w.go({ do: 'draft', ref, prompt, body })).ok, false);   // 어제 읽은 것으로는 오늘 글을 쓸 수 없다
  const v = make(), e = await draft(v); v.DB.calls[0].restored = true; assert.deepEqual(await v.go({ do: 'send', id: e.id }), { ok: false, fail: 'blocked' });
});
test('점검에 걸린 글은 저장하지 않는다. 자료가 하나도 없으면 시작하지 않는다', async () => {
  const w = make(), r = await w.go({ do: 'read' }); for (const o of [{ why: '12조 원 샀다' }, { act: '줄인다' }, { issue: null }]) assert.equal((await w.go({ do: 'draft', ref: r.ref, prompt, body: { ...body, ...o } })).ok, false); for (const q of [{ ref: null, prompt }, { ref: r.ref, prompt: '' }, { ref: r.ref, prompt: MEMO }]) assert.equal((await w.go({ do: 'draft', ...q, body })).ok, false); assert.equal(w.DB.calls.length, 0);
  const z = make(); z.DB.obs.length = 0; assert.match((await z.go({ do: 'read' })).bad[0], /하나도 없다/);
});
test('비중과 급락 이름을 정하면 고를 수 있는 할 일이 나온다. 그대로 쓴 글은 통과하고, 아무것도 저장하지 않는다', async () => {
  const w = make(), r = await w.go({ do: 'read' }), n = w.DB.runs.length, g = (weight, crash = null, ref = r.ref) => w.go({ do: 'weigh', ref, weight, crash }); assert.equal(r.judge.kr.entry, '미확정');
  assert.deepEqual((await g('유지')).act, ['산다', '골라서 산다', '사지 않는다']); assert.deepEqual([(await g('축소')).entry, (await g('축소')).act, (await g('축소')).by], ['중단', ['사지 않는다', '줄인다'], ['비중 축소']]); assert.deepEqual([(await g('보류')).entry, (await g('유지', '무너지는 중')).entry, (await g('확대', '무너지는 중')).moved], ['미확정', '중단', '확대|중단']);
  for (const x of [await g('늘림'), await g('유지', MEMO), await g('유지', null, 'r99')]) { assert.equal(x.ok, false); assert.ok(!JSON.stringify(x).includes('가족')); } assert.deepEqual([w.DB.runs.length, w.DB.calls.length], [n, 0]);
  for (const weight of ['확대', '유지', '축소', '보류']) for (const crash of [null, '흔들림', '무너지는 중']) for (const act of K.ACTS) { const q = await g(weight, crash), v = make(), z = await v.go({ do: 'read' }), d = await v.go({ do: 'draft', ref: z.ref, prompt, body: { ...body, weight, act, ...(crash ? { crash: { name: crash, why: '연기금이 받고 있다', against: '외국인이 계속 판다' } } : {}) } }); assert.equal(d.ok, q.act.includes(act), `${weight} ${crash} ${act} ${d.bad}`); }
  const o = w.DB.obs.filter(x => x[0] === 'kr.kospi'); o.at(-1); o[50][3] = 7000; assert.equal((await g('유지')).need, '급락 이름을 골라야 한다'); assert.equal((await g('유지', '흔들림')).need, undefined);
});
test('규칙이 바뀌기 전의 1차 글은 잇지도 보내지도 않는다. 그날은 비우고 다음 날은 새로 쓴다', async () => {
  const w = make(), d = await draft(w); w.DB.calls[0].rules = '2027-01-02.3'; assert.match((await w.go({ do: 'read' })).bad[0], /규칙이 바뀌었다/); const s = await w.go({ do: 'send', id: d.id }); assert.deepEqual([s.ok, s.text], [false, undefined]); assert.equal(w.DB.runs.some(r => r.step === 'send'), false); assert.match((await w.go({ do: 'final', id: d.id, rebut: { fail: 'lost' } })).bad[0], /규칙이 바뀌었다/);
  w.set('2027-01-06T23:40:00Z'); const r = await w.go({ do: 'read' }); assert.deepEqual([r.ok, r.resume, r.today], [true, undefined, '2027-01-07']);
});
