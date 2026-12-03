// 1번 물가와 금리 쪽 계산 (index.html renderPrice가 쓴다, 테스트 tests/price-core.test.mjs)
// 자료는 Supabase 함수 fred-rates가 FRED에서 받아 준다.
//  - price: 월별 지수 수준 CPI, CORECPI, PCE, COREPCE, AHE(시간당 임금), MICH(미시간대 1년 기대인플레 %)와 다음 발표일 releases
//  - macro: 일별 DGS2, DGS10, FEDU, FEDL(기준금리 범위), B5Y5Y, BEI10(기대인플레), WTI, DOLLAR(연준 광의 달러 인덱스), JPY(엔/달러)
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
  function releases(rel, todayKey) {
    return Object.entries(REL_NAMES)
      .filter(([k]) => rel?.[k] && rel[k] >= todayKey)
      .map(([k, name]) => ({ key: k, d: rel[k], name, of: k === 'MICH' ? null : mon(addMonths(rel[k].slice(0, 7), -1)) }))
      .sort((a, b) => (a.d < b.d ? -1 : 1));
  }

  // ── 화면 하나에 필요한 것 전부 ──
  function build(price, macro, todayKey) {
    const today = todayKey || new Date().toISOString().slice(0, 10);
    const L = {};
    for (const k of ['CPI', 'CORECPI', 'PCE', 'COREPCE']) L[k] = inflLine(price, k);
    const W = inflLine(price, 'AHE');
    const michVals = price?.series?.MICH, michL = michVals && lastOf(price.dates, michVals);
    const mich = michL ? { ym: michL.d.slice(0, 7), v: michL.v, prev: atOrBefore(price.dates, michVals, addMonths(michL.d.slice(0, 7), -1) + '-01') } : null;
    const D = k => daily(macro, k);
    const b5 = D('B5Y5Y'), bei = D('BEI10'), oil = D('WTI'), dollar = D('DOLLAR'), yen = D('JPY'), y2 = D('DGS2'), y10 = D('DGS10');
    const fu = D('FEDU'), fl = D('FEDL');
    const path = y2 && fu && fl ? { y2, y10, fedU: fu.v, fedL: fl.v, gap: y2.v - (fu.v + fl.v) / 2 } : null;
    const rel = releases(price?.releases, today);
    const next = k => rel.find(r => r.key === k) || null;
    const C = L.COREPCE;

    const v = {
      infl: verdictInfl(C), exp: verdictExp(b5, mich), wage: verdictWage(W), oil: verdictOil(oil),
      path: verdictPath(path), dollar: verdictDollar(dollar), yen: verdictYen(yen),
    };
    const out = { L, W, mich, b5, bei, oil, dollar, yen, path, rel, v, charts: {}, text: {} };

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
      T.dollar = `연준 달러 인덱스는 한 달 ${dollar.m1.pct == null ? '–' : sg(dollar.m1.pct)}%, 1년 범위 ${f1(dollar.lo)}~${f1(dollar.hi)} 중 ${dollar.hi > dollar.lo ? Math.round(((dollar.v - dollar.lo) / (dollar.hi - dollar.lo)) * 100) : 50}% 자리예요. ` +
        `달러가 강해지면 신흥국에서 돈이 빠지기 쉬워 코스피에 부담, 약해지면 우호예요.`;
    }
    if (yen) {
      T.yen = `1달러에 ${f2(yen.v)}엔, 한 달 ${yen.m1.pct == null ? '–' : sg(yen.m1.pct)}%예요. ` +
        `${yen.v >= 155 ? '160엔 가까이 가면 일본 정부 개입 가능성이 커져요. ' : ''}엔이 갑자기 강해지면 싼 엔을 빌려 투자하던 돈(엔 캐리)이 빠지며 세계 증시가 흔들릴 수 있어요.`;
    }

    // ── 물가 핵심 진단 ──
    const st = v.infl?.[3];
    const n = next('CPI');
    if (v.infl) {
      const d3 = C.prev3 == null ? 0 : C.yoy - C.prev3;
      const head = {
        hot: `근원 PCE가 ${f2(C.yoy)}%로 3개월 전보다 ${f2(Math.abs(d3))}%p ${d3 >= 0 ? '올랐어요' : '내렸지만 최근 속도는 다시 빨라졌어요'}. 연준 목표 2%에서 멀어지는 중이에요.`,
        sticky: `근원 PCE가 ${f2(C.yoy)}%에서 잘 안 내려와요. 연준 목표 2%까지 아직 ${f2(C.yoy - 2)}%p 남았어요.`,
        cool: `근원 PCE가 ${f2(C.yoy)}%로 3개월 전보다 ${f2(-d3)}%p 내려왔어요. 물가는 식는 쪽이에요.`,
        near: `근원 PCE ${f2(C.yoy)}%, 연준 목표 2%에 가까워요.`,
      }[st];
      const hike = v.path?.[0] === '인상 반영', cutP = v.path?.[0] === '인하 반영';
      const nx = n ? ` 다음 CPI는 ${md(n.d)}(${n.of}분)이에요.` : '';
      const action = st === 'hot' || st === 'sticky'
        ? `${hike ? '시장도 인상 쪽을 보고 있어 금리 인하 기대는 접어 두는 게 맞아요' : '금리 인하가 늦어질 수 있어요'}. 금리에 민감한 고PER 성장주는 비중을 조심하고, 근원 물가 전월비가 0.2% 안팎으로 내려오는지 확인하세요.${nx}`
        : `${cutP ? '시장도 인하를 반영하고 있어' : '물가가'} 금리 인하를 막는 힘은 약해지는 중이에요. 다음 발표에서 근원 둔화가 이어지면 금리 민감주에 우호적이에요.${nx}`;
      const notes = [];
      if (W) notes.push({ tone: v.wage?.[1] || 'mid', text: `시간당 임금 전년비 ${f1(W.yoy)}%${W.ann3 != null ? `, 3개월 연율 ${f1(W.ann3)}%` : ''}. ${v.wage?.[0] === '임금 압력' ? '서비스 물가를 밀어 올리는 속도예요' : v.wage?.[0] === '임금 다시 오름' ? '최근 석 달 속도가 다시 붙어 지켜볼 대목이에요' : v.wage?.[0] === '임금 안정' ? '임금발 물가 압력은 약해요' : '임금 압력은 중간이에요'}.` });
      if (b5) notes.push({ tone: v.exp?.[1] || 'mid', text: `5Y5Y 기대인플레 ${f2(b5.v)}%${mich ? `, 미시간대 1년 ${f1(mich.v)}%` : ''}. ${b5.v >= 2.6 ? '시장의 장기 물가 기대까지 흔들려요' : mich && mich.v >= 4 ? '시장은 차분하지만 소비자 체감 물가는 높아요' : '장기 물가 기대는 묶여 있어요'}.` });
      if (oil) { const dir = oilDir(oil); notes.push({ tone: dir > 0 ? 'dn' : dir < 0 ? 'up' : 'mid', text: `WTI 한 달 ${oil.m1.pct == null ? '–' : sg(oil.m1.pct)}%, 3개월 ${oil.m3.pct == null ? '–' : sg(oil.m3.pct)}%. ${dir > 0 ? '다음 CPI 에너지 항목을 올려요' : dir < 0 ? '다음 CPI 에너지 항목을 낮춰요' : '에너지 물가 영향은 작아요'}.` }); }
      out.summary = { label: v.infl[0], tone: v.infl[1], why: v.infl[2], head, action, notes };
    }
    return out;
  }

  const api = { addMonths, yoySeries, annualized, inflLine, daily, releases, build,
    verdictInfl, verdictExp, verdictWage, verdictOil, verdictPath, verdictDollar, verdictYen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PriceCore = api;
})(this);
