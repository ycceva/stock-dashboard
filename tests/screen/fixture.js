// 화면 검사의 지어낸 자료와 가짜 DB. 실제 메모, 글, DB는 쓰지 않는다(이 저장소는 공개다). run.mjs가 supabase-js 자리에 끼워 넣는다
//  때(scene): day 평일 아침, sat 토요일, none 오늘 글이 없는 날, slow 바깥 자료가 오지 않고 표 하나가 실패한 날, year 글이 1년 쌓인 날
const DAY = 86400e3, iso = t => new Date(t).toISOString().slice(0, 10), add = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * DAY);
export const SCENES = {
  day: { now: '2027-01-04T09:30:00+09:00', last: '2027-01-04', calls: 30 },
  sat: { now: '2027-01-02T10:30:00+09:00', last: '2027-01-02', calls: 30 },
  none: { now: '2027-01-04T09:30:00+09:00', last: '2027-01-03', calls: 30 },
  slow: { now: '2027-01-04T09:30:00+09:00', last: '2027-01-04', calls: 30, hang: true, broken: ['research_reports'] },
  year: { now: '2027-01-04T09:30:00+09:00', last: '2027-01-04', calls: 365 },
};
const SECS = ['AI SW', 'AI HW', '사이버보안', '우주', '피지컬 AI', '광네트워크', 'AI 바이오', '전력 ESS 원전', '양자'];
const LONG = '지어낸 글이다. 화면의 줄바꿈과 너비를 보려고 실제 글과 비슷한 길이로 적었다. ';

function call(d) {
  const f = (v, t, back = 1) => ({ v, t, d: add(d, -back) }), sat = new Date(d).getUTCDay() === 6;
  const facts = { kospi: f(5012.3, '5,012'), kospi60: f(5100, '5,100'), spx: f(6900, '6,900'), y10: f(4.62, '4.62%'), cpi: f(2.9, '2.9%', 30), cpiCore: f(3.1, '3.1%', 30), cpiCore3: f(.1, '+0.1%p', 30), pce: f(2.7, '2.7%', 30), pceCore: f(2.9, '2.9%', 30), pceCore3: f(.2, '+0.2%p', 30), hy: f(3.1, '3.10%p'), vix: f(17.2, '17.2'), semiPx: f(12, '+12%', 30), semiVol: f(8, '+8%', 30), foreign20: f(-52000, '−5.2조 원'), credit20: f(-900, '−0.1조 원') };
  const way = n => ({ now: n, q: [n * .93, n * 1.01, n * 1.08], up: 55, base: 56, at: add(d, -1), from: '2007년', n: 1234, sep: 61 });
  const line = (k, t) => [k, t], lines = [line('결론', '오늘은 새로 사지 않는다'), line('조건', '외국인이 사기 시작하고 10년물이 4.5% 아래로 내려오면 다시 본다'), line('왜', LONG), line('시장', LONG), line('가진 것', '그대로 둔다'), line('다음', '이번 주 물가 발표를 본다'), line('비중의 까닭', LONG), line('이 판단이 틀릴 수 있는 곳', LONG), line('쟁점', '외국인은 돌아올까'), line('지금의 답', '아직 아니다'), line('이어진다는 근거', LONG), line('이어진다는 근거', '신용이 가벼워졌다'), line('꺾인다는 근거', LONG), line('답을 볼 곳', '다음 주 외국인 순매수')];
  const full = {
    us: { act: '골라서 산다', weight: '유지', weightWhy: LONG }, whys: Array.from({ length: 5 }, (_, i) => ({ t: `까닭 ${i + 1}`, b: LONG, src: '지어낸 출처' })),
    short: [{ n: '우주', mk: '한국', dir: 'up', why: LONG, p: '57', do: '20주선까지 내려오면 본다' }, { n: '양자', mk: '미국', dir: 'dn', why: LONG, p: '43', do: '쫓지 않는다' }, { n: 'AI HW', mk: '한국', dir: 'mid', why: LONG, p: '52', do: '실적을 기다린다' }],
    crash: { text: LONG, advice: '가진 것은 그대로 둔다' }, way: { text: LONG, advice: '지수로 걸지 않는다' }, cycle: ['사이버보안', 'AI 네트워크', '전력', '우주', '메모리'].map(n => ({ n, v: '2210', now: LONG })), cycleAdvice: '내려올 때만 본다',
    ifs: Array.from({ length: 7 }, (_, i) => ({ d: `1/${i + 5} 지어낸 발표`, good: { c: '예상을 넘으면', then: '눈높이가 오른다', do: '다시 본다' }, bad: i % 2 ? null : { c: '예상에 못 미치면', then: '눈높이가 내려간다', do: '미룬다' }, src: '지어낸 출처' })),
    reads: ['cpi', 'rate', 'vix', 'krlead', 'exday', 'uscli', 'hy', 'arr', 'semi'].map(k => ({ k, t: LONG })), subs: [{ k: '미 10년물', t: '성장주를 쫓지 않는다' }], flowTitle: '외국인이 팔고 연기금이 받는다', flowRead: ['외국인', '연기금', '사모펀드', '신용잔고'].map(n => ({ n, t: LONG })),
    areas: ['매크로와 정세', '물가와 금리', '경기', '수급과 시장 위험', 'AI 매출과 분위기', '섹터', '종목과 밸류'].map(n => ({ n, v: '중립', t: LONG })), clash: LONG, secs: SECS.map(n => ({ n, dir: 'up', one: LONG, src: '지어낸 출처' })),
    issues: Array.from({ length: 8 }, (_, i) => ({ tag: '뉴스', tone: ['up', 'mid', 'dn'][i % 3], head: `지어낸 소식 ${i + 1}`, so: LONG, body: LONG, src: '지어낸 출처' })), sched: Array.from({ length: 7 }, (_, i) => ({ d: add(d, i + 1), when: '오전', t: `지어낸 일정 ${i + 1}`, good: '예상보다 낮음', bad: '예상보다 높음', why: LONG, src: '지어낸 예상' })),
    picks: [['kr', '005930'], ['us', 'NVDA'], ['us', 'PLTR']].map(([m, c]) => ({ m, c, act: '20주선까지 내려오면 산다', story: LONG, deal: '관계 없음', breaks: LONG, chart: LONG, company: LONG, value: LONG, src: '지어낸 출처' })),
    ...(sat ? { title: '외국인이 판 한 주', flow: [1, 2, 3].map(i => ({ head: `움직인 것 ${i}`, body: LONG, src: '지어낸 출처' })), questions: ['외국인이 돌아왔나', '금리가 내려왔나'], week: ['y10', 'vix', 'foreign20'].map(k => ({ k, t: LONG, tone: 'mid' })), score: [1, 2, 3].map(i => ({ call: `지난주에 한 말 ${i}`, used: '외국인 수급', result: LONG, hit: i % 2 ? '맞음' : '빗나감', why: LONG, fix: LONG })) } : {}),
  };
  const pick = (m, c, n) => ({ m, c, n, gap20w: 4.2, rel13: 6, why: LONG, px: m === 'us' ? 180.5 : 91000, up: { pe: 31, ref: 28, base: 14, best: 42, worst: -24, y: [2026, 2027], lowBy: '20% 적을 때' }, value: { v: '적당' }, q: [['4Q2025', 81000, 9.1], ['1Q2026', 86000, 11.4], ['2Q2026', 90000, 12.8], ['3Q2026', 97000, 14.2], ['4Q2026', 101000, 15, true]] });
  const gate = { entry: '중단', raw: { st: '중단', by: [LONG] }, stops: [{ n: '외국인 매도', on: true }] }, side = { v: '실적 확인', why: LONG, rel13: 5.1, vs20w: 3, n: 12, up: 7, estUp: 2, estN: 5, real: null };
  return {
    id: `${d}|final`, for_date: d, stage: 'final', written_at: `${d}T00:05:00Z`, late: false, body: { act: '사지 않는다', full },
    state: { facts, kr: gate, crash: { on: 1, p: 20, base: 16 }, sectors: Object.fromEntries(SECS.map((n, i) => [n, { kr: { ...side, rel13: i * 3 - 11 }, us: { ...side, rel13: 9 - i * 2 } }])), picks: [pick('kr', '005930', '삼성전자'), pick('us', 'NVDA', '엔비디아'), pick('us', 'PLTR', '팔란티어')], boardAt: { kr: add(d, -1), us: add(d, -1) }, more: { us: { ...gate, entry: '선별', crash: { on: false, base: 9, sep: 32 } }, way: { kr: way(5012), us: way(6900) } } },
    audit: { lines, used: [{ k: 'y10', line: '왜' }, { k: 'foreign20', line: '시장' }] }, rebut: { verdict: LONG, list: [1, 2, 3].map(i => ({ said: LONG, flaw: LONG, fix: LONG, did: i === 2 ? '안 고침' : '고침', note: LONG })) },
  };
}

export function tables(scene) {
  const s = SCENES[scene], today = iso(Date.parse(s.now) + 9 * 3600e3), days = Array.from({ length: s.calls }, (_, i) => add(s.last, -i)), at = d => `${d}T00:00:00Z`;
  const months = Array.from({ length: 48 }, (_, i) => iso(Date.UTC(2023, i, 1)));
  const sats = days.filter(d => new Date(d).getUTCDay() === 6), PK = [['ks_drop10', 40, 16], ['sp_drop10', 40, 9], ['ks_up20', 20, 56], ['sp_up20', 20, 63]];
  const note = (id, content) => ({ id, content, updated_at: '2027-01-01T00:00:00Z' });
  const stocks = [['KR', '005930', '삼성전자', 'AI HW'], ['KR', '000660', 'SK하이닉스', 'AI HW'], ['KR', '267260', 'HD현대일렉트릭', '전력 ESS 원전'], ['US', 'NVDA', '엔비디아', 'AI HW']].map(([mk, c, n, sec]) => ({ mk, c, n, s: sec, at: '20261201', memo: '지어낸 메모 한 줄', story: { d: '20261201', why: LONG } }));
  return {
    v2_calls: days.map(call), v2_sets: Array.from({ length: 400 }, (_, i) => add(today, -i - 1)).filter(d => ![0, 6].includes(new Date(d).getUTCDay())).map((d, i) => ({ id: `kr.invest|${d}`, k: 'kr.invest', d, rev: 1, v: { KOSPI: [Math.round(4000 * Math.sin(i / 9)), Math.round(900 * Math.cos(i / 7)), Math.round(500 * Math.sin(i / 5))] } })), v2_fixes: [], v2_rules: [{ key: 'r1', status: '후보', at: at(s.last), id: 1, body: { text: '지어낸 원칙', when: LONG, act: LONG, except: LONG, evidence: LONG, counter: LONG } }],
    v2_runs: days.slice(0, 20).flatMap(d => ['collect', 'sets', 'read', 'draft', 'rebut', 'final'].map(step => ({ id: d + step, for_date: d, step, ok: true, at: at(d), detail: step === 'collect' ? { '지어낸 자료': { ok: true }, '못 받은 자료': { ok: false, why: LONG } } : {} }))),
    v2_obs: ['kr.expx.semi', ...['semi', 'pcb', 'semieq', 'comm', 'power', 'batt', 'cable'].map(k => 'kr.exvol.' + k)].flatMap((k, j) => months.map((period, i) => ({ id: k + period, k, period, rev: 1, v: 100 + i * (j + 1) / 4 }))),
    predictions: sats.slice(0, 30).flatMap(d => PK.map(([k, n, base]) => ({ id: `${d}|${k}`, for_date: d, k, name: null, p: base + 6, base, days: n, px: { d: add(d, -1) }, why: LONG, at: at(d) }))), prediction_results: [],
    op_votes: days.slice(1, 9).map((d, i) => ({ id: i + 1, for_date: d, v: ['yes', 'no', 'dk'][i % 3], at: at(d) })),
    study_notes: [note('op_memo', '지어낸 내 메모'), note('freenote', '<b>지어낸 노트 1</b><br>둘째 줄'), note('freenote2', '지어낸 노트 2'), note('follow', JSON.stringify({ stocks, sectors: SECS, reps: { 'AI HW': [['KR', '005930', '삼성전자'], ['KR', '000660', 'SK하이닉스']], '전력 ESS 원전': [['KR', '267260', 'HD현대일렉트릭']] } }))],
    sector_weekly: [], stock_extra: [], market_opinions: [], yt_runs: [{ id: 1, run_at: `${today}T00:02:00Z` }],
    yt_videos: ['효친클럽', '깨비증권 마블TV', '메리츠증권'].flatMap((channel, j) => [1, 2, 3].map(i => ({ video_id: `v${j}${i}`, kind: 'video', channel, title: `지어낸 영상 ${i}`, uploaded_at: `${add(today, -1)}T1${i}:00:00Z`, brief: `${LONG}\n- ${LONG}\n- 둘째 근거\n볼 것: 다음 주 발표`, summary: LONG }))),
    research_reports: [1, 2, 3, 4, 5, 6].map(i => ({ id: i, kind: i > 4 ? 'industry' : 'company', nid: String(i), d: add(today, -i), code: i > 4 ? null : ['005930', '000660', '267260', '005930'][i - 1], name: i > 4 ? null : ['삼성전자', 'SK하이닉스', 'HD현대일렉트릭', '삼성전자'][i - 1], broker: '지어낸증권', title: `지어낸 리포트 ${i}`, op: '매수', goal: 120000 + i * 1000, prev: 110000, sum: LONG, brief: `${LONG}\n- ${LONG}`, indepth: false })),
    calendar_events: [...[1, 3, 8, 15, 22, 40, 70].map((n, i) => ({ id: i + 1, event_date: add(today, n), end_date: null, title: `지어낸 일정 ${i + 1}`, category: ['m', 'x', 'e', 'f'][i % 4], approx: i % 3 === 0, stk: null })), ...[2, 9, 30].map((n, i) => ({ id: i + 50, event_date: add(today, n), end_date: null, title: `지어낸 종목 일정 ${i + 1}`, category: 'e', approx: false, stk: { c: ['005930', '000660', '267260'][i], mk: 'KR', k: i ? 'earn' : 'lock', n: '삼성전자' } }))],
  };
}

// 바깥 자료(서버 함수)의 답: 십 년 치 모양만 맞춘 물결
export function outside() {
  const month = [], day = []; for (let y = 2015; y < 2027; y++) for (let m = 0; m < 12; m++) month.push(iso(Date.UTC(y, m, 1)));
  for (let t = Date.UTC(2016, 0, 4); t <= Date.UTC(2026, 11, 31); t += DAY) if (![0, 6].includes(new Date(t).getUTCDay())) day.push(iso(t));
  const make = (dates, o) => ({ dates, series: Object.fromEntries(Object.entries(o).map(([k, [a, b, c = 0]]) => [k, dates.map((_, i) => +(a + b * Math.sin(i / dates.length * 19) + c * i).toFixed(3))])) });
  return { price: make(month, { CPI: [240, 2, .6], CORECPI: [240, 2, .6], PCE: [105, 1, .22], COREPCE: [105, 1, .22], AHE: [25, .2, .09], MICH: [3, .5] }), macro: make(day, { DGS10: [3, 1.4], DGS2: [2.6, 1.8], DGS3MO: [2.4, 2], FEDU: [2.5, 2], BEI10: [2, .3], VIX: [18, 6], HY: [3.6, .8], DOLLAR: [100, 6], JPY: [130, 20], WTI: [70, 15], B5Y5Y: [2.2, .2] }), lead: make(month, { CLI: [100, 1] }), krm: make(month, { CYCLE: [100, 1.5], BOKRATE: [2, 1], EXPORT: [5e7, 1e6, 1e5] }), krd: make(day, { KTB10: [2.8, .9] }), flow: make(day.slice(-250), { FX: [1400, 40] }) };
}

// 브라우저 안에서 도는 가짜 supabase-js. 거르기, 차례, 나눠 읽기, 칸 꺼내기를 진짜처럼 하고 답마다 0.48초(1/2에 잰 실제 평균)와 받는 시간을 들인다. opt.auth는 로그인 갱신에 걸리는 시간, opt.out은 로그인이 풀린 기기
export function fakeClient({ db, out, opt }) {
  const DB = window.__db = db, sleep = ms => new Promise(r => setTimeout(r, ms)), never = new Promise(() => {}), copy = x => JSON.parse(JSON.stringify(x)), cost = x => 480 + JSON.stringify(x ?? null).length / 8000;
  window.__writes = []; window.__invoked = [];
  // opt.later: 그만큼(ms) 뒤에 다시 연 것. 바깥 자료도 달라져 있다
  if (opt.later) { window.__jump(opt.later); for (const o of Object.values(out)) for (const k in o.series) o.series[k] = o.series[k].map((v, i, L) => i > L.length - 9 ? +(v * 1.2).toFixed(3) : v); }
  const val = (r, k) => { const [a, ...p] = k.split(/->>?/); return p.reduce((o, x) => o?.[x], r[a]) ?? null; };
  function query(name) {
    const F = [], O = []; let op = 'select', body, cols = '*', lim = 1e3, from = 0, one = 0, back = true; const rows = () => DB[name] ||= [];
    const cmp = { eq: (a, b) => a === b, neq: (a, b) => a !== b, gte: (a, b) => a >= b, lte: (a, b) => a <= b, gt: (a, b) => a > b, lt: (a, b) => a < b, is: (a, b) => a === b }, q = {
      select: c => (cols = c || '*', back = true, q), order: (k, o) => (O.push([k, o?.ascending === false ? -1 : 1]), q), limit: n => (lim = Math.min(lim, n), q), range: (a, b) => (from = a, lim = Math.min(lim, b - a + 1), q), in: (k, L) => (F.push(r => L.includes(val(r, k))), q), not: (k, c, v) => (F.push(r => !cmp[c](val(r, k), v)), q),
      or: s => { const L = s.split(',').map(x => x.split('.')); F.push(r => L.some(([k, c, ...v]) => val(r, k) != null && cmp[c](val(r, k), v.join('.')))); return q; }, single: () => (one = 1, q), maybeSingle: () => (one = 2, q), insert: b => (op = 'insert', body = b, back = false, q), update: b => (op = 'update', body = b, back = false, q), upsert: b => (op = 'upsert', body = b, back = false, q), delete: () => (op = 'delete', back = false, q),
      then: (ok, no) => run().then(ok, no),
    };
    for (const k of Object.keys(cmp)) q[k] = (a, b) => (F.push(r => cmp[k](val(r, a), b)), q);
    async function run() {
      if (opt.broken?.includes(name)) { await sleep(120); return { data: null, error: { message: '지어낸 실패' } }; }
      let L = rows().filter(r => F.every(f => f(r)));
      if (op !== 'select') {
        __writes.push({ name, op, body: copy(body ?? null) }); const B = body ? [].concat(copy(body)) : [];
        if (op === 'insert' || op === 'upsert') { L = B.map(b => { const o = op === 'upsert' && rows().find(r => r.id === b.id); if (o) return Object.assign(o, b); const r = { id: rows().length + 1000, at: new Date().toISOString(), ...b }; rows().push(r); return r; }); } else if (op === 'update') L.forEach(r => Object.assign(r, copy(body))); else DB[name] = rows().filter(r => !L.includes(r));
      }
      L = [...L].sort((a, b) => { for (const [k, d] of O) { const x = val(a, k), y = val(b, k); if (x !== y) return (x < y ? -1 : 1) * d; } return 0; }).slice(from, from + lim);
      if (cols !== '*') L = L.map(r => Object.fromEntries(cols.split(',').map(c => { const [a, p] = c.trim().split(':'); return [a, val(r, p || a)]; })));
      const data = copy(one ? L[0] ?? null : back ? L : null); await sleep(cost(data)); return { data, error: null };
    }
    return q;
  }
  const which = (fn, b) => fn === 'fred-rates' ? (b.price ? 'price' : b.lead ? 'lead' : 'macro') : fn === 'kr-rates' ? (b.monthly ? 'krm' : 'krd') : fn === 'kr-flow' ? 'flow' : null;
  const invoke = async (fn, o) => { const b = o?.body || {}, w = which(fn, b); __invoked.push(fn); if (w && opt.hang) return never; const data = w ? out[w] : fn === 'run-all' ? { started: false, note: '지어낸 수집' } : { data: {} }; await sleep(w ? 900 : 120); return { data: copy(data), error: null }; };
  const TOKEN = 'sb-mwpyzhshhrzpmdmmuhzb-auth-token'; if (opt.out) localStorage.removeItem(TOKEN); else localStorage.setItem(TOKEN, '{}');
  const session = opt.out ? null : { user: { id: 'u', email: 'nobody@example.invalid' } };
  window.supabase = { createClient: () => ({ from: query, rpc: async (n, a) => { __writes.push({ name: n, op: 'rpc', body: a }); await sleep(120); return { data: null, error: null }; }, functions: { invoke }, storage: { from: () => ({ upload: async () => ({ data: { path: 'x' }, error: null }), remove: async () => ({}), getPublicUrl: () => ({ data: { publicUrl: '' } }), list: async () => ({ data: [], error: null }) }) }, auth: { getSession: async () => { await sleep(opt.auth || 20); return { data: { session } }; }, getUser: async () => ({ data: { user: session?.user } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}), signInWithPassword: async () => ({}) } }) };
}
