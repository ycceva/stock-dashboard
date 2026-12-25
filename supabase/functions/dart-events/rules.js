// DART 공시 → 내 종목 일정 행(순수 계산, 시험 tests/dart-events.test.mjs). 행의 모양은 마이그레이션 20261225_calendar_stock_events.sql
// stk.auto = 이 함수가 넣은 행의 열쇠, stk.rcept = 그 근거 공시 번호. 손으로 넣은 행에는 둘 다 없다.
const DAY = 86400_000;
const num = (v) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
export const iso = (v) => { const m = String(v ?? "").match(/(\d{4})\D*(\d{2})\D*(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
export const add = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const weekday = (d) => { const w = new Date(d).getUTCDay(); return w === 6 ? add(d, 2) : w === 0 ? add(d, 1) : d; };
const man = (n) => (n >= 1e5 ? `${Math.round(n / 1e4).toLocaleString("en-US")}만` : n.toLocaleString("en-US")) + " 주";
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const link = (r) => `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r}`;

const BONDS = [
  { api: "cvbdIsDecsn", name: "전환사채", w: "전환", from: "cvrqpd_bgd", prc: "cv_prc", cnt: "cvisstk_cnt", vs: "cvisstk_tisstk_vs" },
  { api: "exbdIsDecsn", name: "교환사채", w: "교환", from: "exrqpd_bgd", prc: "ex_prc", cnt: "extg_stkcnt", vs: "extg_tisstk_vs" },
  { api: "bdwtIsDecsn", name: "신주인수권부사채", w: "신주인수권", from: "expd_bgd", prc: "ex_prc", cnt: "nstk_isstk_cnt", vs: "nstk_isstk_tisstk_vs" },
];
export const APIS = [...BONDS.map((b) => b.api), "fricDecsn", "piicDecsn", "estkRs"];

// 한 종목. dec = { api: [공시] }(estkRs는 group 배열), list = 최근 공시 목록, today = 'YYYY-MM-DD'. 앞으로 남은 것만 돌려준다
export function events({ c, dec = {}, list = [], today }) {
  const out = [];
  const put = (auto, word, rcept, d, end, title, approx, stk) => {
    if (!d || (end || d) < today) return;
    out.push({ word, event_date: d, end_date: end, title, category: "e", approx, stk: { mk: "KR", c, k: "매물", ...stk, url: link(rcept), auto, rcept } });
  };
  for (const b of BONDS) for (const x of dec[b.api] ?? []) {
    const n = num(x[b.cnt]), p = num(x[b.prc]), pct = num(x[b.vs]);
    put(`${b.api}:${c}:${x.bd_tm}`, b.w, x.rcept_no, iso(x[b.from]), null, `${x.bd_tm}회차 ${b.w} 시작${n ? `, ${man(n)}` : ""}`, false, {
      ok: true, so: p ? `${b.w}가 ${p.toLocaleString("en-US")}원보다 주가가 높으면 주식으로 바뀔 수 있다` : "이날부터 주식으로 바꿀 수 있다",
      ...(pct ? { pct: +pct.toFixed(1), of: "발행주식 대비" } : {}), src: `DART ${b.name} 발행 공시`,
      more: [`공시 때 숫자다. 증자나 주가 하락으로 ${b.w}가와 주식 수가 바뀔 수 있다.`],
    });
  }
  for (const x of dec.fricDecsn ?? []) {
    const n = num(x.nstk_ostk_cnt), was = num(x.bfic_tisstk_ostk), base = iso(x.nstk_asstd);
    put(`fric:${c}:${base}`, "신주 상장", x.rcept_no, iso(x.nstk_lstprd), null, "무상증자 신주 상장", false, {
      ok: true, so: `${n ? `새 주식 ${man(n)}가` : "새 주식이"} 거래된다`, ...(n && was ? { sz: `${+((n + was) / was).toFixed(1)}배`, of: "주식 수" } : {}), src: "DART 무상증자 결정 공시",
      more: base ? [`기준일 ${md(base)} 직전 거래일에 권리락으로 주가가 낮게 조정된다. 급락이 아니다.`] : [],
    });
  }
  // 유상증자는 결정 공시에 날짜 칸이 없어 증권신고서(estkRs)의 청약일을 쓴다. 제3자배정은 신고서가 없어 못 잡는다
  const G = dec.estkRs ?? [], gen = G.find((g) => /일반사항/.test(g.title))?.list ?? [], kinds = G.find((g) => /증권의종류/.test(String(g.title).replace(/\s/g, "")))?.list ?? [];
  for (const x of gen) {
    const ds = (String(x.sbd ?? "").match(/\d{4}\D*\d{2}\D*\d{2}/g) ?? []).map(iso);
    const n = num(kinds.find((k) => k.rcept_no === x.rcept_no)?.stkcnt), pay = iso(x.pymd);
    const was = num([...(dec.piicDecsn ?? [])].sort((a, b) => (a.rcept_no < b.rcept_no ? 1 : -1))[0]?.bfic_tisstk_ostk);
    put(`estk:${c}:${iso(x.asstd) ?? ds[0]}`, "청약", x.rcept_no, ds[0] ?? null, ds[1] && ds[1] !== ds[0] ? ds[1] : null, `유상증자 청약${n ? `, ${man(n)}` : ""}`, false, {
      ok: true, so: "새 주식은 납입 뒤에 상장한다. 상장일은 확인 전", ...(n && was ? { pct: +((n / was) * 100).toFixed(1), of: "기존 주식 대비" } : {}), src: "DART 증권신고서",
      more: pay ? [`납입일 ${md(pay)}.`] : [],
    });
  }
  // 임원, 주요주주 거래계획: 신고하고 30일 뒤부터 30일 안에 거래한다. 목록에는 물량도, 사는지 파는지도 없다
  const plans = list.filter((x) => /거래계획/.test(x.report_nm));
  for (const x of plans) {
    if (/철회/.test(x.report_nm) || plans.some((y) => /철회/.test(y.report_nm) && y.flr_nm === x.flr_nm && y.rcept_no > x.rcept_no)) continue;
    const d = weekday(add(iso(x.rcept_dt), 30));
    put(`plan:${c}:${x.rcept_no}`, x.flr_nm, x.rcept_no, d, add(d, 29), `${x.flr_nm} 거래 계획`, true, {
      ok: false, so: "사는지 파는지, 몇 주인지는 공시에서 확인", src: "DART 거래계획보고서. 날짜는 신고일 30일 뒤로 계산", more: ["임원과 주요주주가 미리 신고한 거래다."],
    });
  }
  const last = new Map();
  for (const e of out) { const p = last.get(e.stk.auto); if (!p || p.stk.rcept < e.stk.rcept) last.set(e.stk.auto, e); }
  return [...last.values()];
}

// 이미 있는 행과 견준다. 손으로 넣은 행(auto 없음)이 같은 종목, 7일 안, 같은 말이면 건너뛴다. 넣었던 행은 근거 공시가 새로 나왔을 때만 고친다
export function plan(found, rows) {
  const add_ = [], upd = [], skip = [];
  for (const { word, ...e } of found) {
    const mine = rows.find((r) => r.stk?.auto === e.stk.auto);
    if (mine) { if (mine.stk.rcept < e.stk.rcept) upd.push({ id: mine.id, row: e }); continue; }
    const hand = rows.find((r) => r.stk && !r.stk.auto && r.stk.mk === "KR" && r.stk.c === e.stk.c && r.title.includes(word) && Math.abs(Date.parse(r.event_date) - Date.parse(e.event_date)) <= 7 * DAY);
    if (hand) skip.push({ id: hand.id, hand: hand.event_date, found: e.event_date, title: e.title }); else add_.push(e);
  }
  return { add: add_, upd, skip };
}
