// 점검 에이전트: 예약된 일이 제대로 돌았는지 보고 health_runs에 한 줄 남긴다. 내용 판단은 하지 않고 "돌았나, 날짜가 오늘인가, 늦었나, 스스로 경고를 남겼나"를 본다.
//  - 부르는 곳: Supabase 예약(pg_cron) 한국 09:10 매일(morning), 19:20 월~금(evening). 대시보드 신호등의 "다시 점검"(로그인 사용자).
//  - 예약은 x-cron-key 머리글로 부른다(run-all과 같은 금고 값, check_run_all_key로 맞춰 봄).
//  - 아침: 08:00 수집(월~토)과 데이터 파일 날짜, 08:10 채널 정리(yt_runs: 늦음, 실행 기록의 실패 표시), 08:30 투자의견(market_opinions: 늦음, check에 스스로 남긴 경고), 트리거 판단, 지난 하루 pg_cron 실패.
//  - 저녁: 18:50 수집과 오늘 외국인 수급(foreign_today), 트리거 판단, pg_cron 실패.
//  - 12/15에 "모두 정상"인데 채널 정리 마무리 실패, 투자의견 20분 늦음, 의견이 적은 '자료 늦음' 경고를 놓쳐서 늦음, 실행 기록, check, 트리거를 더했다.
//  - 데이터 파일은 공개 저장소의 data/*.json을 읽는다(화면이 읽는 것과 같은 파일).

import { createClient } from "npm:@supabase/supabase-js@2";

const RAW = "https://raw.githubusercontent.com/ycceva/stock-dashboard/main/data/";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type St = "ok" | "warn" | "fail" | "skip";
type Item = { k: string; name: string; st: St; why: string };

const H = 3600_000;
const kstNow = () => new Date(Date.now() + 9 * H);
const kstDay = () => kstNow().toISOString().slice(0, 10);
// 오늘(한국) hh:mm의 실제 시각
const kstAt = (hhmm: string) => new Date(`${kstDay()}T${hhmm}:00+09:00`);
// "2026-12-11 18:53" 또는 ISO를 시각으로
const parseT = (s?: string) => !s ? null : new Date(/[T]/.test(s) ? s : s.replace(" ", "T") + ":00+09:00");
const hm = (d: Date | null) => d ? new Date(d.getTime() + 9 * H).toISOString().slice(5, 16).replace("T", " ") : "없음";

async function caller(req: Request) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = req.headers.get("x-cron-key");
  if (key) {
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data } = await admin.rpc("check_run_all_key", { k: key });
    return data === true ? "cron" : null;
  }
  const auth = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await auth.auth.getUser();
  return user ? "button" : null;
}

async function file(name: string) {
  const r = await fetch(`${RAW}${name}.json?t=${Date.now()}`).catch(() => null);
  if (!r?.ok) return null;
  return await r.json().catch(() => null);
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);
// 기준 시각(오늘 한국 hh:mm)보다 늦게 저장됐으면 "N분 늦음"
const late = (at: Date, hhmm: string) => {
  const m = Math.round((at.getTime() - kstAt(hhmm).getTime()) / 60_000);
  return m > 0 ? `${hm(at)} 저장, ${hhmm}보다 ${m}분 늦음` : "";
};
// 의견 check의 경고 문장에서 문제 구절만(휴대폰 알림으로 나가니 짧게). 없으면 앞 160자
const missText = (v: string) => {
  const hit = v.split(/,\s*|\.\s+/).map((x) => x.trim()).filter((x) => /늦|미수신|미완료|못 |실패|멈춤|빠짐/.test(x));
  return hit.length ? cut(hit.join(", "), 240) : cut(v, 160);
};
// 채널 정리 실행 기록에서 경고할 줄만(네이버 차단, 라이브 자막 대기처럼 매일 있는 '읽기 실패', '못 읽음'은 뺀다)
const FLAG = /기준점 저장 실패|저장 실패|⚠️|로그인 필요|검색 막힘|도구 고침/;
const reportFlags = (rep?: string | null) =>
  (rep ?? "").split(/\n|(?<=\.)\s+-\s+/).map((l) => l.trim()).filter((l) => FLAG.test(l)).map((l) => `실행 기록: ${cut(l.replace(/^[-\s]+/, ""), 140)}`);
// 트리거 판단 예약의 가장 최근 실행 시각(10, 12, 14시 중 15분 넘게 지난 것, 없으면 어제 14시)
function lastTriggerRun(now = Date.now()) {
  for (const h of ["14:00", "12:00", "10:00"]) {
    const t = kstAt(h);
    if (t.getTime() + 15 * 60_000 <= now) return t;
  }
  return new Date(kstAt("14:00").getTime() - 24 * H);
}

async function collect(since: Date, label: string): Promise<Item> {
  const c = await file("collect");
  const at = parseT(c?.at);
  if (!at || at < since) return { k: "collect", name: `${label} 자료 수집`, st: "fail", why: `안 돌았음(마지막 ${hm(at)})` };
  const bad = Object.entries(c.steps ?? {}).filter(([, v]) => v !== "success").map(([k]) => k);
  return bad.length
    ? { k: "collect", name: `${label} 자료 수집`, st: "warn", why: `실패한 단계: ${bad.join(", ")}` }
    : { k: "collect", name: `${label} 자료 수집`, st: "ok", why: `${hm(at)} 완료` };
}

// ai_tracker는 원본이 그대로면 파일을 다시 쓰지 않으므로 하루 더 봐 준다(scan_ai06.py).
const GRACE_H: Record<string, number> = { ai_tracker: 24 };

async function files(names: string[], since: Date): Promise<Item> {
  const late: string[] = [];
  await Promise.all(names.map(async (n) => {
    const d = await file(n);
    const t = parseT(d?.updated ?? d?.at);
    const from = new Date(since.getTime() - (GRACE_H[n] ?? 0) * 3600e3);
    if (!t || t < from) late.push(`${n}(${hm(t)})`);
  }));
  return late.length
    ? { k: "files", name: "데이터 파일 날짜", st: "warn", why: `오늘 것이 아님: ${late.join(", ")}` }
    : { k: "files", name: "데이터 파일 날짜", st: "ok", why: `${names.length}개 모두 오늘` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const by = await caller(req);
    if (!by) return json({ error: "로그인이 필요합니다" }, 401);
    const body = await req.json().catch(() => ({}));
    const now = kstNow();
    const dow = now.getUTCDay(); // 한국 요일 0=일
    const slot: string = body?.slot ?? (now.getUTCHours() < 15 ? "morning" : "evening");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const items: Item[] = [];

    if (slot !== "evening") {
      const am = kstAt("08:00");
      if (dow === 0) items.push({ k: "collect", name: "아침 자료 수집", st: "skip", why: "일요일은 수집 없음" });
      else {
        items.push(await collect(am, "08:00"));
        items.push(await files(["kospi_chart", "kospi_val", "research", "short", "weekly", "fish", "ai_tracker"], am));
      }
      // 08:10 채널 정리: 기록, 늦음(평소 08:25~08:32 저장, 08:45 넘으면), 실행 기록(report)에 남긴 실패 표시
      const { data: yt } = await db.from("yt_runs").select("run_at, slot, video_count, report").gte("run_at", am.toISOString()).order("run_at", { ascending: false }).limit(1);
      const r = yt?.[0];
      if (!r) items.push({ k: "channel", name: "08:10 채널 정리", st: now >= kstAt("09:00") ? "fail" : "warn", why: "오늘 정리 기록 없음" });
      else {
        const at = new Date(r.run_at);
        const why = [
          r.video_count > 0 ? "" : "기록은 있으나 영상 0건",
          late(at, "08:45"),
          ...reportFlags(r.report),
        ].filter(Boolean);
        items.push({ k: "channel", name: "08:10 채널 정리", st: why.length ? "warn" : "ok", why: why.length ? why.join(" / ") : `${hm(at)} ${r.video_count}건` });
      }
      // 08:30 투자의견: 탭 판정, 늦음(평소 08:36~08:42 저장, 08:50 넘으면), 의견이 check에 스스로 남긴 경고(miss)
      const { data: op } = await db.from("market_opinions").select("written_at, body, coverage").eq("kind", "daily").eq("for_date", kstDay()).order("written_at", { ascending: false }).limit(1);
      const o = op?.[0];
      if (!o) items.push({ k: "opinion", name: "08:30 투자의견", st: now >= kstAt("09:00") ? "fail" : "warn", why: "오늘 의견 없음" });
      else {
        const at = new Date(o.written_at);
        const g = o.body?.grades ?? {};
        const empty = ["1", "2", "3", "4", "5", "6"].filter((n) => !g[n]?.v);
        const miss = (Array.isArray(o.body?.check) ? o.body.check : [])
          .filter((c: { miss?: boolean }) => c?.miss)
          .map((c: { k?: string; v?: string }) => `의견이 남긴 경고(${c.k ?? ""}): ${missText(c.v ?? "")}`);
        const why = [
          empty.length ? `탭 판정 빈 곳: ${empty.join(", ")}` : "",
          !o.coverage ? "읽은 범위(coverage) 없음" : "",
          late(at, "08:50"),
          ...miss,
        ].filter(Boolean);
        items.push({ k: "opinion", name: "08:30 투자의견", st: why.length ? "warn" : "ok", why: why.length ? why.join(" / ") : `${hm(at)} 작성, 탭 6개 판정` });
      }
    } else {
      if (dow === 0 || dow === 6) items.push({ k: "collect", name: "저녁 자료 수집", st: "skip", why: "주말은 수집 없음" });
      else {
        const pm = kstAt("18:50");
        items.push(await collect(pm, "18:50"));
        items.push(await files(["foreign_today"], pm));
      }
    }

    // 트리거 판단(클라우드 예약 10, 12, 14시): 지난 실행 전에 잡힌 후보가 아직 new면 판단이 안 돈 것
    const last = lastTriggerRun();
    const { data: tc } = await db.from("trigger_candidates").select("found_at").eq("status", "new").lt("found_at", new Date(last.getTime() - 10 * 60_000).toISOString()).order("found_at").limit(200);
    items.push(tc?.length
      ? { k: "trigger", name: "트리거 판단", st: "warn", why: `${hm(last)} 실행 전 후보 ${tc.length}건이 판단 안 됨(가장 오래된 것 ${hm(new Date(tc[0].found_at))})` }
      : { k: "trigger", name: "트리거 판단", st: "ok", why: `${hm(last)} 실행까지 후보 모두 판단` });

    const { data: cf } = await db.rpc("health_cron_failures");
    items.push(cf?.length
      ? { k: "cron", name: "Supabase 예약", st: "warn", why: cf.map((x: { jobname: string; start_time: string; status: string }) => `${x.jobname} ${hm(new Date(x.start_time))} ${x.status}`).join(", ") }
      : { k: "cron", name: "Supabase 예약", st: "ok", why: "지난 24시간 실패 없음" });

    const status = items.some((i) => i.st === "fail") ? "fail" : items.some((i) => i.st === "warn") ? "warn" : "ok";
    const bad = items.filter((i) => i.st === "fail" || i.st === "warn");
    const summary = bad.length ? bad.map((i) => `${i.name}: ${i.why}`).join(" / ") : "모두 정상";
    const row = { slot: by === "cron" ? slot : "manual", status, items, summary };
    const { error } = await db.from("health_runs").insert(row);
    if (error) throw new Error("기록 실패: " + error.message);
    return json(row);
  } catch (e) {
    console.error("health-check 실패:", String((e as Error).message ?? e));
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
