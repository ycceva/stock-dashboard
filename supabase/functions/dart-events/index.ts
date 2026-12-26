// 관심종목(study_notes 'follow'의 국내 종목)의 DART 공시에서 물량 일정을 찾아 calendar_events에 넣는다(2026-12-25).
//  - 규칙은 rules.js. 손으로 넣은 행은 고치지 않고, 어떤 행도 지우지 않는다. body {dry:true}면 저장하지 않고 찾은 것만 돌려준다({dry:true, today:"2026-05-01"}이면 그날 기준으로 시험).
//  - 부르는 곳: Supabase 예약 dart-evening(한국 19:05 월~금)이 call_dart_events()로(x-cron-key). DART는 DB 함수 dart_get이 대신 받는다.
//  - 못 잡는 것: 보호예수 해제, 제3자배정 증자의 상장일.
import { createClient } from "npm:@supabase/supabase-js@2";
import { APIS, events, plan } from "./rules.js";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const hideKey = (s: string) => s.replace(/(crtfc_key)=[^&)\s]+/gi, "$1=***");
const DAY = 86400_000;
const kst = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
const ymd = (t: number) => kst(t).replaceAll("-", "");

// deno-lint-ignore no-explicit-any
async function dart(db: any, key: string, api: string, q: Record<string, string>) {
  const url = `https://opendart.fss.or.kr/api/${api}.json?${new URLSearchParams({ crtfc_key: key, ...q })}`;
  let data = "";
  for (let i = 1; ; i++) {  // DART 연결이 가끔 1초 안에 안 붙는다
    const g = await db.rpc("dart_get", { url });
    if (!g.error) { data = g.data; break; }
    if (i === 3) throw new Error(hideKey(g.error.message));
    await new Promise((ok) => setTimeout(ok, 1000 * i));
  }
  const j = JSON.parse(data);
  if (j.status === "013") return { list: [], group: [], total_page: 0 };  // 조회된 자료 없음
  if (j.status !== "000") throw new Error(`DART ${j.status} ${j.message ?? ""}`);
  return j;
}

Deno.serve(async (req) => {
  const t0 = Date.now();
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ok } = await db.rpc("check_run_all_key", { k: req.headers.get("x-cron-key") ?? "" });
  if (ok !== true) return json({ error: "부를 수 없습니다" }, 401);
  try {
    const key = Deno.env.get("DART_API_KEY")?.trim();
    if (!key) throw new Error("DART_API_KEY 없음");
    const body = await req.json().catch(() => ({}));
    const dry = body?.dry === true, day = dry && body.today ? String(body.today) : kst(Date.now());
    const { data, error: fe } = await db.from("study_notes").select("content").eq("id", "follow").maybeSingle();
    if (fe) throw new Error("관심종목 읽기 실패: " + fe.message);
    // deno-lint-ignore no-explicit-any
    const kr = (JSON.parse(data?.content || "{}").stocks ?? []).filter((x: any) => x.mk === "KR");
    const now = Date.now(), end = ymd(now), codes = new Map<string, string>(), fail: string[] = [];
    // 종목코드 → DART 회사코드: 최근 석 달 정기보고서 목록에서
    for (const cls of ["K", "Y"]) for (let p = 1; p <= 40 && codes.size < kr.length; p++) {
      const j = await dart(db, key, "list", { bgn_de: ymd(now - 88 * DAY), end_de: end, pblntf_ty: "A", corp_cls: cls, page_no: String(p), page_count: "100" });
      // deno-lint-ignore no-explicit-any
      for (const x of j.list) if (kr.some((s: any) => s.c === x.stock_code)) codes.set(x.stock_code, x.corp_code);
      if (p >= j.total_page) break;
    }
    const tCodes = Date.now() - t0;
    // deno-lint-ignore no-explicit-any
    const found: any[] = [];
    // deno-lint-ignore no-explicit-any
    await Promise.all([0, 1, 2, 3].map(async (w) => { for (const s of kr.filter((_: any, i: number) => i % 4 === w)) {
      const corp_code = codes.get(s.c);
      if (!corp_code) { fail.push(`${s.n}: 회사코드 못 찾음`); continue; }
      // deno-lint-ignore no-explicit-any
      const dec: any = {}, list: any[] = [];
      try {
        for (let p = 1; p <= 10; p++) {  // 거래계획은 신고 뒤 60일이면 끝나므로 75일이면 넉넉하다
          const l = await dart(db, key, "list", { corp_code, bgn_de: ymd(now - 75 * DAY), end_de: end, page_no: String(p), page_count: "100" });
          list.push(...l.list);
          if (p >= l.total_page) break;
        }
      } catch (e) { fail.push(`${s.n} 목록: ${(e as Error).message}`); }
      for (const a of APIS) try {
        const r = await dart(db, key, a, { corp_code, bgn_de: ymd(now - 1095 * DAY), end_de: end });
        dec[a] = r.group ?? r.list;
        if (!r.list?.length && !r.group?.length) delete dec[a];
      } catch (e) { fail.push(`${s.n} ${a}: ${(e as Error).message}`); }
      found.push(...events({ c: s.c, dec, list, today: day }));
    } }));
    const { data: rows, error: re } = await db.from("calendar_events").select("id,event_date,title,stk").not("stk", "is", null);
    if (re) throw new Error("일정 읽기 실패: " + re.message);
    const P = plan(found, rows ?? []);
    if (!dry) {
      if (P.add.length) { const { error } = await db.from("calendar_events").insert(P.add); if (error) throw new Error("저장 실패: " + error.message); }
      for (const u of P.upd) { const { error } = await db.from("calendar_events").update({ ...u.row, updated_at: new Date().toISOString() }).eq("id", u.id); if (error) fail.push(`고치기 ${u.id}: ${error.message}`); }
    }
    // 머리 줄 자료 점검(check-core.js)이 읽는 기록. 저장까지 끝난 실행만 남긴다(실패한 날은 지난 시각 그대로라 멈춤으로 뜬다)
    if (!dry) {
      const at = new Date().toISOString(), { error } = await db.from("stock_extra").upsert({ k: "RUN:dart", data: { at, n: kr.length, added: P.add.length, fail: fail.slice(0, 5) }, at }, { onConflict: "k" });
      if (error) console.error("실행 기록 저장 실패:", error.message);
    }
    if (fail.length) console.error("dart-events 일부 실패:", JSON.stringify(fail));
    return json({ dry, n: kr.length, codes: codes.size, ms: [tCodes, Date.now() - t0], fail, found: found.length, ...P });
  } catch (e) {
    const m = hideKey(String((e as Error).message ?? e));
    console.error("dart-events 실패:", m);
    return json({ error: m }, 500);
  }
});
