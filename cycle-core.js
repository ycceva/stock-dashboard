// 2 경기와 밸류 탭 계산 (index.html renderCycle과 DASH_SNAPSHOT.cycle이 같이 쓴다)
// 질문 셋으로 나눈다.
//  ① 확장인가 침체인가: 문남중(대신증권) 영상 표 '미국 증시 급락 조건 점검' 9줄 그대로(사용자 12/5). 경고가 침체 쪽에 몰렸는지 본다.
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

  // 상태: ok 양호, warn 주의, alarm 경고(영상 표의 말). 줄마다 label을 따로 줄 수 있다(고평가, 하위 등급에 균열, 역사적 주의 구간)
  const STATE = { ok: ['양호', 'up'], warn: ['주의', 'mid'], alarm: ['경고', 'dn'] };
  // 영상 표의 조건을 두 쪽으로 나눠 읽는다(영상 6분 55초, 하락 유형 분류):
  //  tight = 긴축과 밸류 쪽(긴축 또는 밸류에이션 조정형 하락, 과거 −20~−36%, 1~2년)
  //  rec   = 침체 쪽(경기침체와 신용위기형 하락, 과거 −45~−86%, 4년 이상)
  const SIDE = { TIGHT: 'tight', LONGRATE: 'tight', INFL: 'tight', CAPE: 'tight', FPE: 'tight', HY: 'rec', SPREAD: 'rec', SAHM: 'rec', USGDP: 'rec' };
  const SHORT = { TIGHT: '긴축', LONGRATE: '장기금리', INFL: '인플레이션', CAPE: 'CAPE', FPE: '선행 PER', HY: '신용', SPREAD: '금리차', SAHM: '노동', USGDP: '성장' };

  // ── ① 미국 증시 급락 조건 점검 9줄 (문남중, 대신증권 2026년 11월 영상 7분 30초 표 그대로) ──
  // 조건 이름과 경보 신호 글은 영상 표 그대로 쓰고, 지금 값은 우리 자료로 채운다.
  // us = fred-rates cycle { SAHM, USGDP, T10Y3M, T10Y2Y, CCC }, hy = risk { HY }, macro = macro { FEDU, FEDL, DGS2, DGS10 },
  // price = price { CPI, PCE, AHE }(월별 지수, 전년비는 여기서), cape = data/cape.json { dates, cape, mean, meanFrom }
  // 화면의 '지금'과 미니 차트(series, 최근 2년)는 나온 그대로의 값이다. line = 미니 차트에 긋는 경보선 값
  function checks({ us, hy, macro, price, cape }) {
    const rows = [];
    const add = o => rows.push({ ...o, side: SIDE[o.key], label: o.label || (o.state ? STATE[o.state][0] : '자료 없음'), tone: o.state ? STATE[o.state][1] : 'ph' });
    const miss = (key, name, alarm, sub = '자료 없음') => add({ key, name, alarm, now: null, sub, state: null, series: [] });
    const last2y = (p, days = 730) => (p.length ? p.filter(x => x[0] >= addDays(p.at(-1)[0], -days)) : p);
    const weekly = p => p.filter((_, i) => (p.length - 1 - i) % 5 === 0); // 일별 → 5개마다
    // 월별 지수 → 전년비(%)
    const yoyOf = p => { const m = new Map(p.map(x => [x[0].slice(0, 7), x[1]])); return p.map(([d, v]) => { const b = m.get(`${+d.slice(0, 4) - 1}${d.slice(4, 7)}`); return b ? [d, (v / b - 1) * 100] : null; }).filter(Boolean); };
    const ymd = d => `${mon(d)}/${+d.slice(8)}`;
    const fu = pts(macro, 'FEDU'), fl = pts(macro, 'FEDL'), d2 = pts(macro, 'DGS2'), d10 = pts(macro, 'DGS10');

    // 1. 긴축: 금리 인상 사이클 진입. 마지막 기준금리 변경이 1년 안의 인상이면 경고.
    //    인상이 아니어도 2년물이 기준금리 상단보다 0.25%p 넘게 높으면(시장이 인상을 본다) 주의
    if (fu.length) {
      const [d, v] = fu.at(-1), lo = at(fl, d)?.[1];
      let ch = null;
      for (let i = fu.length - 1; i > 0; i--) if (fu[i][1] !== fu[i - 1][1]) { ch = { d: fu[i][0], up: fu[i][1] > fu[i - 1][1] }; break; }
      const two = d2.at(-1), gap = two ? two[1] - v : null;
      const recentHike = ch?.up && (Date.parse(d) - Date.parse(ch.d)) / DAY <= 365;
      const state = recentHike ? 'alarm' : gap != null && gap > 0.25 ? 'warn' : 'ok';
      add({ key: 'TIGHT', name: '긴축', alarm: '금리 인상 사이클 진입', value: v, asOf: d, now: lo != null ? `${lo.toFixed(2)}~${v.toFixed(2)}%` : `${v.toFixed(2)}%`,
        sub: (ch ? `${ch.d.slice(2, 4)}년 ${mon(ch.d)}월 ${ch.up ? '인상이' : '인하가'} 마지막` : '3년간 변경 없음') + (gap != null ? `. 2년물 ${two[1].toFixed(2)}%, 기준금리 상단보다 ${sgn(gap, 2)}%p` : ''),
        lastMove: ch && { date: ch.d, move: ch.up ? '인상' : '인하' }, state, series: weekly(last2y(fu)), kind: 'line' });
    } else miss('TIGHT', '긴축', '금리 인상 사이클 진입');

    // 2. 장기금리: 10년물 5% 돌파(밸류에이션 압박). 4.5% 위는 주의(영상: 역사적 임계치 4.5%)
    if (d10.length) {
      const [d, v] = d10.at(-1), hi = Math.max(...d10.filter(x => x[0] >= addDays(d, -365)).map(x => x[1]));
      add({ key: 'LONGRATE', name: '장기금리', alarm: '10년물 5% 돌파 (밸류에이션 압박)', value: v, asOf: d, now: `${v.toFixed(2)}%`,
        sub: `${ymd(d)}. 1년 최고 ${hi.toFixed(2)}%`, state: v >= 5 ? 'alarm' : v >= 4.5 ? 'warn' : 'ok', series: weekly(last2y(d10)), line: 5, kind: 'line' });
    } else miss('LONGRATE', '장기금리', '10년물 5% 돌파 (밸류에이션 압박)');

    // 3. 인플레이션: 목표 대비 높게 고착. CPI 전년비 3% 이상이면 주의, 6개월 내내 3% 이상(고착)이면서
    //    PCE 물가가 기준금리 상단 이상이면 경고(영상: PCE가 정책금리 아래면 경고로 보지 않는다)
    const cy = yoyOf(pts(price, 'CPI'));
    if (cy.length >= 6) {
      const [d, v] = cy.at(-1), stuck = cy.slice(-6).every(x => x[1] >= 3);
      const py = yoyOf(pts(price, 'PCE')).at(-1), wy = yoyOf(pts(price, 'AHE')).at(-1), fed = fu.at(-1)?.[1];
      const over = py && fed != null && py[1] >= fed;
      add({ key: 'INFL', name: '인플레이션', alarm: '목표 대비 높게 고착', value: r1(v), asOf: d, now: `CPI ${v.toFixed(1)}%`,
        sub: `${mon(d)}월` + (stuck ? ', 6개월째 3% 위' : '') + (wy ? `. 임금 ${wy[1].toFixed(1)}%로 실질임금 ${wy[1] < v ? '감소' : '증가'}` : '') +
          (py && fed != null ? `. PCE ${py[1].toFixed(1)}%, 기준금리 ${fed.toFixed(2)}% ${over ? '이상' : '아래'}` : ''),
        state: stuck && over ? 'alarm' : v >= 3 ? 'warn' : 'ok', series: last2y(cy), line: 3, kind: 'line' });
    } else miss('INFL', '인플레이션', '목표 대비 높게 고착');

    // 4. 장기 밸류에이션: CAPE 30 이상이면 고평가(실러 자료, 월별)
    if (cape?.dates?.length) {
      const p = cape.dates.map((d, i) => [d, cape.cape[i]]), [d, v] = p.at(-1);
      add({ key: 'CAPE', name: '장기 밸류에이션', alarm: 'CAPE 30 이상', value: v, asOf: d, now: v.toFixed(1),
        sub: `${mon(d)}월` + (cape.mean ? `. ${cape.meanFrom}년 이후 평균 ${cape.mean}` : ''), state: v >= 30 ? 'alarm' : 'ok', label: v >= 30 ? '고평가' : undefined,
        series: last2y(p), line: 30, kind: 'line' });
    } else miss('CAPE', '장기 밸류에이션', 'CAPE 30 이상');

    // 5. 선행 밸류에이션: 선행 P/E 22 이상. S&P500 12개월 선행 PER은 무료로 받을 곳이 없어 비워 둔다
    miss('FPE', '선행 밸류에이션', '선행 P/E 22 이상', 'S&P500 12개월 선행 PER은 무료 자료가 없어 비워 둠');

    // 6. 신용 스프레드: 하이일드 5% 이상으로 급등이면 경고.
    //    CCC 이하 등급이 1년 저점보다 5%p(500bp) 넘게 벌어지면 '하위 등급에 균열'(주의, 영상 그대로)
    const h = pts(hy, 'HY'), cc = pts(us, 'CCC');
    if (h.length) {
      const [d, v] = h.at(-1), c = cc.at(-1);
      const cup = c ? c[1] - Math.min(...cc.filter(x => x[0] >= addDays(c[0], -365)).map(x => x[1])) : null;
      // CCC 자료가 없으면 하위 등급 균열을 볼 수 없으니 양호라고 쓰지 않는다(하이일드 5% 경고만 판정)
      const state = v >= 5 ? 'alarm' : cup == null ? null : cup >= 5 ? 'warn' : 'ok';
      add({ key: 'HY', name: '신용 스프레드', alarm: '하이일드 5% 이상으로 급등', value: v, cccRise1y: r2(cup), asOf: d, now: `${v.toFixed(2)}%p`,
        sub: c ? `CCC 이하 ${c[1].toFixed(2)}%p, 1년 저점보다 ${sgn(cup, 2)}%p` : 'CCC 등급 자료가 없어 하위 등급 균열은 확인 못함', state,
        label: state === 'warn' ? '하위 등급에 균열' : state == null ? '확인 못함' : undefined,
        series: weekly(last2y(h)), line: 5, kind: 'line' });
    } else miss('HY', '신용 스프레드', '하이일드 5% 이상으로 급등');

    // 7. 장단기 금리차: 역전 후 다시 가파르게 전환(침체 직전에 흔한 패턴). 10년−2년과 10년−3개월 둘을 본다.
    //    역전이 풀린 뒤 6개월 안이면 경고, 역전 중이거나 풀린 뒤 2년 안이면 '역사적 주의 구간'
    const s3 = pts(us, 'T10Y3M');
    let s2 = pts(us, 'T10Y2Y');
    if (!s2.length && d2.length) s2 = d10.map(([d, v]) => { const t = at(d2, d); return t && t[0] === d ? [d, v - t[1]] : null; }).filter(Boolean);
    if (s3.length || s2.length) {
      const neg = p => [...p].reverse().find(x => x[1] < 0)?.[0] || null;
      const n3 = s3.at(-1), n2 = s2.at(-1), d = [n3?.[0], n2?.[0]].filter(Boolean).sort().at(-1);
      const ln = [neg(s3), neg(s2)].filter(Boolean).sort().at(-1) || null;
      const inv = (n3 && n3[1] < 0) || (n2 && n2[1] < 0), since = ln ? (Date.parse(d) - Date.parse(ln)) / DAY : Infinity;
      const state = inv ? 'warn' : since <= 183 ? 'alarm' : since <= 730 ? 'warn' : 'ok';
      const main = n3 || n2;
      add({ key: 'SPREAD', name: '장단기 금리차', alarm: '역전 후 다시 가파르게 전환 (침체 직전에 흔한 패턴)', value: main[1], asOf: d,
        now: `${sgn(main[1], 2)}%p`, lastInverted: ln, state, label: inv ? '역전 중' : state === 'warn' ? '역사적 주의 구간' : undefined,
        sub: [n3 && n2 ? `10년−3개월. 10년−2년 ${sgn(n2[1], 2)}%p` : n3 ? '10년−3개월' : '10년−2년',
          inv ? '' : ln ? `${ln.slice(2, 4)}년 ${mon(ln)}월 역전이 마지막` : '역전 없음'].filter(Boolean).join('. '),
        series: weekly(last2y(n3 ? s3 : s2)), line: 0, kind: 'line' });
    } else miss('SPREAD', '장단기 금리차', '역전 후 다시 가파르게 전환 (침체 직전에 흔한 패턴)');

    // 8. 노동시장: 삼의 법칙(Sahm Rule) 발동 = 실업률 3개월 평균이 지난 1년 최저보다 0.5%p 이상 오름
    const sahm = pts(us, 'SAHM');
    if (sahm.length) {
      const [d, v] = sahm.at(-1), y = at(sahm, addDays(d, -365));
      add({ key: 'SAHM', name: '노동시장', alarm: '삼의 법칙(Sahm Rule) 발동', value: v, asOf: d, now: v.toFixed(2),
        sub: `삼의 법칙 ${mon(d)}월, 0.50이면 발동` + (y ? `. 1년 전 ${y[1].toFixed(2)}` : ''), state: v >= 0.5 ? 'alarm' : 'ok',
        series: last2y(sahm), line: 0.5, kind: 'line' });
    } else miss('SAHM', '노동시장', '삼의 법칙(Sahm Rule) 발동');

    // 9. 성장: GDP 마이너스 전환(실질 성장률, 전기비 연율)
    const g = pts(us, 'USGDP');
    if (g.length) {
      const [d, v] = g.at(-1);
      add({ key: 'USGDP', name: '성장', alarm: 'GDP 마이너스 전환', value: v, asOf: d, now: `${sgn(v)}%`,
        sub: `${d.slice(2, 4)}년 ${Math.ceil(mon(d) / 3)}분기 연율`, state: v < 0 ? 'alarm' : 'ok', series: g.slice(-12), line: 0, kind: 'bar' });
    } else miss('USGDP', '성장', 'GDP 마이너스 전환');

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
    // 경고가 어느 쪽에 몰렸나(영상의 읽는 법): 침체 쪽 경고가 둘 이상이면 침체와 신용위기형, 긴축과 밸류 쪽에 몰리면 조정형
    const recA = alarm.filter(r => r.side === 'rec'), tightA = alarm.filter(r => r.side === 'tight');
    const list = a => a.map(r => SHORT[r.key]).join(', ');

    // ① 국면
    const phase = have.length ? {
      chip: recA.length >= 2 ? '침체 쪽' : recA.length ? '경계' : tightA.length ? '확장, 조정 위험' : '확장',
      tone: recA.length >= 2 ? 'dn' : recA.length || tightA.length ? 'mid' : 'up',
      alarms: alarm.length, recAlarms: recA.length, tightAlarms: tightA.length, warns: warn.length, missing: ck.length - have.length,
      type: recA.length >= 2 ? '침체와 신용위기형' : tightA.length ? '긴축, 밸류 조정형' : null,
      short: `급락 조건 경고 ${alarm.length}개(긴축, 밸류 쪽 ${tightA.length}, 침체 쪽 ${recA.length})`,
      text: recA.length >= 2 ? `침체 쪽 경고가 ${recA.length}개(${list(recA)}). 급락이 오면 침체와 신용위기형(과거 −45~−86%, 회복 4년 넘게)에 가깝다`
        : tightA.length ? `경고는 긴축과 밸류 쪽(${list(tightA)})에 몰려 있고, 침체를 가르는 신용, 금리차, 노동, 성장은 ${recA.length ? `${list(recA)}만 경고` : '경고 없음'}. 급락이 와도 긴축, 밸류 조정형(과거 −20~−36%, 1~2년)에 가깝다`
        : recA.length ? `침체 쪽 경고 1개(${list(recA)}). 하나 더 켜지면 침체 쪽이다`
        : `경고 없음` + (warn.length ? `, 주의 ${warn.length}개(${list(warn)})` : '') + '. 미국은 아직 확장이다',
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
    // 탭 칩: 침체 쪽 경고가 둘 이상이면 그쪽, 아니면 선행지수의 자리(경기 시계 네 칸)
    let verdict = null;
    if (phase && L) {
      const Q = { 확장: ['확장', 'up'], 둔화: ['확장 후반', 'mid'], 회복: ['회복', 'up'], 수축: ['수축', 'dn'] };
      const [v, tone] = recA.length >= 2 ? ['침체 경고', 'dn'] : Q[L.quadrant];
      verdict = { v, tone: recA.length === 1 && tone === 'up' ? 'mid' : tone,
        why: `미국 ${phase.short}. 한국 선행지수 ${L.value.toFixed(1)}, ${L.text}` };
    }
    // 2층 카드의 "뜻" 문장(규칙). cycle = 첫 카드(김영익 방향과 문남중 국면을 나란히), price = 적정 코스피 카드
    const pos = x => (x === '비싸다' ? '위' : x === '싸다' ? '아래' : '사이');
    const meaning = {
      cycle: [L && `방향(김영익): ` + [`한국 선행지수 ${L.chip}`, dir.exports && `수출 ${dir.exports.chip}`, dir.usLead && `미국 선행지수 ${dir.usLead.chip}`, N && `뉴스심리 ${N.chip}`].filter(Boolean).join(', '),
        phase && `국면(문남중): ${phase.text}`,
        L && phase && (L.chip === '꺾임' && !recA.length ? '속도는 꺾였지만 침체 쪽 경고는 없다. 신용, 금리차, 노동, 성장 칸이 빨강으로 바뀌는지가 다음 단계' : null)].filter(Boolean).join('. ') || null,
      price: yard ? `코스피 ${comma(yard.kospi)}: 몸집 잣대 ${comma(yard.body[0])}~${comma(yard.body[1])}보다 ${pos(yard.bodySide)}, 버는 돈 잣대 ${comma(yard.earn[0])}~${comma(yard.earn[1])}보다 ${pos(yard.earnSide)}` : null,
    };
    // 늘릴 때, 줄일 때: 이 탭의 판단 규칙(김영익 선행지수, 문남중 급락 조건 점검)에 지금 값을 붙인다. 주간의견이 grades["2"].up/dn을 쓰면 그것을 쓴다
    const ex = dir.exports;
    const rules = {
      up: '선행지수가 다시 오르거나 뉴스심리가 100을 넘을 때' + (L || N ? ` (지금 ${[L && `선행 3개월 ${sgn(L.chg3m)}`, N && `뉴스심리 ${N.value.toFixed(1)}`].filter(Boolean).join(', ')})` : ''),
      dn: '침체 쪽 경고가 켜지거나(삼의 법칙 0.50, 하이일드 5%p, GDP 마이너스) 수출 증가율이 +20% 아래로 꺾일 때' + (phase || ex ? ` (지금 ${[phase && `침체 쪽 경고 ${phase.recAlarms}개`, ex && `수출 3개월 평균 ${sgn(ex.yoy3m, 0)}%`].filter(Boolean).join(', ')})` : ''),
    };
    return { asOf: today, checks: ck, direction: dir, yard, phase, speed, price, verdict, meaning, rules };
  }

  const api = { build, checks, exportGrowth, direction, yardsticks, median, YARD, SIDE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CycleCore = api;
})(this);
