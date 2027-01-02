// ★ 전략 페이지의 나머지 글(최종 설계 1.1, 7절 ‘글에 저장하는 것’): 모양, 점검, 보낼 줄. call-core.js의 결론 글(body)에 full로 붙는다. 시험은 tests/v2-full.test.mjs
//  숫자의 규칙: 출처 칸(src)이 있는 줄은 숫자를 바로 쓸 수 있다. 출처가 ‘어장’이나 ‘수급’처럼 시스템 자료면 그 숫자가 자료에 실제로 있어야 한다. 출처 칸이 없는 글은 결론 글처럼 {이름}으로만 쓴다
//  사고파는 말은 ‘~면’이 붙은 조건이나 판정과 어긋나지 않는 것만 된다. 인수되는 회사는 미인주에 올릴 수 없다
(function (root) {
  'use strict';
  const C = root.CallCore || (typeof require !== 'undefined' ? require('./call-core.js') : null), str = x => (typeof x === 'string' ? x.trim() : ''), arr = x => (Array.isArray(x) ? x : []), obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const side = { c: 's', then: 's', do: 's' };
  // 목록의 길이는 MAX에. kr·us는 그 나라의 비중과 급락 이름
  const SHAPE = {
    us: { act: 's', weight: 's', weightWhy: 's', crash: 's', crashWhy: 's', against: 's', changed: [{ what: 's', how: 's' }] }, law: 's', lawWhy: 's',
    short: [{ n: 's', mk: 's', dir: 's', why: 's', p: 's', do: 's', src: 's' }], whys: [{ t: 's', b: 's', src: 's' }], crash: { text: 's', advice: 's' }, way: { text: 's', advice: 's' }, cycle: [{ n: 's', v: 's', now: 's', src: 's' }], cycleAdvice: 's',
    ifs: [{ d: 's', good: side, bad: side, src: 's' }], reads: [{ k: 's', t: 's' }], subs: [{ k: 's', t: 's' }], flowTitle: 's', flowRead: [{ n: 's', t: 's' }], areas: [{ n: 's', v: 's', t: 's' }], clash: 's',
    secs: [{ n: 's', dir: 's', one: 's', src: 's' }], issues: [{ tag: 's', tone: 's', head: 's', so: 's', body: 's', src: 's' }], sched: [{ d: 's', when: 's', t: 's', good: 's', bad: 's', why: 's', src: 's' }], picks: [{ m: 's', c: 's', act: 's', limit: 's', story: 's', deal: 's', breaks: 's', chart: 's', company: 's', value: 's', src: 's' }], filings: [{ n: 's', what: 's', src: 's' }],
    title: 's', flow: [{ head: 's', body: 's', src: 's' }], questions: ['s'], week: [{ k: 's', t: 's', tone: 's' }], score: [{ call: 's', used: 's', result: 's', hit: 's', why: 's', fix: 's', src: 's' }],
  };
  const MAX = { secs: 9, short: 3, whys: 6, cycle: 6, ifs: 9, reads: 24, subs: 9, flowRead: 4, areas: 7, issues: 8, sched: 8, picks: 3, filings: 8, flow: 3, questions: 3, week: 5, score: 5 };
  const SEC = ['강화', '약화', '바뀜', '갈림', '그대로', '자료 없음'];   // 섹터를 사는 논리가 요즘 어떻게 됐나. 주간 기록(sector_weekly)과 같은 말
  const AREAS = ['매크로와 정세', '물가와 금리', '경기', '수급과 시장 위험', 'AI 매출과 분위기', '섹터', '종목과 밸류'], TONE = ['up', 'mid', 'dn'], HIT = ['맞음', '빗나감', '놓침', '채점 못 함'], TAG = ['첫 신호', '전환점', '반응 엇갈림', '뉴스', '정책', '채널 흐름', '실적', '공시'], SUB = ['미 10년물', 'CPI / 근원 CPI', 'PCE / 근원 PCE', '하이일드 스프레드', 'VIX', '앤트로픽 / OpenAI ARR', '반도체 수출 가격 / 물량', '외국인 20거래일', '신용잔고'];
  // 빠지면 안 되는 칸. sat은 토요일만
  const NEED = { day: ['us', 'whys', 'crash', 'way', 'cycle', 'cycleAdvice', 'ifs', 'reads', 'subs', 'flowTitle', 'flowRead', 'areas', 'clash', 'issues', 'sched'], sat: ['title', 'flow', 'questions', 'week', 'score'] };
  const OWN = /어장|수급 표|판정|대시보드|KRX|이익 전망 표/;
  const NAMES = [/\d{4}년(?:\s?\d{1,2}월)?(?:\s?\d{1,2}일)?/g, /\d{1,2}월(?:\s?\d{1,2}일)?/g, /(?<![\d.])\d{1,2}\/\d{1,2}(?:~\d{1,2}(?:\/\d{1,2})?)?(?![\d%.])/g, /(?<![\d.,])\d{1,3}(?:거래일|일선|주선|년물|분기|년|주|달)/g, /S&P ?500/g, /(?<!\d)\d분의 ?\d(?!\d)/g, /M7|HBM\d?|D램|\dQ|G\d\b/g];
  const ORDER = /(전량|즉시|당장|오늘|지금|새로|추가로|일부)[^.,]{0,15}(산다|사자|사라|산다고|매수(?:한다|하자|해)|담(?:는다|자)|판다|팔자|팔아|매도(?:한다|하자|해)|정리(?:한다|하자)|청산)/, COND = /(면|때|뒤|후|까지|경우|만)/, GONE = /돈줄 ?위험/;
  const numsOf = t => (t.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => +x.replace(/,/g, ''));
  // 시스템 자료에 있는 숫자들(반올림한 것까지). board 섹터와 후보, facts 판정의 값
  //  글자로 된 것(종목코드, 기사 제목, 주소, 날짜)에 든 숫자는 근거가 아니다. 부호를 함께 남긴다
  function known(board, facts) { const out = [], go = x => { if (typeof x === 'number' && Number.isFinite(x)) out.push(x); else if (Array.isArray(x)) x.forEach(go); else if (x && typeof x === 'object') Object.values(x).forEach(go); }; go(board); for (const f of Object.values(facts || {})) { go(f.v); out.push(...(String(f.t ?? '').match(/[+−-]?\d[\d,]*(?:\.\d+)?/g) || []).map(signed)); } return out; }
  const signed = s => +s.replace(/,/g, '').replace('−', '-');
  // ‘12개 중 9개’, ‘11곳 중 8곳’은 수의 짝이 어느 섹터에 실제로 있어야 한다
  const pairsOf = board => { const S = new Set(); for (const s of Object.values(board?.sectors || {})) for (const m of ['kr', 'us']) if (s[m]) { S.add(`${s[m].n}/${s[m].up}`); S.add(`${s[m].estN}/${s[m].estUp}`); } return S; };
  //  v에 +나 −를 적었으면 부호까지, 안 적었으면 크기만 본다
  const has = (K, v, sign = false) => (sign ? K.filter(k => Math.sign(k) === Math.sign(v)) : K).some(k0 => near1(Math.abs(k0), Math.abs(v)));
  const near1 = (k, v) => [k].some(k => Math.abs(k - v) < 1e-6 || Math.abs(Math.round(k) - v) < 1e-6 || Math.abs(Math.round(k * 10) / 10 - v) < 1e-6 || (v >= 1000 && Math.abs(k - v) / v < 5e-4) || (k >= 1e4 && Math.abs(Math.round(k / 1e3) / 10 - v) < 1e-6) || (k >= 1e4 && Math.abs(Math.round(k / 100) / 100 - v) < 1e-6));
  const clean = f => { if (f == null) return { v: undefined, bad: [] }; const long = Object.entries(MAX).filter(([k, n]) => arr(f[k]).length > n).map(([k, n]) => `${k}: 많아야 ${n}개다`); return long.length ? { bad: long } : C.clean(f, SHAPE, 'full', 24); };
  // 글 한 벌을 [칸, 글, 출처, 사고파는 말을 쓸 수 있는 칸인가] 줄로
  function lines(f) {
    f = obj(f); const L = [], p = (n, t, s, o) => str(t) && L.push([n, str(t), s === ' ' ? ' ' : str(s), !!o]); p('미국 비중의 까닭', obj(f.us).weightWhy); p('미국 급락 판단의 까닭', obj(f.us).crashWhy); p('미국 급락 판단의 반대 근거', obj(f.us).against); for (const x of arr(obj(f.us).changed)) p('미국 급락 판단에서 달라진 것', `${x.what}: ${x.how}`); p('규제의 까닭', f.lawWhy); p('이번 주 흐름', f.title); for (const x of arr(f.flow)) { p('이번 주 흐름', x.head, x.src || ' '); p('이번 주 흐름', x.body, x.src || ' '); }
    for (const x of arr(f.week)) p(`달라진 것 ${x.k}`, x.t); for (const x of arr(f.score)) { p('지난주 채점', x.call, x.src || ' '); p('지난주 채점의 결과', x.result, x.src || ' '); p('지난주 채점의 까닭', x.why, x.src || ' '); p('지난주 채점에서 고친 것', x.fix, x.src || ' '); } for (const x of arr(f.questions)) p('이번 주의 물음', x);
    for (const x of arr(f.short)) { p(`단기 방향 ${x.n}`, x.why, x.src || ' '); p(`단기 방향 ${x.n}의 할 일`, x.do, x.src || ' ', true); } for (const x of arr(f.whys)) { p('자세한 까닭', x.t, x.src || ' '); p('자세한 까닭', x.b, x.src || ' '); } for (const x of arr(f.subs)) p(`지표 ${x.k}`, x.t, '', true);
    for (const x of arr(f.picks)) { const n = `미인주 ${x.c}`; p(`${n}의 살 조건`, x.act, x.src || ' ', true); for (const k of ['story', 'deal', 'breaks', 'chart', 'company', 'value']) p(n, x[k], x.src || ' '); }
    p('급락 예측', obj(f.crash).text); p('급락 예측의 조언', obj(f.crash).advice, '', true); p('방향 예측', obj(f.way).text); p('방향 예측의 조언', obj(f.way).advice, '', true); for (const x of arr(f.cycle)) p(`슈퍼사이클 ${x.n}`, x.now, x.src || ' '); p('슈퍼사이클의 조언', f.cycleAdvice, '', true);
    for (const x of arr(f.ifs)) for (const [k, n] of [['good', '좋은 쪽'], ['bad', '나쁜 쪽']]) if (x[k]) { p(`이것이 오면 ${x.d} ${n}`, `${str(x[k].c)}면 ${str(x[k].then)}`, x.src || ' '); p(`이것이 오면 ${x.d} ${n}의 할 일`, x[k].do, x.src || ' ', true); }
    for (const x of arr(f.reads)) p(`차트 ${x.k}`, x.t); p('수급', f.flowTitle); for (const x of arr(f.flowRead)) p(`수급 ${x.n}`, x.t); for (const x of arr(f.areas)) { p(`영역 ${x.n}`, x.v); p(`영역 ${x.n}`, x.t); } p('어긋나는 곳', f.clash);
    for (const x of arr(f.secs)) p(`섹터 ${x.n}`, x.one, x.src || ' '); for (const x of arr(f.issues)) { p('특이점', x.head, x.src || ' '); p('특이점의 그래서', x.so, x.src || ' ', true); p('특이점', x.body, x.src || ' '); } for (const x of arr(f.sched)) { p(`일정 ${x.t}`, x.good, x.src || ' '); p(`일정 ${x.t}`, x.bad, x.src || ' '); p(`일정 ${x.t}`, x.why, x.src || ' '); } for (const x of arr(f.filings)) p(`공시 ${x.n}`, x.what, x.src || ' '); return L;
  }
  // o {S 판정 state, words 이름표, board, kind day|sat, today, entry {kr, us}}
  function audit(f, o) {
    f = obj(f); const bad = [], L = lines(f), W = o.words || {}, K = known(o.board, o.S?.facts), PAIR = pairsOf(o.board), need = [...NEED.day, ...(o.kind === 'sat' ? NEED.sat : [])], used = [], stop = m => ['중단', '미확정'].includes(o.entry?.[m]);
    for (const k of need) if (f[k] == null || (Array.isArray(f[k]) && !f[k].length) || f[k] === '') bad.push(`${k}: 비어 있다`);
    for (const [n, t, s, can] of L) {
      if (s === '') { for (const m of t.matchAll(/\{([^}]*)\}/g)) if (W[m[1]]) used.push({ k: m[1], line: n }); else bad.push(`${n}: 오늘 자료에 없는 이름을 {…}로 썼다`); }
      let r = t.replace(/\{[^}]*\}/g, ' '); for (const x of NAMES) r = r.replace(x, ' '); const D = numsOf(r);
      if (D.length && s === '') bad.push(`${n}: 숫자를 바로 썼다. {이름}으로 쓴다`); if (s === ' ') { if (D.length) bad.push(`${n}: 숫자가 있는데 출처(src)가 없다`); else if (/\{/.test(t)) for (const m of t.matchAll(/\{([^}]*)\}/g)) if (!W[m[1]]) bad.push(`${n}: 오늘 자료에 없는 이름을 {…}로 썼다`); }
      if (s !== '' && s !== ' ') { for (const m of t.matchAll(/\{([^}]*)\}/g)) if (W[m[1]]) used.push({ k: m[1], line: n }); else bad.push(`${n}: 오늘 자료에 없는 이름을 {…}로 썼다`); if (!/[가-힣A-Za-z]{2}/.test(s)) bad.push(`${n}: 출처의 모양이 다르다`); if (OWN.test(s) && !/[,·]|와 |과 /.test(s)) for (const [x, a] of (r.match(/[+−]?\d[\d,]*(?:\.\d+)?/g) || []).map(x => [x, signed(x)])) if (!has(K, a, /^[+−]/.test(x))) { bad.push(`${n}: 출처를 시스템 자료(${s.slice(0, 20)})라고 했는데 그 자료에 없는 숫자가 있다`); break; }
        if (OWN.test(s)) for (const m of t.matchAll(/(\d+)(?:개|곳) 중 (\d+)(?:개|곳)/g)) if (!PAIR.has(`${m[1]}/${m[2]}`)) bad.push(`${n}: ‘${m[1]} 중 ${m[2]}’인 섹터가 없다`); }
      if (GONE.test(t)) bad.push(`${n}: ‘돈줄 위험’은 없어진 규칙이다`); if (t.split(/[.!?]/).some(z => ORDER.test(z) && !(can && COND.test(z)))) bad.push(`${n}: 조건 없이 사고팔라는 말을 썼다`);
    }
    const one = (v, L2, n) => { if (!L2.includes(v)) bad.push(`${n}: ${L2.join('·')} 가운데 하나`); };
    for (const x of arr(f.short)) { one(str(x.dir), TONE, '단기 방향'); one(str(x.mk), ['한국', '미국'], '단기 방향의 나라'); if (!/^\d{1,2}$/.test(str(x.p)) || +x.p < 1) bad.push('단기 방향: 확률 p는 1~99의 정수'); if (stop(x.mk === '미국' ? 'us' : 'kr') && /바로 산다|지금 산다/.test(str(x.do))) bad.push('단기 방향: 새로 사기가 막힌 날이다'); }
    for (const x of arr(f.cycle)) if (!/^[012]{4}$/.test(str(x.v))) bad.push('슈퍼사이클: v는 이야기·전망·실적·주가 네 칸을 0(아직)·1(일부)·2(참)로 잇는다'); if (f.areas && AREAS.some(a => !arr(f.areas).some(x => x.n === a))) bad.push(`영역: ${AREAS.join('·')}을 모두 적는다`); for (const x of arr(f.subs)) one(str(x.k), SUB, '지표');
    for (const x of arr(f.secs)) { one(str(x.dir), SEC, `섹터 ${str(x.n).slice(0, 12)}의 방향`); if (o.board?.sectors && !o.board.sectors[x.n]) bad.push(`섹터: ${Object.keys(o.board.sectors).join('·')}의 이름 그대로 쓴다`); if (!['그대로', '자료 없음'].includes(x.dir) && str(x.one).length < 5) bad.push(`섹터 ${str(x.n).slice(0, 12)}: 달라졌으면 계기가 있어야 한다`); }
    for (const x of arr(f.issues)) { one(str(x.tone), TONE, '특이점의 색'); one(str(x.tag), TAG, '특이점의 종류'); if (!str(x.head) || !str(x.so)) bad.push('특이점: 제목과 그래서가 있어야 한다'); } for (const x of arr(f.week)) one(str(x.tone), TONE, '달라진 것의 색'); for (const x of arr(f.score)) { one(str(x.hit), HIT, '지난주 채점'); if (['빗나감', '놓침'].includes(x.hit) && str(x.why).length < 5) bad.push('지난주 채점: 틀린 것에는 까닭이 있어야 한다'); }
    for (const x of arr(f.sched)) if (!/^\d{4}-\d\d-\d\d$/.test(str(x.d)) || str(x.d) < o.today) bad.push('일정: d는 오늘부터의 날짜(YYYY-MM-DD)'); for (const x of arr(f.ifs)) if (!x.good && !x.bad) bad.push('이것이 오면: 좋은 쪽과 나쁜 쪽 가운데 하나는 있어야 한다');
    // 빈 껍데기로 채운 칸
    for (const [k, n] of [['crash', '급락 예측'], ['way', '방향 예측']]) if (f[k] && str(f[k].advice).length < 5) bad.push(`${n}: 조언이 비었다`); for (const x of arr(f.areas)) if (!str(x.v) || str(x.t).length < 5) bad.push(`영역 ${x.n}: 판정과 까닭이 모두 있어야 한다`); for (const x of arr(f.flow)) if (!str(x.head) || !str(x.body)) bad.push('이번 주 흐름: 제목과 글이 모두 있어야 한다'); for (const x of arr(f.score)) if (!str(x.call) || !str(x.result)) bad.push('지난주 채점: 한 말과 결과가 모두 있어야 한다'); for (const x of arr(f.week)) if (!W[x.k]) bad.push('달라진 것: k는 names의 이름이다');
    // 조건 없이 산다고 하지 않는다. 새로 사기가 막힌 나라면 더욱
    for (const [v, n, m] of [...arr(f.picks).map(x => [x.act, `미인주 ${x.c}`, x.m]), ...arr(f.short).map(x => [x.do, `단기 방향 ${x.n}`, x.mk === '미국' ? 'us' : 'kr'])]) if (str(v).split(/[.!?]/).some(z => /(산다|사라|매수(?:한다|하자|해)|담는다)/.test(z) && !/(안|않|말고)/.test(z) && !COND.test(z))) bad.push(`${n}: 조건 없이 산다고 했다${stop(m) ? '. 새로 사기가 막힌 날이다' : ''}`);
    const u = obj(f.us), pv = o.S?.more?.us?.prevName; if (str(u.crash) && (str(u.crashWhy).length < 5 || str(u.against).length < 5)) bad.push('미국 급락 판단: 까닭(crashWhy)과 반대 근거(against)가 모두 있어야 한다'); if (str(u.crash) && pv && u.crash !== pv && (new Set(arr(u.changed).map(x => str(x.what))).size < 2 || arr(u.changed).some(x => !['빠진 정도', '거래량', '수급', '내러티브'].includes(str(x.what)) || str(x.how).length < 5))) bad.push(`미국 급락 판단을 ‘${pv}’에서 바꾸려면 us.changed에 달라진 것 둘 이상을 {what, how}로 적는다`); one(str(u.weight), ['확대', '유지', '축소', '보류'], '미국 비중'); const ua = C.ALLOW[o.entry?.us] || C.ACTS.slice(2); if (!ua.includes(str(u.act))) bad.push(`미국의 할 일(us.act): 새로 사기가 ${o.entry?.us || '미확정'}이라 ${ua.join('·')} 가운데 하나`); if (u.act === '줄인다' && u.weight !== '축소') bad.push('미국의 할 일이 ‘줄인다’인데 비중이 축소가 아니다'); if (str(u.weightWhy).length < 5) bad.push('미국 비중의 까닭이 비었다'); if (str(u.crash) && !['흔들림', '무너지는 중', '투매', '회복 시도'].includes(u.crash)) bad.push('미국 급락 판단: 네 이름 가운데 하나'); if (o.S?.more?.us?.must !== false && !str(u.crash)) bad.push('미국 급락 판단: 고점에서 10% 이상 빠졌거나 확인하지 못해 이름을 골라야 한다'); if (str(f.law) && !['예', '아니오', '모름'].includes(f.law)) bad.push('law: 예·아니오·모름'); if (f.law === '예' && str(f.lawWhy).length < 5) bad.push('규제의 까닭이 비었다');
    const P = new Map(arr(o.board?.pass).map(x => [`${x.m}:${x.c}`, x])), seen = new Set(); for (const x of arr(f.picks)) { const b = P.get(`${x.m}:${x.c}`), k = `${x.m}:${x.c}`; if (!b) { bad.push(`미인주 ${str(x.c).slice(0, 8)}: 거르기를 통과한 종목이 아니다`); continue; } if (seen.has(k)) bad.push('미인주: 같은 종목이 둘이다'); seen.add(k); if (o.week && !o.week.includes(k)) bad.push(`미인주 ${x.c}: 이번 주에 뽑은 종목이 아니다. 미인주는 토요일에만 새로 뽑는다`);
      if (!str(x.act) || str(x.story).length < 5 || str(x.breaks).length < 5) bad.push(`미인주 ${x.c}: 살 조건, 이야기, 깨지는 신호를 모두 적는다`); if (!/^(사는 쪽|관계 없음)\s*[:：]\s*\S{2,}/.test(str(x.deal)) || /^[^:：]*(대상|피인수)/.test(str(x.deal))) bad.push(`미인주 ${x.c}: 인수·합병을 확인하고 deal에 ‘사는 쪽: 까닭’이나 ‘관계 없음: 무엇으로 확인했나’를 적는다${b.deal ? '. 인수·합병 기사가 있다' : ''}. 인수되는 회사나 확인하지 못한 회사는 올리지 않는다`); if (str(x.limit) && !/^\d+(\.\d+)?$/.test(x.limit)) bad.push(`미인주 ${x.c}: limit는 기다릴 값(숫자만)`); if (stop(x.m) && /바로 산다|지금 산다/.test(str(x.act))) bad.push(`미인주 ${x.c}: 새로 사기가 막힌 날이다`); }
    return { ok: !bad.length, bad: [...new Set(bad)], used };
  }
  const fill = (f, W) => { const go = x => (typeof x === 'string' ? C.put(x, W) : Array.isArray(x) ? x.map(go) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, go(v)])) : x); return f == null ? null : go(f); };
  // 반박에 함께 보낼 줄(1.1: 특이점까지). 차트 읽기와 지표 글은 뺀다
  //  코드가 그리는 칸(미국의 할 일, 확률, 기다릴 값, 네 칸의 표시, 채점)도 글로 보낸다. 반박하는 쪽이 결론을 봐야 모순을 짚는다
  const facts = f => [f.us && `미국의 할 일: ${f.us.act}. 비중 ${f.us.weight}${f.us.crash ? `. 급락 판단 ${f.us.crash}` : ''}`, ...arr(f.short).map(x => `단기 방향 ${x.mk} ${x.n}: ${{ up: '위쪽', mid: '첫 신호', dn: '아래 조심' }[x.dir] || ''}, 20거래일 뒤 지수보다 나을 확률 ${x.p}%(평소 50%)`), ...arr(f.picks).map(x => `미인주 ${x.m === 'us' ? '미국' : '한국'} ${x.c}${x.limit ? `: 기다릴 값 ${x.limit}` : ': 기다릴 값 없음'}`), ...arr(f.cycle).map(x => `슈퍼사이클 ${x.n}: ${['이야기', '전망', '실적', '주가'].map((n, i) => `${n} ${['아직', '일부', '참'][x.v[i]]}`).join(', ')}`), ...arr(f.score).map(x => `지난주 채점 ${x.hit}: ${x.call} (쓴 자료 ${x.used})`), ...arr(f.sched).map(x => `일정 ${x.d} ${x.t}`)].filter(Boolean);
  const outgoing = (f, W) => { const g = fill(f, W); return [...facts(obj(g)), ...lines(g).filter(([n]) => !/^(차트|지표) /.test(n)).map(([n, t, s]) => `${n}: ${t}${s.length > 1 ? ` (${s})` : ''}`)]; };
  const api = { SHAPE, MAX, AREAS, TONE, HIT, TAG, SUB, NEED, clean, lines, audit, fill, outgoing, known, has };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FullCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
