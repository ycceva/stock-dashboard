// 5 채널과 인물 중 채널 계산 (2026-12-06, 시안 3판 docs/구성안/2026-12-04_채널_시안.html). 12/9 삼프로TV를 빼고 인물 추적(people-core.js)으로 바꿈. 12/10 이은택 블로그는 네이버가 AI 접근을 막아 뺌
// 12/23 사용자: 한국경제TV, 체슬리TV를 빼고 채널 태도 집계(하루 태도, 쪽 세기, 바뀐 곳)를 지움. 남은 것은 사실: 흐름 변화, 갈리는 곳, 최근 방송.
// 재료: yt_videos(stocks = 흐름 변화와 언급), DashCore.shiftView 결과, 코스피 일별, 국내 주봉.
// 모든 말은 출연자 주장이고 맞는지는 평가하지 않는다.
(function (root) {
  const CHANNELS = ['효친클럽', '깨비증권 마블TV', '메리츠증권'];
  // 화면에 보이는 순서(중요한 채널 먼저, 사용자 12/7)
  const ORDER = CHANNELS;
  const SHORT = { '효친클럽': '효친', '깨비증권 마블TV': 'KB', '메리츠증권': '메리츠' };
  const pct = (a, b) => (a && b ? Math.round((b / a - 1) * 1000) / 10 : null);
  // 한국 날짜 'YYYY-MM-DD'
  const kday = t => new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10);
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
  // 2층에 보일 최근 2일: 2일 전 날짜에 올라온 것까지. 채널 칸과 추적 인물이 같이 쓴다(12/26: 24시간으로 세면 아침에 정리한 것이 낮에 사라졌다)
  const recent = (items, today) => (items || []).filter(v => v.uploaded_at && kday(v.uploaded_at) >= addDays(today, -2));
  const norm = s => String(s || '').replace(/\(.*?\)/g, '').replace(/\s/g, '').toLowerCase();

  // 여러 곳이 말한 흐름 변화와 한 곳만 말한 것. 시장 반응은 코스피와 국내 종목만 숫자로
  function shifts(S, kospi) {
    if (!S) return { multi: [], single: [], pending: false };
    const all = [...S.market, ...S.sectors, ...S.stocks, ...S.us];
    const react = it => {
      if (it.scope === 'market' && /코스피/.test(it.name) && kospi?.length > 5) {
        const L = kospi.length - 1;
        return { d1: pct(kospi[L - 1][1], kospi[L][1]), d5: pct(kospi[L - 5][1], kospi[L][1]), at: kospi[L][0] };
      }
      if (it.mkt === '국내' && it.m4 != null) return { w4: it.m4, chart: it.chart };
      return null;
    };
    const multi = all.filter(x => x.channels.length >= 2).sort((a, b) => b.channels.length - a.channels.length || (b.score || 0) - (a.score || 0)).slice(0, 8)
      .map(x => ({ name: x.name, dir: x.dir, channels: x.channels, texts: x.all, react: react(x) }));
    const single = all.filter(x => x.channels.length < 2).slice(0, 12).map(x => ({ name: x.name, dir: x.dir, ch: x.channels[0], text: x.text }));
    return { multi, single, pending: !!S.pending };
  }

  // 어디서 갈리나: 최근 7일 같은 이름을 두고 긍정 쪽과 부정 쪽이 둘 다 있고 두 곳 이상이 말한 것
  function splits(videos, today, kospi, weekly, days = 7) {
    const cut = addDays(today, -days + 1), map = new Map();
    for (const v of videos || []) {
      if (!v.uploaded_at || kday(v.uploaded_at) < cut || !CHANNELS.includes(v.channel)) continue;
      for (const s of v.stocks || []) {
        const side = s.stance === '긍정' ? 'pos' : s.stance === '부정' ? 'neg' : null;
        if (!side || !s.name) continue;
        const k = norm(s.name);
        const e = map.get(k) || { name: s.name, scope: s.scope || 'stock', pos: new Map(), neg: new Map(), chs: new Set() };
        e.chs.add(v.channel);
        const prev = e[side].get(v.channel);
        const why = String(s.shift || s.reason || '').trim();
        if (!prev || v.uploaded_at > prev.at) e[side].set(v.channel, { ch: v.channel, t: why, at: v.uploaded_at });
        map.set(k, e);
      }
    }
    const byName = new Map((weekly?.stocks || []).map(st => [norm(st.n), st]));
    return [...map.values()].filter(e => e.pos.size && e.neg.size && e.chs.size >= 2).map(e => {
      const pos = [...e.pos.values()], neg = [...e.neg.values()];
      // 갈림 종류: 다른 채널끼리면 '채널끼리 갈림', 한 채널 안에서만이면 '한 곳이 양쪽'
      const cross = pos.some(p => neg.some(n => n.ch !== p.ch));
      let mk = null;
      if (/코스피/.test(e.name) && kospi?.length > 5) { const L = kospi.length - 1; mk = { kind: 'kospi', d1: pct(kospi[L - 1][1], kospi[L][1]), d5: pct(kospi[L - 5][1], kospi[L][1]), at: kospi[L][0] }; }
      else { const st = byName.get(norm(e.name)); if (st) { const L = st.p.length - 1; mk = { kind: 'stock', w1: pct(st.p[L - 1], st.p[L]), w4: pct(st.p[L - 4], st.p[L]) }; } }
      return { name: e.name, scope: e.scope, n: e.chs.size, cross, pos, neg, mk };
    }).filter(x => x.cross).sort((a, b) => b.n - a.n || b.pos.length + b.neg.length - a.pos.length - a.neg.length).slice(0, 6);
  }

  // 화면용 짧은 요약(yt_videos.brief, 12/26 사용자: 핵심 결론과 근거만 한눈에). 첫 줄 결론, '- ' 줄은 근거, '볼 것:' 줄.
  // 자세한 요약(summary)은 투자의견이 읽는다. brief가 없는 옛 줄은 null
  function brief(v) {
    const L = String(v?.brief || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
    if (!L.length) return null;
    const see = L.find(x => /^볼 것[:：]/.test(x));
    return { one: L[0], why: L.filter(x => /^[-•]\s/.test(x)).map(x => x.replace(/^[-•]\s+/, '')), see: see ? see.replace(/^볼 것[:：]\s*/, '') : '', none: /^투자 내용 없음/.test(L[0]) };
  }
  // 요지 한 줄: 짧은 요약의 결론, 없으면 자세한 요약의 첫 줄
  const oneOf = v => brief(v)?.one || String(v?.summary || '').split(/\n+/)[0].trim();

  function build(o) {
    const today = o.today;
    const sh = shifts(o.shiftView, o.kospi);
    const sp = splits(o.videos, today, o.kospi, o.weekly);
    // 채널마다 가장 최근에 올라온 영상이나 글(투자 내용 없는 글은 건너뜀). one = 그 방송의 요지, 길면 자른다
    const latest = Object.fromEntries(CHANNELS.map(c => {
      const all = (o.videos || []).filter(x => x.channel === c && x.uploaded_at).sort((a, b) => (b.uploaded_at > a.uploaded_at ? 1 : -1));
      const v = all.find(x => !brief(x)?.none) || all[0] || null, one = oneOf(v);
      return [c, v ? { d: kday(v.uploaded_at), title: v.title || '', one: one.length > 140 ? one.slice(0, 139) + '…' : one } : null];
    }));
    const ups = sh.multi.filter(x => x.dir === 'up').length, dns = sh.multi.length - ups;
    const shiftLine = !sh.multi.length && !sh.single.length ? (sh.pending ? '흐름 변화 판정이 붙은 채널 정리부터 채워진다' : '최근 7일 흐름이 바뀐다고 한 것 없음')
      : (sh.multi.length ? `여러 곳이 같이 말한 것 ${sh.multi.length}개(오른다 ${ups}, 약해진다 ${dns}). ` : '여러 곳이 같이 말한 것은 없다. ')
        + `한 곳만 말한 것 ${sh.single.length}개` + (sh.single.some(x => x.dir === 'down' && x.ch === '효친클럽') ? `, 그중 효친클럽 경고: ${sh.single.filter(x => x.dir === 'down' && x.ch === '효친클럽').map(x => x.name).slice(0, 3).join(', ')}` : '');
    return { today, shifts: sh, shiftLine, splits: sp, latest };
  }

  // 예약이 읽는 요약(DASH_SNAPSHOT.channels.top): 흐름 변화와 갈리는 곳. market은 시장 반응(%)
  function snapshot(M) {
    const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
    const react = r => (!r ? undefined : r.d1 != null ? `코스피 ${md(r.at)} ${r.d1}%, 5일 ${r.d5}%` : r.w4 != null ? `${(r.chart || [])[0] || ''} 4주 ${r.w4}%`.trim() : undefined);
    const mk = m => (!m ? undefined : m.kind === 'kospi' ? `코스피 ${md(m.at)} ${m.d1}%, 5일 ${m.d5}%` : `이번 주 ${m.w1}%, 4주 ${m.w4}%`);
    return {
      shiftLine: M.shiftLine,
      shiftsMulti: M.shifts.multi.map(x => ({ name: x.name, dir: x.dir, channels: x.channels.map(c => SHORT[c] || c), texts: x.texts, market: react(x.react) })),
      shiftsSingle: M.shifts.single.map(x => ({ name: x.name, dir: x.dir, ch: SHORT[x.ch] || x.ch, text: x.text })),
      splits: M.splits.map(s => ({ name: s.name, n: s.n, pos: s.pos.map(x => `${SHORT[x.ch]} ${md(kday(x.at))}: ${x.t}`), neg: s.neg.map(x => `${SHORT[x.ch]} ${md(kday(x.at))}: ${x.t}`), market: mk(s.mk) })),
    };
  }

  const api = { CHANNELS, ORDER, SHORT, shifts, splits, brief, oneOf, build, snapshot, kday, addDays, recent };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChCore = api;
})(this);
