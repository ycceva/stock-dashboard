// 3 수급과 차트 탭 그리기 (시안 4판 확정, docs/구성안/2026-12-04_수급차트_시안.html)
// 계산은 flow-core.js(FlowCore.build F, FlowCore.detail D)와 chart-core.js(ChartCore.build CH), 틀은 frame.js.
// 1층: 판정 한 줄(이 탭 숫자로 쓴 자동 문장) → 수급 바둑판(최근 20거래일 하루치)
// 2층: 코스피, 코스닥 차트(kchart.js)와 차트 분석 표 → 수급 카드(현물과 선물, 숏 세력, 개인 빚, 해외 ETF). 원화는 투자의견 탭 맨 위 금리 칸(12/23 사용자)
(function (root) {
  const Fr = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const { esc, chip } = Fr;
  const UP = '#22c55e', DN = '#ef5350', BLUE = '#4f8ff7', MUTE = '#22304d', GOLD = '#f2c94c';
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const sg = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const f0 = v => Math.round(v).toLocaleString('en-US');
  const jong = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 ? c % 28 : 0; };
  const ida = w => w + (jong(w) ? '이다' : '다');

  // 자동 판정: 돈의 방향(수급 상태)과 가격 추세가 같은 쪽인가
  function verdict(F, CH) {
    const inMoney = F.state === 'in' || F.state === 'turn', turn = F.state === 'turn', money = F.digest.line;
    if (!CH) return { v: turn ? '수급 돌아서는 중' : inMoney ? '수급 유입' : '수급 약함', tone: inMoney ? 'up' : 'dn', why: `${money}. 차트 자료는 아직 없다` };
    const upTrend = CH.trend.order === 'up' && CH.trend.above20, dnTrend = CH.trend.order === 'dn' && !CH.trend.above20;
    const [v, tone] = inMoney ? (upTrend ? ['수급과 추세 같은 쪽', 'up'] : [turn ? '수급 돌아서는 중, 추세는 아직' : '수급 유입, 추세는 아직', 'mid'])
      : upTrend ? ['추세는 위, 수급 이탈', 'mid'] : dnTrend ? ['수급과 추세 모두 약함', 'dn'] : ['수급 약함, 추세 혼조', 'mid'];
    return { v, tone, why: `${money}. 가격은 ${ida(CH.trend.name)}` };
  }

  // ── 그림 ──
  const cellNum = (v, unit) => { const d = Math.abs(v) >= 1 ? 1 : 2; return Math.abs(v) < 0.005 ? '0' : sg(v, d); };
  function grid(G, dg) {
    const x0 = 178, cw = 44, gap = 6, rh = 28, n = G.days.length, x5 = x0 + n * (cw + gap) + 74, w = x5 + 2;
    const o = []; let y = 30;
    G.days.forEach((d, k) => { const x = x0 + k * (cw + gap), t = k === n - 1; o.push(`<text x="${x + cw / 2}" y="18" font-size="13" text-anchor="middle" fill="${t ? GOLD : '#8b97b0'}" font-weight="${t ? 800 : 500}">${md(d)}</text>`); });
    o.push(`<text x="${x5}" y="18" font-size="13" text-anchor="end" fill="#c9d2e3" font-weight="800">5일 합</text>`);
    for (const r of G.rows) {
      const g5 = dg.rows.find(x => x.key === r.key);
      o.push(`<text x="${x5}" y="${y + 15}" font-size="13.5" font-weight="800" text-anchor="end" fill="${!g5 ? '#6f7c96' : g5.s5 > 0 ? UP : DN}">${g5 ? esc(g5.txt) : '–'}</text>`);
      o.push(`<text x="0" y="${y + 15}" font-size="14.5" fill="#c9d2e3">${esc(r.name)} <tspan font-size="12" fill="#6f7c96">(${esc(r.unit)})</tspan></text>`);
      r.cells.forEach((v, k) => {
        const x = x0 + k * (cw + gap), d = md(G.days[k]);
        if (v === 'hol') { o.push(`<rect x="${x}" y="${y}" width="${cw}" height="20" rx="4" fill="${MUTE}"><title>${d} 휴장</title></rect><text x="${x + cw / 2}" y="${y + 14.5}" font-size="11" text-anchor="middle" fill="#6f7c96">휴장</text>`); return; }
        if (v === 'pre') { o.push(`<rect x="${x}" y="${y}" width="${cw}" height="20" rx="4" fill="none" stroke="${MUTE}" stroke-opacity=".5"><title>${d} 수집 전</title></rect><text x="${x + cw / 2}" y="${y + 14.5}" font-size="11" text-anchor="middle" fill="#4a5a7a">–</text>`); return; }
        if (v === 'wait') { o.push(`<rect x="${x}" y="${y}" width="${cw}" height="20" rx="4" fill="none" stroke="${MUTE}" stroke-dasharray="3 3"><title>${d} 아직 자료 없음</title></rect>`); return; }
        const zero = Math.abs(v) < 0.005, col = zero ? MUTE : v > 0 ? '#1f8a4c' : '#b3363b', t = cellNum(v, r.unit);
        o.push(`<rect x="${x}" y="${y}" width="${cw}" height="20" rx="4" fill="${col}"><title>${d} ${t}${esc(r.unit)}</title></rect>` +
          `<text x="${x + cw / 2}" y="${y + 14.5}" font-size="11.5" font-weight="700" text-anchor="middle" fill="${zero ? '#8b97b0' : '#fff'}">${t}</text>`);
      });
      y += rh;
    }
    o.push(`<rect x="${x0 + (n - 1) * (cw + gap) - 3}" y="2" width="${cw + 6}" height="${y - 4}" rx="6" fill="none" stroke="${GOLD}" stroke-opacity=".55"/>`);
    return `<div class="fl-scroll"><svg viewBox="0 0 ${w} ${y}" width="100%" style="display:block;min-width:820px">${o.join('')}</svg></div>`;
  }
  function bars(dates, vals, o = {}) {
    const w = o.w || 620, h = o.h || 150, L = 44, B = 20, n = vals.length, cw = (w - L) / n, m = Math.max(...vals.map(Math.abs)) || 1, unit = o.unit || '', every = o.every || 4;
    const [cu, cd] = o.colors || [UP, DN];
    const Y = v => 6 + (h - B - 6) / 2 - v / m * (h - B - 6) / 2;
    const s = [`<line x1="${L}" x2="${w}" y1="${Y(0)}" y2="${Y(0)}" stroke="#2c3d60"/>`,
      `<text x="${L - 6}" y="${Y(m) + 9}" font-size="11" fill="#6f7c96" text-anchor="end">${sg(m)}${unit}</text>`,
      `<text x="${L - 6}" y="${Y(-m)}" font-size="11" fill="#6f7c96" text-anchor="end">${sg(-m)}${unit}</text>`];
    vals.forEach((v, k) => {
      const x = L + k * cw, y1 = Math.min(Y(v), Y(0)), y2 = Math.max(Y(v), Y(0));
      s.push(`<rect x="${(x + cw * 0.15).toFixed(1)}" y="${y1.toFixed(1)}" width="${(cw * 0.7).toFixed(1)}" height="${Math.max(1, y2 - y1).toFixed(1)}" fill="${v >= 0 ? cu : cd}" fill-opacity="${o.hl && k === n - 1 ? 1 : 0.75}"><title>${md(dates[k])} ${sg(v, 2)}${unit}</title></rect>`);
      if (k === n - 1 || (k % every === 0 && n - 1 - k > every / 2)) s.push(`<text x="${(k === n - 1 ? x + cw : x + cw / 2).toFixed(1)}" y="${h - 4}" font-size="10.5" fill="${k === n - 1 ? GOLD : '#6f7c96'}" text-anchor="${k === n - 1 ? 'end' : 'middle'}">${md(dates[k])}</text>`);
    });
    if (o.hl) s.push(`<rect x="${(L + (n - 1) * cw).toFixed(1)}" y="2" width="${cw.toFixed(1)}" height="${h - B}" fill="none" stroke="${GOLD}" stroke-opacity=".6" stroke-dasharray="3 3"/>`);
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block">${s.join('')}</svg>`;
  }
  function lines(dates, series, o = {}) {
    const w = o.w || 620, h = o.h || 170, L = 52, R = 64, B = 20, n = dates.length, d = o.d ?? 0, unit = o.unit || '';
    const all = series.flatMap(x => x.values.filter(v => v != null)).concat(o.band || []);
    let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const X = k => L + k * (w - L - R) / Math.max(1, n - 1), Y = v => 6 + (hi - v) / (hi - lo) * (h - B - 6);
    const fm = v => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    const s = [];
    if (o.band) s.push(`<rect x="${L}" y="${Y(o.band[1]).toFixed(1)}" width="${w - L - R}" height="${(Y(o.band[0]) - Y(o.band[1])).toFixed(1)}" fill="${BLUE}" fill-opacity=".08"/>`);
    if (lo < 0 && hi > 0) s.push(`<line x1="${L}" x2="${w - R}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="#2c3d60" stroke-dasharray="3 3"/>`);
    for (const v of [hi - pad, lo + pad]) s.push(`<text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" font-size="11" fill="#6f7c96" text-anchor="end">${fm(v)}</text>`);
    let last = '';
    // months: 'year'면 해가 바뀔 때만 적는다(몇 년치 그림에서 달 이름이 겹치지 않게)
    const per = o.months === 'year' ? 4 : 7;
    if (o.months !== false) dates.forEach((x, k) => { if (x.slice(0, per) !== last && k > 0) s.push(`<text x="${X(k).toFixed(1)}" y="${h - 4}" font-size="10.5" fill="#6f7c96" text-anchor="middle">${per === 4 ? `${x.slice(0, 4)}년` : `${x.slice(2, 4)}/${x.slice(5, 7)}`}</text>`); last = x.slice(0, per); });
    for (const x of series) {
      const p = []; x.values.forEach((v, k) => { if (v != null) p.push(`${X(k).toFixed(1)},${Y(v).toFixed(1)}`); });
      s.push(`<polyline fill="none" stroke="${x.color}" stroke-width="1.8" points="${p.join(' ')}"/>`);
      const lv = [...x.values].reverse().find(v => v != null);
      if (lv != null) s.push(`<circle cx="${X(n - 1).toFixed(1)}" cy="${Y(lv).toFixed(1)}" r="3.5" fill="${x.color}"/><text x="${(X(n - 1) + 7).toFixed(1)}" y="${(Y(lv) + 4).toFixed(1)}" font-size="11.5" font-weight="800" fill="${x.color}">${lo < 0 ? sg(lv, d) : fm(lv)}${unit}</text>`);
    }
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block">${s.join('')}</svg>`;
  }
  // 0부터 위로만 자라는 막대(반대매매처럼 늘 0 이상인 값). line = [값, 이름] 점선 기준선
  function ubars(dates, vals, o = {}) {
    const w = o.w || 620, h = o.h || 150, L = 50, B = 20, n = vals.length, cw = (w - L) / n, m = Math.max(...vals, o.line?.[0] || 0) || 1, unit = o.unit || '', every = o.every || 10;
    const Y = v => 8 + (h - B - 8) * (1 - v / m);
    const s = [`<line x1="${L}" x2="${w}" y1="${Y(0)}" y2="${Y(0)}" stroke="#2c3d60"/>`,
      `<text x="${L - 6}" y="${Y(m) + 4}" font-size="11" fill="#6f7c96" text-anchor="end">${f0(m)}${unit}</text>`,
      `<text x="${L - 6}" y="${Y(0)}" font-size="11" fill="#6f7c96" text-anchor="end">0</text>`];
    vals.forEach((v, k) => {
      const x = L + k * cw;
      s.push(`<rect x="${(x + cw * 0.15).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${(cw * 0.7).toFixed(1)}" height="${Math.max(1, Y(0) - Y(v)).toFixed(1)}" fill="${o.color || DN}" fill-opacity="${k === n - 1 ? 1 : 0.75}"><title>${md(dates[k])} ${f0(v)}${unit}</title></rect>`);
      if (k % every === 0 || k === n - 1) s.push(`<text x="${(k === n - 1 ? x + cw : x + cw / 2).toFixed(1)}" y="${h - 4}" font-size="10.5" fill="${k === n - 1 ? GOLD : '#6f7c96'}" text-anchor="${k === n - 1 ? 'end' : 'middle'}">${md(dates[k])}</text>`);
    });
    if (o.line) s.push(`<line x1="${L}" x2="${w}" y1="${Y(o.line[0]).toFixed(1)}" y2="${Y(o.line[0]).toFixed(1)}" stroke="#8b97b0" stroke-dasharray="4 3"/>` +
      `<text x="${w - 2}" y="${(Y(o.line[0]) - 4).toFixed(1)}" font-size="11" fill="#8b97b0" text-anchor="end">${esc(o.line[1])} ${f0(o.line[0])}${unit}</text>`);
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block">${s.join('')}</svg>`;
  }
  const rng = (lo, hi, p, col) => `<div class="fl-rng"><span class="t3">1년 최저 ${lo.toFixed(1)}</span><span class="bar"><i style="left:${Math.max(0, Math.min(100, p)).toFixed(0)}%;background:${col}"></i></span><span class="t3">최고 ${hi.toFixed(1)}</span></div>`;
  const card = (title, small, sub, c, body, ins) => `<div class="d-card f-card"><div class="d-ch"><div><div class="d-ct">${esc(title)}${small ? ` <small class="f-small">${esc(small)}</small>` : ''}</div>` +
    `<div class="d-cs">${esc(sub)}</div></div>${c ? chip(c[0], c[1]) : ''}</div>${body}${ins ? `<div class="d-ins"><b>해석</b>${esc(ins)}</div>` : ''}</div>`;

  // ── 1층: 판정 한 줄과 수급 바둑판만(12/23 사용자: 차트 세 칸, 두 지수, 그래서 네 줄 지움) ──
  function top(F, D, CH) {
    const V = verdict(F, CH);
    const head = V.why;
    const legend = `<span class="fl-lg"><span><i style="background:#1f8a4c"></i>+ 주가를 받치는 쪽</span><span><i style="background:#b3363b"></i>− 주가를 누르는 쪽</span><span><i style="background:${MUTE}"></i>변화 없음, 휴장</span><span><i style="border:1px dashed #4a5a7a"></i>아직 안 나옴</span></span>`;
    const flow = `<div class="fl-pnl"><div class="fl-qh"><span class="fl-qt up">수급 <small>최근 20거래일, 칸 안은 그날 값, 맨 오른쪽은 최근 5거래일 합</small></span>${legend}</div>` +
      `<div class="fl-rule">모든 줄이 같은 규칙이다. 외국인(현물, 코스피200 선물)과 ETF는 들어온 돈이 +, 공매도와 대차는 갚은 금액이 +(새로 쌓이면 −). 선물은 12/22부터 쌓아 그 전은 – </div>${grid(D.grid, F.digest)}</div>`;
    return { V, html: Fr.hero({ head, headSrc: '숫자 규칙으로 쓴 이 탭의 판정', body: flow }) };
  }

  // ── 2층 ──
  function chartCard(CH) {
    if (!CH) return '';
    const rows = CH.rows.map(r => `<div class="fl-an"><span class="rk">${esc(r.name)}</span><span>${chip(r.chip[0], r.chip[1])}</span><span class="t">${r.text}</span></div>`).join('');
    return Fr.sec('2층 근거: 차트') +
      `<div class="d-card f-card"><div class="d-ch"><div><div class="d-ct">코스피, 코스닥 차트 <small class="f-small">마우스를 올리면 그날 값</small></div>` +
      `<div class="d-cs">외국인은 ECOS(당일은 네이버 집계), 기관은 네이버 증권 집계. 위아래 막대 눈금은 큰 날 5%를 빼고 잡아, 넘는 날은 끝에 점. 코스닥은 일봉만(투자자별 자료 없음). 아래 분석은 코스피</div></div>${chip(CH.trend.name, CH.trend.tone)}</div>` +
      `<div id="kchart"></div><div class="fl-anh">차트 분석 <span class="t3">${md(CH.asOf)} 마감, 일봉</span></div>${rows}</div>`;
  }
  function flowCards(D) {
    const Fo = D.foreign, w = Fo.weeks;
    const Fu = Fo.fut;
    const futTiles = Fu ? `<div class="d-tiles" style="margin-bottom:10px">` +
      `<div class="d-tile"><div class="lb">이번 주 현물</div><div class="vl ${Fo.thisWeek[1] > 0 ? 'up' : 'dn'}">${sg(Fo.thisWeek[1])}조</div><div class="sb">코스피</div></div>` +
      `<div class="d-tile"><div class="lb">이번 주 선물</div><div class="vl ${Fu.week > 0 ? 'up' : Fu.week < 0 ? 'dn' : ''}">${Fu.week == null ? '–' : sg(Fu.week, 2) + '조'}</div><div class="sb">${Fu.week == null ? '이번 주 자료 아직 없음' : `코스피200, ${Fu.weekDays}일치`}</div></div>` +
      `<div class="d-tile"><div class="lb">선물 연속</div><div class="vl ${Fu.run.pos ? 'up' : 'dn'}">${Fu.run.n}일째 ${Fu.run.pos ? '매수' : '매도'}</div><div class="sb">${md(Fu.since)}부터 ${Fu.n}일 쌓임</div></div></div>` : '';
    const foreign = card('외국인: 현물과 선물이 같은 쪽인가', `(이번 주 현물 ${sg(Fo.thisWeek[1])}조${Fu?.week != null ? `, 선물 ${sg(Fu.week, 2)}조` : ''}, 10주 중 순매도 ${Fo.neg10}주)`,
      '현물은 외국인 코스피 주별 순매수(조 원), 최근 26주. 막대 하나가 한 주, 날짜는 그 주 마지막 거래일. 선물은 KRX 코스피200 선물 외국인 순매수(계약 금액). 일별 막대는 위 코스피 차트에 있다', Fo.chip,
      futTiles + bars(w.map(x => x[2] || x[0]), w.map(x => x[1]), { hl: true, every: 5, unit: '조' }) +
      `<div class="f-mini" style="margin-top:10px">26주 누적 <span class="t3">(조 원)</span></div>` +
      lines(w.map(x => x[0]), [{ color: Fo.cum26.at(-1) >= 0 ? UP : DN, values: Fo.cum26 }], { h: 120, unit: '조', months: false }), Fo.futLine ? `${Fo.futLine} ${Fo.insight}` : Fo.insight);

    const S = D.shorts;
    const side = (x, name, role, col) => !x ? `<div><div class="f-mini">${name}</div><div class="t3">자료 수집 중</div></div>` :
      `<div><div class="f-mini">${name} ${chip(`${x.run.n}일 연속 ${x.run.pos ? '증가' : '감소'}`, x.run.pos ? 'dn' : 'up')}</div><div class="fl-role">${role}</div>` +
      bars(x.bars.dates, x.bars.values, { w: 320, h: 120, every: 6, unit: '조' }) + rng(x.lo, x.hi, x.posPct, col) +
      `<div class="d-cs" style="margin-top:2px">지금 ${x.now.toFixed(1)}조 (${md(x.nowDate)}), 최근 5거래일 ${x.week < 0 ? `${Math.abs(x.week).toFixed(2)}조 갚음` : `${x.week.toFixed(2)}조 새로 쌓임`}</div></div>`;
    const shorts = S ? card('숏 세력은 물러나나', S.title ? `(${S.title})` : '',
      `주가 영향을 뺀 하루 상환(조 원), 최근 20거래일. 위로 초록은 갚음(주가 받침), 아래로 빨강은 새로 쌓임(부담). 공매도는 ${S.bal ? md(S.bal.asOf) : '–'}, 대차는 ${S.lend ? md(S.lend.asOf) : '–'}까지 나왔다`, S.chip,
      `<div class="f-g2">${side(S.bal, '공매도 잔고', '<b>이미 팔아 둔 물량.</b> 줄면 되사서 갚는 중(숏커버링)이라 주가를 받친다', '#fbb315')}` +
      `${side(S.lend, '대차 잔고', '<b>빌려 둔 대기 물량.</b> 늘면 공매도할 실탄이 쌓인다. 반등이 막히면 매물로 나온다', DN)}</div>`, S.insight) : '';

    // 개인 빚: 숏 세력 다음(둘 다 하락 때 매도를 키우거나 반등 때 되사는 물량)
    const Cr = D.credit;
    let credit = '';
    if (Cr) {
      const K = Cr.kospi, Q = Cr.kosdaq, Fd = Cr.forced, Dp = Cr.deposit;
      const place = p => (p >= 50 ? `상위 ${Math.max(1, Math.round(100 - p))}%` : `하위 ${Math.max(1, Math.round(p))}%`);
      const tile = (lb, vl, sb, cls = '', hl = false) => `<div class="d-tile${hl ? ' hl' : ''}"><div class="lb">${lb}</div><div class="vl ${cls}">${vl}</div><div class="sb">${sb}</div></div>`;
      const tiles = `<div class="d-tiles cr-tiles">` +
        (K.ratio != null ? tile('코스피 신용 ÷ 시가총액', `${K.ratio.toFixed(2)}%`, `5년 중 ${place(K.ratioPct)}, 잔고 ${K.now.toFixed(1)}조`, Cr.level[1], true)
          : tile('코스피 신용잔고', `${K.now.toFixed(1)}조`, `5년 중 ${place(K.ratioPct)}(금액 기준)`, Cr.level[1], true)) +
        (Q ? tile('코스닥 신용잔고', `${Q.now.toFixed(1)}조`, `5년 ${place(Q.posPct)}${Q.chg20 != null ? `, 20일 ${sg(Q.chg20, 2)}조` : ''}`) : '') +
        (Fd ? tile('반대매매 5일 평균', `${Math.round(Fd.avg5)}억`, `마지막 날 ${Fd.last}억(미수금의 ${Fd.lastPct}%), 5년 중앙값 ${Math.round(Fd.p50)}억`, Fd.spike ? 'dn' : '') : '') +
        (Dp ? tile('투자자 예탁금', `${Dp.now.toFixed(1)}조`, Dp.creditToDeposit != null ? `신용잔고는 예탁금의 ${Dp.creditToDeposit.toFixed(0)}%` : '') : '') + `</div>`;
      const ratioChart = K.hist ? `<div><div class="f-mini">코스피 신용잔고 ÷ 시가총액(%) <span class="t3">${Cr.since.slice(2, 4)}/${md(Cr.since)}부터. 파란 띠는 하위 30%~상위 10% 사이(보통), 띠 위면 과열, 아래면 낮음</span></div>` +
        lines(K.hist.map(x => x[0]), [{ color: '#e0b45e', values: K.hist.map(x => x[1]) }], { h: 170, d: 2, unit: '%', band: [K.ratioP30, K.ratioP90], months: 'year' }) + `</div>` : '';
      const forcedChart = Fd ? `<div><div class="f-mini">반대매매(억 원), 최근 60거래일 <span class="t3">5년 하루 최대 ${Fd.top[1].toLocaleString('en-US')}억(${Fd.top[0].slice(2, 4)}/${md(Fd.top[0])}). 5일 평균 상위 10% 선 ${Math.round(Fd.p90)}억</span></div>` +
        ubars(Fd.days.map(x => x[0]), Fd.days.map(x => x[1]), { h: 170, every: 10, unit: '억', line: [Fd.p50, '5일 평균 5년 중앙값'] }) + `</div>` : '';
      const kqRange = Q ? `<div class="f-mini" style="margin-top:10px">코스닥 신용잔고 5년 범위 <span class="t3">(조 원. 코스닥 시가총액 자료가 없어 금액 위치라 주가 영향이 섞여 있다)</span></div>` +
        rng(Q.lo, Q.hi, (Q.now - Q.lo) / (Q.hi - Q.lo) * 100, '#7fb6f0').replace('1년 최저', '5년 최저') : '';
      credit = card('개인 빚은 과열인가', `(코스피 ${K.ratio != null ? `시가총액의 ${K.ratio.toFixed(2)}%` : `${K.now.toFixed(1)}조`}, 반대매매 5일 평균 ${Fd ? Math.round(Fd.avg5) + '억' : '–'})`,
        `금융투자협회 종합통계(영업일 하루 뒤라 ${md(Cr.asOf)}까지). 신용잔고 = 개인이 증권사 돈을 빌려 산 주식 금액, 반대매매 = 빌린 돈이나 미수금을 못 갚아 증권사가 강제로 판 금액`, Cr.chip,
        `<div class="fl-role"><b>무엇을 보나.</b> 빚이 많이 쌓인 장은 떨어질 때 반대매매가 매도를 키운다. 외국인 수급이 같아도 하락 폭이 달라진다. 기준은 자료가 있는 5년 안의 자리</div>` +
        tiles + `<div class="fl-two" style="margin-top:10px">${ratioChart}${forcedChart}</div>` + kqRange, Cr.insight);
    }

    const E = D.etf;
    let etf = '';
    if (E) {
      const tl = (l, v) => `<div class="d-tile"><div class="lb">${l}</div><div class="vl ${v > 0 ? 'up' : 'dn'}">${sg(v, Math.abs(v) >= 100 ? 0 : 1)}억$</div></div>`;
      const cf = E.cum.FOREIGN, ce = E.cum.ETF;
      let cmp = '';
      if (cf && ce) {
        const fm = new Map(cf.dates.map((d, i) => [d, cf.values[i]])), em = new Map(ce.dates.map((d, i) => [d, ce.values[i]]));
        const ds = [...new Set([...cf.dates, ...ce.dates])].sort(); let a = null, b = null; const va = [], vb = [];
        for (const d of ds) { a = fm.get(d) ?? a; b = em.get(d) ?? b; va.push(a); vb.push(b); }
        cmp = `<div><div class="f-mini">1년 누적 비교 <span class="t3">(조 원, ETF는 그날 환율로 환산)</span></div>` +
          `<div class="fl-lg" style="margin:4px 0"><span><i style="background:${BLUE}"></i>해외 ETF</span><span><i style="background:${DN}"></i>외국인 현물 순매수</span></div>` +
          lines(ds, [{ color: BLUE, values: vb }, { color: DN, values: va }], { h: 190, unit: '조' }) + `</div>`;
      }
      etf = card('해외 ETF로 들어오는 돈', `(최근 5거래일 ${sg(E.week, 2)}억$, ${E.streakWeeks}주 연속 ${E.streakUp ? '유입' : '유출'})`,
        `미국 상장 한국 ETF(EWY)와 신흥국 ETF(EEM, IEMG)의 한국 몫으로 새로 들어온 돈 = 주식 수 변화 × 기준가 × 한국 비중. iShares 3개 기준 EPFR 대용이고 미국 날짜라 ${md(E.asOf)}까지`, E.chip,
        `<div class="fl-role"><b>무엇을 보나.</b> 지수를 통째로 사는 해외 패시브 자금이 한국에 돈을 넣는지 빼는지. 종목을 골라 사고파는 외국인 현물보다 느리고, 방향이 바뀌면 오래 간다</div>` +
        `<div class="fl-two"><div><div class="d-tiles" style="grid-template-columns:repeat(4,1fr)">${tl('5일', E.sum5)}${tl('20일', E.sum20)}${tl('60일', E.sum60)}${tl('1년', E.sum250)}</div>` +
        `<div class="f-mini" style="margin-top:10px">하루 유입(억$), 최근 10거래일 <span class="t3">(0은 그날 ETF 주식 수 변화 없음)</span></div>${bars(E.days.map(x => x[0]), E.days.map(x => x[1]), { h: 110, hl: true, every: 1, colors: [BLUE, DN] })}` +
        `<div class="f-mini" style="margin-top:10px">주별 유입(억$), 최근 26주 <span class="t3">(막대 하나가 한 주, 날짜는 그 주 마지막 거래일)</span></div>${bars(E.weeks.map(x => x[2] || x[0]), E.weeks.map(x => x[1]), { h: 140, hl: true, every: 5, colors: [BLUE, DN] })}</div>${cmp}</div>`, E.insight);
    }

    return Fr.sec('2층 근거: 수급') + `<div class="fl-two">${foreign}${shorts}</div>${credit}${etf}`;
  }

  function render(F, D, CH) {
    const t = top(F, D, CH);
    return t.html + chartCard(CH) + flowCards(D);
  }

  const api = { render, verdict };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlowView = api;
})(this);
