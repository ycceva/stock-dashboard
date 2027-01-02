// 새 시스템의 판단을 내고 잠그는 서버 함수(최종 설계 1.3, 7절 0번). 판정, 점검, 메모 대조, 저장을 모두 여기서 한다. 화면과 예약은 부르기만 한다.
//  - 일의 본체는 flow.js(시험은 tests/v2-flow.test.mjs). 여기서는 누가 불렀는지 확인하고 DB를 붙인다
//  - 올리는 법: 저장소에 먼저 올린 뒤, 그 커밋 번호가 박힌 raw 주소의 이 파일을 부르는 한 줄짜리 index.ts를 올린다. 시험한 파일과 도는 파일이 한 글자도 다르지 않다
//  - 본인만 부를 수 있다: 부른 사람의 권한으로 투자의견 한 줄이 읽히는지 본다(표의 owner only 정책)
import { createClient } from "npm:@supabase/supabase-js@2";
import "../../../v2/judge-core.js";
import "../../../v2/call-core.js";
import "../../../v2/market-core.js";
import "../../../v2/pick-core.js";
import "../../../v2/full-core.js";
import "../../../exports-core.js";
import { flow } from "./flow.js";

const CORS = { "Access-Control-Allow-Origin": "https://ycceva.github.io", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  try {
    const me = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await me.auth.getUser(), mine = user && (await me.from("market_opinions").select("id").limit(1)).data?.length;
    if (!mine) return json({ ok: false, bad: ["로그인이 필요합니다"] }, 401);
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), b = await req.json().catch(() => ({}));
    const must = <T>({ data, error }: { data: T; error: { message: string } | null }) => { if (error) throw new Error(error.message); return data; };
    // deno-lint-ignore no-explicit-any
    const G = globalThis as any;
    const store = {
      snapshot: async (upto: number | null) => must(await db.rpc("v2_snapshot", { p_upto: upto })), log: async (d: string, step: string, ok: boolean, detail: unknown) => must(await db.rpc("v2_log", { p_date: d, p_step: step, p_ok: ok, p_detail: detail })), save: async (c: unknown) => must(await db.rpc("v2_save", { c })),
      calls: async (from: string) => must(await db.from("v2_calls").select("*").gte("for_date", from).order("for_date", { ascending: false }).order("stage")), run: async (id: string) => must(await db.from("v2_runs").select("*").eq("id", id).maybeSingle()),
      runs: async (from: string) => must(await db.from("v2_runs").select("for_date,step,ok,detail,at").gte("for_date", from).order("at", { ascending: false })), notes: async () => must(await db.from("study_notes").select("id,content").in("id", ["op_memo", "freenote", "freenote2", "follow"])),
      // 그 마감까지 받은 것 가운데 날마다 마지막 판. 수급은 두 달 치, 공시와 기사는 45일 치, 나머지는 가장 가까운 날의 것
      sets: async (at: string) => {
        const since = new Date(Date.parse(at) - 60 * 864e5).toISOString().slice(0, 10), one = (k: string) => db.from("v2_sets").select("k,d,rev,v").eq("k", k).lte("got_at", at).order("d", { ascending: false }).order("rev", { ascending: false }).limit(1);
        const L = await Promise.all([db.from("v2_sets").select("k,d,rev,v").eq("k", "kr.invest").gte("d", since).lte("got_at", at).order("d"), ...["sector.kr", "sector.us", "px.kr", "px.us", "est.us", "eps.kr", "fin.kr", "fin.us"].map(one), db.from("v2_sets").select("k,d,rev,v").in("k", ["news.kr", "news.us"]).gte("d", new Date(Date.parse(at) - 46 * 864e5).toISOString().slice(0, 10)).lte("got_at", at).order("d")]); return L.flatMap((x) => must<unknown[] | null>(x) || []);
      },
      // 읽을 때 적어 둔 판만 그대로
      setsOf: async (ids: string[]) => { const out: unknown[] = []; for (let i = 0; i < ids.length; i += 60) out.push(...(must<unknown[] | null>(await db.from("v2_sets").select("k,d,rev,v").in("id", ids.slice(i, i + 60))) || [])); return out; },
      preds: async () => must(await db.from("predictions").select("id,k,name,p,base,why,restored")), results: async () => must(await db.from("prediction_results").select("id,hit,v,restored")), fixes: async () => must(await db.from("v2_fixes").select("about")),
      // 사용자가 그날 결론에 누른 마지막 답(yes, no, dk). 글은 없다
      vote: async (d: string) => must<{ v: string }[] | null>(await db.from("op_votes").select("v").eq("for_date", d).order("at", { ascending: false }).limit(1))?.[0]?.v ?? null,
      fix: async (f: unknown) => must(await db.rpc("v2_put_fix", { f })), rule: async (r: unknown) => must(await db.rpc("v2_put_rule", { r })),
      entries: async () => { const L = must<unknown[] | null>(await db.from("entries").select("macro,company,top_pick").limit(1000)) || []; if (L.length >= 1000) throw new Error("기록이 많아 다 대조하지 못함"); return L; },
    };
    return json(await flow(store, G.JudgeCore, G.CallCore, () => new Date().toISOString(), { M: G.MarketCore, B: G.PickCore, F: G.FullCore, E: G.ExportCore } as never)(b));
  } catch (e) { const m = String((e as Error).message ?? e); console.error("v2-call 실패:", m); return json({ ok: false, bad: [m] }, 500); }
});
