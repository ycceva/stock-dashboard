// 읽기 전용 공유 쪽(12/22 사용자: 뮤즈, 피클 같은 다른 AI에게 링크를 주고 같이 주식 얘기).
//  - GET /functions/v1/share?k=<열쇠>. 열쇠는 vault 'share_page_key'(check_share_key로만 맞춰 봄, 저장소에 적지 않음).
//  - 한국 시장 칸(지수, 차트, 수급, 어장, 관심섹터와 관심종목, 코드 채점)은 여는 순간 공개 수집 파일과 DB로 계산한다(live.ts, 12/22 사용자:
//    공개 링크는 로그인 없이, 누가 대시보드를 열지 않아도 최근 수집과 같아야 함). 같은 수집 안에서는 share_page 'live'에 둔 결과를 다시 쓴다.
//  - 금리, 물가, 경기 칸은 대시보드가 열릴 때 저장한 share_page 'main'(index.html shareData, 매일 08:30 예약 포함). 투자의견은 여는 순간 가장 최근 것.
//  - 글은 render.ts. 쓰는 것은 share_page 'live' 캐시 한 줄뿐.
//  - Supabase 함수는 HTML을 글로 바꿔 보내므로 처음부터 글(text/plain)로 낸다. 검색에 걸리지 않게 noindex.
import { createClient } from "npm:@supabase/supabase-js@2";
import { render } from "./render.ts";
import { liveFor } from "./live.ts";

const H = { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" };
const out = (t: string, s = 200) => new Response(t, { status: s, headers: H });

Deno.serve(async (req) => {
  if (req.method !== "GET") return out("GET만 받습니다", 405);
  const k = new URL(req.url).searchParams.get("k") ?? "";
  if (!/^[a-f0-9]{24,64}$/.test(k)) return out("없는 쪽입니다", 404);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const { data: ok } = await admin.rpc("check_share_key", { k });
    if (ok !== true) return out("없는 쪽입니다", 404);
    const [live, { data: page }, { data: day }, { data: week }] = await Promise.all([
      liveFor(admin).catch((e) => { console.error("live 계산 실패:", String((e as Error).message ?? e)); return null; }),
      admin.from("share_page").select("data").eq("id", "main").maybeSingle(),
      admin.from("market_opinions").select("for_date, stance, tone, body").eq("kind", "daily").order("for_date", { ascending: false }).order("written_at", { ascending: false }).limit(1).maybeSingle(),
      admin.from("market_opinions").select("for_date, body").eq("kind", "weekly").order("for_date", { ascending: false }).order("written_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const d = live ? { ...(page?.data ?? {}), ...live } : (page?.data ?? null);
    return out(render(d, day, week));
  } catch (e) {
    console.error("share 실패:", String((e as Error).message ?? e));
    return out("잠시 뒤 다시 열어 주세요", 500);
  }
});
