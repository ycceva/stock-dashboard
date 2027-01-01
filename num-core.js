// ★ 수치 오류 찾기(12/26 사용자: 오류는 시장과 종목에 대한 수치와 현황의 오류다. 수치는 코드가 찾는다).
//  의견 글의 숫자를 하나씩 뽑아, 그 문장이 말하는 대상(미 10년물, 외국인, 국내 사이버보안, 실스크 …)의 대시보드 값과 맞댄다. 자리수는 글에 적은 만큼만 본다.
//  기다리는 가격(18,000원에 오면, 7달러를 되찾기 전엔, 90달러(지금 100달러보다 …))은 지금 값이 아니므로 맞대지 않는다. 괄호 안에 "…보다"로 댄 지금 값은 맞댄다
//  ok 그 대상의 값과 같다 / bad 그 대상의 값이 따로 있는데 다르다 / ask 자료에 없거나 다른 대상의 값이다(투자의견이 어디서 왔는지 밝힌다) / 기준(5% 위, 1조 넘음)은 세지 않는다
(function (root) {
  const arr = x => (Array.isArray(x) ? x : []), num = s => +String(s).replace(/,/g, '').replace(/[−–]/g, '-');
  const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 자료: 코드가 계산했거나 받아 온 값만. 다른 Claude가 쓴 글(섹터 판단, 소식, 채널 요약)은 근거로 치지 않는다
  const KEYS = ['kospi', 'flow', 'indices', 'alerts', 'rates', 'price', 'cycle', 'gc'], SKIP = /(^|\.)(note|rule|why|story|news|view|evidence|url|nid|code|week|unit)(\.|$)/;
  const TOK = /(?<![\d.,/:~A-Za-z-])([+\-−]?\d[\d,]*(?:\.\d+)?)(?![\d/:]|-\d)/g;
  function facts(Z) {
    const out = [], add = (p, v, s) => { if (isFinite(v)) out.push({ p, v, s }); };
    const walk = (v, p) => {
      if (SKIP.test(p)) return;
      if (typeof v === 'number') add(p, v);
      else if (typeof v === 'string') { if (!/^\d{4}-?\d\d-?\d\d/.test(v)) for (const m of v.matchAll(TOK)) add(`${p}`, num(m[1]), v.slice(0, 90)); const B = v.match(/^\$([\d.]+)B$/); if (B) add(p, +B[1] * 10, v); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}.${x && typeof x === 'object' && !Array.isArray(x) ? x.name || x.sector || x.k || (typeof x.n === 'string' && x.n) || i : i}`));
      else if (v) for (const k in v) walk(v[k], `${p}.${k}`);
    };
    for (const k of KEYS) walk(Z[k], k);
    const s = Z.stock || {}; walk(s.stocks, 'stock'); walk(s.freshAll, 'fresh'); walk(s.reportPicks, 'report'); walk(s.events?.items, 'event');
    for (const m of ['kr', 'us']) { walk(s.fish?.[m]?.bySector, `fish.${m}`); for (const k of ['zone', 'hot', 'quietBox']) walk(s.fish?.[m]?.[k], `fish.${m}.${k}`); }
    walk(Z.review?.score, 'score');
    return out;
  }
  // 자리가 하나로 정해진 말: [대상, 대상과 숫자 사이의 글, 단위, 그 값]. 값이 다르면 오류다
  const day = (Z, row, d) => { const G = Z.flow?.dailyGrid, i = arr(G?.days).findIndex(x => `${+x.slice(5, 7)}/${+x.slice(8)}` === d), v = arr(G?.rows).find(x => x.name === row)?.values[i]; return typeof v === 'number' ? v : null; };
  const lab = (Z, n) => arr(Z.cycle?.aiTracker?.cards).flatMap(c => arr(c.labs)).find(l => l.name === n);
  const RULES = [
    [/^(외국인|기관)/, /합계 ?$/, '조', (Z, m, e, ctx, S) => { const f = Z.flow?.foreign?.week, g = Z.flow?.chart?.investors?.inst5d; return /외국인(과|, ?) ?기관/.test(S) && f != null && g != null ? Math.round((f + g) * 100) / 100 : null; }],
    [/^외국인/, /(\d+\/\d+)(에도?|에는)? ?$/, '조', (Z, m) => day(Z, '외국인 순매수', m[1])], [/^외국인/, /이번 주( 현물)? ?$/, '조', Z => Z.flow?.foreignWeeks?.thisWeek?.[1]], [/^외국인/, /5일( 합계)? ?$/, '조', Z => Z.flow?.foreign?.week],
    [/^기관/, /(\d+\/\d+)(에도?|에는)? ?$/, '조', (Z, m) => (Z.flow?.chart?.asOf || '').slice(5).split('-').map(Number).join('/') === m[1] ? Z.flow.chart.investors?.inst : null], [/^기관/, /5일( 합계)? ?$/, '조', Z => Z.flow?.chart?.investors?.inst5d],
    [/^선물/, /(3일|이번 주)( 합계)? ?$/, '조', Z => Z.flow?.futures?.thisWeek], [/^공매도/, /^공매도(는|가)?( 상환| 잔고)?( 5일| 1주)? ?$/, '조', Z => Z.flow?.shortBalance?.week, 1], [/^대차/, /^대차(는|가)?( 상환| 잔고)?( 5일| 1주)? ?$/, '조', Z => Z.flow?.lending?.week, 1],
    [/^(앤트로픽|Anthropic)/, /ARR(은|이)? ?$/, '억 달러', Z => num((lab(Z, 'Anthropic')?.now || '').replace(/[$B]/g, '')) * 10]];
  const SEC = [[/ ?$/, '개', 'n', /^ ?개 중/], [/개 중 ?$/, '개', 'upTrend', /^개(만)? 상승/], [/20주선( 대비)? ?$/, '%', 'vs20w'], [/수급 ?$/, '', 'flow']];
  // 글의 말 → 자료의 자리. hard는 말 바로 뒤에 오는 숫자가 틀리면 오류로 치는 것: [말, 단위, 값이 있는 자리]
  const ENT = [[/10년물/, /10y|10년물/i], [/2년물/, /2y|2년물/i], [/엔(?![가-힣])|엔\/달러/, /yen|엔\/달러|fxRead/], [/원\/달러|원화/, /usdkrw|원\/달러|USDKRW/i], [/달러지수|달러인덱스|DXY/, /달러인덱스|fxRead/], [/하이일드/, /highyield|하이일드|credit|\.hy/i],
    [/유가|WTI/, /oil|wti|유가|inflation/i], [/금리차/, /spread|금리차/i], [/점도표/, /dots|연준|gapVsDots|2년물/], [/연준|기준금리/, /fed|기준금리/i], [/PCE/, /pce/i], [/CPI|나우캐스트/, /cpi|nowcast/i], [/실질정책금리/, /realPolicy|실질/i], [/기대인플레|미시간/, /mich|기대인플레/i],
    [/코스닥/, /kosdaq|\.lead\./], [/코스피|지수|20일선|60일선|거래량|20일은/, /^kospi|indices\.(kospi|lead)|flow\.chart|fairKospi|cycle\.(price|meaning)/], [/외국인/, /foreign|외국인/i], [/기관/, /inst|기관/], [/선물/, /futures|선물/], [/공매도/, /short|공매도/i], [/대차/, /lend|대차/i], [/신용|반대매매/, /credit/], [/ETF/, /etf/i], [/수급 신호/, /signals/],
    [/경고|침체|급락/, /phase/], [/삼의 법칙/, /노동시장/], [/GDP/, /crashChecks\.성장/], [/CAPE/, /CAPE|장기 밸류에이션/i], [/PER|잣대/, /fairKospi|cycle\.(price|meaning)/], [/선행지수/, /Leading|선행/i], [/수출/, /export/i], [/앤트로픽|Anthropic/, /Anthropic|앤트로픽|\.ANT\./], [/OpenAI/, /OpenAI/], [/코드 채점/, /score/]];
  const near = [['미? ?10년물', '%', /long10y\.v$|us10y$|미 10년물/], ['2년물', '%', /market\.us2y|2년물/], ['엔', '엔', /엔\/달러|alerts.*yen|엔$/], ['원/달러', '원', /usdkrw\.now|scorecard\.원\/달러/], ['하이일드', '%p', /usHighYieldSpread|credit\.highYield|alerts.*hy|scorecard\.하이일드/], ['달러지수', '', /scorecard\.달러인덱스/],
    ['20일선', '', /indices\.\w+\.ma20|trend\.ma20/], ['60일선', '', /indices\.\w+\.ma60|trend\.ma60/], ['코스닥', '', /indices\.kosdaq/], ['코스피', '', /indices\.kospi|fairKospi/], ['PER', '배', /fairKospi/], ['CAPE', '', /장기 밸류에이션\.now/]];
  // 기다리는 가격인가. pre 숫자 앞의 글, tail 숫자 뒤의 글(단위부터)
  const NOWPX = /(지금|현재|종가|장중|시간외|\d+\/\d+) ?$/;
  const waiting = (where, pre, tail) => {
    const t = tail.replace(/^\s?(원|달러)/, '');
    if (/^\s?(에|까지|부터) ?[가-힣]+( [가-힣]+)? ?(면(?!서)|때(?!문)|전(에|까)|기를)/.test(t)) return true;   // …원까지 하락하면, …원에 거래될 때까지: 아직 오지 않은 값
    const may = t.match(/^\s?(?:에|까지|부터) ?(?:[가-힣]+ )?[가-힣]*([가-힣]) ?경우/); if (may && (may[1].charCodeAt(0) - 0xac00) % 28 === 8) return true;   // ‘올 경우’처럼 ㄹ로 끝나야 아직 오지 않은 값이다. ‘드문 경우다’, ‘경우에 따라’는 아니다
    if (/^\s?부터 ?(체결|거래)/.test(t)) return 'ask';                                           // 몇 원부터 체결된다: 지금 값과 같은지 글만으로 모른다
    if (/(지금|현재) ?$/.test(pre)) return false;                                              // 지금 18,000원에 거래된다
    if (/^\s?에 ?(거래|마감했|마쳤|끝났|닫)/.test(t)) return false;
    if (/^보다/.test(t)) return false;                                                     // 견주는 지금 값
    if (/^이고 (살|사는|기다리는) ?(값|가격)/.test(t)) return false;                          // 19,000원이고 살 값은 …
    if (/^\s?(에|까지|부터|부근|근처|이 되면|이면|대에|대까지)(\s|$|서)|^\s?(위|아래)로|^\s?(위|아래) ?(마감|에서)|^\s?(을|를) ?(되찾|회복하|넘|지키|깨)(으면|기|을 때|면)|^\s?(이하|이상)/.test(t)) return true;
    if (/^\([^)]*보다/.test(t)) return true;                                               // 90달러(100달러보다 −10%)
    return where === 'picks.cond' && !NOWPX.test(pre);                                     // 살 조건 칸의 가격
  };
  // 글: 칸마다 [칸, 글]. 조건의 기준과 일정의 예상, 기준은 사실이 아니라 뺀다
  function texts(b) {
    const T = [], add = (w, ...s) => { const t = s.filter(Boolean).join(' '); if (t) T.push([w, t]); }, mk = m => (m === 'US' ? '미국' : m === 'KR' ? '국내' : '');
    add('say', b.say); const t = b.top || {}; add('top.line', t.line);
    for (const x of [...arr(t.press), ...arr(t.hold)]) add('top', x.t, x.n);
    for (const x of arr(t.lead)) add('top.lead', mk(x.mk), x.name, x.n);
    for (const x of arr(t.todo)) add('top.todo', x);
    for (const c of arr(b.conds)) for (const i of arr(c.items)) add('conds', i.t.replace(/[\d.,]+(조|%p?|달러|원|엔)/g, ''), i.now);
    for (const k in b.grades || {}) add(`${k}번 탭`, b.grades[k]?.why);
    for (const i of arr(b.issues)) { add('issues', i.head); if (i.body) T.push(['issues', i.body, i.head]); }
    for (const p of arr(b.picks)) { add('picks', p.name, p.reason); add('picks.cond', p.cond); }
    for (const s of arr(b.sched)) add('sched', s.t, s.w);
    return T;
  }
  const close = (x, v, d) => same(x, v, d) || (Math.abs(v) >= 100 && Math.abs(Math.abs(x / v) - 1) < 5e-4);   // 161.80과 161.81은 같다
  const same = (x, v, d) => Math.abs(Math.abs(x) - Math.abs(v)) <= 0.5 * 10 ** -d + 1e-9;
  // 만, 억, 조로 줄여 쓴 것과 부호까지. 글에 부호를 적었으면 자료의 부호와 맞아야 한다(갚은 금액처럼 뜻을 뒤집은 자리는 뺀다)
  const eq = (f, x, d, sign, u) => { const flip = /상환|bal|short|lend|대차|공매도/i.test(f.p); if (sign && f.v && Math.sign(f.v) !== sign && !flip) return false; return close(x, f.v, d) || (/조|억|만/.test(u) && [1e4, 1e8, 1e12].some(k => same(x, f.v / k, d))); };
  function scan(b, Z) {
    const F = facts(Z), names = [...new Set(F.map(f => (f.p.match(/^(?:stock|fresh|fish\.\w+(?:\.\w+)?|gc\.\w+(?:\.\w+)?|score\.\w+|event|report)\.([^.]+)/) || [])[1]).filter(n => n && n.length > 1 && !/^\d+$|^[a-z]\w*$/.test(n)))], out = [];
    const secs = [...new Set(F.filter(f => /^fish\.\w+\.[^.]+\.upTrend$/.test(f.p)).map(f => f.p.split('.')[2]))];
    const entsOf = S => {
      const ents = []; const put = (i, r, n) => ents.push({ i, r, n });
      for (const [w, p] of ENT) for (const m of S.matchAll(new RegExp(w.source, 'g'))) put(m.index, p, m[0]);
      for (const n of names) for (const m of S.matchAll(new RegExp(re(n), 'g'))) { const h = S.slice(Math.max(0, m.index - 12), m.index), us = h.lastIndexOf('미국'), kr = h.lastIndexOf('국내'); put(m.index, new RegExp(`(^|\\.)${us > kr ? '(us|stock|score|gc|fresh)' : kr > us ? '(kr|stock|score|gc|fresh)' : ''}.*\\.?${re(n)}(\\.|$)`), n); }
      // "국내는 47개 중 4개"처럼 섹터 이름이 앞에 한 번만 나오는 글
      for (const [w, n] of [['전력', '전력 ESS 원전'], ['보안', '사이버보안']]) if (secs.includes(n) && !S.includes(n)) for (const m of S.matchAll(new RegExp(w, 'g'))) put(m.index, new RegExp(`^fish\\.\\w+\\.${re(n)}\\.`), n);
      const sec = ents.filter(e => secs.includes(e.n));
      for (const m of S.matchAll(/(미국|국내)(?=[은는도이]? ?[\d−+-])/g)) { const e = sec.filter(x => x.i < m.index + 14).at(-1); if (e) put(m.index, new RegExp(`^fish\\.${m[0] === '미국' ? 'us' : 'kr'}\\.${re(e.n)}\\.`), `${m[0]} ${e.n}`); }
      return ents;
    };
    for (const [where, text, head] of texts(b)) { const top = head ? entsOf(head) : []; let last = top; for (const S of text.split(/(?<=다)\.\s|(?<=[^\d])\.\s|\n/)) {
      let ents = entsOf(S);
      const own = ents; ents = [...own, ...last.map(e => ({ ...e, i: -1 }))]; if (own.length) last = [...own, ...top];
      for (const m of S.matchAll(TOK)) {
        const raw = m[1], i = m.index, tail = S.slice(i + m[0].length), u = (tail.match(/^\s?(조|억 달러|억|만|%p|%|원|달러|엔|배|개(?! 달))/) || [])[1] || '', d = (raw.split('.')[1] || '').length, x = num(raw), sign = /^[+]/.test(raw) ? 1 : /^[-−]/.test(raw) ? -1 : 0;
        if (!u && !/[,.]/.test(raw) && !sign) { if (!/(수급|차트|핫이슈) $/.test(S.slice(0, i))) continue; }
        if (/^(\s?(개월|일|년|주|분기|월|시|곳|번|명|가지|차|배 이상)|위)/.test(tail) && !u) continue;
        if (/^[^\d가-힣]*\s?(조 원|조|억|%p|%|원|달러|엔|배|개)?\s?(위|아래|넘|이상|이하|안팎|미만|으로 늘면|선)/.test(tail) && raw.replace(/\D|^0+/g, '').replace(/0+$/, '').length <= 2 && !/일선 ?$/.test(S.slice(0, i))) continue;   // 기준
        if (/^%대/.test(tail) || /^\s?(조|%p?|원|달러)?\s?(남|경보)/.test(tail)) continue;
        if (u === '개' && !/개 중|개만|개 모두|경고|명당/.test(S.slice(Math.max(0, i - 8), i + 14))) continue;
        const E = [...ents].sort((a, c) => (a.i > i) - (c.i > i) || Math.abs(a.i - i) - Math.abs(c.i - i));
        const e0 = E[0], row = { where, name: (e0?.n || '').trim(), n: raw + (u ? (tail[0] === ' ' ? ' ' : '') + u : ''), near: S.slice(Math.max(0, i - 24), i + raw.length + 10).trim() }, U = u.trim();
        const done = (v, p, abs) => out.push({ ...row, st: (abs || !sign || !v || Math.sign(v) === sign) && close(x, v, d) ? 'ok' : 'bad', is: v, p });
        const ctx = e0 ? S.slice(Math.max(0, e0.i), i) : '';
        let v = null; const rule = e0 && RULES.find(([w, c, un, get]) => w.test(e0.n) && un === U && c.test(ctx) && (v = get(Z, ctx.match(c), e0, ctx, /외국인|기관/.test(S.slice(0, i)) ? S.slice(0, i) : `${head || ''} ${S.slice(0, i)}`)) != null && isFinite(v));
        if (rule) { done(v, e0.n, rule[4]); continue; }
        const named = e0 && names.includes(e0.n) && !secs.includes(e0.n);   // 종목 이름 뒤의 20주선, 수급은 산업 값이 아니다
        const sb = e0 && !named && /개 중 |20주선|수급 /.test(S.slice(0, i) + (u === '개' ? '개 중 ' : '')) ? E.find(e => secs.some(n => e.n.endsWith(n)) && e.i < i) : null, se = sb && secs.find(n => sb.n.endsWith(n)), sr = se && SEC.find(([c, un, , t]) => un === U && c.test(ctx) && (!t || t.test(tail)));
        if (sr) {   // 나라를 바로 앞에 적었으면 그 나라, 아니면 두 나라 가운데 하나와 같으면 맞음
          const say = S.slice(Math.max(0, sb.i - 4), sb.i + 3), both = /미국/.test(S) && /국내/.test(S), mk = /미국/.test(say) && ctx.length < 32 ? ['us'] : /국내/.test(say) && ctx.length < 32 ? ['kr'] : ['kr', 'us'], L = F.filter(f => mk.some(k => f.p === `fish.${k}.${se}.${sr[2]}`)).sort((a, c) => Math.abs(a.v - x) - Math.abs(c.v - x));
          if (L[0]) { const o = both && F.find(f => new RegExp(`^fish\\.\\w+\\.${re(se)}\\.${sr[2]}$`).test(f.p) && close(x, f.v, d)); done((o || L[0]).v, (o || L[0]).p); continue; }
        }
        const wait = /^(원|달러)$/.test(U) && waiting(where, S.slice(0, i), tail); if (wait === 'ask') { out.push({ ...row, st: 'ask' }); continue; } if (wait) continue;
        // 이름 바로 뒤의 값이거나, 괄호 안에서 "…보다"로 댄 지금 값
        const cmp = /^(원|달러)$/.test(U) && /^\s?(원|달러)보다/.test(tail) && /\([^()]*$/.test(S.slice(0, i));
        if (cmp && /\d{1,2}:\d\d ?$/.test(S.slice(0, i))) { out.push({ ...row, st: 'ask' }); continue; }   // 오늘 10:22 값은 자료(어제 종가)와 때가 다르다
        const st = e0 && U && /^(원|달러)$/.test(U) && (ctx.length < e0.n.length + 4 || cmp || new RegExp(`^${re(e0.n)}(은|는|이|가)? ?(지금 |현재 |\\d+/\\d+ )?$`).test(ctx)) && F.find(f => f.p === `stock.${e0.n}.price`);
        if (st) { done(st.v, st.p); continue; }
        const hard = near.find(([w, uu, p]) => new RegExp(`${w}(은|는|이|가|도|을|를)?( 지금| \\d+/\\d+)? ?$`).test(S.slice(0, i)) && uu === U && F.some(f => p.test(f.p)));
        if (hard && !/^\s?~/.test(tail) && !/000$/.test(raw)) { const L = F.filter(f => hard[2].test(f.p) && Math.abs(f.v / x - 1) < 0.25).sort((a, c) => Math.abs(a.v - x) - Math.abs(c.v - x)); if (L[0] && /일선$/.test(hard[0]) && !close(x, L[0].v, d) && Math.abs(L[0].v / x - 1) < 0.004) { out.push({ ...row, st: 'ask' }); continue; }   // 이동평균은 하루에 0.3%쯤 움직인다. 오늘 선을 직접 센 값은 틀렸다고 하지 않는다
          if (L[0]) { done(L[0].v, L[0].p, 1); continue; } }
        const at = E.filter(e => e.i === e0.i || S.slice(e.i, i).length < 40).slice(0, 2), near2 = at.filter(e => !/[,.] ?\S*$/.test(S.slice(e.i, e0.i)));
        let hit = null; for (const e of near2) { hit = F.find(f => (e.r.test(f.p) || (f.s && e.r.test(f.s))) && eq(f, x, d, sign, u)); if (hit) break; }
        if (hit) { out.push({ ...row, st: 'ok', p: hit.p }); continue; }
        out.push({ ...row, st: 'ask' });
      }
    } }
    return out;
  }
  const api = { scan, facts, texts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NumCore = api;
})(typeof window !== 'undefined' ? window : this);
