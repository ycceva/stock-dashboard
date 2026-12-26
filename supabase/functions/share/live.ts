// 공유 쪽 한국 시장 칸을 여는 순간 계산한다(12/22 사용자: 공개 링크는 로그인 없이, 누가 대시보드를 열지 않아도 최근 수집과 같아야 함).
//  - 계산 파일은 대시보드와 같은 *-core.js와 share-core.js를 깃허브 공개 저장소에서 받아 그대로 돌린다(계산을 서버에 따로 두지 않음).
//  - 자료: 공개 수집 파일(data/), 수급은 kr-flow 함수(서버 열쇠로 부름), 관심종목, 섹터 기록, 리포트, 의견은 DB.
//  - 같은 수집(data/collect.json의 at)과 같은 최신 의견, 같은 반박이면 share_page 'live'에 둔 결과를 다시 쓴다(30분까지).
// deno-lint-ignore-file no-explicit-any
type Any = any;

export const BASE = "https://raw.githubusercontent.com/ycceva/stock-dashboard/main/";
const CORES = ["frame.js", "flow-core.js", "chart-core.js", "flow-view.js", "stock-core.js", "fish-core.js", "review-core.js", "share-core.js"];
const MAX_AGE = 30 * 60_000;

const kstDay = (t = Date.now()) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (key: string, n: number) => new Date(Date.parse(key + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

async function get(base: string, path: string, json = true): Promise<Any> {
  const r = await fetch(base + path);
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return json ? r.json() : r.text();
}

// UMD 계산 파일을 root 하나에 싣는다. gc-core.js는 전역 const GC라 fetch를 바꿔 끼워 data/weekly.json을 base에서 받게 한다
export async function loadCores(base = BASE): Promise<Any> {
  const [srcs, gcSrc] = await Promise.all([Promise.all(CORES.map((f) => get(base, f, false))), get(base, "gc-core.js", false)]);
  const root: Any = {};
  srcs.forEach((src: string) => new Function("module", "require", src).call(root, undefined, undefined));
  const ghFetch = (u: string) => fetch(base + u);
  const GC = new Function("fetch", "db", gcSrc + "\n;return GC;")(ghFetch, undefined);
  return { FlowCore: root.FlowCore, ChartCore: root.ChartCore, FlowView: root.FlowView, StockCore: root.StockCore, FishCore: root.FishCore, ReviewCore: root.ReviewCore, ShareCore: root.ShareCore, GC };
}

async function krFlow(): Promise<Any> {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/kr-flow`, {
    method: "POST", headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" }, body: "{}",
  });
  if (!r.ok) throw new Error(`kr-flow ${r.status}`);
  return r.json();
}

export async function compute(admin: Any, base = BASE): Promise<Any> {
  const today = kstDay(), since24 = addDays(today, -24), since22 = addDays(today, -22);
  const soft = (p: Promise<Any>) => p.catch(() => null);
  const rows = async (q: Any) => { const { data, error } = await q; if (error) throw error; return data || []; };
  const C = await loadCores(base);
  const [kc, short, ft, fish, fut, credit, weekly, flow, follow, weeks, extra, reports, yt, lens, ops, day, review] = await Promise.all([
    soft(get(base, "data/kospi_chart.json")), soft(get(base, "data/short.json")), soft(get(base, "data/foreign_today.json")), soft(get(base, "data/fish.json")),
    soft(get(base, "data/futures.json")), soft(get(base, "data/credit.json")),
    soft(C.GC.loadData()),
    // 화면처럼 한 번 실패하면 3초 뒤 한 번 더
    krFlow().catch(() => new Promise((ok) => setTimeout(ok, 3000)).then(krFlow)).catch(() => null),
    admin.from("study_notes").select("content").eq("id", "follow").maybeSingle().then(({ data }: Any) => { try { return JSON.parse(data?.content || "{}"); } catch { return {}; } }),
    rows(admin.from("sector_weekly").select("*").order("for_date", { ascending: false }).limit(9)),
    rows(admin.from("stock_extra").select("k,data")).then((r: Any[]) => Object.fromEntries(r.map((x) => [x.k, x.data]))),
    rows(admin.from("research_reports").select("kind,nid,d,code,name,broker,title,op,goal,prev,sum,brief,indepth").gte("d", since24).order("d", { ascending: false }).limit(400)),
    rows(admin.from("yt_videos").select("title,summary,stocks,uploaded_at").gte("uploaded_at", since22).order("uploaded_at", { ascending: false }).limit(1500)),
    admin.from("study_notes").select("content").eq("id", "lens").maybeSingle().then(({ data }: Any) => { try { return data?.content ? JSON.parse(data.content) : null; } catch { return null; } }),
    rows(admin.from("market_opinions").select("id,kind,for_date,written_at,slot,headline,stance,tone,body,coverage").eq("kind", "daily").order("for_date", { ascending: false }).order("written_at", { ascending: false }).limit(150)),
    soft(get(base, "data/fish_day.json")),
    rows(admin.from("op_reviews").select("for_date,body").order("for_date", { ascending: false }).limit(1)).then((r: Any[]) => r[0] || null).catch(() => null),
  ]);
  const live = C.ShareCore.market({ kc, flow, short, ft, fut, credit, weekly, follow, weeks, extra, reports, fish, yt, lens, ops, day, review }, C, today);
  const miss = [!kc && "코스피 차트 파일", !flow && "수급(kr-flow)", !weekly && "주봉 파일", !fish && "어장 파일"].filter(Boolean);
  if (miss.length) live.errors = [...(live.errors || []), `못 받은 자료: ${miss.join(", ")}`];
  return live;
}

// 캐시: 수집 시각과 최신 의견이 같고 30분 안이면 저장해 둔 결과
export async function liveFor(admin: Any, base = BASE): Promise<Any> {
  const [col, { data: top }, { data: rv }, { data: saved }] = await Promise.all([
    get(base, "data/collect.json").catch(() => null),
    admin.from("market_opinions").select("id,written_at").order("written_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("op_reviews").select("written_at").order("for_date", { ascending: false }).limit(1).maybeSingle(),
    admin.from("share_page").select("data,at").eq("id", "live").maybeSingle(),
  ]);
  const key = `${col?.at || "?"}|${top?.id || ""}@${top?.written_at || ""}|${rv?.written_at || ""}`;
  if (saved?.data?.key === key && Date.now() - Date.parse(saved.at) < MAX_AGE) return saved.data;
  const live = { ...(await compute(admin, base)), key, srcAt: col?.at || null, liveAt: new Date().toISOString() };
  const { error } = await admin.from("share_page").upsert({ id: "live", data: live, at: live.liveAt });
  if (error) console.error("live 저장 실패:", error.message);
  return live;
}
