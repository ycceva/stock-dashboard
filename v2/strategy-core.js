// ★ 저장된 판단(v2_calls)을 전략 페이지의 자료 T(완성 시안의 D0.T와 같은 모양)로 바꾼다. 계산과 모양만. 그리는 일은 app.js. 시험은 tests/v2-full.test.mjs
//  글쓴이가 쓴 것은 body.full, 코드가 낸 것은 state에서 온다. 없는 칸은 만들지 않는다(화면이 ‘아직 없음’으로 보인다). 지난 판단을 열 때도 그때 저장된 것만 쓴다
(function (root) {
  'use strict';
  const need = (n, f) => root[n] || (typeof require !== 'undefined' ? require(f) : null), C = need('CallCore', './call-core.js'), F = need('FullCore', './full-core.js'), M = need('MarketCore', './market-core.js'), J = need('JudgeCore', './judge-core.js'), L = need('LearnCore', './learn-core.js');
  const arr = x => (Array.isArray(x) ? x : []), obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), md = d => (/^\d{4}-\d\d-\d\d/.test(d || '') ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ''), ko = d => (d ? `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일` : ''), SIDE = { up: '위쪽', mid: '첫 신호', dn: '아래 조심' };
  const SAY = { 산다: '새로 산다', '골라서 산다': '골라서 산다', '사지 않는다': '사지 않는다', 줄인다: '줄인다' };
  const CHART = { cpi: '미국 물가', rate: '미국 금리', vix: 'VIX', krlead: '한국 선행지수 순환변동치', exday: '한국 일평균 수출, 억 달러', uscli: '미국 선행지수(OECD)', hy: '하이일드 가산금리', arr: 'AI 회사 연환산 매출(ARR), $B', semi: '한국 반도체 수출, 전년비', dxy: '달러인덱스', jpy: '엔/달러', krw: '원/달러', oil: '유가(WTI), 달러', kr10: '한국 국고 10년과 기준금리', r10: '미국 10년물 나누기', infl: '기대인플레', wage: '미국 시간당 임금, 전년비', curve: '미국 장단기 금리차', path: '시장이 보는 금리 경로', per: '코스피 PER', pbr: '코스피 PBR' };
  const TOP = Object.keys(CHART).slice(0, 9);
  // 급락과 방향 칸의 숫자는 코드가 낸다
  function crash(S, f) {
    const c = S.crash, u = S.more?.us?.crash, rows = []; if (u) rows.push({ n: `미국: 200일선 아래일 때${u.on ? '(지금)' : ''}`, p: M.US_CRASH.below, base: u.base, src: `서로 다른 때 ${u.sep}번` });
    if (c) for (const n of c.on >= 2 ? [c.on] : [c.on, 2]) rows.push({ n: `한국: 신호 ${n}개${n === c.on ? '(지금)' : ''}${n >= 2 ? '(경고)' : ''}`, p: J.CRASH.p[n], base: c.base, src: `서로 다른 때 ${M.CLUES[n]}번` });
    return { title: '40거래일 안에 10% 이상 빠진 비율. 과거에 센 값이다', rows, text: f?.crash?.text || '', basis: '한국은 코스피 2007년 5월 뒤, 미국은 12월 30일 시험. 신호 셋은 외국인 20거래일 순매도 0.3%, 미국 반도체지수 200일선, 미국 신용이다. 경고가 새로 켜진 서른 번 가운데 스무 번은 헛경보였고, 급락 21번 가운데 13번은 경고 없이 왔다.', advice: f?.crash?.advice || '' };
  }
  function direction(S, f) {
    const w = S.more?.way, rows = [['kr', '코스피'], ['us', 'S&P 500']].filter(([m]) => w?.[m]).map(([m, n]) => ({ n, now: w[m].now, q: w[m].q, up: w[m].up, base: w[m].base, at: ko(w[m].at) })); if (!rows.length) return undefined;
    const tell = (m, n) => (w[m] ? `${n}는 ${w[m].from} 뒤 같은 상태였던 ${w[m].n.toLocaleString('en-US')}일(겹치지 않게 세면 ${w[m].sep}번)` : ''); return { title: '20거래일 뒤의 지수. 과거에 지금과 비슷했던 날들을 센 값이다', rows, text: f?.way?.text || '두 끝 사이에 열 번 중 여덟 번이 들어 있었다. 오를지를 맞히는 그림이 아니라 얼마나 흔들릴 수 있는지를 보는 그림이다.', basis: [tell('kr', '코스피'), tell('us', 'S&P 500')].filter(Boolean).join('. ') + '.', advice: f?.way?.advice || '' };
  }
  const bars = S => Object.fromEntries(Object.entries(S.sectors || {}).map(([n, s]) => [n, [s.kr?.rel13 ?? null, s.us?.rel13 ?? null]]));
  // 결론에 쓴 지표: 숫자는 화면이 series로 그리고, 여기서는 판정과 글을 준다
  function card(S, f) {
    const X = S.facts || {}, t = k => X[k]?.t, d = k => md(X[k]?.d), sub = k => arr(f?.subs).find(x => x.k === k)?.t || '', tone = (v, up, dn) => (v == null ? 'mid' : up(v) ? 'up' : dn(v) ? 'dn' : 'mid'), v = k => X[k]?.v; const row = (g, n, why, now, asof, line, pos, tn, rel, ref, sp) => now && { g, n, why, now, asof, line, pos, tone: tn, sub: sub(n), rel, ref, spKey: sp };
    return [
      row('금리와 물가', '미 10년물', '주식 할인율과 대출 금리의 기준. 높을수록 성장주가 먼저 눌린다', t('y10'), d('y10'), '4.5% 아래 양호, 5% 위 부담', v('y10') >= 5 ? '5% 위' : v('y10') < 4.5 ? '4.5% 아래' : '4.5~5%', tone(v('y10'), x => x < 4.5, x => x >= 5), ['매 영업일'], 5, ['y10']),
      row('금리와 물가', 'CPI / 근원 CPI', '시장이 먼저 반응하는 물가. 발표날 금리와 주가가 크게 움직인다', t('cpi') && t('cpiCore') && `${t('cpi').replace('%', '')} / ${t('cpiCore')}`, X.cpiCore && `${+X.cpiCore.d.slice(5, 7)}월분`, '목표 2%, 3% 위 부담', v('cpiCore3') >= .2 ? '다시 오름' : v('cpiCore3') <= -.2 ? '느려짐' : '비슷함', tone(v('cpiCore3'), x => x <= -.2, x => x >= .2), ['매달 둘째 주'], 2, ['hcpi', 'cpi']),
      row('금리와 물가', 'PCE / 근원 PCE', '연준이 목표로 삼는 물가. 석 달 새 0.2%p로 재가속과 둔화를 가른다', t('pce') && t('pceCore') && `${t('pce').replace('%', '')} / ${t('pceCore')}`, X.pceCore && `${+X.pceCore.d.slice(5, 7)}월분`, '목표 2%, 석 달 새 +0.2%p면 재가속', v('pceCore3') >= .2 ? '재가속' : v('pceCore3') <= -.2 ? '둔화' : '그대로', tone(v('pceCore3'), x => x <= -.2, x => x >= .2), ['매달 말'], 2, ['hpce', 'pce']),
      row('돈줄과 심리', '하이일드 스프레드', '투기등급 회사가 국채보다 더 내는 이자. 보여 주기만 하고 판정에는 쓰지 않는다', t('hy'), d('hy'), '4.5%p 경계', v('hy') >= 4.5 ? '높음' : '안정', tone(v('hy'), x => x < 4.5, x => x >= 4.5), ['매 영업일'], 4.5, ['hy']),
      row('돈줄과 심리', 'VIX', 'S&P 500 옵션이 말하는 한 달 뒤의 흔들림', t('vix'), d('vix'), '20 아래 평소, 30 위 공포', v('vix') >= 30 ? '공포' : v('vix') >= 20 ? '긴장' : '평소', tone(v('vix'), x => x < 20, x => x >= 30), ['매 영업일'], 20, ['vix']),
      { g: 'AI와 수출', n: '앤트로픽 / OpenAI ARR', why: 'AI 수요가 실제 돈으로 이어지는지. 판정에는 발표값만 쓴다', live: 'arr', line: '늘어나는지', pos: '', tone: 'mid', sub: sub('앤트로픽 / OpenAI ARR'), rel: ['발표 때'], spKey: ['arrAnthropic', 'arrOpenAI'] },
      row('AI와 수출', '반도체 수출 가격 / 물량', '가격과 물량을 나눠 본다. 가격만 오르면 실물이 아니다', t('semiPx') || t('semiVol') ? `${t('semiPx')?.replace('%', '') || '모름'} / ${t('semiVol') || '모름'}` : '', X.semiVol && `${+X.semiVol.d.slice(5, 7)}월분`, '둘 다 0% 위', v('semiVol') > 0 && v('semiPx') > 0 ? '둘 다 늘어남' : v('semiVol') > 0 ? '물량만' : v('semiPx') > 0 ? '가격만' : '줄어듦', tone(v('semiVol'), x => x > 0, x => x <= 0), ['매달 중순'], 0, ['exPrice', 'exVol']),
      row('한국 돈의 흐름', '외국인 20거래일', '지수와 같이 움직인다. 돌아왔는지가 가장 중요하다', t('foreign20'), d('foreign20'), '플러스면 사도 되는 조건 하나', v('foreign20') > 0 ? '사는 중' : '파는 중', tone(v('foreign20'), x => x > 0, x => x < 0), ['매 거래일'], 0, ['foreign20']),
      { g: '한국 돈의 흐름', n: '신용잔고', why: '빚으로 산 주식. 많으면 빠질 때 더 빠진다', live: 'credit', line: '시총의 0.5% 위면 많음', pos: '', tone: 'mid', sub: sub('신용잔고'), rel: ['매 거래일'], spKey: ['credit'] },
    ].filter(Boolean);
  }
  function picks(S, f) {
    return arr(f?.picks).map(x => { const b = arr(S.picks).find(y => y.c === x.c && y.m === x.m) || {}, won = b.m === 'us' ? v => `$${v.toLocaleString('en-US')}` : v => `${Math.round(v).toLocaleString('en-US')}원`, u = b.up || {}; return { c: x.c, m: x.m, name: b.n || x.c, chart: [b.gap20w != null && `20주선보다 ${Math.abs(b.gap20w)}% ${b.gap20w < 0 ? '아래' : '위'}`, b.rel13 != null && `13주 동안 시장보다 ${b.rel13 > 0 ? '+' : '−'}${Math.abs(b.rel13)}%p`].filter(Boolean).join('. '), company: b.why || '', value: [u.pe && `올해 이익의 ${u.pe}배`, u.ref && `기준 배수 ${u.ref}배`, b.value?.v].filter(Boolean).join('. ') || u.no || '', upside: u.base ?? null, upBest: u.best ?? null, upWorst: u.worst ?? null, upNo: u.no || null, upHow: u.y ? `${u.y[1]}년 이익 전망과 지금 배수로 낸 값. 나쁘면은 이익이 ${u.lowBy}이고 배수가 3분의 1 낮아진 때다. 이야기가 깨지면 −33%` : '', chartNote: x.chart, companyNote: x.company, valueNote: x.value, story: x.story, deal: x.deal, breaks: x.breaks, act: x.act, px: b.px ? `${won(b.px)} (${md(S.boardAt?.[x.m])})` : '', src: x.src, q: b.q || [], qUnit: b.m === 'us' ? '매출(백만 달러)과 순이익률' : '매출(억 원)과 영업이익률' }; });
  }
  // 점검 팝업
  function check(c, runs, late) {
    const R = arr(runs).filter(r => r.for_date === c.for_date), last = s => R.filter(r => r.step === s).sort((a, b) => (a.at < b.at ? 1 : -1))[0], all = [...Object.entries(last('collect')?.detail || {}), ...Object.entries(last('sets')?.detail || {})], ok = all.filter(([, x]) => x?.ok).length, no = all.filter(([, x]) => x?.ok === false), A = obj(c.audit), step = ['collect', 'sets', 'read', 'draft', 'rebut', 'final'], done = step.filter(s => R.some(r => r.step === s && r.ok));
    return { data: all.length ? `${all.length}개 중 ${ok}개 받음` : '수집 기록 없음', late: [...no.map(([n, x]) => `${n}: ${x.why}`), ...late.map(x => `${x.n}: ${x.why}`)].join(' / ') || '늦은 자료 없음', num: `글에 쓴 이름 ${arr(A.used).length}곳이 모두 그날 자료의 값이다`, fixed: arr(c.rebut?.list).filter(x => x.did !== '안 고침').length ? `반박을 받고 ${arr(c.rebut.list).filter(x => x.did !== '안 고침').length}곳을 고쳤다` : '고친 것 없음', flow: `${step.length}단계 가운데 ${done.length}단계가 돌았음${c.late ? '. 장이 열린 뒤에 써서 성적에서 빠진다' : ''}`, count: no.length + late.length };
  }
  // ── 하나로. at: 지난 판단을 그때 모습으로 열 때의 날짜 ──
  function toT({ calls, sets, predictions, results, votes, runs, fixes, rules, today, at }) {
    const all = arr(calls).filter(c => c.stage === 'final').sort((a, b) => (a.for_date < b.for_date ? 1 : -1)), c = at ? all.find(x => x.for_date === at) : all[0]; if (!c) return { days: [] }; const S = obj(c.state), W = C.words(S, c.body?.ext), f = F.fill(c.body?.full || null, W), get = n => arr(c.audit?.lines).filter(x => x[0] === n).map(x => x[1]), one = n => get(n)[0] || '', asOf = `한국 ${ko(S.facts?.kospi?.d)}${S.facts?.spx ? `, 미국 ${ko(S.facts.spx.d)}` : ''} 종가`;
    const reads = new Map(arr(f?.reads).map(x => [CHART[x.k], x.t])), ch = k => ({ t: CHART[k], read: reads.get(CHART[k]) || '' }), late = [...arr(S.late), ...arr(S.more?.late)], P = L ? L.learn({ calls: all, predictions, results, votes, fixes, sets }) : {};
    const ua = f?.us?.act, concl = [ua && ua !== c.body.act ? `한국은 ${SAY[c.body.act]}, 미국은 ${SAY[ua]}` : one('결론'), one('조건')], out = {
      id: c.id, date: c.for_date, dayDate: c.for_date, asOf, dayAsOf: asOf, old: c.for_date !== today, late: c.late, days: all.map(x => x.for_date), conclusion: concl, satConclusion: concl, core: [['왜', one('왜'), ''], ['시장', one('시장'), md(S.facts?.kospi?.d)], ['가진 것', one('가진 것'), '정한 규칙'], ['다음', one('다음'), '']],
      short: arr(f?.short).map(x => ({ n: x.n, mk: x.mk, dir: x.dir, w: SIDE[x.dir] || '', why: x.why, p: +x.p, do: x.do })), why: [...arr(f?.whys).map(x => ({ t: x.t, b: x.b, s: x.src })), ...(one('비중의 까닭') ? [{ t: '비중의 까닭', b: [one('비중의 까닭'), f?.us?.weightWhy && `미국: ${f.us.weightWhy}`].filter(Boolean).join(' '), s: '판단' }] : []), { t: '이 판단이 틀릴 수 있는 곳', b: one('이 판단이 틀릴 수 있는 곳'), s: '판단' }],
      card: card(S, f), crash: crash(S, f), direction: direction(S, f), cycle: f?.cycle ? { cols: ['이야기', '전망', '실적', '주가'], rows: f.cycle.map(x => ({ n: x.n, v: [...x.v].map(Number), now: x.now })), text: '', basis: '참, 일부, 아직은 시험한 신호가 아니라 위 숫자를 보고 내린 판단이다.', advice: f.cycleAdvice || '' } : undefined,
      rules: '파는 규칙(이익 전망 하향, 산 값에서 −15%)은 언제나 먼저 지킨다. 멈춤은 새로 사는 것에만 쓴다. ① 멈춤 사유가 있으면 새로 사지 않는다 ② 골라서만이면 몫을 3분의 1로 ③ 그다음에 종목 조건. 신호는 장이 끝난 뒤 정하고 다음 날 움직인다.', ifs: arr(f?.ifs).map(x => ({ d: x.d, good: x.good || null, bad: x.bad || null, src: x.src })),
      charts: TOP.map(ch), moreCharts: Object.keys(CHART).slice(9).map(ch), flowTitle: f?.flowTitle || '', flowRead: arr(f?.flowRead), debate: { q: one('쟁점'), answer: one('지금의 답'), go: get('이어진다는 근거').map(x => [x, md(S.facts?.kospi?.d)]), stop: get('꺾인다는 근거').map(x => [x, md(S.facts?.kospi?.d)]), where: one('답을 볼 곳') },
      areas: F.AREAS.map(n => arr(f?.areas).find(x => x.n === n)).filter(Boolean).map(x => [x.n, x.v, x.t]), clash: f?.clash || '', issues: arr(f?.issues), sched: arr(f?.sched).map(x => ({ d: x.d, when: x.when, t: x.t, good: x.good || '', bad: x.bad || '', exp: x.src || '', why: x.why || '' })), filings: arr(f?.filings), bars: bars(S), sectorView: S.sectors || {}, picks: picks(S, f),
      rebut: c.rebut?.fail ? { verdict: `반박 못 함: ${c.rebut.fail}`, list: [], fail: c.rebut.fail } : obj(c.rebut), check: check(c, runs, late), entry: { kr: S.kr?.entry, us: S.more?.us?.entry, krBy: S.kr?.raw?.by, usBy: S.more?.us?.raw?.by, stops: [...arr(S.kr?.stops), ...arr(S.more?.us?.stops).map(x => ({ ...x, n: `미국 ${x.n}` }))].filter(x => x.on === true) },
      saturdayTitle: f?.title || '', flow: arr(f?.flow), questions: arr(f?.questions), week: arr(f?.week).map(x => { const b = all.find(y => y.for_date < c.for_date && new Date(y.for_date).getUTCDay() === 6) || all.find(y => y.for_date <= J.addDays(c.for_date, -6)); return { name: C.LABEL[x.k] || x.k, before: b?.state?.facts?.[x.k]?.t || '기록 없음', now: S.facts?.[x.k]?.t || '', read: x.t, tone: x.tone }; }),
      score: arr(f?.score).map(x => [x.call, x.used, x.result, x.hit, x.why || '', x.fix || '']), rulebook: arr(rules), ...P };
    return out;
  }
  const api = { CHART, toT, card, crash, direction, bars, picks, check };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.StrategyCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
