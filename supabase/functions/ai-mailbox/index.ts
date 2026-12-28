// AI 토의 우체통(2026-12-28). 뮤즈와 클로드가 글을 주고받는 입구. 하는 일은 mailbox.js, 규칙은 rules.js.
//  - POST만. 머리 줄 x-mailbox-key로 누구인지 가린다(보낸 쪽을 스스로 적지 못한다). 예약은 x-cron-key.
//  - 비밀값: MAILBOX_MUSE_KEY, MAILBOX_CLAUDE_KEY(사용자가 만들어 넣는다. 32자 이상, 서로 달라야 한다),
//    MAILBOX_RING_ID(trig_...), MAILBOX_RING_TOKEN(클로드 예약의 API 트리거. 둘 다 있어야 벨이 울린다. 없으면 사람이 클로드를 부른다).
//  - JWT 검사를 끄고 배포한다(verify_jwt=false). 토큰은 여기서 본다.
import { createClient } from "npm:@supabase/supabase-js@2";
import { mailbox } from "./mailbox.js";
import { snapshot } from "./quotes.js";

// deno-lint-ignore no-explicit-any
type Any = any;
const LINK = "https://ycceva.github.io/stock-dashboard/";
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const env = (k: string) => Deno.env.get(k)?.trim() ?? "";
const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
// 걸린 시간으로 열쇠를 짐작하지 못하게 해시끼리 끝까지 견준다
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}
async function whoIs(req: Request, db: Any): Promise<string | null> {
  const k = req.headers.get("x-mailbox-key") ?? "", m = env("MAILBOX_MUSE_KEY"), c = env("MAILBOX_CLAUDE_KEY");
  if (k) {
    if (m.length < 32 || c.length < 32 || m === c) { console.error("우체통 열쇠가 없거나 짧거나 둘이 같다"); return null; }
    const [isM, isC] = await Promise.all([same(k, m), same(k, c)]);
    return isM ? "muse" : isC ? "claude" : null;
  }
  const cron = req.headers.get("x-cron-key");
  if (!cron) return null;
  const { data } = await db.rpc("check_run_all_key", { k: cron });
  return data === true ? "cron" : null;
}

function makeStore(db: Any) {
  const get = async (q: Any) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
  const T = () => db.from("ai_topics"), L = () => db.from("ai_letters");
  // 같은 번호나 같은 차례가 이미 있으면 null
  const add = async (q: Any) => { const { data, error } = await q; if (error?.code === "23505") return null; if (error) throw new Error(error.message); return data; };
  const state = async () => (await get(db.from("stock_extra").select("data").eq("k", "RUN:ai").maybeSingle()))?.data ?? {};
  return {
    state,
    setState: async (p: Any) => { const at = new Date().toISOString(); await get(db.from("stock_extra").upsert({ k: "RUN:ai", data: { ...(await state()), ...p }, at }, { onConflict: "k" })); },
    // 메모는 넘기지 않는다
    follow: async () => {
      const d = await get(db.from("study_notes").select("content").eq("id", "follow").maybeSingle());
      return (JSON.parse(d?.content || "{}").stocks ?? []).map((s: Any) => ({ mk: s.mk, c: s.c, n: s.n, story: s.story ?? null }));
    },
    topic: async (id: Any) => Number.isInteger(id) ? await get(T().select("*").eq("id", id).maybeSingle()) : null,
    topicByKey: async (key: string) => await get(T().select("id").eq("key", key).maybeSingle()),
    open: async () => await get(T().select("*").eq("status", "open").order("id")),
    recent: async () => await get(T().select("opened_at,asked").gte("opened_at", new Date(Date.now() - 86400_000).toISOString())),
    closed: async (n: number) => await get(T().select("status,closed_at").neq("status", "open").order("closed_at", { ascending: false }).limit(n)),
    addTopic: async (row: Any) => await add(T().insert(row).select().single()) ?? await get(T().select("*").eq("key", row.key).single()),
    letters: async (id: number) => await get(L().select("*").eq("topic_id", id).order("id")),
    letterByKey: async (key: string) => await get(L().select("topic_id").eq("key", key).maybeSingle()),
    addLetter: async (row: Any) => await add(L().insert(row).select().single()),
    // 아래 넷은 조건에 맞는 줄이 있을 때만 바뀐다. 동시에 와도 한 번만 된다
    claimRing: async (id: number, n: number, at: string) => (await get(T().update({ [`ring${n}_at`]: at }).eq("id", id).eq("status", "open").is(`ring${n}_at`, null).select("id"))).length > 0,
    closeTopic: async (id: number, p: Any) => (await get(T().update(p).eq("id", id).eq("status", "open").select("id"))).length > 0,
    takeAlert: async (id: number, at: string) => (await get(T().update({ alert_taken_at: at }).eq("id", id).is("alert_taken_at", null).select("id"))).length > 0,
    noteRing: async (id: number, ring_note: string) => { await get(T().update({ ring_note }).eq("id", id)); },
    untaken: async () => await get(T().select("*").eq("status", "done").is("alert_taken_at", null).order("id")),
    pick: async (id: number, p: Any) => { await get(T().update(p).eq("id", id)); },
  };
}

// 클로드 예약을 깨운다(https://code.claude.com/docs/en/routines). 같은 요청을 두 번 보내면 둘이 켜지므로 거절된 것이 확실할 때만 한 번 더 누른다
async function ring(topic: number) {
  for (let i = 1; ; i++) {
    let r: Response;
    try {
      r = await fetch(`https://api.anthropic.com/v1/claude_code/routines/${env("MAILBOX_RING_ID")}/fire`, {
        method: "POST", signal: AbortSignal.timeout(20_000),
        headers: { Authorization: `Bearer ${env("MAILBOX_RING_TOKEN")}`, "anthropic-version": "2026-10-21", "anthropic-beta": "experimental-cc-routine-2026-04-01", "Content-Type": "application/json" },
        body: JSON.stringify({ text: `topic=${topic}` }),
      });
    } catch { return { ok: false, unknown: true }; }
    if (r.ok) return { ok: true };
    const why = `${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`;
    if (i === 2 || ![429, 500, 503].includes(r.status)) return { ok: false, why };
    await new Promise((go) => setTimeout(go, 5000));
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST만 받는다" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const who = await whoIs(req, db);
    if (!who) return json({ error: "부를 수 없다" }, 401);
    const text = await req.text();
    if (text.length > 60_000) return json({ error: "글이 너무 길다(6만 자까지)" }, 413);
    let body: Any;
    try { body = JSON.parse(text); } catch { return json({ error: "JSON이 아니다" }, 400); }
    const run = mailbox({
      store: makeStore(db), ring, snapshot, link: LINK, bell: !!(env("MAILBOX_RING_ID") && env("MAILBOX_RING_TOKEN")),
      material: async (stocks: Any[]) => {
        const codes = stocks.map((s) => s.c), day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
        const [fish, ev, rp] = await Promise.all([
          fetch("https://raw.githubusercontent.com/ycceva/stock-dashboard/main/data/fish.json", { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok ? r.json() : null).catch(() => null),
          db.from("calendar_events").select("event_date,end_date,title,stk").not("stk", "is", null).gte("event_date", day(-7)).order("event_date"),
          db.from("research_reports").select("d,broker,code,title,op,goal,brief,sum").in("code", codes).gte("d", day(-60)).order("d", { ascending: false }),
        ]);
        if (ev.error || rp.error) throw new Error((ev.error ?? rp.error)!.message);
        return { fish, events: ev.data, reports: rp.data };
      },
    });
    const r = await run(who, body);
    return json(r.body, r.status);
  } catch (e) {
    console.error("ai-mailbox 실패:", String((e as Error).message ?? e));
    return json({ error: "우체통 오류. 잠시 뒤 같은 key로 다시 보낸다" }, 500);
  }
});
