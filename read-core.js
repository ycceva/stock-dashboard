// ★ 투자의견이 1~6번 탭 자료를 끝까지 받아 갔나(12/26 사용자: 읽었다는 말이 아니라 코드가 확인한다).
//  화면 칸을 탭 순서로 한 줄 글로 잇고 조각으로 나눠 준다(window.DASH_READ). 조각 끝의 표시를 돌려줘야 그 조각을 읽은 것으로 치고 다음 조각을 준다.
//  표시가 틀리거나 없으면 잘린 것으로 보고 반으로 줄여 다시 준다. 네 번 안 되면 그 자리를 못 읽음으로 남기고 넘어간다.
//  확인하는 것은 끝까지 받아 갔나까지다. 제대로 이해했는지는 숫자 맞대기(num-core.js)와 모순 찾기가 본다.
(function (root) {
  // 탭 화면 칸 목록: [칸 이름, 값이 있는 곳]. 탭에 칸을 만들거나 고치면 여기도 고친다(tests/read-core.test.mjs가 화면 제목과 맞대어 본다).
  //  값은 스냅숏 경로나 'db:이름'(index.html readDb). 넣지 않은 것: 1번 탭 보는 법(설명), 4번 탭 내 메모(섹터 판단에 안 쓰기로 한 기록)
  const SCREEN = {
    1: ['물가금리정책', [
      ['판정, 금리 성적표, 다음 물가 발표', 'price.verdict price.scorecard price.releases price.inflationNowcast'],
      ['지표별 차트', 'price.verdicts price.breakeven5y5y price.breakeven10y price.michigan1y price.wti rates price.ratePath price.dollarIndex price.usdjpy'],
      ['VIX 계기판', 'price.vix'],
    ]],
    2: ['경기와 밸류', [
      ['판정과 규칙', 'cycle.verdict cycle.rules cycle.meaning'],
      ['급락 조건 8줄', 'cycle.phase cycle.crashChecks'],
      ['방향(선행지수, 수출)', 'cycle.speed cycle.direction'],
      ['AI 추적', 'cycle.aiTracker'],
      ['적정 코스피', 'cycle.price cycle.fairKospi'],
    ]],
    3: ['수급과 차트', [
      ['판정', 'flow.verdictAuto'],
      ['수급 바둑판', 'flow.dailyGrid'],
      ['코스피, 코스닥 차트', 'flow.chart indices'],
      ['외국인 현물과 선물', 'flow.foreignRun flow.foreignWeeks flow.foreign flow.futures'],
      ['숏 세력', 'flow.shortDetail flow.shortBalance flow.lending flow.foreignShortSelling'],
      ['개인 빚', 'flow.credit'],
      ['해외 ETF', 'flow.etfDetail flow.etf'],
      ['수급 신호와 연료', 'flow.signals flow.fuel triggers'],
    ]],
    4: ['종목과 섹터', [
      ['내 종목 일정', 'stock.events'],
      ['어장', 'stock.fish'],
      ['내 관심종목', 'stock.stocks'],
      ['관심섹터', 'stock.sectors'],
      ['골든크로스', 'stock.freshAll gc'],
      ['종목 리포트', 'stock.reportPicks db:company'],
      ['산업 리포트', 'stock.industryThisWeek stock.industryLastWeek db:industry'],
      ['공부 리포트', 'stock.lens'],
    ]],
    5: ['채널과 인물', [
      ['채널 새 영상과 글', 'db:videos'],
      ['추적 인물', 'channels.people db:people'],
      ['효친클럽 최근 2일, 마지막 정리', 'db:hyo channels.latestRun channels.gaps'],
      ['흐름 변화, 갈리는 곳', 'channels.top channels.shifts'],
    ]],
    6: ['경제 일정', [
      ['판정', 'calendar.top.head'],
      ['세 칸', 'calendar.top.cells'],
      ['전체 일정', 'calendar.next14days calendar.top.bigNext7m calendar.fomc'],
    ]],
  };
  const COMMON = { check: '자료 점검', alerts: '전환점 경보', risk: '급락 위험', review: '채점과 고칠 점', kospi: '코스피' };
  const HEAD = ['v', 'ready', 'auth', 'builtAt', 'parts', 'units', 'audit'];   // 머리글에 쓰거나(언제, 단위) 지난 의견의 것이라 싣지 않는다
  const SIZE = 28000, MIN = 4000, TRIES = 4;
  const at = (o, p) => p.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o);
  const empty = v => v == null || (typeof v === 'object' && !Array.isArray(v) && (v.error != null || v.missing === true));
  const js = v => JSON.stringify(v ?? null);

  // 칸마다 글 한 덩이. S: 스냅숏, db: { videos, people, hyo, company, industry }
  //  칸 목록에 없는 값(설명 note, 새로 생긴 값)도 버리지 않고, 같은 묶음을 처음 쓰는 칸 끝에 붙인다
  function blocks(S, db) {
    const rest = {}, used = new Set(), out = [];
    for (const k in S) if (!HEAD.includes(k)) rest[k] = S[k] && typeof S[k] === 'object' ? JSON.parse(js(S[k])) : S[k];
    const drop = p => { const ks = p.split('.'), last = ks.pop(), o = ks.length ? at(rest, ks.join('.')) : rest; if (o && typeof o === 'object') delete o[last]; };
    const cells = Object.entries(SCREEN).flatMap(([no, [, L]]) => L.map(([name, ps]) => ({ no: +no, name, ps: ps.split(' ') })));
    for (const c of cells) for (const p of c.ps) if (!p.startsWith('db:')) drop(p);
    const left = v => v != null && !(typeof v === 'object' && !Object.keys(v).length);
    for (const c of cells) {
      const V = c.ps.map(p => [p, p.startsWith('db:') ? db?.[p.slice(3)] : at(S, p)]), lines = V.map(([p, v]) => `${p}: ${js(v)}`);
      for (const k of new Set(c.ps.filter(p => !p.startsWith('db:')).map(p => p.split('.')[0]))) if (!used.has(k)) { used.add(k); if (left(rest[k])) lines.push(`${k}의 나머지: ${js(rest[k])}`); }
      // DB를 못 받은 것은 자료가 없는 것이 아니라 못 읽은 것이다
      out.push({ no: c.no, name: c.name, none: V.every(([, v]) => empty(v)), fail: V.some(([p, v]) => p.startsWith('db:') && empty(v)), text: `## ${c.no}번 탭 ${SCREEN[c.no][0]} | ${c.name}\n${lines.join('\n')}\n` });
    }
    const common = [...new Set([...Object.keys(COMMON), ...Object.keys(rest)])].filter(k => !used.has(k) && k in rest);
    return [...common.map(k => ({ no: 0, name: COMMON[k] || k, none: empty(S[k]), text: `## 공통 | ${COMMON[k] || k}\n${k}: ${js(S[k])}\n` })), ...out];
  }
  function start(S, db, { date, size = SIZE, rnd = Math.random } = {}) {
    let text = `자료를 만든 때 ${S.builtAt}. 단위: ${S.units}\n`;
    const B = blocks(S, db).map(b => { const a = text.length; text += b.text; return { no: b.no, name: b.name, none: b.none, fail: b.fail, a, b: text.length }; });
    return { date, text, B, size, full: size, rnd, pos: 0, last: null, got: [], tries: 0 };
  }
  // 자를 곳: 되도록 줄 끝, 없으면 쉼표 뒤
  function cut(t, a, n) {
    if (a + n >= t.length) return t.length;
    for (const c of ['\n', ',']) { const i = t.lastIndexOf(c, a + n - 1); if (i > a + n / 2) return i + 1; }
    return a + n;
  }
  const mark = r => { let s = ''; while (s.length < 4) s += 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(r() * 31)]; return s; };
  // 앞 조각의 표시를 받고 다음 조각을 준다. 끝나면 기록을 준다
  function next(R, m) {
    if (R.last) {
      const ok = String(m ?? '').trim() === R.last.m;
      if (ok) R.got.push([R.last.a, R.last.b]);
      if (ok || ++R.tries >= TRIES) { R.pos = R.last.b; R.tries = 0; if (!ok) R.size = R.full; } else R.size = Math.max(MIN, Math.floor(R.size / 2));
      R.last = null;
    }
    if (R.pos >= R.text.length) return JSON.stringify({ done: true, ...log(R) });
    const a = R.pos, b = cut(R.text, a, R.size); R.last = { a, b, m: mark(R.rnd) };
    return `[${Math.round(a / R.text.length * 100)}%부터 ${Math.round(b / R.text.length * 100)}%까지]\n${R.text.slice(a, b)}\n[끝 표시 ${R.last.m}]`;
  }

  // 읽은 기록. DB(jsonb)가 키 순서를 바꾸므로 도장은 정해진 순서로 이은 글로 찍는다
  const hash = s => { let h = 5381; for (const c of s) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
  const arr = x => (Array.isArray(x) ? x : []);
  const key = (d, r) => hash([d, r.open ? 'open' : 'done', ...[1, 2, 3, 4, 5, 6].map(n => arr(r.tabs?.[n]).join('/')), ...['miss', 'none'].map(k => arr(r[k]).map(x => arr(x).join(':')).join(','))].join('|'));
  //  tabs { 탭: [읽은 칸, 모든 칸] }(빈 칸은 읽은 칸에 안 센다), miss 못 읽은 칸 [탭, 이름](공통은 0), none 자료가 비어 있던 칸, open 읽다 만 것
  function log(R) {
    const has = b => R.got.reduce((n, [x, y]) => n + Math.max(0, Math.min(y, b.b) - Math.max(x, b.a)), 0) === b.b - b.a;
    const tabs = {}, miss = [], none = [];
    for (const n in SCREEN) tabs[n] = [0, 0];
    for (const b of R.B) {
      if (b.none && !b.fail) { if (b.no) { none.push([b.no, b.name]); tabs[b.no][1]++; } continue; }
      const ok = has(b) && !b.fail; if (!ok) miss.push([b.no, b.name]);
      if (b.no) { tabs[b.no][1]++; if (ok) tabs[b.no][0]++; }
    }
    const r = { tabs, miss, none, ...(R.pos < R.text.length ? { open: true } : {}) };
    return { ...r, key: key(R.date, r) };
  }
  const valid = (r, d) => (r && r.tabs && r.key === key(d, r) ? r : null);
  const api = { SCREEN, blocks, start, next, log, valid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReadCore = api;
})(typeof window !== 'undefined' ? window : this);
