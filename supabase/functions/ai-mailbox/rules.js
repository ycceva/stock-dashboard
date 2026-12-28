// AI 토의 우체통의 규칙(순수 계산, 시험 tests/ai-mailbox.test.mjs). 정한 까닭은 저장소 밖 AI토의_설계.md 5, 6, 9장.
export const WHO = ["muse", "claude"], STEPS = ["verdict", "rebut", "reply", "final"];
export const NAME = { muse: "뮤즈", claude: "클로드" }, STEP = { verdict: "판정", rebut: "반박", reply: "답", final: "최종" };
export const LIMIT = { day: 5, plain: 4, asked: 5, claudeMin: 15, museMin: 30, fails: 3 };  // plain: 한 자리는 큰일 몫으로 남긴다
export const PICKS = ["뮤즈", "클로드", "둘 다", "둘 다 아님"];
const MIN = 60_000, H = 60 * MIN;
const kst = (t) => new Date(t + 9 * H);
export const kstDay = (t) => kst(t).toISOString().slice(0, 10);
const kstMidnight = (t) => Date.parse(kstDay(t) + "T00:00:00Z") - 9 * H;

// ---------- 차례와 보이는 것 ----------
const has = (L, who, step) => L.some((l) => l.who === who && l.step === step);
const both = (L, step) => WHO.every((w) => has(L, w, step));

// 지금 낼 수 있나. 못 내면 까닭을 돌려준다
export function blocked(L, who, step) {
  if (has(L, who, step)) return `${STEP[step]}은 이미 냈다. 고칠 수 없다`;
  const need = { rebut: "verdict", reply: "rebut", final: "reply" }[step];
  if (need && !both(L, need)) return `둘의 ${STEP[need]}이 모두 들어온 뒤에 낼 수 있다`;
  return null;
}
export const next = (L, who) => STEPS.find((s) => !has(L, who, s) && !blocked(L, who, s)) ?? null;

// 상대 글은 자기 같은 차례를 낸 뒤에만 보인다. 답은 넣는 대로 보인다. 다 끝난 토의는 모두 보인다
export const visible = (L, who, status) => L.filter((l) => l.who === who || status === "done" || l.step === "reply" || has(L, who, l.step));

// 지금 누구를 기다리나. 뮤즈가 먼저 내야 클로드가 깬다(클로드는 두 번만 깬다)
export function waiting(L) {
  if (!has(L, "muse", "verdict")) return ["muse"];
  if (!has(L, "claude", "verdict")) return ["claude"];
  if (!both(L, "rebut")) return WHO.filter((w) => !has(L, w, "rebut"));
  if (!has(L, "muse", "reply")) return ["muse"];
  if (!has(L, "claude", "reply") || !has(L, "claude", "final")) return ["claude"];
  return has(L, "muse", "final") ? [] : ["muse"];
}
// 지금 눌러야 할 벨(1, 2). 없으면 0. 이미 눌렀는지는 부르는 쪽이 본다
export const ringFor = (L) => (!has(L, "muse", "verdict") ? 0 : !has(L, "claude", "verdict") ? 1 : has(L, "muse", "reply") && !has(L, "claude", "final") ? 2 : 0);

// 너무 오래 답이 없으면 닫을 까닭. 벨을 안 달았으면(bell=false) 클로드는 사람이 부르는 것이라 재지 않는다
export function expired(T, L, now, bell) {
  const last = Math.max(...[T.opened_at, T.ring1_at, T.ring2_at, ...L.map((l) => l.at)].filter(Boolean).map((x) => Date.parse(x)));
  for (const w of waiting(L)) {
    if (w === "claude" && !bell) continue;
    const m = w === "claude" ? LIMIT.claudeMin : LIMIT.museMin;
    if (now - last > m * MIN) return `${NAME[w]}가 ${m}분 동안 답이 없음`;
  }
  return null;
}
// 오늘 더 열 수 있나. today = 최근에 연 주제들
export function overLimit(topics, { asked, big }, now) {
  const t = topics.filter((x) => Date.parse(x.opened_at) >= kstMidnight(now)), n = t.filter((x) => !x.asked).length;
  if (asked) return t.length - n >= LIMIT.asked ? `사용자가 시킨 토의도 하루 ${LIMIT.asked}건까지다` : null;
  if (n >= LIMIT.day) return `오늘 토의 ${LIMIT.day}건을 다 썼다`;
  return n >= LIMIT.plain && !big ? "남은 한 자리는 큰일 몫이다. 큰일이면 big을 true로 보낸다" : null;
}
// 끝난 토의가 셋 내리 실패인가(다시 켠 시각 뒤의 것만)
export const tooManyFails = (closed, since) => {
  const c = closed.filter((x) => !since || Date.parse(x.closed_at) > Date.parse(since)).slice(0, LIMIT.fails);
  return c.length === LIMIT.fails && c.every((x) => x.status === "fail");
};

// ---------- 글의 칸 ----------
const str = (v) => typeof v === "string" && v.trim().length > 0;
const url = (v) => typeof v === "string" && /^https?:\/\/[^\s]+\.[^\s]+/.test(v.trim());
const arr = (v) => (Array.isArray(v) ? v : []);
// 알림에 그대로 실리는 칸은 길이를 막는다. 비었거나 넘치면 까닭을 붙여 돌려준다
const line = (v, max, name) => (!str(v) ? name : [...v.trim()].length > max ? `${name}(${max}자까지, 지금 ${[...v.trim()].length}자)` : null);
export const MAX = { what: 150, conclusion: 80, answer: 60, claim: 80, why: 100, decide: 60 };
const NONE = "없음";
const CONF = ["낮음", "보통", "높음"], HOW = ["받아침", "받아들임", "주장을 다듬음", "보류"], BASIS = ["원문 확인", "논리만", "못 엶"];
export const ASK = ["무엇이 바뀌었나", "공식인가", "누가 이익이고 손해인가", "어떤 경로로", "이미 반영됐나", "얼마나 갈 일인가", "내 관심종목은", "전에도 있었나", "틀렸다면 무엇을 보나", "지금 어떻게 보나"];
// 합격선(설계서 5장). 하나라도 "없음"이면 결론 앞에 "자료 부족"을 붙여야 한다
const BAR = { source: "원문이나 서로 다른 두 곳의 출처", path: "경로에 든 숫자(금액, 비중, 물량, 세율)", vsIndex: "발표 전후 주가와 지수 대비", story: "관심종목을 담은 이유와의 이어짐", wrong: "틀렸다고 인정할 숫자나 날짜" };
const LACK = "자료 부족";
const OFFICIAL = ["공식", "여러 곳 보도", "한 곳 보도", "소문"], STANCE = ["좋음", "방향은 맞지만 이르다", "지켜봄", "나쁨"], SIDE = ["위", "아래"];

const PREDICT = '{best: 가장 득 볼 관심종목, worst: 가장 다칠 관심종목}. 저마다 {c: 종목코드, side: "위"나 "아래"(20거래일 뒤 지수보다), pct: 확률 1~99} 또는 "없음"';
const STANCE_HELP = `${STANCE.join(" / ")}. "지켜봄"과 "방향은 맞지만 이르다"면 lean(20거래일 주가가 기운 쪽, "위"나 "아래")도, "지켜봄"이면 until(무엇이 나오면 정하는지)도 쓴다`;
const BAR_HELP = `{${Object.entries(BAR).map(([k, v]) => `${k}: ${v}`).join(", ")}}. 없는 것은 "없음"이라고 쓴다. 하나라도 "없음"이면 `;
export const FORMS = {
  verdict: {
    claim: '내 주장 한 문장. 기사 대부분과 다르지 않으면 "새로 볼 것 없음"', evidence: "{text: 결정적 근거 하나, src: 원문 주소}", predict: PREDICT, breaks: "내 주장을 깨뜨릴 사실",
    official: OFFICIAL.join(" / "), stance: STANCE_HELP, conf: CONF.join(" / "),
    quotes_at: "read가 준 quotes.at을 그대로. 시세는 그 값을 쓴다", bar: BAR_HELP + `claim을 "${LACK}"으로 시작한다`,
    answers: '{"1": 무엇이 바뀌었나, "2": 공식인가 카더라인가, "3": 누가 이익이고 손해인가, "4": 어떤 경로인가, "5": 이미 반영됐나, "6": 며칠짜리인가 오래갈 일인가, "7": 관심종목에 얼마나 파급되나, "8": 비슷한 일이 전에 있었나, "9": 틀렸다면 무엇을 보고 아나, "10": 지금 어떻게 보나}. 모르면 모른다고 쓴다',
    stocks: "[{c: 종목코드, rel: 직접/간접/약함, why: 근거, when: 이익이 찍히는 때, risk: 도로 빠질 위험}]. 닿는 관심종목이 없으면 []",
    sources: "[{url, used: 썼으면 true, 보고 버렸으면 false, note}]. 찾아본 것 모두",
  },
  rebut: { points: "[{t: 상대 핵심 주장의 약한 곳, why: 까닭, src: 있으면 주소}] 1~3개. 첫 결론이 같으면 그 같은 결론이 틀렸을 까닭", checked: "상대의 결정적 근거를 원문에서 열어 본 결과. 못 열었으면 그렇다고 쓴다", side: "곁가지의 틀린 숫자(없으면 뺀다)" },
  reply: { replies: "[{to: 상대 반박 번호(1부터), how: 받아침/받아들임/주장을 다듬음/보류, basis: 상대 근거를 어떻게 봤나(원문 확인/논리만/못 엶), src: 원문 확인이면 그 주소, why: 근거, fixed: 다듬었으면 고친 문장}]. 반박마다 하나씩. 못 열었으면 받아들이거나 다듬지 못한다. 받아치지도 못하면 보류" },
  final: {
    conclusion: `내 결론 한 줄(${MAX.conclusion}자까지). 둘을 합치지 않는다`, stance: STANCE_HELP, conf: CONF.join(" / "),
    answers: `토의 뒤에 고친 열 가지 답. 하나에 한 줄, ${MAX.answer}자까지. 사용자가 가장 먼저 읽는다. {${ASK.map((q, i) => `"${i + 1}": ${q}`).join(", ")}}`,
    bar: BAR_HELP + `conclusion을 "${LACK}"으로 시작한다`, evidence: "{text, src}", predict: PREDICT,
    claims: '[{claim: 처음 주장(80자까지), how: 지킴/바꿈, why: 까닭(100자까지), cause: 바꿈이면 "새 사실"이나 "내 잘못", src와 opened: 새 사실이면 원문 주소와 직접 열어 봤으면 true, wrong과 basis: 내 잘못이면 틀린 내 문장과 "원문 확인"(src도)이나 "논리만"}]',
    held: '끝까지 지킨 의견 하나와 까닭. 종목의 이익이나 주가에 대한 것. 정말 없으면 "없음"', decide: "[{what: 판가름 날 숫자(60자까지), date: 날짜나 때}] 1~3개", sources: "새로 찾은 것이 있으면 [{url, used, note}]",
  },
  open: { title: "주제 한 줄(80자까지)", what: "무슨 일인지 한두 문장(150자까지). 사실만 쓰고 의견은 쓰지 않는다", when: "언제", links: "[원문 주소]", stocks: "[닿는 관심종목 코드]. 없으면 []", asked: "사용자가 시킨 토의면 true", big: "큰일이면 true" },
};

function predictBad(p, codes) {
  if (!p || typeof p !== "object") return ["predict"];
  return ["best", "worst"].flatMap((k) => {
    const x = p[k];
    if (x === NONE) return [];
    if (!x || !codes.has(x.c)) return [`predict.${k}.c(관심종목 코드 또는 "없음")`];
    return [!SIDE.includes(x.side) && `predict.${k}.side`, !(Number.isInteger(x.pct) && x.pct >= 1 && x.pct <= 99) && `predict.${k}.pct(1~99)`].filter(Boolean);
  });
}
const LEANS = ["지켜봄", "방향은 맞지만 이르다"];
const stanceBad = (b) => [!STANCE.includes(b.stance) && "stance", LEANS.includes(b.stance) && !SIDE.includes(b.lean) && "lean", b.stance === "지켜봄" && !str(b.until) && "until", !CONF.includes(b.conf) && `conf(${CONF.join(", ")} 가운데 하나)`];
// 합격선 칸과 "자료 부족" 표시가 맞나. 닿는 관심종목이 없는 주제는 담은 이유를 묻지 않는다
function barBad(b, head, name, noStock) {
  const keys = Object.keys(BAR).filter((k) => !(k === "story" && noStock)), miss = keys.filter((k) => !str(b.bar?.[k]));
  if (miss.length) return miss.map((k) => `bar.${k}(${BAR[k]}. 없으면 "없음")`);
  const lack = keys.filter((k) => b.bar[k].trim() === NONE);
  return lack.length && !String(head ?? "").includes(LACK) ? [`${name}(합격선 ${lack.join(", ")}이 없으니 "${LACK}"으로 시작한다)`] : [];
}
const evidenceBad = (b) => [!str(b.evidence?.text) && "evidence.text", !url(b.evidence?.src) && "evidence.src"];
const sourcesBad = (s) => arr(s).flatMap((x, i) => [!url(x?.url) && `sources[${i}].url`, typeof x?.used !== "boolean" && `sources[${i}].used`]);

// 빈 칸이나 틀린 칸의 이름. 하나라도 있으면 글을 받지 않는다. mine = 이 토의에서 내가 낸 글, codes = 관심종목 코드, at = 주제를 열 때 시세를 찍은 시각
export function bad(step, b, { codes, mine = [], at }) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return ["body"];
  const out = [];
  if (step === "verdict") {
    out.push(!str(b.claim) && "claim", ...evidenceBad(b), ...predictBad(b.predict, codes), !str(b.breaks) && "breaks", !OFFICIAL.includes(b.official) && "official", ...stanceBad(b));
    for (let i = 1; i <= 10; i++) out.push(!str(b.answers?.[i]) && `answers.${i}`);
    out.push(!Array.isArray(b.stocks) && "stocks", ...arr(b.stocks).flatMap((s, i) => [!codes.has(s?.c) && `stocks[${i}].c(관심종목 코드)`, !["직접", "간접", "약함"].includes(s?.rel) && `stocks[${i}].rel`, ...["why", "when", "risk"].map((k) => !str(s?.[k]) && `stocks[${i}].${k}`)]));
    out.push(!arr(b.sources).length && "sources", ...sourcesBad(b.sources), ...barBad(b, b.claim, "claim", !arr(b.stocks).length));
    out.push((!str(b.quotes_at) || b.quotes_at !== at) && "quotes_at(먼저 read로 우체통 시세를 보고 quotes.at을 그대로 적는다)");
  }
  if (step === "rebut") {
    const p = arr(b.points);
    out.push((!p.length || p.length > 3) && "points(1~3개)", ...p.flatMap((x, i) => [!str(x?.t) && `points[${i}].t`, !str(x?.why) && `points[${i}].why`, x?.src != null && x.src !== "" && !url(x.src) && `points[${i}].src`]), !str(b.checked) && "checked");
  }
  if (step === "reply") {
    const r = arr(b.replies);
    out.push(!r.length && "replies", ...r.flatMap((x, i) => [!Number.isInteger(x?.to) && `replies[${i}].to`, !HOW.includes(x?.how) && `replies[${i}].how`, !BASIS.includes(x?.basis) && `replies[${i}].basis`, x?.basis === "원문 확인" && !url(x.src) && `replies[${i}].src`,
      x?.basis === "못 엶" && ["받아들임", "주장을 다듬음"].includes(x.how) && `replies[${i}].how(확인하지 못한 것은 받아들이거나 다듬지 못한다. 받아치거나 보류한다)`, !str(x?.why) && `replies[${i}].why`, x?.how === "주장을 다듬음" && !str(x.fixed) && `replies[${i}].fixed`]));
  }
  if (step === "final") {
    const c = arr(b.claims), d = arr(b.decide);
    const v = mine.find((l) => l.step === "verdict")?.body;
    out.push(line(b.conclusion, MAX.conclusion, "conclusion"), ...ASK.map((_, i) => line(b.answers?.[i + 1], MAX.answer, `answers.${i + 1}`)), ...barBad(b, b.conclusion, "conclusion", v && !arr(v.stocks).length));
    out.push(...stanceBad(b), ...evidenceBad(b), ...predictBad(b.predict, codes), !str(b.held) && 'held(없으면 "없음")');
    out.push(!c.length && "claims", ...c.flatMap((x, i) => {
      const k = `claims[${i}]`, e = [line(x?.claim, MAX.claim, `${k}.claim`), !["지킴", "바꿈"].includes(x?.how) && `${k}.how`, line(x?.why, MAX.why, `${k}.why`)];
      if (x?.how !== "바꿈") return e;
      if (x.cause === "새 사실") return [...e, !url(x.src) && `${k}.src`, x.opened !== true && `${k}.opened(원문을 직접 열어 확인한 것만 까닭이 된다)`];
      if (x.cause !== "내 잘못") return [...e, `${k}.cause(새 사실이나 내 잘못이 아니면 바꾸지 못한다)`];
      return [...e, !str(x.wrong) && `${k}.wrong`, !["원문 확인", "논리만"].includes(x.basis) && `${k}.basis(원문 확인이나 논리만. 확인하지 못했으면 바꾸지 못한다)`, x.basis === "원문 확인" && !url(x.src) && `${k}.src`];
    }));
    out.push((!d.length || d.length > 3) && "decide(1~3개)", ...d.flatMap((x, i) => [line(x?.what, MAX.decide, `decide[${i}].what`), !str(x?.date) && `decide[${i}].date`]), ...sourcesBad(b.sources));
    if (v && moved(v, b).length && !c.some((x) => x?.how === "바꿈")) out.push(`claims(첫 판정에서 ${moved(v, b).join(", ")}이 바뀌었는데 "바꿈"이 없다)`);
  }
  return out.filter(Boolean);
}
export function badOpen(b, codes) {
  const L = arr(b.links);
  return [(!str(b.title) || b.title.length > 80) && "title(80자까지)", line(b.what, MAX.what, "what"), !str(b.when) && "when", (!L.length || !L.every(url)) && "links",
    (!Array.isArray(b.stocks) || !b.stocks.every((c) => codes.has(c))) && "stocks(관심종목 코드)"].filter(Boolean);
}
// 주가가 기운 쪽. 갈렸는지는 판정의 이름이 아니라 이것으로 본다
const lean = (b) => (b.stance === "좋음" ? "위" : b.stance === "나쁨" ? "아래" : b.lean);
// 첫 판정과 최종 사이에 방향이 바뀐 것
function moved(v, f) {
  const out = [];
  if (v.stance !== f.stance || lean(v) !== lean(f)) out.push("판정");
  const side = (p) => new Map(["best", "worst"].map((k) => p?.[k]).filter((x) => x?.c).map((x) => [x.c, x.side]));
  const a = side(v.predict), z = side(f.predict);
  if ([...z].some(([c, s]) => a.has(c) && a.get(c) !== s)) out.push("예측");
  return out;
}
// 확인하지 못해 보류한 반박과, 답하지 않고 넘어간 반박의 번호
export const held = (reply) => arr(reply?.replies).filter((r) => r.how === "보류").map((r) => r.to);
export const missed = (reply, rebut) => arr(rebut?.points).map((_, i) => i + 1).filter((n) => !arr(reply?.replies).some((r) => r.to === n));

// ---------- 알림 ----------
const stanceText = (b) => b.stance + (LEANS.includes(b.stance) ? `, ${b.lean}로 기움` : "") + `. 확신 ${b.conf}`;
const predictText = (p, name) => { const t = [["best", "득 볼 것"], ["worst", "다칠 것"]].filter(([k]) => p[k] !== NONE).map(([k, w]) => `${w} ${name(p[k].c)}, 지수보다 ${p[k].side} ${p[k].pct}%`); return t.length ? t.join(" / ") : "없음"; };

// 사용자가 가장 궁금한 것은 열 가지 답이다(12/28). 맨 위에 결론 한 줄씩, 그다음 질문마다 둘의 답을 붙인다. 긴 근거와 반박, 출처는 화면에서 본다.
// 두 최종의 칸을 그대로 옮긴다. AI를 부르지 않고, 합친 결론도 누가 이겼다는 말도 붙이지 않는다
export function alertOf(T, L, name, link) {
  const g = (w, s) => L.find((l) => l.who === w && l.step === s), V = WHO.map((w) => g(w, "verdict").body), F = WHO.map((w) => g(w, "final").body);
  const direct = V.some((v) => v.stocks.some((s) => s.rel === "직접")), split = lean(F[0]) !== lean(F[1]), change = WHO.some((_, i) => moved(V[i], F[i]).length);
  const when = direct || split || change ? "now" : "evening";
  if (when === "evening") return { when, text: [T.title, ...WHO.map((w, i) => `${NAME[w]}: ${F[i].conclusion}`), link].join("\n") };
  const two = (f) => WHO.map((w, i) => `${NAME[w]}: ${f(F[i], w)}`);
  const changed = WHO.flatMap((w, i) => [...F[i].claims.filter((c) => c.how === "바꿈").map((c) => `- ${NAME[w]}: "${c.claim}" → ${c.why}`), ...arr(g(w, "reply").flags).map((f) => `- ${NAME[w]}: ${f}`)]);
  const text = [
    `[${T.title}]`, T.body.what, "",
    "■ 결론", ...WHO.flatMap((w, i) => [`${NAME[w]}: ${F[i].conclusion}`, `(${stanceText(F[i])})`]), "",
    "■ 열 가지 답", ...ASK.flatMap((q, n) => ["", `${n + 1}. ${q}`, ...two((f) => f.answers[n + 1])]), "",
    "■ 20거래일 뒤 예측", ...two((f) => predictText(f.predict, name)), "",
    "■ 토의하며 바꾼 것", ...(changed.length ? changed : ["- 없음"]), "",
    "■ 판가름 날 것", ...WHO.flatMap((w, i) => F[i].decide.map((d) => `- ${NAME[w]}: ${d.what} (${d.date})`)), "",
    link].join("\n");
  return { when, text };
}
// 지금 보내도 되는 알림인가. 0~7시에는 보내지 않고, 급하지 않은 것은 저녁 7시에 모은다. 밤사이 끝난 것은 아침에 보낸다
export function alertReady(T, now) {
  const h = kst(now).getUTCHours();
  if (h < 7) return false;
  return T.alert_when === "now" || h >= 19 || Date.parse(T.closed_at) < kstMidnight(now) + 7 * H;
}
