// v2-call의 본체: 읽기 → 비중과 급락 이름으로 본 판정(weigh) → 1차 글 → 보낼 글 → 마지막 글. DB는 store로 받는다(시험에서는 임시 DB).
//  지키는 것: ① 읽은 묶음(upto)과 마감을 서버가 적어 두고 끝까지 그것만 쓴다 ② 점검과 메모 대조를 통과하지 못한 글은 저장하지도, 돌려주지도 않는다. 오류에도 쓴 글을 되풀이하지 않는다
//  ③ 밖으로 보낼 글은 하루에 한 번만 내주고, 받은 쪽(token)만 반박을 마무리한다
//  ④ 시장의 나머지 영역(M market-core), 섹터와 미인주(B pick-core), 전략 페이지의 나머지 글(F full-core)도 같은 마감의 자료로 낸다. X {M, B, F, E}가 없으면 결론 글만 다룬다
export function flow(store, J, K, now, X = null) {
  const today = () => J.kst(now()).slice(0, 10), kind = (d) => (new Date(d + "T00:00:00Z").getUTCDay() === 6 ? "sat" : "day"), rows = (s) => s.rows.map(([k, period, rev, v]) => ({ k, period, rev, v: +v }));
  const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  // 글쓴이가 쓴 글을 내 메모와 맞대어 본다. 메모를 읽지 못하면 통과가 아니라 막힘이다. 관심종목의 이름은 누구나 쓰는 말이라 뺀다. all은 코드가 만든 글(열쇠와 번호 모양만 본다)
  async function privacy(mine, all = []) {
    let N, st, E; try { N = Object.fromEntries((await store.notes()).map((x) => [x.id, x.content || ""])); st = JSON.parse(N.follow).stocks; if (!Array.isArray(st)) throw 0; E = (await store.entries()).flatMap((e) => [e.macro, e.company, e.top_pick]); } catch { return { ok: false, bad: ["내 메모를 읽지 못해 맞대어 보지 못함"] }; }
    // 시스템 자료의 이름, 회사와 섹터의 이름은 내 글이 아니다(이름과 똑같은 줄만). 기사 제목은 빼 주지 않는다: 제목의 일부와 같은 메모가 나갈 수 있다
    const pub = Object.values({ ...J.SRC, ...J.MORE }).flatMap((q) => [q.n, ...q.n.split(/\s+/)]); if (X) for (const x of await store.sets(now())) if (/^px\./.test(x.k)) pub.push(...Object.entries(x.v).flatMap(([c, p]) => [c, p[6], p[7]]));
    return K.guard(mine, [N.op_memo, N.freenote, N.freenote2, ...E, ...st.map((s) => s.memo)], [...st.flatMap((s) => [s.n, s.c, s.s]), ...pub].filter(Boolean), all);   // 대조가 고장 나면 그대로 멈춘다(통과시키지 않는다)
  }
  // 그 마감의 판정 하나로. ai {crash, weight, us {weight, crash}, law}. 돌려준 board는 저장하지 않는다(고른 미인주의 숫자만 state에 남긴다)
  //  sets: 읽을 때 본 기록의 줄. 다시 부를 때는 그때 적어 둔 판(ids)만 읽는다. 시한은 모두 마감(at)으로 잰다. 마무리하는 날로 재면 밤을 넘긴 글의 자료가 달라진다
  const ofSets = async (at, ids) => { if (!X) return []; if (!ids) return await store.sets(at); const L = await store.setsOf(ids); if (L.length !== ids.length) throw new Error("읽을 때의 기록을 다시 찾지 못함"); return L; }, idOf = (x) => `${x.k}|${x.d}|${x.rev}`;
  async function decide(s, at, ai, prev, sets) {
    const R = rows(s), S = J.judge(R, at, ai, prev), day = J.kst(at).slice(0, 10); if (!X) return { S, board: null }; const last = (k) => sets.filter((x) => x.k === k).sort((a, b) => (a.d < b.d || (a.d === b.d && a.rev < b.rev) ? 1 : -1))[0], inv = {}; for (const x of [...sets].sort((a, b) => a.rev - b.rev)) if (x.k === "kr.invest") inv[x.d] = x.v;
    const col = (k) => { const m = new Map(); for (const x of R) if (x.k === k && !(m.get(x.period)?.rev > x.rev)) m.set(x.period, x); return [...m.values()].sort((a, b) => (a.period < b.period ? -1 : 1)); }, tab = (k, n) => { const L = col(k); return { dates: L.map((x) => x.period), series: { [n]: L.map((x) => x.v) } }; }, ex = X.E.dailyAvg(tab("kr.exp", "EXPORT"), tab("kr.y10", "KTB10"));
    const more = X.M.more(R, at, { inv, us: ai.us, law: ai.law === "예" ? true : ai.law === "아니오" ? false : null, exday: ex.dates.map((d, i) => [d, ex.values[i]]) }, prev); Object.assign(S.facts, more.facts); delete more.facts; S.more = more; S.boardAt = {};
    // 시세는 마지막으로 끝난 장의 것만(하루 늦은 것까지), 이익 전망은 닷새, 분기 실적은 보름 안의 것만 쓴다. 없거나 낡았으면 늦음에 적고 후보를 내지 않는다
    const Z = {}, NAME = { sector: "섹터", px: "종목 시세", est: "이익 전망", eps: "이익 전망", fin: "분기 실적", news: "공시와 기사" }; for (const k of ["sector.kr", "sector.us", "px.kr", "px.us", "est.us", "eps.kr", "fin.kr", "fin.us"]) { const x = last(k), [t, m] = k.split("."), price = t === "sector" || t === "px", lo = price ? J.lastSession(m, at, 1) : J.addDays(day, t === "fin" ? -15 : -5), hi = price ? J.lastSession(m, at) : day; if (!x || x.d < lo || x.d > hi) { more.late.push({ k, n: `${m === "kr" ? "한국" : "미국"} ${NAME[t]}`, why: x ? `${x.d} 것이다` : "자료가 없다" }); continue; } Z[k] = x.v; if (t === "px") S.boardAt[m] = x.d; }
    //  공시와 기사는 마감 앞 45일 치를 모은다. 인수·합병은 며칠 지나 기사가 없어져도 끝난 것이 아니다
    for (const m of ["kr", "us"]) { const L = sets.filter((x) => x.k === `news.${m}` && x.d <= day && x.d >= J.addDays(day, -45)), M = {}; if (!L.some((x) => x.d >= J.addDays(day, -4))) more.late.push({ k: `news.${m}`, n: `${m === "kr" ? "한국" : "미국"} ${NAME.news}`, why: L.length ? `${L.map((x) => x.d).sort().at(-1)} 것이다` : "자료가 없다" }); for (const x of L) for (const [c, N] of Object.entries(x.v)) for (const n of N) (M[c] ||= new Map()).set(n[1] + n[2], n); Z[`news.${m}`] = Object.fromEntries(Object.entries(M).map(([c, N]) => [c, [...N.values()].sort((a, b) => (b[0] === "인수·합병") - (a[0] === "인수·합병") || (a[1] < b[1] ? 1 : -1)).slice(0, 8)])); }
    //  국내 후보의 세 주체 20거래일 순매수(억 원). 합치지 않는다
    const FD = Object.keys(inv).sort().slice(-20), flowOf = (c) => FD.length === 20 && FD.every((d) => inv[d][c]) ? [0, 1, 2].map((i) => Math.round(FD.reduce((a, d) => a + inv[d][c][i], 0))) : null;
    const board = X.B.board(Z, S.facts); for (const x of board.pass) if (x.m === "kr") x.flow = flowOf(x.c); S.sectors = board.sectors; return { S, board, fin: { kr: Z["fin.kr"] || {}, us: Z["fin.us"] || {} } };
  }
  // 고른 미인주의 그날 숫자를 state에 남긴다. q 분기 [이름, 매출, 이익률 %, 전망인가]
  function keep(S, board, fin, full) { if (!board) return; S.picks = (full?.picks || []).map((x) => board.pass.find((y) => y.c === x.c && y.m === x.m)).filter(Boolean).map((y) => { const f = fin[y.m][y.c] || {}, q = (L, e) => Object.entries(L || {}).map(([k, v]) => [y.m === "kr" ? `${k.slice(2, 4)}.${Math.ceil(+k.slice(4) / 3)}Q` : k, v[0], v[0] > 0 ? Math.round(v[1] / v[0] * 1000) / 10 : null, ...(e ? [1] : [])]); const { news: _n, ...z } = y; return { ...z, q: [...q(f.q), ...q(f.e, true)] }; }); }
  const ofBody = (b) => ({ crash: b.crash?.name, weight: b.weight, us: b.full?.us ? { weight: b.full.us.weight, crash: b.full.us.crash } : null, law: b.full?.law });
  // 미인주는 토요일에만 새로 뽑는다(최종 설계 8절). 다른 날은 이번 주에 처음 뽑은 것을 잇고, 거르기에서 빠지거나 이야기가 깨진 것을 내리기만 한다. 토요일에 못 뽑았으면 그 뒤 처음 쓰는 날에 뽑는다
  const weekOf = (C, t) => { if (kind(t) === "sat") return null; const sat = J.addDays(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 1) % 7)); return C.filter((c) => c.stage === "final" && c.for_date >= sat && c.for_date < t && c.body?.full?.picks?.length).sort((a, b) => (a.for_date < b.for_date ? -1 : 1))[0]?.body.full.picks || null; };
  const check = (b, S, board, t, C) => { const A = K.audit(b, S, t); if (!b.full || !X) return A; const Z = X.F.audit(b.full, { S, words: K.words(S, b.ext), board, kind: kind(t), week: weekOf(C, t)?.map((x) => `${x.m}:${x.c}`) || null, today: t, entry: { kr: S.kr.entry, us: S.more?.us?.entry } }); return { ...A, ok: A.ok && Z.ok, bad: [...A.bad, ...Z.bad], used: [...A.used, ...Z.used], unused: A.unused.filter((k) => !Z.used.some((u) => u.k === k)), lines: Z.ok ? A.lines : [] }; };
  const tidy = (body) => { const { full, ...rest } = body && typeof body === "object" ? body : {}, c = K.clean(rest); if (full == null) return c; if (!X) return { bad: ["full을 다룰 수 없다"] }; const f = X.F.clean(full); return { v: { ...c.v, full: f.v }, bad: [...c.bad, ...f.bad] }; };
  const prevOf = (C, id) => { if (!id) return null; const p = C.find((c) => c.id === id); if (!p) throw new Error("읽을 때의 지난 글을 다시 찾지 못함"); return p.state; };
  const lastFinal = (C, before) => C.filter((c) => c.stage === "final" && c.for_date < before)[0] || null, stop = (...bad) => ({ ok: false, bad }), from = () => J.addDays(today(), -40), LOST = 30 * 60e3, OLD = "1차 글 뒤에 판정 규칙이 바뀌었다. 그 글은 마무리하지 않는다";
  const sentOf = async (d) => (await store.runs(from())).find((r) => r.step === "send" && r.for_date === d) || null, lost = (s) => Date.parse(now()) - Date.parse(s.at) > LOST;
  //  again: 오늘 글이 끝났어도 다시 읽는다. 연습(draft의 dry)에만 쓴다
  async function read({ again } = {}) {
    const t = today(), [C, R] = await Promise.all([store.calls(from()), store.runs(from())]), d = C.find((c) => c.stage === "draft" && c.rules === J.RULES && c.for_date >= J.addDays(t, -5) && !C.some((f) => f.stage === "final" && f.for_date === c.for_date));
    // 마무리하지 못한 1차 글이 있으면 그것부터 잇는다(밤을 넘겨도). 글은 메모와 다시 맞대어 본 뒤에만 준다. 다른 창이 반박을 받는 중이면 건드리지 않는다
    if (d && !again) {
      const s = R.find((r) => r.step === "send" && r.for_date === d.for_date); if (s && !lost(s)) return { ok: true, busy: "다른 창이 반박을 받는 중이다" };
      const g = await privacy(K.strings(d.body)); return { ok: true, resume: { id: d.id, for_date: d.for_date, next: s ? "final" : "send", ...(s ? { fail: "lost" } : {}), ...(g.ok ? { body: d.body, lines: d.audit.lines } : { hidden: true }) } };
    }
    if (C.some((c) => c.stage === "final" && c.for_date === t) && !again) return { ok: true, done: true };
    if (C.some((c) => c.for_date === t) && !again) return stop(OLD);   // 규칙이 바뀌기 전의 1차 글은 잇지 않는다. 그날은 글이 없는 날로 남는다
    const s = await store.snapshot(null); if (!s.rows.length) return stop("쌓인 자료가 하나도 없다");
    const p = lastFinal(C, t), sets = await ofSets(s.at), { S, board } = await decide(s, s.at, {}, p?.state || null, sets), ref = await store.log(t, "read", true, { upto: s.upto, at: s.at, seen: s.seen, rules: J.RULES, prev: p?.id || null, sets: sets.map(idOf) });
    const col = R.find((r) => r.step === "collect" && r.for_date === t), set = R.find((r) => r.step === "sets" && r.for_date === t), part = (x) => { if (!x) return "오늘 수집한 기록이 없다"; const no = Object.entries(x.detail).filter(([, y]) => y?.ok === false).map(([n]) => n); return x.ok ? `끝남${no.length ? `(못 받은 것: ${no.join(", ")})` : ""}` : `일부 실패: ${no.join(", ")}`; }, g = p && await privacy(K.strings([p.body, p.rebut])), wk = weekOf(C, t), wg = wk && await privacy(K.strings(wk));
    return { ok: true, ref, today: t, kind: kind(t), deadline: J.opensFor(t), collect: part(col), ...(X ? { sets: part(set) } : {}),
      judge: { kr: S.kr, crash: S.crash, memory: S.memory, late: S.late, missing: S.missing, ...(S.more ? { more: S.more } : {}) }, ...(board ? { sectors: board.sectors, picks: board.pass.map(({ value, ...y }) => ({ ...y, value: value.v })), near: board.near } : {}), ...(wk ? { week: wk.map((x) => (wg.ok ? x : { m: x.m, c: x.c })) } : {}), names: Object.fromEntries(Object.entries(S.facts).filter(([k]) => K.LABEL[k]).map(([k, f]) => [k, { 들어갈글: K.words(S, [])[k], 날짜: f.d, ...(K.MEAN[k] ? { 뜻: K.MEAN[k] } : {}) }])),
      last: p && { ...(store.vote ? { vote: { yes: "동의", no: "비동의", dk: "모름" }[await store.vote(p.for_date)] || "답 없음" } : {}), ...(g.ok ? { for_date: p.for_date, lines: p.audit.lines, issue: p.body.issue?.q, crash: p.state.kr.name } : { for_date: p.for_date, hidden: true }) } };
  }
  const readOf = async (ref) => { const r = ref && await store.run(String(ref)).catch(() => null); return r && r.step === "read" && r.for_date === today() ? r : null; }, NOREF = "오늘 읽은 기록(ref)이 없다. 읽기부터 다시 한다";
  // 비중과 급락 이름을 정하면 새로 사기가 어떻게 되는지. 읽기의 판정에는 이 둘이 비어 있어 늘 미확정이나 중단이다. 아무것도 저장하지 않는다
  async function weigh({ ref, weight, crash, us, law }) {
    const r = await readOf(ref), t = today(); if (!r) return stop(NOREF); if (!J.WEIGHTS.includes(weight)) return stop(`비중: ${J.WEIGHTS.join("·")} 가운데 하나`); if (crash && !J.NAMES.includes(crash)) return stop(`급락 판단: ${J.NAMES.join("·")} 가운데 하나`);
    if (r.detail.rules !== J.RULES) return stop(NOREF); const Z = (await decide(await store.snapshot(r.detail.upto), r.detail.at, { crash, weight, us, law }, prevOf(await store.calls(from()), r.detail.prev), await ofSets(r.detail.at, r.detail.sets))).S, S = Z.kr, U = Z.more?.us;
    return { ...(U ? { us: { entry: U.entry, act: K.ALLOW[U.entry].filter((a) => a !== "줄인다" || U.weight === "축소"), weight: U.weight, by: [...U.stops, ...U.conds].filter((x) => U.raw.by.includes(x.k)).map((x) => x.n), ...(U.must !== false && !us?.crash ? { need: "미국 급락 이름을 골라야 한다" } : {}) } } : {}), ok: true, entry: S.entry, act: K.ALLOW[S.entry].filter((a) => a !== "줄인다" || S.weight === "축소"), weight: S.weight, by: [...S.stops, ...S.conds].filter((x) => S.raw.by.includes(x.k)).map((x) => x.n), ...(S.moved ? { moved: S.moved } : {}), ...(!crash && (S.must !== false || S.prevName === "무너지는 중") ? { need: "급락 이름을 골라야 한다" } : {}) };
  }
  //  dry: 점검만 하고 저장하지 않는다. 걸린 까닭과, 통과하면 저장될 모습(call)을 돌려준다
  async function draft({ ref, body, prompt, dry }) {
    const r = await readOf(ref), t = today(); if (!r || r.detail.rules !== J.RULES) return stop(NOREF); if (!/^\d{4}-\d\d-\d\d\.\d{1,2}$/.test(String(prompt ?? ""))) return stop("지시문의 판(prompt)이 없다");
    const C = await store.calls(from()); if (C.some((c) => c.for_date === t) && !dry) return stop("오늘의 1차 글이 이미 있다. 읽기를 다시 불러 이어서 한다"); const c = tidy(body ?? {}); if (c.bad.length) return stop(...new Set(c.bad)); const b = c.v;
    const s = await store.snapshot(r.detail.upto), { S, board, fin } = await decide(s, r.detail.at, ofBody(b), prevOf(C, r.detail.prev), await ofSets(r.detail.at, r.detail.sets)), A = check(b, S, board, t, C); keep(S, board, fin, b.full); S.inputs = { upto: s.upto, sets: r.detail.sets || [], prev: r.detail.prev ?? null }; if (!A.ok) return stop(...A.bad);
    const g = await privacy(K.strings(b), K.strings(A.lines)); if (!g.ok) return stop(...g.bad.map((x) => `저장하지 않음: ${x}`));
    if (dry) return { ok: true, dry: true, lines: A.lines, call: { id: `${t}|dry`, for_date: t, kind: kind(t), stage: "final", late: false, restored: false, state: S, body: b, audit: A, rebut: null } };
    const o = await store.save({ for_date: t, kind: kind(t), stage: "draft", upto: s.upto, cutoff: r.detail.at, seen_at: r.detail.seen, trade_at: J.nextOpen(now()), opens: J.opensFor(t), rules: S.rules, prompt, state: S, body: b, audit: A });
    return o.had ? stop("오늘의 1차 글이 이미 있다. 읽기를 다시 불러 이어서 한다") : { ok: true, id: `${t}|${kind(t)}|draft`, late: o.late, lines: A.lines };
  }
  const open = async (id) => { const C = await store.calls(from()), d = C.find((c) => c.id === id && c.stage === "draft"); return { C, d, f: d && C.find((c) => c.stage === "final" && c.for_date === d.for_date) }; };
  // 보낼 글. 검사를 통과해야 하루 한 번의 권리를 쓴다. 답을 잃어버렸어도 다시 내주지 않는다
  async function send({ id }) {
    const { d, f } = await open(id); if (!d) return stop("그 1차 글이 없다"); if (f) return stop("이미 마무리한 글이다"); if (d.rules !== J.RULES) return stop(OLD); const was = await sentOf(d.for_date); if (was) return lost(was) ? { ok: false, fail: "lost" } : { ok: false, busy: "다른 창이 반박을 받는 중이다" };
    const text = K.outgoing(d.body, d.state, d.audit.lines, d.body.full && X ? X.F.outgoing(d.body.full, K.words(d.state, d.body.ext)) : []), g = d.restored ? { ok: false } : await privacy(K.strings(d.body), [text]); if (!g.ok) { await store.log(d.for_date, "block", false, { id }); return { ok: false, fail: "blocked" }; }   // 되돌린 글은 이미 보냈는지 알 수 없어 보내지 않는다
    const h = await sha(text), token = await store.log(d.for_date, "send", true, { id, sha: h }); return token ? { ok: true, text, sha: h, token } : { ok: false, busy: "다른 창이 반박을 받는 중이다" };
  }
  async function final({ id, token, body, rebut, did }) {
    const { C, d, f } = await open(id); if (!d) return stop("그 1차 글이 없다"); if (f) return { ok: true, had: true, late: f.late }; if (d.rules !== J.RULES) return stop(OLD);
    const keep0 = body == null, c = keep0 ? { v: d.body, bad: [] } : tidy(body); if (c.bad.length) return stop(...new Set(c.bad)); const b = c.v, same = K.canon(b) === K.canon(d.body);
    const s = await store.snapshot(d.upto), t = d.for_date, I = d.state.inputs || {}, { S, board, fin } = await decide(s, d.cutoff, ofBody(b), prevOf(C, I.prev ?? null), await ofSets(d.cutoff, I.sets)), A = check(b, S, board, t, C), R = K.settle(d.body, b, rebut, did);
    keep(S, board, fin, b.full); S.inputs = d.state.inputs; if (d.body.full && !b.full) return stop("1차에 있던 full이 빠졌다. 고치지 않은 칸도 그대로 넣는다"); if (!A.ok || R.bad.length) return stop(...A.bad, ...R.bad);
    // 바뀐 글과 새로 들어온 글만 다시 맞대어 본다. 1차 그대로면 이미 통과한 글이고 밖으로 나가지 않으므로, 그 뒤에 쓴 메모와 겹쳐도 마무리는 된다
    const g = await privacy([...(same ? [] : K.strings(b)), ...(R.rebut.fail ? [] : K.strings(R.rebut))], same ? [] : K.strings(A.lines)); if (!g.ok && !(same && R.rebut.fail)) return stop(...g.bad.map((x) => `저장하지 않음: ${x}`));
    const o = await store.save({ for_date: t, kind: d.kind, stage: "final", upto: d.upto, cutoff: d.cutoff, seen_at: d.seen_at, trade_at: J.nextOpen(now()), opens: d.opens, rules: S.rules, prompt: d.prompt, state: S, body: same ? d.body : b, audit: A, rebut: R.rebut, token: token == null ? null : String(token) });
    return { ok: true, had: o.had, late: o.late, entry: S.kr.entry, act: b.act, late_data: [...S.late, ...(S.more?.late || [])].map((x) => x.n) };
  }
  // 복기: 틀린 것의 까닭과 고친 것을 예측에 잇는다(6.1). 원칙 후보(6.3)는 글쓴이가 올리고 채택은 사용자가 한다
  const CAUSE = ["자료 누락", "해석", "근거의 무게", "시점", "우연"], txt = (x, n = 5) => typeof x === "string" && x.trim().length >= n && x.length <= 600;
  async function fix({ about, cause, note, was = "", now: to = "", review_on }) {
    const t = today(); if (!txt(about, 3) || !CAUSE.includes(cause) || !txt(note)) return stop(`about(예측의 id), cause(${CAUSE.join("·")}), note(까닭)를 모두 적는다`); if (cause !== "우연" && (!txt(to) || !/^\d{4}-\d\d-\d\d$/.test(review_on || "") || review_on <= t)) return stop("무엇을 어떻게 고쳤는지(now)와 다시 볼 날(review_on)을 적는다. 우연이면 고치지 않는다"); if (cause === "우연" && to) return stop("우연이면 고치지 않는다");
    const g = await privacy([note, was, to]); if (!g.ok) return stop(...g.bad); const o = await store.fix({ about, cause, note: note.trim(), was: String(was).trim(), now: String(to).trim(), review_on: to ? review_on : null }); return { ok: true, had: o.had };
  }
  async function rule({ text, when, act, except, evidence, counter }) { const L = [text, when, act, except, evidence, counter]; if (!L.every((x) => txt(x))) return stop("text, when(적용 상황), act(할 일), except(예외), evidence(근거), counter(반례)를 모두 적는다"); const g = await privacy(L); if (!g.ok) return stop(...g.bad); return { ok: true, ...(await store.rule({ text, when, act, except, evidence, counter })) }; }
  //  틀렸는데 까닭이 아직 없는 예측. 평소보다 높게(낮게) 본 쪽이 틀린 것만
  async function todo() { const [P, R, F] = await Promise.all([store.preds(), store.results(), store.fixes()]), H = new Map(R.map((r) => [r.id, r])), has = new Set(F.map((f) => f.about)); return { ok: true, list: P.filter((p) => { const r = H.get(p.id); return r && !p.restored && !r.restored && p.p !== p.base && (p.p > p.base) !== (r.hit === 1) && !has.has(p.id); }).map((p) => ({ about: p.id, k: p.k, name: p.name, p: p.p, base: p.base, why: p.why, hit: H.get(p.id).hit, v: H.get(p.id).v })) }; }
  const DO = { read, weigh, draft, send, final, todo, fix, rule };
  return async (b) => (Object.hasOwn(DO, b?.do) ? await DO[b.do](b) : stop("모르는 일"));
}
