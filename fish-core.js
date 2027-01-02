// 4 종목과 섹터 1층 '어장' 계산 (시안 docs/구성안/2026-12-10_어장_시안.html, 사용자 12/10 확정)
// 종목을 물고기로 세 축에 띄운다. 수심 = 차트, 가로 = 수급, 크기 = 핫이슈, 색 = 차트 추세(상승 빨강, 하락 파랑), 진하기 = 시총.
// 차트와 수급, 이익 컨센서스는 data/fish.json(scanner/scan_fish.py, 매일 수집)이 이미 계산해 둔다. 여기서는
//  - 핫이슈(0~100) = 섹터 점수 + 종목 재료(−8~+8) + 뉴스 급증(0~+10) + 리포트(0~+10) + 채널 급증(0~+8) + 이익 컨센서스(−8~+10).
//    섹터 점수는 그 날짜까지 쓰인 가장 최근 기록의 방향: 매일 08:30 투자의견(daily body.secs, 최근 7일 잣대)이 먼저, 없으면 토요일 주간 기록.
//    종목 재료는 투자의견이 고른 호재와 악재(body.cats, 3일 안 ±8, 7일 안 ±4). 뉴스 급증은 제목에 종목 이름이 든 기사가 평소보다 는 정도.
//    채널은 언급 수가 아니라 평소의 1.5배를 넘은 만큼(늘 언급되는 대형주가 가점을 다 먹지 않게). 5일 전 값(z5)은 그날까지 나온 것만 센다.
//    사용자 12/10: "핫이슈가 주간이면 오를 대로 오른 뒤에 확인된다" → 매일 판단, 뉴스, 채널 급증을 더하고 컨센서스(느림) 비중을 낮춤.
//  - 팔딱(기세) = ① 차트+수급 5일 상승(+40점이면 1) ② 핫이슈 5일 상승(+20점이면 1) ③ 오늘 거래량(20일 평균 3.2배면 1, 내린 날은 30%)
//                 셋을 더해 1.2 이상(pw 0.5 이상)이면 팔딱.
//  - 보이는 물고기 = 어장 기준(in: 시총 3000억, 2500억 아래 2주면 빠짐, 신규 상장 규칙)을 넘었거나 내 관심종목.
// 섹터 9개(사용자 12/11): 어장, 관심섹터(follow), 매일 투자의견 secs가 같은 이름을 쓴다. 종목 분류는 scanner/fish_universe.json.
(function (root) {
  const SECS = ['AI SW', 'AI HW', '사이버보안', '우주', '피지컬 AI', '광네트워크', 'AI 바이오', '전력 ESS 원전', '양자'];
  const ICON = { 'AI SW': '🧠', 'AI HW': '💾', '사이버보안': '🔒', '우주': '🛰', '피지컬 AI': '🤖', '광네트워크': '💡', 'AI 바이오': '🧬', '전력 ESS 원전': '⚡', '양자': '⚛️' };
  // sector_weekly 방향 → 섹터 점수
  const DIRZ = { '강화': 70, '바뀜': 58, '갈림': 55, '그대로': 50, '자료 없음': 45, '약화': 35 };
  const BASE = 50, ZONE = 60, HOT = 0.5;
  // 미국 티커 중 흔한 낱말이라 이름 찾기에 쓰지 않는 것
  const US_STOP = new Set(['AI', 'S', 'PL', 'NET', 'NOW', 'PATH', 'APP', 'ARM', 'FLY', 'ANT', 'FN', 'RR', 'IBM', 'DIS', 'CERT', 'ABSI']);
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  const norm = s => String(s || '').replace(/[\s,·]/g, '');
  const ymd = d => String(d || '').replace(/\D/g, '').slice(0, 8);
  const addDays = (d, n) => { const s = ymd(d), t = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8) + n)); return t.toISOString().slice(0, 10).replace(/-/g, ''); };
  const kstDay = iso => { const t = new Date(iso); return isNaN(t) ? '' : new Date(t.getTime() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); };
  const inZone = f => Math.min(f.x, f.y, f.z) >= ZONE;
  const inBox = f => Math.min(f.x, f.y) >= ZONE;
  const isHot = f => f.pw >= HOT;

  // 섹터 기록 합치기: 주간(sector_weekly 행)과 매일(market_opinions daily의 body.secs). 날짜 내림차순, 같은 날이면 매일 것이 먼저
  function records(weeks, daily) {
    const d = (daily || []).filter(o => Array.isArray(o.body?.secs) && o.body.secs.length).map(o => ({ for_date: o.for_date, sectors: o.body.secs, daily: true }));
    return [...d, ...(weeks || [])].sort((a, b) => ymd(b.for_date).localeCompare(ymd(a.for_date)) || (b.daily ? 1 : 0) - (a.daily ? 1 : 0));
  }
  // 섹터 점수: date 시점에 그 섹터를 적은 가장 최근 기록
  function sector(recs, sec, date) {
    let row = null, cur = null;
    for (const r of recs || []) { if (ymd(r.for_date) > date) continue; const c = (r.sectors || []).find(s => norm(s.name) === norm(sec)); if (c) { row = r; cur = c; break; } }
    const z = cur?.dir && DIRZ[cur.dir] != null ? DIRZ[cur.dir] : BASE;
    return { z, dir: cur?.dir || null, one: cur?.one || '', view: cur?.view || '', d: row ? ymd(row.for_date) : null, daily: !!row?.daily };
  }
  // 종목 재료(투자의견 body.cats): 호재 +, 악재 −. 3일 안 8, 7일 안 4. 같은 종목 여러 건은 더하고 ±10에서 자른다
  function catBonus(daily, mk, code, date) {
    let b = 0, now = null; const txt = [];
    for (const o of daily || []) {
      const d = ymd(o.for_date); if (d > date) continue;
      const age = (Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8)) - Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))) / 864e5;
      if (age > 6) continue;
      for (const c of o.body?.cats || []) {
        if (String(c.mk || '').toLowerCase() !== mk || String(c.code || '').toUpperCase() !== String(code).toUpperCase()) continue;
        const w = age <= 2 ? 8 : 4; b += c.dir === '악재' ? -w : w;
        if (age <= 1 && c.what && !(now?.d >= d)) now = { d, what: c.what };
        txt.push(`${+d.slice(4, 6)}/${+d.slice(6, 8)} ${c.dir || '호재'}: ${c.what || ''}`);
      }
    }
    return { b: clamp(b, -10, 10), txt, now: now?.what || '' };
  }
  // 뉴스 급증(국내): 최근 24시간 건수 n을 평소 하루 평균 base와 견줌. 둘 이상이고 평소보다 늘어야 가점. 크게 내린 날(−3% 이하)은 악재 관심일 수 있어 뺀다
  function newsBonus(n, base, chg) {
    if (n == null || base == null || n < 2 || (chg != null && chg <= -3)) return 0;
    return Math.round(clamp(4 * Math.log2((n + 1) / (base + 1)), 0, 10) * 10) / 10;
  }
  // 리포트(여섯 증권사 종목 리포트): 목표가 상향 +6, 신규 +5, 유지와 분석 +3, 하향 +1. 최대 +10
  function reportBonus(reports, code, from, to) {
    let b = 0; const txt = [];
    for (const r of reports || []) {
      if (r.kind !== 'company' || r.code !== code) continue;
      const d = ymd(r.d); if (d < from || d > to) continue;
      const g = r.goal, p = r.prev;
      if (g && p && g > p) b += 6; else if (g && p && g < p) b += 1; else if (g && !p) b += 5; else b += 3;
      txt.push(`${r.broker} ${+d.slice(4, 6)}/${+d.slice(6, 8)} ${r.title}`);
    }
    return { b: Math.min(10, b), txt };
  }
  function ytText(v) { return `${v.title || ''} ${v.summary || ''} ${typeof v.stocks === 'string' ? v.stocks : JSON.stringify(v.stocks || '')}`; }
  function mentions(yt, pats, d0, d1) {
    let n = 0;
    for (const v of yt || []) { const d = v._d || (v._d = kstDay(v.uploaded_at)); if (d < d0 || d > d1) continue; const t = v._t || (v._t = ytText(v)); if (pats.some(p => p.test(t))) n++; }
    return n;
  }
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const krPat = n => (/^[A-Za-z]{1,3}$/.test(n) ? new RegExp(`(?<![A-Za-z])${n}(?![ A-Za-z&가-힣])`) : new RegExp(esc(n).replace(/\\ /g, '\\s*').replace(/ /g, '\\s*')));
  function patterns(f, mk) {
    if (mk === 'kr') return [f.n, ...(f.al || [])].map(krPat);
    const p = [new RegExp(esc(f.n))];
    if (!US_STOP.has(f.c) && f.c.length >= 3) p.push(new RegExp(`(?<![A-Za-z])${esc(f.c)}(?![A-Za-z])`));
    return p;
  }
  function consBonus(m1, m3) {
    if (m1 == null && m3 == null) return 0;
    let rev = 0.6 * (m1 ?? m3) + 0.4 * (m3 ?? m1);
    rev = clamp(rev, -60, 60);
    return clamp(10 * Math.tanh(rev / 10), -8, 10);  // 12/10: 느린 확인용이라 −10~+15에서 낮춤
  }
  const consText = (c, mk) => (c.m1 == null && c.m3 == null ? '이익 컨센서스 없음'
    : `${mk === 'kr' ? '다음 해 영업이익' : '다음 회계연도 EPS'} 추정 1개월 ${c.m1 == null ? '없음' : (c.m1 > 0 ? '+' : '') + c.m1 + '%'}, 3개월 ${c.m3 == null ? '없음' : (c.m3 > 0 ? '+' : '') + c.m3 + '%'}`);

  // 채널 급증: d까지 5일 언급 수가 평소(그 전 10일, 자료가 있는 날만으로 5일치 환산)의 1.5배를 넘은 만큼, 1건에 2점, 최대 8.
  // start = yt 자료 첫날(그 전은 0이 아니라 모름). 평소를 셀 날이 3일 안 되면 평소 0으로 본다
  function chBonus(yt, pats, d, start) {
    const now = mentions(yt, pats, addDays(d, -4), d), b0 = start && start > addDays(d, -14) ? start : addDays(d, -14), b1 = addDays(d, -5);
    const days = b0 > b1 ? 0 : (Date.UTC(+b1.slice(0, 4), +b1.slice(4, 6) - 1, +b1.slice(6, 8)) - Date.UTC(+b0.slice(0, 4), +b0.slice(4, 6) - 1, +b0.slice(6, 8))) / 864e5 + 1;
    const base = days >= 3 ? Math.round(mentions(yt, pats, b0, b1) / days * 5 * 10) / 10 : 0;
    return { b: Math.round(clamp(2 * (now - 1.5 * base), 0, 8) * 10) / 10, n: now, base };
  }

  // data: data/fish.json, ctx: {weeks, daily(market_opinions daily 행), reports, yt(최근 22일), follow, today(YYYYMMDD)}
  function build(data, ctx) {
    const today = ymd(ctx.today);
    const fav = new Set((ctx.follow?.stocks || []).map(x => `${x.mk}:${x.c}`));
    const recs = records(ctx.weeks, ctx.daily), daily = (ctx.daily || []).filter(o => Array.isArray(o.body?.cats));
    const ytStart = (ctx.yt || []).reduce((a, v) => { const d = v._d || (v._d = kstDay(v.uploaded_at)); return d && (!a || d < a) ? d : a; }, '');
    const out = { updated: data.updated, sectors: {} };
    for (const s of SECS) out.sectors[s] = sector(recs, s, today);
    for (const mk of ['kr', 'us']) {
      const M = data[mk]; if (!M) continue;
      const d5 = ymd(M.asof?.d5) || addDays(today, -7);
      const fish = (M.fish || []).filter(f => SECS.includes(f.sec)).map(f => {
        const S = out.sectors[f.sec], S5 = sector(recs, f.sec, d5);
        const rep = mk === 'kr' ? reportBonus(ctx.reports, f.c, addDays(today, -21), today) : { b: 0, txt: [] };
        const rep5 = mk === 'kr' ? reportBonus(ctx.reports, f.c, addDays(d5, -21), d5) : { b: 0 };
        const pats = patterns(f, mk), ch = chBonus(ctx.yt, pats, today, ytStart), ch5 = chBonus(ctx.yt, pats, d5, ytStart);
        const cat = catBonus(daily, mk, f.c, today), cat5 = catBonus(daily, mk, f.c, d5);
        const nw = f.news || {}, nb = newsBonus(nw.n, nw.base, f.chg), nb5 = newsBonus(nw.n5, nw.base5, null);
        const c = f.cons || {}, cb = consBonus(c.m1, c.m3), cb5 = consBonus(c.p1, c.p3);
        const z = clamp(S.z + cat.b + nb + rep.b + ch.b + cb), z5 = clamp(S5.z + cat5.b + nb5 + rep5.b + ch5.b + cb5);
        const gc = clamp(((f.x + f.y) - (f.x5 + f.y5)) / 40, 0, 1), gz = clamp((z - z5) / 20, 0, 1);
        const gv = clamp(((f.vr ?? 1) - 1) / 2.2, 0, 1) * ((f.chg ?? 0) > 0 ? 1 : 0.3);
        const on = fav.has(`${mk.toUpperCase()}:${f.c}`);
        return { ...f, mk, z: Math.round(z * 10) / 10, z5: Math.round(z5 * 10) / 10, g: [gc, gz, gv].map(v => Math.round(v * 100) / 100),
          pw: Math.round(clamp((gc + gz + gv) / 2.4, 0, 1) * 100) / 100, fav: on, show: !!f.in || on,
          zb: { 섹터: S.z, 재료: cat.b, 뉴스: nb, 리포트: rep.b, 채널: ch.b, 컨센서스: Math.round(cb * 10) / 10 },
          mc: ch.n, mcBase: ch.base, reps: rep.txt, cats: cat.txt, catNow: cat.now, ctxt: consText(c, mk) };
      });
      out[mk] = { asof: M.asof || {}, fish };
    }
    return out;
  }

  // 예약이 읽는 요약(DASH_SNAPSHOT.stock.fish): 화면의 어장에 보이는 판단 재료
  // 섹터 폭(12/21): 돈이 그 섹터로 넓게 들어왔나. 주도는 몇 종목만 튄 것이 아니라 여럿이 같이 추세를 탄 것이다.
  // upTrend = 주봉 상승 추세(5주선이 20주선 위, 종가도 위) 종목 수, vs20w = 20주선 대비 중간값 %, day = 그날 평균 등락 %
  function breadth(g) {
    const med = a => { const b = a.filter(v => v != null).sort((x, y) => x - y); if (!b.length) return null; const k = b.length >> 1; return Math.round((b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2) * 10) / 10; };
    const ch = g.map(f => f.chg).filter(v => v != null);
    return { upTrend: g.filter(f => (f.cw || '').startsWith('상승')).length, vs20w: med(g.map(f => f.gW)), day: ch.length ? Math.round(ch.reduce((a, v) => a + v, 0) / ch.length * 10) / 10 : null };
  }
  // 특이점이 생긴 종목(12/24 사용자: 투자의견 4번 카드에 이유와 함께 1, 2개씩). 크게 움직였거나(±7%, 또는 거래량 2.5배에 ±3%) 이틀 안 재료가 있고,
  //  이유를 댈 수 있는 것만: 투자의견이 고른 재료나 섹터 판단에 이름이 나온 것이 먼저, 없으면 24시간 안 그 종목 기사 제목(원인으로 확인된 것은 아니라 '기사'로 표시)
  function odd(m, secs, max = 2) {
    const S = new Set(secs), out = [];
    for (const f of [...(m?.kr?.fish || []), ...(m?.us?.fish || [])]) {
      if (!f.show || !S.has(f.sec) || f.chg == null) continue;
      const a = Math.abs(f.chg), v = f.vr ?? 1, move = a >= 7 || (v >= 2.5 && a >= 3), one = m.sectors?.[f.sec]?.one || '', cat = f.catNow || (move && one.includes(f.n) ? one : '');
      const nw = move && !cat ? String(f.news?.t?.[0] || '').replace(/^\d+\/\d+ \d+:\d+ /, '') : '';
      if (!cat && !nw) continue;
      out.push({ n: f.n, sec: f.sec, chg: f.chg, vr: v >= 1.5 ? v : null, why: cat || nw.replace(new RegExp(`^${esc(f.n)}[,\\s]+`), ''), news: !cat, s: a * clamp(v, 1, 3) * (cat ? 2 : 1) });
    }
    const n = {};
    return out.sort((p, q) => q.s - p.s).filter(p => (n[p.sec] = (n[p.sec] || 0) + 1) <= 2).slice(0, max);
  }
  function snapshot(m) {
    const row = f => ({ name: f.n, code: f.c, sector: f.sec, chart: Math.round(f.x), flow: Math.round(f.y), hot: Math.round(f.z),
      fav: f.fav || undefined, newListingDays: f.new || undefined });
    const why = f => [((f.x + f.y) - (f.x5 + f.y5)) >= 8 ? `차트+수급 5일 +${Math.round((f.x + f.y) - (f.x5 + f.y5))}` : '',
      f.z - f.z5 >= 4 ? `핫이슈 5일 +${Math.round(f.z - f.z5)}` : '', f.vr >= 1.5 ? `거래량 ${f.vr}배${f.chg <= 0 ? '(내린 날)' : ''}` : ''].filter(Boolean).join(', ');
    const mk = k => {
      const F = (m[k]?.fish || []).filter(f => f.show), by = (a, b) => (b.x + b.y + b.z) - (a.x + a.y + a.z);
      return { asof: m[k]?.asof, count: F.length,
        zone: F.filter(inZone).sort(by).map(row),
        quietBox: F.filter(f => inBox(f) && !inZone(f)).sort(by).map(row),
        hot: F.filter(isHot).sort((a, b) => b.pw - a.pw).map(f => ({ ...row(f), why: why(f) })),
        news: (m[k]?.fish || []).filter(f => f.zb.뉴스 > 0).sort((a, b) => b.zb.뉴스 - a.zb.뉴스).slice(0, 12)
          .map(f => ({ name: f.n, code: f.c, sector: f.sec, today24h: f.news.n, usualPerDay: f.news.base, chg: f.chg, titles: f.news.t })),
        cats: F.filter(f => f.cats?.length).map(f => ({ name: f.n, code: f.c, bonus: f.zb.재료, cats: f.cats })),
        bySector: SECS.map(s => { const g = F.filter(f => f.sec === s); if (!g.length) return null; const av = k2 => Math.round(g.reduce((a, f) => a + f[k2], 0) / g.length);
          return { sector: s, n: g.length, zone: g.filter(inZone).length, chart: av('x'), flow: av('y'), hot: av('z'), ...breadth(g) }; }).filter(Boolean) };
    };
    return { updated: m.updated, kr: mk('kr'), us: mk('us'),
      sectorScore: Object.fromEntries(Object.entries(m.sectors).map(([k, v]) => [k, { score: v.z, dir: v.dir, from: v.d, by: v.daily ? '매일 투자의견' : '주간 기록' }])),
      note: '4번 탭 1층 어장. bySector의 upTrend = 주봉 상승 추세 종목 수(n 중), vs20w = 20주선 대비 중간값 %, day = 그날 평균 등락 %(주도 테마 판정 재료). 세 축 0~100(50 중립): chart = 일봉 5/20일선과 주봉 5/20주선 간격, flow = 국내 외국인+기관 순매수 ÷ 시총(20, 5거래일), 미국은 오른 날 − 내린 날 거래대금 비율, hot = 섹터 점수(매일 투자의견 body.secs, 없으면 토요일 주간 기록) + 종목 재료(투자의견 body.cats) + 뉴스 급증(제목에 종목 이름이 든 네이버 기사, 최근 24시간 대 평소 하루) + 여섯 증권사 리포트 + 채널 언급 급증(최근 5일이 그 전 10일 평소의 1.5배를 넘은 만큼) + 이익 컨센서스 변화. news = 뉴스 급증 종목과 제목(호재인지 악재인지는 제목으로 가려 cats에 쓴다), cats = 재료 가점이 붙은 종목. zone = 세 축 모두 60 이상(명당), quietBox = 차트와 수급은 60 이상인데 핫이슈가 모자란 종목(이슈가 붙으면 명당 후보), hot = 팔딱(5일 새 차트+수급 급등, 핫이슈 급등, 거래량 폭발 중 둘 이상이 받침). 대상은 8개 섹터 시총 3000억 이상(2500억 아래 2주면 빠짐) + 내 관심종목, 신규 상장은 20거래일부터(차트와 수급 65 이상이면 5거래일부터)' };
  }

  const api = { SECS, ICON, DIRZ, ZONE, HOT, inZone, inBox, isHot, breadth, records, sector, catBonus, newsBonus, chBonus, reportBonus, mentions, consBonus, build, odd, snapshot, addDays, kstDay };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FishCore = api;
})(typeof window !== 'undefined' ? window : globalThis);   // 서버 함수 v2-sets도 부른다. 거기서는 this가 없다
