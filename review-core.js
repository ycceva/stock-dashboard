// ★ 투자의견 채점 (12/26, 옛 score-core.js를 대신함). 화면이 열릴 때마다 가격으로 새로 계산하고 어디에도 저장하지 않는다.
//  그래서 투자의견을 쓰는 Claude도, 반박 담당 Claude도 성적을 고칠 수 없다. 반박 담당이 저장하는 것은 글뿐(표 op_reviews).
//  넷을 본다: 지수 판정(판정이 이어진 구간마다), 돈이 가는 곳(테마를 고른 날부터), 주목 종목, 판단이 바뀌는 조건(다 맞았는데 언제 바꿨나).
//  재는 값은 의견이 나온 뒤 처음 나오는 종가다. 그 전 종가로는 아무도 살 수 없다(12/30: 국내 보안이 살 수 있던 값으로는 +3.0%인데 전날 종가로는 +19.7%로 보였다).
//  추천 하나가 한 건이고 크기는 모두 같다. 산 값에서 −15%로 마감하면 그 건은 끝나고, 그 뒤에 다시 고르면 새 건이다(12/30 사용자).
// 재료: ops 매일 의견, ix { kospi, kosdaq } 일봉 [[YYYY-MM-DD, 종가]], day data/fish_day.json, fish data/fish.json(종목 이름과 섹터)
(function (root) {
  const arr = x => (Array.isArray(x) ? x : []);
  const iso = s => (s && s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s);
  const DAY = 86400e3, WINDOW = 28, EARLY = 5;   // 최근 4주. 판정이 이어지는 중인데 거래일 닷새가 안 됐으면 맞고 틀림을 매기지 않는다
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const span = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
  const r1 = x => Math.round(x * 10) / 10, pct = (a, b) => r1((b / a - 1) * 100);
  const norm = s => String(s || '').replace(/\s/g, '');
  const TONE = { '비중 확대': 'up', '분할 매수': 'up', '비중 유지': 'mid', '관망': 'mid', '경계': 'dn', '비중 축소': 'dn' };
  const STANCES = Object.keys(TONE), toneOf = s => TONE[STANCES.find(k => norm(k) === norm(s))] || 'mid';
  const median = a => { const b = [...a].sort((x, y) => x - y), k = b.length >> 1; return b.length ? (b.length % 2 ? b[k] : r1((b[k - 1] + b[k]) / 2)) : null; };

  // 하루에 하나씩, 오래된 것부터
  function dailies(ops) {
    const M = new Map();
    for (const r of arr(ops).filter(r => r && r.kind === 'daily' && r.for_date && r.stance).sort((a, b) => a.for_date.localeCompare(b.for_date) || String(a.written_at || '').localeCompare(String(b.written_at || '')))) M.set(r.for_date, r);
    return [...M.values()];
  }
  // from 아침 뒤 첫 종가 → end 아침 뒤 첫 종가(없거나 아직 안 왔으면 마지막). n은 그사이 거래일 수
  function move(S, from, end) {
    if (!S?.length) return null;
    const at = d => S.findIndex(x => x[0] >= d), a = at(from), e = end ? at(end) : -1, b = e < 0 ? S.length - 1 : e;
    return a >= 0 && b > a ? { pct: pct(S[a][1], S[b][1]), raw: (S[b][1] / S[a][1] - 1) * 100, n: b - a } : null;   // pct 보이는 값, raw 판정에 쓰는 값
  }
  // 지수: 국내는 코스피와 코스닥 평균, 미국은 S&P500(SPY)
  function bench(mk, src, from, end) {
    if (mk === 'US') return move(series(src.day, 'US', 'SPY'), from, end)?.pct ?? null;
    const a = move(src.ix?.kospi, from, end), b = move(src.ix?.kosdaq, from, end);
    return a && b ? r1((a.pct + b.pct) / 2) : (a || b)?.pct ?? null;
  }
  function series(day, mk, c) {
    const T = day?.[mk === 'US' ? 'us' : 'kr'], v = T?.c?.[c];
    return v ? T.d.map((d, i) => [iso(d), v[i]]).filter(x => x[1] != null) : null;
  }

  // 1) 지수 판정: 같은 판정이 이어진 구간마다. 경계(dn)는 −2% 이하 맞음, +2% 이상 빗나감(놓친 상승도 손실과 같은 크기로 잰다. 1/1 사용자). 사자(up)는 거꾸로. 유지(mid)는 ±4% 넘게 움직였으면 늦음
  function runs(D) {
    const out = [];
    for (const r of D) {
      const L = out.at(-1);
      if (L && norm(L.stance) === norm(r.stance)) L.last = r.for_date; else out.push({ stance: r.stance, tone: toneOf(r.stance), from: r.for_date, last: r.for_date });
    }
    return out;
  }
  function stances(D, ix, today) {
    const R = runs(D);
    return R.map((r, i) => {
      const end = R[i + 1]?.from || null, a = move(ix?.kospi, r.from, end), b = move(ix?.kosdaq, r.from, end), m = a && b ? Math.round((a.raw + b.raw) / 2 * 1e6) / 1e6 : null;   // 정확히 2%가 소수 오차로 모자라 보이지 않게
      let v = '아직 이름';
      if (m != null && (end || a.n >= EARLY)) v = r.tone === 'dn' ? (m <= -2 ? '맞음' : m >= 2 ? '빗나감' : '무난') : r.tone === 'up' ? (m >= 2 ? '맞음' : m <= -2 ? '빗나감' : '무난') : Math.abs(m) > 4 ? '늦음' : '무난';
      return { stance: r.stance, tone: r.tone, from: r.from, to: end ? addDays(end, -1) : null, days: span(r.from, end || addDays(today, 1)), n: a?.n || 0, ks: a?.pct ?? null, kq: b?.pct ?? null, v };
    }).filter(r => !r.to || r.to >= addDays(today, -WINDOW));
  }

  // 2) 돈이 가는 곳: 테마마다 같은 쪽 판정이 이어진 구간. 테마 성적은 어장에 있는 그 섹터 종목들의 가운데 값.
  //  주도와 주도 시작은 지수보다 1%p 넘게 나아야, 꺾임과 소외는 1%p 넘게 뒤처져야 맞음. 빠진 날은 판정이 그대로인 것으로 보고, 이레 넘게 안 나오면 끝난 것으로 본다
  const SIDE = { '주도': 'up', '주도 시작': 'up', '꺾임': 'dn', '소외': 'dn' };
  function basket(src, mk, sec, from, end) {
    const V = arr(src.fish?.[mk === 'US' ? 'us' : 'kr']?.fish).filter(f => f.in && f.sec === sec).map(f => move(series(src.day, mk, f.c), from, end)).filter(Boolean);
    return V.length ? { ret: median(V.map(x => x.pct)), count: V.length, n: Math.max(...V.map(x => x.n)) } : null;
  }
  function themes(D, src, today) {
    const open = new Map(), out = [];
    const close = (k, end) => { out.push({ ...open.get(k), end }); open.delete(k); };
    for (const r of D) {
      const seen = new Set();
      for (const l of arr(r.body?.top?.lead)) {
        const side = SIDE[l?.v]; if (!side || !l.name) continue;
        const mk = l.mk === 'US' ? 'US' : 'KR', k = `${mk}:${l.name}`; if (seen.has(k)) continue; seen.add(k);
        if (open.has(k) && open.get(k).side !== side) close(k, r.for_date);
        if (open.has(k)) Object.assign(open.get(k), { v: l.v, last: r.for_date }); else open.set(k, { name: l.name, mk, side, v: l.v, from: r.for_date, last: r.for_date });
      }
      for (const [k, o] of [...open]) if (span(o.last, r.for_date) > 7) close(k, addDays(o.last, 1));
    }
    for (const o of open.values()) out.push({ ...o, end: null });
    return out.filter(o => !o.end || o.end >= addDays(today, -WINDOW)).map(o => {
      const B = basket(src, o.mk, o.name, o.from, o.end), idx = bench(o.mk, src, o.from, o.end); if (!B || idx == null) return null;
      const diff = r1(B.ret - idx), good = o.side === 'up' ? diff : -diff;
      return { name: o.name, mk: o.mk, v: o.v, side: o.side, from: o.from, to: o.end ? addDays(o.end, -1) : null, ret: B.ret, count: B.count, n: B.n, idx, diff, res: !o.end && B.n < EARLY ? '아직 이름' : good >= 1 ? '맞음' : good <= -1 ? '빗나감' : '비슷함' };
    }).filter(Boolean).sort((a, b) => b.from.localeCompare(a.from) || (a.side === b.side ? 0 : a.side === 'up' ? -1 : 1));
  }

  // 산 값에서 −15%로 처음 마감한 날. 없으면 null
  const STOP = -15;
  function stopAt(S, from) { const a = (S || []).findIndex(x => x[0] >= from); if (a < 0) return null; for (let i = a + 1; i < S.length; i++) if (pct(S[a][1], S[i][1]) <= STOP) return S[i][0]; return null; }

  // 3) 주목 종목: 좋게 본 것만, 최근 4주 안에 처음 고른 날부터. 같은 종목을 여러 날 골라도 하나로 센다(−15%로 끝난 뒤 다시 고른 것만 새 건)
  //  items [{mk, c, n}]가 없던 때(12/21까지)의 글은 이름에서 어장 종목을 찾는다. 한글에 붙은 영문(HD현대, SK하이닉스)과 낱말 AI는 미국 티커가 아니다
  function pickItems(p, fish) {
    const own = arr(p?.items).filter(x => x && (x.mk === 'KR' || x.mk === 'US') && x.c).map(x => ({ mk: x.mk, c: String(x.c), n: x.n || x.c }));
    if (own.length) return own;
    let t = String(p?.name || ''); const out = [];
    for (const f of [...arr(fish?.kr?.fish)].sort((a, b) => b.n.length - a.n.length)) if (f.n.length > 1 && t.includes(f.n)) { out.push({ mk: 'KR', c: f.c, n: f.n }); t = t.split(f.n).join(' '); }
    const us = new Set(arr(fish?.us?.fish).map(f => f.c));
    for (const m of t.matchAll(/(?<![가-힣A-Z])[A-Z]{2,5}(?![가-힣A-Z])/g)) if (m[0] !== 'AI' && us.has(m[0])) out.push({ mk: 'US', c: m[0], n: m[0] });
    return out;
  }
  function picks(D, src, today) {
    const first = new Map(), none = new Set();
    for (const r of D) for (const p of arr(r.body?.picks)) {
      if (p?.tone !== 'up') continue;
      const it = pickItems(p, src.fish);
      if (!it.length && r.for_date >= addDays(today, -WINDOW)) none.add(String(p.name || '').replace(/\s*\(.*$/, ''));
      for (const x of it) {
        const k = `${x.mk}:${x.c}`, L = first.get(k) || [], last = L.at(-1); if (!L.length) first.set(k, L);
        if (!last || (last.stop && last.stop < r.for_date)) L.push({ ...x, d: r.for_date, stop: stopAt(series(src.day, x.mk, x.c), r.for_date) });
      }
    }
    const L = [...first.values()].flat().filter(x => x.d >= addDays(today, -WINDOW)).map(x => {
      const m = move(series(src.day, x.mk, x.c), x.d, x.stop), idx = bench(x.mk, src, x.d, x.stop);
      if (!m || idx == null) return null;
      return { ...x, ret: m.pct, idx, diff: r1(m.pct - idx), days: m.n };
    }).filter(Boolean).sort((a, b) => b.diff - a.diff);
    const old = L.filter(x => x.stop || x.days >= EARLY), beat = old.filter(x => x.diff > 0).length;
    return { n: L.length, old: old.length, beat, stops: L.filter(x => x.stop).length, median: median(old.map(x => x.diff)), rows: L, none: [...none],
      res: old.length < 5 ? '아직 이름' : beat * 5 >= old.length * 3 ? '잘 고름' : beat * 5 <= old.length * 2 ? '못 고름' : '반반' };
  }

  // 4) 판단이 바뀌는 조건: 조건마다 ✓/○(items)가 있는 의견만 본다.
  //  late 다 맞았는데 판정을 안 바꾼 날, flips 판정을 바꾼 날과 그 전날 조건이 몇 개 맞아 있었나, moved 같은 판정인데 조건 글이 까닭 없이 바뀐 날
  function conds(D, src, today) {
    const items = c => arr(c?.items).filter(i => i && i.t), to = c => STANCES.find(s => norm(c.label).includes(norm(s)));
    const key = r => arr(r.body?.conds).filter(c => items(c).length).map(c => norm(c.label) + ':' + items(c).map(i => norm(i.t)).sort().join('|')).sort().join('/');
    const S = D.filter(r => arr(r.body?.conds).some(c => items(c).length)), late = [], flips = [], moved = [];
    S.forEach((r, i) => {
      if (r.for_date < addDays(today, -WINDOW)) return;
      for (const c of arr(r.body.conds)) { const t = to(c), L = items(c); if (t && L.length && L.every(x => x.ok === true) && norm(t) !== norm(r.stance)) { const p = late.find(x => x.to === t && span(x.last, r.for_date) === 1); if (p) p.last = r.for_date, p.days++; else late.push({ to: t, from: r.for_date, last: r.for_date, days: 1 }); } }
      const p = S[i - 1]; if (!p || span(p.for_date, r.for_date) !== 1) return;
      if (norm(p.stance) !== norm(r.stance)) { const c = arr(p.body.conds).find(c => norm(to(c)) === norm(r.stance) && items(c).length), L = items(c); flips.push({ d: r.for_date, from: p.stance, to: r.stance, done: L.filter(x => x.ok === true).length, all: L.length }); }
      else if (key(p) !== key(r) && !arr(r.body.conds).some(c => c?.chg)) moved.push(r.for_date);
    });
    for (const l of late) l.cost = bench('KR', src, l.from, l.last < D.at(-1).for_date ? addDays(l.last, 1) : null);
    return { since: S[0]?.for_date || null, days: S.length, late, flips, moved,
      res: !S.length ? '자료 없음' : late.length ? '안 지킴' : flips.some(f => f.all && f.done < f.all) ? '먼저 바꿈' : flips.length ? '지킴' : moved.length ? '기준이 바뀜' : '켜진 적 없음' };
  }

  // 5) 확률: 의견이 적은 확률이 말한 만큼 맞았나. 지수 둘은 body.fc [{k, p, why}], 종목은 picks의 p(20거래일 뒤 지수보다 나을 확률 %)
  //  지수는 날마다 거의 같은 말이라 한 주에 첫 의견 하나만 센다. 기한이 되기 전에는 세지 않는다(10% 하락은 닿은 날 바로 맞음).
  //  brier는 (확률 − 결과)²의 평균으로 작을수록 좋고, base는 늘 과거 비율만 말했을 때의 값이다. 서른 건이 안 되면 "아직 이름"
  const FC = { drop10: { days: 40, base: 16, t: '40거래일 안에 코스피가 10% 넘게 빠진다' }, up20: { days: 20, base: 62, t: '20거래일 뒤 코스피가 지금보다 높다' }, pick: { days: 20, base: 50, t: '20거래일 뒤 지수보다 낫다' } };
  const okP = p => typeof p === 'number' && p >= 0 && p <= 100;
  const weekOf = d => { const t = new Date(d + 'T00:00:00Z'); return addDays(d, -((t.getUTCDay() + 6) % 7)); };
  function probs(D, src) {
    const K = src.ix?.kospi || [], out = [], wk = new Set(), seen = new Set();
    for (const r of D) {
      for (const f of arr(r.body?.fc)) {
        const c = FC[f?.k], id = `${f?.k}|${weekOf(r.for_date)}`; if (!c || f.k === 'pick' || !okP(f.p) || wk.has(id)) continue; wk.add(id);
        const a = K.findIndex(x => x[0] >= r.for_date), W = a < 0 ? [] : K.slice(a + 1, a + 1 + c.days), full = W.length === c.days;
        const hit = f.k === 'drop10' ? (W.some(x => pct(K[a][1], x[1]) <= -10) ? 1 : full ? 0 : null) : full ? +(W.at(-1)[1] > K[a][1]) : null;
        out.push({ d: r.for_date, k: f.k, p: f.p, hit, base: c.base });
      }
      for (const p of arr(r.body?.picks)) if (p?.tone === 'up' && okP(p.p)) for (const x of pickItems(p, src.fish)) {
        const id = `${x.mk}:${x.c}`; if (seen.has(id)) continue; seen.add(id);
        const S = series(src.day, x.mk, x.c) || [], a = S.findIndex(y => y[0] >= r.for_date), e = a < 0 ? null : S[a + FC.pick.days], idx = e && bench(x.mk, src, r.for_date, e[0]);
        out.push({ d: r.for_date, k: 'pick', n: x.n, p: p.p, hit: e && idx != null ? +(pct(S[a][1], e[1]) > idx) : null, base: FC.pick.base });
      }
    }
    const done = out.filter(x => x.hit != null), avg = f => (done.length ? Math.round(done.reduce((s, x) => s + f(x), 0) / done.length * 1000) / 1000 : null), sq = k => x => (x[k] / 100 - x.hit) ** 2;
    return { n: out.length, done: done.length, brier: avg(sq('p')), base: avg(sq('base')), rows: out, res: done.length < 30 ? '아직 이름' : avg(sq('p')) < avg(sq('base')) ? '과거 비율보다 나음' : '과거 비율보다 못함' };
  }

  function build(ops, src, today) {
    const D = dailies(ops).filter(r => r.for_date <= today);
    if (!D.length || !src.ix?.kospi?.length) return null;
    const st = stances(D, src.ix, today), has = src.day && src.fish;
    return { asOf: src.ix.kospi.at(-1)[0], stances: st, now: st.at(-1) || null, themes: has ? themes(D, src, today) : [], picks: has ? picks(D, src, today) : null, conds: conds(D, src, today), probs: probs(D, src) };
  }

  // ── 반박 담당이 저장한 글(op_reviews): body { headline, own {v, why}, rebut [{said, d, but, proof}], fixes [{id, no, t, why, how, from, until, state, result}] }
  //  화면에는 산 고칠 점의 no(반박 한 줄)와 t(고칠 점 한 줄)만 나온다. fixes는 지금까지의 고칠 점 전체에서 산 것과 최근에 끝난 것. state: live(산 것), good(효과 있어 끝냄), bad(효과 없어 버림)
  const latest = rows => arr(rows).filter(r => r && r.for_date && r.body).sort((a, b) => b.for_date.localeCompare(a.for_date))[0] || null;
  const liveFixes = row => arr(row?.body?.fixes).filter(f => f && f.id && f.t && f.state === 'live').slice(0, 3);
  // 투자의견이 고칠 점마다 날마다 남긴 답(body.fixes [{id, did, t}])을 센다
  function answers(id, ops, from) {
    const L = dailies(ops).filter(r => !from || r.for_date > from).map(r => ({ d: r.for_date, x: arr(r.body?.fixes).find(f => f && f.id === id) })), n = k => L.filter(l => l.x?.did === k).length;
    return { days: L.length, did: n('반영'), na: n('해당 없음'), no: n('반영 안 함'), silent: L.filter(l => !l.x).length, last: L.filter(l => l.x).at(-1) || null };
  }

  const api = { build, dailies, move, stopAt, probs, FC, runs, stances, themes, picks, pickItems, conds, latest, liveFixes, answers, toneOf, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReviewCore = api;
})(this);
