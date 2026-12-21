// 코드 채점(12/21 사용자 "둘 다 해"): Claude가 고칠 수 없는 가격 채점. 시안 docs/구성안/2026-12-18_자동채점_시안.html
//  - drift: 지금 판정이 시작된 뒤 코스피와 코스닥이 판정과 반대로 크게 갔나(투자의견 맨 위 경고 줄, 관성 끊기)
//  - verdicts: 판정 구간마다 그 사이 지수 등락과 맞음, 빗나감, 무난, 늦음
//  - picks: 주목 종목(picks)을 처음 고른 날부터 지금까지, 같은 기간 지수(국내 코스피나 코스닥, 미국 SPY)보다 나았나
//  - story: 관심종목 이야기가 '이어짐'인데 최근 4주 지수보다 5%p 넘게 뒤처진 종목
// 가격: 지수는 일봉 [[YYYY-MM-DD, 종가]], 종목은 주봉 { dates: [YYYYMMDD], p: [] }(국내 data/weekly.json, 미국 stock_extra).
//  주봉이라 기준은 고른 날 직전 주의 종가다(일봉보다 조금 거칠다). 같은 종목을 여러 날 골라도 처음 고른 날 하나로 센다.
(function (root) {
  const arr = x => (Array.isArray(x) ? x : []);
  const iso = s => (s && s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s);
  const DAY = 86400e3;
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
  const r1 = x => Math.round(x * 10) / 10;
  const pct = (a, b) => (a && b ? r1((b / a - 1) * 100) : null);
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const norm = s => String(s || '').replace(/\s/g, '');
  const TONE = { '비중 확대': 'up', '분할 매수': 'up', '비중 유지': 'mid', '관망': 'mid', '경계': 'dn', '비중 축소': 'dn' };
  const toneOf = s => TONE[Object.keys(TONE).find(k => norm(k) === norm(s))] || 'mid';

  // 시계열 [[날짜, 값]](오름차순)에서 d보다 앞(before) 또는 d까지(on)의 마지막 값
  const before = (S, d) => { for (let i = S.length - 1; i >= 0; i--) if (S[i][0] < d) return S[i]; return null; };
  const on = (S, d) => { for (let i = S.length - 1; i >= 0; i--) if (S[i][0] <= d) return S[i]; return null; };
  // 주봉 { dates, p, src }를 [[YYYY-MM-DD, 종가]]로. 야후 주봉은 날짜가 그 주 월요일이라 금요일(+4일)로 옮긴다
  function weekly(w) {
    if (!w?.dates?.length || !w?.p?.length) return null;
    const shift = w.src === 'yahoo' ? 4 : 0;
    return w.dates.map((d, i) => [addDays(iso(d), shift), w.p[i]]).filter(x => x[1] != null);
  }

  // 매일 의견을 판정 구간으로: [{stance, tone, from, to}] (오래된 것부터)
  function runs(rows) {
    const D = [...new Map(arr(rows).filter(r => r && r.kind === 'daily' && r.stance && r.for_date).sort((a, b) => a.for_date.localeCompare(b.for_date) || String(a.written_at || '').localeCompare(String(b.written_at || ''))).map(r => [r.for_date, r])).values()];
    const out = [];
    for (const r of D) {
      const L = out.at(-1);
      if (L && norm(L.stance) === norm(r.stance)) L.to = r.for_date;
      else out.push({ stance: r.stance, tone: toneOf(r.stance), from: r.for_date, to: r.for_date });
    }
    return out;
  }
  // 구간 [from 아침 직전 종가 → end 아침 직전 종가(없으면 마지막)] 지수 등락
  function move(S, from, end) {
    if (!S?.length) return null;
    const a = before(S, from), b = end ? before(S, end) : S.at(-1);
    return a && b && b[0] > a[0] ? pct(a[1], b[1]) : null;
  }

  // 판정과 시장의 어긋남. 경계, 비중 축소인데 코스피나 코스닥이 +5% 넘게, 비중 확대, 분할 매수인데 −5% 넘게,
  //  비중 유지, 관망인데 ±8% 넘게 갔으면 on. 판정 사흘째부터 본다
  const DRIFT = { dn: 5, up: 5, mid: 8 };
  function drift(rows, ix, today) {
    const cur = runs(rows).at(-1);
    if (!cur || !ix?.kospi?.length || !ix?.kosdaq?.length) return null;
    const ks = move(ix.kospi, cur.from), kq = move(ix.kosdaq, cur.from), days = daysBetween(cur.from, today) + 1;
    if (ks == null || kq == null) return null;
    const t = DRIFT[cur.tone], hi = Math.max(ks, kq), lo = Math.min(ks, kq);
    const against = cur.tone === 'dn' ? hi >= t : cur.tone === 'up' ? lo <= -t : Math.max(Math.abs(ks), Math.abs(kq)) >= t;
    const isOn = days >= 3 && against;
    const why = !isOn ? '' : cur.tone === 'dn' ? ' 판정은 경계인데 시장은 올랐다.' : cur.tone === 'up' ? ' 판정은 사자인데 시장은 내렸다.' : ' 판정은 그대로인데 시장은 크게 움직였다.';
    return { stance: cur.stance, tone: cur.tone, from: cur.from, days, ks, kq, on: isOn,
      text: `${cur.stance} ${days}일째(${md(cur.from)}부터), 그사이 코스피 ${sg(ks)}%, 코스닥 ${sg(kq)}%.${why}` };
  }

  // 판정 구간마다 시장(코스피와 코스닥 평균) 등락으로 매긴다. 경계(dn): −2% 이하 맞음, +3% 이상 빗나감. 사자(up)는 거꾸로.
  //  유지(mid): ±4% 넘게 움직였으면 늦음(판정을 바꿨어야 했다), 아니면 무난. 마지막 구간은 진행 중
  function verdicts(rows, ix) {
    const R = runs(rows);
    return R.map((r, i) => {
      const end = R[i + 1]?.from || null, ks = move(ix?.kospi, r.from, end), kq = move(ix?.kosdaq, r.from, end);
      const m = ks != null && kq != null ? r1((ks + kq) / 2) : ks;
      let label = '자료 없음';
      if (m != null) {
        if (r.tone === 'dn') label = m <= -2 ? '맞음' : m >= 3 ? '빗나감' : '무난';
        else if (r.tone === 'up') label = m >= 2 ? '맞음' : m <= -3 ? '빗나감' : '무난';
        else label = Math.abs(m) > 4 ? '늦음' : '무난';
      }
      return { stance: r.stance, tone: r.tone, from: r.from, to: end ? addDays(end, -1) : null, live: !end, ks, kq, label };
    });
  }

  // 주목 종목에서 종목 꺼내기. v17부터는 items [{mk, c, n}]. 그 전 글("사이버보안(CRWD, NET, 삼성에스디에스)")은 티커와 국내 종목 이름을 찾는다
  // 한글에 붙은 영문(HD현대, SK하이닉스)과 국내 그룹 약칭(LS ELECTRIC)은 미국 티커가 아니다
  const STOP = new Set(['AI', 'HW', 'SW', 'ESS', 'ETF', 'PQC', 'IT', 'US', 'KR', 'MSCI', 'GPU', 'HBM', 'DRAM', 'ARR', 'HD', 'SK', 'LS', 'LG', 'KT', 'CJ', 'GS', 'LX', 'HL', 'DB', 'KB', 'ELECTRIC']);
  function pickItems(p, kr) {
    const items = arr(p?.items).filter(x => x && (x.mk === 'KR' || x.mk === 'US') && x.c).map(x => ({ mk: x.mk, c: String(x.c), n: x.n || x.c }));
    if (items.length) return items;
    const name = String(p?.name || ''), out = [], used = [];
    for (const n of kr?.names || []) {
      let at = name.indexOf(n);
      while (at >= 0 && used.some(([a, b]) => at < b && at + n.length > a)) at = name.indexOf(n, at + 1);
      if (at >= 0) { used.push([at, at + n.length]); out.push({ mk: 'KR', c: kr.code[n], n }); }
    }
    let m; const re = /(?<![가-힣])\b[A-Z]{2,5}\b(?![가-힣])/g, free = i => !used.some(([a, b]) => i >= a && i < b);
    while ((m = re.exec(name))) if (!STOP.has(m[0]) && free(m.index)) out.push({ mk: 'US', c: m[0], n: m[0] });
    return out;
  }
  // 국내 이름표: 긴 이름부터(‘LS ELECTRIC’을 ‘LS’보다 먼저)
  function krIndex(weeklyKr) {
    const S = arr(weeklyKr?.stocks).filter(s => s && s.n && s.c && s.n.length >= 2);
    return { names: S.map(s => s.n).sort((a, b) => b.length - a.length), code: Object.fromEntries(S.map(s => [s.n, s.c])), mkt: Object.fromEntries(S.map(s => [s.c, s.m])) };
  }

  // 종목 하나: 처음 고른 날 직전 주 종가 → 마지막 주봉, 같은 날짜의 지수
  function oneScore(S, B, d) {
    if (!S?.length || !B?.length) return null;
    const a = before(S, d), b = S.at(-1);
    if (!a || !b || b[0] <= a[0]) return null;
    const ba = on(B, a[0]), bb = on(B, b[0]);
    if (!ba || !bb) return null;
    const ret = pct(a[1], b[1]), idx = pct(ba[1], bb[1]);
    return { base: a[0], end: b[0], ret, idx, diff: r1(ret - idx) };
  }
  const median = a => { const b = [...a].sort((x, y) => x - y), k = b.length >> 1; return b.length ? (b.length % 2 ? b[k] : r1((b[k - 1] + b[k]) / 2)) : null; };
  const mean = a => (a.length ? r1(a.reduce((s, x) => s + x, 0) / a.length) : null);

  // 주목 종목 성적. src = { kr: weekly.json, us: {티커: 주봉}, ix: {kospi, kosdaq}, spy: 주봉 }
  function picks(rows, src) {
    const kr = krIndex(src.kr), first = new Map(), noStock = new Set();
    for (const r of arr(rows).filter(r => r && r.kind === 'daily').sort((a, b) => a.for_date.localeCompare(b.for_date))) {
      for (const p of arr(r.body?.picks)) {
        const it = pickItems(p, kr);
        if (!it.length) { noStock.add(p.name); continue; }
        for (const x of it) { const k = `${x.mk}:${x.c}`; if (!first.has(k)) first.set(k, { ...x, d: r.for_date, from: p.name }); }
      }
    }
    const krP = Object.fromEntries(arr(src.kr?.stocks).map(s => [s.c, s]));
    const spy = weekly(src.spy), rowsOut = [], miss = [];
    for (const x of first.values()) {
      let S = null, B = null, bench = '';
      if (x.mk === 'KR') { const s = krP[x.c]; S = s ? weekly({ dates: src.kr.dates, p: s.p }) : null; const q = (s?.m || kr.mkt[x.c]) === 'Q'; B = q ? src.ix?.kosdaq : src.ix?.kospi; bench = q ? '코스닥' : '코스피'; }
      else { S = weekly(src.us?.[x.c]); B = spy; bench = 'S&P500'; }
      const sc = oneScore(S, B, x.d);
      if (sc) rowsOut.push({ ...x, bench, ...sc }); else miss.push(x.n);
    }
    rowsOut.sort((a, b) => b.diff - a.diff);
    const D = rowsOut.map(x => x.diff), part = mk => { const d = rowsOut.filter(x => x.mk === mk).map(x => x.diff); return d.length ? { n: d.length, mean: mean(d) } : null; };
    return { n: rowsOut.length, beat: D.filter(x => x > 0).length, mean: mean(D), median: median(D), kr: part('KR'), us: part('US'),
      rows: rowsOut, miss, noStock: [...noStock], since: rowsOut.length ? rowsOut.reduce((m, x) => (x.d < m ? x.d : m), rowsOut[0].d) : null };
  }

  // 관심종목 이야기와 가격: 가장 최근 주간 기록의 story가 '이어짐'인데 최근 4주 지수보다 5%p 넘게 뒤처진 종목
  function story(follow, weeks, src) {
    const sw = new Map(arr(arr(weeks)[0]?.stock_news).filter(x => x && x.name && x.story).map(x => [x.name, x]));
    const krP = Object.fromEntries(arr(src.kr?.stocks).map(s => [s.c, s])), spy = weekly(src.spy), out = [];
    for (const s of arr(follow?.stocks)) {
      const w = sw.get(s.n);
      if (!w || w.story !== '이어짐') continue;
      let S, B;
      if (s.mk === 'KR') { const k = krP[s.c]; S = k ? weekly({ dates: src.kr.dates, p: k.p }) : null; B = k?.m === 'Q' ? src.ix?.kosdaq : src.ix?.kospi; }
      else { S = weekly(src.us?.[s.c]); B = spy; }
      if (!S || S.length < 5) continue;
      const sc = oneScore(S, B, addDays(S.at(-5)[0], 1));
      if (sc && sc.diff < -5) out.push({ name: s.n, mk: s.mk, c: s.c, ret: sc.ret, idx: sc.idx, diff: sc.diff, why: w.sw || '' });
    }
    return out.sort((a, b) => a.diff - b.diff);
  }

  const api = { runs, move, drift, verdicts, pickItems, krIndex, weekly, oneScore, picks, story, toneOf, DRIFT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ScoreCore = api;
})(this);
