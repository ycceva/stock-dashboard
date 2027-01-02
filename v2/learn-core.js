// ★ 채점과 복기(최종 설계 5.1, 6절, 7절 2번·6번): 지난 예측, 막은 조건의 몫, 자료의 쓰임, 바로 산 경로와 기다린 경로, 고친 것. 계산만 한다. 저장된 판단과 종가에서 매번 다시 낸다
//  없는 값은 0이 아니라 ‘모름’이다. 미발동, 만료, 자료 부족도 한 줄씩 남긴다. 겹치지 않는 대표가 30개가 안 되면 좋고 나쁨을 말하지 않는다
(function (root) {
  'use strict';
  const need = (n, f) => root[n] || (typeof require !== 'undefined' ? require(f) : null), J = need('JudgeCore', './judge-core.js'), P = need('PredictCore', '../predict-core.js'), C = need('CallCore', './call-core.js');
  const arr = x => (Array.isArray(x) ? x : []), num = x => typeof x === 'number' && Number.isFinite(x), r1 = x => Math.round(x * 10) / 10, md = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ''), ko = d => (d ? `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일` : '');
  const WAIT = 20, TERM = 60, CUT = -15, COST = { kr: .3, us: .2 };   // 기다리는 기한(거래일), 주 평가기한 12주(60거래일), 끝내는 규칙 %, 사고파는 비용 %(시작값)
  const after = (m, d, n) => { for (let i = 0; i < n;) { d = J.addDays(d, 1); if (J.open(m, d)) i++; } return d; };
  const CAUSE = ['자료 누락', '해석', '근거의 무게', '시점', '우연'];

  // ── 지난 예측 ──
  function past(predictions, results, fixes) {
    const H = new Map(arr(results).map(r => [r.id, r])), X = new Map(); for (const f of arr(fixes)) if (!f.restored) X.set(f.about, f);
    return arr(predictions).map(p => { const q = P.Q[p.k] || {}, r = H.get(p.id), us = q.ix === 'spx', due = p.px?.d ? after(us ? 'us' : 'kr', p.px.d, p.days) : null, f = X.get(p.id); return { id: p.id, for_date: p.for_date, t: p.name ? `${us ? '미국' : '한국'} ${p.name} 섹터가 ${p.days}거래일 동안 지수보다 낫다` : q.t || p.k, p: p.p, base: p.base, why: p.why, due, hit: r ? r.hit : null, v: r ? +r.v : null, end: r?.end_d || null, restored: !!(p.restored || r?.restored), cause: f?.cause || null, fixed: f ? [f.was, f.now].filter(Boolean).join(' → ') : '', note: f?.note || '', review: f?.review_on || null }; }).sort((a, b) => (a.for_date < b.for_date ? 1 : a.for_date > b.for_date ? -1 : 0));
  }
  //  ‘그럴 확률이 50%를 넘는다’고 말한 쪽이 맞았나가 아니라, 평소보다 높게(낮게) 본 쪽이 맞았나로 적는다. 평소와 같으면 말한 것이 없다
  const right = x => (x.hit == null || x.p === x.base ? null : x.p > x.base ? x.hit === 1 : x.hit === 0);
  const lockedRows = L => { const d = L[0]?.for_date; return L.filter(x => x.for_date === d).map(x => [x.t, `${x.p}% (평소 ${x.base}%)`, x.why || '', x.due ? `${ko(x.due)}${x.hit == null ? '' : x.hit ? ': 일어남' : ': 안 일어남'}` : '']); };
  // 틀렸는데 까닭을 아직 적지 않은 것. 글쓴이가 토요일에 적는다
  const todo = L => L.filter(x => right(x) === false && !x.cause && !x.restored);

  // ── 막은 조건의 몫(5.1). 하루에 1을 막은 것들이 1/k씩. 당일 몫이지 수익 효과가 아니다 ──
  //  토·일·월 아침의 글은 같은 월요일 장을 두고 쓴 것이다. 장 하나에 마지막 글 하나만 센다
  function shares(calls, m = 'kr') {
    const S = {}, n = { days: 0, open: 0, unknown: 0 }, D = new Map(), first = d => { while (!J.open(m, d)) d = J.addDays(d, 1); return d; }; for (const c of arr(calls)) { if (c.late || c.restored || !(m === 'kr' ? c.state?.kr : c.state?.more?.us)?.raw) continue; const k = c.for_date ? first(c.for_date) : D.size, o = D.get(k); if (!o || c.for_date > o.for_date) D.set(k, c); }
    for (const c of D.values()) { const e = m === 'kr' ? c.state.kr : c.state.more.us, r = e.raw; n.days++; if (e.entry === '허용') n.open++; else if (e.entry === '미확정' || r.share == null || !r.by.length) n.unknown++; else for (const k of r.by) { const name = [...arr(e.stops), ...arr(e.conds)].find(x => x.k === k)?.n || k; (S[name] ||= { days: 0, share: 0 }).days++; S[name].share += 1 / r.by.length; } }
    return { ...n, rows: Object.entries(S).map(([k, v]) => ({ n: k, days: v.days, share: r1(v.share) })).sort((a, b) => b.share - a.share) };
  }
  // ── 자료의 쓰임(5절). 전달된 날, 글에 쓴 날, 판정에만 쓴 날 ──
  const RULE = new Set(['kospi60', 'foreign20', 'y10', 'foreignCap', 'sox200', 'credit20', 'drawdown', 'spx200']);
  function used(calls) {
    const M = {}; for (const c of arr(calls)) { const U = new Set(arr(c.audit?.used).map(x => x.k)); for (const k of Object.keys(c.state?.facts || {})) { const x = (M[k] ||= { k, n: C.LABEL[k] || k, days: 0, cited: 0, rule: RULE.has(k) }); x.days++; if (U.has(k)) x.cited++; } }
    const L = Object.values(M).sort((a, b) => b.cited - a.cited || b.days - a.days); return { rows: L, idle: L.filter(x => !x.cited && !x.rule).map(x => x.n) };
  }

  // ── 가상 경로(6.3). 같은 날 바로 산 것과 조건을 기다린 것. 확정한 뒤 처음 거래할 수 있는 날의 종가를 쓴다 ──
  //  대기−즉시의 네 조각. wm 기다린 동안의 지수, w 그동안의 종목, h 늦게 산 뒤 끝까지, M 끝까지의 지수, V 끝까지의 종목(모두 비율). xa·xb는 중도 종료로 달라진 몫, ca·cb는 비용
  function split({ fired, wm, w, h, M, V, xa = 0, xb = 0, ca = 0, cb = 0 }) { const a = fired ? [-wm * (1 + h), -(w - wm) * (1 + h)] : [-M, -(V - M)]; return { market: a[0], stock: a[1], exit: fired ? xb - xa : -xa, cost: fired ? ca - cb : ca, sum: a[0] + a[1] + (fired ? xb - xa + ca - cb : -xa + ca) }; }
  //  px [[날짜, 종가]] 오름차순, ix 지수. limit 이 값 이하로 마감하면 다음 거래일 종가에 산다
  //  latest 가장 최근에 받은 시세의 날짜. 이 종목만 닷새 넘게 값이 없으면 거래정지나 상장폐지일 수 있어 지금까지의 값으로 끝내지 않는다
  function path({ m, from, limit, px, ix, cost = COST[m], latest = null }) {
    const at = (L, d) => { const x = L.find(y => y[0] >= d); return x || null; }, D = arr(px).filter(x => num(x[1]) && x[1] > 0), I = new Map(arr(ix)); if (!D.length) return { st: '자료 부족' }; let d0 = from; while (!J.open(m, d0)) d0 = J.addDays(d0, 1); const a = at(D, d0); if (!a) return { st: '자료 부족' }; if (a[0] !== d0) return { st: '자료 부족', why: `${d0} 종가가 없다` };   // 첫날 값이 없다고 뒤로 미뤄 사지 않는다
    const end = after(m, a[0], TERM), L = D.filter(x => x[0] >= a[0] && x[0] <= end), now = L.at(-1), done = now[0] >= end, next = d => after(m, d, 1), miss = L.slice(1).some((x, k) => x[0] !== next(L[k][0])), stale = latest && latest > after(m, now[0], 5) && !done, exitAt = (s, e) => { for (let k = L.indexOf(s) + 1; k > 0 && k < L.length; k++) if (L[k][1] / s[1] - 1 <= CUT / 100 + 1e-12) return L[Math.min(k + 1, L.length - 1)]; return e; };
    const ret = (s, e) => e[1] / s[1] - 1, go = s => { const e = exitAt(s, now); return { buy: s, sell: e, cut: e !== now || null, r: ret(s, e) - cost / 100, full: ret(s, now) }; }, A = go(a), lastDay = after(m, a[0], WAIT); let b = null, st = null;
    if (!num(limit)) st = '기다릴 값 없음'; else { const k = L.findIndex(x => x[0] <= lastDay && x[1] <= limit); if (k >= 0 && L[k + 1]?.[0] === next(L[k][0])) b = L[k + 1]; st = b ? '조건이 와서 삼' : k >= 0 ? (L[k + 1] ? '자료 부족' : '내일 삼') : now[0] >= lastDay ? '만료. 끝내 안 옴' : '기다리는 중'; }
    const B = b && go(b), idx = d => I.get(d), out = { st, done, from: a[0], px: a[1], now: now[0], days: L.length - 1, a: r1(A.r * 100), cutA: !!A.cut, worst: r1(Math.min(...L.slice(0, L.indexOf(A.sell) + 1).map(x => ret(a, x))) * 100), miss, stale, b: B ? r1(B.r * 100) : null, buyAt: b?.[0] || null, end };
    if (stale) out.st = '시세가 멈춤(거래정지인지 확인 필요)'; if (st === '만료. 끝내 안 옴') out.verdict = `${A.r > 0 ? '놓친 상승' : A.r < 0 ? '피한 하락' : '같음'}${done ? '' : '(잠정)'}`; const M0 = idx(a[0]), M1 = idx(now[0]), Mb = b && idx(b[0]); if (num(M0) && num(M1)) { out.market = r1((M1 / M0 - 1) * 100); if (b ? num(Mb) : st === '만료. 끝내 안 옴') { const q = split({ fired: !!b, wm: b ? Mb / M0 - 1 : 0, w: b ? b[1] / a[1] - 1 : 0, h: b ? B.full : 0, M: M1 / M0 - 1, V: A.full, xa: A.r + cost / 100 - A.full, xb: b ? B.r + cost / 100 - B.full : 0, ca: cost / 100, cb: b ? cost / 100 : 0 }); out.parts = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, r1(v * 100)])); } } return out;
  }
  //  미인주마다 처음 올린 날에 한 번 연다. 20거래일 안에 다시 올린 것은 같은 것이다
  function paths(calls, series, ix) {
    const out = [], open = {}; for (const c of [...arr(calls)].sort((a, b) => (a.for_date < b.for_date ? -1 : 1))) { if (c.late || c.restored) continue; for (const x of arr(c.body?.full?.picks)) { const k = `${x.m}:${x.c}`; if (open[k] && c.for_date <= after(x.m, open[k], WAIT)) continue; open[k] = c.for_date; const b = arr(c.state?.picks).find(y => y.c === x.c && y.m === x.m) || {}, first = J.opensFor(c.for_date).slice(0, 10), limit = x.limit ? +x.limit : null; out.push({ k, n: b.n || x.c, m: x.m, c: x.c, on: c.for_date, limit, act: x.act, up: b.up?.base ?? null, ...path({ m: x.m, from: x.m === 'kr' ? first : c.for_date, limit, px: series?.[k], ix: ix?.[x.m], latest: series?.[`last:${x.m}`] }) }); } } return out.reverse();
  }
  // v2_sets의 px.kr, px.us 줄들 → 종목마다의 종가. 그날 처음 받은 판을 쓴다. 나중에 고쳐진 값으로 지나간 날에 산 것을 만들지 않는다
  function seriesOf(sets) { const R = {}; for (const s of arr(sets)) { const m = /^px\.(kr|us)$/.exec(s.k || '')?.[1]; if (!m) continue; const k = `${m}|${s.d}`; if (!(R[k]?.rev <= s.rev)) R[k] = s; } const out = {}; for (const s of Object.values(R).sort((a, b) => (a.d < b.d ? -1 : 1))) { const m = s.k.slice(3); out[`last:${m}`] = s.d; for (const [c, v] of Object.entries(s.v || {})) if (num(v[0])) (out[`${m}:${c}`] ||= []).push([s.d, v[0]]); } return out; }

  // ── 새 시스템이 날마다 적는 단기 방향(확률 p)의 채점. 그날 그 섹터의 명단 그대로, 20거래일 뒤 종목 수익률의 가운데 값이 지수보다 높았나. 판단 글에 함께 잠겨 있어 따로 잠그지 않는다 ──
  //  같은 섹터는 앞 것의 20거래일이 끝난 뒤의 것만 대표다. 값을 모르는 종목 때문에 답이 갈리면 매기지 않는다
  function shortPast(calls, sets, ser, ix) {
    const out = [], last = {}, sec = {}; for (const s of arr(sets)) { const m = /^px\.(kr|us)$/.exec(s.k || '')?.[1]; if (m && !(sec[`${m}|${s.d}`]?.rev <= s.rev)) sec[`${m}|${s.d}`] = s; }
    for (const c of [...arr(calls)].sort((a, b) => (a.for_date < b.for_date ? -1 : 1))) { if (c.late || c.restored) continue; for (const x of arr(c.body?.full?.short)) {
      const m = x.mk === '미국' ? 'us' : 'kr', d = c.state?.boardAt?.[m]; if (!d) continue; const end = after(m, d, 20), key = `${m}|${x.n}`, rep = !last[key] || d >= last[key]; if (rep) last[key] = end; const I = new Map(arr(ix?.[m])), a = I.get(d), b = I.get(end), M = Object.entries(sec[`${m}|${d}`]?.v || {}).filter(([, p]) => p[6] === x.n && p[9] !== 0), R = M.map(([k, p]) => { const e = arr(ser?.[`${m}:${k}`]).find(y => y[0] === end)?.[1]; return e > 0 ? e / p[0] - 1 : null; }), med = z => { const L = R.map(y => (y == null ? z : y)).sort((p, q) => p - q), h = L.length >> 1; return L.length % 2 ? L[h] : (L[h - 1] + L[h]) / 2; };
      let hit = null; if (a > 0 && b > 0 && R.length >= 3) { const g = b / a - 1, lo = med(-9) > g, hi = med(9) > g; if (lo === hi) hit = lo ? 1 : 0; } out.push({ on: c.for_date, n: x.n, mk: x.mk, dir: x.dir, p: +x.p, due: end, hit, rep, known: R.filter(y => y != null).length, all: R.length }); } } return out.reverse();
  }
  // ── 지난 판단과 견주기: 어제와 무엇이 달라졌나(복기) ──
  function change(now, before) { if (!now || !before) return []; const A = now.state || {}, B = before.state || {}, out = [], p = (n, a, b) => a !== b && a != null && b != null && out.push([n, b, a]); p('할 일', now.body?.act, before.body?.act); p('비중', A.kr?.weight, B.kr?.weight); p('한국에서 새로 사기', A.kr?.entry, B.kr?.entry); p('미국에서 새로 사기', A.more?.us?.entry, B.more?.us?.entry); p('급락 판단', A.kr?.name, B.kr?.name); p('급락 신호', A.crash?.on, B.crash?.on); for (const [n, s] of Object.entries(A.sectors || {})) for (const m of ['kr', 'us']) p(`${n} ${m === 'kr' ? '한국' : '미국'}`, s[m]?.v, B.sectors?.[n]?.[m]?.v); return out; }
  function learn({ calls, predictions, results, votes, fixes, sets }) {
    const L = past(predictions, results, fixes), F = arr(calls), sc = P.score(arr(predictions), arr(results)), V = P.votes(arr(votes), []), ser = seriesOf(sets), ix = { kr: [], us: [] }; for (const c of F) { const k = c.state?.facts?.kospi, u = c.state?.facts?.spx; if (k) ix.kr.push([k.d, k.v]); if (u) ix.us.push([u.d, u.v]); }
    const sh = shortPast(F, sets, ser, ix); return { short: sh, locked: lockedRows(L), past: L, pastTodo: todo(L), grade: { done: sc.all.done, n: sc.all.n, hits: sc.all.hits, brier: sc.rep.brier, base: sc.rep.base, rep: sc.rep.done, res: sc.res }, shares: { kr: shares(F, 'kr'), us: shares(F, 'us') }, used: used(F), paths: paths(F, ser, ix), votes: V.n, changed: change(F[0], F[1]), fixes: arr(fixes) };
  }
  const api = { shortPast, CAUSE, WAIT, TERM, CUT, COST, after, past, right, todo, lockedRows, shares, used, split, path, paths, seriesOf, change, learn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LearnCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
