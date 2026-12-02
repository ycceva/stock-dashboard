// 새 대시보드 화면 계산 (index.html이 쓴다). 브라우저와 Node 테스트 둘 다에서 돈다.
//  - 외국인 수급 지난주 판정: 같은 계산(flow-core.js build)을 5거래일 전까지 자료로 다시 돌린다.
//  - 차트 일정 표시: 달력 일정 중 핵심만 골라, 미국 발표는 한국 장이 처음 반응하는 다음 거래일로 옮긴다.
//  - 트리거: 규칙에 걸린 변화(판정 바뀜, 외국인 연속 순매수와 순매도, 원/달러 3개월 끝자리, 대차 1년 최고, 숏커버링 전환).
//  - 다음 일정: 앞으로 며칠 안의 달력 일정과 영향을 주는 근거 번호.
//  - 채널 8곳: 최근 정리에서 채널별 방향, 채널별 영상과 글, 여러 채널에서 겹친 종목, 요약 없는 기간.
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

  // ── 채널 8곳 ───────────────────────────────────────
  const CHANNELS = ['효친클럽', '삼프로TV', '체슬리TV', '엔지니어TV', '깨비증권 마블TV', '김열매TV', '한국경제TV', '메리츠증권'];
  const NONE = /새 (영상|글) 없음|컴퓨터 꺼짐/;
  // runs: yt_runs(최근 것부터), videos: yt_videos(최근 것부터)
  function channelView(runs, videos) {
    runs = runs || []; videos = videos || [];
    const moods = {};
    for (const c of CHANNELS) {
      const r = runs.find(x => x.channel_moods?.[c] && !NONE.test(x.channel_moods[c]));
      moods[c] = r ? { text: r.channel_moods[c], at: r.run_at, slot: r.slot } : null;
    }
    const byCh = Object.fromEntries(CHANNELS.map(c => [c, videos.filter(v => v.channel === c)]));
    // 여러 채널에서 겹친 종목: 이름으로 묶어 언급 채널 수가 많은 순
    const map = new Map();
    for (const v of videos) {
      for (const s of v.stocks || []) {
        const name = String(s.name || '').trim();
        if (!name) continue;
        const e = map.get(name) || { name, channels: new Set(), reasons: [], stances: {}, last: v.uploaded_at || '' };
        e.channels.add(v.channel);
        if (s.reason && e.reasons.length < 3) e.reasons.push(s.reason);
        if (s.stance) e.stances[s.stance] = (e.stances[s.stance] || 0) + 1;
        if ((v.uploaded_at || '') > e.last) e.last = v.uploaded_at;
        map.set(name, e);
      }
    }
    const stocks = [...map.values()].map(e => ({
      name: e.name, channels: [...e.channels], n: e.channels.size, reasons: e.reasons,
      stance: Object.entries(e.stances).sort((a, b) => b[1] - a[1])[0]?.[0] || '', last: e.last,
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

  const api = { cutInputs, prevWeek, flowTriggers, chartEvents, tagOf, upcoming, nextFomc, channelView, CHANNELS, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DashCore = api;
})(this);
