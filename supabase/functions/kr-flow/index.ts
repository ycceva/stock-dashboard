// 외국인 수급(연료·방아쇠) 차트에 쓰는 자료를 넘겨주는 함수.
//  - 한국은행 ECOS(일별): 외국인 순매수(유가증권시장, 억 원), 유가증권시장 시가총액(억 원), 원/달러 환율
//  - iShares ETF 일별 주식 수와 NAV: BlackRock 공식 펀드 자료 내려받기(엑셀 XML)의 Historical 시트.
//    EWY(한국), EEM과 IEMG(신흥국, 한국 비중 약 18%). EPFR 펀드플로우(유료) 대신 해외 펀드의 한국 자금을 직접 계산하는 데 쓴다.
//    주식 수가 늘면 새 돈이 들어와 ETF가 새로 발행된 것이고, 줄면 환매로 돈이 빠진 것이다.
//    신흥국 ETF의 한국 비중은 같은 파일 Holdings 시트에서 Location이 한국인 종목 비중을 더해 구한다(지금 비중).
//    자료는 저장하지 않고 부를 때마다 받는다(그래서 매일 최신). 로그인한 사용자만 부를 수 있다.
// ECOS 키는 Supabase 함수 비밀값 ECOS_API_KEY(kr-rates와 같은 값).

import { createClient } from "npm:@supabase/supabase-js@2";

const ECOS: Record<string, [string, string]> = {
  FNB: ["802Y001", "0030000"], // 외국인 순매수(유가증권시장), 억 원, 2003년부터
  MCAP: ["802Y001", "0183000"], // 유가증권시장 시가총액, 억 원
  FX: ["731Y001", "0000001"], // 원/미국달러 매매기준율
};
const START = "20030101";
const FUNDS: Record<string, string> = { EWY: "239681", EEM: "239637", IEMG: "244050" }; // iShares portfolioId
const fundUrl = (id: string) =>
  `https://www.blackrock.com/varnish-api/blk-one01-product-data/product-data/api/v1/get-fund-document?appType=PRODUCT_PAGE&appSubType=ISHARES&targetSite=us-ishares&locale=en_US&portfolioId=${id}&component=fundDownload&userType=individual`;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Point = readonly [string, number | null];

async function fetchEcos([stat, item]: [string, string], key: string, end: string): Promise<Point[]> {
  const url = `https://ecos.bok.or.kr/api/StatisticSearch/${encodeURIComponent(key)}/json/kr/1/100000/${stat}/D/${START}/${end}/${item}`;
  // 주소에 키가 들어 있어 원래 오류 문구는 밖으로 내보내지 않는다
  const res = await fetch(url).catch(() => null);
  if (!res) throw new Error(`ECOS ${item} 연결 실패`);
  if (!res.ok) throw new Error(`ECOS ${item} ${res.status}`);
  const json = await res.json();
  if (!json.StatisticSearch) {
    if (json.RESULT?.CODE === "INFO-200") return [];
    throw new Error(`ECOS ${item} ${json.RESULT?.CODE ?? ""} ${json.RESULT?.MESSAGE ?? ""}`.trim());
  }
  return (json.StatisticSearch.row as { TIME: string; DATA_VALUE: string }[]).map((r) => {
    const v = Number(r.DATA_VALUE);
    return [`${r.TIME.slice(0, 4)}-${r.TIME.slice(4, 6)}-${r.TIME.slice(6, 8)}`, r.DATA_VALUE === "" || Number.isNaN(v) ? null : v];
  });
}

const MONTHS: Record<string, string> = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};
const cellText = (s: string) => s.replace(/<[^>]+>/g, "").trim();
const num = (s: string | undefined) => {
  const v = Number((s ?? "").replaceAll(",", ""));
  return s && s !== "--" && !Number.isNaN(v) ? v : null;
};

const rowsOf = (sheet: string) =>
  [...sheet.matchAll(/<ss:Row[^>]*>([\s\S]*?)<\/ss:Row>/g)].map((row) =>
    [...row[1].matchAll(/<ss:Data[^>]*>([\s\S]*?)<\/ss:Data>/g)].map((m) => cellText(m[1]))
  );
const sheetOf = (xml: string, name: string) =>
  xml.match(new RegExp(`<ss:Worksheet ss:Name="${name}">([\\s\\S]*?)<\\/ss:Worksheet>`))?.[1];

// Historical 시트: [As Of, NAV per Share, Ex-Dividends, Shares Outstanding, ...]
// Holdings 시트: 머리글 줄에 Weight (%), Location 열
async function fetchFund(name: string): Promise<{ sh: Point[]; nav: Point[]; korea: number | null }> {
  const res = await fetch(fundUrl(FUNDS[name]), { headers: { "User-Agent": "Mozilla/5.0" } }).catch(() => null);
  if (!res) throw new Error(`${name} 자료 연결 실패`);
  if (!res.ok) throw new Error(`${name} 자료 ${res.status}`);
  const xml = await res.text();
  const hist = sheetOf(xml, "Historical");
  if (!hist) throw new Error(`${name} 자료 형식이 바뀌었습니다`);
  const sh: Point[] = [], nav: Point[] = [];
  for (const c of rowsOf(hist)) {
    const m = c[0]?.match(/^([A-Z][a-z]{2}) (\d{2}), (\d{4})$/);
    if (!m || !MONTHS[m[1]]) continue; // 머리글 줄
    const date = `${m[3]}-${MONTHS[m[1]]}-${m[2]}`;
    sh.push([date, num(c[3])]);
    nav.push([date, num(c[1])]);
  }
  if (!sh.length) throw new Error(`${name} 자료가 비어 있습니다`);
  let korea: number | null = null;
  const hold = sheetOf(xml, "Holdings");
  if (hold) {
    const rows = rowsOf(hold);
    const head = rows.find((r) => r.includes("Location") && r.includes("Weight (%)"));
    if (head) {
      const li = head.indexOf("Location"), wi = head.indexOf("Weight (%)");
      korea = rows.filter((r) => r[li] === "Korea (South)").reduce((a, r) => a + (num(r[wi]) ?? 0), 0);
    }
  }
  return { sh, nav, korea };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    // 링크 서버(share 함수)는 서버 안 열쇠(service_role)로 부른다(12/22: 공개 링크가 로그인 없이 지금 수급을 계산). 그 밖에는 로그인한 사용자만
    const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const internal = bearer !== "" && bearer === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const user = internal ? null : (await auth.auth.getUser()).data.user;
    if (!internal && !user) {
      return new Response(JSON.stringify({ error: "로그인이 필요합니다" }), {
        status: 401,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }
    const key = Deno.env.get("ECOS_API_KEY")?.trim().replace(/^["']|["']$/g, "");
    if (!key) throw new Error("ECOS_API_KEY 비밀값이 없습니다");
    const today = new Date().toISOString().slice(0, 10).replaceAll("-", "");

    const ids = Object.keys(ECOS);
    const names = Object.keys(FUNDS);
    const [ecos, funds] = await Promise.all([
      Promise.all(ids.map((id) => fetchEcos(ECOS[id], key, today))),
      Promise.all(names.map(fetchFund)),
    ]);
    const all: Record<string, Point[]> = {};
    const korea: Record<string, number | null> = {};
    names.forEach((n, k) => {
      all[`${n}_SH`] = funds[k].sh;
      all[`${n}_NAV`] = funds[k].nav;
      korea[n] = funds[k].korea;
    });
    ids.forEach((id, k) => (all[id] = ecos[k]));

    // 날짜를 하나로 맞춘 표. EWY는 미국 날짜라 한국 휴장일과 다르다(빈 칸은 null).
    const dates = [...new Set(Object.values(all).flatMap((s) => s.map(([d]) => d)))]
      .filter((d) => d >= "2003-01-01").sort();
    const index = new Map(dates.map((d, i) => [d, i]));
    const series: Record<string, (number | null)[]> = {};
    for (const [id, pts] of Object.entries(all)) {
      const arr = new Array(dates.length).fill(null);
      for (const [d, v] of pts) if (index.has(d)) arr[index.get(d)!] = v;
      series[id] = arr;
    }
    return new Response(JSON.stringify({ dates, series, korea }), {
      headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "max-age=3600" },
    });
  } catch (e) {
    console.error("kr-flow 실패:", String((e as Error).message ?? e));
    return new Response(JSON.stringify({ error: String((e as Error).message ?? e) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
