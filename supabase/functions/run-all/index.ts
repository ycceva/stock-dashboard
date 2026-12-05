// 깃허브의 "매일 자료 수집"(.github/workflows/collect.yml)을 부르고, 마지막 실행 상태를 알려 주는 함수.
//  - 부르는 곳 둘: Supabase 예약(pg_cron, 한국 09:50 월~토, 18:50 월~금)과 대시보드의 "전부 다시 돌리기" 버튼.
//  - 예약은 x-cron-key 머리글로 부른다. 값은 DB 금고(vault)의 run_all_cron_key이고 check_run_all_key()로 맞춰 본다.
//  - 버튼은 로그인한 사용자만 부를 수 있다(다른 함수와 같음). 맥의 채널 요약, 오늘 의견 예약은 깨우지 못한다
//    (12/4 시험: 깃허브 웹훅으로 깬 예약에는 맥 연결이 붙지 않아 "컴퓨터 꺼짐"으로 끝남). 앱의 "지금 실행"으로 돌린다.
//  - body {action:"status"}면 실행하지 않고 마지막 실행 상태만 돌려준다(대시보드가 "수집 중"을 보여 줄 때).
// 깃허브 토큰은 Supabase 함수 비밀값 GH_DISPATCH_TOKEN(이 저장소 하나, Actions 읽기와 쓰기만 허락한 토큰).

import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://api.github.com/repos/ycceva/stock-dashboard/actions/workflows/collect.yml";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function caller(req: Request): Promise<"cron" | "button" | null> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const cronKey = req.headers.get("x-cron-key");
  if (cronKey) {
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data } = await admin.rpc("check_run_all_key", { k: cronKey });
    return data === true ? "cron" : null;
  }
  const auth = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await auth.auth.getUser();
  return user ? "button" : null;
}

async function gh(path: string, token: string, init: RequestInit = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "run-all-function",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  }).catch(() => null);
  if (!res) throw new Error("깃허브 연결 실패");
  if (!res.ok) {
    const why = res.status === 401 || res.status === 403
      ? "깃허브 토큰이 맞지 않거나 권한(Actions 쓰기)이 없습니다"
      : res.status === 404 ? "깃허브 작업(collect.yml)을 찾지 못했습니다. 올렸는지 확인하세요" : `깃허브 ${res.status}`;
    throw new Error(why);
  }
  return res.status === 204 ? null : await res.json();
}

async function lastRun(token: string) {
  const j = await gh("/runs?per_page=1", token);
  const r = j?.workflow_runs?.[0];
  return r ? { status: r.status, conclusion: r.conclusion, created_at: r.created_at, url: r.html_url } : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const by = await caller(req);
    if (!by) return json({ error: "로그인이 필요합니다" }, 401);
    const token = Deno.env.get("GH_DISPATCH_TOKEN")?.trim();
    if (!token) throw new Error("GH_DISPATCH_TOKEN 비밀값이 없습니다(깃허브 토큰을 Supabase 함수 비밀값에 넣어 주세요)");
    const body = await req.json().catch(() => ({}));

    if (body?.action === "status") return json({ last: await lastRun(token) });

    // 이미 돌고 있으면 또 부르지 않는다. 버튼은 3분 안에 시작한 수집이 돌고 있을 때만 막는다(여러 번 눌러도 한 번).
    const last = await lastRun(token);
    const running = last && last.status !== "completed";
    if (running && by === "cron") return json({ started: false, last, note: "이미 수집 중" });
    if (running && by === "button" && Date.now() - Date.parse(last.created_at) < 3 * 60_000) {
      return json({ started: false, last, note: "방금 시작한 수집이 돌고 있습니다" });
    }
    await gh("/dispatches", token, {
      method: "POST",
      body: JSON.stringify({ ref: "main", inputs: { by } }),
    });
    return json({ started: true, by });
  } catch (e) {
    console.error("run-all 실패:", String((e as Error).message ?? e));
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
