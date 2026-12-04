// 새 대시보드 화면 계산 (index.html이 쓴다). 브라우저와 Node 테스트 둘 다에서 돈다.
//  - 외국인 수급 지난주 판정: 같은 계산(flow-core.js build)을 5거래일 전까지 자료로 다시 돌린다.
//  - 차트 일정 표시: 달력 일정 중 핵심만 골라, 미국 발표는 한국 장이 처음 반응하는 다음 거래일로 옮긴다.
//  - 트리거: 규칙에 걸린 변화(판정 바뀜, 외국인 연속 순매수와 순매도, 원/달러 3개월 끝자리, 대차 1년 최고, 숏커버링 전환).
//  - 다음 일정: 앞으로 며칠 안의 달력 일정과 영향을 주는 근거 번호.
//  - 채널 6곳: 최근 정리에서 채널별 방향, 채널별 영상과 글, 여러 채널에서 겹친 종목, 요약 없는 기간.
//  - 투자의견: 이번 주 의견과 오늘 업데이트 고르기, 지난 의견 목록과 의견 없는 날, 의견 뒤 코스피와 주목 종목 변화.
//  - 판단 재료(window.DASH_SNAPSHOT)에 들어가는 골든크로스 요약과 차트 끝 값.
(function (root) {
  const DAY = 86400000;
  const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
  const signed = (v, unit, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + unit;
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

  // ── 외국인 수급 ─────────────────────────────────────
  // flow(kr-flow), short(data/short.json), today(data/foreign_today.json)를 end 날짜(포함)까지만 남긴다
  function cutInputs(flow, short, today, end) {
    const upto = arr => { let n = 0; arr.forEach((d, i) => { if (d <= end) n = i + 1; }); return n; };
    const n = upto(flow.dates);
    const f = { ...flow, dates: flow.dates.slice(0, n), series: Object.fromEntries(Object.entries(flow.series).map(([k, v]) => [k, v.slice(0, n)])) };
    let s = null;
    if (short?.dates) {
      const m = upto(short.dates);
      s = { ...short, dates: short.dates.slice(0, m) };
      for (const k of ['forShort', 'totShort', 'bal']) if (short[k]) s[k] = short[k].slice(0, m);
      if (short.lend?.dates) {
        const l = upto(short.lend.dates);
        s.lend = Object.fromEntries(Object.entries(short.lend).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, l) : v]));
      }
    }
    let t = null;
    if (today?.dates) { const k = upto(today.dates); t = { ...today, dates: today.dates.slice(0, k), foreign: (today.foreign || []).slice(0, k) }; }
    return [f, s, t];
  }

  // 지난주 판정: 외국인 순매수 날짜 기준 5거래일 전까지 자료로 다시 계산
  function prevWeek(FC, flow, short, today, F) {
    const fr = F.rows.find(r => r.key === 'FOREIGN');
    if (!fr || fr.dates.length < 6) return null;
    const end = fr.dates[fr.dates.length - 6];
    const P = FC.build(...cutInputs(flow, short, today, end));
    return { asOf: end, state: P.state, label: P.state ? FC.STATES[P.state] : null, on: P.on, n: P.n };
  }

  const STATE_TONE = { in: 'up', turn: 'up', fade: 'mid', out: 'dn' };

  // 규칙에 걸린 변화. F = FlowCore.build 결과, prev = prevWeek 결과
  function flowTriggers(F, prev, STATES) {
    const out = [];
    const by = Object.fromEntries(F.rows.map(r => [r.key, r]));
    if (prev?.state && F.state && prev.state !== F.state) {
      out.push({ tone: STATE_TONE[F.state], chip: '판정 바뀜', t: `수급 판정: ${STATES[prev.state]} ${prev.on}/${prev.n} → ${STATES[F.state]} ${F.on}/${F.n}`,
        s: '지난주 같은 시점까지 자료로 다시 계산한 판정과 비교' });
    }
    const fo = by.FOREIGN;
    if (fo?.values?.length) {
      const v = fo.values, last = v[v.length - 1];
      let k = 0;
      while (k < v.length && v[v.length - 1 - k] !== 0 && (v[v.length - 1 - k] > 0) === (last > 0)) k++;
      if (k >= 3) {
        const days = fo.dates.slice(-Math.min(k, 5)), vals = v.slice(-Math.min(k, 5));
        const extra = (F.todayDates || []).filter(d => days.includes(d));
        out.push({ tone: last > 0 ? 'up' : 'dn', chip: `${k}일 연속`, t: `외국인 ${k}거래일 연속 순${last > 0 ? '매수' : '매도'}`,
          s: days.map((d, i) => `${md(d)} ${signed(vals[i], '조')}`).join(', ') + (extra.length ? ` (${extra.map(md).join(', ')} 당일 집계)` : '') });
      }
    }
    const fxc = F.themes.find(t => t.key === 'FX')?.chart?.series?.[0]?.values?.filter(x => x != null) || [];
    if (fxc.length > 20 && by.FX?.now != null) {
      const lo = Math.min(...fxc), hi = Math.max(...fxc), now = by.FX.now;
      const pos = hi > lo ? (now - lo) / (hi - lo) : 0.5;
      const rng = `범위 ${lo.toLocaleString('ko-KR', { maximumFractionDigits: 1 })} ~ ${hi.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}원`;
      const nowS = now.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      if (pos <= 0.1) out.push({ tone: 'up', chip: '3개월 최저권', t: `원/달러 ${nowS}원, 최근 3개월 범위 하단에서 ${Math.round(pos * 100)}%`, s: `${rng}. 원화 강세는 외국인 유입 유인` });
      else if (pos >= 0.9) out.push({ tone: 'dn', chip: '3개월 최고권', t: `원/달러 ${nowS}원, 최근 3개월 범위 상단 근처`, s: `${rng}. 원화 약세는 외국인 이탈 압력` });
    }
    const lend = F.fuel?.find(r => r.key === 'LEND');
    if (lend && !lend.missing && lend.fromHi === 0 && lend.y1 > 0) {
      out.push({ tone: 'dn', chip: '1년 최고', t: '대차 1년 누적 순증이 1년 중 최고', s: `${lend.status || ''}, 공매도 대기 물량이 쌓이는 중`.replace(/^, /, '') });
    }
    const bal = by.BAL;
    if (bal && !bal.missing && bal.week < 0 && bal.prevWeek >= 0) {
      out.push({ tone: 'up', chip: '숏커버링 전환', t: `공매도 이번 주 ${signed(bal.week, '조')}, 되사서 갚는 쪽으로 돌아섬`, s: `지난주 ${signed(bal.prevWeek, '조')}. 공매도 잔고는 이틀 늦게 나옴` });
    }
    return out;
  }

  // ── 일정 ───────────────────────────────────────────
  // 차트에 표시할 핵심 일정. [정규식, 짧은 이름, 미국 발표라 다음 거래일로 옮기나]
  const KEY_EVENTS = [
    [/^FOMC/, 'FOMC', true],
    [/美 CPI/, '美 CPI', true],
    [/韓 금통위/, '금통위', false],
    [/韓 (옵션만기|네마녀)/, '만기', false],
    [/MSCI 리밸런싱 적용/, 'MSCI', false],
  ];
  // events: 달력 일정 [{d, t, end, a}], dates: 한국 거래일(차트 날짜), values: 그날 외국인 순매수(조)
  function chartEvents(events, dates, values, lastDays = 25) {
    if (!dates?.length) return [];
    const from = dates[Math.max(0, dates.length - lastDays)], to = dates[dates.length - 1];
    const seen = new Set(), out = [];
    for (const e of events) {
      const k = KEY_EVENTS.find(([re]) => re.test(e.t));
      if (!k) continue;
      const base = k[2] ? (e.end || e.d) : e.d; // FOMC는 결정일(끝날) 기준
      const i = dates.findIndex(x => (k[2] ? x > base : x >= base));
      if (i < 0) continue;
      const day = dates[i];
      // 주말, 휴장을 넘겨도 4일 안. 그보다 멀면 차트 기간 밖 일정이다
      if (Date.parse(day) - Date.parse(base) > 4 * DAY) continue;
      if (day < from || day > to || seen.has(day + k[1])) continue;
      seen.add(day + k[1]);
      out.push({ d: day, t: k[1], v: values?.[i] ?? null,
        long: e.t.replace(/\(.*?\)/g, '').trim() + (k[2] ? ' 다음 날' : '') + (e.a ? ' (예상일)' : '') });
    }
    return out.sort((a, b) => a.d.localeCompare(b.d));
  }

  // 일정이 영향을 주는 근거 번호 (1 물가와 금리, 3 외국인 수급, 4 종목과 섹터)
  function tagOf(e) {
    const t = e.t || '';
    if (/FOMC|금통위/.test(t)) return '1, 3';
    if (/CPI|PPI|PCE|고용/.test(t)) return '1';
    if (e.c === 'x') return /MSCI|KOSPI200|러셀|리밸런싱|재구성/.test(t) ? '3, 4' : '3';
    if (e.c === 'e') return '4';
    if (e.c === 'f') return '3';
    return '';
  }
  // 오늘부터 days일 안의 일정 (끝나지 않은 기간 일정 포함)
  function upcoming(events, todayKey, days = 14) {
    const end = addDays(todayKey, days);
    return events.filter(e => (e.end || e.d) >= todayKey && e.d <= end)
      .map(e => ({ ...e, tag: tagOf(e) }))
      .sort((a, b) => a.d.localeCompare(b.d));
  }
  // 다음 FOMC 결정일까지 남은 날 (D-n). 없으면 null
  function nextFomc(events, todayKey) {
    const f = events.filter(e => /^FOMC/.test(e.t) && (e.end || e.d) >= todayKey).sort((a, b) => (a.end || a.d).localeCompare(b.end || b.d))[0];
    if (!f) return null;
    const day = f.end || f.d;
    return { date: day, days: Math.round((Date.parse(day) - Date.parse(todayKey)) / DAY), sep: /점도표/.test(f.t) };
  }

  // ── 채널 6곳 ───────────────────────────────────────
  // 채널이 한 칸에 묶어 적은 이름(예: 삼성전자·SK하이닉스)을 종목 하나씩으로 나눈다
  const splitNames = s => String(s || '').split(/[·,/、]|\s+및\s+/).map(x => x.trim()).filter(Boolean);
  const CHANNELS = ['효친클럽', '삼프로TV', '체슬리TV', '깨비증권 마블TV', '한국경제TV', '메리츠증권'];
  // 채널 태도: 채널요약 지시문 v7부터 "태도: 주제" 형식(다섯 가지 중 하나). 그 전 자유 문장은 낱말로 어림한다(old)
  const TONE_CLS = { '낙관': 'up', '조심스러운 낙관': 'up', '중립': 'mid', '신중': 'dn', '경계': 'dn' };
  const NONE = /^\s*(새 (영상|글|의견) 없음|의견 없음|컴퓨터 꺼짐|텔레그램 로그인 필요)/;
  function moodOf(text) {
    const s = String(text || '').trim();
    if (!s || NONE.test(s)) return null;
    const m = s.match(/^(조심스러운 낙관|낙관|중립|신중|경계)\s*:\s*(.*)$/);
    if (m) return { tone: m[1], topic: m[2], cls: TONE_CLS[m[1]], old: false };
    const cls = /낙관|긍정|매수|강세/.test(s) ? 'up' : /비관|부정|매도|약세|경계|신중|축소/.test(s) ? 'dn' : /중립|관망|혼조|엇갈/.test(s) ? 'mid' : 'info';
    return { tone: '', topic: s, cls, old: true };
  }
  // runs: yt_runs(최근 것부터), videos: yt_videos(최근 것부터)
  function channelView(runs, videos) {
    // 같은 회차(slot)가 두 번 저장됐으면(실행이 겹침) 나중 것만 쓴다
    const seen = new Set();
    runs = (runs || []).filter(r => !r.slot || (seen.has(r.slot) ? false : seen.add(r.slot)));
    videos = (videos || []).filter(v => CHANNELS.includes(v.channel)); // 목록에서 뺀 채널의 지난 영상은 세지 않는다
    const moods = {};
    for (const c of CHANNELS) {
      const r = runs.find(x => moodOf(x.channel_moods?.[c]));
      moods[c] = r ? { text: r.channel_moods[c], at: r.run_at, slot: r.slot, ...moodOf(r.channel_moods[c]) } : null;
    }
    const byCh = Object.fromEntries(CHANNELS.map(c => [c, videos.filter(v => v.channel === c)]));
    // 여러 채널에서 겹친 종목: 이름으로 묶어 언급 채널 수가 많은 순
    const map = new Map();
    for (const v of videos) {
      for (const s of v.stocks || []) for (const name of splitNames(s.name)) {
        const e = map.get(name) || { name, channels: new Set(), reasons: [], stances: {}, last: v.uploaded_at || '', shifts: [], scope: '', signaled: false };
        e.channels.add(v.channel);
        if (s.signal) e.signaled = true;
        if (s.scope) e.scope = s.scope;
        if (s.signal === 'shift') e.shifts.push({ ch: v.channel, dir: s.dir === 'down' ? 'down' : 'up', t: String(s.shift || s.reason || '').trim(), at: v.uploaded_at || '' });
        if (s.reason && e.reasons.length < 3) e.reasons.push(s.reason);
        if (s.stance) e.stances[s.stance] = (e.stances[s.stance] || 0) + 1;
        if ((v.uploaded_at || '') > e.last) e.last = v.uploaded_at;
        map.set(name, e);
      }
    }
    const stocks = [...map.values()].map(e => ({
      name: e.name, channels: [...e.channels], n: e.channels.size, reasons: e.reasons,
      stance: Object.entries(e.stances).sort((a, b) => b[1] - a[1])[0]?.[0] || '', last: e.last,
      shifts: e.shifts, scope: e.scope || 'stock', signaled: e.signaled,
    })).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
    // 요약 없는 기간: 앞 정리 구간 끝과 다음 정리 구간 시작 사이가 6시간 넘게 빈 곳
    const asc = [...runs].filter(r => r.window_start && r.window_end).sort((a, b) => a.run_at.localeCompare(b.run_at));
    const gaps = [];
    for (let i = 1; i < asc.length; i++) {
      const a = Date.parse(asc[i - 1].window_end), b = Date.parse(asc[i].window_start);
      if (b - a > 6 * 3600e3) gaps.push({ from: asc[i - 1].window_end, to: asc[i].window_start, hours: Math.round((b - a) / 3600e3) });
    }
    return { latest: runs[0] || null, moods, byCh, stocks, gaps };
  }

  // ── 투자의견 (Supabase market_opinions) ─────────────
  // 한국 시각: 날짜 키, 요일(0 = 일요일), 0시부터 지난 분
  function kst(t) {
    const d = new Date((typeof t === 'number' ? t : Date.parse(t)) + 9 * 3600e3);
    return { key: d.toISOString().slice(0, 10), dow: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
  const dowOf = key => new Date(key + 'T00:00:00Z').getUTCDay();
  // 그 주 월요일 (이번 주 의견의 for_date)
  const weekMonday = key => addDays(key, -((dowOf(key) + 6) % 7));
  const isWeekday = key => { const w = dowOf(key); return w >= 1 && w <= 5; };

  // rows: market_opinions 줄들(순서 무관), todayKey: 오늘(한국 날짜)
  //  week: 가장 최근 주간 의견(월요일, 수요일에 씀). 이번 주(월요일 이후)에 쓴 것이면 current true. prevWeek: 그 앞 주간 의견
  //  today: 오늘 업데이트. 아직 없으면 가장 최근 것(current false)
  //  history: 최근 maxDays일, 날짜 내림차순 [{date, items, missing, missingWeek}]
  //    missing: 첫 의견 뒤 지난 날인데 오늘 업데이트가 없음(매일 씀). missingWeek: 지난 주 월요일인데 그 주 의견이 없음
  //  reviews: 주간 의견 id → 다음 주간 의견이 쓴 돌아보기 {by, hit, miss}
  function opinionsView(rows, todayKey, maxDays = 21) {
    const sorted = [...(rows || [])].sort((a, b) => b.for_date.localeCompare(a.for_date) || String(b.written_at || '').localeCompare(String(a.written_at || '')));
    const weeklies = sorted.filter(r => r.kind === 'weekly'), dailies = sorted.filter(r => r.kind === 'daily');
    const mon = weekMonday(todayKey);
    const wi = weeklies.findIndex(r => r.for_date <= todayKey);
    const di = dailies.findIndex(r => r.for_date <= todayKey);
    const reviews = {};
    for (let i = 1; i < weeklies.length; i++) {
      const rv = weeklies[i - 1].body?.review;
      if (rv && (rv.hit || rv.miss)) reviews[weeklies[i].id] = { by: weeklies[i - 1].for_date, hit: rv.hit || '', miss: rv.miss || '' };
    }
    const byDate = new Map();
    for (const r of sorted) { if (!byDate.has(r.for_date)) byDate.set(r.for_date, []); byDate.get(r.for_date).push(r); }
    const history = [];
    let older = 0;
    if (sorted.length) {
      const first = sorted[sorted.length - 1].for_date;
      const cut = addDays(todayKey, -maxDays);
      const stop = cut > first ? cut : first;
      for (let d = todayKey; d >= stop; d = addDays(d, -1)) {
        const items = (byDate.get(d) || []).slice().sort((a, b) => (a.kind === 'weekly' ? 0 : 1) - (b.kind === 'weekly' ? 0 : 1));
        const missing = d < todayKey && !items.some(r => r.kind === 'daily');
        const missingWeek = dowOf(d) === 1 && d < mon && !items.some(r => r.kind === 'weekly');
        if (items.length || missing || missingWeek) history.push({ date: d, items, missing, missingWeek });
      }
      older = sorted.filter(r => r.for_date < stop).length;
    }
    return {
      week: wi >= 0 ? { row: weeklies[wi], current: weeklies[wi].for_date >= mon } : null,
      prevWeek: wi >= 0 ? weeklies[wi + 1] || null : null,
      today: di >= 0 ? { row: dailies[di], current: dailies[di].for_date === todayKey } : null,
      history, older, reviews, monday: mon,
    };
  }

  // 의견을 쓴 뒤 지수 변화(%): 쓴 시각 직전 종가에서 가장 최근 종가까지. 장 마감(15:30) 전에 썼으면 전날까지 종가가 기준
  function sinceMove(dates, values, writtenAt) {
    if (!dates?.length || !writtenAt) return null;
    const k = kst(writtenAt);
    const cut = k.min >= 15 * 60 + 30 ? k.key : addDays(k.key, -1);
    let b = -1, n = -1;
    for (let i = dates.length - 1; i >= 0; i--) {
      if (values[i] == null) continue;
      if (n < 0) n = i;
      if (dates[i] <= cut) { b = i; break; }
    }
    if (b < 0) return null;
    return { from: dates[b], to: dates[n], base: values[b], now: values[n], pct: n === b ? null : (values[n] / values[b] - 1) * 100 };
  }

  const normName = s => String(s || '').replace(/\s/g, '').toUpperCase();
  // 주목 종목의 그 뒤 주가(주봉 종가): 의견 날짜 직전 주 종가 → 가장 최근 주 종가. 섹터 이름처럼 종목이 아니면 pct null
  function picksMove(D, picks, forDate) {
    if (!D?.stocks?.length || !picks?.length) return [];
    const key = forDate.replace(/-/g, ''), last = D.dates.length - 1;
    let bi = -1;
    for (let i = last; i >= 0; i--) if (D.dates[i] < key) { bi = i; break; }
    const byName = new Map(D.stocks.map(st => [normName(st.n), st]));
    return picks.map(p => {
      const st = byName.get(normName(p.name));
      const a = st && bi >= 0 && bi < last ? st.p[bi] : null, b = st ? st.p[last] : null;
      return { name: p.name, pct: a && b ? (b / a - 1) * 100 : null, from: bi >= 0 ? D.dates[bi] : null, to: D.dates[last] };
    });
  }

  // 주봉 골든크로스 요약 (GC = gc-core.js, D = data/weekly.json을 GC.loadData로 읽은 것)
  //  fresh: 이번 주 거래량 동반 새 돌파(시총 큰 순), recent4: 최근 4주 돌파 뒤 흐름 수
  //  watch: 찜 종목 상태, mentioned: 채널에서 언급된 종목의 주봉 상태
  function gcSummary(GC, D, watch, names) {
    const cache = new Map();
    const an = st => { let a = cache.get(st.c); if (!a) { a = GC.analyze(st); cache.set(st.c, a); } return a; };
    const pct = (a, b) => (a && b ? Math.round((b / a - 1) * 1000) / 10 : null);
    const clean = s => String(s).replace(/ · /g, ', ');
    const fresh = [], recent4 = { hold: 0, re: 0, down: 0 };
    for (const st of D.stocks) {
      const a = an(st), e = a.events[a.events.length - 1];
      if (e && e.up && e.vol && e.i === a.last) fresh.push(a);
      const t = GC.recentStory(a, D.dates.length - 4);
      if (t && t.from !== a.last) recent4[t.kind]++;
    }
    fresh.sort((x, y) => y.st.cap - x.st.cap);
    const byName = new Map(D.stocks.map(st => [normName(st.n), st]));
    const byCode = new Map(D.stocks.map(st => [st.c, st]));
    const stateOf = st => {
      const a = an(st), t = GC.recentStory(a, a.last - GC.RECENT + 1);
      return t ? clean(GC.stateLabel(t)) : a.above ? '20주선 위, 12주 안 거래량 동반 돌파 없음' : '20주선 아래';
    };
    return {
      updated: D.updated, partial: !!D.partialWeek, week: D.dates[D.dates.length - 1],
      fresh: { n: fresh.length, top: fresh.slice(0, 12).map(a => ({ name: a.st.n, capJo: Math.round(a.st.cap / 1e3) / 10, weekPct: pct(a.st.p[a.last - 1], a.st.p[a.last]), volX: a.events[a.events.length - 1].vr })) },
      recent4,
      watch: (watch || []).map(w => {
        const st = byCode.get(w.c);
        if (!st) return null;
        const t = GC.track(an(st), GC.indexOf(D.dates, w.at));
        return { name: st.n, state: clean(GC.stateLabel(t)), sinceWatchPct: t.ret == null ? null : Math.round(t.ret * 10) / 10 };
      }).filter(Boolean),
      mentioned: [...new Set(names || [])].map(n => { const st = byName.get(normName(n)); return st ? { name: n, state: stateOf(st) } : null; }).filter(Boolean),
    };
  }

  // 특이점 = 인사이트 있는 흐름 변화. 요약 단계가 언급마다 signal(shift 흐름 변화, mention 단순 언급), scope(stock 종목, sector 업종, market 시장),
  //  dir(up 좋아지는 쪽, down 나빠지는 쪽), shift(무엇이 어떻게 바뀌나와 근거)를 적는다. 단순 언급은 몇 곳에서 나와도 뺀다.
  //  국내 종목(주봉 자료에 있는 종목)은 주봉 흐름과 4주 주가를 근거로 붙이고, 주가가 같은 쪽으로 움직이면 점수를 더한다.
  //  주봉 자료에 없는 종목은 해외 종목으로 따로 둔다. 이름에 영문 티커가 있으면 미국(예: 엔비디아(NVDA)). 주가 근거는 아직 없다.
  //  돌려주는 값: stocks(국내), us(미국과 해외), sectors, market(점수 순), pending(아직 판정 없는 자료뿐)
  function shiftView(GC, D, stocks) {
    const byName = new Map((D?.stocks || []).map(st => [normName(st.n), st]));
    const items = [];
    const latestOf = arr => arr.slice().sort((x, y) => String(y.at).localeCompare(String(x.at)))[0];
    for (const s of stocks || []) {
      const sh = s.shifts || [];
      if (!sh.length) continue;
      const scope = ['sector', 'market'].includes(s.scope) ? s.scope : 'stock';
      const last = latestOf(sh), chs = [...new Set(sh.map(x => x.ch))], hyo = chs.includes('효친클럽');
      const downs = sh.filter(x => x.dir === 'down').length, ups = sh.length - downs;
      const dir = ups === downs ? last.dir : ups > downs ? 'up' : 'down';
      const it = { name: s.name, scope, dir, text: last.t, all: [...new Set(sh.map(x => x.t))].slice(0, 3), channels: chs, chart: [], score: chs.length * 3 + (hyo ? 3 : 0) };
      if (scope === 'stock') {
        const st = byName.get(normName(s.name));
        if (!st) { it.mkt = /\([A-Z][A-Z.]{0,5}\)/.test(s.name) ? '미국' : '해외'; items.push(it); continue; }
        it.mkt = '국내';
        const a = GC.analyze(st), t = GC.recentStory(a, a.last - GC.RECENT + 1);
        const flow = !!t && t.expiredAt == null && a.above;
        const p = st.p, L = p.length - 1;
        const m4 = L >= 4 && p[L - 4] && p[L] ? Math.round((p[L] / p[L - 4] - 1) * 1000) / 10 : null;
        it.chart.push(flow ? '주봉 ' + String(GC.stateLabel(t)).replace(/ · /g, ', ') : a.above ? '주봉 20주선 위' : '주봉 20주선 아래');
        if (m4 != null) it.chart.push(`4주 ${m4 > 0 ? '+' : m4 < 0 ? '−' : ''}${Math.abs(m4)}%`);
        it.capJo = Math.round(st.cap / 1e3) / 10; it.m4 = m4; it.flow = flow;
        // 주가가 판정과 같은 쪽으로 움직이면 확인된 변화
        it.score += dir === 'up' ? (flow ? 2 : 0) + (m4 > 0 ? 1 : 0) : (!a.above ? 2 : 0) + (m4 < 0 ? 1 : 0);
      }
      items.push(it);
    }
    items.sort((x, y) => y.score - x.score || (y.capJo || 0) - (x.capJo || 0));
    return {
      stocks: items.filter(x => x.scope === 'stock' && x.mkt === '국내'), us: items.filter(x => x.scope === 'stock' && x.mkt !== '국내'), sectors: items.filter(x => x.scope === 'sector'), market: items.filter(x => x.scope === 'market'),
      pending: (stocks || []).length > 0 && (stocks || []).every(s => !s.signaled),
    };
  }

  // ── 차트 판정 칩: 규칙으로 계산한 [글, 색, 근거] ──
  const sg = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  // 금리와 신용: 하이일드 5.2%p 이상 경고, 미국 장단기 역전 경계, 하이일드 4.5%p 이상 주의
  function verdictRates(usSpread, hy) {
    if (usSpread == null && hy == null) return null;
    const why = [usSpread != null ? `미국 10년−3개월 ${sg(usSpread, 2)}%p` : '', hy != null ? `하이일드 ${hy.toFixed(2)}%p` : ''].filter(Boolean).join(', ');
    if (hy != null && hy >= 5.2) return ['신용 경고', 'dn', why];
    if (usSpread != null && usSpread < 0) return ['장단기 역전', 'dn', why];
    if (hy != null && hy >= 4.5) return ['신용 주의', 'mid', why];
    return ['안정', 'up', why];
  }
  // 선행지수: 3개월 전보다 0.2 넘게 오르면 확장이나 회복, 0.2 넘게 내리면 정점 통과나 수축, 100선 기준
  function verdictCycle(pts) {
    if (!pts || pts.length < 4) return null;
    const n = pts.length, now = pts[n - 1][1], d3 = now - pts[n - 4][1];
    const why = `${pts[n - 1][0].slice(0, 7)} ${now.toFixed(1)}, 3개월 ${sg(d3)}`;
    if (d3 >= 0.2) return [now >= 100 ? '확장 지속' : '회복 중', 'up', why];
    if (d3 <= -0.2) return [now >= 100 ? '정점 통과' : '수축 중', 'dn', why];
    return ['횡보', 'mid', why];
  }
  // 일평균 수출: 최근 달이 전년 같은 달보다 3% 넘게 많으면 증가, 3% 넘게 적으면 감소
  function verdictExport(pts) {
    if (!pts?.length) return null;
    const [d, v] = pts[pts.length - 1];
    const prev = pts.find(x => x[0].slice(0, 7) === `${+d.slice(0, 4) - 1}${d.slice(4, 7)}`);
    if (!prev || !prev[1]) return null;
    const yoy = (v / prev[1] - 1) * 100;
    const why = `${d.slice(0, 7)} 일평균 ${v.toFixed(1)}억$, 전년 같은 달 ${sg(yoy)}%`;
    return yoy >= 3 ? ['증가', 'up', why] : yoy <= -3 ? ['감소', 'dn', why] : ['보합', 'mid', why];
  }
  // 뉴스심리: 3개월 평균이 100 위면 낙관, 한 달 새 0.5 넘게 내리면 약해짐
  function verdictNews(ma, maAgo) {
    if (ma == null) return null;
    const d = maAgo == null ? 0 : ma - maAgo;
    const why = `3개월 평균 ${ma.toFixed(1)}, 한 달 ${sg(d)}`;
    if (ma >= 100) return d >= -0.5 ? ['낙관', 'up', why] : ['낙관 약해짐', 'mid', why];
    return d > 0.5 ? ['비관 누그러짐', 'mid', why] : ['비관', 'dn', why];
  }
  // 적정 시총: 기준별 괴리 평균이 +15% 이상이면 추세보다 비쌈, −10% 이하면 쌈
  function verdictValuation(gaps) {
    const g = (gaps || []).filter(x => x != null && isFinite(x));
    if (!g.length) return null;
    const avg = g.reduce((a, b) => a + b, 0) / g.length;
    const why = `기준 ${g.length}개 평균, 시총이 적정보다 ${sg(avg, 0)}%`;
    return avg >= 15 ? ['추세보다 비쌈', 'dn', why] : avg <= -10 ? ['추세보다 쌈', 'up', why] : ['추세 수준', 'mid', why];
  }

  // 차트 자료 끝에서 값이 있는 n개 [날짜, 값(소수 둘째 자리)]
  const r2 = v => (v == null || !isFinite(v) ? null : Math.round(v * 100) / 100);
  function lastPts(dates, values, n) {
    const out = [];
    for (let i = (dates || []).length - 1; i >= 0 && out.length < n; i--) if (values[i] != null) out.unshift([dates[i], r2(values[i])]);
    return out;
  }

  const api = { moodOf, cutInputs, prevWeek, flowTriggers, chartEvents, tagOf, upcoming, nextFomc, channelView, CHANNELS, addDays,
    kst, weekMonday, isWeekday, opinionsView, sinceMove, picksMove, gcSummary, shiftView, splitNames, lastPts, r2,
    verdictRates, verdictCycle, verdictExport, verdictNews, verdictValuation };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DashCore = api;
})(this);
