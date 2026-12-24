// ★ 투자의견 탭 계산 (2026-12-06 매일 한 번 구조, 시안 2판 docs/구성안/2026-12-06_투자의견_매일한번_시안.html,
//   계획 docs/구성안/2026-12-06_매일한번_재구성_계획.md). 판단 글은 의견(market_opinions)이 쓰고, 여기서는 고르기와 묶기만 한다.
// 의견 body(투자의견 지시문 v2): say(네 문장 안팎, 줄바꿈 \n, 마지막 문장이 할 일. v1의 action은 옛 의견만), conds[{tone,label,if}], check[{k,v,miss}],
//   grades{1~6:{v,tone,why,chg}}, issues[{tag,tone,head,body,src,nos}], sched[{d,when,t,w}], picks[{kind,name,tone,reason,cond,sources}], back{days,from}
//   주간(kind weekly, 일요일): title, flow(이번 주 판단까지 한 본문), review[{tone,label,t}].
// 옛 의견(오늘의견 v6, 주간의견 v7)도 보이게 한다: headline, changes, view.scenarios, review{hit,miss}로 대신 채운다.
(function (root) {
  const STANCES = ['비중 확대', '분할 매수', '비중 유지', '관망', '경계', '비중 축소'];
  const norm = s => String(s || '').replace(/\s/g, '');
  const stanceIdx = s => STANCES.findIndex(x => norm(x) === norm(s));
  const TABS = { 1: ['물가금리정책', 'price'], 2: ['경기와 밸류', 'cycle'], 3: ['수급과 차트', 'flow'], 4: ['종목과 섹터', 'stock'], 5: ['채널과 인물', 'ch'], 6: ['경제 일정', 'cal'] };
  const SIDES = [['up', '우호'], ['mid', '엇갈림'], ['dn', '부담']];
  const TONE = t => (['up', 'mid', 'dn'].includes(t) ? t : 'mid');
  const DAY = 86400e3;
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
  const arr = x => (Array.isArray(x) ? x : []);
  const strs = x => (Array.isArray(x) ? x : x ? [x] : []).map(s => (typeof s === 'string' ? s : s?.t || s?.text || '')).filter(s => s && s.trim());
  const byNew = (a, b) => b.for_date.localeCompare(a.for_date) || String(b.written_at || '').localeCompare(String(a.written_at || ''));
  const hasGrades = r => !!r?.body?.grades && Object.keys(TABS).some(no => r.body.grades[no]?.v);

  // ── 의견 고르기 ──
  // day: 오늘 의견(없으면 가장 최근 것, current false). graded: 탭별 판정이 있는 가장 최근 의견(매일 의견이 우선, 없으면 옛 주간의견)
  // prevGraded: graded 바로 앞의 같은 종류 판정(어제와 비교). weekly, prevWeekly: 가장 최근 주간과 그 앞(월간은 12/18 사용자가 없앰)
  function pick(rows, today) {
    const all = arr(rows).filter(r => r && r.for_date && r.for_date <= today).sort(byNew);
    const of = k => all.filter(r => r.kind === k);
    const daily = of('daily'), graded = all.find(hasGrades) || null;
    const prevGraded = graded ? all.find(r => r !== graded && r.kind === graded.kind && r.for_date < graded.for_date && hasGrades(r)) || null : null;
    return { day: daily[0] ? { row: daily[0], current: daily[0].for_date === today } : null, prevDay: daily[1] || null,
      graded, prevGraded, weekly: of('weekly')[0] || null, prevWeekly: of('weekly')[1] || null };
  }

  // ── 1층 오늘 의견 ──
  // 한 줄 의견: 의견이 넣은 줄바꿈으로 나눈다(없으면 한 덩어리). 새 형식 전 의견은 headline.
  // 할 일은 따로 칸을 두지 않고 의견의 마지막 문장으로 둔다(지시문 v2). 옛 의견의 action은 본문 끝에 붙인다
  const sayParts = (row) => {
    const s = String(row?.body?.say || row?.headline || '').split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, 4);
    const act = String(row?.body?.action || '').trim();
    if (act && !s.some(x => x.includes(act.slice(0, 20)))) s.push(act);
    return s;
  };
  // 판단이 바뀌는 조건: conds, 없으면 시나리오의 강세와 약세(if → do)
  function ifs(scenarios) {
    const sc = arr(scenarios).filter(x => x && x.if && x.do);
    const up = sc.find(x => /강세|낙관|상승/.test(x.name || '')), dn = sc.find(x => /약세|비관|하락/.test(x.name || ''));
    const rest = sc.filter(x => !/기본/.test(x.name || '') && x !== up && x !== dn);
    const a = up || rest.shift(), b = dn || rest.shift();
    return [a && { tone: 'up', cond: a.if, act: a.do }, b && { tone: 'dn', cond: b.if, act: b.do }].filter(Boolean);
  }
  function conds(body, fallbackScenarios) {
    // items(조건마다 ✓/○와 지금 값)가 있으면 같이 넘긴다(12/22 조건 카드)
    const c = arr(body?.conds).filter(x => x && x.if && x.label).slice(0, 3).map(x => ({ tone: TONE(x.tone), label: x.label, t: x.if,
      items: arr(x.items).filter(i => i && i.t).map(i => ({ t: i.t, now: i.now || '', ok: i.ok === true })) }));
    if (c.length) return { src: 'day', items: c };
    const f = ifs(fallbackScenarios).map(x => ({ tone: x.tone, label: x.act, t: x.cond, items: [] }));
    return f.length ? { src: 'weekly', items: f } : null;
  }

  // ── 맨 위 한 칸(12/18 사용자: 바쁜 날 이것만 봐도 시장이 파악되게, 6개 탭을 통합) ──
  // body.top: line 한 줄 결론, next 다음 고비, press 누르는 것, hold 받치는 것 [{no 탭, t, n 숫자}], todo 오늘 할 일. 없으면(옛 의견) null
  //  lead 돈이 가는 곳(12/21, 지시문 v16): 지수 판정과 따로 낸 테마 판정 [{name, mk KR|US, v 주도|주도 시작|꺾임|소외, n 숫자 근거, do 할 일}] 화면은 넷까지(12/24 사용자). 소외는 자리가 남을 때만 뒤에 채운다
  const LEAD = { '주도': 'up', '주도 시작': 'up', '꺾임': 'dn', '소외': 'n' };
  function top(body) {
    const x = body?.top;
    if (!x || !x.line) return null;
    const side = a => arr(a).filter(i => i && i.t).slice(0, 3).map(i => ({ no: TABS[i.no] ? String(i.no) : '', t: i.t, n: i.n || '' }));
    const all = arr(x.lead).filter(i => i && i.name && LEAD[i.v]);
    const lead = [...all.filter(i => i.v !== '소외'), ...all.filter(i => i.v === '소외')].slice(0, 4)
      .map(i => ({ name: i.name, mk: i.mk === 'US' ? 'US' : 'KR', v: i.v, tone: LEAD[i.v], n: i.n || '', do: i.do || '' }));
    return { line: x.line, next: x.next || '', press: side(x.press), hold: side(x.hold), todo: strs(x.todo).slice(0, 3), lead };
  }
  // 판정을 되돌리는 조건: conds 중 items [{t 조건, now 지금, ok}]가 있는 첫 줄. 같은 판정 안에서 조건 글이 어제와 달라졌으면 changed(기준이 조용히 밀리지 않게)
  const gateOf = body => arr(body?.conds).find(c => c && c.label && arr(c.items).some(i => i && i.t)) || null;
  function gates(row, prev) {
    const c = gateOf(row?.body);
    if (!c) return null;
    const items = c.items.filter(i => i && i.t).map(i => ({ t: i.t, now: i.now || '', ok: i.ok === true }));
    const p = prev && norm(prev.stance) === norm(row.stance) ? gateOf(prev.body) : null;
    const key = x => arr(x.items).filter(i => i && i.t).map(i => norm(i.t)).sort().join('|');
    return { label: c.label, items, done: items.filter(i => i.ok).length, changed: !!p && key(p) !== key(c), chg: c.chg || '' };
  }
  // 같은 판정이 며칠째인가(매일 의견 기준, 날짜로 센다)
  function stanceDays(rows, row) {
    if (!row?.stance) return 0;
    let first = row.for_date;
    for (const r of arr(rows).filter(r => r && r.kind === 'daily' && r.for_date <= row.for_date).sort(byNew)) {
      if (norm(r.stance) !== norm(row.stance)) break;
      first = r.for_date;
    }
    return daysBetween(first, row.for_date) + 1;
  }

  // ── 6개 탭 종합 ──
  // 카드 6장: 판정(v, tone), 한 줄(why), 어제와 비교. 판정이 바뀐 카드가 앞
  function cards(graded, prev) {
    const g = graded?.body?.grades || {}, p = prev?.body?.grades || {};
    const out = Object.keys(TABS).map(no => {
      const x = g[no] || {}, before = p[no]?.v || '';
      const changed = !!(x.v && before && norm(before) !== norm(x.v));
      return { no, name: TABS[no][0], page: TABS[no][1], v: x.v || '', tone: TONE(x.tone), why: x.why || '',
        chg: x.chg || (changed ? `전에는 ${before}` : ''), changed: changed || !!x.chg, same: !!(x.v && before && !changed && !x.chg) };
    });
    return [...out.filter(c => c.changed), ...out.filter(c => !c.changed)];
  }
  // 우호, 엇갈림, 부담 세 칸(판정이 있는 카드만 센다)
  const overview = cs => SIDES.map(([t, label]) => ({ tone: t, label, items: cs.filter(c => c.v && c.tone === t) }));

  // ── 탭별 그림 재료 (각 탭 계산 결과에서 고른다. 없으면 null) ──
  // 1 물가금리정책: 사슬 여섯 고리(price-core top의 chain)
  //  카드 6장은 같은 모양의 줄(k 항목, v 색 판정, note 옅은 보조 숫자)로 그린다(12/6 사용자: 물가와 금리 칸처럼)
  // 1 물가금리정책: 금리 성적표 줄마다 이름, 지금 값, 1년 흐름 미니 차트, 위치(12/16 사용자: 기준금리, 연준 예고, 2년물, 10년물, 금리차, CPI, PCE, DXY, 엔, 하이일드.
  //  실질정책금리와 한국은행은 1번 탭 성적표에만)
  const figPrice = chain => {
    const rows = arr(chain).filter(n => n.key !== 'real' && n.key !== 'bok');
    const at = k => String(rows.find(n => n.key === k)?.asOf || '').replace(/^%p, /, '');
    return rows.length ? { asOf: [at('y10') && `금리 ${at('y10')}`, at('dxy') && `달러 ${at('dxy')}`, at('pce') && `물가 ${at('pce')}`].filter(Boolean).join(', '), rows: rows.map(n => ({ k: n.name, v: n.big, note: n.sub || '', tone: TONE(n.tone), spark: arr(n.spark), ref: n.ref ?? null })) } : null;
  };
  // 2 경기와 밸류(12/24 사용자: 탭과 같은 내용, 한눈에): 앤트로픽 ARR(2번 탭 AI 트래커와 같은 값. 12/24 사용자: 급락 경고 대신 AI 산업이 계속 크는지), 방향 셋의 흐름 선, 코스피 자리 그림은 탭의 kospiLine 그대로. C = CycleCore.build 결과
  const mdOf = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const monOf = d => (d ? `${+d.slice(5, 7)}월` : '');
  const comma = n => Math.round(n).toLocaleString('en-US');
  // 빨라지나: 최근 4주 증가율을 그 앞 4주와 견준다(1%p 안이면 비슷). ai = AiTracker.build 결과
  function figArr(ai) {
    const L = arr(arr(ai?.cards).find(c => c.key === 'revenue')?.labs).find(l => l.name === 'Anthropic'), s = arr(L?.series);
    if (s.length < 9 || L.chg == null) return null;
    const at = n => { const t = Date.parse(s.at(-1)[0]) - n * 864e5; return s.filter(p => Date.parse(p[0]) <= t).at(-1)?.[1]; };
    const a = at(28), b = at(56), prev = a && b ? (a / b - 1) * 100 : null, y = at(364);
    const [word, tone] = L.chg < -3 ? ['줄어드는 중', 'dn'] : L.chg <= 3 ? ['멈춤', 'mid'] : prev == null || Math.abs(L.chg - prev) <= 1 ? ['계속 느는 중', 'up'] : L.chg > prev ? ['점점 빨리 느는 중', 'up'] : ['늘지만 느려지는 중', 'mid'];
    return { big: L.big, word, tone, chg: L.chg, prev, asOf: mdOf(L.asOf), was: y ? { v: `$${Math.round(y)}B`, x: s.at(-1)[1] / y } : null, vals: s.slice(-53).map(p => p[1]) };
  }
  function figCycle(C, ai) {
    const D = C?.direction || {}, ph = C?.phase, L = D.krLead, X = D.exports, U = D.usLead;
    const row = (x, k, note, spark, ref) => x && { k, v: x.chip, tone: TONE(x.tone), note, spark: [arr(x.series).slice(-spark).map(p => p[1])], ref };
    const rows = [row(L, '한국 선행지수', L && `${monOf(L.asOf)} ${L.value.toFixed(1)}`, 24, 100), row(X, '일평균 수출', X && `${monOf(X.asOf)} ${X.yoy3m > 0 ? '+' : '−'}${Math.abs(Math.round(X.yoy3m))}%`, 24, null),
      row(U, '미국 선행지수', U && `${monOf(U.asOf)} ${U.value.toFixed(1)}`, 24, 100)].filter(Boolean);
    const ar = figArr(ai);
    if (!rows.length && !C?.yard && !ar) return null;
    const us = !ph ? '' : ph.recAlarms >= 2 ? '미국은 침체 경고' : ph.recAlarms ? '미국은 침체 신호 하나' : '미국은 침체 신호 없음';
    const kr = L ? `한국 경기는 ${{ 오름: '빨라지는 중', 꺾임: '느려지는 중' }[L.chip] || '제자리'}` : '';
    return { line: [us, kr].filter(Boolean).join(', '), rows, asOf: [C?.yard && `코스피 ${mdOf(C.yard.asOf)}`, ar && `ARR ${ar.asOf}`].filter(Boolean).join(', '), yard: C?.yard || null, price: C?.price?.text || '', arr: ar };
  }
  // 3 수급과 차트(12/24 사용자: 탭과 같은 말, 차트로): 코스피 선과 수급 네 줄의 막대를 같은 20거래일에 맞춰 세운다.
  //  말, 부호, 5일 합은 모두 flow-core digest(3번 탭 바둑판과 같은 것). bars = kospi_chart.json day [[날짜, 시, 고, 저, 종]]
  function figFlow(dig, ch, bars) {
    if (!dig?.rows?.length) return null;
    const m = new Map(arr(bars).map(b => [b[0], b[4]])), px = dig.days.map(d => m.get(d) ?? null), now = px.filter(v => v != null).at(-1);
    const kospi = now != null && ch?.trend?.name ? { vals: px, word: ch.trend.name, tone: ch.trend.tone || 'mid', now: comma(now), gap: ch.trend.gap20Pct != null ? `20일선 ${ch.trend.gap20Pct > 0 ? '+' : '−'}${Math.abs(ch.trend.gap20Pct).toFixed(1)}%` : '' } : null;
    const lateRows = dig.rows.filter(r => r.asOf < dig.days.at(-1));
    return { line: dig.line, asOf: lateRows.map(r => `${r.name}는 ${mdOf(r.asOf)}까지 나옴`).join(', '), span: `${mdOf(dig.days[0])}~${mdOf(dig.days.at(-1))}`, kospi, rows: dig.rows.map(r => ({ k: r.name, v: r.word, tone: r.tone, txt: r.txt, up: r.s5 > 0, asOf: mdOf(r.asOf), vals: r.vals })) };
  }
  // 4 종목과 섹터: 관심섹터를 방향별로(stock-core sectors, 주간 기록 sector_weekly)
  const SEC_TONE = { gup: 'up', gdn: 'dn', gmid: 'mid', gau: 'info', gn: 'n' };
  // 방향별 섹터에 특이점이 생긴 종목을 2개까지 붙인다(FishCore.odd). 종목이 없으면 그 섹터 판단의 까닭 한 줄. secs = StockCore.build의 sectors
  function figSector(secs, weekOf, oddOf, chgOf) {
    const groups = [];
    for (const s of arr(secs)) {
      let g = groups.find(x => x.word === s.word);
      if (!g) groups.push(g = { word: s.word, tone: SEC_TONE[s.cls] || 'n', names: [], ones: [] });
      g.names.push(s.name);
      if (s.one && s.dir !== '그대로') g.ones.push(s.one);
    }
    for (const g of groups) {
      g.picks = arr(oddOf?.(g.names)).map(p => ({ n: p.n, chg: `${p.chg > 0 ? '+' : p.chg < 0 ? '−' : ''}${Math.abs(p.chg).toFixed(1)}%`, up: p.chg > 0, vr: p.vr ? `거래량 ${p.vr}배` : '', why: p.why, news: p.news }));
      g.one = g.picks.length ? '' : g.ones[0] || '';
      delete g.ones;
    }
    return groups.length ? { groups, weekOf: weekOf || '', chgOf: chgOf || '' } : null;
  }
  const kdayOf = t => new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10);
  // 5 채널과 인물: 효친클럽 텔레그램 특징주(아침 6시 반쯤 올라와 당일 것을 볼 수 있음, 12/24 사용자). 다른 글과 방송은 넣지 않는다
  //  내용은 글의 댓글창에 있어 "M/D 특징주 댓글" 줄을 쓴다. 가장 최근 하루 치를 합쳐 max줄까지, "그래서" 줄은 늘 마지막에 남긴다
  //  글은 올라왔는데 내용이 없는 더 최근 날은 miss로 알린다. 4일 안에 아무것도 없으면 { none: true }
  function figStocks(videos, today, max = 8) {
    const from = addDays(today, -4), day = x => kdayOf(x.uploaded_at);
    const mine = arr(videos).filter(x => x.channel === '효친클럽' && x.kind === 'post' && /특징주/.test(x.title || '') && x.uploaded_at && day(x) >= from && day(x) <= today)
      .sort((a, b) => a.uploaded_at.localeCompare(b.uploaded_at));
    const isBody = x => String(x.video_id || '').startsWith('tgc:') && !!String(x.summary || '').trim();
    const d = mine.filter(isBody).map(day).at(-1) || '', last = mine.map(day).at(-1) || '';
    if (!last) return { none: true };
    const all = mine.filter(x => isBody(x) && day(x) === d).flatMap(x => x.summary.split(/\n+/)).map(l => l.trim().replace(/^[-•]\s*/, '')).filter(Boolean).map(l => {
      const m = l.match(/^\[([^\]]{1,24})\]\s*([\s\S]+)$/) || l.match(/^([^:：]{1,24})[:：]\s+([\s\S]+)$/);
      return m ? { k: m[1].trim(), v: m[2].trim() } : { k: '', v: l };
    });
    const so = all.filter(r => r.k === '그래서').at(-1), rest = all.filter(r => r.k !== '그래서');
    const lines = [...rest.slice(0, max - (so ? 1 : 0)), ...(so ? [so] : [])];
    return { day: d ? `${mdOf(d)} (${'일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()]})` : '', lines, more: all.length - lines.length, ...(last > d ? { miss: `${mdOf(last)} 글은 못 읽음` } : {}) };
  }

  // ── 특이점, 일정 ── (주목할 섹터와 종목 picks는 12/18 사용자가 이 탭에서 뺌. 저장은 계속하고 '지난 의견'에서 보인다)
  // 달라진 점 한 줄(옛 형식): "3 수급: …"나 "반응 엇갈림: …"의 머리말, 첫 문장, 나머지
  function splitChange(s) {
    s = String(s || '').trim();
    const m = s.match(/^([^:：.]{1,24})[:：]\s*([\s\S]+)$/);
    const label = m ? m[1].trim() : '', rest = m ? m[2] : s;
    const cut = rest.search(/[.。](\s|$)/);
    const first = cut >= 0 ? rest.slice(0, cut + 1) : rest, more = cut >= 0 ? rest.slice(cut + 1).trim() : '';
    const nos = (label.match(/[1-6](?=\s*[가-힣])/g) || []);
    return { label, first, more, tone: /엇갈림/.test(label) ? 'mid' : 'info', nos };
  }
  // 여덟까지(12/24 사용자: 한 줄 전체에 2단으로)
  function issues(body) {
    const a = arr(body?.issues).filter(x => x && x.head).slice(0, 8).map(x => ({ tag: x.tag || '', tone: ['up', 'mid', 'dn', 'info'].includes(x.tone) ? x.tone : 'mid', head: x.head, so: x.so || '', body: x.body || '', src: x.src || '', nos: x.nos || '' }));
    if (a.length) return a;
    return strs(body?.changes).slice(0, 4).map(s => { const x = splitChange(s); return { tag: x.label || '달라진 점', tone: x.tone, head: x.first, body: x.more, src: '', nos: x.nos.join(', ') }; });
  }
  // 다가오는 일정: 의견의 sched(왜 중요한지 포함), 없으면 6번 탭 세 칸 기록, 그것도 없으면 일정 이름만. 오늘부터 14일 안
  // 의견의 sched는 30일 안 정책 확인 날(예: 국민연금 외환스와프 12/31 만료)도 넣으니 30일까지 둔다(투자의견 v8, 12/10)
  // 예상치와 판단 기준: exp 시장 예상, good 이렇게 나오면 좋음, bad 이렇게 나오면 주의(의견과 6번 탭 세 칸이 씀, 12/6 추가)
  const plan = x => Object.fromEntries(['exp', 'good', 'bad'].filter(k => x && typeof x[k] === 'string' && x[k].trim()).map(k => [k, x[k].trim()]));
  function sched(body, cells, events, today, isBig) {
    const end = addDays(today, 14);
    const own = arr(body?.sched).filter(x => x && x.d && x.t && x.d >= today && x.d <= addDays(today, 30))
      .map(x => ({ d: x.d, when: x.when || '', t: x.t, w: x.w || '', ...plan(x), big: isBig ? isBig(x.t) : false })).sort((a, b) => a.d.localeCompare(b.d));
    // 의견이 빠뜨린 큰 일정(6번 탭 달력의 금색, 3주 안)을 잇는다. 같은 날 같은 낱말이 든 것은 이미 있는 것(12/24: 1/8 고용보고서가 빠져 있었다)
    if (own.length) {
      const words = t => String(t).split(/[^0-9A-Za-z가-힣]+/).filter(w => w.length >= 2), has = e => own.some(o => o.d === e.d && words(o.t).some(w => words(e.t).includes(w)));
      const add = arr(events).filter(e => isBig?.(e.t) && e.d >= today && e.d <= addDays(today, 21) && !has(e)).map(e => ({ d: e.d, when: '', t: e.t, w: '', big: true }));
      return { src: 'day', items: [...own, ...add].sort((a, b) => a.d.localeCompare(b.d)).slice(0, 10) };
    }
    const fromCal = arr(cells).flatMap(c => c.items || []).filter(x => x.end && x.end >= today && x.end <= end)
      .map(x => ({ d: x.end, when: '', t: x.t, w: x.w || '', ...plan(x), big: isBig ? isBig(x.t) : false })).sort((a, b) => a.d.localeCompare(b.d));
    if (fromCal.length) return { src: 'cal', items: fromCal.slice(0, 7) };
    const ev = arr(events).filter(e => (e.end || e.d) >= today && e.d <= end).sort((a, b) => a.d.localeCompare(b.d))
      .map(e => ({ d: e.d, when: '', t: e.t, w: '', big: isBig ? isBig(e.t) : false }));
    return { src: 'events', items: ev.slice(0, 7) };
  }
  // ── 주간 인사이트 ──
  // 새 형식(title, flow, review[], next[])이 없으면 옛 주간의견(headline, view.flow, review{hit,miss}, view.phase, 시나리오)으로
  function insight(row) {
    if (!row) return null;
    const b = row.body || {}, v = b.view || {};
    const review = arr(b.review).length ? arr(b.review).filter(x => x && x.t).map(x => ({ tone: TONE(x.tone), label: x.label || '', t: x.t, s: x.s || '' }))
      : [b.review?.hit && { tone: 'up', label: '맞음', t: b.review.hit }, b.review?.miss && { tone: 'dn', label: '놓침', t: b.review.miss }].filter(Boolean);
    const next = arr(b.next).length ? arr(b.next).filter(x => x && x.t).map(x => ({ tone: TONE(x.tone), label: x.label || '', t: x.t }))
      : [v.phase && { tone: 'mid', label: '국면', t: v.phase }, ...ifs(v.scenarios).map(x => ({ tone: x.tone, label: x.tone === 'up' ? '강세면' : '약세면', t: `${x.cond} → ${x.act}` }))].filter(Boolean);
    return { row, title: b.title || row.headline || '', text: b.flow || v.flow || '', review, next, top: weekTop(b) };
  }
  // 주간 한눈에(12/18 사용자: 맨 위 칸처럼 딱 보면 파악되게). body.top: line, next 이번 주 고비, happened 지난주 일 [{tone, t, n}], moved 옮겨 간 것 [{k, from, to}], todo 이번 주 할 일, up과 dn 판단이 바뀌는 조건
  function weekTop(b) {
    const x = b?.top;
    if (!x || !x.line) return null;
    return { line: x.line, next: x.next || '', happened: arr(x.happened).filter(i => i && i.t).slice(0, 3).map(i => ({ tone: TONE(i.tone), t: i.t, n: i.n || '' })),
      moved: arr(x.moved).filter(i => i && i.k && i.from && i.to).slice(0, 3).map(i => ({ k: i.k, from: i.from, to: i.to })), todo: strs(x.todo).slice(0, 3), up: x.up || '', dn: x.dn || '' };
  }
  // 코스피 선: endDate까지 최근 n거래일, 마지막 k거래일(그 주)은 띠로
  function kospiSpan(dates, values, endDate, n = 15, k = 5) {
    if (!dates?.length) return null;
    let e = -1;
    for (let i = dates.length - 1; i >= 0; i--) if (dates[i] <= endDate && values[i] != null) { e = i; break; }
    if (e < 1) return null;
    const s = Math.max(0, e - n + 1), pts = [];
    for (let i = s; i <= e; i++) if (values[i] != null) pts.push([dates[i], values[i]]);
    return { pts, band: Math.max(0, pts.length - k) };
  }

  const api = { STANCES, TABS, stanceIdx, pick, sayParts, ifs, conds, top, gates, stanceDays, cards, overview, figPrice, figCycle, figFlow, figSector, figStocks, plan,
    splitChange, issues, sched, insight, kospiSpan, addDays, daysBetween };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OpCore = api;
})(this);
