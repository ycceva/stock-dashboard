// ★ 새 시스템의 판단 글: 점검, 밖으로 보낼 글, 고친 글의 재점검(최종 설계 1.3). 판정은 judge-core.js가 낸 state를 그대로 쓴다. 서버 함수 v2-call이 부른다.
//  글쓴이는 숫자를 쓰지 않는다. {kospi}라고 쓰면 코드가 ‘코스피 5,177.8’처럼 이름과 값을 함께 채운다. 그래서 다른 자료의 값을 코스피라고 부를 수 없다.
//  결론 한 줄과 메모리 국면도 코드가 쓴다. 판정과 다른 말을 할 자리를 없앤 것이다. 자료에 없는 숫자는 ext에 이름·값·출처·날짜를 적고 {x1}로 부른다.
(function (root) {
  'use strict';   // 서버에서는 ES 모듈이라 늘 엄격하다. 시험도 같게 돌려 선언이 빠진 이름을 잡는다
  const str = x => (typeof x === 'string' ? x.trim() : ''), arr = x => (Array.isArray(x) ? x : []), obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const HEAD = { 산다: '오늘은 새로 산다', '골라서 산다': '오늘은 골라서 산다', '사지 않는다': '오늘은 사지 않는다', 줄인다: '오늘은 줄인다' }, ACTS = Object.keys(HEAD), DID = ['고침', '일부 고침', '안 고침'];
  const ALLOW = { 허용: ACTS, 선별: ACTS.slice(1), 중단: ACTS.slice(2), 미확정: ACTS.slice(2) };
  const HOLD = { 줄인다: '이익 전망이 내려간 것부터 줄인다' }, KEEP = '그대로 둔다. 다만 산 이유가 깨졌거나 관심을 거둔 것, 산 값에서 15% 내린 것, 이익 전망이 내려간 것은 그 종목의 끝내는 규칙을 먼저 따른다';   // 가진 것에 대한 지시도 코드가 쓴다(4.3)
  const LINES = { cond: '조건', why: '왜', market: '시장', next: '다음', weightWhy: '비중의 까닭', risk: '이 판단이 틀릴 수 있는 곳' };
  // 자료의 이름. 글에 값과 함께 그대로 들어간다. 뜻이 더 필요한 것은 MEAN에
  const LABEL = { kospi: '코스피', kospi60: '코스피 60일선', drawdown: '최근 60거래일 고점에서', foreign20: '외국인 20거래일 순매수', volume: '코스피 거래량', y10: '미국 10년물', hy: '미국 하이일드 가산금리', foreignCap: '외국인 20거래일 순매수 규모', sox200: '미국 반도체지수의 200일선 대비', credit20: 'HYG÷IEF 20거래일 변화', crashP: '지금 신호 수일 때의 급락 비율', crashNeed: '외국인 급락 신호를 끄는 하루 순매수', y10line: '10년물 기준', semiVol: '반도체 전체 수출물량 석 달 평균의 전년비', elecStock: '전자업종 재고 석 달 평균의 전년비', hynixOpm: 'SK하이닉스 분기 영업이익률', hynixOpmDiff: 'SK하이닉스 영업이익률의 전년 차이',
    // 시장의 나머지 영역(market-core.js)
    spx: 'S&P 500', spx200: 'S&P 500 200일선', spx200gap: 'S&P 500의 200일선 대비', spxDown: 'S&P 500의 최근 60거래일 고점에서', vix: 'VIX', y2: '미국 2년물', real10: '미국 10년 실질금리', y10d20: '미국 10년물의 20거래일 변화', hyd20: '하이일드의 20거래일 변화', pce: '미국 PCE 물가 전년비', pceCore: '미국 근원 PCE 전년비', pceCore3: '미국 근원 PCE의 석 달 변화', cpi: '미국 소비자물가 전년비', cpiCore: '미국 근원 소비자물가 전년비', cpiCore3: '미국 근원 소비자물가의 석 달 변화',
    krCpi: '한국 소비자물가 전년비', krCpiCore: '한국 근원물가 전년비', krCpiCore3: '한국 근원물가의 석 달 변화', kr10: '국고 10년', kr10m3: '국고 10년의 석 달 변화', krAA: '회사채 AA−와 국고 3년의 차이', krLead: '한국 선행지수', krLead3: '한국 선행지수의 석 달 변화', usLead: '미국 선행지수', usLead3: '미국 선행지수의 석 달 변화', exday: '한국 일평균 수출', exdayYoy: '일평균 수출 석 달 평균의 전년비', krw: '원/달러', krw3: '원/달러의 석 달 변화', dxy: '달러인덱스', jpy: '엔/달러', wti: '유가', wti3: '유가의 석 달 변화',
    pension20: '연기금 20거래일 순매수', pef20: '사모펀드 20거래일 순매수', kospi20: '코스피 20일선', semiPx: '반도체 수출물가 석 달 평균의 전년비', volPcb: '기판 수출물량 석 달 평균의 전년비', volSemieq: '반도체장비 수출물량 석 달 평균의 전년비', volComm: '통신장비 수출물량 석 달 평균의 전년비', volPower: '전력기기 수출물량 석 달 평균의 전년비', volBatt: '전지 수출물량 석 달 평균의 전년비', volCable: '전선 수출물량 석 달 평균의 전년비' };
  const OLDNAME = { a: LABEL.kospi, b: LABEL.y10, c: LABEL.hy };   // 그날 자료가 비어도 밖의 숫자로 대신하지 못하는 것
  const MEAN = { foreignCap: '시총에 견준 크기. −0.3% 이하면 급락 신호', crashP: '40거래일 안에 코스피가 10% 이상 빠진 비율', crashNeed: '다음 거래일에 이보다 많이 사야 신호가 꺼져 있다. 그 하루에만 맞는 값이다', semiVol: '메모리만이 아니다', elecStock: '메모리만이 아니다', hynixOpm: '회사 전체. 사업부가 아니다', hy: '참고값. 판정에는 쓰지 않는다' };
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`, isDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
  const words = (S, ext) => { const W = {}; for (const [k, f] of Object.entries(S.facts)) if (LABEL[k]) W[k] = `${LABEL[k]} ${f.t}${f.old ? `(${md(f.d)} 값. 그 뒤 자료 없음)` : ''}`; for (const x of arr(ext)) if (x && /^x\d{1,2}$/.test(str(x.k))) W[x.k] = `${str(x.n)} ${str(x.v)}`; return W; };
  const memoryLine = m => `${m.ph}${m.name ? `(${m.name})` : ''}. 수요 ${m.D || '확인 못 함'}, 재고 ${m.S || '확인 못 함'}, 이익 ${m.E || '확인 못 함'}${m.note ? `. ${m.note}` : ''}${m.next ? `. 다음에 볼 것은 ${m.next}` : ''}`;
  // 글 한 벌을 [이름, 쓴 그대로의 글] 줄로. 점검과 그리기가 같은 줄을 본다
  function raw(b) {
    const i = obj(b.issue), c = obj(b.crash), L = Object.entries(LINES).map(([k, n]) => [n, str(b[k])]);
    if (str(c.name)) L.push(['급락 판단의 까닭', str(c.why)], ['급락 판단의 반대 근거', str(c.against)], ...arr(c.changed).map(x => ['급락 판단에서 달라진 것', `${str(x?.what)}: ${str(x?.how)}`]));
    return [...L, ['쟁점', str(i.q)], ['지금의 답', str(i.answer)], ...arr(i.go).map(x => ['이어진다는 근거', str(x)]), ...arr(i.stop).map(x => ['꺾인다는 근거', str(x)]), ['답을 볼 곳', str(i.where)]];
  }
  // 이름표 자리에 값을 넣으며 뒤에 붙은 조사를 값의 끝소리에 맞춘다(‘5,177.8는’ → ‘5,177.8은’). ‘이’는 뒤가 빈칸이나 끝일 때만 조사로 본다(‘이다’, ‘이고’는 그대로)
  const JOSA = { 은: ['은', '는'], 는: ['은', '는'], 이: ['이', '가'], 가: ['이', '가'], 을: ['을', '를'], 를: ['을', '를'], 과: ['과', '와'], 와: ['과', '와'], 으로: ['으로', '로'], 로: ['으로', '로'] };
  const tail = w => { const s = String(w).replace(/\([^)]*\)$/, '').trim(), c = s.at(-1) || ''; if (/[가-힣]/.test(c)) { const j = (c.charCodeAt(0) - 0xac00) % 28; return j === 0 ? 0 : j === 8 ? 2 : 1; } if (/\d/.test(c)) return { 0: 1, 1: 2, 2: 0, 3: 1, 4: 0, 5: 0, 6: 1, 7: 2, 8: 2, 9: 0 }[c]; return 0; };   // 0 받침 없음, 1 있음, 2 ㄹ. %와 %p는 ‘퍼센트’, ‘포인트’로 읽는다
  const put = (t, W) => String(t).replace(/\{(\w+)\}(으로|로|은|는|이|가|을|를|과|와)?/g, (m, k, j, at, all) => { if (!W[k]) return m; if (!j) return W[k]; const next = all[at + m.length]; if (next !== undefined && !/[\s.,?!)]/.test(next)) return W[k] + j; const z = tail(W[k]), [a, b] = JOSA[j]; return W[k] + (z === 0 || (z === 2 && /로$/.test(j)) ? b : a); });
  function render(b, S) { const W = words(S, b.ext), f = t => put(t, W); return [['결론', HEAD[b.act]], ['가진 것', HOLD[b.act] || KEEP], ...(S.kr.name ? [['급락 판단', S.kr.name]] : []), ...raw(b).map(([n, t]) => [n, f(t)]), ['메모리', memoryLine(S.memory)]].filter(x => x[1]); }
  // 지운 규칙(돈줄 위험, 1/2)을 글로 되살리지 못하게 한다. 하이일드는 {hy}로 보여 주기만 하고 조건이나 기준으로 쓰지 않는다
  const GONE = /돈줄위험/, HY = /하이일드|highyield|hy(?:oas|spread)|고수익(?:회사)?채|정크본드|투기등급.*(?:금리|스프레드|oas)/, PEAK = /(?:10|십)년물?.*(?:고점|최고)/;
  //  조건에서 새로 사기를 멈추거나 다시 연다고 말하려면 지금 있는 멈춤 사유의 이름을 대야 한다. 없는 규칙을 어떤 말로 쓰든 여기서 걸린다. 마지막 ‘~면’ 뒤의 말만 본다(‘감산을 중단하면 다시 본다’는 괜찮다)
  const HALT = /멈[추춘출춥]|중단|재개|풀[리린릴려]|막[는힌]|안산다|사지않|다시(?:연다|열[리린고어]|산다|사기)/, WHY = /급락경고|급락신호|무너지는중|비중|멈춤사유/, halts = z => HALT.test(flat(z.split(/(?:면|때|뒤|까지|경우)(?=[\s,]|에|에는|$)/).at(-1))) && !WHY.test(flat(z));
  // 값이 아니라 이름이나 때를 가리키는 숫자만 글에 바로 쓸 수 있다
  const NAMES = [/\d{4}년(?:\s?\d{1,2}월)?(?:\s?\d{1,2}일)?/g, /\d{1,2}월(?:\s?\d{1,2}일)?/g, /(?<![\d.])\d{1,2}\/\d{1,2}(?:~\d{1,2}(?:\/\d{1,2})?)?(?![\d%.])/g, /(?<![\d.,])\d{1,3}(?:거래일|일선|주선|년물|분기)/g, /S&P ?500/g, /(?<!\d)\d분의 ?\d(?!\d)/g];
  // 같은 자료를 다른 이름으로 부른 것
  const ALIAS = [[/kospi/g, '코스피'], [/미국채|미국국채|미국채권|ust|us(?=10)/g, '미국'], [/10년(?!물)|10y/g, '10년물'], [/^10년물/, '미국10년물'], [/highyield|hyspread|하이일드스프레드|하이일드oas/g, '하이일드'], [/^하이일드/, '미국하이일드'], [/가산$|스프레드$/g, ''], [/sox|필라델피아반도체|phlx반도체/g, '미국반도체']];
  const ORDER = /(전량|즉시|당장|오늘|지금|새로|추가로|일부)[^.,]{0,15}(산다|사자|사라|산다고|매수(?:한다|하자|해)|담(?:는다|자)|판다|팔자|팔아|매도(?:한다|하자|해)|정리(?:한다|하자)|청산)/, same0 = s => ALIAS.reduce((x, [r, to]) => x.replace(r, to), flat(s).replace(/종가|종합|주가|지수|현재|지금|오늘|어제|마감|수치|값|수익률|금리/g, ''));
  function audit(b, S, today) {
    b = obj(b); const bad = [], ext = arr(b.ext), W = words(S, ext), used = [], T = raw(b), c = obj(b.crash), i = obj(b.issue), e = S.kr.entry;
    for (const [k, n] of Object.entries(LINES)) if (str(b[k]).length < 5) bad.push(`${n}: 비어 있다`);
    if (!/[?？]$/.test(str(i.q))) bad.push('쟁점: 물음표로 끝나는 질문 하나가 있어야 한다'); if (str(i.answer).length < 2 || str(i.where).length < 2) bad.push('쟁점: 지금의 답과 답을 볼 곳이 있어야 한다');
    for (const [k, n] of [['go', '이어진다는'], ['stop', '꺾인다는']]) if (!arr(i[k]).length || arr(i[k]).some(x => str(x).length < 5)) bad.push(`쟁점: ${n} 근거가 있어야 하고 빈 줄이 없어야 한다`);
    const seen = new Set(); for (const x of ext) { const k = str(x?.k); if (!/^x\d{1,2}$/.test(k) || seen.has(k) || str(x?.n).length < 2 || !/\d/.test(str(x?.v)) || str(x?.v).length > 40 || !/[가-힣A-Za-z]{2}/.test(str(x?.src)) || !isDate(str(x?.d)) || str(x.d) > today) bad.push(`자료에 없는 숫자 ${/^x\d{1,2}$/.test(k) ? k : '(이름이 틀림)'}: k(x1부터, 겹치지 않게), n 무엇인지, v 값, src 출처, d 날짜(오늘까지)를 모두 적는다`); if (/\d/.test(str(x?.n).replace(/\d{1,2}(?:분기|월|년)|S&P ?500/g, ''))) bad.push('자료에 없는 숫자: 이름에 숫자를 섞지 않는다'); if (Object.keys(S.facts).some(f => LABEL[f] && same0(LABEL[f]) === same0(x?.n)) || Object.values(OLDNAME).some(l => same0(l) === same0(x?.n))) bad.push(`자료에 없는 숫자 ${/^x\d{1,2}$/.test(k) ? k : ''}: 이미 있는 자료다. 그 이름을 쓴다`); if (HY.test(flat(x?.n)) || PEAK.test(flat(x?.n)) || GONE.test(flat(x?.n))) bad.push('자료에 없는 숫자: 하이일드와 10년물의 고점은 판정 기준이 아니다. 하이일드는 {hy}만 쓰고, 그것이 없으면 쓰지 않는다'); seen.add(k); }
    for (const [n, t] of T) {
      for (const m of t.matchAll(/\{([^}]*)\}/g)) if (W[m[1]]) used.push({ k: m[1], line: n }); else bad.push(`${n}: 오늘 자료에 없는 이름을 {…}로 썼다`);   // 쓴 글을 되풀이하지 않는다
      if (GONE.test(flat(t))) bad.push(`${n}: ‘돈줄 위험’은 없어진 규칙이다. 멈추고 풀리는 까닭은 judge의 stops에 있는 것만 쓴다`); if (n === '조건' && (t.includes('{hy}') || HY.test(flat(t)) || PEAK.test(flat(t.replace(/\{y10\}/g, '10년물'))))) bad.push('조건: 하이일드와 10년물의 고점은 참고값이라 판단을 바꾸는 조건으로 쓰지 않는다');
      if (n === '조건' && t.split(/[.!?]/).some(halts)) bad.push('조건: 새로 사기를 멈추거나 다시 여는 것은 멈춤 사유(급락 경고, 무너지는 중, 비중 축소)의 이름을 대고 쓴다. 그 밖의 일은 ‘다시 본다’, ‘비중을 다시 정한다’로 쓴다');
      let s = t.replace(/\{[^}]*\}/g, ' '); for (const r of NAMES) s = s.replace(r, ' '); if (/\d/.test(s)) bad.push(`${n}: 숫자를 글에 바로 썼다. 자료 이름({…})으로 쓰거나 ext에 적고 {x1}로 부른다`);
      if (t.split(/[.!?]/).some(z => ORDER.test(z) && !(n === '조건' && /(면|때|뒤|후|까지|경우)/.test(z)))) bad.push(`${n}: 사고팔라는 지시를 썼다. 할 일은 act로만 정하고 여기에는 까닭만 쓴다`);
    }
    for (const x of seen) if (x && !used.some(u => u.k === x)) bad.push('자료에 없는 숫자: 적어 두고 글에 쓰지 않은 것이 있다');
    if (!['확대', '유지', '축소', '보류'].includes(b.weight)) bad.push('비중: 확대·유지·축소·보류 가운데 하나'); if (!ACTS.includes(b.act)) bad.push(`할 일(act): ${ACTS.join('·')} 가운데 하나`); else if (!ALLOW[e].includes(b.act)) bad.push(`할 일이 ‘${b.act}’인데 새로 사기는 ${e}이다. ${ALLOW[e].join('·')}만 된다`);
    if (b.act === '줄인다' && b.weight !== '축소') bad.push('할 일이 ‘줄인다’인데 비중이 축소가 아니다');
    // 급락 판단(3.1, 4.3): 10% 넘게 빠져 있으면 이름이 있어야 하고, 이름을 바꾸려면 네 재료 가운데 둘 이상이 실제로 달라졌어야 한다
    const nm = str(c.name), p = S.kr.prevName, CH = arr(c.changed), kinds = new Set(CH.map(x => str(x?.what)));
    if (nm && !['흔들림', '무너지는 중', '투매', '회복 시도'].includes(nm)) bad.push('급락 판단: 네 이름 가운데 하나를 고른다'); if (nm && (str(c.why).length < 5 || str(c.against).length < 5)) bad.push('급락 판단: 까닭과 반대 근거가 모두 있어야 한다');
    if (!nm && (S.kr.must !== false || p === '무너지는 중')) bad.push(p === '무너지는 중' ? '급락 판단: 지난 글이 ‘무너지는 중’이다. 그대로면 그대로 적고, 바꾸려면 달라진 것을 적는다' : S.kr.must ? '급락 판단: 고점에서 10% 이상 빠져 있어 이름을 골라야 한다' : '급락 판단: 얼마나 빠졌는지 확인하지 못해 이름을 골라야 한다');
    if (nm && p && nm !== p) { if (kinds.size < 2 || CH.some(x => !['빠진 정도', '거래량', '수급', '내러티브'].includes(str(x?.what)) || str(x?.how).length < 5)) bad.push(`급락 판단을 ‘${p}’에서 바꾸려면 changed에 네 재료(빠진 정도·거래량·수급·내러티브) 가운데 달라진 둘 이상을 {what, how}로 적는다`); for (const k of ['빠진 정도', '거래량', '수급']) if (kinds.has(k) && (S.kr.mats[k] == null || S.kr.prevMats?.[k] == null || S.kr.prevMats[k] === S.kr.mats[k])) bad.push(`급락 판단: ${k}이(가) 달라졌다고 했는데 숫자가 지난번과 같거나 확인되지 않았다`); }
    return { ok: !bad.length, bad, used, unused: Object.keys(S.facts).filter(k => !used.some(u => u.k === k)), lines: bad.length ? [] : render(b, S) };
  }

  // ── 밖(아스트라)으로 나가는 글. 아래 칸만 나간다. 메모, 노트, DB의 다른 칸은 들어갈 길이 없다 ──
  const HEADER = '[오늘의 판정. 코드가 계산함]';
  //  more: 전략 페이지의 나머지 글(full-core.js의 outgoing). 없으면 결론 글만 나간다
  function outgoing(b, S, lines, more = []) {
    const k = S.kr, c = S.crash, u = S.more?.us, y = v => (v == null ? '모름' : v ? '예' : '아니오'), a = (x, w) => `${x.N}번 가운데 ${x[w]}번(${Math.round(x[w] / x.N * 100)}%)`;
    return [HEADER, `새로 사기: ${k.entry}${k.moved ? `(비중과 어긋나 ${k.moved.replace('|', '·')}에서 옮김)` : ''}. 비중: ${k.weight}`, ...k.conds.map(x => `사도 되는 조건 - ${x.n}: ${y(x.ok)}`), ...k.stops.map(s => `멈출 사유 - ${s.n}: ${y(s.on)}${s.on && s.free ? `. 풀리려면 ${s.free}` : ''}`), ...c.sig.map(s => `급락 신호 - ${s.n}: ${y(s.on)}`),
      c.p == null ? '급락 비율: 신호 가운데 모르는 것이 있어 말하지 않음' : `신호가 ${c.on}개일 때 40거래일 안에 10% 이상 빠진 비율 ${c.p}%(평소 ${c.base}%). 경고가 새로 켜진 ${c.warned.n}번 가운데 급락이 온 것은 ${c.warned.p}%이고 ${c.warned.wrong}번은 헛경보였다. 급락 ${c.fell.n}번 가운데 ${c.fell.missed}번은 경고 없이 왔다`,
      ...[c.in2, c.in8].filter(Boolean).map(x => `앞으로 ${x.days}거래일: 지금까지의 매매 뒤에 최근 120거래일의 이어진 ${x.days}일을 붙여 보면 ${c.warn ? '' : `경고가 한 번이라도 켜진 것이 ${a(x, 'hit')}, `}끝날에 꺼져 있는 것이 ${a(x, 'off')}. 겹치지 않는 것은 ${x.sep}번뿐이다`), ...S.late.map(x => `늦은 자료 - ${x.n}: ${x.why}`),
      ...(u ? [`미국에서 새로 사기: ${u.entry}. 비중: ${u.weight || '안 정함'}`, ...u.conds.map(x => `미국의 사도 되는 조건 - ${x.n}: ${y(x.ok)}`), ...u.stops.map(s => `미국의 멈출 사유 - ${s.n}: ${y(s.on)}`)] : []), '[자료]', ...Object.entries(S.facts).filter(([n]) => LABEL[n]).map(([n, f]) => `${LABEL[n]}: ${f.t} (${f.d})${f.old ? '. 낡음' : ''}${MEAN[n] ? `. ${MEAN[n]}` : ''}`), ...arr(b.ext).map(x => `${str(x.n)}: ${str(x.v)} (${str(x.src)}, ${str(x.d)})`), '[전략 글]', ...lines.map(([n, t]) => `${n}: ${t}`), ...more].join('\n');
  }
  // 저장하거나 보내기 전 검사. 걸린 글은 저장도 하지 않는다. 무엇이 걸렸는지만 말하고 글은 되풀이하지 않는다
  //  전각 글자와 보이지 않는 글자로 바꿔 쓴 것도 같은 모양으로 본다(safe). 예약/v2_반박.py의 SECRET과 같아야 한다
  const safe = s => String(s ?? '').normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g, '');
  const SECRET = { 이메일: /[^\s@]\s?@\s?[\w-]+\s?\.\s?\w+/, '열쇠 모양': /[A-Za-z0-9_\-+/=]{20,}/, '열쇠 이름': /api[_ -]?(?:key|키)|token|secret|password|passwd|비밀 ?번호|패스워드|열쇠|(?:인증|접근|보안|비밀) ?키(?!워드)|\bsk-|eyJ/i, '사는 곳': /[가-힣]+(?:시|도|군|구)\s?[가-힣0-9]+(?:로|길)\s?\d+/, 주소: /https?:\/\/|www\.|supabase|\/Users\//i, '전화·계좌': /\d{2,4}[- .]\d{3,4}[- .]\d{4}|\d{3,6}-\d{2,}-\d{4,}|\d{9,}/, '개인 기록': /평단|매입 ?단가|보유 ?수량|내 계좌|예수금|메모(?!리)/ };
  const plain = s => String(s ?? '').replace(/<(?:br|\/?div|\/?p|\/?li)[^>]*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&(?:[a-z]+|#x?[0-9a-f]+);/gi, ' ');   // 꼬리표와 &nbsp; 같은 표시를 먼저 걷는다. 안 그러면 조각이 그 자리에서 깨진다
  const flat = s => bare(plain(s));
  // 메모를 줄과 문장으로 나눈 조각. 네 글자 이상이면 그대로 들어 있는지, 긴 것은 이어진 열 글자도 본다. common은 누구나 쓰는 말(자료 이름, 종목과 섹터 이름)이라 조각에서 뺀다
  const norm = s => safe(s).toLowerCase(), bare = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, '');   // 자모로 풀어 쓴 한글과 한자, 다른 나라 글자도 같은 글로 본다
    // 꼬리표를 걷지 않은 것. 보통 글의 ‘<’와 ‘>’ 사이를 꼬리표로 잘못 걷으면 그 안의 글을 놓친다
  //  PUBLIC: 시장에서 누구나 쓰는 말. 메모의 줄이 이 낱말과 똑같을 때만 메모로 보지 않는다(낱말의 일부나 낱말이 든 문장은 그대로 대조한다)
  const PUBLIC = 'KRX FOMC CPI PCE PPI GDP VIX FRED ECOS DART OECD CES TSMC HBM ASML ETF IPO M7 WTI ARR CAPEX AI반도체 AI데이터센터 데이터센터 빅테크 하이퍼스케일러 사이버보안 광네트워크 피지컬AI 휴머노이드 전력기기 변압기 반도체장비 메모리 파운드리 소프트웨어 하드웨어 클라우드 바이오 양자컴퓨터 우주항공 원자력 전지 로봇 금리 물가 환율 유가 고용 실적 수급 수출 내수 경기침체 연착륙 기준금리 장기금리 실질금리 기대인플레 하이일드 미국장기채 풋콜레이시오 풋콜비율 MLCC HBF PQC CMD BOK AI에이전트 북극항로 현대차 루멘텀 한국은행 연준 재무부 산업통상부 관세청 미국 한국 중국 일본 대만 유럽 코스피 코스닥 나스닥 다우 공매도 신용잔고 대차잔고 목표주가 컨센서스 어닝서프라이즈 밸류에이션 상승추세 하락추세 정배열 골든크로스 비중확대 비중축소 비중유지 분할매수 관망 1분기 2분기 3분기 4분기 상반기 하반기'.split(' ');
  const NUMBER = /^(?:\d{1,3}|\d{1,6}(?:달러|원|배|년|월|일|선))$/;   // 숫자뿐인 줄(150, 30달러)은 무엇의 값인지 알 수 없어 내 글로 보지 않는다. 억·만 단위 금액과 네 자리 넘는 맨숫자는 그대로 막는다
  function pieces(memos, common) {
    const C = new Set([...Object.values(LABEL), ...Object.values(HEAD), '코스닥', '외국인', '연기금', '사모펀드', '하이일드스프레드', '영업이익', '금리인상', '금리인하', '반도체', '거래량', ...PUBLIC, ...arr(common)].map(flat)), out = new Set();
    for (const m of arr(memos)) for (const [s, f] of [[plain(m), flat], [String(m ?? ''), bare]]) for (const p of s.split(/[\n.!?。;]+/)) { const t = f(p); if (t.length < 3 || C.has(t) || NUMBER.test(t)) continue; if (t.length < 11) out.add(t); else for (let i = 0; i + 10 <= t.length; i++) out.add(t.slice(i, i + 10)); }
    return out;
  }
  // mine: 사람이나 AI가 쓴 글(메모와 맞대어 본다). all: 코드가 만든 글까지(열쇠, 전화번호 같은 모양만 본다. 코드의 정해진 말이 우연히 메모와 같아도 막지 않는다)
  function guard(mine, memos, common, all = []) {
    const T = arr(mine).filter(x => x != null).map(String).join('\n'), bad = Object.entries(SECRET).filter(([, r]) => r.test(safe(T)) || arr(all).some(x => r.test(safe(x)))).map(([k]) => k), two = [flat(T), bare(T)], W = norm(T).split(/[^\p{L}\p{N}]+/u).filter(Boolean), pair = W.flatMap((w, i) => [w, w + (W[i + 1] || ''), w + (W[i + 1] || '') + (W[i + 2] || '')]);
    // 세 글자 메모는 낱말의 첫머리에 있을 때만(뒤에 붙는 말 두 글자까지) 같은 글로 본다. 아무 데나 보면 다른 낱말의 가운데와 겹친다
    for (const p of pieces(memos, common)) if (p.length > 3 ? two.some(x => x.includes(p)) : pair.some(w => w.startsWith(p) && w.length <= p.length + 2)) { bad.push('내 메모나 노트와 같은 글'); break; } return { ok: !bad.length, bad };
  }
  // 정해 둔 칸만 남긴다. 모르는 칸이나 글이 아닌 것은 버리지 않고 알린다(칸 이름에 글을 숨길 수 있어 이름은 되풀이하지 않는다)
  const SHAPE = { weight: 's', weightWhy: 's', act: 's', cond: 's', why: 's', market: 's', next: 's', risk: 's', crash: { name: 's', why: 's', against: 's', changed: [{ what: 's', how: 's' }] }, issue: { q: 's', answer: 's', go: ['s'], stop: ['s'], where: 's' }, ext: [{ k: 's', n: 's', v: 's', src: 's', d: 's' }] };
  function clean(x, sh = SHAPE, name = '글', most = 12) {
    if (x == null) return { v: undefined, bad: [] }; if (sh === 's') return typeof x === 'string' && x.length <= 1200 ? { v: x.trim(), bad: [] } : { bad: [`${name}: 1,200자 안의 글이어야 한다`] };
    if (Array.isArray(sh)) { if (!Array.isArray(x) || x.length > most) return { bad: [`${name}: ${most}개 안의 목록이어야 한다`] }; const L = x.map(y => clean(y ?? '', sh[0], name, most)); return { v: L.map(l => l.v), bad: L.flatMap(l => l.bad) }; }
    if (typeof x !== 'object' || Array.isArray(x)) return { bad: [`${name}: 모양이 다르다`] }; const bad = Object.keys(x).some(k => !Object.hasOwn(sh, k)) ? [`${name}: 정해 두지 않은 칸이 있다`] : [], v = {};
    for (const k of Object.keys(sh)) { const r = clean(x[k], sh[k], k, most); bad.push(...r.bad); if (r.v !== undefined) v[k] = r.v; } return { v, bad };
  }
  const strings = x => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);

  // ── 반박을 받은 뒤. rebut {verdict, list} 또는 {fail}. did [{did, note}]는 반박마다 하나 ──
  const FAIL = { blocked: '보내기 전 검사에 걸려 보내지 않음', noanswer: '아스트라가 답하지 않음', lost: '보낸 뒤 답을 잃어버림' };
  const canon = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));   // DB를 다녀오면 칸의 순서가 바뀐다
  function settle(before, after, rebut, did) {
    const r = obj(rebut), L = arr(r.list), D = arr(did), bad = [], same = canon(before) === canon(after);
    if (r.fail != null) { if (!Object.hasOwn(FAIL, r.fail)) bad.push(`반박 못 함의 까닭은 ${Object.keys(FAIL).join('·')} 가운데 하나다`); if (L.length || str(r.verdict)) bad.push('반박 못 함인데 반박이 있다'); if (!same) bad.push('반박을 못 받았으면 글을 바꾸지 않는다'); return { bad, rebut: { fail: FAIL[r.fail] } }; }
    if (!str(r.verdict)) bad.push('반박의 총평이 없다'); if (L.length > 5) bad.push('반박은 많아야 다섯이다'); if (D.length !== L.length) bad.push(`반박 ${L.length}개에 한 일이 ${D.length}개다`);
    D.forEach((x, i) => { if (!DID.includes(x?.did)) bad.push(`반박 ${i + 1}: 한 일은 ${DID.join('·')}`); if (str(x?.note).length < 5) bad.push(`반박 ${i + 1}: 무엇을 고쳤는지, 안 고쳤으면 까닭이 없다`); }); L.forEach((x, i) => { if (!str(x?.said) || !str(x?.flaw)) bad.push(`반박 ${i + 1}: 전략의 말이나 반박이 비었다`); });
    const fixed = D.some(x => x?.did !== '안 고침'); if (fixed && same) bad.push('고쳤다고 했는데 글이 그대로다'); if (!fixed && !same) bad.push('고친 것이 없다고 했는데 글이 바뀌었다');
    return { bad, rebut: { verdict: str(r.verdict), list: L.map((x, i) => ({ said: str(x?.said), flaw: str(x?.flaw), fix: str(x?.fix), weight: str(x?.weight), did: D[i]?.did, note: str(D[i]?.note) })) } };
  }
  const api = { put, HEAD, ACTS, ALLOW, DID, LABEL, MEAN, LINES, HEADER, words, memoryLine, raw, render, audit, outgoing, clean, FAIL, guard, strings, canon, settle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CallCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
