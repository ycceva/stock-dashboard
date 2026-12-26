// 1번 물가금리정책 쪽 계산 (index.html renderPrice가 쓴다, 테스트 tests/price-core.test.mjs)
// 자료는 Supabase 함수 fred-rates가 FRED에서 받아 준다.
//  - price: 월별 지수 수준 CPI, CORECPI, PCE, COREPCE, AHE(시간당 임금), MICH(미시간대 1년 기대인플레 %)와 다음 발표일 releases
//  - macro: 일별 DGS2, DGS10, FEDU, FEDL(기준금리 범위), B5Y5Y, BEI10(기대인플레), WTI, DOLLAR(ICE 달러인덱스 DXY, 못 받으면 연준 광의), JPY(엔/달러)
//    fomc: 연준 발표문에서 읽은 최근 결정(FRED가 하루 늦게 반영해 그사이엔 이걸로 채운다), src: DOLLAR, JPY 출처
// 전년비는 12개월 전 같은 달과 비교한다. 2025년 10월 CPI처럼 발표되지 않은 달은 앞뒤 달의 기하평균으로 채우고 est(추정)로 표시한다.
// 판정은 규칙으로 만든 참고용이다. 색: up = 주식에 우호(물가 둔화, 금리 인하 쪽), dn = 부담, mid = 엇갈림이나 보합.
(function (root) {
  const DAY = 86400000;
  const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
  const addMonths = (ym, n) => {
    const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  };
  const sg = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  const f1 = v => (v == null ? '–' : v.toFixed(1));
  const f2 = v => (v == null ? '–' : v.toFixed(2));
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const mon = ym => `${+ym.slice(5, 7)}월`;

  // ── 월별 ──
  function monthMap(dates, values) {
    const m = new Map();
    (dates || []).forEach((d, i) => { if (values?.[i] != null) m.set(d.slice(0, 7), values[i]); });
    return m;
  }
  function baseAt(m, ym) {
    if (m.has(ym)) return { v: m.get(ym), est: false };
    const a = m.get(addMonths(ym, -1)), b = m.get(addMonths(ym, 1));
    return a != null && b != null ? { v: Math.sqrt(a * b), est: true } : null;
  }
  // 전년비(%) [{ym, v, est}]
  function yoySeries(dates, values) {
    const m = monthMap(dates, values), out = [];
    for (const [ym, v] of m) {
      const b = baseAt(m, addMonths(ym, -12));
      if (b) out.push({ ym, v: (v / b.v - 1) * 100, est: b.est });
    }
    return out;
  }
  // 최근 n개월 연율(%): (지금 ÷ n개월 전)^(12/n) − 1
  function annualized(dates, values, ym, months = 3) {
    const m = monthMap(dates, values), now = m.get(ym), b = baseAt(m, addMonths(ym, -months));
    return now != null && b ? ((now / b.v) ** (12 / months) - 1) * 100 : null;
  }
  // 물가 한 줄: 최근 달 전년비, 지난달, 3개월 전, 3개월 연율, 전월비
  function inflLine(price, key) {
    const vals = price?.series?.[key];
    if (!vals) return null;
    const ys = yoySeries(price.dates, vals);
    if (!ys.length) return null;
    const last = ys[ys.length - 1], at = ym => ys.find(x => x.ym === ym)?.v ?? null;
    const m = monthMap(price.dates, vals), pm = baseAt(m, addMonths(last.ym, -1));
    return {
      ym: last.ym, yoy: last.v, est: last.est, prev: at(addMonths(last.ym, -1)), prev3: at(addMonths(last.ym, -3)),
      ann3: annualized(price.dates, vals, last.ym, 3), mom: pm ? (m.get(last.ym) / pm.v - 1) * 100 : null, series: ys,
    };
  }

  // ── 일별 ──
  function lastOf(dates, vals) {
    for (let i = (dates || []).length - 1; i >= 0; i--) if (vals?.[i] != null) return { d: dates[i], v: vals[i], i };
    return null;
  }
  function atOrBefore(dates, vals, key) {
    for (let i = (dates || []).length - 1; i >= 0; i--) if (dates[i] <= key && vals[i] != null) return vals[i];
    return null;
  }
  // 지금 값과 n일 전 대비 변화(abs = 차이, pct = %)
  function daily(macro, key) {
    const vals = macro?.series?.[key];
    const L = vals && lastOf(macro.dates, vals);
    if (!L) return null;
    const ago = n => atOrBefore(macro.dates, vals, addDays(L.d, -n));
    const ch = n => { const b = ago(n); return b == null ? { abs: null, pct: null } : { abs: L.v - b, pct: (L.v / b - 1) * 100 }; };
    const yr = [];
    const from = addDays(L.d, -365);
    macro.dates.forEach((d, i) => { if (d >= from && vals[i] != null) yr.push(vals[i]); });
    return { d: L.d, v: L.v, m1: ch(30), m3: ch(91), y1: ch(365), lo: Math.min(...yr), hi: Math.max(...yr) };
  }
  // 차트용: from 이후 날짜에서 keys 중 하나라도 값이 있는 날만
  function cut(src, keys, from, map = {}) {
    const dates = [], cols = keys.map(() => []);
    (src?.dates || []).forEach((d, i) => {
      if (d < from) return;
      const row = keys.map(k => (map[k] ? map[k](d, i) : src.series[k]?.[i] ?? null));
      if (row.every(v => v == null)) return;
      dates.push(d);
      row.forEach((v, k) => cols[k].push(v));
    });
    return { dates, cols };
  }

  // ── 판정 [글, 색, 근거] ──
  // 근원 PCE(연준 목표 기준): 3개월 연율이 전년비보다 0.3%p 넘게 높거나 3개월 새 0.2%p 넘게 오르면 재가속,
  // 3개월 새 0.2%p 넘게 내리면 둔화, 2.5% 아래면 목표 근접, 아니면 고착
  function verdictInfl(L) {
    if (!L || L.yoy == null) return null;
    const d3 = L.prev3 == null ? 0 : L.yoy - L.prev3;
    const why = `${mon(L.ym)} 근원 PCE 전년비 ${f2(L.yoy)}%, 3개월 전보다 ${sg(d3, 2)}%p` + (L.ann3 != null ? `, 3개월 연율 ${f1(L.ann3)}%` : '');
    if ((L.ann3 != null && L.ann3 >= L.yoy + 0.3) || d3 >= 0.2) return ['물가 재가속', 'dn', why, 'hot'];
    if (d3 <= -0.2 && (L.ann3 == null || L.ann3 <= L.yoy)) return ['물가 둔화', 'up', why, 'cool'];
    if (L.yoy < 2.5) return ['목표 근접', 'up', why, 'near'];
    return ['물가 고착', 'mid', why, 'sticky'];
  }
  // 기대인플레: 5Y5Y가 2.6% 이상이면 불안, 한 달 새 0.15%p 넘게 오르면 오르는 중. 미시간대 1년이 4% 이상이면 소비자 불안
  function verdictExp(b5, mich) {
    if (!b5 && !mich) return null;
    const why = [b5 ? `5Y5Y ${f2(b5.v)}% (한 달 ${b5.m1.abs == null ? '–' : sg(b5.m1.abs, 2)}%p)` : '', mich ? `미시간대 1년 ${f1(mich.v)}%` : ''].filter(Boolean).join(', ');
    if (b5 && b5.v >= 2.6) return ['기대 불안', 'dn', why];
    if (b5 && b5.m1.abs != null && b5.m1.abs >= 0.15) return ['기대 오르는 중', 'mid', why];
    if (mich && mich.v >= 4) return ['시장 안정, 소비자 불안', 'mid', why];
    return ['기대 안정', 'up', why];
  }
  // 시간당 임금: 전년비 4% 이상이거나 3개월 연율 4.5% 이상이면 임금 압력, 3개월 연율이 전년비보다 0.5%p 넘게 높으면 다시 오름,
  // 3.5% 이하면 안정(생산성 감안 2% 물가와 맞는 수준)
  function verdictWage(W) {
    if (!W) return null;
    const why = `${mon(W.ym)} 전년비 ${f1(W.yoy)}%` + (W.ann3 != null ? `, 3개월 연율 ${f1(W.ann3)}%` : '');
    if (W.yoy >= 4 || (W.ann3 != null && W.ann3 >= 4.5)) return ['임금 압력', 'dn', why];
    if (W.ann3 != null && W.ann3 >= W.yoy + 0.5) return ['임금 다시 오름', 'mid', why];
    if (W.yoy <= 3.5) return ['임금 안정', 'up', why];
    return ['보통', 'mid', why];
  }
  // WTI: 3개월 +20% 이상 급등, +10% 이상이나 한 달 +8% 이상 상승, 3개월 −10% 이하나 한 달 −8% 이하 하락
  function verdictOil(O) {
    if (!O) return null;
    const m3 = O.m3.pct, m1 = O.m1.pct;
    const why = `$${f2(O.v)}, 1개월 ${m1 == null ? '–' : sg(m1)}%, 3개월 ${m3 == null ? '–' : sg(m3)}%`;
    if (m3 != null && m3 >= 20) return ['유가 급등', 'dn', why];
    if ((m3 != null && m3 >= 10) || (m1 != null && m1 >= 8)) return ['유가 상승', 'mid', why];
    if ((m3 != null && m3 <= -10) || (m1 != null && m1 <= -8)) return ['유가 하락', 'up', why];
    return ['유가 보합', 'mid', why];
  }
  // 금리 경로: 2년물이 기준금리 범위 중간보다 0.25%p 넘게 높으면 시장이 인상을, 0.25%p 넘게 낮으면 인하를 반영
  function verdictPath(P) {
    if (!P || P.gap == null) return null;
    const why = `2년물 ${f2(P.y2.v)}%, 기준금리 ${f2(P.fedL)}~${f2(P.fedU)}%, 차이 ${sg(P.gap, 2)}%p`;
    if (P.gap >= 0.25) return ['인상 반영', 'dn', why];
    if (P.gap <= -0.25) return ['인하 반영', 'up', why];
    return ['동결 반영', 'mid', why];
  }
  // 달러: 한 달 +2% 이상이나 3개월 +4% 이상이면 강세(신흥국 돈이 빠지기 쉬움), 한 달 −2% 이하나 3개월 −4% 이하면 약세
  function verdictDollar(D) {
    if (!D) return null;
    const m1 = D.m1.pct, m3 = D.m3.pct, why = `${f1(D.v)}, 1개월 ${m1 == null ? '–' : sg(m1)}%, 3개월 ${m3 == null ? '–' : sg(m3)}%`;
    if ((m1 != null && m1 >= 2) || (m3 != null && m3 >= 4)) return ['달러 강세', 'dn', why];
    if ((m1 != null && m1 <= -2) || (m3 != null && m3 <= -4)) return ['달러 약세', 'up', why];
    return ['달러 보합', 'mid', why];
  }
  // 엔/달러: 한 달 −3% 이하(엔 급강세)면 엔 캐리 청산 경계, 160엔 이상이면 일본 개입 경계, +2% 이상 엔 약세
  function verdictYen(Y) {
    if (!Y) return null;
    const m1 = Y.m1.pct, why = `${f2(Y.v)}엔, 1개월 ${m1 == null ? '–' : sg(m1)}%`;
    if (m1 != null && m1 <= -3) return ['엔 급강세', 'dn', why];
    if (Y.v >= 160) return ['개입 경계', 'mid', why];
    if (m1 != null && m1 >= 2) return ['엔 약세', 'mid', why];
    return ['엔 보합', 'mid', why];
  }

  // 유가가 다음 CPI에 주는 방향: +1 올림, −1 낮춤, 0 작음
  const oilDir = O => ((O.m3.pct ?? 0) >= 10 || (O.m1.pct ?? 0) >= 8 ? 1 : (O.m3.pct ?? 0) <= -10 || (O.m1.pct ?? 0) <= -8 ? -1 : 0);

  // ── 다음 발표일 ──
  const REL_NAMES = { CPI: 'CPI', JOBS: '고용보고서', PCE: 'PCE', MICH: '미시간대' };
  // 그 발표에 담기는 달: CPI와 고용보고서는 발표 달의 전달, PCE는 전달(BEA 일정상 대부분), 미시간대는 그 달(예비치)
  const ofMonth = (k, d) => (k === 'MICH' ? mon(d.slice(0, 7)) : mon(addMonths(d.slice(0, 7), -1)));
  function releases(rel, todayKey) {
    return Object.entries(REL_NAMES)
      .filter(([k]) => rel?.[k] && rel[k] >= todayKey)
      .map(([k, name]) => ({ key: k, d: rel[k], name, of: k === 'MICH' ? null : ofMonth(k, rel[k]) }))
      .sort((a, b) => (a.d < b.d ? -1 : 1));
  }
  // 발표마다 지난 발표일과 다음 발표일(2층 차트 머리에 적는다, 12/7 사용자). last는 함수가 releasesLast를 줄 때만
  function releaseTable(rel, last, todayKey) {
    const out = {};
    for (const k of [...Object.keys(REL_NAMES), 'H10']) {
      const n = rel?.[k] && rel[k] >= todayKey ? rel[k] : null, l = last?.[k] || null;
      if (n || l) out[k] = { next: n, last: l, nextOf: n && k !== 'H10' ? ofMonth(k, n) : null, lastOf: l && k !== 'H10' ? ofMonth(k, l) : null };
    }
    return out;
  }

  // ══ 1층과 2층 (시안 docs/구성안/2026-12-03_물가금리_시안.html) ══
  // 사슬: ① 물가 → ② 연준(점도표) ≠ ③ 시장 기대(단기 국채로 만든 선도금리) → ④ 장기금리 → ⑤ 달러 → ⑥ 신용
  // 판정 기준 중 시안에 없던 것은 내가 정함(주석에 적음). 색: up 주식에 우호, dn 부담, mid 엇갈림이나 보합.
  const KN = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟'];
  const times = n => `${KN[n] || n} 번`;
  const ser = (src, k) => src?.series?.[k] || [];
  // FOMC 결정은 다음 날부터 적용되는데 FRED 기준금리 범위는 하루쯤 늦게 올라온다(12/10 사용자: 인상 다음 날 옛 값이 보임).
  // 연준 발표문(macro.fomc)이 FRED 마지막 날보다 새로우면 적용일(발표 다음 날)에 범위를 넣는다
  function withFomc(macro) {
    const F = macro?.fomc, U = macro?.series?.FEDU;
    if (!F || F.lo == null || F.hi == null || !U || !macro.series.FEDL) return macro;
    const last = lastOf(macro.dates, U), eff = addDays(F.d, 1);
    if (!last || eff <= last.d) return macro;
    const dates = [...macro.dates], series = Object.fromEntries(Object.entries(macro.series).map(([k, a]) => [k, [...a]]));
    let i = dates.indexOf(eff);
    if (i < 0) {
      i = dates.findIndex(d => d > eff);
      if (i < 0) i = dates.length;
      dates.splice(i, 0, eff);
      for (const a of Object.values(series)) a.splice(i, 0, null);
    }
    series.FEDU[i] = F.hi; series.FEDL[i] = F.lo;
    return { ...macro, dates, series, fomcApplied: { ...F, eff } };
  }
  // 점도표 중간값이 든 기준금리 범위(4.6 → 4.50~4.75)
  const rangeOf = p => { const lo = Math.floor(p / 0.25 + 1e-9) * 0.25; return `${f2(lo)}~${f2(lo + 0.25)}%`; };
  // 하루 값 시계열에서 from 이후만 [날짜, 값]
  const pairs = (src, k, from) => (src?.dates || []).map((d, i) => [d, ser(src, k)[i]]).filter(x => x[0] >= from && x[1] != null);
  // 한 달에 한 점(그달 마지막 값)
  const monthly = ps => { const m = new Map(); ps.forEach(x => m.set(x[0].slice(0, 7), x)); return [...m.values()]; };

  function top(out, price, macro, kr, today) {
    const { L, W, b5, mich, oil, dollar, yen, krw, v } = out, C = L.COREPCE;

    // ── ② 연준: 정책금리와 점도표 ──
    let fed = null;
    const fu = daily(macro, 'FEDU'), fl = daily(macro, 'FEDL');
    if (fu && fl) {
      const mid = (fu.v + fl.v) / 2, U = ser(macro, 'FEDU'), Lo = ser(macro, 'FEDL'), D = macro.dates;
      // 마지막 변경: 지금과 다른 값이 마지막으로 있던 날 다음, 지금 값이 처음 나온 날
      let last = null;
      for (let j = U.length - 1; j >= 0; j--) if (U[j] != null && U[j] !== fu.v) {
        const i = U.findIndex((x, n) => n > j && x === fu.v);
        last = { d: D[i], dir: fu.v > U[j] ? 'up' : 'dn' };
        break;
      }
      // 올해 몇 번째 인상(인하)인가
      const yr = (today || '').slice(0, 4);
      let ups = 0, dns = 0;
      for (let j = 1; j < U.length; j++) if (D[j].startsWith(yr) && U[j] != null) {
        let p = j - 1; while (p >= 0 && U[p] == null) p--;
        if (p >= 0 && U[j] !== U[p]) U[j] > U[p] ? ups++ : dns++;
      }
      const S = price?.sep, y0 = +(today || '').slice(0, 4);
      const dots = (S?.years || []).filter(([y]) => y >= y0);
      const near2 = dots.filter(([y]) => y <= y0 + 1); // 앞으로 1~2년(올해 말, 내년 말)
      const peak = near2.length ? Math.max(...near2.map(x => x[1])) : null;
      const peakYear = peak == null ? null : near2.find(x => x[1] === peak)[0];
      const k = peak == null ? null : Math.round((peak - mid) / 0.25);
      const cutFrom = peak == null ? null : dots.find(([y, x]) => y > y0 && x < peak - 0.05)?.[0] ?? null;
      // 칩(내가 정함): 남은 인상 둘 이상 '긴축 더', 하나 '완만', 0 '동결', 인하 '인하 예고'
      const chip = k == null ? null : k >= 2 ? ['긴축 더', 'dn'] : k === 1 ? ['완만', 'mid'] : k === 0 ? ['동결', 'mid'] : ['인하 예고', 'up'];
      const steps = k == null ? '' : k > 0 ? `${times(k)} 더 인상` : k < 0 ? `${times(-k)} 인하` : '동결';
      // 실질정책금리 = 기준금리 범위 중간 − 근원 PCE 전년비(연준이 보는 물가, 12/10 사용자 합의)
      const realCore = C ? mid - C.yoy : null;
      fed = { mid, lo: fl.v, hi: fu.v, d: fu.d, last, ups, dns, dots, longRun: S?.longRun ?? null, sepDate: S?.date ?? null, peak, peakYear, k, steps, chip, cutFrom,
        real: realCore, realYm: C?.ym || null, fromStatement: macro.fomcApplied && macro.fomcApplied.eff === fu.d ? macro.fomcApplied : null,
        range: `${f2(fl.v)}~${f2(fu.v)}%`, peakRange: peak == null ? null : rangeOf(peak),
        hist: D.map((d, i) => [d, U[i] != null && Lo[i] != null ? (U[i] + Lo[i]) / 2 : null]).filter(x => x[0] >= '2024-01-01' && x[1] != null) };
      fed.meaning = k == null ? `점도표 자료가 없어 연준이 말한 길은 비어 있다` :
        `연준 스스로는 ${k > 0 ? `${times(k)} 더 올리고 멈춘 뒤` : k < 0 ? `${times(-k)} 내린 뒤` : '지금 수준에서 멈춘 뒤'} ` +
        (cutFrom ? `${cutFrom}년부터 내린다고 말한다` : '그 수준을 이어 간다고 말한다');
    }

    // ── ③ 시장: 미 2년물(앞으로 2년 기준금리 평균 기대에 가깝다). 12/10 사용자: 직접 만든 선도금리 근사는 어디서도 확인이 안 돼 뺌 ──
    let mkt = null;
    const P2 = out.path;
    if (P2) {
      const vsDots = fed?.peak != null ? P2.y2.v - fed.peak : null;
      // 점도표와 0.25%p 안이면 같은 길로 본다(내가 정함)
      const vsWord = vsDots == null ? '' : vsDots >= 0.25 ? '연준보다 더 올릴 쪽' : vsDots <= -0.25 ? '연준보다 덜 올리거나 내릴 쪽' : '연준 예고와 비슷';
      mkt = { y2: P2.y2.v, d: P2.y2.d, gap: P2.gap, vsDots, vsWord, chip: v.path, m1: P2.y2.m1.abs, hist: pairs(macro, 'DGS2', addDays(P2.y2.d, -365)) };
      mkt.meaning = `2년물 ${f2(P2.y2.v)}%는 기준금리 중간보다 ${sg(P2.gap, 2)}%p라 시장은 ${v.path?.[0] || ''}` + (vsWord ? `, ${vsWord}(점도표 대비 ${sg(vsDots, 2)}%p)` : '');
    }
    const gap = mkt?.vsDots ?? null;

    // ── ④ 장기금리 ──
    let long = null;
    const y10 = daily(macro, 'DGS10');
    if (y10) {
      const T = ser(macro, 'DGS10'), D = macro.dates;
      let since = null;
      if (y10.v >= 5) for (let i = D.indexOf(y10.d); i >= 0; i--) { if (T[i] == null) continue; if (T[i] < 5) break; since = D[i]; }
      const sp = k => { const o = atOrBefore(D, ser(macro, k), y10.d); return o == null ? null : y10.v - o; };
      const s3 = sp('DGS3MO'), s2 = sp('DGS2');
      // 2년 안 역전이 있었나(10년 − 3개월)
      const from2 = addDays(y10.d, -730);
      const inv3 = D.some((d, i) => d >= from2 && T[i] != null && ser(macro, 'DGS3MO')[i] != null && T[i] < ser(macro, 'DGS3MO')[i]);
      const lab = (s, inv) => (s == null ? '' : s < 0 ? '역전' : inv ? '역전 해소' : s < 0.5 ? '평탄' : '가팔라짐');
      const chip = y10.v >= 5 ? ['부담', 'dn'] : y10.v >= 4.5 ? ['주의', 'mid'] : ['양호', 'up'];
      long = { ...y10, since, s3, s2, s3lab: lab(s3, inv3), s2lab: lab(s2, false), chip, hist: pairs(macro, 'DGS10', addDays(y10.d, -730)),
        zone: y10.v >= 5 ? '5% 위' : y10.v >= 4.5 ? '4.5~5%' : '4.5% 아래' };
      long.meaning = (y10.v >= 5 ? '5% 위에서는 이익이 먼 미래에 몰린 성장주가 먼저 눌린다' : y10.v >= 4.5 ? '4.5~5%는 성장주 밸류에이션 부담이 쌓이는 구간이다' : '4.5% 아래라 장기금리가 주식을 누르는 힘은 크지 않다') +
        (since ? `. ${md(since)}부터 5% 위` : '');
    }

    // ── ⑤ 달러와 엔 ──
    let fx = null;
    if (dollar || yen) {
      const pos = dollar && dollar.hi > dollar.lo ? Math.round((dollar.v - dollar.lo) / (dollar.hi - dollar.lo) * 100) : null;
      const strong = v.dollar?.[0] === '달러 강세' || (pos != null && pos >= 85), weak = v.dollar?.[0] === '달러 약세';
      const yHot = yen && (yen.v >= 158 || v.yen?.[0] === '엔 급강세');
      // 칩(내가 정함): 달러 강세나 1년 최고권, 또는 엔 158 위나 엔 급강세면 부담. 달러 약세이고 엔 155 아래면 우호
      const chip = strong || yHot ? ['부담', 'dn'] : weak && (!yen || yen.v < 155) ? ['우호', 'up'] : ['보합', 'mid'];
      fx = { pos, chip, hist: dollar ? pairs(macro, 'DOLLAR', addDays(dollar.d, -365)) : [],
        small: [dollar && (strong ? '달러 강세' : weak ? '달러 약세' : '달러 보합'), yen && (yen.v >= 155 ? `엔 ${yen.v >= 160 ? '160 위' : '160 근처'}` : `엔 ${f1(yen.v)}`)].filter(Boolean).join(', '),
        nodeText: pos == null ? '' : pos >= 80 ? '1년 최고권' : pos <= 20 ? '1년 최저권' : `1년 범위 ${pos}% 자리` };
      fx.meaning = [dollar && `달러는 한 달 ${dollar.m1.pct == null ? '–' : sg(dollar.m1.pct)}%로 ${fx.nodeText}`,
        yen && `엔은 ${f2(yen.v)}엔으로 ${yen.v >= 160 ? '개입선 위' : yen.v >= 158 ? '개입선 바로 아래' : yen.v >= 155 ? '개입 경계 구간' : '개입선과 거리가 있다'}`].filter(Boolean).join(', ');
    }

    // ── ⑥ 신용: 하이일드 스프레드 ──
    let credit = null;
    const hy = daily(macro, 'HY');
    if (hy) {
      const m3 = hy.m3.abs;
      // 칩: 시안의 주의 4.5, 위험 5.2(김영익 장기 평균). 3개월 +0.5%p 넘게 벌어지면 '주의'는 내가 정함
      const chip = hy.v >= 5.2 ? ['위험', 'dn'] : hy.v >= 4.5 ? ['경계', 'dn'] : m3 != null && m3 >= 0.5 ? ['주의', 'mid'] : ['안정', 'up'];
      const dir = m3 == null ? '→' : m3 > 0.2 ? '↑' : m3 < -0.2 ? '↓' : '→';
      credit = { ...hy, chip, dir, hist: pairs(macro, 'HY', addDays(hy.d, -365)) };
      credit.meaning = `수준은 ${hy.v < 4.5 ? '안전하고' : hy.v < 5.2 ? '경계 구간이고' : '위험 구간이고'} 3개월 새 ${m3 == null ? '–' : sg(m3, 2)}%p로 방향은 ` +
        (dir === '↑' ? '나빠지는 중' : dir === '↓' ? '좋아지는 중' : '제자리');
    }

    // ── VIX(투자의견 제목 칸 계기판, 12/26) ──
    // 20과 30은 1990년부터 센 결과로 정했다. 석 달 안에 S&P 500이 10% 넘게 빠진 비율이 16 아래 5%, 20~30은 21%.
    // 30을 넘은 뒤 석 달 평균은 +6.8%(전체 평균 +2.4%)라 높은 값을 팔라는 신호로 쓰지 않는다
    const vx = daily(macro, 'VIX');
    out.vix = vx && { ...vx, ago: atOrBefore(macro.dates, ser(macro, 'VIX'), addDays(vx.d, -30)), ...vixZone(vx.v) };

    // ── 한국은행: 기준금리, 소비자물가, 실질정책금리 ──
    let bok = null;
    if (kr?.dates?.length) {
      const R = monthMap(kr.dates, ser(kr, 'BOKRATE')), P = monthMap(kr.dates, ser(kr, 'KCPI'));
      const rs = [...R.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
      const cpi = yoySeries(kr.dates, ser(kr, 'KCPI'));
      if (rs.length && cpi.length) {
        const [rYm, rate] = rs.at(-1), c = cpi.at(-1);
        const from = addMonths(rYm, -11), moves = [];
        rs.forEach(([ym, x], i) => { if (i && ym >= from && x !== rs[i - 1][1]) moves.push({ ym, dir: x > rs[i - 1][1] ? 'up' : 'dn' }); });
        // 실질정책금리(월별) = 그달 기준금리 − 그달 CPI 전년비. 부호가 마지막으로 바뀐 달
        const real = cpi.filter(x => R.has(x.ym)).map(x => [x.ym, R.get(x.ym) - x.v]);
        const rNow = rate - c.v;
        let flip = null;
        for (let i = real.length - 1; i > 0; i--) if ((real[i][1] >= 0) !== (real[i - 1][1] >= 0)) { flip = real[i][0]; break; }
        const ups = moves.filter(m => m.dir === 'up'), dns = moves.filter(m => m.dir === 'dn');
        const lastMove = moves.at(-1);
        const chip = !lastMove ? ['동결', 'mid'] : lastMove.dir === 'up' ? ['인상 중', 'mid'] : ['인하 중', 'up'];
        // 1층 표(12/16): 13개월 기준금리와 소비자물가 선, 1년 전 기준금리
        const r13 = rs.filter(([ym]) => ym >= addMonths(rYm, -12)), c13 = cpi.filter(x => x.ym >= addMonths(c.ym, -12)).map(x => x.v);
        bok = { rate, rYm, cpi: c.v, cpiYm: c.ym, real: rNow, flip, moves, chip, spark: [r13.map(x => x[1]), c13], y1: R.get(addMonths(rYm, -12)) ?? null,
          small: [ups.length && `${times(ups.length)} 인상`, dns.length && `${times(dns.length)} 인하`, `실질 ${rNow >= 0 ? '플러스' : '마이너스'}`].filter(Boolean).join(', '),
          movesText: moves.length ? `${moves.map(m => +m.ym.slice(5, 7)).join(', ')}월 ${ups.length && dns.length ? '변경' : ups.length ? '인상' : '인하'}` : '1년 동안 그대로' };
        bok.meaning = rNow >= 0
          ? `물가(${f2(c.v)}%)보다 기준금리가 높아 실질 플러스다${ups.length ? '. 물가보다 금리를 먼저 올렸다' : ''}. 미국(실질 ${fed?.real == null ? '–' : sg(fed.real, 2) + '%p'})과 성격이 다르다`
          : `물가(${f2(c.v)}%)가 기준금리보다 높아 실질 마이너스다. 한국은행이 더 올릴 압력이 남아 있다`;
      }
    }

    // ── ① 물가 2층: 다섯 줄 속도(전년비와 최근 3개월 연율), 근원 PCE 흐름, 힘 셋 ──
    let infl = null;
    // 1년 전 같은 달. 발표가 없던 달(2025년 10월 CPI)은 앞뒤 달 평균으로 채우고 y1est로 표시
    const y1Of = x => {
      const f = k => x.series.find(y => y.ym === addMonths(x.ym, k))?.v ?? null, v = f(-12);
      if (v != null) return { y1: v, y1est: false };
      const a = f(-13), b = f(-11);
      return a != null && b != null ? { y1: (a + b) / 2, y1est: true } : { y1: null, y1est: false };
    };
    if (C) {
      // 줄마다: 지금(전년비), 지난달, 1년 전, 최근 3개월 연율, 전월비, 13개월 흐름, 어느 발표에 나오나(12/7 사용자: 지금 얼마, 얼마였나, 예상, 앞으로가 바로 보이게)
      const rows = [['CPI', L.CPI, 'CPI'], ['근원 CPI', L.CORECPI, 'CPI'], ['PCE', L.PCE, 'PCE'], ['근원 PCE', C, 'PCE']]
        .filter(x => x[1] && x[1].ann3 != null).map(([name, x, rk]) => ({ name, rk, ym: x.ym, yoy: x.yoy, prev: x.prev, prev3: x.prev3, ann3: x.ann3, mom: x.mom, est: x.est,
          ...y1Of(x), spark: x.series.filter(y => y.ym >= addMonths(x.ym, -12)).map(y => [y.ym, y.v]), fed: name === '근원 PCE' }));
      // 연준 경제전망(점도표와 같은 날)의 연말 물가 중간값
      const S = price?.sep, y0 = +today.slice(0, 4);
      const proj = S?.corePce?.length ? { date: S.date, core: S.corePce.filter(x => x[0] >= y0).slice(0, 2), pce: (S.pce || []).filter(x => x[0] >= y0).slice(0, 2) } : null;
      // 클리블랜드 연은 나우캐스트: 다음 발표에 나올 달(지금 줄의 다음 달)의 모형 추정. 월가 컨센서스가 나오기 전에도 있다(12/7 사용자: PCE 예상도)
      const NC = price?.nowcast, nowOf = (k, head, core) => {
        const r = rows.find(x => x.rk === k), m = r && NC?.months?.[addMonths(r.ym, 1)];
        return m && m[head] ? { ym: addMonths(r.ym, 1), asOf: NC.asOf, head: m[head], core: m[core] } : null;
      };
      const nowcast = { CPI: nowOf('CPI', 'CPI', 'CORECPI'), PCE: nowOf('PCE', 'PCE', 'COREPCE') };
      const st = v.infl?.[3];
      const short = { hot: '재가속', sticky: '고착', cool: '둔화', near: '목표 근접' }[st] || '';
      const d3 = C.prev3 == null ? 0 : C.yoy - C.prev3;
      const forces = [
        oil?.y1.pct != null && { name: '유가', val: `${sg(oil.y1.pct, 0)}%`, tone: oil.y1.pct <= -5 ? 'up' : oil.y1.pct >= 5 ? 'dn' : 'mid', what: oil.y1.pct <= -5 ? '낮추는 힘' : oil.y1.pct >= 5 ? '올리는 힘' : '영향 작음', note: '1년 전 대비' },
        W && { name: '임금', val: `${f1(W.yoy)}%`, tone: W.yoy >= 3.5 ? 'dn' : 'up', what: W.yoy >= 3.5 ? '받치는 힘' : '약한 힘', note: '시간당 임금 전년비' },
        (b5 || mich) && { name: '기대인플레', val: [b5 && f1(b5.v), mich && f1(mich.v)].filter(Boolean).join('/') + '%', tone: v.exp?.[1] || 'mid', what: v.exp?.[0] || '', note: '5Y5Y / 미시간대 1년' },
      ].filter(Boolean);
      const oilPart = oil?.y1.pct != null && oil.y1.pct <= -10 ? '헤드라인은 유가 하락이 누르고 있다. ' : oil?.y1.pct != null && oil.y1.pct >= 10 ? '헤드라인은 유가가 밀어 올리고 있다. ' : '';
      infl = { rows, short, d3, forces, proj, nowcast, chip: v.infl ? [short, v.infl[1]] : null,
        hist: (C.series || []).filter(x => x.ym >= addMonths(C.ym, -46)).map(x => [x.ym + '-01', x.v]),
        meaning: `${oilPart}${st === 'hot' || st === 'sticky' ? '문제는 근원이다. ' : ''}근원 PCE는 석 달 새 ${f2(C.prev3)}% → ${f2(C.yoy)}%` +
          (d3 >= 0.05 ? '로 다시 오른다' : d3 <= -0.05 ? '로 내려온다' : '에서 머문다') + (W && W.yoy >= 3.5 ? `. 임금(${f1(W.yoy)}%)도 받치고 있다` : '') };
    }

    // ── 1층 금리 성적표 (12/10 사용자: 기준금리가 얼마, 몇 번 더 예고, 물가, 10년물, 달러, 엔, 하이일드, 실질정책금리가 얼마이고
    //    왜 중요하고 어느 위치여야 하나가 한눈에) 줄마다 지금, 1년 흐름, 기준선, 위치, 왜 중요한가 ──
    // 기준선 숫자는 2층 카드와 같다. tone: up 주식에 우호, dn 부담, mid 중간
    const spk = ps => ps.map(x => x[1]);
    const lastYear = (ps, d) => ps.filter(x => x[0] >= addDays(d, -365));
    const relNext = k => { const x = out.relOf?.[k]; return x?.next ? `다음 ${md(x.next)}` : ''; };
    const lv = x => (x >= 3 ? ['높음', 'dn'] : x >= 2.5 ? ['목표 위', 'mid'] : ['목표 근처', 'up']);
    const mser = x => (x?.series || []).slice(-13).map(y => y.v);
    const card = [];
    if (fed) {
      const L1 = fed.last, recent = L1 && L1.d >= addDays(today, -45);
      const nth = L1?.dir === 'up' ? fed.ups : fed.dns;
      const gapLR = fed.longRun == null ? null : fed.mid - fed.longRun;
      card.push({ key: 'fed', name: '기준금리', big: fed.range, asOf: fed.fromStatement ? `${md(fed.fromStatement.d)} 발표문` : md(fed.d),
        sub: L1 ? `${md(L1.d)} ${L1.dir === 'up' ? '인상' : '인하'}${recent && nth ? `, 올해 ${KN[nth] ? `${KN[nth] === '한' ? '첫' : KN[nth]} 번째` : `${nth}번째`}` : ''}` +
          (fed.fromStatement ? ' (FRED 반영 전이라 연준 발표문 값)' : '') : '',
        line: fed.longRun == null ? '' : `연준 장기 중립 ${f1(fed.longRun)}%`,
        pos: gapLR == null ? '' : gapLR >= 0.5 ? '중립 위, 긴축' : gapLR <= -0.5 ? '중립 아래, 완화' : '중립 근처',
        tone: recent ? (L1.dir === 'up' ? 'dn' : 'up') : 'mid',
        why: '모든 금리의 출발점. 올리면 대출, 채권 금리와 주식 할인율이 같이 오른다',
        spark: [spk(monthly(fed.hist).slice(-13))], ref: fed.longRun });
      if (fed.peak != null) card.push({ key: 'dots', name: '연준 예고', big: `${String(fed.peakYear).slice(2)}년 말 ${f1(fed.peak)}%`, asOf: fed.sepDate ? `${md(fed.sepDate)} 점도표` : '점도표',
        sub: (fed.k > 0 ? `${fed.steps} → ${fed.peakRange}` : fed.k < 0 ? `${fed.steps} → ${fed.peakRange}` : `동결, ${fed.peakRange}`) + (fed.cutFrom ? `, ${fed.cutFrom}년부터 인하` : ''),
        line: `지금 ${fed.range}에서 몇 번`, pos: fed.chip?.[0] || '', tone: fed.chip?.[1] || 'mid',
        why: 'FOMC 위원들이 적어 낸 연말 금리의 중간값. 연준이 스스로 밝힌 앞으로의 길',
        dots: fed.dots.filter(([y]) => y <= +today.slice(0, 4) + 2) });
    }
    if (mkt) card.push({ key: 'y2', name: '시장 (미 2년물)', short: '미 2년물', big: `${f2(mkt.y2)}%`, asOf: md(mkt.d),
      sub: `기준금리보다 ${sg(mkt.gap, 2)}%p` + (mkt.vsDots == null ? '' : `, 점도표보다 ${sg(mkt.vsDots, 2)}%p라 ${mkt.vsWord}`),
      line: '기준금리 중간 ±0.25%p 밖이면 인상, 인하 반영', pos: mkt.chip?.[0] || '', tone: mkt.chip?.[1] || 'mid',
      why: '시장이 보는 앞으로 2년 평균 기준금리. 연준 예고보다 높으면 시장이 더 긴축을 걱정한다',
      spark: [spk(mkt.hist)], ref: fed?.mid });
    // 10년물은 2년물 바로 아래(12/10 사용자: 둘을 붙여 비교)
    if (long) card.push({ key: 'y10', name: '미 10년물', big: `${f2(long.v)}%`, asOf: md(long.d),
      sub: `한 달 ${long.m1.abs == null ? '–' : sg(long.m1.abs, 2)}%p` + (long.since ? `, ${md(long.since)}부터 5% 위` : ''),
      line: '4.5% 아래 양호, 5% 위 부담', pos: long.zone, tone: long.chip[1],
      why: '주식 할인율과 대출 금리의 기준. 높을수록 먼 미래 이익을 사는 성장주가 먼저 눌린다',
      spark: [spk(lastYear(long.hist, long.d))], ref: 5 });
    // 장단기 금리차는 10년물 바로 아래(12/16 사용자: 투자의견 종합 1번 칸에 10Y−2Y, 10Y−3M이 없었다). 1년 흐름은 같은 날 값끼리 뺀다
    if (long && (long.s2 != null || long.s3 != null)) {
      const D = macro.dates, T10 = ser(macro, 'DGS10'), from = addDays(long.d, -365);
      const diff = k => { const S = ser(macro, k); return D.map((d, i) => (d >= from && T10[i] != null && S[i] != null ? T10[i] - S[i] : null)).filter(x => x != null); };
      const inv = (long.s2 ?? 0) < 0 || (long.s3 ?? 0) < 0;
      card.push({ key: 'curve', name: '장단기 금리차 10Y−2Y / 10Y−3M', big: `${sg(long.s2, 2)} / ${sg(long.s3, 2)}`, asOf: `%p, ${md(long.d)}`,
        short: '금리차 2Y/3M',
        sub: `10년−2년 ${long.s2lab || '–'}, 10년−3개월 ${long.s3lab || '–'}`,
        line: '0 아래 역전, 역전이 풀린 뒤 경기 침체가 온 적이 많다',
        pos: long.s2lab === long.s3lab ? long.s2lab : [long.s2lab, long.s3lab].filter(Boolean).join(', '),
        tone: inv ? 'dn' : long.s3lab === '역전 해소' || long.s2lab === '평탄' ? 'mid' : 'up',
        why: '장기금리에서 단기금리를 뺀 값. 역전은 시장이 앞으로 금리 인하와 경기 둔화를 본다는 뜻이다',
        spark: [diff('DGS2'), diff('DGS3MO')], ref: 0 });
    }
    const two = (name, a, b, key, why, line, posTone) => {
      if (!a && !b) return;
      const x = b || a;
      card.push({ key, name, big: `${f2(a?.yoy)} / ${f2(b?.yoy)}%`, asOf: `${mon(x.ym)}분`,
        sub: [a?.est || b?.est ? '1년 전 값 추정(2025년 10월 미발표)' : '', relNext(key === 'cpi' ? 'CPI' : 'PCE')].filter(Boolean).join(', '),
        line, pos: posTone[0], tone: posTone[1], why, spark: [mser(b), mser(a)], ref: 2 });
    };
    two('CPI / 근원 CPI', L.CPI, L.CORECPI, 'cpi', '시장이 먼저 반응하는 물가. 발표날 금리와 주가가 크게 움직인다', '목표 2%, 3% 위는 높음', L.CORECPI ? lv(L.CORECPI.yoy) : ['', 'mid']);
    two('PCE / 근원 PCE', L.PCE, C, 'pce', '연준이 금리를 정할 때 보는 물가. 근원이 내려와야 인상이 멈춘다', '연준 목표 근원 PCE 2%',
      infl?.chip ? [`${C ? lv(C.yoy)[0] + ', ' : ''}${infl.short}`, infl.chip[1]] : C ? lv(C.yoy) : ['', 'mid']);
    if (fed?.real != null) {
      const r = fed.real, fm = new Map(monthly(fed.hist).map(x => [x[0].slice(0, 7), x[1]]));
      const rs = (C.series || []).slice(-13).filter(x => fm.has(x.ym)).map(x => fm.get(x.ym) - x.v);
      card.push({ key: 'real', name: '실질정책금리', big: `${sg(r, 2)}%p`, asOf: `${mon(fed.realYm)} 근원 PCE`,
        sub: `기준금리 중간 ${f2(fed.mid)}% − 근원 PCE ${f2(C.yoy)}%`,
        line: '0 아래 완화, 1 위 확실한 긴축',
        pos: r < 0 ? '마이너스, 더 올릴 압력' : r < 1 ? '약한 긴축' : '확실한 긴축', tone: r < 0 ? 'dn' : r < 1 ? 'mid' : 'up',
        why: '물가를 뺀 진짜 금리. 플러스가 클수록 경기를 누르고 연준이 더 올릴 이유는 줄어든다',
        spark: [rs], ref: 0 });
    }
    if (dollar) card.push({ key: 'dxy', name: out.dollarName, big: f1(dollar.v), asOf: md(dollar.d),
      sub: `1년 ${f1(dollar.lo)}~${f1(dollar.hi)} 중 ${fx.pos ?? '–'}% 자리, 한 달 ${dollar.m1.pct == null ? '–' : sg(dollar.m1.pct)}%`,
      line: '1년 범위 80% 위 강세권, 20% 아래 약세권', pos: v.dollar?.[0] === '달러 보합' ? (fx.nodeText || '보합') : v.dollar?.[0] || fx.nodeText,
      tone: (fx.pos ?? 0) >= 80 ? 'dn' : v.dollar?.[1] || 'mid',
      why: '달러가 강하면 외국인이 신흥국 주식을 팔고 원화가 약해진다',
      spark: [spk(fx.hist)] });
    if (yen) card.push({ key: 'yen', name: '엔/달러', big: f2(yen.v), asOf: md(yen.d),
      sub: `한 달 ${yen.m1.pct == null ? '–' : sg(yen.m1.pct)}%`,
      line: '155 경계, 160 일본 개입선',
      pos: yen.v >= 160 ? '개입선 위' : yen.v >= 158 ? '개입선 바로 아래' : yen.v >= 155 ? '경계 구간' : '여유',
      tone: yen.v >= 158 ? 'dn' : yen.v >= 155 ? 'mid' : 'up',
      why: '일본이 개입하면 엔이 급히 강해지고, 싼 엔을 빌린 돈(엔캐리)이 빠지며 세계 증시가 흔들린다',
      spark: [spk(pairs(macro, 'JPY', addDays(yen.d, -365)))], ref: 160 });
    // 원/달러는 엔 바로 아래(12/23 사용자: 3번 탭 '원화는 우호적인가' 카드를 지우고 여기로). 자료는 kr-flow FX(한국은행 매매기준율, 3번 탭과 같은 값)
    if (krw) card.push({ key: 'krw', name: '원/달러', big: Math.round(krw.v).toLocaleString('en-US'), asOf: md(krw.d),
      sub: `1년 ${Math.round(krw.lo).toLocaleString('en-US')}~${Math.round(krw.hi).toLocaleString('en-US')} 중 ${krw.pos}% 자리, 한 달 ${krw.m1.pct == null ? '–' : sg(krw.m1.pct)}%`,
      line: '1년 범위 80% 위 원화 약세권, 20% 아래 강세권',
      pos: krw.pos >= 80 ? '원화 약세권' : krw.pos <= 20 ? '원화 강세권' : (krw.m1.pct ?? 0) >= 1 ? '원화 약해지는 중' : (krw.m1.pct ?? 0) <= -1 ? '원화 강해지는 중' : '중간',
      tone: krw.pos >= 80 || (krw.m1.pct ?? 0) >= 2 ? 'dn' : krw.pos <= 20 || (krw.m1.pct ?? 0) <= -2 ? 'up' : 'mid',
      why: '원/달러가 오르면(원화 약세) 외국인은 환차손을 걱정해 한국 주식을 덜 산다. 내리면 주가 수익에 환차익이 더해진다',
      spark: [krw.hist.map(x => x[1])] });
    if (credit) card.push({ key: 'hy', name: '하이일드 스프레드', short: '하이일드', big: `${f2(credit.v)}%p`, asOf: md(credit.d),
      sub: `3개월 ${credit.m3.abs == null ? '–' : sg(credit.m3.abs, 2)}%p, ${credit.dir === '↑' ? '벌어지는 중' : credit.dir === '↓' ? '좁혀지는 중' : '제자리'}`,
      line: '4.5%p 경계, 5.2%p 위험', pos: credit.chip[0], tone: credit.chip[1],
      why: '투기등급 회사가 국채보다 더 내는 이자. 벌어지면 돈줄이 막힌다는 경보로, 주가보다 먼저 움직인다',
      spark: [spk(credit.hist)], ref: 4.5 });
    // 한국은행은 맨 아래 한 줄(12/16 사용자: 2층 '한국은행은' 카드를 1층에 녹임). 회색 선은 소비자물가라 두 선 사이가 실질정책금리
    if (bok) card.push({ key: 'bok', name: '한국은행 기준금리', big: `${f2(bok.rate)}%`, asOf: `${mon(bok.rYm)}`,
      sub: bok.meaning, line: '회색 선은 소비자물가. 기준금리가 위면 실질 플러스',
      pos: `${bok.chip[0]}, 실질 ${sg(bok.real, 2)}%p`, tone: bok.chip[1],
      why: '한국 대출과 원화 금리의 기준. 미국과의 금리 차가 벌어지면 원화가 약해지기 쉽다',
      spark: bok.spark });

    // ── 1층 표의 나머지 칸(12/16 사용자: 2층 물가 표의 좋은 점을 1층에): 묶음, 1년 전, 발표 ──
    //  rel = 발표. 물가는 FRED 발표일(relOf), 금리 결정(FOMC, 점도표, 금통위)은 화면이 캘린더로 채우는 cal, 시장 금리는 매 영업일
    const at = (k, d) => atOrBefore(macro?.dates, ser(macro, k), d);
    const y1v = x => (x?.y1?.abs == null ? null : x.v - x.y1.abs);
    const pct = a => (a == null ? null : `${a.toFixed(2)}%`);
    const GRP = { fed: '미국 금리', dots: '미국 금리', y2: '미국 금리', y10: '미국 금리', curve: '미국 금리', cpi: '미국 물가', pce: '미국 물가', real: '미국 물가',
      dxy: '달러, 엔, 원, 신용', yen: '달러, 엔, 원, 신용', krw: '달러, 엔, 원, 신용', hy: '달러, 엔, 원, 신용', bok: '한국' };
    const DAY = { every: '매 영업일' };
    const relOfK = k => out.relOf?.[k] || null;
    // 물가 두 줄(헤드라인 / 근원)의 1년 전
    const y1Two = (a, b) => { const y = n => infl?.rows.find(r => r.name === n)?.y1 ?? null; return y(a) != null || y(b) != null ? `${f2(y(a))} / ${f2(y(b))}%` : null; };
    const extra = {
      fed: () => { const d1 = addDays(fed.d, -365), lo = at('FEDL', d1), hi = at('FEDU', d1); return { y1: lo != null && hi != null ? `${f2(lo)}~${f2(hi)}%` : null, rel: { cal: 'FOMC' } }; },
      dots: () => ({ y1: null, rel: { cal: 'SEP', last: fed.sepDate } }),
      y2: () => ({ y1: pct(y1v(out.path?.y2)), rel: DAY }),
      y10: () => ({ y1: pct(y1v(long)), rel: DAY }),
      curve: () => { const d = addDays(long.d, -365), t = at('DGS10', d), a = at('DGS2', d), b = at('DGS3MO', d);
        return { y1: t == null ? null : `${sg(a == null ? null : t - a, 2)} / ${sg(b == null ? null : t - b, 2)}`, rel: DAY }; },
      cpi: () => ({ y1: y1Two('CPI', '근원 CPI'), rel: relOfK('CPI') }),
      pce: () => ({ y1: y1Two('PCE', '근원 PCE'), rel: relOfK('PCE') }),
      real: () => { const rs = card.find(r => r.key === 'real').spark[0]; return { y1: rs.length >= 13 ? `${sg(rs[0], 2)}%p` : null, rel: relOfK('PCE') }; },
      dxy: () => ({ y1: y1v(dollar) == null ? null : f1(y1v(dollar)), rel: DAY }),
      yen: () => ({ y1: y1v(yen) == null ? null : f2(y1v(yen)), rel: DAY }),
      krw: () => ({ y1: y1v(krw) == null ? null : Math.round(y1v(krw)).toLocaleString('en-US'), rel: DAY }),
      hy: () => ({ y1: y1v(credit) == null ? null : `${f2(y1v(credit))}%p`, rel: DAY }),
      bok: () => ({ y1: bok.y1 == null ? null : `${f2(bok.y1)}%`, rel: { cal: 'BOK' } }),
    };
    card.forEach(r => Object.assign(r, { grp: GRP[r.key] }, extra[r.key]?.() || {}));

    // ── 자동 판정 한 줄과 칩 (투자의견 grades["1"]이 있으면 그쪽이 화면에 나옴) ──
    let verdict = null;
    if (fed || C) {
      const hot = ['hot', 'sticky'].includes(v.infl?.[3]), cool = ['cool', 'near'].includes(v.infl?.[3]);
      const tight = (fed?.k ?? 0) > 0 || (mkt?.gap ?? 0) >= 0.25;
      const easing = (fed?.k ?? 0) < 0 || (mkt?.gap ?? 0) <= -0.25;
      // 칩(내가 정함): 하이일드 5.2 위면 신용 위험. 연준이나 시장이 더 올릴 쪽이고 (10년 4.5 위나 물가 재가속, 고착)이면 긴축 부담.
      // 인하 쪽이고 물가가 식고 10년이 4.5 아래면 금리 우호. 나머지 엇갈림
      const [cv, ct] = credit?.v >= 5.2 ? ['신용 위험', 'dn'] : tight && ((long?.v ?? 0) >= 4.5 || hot) ? ['긴축 부담', 'dn']
        : easing && cool && long && long.v < 4.5 ? ['금리 우호', 'up'] : ['엇갈림', 'mid'];
      const L1 = fed?.last, recent = L1 && L1.d >= addDays(today, -45);
      const parts = [
        fed && `연준 ${fed.range}${recent ? `(${md(L1.d)} ${L1.dir === 'up' ? '인상' : '인하'})` : ''}` +
          (fed.peak != null ? `, ${String(fed.peakYear).slice(2)}년 말 ${f1(fed.peak)}%까지 ${fed.k ? fed.steps : '동결'} 예고` : ''),
        mkt && `시장(2년물 ${f2(mkt.y2)}%)은 ${mkt.vsWord || mkt.chip?.[0] || ''}`,
        C && `근원 PCE ${f2(C.yoy)}%${infl?.short ? `, ${infl.short}` : ''}`,
        long && `미 10년 ${f2(long.v)}%${long.v >= 5 ? ', 성장주 부담' : long.v >= 4.5 ? ', 주의 구간' : ''}`,
      ].filter(Boolean);
      verdict = { v: cv, tone: ct, why: parts.join('. ') };
    }
    // chain은 투자의견 탭 숫자 칸(OpCore.figPrice)이 읽는 모양: 이름, 큰 값, 위치 한마디, 색, 1년 흐름(미니 차트, 12/16)
    //  연준 예고는 지금 범위 중간에서 점도표 연말 값들로 가는 선. 칸이 좁아 short가 있으면 그 이름(금리차)
    const chain = card.map(r => ({ key: r.key, name: r.short || r.name.replace(/ \/ 근원 .*/, ' / 근원').replace(/ (DXY|\(연준 광의\))$/, ''), big: r.big, sub: r.pos, tone: r.tone, asOf: r.asOf || '',
      spark: r.dots ? [[fed.mid, ...r.dots.map(x => x[1])]] : r.spark || [], ref: r.ref ?? null }));
    Object.assign(out, { fed, mkt, gap, long, fx, credit, bok, infl, card, chain, verdict });
  }

  // ── 화면 하나에 필요한 것 전부 ──
  // flow = kr-flow 결과(원/달러 FX만 쓴다, 없어도 됨)
  function build(price, macro0, todayKey, kr, flow) {
    const today = todayKey || new Date().toISOString().slice(0, 10);
    const macro = withFomc(macro0);
    const L = {};
    for (const k of ['CPI', 'CORECPI', 'PCE', 'COREPCE']) L[k] = inflLine(price, k);
    const W = inflLine(price, 'AHE');
    const michVals = price?.series?.MICH, michL = michVals && lastOf(price.dates, michVals);
    const mich = michL ? { ym: michL.d.slice(0, 7), v: michL.v, prev: atOrBefore(price.dates, michVals, addMonths(michL.d.slice(0, 7), -1) + '-01') } : null;
    const D = k => daily(macro, k);
    const b5 = D('B5Y5Y'), bei = D('BEI10'), oil = D('WTI'), dollar = D('DOLLAR'), yen = D('JPY'), y2 = D('DGS2'), y10 = D('DGS10');
    const fu = D('FEDU'), fl = D('FEDL');
    const path = y2 && fu && fl ? { y2, y10, fedU: fu.v, fedL: fl.v, gap: y2.v - (fu.v + fl.v) / 2 } : null;
    const rel = releases(price?.releases, today), relOf = releaseTable(price?.releases, price?.releasesLast, today);
    const next = k => rel.find(r => r.key === k) || null;
    const C = L.COREPCE;

    const v = {
      infl: verdictInfl(C), exp: verdictExp(b5, mich), wage: verdictWage(W), oil: verdictOil(oil),
      path: verdictPath(path), dollar: verdictDollar(dollar), yen: verdictYen(yen),
    };
    // 달러는 DXY(ICE 달러인덱스, 12/10 사용자). 서버가 못 받으면 연준 광의 지수로 대신한다
    const dxy = macro?.src?.DOLLAR === 'DXY', dollarName = dxy ? '달러인덱스 DXY' : '달러 (연준 광의)';
    let krw = flow?.series?.FX ? daily(flow, 'FX') : null;
    if (krw) krw = { ...krw, pos: krw.hi > krw.lo ? Math.round((krw.v - krw.lo) / (krw.hi - krw.lo) * 100) : 50, hist: pairs(flow, 'FX', addDays(krw.d, -365)) };
    const out = { L, W, mich, b5, bei, oil, dollar, yen, krw, path, rel, relOf, v, dxy, dollarName, yenDaily: macro?.src?.JPY === 'yahoo', charts: {}, text: {} };

    // 차트: 물가 5년, 임금 5년(월별), 기대인플레와 금리 경로 2년, 유가와 달러, 엔 1년(일별)
    const lastYm = C?.ym || L.CPI?.ym;
    if (lastYm) {
      const from = addMonths(lastYm, -59) + '-01';
      const yo = k => { const mp = new Map((L[k]?.series || []).map(x => [x.ym, x.v])); return d => mp.get(d.slice(0, 7)) ?? null; };
      const c = cut(price, ['CPI', 'CORECPI', 'PCE', 'COREPCE'], from, { CPI: yo('CPI'), CORECPI: yo('CORECPI'), PCE: yo('PCE'), COREPCE: yo('COREPCE') });
      out.charts.infl = c;
      if (W) {
        const wm = new Map(W.series.map(x => [x.ym, x.v]));
        out.charts.wage = cut(price, ['AHE', 'CPI'], from, { AHE: d => wm.get(d.slice(0, 7)) ?? null, CPI: yo('CPI') });
      }
    }
    const lastDay = (macro?.dates || []).slice(-1)[0];
    if (lastDay) {
      const y2ago = addDays(lastDay, -730), y1ago = addDays(lastDay, -365);
      const michByMonth = new Map([...monthMap(price?.dates, michVals || [])]);
      const firstOfMonth = new Set();
      out.charts.exp = cut(macro, ['B5Y5Y', 'BEI10', 'MICH'], y2ago, {
        // 미시간대는 월별이라 그달 첫 자료 날에만 찍고 선은 이어 그린다
        MICH: d => { const ym = d.slice(0, 7); if (firstOfMonth.has(ym) || !michByMonth.has(ym)) return null; firstOfMonth.add(ym); return michByMonth.get(ym); },
      });
      out.charts.path = cut(macro, ['DGS2', 'DGS10', 'FEDM'], y2ago, {
        FEDM: (d, i) => (macro.series.FEDU?.[i] != null && macro.series.FEDL?.[i] != null ? (macro.series.FEDU[i] + macro.series.FEDL[i]) / 2 : null),
      });
      out.charts.oil = cut(macro, ['WTI'], y1ago);
      out.charts.dollar = cut(macro, ['DOLLAR'], y1ago);
      out.charts.yen = cut(macro, ['JPY'], y1ago);
    }

    // ── 해석 한 줄씩 ──
    const T = out.text;
    if (C) {
      const d3 = C.prev3 == null ? null : C.yoy - C.prev3;
      T.infl = `근원 PCE ${f2(C.yoy)}%로 3개월 전 ${f2(C.prev3)}%보다 ${d3 == null ? '–' : (d3 >= 0 ? `${f2(d3)}%p 올랐어요` : `${f2(-d3)}%p 내렸어요`)}. ` +
        (C.ann3 != null ? `최근 3개월만 연율로 보면 ${f1(C.ann3)}%라 ${C.ann3 > C.yoy + 0.1 ? '속도가 다시 붙는 중' : C.ann3 < C.yoy - 0.1 ? '속도는 줄고 있어요' : '속도는 비슷해요'}` : '') +
        (C.ann3 != null && C.ann3 > C.yoy + 0.1 ? '이에요. ' : '. ') +
        `연준 목표 2%와는 ${f2(C.yoy - 2)}%p 차이예요.` + (L.CPI?.est ? ' CPI 전년비는 2025년 10월 자료가 없어 9월과 11월 사이 값으로 계산한 추정이에요.' : '');
    }
    if (b5 || mich) {
      T.exp = (b5 ? `채권시장이 보는 5년 뒤 5년 물가는 ${f2(b5.v)}%로 ${b5.v >= 2.6 ? '연준이 불편해할 수준이에요' : b5.v >= 2.3 ? '평소 범위 위쪽이에요' : '평소 범위 안이에요'}. ` : '') +
        (mich ? `소비자가 보는 1년 뒤 물가는 ${f1(mich.v)}%로 ${mich.v >= 4 ? '높아요. 체감 물가 불만이 커서 소비 심리에 부담이에요' : mich.v >= 3.2 ? '평소(2~3%)보다 조금 높아요' : '평소 수준이에요'}.` : '');
    }
    if (W) {
      const real = L.CPI ? W.yoy - L.CPI.yoy : null;
      T.wage = `시간당 임금은 1년 전보다 ${f1(W.yoy)}% 올랐어요` + (real != null ? `. CPI(${f1(L.CPI.yoy)}%)를 빼면 실질 임금은 ${sg(real)}%p라 ${real > 0 ? '가계 구매력은 늘고 있어요' : '가계 구매력이 줄고 있어요'}` : '') +
        `. ${W.yoy >= 4 ? '서비스 물가를 밀어 올릴 수 있는 속도예요.' : W.ann3 != null && W.ann3 >= W.yoy + 0.5 ? `다만 최근 3개월 연율이 ${f1(W.ann3)}%로 다시 빨라지고 있어요.` : W.yoy <= 3.5 ? '물가를 다시 끌어올릴 만한 속도는 아니에요.' : '물가 압력은 중간 정도예요.'}`;
    }
    if (oil) {
      const dir = oilDir(oil);
      T.oil = `WTI는 배럴당 $${f2(oil.v)}, 한 달 ${oil.m1.pct == null ? '–' : sg(oil.m1.pct)}%, 3개월 ${oil.m3.pct == null ? '–' : sg(oil.m3.pct)}%예요. ` +
        `유가는 한두 달 안에 CPI 에너지 항목에 들어가요. ${dir > 0 ? '다음 CPI 숫자를 올릴 쪽이에요.' : dir < 0 ? '다음 CPI 숫자를 낮출 쪽이에요.' : '다음 CPI에 주는 영향은 크지 않아요.'}` +
        (oil.y1.pct != null && Math.abs(oil.y1.pct) >= 15 ? ` 다만 1년 전보다 ${sg(oil.y1.pct, 0)}% ${oil.y1.pct > 0 ? '높아 CPI 전년비를 계속 밀어 올려요' : '낮아 CPI 전년비를 눌러 줘요'}.` : '');
    }
    if (path) {
      T.path = `2년물은 앞으로 2년 기준금리 평균 기대에 가까워요. 지금 ${f2(path.y2.v)}%로 기준금리 범위 중간보다 ${sg(path.gap, 2)}%p라 ` +
        `${path.gap >= 0.25 ? '시장은 인하보다 인상 쪽을 보고 있어요' : path.gap <= -0.25 ? '시장은 인하를 기대하고 있어요' : '시장은 당분간 동결을 보고 있어요'}. ` +
        (path.y2.m1.abs != null ? `한 달 새 2년물 ${sg(path.y2.m1.abs, 2)}%p${path.y10 ? `, 10년물 ${path.y10.m1.abs == null ? '–' : sg(path.y10.m1.abs, 2)}%p` : ''}.` : '');
    }
    if (dollar) {
      T.dollar = `${dxy ? '달러인덱스(DXY)' : '연준 광의 달러 인덱스'}는 한 달 ${dollar.m1.pct == null ? '–' : sg(dollar.m1.pct)}%, 1년 범위 ${f1(dollar.lo)}~${f1(dollar.hi)} 중 ${dollar.hi > dollar.lo ? Math.round(((dollar.v - dollar.lo) / (dollar.hi - dollar.lo)) * 100) : 50}% 자리예요. ` +
        `달러가 강해지면 신흥국에서 돈이 빠지기 쉬워 코스피에 부담, 약해지면 우호예요.`;
    }
    if (yen) {
      T.yen = `1달러에 ${f2(yen.v)}엔, 한 달 ${yen.m1.pct == null ? '–' : sg(yen.m1.pct)}%예요. ` +
        `${yen.v >= 155 ? '160엔 가까이 가면 일본 정부 개입 가능성이 커져요. ' : ''}엔이 갑자기 강해지면 싼 엔을 빌려 투자하던 돈(엔 캐리)이 빠지며 세계 증시가 흔들릴 수 있어요.`;
    }

    top(out, price, macro, kr, today);
    return out;
  }

  function vixZone(v) {
    return v >= 30 ? { word: '공포', tone: 'dn', note: '이미 겁을 먹은 자리다. 급하게 팔기엔 늦었을 수 있으니 하이일드도 벌어지는지 함께 본다' }
      : v >= 20 ? { word: '흔들림', tone: 'mid', note: '크게 흔들릴 위험이 커진 구간. 새로 살 때 나눠서 산다' }
      : { word: '평소', tone: 'up', note: '평소 수준. 사도 좋다는 뜻은 아니다' };
  }

  const api = { vixZone, addMonths, yoySeries, annualized, inflLine, daily, releases, releaseTable, build, withFomc,
    verdictInfl, verdictExp, verdictWage, verdictOil, verdictPath, verdictDollar, verdictYen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PriceCore = api;
})(this);
