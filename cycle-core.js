// 2 경기와 밸류 탭 계산 (index.html renderCycle과 DASH_SNAPSHOT.cycle이 같이 쓴다)
// 질문 셋으로 나눈다.
//  ① 확장인가 침체인가: 미국 침체 신호 6개. 문남중(대신증권)의 침체 점검 방식(한국 줄은 사용자 12/5 뺌, 한국은 김영익 방향 차트로 본다).
//  ② 빨라지나 느려지나: 한국 선행지수 순환변동치, 일평균 수출, 미국 선행지수(OECD), 뉴스심리. 김영익: 선행지수가 오르면 늘리고 꺾이면 줄인다.
//  ③ 코스피는 비싼가: 잣대 다섯 개의 기준대로면 코스피가 몇인가. 몸집(GDP, M2, PBR)과 버는 돈(수출, PER).
// 숫자로 정해지는 "뜻" 문장은 여기서 규칙으로 쓴다. 판정 한 줄과 "그래서"는 주간의견(body.grades["2"])이 쓴다.
// 입력은 Supabase 함수 응답 그대로({ dates, series }). 빠진 입력이 있으면 그 칸만 null로 둔다.
(function (root) {
  const DAY = 86400000;
  const r1 = v => (v == null ? null : Math.round(v * 10) / 10);
  const r2 = v => (v == null ? null : Math.round(v * 100) / 100);
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
  const mon = d => +d.slice(5, 7);
  const sgn = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  const comma = v => Math.round(v).toLocaleString('en-US');
  const KO_N = ['', '한', '두', '석', '넉', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  const nth = n => (n <= 10 ? KO_N[n] : String(n)) + ' 달째';

  // { dates, series } 표에서 값이 있는 [날짜, 값] 목록
  function pts(tbl, id) {
    const a = tbl?.series?.[id];
    if (!a) return [];
    const out = [];
    tbl.dates.forEach((d, i) => { if (a[i] != null) out.push([d, a[i]]); });
    return out;
  }
  // d 이전(포함) 가장 최근 값
  function at(p, d) { for (let i = p.length - 1; i >= 0; i--) if (p[i][0] <= d) return p[i]; return null; }

  // 상태: ok 양호, warn 주의, alarm 경보
  const STATE = { ok: ['양호', 'up'], warn: ['주의', 'mid'], alarm: ['경보', 'dn'] };

  // ── ① 미국 침체 신호 6개 (문남중) ──
  // us = fred-rates cycle { SAHM, PAYEMS, ICSA, USGDP, T10Y3M }, hy = fred-rates risk { HY },
  // 화면의 '지금'과 미니 차트(series, 최근 2년)는 나온 그대로의 값이다(사용자 12/5: 평균보다 흐름이 직관적).
  // 판정(state)은 한 달, 한 주 소음에 흔들리지 않게 고용은 3개월 평균, 실업수당은 4주 평균, 수출은 3개월 평균으로 매긴다.
  // line = 미니 차트에 긋는 경보선 값
  function checks({ us, hy }) {
    const rows = [];
    const add = (o) => rows.push({ ...o, label: o.state ? STATE[o.state][0] : '자료 없음', tone: o.state ? STATE[o.state][1] : 'ph' });
    const miss = (key, country, name, alarm) => add({ key, country, name, alarm, now: null, sub: '자료 없음', state: null, series: [] });
    const last2y = (p, days = 730) => (p.length ? p.filter(x => x[0] >= addDays(p.at(-1)[0], -days)) : p);
    const weekly = p => p.filter((_, i) => (p.length - 1 - i) % 5 === 0); // 일별 → 5거래일마다

    // 미국 1. 삼의 법칙: 실업률 3개월 평균이 지난 1년 최저보다 0.5%p 이상 오르면 침체 시작
    const sahm = pts(us, 'SAHM');
    if (sahm.length) {
      const [d, v] = sahm.at(-1), y = at(sahm, addDays(d, -365));
      add({ key: 'SAHM', country: 'us', name: '삼의 법칙 (실업률 급등)', alarm: '0.50 이상', value: v, asOf: d, now: v.toFixed(2),
        sub: `${mon(d)}월` + (y ? `, 1년 전 ${y[1].toFixed(2)}` : ''), state: v >= 0.5 ? 'alarm' : v >= 0.3 ? 'warn' : 'ok',
        series: last2y(sahm), line: 0.5, kind: 'line' });
    } else miss('SAHM', 'us', '삼의 법칙 (실업률 급등)', '0.50 이상');

    // 2. 고용 증가(천 명, 월별). 판정은 3개월 평균: 마이너스면 경보, 5만 명 아래면 주의
    const pay = pts(us, 'PAYEMS');
    if (pay.length >= 4) {
      const chg = pay.slice(1).map((x, i) => [x[0], x[1] - pay[i][1]]);
      const v3 = mean(chg.slice(-3).map(x => x[1])), [d, v] = chg.at(-1);
      add({ key: 'JOBS', country: 'us', name: '고용 증가 (월별)', alarm: '마이너스', value: v, avg3: r1(v3), asOf: d, now: `${sgn(v / 10)}만`,
        sub: `${mon(d)}월. 판정은 3개월 평균 ${sgn(v3 / 10)}만`, state: v3 < 0 ? 'alarm' : v3 < 50 ? 'warn' : 'ok',
        series: last2y(chg), line: 0, kind: 'bar' });
    } else miss('JOBS', 'us', '고용 증가 (월별)', '마이너스');

    // 3. 미국 성장률(전기비 연율, 분기)
    const g = pts(us, 'USGDP');
    if (g.length) {
      const [d, v] = g.at(-1);
      add({ key: 'USGDP', country: 'us', name: '성장률 (연율)', alarm: '마이너스', value: v, asOf: d, now: `${sgn(v)}%`,
        sub: `${d.slice(2, 4)}년 ${Math.ceil(mon(d) / 3)}분기`, state: v < 0 ? 'alarm' : v < 1 ? 'warn' : 'ok',
        series: g.slice(-12), line: 0, kind: 'bar' });
    } else miss('USGDP', 'us', '성장률 (연율)', '마이너스');

    // 4. 실업수당 청구(주별). 판정은 4주 평균이 지난 1년 저점보다 20% 이상 늘면 경보, 10% 이상 주의
    const ic = pts(us, 'ICSA');
    if (ic.length >= 56) {
      const a4 = ic.slice(3).map((x, i) => [x[0], mean(ic.slice(i, i + 4).map(y => y[1]))]);
      const v4 = a4.at(-1)[1], lo = Math.min(...a4.slice(-52).map(x => x[1])), up = (v4 / lo - 1) * 100, [d, v] = ic.at(-1);
      add({ key: 'CLAIMS', country: 'us', name: '실업수당 청구 (주별)', alarm: '1년 저점 +20%', value: v, avg4: Math.round(v4), asOf: d, now: `${(v / 1e4).toFixed(1)}만`,
        sub: `${mon(d)}/${+d.slice(8)} 주. 판정은 4주 평균 ${(v4 / 1e4).toFixed(1)}만, ` + (up < 0.5 ? '1년 중 가장 낮음' : `1년 저점보다 +${up.toFixed(0)}%`),
        state: up >= 20 ? 'alarm' : up >= 10 ? 'warn' : 'ok', series: last2y(ic), line: lo * 1.2, kind: 'line' });
    } else miss('CLAIMS', 'us', '실업수당 청구 (주별)', '1년 저점 +20%');

    // 5. 장단기 금리차 10년−3개월: 역전이 풀린 뒤 6개월 안이 경보(침체는 보통 역전 해소 무렵 온다), 역전 중이거나 해소 2년 안은 주의
    const sp = pts(us, 'T10Y3M');
    if (sp.length) {
      const [d, v] = sp.at(-1), lastNeg = [...sp].reverse().find(x => x[1] < 0)?.[0] || null;
      const since = lastNeg ? (Date.parse(d) - Date.parse(lastNeg)) / DAY : Infinity;
      const state = v < 0 ? 'warn' : since <= 183 ? 'alarm' : since <= 730 ? 'warn' : 'ok';
      const sub = v < 0 ? '역전 중' : lastNeg ? `${lastNeg.slice(2, 4)}년 ${mon(lastNeg)}월 역전이 마지막, ${since <= 183 ? '최근 풀림' : '역전 해소 상태'}` : '역전 없음';
      add({ key: 'SPREAD', country: 'us', name: '장단기 금리차 10년−3개월', alarm: '역전 뒤 6개월 안', value: v, asOf: d, now: `${sgn(v, 2)}%p`, sub, lastInverted: lastNeg, state,
        series: weekly(last2y(sp)), line: 0, kind: 'line' });
    } else miss('SPREAD', 'us', '장단기 금리차 10년−3개월', '역전 뒤 6개월 안');

    // 6. 하이일드 스프레드: 5%p 이상 경보, 4%p 이상이거나 3개월 새 +0.5%p 넘게 벌어지면 주의
    const h = pts(hy, 'HY');
    if (h.length) {
      const [d, v] = h.at(-1), b = at(h, addDays(d, -91)), c3 = b ? v - b[1] : null;
      add({ key: 'HY', country: 'us', name: '하이일드 스프레드', alarm: '5%p 이상', value: v, chg3m: r2(c3), asOf: d, now: `${v.toFixed(2)}%p`,
        sub: c3 == null ? '' : `3개월 ${sgn(c3, 2)}` + (c3 >= 0.5 ? ', 방향 나쁨' : ''), state: v >= 5 ? 'alarm' : v >= 4 || (c3 ?? 0) >= 0.5 ? 'warn' : 'ok',
        series: weekly(last2y(h)), line: 5, kind: 'line' });
    } else miss('HY', 'us', '하이일드 스프레드', '5%p 이상');

    return rows;
  }

  // 일평균 수출의 전년비: 한 달, 3개월 평균, 달마다 전년비 목록
  function exportGrowth(exp) {
    if (!exp?.dates?.length) return null;
    const m = new Map(exp.dates.map((d, i) => [d.slice(0, 7), exp.values[i]]));
    const d = exp.dates.at(-1), ym = d.slice(0, 7);
    const back = (k, n) => { const t = new Date(Date.parse(k + '-01')); t.setUTCMonth(t.getUTCMonth() - n); return t.toISOString().slice(0, 7); };
    const avg3 = k => { const a = [0, 1, 2].map(i => m.get(back(k, i))); return a.every(x => x != null) ? mean(a) : null; };
    const now3 = avg3(ym), ago3 = avg3(back(ym, 12)), ago1 = m.get(back(ym, 12));
    if (now3 == null || ago3 == null || ago1 == null) return null;
    const yoy = exp.dates.map((x, i) => { const p = m.get(back(x.slice(0, 7), 12)); return p ? [x, (exp.values[i] / p - 1) * 100] : null; }).filter(Boolean);
    return { d, v: m.get(ym), v3: now3, g1: (m.get(ym) / ago1 - 1) * 100, g3: (now3 / ago3 - 1) * 100, yoy };
  }

  // ── ② 방향 넷 ──
  // krm = kr-rates monthly { CYCLE }, uslead = fred-rates lead { CLI }, exp = 일평균 수출, news = { NSI, NSI_MA }(91일 이동평균)
  function direction({ krm, uslead, exp, news }) {
    const out = {};
    const cy = pts(krm, 'CYCLE');
    if (cy.length >= 24) {
      const last = cy.at(-1), d3 = last[1] - cy.at(-4)[1];
      // 꼭대기는 최근 2년에서 처음 닿은 가장 높은 달. 그 뒤 몇 달째 그 아래인가
      const w = cy.slice(-24), pk = w.reduce((a, b) => (b[1] > a[1] ? b : a));
      const down = last[1] < pk[1] ? w.length - 1 - w.indexOf(pk) : 0;
      let upN = 0; for (let i = cy.length - 1; i > 0 && cy[i][1] > cy[i - 1][1]; i--) upN++;
      const quad = last[1] >= 100 ? (d3 >= 0 ? '확장' : '둔화') : (d3 >= 0 ? '회복' : '수축');
      const [chip, tone] = d3 >= 0.2 ? ['오름', 'up'] : d3 <= -0.2 ? ['꺾임', 'dn'] : ['평탄', 'mid'];
      const text = down ? `${mon(pk[0])}월 꼭대기 ${pk[1].toFixed(1)} 뒤 ${nth(down)} 아래`
        : upN ? `${nth(upN)} 오름` : '지난달과 같음';
      out.krLead = { name: '한국 선행지수 순환변동치', asOf: last[0], value: last[1], chg3m: r1(d3), peak: { month: pk[0].slice(0, 7), value: pk[1] },
        monthsBelowPeak: down, risingMonths: upN, quadrant: quad, chip, tone, text,
        series: cy.filter(x => x[0] >= '2023-01-01') };
    }
    const ex = exportGrowth(exp);
    if (ex) {
      const [chip, tone] = ex.g3 >= 20 ? ['강함', 'up'] : ex.g3 >= 0 ? ['약해짐', 'mid'] : ['줄어듦', 'dn'];
      const i = exp.dates.length - 1, prev = i >= 13 ? (exp.values[i - 1] / exp.values[i - 13] - 1) * 100 : null;
      out.exports = { name: '일평균 수출', unit: '억$', asOf: ex.d, value: ex.v, yoy: r1(ex.g1), yoy3m: r1(ex.g3), yoyPrevMonth: r1(prev), chip, tone,
        text: `전년비 ${sgn(ex.g1, 0)}%` + (prev != null ? `, 전달 ${sgn(prev, 0)}%` : '') + `. 3개월 평균 ${sgn(ex.g3, 0)}%`,
        series: exp.dates.map((d, k) => [d, exp.values[k]]).filter(x => x[0] >= '2023-01-01') };
    }
    const us = pts(uslead, 'CLI');
    if (us.length >= 4) {
      const last = us.at(-1), d3 = last[1] - us.at(-4)[1];
      const [chip, tone] = d3 >= 0.2 ? ['오름', 'up'] : d3 > 0 ? ['오름폭 작음', 'mid'] : ['내림', 'dn'];
      out.usLead = { name: '미국 선행지수 (OECD)', asOf: last[0], value: r2(last[1]), chg3m: r2(d3), chip, tone,
        text: `3개월 ${sgn(d3, 2)}, 100 ${last[1] >= 100 ? '위' : '아래'}`, series: us.filter(x => x[0] >= '2023-01-01') };
    }
    const ma = pts(news, 'NSI_MA');
    if (ma.length > 400) {
      const last = ma.at(-1), m1 = at(ma, addDays(last[0], -30)), yr = ma.filter(x => x[0] >= addDays(last[0], -365));
      const pk = yr.reduce((a, b) => (b[1] >= a[1] ? b : a));
      const rising = m1 && last[1] > m1[1];
      const [chip, tone] = last[1] >= 100 ? (rising ? ['좋아짐', 'up'] : ['100 위, 내림', 'mid']) : (rising ? ['100 아래, 오름', 'mid'] : ['꺾임', 'dn']);
      // 차트는 주 단위(마지막 날부터 7일 간격)로 줄인다
      const wk = []; for (let i = ma.length - 1; i >= 0 && ma[i][0] >= '2023-01-01'; i -= 7) wk.unshift(ma[i]);
      out.news = { name: '뉴스심리 (3개월 평균)', asOf: last[0], value: r1(last[1]), m1Ago: r1(m1?.[1]), peak1y: { date: pk[0], value: r1(pk[1]) }, chip, tone,
        text: `${pk[0].slice(2, 4)}년 ${mon(pk[0])}월 ${pk[1].toFixed(0)}에서 ${last[1].toFixed(1)}` + (last[1] < 100 ? ', 100 아래' : ''), series: wk };
    }
    return out;
  }

  // ── ③ 다섯 잣대 ──
  // val = ValCore.build 결과(시총과 GDP, M2, 수출 적정 시총, 조 원), kv = data/kospi_val.json { dates, close, per, pbr }
  // 잣대마다 "기준대로면 코스피" = 그날 코스피 × (적정 시총 ÷ 시총) 또는 코스피 × (중앙값 ÷ 지금 배수)
  const YARD = [
    { key: 'GDP', group: 'body', name: '경제 규모', how: '시총 ÷ GDP', std: '추세' },
    { key: 'M2', group: 'body', name: '시중 돈', how: '시총 ÷ M2', std: '추세' },
    { key: 'PBR', group: 'body', name: '회사 재산', how: 'PBR', std: '중앙값' },
    { key: 'PER', group: 'earn', name: '회사 이익', how: 'PER (지난 4분기)', std: '중앙값' },
    { key: 'EXP', group: 'earn', name: '수출', how: '시총 ÷ 일평균 수출', std: '추세' },
  ];
  const GROUP = { body: '몸집', earn: '버는 돈' };
  function yardsticks({ val, kv, exp }) {
    if (!val?.dates?.length || !kv?.dates?.length) return null;
    const kd = new Map(kv.dates.map((d, i) => [d, i]));
    const perAll = kv.per.filter(v => v != null), pbrAll = kv.pbr.filter(v => v != null);
    const med = { PER: median(perAll), PBR: median(pbrAll) };
    const vi = new Map(val.dates.map((d, i) => [d, i]));
    // 그날 다섯 잣대의 적정 코스피. 시총과 PER, PBR이 다 있는 날만
    const fairOn = d => {
      const i = vi.get(d), j = kd.get(d);
      if (i == null || j == null || kv.per[j] == null || kv.pbr[j] == null) return null;
      const k = kv.close[j], cap = val.series.MCAP[i];
      return { d, k, f: { GDP: k * val.series.FAIR_GDP[i] / cap, M2: k * val.series.FAIR_M2[i] / cap, EXP: k * val.series.FAIR_EXP[i] / cap,
        PBR: k / kv.pbr[j] * med.PBR, PER: k / kv.per[j] * med.PER } };
    };
    // 지금: 둘 다 있는 마지막 날
    let now = null;
    for (let i = val.dates.length - 1; i >= 0 && !now; i--) now = fairOn(val.dates[i]);
    if (!now) return null;
    // 월말 기록(차트용): 그달 마지막으로 둘 다 있는 날
    const byM = new Map();
    for (const d of val.dates) if (d >= '2005-01-01') { const x = fairOn(d); if (x) byM.set(d.slice(0, 7), x); }
    const hist = [...byM.values()];
    const iv = vi.get(now.d), j = kd.get(now.d);
    const pct = (arr, v) => Math.round(arr.filter(x => x < v).length / arr.length * 100);
    const nowTxt = {
      GDP: `${val.series.R_GDP[iv].toFixed(2)}배`, M2: `${val.series.R_M2[iv].toFixed(2)}배`, PBR: `${kv.pbr[j].toFixed(2)}배`, PER: `${kv.per[j].toFixed(1)}배`,
      EXP: (() => { const g = exportGrowth(exp); return g ? `일평균 ${g.v3.toFixed(0)}억$` : null; })(),
    };
    const stdTxt = {
      GDP: `추세 ${val.series.TREND_GDP[iv].toFixed(2)}배`, M2: `추세 ${val.series.TREND_M2[iv].toFixed(2)}배`,
      PBR: `중앙값 ${med.PBR.toFixed(2)}배`, PER: `중앙값 ${med.PER.toFixed(1)}배`, EXP: '추세',
    };
    const note = {
      GDP: `2003년부터 해마다 ${(val.trend.GDP.perYear * 100).toFixed(1)}%씩 오른 길`, M2: `해마다 ${(val.trend.M2.perYear * 100).toFixed(1)}%씩 오른 길`,
      PBR: `2002년 이후, 지금은 상위 ${100 - pct(pbrAll, kv.pbr[j])}%`, PER: `2000년 이후, 지금은 하위 ${pct(perAll, kv.per[j])}%`,
      EXP: `해마다 ${(val.trend.EXP.perYear * 100).toFixed(1)}%씩 오른 길`,
    };
    const rows = YARD.map(y => {
      const f = now.f[y.key], gap = (now.k / f - 1) * 100;
      return { ...y, groupName: GROUP[y.group], now: nowTxt[y.key], std: stdTxt[y.key], note: note[y.key], fair: Math.round(f), gapPct: r1(gap), cheap: gap < 0 };
    });
    const range = g => { const a = rows.filter(r => r.group === g).map(r => r.fair); return [Math.min(...a), Math.max(...a)]; };
    const body = range('body'), earn = range('earn');
    const side = ([lo, hi]) => (now.k > hi ? '비싸다' : now.k < lo ? '싸다' : '기준 범위 안');
    const all = rows.map(r => r.cheap);
    const [chip, tone] = all.every(x => !x) ? ['비쌈', 'dn'] : all.every(x => x) ? ['쌈', 'up'] : ['잣대마다 다름', 'mid'];
    return { asOf: now.d, kospi: now.k, rows, medians: { PER: r2(med.PER), PBR: r2(med.PBR) }, body, earn, bodySide: side(body), earnSide: side(earn), chip, tone, hist };
  }

  // ── 묶어서: 질문 셋의 칩과 자동 "뜻" 문장, 탭 칩 ──
  function build(input) {
    const today = input.today || new Date().toISOString().slice(0, 10);
    const ck = checks(input), have = ck.filter(r => r.state);
    const alarm = have.filter(r => r.state === 'alarm'), warn = have.filter(r => r.state === 'warn');
    const dir = direction(input), yard = yardsticks(input);
    const short = { SAHM: '실업률', JOBS: '고용', USGDP: '성장률', CLAIMS: '실업수당', SPREAD: '금리차', HY: '신용' };

    // ① 국면
    const phase = have.length ? {
      chip: alarm.length >= 2 ? '침체 쪽' : alarm.length ? '경계' : '확장', tone: alarm.length >= 2 ? 'dn' : alarm.length ? 'mid' : 'up',
      alarms: alarm.length, warns: warn.length, missing: ck.length - have.length,
      text: `침체 신호 ${alarm.length}개` + (alarm.length ? `(${alarm.map(r => short[r.key]).join(', ')})` : '') +
        `, 주의 ${warn.length}개` + (warn.length ? `(${warn.map(r => short[r.key]).join(', ')})` : '') +
        (alarm.length ? '' : '. 미국은 아직 확장이다'),
    } : null;
    // ② 방향: 한국 선행지수가 중심, 뉴스심리를 덧붙인다
    const L = dir.krLead, N = dir.news;
    const speed = L ? {
      chip: L.chip === '오름' ? '빨라짐' : L.chip === '꺾임' ? '느려짐' : '그대로', tone: L.chip === '오름' ? 'up' : 'mid',
      text: `선행지수 ${L.text}` + (N ? `. 뉴스심리 ${N.value.toFixed(1)}${N.value < 100 ? '로 100 아래' : ''}` : ''),
    } : null;
    // ③ 가격
    const price = yard ? {
      chip: yard.chip, tone: yard.tone,
      text: `몸집(경제, 돈, 재산)으로 보면 ${yard.bodySide}, 버는 돈(이익, 수출)으로 보면 ${yard.earnSide}`,
    } : null;
    // 탭 칩: 침체 신호가 둘 넘으면 그쪽, 아니면 선행지수의 자리(경기 시계 네 칸)
    let verdict = null;
    if (phase && L) {
      const Q = { 확장: ['확장', 'up'], 둔화: ['확장 후반', 'mid'], 회복: ['회복', 'up'], 수축: ['수축', 'dn'] };
      const [v, tone] = alarm.length >= 2 ? ['침체 경고', 'dn'] : Q[L.quadrant];
      verdict = { v, tone: alarm.length === 1 && tone === 'up' ? 'mid' : tone,
        why: `${phase.text}. 선행지수 ${L.value.toFixed(1)}, ${L.text}` };
    }
    // 2층 카드의 "뜻" 문장(규칙). cycle = 첫 카드(김영익 방향과 문남중 국면을 나란히), price = 적정 코스피 카드
    const pos = x => (x === '비싸다' ? '위' : x === '싸다' ? '아래' : '사이');
    const meaning = {
      cycle: [L && `방향(김영익): ` + [`한국 선행지수 ${L.chip}`, dir.exports && `수출 ${dir.exports.chip}`, dir.usLead && `미국 선행지수 ${dir.usLead.chip}`, N && `뉴스심리 ${N.chip}`].filter(Boolean).join(', '),
        phase && `국면(문남중): 침체 신호 ${alarm.length}개, 주의 ${warn.length}개` + (alarm.length >= 2 ? '라 침체 쪽이다' : alarm.length ? '라 경계한다' : '라 아직 확장이다'),
        L && phase && (L.chip === '꺾임' && !alarm.length ? '속도는 꺾였지만 침체 신호는 없다. 주의 칸이 빨강으로 바뀌는지가 다음 단계' : null)].filter(Boolean).join('. ') || null,
      price: yard ? `코스피 ${comma(yard.kospi)}: 몸집 잣대 ${comma(yard.body[0])}~${comma(yard.body[1])}보다 ${pos(yard.bodySide)}, 버는 돈 잣대 ${comma(yard.earn[0])}~${comma(yard.earn[1])}보다 ${pos(yard.earnSide)}` : null,
    };
    // 늘릴 때, 줄일 때: 이 탭의 판단 규칙(김영익 선행지수, 문남중 침체 점검)에 지금 값을 붙인다. 주간의견이 grades["2"].up/dn을 쓰면 그것을 쓴다
    const ex = dir.exports;
    const rules = {
      up: '선행지수가 다시 오르거나 뉴스심리가 100을 넘을 때' + (L || N ? ` (지금 ${[L && `선행 3개월 ${sgn(L.chg3m)}`, N && `뉴스심리 ${N.value.toFixed(1)}`].filter(Boolean).join(', ')})` : ''),
      dn: '침체 신호가 켜지거나(삼의 법칙 0.50, 신용 5%p) 수출 증가율이 +20% 아래로 꺾일 때' + (phase || ex ? ` (지금 ${[phase && `침체 신호 ${phase.alarms}개`, ex && `수출 3개월 평균 ${sgn(ex.yoy3m, 0)}%`].filter(Boolean).join(', ')})` : ''),
    };
    return { asOf: today, checks: ck, direction: dir, yard, phase, speed, price, verdict, meaning, rules };
  }

  const api = { build, checks, exportGrowth, direction, yardsticks, median, YARD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CycleCore = api;
})(this);
