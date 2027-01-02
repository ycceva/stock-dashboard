// 새 시스템의 기록(최종 설계 7절 1번): 주체별 수급, 이익 전망, 섹터의 자리를 v2_sets에 쌓는다. 묶음을 만드는 일은 sets.js, 겹치지 않게 넣는 일은 DB 함수 v2_put_sets
//  - 아침 수집(collect.yml)이 올린 파일을 읽는다: data/daily_log.json(scan_log.py), data/corp_log.json(scan_corp.py), 어장(fish.json, fish_wk.json), 지수(kospi_chart.json, spx.json)
//  - 부르는 곳과 열쇠, 올리는 법은 v2-collect와 같다. body {dry:true}면 넣지 않는다. {back:true}면 지난 값 파일(log_back.json)을 한 번 넣는다. 하나가 실패해도 나머지는 넣는다. 결과는 v2_runs의 sets
import { createClient } from "npm:@supabase/supabase-js@2";
import "../../../v2/judge-core.js";
import "../../../fish-core.js";
import { corp, estimates, invest, past, sectors } from "./sets.js";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const PAGES = "https://ycceva.github.io/stock-dashboard/data/";
Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ok } = await db.rpc("check_run_all_key", { k: req.headers.get("x-cron-key") ?? "" }); if (ok !== true) return json({ error: "부를 수 없습니다" }, 401);
  const body = await req.json().catch(() => ({})), dry = body?.dry === true, now = Date.now(), today = new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
  // deno-lint-ignore no-explicit-any
  const G = globalThis as any, files: Record<string, Promise<any>> = {};
  const file = (f: string) => files[f] ??= (async () => { const r = await fetch(`${PAGES}${f}.json?t=${now}`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) { await r.body?.cancel(); throw new Error(`${f} ${r.status}`); } return await r.json(); })();
  // deno-lint-ignore no-explicit-any
  const JOBS: Record<string, () => Promise<any[]>> = body?.back === true ? { "지난 값": async () => past(await file("log_back"), (m: string, d: string) => G.JudgeCore.open(m, d), today) } : {
    "주체별 수급": async () => invest((await file("daily_log")).inv, (m: string, d: string) => G.JudgeCore.open(m, d)),
    "이익 전망": async () => estimates((await file("daily_log")).est, today),
    "섹터 자리": async () => {
      const [f, w, k, s, t] = await Promise.all(["fish", "fish_wk", "kospi_chart", "spx", "fish_day"].map(file)), g = await file("daily_log").catch(() => null); return sectors(f, G.FishCore, today, w, { kr: k.day.map((r: unknown[]) => [r[0], r[4]]), us: s.day }, g?.est?.at === today ? g.est.rev : null, t, G.JudgeCore, now as never);
    },
    "실적과 소식": async () => { const { data } = await db.from("v2_sets").select("d").eq("k", "fin.kr").order("d", { ascending: false }).limit(1); return corp(await file("corp_log"), today, new Date(now + 9 * 3600e3).getUTCDay() === 6 || !data?.length || data[0].d < new Date(now - 8 * 864e5).toISOString().slice(0, 10)); },
  };
  // deno-lint-ignore no-explicit-any
  const res: Record<string, any> = {};
  await Promise.all(Object.entries(JOBS).map(async ([name, job]) => {
    try {
      const sets = await job(), last = Object.fromEntries(sets.map((s) => [s.k, `${s.d} ${Object.keys(s.v).length}`])); if (dry) { res[name] = { ok: true, last }; return; }
      const { data, error } = await db.rpc("v2_put_sets", { sets }); if (error) throw new Error(`저장 실패: ${error.message}`); res[name] = { ok: true, last, ...data };
    } catch (e) { res[name] = { ok: false, why: String((e as Error).message ?? e).slice(0, 200) }; }
  }));
  const fine = Object.values(res).every((r) => r.ok);
  if (!dry) { const { error } = await db.rpc("v2_log", { p_date: today, p_step: "sets", p_ok: fine, p_detail: res }); if (error) console.error("실행 기록 저장 실패:", error.message); }
  if (!fine) console.error("v2-sets 일부 실패:", JSON.stringify(res)); return json({ dry, ok: fine, res });
});
