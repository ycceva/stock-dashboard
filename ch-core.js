// 5 채널과 블로그 중 채널 계산 (2026-12-06, 시안 3판 docs/구성안/2026-12-04_채널_시안.html). 12/9 삼프로TV를 빼고 인물 추적(people-core.js)으로 바꿈. 12/10 이은택 블로그(이그전) 더함
// 판단 틀: ① 말이 바뀌나 ② 서로 같은 말을 하나(모두 낙관으로 쏠리면 그것 자체가 경계 신호) ③ 시장이 그 말대로 움직이나.
// 재료: yt_videos(영상과 글마다 mood = 시장 전체에 대해 권한 것, stocks = 흐름 변화와 언급), DashCore.shiftView 결과, 코스피 일별, 국내 주봉.
// 모든 말은 출연자 주장이고 맞는지는 평가하지 않는다.
(function (root) {
  const CHANNELS = ['효친클럽', '체슬리TV', '깨비증권 마블TV', '한국경제TV', '메리츠증권', '이은택 블로그'];
  // 화면에 보이는 순서(중요한 채널 먼저, 사용자 12/7)
  const ORDER = ['효친클럽', '한국경제TV', '깨비증권 마블TV', '메리츠증권', '이은택 블로그', '체슬리TV'];
  const SHORT = { '효친클럽': '효친', '체슬리TV': '체슬리', '깨비증권 마블TV': 'KB', '한국경제TV': '한경', '메리츠증권': '메리츠', '이은택 블로그': '이은택' };
  const TONES = ['낙관', '조심스러운 낙관', '중립', '신중', '경계'];
  const SIDE = { '낙관': 'up', '조심스러운 낙관': 'up', '중립': 'mid', '신중': 'dn', '경계': 'dn' };
  const pct = (a, b) => (a && b ? Math.round((b / a - 1) * 1000) / 10 : null);
  // 한국 날짜 'YYYY-MM-DD'
  const kday = t => new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10);
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
  const toneOf = m => { const s = String(m || '').trim(); return TONES.find(t => s === t || s.startsWith(t + ':')) || null; };
  const norm = s => String(s || '').replace(/\(.*?\)/g, '').replace(/\s/g, '').toLowerCase();

  // 하루 태도: 채널마다 그날 가장 늦게 올라온 영상이나 글의 태도(하루에 여러 번이면 장 마감 뒤 말). 판단 없는 방송은 안 셈.
  // 그날 채널 정리(yt_runs.channel_moods)가 그 채널 태도를 골랐으면 그것을 쓴다(12/7: 효친이 전달한 코베이시 레터의 '중립'이
  // 본인 방송의 '신중'을 덮어 맨 위와 카드가 엇갈림. 정리는 그 구간 글과 영상을 다 읽고 고른 태도)
  function toneDays(videos, today, n = 30, runs = []) {
    const days = Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
    const grid = Object.fromEntries(CHANNELS.map(c => [c, {}]));
    const sorted = (videos || []).filter(v => v.uploaded_at && CHANNELS.includes(v.channel)).sort((a, b) => a.uploaded_at.localeCompare(b.uploaded_at));
    let first = null;
    for (const v of sorted) {
      const t = toneOf(v.mood), d = kday(v.uploaded_at);
      if (!first || d < first) first = d;
      if (t && d >= days[0] && d <= today) grid[v.channel][d] = { tone: t, title: v.title || '', at: v.uploaded_at };
    }
    for (const r of (runs || []).slice().sort((a, b) => String(a.run_at).localeCompare(String(b.run_at)))) {
      const d = r.run_at ? kday(r.run_at) : null;
      if (!d || d < days[0] || d > today) continue;
      for (const c of CHANNELS) { const t = toneOf(r.channel_moods?.[c]); if (t) grid[c][d] = { tone: t, title: `${r.slot || ''} 정리`, at: r.run_at, run: true }; }
    }
    return { days, grid, first };
  }
  // 채널마다 최근 태도와 흐름(다른 태도로 바뀐 순서), 바로 앞 태도
  function seqs(G) {
    const out = {};
    for (const c of CHANNELS) {
      const arr = G.days.map(d => (G.grid[c][d] ? { d, ...G.grid[c][d] } : null)).filter(Boolean);
      const flow = [];
      for (const x of arr) if (!flow.length || flow[flow.length - 1].tone !== x.tone) flow.push(x);
      out[c] = { last: arr[arr.length - 1] || null, prev: arr.length > 1 ? arr[arr.length - 2] : null, flow };
    }
    return out;
  }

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

  function build(o) {
    const today = o.today;
    const G = toneDays(o.toneVideos || o.videos, today, 30, o.runs);
    const Q = seqs(G);
    const week = addDays(today, -6);
    const cur = CHANNELS.map(c => ({ c, x: Q[c].last && Q[c].last.d >= week ? Q[c].last : null }));
    const cnt = { up: 0, mid: 0, dn: 0 };
    for (const { x } of cur) if (x) cnt[SIDE[x.tone]]++;
    const hyo = cur.find(x => x.c === '효친클럽').x;
    const chip = !(cnt.up + cnt.mid + cnt.dn) ? null : cnt.up > cnt.dn + cnt.mid ? [`낙관 쪽 ${cnt.up}곳`, 'up'] : cnt.dn > cnt.up + cnt.mid ? [`신중 쪽 ${cnt.dn}곳`, 'dn'] : cnt.up > cnt.dn ? [`낙관 쪽 ${cnt.up}곳`, 'mid'] : [`엇갈림`, 'mid'];
    // 바뀐 곳: 최근 태도가 바로 앞 태도와 다른 채널
    const moved = CHANNELS.filter(c => Q[c].last && Q[c].prev && Q[c].last.tone !== Q[c].prev.tone && Q[c].last.d >= week)
      .map(c => ({ c, from: Q[c].prev.tone, to: Q[c].last.tone, d: Q[c].last.d }));
    const careful = cur.filter(x => x.x && SIDE[x.x.tone] === 'dn').map(x => x.c);
    const sh = shifts(o.shiftView, o.kospi);
    const sp = splits(o.videos, today, o.kospi, o.weekly);
    // 채널마다 가장 최근에 올라온 영상이나 글(태도가 없어도). 12/8: 한경 당잠사, 메리츠 전망을 '의견 없음'으로 저장해
    // 화면이 태도 있는 5일 전 영상만 보여 줘서 오늘 방송을 안 본 것처럼 읽혔다
    const latest = Object.fromEntries(CHANNELS.map(c => {
      const v = (o.videos || []).filter(x => x.channel === c && x.uploaded_at).reduce((a, b) => (!a || b.uploaded_at > a.uploaded_at ? b : a), null);
      // one: 요약 첫 줄(그 방송의 요지). 길면 자른다
      const one = String(v?.summary || '').split(/\n+/)[0].trim();
      return [c, v ? { d: kday(v.uploaded_at), title: v.title || '', one: one.length > 140 ? one.slice(0, 139) + '…' : one } : null];
    }));
    const head = !chip ? '최근 7일 시장 판단을 낸 채널이 없다'
      : `채널 ${cnt.up + cnt.mid + cnt.dn}곳 중 낙관 쪽 ${cnt.up}곳, 중립 ${cnt.mid}곳, 신중 쪽 ${cnt.dn}곳` + (hyo ? `. 효친클럽은 ${hyo.tone}` : '. 효친클럽은 최근 7일 시장 판단 없음');
    const sideLine = (moved.length ? moved.map(m => `${SHORT[m.c]} ${m.from} → ${m.to}`).join(', ') + '. ' : '최근 7일 태도를 바꾼 곳 없음. ')
      + (careful.length ? `신중이나 경계: ${careful.map(c => SHORT[c]).join(', ')}` : '신중이나 경계로 돌아선 곳은 없다');
    const ups = sh.multi.filter(x => x.dir === 'up').length, dns = sh.multi.length - ups;
    const shiftLine = !sh.multi.length && !sh.single.length ? (sh.pending ? '흐름 변화 판정이 붙은 채널 정리부터 채워진다' : '최근 7일 흐름이 바뀐다고 한 것 없음')
      : (sh.multi.length ? `여러 곳이 같이 말한 것 ${sh.multi.length}개(오른다 ${ups}, 약해진다 ${dns}). ` : '여러 곳이 같이 말한 것은 없다. ')
        + `한 곳만 말한 것 ${sh.single.length}개` + (sh.single.some(x => x.dir === 'down' && x.ch === '효친클럽') ? `, 그중 효친클럽 경고: ${sh.single.filter(x => x.dir === 'down' && x.ch === '효친클럽').map(x => x.name).slice(0, 3).join(', ')}` : '');
    return { today, G, Q, cur, cnt, chip, hyo, moved, careful, head, sideLine, shifts: sh, shiftLine, splits: sp, latest };
  }

  // 예약이 읽는 요약(DASH_SNAPSHOT.channels에 덧붙임): 5번 탭 1층과 2층에 나온 글과 숫자 전부(12/6 대조)
  function snapshot(M) {
    const last7 = M.G.days.slice(-7);
    const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
    const react = r => (!r ? undefined : r.d1 != null ? `코스피 ${md(r.at)} ${r.d1}%, 5일 ${r.d5}%` : r.w4 != null ? `${(r.chart || [])[0] || ''} 4주 ${r.w4}%`.trim() : undefined);
    const mk = m => (!m ? undefined : m.kind === 'kospi' ? `코스피 ${md(m.at)} ${m.d1}%, 5일 ${m.d5}%` : `이번 주 ${m.w1}%, 4주 ${m.w4}%`);
    return {
      head: M.head, chip: M.chip?.[0] || null, sideLine: M.sideLine, shiftLine: M.shiftLine,
      toneDays: Object.fromEntries(CHANNELS.map(c => [c, last7.map(d => M.G.grid[c][d]?.tone || null)])), toneDates: last7,
      toneFlow30d: Object.fromEntries(CHANNELS.map(c => [c, M.Q[c].flow.map(x => `${md(x.d)} ${x.tone}`)])),
      sides: M.cnt, hyoTone: M.hyo?.tone || null, moved: M.moved,
      shiftsMulti: M.shifts.multi.map(x => ({ name: x.name, dir: x.dir, channels: x.channels.map(c => SHORT[c] || c), texts: x.texts, market: react(x.react) })),
      shiftsSingle: M.shifts.single.map(x => ({ name: x.name, dir: x.dir, ch: SHORT[x.ch] || x.ch, text: x.text })),
      splits: M.splits.map(s => ({ name: s.name, n: s.n, pos: s.pos.map(x => `${SHORT[x.ch]} ${md(kday(x.at))}: ${x.t}`), neg: s.neg.map(x => `${SHORT[x.ch]} ${md(kday(x.at))}: ${x.t}`), market: mk(s.mk) })),
      toneRule: '하루 태도 = 그날 채널 정리(yt_runs.channel_moods)가 고른 태도, 없으면 그날 가장 늦게 올라온 영상이나 글이 시장 전체에 대해 권한 것(낙관, 조심스러운 낙관, 중립, 신중, 경계). 판단 없는 방송은 null. toneFlow30d는 30일 칸에서 태도가 바뀐 순서. market은 시장 반응(%)',
    };
  }

  const api = { CHANNELS, ORDER, SHORT, TONES, SIDE, toneOf, toneDays, seqs, shifts, splits, build, snapshot, kday, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChCore = api;
})(this);
