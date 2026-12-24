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
  //  lead 돈이 가는 곳(12/21, 지시문 v16): 지수 판정과 따로 낸 테마 판정 [{name, mk KR|US, v 주도|주도 시작|꺾임|소외, n 숫자 근거, do 할 일}] 화면은 여섯까지(12/22 사용자: 개수는 바뀔 수 있게)
  const LEAD = { '주도': 'up', '주도 시작': 'up', '꺾임': 'dn', '소외': 'n' };
  function top(body) {
    const x = body?.top;
    if (!x || !x.line) return null;
    const side = a => arr(a).filter(i => i && i.t).slice(0, 3).map(i => ({ no: TABS[i.no] ? String(i.no) : '', t: i.t, n: i.n || '' }));
    const lead = arr(x.lead).filter(i => i && i.name && LEAD[i.v]).slice(0, 6)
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
    return rows.length ? rows.map(n => ({ k: n.name, v: n.big, note: n.sub || '', tone: TONE(n.tone), spark: arr(n.spark), ref: n.ref ?? null })) : null;
  };
  // 2 경기와 밸류: 방향 넷(몇 월 값인지, 다음 발표일은 캘린더에서) + 잣대마다 잰 적정 코스피(cycle-core yardsticks)
  //  gapPct는 '지금 코스피가 그 잣대의 적정값보다 몇 % 위(+)나 아래(−)인가'. 지표가 늘었다는 뜻이 아니다(12/6 사용자 지적)
  const mdOf = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const monOf = d => (d ? `${+d.slice(5, 7)}월` : '');
  const comma = n => Math.round(n).toLocaleString('en-US');
  const REL = { krLead: /산업활동동향/, exports: /수출입동향/, usLead: /OECD/ };
  function figCycle(yard, dir, events, today) {
    const next = re => { const e = arr(events).filter(x => re.test(x.t || '') && x.d >= (today || '')).sort((a, b) => a.d.localeCompare(b.d))[0]; return e ? `다음 ${mdOf(e.d)}` : ''; };
    const note = (key, x) => [`${monOf(x.asOf)}치`, REL[key] ? next(REL[key]) : ''].filter(Boolean).join(', ');
    const rows = [['krLead', '한국 선행지수'], ['exports', '일평균 수출'], ['usLead', '미국 선행지수']]
      .filter(([key]) => dir?.[key]).map(([key, k]) => ({ k, v: dir[key].chip, note: note(key, dir[key]), tone: TONE(dir[key].tone) }));
    const SHORT = { GDP: 'GDP', M2: 'M2', PBR: 'PBR', PER: 'PER', EXP: '수출' };
    const yards = arr(yard?.rows).filter(r => r.gapPct != null && r.fair).map(r => {
      const p = Math.round(r.gapPct);
      return { k: SHORT[r.key] || r.name, fair: comma(r.fair), gap: p === 0 ? '적정' : `${Math.abs(p)}% ${p > 0 ? '비쌈' : '쌈'}`, tone: Math.abs(r.gapPct) < 3 ? 'mid' : r.gapPct > 0 ? 'dn' : 'up' };
    });
    if (!yards.length && !rows.length) return null;
    return { rows, yards, kospi: yard?.kospi ? comma(yard.kospi) : '', asOf: yard?.asOf ? mdOf(yard.asOf) : '' };
  }
  // 3 수급과 차트: 외국인, 해외 ETF, 공매도 잔고, 대차 잔고의 이번 주 방향(flow-core rows의 note) + 코스피 차트 추세(chart-core)
  function figFlow(rows, run, ch) {
    const by = Object.fromEntries(arr(rows).map(r => [r.key, r]));
    const jo = v => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}조`;
    const wk = (r, unit) => (r?.week != null ? `이번 주 ${r.week > 0 ? '+' : r.week < 0 ? '−' : ''}${Math.abs(r.week).toFixed(1)}${unit}` : '');
    // 하루짜리면 그 앞 구간을 같이 적는다(예: 하루 순매도 −0.9조, 그 앞 5일 +6.8조)
    const runTxt = !run ? '' : run.n === 1 && run.prev ? `하루 ${jo(run.sum)}, 그 앞 ${run.prev.n}일 ${jo(run.prev.sum)}` : `${run.n}일 연속 ${jo(run.sum)}`;
    const ok = k => by[k] && !by[k].missing && by[k].note;
    const out = [
      ok('FOREIGN') && { k: '외국인 순매수', v: by.FOREIGN.note.short, tone: by.FOREIGN.note.tone || 'mid', note: runTxt || wk(by.FOREIGN, '조') },
      ok('FUND') && { k: '해외 ETF', v: by.FUND.note.short, tone: by.FUND.note.tone || 'mid', note: wk(by.FUND, '억$') },
      ok('BAL') && { k: '공매도 잔고', v: by.BAL.week < 0 ? '줄어듦(숏커버링)' : '늘어남', tone: by.BAL.week < 0 ? 'up' : 'dn', note: wk(by.BAL, '조') },
      ok('LEND') && { k: '대차 잔고', v: by.LEND.week > 0 ? '늘어남' : '줄어듦', tone: by.LEND.week > 0 ? 'dn' : 'up', note: wk(by.LEND, '조') },
      ch?.trend?.name && { k: '차트 추세', v: ch.trend.name, tone: ch.trend.tone || 'mid', note: ch.trend.gap20Pct != null ? `20일선 ${ch.trend.gap20Pct > 0 ? '+' : ''}${ch.trend.gap20Pct.toFixed(1)}%` : '' },
    ].filter(Boolean);
    return out.length ? { rows: out } : null;
  }
  // 4 종목과 섹터: 관심섹터를 방향별로(stock-core sectors, 주간 기록 sector_weekly)
  const SEC_TONE = { gup: 'up', gdn: 'dn', gmid: 'mid', gau: 'info', gn: 'n' };
  function figSector(sectors, weekOf) {
    const groups = [];
    for (const s of arr(sectors)) {
      let g = groups.find(x => x.word === s.word);
      if (!g) groups.push(g = { word: s.word, tone: SEC_TONE[s.cls] || 'n', names: [] });
      g.names.push(s.name);
    }
    return groups.length ? { groups, weekOf: weekOf || '' } : null;
  }
  // 5 채널과 인물: 효친클럽만(12/23 사용자). 최근 2일 글과 영상을 최근 것부터 다섯까지, 시각과 종류, 제목, 요약 첫 줄
  const kdayOf = t => new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10);
  const hmOf = t => { const k = new Date(Date.parse(t) + 9 * 3600e3).toISOString(); return `${+k.slice(5, 7)}/${+k.slice(8, 10)} ${k.slice(11, 16)}`; };
  // 5 채널과 인물: 효친클럽 가장 최근 나잇효(장 마감 뒤 라이브) 요약(12/23 사용자: 제목 목록 말고 전날 나잇효 요약)
  // 요약 줄 "라벨: 내용"을 앞에서 max줄까지. 3일 안에 없으면 null 대신 { none: true }
  function figNight(videos, today, max = 4) {
    const from = addDays(today, -3);
    // 링크 글은 있는데 영상 정리가 없는 가장 최근 날(읽기 실패). 옛 요약이 오늘 것처럼 보이지 않게 적는다(12/24)
    const posts = arr(videos).filter(x => x.channel === '효친클럽' && x.kind === 'post' && /나잇효/.test(x.title || '') && x.uploaded_at).map(x => kdayOf(x.uploaded_at)).filter(d => d >= from && d < today).sort();
    const lateAfter = d => (posts.length && posts.at(-1) > d ? { late: `${mdOf(posts.at(-1))} 나잇효는 아직 못 읽음` } : {});
    const v = arr(videos).filter(x => x.channel === '효친클럽' && x.kind !== 'post' && x.kind !== 'person' && /나잇효/.test(x.title || '') && x.uploaded_at && kdayOf(x.uploaded_at) >= from)
      .sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at))[0];
    if (!v) return { none: true, ...lateAfter('') };
    const d = kdayOf(v.uploaded_at), dow = '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()];
    const all = String(v.summary || '').split(/\n+/).map(s => s.trim().replace(/^[-•]\s*/, '')).filter(Boolean);
    const lines = all.slice(0, max).map(s => {
      const m = s.match(/^([^:：]{1,14})[:：]\s*([\s\S]+)$/);
      return m && m[1] !== '요지' ? { k: m[1].trim(), v: m[2].trim() } : { k: '', v: m ? m[2].trim() : s };
    });
    return { head: `${mdOf(d)} (${dow}) 나잇효`, url: v.url || '', lines, more: Math.max(0, all.length - max), ...lateAfter(d) };
  }
  // 6 경제 일정: 2주 안 큰 일정을 먼저 넷까지 날짜와 이름만(이유와 예상치는 아래 '다가오는 주의할 일정'과 6번 탭, 12/6 사용자)
  function figCal(items, today) {
    const ev = arr(items).filter(e => e && e.d >= today);
    if (!ev.length) return null;
    const pickd = [...ev.filter(e => e.big), ...ev.filter(e => !e.big)].slice(0, 4).sort((a, b) => a.d.localeCompare(b.d));
    return { rows: pickd.map(e => {
      const n = Math.max(0, daysBetween(today, e.d));
      return { k: `${mdOf(e.d)} ${n ? 'D-' + n : '오늘'}`, v: e.t, tone: e.big ? 'gold' : '' };
    }) };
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
  function issues(body) {
    const a = arr(body?.issues).filter(x => x && x.head).slice(0, 4).map(x => ({ tag: x.tag || '', tone: ['up', 'mid', 'dn', 'info'].includes(x.tone) ? x.tone : 'mid', head: x.head, so: x.so || '', body: x.body || '', src: x.src || '', nos: x.nos || '' }));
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
    if (own.length) return { src: 'day', items: own.slice(0, 7) };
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

  const api = { STANCES, TABS, stanceIdx, pick, sayParts, ifs, conds, top, gates, stanceDays, cards, overview, figPrice, figCycle, figFlow, figSector, figNight, figCal, plan,
    splitChange, issues, sched, insight, kospiSpan, addDays, daysBetween };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OpCore = api;
})(this);
