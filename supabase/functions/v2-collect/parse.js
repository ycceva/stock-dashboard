// v2-collect가 받은 원자료를 관측 줄 [{k, d, v, unit, src, tol?, edge?}]로 바꾼다. 계산만 한다(시험은 tests/v2-strand.test.mjs).
// 한번 쌓이면 지울 수 없다. 끝나지 않은 장의 값은 넣지 않고, 빈 값은 0이 아니라 없는 것이며, 모양이나 크기가 이상하면 그 자료원은 통째로 넣지 않는다(throw).
export const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
const num = (v) => typeof v === "number" && Number.isFinite(v);
// 글로 온 숫자. 빈칸, null, '-'는 없는 값이고, 숫자가 아닌 글이면 멈춘다
export function read(v) { if (v == null) return null; const s = String(v).trim(); if (s === "" || s === "." || s === "-") return null; if (!/^[+-]?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) throw new Error("숫자가 아닌 값이 왔다"); return Number(s.replace(/,/g, "")); }
// 뉴욕의 지금 날짜와 시각
const NY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const ny = (t) => { const p = Object.fromEntries(NY.formatToParts(t).map((x) => [x.type, x.value])); return [`${p.year}-${p.month}-${p.day}`, `${p.hour}:${p.minute}`]; };
// 자료마다 있을 수 있는 크기. 벗어나면 단위나 자료가 바뀐 것이다
const RANGE = { "kr.kospi": [500, 50000], "kr.foreign": [-2e5, 2e5], "kr.vol": [1e4, 1e7], "kr.cap": [1e6, 3e8], "us.sox": [100, 1e5], "us.credit20": [-50, 50], "us.y10": [0.1, 20], "us.hy": [1, 30], "kr.exvol.semi": [1, 5000], "kr.stock.elec": [1, 5000], "kr.opm.hynix": [-200, 95],
  "us.spx": [500, 50000], "us.vix": [5, 150], "us.y2": [0.01, 20], "us.tip10": [-3, 15], "kr.y10": [0.1, 20], "kr.y3": [0.1, 20], "kr.aa3": [0.1, 25], "fx.krw": [800, 2500], "fx.dxy": [60, 170], "fx.jpy": [70, 250], "oil.wti": [5, 300],
  "us.cpi": [150, 900], "us.ccpi": [150, 900], "us.pce": [70, 400], "us.cpce": [70, 400], "us.ip": [60, 200], "us.cli": [80, 120], "kr.cpi": [50, 300], "kr.ccpi": [50, 300], "kr.lead": [80, 120], "kr.coin": [80, 120], "kr.exp": [1e6, 1e9],
  "kr.exvol.pcb": [1, 5000], "kr.exvol.semieq": [1, 5000], "kr.exvol.comm": [1, 5000], "kr.exvol.power": [1, 5000], "kr.exvol.batt": [1, 5000], "kr.exvol.cable": [1, 5000], "kr.expx.semi": [1, 5000] };
const MON = /^(us\.(cpi|ccpi|pce|cpce|ip|cli)|kr\.(exvol\.|expx\.|stock\.|opm\.|cpi|ccpi|lead|coin|exp$))/, BOND = /^kr\.(y10|y3|aa3)$/;   // 달이나 분기마다 나오는 것, 한국 채권(그날 저녁에 확정)
// 그 기간이 끝났나(지금 시각으로). 자료원이 먼저 올려도 끝나지 않은 장, 달, 분기의 값은 넣지 않는다
function over(k, d, now) {
  const kst = new Date(now + 9 * 3600e3).toISOString(); if (BOND.test(k)) return d < kst.slice(0, 10); if (/^(us|fx|oil)\./.test(k) && !MON.test(k)) { const [t, hm] = ny(now); return d < t || (d === t && hm >= "16:15"); }
  if (/^kr\.(kospi|foreign|vol|cap)$/.test(k)) return `${d}T15:45` <= kst.slice(0, 16); const e = new Date(d + "T00:00:00Z"); if (e.getUTCDate() !== 1) throw new Error(`${k} 기간의 첫날이 아니다`); e.setUTCMonth(e.getUTCMonth() + (k.startsWith("kr.opm") ? 3 : 1)); return e.toISOString().slice(0, 10) <= kst.slice(0, 10);
}
//  open(시장, 날짜): 그날 장이 서는 날인가(judge-core.js의 휴장일 목록). 휴장일의 시세가 오면 자료나 목록이 틀린 것이라 멈춘다
export function check(rows, now, open) {
  const today = new Date(now + 9 * 3600e3).toISOString().slice(0, 10); rows = rows.filter((r) => !/^\d{4}-\d\d-\d\d$/.test(r.d) || r.d > today || over(r.k, r.d, now));   // 모양이 틀리거나 앞날인 것은 아래에서 통째로 멈춘다
  const S = new Map(); for (const r of rows) {
    const q = RANGE[r.k]; if (!q) throw new Error(`모르는 자료 ${r.k}`); if (!num(r.v) || r.v < q[0] || r.v > q[1]) throw new Error(`${r.k} ${r.d} 값의 크기가 이상하다`);
    if (!/^\d{4}-\d\d-\d\d$/.test(r.d) || addDays(r.d, 0) !== r.d || r.d > today) throw new Error(`${r.k} 날짜가 이상하다`); if (!MON.test(r.k) && new Date(r.d + "T00:00:00Z").getUTCDay() % 6 === 0) throw new Error(`${r.k} ${r.d}은 주말이다`);
    const m = /^kr\.(kospi|foreign|vol|cap)$/.test(r.k) ? "kr" : /^us\.(sox|spx|credit20)$/.test(r.k) ? "us" : null; if (m && !open(m, r.d)) throw new Error(`${r.k} 휴장으로 아는 ${r.d}에 값이 있다`);   // 채권(10년물, 하이일드)은 주식과 쉬는 날이 달라 보지 않는다
    const i = `${r.k}|${r.d}`; if (S.has(i)) throw new Error(`${r.k} ${r.d} 값이 둘이다`); S.set(i, 1);
  }
  return rows;
}
const since = (L, from) => L.filter((r) => r.d >= from);

// data/kospi_chart.json: 종가, 거래량, 투자자별 순매수(억 원). updated는 수집한 한국 시각이다. 그날 15:45가 지나 받은 날만 종가다
export function kospi(j, from, now) {
  const m = String(j?.updated ?? "").match(/^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)/); if (!m) throw new Error("코스피 파일에 받은 때가 없다"); const at = `${m[1]} ${m[2]}`, done = (d) => at >= `${d} 15:45`;
  if (at > new Date(now + 9 * 3600e3 + 6e5).toISOString().slice(0, 16).replace("T", " ")) throw new Error("코스피 파일의 받은 때가 앞날이다"); if (!/순매수 억 원/.test(j.unit || "") || !/거래량 천 주/.test(j.unit || "")) throw new Error("코스피 파일의 단위가 바뀌었다");
  const out = [];
  for (const r of j.day) if (done(r[0])) { if (num(r[4])) out.push({ k: "kr.kospi", d: r[0], v: r[4], unit: "지수", src: "네이버" }); if (num(r[5])) out.push({ k: "kr.vol", d: r[0], v: r[5], unit: "천 주", src: "네이버" }); }
  return since(out, from);
}
// 외국인 순매수는 급락 신호를 센 과거 연구와 같은 KRX 값을 쓴다(네이버는 하루에 몇십억 원씩 다르다. 1/2 확인). inv는 data/daily_log.json(scan_log.py)의 {날짜: {KOSPI: [외국인, 연기금, 사모]}}
export function foreign(inv, updated, now) {
  const m = String(updated ?? "").match(/^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)/); if (!m) throw new Error("수급 파일에 받은 때가 없다"); const at = `${m[1]} ${m[2]}`; if (at > new Date(now + 9 * 3600e3 + 6e5).toISOString().slice(0, 16).replace("T", " ")) throw new Error("수급 파일의 받은 때가 앞날이다");
  const out = Object.entries(inv || {}).filter(([d, v]) => at >= `${d} 15:45` && num(v?.KOSPI?.[0])).map(([d, v]) => ({ k: "kr.foreign", d, v: v.KOSPI[0], unit: "억 원", src: "KRX" })); if (!out.length) throw new Error("수급이 비었다"); return out.sort((a, b) => (a.d < b.d ? -1 : 1));
}
// 야후 일봉 → Map(날짜 → 값 또는 null). 장이 선 날인데 값이 비면 null로 남긴다. 뉴욕 시각으로 16시 15분이 지나야 그날 종가다
//  want: 부른 종목. 답에 적힌 종목이 다르면 멈춘다. 같은 날의 값이 둘이면 같은 값일 때만 받는다
export function yahoo(j, now, adj, want) {
  const r = j?.chart?.result?.[0], a = adj ? r?.indicators?.adjclose?.[0]?.adjclose : r?.indicators?.quote?.[0]?.close, [today, hm] = ny(now), m = new Map(); if (!Array.isArray(r?.timestamp) || !Array.isArray(a) || a.length !== r.timestamp.length) throw new Error("야후 자료의 모양이 다르다");   // 배당을 뺀 값이 없다고 보통 종가로 바꾸지 않는다
  if (r.meta?.symbol !== want) throw new Error("야후가 다른 종목의 시세를 줬다");
  r.timestamp.forEach((t, i) => { const d = ny(t * 1000)[0], v = num(a[i]) && a[i] > 0 ? a[i] : null; if (!(d < today || (d === today && hm >= "16:15"))) return; if (m.has(d) && m.get(d) !== v) throw new Error(`야후 ${d} 값이 둘이다`); m.set(d, v); });
  return m;
}
export const sox = (m, from) => since([...m].filter(([, v]) => v != null).map(([d, v]) => ({ k: "us.sox", d, v: Math.round(v * 100) / 100, unit: "지수", src: "야후", tol: 0.011 })), from);
export const index = (k, m, from) => since([...m].filter(([, v]) => v != null).map(([d, v]) => ({ k, d, v: Math.round(v * 100) / 100, unit: "지수", src: "야후", tol: 0.011 })), from);
// 환율과 유가(야후 일봉). 거래소마다 하루가 시작되는 때가 달라 답에 적힌 시차로 날짜를 낸다. 주말과 끝나지 않은 날은 뺀다
export function fx(k, j, now, want, unit, from) {
  const r = j?.chart?.result?.[0], a = r?.indicators?.quote?.[0]?.close, off = r?.meta?.gmtoffset; if (!Array.isArray(r?.timestamp) || !Array.isArray(a) || a.length !== r.timestamp.length || !num(off)) throw new Error("야후 자료의 모양이 다르다"); if (r.meta.symbol !== want) throw new Error("야후가 다른 종목의 시세를 줬다");
  const m = new Map(), today = ny(now)[0]; r.timestamp.forEach((t, i) => { const d = new Date((t + off) * 1000).toISOString().slice(0, 10); if (num(a[i]) && a[i] > 0 && d < today && new Date(d + "T00:00:00Z").getUTCDay() % 6) m.set(d, Math.round(a[i] * 1e4) / 1e4); });
  return since([...m].map(([d, v]) => ({ k, d, v, unit, src: "야후", tol: Math.abs(v) * 2e-4 })), from);
}
// 배당을 뺀 종가는 배당 때마다 지난 값이 모두 바뀐다. 그래서 값이 아니라 20거래일 변화율을 쌓는다. 21거래일이 하루도 빠짐없이 둘 다 있을 때만 낸다
// isOpen: 그날 뉴욕 장이 서는 날인가(judge-core.js의 휴장일). 두 자료가 함께 빠진 날도 이것으로 안다
export function credit(hyg, ief, from, isOpen) {
  const K = [...new Set([...hyg.keys(), ...ief.keys()])].sort(), D = []; if (K.some((d) => !isOpen(d))) throw new Error("휴장으로 아는 날에 미국 시세가 있다"); for (let d = K[0]; d <= K.at(-1); d = addDays(d, 1)) if (isOpen(d)) D.push(d);
  const R = D.map((d) => (hyg.get(d) > 0 && ief.get(d) > 0 ? hyg.get(d) / ief.get(d) : null)), out = [];
  for (let i = 20; i < D.length; i++) { const L = R.slice(i - 20, i + 1); if (L.every((x) => x != null)) out.push({ k: "us.credit20", d: D[i], v: Math.round((L[20] / L[0] - 1) * 1e8) / 1e6, unit: "%", src: "야후 HYG, IEF", tol: 0.03, edge: -3 }); }
  return since(out, from);
}
export function fred(k, j, from, unit, src) { if (!Array.isArray(j?.observations)) throw new Error(`${k} FRED 자료의 모양이 다르다`); return since(j.observations.map((o) => ({ k, d: o.date, v: read(o.value), unit, src })).filter((r) => r.v != null && (MON.test(k) || new Date(r.d + "T00:00:00Z").getUTCDay() % 6)), from); }   // 하이일드는 월말이 주말이면 그 주말 날짜로도 값이 온다. 장이 선 날이 아니므로 뺀다
// 재무부 표로 FRED에 아직 없는 날만 잇는다(같은 값의 원본)
export function treasury(csv, have, from, k = "us.y10", col = /^10 yr$/i) {
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.split(",").map((c) => c.replaceAll('"', "").trim())), i = head.findIndex((c) => col.test(c)); if (i < 1) throw new Error("재무부 표에서 만기 칸을 못 찾음");
  const last = have.map((r) => r.d).sort().at(-1) || from;
  return rows.map((r) => ({ k, d: r[0].replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$1-$2"), v: read(r[i]), unit: "%", src: "미 재무부" })).filter((r) => r.v != null && r.d > last);
}
//  want {stat, item: [코드…], unit}: 부른 통계표와 항목. 답에 적힌 것과 모두 같아야 한다
export function ecos(k, j, from, unit, want) {
  const L = j?.StatisticSearch?.row; if (!Array.isArray(L)) { if (j?.RESULT?.CODE === "INFO-200") return []; throw new Error(`한국은행 ${j?.RESULT?.CODE || "자료의 모양이 다르다"}`); }
  if (j.StatisticSearch.list_total_count > L.length) throw new Error("한국은행 자료가 잘려 왔다"); if (L.some((r) => r.STAT_CODE !== want.stat || want.item.some((c, i) => r[`ITEM_CODE${i + 1}`] !== c))) throw new Error(`${k} 한국은행이 다른 통계를 줬다`); if (L.some((r) => String(r.UNIT_NAME ?? "").replace(/\s/g, "") !== want.unit)) throw new Error(`${k} 한국은행 단위가 바뀌었다`);
  return since(L.map((r) => { const t = String(r.TIME); if (t.length !== (want.daily ? 8 : 6) || !/^\d+$/.test(t)) throw new Error("한국은행 날짜의 모양이 다르다"); return { k, d: `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8) || "01"}`, v: read(r.DATA_VALUE), unit, src: "한국은행" }; }).filter((r) => r.v != null), from);
}
// DART 단일회사 주요계정(연결). 한 해의 보고서 넷에서 분기 영업이익률을 낸다. 분기 보고서의 thstrm_amount는 그 석 달 값, 사업보고서는 1년 값이라 4분기는 앞 세 분기를 뺀다. 하나라도 없으면 그 분기는 넣지 않는다
//  부른 회사, 연도, 보고서가 답에 적힌 것과 모두 같아야 한다
const CODE = { 1: "11013", 2: "11012", 3: "11014", 4: "11011" };
//  corp {corp_code, stock_code}: 답에 둘 가운데 하나는 적혀 있어야 하고, 적힌 것은 모두 같아야 한다
export function opm(year, reports, corp) {
  for (const q of [1, 2, 3, 4]) for (const x of reports[q] || []) if (String(x.bsns_year) !== String(year) || x.reprt_code !== CODE[q] || (!x.corp_code && !x.stock_code) || (x.corp_code && x.corp_code !== corp.corp_code) || (x.stock_code && x.stock_code !== corp.stock_code)) throw new Error("DART가 다른 회사나 다른 기간의 보고서를 줬다");
  const pick = (L, names) => { const r = (L || []).filter((x) => x.fs_div === "CFS" && x.sj_div === "IS" && names.includes(String(x.account_nm).replace(/\s/g, ""))); return r.length === 1 ? read(r[0].thstrm_amount) : null; };
  const A = [1, 2, 3, 4].map((q) => [pick(reports[q], ["매출액", "영업수익"]), pick(reports[q], ["영업이익", "영업이익(손실)"])]), out = [];
  A.forEach(([s, p], i) => {
    if (i === 3) { if (A.some((x) => x[0] == null || x[1] == null)) return; s -= A[0][0] + A[1][0] + A[2][0]; p -= A[0][1] + A[1][1] + A[2][1]; }
    if (s == null || p == null || !(s > 0)) return;
    out.push({ k: "kr.opm.hynix", d: `${year}-${String(i * 3 + 1).padStart(2, "0")}-01`, v: Math.round(p / s * 1e4) / 100, unit: "%", src: "DART 연결재무제표" });
  });
  return out;
}
