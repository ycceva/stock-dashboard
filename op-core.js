// ★ 투자의견 탭 계산 (2026-12-06 매일 한 번 구조, 시안 2판 docs/구성안/2026-12-06_투자의견_매일한번_시안.html,
//   계획 docs/구성안/2026-12-06_매일한번_재구성_계획.md). 판단 글은 의견(market_opinions)이 쓰고, 여기서는 고르기와 묶기만 한다.
// 의견 body(투자의견 지시문 v1): say(네 문장 안팎, 줄바꿈 \n), action, conds[{tone,label,if}], check[{k,v,miss}],
//   grades{1~6:{v,tone,why,chg}}, issues[{tag,tone,head,body,src,nos}], sched[{d,when,t,w}], picks[{kind,name,tone,reason,cond,sources}], back{days,from}
//   주간(kind weekly, 일요일)과 월간(kind monthly, 1일): title, flow, review[{tone,label,t}], next[{tone,label,t}]
// 옛 의견(오늘의견 v6, 주간의견 v7)도 보이게 한다: headline, changes, view.scenarios, review{hit,miss}로 대신 채운다.
(function (root) {
  const STANCES = ['비중 확대', '분할 매수', '비중 유지', '관망', '경계', '비중 축소'];
  const norm = s => String(s || '').replace(/\s/g, '');
  const stanceIdx = s => STANCES.findIndex(x => norm(x) === norm(s));
  const TABS = { 1: ['물가와 금리', 'price'], 2: ['경기와 밸류', 'cycle'], 3: ['수급과 차트', 'flow'], 4: ['종목과 섹터', 'stock'], 5: ['채널 6곳', 'ch'], 6: ['경제 일정', 'cal'] };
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
  // prevGraded: graded 바로 앞의 같은 종류 판정(어제와 비교). weekly, monthly: 가장 최근 인사이트
  function pick(rows, today) {
    const all = arr(rows).filter(r => r && r.for_date && r.for_date <= today).sort(byNew);
    const of = k => all.filter(r => r.kind === k);
    const daily = of('daily'), graded = all.find(hasGrades) || null;
    const prevGraded = graded ? all.find(r => r !== graded && r.kind === graded.kind && r.for_date < graded.for_date && hasGrades(r)) || null : null;
    return { day: daily[0] ? { row: daily[0], current: daily[0].for_date === today } : null, prevDay: daily[1] || null,
      graded, prevGraded, weekly: of('weekly')[0] || null, monthly: of('monthly')[0] || null };
  }

  // ── 1층 오늘 의견 ──
  // 네 문장 글: 의견이 넣은 줄바꿈으로 나눈다(없으면 한 덩어리). 새 형식 전 의견은 headline
  const sayParts = (row) => String(row?.body?.say || row?.headline || '').split(/\n+/).map(s => s.trim()).filter(Boolean).slice(0, 3);
  // 판단이 바뀌는 조건: conds, 없으면 시나리오의 강세와 약세(if → do)
  function ifs(scenarios) {
    const sc = arr(scenarios).filter(x => x && x.if && x.do);
    const up = sc.find(x => /강세|낙관|상승/.test(x.name || '')), dn = sc.find(x => /약세|비관|하락/.test(x.name || ''));
    const rest = sc.filter(x => !/기본/.test(x.name || '') && x !== up && x !== dn);
    const a = up || rest.shift(), b = dn || rest.shift();
    return [a && { tone: 'up', cond: a.if, act: a.do }, b && { tone: 'dn', cond: b.if, act: b.do }].filter(Boolean);
  }
  function conds(body, fallbackScenarios) {
    const c = arr(body?.conds).filter(x => x && x.if && x.label).slice(0, 3).map(x => ({ tone: TONE(x.tone), label: x.label, t: x.if }));
    if (c.length) return { src: 'day', items: c };
    const f = ifs(fallbackScenarios).map(x => ({ tone: x.tone, label: x.act, t: x.cond }));
    return f.length ? { src: 'weekly', items: f } : null;
  }
  const check = body => {
    const c = arr(body?.check).filter(x => x && x.k).slice(0, 8).map(x => ({ k: x.k, v: x.v || '', miss: !!x.miss }));
    return c.length ? { items: c, note: body.check_note || (c.some(x => x.miss) ? '' : '빠진 자료 없음') } : null;
  };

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
  // 1 물가와 금리: 사슬 여섯 고리(price-core top의 chain)
  const figPrice = chain => (arr(chain).length ? arr(chain).map(n => ({ k: n.name, v: n.sub ? `${n.big}, ${n.sub}` : n.big, tone: TONE(n.tone) })) : null);
  // 2 경기와 밸류: 잣대 다섯 개의 '기준대로면 코스피' 대비 지금 몇 %(cycle-core yardsticks) + 선행지수, 수출 방향
  function figCycle(yard, dir) {
    const bars = arr(yard?.rows).filter(r => r.gapPct != null).map(r => ({ name: r.name, pct: r.gapPct }));
    const rows = [dir?.krLead && { k: '선행지수', v: `${dir.krLead.value.toFixed(1)}, ${dir.krLead.chip}`, tone: TONE(dir.krLead.tone) },
      dir?.exports && { k: '수출', v: `3개월 전년비 ${dir.exports.yoy3m > 0 ? '+' : ''}${dir.exports.yoy3m}%`, tone: TONE(dir.exports.tone) }].filter(Boolean);
    if (!bars.length && !rows.length) return null;
    const max = Math.max(10, ...bars.map(b => Math.abs(b.pct)));
    return { bars, max, rows, chip: yard?.chip || '' };
  }
  // 3 수급과 차트: 외국인 최근 20거래일(flow-core detail grid의 FOREIGN 줄, 조) + 며칠째 + 코스피 추세, 위치, 온도(chart-core)
  function figFlow(grid, run, ch) {
    const row = arr(grid?.rows).find(r => r.key === 'FOREIGN');
    const bars = row ? grid.days.map((d, i) => ({ d, v: typeof row.cells[i] === 'number' ? row.cells[i] : null })) : [];
    const vals = bars.map(b => Math.abs(b.v || 0));
    const trio = ch ? [{ k: '추세', v: ch.trend?.name || '', tone: ch.trend?.tone || 'mid' },
      { k: '20일선', v: ch.trend?.gap20Pct != null ? `${ch.trend.gap20Pct > 0 ? '+' : ''}${ch.trend.gap20Pct.toFixed(1)}%` : '' },
      { k: '온도', v: ch.temp?.label || '' }].filter(x => x.v) : [];
    if (!bars.length && !trio.length) return null;
    const jo = v => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}조`;
    // 하루짜리면 그 앞 구간을 같이 적는다(예: 하루 순매도 −0.9조, 그 앞 5일 +6.8조)
    const runTxt = !run ? '' : run.n === 1 && run.prev ? `하루 순${run.pos ? '매수' : '매도'} ${jo(run.sum)}, 그 앞 ${run.prev.n}일 ${jo(run.prev.sum)}`
      : `${run.n}일 연속 순${run.pos ? '매수' : '매도'} ${jo(run.sum)}`;
    return { bars, max: Math.max(0.5, ...vals), run: runTxt, trio };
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
  // 5 채널 6곳: 최근 n일 하루 태도(ch-core toneDays)
  function figChannel(G, channels, short, side, n = 3) {
    if (!G?.days?.length) return null;
    const days = G.days.slice(-n);
    const rows = arr(channels).map(c => ({ c: short?.[c] || c, cells: days.map(d => { const t = G.grid[c]?.[d]?.tone; return t ? { t, tone: side?.[t] || 'mid' } : null; }) }));
    return { days, rows };
  }
  // 6 경제 일정: 가장 가까운 큰 일정의 D-n과 14일 안 일정 네 개(오늘부터, 큰 일정 우선 표시)
  function figCal(events, today, isBig) {
    const ev = arr(events).filter(e => (e.end || e.d) >= today).sort((a, b) => a.d.localeCompare(b.d));
    if (!ev.length) return null;
    const big = ev.find(e => isBig && isBig(e.t)) || ev[0];
    const day = big.end || big.d;
    return { dday: Math.max(0, daysBetween(today, day)), big: { d: day, t: big.t },
      list: ev.filter(e => e !== big).slice(0, 4).map(e => ({ d: e.d, t: e.t, big: !!(isBig && isBig(e.t)) })) };
  }

  // ── 특이점, 일정, 주목 ──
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
    const a = arr(body?.issues).filter(x => x && x.head).slice(0, 4).map(x => ({ tag: x.tag || '', tone: ['up', 'mid', 'dn', 'info'].includes(x.tone) ? x.tone : 'mid', head: x.head, body: x.body || '', src: x.src || '', nos: x.nos || '' }));
    if (a.length) return a;
    return strs(body?.changes).slice(0, 4).map(s => { const x = splitChange(s); return { tag: x.label || '달라진 점', tone: x.tone, head: x.first, body: x.more, src: '', nos: x.nos.join(', ') }; });
  }
  // 다가오는 일정: 의견의 sched(왜 중요한지 포함), 없으면 6번 탭 세 칸 기록, 그것도 없으면 일정 이름만. 오늘부터 14일 안
  function sched(body, cells, events, today, isBig) {
    const end = addDays(today, 14);
    const own = arr(body?.sched).filter(x => x && x.d && x.t && x.d >= today && x.d <= end)
      .map(x => ({ d: x.d, when: x.when || '', t: x.t, w: x.w || '', big: isBig ? isBig(x.t) : false })).sort((a, b) => a.d.localeCompare(b.d));
    if (own.length) return { src: 'day', items: own.slice(0, 7) };
    const fromCal = arr(cells).flatMap(c => c.items || []).filter(x => x.end && x.end >= today && x.end <= end)
      .map(x => ({ d: x.end, when: '', t: x.t, w: x.w || '', big: isBig ? isBig(x.t) : false })).sort((a, b) => a.d.localeCompare(b.d));
    if (fromCal.length) return { src: 'cal', items: fromCal.slice(0, 7) };
    const ev = arr(events).filter(e => (e.end || e.d) >= today && e.d <= end).sort((a, b) => a.d.localeCompare(b.d))
      .map(e => ({ d: e.d, when: '', t: e.t, w: '', big: isBig ? isBig(e.t) : false }));
    return { src: 'events', items: ev.slice(0, 7) };
  }
  const picks = body => arr(body?.picks).filter(p => p && p.name).slice(0, 3).map(p => ({ kind: p.kind || '', name: p.name,
    tone: ['up', 'mid', 'dn'].includes(p.tone) ? p.tone : 'up', reason: p.reason || '', cond: p.cond || '', sources: strs(p.sources) }));

  // ── 주간, 월간 인사이트 ──
  // 새 형식(title, flow, review[], next[])이 없으면 옛 주간의견(headline, view.flow, review{hit,miss}, view.phase, 시나리오)으로
  function insight(row) {
    if (!row) return null;
    const b = row.body || {}, v = b.view || {};
    const review = arr(b.review).length ? arr(b.review).filter(x => x && x.t).map(x => ({ tone: TONE(x.tone), label: x.label || '', t: x.t }))
      : [b.review?.hit && { tone: 'up', label: '맞음', t: b.review.hit }, b.review?.miss && { tone: 'dn', label: '놓침', t: b.review.miss }].filter(Boolean);
    const next = arr(b.next).length ? arr(b.next).filter(x => x && x.t).map(x => ({ tone: TONE(x.tone), label: x.label || '', t: x.t }))
      : [v.phase && { tone: 'mid', label: '국면', t: v.phase }, ...ifs(v.scenarios).map(x => ({ tone: x.tone, label: x.tone === 'up' ? '강세면' : '약세면', t: `${x.cond} → ${x.act}` }))].filter(Boolean);
    return { row, title: b.title || row.headline || '', text: b.flow || v.flow || '', review, next };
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

  const api = { STANCES, TABS, stanceIdx, pick, sayParts, ifs, conds, check, cards, overview, figPrice, figCycle, figFlow, figSector, figChannel, figCal,
    splitChange, issues, sched, picks, insight, kospiSpan, addDays, daysBetween };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OpCore = api;
})(this);
