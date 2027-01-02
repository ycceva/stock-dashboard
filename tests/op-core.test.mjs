import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const OC = require('../op-core.js');

const G = (v1, t1) => ({ 1: { v: v1, tone: t1, why: '금리' }, 2: { v: '확장 후반', tone: 'mid' }, 5: { v: '조심', tone: 'mid', chg: '한 칸 더 조심' } });
const rows = [
  { id: 1, kind: 'daily', for_date: '2026-11-30', written_at: '2026-11-30T00:00:00Z', headline: '첫 의견', body: { grades: G('금리 부담', 'dn') } },
  { id: 2, kind: 'daily', for_date: '2026-12-05', written_at: '2026-12-05T01:23:00Z', headline: '옛 형식', stance: '비중 유지', body: { changes: ['반응 엇갈림: 전력기기 급락. 4주 급등 뒤'] } },
  { id: 3, kind: 'daily', for_date: '2026-12-06', written_at: '2026-12-05T23:30:00Z', headline: '새 형식', stance: '비중 유지', body: { say: '첫째. 둘째.\n셋째. 넷째.', grades: G('부담', 'dn'), conds: [{ tone: 'dn', label: '매수 중단', if: '5,000 이탈' }] } },
  { id: 4, kind: 'daily', for_date: '2026-12-07', written_at: '2026-12-06T23:30:00Z', headline: '다음 날', stance: '관망', body: { grades: G('완화', 'up') } },
];

test('고르기: 오늘 의견, 판정 있는 최근 의견과 그 앞', () => {
  const K = OC.pick(rows, '2026-12-06');
  assert.equal(K.day.row.id, 3); assert.equal(K.day.current, true);
  assert.equal(K.prevDay.id, 2);
  assert.equal(K.graded.id, 3);
  assert.equal(K.prevGraded.id, 1); // 판정이 없는 의견은 건너뛴다
  const L = OC.pick(rows, '2026-12-07');
  assert.equal(L.prevGraded.id, 3);
  // 오늘 의견이 아직이면 가장 최근 것(current false), 판정은 그 앞에서 판정이 있는 것
  const E = OC.pick(rows.slice(0, 2), '2026-12-06');
  assert.equal(E.day.current, false); assert.equal(E.graded.id, 1);
});

test('오늘 의견: 줄바꿈으로 나눈 글, 조건', () => {
  assert.deepEqual(OC.sayParts(rows[2]), ['첫째. 둘째.', '셋째. 넷째.']);
  assert.deepEqual(OC.sayParts(rows[1]), ['옛 형식']);
  // 옛 의견의 action은 따로 칸 없이 의견 끝 문장으로
  assert.deepEqual(OC.sayParts({ headline: '판단', body: { action: '비중 유지, 추격 매수는 쉰다.' } }), ['판단', '비중 유지, 추격 매수는 쉰다.']);
  assert.deepEqual(OC.conds(rows[2].body), { items: [{ tone: 'dn', label: '매수 중단', t: '5,000 이탈', items: [] }] });
  // 조건마다 체크 항목(✓/○, 지금 값)을 같이 넘긴다
  const ci = OC.conds({ conds: [{ tone: 'up', label: '분할 매수 재개', if: 'x', items: [{ t: '외국인 순매수', now: '12일째 매도', ok: false }, { t: '60일선 위', ok: true }, { now: '빈 조건' }] }] });
  assert.deepEqual(ci.items[0].items, [{ t: '외국인 순매수', now: '12일째 매도', ok: false }, { t: '60일선 위', now: '', ok: true }]);
  assert.equal(OC.conds({}), null);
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
  // 앤트로픽 ARR: 숫자와 판정은 발표값, 추정은 곁에만. 선도 마지막 발표까지만
  const arrOf = rep => OC.figCycle({ direction: {} }, { cards: [{ key: 'revenue', labs: [{ name: 'OpenAI' }, { name: 'Anthropic', big: '$81B', est: '$111B', range: [91.2, 135.8], rep, series: [['2026-10-26', 79], ['2026-11-02', 82], ['2026-12-27', 111]] }] }] })?.arr;
  const a = arrOf({ d: '2026-10-31', v: 81, by: '회사 발표', word: '새 발표 없음', tone: 'mid', now: 13.6, was: { d: '2025-10-15', v: 7 } });
  assert.deepEqual([a.big, a.word, a.asOf, a.by, a.est, a.range, a.was.v, a.was.x.toFixed(1), a.vals], ['$81B', '새 발표 없음', '10/31', '회사 발표', '$111B', '$91~136B', '$7B', '11.6', [79]]);
  assert.equal(arrOf(null), undefined);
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

test('내 답 단추: 마지막 답만 눌린 모양, 못 불러오면 못 누르고 까닭을 적는다', () => {
  const V = require('../op-view.js'), P = require('../predict-core.js');
  const html = vote => V.render({ day: { row: { for_date: '2026-12-06', body: {} }, current: true }, say: [], conds: null, top: null, gates: null, days: 1, scale: [], graded: null, cards: [], figs: {}, issues: [], overview: null, vote });
  const list = [{ for_date: '2026-12-06', v: 'yes', at: '2026-12-06T00:00:01Z' }, { for_date: '2026-12-06', v: 'no', at: '2026-12-06T00:00:02Z' }, { for_date: '2026-12-05', v: 'dk', at: '2026-12-06T00:00:03Z' }];
  const h = html({ d: '2026-12-06', v: P.votes(list, []).today('2026-12-06'), off: false, err: null });
  assert.deepEqual([...h.matchAll(/data-vote="(\w+)" data-date="2026-12-06" aria-pressed="(\w+)"/g)].map(m => m[1] + m[2]), ['yesfalse', 'notrue', 'dkfalse']);
  assert.ok(!h.includes(' disabled'));
  const x = html({ d: '2026-12-06', v: null, off: true, err: '못 불러옴' });
  assert.equal(x.match(/ disabled/g).length, 3); assert.ok(x.includes('못 불러옴') && !x.includes('aria-pressed="true"'));
  assert.ok(!html(null).includes('data-vote'));
});
