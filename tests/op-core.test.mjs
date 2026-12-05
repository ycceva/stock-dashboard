import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const OC = require('../op-core.js');

const G = (v1, t1) => ({ 1: { v: v1, tone: t1, why: '금리' }, 2: { v: '확장 후반', tone: 'mid' }, 5: { v: '조심', tone: 'mid', chg: '한 칸 더 조심' } });
const rows = [
  { id: 1, kind: 'weekly', for_date: '2026-11-30', written_at: '2026-12-03T00:42:00Z', headline: '주간', body: { grades: G('금리 부담', 'dn'), view: { flow: '흐름', phase: '반등', scenarios: [{ name: '강세', if: 'FOMC 무난', do: '늘린다' }, { name: '약세', if: '5,000 이탈', do: '멈춘다' }] }, review: { hit: '맞음', miss: '' } } },
  { id: 2, kind: 'daily', for_date: '2026-12-05', written_at: '2026-12-05T01:23:00Z', headline: '옛 형식', stance: '비중 유지', body: { changes: ['반응 엇갈림: 전력기기 급락. 4주 급등 뒤'] } },
  { id: 3, kind: 'daily', for_date: '2026-12-06', written_at: '2026-12-05T23:30:00Z', headline: '새 형식', stance: '비중 유지', body: { say: '첫째. 둘째.\n셋째. 넷째.', grades: G('부담', 'dn'), conds: [{ tone: 'dn', label: '매수 중단', if: '5,000 이탈' }] } },
  { id: 4, kind: 'daily', for_date: '2026-12-07', written_at: '2026-12-06T23:30:00Z', headline: '다음 날', stance: '관망', body: { grades: G('완화', 'up') } },
];

test('고르기: 오늘 의견, 판정 있는 최근 의견과 그 앞, 인사이트', () => {
  const K = OC.pick(rows, '2026-12-06');
  assert.equal(K.day.row.id, 3); assert.equal(K.day.current, true);
  assert.equal(K.prevDay.id, 2);
  assert.equal(K.graded.id, 3);
  assert.equal(K.prevGraded, null); // 같은 종류(매일) 중 앞선 판정이 없다
  assert.equal(K.weekly.id, 1);
  assert.equal(K.monthly, null);
  const L = OC.pick(rows, '2026-12-07');
  assert.equal(L.prevGraded.id, 3);
  // 오늘 의견이 아직이면 가장 최근 것(current false), 판정은 옛 주간의견
  const E = OC.pick(rows.slice(0, 2), '2026-12-06');
  assert.equal(E.day.current, false); assert.equal(E.graded.id, 1);
});

test('오늘 의견: 줄바꿈으로 나눈 글, 조건(없으면 주간 시나리오), 자료 점검', () => {
  assert.deepEqual(OC.sayParts(rows[2]), ['첫째. 둘째.', '셋째. 넷째.']);
  assert.deepEqual(OC.sayParts(rows[1]), ['옛 형식']);
  assert.deepEqual(OC.conds(rows[2].body, null), { src: 'day', items: [{ tone: 'dn', label: '매수 중단', t: '5,000 이탈' }] });
  const f = OC.conds(rows[1].body, rows[0].body.view.scenarios);
  assert.equal(f.src, 'weekly'); assert.deepEqual(f.items.map(x => [x.tone, x.label]), [['up', '늘린다'], ['dn', '멈춘다']]);
  assert.equal(OC.conds({}, null), null);
  assert.equal(OC.check({ check: [{ k: '수급', v: '12/4' }] }).note, '빠진 자료 없음');
  assert.equal(OC.check({ check: [{ k: '금리', v: '못 읽음', miss: true }] }).note, '');
  assert.equal(OC.check({}), null);
});

test('6개 탭 카드: 바뀐 카드가 앞, 어제와 비교, 세 칸 묶기', () => {
  const K = OC.pick(rows, '2026-12-07');
  const cs = OC.cards(K.graded, K.prevGraded);
  assert.deepEqual(cs.map(c => c.no), ['1', '5', '2', '3', '4', '6']);
  assert.equal(cs[0].chg, '전에는 부담'); assert.equal(cs[0].tone, 'up');
  assert.equal(cs[1].chg, '한 칸 더 조심');
  assert.equal(cs[2].same, true);
  assert.equal(cs[3].v, ''); // 판정 없는 탭
  assert.equal(cs.find(c => c.no === '6').page, 'cal');
  const ov = OC.overview(cs);
  assert.deepEqual(ov.map(g => [g.tone, g.items.length]), [['up', 1], ['mid', 2], ['dn', 0]]);
});

test('탭별 그림 재료', () => {
  assert.deepEqual(OC.figPrice([{ name: '물가', big: '재가속', sub: '근원 PCE 3.26%', tone: 'dn' }]), [{ k: '물가', v: '재가속, 근원 PCE 3.26%', tone: 'dn' }]);
  assert.equal(OC.figPrice([]), null);
  const c = OC.figCycle({ rows: [{ name: 'GDP', gapPct: 24 }, { name: 'PER', gapPct: -5 }], chip: '비쌈' },
    { krLead: { value: 103.7, chip: '꺾임', tone: 'dn' }, exports: { yoy3m: 8, tone: 'mid' } });
  assert.equal(c.max, 24); assert.deepEqual(c.rows.map(r => r.v), ['103.7, 꺾임', '3개월 전년비 +8%']);
  const f = OC.figFlow({ days: ['2026-12-03', '2026-12-04'], rows: [{ key: 'FOREIGN', cells: [0.66, 'wait'] }] }, { pos: true, n: 5, sum: 6.8 },
    { trend: { name: '하락 추세 속 반등', tone: 'dn', gap20Pct: 2.7 }, temp: { label: '중립' } });
  assert.deepEqual(f.bars.map(b => b.v), [0.66, null]);
  assert.equal(f.run, '5일 연속 순매수 +6.8조');
  assert.equal(OC.figFlow({ days: ['d'], rows: [{ key: 'FOREIGN', cells: [-0.93] }] }, { pos: false, n: 1, sum: -0.93, prev: { n: 5, sum: 6.8 } }, null).run, '하루 순매도 −0.9조, 그 앞 5일 +6.8조');
  assert.deepEqual(f.trio.map(x => x.v), ['하락 추세 속 반등', '+2.7%', '중립']);
  const s = OC.figSector([{ name: '보안', word: '강해짐', cls: 'gup' }, { name: '전력', word: '강해짐', cls: 'gup' }, { name: 'AI', word: '갈림', cls: 'gmid' }], '11/30');
  assert.deepEqual(s.groups.map(g => [g.word, g.tone, g.names.length]), [['강해짐', 'up', 2], ['갈림', 'mid', 1]]);
  const ch = OC.figChannel({ days: ['2026-12-03', '2026-12-04', '2026-12-05'], grid: { A: { '2026-12-05': { tone: '신중' } } } }, ['A', 'B'], { A: '에이' }, { '신중': 'dn' });
  assert.deepEqual(ch.rows[0], { c: '에이', cells: [null, null, { t: '신중', tone: 'dn' }] });
  const cal = OC.figCal([{ d: '2026-12-09', end: '2026-12-10', t: 'FOMC(점도표)' }, { d: '2026-12-08', t: '옵션만기' }, { d: '2026-12-01', t: '지난 일' }], '2026-12-06', t => /FOMC/.test(t));
  assert.equal(cal.dday, 4); assert.equal(cal.big.t, 'FOMC(점도표)'); assert.deepEqual(cal.list.map(e => e.t), ['옵션만기']);
});

test('특이점, 일정, 주목: 새 형식이 없으면 옛 형식으로', () => {
  assert.deepEqual(OC.issues(rows[1].body).map(x => [x.tag, x.head, x.body, x.tone]), [['반응 엇갈림', '전력기기 급락.', '4주 급등 뒤', 'mid']]);
  assert.equal(OC.issues({ issues: [{ head: 'A', tone: 'weird' }] })[0].tone, 'mid');
  const s1 = OC.sched({ sched: [{ d: '2026-12-10', when: '새벽', t: 'FOMC', w: '왜' }, { d: '2026-12-30', t: '먼 일' }] }, [], [], '2026-12-06', t => /FOMC/.test(t));
  assert.equal(s1.src, 'day'); assert.deepEqual(s1.items.map(x => [x.t, x.big]), [['FOMC', true]]);
  const s2 = OC.sched({}, [{ items: [{ end: '2026-12-11', t: '정기변경', w: '패시브' }] }], [], '2026-12-06');
  assert.equal(s2.src, 'cal');
  const s3 = OC.sched({}, [], [{ d: '2026-12-08', t: '옵션만기' }], '2026-12-06');
  assert.equal(s3.src, 'events'); assert.equal(s3.items[0].t, '옵션만기');
  const p = OC.picks({ picks: [{ name: '앤트로픽', reason: 'r', sources: ['효친'] }, { reason: '이름 없음' }] });
  assert.deepEqual(p, [{ kind: '', name: '앤트로픽', tone: 'up', reason: 'r', cond: '', sources: ['효친'] }]);
});

test('인사이트: 새 형식과 옛 주간의견, 코스피 구간', () => {
  const old = OC.insight(rows[0]);
  assert.equal(old.title, '주간'); assert.equal(old.text, '흐름');
  assert.deepEqual(old.review.map(x => x.label), ['맞음']);
  assert.deepEqual(old.next.map(x => x.label), ['국면', '강세면', '약세면']);
  const nw = OC.insight({ headline: 'h', body: { title: 't', flow: 'f', review: [{ tone: 'dn', label: '놓침', t: 'x' }], next: [{ tone: 'up', label: '강세면', t: 'y' }] } });
  assert.deepEqual([nw.title, nw.review[0].label, nw.next[0].t], ['t', '놓침', 'y']);
  assert.equal(OC.insight(null), null);
  const K = OC.kospiSpan(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'b1'], [1, 2, 3, 4, 5, 6, 7], 'a9', 4, 2);
  assert.deepEqual(K.pts.map(p => p[1]), [3, 4, 5, 6]); assert.equal(K.band, 2);
  assert.equal(OC.kospiSpan(['a'], [1], 'z'), null);
});
