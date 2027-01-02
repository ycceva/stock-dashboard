// 새 시스템의 한 줄기 시험: node --test tests/v2-strand.test.mjs (모두 지어낸 자료). DB 표의 시험은 저장소 밖에 있다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import * as P from '../supabase/functions/v2-collect/parse.js';
const R = createRequire(import.meta.url), J = R('../v2/judge-core.js'), K = R('../v2/call-core.js');
const T3 = [true, false, null], CUT = '2027-03-10T23:30:00Z';   // 한국 3/11(목) 08:30
const back = (m, n, cut = CUT) => { const L = []; for (let i = 0; i < n; i++) L.unshift(J.lastSession(m, cut, i)); return L; };
const row = (k, d, v, o = {}) => ({ k, period: d, rev: 1, v, ...o });
const kr = back('kr', 260), us = back('us', 420), month = n => { const t = new Date(Date.UTC(2027, 0 - n, 1)); return t.toISOString().slice(0, 10); };
// 모두 좋은 시장: 코스피는 오르고, 외국인은 사고, 금리와 신용은 편하다
function world(o = {}) {
  const f = { ks: i => 5000 + i, fo: () => 1000, cap: () => 4e7, sox: i => 1000 + i, cr: () => 0.5, y: i => 4.5 - i / 1e4, hy: () => 3, ...o };
  return [...kr.flatMap((d, i) => [row('kr.kospi', d, f.ks(i)), row('kr.foreign', d, f.fo(i)), row('kr.cap', d, f.cap(i)), row('kr.vol', d, 1e5)]), ...us.flatMap((d, i) => [row('us.sox', d, f.sox(i)), row('us.credit20', d, f.cr(i)), row('us.y10', d, f.y(i)), row('us.hy', d, f.hy(i))])].filter(r => r.v != null);
}
const at = (w, ai = { weight: '유지' }, prev = null) => J.judge(w, CUT, ai, prev), lastK = kr.length - 1, lastU = us.length - 1;

test('진입 상태: 멈춤 사유와 세 조건의 모든 경우가 한 상태에만 들어가고, 켜졌거나 모르는 사유가 있으면 열리지 않는다', () => {
  let n = 0; const all = k => (k ? all(k - 1).flatMap(a => T3.map(x => [...a, x])) : [[]]);
  for (const a of all(7)) {
    const s = a.slice(0, 4), c = a.slice(4), e = J.entry(s.map((on, i) => ({ k: 's' + i, on })), c.map((ok, i) => ({ k: 'c' + i, ok }))); n++;
    const want = s.includes(true) ? '중단' : s.includes(null) ? '미확정' : c.includes(false) ? '선별' : c.includes(null) ? '미확정' : '허용'; assert.equal(e.st, want);
    if (e.share != null) assert.ok(Math.abs(e.share * e.by.length - 1) < 1e-3); if (a.includes(null)) assert.equal(e.share, null);   // 모르는 값이 끼면 몫을 나누지 않는다
  }
  assert.equal(n, 2187);
});
test('비중×진입 16칸: 쓸 수 있는 칸 10, 나머지는 한 번에 쓸 수 있는 칸으로 간다', () => {
  let ok = 0; for (const w of J.WEIGHTS) for (const e of ['허용', '선별', '중단', '미확정']) { const m = J.mix(w, e); if (!m.moved) ok++; assert.equal(J.mix(m.weight, m.entry).moved, null, `${w}|${e}`); }
  assert.equal(ok, 9); assert.equal(J.mix('축소', '선별', true).moved, null);   // 열째 칸(축소·선별)은 승인된 예외일 때만
  assert.deepEqual(J.mix('확대', '중단'), { weight: '유지', entry: '중단', moved: '확대|중단' });
});
test('메모리 국면: 수요·재고·이익의 64가지가 직전 국면마다 한 국면에만 들어간다', () => {
  const V = ['개선', '보합', '악화', null], seen = {};
  for (const ph of [undefined, '진입', '확산', '꺾임', '위축', '바닥 후보']) for (const D of V) for (const S of V) for (const E of V) { const r = J.phase(D, S, E, { ph, D: '개선', S: '개선' }); assert.ok(['판단 보류', '확산', '진입', '꺾임', '위축', '바닥 후보', '혼조'].includes(r.ph)); if (r.ph === '혼조') assert.ok(r.name && r.next); seen[`${D}${S}${E}${ph}`] = r.ph; }
  assert.equal(seen['개선개선개선undefined'], '확산'); assert.equal(J.phase('개선', '개선', '개선', {}).ph, '진입'); assert.match(J.phase('개선', '개선', null).note, /실적 미확인/);
  assert.equal(seen['악화악화null진입'], '꺾임'); assert.equal(seen['악화악화nullundefined'], '위축'); assert.equal(seen['악화개선nullundefined'], '판단 보류'); assert.equal(J.phase('악화', '개선', '개선').name, '수요가 먼저 꺾임'); assert.equal(seen['보합개선null꺾임'], '바닥 후보'); assert.equal(seen['보합개선null진입'], '혼조');
  assert.deepEqual([J.dir(0.04), J.dir(-0.04), J.dir(1e-12), J.dir(-2, -1), J.dir(null)], ['개선', '악화', '보합', '개선', null]);   // 부호 그대로
});
test('세 조건이 모두 맞으면 허용, 하나씩 어긋나면 선별', () => {
  const s = at(world()); assert.equal(s.kr.entry, '허용'); assert.deepEqual(s.late.map(x => x.n), ['반도체 수출물량지수', '전자업종 재고지수', 'SK하이닉스 영업이익률']);
  for (const [o, k] of [[{ ks: i => 5000 - (i > lastK - 3 ? 300 : 0) }, 'kospi60'], [{ fo: i => (i > lastK - 20 ? -100 : 1000) }, 'foreign20'], [{ y: i => (i === lastU ? 5 : 6) }, 'y10']]) { const r = at(world(o)); assert.equal(r.kr.entry, '선별', k); assert.deepEqual(r.kr.raw.by, [k]); }   // 10년물 꼭 5%는 미만이 아니다
  assert.equal(at(world(), {}).kr.entry, '미확정');   // 비중을 정하기 전에는 열리지 않는다
});
test('빠지거나 낡은 자료는 모름이 되고, 좋음으로도 나쁨으로도 치지 않는다', () => {
  for (const [o, k] of [[{ ks: i => (i === lastK ? null : 5000 + i) }, 'kospi60'], [{ fo: i => (i === lastK ? null : 1000) }, 'foreign20'], [{ y: i => (i > lastU - 2 ? null : 4.5) }, 'y10']]) { const r = at(world(o)); assert.equal(r.kr.conds.find(c => c.k === k).ok, null, k); assert.equal(r.kr.entry, '미확정', k); assert.ok(r.late.length > 3); }
  assert.equal(at(world({ y: i => (i === lastU ? null : 4.5 - i / 1e4) })).kr.entry, '허용');   // 10년물은 하루 늦어도 된다
  assert.equal(at([]).kr.entry, '미확정'); assert.equal(at(world({ fo: i => (i === lastK ? null : -1e5), sox: i => 2000 - i })).crash.warn, null);
  const s = at(world({ sox: () => null })); assert.equal(s.crash.p, null); assert.equal(s.crash.warn, false);   // 하나를 몰라도 나머지 둘이 꺼져 있으면 경고는 꺼진 것이 확실하다
});
test('이어진 날 가운데 하루가 비면 그 값은 모름이다. 남은 줄을 당겨 세지 않는다', () => {
  for (const [o, k] of [[{ ks: i => (i === lastK - 1 ? null : 5000 + i) }, 'kr.kospi'], [{ fo: i => (i === lastK - 1 ? null : 1000) }, 'kr.foreign'], [{ sox: i => (i === lastU - 1 ? null : 1000 + i) }, 'us.sox']]) { const r = at(world(o)); assert.ok(r.late.some(x => x.k === k && /비었다/.test(x.why)), k); if (k !== 'us.sox') assert.equal(r.kr.entry, '미확정'); else assert.equal(r.crash.p, null); if (k === 'kr.foreign') assert.equal(r.crash.in8, undefined); }
  const hol = kr[lastK - 5], w = at(world().filter(r => !(r.k.startsWith('kr.') && r.period === hol))); assert.equal(w.kr.entry, '미확정'); assert.ok(w.late.some(x => x.why.includes(hol) && /휴장이면/.test(x.why)));   // 모든 자료원이 함께 비어도 휴장으로 여기지 않고, 어느 날인지 알린다
  assert.ok(at([...world(), row('kr.kospi', '2027-03-01', 1)]).late.some(x => /휴장으로 아는/.test(x.why)));
});
test('아직 끝나지 않은 장과 앞날의 값은 없는 것과 같다. 판이 여럿이면 마지막 판을 쓴다', () => {
  const d = kr[lastK], w = [...world(), row('kr.kospi', '2027-03-11', 100), row('kr.kospi', '2027-03-12', 9000)]; assert.equal(at(w).facts.kospi.v, 5000 + lastK);
  const r = at([...world(), row('kr.kospi', d, 100, { rev: 2 })]); assert.equal(r.facts.kospi.v, 100); assert.equal(r.facts.kospi.from[0], `kr.kospi|${d}|2`);
});
test('휴장과 장 마감: 마지막으로 끝난 장을 바르게 찾는다', () => {
  assert.equal(J.lastSession('kr', '2027-01-01T23:38:00Z'), '2026-12-30'); assert.equal(J.lastSession('us', '2027-01-01T23:38:00Z'), '2026-12-31');
  assert.equal(J.lastSession('kr', '2027-03-10T06:44:00Z'), '2027-03-09'); assert.equal(J.lastSession('kr', '2027-03-10T06:45:00Z'), '2027-03-10'); assert.equal(J.lastSession('us', '2027-03-09T21:14:00Z'), '2027-03-08'); assert.equal(J.lastSession('us', '2027-03-09T21:15:00Z'), '2027-03-09'); assert.equal(J.lastSession('us', '2027-06-09T20:30:00Z'), '2027-06-09');   // 서머타임에는 한 시간 이르다
  assert.equal(J.opensFor('2027-02-06'), '2027-02-10T00:00:00.000Z'); assert.equal(J.opensFor('2027-01-05'), '2027-01-05T00:00:00.000Z'); assert.equal(J.nextOpen('2027-01-05T00:00:00Z'), '2027-01-06T00:00:00.000Z');   // 설 연휴를 건너 수요일 assert.equal(J.lastSession('us', '2027-03-08T00:00:00Z'), '2027-03-05');
});
test('급락 경고는 셋 중 둘부터. 비율은 켜진 수의 표에서, 남은 거리는 빠질 날까지 넣어 계산한다', () => {
  const two = at(world({ fo: i => (i > lastK - 20 ? -6000 : 0), sox: i => 2000 - i })); assert.equal(two.crash.warn, true); assert.equal(two.crash.p, 31); assert.equal(two.kr.entry, '중단'); assert.deepEqual(two.kr.raw.by, ['warn']);
  const edge = v => at(world({ fo: () => v })).crash.sig[0].on; assert.equal(edge(-6000), true); assert.equal(edge(-5999), false);   // 20 × 6000 = 12만 억 = 시총 4천만 억의 꼭 0.3%
  const n = at(world({ fo: i => (i === lastK - 19 ? 10000 : i > lastK - 19 ? -6000 : 0) })).crash; assert.equal(n.sig[0].on, false); assert.equal(n.next.need, -120000 + 19 * 6000); assert.equal(n.next.drop[1], 10000);
  assert.deepEqual([n.in2.sep, n.in8.sep, n.in8.N], [60, 15, 113]); const A = J.ahead([...Array(119).fill(0), -130000], 4e7, [true, false], 2); assert.deepEqual([A.N, A.hit, A.off], [119, 119, 0]); const B = J.ahead(Array(120).fill(0), 4e7, [true, false], 20); assert.deepEqual([B.hit, B.off, B.N, B.pct], [0, 101, 101, false]); assert.equal(J.ahead(Array(119).fill(0), 4e7, [true, false], 2), null);
  const C = J.ahead([...Array(118).fill(0), -130000, 0], 4e7, [true, false], 2); assert.deepEqual([C.N, C.hit, C.off], [119, 119, 0]);
});
test('10년물의 새 고점과 하이일드로는 멈추지 않는다. 하이일드는 늦거나 없어도 판정이 그대로다', () => {
  for (const hy of [() => 3, () => 9, () => null, i => (i > lastU - 9 ? null : 3)]) { const s = at(world({ y: i => (i > lastU - 5 ? 4.9 : 4), hy })); assert.equal(s.kr.entry, '허용'); assert.deepEqual(s.kr.stops.map(x => x.k), ['warn', 'falling', 'cut']); }
  const s = at(world({ y: () => 5.2, hy: () => 9 })); assert.equal(s.kr.entry, '선별'); assert.deepEqual(s.kr.raw.by, ['y10']); assert.equal(s.facts.hy.t, '9.00%p'); assert.equal(s.facts.y10line.t, '5%');   // 금리는 5% 조건으로만 본다
  // 지운 규칙을 글로 되살리지 못한다
  const N = at(world()), ext = (n, v) => [{ k: 'x1', n, v, src: 'FRED', d: '2027-01-05' }], no = (o, re) => assert.match(K.audit({ ...body, ext: [], next: '1/7 실적을 본다', ...o }, N, T).bad.join(), re);
  for (const n of ['하이일드 기준', '미국 하이 일드 경계선', 'High Yield 문턱', '투기등급 가산금리', '미국 10년물의 최근 1년 고점', '돈줄 위험 선']) no({ ext: ext(n, '4.5%p'), why: '{x1} 아래다' }, /판정 기준이 아니다/);
  no({ why: '돈줄 위험이 풀렸다' }, /없어진 규칙/); no({ cond: '{hy}가 더 오르면 멈춘다' }, /참고값/); no({ cond: '하이일드가 더 오르면 멈춘다' }, /참고값/);
  for (const n of ['고수익채권 가산금리 기준', '미국 HY OAS 경계선', '미 국채 십년물 최근 한 해 고점']) no({ ext: ext(n, '4.5%p'), why: '{x1} 아래다' }, /판정 기준이 아니다/);
  for (const cond of ['미국 고수익 회사채 가산금리가 더 오르면 다시 본다', '미국 10년물이 지난 한 해 고점을 넘으면 다시 본다', '{y10}이 최근 고점을 넘으면 다시 본다']) no({ cond }, /참고값/);
  for (const cond of ['정크 회사채 이자가 뛰면 새 매수를 멈춘다', '장기 금리가 지난해 꼭대기를 넘으면 신규 진입을 중단한다', '돈이 마르면 사지 않는다', '신용이 풀리면 매수를 재개한다', '원화가 약해질 때는 새로 사기를 막는다', '미국 10년물이 {y10line} 아래로 내려오면 새로 사기를 다시 연다', '외국인이 돌아오면 다시 산다']) no({ cond }, /멈춤 사유/);
  for (const cond of ['1/7 국내 회사채의 투기등급 강등 건수가 늘면 다시 본다', '급락 경고가 켜지면 새로 사기를 멈춘다', '멈춤 사유가 풀리면 다시 본다', '{y10line} 아래로 내려오면 비중을 다시 정한다', '삼성전자가 감산을 중단하면 다시 본다', '외국인이 {crashNeed}를 넘게 사지 않으면 급락 신호를 다시 본다', '비중 축소가 풀리면 새로 산다', '급락 경고가 꺼지면 새로 사기를 다시 연다']) assert.deepEqual(K.audit({ ...body, ext: [], next: '1/7 실적을 본다', cond }, N, T).bad, [], cond);
 assert.deepEqual(K.audit({ ...body, ext: [], next: '1/7 실적을 본다', why: '{hy}라 신용은 편하다' }, N, T).bad, []);
  const was = { kr: { stops: [{ k: 'money', n: '돈줄 위험', on: true, id: 'money|2027-01-04' }] } }; assert.deepEqual(at(world(), { weight: '유지' }, was).kr.freed.map(x => x.now), ['규칙이 없어짐']);
  for (const k of ['moneyLevel', 'hyline', 'y10peak']) assert.equal(s.facts[k], undefined);
});
test('10% 넘게 빠졌으면 급락 판단이 있어야 열린다. 무너지는 중이면 멈춘다', () => {
  const w = world({ ks: i => (i === lastK - 50 ? 6000 : 5000 + i) }); assert.equal(at(w).kr.must, true); assert.equal(at(w).kr.entry, '미확정'); assert.equal(at(w, { weight: '유지', crash: '흔들림' }).kr.entry, '허용'); const bad = at(w, { weight: '유지', crash: '무너지는 중' }); assert.deepEqual(bad.kr.raw.by, ['falling']);
  assert.equal(at(world(), { weight: '유지' }, bad).kr.entry, '중단'); assert.equal(at(world(), { weight: '유지' }, bad).kr.stops[1].since, '2027-03-11'); const ok = at(w, { weight: '유지', crash: '회복 시도' }, bad); assert.equal(ok.kr.entry, '허용'); assert.deepEqual(ok.kr.freed.map(x => [x.n, x.now]), [['무너지는 중', '풀림']]);   // 이름을 안 적은 것은 풀린 것이 아니다
  const ten = c => at(world({ ks: i => (i === lastK - 50 ? 6000 : i === lastK ? c : 5250) })).kr.must; assert.deepEqual([ten(5400), ten(5400.01)], [true, false]);   // 꼭 −10%부터
  const c = at(world(), { weight: '축소' }); assert.equal(c.kr.entry, '중단'); assert.deepEqual(c.kr.raw.by, ['cut']);
  // 축소 뒤의 보류는 풀린 것이 아니다. 유지로 돌아온 날 풀린다
  const h = at(world(), { weight: '보류' }, c); assert.deepEqual([h.kr.entry, h.kr.freed.length, h.kr.stops[2].since], ['중단', 0, c.kr.stops[2].since]); assert.deepEqual(at(world(), { weight: '유지' }, h).kr.freed.map(x => [x.n, x.now]), [['비중 축소', '풀림']]); assert.equal(at(world(), { weight: '보류' }).kr.entry, '미확정');
});
test('메모리: 출하와 재고가 없으면 판단 보류이고, 반도체 전체 숫자로 대신하지 않는다', () => {
  const w = world(); for (let i = 1; i <= 16; i++) w.push(row('kr.exvol.semi', month(i), 200 - i), row('kr.stock.elec', month(i), 100)); const s = at(w); assert.equal(s.memory.ph, '판단 보류'); assert.ok(s.facts.semiVol); assert.deepEqual(s.missing, ['메모리 출하량', '메모리 재고량']);
  for (let i = 1; i <= 20; i++) w.push(row('mem.ship', month(i), 200 - i), row('mem.stock', month(i), 100 + i)); assert.equal(at(w).memory.ph, '진입'); assert.match(at(w).memory.note, /실적 미확인/);
  // 지난 달의 국면은 그때 알려진 이익으로 잇는다: 11월 수요·재고·이익이 나빠 위축 → 12월 수요 보합, 재고 개선 → 바닥 후보
  const O = { 'mem.ship': [...Array(15)].map((_, i) => ['2025-10-01', i]).map(([, i]) => { const d = new Date(Date.UTC(2025, 9 + i, 1)).toISOString().slice(0, 10); return [d, i < 12 ? 100 : [100, 70, 130][i - 12]]; }), 'mem.stock': [...Array(15)].map((_, i) => [new Date(Date.UTC(2025, 9 + i, 1)).toISOString().slice(0, 10), i < 12 ? 100 : 90]), 'kr.opm.hynix': [['2025-07-01', 20], ['2026-07-01', 10]] };
  O['mem.ship'].unshift(['2025-08-01', 100], ['2025-09-01', 100]); O['mem.stock'].unshift(['2025-08-01', 100], ['2025-09-01', 100]); const m = J.memory(O, {}); assert.deepEqual([m.prev, m.D, m.S, m.ph], ['위축', '보합', '개선', '바닥 후보']);
  assert.equal(J.profitAt([['2025-07-01', 20], ['2026-07-01', 10]], '2026-11-14'), null); assert.equal(J.profitAt([['2025-07-01', 20], ['2026-07-01', 10]], '2026-11-15'), -10); assert.equal(J.profitAt([['2025-04-01', 10], ['2025-07-01', 20], ['2026-04-01', 15], ['2026-07-01', 10]], null), -10);   // 지금은 받은 마지막 분기끼리 견준다
  assert.equal(J.yoy3([...Array(15)].map((_, i) => [month(15 - i), i === 5 ? null : 1]).filter(x => x[1] != null && x[0] !== month(2))), null);   // 석 달 가운데 한 달이 빠지면 모름
});

const body = { weight: '유지', act: '산다', cond: '조건이 깨지면 다시 본다', why: '{foreign20}로 돌아섰다', market: '{kospi}이 {kospi60} 위다', next: '1/7 실적이 {x1}을 넘는지 본다', weightWhy: '세 조건이 모두 맞는다', risk: '외국인이 돌아서면 틀린다', issue: { q: '외국인이 계속 살까?', answer: '그렇다고 본다', go: ['{foreign20}이다'], stop: ['{y10}이 부담이다'], where: '1/13 미국 물가' }, ext: [{ k: 'x1', n: '삼성전자 4분기 영업이익 예상', v: '127.0조 원', src: '증권사 평균', d: '2026-12-31' }] }, T = '2027-03-11';
test('글의 점검: 값은 이름과 함께 코드가 채우고, 지어낸 숫자와 판정에 어긋나는 할 일은 막는다', () => {
  const S = at(world()), A = K.audit(body, S, T), line = n => A.lines.find(x => x[0] === n)[1]; assert.deepEqual(A.bad, []); assert.equal(line('결론'), '오늘은 새로 산다'); assert.match(line('가진 것'), /^그대로 둔다.*관심을 거둔/); assert.equal(line('시장'), '코스피 5,259가 코스피 60일선 5,230 위다'); assert.match(line('다음'), /삼성전자 4분기 영업이익 예상 127\.0조 원을/); assert.match(line('메모리'), /^판단 보류/); assert.ok(A.used.some(x => x.k === 'kospi' && x.line === '시장') && A.unused.includes('hy'));
  const no = (o, re, s = S) => assert.match(K.audit({ ...body, ...o }, s, T).bad.join(' / '), re), i = o => ({ issue: { ...body.issue, ...o } }), x = o => ({ ext: [{ ...body.ext[0], ...o }] });
  no({ why: '외국인이 12조 원 샀다' }, /왜: 숫자를/); no({ why: '금리가 5% 아래다' }, /왜: 숫자를/); no({ why: '오른 비율은 1/2%다' }, /숫자/); no({ why: "지금 {nothing}이다" }, /오늘 자료에 없는/); no({ cond: '' }, /조건: 비어/); no(i({ stop: [''] }), /꺾인다는 근거/); no(i({ go: [null] }), /이어진다는 근거/); no(i({ q: '외국인이 산다' }), /물음표/); no({ weight: '늘림' }, /비중/);
  no(x({ d: '2099-99-99' }), /x1/); no(x({ d: '2027-03-12' }), /x1/); no(x({ src: 'x' }), /x1/); no(x({ n: '예상 −127' }), /이름에 숫자/); no({ next: '실적을 보고 정한다' }, /글에 쓰지 않은/); no({ ext: [body.ext[0], body.ext[0]] }, /겹치지 않게/);
  const pick = at(world({ y: () => 5.2 })), halt = at(world(), { weight: '축소' }); no({}, /선별이다/, pick); assert.deepEqual(K.audit({ ...body, act: '골라서 산다' }, pick, T).bad, []); no({ act: '골라서 산다', weight: '축소' }, /중단이다/, halt); no({ act: '줄인다' }, /축소가 아니다/); for (const why of ['오늘은 새로 산다고 본다', '전량 즉시 매수한다', '지금 다 팔자']) no({ act: '사지 않는다', weight: '축소', why }, /사고팔라는/, halt); assert.deepEqual(K.audit({ ...body, why: '{foreign20}이라 외국인이 계속 판다' }, S, T).bad, []);
  no(x({ n: '코스피' }), /이미 있는 자료/); for (const n of ['오늘 코스피 종가', 'KOSPI', '미국채 10년 금리', '하이일드 스프레드', 'US 10Y']) no(x({ n }), /이미 있는 자료/); assert.deepEqual(K.audit({ ...body, ...x({ n: '코스피 이익 전망' }) }, S, T).bad, []);
  no({ cond: '전량 즉시 매수한다' }, /사고팔라는/); assert.deepEqual(K.audit({ ...body, cond: '외국인이 돌아서면 일부 산다' }, S, T).bad, []); const say = JSON.stringify(K.audit({ ...body, why: '{가족모임} 01012345678', act: '비밀말' }, S, T)); assert.ok(!/가족|0101|비밀말/.test(say));   // 오류에 쓴 글을 되풀이하지 않는다
  const old = at(world({ ks: n => (n === lastK ? null : 5000 + n) })); assert.match(K.audit({ ...body, act: '사지 않는다', market: '{kospi}이다', crash: { name: '흔들림', why: '빠진 정도를 확인하지 못했다', against: '더 빠졌을 수 있다' } }, old, T).lines.find(v => v[0] === '시장')[1], /\(3\/9 값\. 그 뒤 자료 없음\)/);   // 낡은 값은 낡았다고 적힌다
});
test('급락 판단: 이름을 바꾸려면 네 재료 가운데 둘 이상이 실제로 달라졌어야 한다', () => {
  const w = world({ ks: i => (i === lastK - 50 ? 6000 : 5000 + i) }), was = at(w, { weight: '유지', crash: '무너지는 중' }), c = (name, changed) => ({ ...body, act: '사지 않는다', crash: { name, why: '파는 쪽이 잦아들었다', against: '금리가 아직 높다', changed } }), bad = (b, p = was) => K.audit(b, at(w, { weight: '유지', crash: b.crash?.name }, p), T).bad.join(' / ');
  assert.match(bad({ ...body, act: '사지 않는다' }), /지난 글이 ‘무너지는 중’/); assert.match(bad({ ...body, act: '사지 않는다' }, null), /이름을 골라야/); assert.equal(bad(c('무너지는 중')), ''); assert.match(bad(c('회복 시도', [])), /둘 이상/);
  const two = [{ what: '수급', how: '외국인이 사기 시작했다' }, { what: '내러티브', how: '실적 기대가 돌아왔다' }]; assert.match(bad(c('회복 시도', two)), /수급이\(가\) 달라졌다고 했는데/); assert.equal(bad(c('회복 시도', two), { ...was, kr: { ...was.kr, mats: { ...was.kr.mats, 수급: -5 } } }), '');
  const gone = at(w.filter(r => r.k !== 'kr.vol'), { weight: '유지', crash: '회복 시도' }, was), vb = c('회복 시도', [{ what: '거래량', how: '거래량이 크게 늘었다' }, two[1]]); assert.match(K.audit(vb, gone, T).bad.join(), /거래량이\(가\)/);   // 숫자가 없으면 달라졌다고 할 수 없다
});
test('밖으로 나가는 글: 정한 칸만 나가고, 메모의 조각이나 열쇠 모양이 있으면 막는다', () => {
  const S = at(world()), A = K.audit(body, S, T), t = K.outgoing({ ...body, secret: '몰래 넣은 칸' }, S, A.lines), g = (x, m = []) => K.guard([x], m, ['LS ELECTRIC']); assert.ok(/정해 두지 않은/.test(K.clean({ ...body, 가족모임: 1 }).bad.join()) && !/가족/.test(K.clean({ ...body, 가족모임: 1 }).bad.join())); assert.deepEqual(K.clean(body).bad, []); assert.ok(K.clean({ ...body, why: 3 }).bad.length && K.clean({ ...body, issue: 'x' }).bad.length);
  assert.equal(g('종가 < 기준선. 가족모임. 지수 > 기준선', ['가족모임']).ok, false); for (const [x, m, ok] of [['이번 주에 집계약을 한다', '집계약', false], ['그날은 집 계약이 있다', '집계약', false], ['수집계약서를 본다', '집계약', true], ['가족모임이 있다'.normalize('NFD'), '가족모임', false], ['家族會議가 있다', '家族會議', false]]) assert.equal(g(x, [m]).ok, ok, x);
  assert.equal(K.guard(['다른 글'], ['판단 보류', '오늘의 판정'], [], [t]).ok, true); assert.equal(K.guard(['x'], [], [], ['01012345678']).ok, false);   // 꺾쇠 사이도 보고, 코드의 정해진 말은 막지 않는다
  assert.ok(t.startsWith(K.HEADER) && !/몰래/.test(t) && !/\{\w+\}/.test(t)); assert.ok(/33%이고 20번은 헛경보/.test(t) && /앞으로 2거래일: 지금까지의 매매 뒤에/.test(t) && /113번 가운데/.test(t)); assert.match(K.outgoing(body, at(world({ fo: i => (i > lastK - 20 ? -6000 : 0), sox: i => 2000 - i }), { weight: '유지' }), []), /앞으로 8거래일: 지금까지의 매매 뒤에 최근 120거래일의 이어진 8일을 붙여 보면 끝날에 꺼져 있는 것이/); assert.deepEqual(K.guard([], ['이 글과 상관없는 긴 메모입니다 아무 일도 없어야 한다', 'LS ELECTRIC', '외국인'], [], [t]), { ok: true, bad: [] });
  const memo = '<b>다음 주에</b> 삼성전자를&nbsp;아주 조금씩 나눠서 담아 볼 생각<br>가족만남'; for (const x of ['삼성전자를 아주\n조금씩 나눠서 담는다', '그날은 가족 만남이 있다']) { assert.equal(g(`${t}\n${x}`, [memo]).ok, false, x); assert.ok(!JSON.stringify(g(x, [memo])).includes('삼성전자')); }
  assert.equal(g('KRX 자료로 보면 데이터센터 주문이 는다', ['KRX<br>데이터센터<br>피지컬AI']).ok, true); assert.equal(g('데이터센터 회사를 다음 달에 팔 생각이다', ['데이터센터 회사를 다음 달에 팔 생각']).ok, false);   // 흔한 낱말 하나는 메모로 보지 않지만 그 낱말이 든 문장은 막는다
  assert.equal(g('하이일드 3.56%p, 종가 150조 원, 1,530달러, MLCC 주문', ['하이일드<br>150<br>30달러<br>MLCC']).ok, true); for (const [x, m] of [['모두 30억원이다', '30억원'], ['번호 4821이다', '4821'], ['하이일드를 줄일 생각', '하이일드를 줄일 생각'], ['30달러에 나눠 담기', '30달러에 나눠 담기']]) assert.equal(g(x, [m]).ok, false, x);   // 숫자뿐인 줄과 시장 용어 한 낱말만 봐준다
  assert.equal(g('데이터센', ['데이터센']).ok, false); assert.equal(K.guard(['새벽 별빛을 기다린다'], ['별빛을 기다린다'], ['새벽 별빛을 기다린다는 기사 제목']).ok, false);   // 흔한 낱말의 일부나 기사 제목의 일부와 같다고 봐주지 않는다
  { const L = ['테스트＠example.com', 'a\u200b@b.com', 'API 키 ABC12345', '인증키를 적는다', '서울시 서초구 예시로 123', '０１０-1234-5678', '수출이 103% 늘었다. 1/7 삼성전자', '보안 키워드 분석'], py = spawnSync('python3', ['-c', 'import sys,json,importlib.util as u;s=u.spec_from_file_location("v",sys.argv[1]);m=u.module_from_spec(s);s.loader.exec_module(m);import hashlib;print(json.dumps([bool([b for b in m.blocked(m.HEADER+x,hashlib.sha256((m.HEADER+x).encode()).hexdigest())]) for x in json.loads(sys.argv[2])]))', new URL('../../예약/v2_반박.py', import.meta.url).pathname.split('/').map(decodeURIComponent).join('/'), JSON.stringify(L)], { encoding: 'utf8' });
    const js = L.map(x => !g(x).ok); assert.deepEqual(js, [true, true, true, true, true, true, false, false]); if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), js); }   // 보내는 프로그램(저장소 밖)과 서버가 같은 것을 막는다
  for (const x of ['a@b.com', 'https://x.y', 'sk-abc', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '평단 얼마', '010-1234-5678', '01012345678', '010 1234 5678']) assert.equal(g(t + '\n' + x).ok, false, x);
});
test('반박 뒤: 반박마다 한 일이 있어야 하고, 고쳤다는 말과 글이 맞아야 한다. 칸의 순서는 상관없다', () => {
  const rb = { verdict: '대체로 맞다', list: [{ said: 'a', flaw: 'b', fix: 'c', weight: '큼' }] }, b2 = { ...body, cond: '외국인이 팔면 멈춘다' }, bad = (...a) => K.settle(...a).bad.join(' / '), turn = Object.fromEntries(Object.entries(body).reverse());
  assert.equal(bad(body, b2, rb, [{ did: '고침', note: '조건을 분명히 함' }]), ''); assert.equal(bad(body, turn, rb, [{ did: '안 고침', note: '이미 조건에 있다' }]), ''); assert.equal(bad(body, turn, { fail: 'noanswer' }, []), '');
  assert.match(bad(body, turn, rb, [{ did: '고침', note: '조건을 분명히 함' }]), /그대로다/); assert.match(bad(body, b2, rb, [{ did: '안 고침', note: '이미 조건에 있다' }]), /바뀌었다/); assert.match(bad(body, body, rb, []), /1개에 한 일이 0개/); assert.match(bad(body, b2, { fail: 'lost' }, []), /바꾸지 않는다/); assert.match(bad(body, body, { fail: '가족모임' }, []), /^반박 못 함의 까닭은 blocked/); assert.match(bad(body, body, {}, []), /총평/);
});
test('수집 해석: 끝나지 않은 장, 빈 값, 이상한 값은 넣지 않는다', () => {
  const now = Date.parse('2027-03-10T09:00:00Z'), kc = { updated: '2027-03-10 15:44', unit: '지수, 거래량 천 주, 순매수 억 원', day: [['2027-03-09', 1, 1, 1, 5000, 2e5], ['2027-03-10', 1, 1, 1, 5100, 2e5]], inv: { '2027-03-09': [10, 1, 1], '2027-03-10': [20, 1, 1] } }, F = '2027-01-01', bad = (f, re) => assert.throws(f, re);
  assert.deepEqual([...new Set(P.kospi(kc, F, now).map(r => r.d))], ['2027-03-09']); assert.equal(P.kospi({ ...kc, updated: '2027-03-10T15:45:00+09:00' }, F, now).length, 4); { const inv = { '2027-03-09': { KOSPI: [-2446.4, 1, 2] }, '2027-03-10': { KOSPI: [5, 1, 2], A: [1, 1, 1] } }; assert.deepEqual(P.foreign(inv, '2027-03-10T15:40:00+09:00', now).map(r => [r.d, r.v, r.src]), [['2027-03-09', -2446.4, 'KRX']]); assert.equal(P.foreign(inv, '2027-03-10T15:45:00+09:00', now).length, 2); bad(() => P.foreign(inv, undefined, now), /받은 때가 없다/); bad(() => P.foreign({}, '2027-03-10T15:45:00+09:00', now), /비었다/); } bad(() => P.kospi({ ...kc, updated: undefined }, F, now), /받은 때가 없다/); bad(() => P.kospi({ ...kc, updated: '2027-03-11 16:00' }, F, now), /앞날/); bad(() => P.kospi({ ...kc, unit: '원' }, F, now), /단위/);
  const s = d => Date.parse(d + 'T14:30:00Z') / 1e3, y = (c, a) => ({ chart: { result: [{ meta: { symbol: 'S' }, timestamp: [s('2027-03-09'), s('2027-03-10')], indicators: { quote: [{ close: c }], ...(a ? { adjclose: [{ adjclose: a }] } : {}) } }] } }); assert.deepEqual([...P.yahoo(y([10, 11]), Date.parse('2027-03-10T20:14:00Z'), false, 'S')], [['2027-03-09', 10]]); assert.deepEqual([...P.yahoo(y([10, null]), Date.parse('2027-03-10T21:15:00Z'), false, 'S')], [['2027-03-09', 10], ['2027-03-10', null]]); bad(() => P.yahoo(y([1, 2]), now, true, 'S'), /모양/);   // 배당을 뺀 값이 없다고 보통 종가로 바꾸지 않는다
  const two = (a, b) => ({ chart: { result: [{ meta: { symbol: 'S' }, timestamp: [s('2027-03-09'), s('2027-03-09') + 60], indicators: { quote: [{ close: [a, b] }] } }] } }); bad(() => P.yahoo(two(1, 2), now, false, 'S'), /둘이다/); assert.equal(P.yahoo(two(2, 2), now, false, 'S').size, 1); bad(() => P.yahoo(y([1, 2]), now, false, 'Z'), /다른 종목/);
  const D = back('us', 23), h = new Map(D.map((d, i) => [d, i === 0 ? 120 : 100])), e = new Map(D.map(d => [d, 100])); const un = m => new Map([...m].filter(([d]) => d !== D[10])), op = d => J.open('us', d); assert.equal(P.credit(h, e, F, op).length, 3); assert.equal(P.credit(un(h), e, F, op).length, 0); assert.equal(P.credit(un(h), un(e), F, op).length, 0); bad(() => P.credit(h, e, F, d => d !== D[3] && op(d)), /휴장으로 아는/);   // 가운데 하루가 비면 그날이 든 변화율은 없다
  assert.deepEqual(P.fred('us.y10', { observations: [{ date: '2027-03-08', value: '4.1' }, { date: '2027-03-09', value: '.' }, { date: '2027-03-10', value: null }] }, F, '%', 'FRED').map(r => r.v), [4.1]); assert.deepEqual(P.treasury('Date,"1 Mo","10 Yr"\n03/09/2027,4,4.2\n03/08/2027,4,4.1', [{ d: '2027-03-08' }], F).map(r => [r.d, r.v]), [['2027-03-09', 4.2]]);
  const ec = (v, u = '억원') => ({ StatisticSearch: { list_total_count: 1, row: [{ STAT_CODE: 'A', ITEM_CODE1: 'B', TIME: '20270309', DATA_VALUE: v, UNIT_NAME: u }] } }), W = { stat: 'A', item: ['B'], unit: '억원', daily: true }; assert.deepEqual(P.ecos('kr.cap', ec(null), F, '억 원', W), []); assert.equal(P.ecos('kr.cap', ec('42,000,000'), F, '억 원', W)[0].v, 42000000); bad(() => P.ecos('kr.cap', ec('1', '조원'), F, '억 원', W), /단위/); bad(() => P.ecos('kr.cap', ec('비공개'), F, '억 원', W), /숫자가 아닌/); assert.deepEqual(P.ecos('x', { RESULT: { CODE: 'INFO-200' } }, F, '지수', W), []); bad(() => P.ecos('x', { RESULT: { CODE: 'ERROR-300' } }, F, '지수', W), /ERROR-300/); bad(() => P.ecos('kr.cap', ec('1'), F, '억 원', { ...W, stat: 'Z' }), /다른 통계/); bad(() => P.ecos('kr.cap', ec('1'), F, '억 원', { ...W, item: ['B', '5'] }), /다른 통계/); bad(() => P.ecos('kr.cap', ec('4200000'), F, '억 원', { ...W, daily: false }), /날짜의 모양/); bad(() => P.ecos('x', { StatisticSearch: { list_total_count: 9, row: ec('1').StatisticSearch.row } }, F, '지수', W), /잘려/);
  const r = (k, d, v) => ({ k, d, v, unit: 'x', src: 'x' }), C = t => (k, d, v = 4) => P.check([r(k, d, v)], Date.parse(t), J.open).length, N = Date.parse('2027-03-11T09:00:00Z');
  assert.deepEqual([C('2027-01-05T23:30:00Z')('us.y10', '2027-01-05'), C('2027-01-05T21:14:00Z')('us.y10', '2027-01-05'), C('2027-01-05T21:15:00Z')('us.y10', '2027-01-05')], [1, 0, 1]); assert.deepEqual([C('2027-01-05T06:44:00Z')('kr.kospi', '2027-01-05', 5000), C('2027-01-05T06:45:00Z')('kr.kospi', '2027-01-05', 5000)], [0, 1]);
  assert.deepEqual([C('2027-01-31T14:59:00Z')('kr.exvol.semi', '2027-01-01', 200), C('2027-01-31T15:00:00Z')('kr.exvol.semi', '2027-01-01', 200), C('2027-03-31T14:00:00Z')('kr.opm.hynix', '2027-01-01', 20), C('2027-04-01T00:00:00Z')('kr.opm.hynix', '2027-01-01', 20)], [0, 1, 0, 1]); bad(() => P.read('1,2'), /숫자가 아닌/); assert.equal(P.read('1,234.5'), 1234.5); bad(() => P.check([r('kr.cap', '2027-03-09', 42)], N, J.open), /크기/); bad(() => P.check([r('us.y10', '2027-03-09', 4), r('us.y10', '2027-03-09', 4.1)], N, J.open), /둘이다/); bad(() => P.check([r('us.y10', '2027-03-12', 4)], N, J.open), /날짜/); bad(() => P.check([r('us.y10', '2027-03-07', 4)], N, J.open), /주말/); bad(() => P.check([r('zz', '2027-03-12', 4)], N, J.open), /모르는/); bad(() => P.check([r('kr.kospi', '2026-12-31', 5100)], N, J.open), /휴장으로 아는/); bad(() => P.check([r('us.sox', '2027-01-18', 5100)], N, J.open), /휴장으로 아는/); assert.equal(P.check([r('us.hy', '2027-01-18', 3)], N, J.open).length, 1);
  const H = { corp_code: 'c', stock_code: 'H' }, q = (n, a, p, y = '2026') => [['CFS', '매출액', a], ['CFS', '영업이익', p], ['OFS', '매출액', '1']].map(([f, m, v]) => ({ bsns_year: y, reprt_code: ['11013', '11012', '11014', '11011'][n - 1], stock_code: 'H', fs_div: f, sj_div: 'IS', account_nm: m, thstrm_amount: v }));
  assert.deepEqual(P.opm(2026, { 1: q(1, '100', '10'), 2: q(2, '1,000', '200'), 3: q(3, '100', '-30'), 4: q(4, '1,300', '200') }, H).map(v => [v.d, v.v]), [['2026-01-01', 10], ['2026-04-01', 20], ['2026-07-01', -30], ['2026-10-01', 20]]); assert.deepEqual(P.opm(2026, { 1: q(1, '100', ''), 2: [], 3: [], 4: q(4, '400', '40') }, H), []); bad(() => P.opm(2027, { 1: q(1, '100', '23') }, H), /다른 기간/); bad(() => P.opm(2026, { 1: q(2, '100', '23') }, H), /다른 기간/); bad(() => P.opm(2026, { 1: q(1, '100', '23') }, { corp_code: 'c', stock_code: 'X' }), /다른 회사/); bad(() => P.opm(2026, { 1: q(1, '100', '23').map(({ stock_code, ...z }) => z) }, H), /다른 회사/);   // 빈 영업이익은 0이 아니다
});
