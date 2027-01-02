// v2-call의 본체: 읽기 → 비중과 급락 이름으로 본 판정(weigh) → 1차 글 → 보낼 글 → 마지막 글. DB는 store로 받는다(시험에서는 임시 DB).
//  지키는 것: ① 읽은 묶음(upto)과 마감을 서버가 적어 두고 끝까지 그것만 쓴다 ② 점검과 메모 대조를 통과하지 못한 글은 저장하지도, 돌려주지도 않는다. 오류에도 쓴 글을 되풀이하지 않는다
//  ③ 밖으로 보낼 글은 하루에 한 번만 내주고, 받은 쪽(token)만 반박을 마무리한다
export function flow(store, J, K, now) {
  const today = () => J.kst(now()).slice(0, 10), kind = (d) => (new Date(d + "T00:00:00Z").getUTCDay() === 6 ? "sat" : "day"), rows = (s) => s.rows.map(([k, period, rev, v]) => ({ k, period, rev, v: +v }));
  const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  // 글쓴이가 쓴 글을 내 메모와 맞대어 본다. 메모를 읽지 못하면 통과가 아니라 막힘이다. 관심종목의 이름은 누구나 쓰는 말이라 뺀다. all은 코드가 만든 글(열쇠와 번호 모양만 본다)
  async function privacy(mine, all = []) {
    let N, st, E; try { N = Object.fromEntries((await store.notes()).map((x) => [x.id, x.content || ""])); st = JSON.parse(N.follow).stocks; if (!Array.isArray(st)) throw 0; E = (await store.entries()).flatMap((e) => [e.macro, e.company, e.top_pick]); } catch { return { ok: false, bad: ["내 메모를 읽지 못해 맞대어 보지 못함"] }; }
    return K.guard(mine, [N.op_memo, N.freenote, N.freenote2, ...E, ...st.map((s) => s.memo)], st.flatMap((s) => [s.n, s.c, s.s]), all);   // 대조가 고장 나면 그대로 멈춘다(통과시키지 않는다)
  }
  const lastFinal = (C, before) => C.filter((c) => c.stage === "final" && c.for_date < before)[0] || null, stop = (...bad) => ({ ok: false, bad }), from = () => J.addDays(today(), -40), LOST = 30 * 60e3, OLD = "1차 글 뒤에 판정 규칙이 바뀌었다. 그 글은 마무리하지 않는다";
  const sentOf = async (d) => (await store.runs(from())).find((r) => r.step === "send" && r.for_date === d) || null, lost = (s) => Date.parse(now()) - Date.parse(s.at) > LOST;
  async function read() {
    const t = today(), [C, R] = await Promise.all([store.calls(from()), store.runs(from())]), d = C.find((c) => c.stage === "draft" && c.rules === J.RULES && c.for_date >= J.addDays(t, -5) && !C.some((f) => f.stage === "final" && f.for_date === c.for_date));
    // 마무리하지 못한 1차 글이 있으면 그것부터 잇는다(밤을 넘겨도). 글은 메모와 다시 맞대어 본 뒤에만 준다. 다른 창이 반박을 받는 중이면 건드리지 않는다
    if (d) {
      const s = R.find((r) => r.step === "send" && r.for_date === d.for_date); if (s && !lost(s)) return { ok: true, busy: "다른 창이 반박을 받는 중이다" };
      const g = await privacy(K.strings(d.body)); return { ok: true, resume: { id: d.id, for_date: d.for_date, next: s ? "final" : "send", ...(s ? { fail: "lost" } : {}), ...(g.ok ? { body: d.body, lines: d.audit.lines } : { hidden: true }) } };
    }
    if (C.some((c) => c.stage === "final" && c.for_date === t)) return { ok: true, done: true };
    if (C.some((c) => c.for_date === t)) return stop(OLD);   // 규칙이 바뀌기 전의 1차 글은 잇지 않는다. 그날은 글이 없는 날로 남는다
    const s = await store.snapshot(null); if (!s.rows.length) return stop("쌓인 자료가 하나도 없다");
    const p = lastFinal(C, t), S = J.judge(rows(s), s.at, {}, p?.state || null), ref = await store.log(t, "read", true, { upto: s.upto, at: s.at, seen: s.seen });
    const col = R.find((r) => r.step === "collect" && r.for_date === t), g = p && await privacy(K.strings([p.body, p.rebut]));
    return { ok: true, ref, today: t, kind: kind(t), deadline: J.opensFor(t), collect: !col ? "오늘 수집한 기록이 없다" : col.ok ? "끝남" : `일부 실패: ${Object.entries(col.detail).filter(([, x]) => x?.ok === false).map(([n]) => n).join(", ")}`,
      judge: { kr: S.kr, crash: S.crash, memory: S.memory, late: S.late, missing: S.missing }, names: Object.fromEntries(Object.entries(S.facts).filter(([k]) => K.LABEL[k]).map(([k, f]) => [k, { 들어갈글: K.words(S, [])[k], 날짜: f.d, ...(K.MEAN[k] ? { 뜻: K.MEAN[k] } : {}) }])),
      last: p && (g.ok ? { for_date: p.for_date, lines: p.audit.lines, issue: p.body.issue?.q, crash: p.state.kr.name } : { for_date: p.for_date, hidden: true }) };
  }
  const readOf = async (ref) => { const r = ref && await store.run(String(ref)).catch(() => null); return r && r.step === "read" && r.for_date === today() ? r : null; }, NOREF = "오늘 읽은 기록(ref)이 없다. 읽기부터 다시 한다";
  // 비중과 급락 이름을 정하면 새로 사기가 어떻게 되는지. 읽기의 판정에는 이 둘이 비어 있어 늘 미확정이나 중단이다. 아무것도 저장하지 않는다
  async function weigh({ ref, weight, crash }) {
    const r = await readOf(ref), t = today(); if (!r) return stop(NOREF); if (!J.WEIGHTS.includes(weight)) return stop(`비중: ${J.WEIGHTS.join("·")} 가운데 하나`); if (crash && !J.NAMES.includes(crash)) return stop(`급락 판단: ${J.NAMES.join("·")} 가운데 하나`);
    const S = J.judge(rows(await store.snapshot(r.detail.upto)), r.detail.at, { crash, weight }, lastFinal(await store.calls(from()), t)?.state || null).kr;
    return { ok: true, entry: S.entry, act: K.ALLOW[S.entry].filter((a) => a !== "줄인다" || S.weight === "축소"), weight: S.weight, by: [...S.stops, ...S.conds].filter((x) => S.raw.by.includes(x.k)).map((x) => x.n), ...(S.moved ? { moved: S.moved } : {}), ...(!crash && (S.must !== false || S.prevName === "무너지는 중") ? { need: "급락 이름을 골라야 한다" } : {}) };
  }
  async function draft({ ref, body, prompt }) {
    const r = await readOf(ref), t = today(); if (!r) return stop(NOREF); if (!/^\d{4}-\d\d-\d\d\.\d{1,2}$/.test(String(prompt ?? ""))) return stop("지시문의 판(prompt)이 없다");
    const C = await store.calls(from()); if (C.some((c) => c.for_date === t)) return stop("오늘의 1차 글이 이미 있다. 읽기를 다시 불러 이어서 한다"); const c = K.clean(body ?? {}); if (c.bad.length) return stop(...new Set(c.bad)); const b = c.v;
    const s = await store.snapshot(r.detail.upto), S = J.judge(rows(s), r.detail.at, { crash: b.crash?.name, weight: b.weight }, lastFinal(C, t)?.state || null), A = K.audit(b, S, t); if (!A.ok) return stop(...A.bad);
    const g = await privacy(K.strings(b), K.strings(A.lines)); if (!g.ok) return stop(...g.bad.map((x) => `저장하지 않음: ${x}`));
    const o = await store.save({ for_date: t, kind: kind(t), stage: "draft", upto: s.upto, cutoff: r.detail.at, seen_at: r.detail.seen, trade_at: J.nextOpen(now()), opens: J.opensFor(t), rules: S.rules, prompt, state: S, body: b, audit: A });
    return o.had ? stop("오늘의 1차 글이 이미 있다. 읽기를 다시 불러 이어서 한다") : { ok: true, id: `${t}|${kind(t)}|draft`, late: o.late, lines: A.lines };
  }
  const open = async (id) => { const C = await store.calls(from()), d = C.find((c) => c.id === id && c.stage === "draft"); return { C, d, f: d && C.find((c) => c.stage === "final" && c.for_date === d.for_date) }; };
  // 보낼 글. 검사를 통과해야 하루 한 번의 권리를 쓴다. 답을 잃어버렸어도 다시 내주지 않는다
  async function send({ id }) {
    const { d, f } = await open(id); if (!d) return stop("그 1차 글이 없다"); if (f) return stop("이미 마무리한 글이다"); if (d.rules !== J.RULES) return stop(OLD); const was = await sentOf(d.for_date); if (was) return lost(was) ? { ok: false, fail: "lost" } : { ok: false, busy: "다른 창이 반박을 받는 중이다" };
    const text = K.outgoing(d.body, d.state, d.audit.lines), g = d.restored ? { ok: false } : await privacy(K.strings(d.body), [text]); if (!g.ok) { await store.log(d.for_date, "block", false, { id }); return { ok: false, fail: "blocked" }; }   // 되돌린 글은 이미 보냈는지 알 수 없어 보내지 않는다
    const h = await sha(text), token = await store.log(d.for_date, "send", true, { id, sha: h }); return token ? { ok: true, text, sha: h, token } : { ok: false, busy: "다른 창이 반박을 받는 중이다" };
  }
  async function final({ id, token, body, rebut, did }) {
    const { C, d, f } = await open(id); if (!d) return stop("그 1차 글이 없다"); if (f) return { ok: true, had: true, late: f.late }; if (d.rules !== J.RULES) return stop(OLD);
    const keep = body == null, c = keep ? { v: d.body, bad: [] } : K.clean(body); if (c.bad.length) return stop(...new Set(c.bad)); const b = c.v, same = K.canon(b) === K.canon(d.body);
    const s = await store.snapshot(d.upto), t = d.for_date, S = J.judge(rows(s), d.cutoff, { crash: b.crash?.name, weight: b.weight }, lastFinal(C, t)?.state || null), A = K.audit(b, S, t), R = K.settle(d.body, b, rebut, did);
    if (!A.ok || R.bad.length) return stop(...A.bad, ...R.bad);
    // 바뀐 글과 새로 들어온 글만 다시 맞대어 본다. 1차 그대로면 이미 통과한 글이고 밖으로 나가지 않으므로, 그 뒤에 쓴 메모와 겹쳐도 마무리는 된다
    const g = await privacy([...(same ? [] : K.strings(b)), ...(R.rebut.fail ? [] : K.strings(R.rebut))], same ? [] : K.strings(A.lines)); if (!g.ok && !(same && R.rebut.fail)) return stop(...g.bad.map((x) => `저장하지 않음: ${x}`));
    const o = await store.save({ for_date: t, kind: d.kind, stage: "final", upto: d.upto, cutoff: d.cutoff, seen_at: d.seen_at, trade_at: J.nextOpen(now()), opens: d.opens, rules: S.rules, prompt: d.prompt, state: S, body: same ? d.body : b, audit: A, rebut: R.rebut, token: token == null ? null : String(token) });
    return { ok: true, had: o.had, late: o.late, entry: S.kr.entry, act: b.act, late_data: S.late.map((x) => x.n) };
  }
  const DO = { read, weigh, draft, send, final };
  return async (b) => (Object.hasOwn(DO, b?.do) ? await DO[b.do](b) : stop("모르는 일"));
}
