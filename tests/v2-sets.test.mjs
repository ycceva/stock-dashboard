// 날마다의 기록(7절 1번) 시험: node --test tests/v2-sets.test.mjs. 지어낸 자료만 쓴다. DB 표의 시험은 저장소 밖에 있다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { estimates, invest, past, sectors } from '../supabase/functions/v2-sets/sets.js';
const R = createRequire(import.meta.url), J = R('../v2/judge-core.js'), F = R('../fish-core.js'), T = '2027-01-05';

test('수급: 세 주체를 합치지 않고 날마다 한 묶음. 모양이 다른 종목은 빼고, 휴장일 값은 받지 않는다', () => {
  const L = invest({ '2026-12-30': { KOSPI: [-1, 2, 3], '005930': [1, 2.5, -3], '0008Z0': [0, 0, 0], x: [1, 2, 3], '000660': [1, null, 2], '000661': [1, 2], '000662': [3e5, 0, 0] } }, J.open);
  assert.deepEqual(L, [{ k: 'kr.invest', d: '2026-12-30', src: 'KRX', v: { KOSPI: [-1, 2, 3], '005930': [1, 2.5, -3], '0008Z0': [0, 0, 0] } }]);
  assert.throws(() => invest({}, J.open), /비었다/); assert.throws(() => invest({ '2026-12-31': { KOSPI: [1, 2, 3] } }, J.open), /휴장으로 아는/);
});
test('이익 전망: 오늘 받은 것만. 평균이 최저와 최고 사이에 없거나 모양이 다르면 그 값만 뺀다', () => {
  const est = { at: T, kr: { '005930': { 2027: [10, 5, 20], 2028: [10, 11, 20], 2029: [10, null, null] }, '000660': { 2027: [0, null, null] }, '000270': { 2027: [-5, -9, -1] } }, us: { MSFT: { '2027-06': [20, 19, 22, 33], '2028-06': [20, 19, 22] } } };
  const [k, u] = estimates(est, T); assert.deepEqual(k.v, { '005930': { 2027: [10, 5, 20], 2029: [10, null, null] }, '000270': { 2027: [-5, -9, -1] } }); assert.deepEqual([u.k, u.d, u.v], ['est.us', T, { MSFT: { '2027-06': [20, 19, 22, 33] } }]);
  assert.throws(() => estimates(est, '2027-01-06'), /2027-01-05 것이다/); assert.throws(() => estimates({ ...est, us: {} }, T), /한쪽뿐/); assert.throws(() => estimates(undefined, T), /날이 없다/);
});
test('지난 값: 열흘보다 오래된 것만, 모양이 맞는 것만', () => {
  const L = past({ inv: { '2015-01-02': { KOSPI: [1, 2, 3] }, '2026-12-30': { KOSPI: [1, 2, 3] } }, est: { '2026-11-30': { A: { 2027: [2, 1, 3] }, B: { 2027: [9, 1, 3] } }, '2026-12-30': { A: { 2027: [2, 1, 3] } } } }, J.open, T);
  assert.deepEqual(L.map(s => [s.k, s.d, Object.keys(s.v).join()]), [['kr.invest', '2015-01-02', 'KOSPI'], ['est.kr', '2026-11-30', 'A']]); assert.throws(() => past({ inv: { '2026-10-09': { KOSPI: [1, 2, 3] } }, est: { '2026-11-30': { A: { 2027: [2, 1, 3] } } } }, J.open, T), /휴장으로 아는/);
});
test('섹터 자리: 화면과 같은 셈법. 못 받아 지난 값이 남은 종목과 기준 밖 종목은 세지 않는다', () => {
  const f = (i, o = {}) => ({ c: 'C' + i, sec: i % 2 ? 'AI SW' : '우주', in: true, px: 100, x: 40 + i, y: 50, gW: i, cw: i < 10 ? '상승 추세' : '하락 추세', at: '20270105', fav: true, ...o }), L = [...Array(32)].map((_, i) => f(i)), m = { asof: { chart: '20270104' }, fish: [...L, f(90, { at: '20270102' }), f(91, { in: false }), f(92, { x: null })] };
  const out = sectors({ intraday: false, kr: m, us: m }, F, T), s = out[0]; assert.deepEqual(out.map(x => x.k), ['sector.kr', 'px.kr', 'fish.kr', 'sector.us', 'px.us', 'fish.us']); assert.deepEqual([s.d, s.v['AI SW'].n, s.v['AI SW'].up, s.v['우주'].vs20w], ['2027-01-04', 16, 5, F.breadth(L.filter(x => x.sec === '우주')).vs20w]);
  assert.equal(Object.keys(out[2].v).length, 32); assert.deepEqual(out[2].v.C3, [43, 50, 3, 1]); assert.ok(!JSON.stringify(out).includes('fav'));
  // 13주 동안 시장보다: 종목 +50%, 지수 +10%면 +40%p. 지수가 없으면 비운다. 국내의 이익 전망 변화는 같은 회계연도끼리 견준 것만 쓴다
  const day = n => `26${String(Math.floor(n / 4) + 1).padStart(2, '0')}${String(n % 4 * 7 + 1).padStart(2, '0')}`, wk = { kr: { C0: [...Array(20)].map((_, i) => [day(i), 0, 0, 0, i < 19 ? 100 : 150, 1]) } }, ix = { kr: [['2026-01-01', 1000], [`20${day(19).slice(0, 2)}-${day(19).slice(2, 4)}-${day(19).slice(4)}`, 1100]] }, z = sectors({ intraday: false, kr: { ...m, fish: L.map(x => ({ ...x, cons: { m1: 9, m3: 9 } })) }, us: m }, F, T, wk, ix, { C0: ['2027', 1, -2] }, { kr: { d: [...Array(21)].map((_, i) => (i < 20 ? `202612${String(i + 1).padStart(2, '0')}` : '20270104')), c: { C0: [...Array(21)].map((_, i) => (i ? 120 : 80)), C1: [null, ...Array(20).fill(5)] } } });
  assert.deepEqual(z[1].v.C0.slice(1, 6), [40, 50, 0, 1, -2]); assert.deepEqual(z[1].v.C1.slice(4, 6), [null, null]); assert.deepEqual([z[1].v.C0[8], z[1].v.C1[2], z[1].v.C0[9], out[1].v.C91[9], out[1].v.C90], ['2027', null, 1, 0, undefined]);   // 전망의 해, 20거래일 전 값이 없으면 모름, 기준 밖 종목도 종가는 잇는다
  assert.deepEqual(sectors({ intraday: false, kr: { ...m, fish: L.map(x => ({ ...x, cons: { m1: 9, m3: 9 } })) }, us: m }, F, T, wk, ix, null)[1].v.C0.slice(4, 6), [null, null]);   // 국내 전망 변화를 못 받은 날 다른 해의 것으로 대신하지 않는다 assert.deepEqual([z[0].v['우주'].rel13, z[0].v['우주'].estUp, z[0].v['우주'].estN], [40, 0, 1]); assert.equal(sectors({ intraday: false, kr: m, us: m }, F, T, wk, {})[1].v.C0[1], null);
  // 끝나지 않은 장, 휴장, 장이 끝나기 전에 받은 파일
  const ok = (kd, up, now) => sectors({ intraday: false, updated: up, kr: { ...m, asof: { chart: kd } }, us: m }, F, T, {}, {}, null, {}, J, Date.parse(now)); assert.ok(ok('20270104', '2027-01-05T08:03:00+09:00', '2027-01-05T08:20:00+09:00')); assert.throws(() => ok('20270105', '2027-01-05T08:03:00+09:00', '2027-01-05T08:20:00+09:00'), /끝나지 않은/); assert.throws(() => ok('20261231', '2027-01-05T08:03:00+09:00', '2027-01-05T08:20:00+09:00'), /휴장/); assert.throws(() => ok('20270104', '2027-01-04T14:00:00+09:00', '2027-01-05T08:20:00+09:00'), /끝나기 전에/);
  for (const [o, re] of [[{ intraday: true, kr: m, us: m }, /장중/], [{ intraday: false, kr: m, us: { ...m, asof: { chart: '20261201' } } }, /날짜가/], [{ intraday: false, kr: { ...m, fish: L.slice(0, 5) }, us: m }, /5종목뿐/]]) assert.throws(() => sectors(o, F, T), re);
});
test('수집기: 모자란 날만 채우고, 목록이 모자란 날은 받지 못한 것으로 두며, 낡은 최저·최고는 비운다', () => {
  const py = `
import sys,json;sys.path.insert(0,'scanner');sys.dont_write_bytecode=True
import scan_log as S
S.time.sleep=lambda s:None
asked=[]
def ask(b,**p):
    asked.append((b,p['strtDd'],p.get('invstTpCd')))
    if b=='MDCSTAT02203':return [{'TRD_DD':'2026/12/%02d'%d,'TRDVAL10':'-100,000,000','TRDVAL7':'200,000,000','TRDVAL4':'50,000,000'} for d in (28,29,30)]
    n=10 if p['strtDd']=='20261229' and p['invstTpCd']=='6000' else 3000
    return [{'ISU_SRT_CD':'%06d'%i,'NETBID_TRDVAL':'%d'%(i*1e8)} for i in range(n)]
days=['2026-12-28','2026-12-29','2026-12-30'];have={'2026-12-29':{'KOSPI':[9,9,9],'000005':[7,7,7]}}
out,bad=S.flows(have,days,['000005','999999'],ask)
g=({'2027':10.0,'2028':20.0,'2029':30.0},{'2027':{'2026-10-30':[9,5,20]},'2028':{'2026-12-30':[19,15,25]},'2029':{'2026-12-30':[3,1,5]}})
us=S.us_years({'quoteSummary':{'result':[{'earningsTrend':{'trend':[{'period':'0y','endDate':'2027-06-30','earningsEstimate':{k:{'raw':v} for k,v in (('avg',2),('low',1),('high',3),('numberOfAnalysts',9))}},{'period':'+1q','endDate':'2027-03-31'},{'period':'+1y','endDate':'2028-06-30','earningsEstimate':{'avg':{'raw':2}}}]}}]}})
print(json.dumps([out,bad,S.kr_now(g,'2027-01-05'),us]))`;
  const r = spawnSync('python3', ['-c', py], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); const [out, bad, kr, us] = JSON.parse(r.stdout);
  assert.deepEqual(out['2026-12-30'], { '000005': [5, 5, 5], 999999: [0, 0, 0], KOSPI: [-1, 2, 0.5] }); assert.deepEqual(out['2026-12-29'], { KOSPI: [-1, 2, 0.5], '000005': [7, 7, 7] }); assert.match(bad.join(), /20261229 주체 6000: 10종목뿐/);
  assert.deepEqual(kr, { 2027: [10, null, null], 2028: [20, 15, 25], 2029: [30, null, null] }); assert.deepEqual(us, { '2027-06': [2, 1, 3, 9] });
});
test('서버 함수가 부르는 핵심 파일은 ES 모듈로 불러도 열린다(this가 없다)', async () => {
  const { readFileSync, writeFileSync, mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { pathToFileURL } = await import('node:url'), d = mkdtempSync(`${tmpdir()}/v2-`);
  try { for (const [f, n] of [['fish-core.js', 'FishCore'], ['v2/judge-core.js', 'JudgeCore'], ['v2/call-core.js', 'CallCore']]) { const t = `${d}/${n}.mjs`; writeFileSync(t, readFileSync(new URL(`../${f}`, import.meta.url))); await import(pathToFileURL(t).href); assert.equal(typeof globalThis[n], 'object', n); } } finally { rmSync(d, { recursive: true }); }
});
