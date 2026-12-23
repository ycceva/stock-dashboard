// 읽기 전용 공유 쪽의 글(12/22 사용자: 뮤즈, 피클 같은 다른 AI가 링크로 읽고 같이 주식 얘기).
// 숫자 먼저, Claude 의견은 뒤에: 다른 AI가 먼저 혼자 판단하고 그다음 Claude 의견을 따지게 한다(같은 모델 편향 깨기).
// d = 대시보드 사본(share_page 'main') 위에 여는 순간 계산한 한국 시장 칸(share-core.js, liveAt, srcAt)을 덮은 것. day, week = 가장 최근 market_opinions 행.
// 투자의견 탭에서 '원문과 기록'만 뺀다. 내 메모는 넣지 않는다.
// deno-lint-ignore-file no-explicit-any
type Any = any;
const arr = (x: Any): Any[] => (Array.isArray(x) ? x : []);
const has = (v: Any) => v !== null && v !== undefined && v !== '';
const sg = (v: Any, d = 1) => (typeof v === 'number' ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) : '');
const num = (v: Any, d = 0) => (typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }) : has(v) ? String(v) : '');
const md = (s: Any) => { const m = String(s || '').match(/^(\d{4})-?(\d{2})-?(\d{2})/); return m ? `${+m[2]}/${+m[3]}` : String(s || ''); };
const txt = (v: Any): string => (typeof v === 'string' ? v : v && typeof v === 'object' ? [v.v, v.why || v.text].filter(has).join(': ') : has(v) ? String(v) : '');
const cell = (v: Any) => txt(v).replace(/\|/g, '/').replace(/\n/g, ' ');
const table = (head: string[], rows: Any[][]) => rows.length
  ? ['', `| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.map(cell).join(' | ')} |`)].join('\n') : '';
const join = (parts: Any[]) => parts.filter(has).join('\n');
const TABS: Record<string, string> = { 1: '물가금리정책', 2: '경기와 밸류', 3: '수급과 차트', 4: '종목과 섹터', 5: '채널과 인물', 6: '경제 일정' };
const TONE: Record<string, string> = { up: '우호', mid: '엇갈림', dn: '부담' };

const kst = (iso: Any) => { const t = Date.parse(iso); if (!isFinite(t)) return ''; const k = new Date(t + 9 * 3600e3).toISOString(); return `${+k.slice(5, 7)}/${+k.slice(8, 10)} ${k.slice(11, 16)}`; };
function head(d: Any, day: Any, week: Any) {
  const live = d?.liveAt
    ? `- 한국 시장(지수, 차트, 수급, 섹터, 관심종목, 코드 채점): ${kst(d.srcAt) || '?'} 자료 수집 기준, 링크를 열 때 계산(${kst(d.liveAt)}). 수집은 평일 08:00, 15:45 장 마감 직후, 18:50`
    : `- 한국 시장: 지금 계산하지 못해 대시보드 사본(${d?.builtAt || '없음'})을 보여 줌`;
  return join([
    '# 시장 브리핑: 숫자, 관심종목, Claude 투자의견',
    live,
    `- 금리, 물가, 경기: ${d?.builtAt || '없음'} 대시보드 기준(발표 때만 바뀜). 숫자마다 날짜는 그 줄에 적힘`,
    `- 매일 의견 ${day?.for_date || '없음'}, 주간 의견 ${week?.for_date || '없음'}`,
    arr(d?.errors).length ? `- 계산 못 한 칸: ${arr(d.errors).join(', ')}` : '',
    '\n읽는 AI에게',
    '- 1~3장은 데이터다. 먼저 이것만 보고 (1) 한국 주식 비중을 늘릴지 줄일지, (2) 돈이 어느 테마로 가는지 스스로 판단해 달라.',
    '- 4~6장은 Claude(다른 AI)가 쓴 의견과 그 성적이다. 판단한 뒤 비교해서 틀렸거나 놓친 것, 지나치게 조심하거나 낙관한 곳을 짚어 달라.',
    '- 4장 매일 의견과 5장 주간 의견의 역할: 주간(일요일)이 그 주의 큰 방향과 기준선이고, 매일(08:30, 미국 장 마감 뒤)은 그 기준선에서 그날 바뀐 것만 쓴다. 지금 판정은 4장이 최신이다.',
    '- 단위: 조 = 조 원, 억$ = 억 달러, %p = 퍼센트포인트. 날짜는 한국 날짜, 월/일.',
    '\n숫자 정의',
    '- 외국인 현물: 코스피(유가증권시장) 주식만. 코스닥, 선물, 옵션은 안 들어감. 한국은행 ECOS(하루 늦음), 그 사이 날은 네이버 증권 당일 집계',
    '- 외국인 선물: KRX 코스피200 선물 외국인 순매수(계약 금액, 정규장). 지난 날짜를 받을 수 없어 12/22부터 매일 쌓는다. 현물 매도와 선물 매수가 같이 나오면 헤지나 차익일 수 있다',
    '- 개인 빚: 금융투자협회 종합통계(영업일 하루 뒤). 신용잔고 = 증권사 돈을 빌려 산 주식, 반대매매 = 못 갚아 강제로 판 금액. 자리 = 2021년 10월부터 자료에서 낮은 쪽부터 몇 %. 과열은 코스피 신용 ÷ 시가총액이 상위 10%',
    '- 해외 한국 ETF 자금: iShares EWY + EEM, IEMG의 한국 몫(한국 비중 약 18%)의 주식 수 변화 × NAV',
    '- 주봉 상승 추세: 5주선이 20주선 위이고 종가도 그 위. 주 중간에는 이번 주 봉이 잠정이다(관심종목 주간 칸에 (잠정) 표시)',
    '- (코드 규칙)이라 적힌 판정은 대시보드 코드가 숫자로 정한 것이고 Claude 의견이 아니다',
  ]);
}

function indices(IX: Any) {
  if (!IX?.kospi || !IX?.kosdaq) return '';
  const a = IX.kospi, b = IX.kosdaq, r = (l: string, f: (x: Any) => Any) => [l, f(a), f(b)];
  return join(['### 두 지수', table(['', '코스피', '코스닥'], [
    r('종가', x => `${num(x.close, 2)} (${md(x.asOf)})`),
    r('하루', x => `${sg(x.chg1d)}%`), r('5일', x => `${sg(x.chg5d)}%`), r('20일', x => `${sg(x.chg20d)}%`),
    r('20일선 대비', x => `${sg(x.vs20)}%`), r('60일선 대비', x => `${sg(x.vs60)}%`), r('이평 배열', x => x.name || ''),
    r('60일 고점 대비', x => `${sg(x.fromHi60)}%${x.newHigh20 ? ', 20일 고점 돌파' : ''}`),
  ]), IX.lead?.text ? `- ${IX.lead.text}` : '']);
}

function chart(C: Any) {
  if (!C) return '';
  const t = C.trend || {}, p = C.position || {}, m = C.temperature || {}, iv = C.investors || {};
  return join(['### 코스피 차트(일봉)',
    `- 추세: ${t.name || ''} (20일선 ${num(t.ma20)}, 60일선 ${num(t.ma60)}, 120일선 ${num(t.ma120)}, 20일선과 ${sg(t.gap20Pct)}%)`,
    `- 온도: ${m.label || ''} (RSI ${num(m.rsi, 1)}, %b ${num(m.pctB, 2)})`,
    p.low60d && p.high1y ? `- 위치: 60일 저점 ${num(p.low60d.v)}(${md(p.low60d.date)}) 대비 ${sg(p.low60d.fromPct)}%, 1년 고점 ${num(p.high1y.v)}(${md(p.high1y.date)}) 대비 ${sg(p.high1y.fromPct)}%` : '',
    has(C.volumeVs20d) ? `- 거래량: 20일 평균의 ${num(C.volumeVs20d, 2)}배` : '',
    has(iv.foreign) ? `- 그날 투자자: 외국인 ${sg(iv.foreign, 2)}조, 기관 ${sg(iv.inst, 2)}조, 5일 외국인 ${sg(iv.foreign5d, 2)}조, 기관 ${sg(iv.inst5d, 2)}조` : '']);
}

function flow(F: Any) {
  if (!F) return '';
  const f = F.foreign || {}, run = F.run, e = F.etf, fx = F.usdkrw || {};
  return join([`### 수급 (${md(F.asOf)})`,
    F.verdict?.v ? `- 수급 판정(코드 규칙): ${F.verdict.v}. ${F.verdict.why || ''}` : '',
    !f.missing ? `- 외국인 현물(코스피만, 선물 빠짐): 그날 ${sg(f.today, 2)}조, 이번 주 ${sg(f.week, 2)}조, 지난주 ${sg(f.prevWeek, 2)}조, 이번 달 ${sg(f.month, 2)}조` : '',
    run ? `- 외국인 연속: ${run.buying ? '순매수' : '순매도'} ${run.days}일째(${md(run.from)}부터) 누적 ${sg(run.sum, 2)}조` : '',
    F.futures ? `- 외국인 코스피200 선물(${md(F.futures.since)}부터 쌓는 중): ${md(F.futures.asOf)} ${sg(F.futures.last, 2)}조` +
      (has(F.futures.week) ? `, 이번 주 ${F.futures.weekDays}일 ${sg(F.futures.week, 2)}조. 이번 주 현물과 짝: ${F.futures.withSpot}` : '') + `, ${F.futures.runDays}일째 ${F.futures.runBuying ? '매수' : '매도'}` : '',
    F.credit ? `- 개인 빚(금투협, ${md(F.credit.asOf)}): ${F.credit.chip}. 코스피 신용잔고 ${num(F.credit.kospi, 1)}조` +
      (has(F.credit.kospiPctOfMcap) ? `(시가총액의 ${num(F.credit.kospiPctOfMcap, 2)}%, ${md(F.credit.since)}부터 낮은 쪽에서 ${F.credit.kospiRankPct}% 자리)` : `(${md(F.credit.since)}부터 낮은 쪽에서 ${F.credit.kospiRankPct}% 자리, 금액 기준)`) +
      (has(F.credit.kosdaq) ? `, 코스닥 ${num(F.credit.kosdaq, 1)}조(${F.credit.kosdaqRankPct}% 자리)` : '') +
      (has(F.credit.forcedAvg5) ? `, 반대매매 5일 평균 ${F.credit.forcedAvg5}억(중앙값 ${F.credit.forcedMedian}억, 상위 10% 선 ${F.credit.forcedTop10}억)` : '') +
      (has(F.credit.deposit) ? `, 예탁금 ${num(F.credit.deposit, 1)}조` : '') : '',
    e ? `- 해외 한국 ETF 자금: 5일 ${sg(e.sum5, 1)}억$, 20일 ${sg(e.sum20, 1)}억$, ${e.streakInflow ? '유입' : '유출'} ${e.streakWeeks}주 연속` : '',
    has(fx.now) ? `- 원/달러: ${num(fx.now, 1)}원 (1주 ${sg(fx.week, 1)}, 1달 ${sg(fx.month, 1)})` : '']);
}

function macro(P: Any, R: Any) {
  if (!P && !R) return '';
  const rows = arr(P?.scorecard).map(r => [r.name, r.now, r.line, r.position, r.why]);
  return join(['### 금리, 물가, 달러, 신용',
    P?.verdict ? `- 판정(코드 규칙): ${txt(P.verdict)}` : '',
    table(['항목', '지금', '기준선', '위치', '뜻'], rows),
    R ? `- 금리: 미 10년 ${num(R.us10y, 2)}%(1달 ${sg(R.us10yChg1m, 2)}%p), 미 10년−3개월 ${sg(R.usSpread10y3m, 2)}%p, 10년−2년 ${sg(R.usSpread10y2y, 2)}%p, 한 10년 ${num(R.kr10y, 2)}%(1달 ${sg(R.kr10yChg1m, 2)}%p), 하이일드 스프레드 ${num(R.usHighYieldSpread, 2)}%p(위험선 5.2까지 ${num(R.roomTo52, 2)}%p)` : '']);
}

function cycle(C: Any) {
  if (!C) return '';
  return join(['### 경기와 밸류',
    C.verdict ? `- 경기 판정(코드 규칙): ${txt(C.verdict)}` : '',
    C.phase ? `- 국면: ${C.phase.chip || ''}. ${C.phase.text || ''}` : '',
    C.price ? `- 코스피 값: ${C.price.chip || ''}. ${C.price.text || ''}` : '',
    arr(C.checks).length ? '- 미국 증시 급락 조건 8줄(문남중 점검표):' : '',
    table(['조건', '쪽', '상태', '지금'], arr(C.checks).map(r => [r.name, r.side, r.state, [r.now, r.sub].filter(has).join(', ')]))]);
}

function fish(X: Any) {
  if (!X) return '';
  const one = (k: string, name: string) => {
    const m = X[k];
    if (!arr(m?.bySector).length) return '';
    // asof는 {chart, flow, d5} 날짜 묶음이다(차트와 수급 날짜가 다를 수 있음)
    const a = m.asof && typeof m.asof === 'object' ? m.asof : { chart: m.asof };
    const when = a.flow && a.flow !== a.chart ? `차트 ${md(a.chart)}, 수급 ${md(a.flow)}` : md(a.chart || a.flow);
    return join([`### ${name} (${when})`, table(['섹터', '종목 수', '주봉 상승 추세', '20주선 대비 중간값', '그날 평균', '명당(세 축 60 이상)'],
      arr(m.bySector).map(s => [s.sector, s.n, has(s.upTrend) ? `${s.upTrend}개` : '', has(s.vs20w) ? `${sg(s.vs20w)}%` : '', has(s.day) ? `${sg(s.day)}%` : '', s.zone]))]);
  };
  return join(['## 2. 섹터 흐름(시총 3000억 이상과 관심종목, 8개 섹터)',
    '- 칸 뜻: 주봉 상승 추세 = 그런 종목 수(넓이), 20주선 대비 중간값 = 섹터 가운데 종목이 20주선에서 얼마나 위아래인가(깊이), 그날 평균 = 하루 등락 평균,',
    '  명당 = 차트, 수급, 핫이슈 세 축(0~100, 50 중립)이 모두 60 이상인 종목 수. 차트는 일봉 5/20일선과 주봉 5/20주선 간격, 수급은 국내 외국인+기관 순매수 ÷ 시총(미국은 오른 날과 내린 날 거래대금 비율), 핫이슈는 리포트, 뉴스, 채널 언급 급증, 의견 재료',
    one('kr', '국내'), '', one('us', '미국')]);
}

function mine(d: Any) {
  const secs = arr(d?.sectors), st = arr(d?.stocks);
  if (!secs.length && !st.length) return '';
  const sec = (s: Any) => join([`- **${s.name}**: ${[s.word, s.dir].filter(has).join(', ')}${s.one ? `. ${s.one}` : ''}`,
    s.view ? `  - 보는 점: ${s.view}` : '', s.ifUp ? `  - 오르면: ${s.ifUp}` : '', s.ifDown ? `  - 내리면: ${s.ifDown}` : '',
    arr(s.next).length ? `  - 다음 확인: ${arr(s.next).join(', ')}` : '',
    arr(s.reps).length ? `  - 대표 종목: ${arr(s.reps).map(r => `${r.name}${has(r.chgWeekPct) ? ` ${sg(r.chgWeekPct)}%` : ''}`).join(', ')}` : '']);
  const tg = (t: Any) => (t && typeof t === 'object' ? `${has(t.goal) ? `${num(t.goal)}원` : '목표가 없음'}(${t.broker || ''} ${t.d || ''})` : t || '');
  // 대시보드 4번 탭과 같게: 이번 주 신호(돌파, 이탈, 큰 등락, 20주선 바로 아래, 리포트, 소식)가 있는 종목을 등락 큰 순으로 위에, 나머지는 조용한 종목
  const hasSig = (s: Any) => arr(s.signals).length > 0;
  const split = st.some(s => Array.isArray(s.signals));
  const loud = split ? st.filter(hasSig).sort((a, b) => Math.abs(b.chgWeekPct ?? 0) - Math.abs(a.chgWeekPct ?? 0)) : [];
  const quiet = split ? st.filter(s => !hasSig(s)) : st;
  const cols = ['종목', '시장', '섹터', '20주선 위, 아래', '주간', '20주선 대비', '거래량', '목표가(최근 리포트)'];
  const row = (s: Any) => [s.name, s.mk === 'US' ? '미국' : '국내', s.sector, s.state, has(s.chgWeekPct) ? `${sg(s.chgWeekPct)}%${s.partial ? '(잠정)' : ''}` : '', has(s.gap20Pct) ? `${sg(s.gap20Pct)}%` : '', has(s.volX) ? `${num(s.volX, 1)}배` : '', tg(s.target)];
  const story = (s: Any) => s.story ? `- ${s.name}: 담은 이유 ${s.story.why || ''}${s.story.since ? `(${s.story.since}부터)` : ''}${s.story.lastWeek ? `. 지난주 ${s.story.lastWeek}` : ''}${s.story.off ? `. 깨지는 신호: ${arr(s.story.off).join(', ')}` : ''}` : '';
  return join(['## 3. 내 관심섹터와 관심종목',
    secs.length ? '### 관심섹터' : '', ...secs.map(sec), '',
    loud.length ? `### 이번 주 신호 있는 관심종목 ${loud.length}개(전체 ${st.length}개 중, 등락 큰 순)` : '',
    loud.length ? table(['신호', ...cols], loud.map(s => [arr(s.signals).join(', '), ...row(s)])) : '',
    ...loud.filter(s => s.news).map(s => `- ${s.name} 소식: ${s.news}`),
    loud.some(s => s.story) ? '\n담은 이유' : '', ...loud.map(story),
    quiet.length ? `\n### ${split ? '조용한 관심종목' : '관심종목'} ${quiet.length}개` : '',
    table(cols, quiet.map(row)),
    quiet.some(s => s.story) ? '\n담은 이유' : '', ...quiet.map(story)]);
}

function opinion(day: Any) {
  const b = day?.body;
  if (!b) return '## 4. Claude 투자의견\n아직 없음';
  const t = b.top || {}, side = (x: Any) => arr(x).map(i => `${i.t}(${i.n}${i.no ? `, ${i.no}번 탭` : ''})`).join('; ');
  const G = b.grades || {};
  return join([`## 4. Claude 투자의견 (${day.for_date})`,
    `- 판정: **${day.stance || ''}**${t.line ? `. ${t.line}` : ''}`,
    b.say ? `\n${b.say}\n` : '',
    arr(t.lead).length ? `- 돈이 가는 곳: ${arr(t.lead).map(l => `${l.name}(${l.mk === 'US' ? '미국' : '국내'}) ${l.v}${l.n ? `, ${l.n}` : ''}${l.do ? `. ${l.do}` : ''}`).join(' / ')}` : '',
    arr(t.press).length ? `- 누르는 것: ${side(t.press)}` : '', arr(t.hold).length ? `- 받치는 것: ${side(t.hold)}` : '',
    arr(t.todo).length ? `- 할 일: ${arr(t.todo).map(txt).join(', ')}` : '', t.next ? `- 다음 볼 것: ${t.next}` : '',
    arr(b.conds).length ? '\n### 판정을 바꿀 조건' : '',
    ...arr(b.conds).map(c => join([`- ${c.label || ''}(${TONE[c.tone] || c.tone || ''}): ${c.if || ''}`,
      ...arr(c.items).map(i => `  - ${i.ok === true ? '충족' : i.ok === false ? '아직' : '?'} ${i.t}: ${i.now || ''}`)])),
    Object.keys(G).length ? '\n### 6개 탭 판정' : '',
    ...Object.keys(TABS).filter(k => G[k]?.v).map(k => `- ${k}번 ${TABS[k]}: **${G[k].v}**(${TONE[G[k].tone] || ''}). ${G[k].why || ''}`),
    arr(b.issues).length ? '\n### 특이점' : '',
    ...arr(b.issues).map(i => `- [${i.tag || ''}] ${i.head || ''}: ${i.body || ''}${i.so ? ` / 그래서: ${i.so}` : ''}${i.src ? ` (출처 ${i.src})` : ''}`),
    arr(b.sched).length ? '\n### 일정' : '',
    ...arr(b.sched).map(s => join([`- ${md(s.d)} ${s.when || ''} ${s.t || ''}: ${s.w || ''}`, s.exp ? `  - 예상: ${s.exp}` : '', s.good ? `  - 좋으면: ${s.good}` : '', s.bad ? `  - 나쁘면: ${s.bad}` : ''])),
    arr(b.picks).length ? '\n### 주목' : '',
    ...arr(b.picks).map(p => `- ${p.kind || ''} ${p.name || ''}(${TONE[p.tone] || ''}): ${p.reason || ''}${p.cond ? ` / 조건: ${p.cond}` : ''}`),
    arr(b.secs).length ? '\n### 섹터 방향' : '', ...arr(b.secs).map(s => `- ${s.name} ${s.dir || ''}: ${s.one || ''}`),
    arr(b.cats).length ? '\n### 종목 재료' : '', ...arr(b.cats).map(c => `- ${c.name}(${c.code || ''}) ${c.dir || ''}: ${c.what || ''}${c.src ? ` (${c.src})` : ''}`)]);
}

function weekly(week: Any) {
  const b = week?.body;
  if (!b) return '';
  const t = b.top || {};
  return join([`## 5. Claude 주간 인사이트 (${week.for_date})`, b.title ? `**${b.title}**` : '', t.line ? `- 한 줄: ${t.line}` : '',
    ...arr(t.happened).map(h => `- 있었던 일: ${h.t}(${h.n})`), ...arr(t.moved).map(m => `- 옮겨 간 것, ${m.k}: ${m.from} → ${m.to}`),
    t.up ? `- 오르는 쪽 조건: ${t.up}` : '', t.dn ? `- 내리는 쪽 조건: ${t.dn}` : '', arr(t.todo).length ? `- 할 일: ${arr(t.todo).map(txt).join(', ')}` : '',
    b.flow ? `\n${b.flow}\n` : '', arr(b.review).length ? '### 지난주 채점(Claude)' : '',
    ...arr(b.review).map(r => `- ${r.label || ''}: ${r.s || ''}. ${r.t || ''}`)]);
}

function score(S: Any) {
  if (!S) return '';
  const p = S.picks;
  return join(['## 6. 코드 채점(Claude가 고칠 수 없는 가격 계산)',
    '- 채점 방식: 판정과 주목 종목은 그날 저장된 매일 의견에서 그대로 꺼낸다. 판정 구간은 같은 판정이 이어진 날들이고, 지수는 첫날 아침 직전 종가부터 잰다.',
    '  주목 종목은 처음 고른 날 직전 주 종가로 고정해(주봉) 같은 기간 지수(국내 코스피나 코스닥, 미국 S&P500)와 비교한다. 같은 종목을 여러 번 골라도 처음 날 하나로 센다.',
    '- 기준: 어긋남 경고는 경계인데 지수 +5% 이상, 사자인데 −5% 이하, 유지인데 ±8% 넘게 움직이면 판정 사흘째부터 켠다. 구간 성적은 코스피와 코스닥 평균으로 경계면 −2% 이하 맞음, +3% 이상 빗나감(사자는 거꾸로), 유지면 ±4% 넘게 움직였을 때 늦음.',
    '  이 기준은 12/21에 정했고 그 전 구간도 같은 기준으로 다시 매겼다(사후에 정한 문턱이라는 한계가 있다).',
    S.drift ? `- ${S.drift.on ? '경고, 판정과 시장이 어긋남' : '어긋남 없음'}: ${S.drift.text}` : '',
    arr(S.verdicts).length ? '- 판정 구간 성적(코스피와 코스닥 평균 등락으로 매김):' : '',
    ...arr(S.verdicts).map(v => `  - ${v.stance} ${md(v.from)}~${v.to ? md(v.to) : '지금'}: 코스피 ${sg(v.ks)}%, 코스닥 ${sg(v.kq)}% → ${v.label}`),
    p?.n ? `- 주목 종목 ${p.n}개 중 ${p.beat}개가 같은 기간 지수보다 나음(평균 ${sg(p.mean)}%p, 중간값 ${sg(p.median)}%p, ${md(p.since)}부터)` : '',
    ...arr(p?.rows).slice(0, 20).map(x => `  - ${x.n}(${md(x.d)} 고름): ${sg(x.ret)}%, ${x.bench} ${sg(x.idx)}% → ${sg(x.diff)}%p`),
    arr(p?.noStock).length ? `- 종목 없이 섹터만 적어 못 셈: ${arr(p.noStock).join(', ')}` : '',
    arr(S.story).length ? `- 이야기는 '이어짐'인데 4주 지수보다 뒤처진 관심종목: ${arr(S.story).map(x => `${x.name} ${sg(x.diff)}%p`).join(', ')}` : '']);
}

export function render(d: Any, day: Any, week: Any): string {
  return [head(d, day, week),
    '## 1. 시장 숫자\n' + (join([indices(d?.indices), chart(d?.chart), flow(d?.flow), macro(d?.price, d?.rates), cycle(d?.cycle)]) || '아직 없음(대시보드가 한 번 열리면 채워진다)'),
    fish(d?.fish), mine(d), opinion(day), weekly(week), score(d?.score)].filter(has).join('\n\n') + '\n';
}
