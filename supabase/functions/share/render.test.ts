// deno test supabase/functions/share/render.test.ts (예시 자료. 실제 관심종목은 공개 저장소에 적지 않는다)
import { render } from "./render.ts";

const ix = (close: number, c20: number, v60: number, name: string, hi = false) => ({ asOf: "2026-12-21", close, chg1d: 0.4, chg5d: 2.1, chg20d: c20, vs20: 3.2, vs60: v60, newHigh20: hi, fromHi60: -20.1, name });
export const D = {
  v: 1, builtAt: "2026-12-22 08:31 KST",
  indices: { kospi: ix(5290.34, 12.4, -5.3, "역배열"), kosdaq: ix(759.19, 19.5, 1.6, "혼조", true), lead: { who: "kq", gap: 7.1, text: "코스닥이 20일 7.1%p 앞섬" } },
  chart: { asOf: "2026-12-21", trend: { name: "역배열", ma20: 5118, ma60: 5590, ma120: 6010, gap20Pct: 3.4 }, temperature: { label: "보통", rsi: 55.2, pctB: 0.71 },
    position: { low60d: { date: "2026-11-24", v: 4590, fromPct: 15.3 }, high1y: { date: "2026-10-02", v: 7080, fromPct: -25.3 } }, volumeVs20d: 1.12, investors: { foreign: -0.29, inst: 0.1, foreign5d: -1.2, inst5d: 0.4 } },
  flow: { asOf: "2026-12-19", verdict: { v: "매도 우위", why: "외국인 11일째 순매도" }, foreign: { today: -0.29, week: -1.1, prevWeek: -5.4, month: -12.2 },
    run: { buying: false, days: 11, from: "2026-12-05", sum: -12.16 }, etf: { sum5: -3.2, sum20: -8.1, streakWeeks: 3, streakInflow: false }, usdkrw: { now: 1349.9, week: 4.1, month: 12.3 },
    futures: { since: "2026-12-22", asOf: "2026-12-22", last: 0.02, week: 0.02, weekDays: 1, runDays: 1, runBuying: true, withSpot: "현물 매도, 선물 미미" },
    credit: { asOf: "2026-12-18", since: "2021-10-26", chip: "낮음", kospi: 19.6, kospiPctOfMcap: 0.464, kospiRankPct: 28, kosdaq: 6.23, kosdaqRankPct: 3, forcedAvg5: 52, forcedMedian: 119, forcedTop10: 481, deposit: 85.3 } },
  rates: { us10y: 4.99, us10yChg1m: 0.21, usSpread10y3m: 0.6, usSpread10y2y: 0.18, kr10y: 3.4, kr10yChg1m: 0.1, usHighYieldSpread: 3.71, roomTo52: 1.49 },
  price: { verdict: { v: "금리 부담", why: "인상 경로" }, scorecard: [{ name: "근원 PCE", now: "3.26%", line: "2%", position: "목표 위", why: "재가속" }] },
  cycle: { verdict: { v: "확장 후반", why: "선행지수 꺾임" }, phase: { chip: "조정형 경고", text: "긴축 쪽 둘" }, price: { chip: "싸다", text: "버는 돈으로 보면 싸다" },
    checks: [{ name: "장기금리", side: "긴축, 밸류 쪽", state: "경고", now: "4.99%", sub: "5% 바로 아래" }] },
  fish: { kr: { asof: "2026-12-21", bySector: [{ sector: "사이버보안", n: 16, upTrend: 15, vs20w: 29.5, day: 1.2, zone: 11 }] }, us: { asof: "2026-12-19", bySector: [{ sector: "사이버보안", n: 12, upTrend: 9, vs20w: 12.8, day: 0.5, zone: 10 }] } },
  sectors: [{ name: "AI 반도체", word: "흔들림", dir: "약화", one: "메모리 가격 고점 논쟁", next: ["1/8 삼성전자 잠정실적"], reps: [{ name: "예시전자", mk: "KR", chgWeekPct: -2.1 }] }],
  stocks: [{ name: "예시전자", mk: "KR", sector: "AI HW", state: "위 3주째", chgWeekPct: -2.1, gap20Pct: 4.2, volX: 1.3, target: { goal: 120000, broker: "KB", d: "12/10" }, signals: [], story: { since: "11/2", why: "HBM 점유율", lastWeek: "그대로", off: ["점유율 하락"] } },
    { name: "EXMPL", mk: "US", sector: "보안", state: "아래 2주째", chgWeekPct: 3.3, gap20Pct: -1.1, signals: ["20주선 바로 아래", "소식"], news: "12/20 대형 계약" },
    { name: "EXMP2", mk: "US", sector: "보안", state: "위 1주째", chgWeekPct: -16.0, gap20Pct: 2.0, partial: true, signals: ["큰 등락"] }],
  score: { asOf: "2026-12-21", stances: [{ stance: "비중 유지", tone: "mid", from: "2026-12-03", to: "2026-12-11", ks: -5.3, kq: -3.3, v: "늦음" }, { stance: "경계", tone: "dn", from: "2026-12-12", to: null, ks: 4.5, kq: 7.2, v: "빗나감" }],
    themes: [{ name: "사이버보안", mk: "KR", v: "주도", side: "up", from: "2026-12-14", to: null, ret: 6.1, idx: 1.2, diff: 4.9, res: "맞음" }],
    picks: { n: 17, old: 14, beat: 12, median: 4.6, res: "잘 고름", none: ["로봇 부품"], rows: [{ n: "EXMPL", mk: "US", d: "2026-12-01", ret: 20.1, idx: 2.0, diff: 18.1 }] },
    conds: { days: 9, late: [], moved: [], flips: [{ d: "2026-12-12", from: "비중 유지", to: "경계", done: 1, all: 3 }], res: "먼저 바꿈" } },
  review: { date: "2026-12-19", headline: "경계가 길었다", own: { v: "비중 유지", why: "코스닥이 고점을 넘었다" }, rebut: [{ said: "외국인이 돌아올 때까지 기다린다", d: "12/18", but: "기관이 사서 올랐다", proof: "기관 +3.5조" }],
    fixes: [{ t: "살 가격을 적는다", state: "live", until: "2027-01-16", a: { did: 2, na: 1, no: 0 } }] },
};
export const DAY = { for_date: "2026-12-22", stance: "경계", tone: "dn", body: {
  say: "경계를 유지한다.\n오늘은 새로 사지 않는다.",
  top: { line: "선물은 샀지만 현물은 판다", next: "23일 밤 PCE", todo: ["외국인 현물 확인"], press: [{ n: "−12.16조", t: "외국인 현물 매도", no: 3 }], hold: [{ n: "PER 7.1배", t: "싸다", no: 2 }],
    lead: [{ name: "사이버보안", mk: "KR", v: "주도", n: "16개 중 15개 상승 추세", do: "눌림에서 리포트 붙은 종목" }] },
  conds: [{ label: "비중 유지로 복귀", tone: "up", if: "외국인 순매수 전환", items: [{ t: "외국인 순매수", ok: false, now: "11일째 순매도" }] }],
  grades: { 1: { v: "금리 부담", tone: "dn", why: "인상 경로" }, 3: { v: "매도 우위", tone: "dn", why: "외국인" } },
  issues: [{ tag: "첫 신호", head: "외국인 선물 매수 롤오버", body: "31,000계약", so: "현물이 따라오나", src: "채널 12/19" }],
  sched: [{ d: "2026-12-23", when: "밤", t: "美 PCE", w: "연말 방향", exp: "근원 0.2%", good: "0.2% 이하", bad: "0.3% 이상" }],
  picks: [{ kind: "섹터", name: "사이버보안(EXMPL)", tone: "up", reason: "명당 11개", cond: "리포트 붙은 종목" }],
  secs: [{ name: "AI SW", dir: "강화", one: "모델 회사 상장 기대" }], cats: [{ name: "EXMPL", code: "EXMPL", dir: "호재", what: "계약", src: "뉴스" }] } };
Deno.test("숫자가 의견보다 먼저, 모든 장이 나온다", () => {
  const t = render(D, DAY);
  const at = (s: string) => { const i = t.indexOf(s); if (i < 0) throw new Error("없음: " + s); return i; };
  const order = ["읽는 AI에게", "## 1. 시장 숫자", "### 두 지수", "### 수급", "### 금리, 물가", "### 경기와 밸류", "## 2. 섹터 흐름", "## 3. 내 관심섹터와 관심종목", "## 4. Claude 투자의견", "## 5. 채점", "## 6. 반박"];
  order.reduce((p, s) => { const i = at(s); if (i < p) throw new Error("순서: " + s); return i; }, -1);
  for (const s of ["5,290.34", "+19.5%", "20일 고점 돌파", "순매도 11일째", "16 | 15개 | +29.5%", "120,000원(KB 12/10)", "돈이 가는 곳: 사이버보안(국내) 주도", "아직 외국인 순매수", "이번 주 현물과 짝: 현물 매도, 선물 미미", "개인 빚(금투협, 12/18): 낮음. 코스피 신용잔고 19.6조(시가총액의 0.46%", "반대매매 5일 평균 52억", "| 경계 | 12/12~지금 | 빗나감 | +4.5% | +7.2% |", "14개 중 12개", "EXMPL(12/1 고름): +20.1%", "12/12 경계로 바꿀 때 전날 조건 3개 중 1개", "반영 2일, 해당 없음 1일"]) at(s);
});

Deno.test("신호 있는 관심종목이 등락 큰 순으로 위에, 정의와 채점 방식이 붙는다", () => {
  const t = render(D, DAY);
  const at = (s: string) => { const i = t.indexOf(s); if (i < 0) throw new Error("없음: " + s); return i; };
  if (!(at("### 이번 주 신호 있는 관심종목 2개(전체 3개 중") < at("| 큰 등락 | EXMP2") && at("| 큰 등락 | EXMP2") < at("| 20주선 바로 아래, 소식 | EXMPL") && at("| 20주선 바로 아래, 소식 | EXMPL") < at("### 조용한 관심종목 1개"))) throw new Error("순서");
  for (const s of ["−16.0%(잠정)", "EXMPL 소식: 12/20 대형 계약", "깨지는 신호: 점유율 하락", "숫자 정의", "외국인 현물(코스피만, 선물 빠짐)", "명당 = 차트, 수급, 핫이슈", "아직 이름", "그날 아침에 알 수 있던 마지막 종가"]) at(s);
});

Deno.test("숫자 사본이 없어도 의견은 나온다", () => {
  const t = render(null, DAY);
  if (!t.includes("지금 계산하지 못해 대시보드 사본(없음)") || !t.includes("## 1. 시장 숫자\n아직 없음") || t.includes("### 금리") || !t.includes("## 4. Claude 투자의견 (2026-12-22)") || t.includes("## 6.")) throw new Error(t.slice(0, 300));
});

Deno.test("표 칸의 세로줄과 줄바꿈은 칸을 깨지 않는다", () => {
  const d = { ...D, stocks: [{ name: "가|나", mk: "KR", state: "위\n1주째" }] };
  if (!render(d, null).includes("| 가/나 | 국내 |  | 위 1주째 |")) throw new Error("표 깨짐");
});
