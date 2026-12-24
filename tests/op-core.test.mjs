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
  const L = OC.pick(rows, '2026-12-07');
  assert.equal(L.prevGraded.id, 3);
  // 오늘 의견이 아직이면 가장 최근 것(current false), 판정은 옛 주간의견
  const E = OC.pick(rows.slice(0, 2), '2026-12-06');
  assert.equal(E.day.current, false); assert.equal(E.graded.id, 1);
});

test('오늘 의견: 줄바꿈으로 나눈 글, 조건(없으면 주간 시나리오), 자료 점검', () => {
  assert.deepEqual(OC.sayParts(rows[2]), ['첫째. 둘째.', '셋째. 넷째.']);
  assert.deepEqual(OC.sayParts(rows[1]), ['옛 형식']);
  // 옛 의견의 action은 따로 칸 없이 의견 끝 문장으로
  assert.deepEqual(OC.sayParts({ headline: '판단', body: { action: '비중 유지, 추격 매수는 쉰다.' } }), ['판단', '비중 유지, 추격 매수는 쉰다.']);
  assert.deepEqual(OC.conds(rows[2].body, null), { src: 'day', items: [{ tone: 'dn', label: '매수 중단', t: '5,000 이탈', items: [] }] });
  // 조건마다 체크 항목(✓/○, 지금 값)을 같이 넘긴다
  const ci = OC.conds({ conds: [{ tone: 'up', label: '분할 매수 재개', if: 'x', items: [{ t: '외국인 순매수', now: '12일째 매도', ok: false }, { t: '60일선 위', ok: true }, { now: '빈 조건' }] }] });
  assert.deepEqual(ci.items[0].items, [{ t: '외국인 순매수', now: '12일째 매도', ok: false }, { t: '60일선 위', now: '', ok: true }]);
  const f = OC.conds(rows[1].body, rows[0].body.view.scenarios);
  assert.equal(f.src, 'weekly'); assert.deepEqual(f.items.map(x => [x.tone, x.label]), [['up', '늘린다'], ['dn', '멈춘다']]);
  assert.equal(OC.conds({}, null), null);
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
  assert.deepEqual(OC.figPrice([{ name: '물가', big: '재가속', sub: '근원 PCE 3.26%', tone: 'dn', spark: [[1, 2]], ref: 2 }]), [{ k: '물가', v: '재가속', note: '근원 PCE 3.26%', tone: 'dn', spark: [[1, 2]], ref: 2 }]);
  assert.deepEqual(OC.figPrice([{ key: 'real', name: '실질', big: '+1' }, { key: 'hy', name: '하이일드', big: '3%p' }]).map(r => r.k), ['하이일드']); // 실질정책금리는 1번 탭에만
  assert.equal(OC.figPrice([]), null);
  // 경기: 방향 넷은 판정과 '몇 월치, 다음 발표일'(캘린더), 잣대는 적정 코스피와 비쌈/쌈
  const ev = [{ d: '2026-12-30', t: '韓 산업활동동향(경기선행지수 순환변동치)' }, { d: '2026-12-10', t: '美 OECD 경기선행지수' }, { d: '2026-11-30', t: '韓 산업활동동향' }];
  const c = OC.figCycle({ asOf: '2026-12-04', kospi: 5241.5,
    rows: [{ key: 'GDP', name: '경제 규모', gapPct: 24.2, fair: 4221 }, { key: 'PER', name: '회사 이익', gapPct: -6.4, fair: 5600 }, { key: 'M2', name: '시중 돈', gapPct: 1.2, fair: 5180 }] },
    { krLead: { asOf: '2026-10-01', chip: '꺾임', tone: 'dn' }, exports: { asOf: '2026-11-01', chip: '강함', tone: 'up' },
      usLead: { asOf: '2026-10-01', chip: '오름폭 작음', tone: 'mid' } }, ev, '2026-12-06');
  assert.deepEqual(c.rows.map(r => [r.k, r.v, r.note]), [['한국 선행지수', '꺾임', '10월치, 다음 12/30'], ['일평균 수출', '강함', '11월치'],
    ['미국 선행지수', '오름폭 작음', '10월치, 다음 12/10']]);
  assert.deepEqual(c.yards.map(r => [r.k, r.fair, r.gap, r.tone]), [['GDP', '4,221', '24% 비쌈', 'dn'], ['PER', '5,600', '6% 쌈', 'up'], ['M2', '5,180', '1% 비쌈', 'mid']]);
  assert.equal(c.kospi, '5,242');
  // 수급: 외국인, 해외 ETF, 공매도 잔고, 대차 잔고, 차트 추세
  const fr = [{ key: 'FOREIGN', week: 4.68, note: { short: '순매수 커지는 중', tone: 'up' } }, { key: 'FUND', week: -1.2, note: { short: '유출로 돌아섬', tone: 'dn' } },
    { key: 'BAL', week: -0.3, note: { short: 'x' } }, { key: 'LEND', week: 1.33, note: { short: 'y' } }, { key: 'FX', week: 3, note: { short: 'z' } }];
  const f = OC.figFlow(fr, { pos: true, n: 5, sum: 6.8 }, { trend: { name: '하락 추세 속 반등', tone: 'mid', gap20Pct: 2.7 } });
  assert.deepEqual(f.rows.map(r => [r.k, r.v, r.tone, r.note]), [['외국인 순매수', '순매수 커지는 중', 'up', '5일 연속 +6.8조'], ['해외 ETF', '유출로 돌아섬', 'dn', '이번 주 −1.2억$'],
    ['공매도 잔고', '줄어듦(숏커버링)', 'up', '이번 주 −0.3조'], ['대차 잔고', '늘어남', 'dn', '이번 주 +1.3조'], ['차트 추세', '하락 추세 속 반등', 'mid', '20일선 +2.7%']]);
  assert.equal(OC.figFlow(fr.slice(0, 1), { pos: false, n: 1, sum: -0.93, prev: { n: 5, sum: 6.8 } }, null).rows[0].note, '하루 −0.9조, 그 앞 5일 +6.8조');
  assert.equal(OC.figFlow([], null, null), null);
  const s = OC.figSector([{ name: '보안', word: '강해짐', cls: 'gup' }, { name: '전력', word: '강해짐', cls: 'gup' }, { name: 'AI', word: '갈림', cls: 'gmid' }], '11/30');
  assert.deepEqual(s.groups.map(g => [g.word, g.tone, g.names.length]), [['강해짐', 'up', 2], ['갈림', 'mid', 1]]);
  // 채널과 인물: 효친클럽 가장 최근 나잇효 요약, 앞 네 줄
  const vids = [{ channel: '효친클럽', uploaded_at: '2026-12-05T07:20:00Z', kind: 'video', title: '1205 나잇효', url: 'https://y/a',
      summary: '요지: 코스피 -2.2%, 외국인 1조 매도\n반도체와 소부장: 미국 규제로 하락\n방산: 강세\n그래서: 실적 확인\n남는 줄' },
    { channel: '효친클럽', uploaded_at: '2026-12-04T07:20:00Z', kind: 'video', title: '1204 나잇효', summary: '하루 전' },
    { channel: '효친클럽', uploaded_at: '2026-12-05T08:09:00Z', kind: 'post', title: '12/5 나잇효 링크', summary: '안내' },
    { channel: '메리츠증권', uploaded_at: '2026-12-05T23:00:00Z', title: '나잇효 아님' }];
  const ni = OC.figNight(vids, '2026-12-06');
  assert.equal(ni.head, '12/5 (토) 나잇효');
  assert.deepEqual(ni.lines.map(r => [r.k, r.v]), [['', '코스피 -2.2%, 외국인 1조 매도'], ['반도체와 소부장', '미국 규제로 하락'], ['방산', '강세'], ['그래서', '실적 확인']]);
  assert.equal(ni.more, 1);
  assert.equal(ni.url, 'https://y/a');
  assert.equal(ni.late, undefined);
  assert.deepEqual(OC.figNight(vids, '2026-12-12'), { none: true });
  // 링크 글만 있고 영상 정리가 없는 날은 못 읽었다고 적는다. 오늘 올라온 예고 글은 세지 않는다
  const missed = [...vids, { channel: '효친클럽', uploaded_at: '2026-12-06T07:11:00Z', kind: 'post', title: '[12/6 나잇효] 희토류' }];
  assert.equal(OC.figNight(missed, '2026-12-07').late, '12/6 나잇효는 아직 못 읽음');
  assert.equal(OC.figNight(missed, '2026-12-07').head, '12/5 (토) 나잇효');
  assert.equal(OC.figNight(missed, '2026-12-06').late, undefined);
  assert.deepEqual(OC.figNight([missed.at(-1)], '2026-12-07'), { none: true, late: '12/6 나잇효는 아직 못 읽음' });
  // 일정: 큰 일정 먼저 넷까지 날짜순, 이유는 의견의 w, 없으면 기본 이유
  const cal = OC.figCal([{ d: '2026-12-08', t: '옵션만기', big: false }, { d: '2026-12-10', t: 'FOMC(점도표)', big: true, w: '점도표가 내년 인하 횟수를 정함' },
    { d: '2026-12-10', t: '美 CPI', big: true }, { d: '2026-12-01', t: '지난 일', big: true }], '2026-12-06');
  // 카드에는 날짜와 이름만(이유와 예상치는 아래 '다가오는 주의할 일정')
  assert.deepEqual(cal.rows.map(r => [r.k, r.v, r.tone, r.note]), [['12/8 D-2', '옵션만기', '', undefined], ['12/10 D-4', 'FOMC(점도표)', 'gold', undefined], ['12/10 D-4', '美 CPI', 'gold', undefined]]);
  assert.equal(OC.figCal([], '2026-12-06'), null);
});

test('특이점, 일정: 새 형식이 없으면 옛 형식으로', () => {
  assert.deepEqual(OC.issues(rows[1].body).map(x => [x.tag, x.head, x.body, x.tone]), [['반응 엇갈림', '전력기기 급락.', '4주 급등 뒤', 'mid']]);
  assert.equal(OC.issues({ issues: [{ head: 'A', tone: 'weird' }] })[0].tone, 'mid');
  // 의견의 sched는 30일 안 정책 확인 날까지 넣으므로 30일 안만 남긴다(12/31은 들어가고 1/7은 빠짐)
  const s1 = OC.sched({ sched: [{ d: '2026-12-10', when: '새벽', t: 'FOMC', w: '왜' }, { d: '2027-01-07', t: '먼 일' }] }, [], [], '2026-12-06', t => /FOMC/.test(t));
  assert.deepEqual(OC.sched({ sched: [{ d: '2026-12-31', t: '국민연금 외환스와프 만료' }] }, [], [], '2026-12-06').items.map(x => x.t), ['국민연금 외환스와프 만료']);
  // 예상, 좋음, 주의는 글이 있는 것만 넘긴다
  const sp = OC.sched({ sched: [{ d: "2026-12-10", t: "美 CPI", w: '왜', exp: '근원 전월비 0.3%', good: '0.2% 이하', bad: ' ', x: 1 }] }, [], [], '2026-12-06');
  assert.deepEqual([sp.items[0].exp, sp.items[0].good, "bad" in sp.items[0], "x" in sp.items[0]], ['근원 전월비 0.3%', '0.2% 이하', false, false]);
  assert.equal(s1.src, 'day'); assert.deepEqual(s1.items.map(x => [x.t, x.big]), [['FOMC', true]]);
  const s2 = OC.sched({}, [{ items: [{ end: '2026-12-11', t: '정기변경', w: '패시브' }] }], [], '2026-12-06');
  assert.equal(s2.src, 'cal');
  const s3 = OC.sched({}, [], [{ d: '2026-12-08', t: '옵션만기' }], '2026-12-06');
  assert.equal(s3.src, 'events'); assert.equal(s3.items[0].t, '옵션만기');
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

test('맨 위 한 칸: top, 되돌리는 조건과 기준 밀림, 같은 판정 며칠째', () => {
  assert.equal(OC.top({}), null);
  const X = OC.top({ top: { line: '사지 않는다', press: [{ no: 3, t: '외국인이 판다', n: '−11조' }, { no: 9, t: '탭 밖' }, { n: '이름 없음' }], todo: ['쫓지 않는다'] } });
  assert.deepEqual(X, { line: '사지 않는다', next: '', press: [{ no: '3', t: '외국인이 판다', n: '−11조' }, { no: '', t: '탭 밖', n: '' }], hold: [], todo: ['쫓지 않는다'], lead: [] });
  const row = (d, stance, ts, chg) => ({ kind: 'daily', for_date: d, stance, body: { conds: [{ tone: 'dn', label: '비중 축소', if: 'x' }, { tone: 'up', label: '비중 유지로 복귀', if: 'y', chg, items: ts.map((t, i) => ({ t, now: '지금', ok: i === 0 })) }] } });
  const a = row('2026-12-14', '경계', ['외국인 순매수', '20일선 회복']), b = row('2026-12-15', '경계', ['외국인 순매수', '20일선 이틀 지킴']);
  const g = OC.gates(b, a);
  assert.deepEqual([g.label, g.items.length, g.done, g.changed, g.chg], ['비중 유지로 복귀', 2, 1, true, '']);
  assert.equal(OC.gates(a, a).changed, false);
  assert.equal(OC.gates(b, { ...a, stance: '관망' }).changed, false); // 판정이 바뀐 날은 조건이 달라도 된다
  assert.equal(OC.gates({ body: { conds: [{ label: '옛', if: 'x' }] } }, a), null);
  const days = [row('2026-12-11', '비중 유지', ['a']), row('2026-12-12', '경계', ['a']), a, b];
  assert.equal(OC.stanceDays(days, b), 4); assert.equal(OC.stanceDays(days, days[0]), 1); assert.equal(OC.stanceDays([], null), 0);
  assert.equal(OC.issues({ issues: [{ head: 'A', so: '그래서' }] })[0].so, '그래서');
});

test('주간 한눈에: top이 있으면 고르고, 없으면 null(옛 주간), 지난 주간', () => {
  assert.equal(OC.insight(rows[0]).top, null);
  const W = OC.insight({ headline: 'h', body: { flow: 'f', top: { line: '사지 않는다', happened: [{ tone: 'x', t: '급락', n: '−5%' }, { n: '이름 없음' }], moved: [{ k: '걱정', from: '금리', to: 'AI 자금' }, { k: '끝 없음', from: 'a' }], todo: ['기다린다'], up: '회복' }, review: [{ tone: 'up', label: '맞음', t: '긴 글', s: '짧게' }] } });
  assert.deepEqual(W.top, { line: '사지 않는다', next: '', happened: [{ tone: 'mid', t: '급락', n: '−5%' }], moved: [{ k: '걱정', from: '금리', to: 'AI 자금' }], todo: ['기다린다'], up: '회복', dn: '' });
  assert.equal(W.review[0].s, '짧게');
  assert.equal(OC.pick([rows[0], { ...rows[0], id: 9, for_date: '2026-12-06' }], '2026-12-07').prevWeekly.id, 1);
});

test('맨 위 칸 돈이 가는 곳: 판정 낱말만, 여섯까지, 미국 표시', () => {
  const X = OC.top({ top: { line: '지수는 경계, 보안은 주도', lead: [
    { name: '사이버보안', v: '주도', n: '16개 중 15개 상승 추세', do: '눌림에서 산다' },
    { name: 'AI HW', v: '소외' }, { name: '양자', v: '모름' }, { name: 'CRWD', mk: 'US', v: '주도 시작' }, { v: '주도' },
    { name: '우주', v: '꺾임' }, { name: '바이오', v: '주도' }] } });
  assert.equal(X.lead.length, 5);
  assert.deepEqual(X.lead.map(i => i.tone), ['up', 'n', 'up', 'dn', 'up']);
  assert.equal(X.lead[2].mk, 'US');
  assert.equal(X.lead[0].do, '눌림에서 산다');
  assert.deepEqual(OC.top({ top: { line: '옛 의견' } }).lead, []);
});
