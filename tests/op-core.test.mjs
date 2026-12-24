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
  assert.deepEqual(OC.figPrice([{ name: '물가', big: '재가속', sub: '근원 PCE 3.26%', tone: 'dn', spark: [[1, 2]], ref: 2 }]).rows, [{ k: '물가', v: '재가속', note: '근원 PCE 3.26%', tone: 'dn', spark: [[1, 2]], ref: 2 }]);
  assert.deepEqual(OC.figPrice([{ key: 'real', name: '실질', big: '+1' }, { key: 'hy', name: '하이일드', big: '3%p' }]).rows.map(r => r.k), ['하이일드']); // 실질정책금리는 1번 탭에만
  assert.equal(OC.figPrice([{ key: 'y10', name: '10년', big: '5%', asOf: '12/23' }, { key: 'pce', name: 'PCE', big: '3%', asOf: '11월분' }]).asOf, '금리 12/23, 물가 11월분');
  assert.equal(OC.figPrice([]), null);
  // 경기: 2번 탭 계산 결과를 그대로 쓴다(미국 급락 경고, 방향 셋, 코스피 자리)
  const c = OC.figCycle({ phase: { alarms: 3, recAlarms: 0 }, checks: [{ name: '긴축', side: 'tight', state: 'alarm' }, { name: '성장', side: 'rec', state: null }], yard: { kospi: 5241 }, price: { text: '몸집으로 보면 비싸다' },
    direction: { krLead: { asOf: '2026-10-01', value: 103.71, chip: '꺾임', tone: 'dn', series: [['a', 104], ['b', 103.7]] }, exports: { asOf: '2026-10-01', yoy3m: 84.7, chip: '강함', tone: 'up', series: [['a', 40]] } } });
  assert.equal(c.line, '미국은 침체 신호 없음, 한국 경기는 느려지는 중');
  assert.deepEqual(c.rows.map(r => [r.k, r.v, r.note, r.spark]), [['한국 선행지수', '꺾임', '10월 103.7', [[104, 103.7]]], ['일평균 수출', '강함', '10월 +85%', [[40]]]]);
  assert.equal(c.arr, null);
  // 앤트로픽 ARR: 최근 4주 증가율을 그 앞 4주와 견준다
  const wkly = g => { let v = 10; return Array.from({ length: 60 }, (_, i) => [new Date(Date.UTC(2026, 0, 5 + 7 * i)).toISOString().slice(0, 10), (v *= 1 + g(i))]); };
  const ar = g => { const s = wkly(g), chg = (s.at(-1)[1] / s.at(-5)[1] - 1) * 100; return OC.figCycle({ direction: {} }, { cards: [{ key: 'revenue', labs: [{ name: 'OpenAI' }, { name: 'Anthropic', big: '$108B', chg, asOf: s.at(-1)[0], series: s }] }] }).arr; };
  assert.deepEqual([ar(() => .03).word, ar(i => (i > 55 ? .05 : .02)).word, ar(i => (i > 55 ? .02 : .05)).word, ar(() => 0).word, ar(i => (i > 55 ? -.03 : .02)).word], ['계속 느는 중', '점점 빨리 느는 중', '늘지만 느려지는 중', '멈춤', '줄어드는 중']);
  assert.deepEqual([ar(() => .03).big, ar(() => .03).vals.length, ar(() => .03).was.x.toFixed(2)], ['$108B', 53, (1.03 ** 52).toFixed(2)]);
  assert.equal(OC.figCycle({ direction: {}, checks: [] }), null);
  // 수급: 3번 탭 요약(flow-core digest)의 말과 숫자를 바꾸지 않고, 코스피를 같은 날짜에 맞춘다
  const dig = { days: ['2026-12-22', '2026-12-23'], line: '외국인은 13일 팔다 하루 멈춤', rows: [{ key: 'FOREIGN', name: '외국인', word: '13일 팔다 하루 멈춤', tone: 'mid', s5: -2.28, txt: '−2.3조', asOf: '2026-12-23', vals: [-1.1, 0.02] }] };
  const f = OC.figFlow(dig, { trend: { name: '하락 추세 속 반등', tone: 'mid', gap20Pct: 0.8 } }, [['2026-12-21', 0, 0, 0, 1], ['2026-12-23', 0, 0, 0, 5223.44]]);
  assert.deepEqual([f.line, f.span, f.rows[0].v, f.rows[0].txt, f.rows[0].up], [dig.line, '12/22~12/23', '13일 팔다 하루 멈춤', '−2.3조', false]);
  assert.deepEqual([f.kospi.vals, f.kospi.now, f.kospi.gap], [[null, 5223.44], '5,223', '20일선 +0.8%']);
  assert.equal(OC.figFlow(null, null, null), null);
  const s = OC.figSector([{ name: '보안', word: '강해짐', cls: 'gup', one: 'a' }, { name: '전력', word: '강해짐', cls: 'gup', one: 'b' }, { name: 'AI', word: '갈림', cls: 'gmid', one: '메모리 걱정' }, { name: '광', word: '그대로', dir: '그대로', cls: 'gn', one: 'x' }], '12/24',
    names => (names.includes('전력') ? [{ n: '두산', chg: 9.8, vr: 2.7, why: '수주', news: false }] : []), '12/23');
  assert.deepEqual(s.groups.map(g => [g.word, g.tone, g.names.length, g.one]), [['강해짐', 'up', 2, ''], ['갈림', 'mid', 1, '메모리 걱정'], ['그대로', 'n', 1, '']]);
  assert.deepEqual(s.groups[0].picks, [{ n: '두산', chg: '+9.8%', up: true, vr: '거래량 2.7배', why: '수주', news: false }]);
  // 채널과 인물: 효친클럽 텔레그램 특징주. 내용은 댓글창 줄, 가장 최근 하루 치
  const P = (video_id, uploaded_at, title, summary = '') => ({ channel: '효친클럽', kind: 'post', video_id, uploaded_at, title, summary });
  const st = [P('tg:1', '2026-12-04T21:28:00Z', '12/5 특징주', '제목만'),
    P('tgc:1:9', '2026-12-04T21:30:00Z', '12/5 특징주 댓글', '12/4 미국장: 나스닥 -1.33%\n[52주 신고가] 포티넷\n그래서: PCE 확인\n라벨 없는 줄'),
    P('tgc:1:12', '2026-12-04T22:06:00Z', '12/5 특징주 댓글(추가분)', '브로드컴 실적(CNBC): 매출 354억'),
    P('tgc:0:5', '2026-12-03T21:30:00Z', '12/4 특징주 댓글', '하루 전'), P('tg:2', '2026-12-04T23:09:00Z', '12/5 모닝효 안내', '안내'),
    { channel: '효친클럽', kind: 'video', video_id: 'v', uploaded_at: '2026-12-05T07:20:00Z', title: '1205 나잇효 특징주', summary: '방송' }];
  const x1 = OC.figStocks(st, '2026-12-05');
  assert.equal(x1.day, '12/5 (토)'); assert.equal(x1.miss, undefined); assert.equal(x1.more, 0);
  assert.deepEqual(x1.lines, [{ k: '12/4 미국장', v: '나스닥 -1.33%' }, { k: '52주 신고가', v: '포티넷' }, { k: '', v: '라벨 없는 줄' }, { k: '브로드컴 실적(CNBC)', v: '매출 354억' }, { k: '그래서', v: 'PCE 확인' }]);
  const x2 = OC.figStocks(st, '2026-12-05', 3);
  assert.deepEqual([x2.lines.map(r => r.k), x2.more], [['12/4 미국장', '52주 신고가', '그래서'], 2]);
  // 글은 올라왔는데 댓글창을 못 읽은 날
  const x3 = OC.figStocks([...st, P('tg:3', '2026-12-05T21:25:00Z', '12/6 특징주', '댓글창 읽기 실패')], '2026-12-06');
  assert.deepEqual([x3.day, x3.miss], ['12/5 (토)', '12/6 글은 못 읽음']);
  const x4 = OC.figStocks([P('tg:3', '2026-12-05T21:25:00Z', '12/6 특징주', '실패')], '2026-12-06');
  assert.deepEqual([x4.day, x4.lines, x4.miss], ['', [], '12/6 글은 못 읽음']);
  assert.deepEqual(OC.figStocks(st, '2026-12-12'), { none: true });
});

test('특이점, 일정: 새 형식이 없으면 옛 형식으로', () => {
  assert.deepEqual(OC.issues(rows[1].body).map(x => [x.tag, x.head, x.body, x.tone]), [['반응 엇갈림', '전력기기 급락.', '4주 급등 뒤', 'mid']]);
  assert.equal(OC.issues({ issues: [{ head: 'A', tone: 'weird' }] })[0].tone, 'mid');
  assert.equal(OC.issues({ issues: Array.from({ length: 10 }, (_, i) => ({ head: 'H' + i })) }).length, 8);
  // 의견의 sched는 30일 안 정책 확인 날까지 넣으므로 30일 안만 남긴다(12/31은 들어가고 1/7은 빠짐)
  const s1 = OC.sched({ sched: [{ d: '2026-12-10', when: '새벽', t: 'FOMC', w: '왜' }, { d: '2027-01-07', t: '먼 일' }] }, [], [], '2026-12-06', t => /FOMC/.test(t));
  assert.deepEqual(OC.sched({ sched: [{ d: '2026-12-31', t: '국민연금 외환스와프 만료' }] }, [], [], '2026-12-06').items.map(x => x.t), ['국민연금 외환스와프 만료']);
  // 예상, 좋음, 주의는 글이 있는 것만 넘긴다
  const sp = OC.sched({ sched: [{ d: "2026-12-10", t: "美 CPI", w: '왜', exp: '근원 전월비 0.3%', good: '0.2% 이하', bad: ' ', x: 1 }] }, [], [], '2026-12-06');
  assert.deepEqual([sp.items[0].exp, sp.items[0].good, "bad" in sp.items[0], "x" in sp.items[0]], ['근원 전월비 0.3%', '0.2% 이하', false, false]);
  assert.equal(s1.src, 'day'); assert.deepEqual(s1.items.map(x => [x.t, x.big]), [['FOMC', true]]);
  // 의견이 빠뜨린 큰 일정은 달력에서 잇고, 이미 있는 것은 겹치지 않는다
  const s4 = OC.sched({ sched: [{ d: '2027-01-13', t: '미국 12월 CPI', w: '왜' }] }, [], [{ d: '2027-01-13', t: '美 CPI' }, { d: '2027-01-08', t: '美 고용보고서' }, { d: '2027-01-12', t: '작은 일' }], '2026-12-24', x => /CPI|고용/.test(x));
  assert.deepEqual(s4.items.map(x => x.t), ['美 고용보고서', '미국 12월 CPI']);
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

test('맨 위 칸 돈이 가는 곳: 판정 낱말만, 넷까지, 소외는 남는 자리에', () => {
  const X = OC.top({ top: { line: '지수는 경계, 보안은 주도', lead: [
    { name: '사이버보안', v: '주도', n: '16개 중 15개 상승 추세', do: '눌림에서 산다' },
    { name: 'AI HW', v: '소외' }, { name: '양자', v: '모름' }, { name: 'CRWD', mk: 'US', v: '주도 시작' }, { v: '주도' },
    { name: '우주', v: '꺾임' }, { name: '바이오', v: '주도' }] } });
  assert.deepEqual(X.lead.map(i => i.name), ['사이버보안', 'CRWD', '우주', '바이오']);
  assert.deepEqual(X.lead.map(i => i.tone), ['up', 'up', 'dn', 'up']);
  assert.equal(X.lead[1].mk, 'US');
  const few = OC.top({ top: { line: 'x', lead: [{ name: 'AI HW', v: '소외' }, { name: '보안', v: '주도' }, { name: '전력', v: '소외' }] } });
  assert.deepEqual(few.lead.map(i => i.name), ['보안', 'AI HW', '전력']);
  assert.equal(X.lead[0].do, '눌림에서 산다');
  assert.deepEqual(OC.top({ top: { line: '옛 의견' } }).lead, []);
});
