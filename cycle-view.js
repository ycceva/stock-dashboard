// 2 경기와 밸류 탭 그리기 (시안 15판, docs/구성안/2026-12-04_경기밸류_시안.html)
// 계산은 cycle-core.js(CycleCore.build 결과 C), 틀은 frame.js. 1층 판정 → 2층 근거 카드 셋. 3층 원래 차트는 index.html에 그대로.
// g = 주간의견 body.grades["2"] { v, tone, why, so, up, dn } (없으면 자동 문장)
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const { C: K, sc, path, T, svg, hline, dot, fmt, esc } = F;
  const sgn0 = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v));

  // ── 1층 그림 ──
  // 코스피와 두 묶음의 기준 범위
  function kospiLine(Yd) {
    const lo = Math.min(Yd.body[0], Yd.kospi), hi = Math.max(Yd.earn[1], Yd.kospi);
    const a = Math.floor(lo * 0.85 / 500) * 500, z = Math.ceil(hi * 1.08 / 500) * 500, l = 10, r = 320, X = v => sc(v, a, z, l, r);
    let o = `<line x1="${l}" y1="44" x2="${r}" y2="44" stroke="${K.line2}" stroke-width="6" stroke-linecap="round"/>`;
    for (const [rg, col, nm] of [[Yd.body, K.tx2, '몸집으로 보면'], [Yd.earn, K.orange, '버는 돈으로 보면']]) {
      const x0 = X(rg[0]), x1 = Math.max(X(rg[1]), x0 + 4), cx = (x0 + x1) / 2;
      o += `<rect x="${x0.toFixed(1)}" y="37" width="${(x1 - x0).toFixed(1)}" height="14" rx="3" fill="${col}" opacity=".6"/>`;
      o += T(cx, 70, nm, { size: 11, weight: 800, fill: col === K.orange ? K.orange : K.tx, anchor: 'middle' }) + T(cx, 85, `${fmt(rg[0])}~${fmt(rg[1])}`, { size: 11, fill: K.tx2, anchor: 'middle' });
    }
    const x = X(Yd.kospi);
    o += `<path d="M${(x - 8).toFixed(1)} 22 L${(x + 8).toFixed(1)} 22 L${x.toFixed(1)} 36 Z" fill="${K.tx}"/>` + T(x, 15, `지금 ${fmt(Yd.kospi)}`, { size: 13, weight: 800, fill: K.tx, anchor: 'middle' });
    return svg(330, 100, o);
  }

  // ── 2층 ──
  // 문남중 칸: 영상 표 9줄 점검표(줄마다 흐름 미니 차트) + 경고가 어느 쪽에 몰렸나 한 줄
  const crashTable = (rows, ph) => `<div class="cy-cty cy-roomy"><div class="cy-ctyh">미국 증시 급락 조건 점검</div>${F.checklist(rows.map((r, i) => ({ ...r, sep: i > 0 && r.side !== rows[i - 1].side })))}` +
    (ph ? `<div class="f-ql cy-read">${esc(ph.text)}</div>` : '') + `</div>`;
  // 방향 카드 차트(2023년부터, 마지막 값 표시)
  function dirChart(D, kind) {
    const W = 380, l = 30, r = 310, t = 14, b = 146, s = D.series, v = s.map(x => x[1]);
    const base = kind === 'ex' ? null : 100, col = { kr: K.tx, us: '#7fb0ff', ex: K.up, ns: K.dn }[kind];
    const lo = Math.min(...v, base ?? 0), hi = Math.max(...v, base ?? -Infinity), pad = (hi - lo) * 0.12;
    const a = kind === 'ex' ? 0 : lo - pad, z = hi + pad, X = i => sc(i, 0, v.length - 1, l, r), Y = x => sc(x, a, z, b, t);
    let o = '', xe, ye;
    if (base != null) o += hline(l, r, Y(base), { stroke: K.line2, dash: true }) + T(l - 5, Y(base) + 4, String(base), { size: 10, anchor: 'end' });
    if (kind === 'ex') {
      const bw = (r - l) / v.length;
      v.forEach((x, i) => { o += `<rect x="${(l + i * bw + 1).toFixed(1)}" y="${Y(x).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${(Y(0) - Y(x)).toFixed(1)}" rx="1.5" fill="${col}" opacity="${i === v.length - 1 ? 0.9 : 0.5}"/>`; });
      for (const g of [20, 40, 60]) if (g < z) o += T(l - 5, Y(g) + 4, String(g), { size: 10, anchor: 'end' });
      xe = l + (v.length - 0.5) * bw; ye = Y(v.at(-1));
    } else {
      const xs = v.map((_, i) => X(i));
      o += `<path d="${path(xs, v.map(Y))}" fill="none" stroke="${col}" stroke-width="2.4"/>`;
      xe = xs.at(-1); ye = Y(v.at(-1));
      const im = v.indexOf(Math.max(...v));
      if (im < v.length - 2) o += `<circle cx="${xs[im].toFixed(1)}" cy="${Y(v[im]).toFixed(1)}" r="3.5" fill="${col}" opacity=".7"/>` + T(xs[im], Y(v[im]) - 7, `꼭대기 ${F.ymLabel(s[im][0])}`, { fill: K.tx2, anchor: 'middle' });
    }
    const f = kind === 'ex' ? `${v.at(-1).toFixed(1)}억$` : kind === 'us' ? v.at(-1).toFixed(2) : v.at(-1).toFixed(1);
    o += dot(xe, ye, 4.5, col, true) + T(xe + 8, ye + 4, f, { size: 12, weight: 800, fill: col });
    s.forEach((x, i) => { if (x[0].slice(5, 7) === '01' && (i === 0 || s[i - 1][0].slice(5, 7) !== '01')) o += T(kind === 'ex' ? l + (i + 0.5) * (r - l) / v.length : X(i), 162, x[0].slice(0, 4), { size: 10, anchor: 'middle' }); });
    return svg(W, 166, o);
  }
  const dcard = (title, D, kind, line) => `<div class="cy-dc"><div class="cy-dch"><b>${esc(title)}</b>${F.chip(D.chip, D.tone)}</div>${dirChart(D, kind)}<div class="cy-dcl">${esc(line)}</div></div>`;

  // 다섯 잣대 표
  function yardTable(Yd) {
    let h = `<table class="f-t num cy-yt"><tr><th></th><th>무엇에 비해</th><th>지금</th><th>기준</th><th>기준대로면 코스피</th><th>지금 ${fmt(Yd.kospi)}은</th></tr>`;
    for (const r of Yd.rows) {
      const col = r.group === 'body' ? K.tx2 : K.orange;
      h += `<tr><td><span class="cy-gtag" style="color:${col};border-color:${col}">${esc(r.groupName)}</span></td>` +
        `<td><b>${esc(r.name)}</b> <span class="t3 f-sm">${esc(r.how)}</span></td><td>${esc(r.now || '')}</td>` +
        `<td>${esc(r.std)} <span class="t3 f-sm">${esc(r.note)}</span></td><td class="cy-fair">${fmt(r.fair)}</td>` +
        `<td>${F.chip(`${r.cheap ? '싸다' : '비싸다'} ${Math.abs(Math.round(r.gapPct))}%`, r.cheap ? 'up' : 'dn')}</td></tr>`;
    }
    return h + '</table>';
  }
  // 코스피와 두 묶음의 기준 범위(최근 2년, 월말)
  function fairChart(Yd) {
    const from = new Date(Date.parse(Yd.asOf) - 730 * 864e5).toISOString().slice(0, 7);
    const rows = Yd.hist.filter(x => x.d.slice(0, 7) >= from), W = 1000, l = 50, r = 860, t = 14, b = 230;
    const all = rows.flatMap(x => [x.k, ...Object.values(x.f)]), a = Math.floor(Math.min(...all) * 0.9 / 1000) * 1000, z = Math.ceil(Math.max(...all) * 1.05 / 1000) * 1000;
    const X = i => sc(i, 0, rows.length - 1, l, r), Y = v => sc(v, a, z, b, t), xs = rows.map((_, i) => X(i));
    let o = '';
    for (let v = a; v <= z; v += 2000) o += hline(l, r, Y(v)) + T(l - 5, Y(v) + 4, fmt(v), { size: 10, anchor: 'end' });
    const band = (keys, col) => {
      const lo = rows.map(x => Math.min(...keys.map(k => x.f[k]))), hi = rows.map(x => Math.max(...keys.map(k => x.f[k])));
      o += `<path d="M${xs.map((x, i) => `${x.toFixed(1)} ${Y(hi[i]).toFixed(1)}`).join(' L')} L${xs.map((x, i) => `${x.toFixed(1)} ${Y(lo[i]).toFixed(1)}`).reverse().join(' L')} Z" fill="${col}" opacity=".35"/>`;
      return [lo.at(-1), hi.at(-1)];
    };
    const B = band(['GDP', 'M2', 'PBR'], K.tx2), E = band(['EXP', 'PER'], K.orange);
    o += `<path d="${path(xs, rows.map(x => Y(x.k)))}" fill="none" stroke="${K.tx}" stroke-width="2.6"/>`;
    const xe = xs.at(-1) + 8, kN = rows.at(-1).k;
    o += dot(xs.at(-1), Y(kN), 4, K.tx) + T(xe, Y(kN) + 4, `코스피 ${fmt(kN)}`, { size: 11.5, weight: 800, fill: K.tx });
    o += T(xe, Y(E[1]) + 8, '버는 돈으로', { size: 11.5, weight: 800, fill: K.orange }) + T(xe, Y(E[1]) + 22, `${fmt(E[0])}~${fmt(E[1])}`, { size: 11, fill: K.orange });
    o += T(xe, Y(B[1]) + 16, '몸집으로', { size: 11.5, weight: 800, fill: K.tx2 }) + T(xe, Y(B[1]) + 30, `${fmt(B[0])}~${fmt(B[1])}`, { size: 11, fill: K.tx2 });
    const im = rows.reduce((m, x, i) => (x.k > rows[m].k ? i : m), 0);
    if (im < rows.length - 2) o += T(xs[im], Y(rows[im].k) - 8, `${+rows[im].d.slice(5, 7)}월 ${fmt(rows[im].k)}`, { size: 11, fill: K.tx, anchor: 'middle' });
    rows.forEach((x, i) => { const m = x.d.slice(5, 7); if (m === '01' || m === '07') o += T(xs[i], 250, F.ymLabel(x.d), { size: 10, anchor: 'middle' }); });
    return svg(W, 256, o);
  }
  // 잣대별 긴 차트(2005년부터, 로그). 흰 선 코스피, 색 선 그 잣대의 기준대로면 코스피
  function yardChart(Yd, y) {
    const rows = Yd.hist, W = 440, l = 34, r = 360, t = 10, b = 296, col = y.group === 'body' ? K.tx2 : K.orange;
    const a = Math.log(800), z = Math.log(12000), X = i => sc(i, 0, rows.length - 1, l, r), Y = v => sc(Math.log(Math.max(800, Math.min(v, 12000))), a, z, b, t);
    const xs = rows.map((_, i) => X(i)), k = rows.map(x => x.k), f = rows.map(x => x.f[y.key]);
    let o = '';
    for (const v of [1000, 2000, 4000, 8000]) o += hline(l, r, Y(v)) + T(l - 4, Y(v) + 4, `${v / 1000}천`, { size: 10, anchor: 'end' });
    for (let i = 1; i < rows.length; i++) o += `<path d="M${xs[i - 1].toFixed(1)} ${Y(k[i - 1]).toFixed(1)} L${xs[i].toFixed(1)} ${Y(k[i]).toFixed(1)} L${xs[i].toFixed(1)} ${Y(f[i]).toFixed(1)} L${xs[i - 1].toFixed(1)} ${Y(f[i - 1]).toFixed(1)} Z" fill="${k[i] > f[i] ? K.dn : K.up}" opacity=".25"/>`;
    o += `<path d="${path(xs, f.map(Y))}" fill="none" stroke="${col}" stroke-width="2.4"/><path d="${path(xs, k.map(Y))}" fill="none" stroke="${K.tx}" stroke-width="1.8"/>`;
    const yk = Y(k.at(-1)), yf = Y(f.at(-1));
    let lk = yk, lf = yf;
    if (Math.abs(lk - lf) < 26) { const m = (lk + lf) / 2; [lk, lf] = yk < yf ? [m - 13, m + 13] : [m + 13, m - 13]; }
    const x = xs.at(-1);
    o += dot(x, yf, 4.5, col) + dot(x, yk, 4.5, K.tx, true);
    o += T(x + 10, lk - 1, '지금', { size: 11.5, weight: 800, fill: K.tx }) + T(x + 10, lk + 12, fmt(k.at(-1)), { size: 11.5, weight: 800, fill: K.tx });
    o += T(x + 10, lf - 1, y.std, { size: 11.5, weight: 800, fill: col }) + T(x + 10, lf + 12, fmt(f.at(-1)), { size: 11.5, weight: 800, fill: col });
    rows.forEach((x2, i) => { if (x2.d.slice(5, 7) === '01' && +x2.d.slice(0, 4) % 5 === 0 && (i === 0 || rows[i - 1].d.slice(0, 4) !== x2.d.slice(0, 4))) o += T(xs[i], 312, x2.d.slice(0, 4), { size: 10, anchor: 'middle' }); });
    const R = Yd.rows.find(q => q.key === y.key);
    return `<div class="cy-m5c"><div class="cy-m5h"><b>${esc(y.name)}</b> <span class="t3 f-sm">${esc(y.how)} ${esc(y.std)}</span>` +
      `${F.chip(`${R.cheap ? '싸다' : '비싸다'} ${Math.abs(Math.round(R.gapPct))}%`, R.cheap ? 'up' : 'dn')}</div>${svg(W, 318, o)}</div>`;
  }
  function yardCharts(Yd) {
    const Y = k => Yd.rows.find(r => r.key === k);
    const guide = `<div class="cy-m5c cy-guide"><div><b>읽는 법</b><br>흰 점(지금)이 색 점(기준: 추세나 중앙값)보다 위면 비싸고, 아래면 싸다. 붉은 칠은 비싼 구간, 초록 칠은 싼 구간이다.</div>` +
      `<div><b>몸집 잣대</b>는 2007년, 2011년 무렵에도 붉게 벗어났다가 주가가 내리며 돌아왔다.</div>` +
      `<div><b class="cy-or">버는 돈 잣대</b>(아래 두 개)는 이익과 수출이 늘면 색 선이 올라간다. 회사 이익 잣대는 이익이 줄 때마다 붉게 바뀌어(2015, 2019, 2023년) 흔들림이 가장 크다.</div></div>`;
    return `<div class="f-mini t2">몸집 잣대</div><div class="cy-m5">${['GDP', 'M2', 'PBR'].map(k => yardChart(Yd, Y(k))).join('')}${guide}</div>` +
      `<div class="f-mini cy-or" style="margin-top:12px">버는 돈 잣대</div><div class="cy-m5">${['EXP', 'PER'].map(k => yardChart(Yd, Y(k))).join('')}</div>`;
  }

  // ── 쪽 전체 ──
  // fail = 못 받은 자료 이름 목록, top = 두 사람 칸 위에 넣을 HTML(AI 트래커, ai-tracker.js)
  // 1층: 판정 한 줄 → AI 트래커(사용자 12/5) → 두 사람 나란히(왼쪽 김영익 방향 차트 넷과 코스피는 비싼가, 오른쪽 문남중 급락 조건 점검 9줄)
  // (판단 틀 설명, 1층 뜻, 늘릴 때와 줄일 때, 그래서는 사용자 12/5 지움. meaning.cycle과 rules는 DASH_SNAPSHOT에만 남김)
  // 2층: 적정 코스피 다섯 잣대. 3층 원래 차트는 index.html
  function render(C, g, gSrc, fail, top = '') {
    const D = C.direction, Yd = C.yard, wait = '<div class="f-wait">자료를 받지 못했습니다</div>';
    const head = g?.why || C.verdict?.why || '자료를 불러오는 중입니다';
    const dirs = [D.krLead && dcard('한국 선행지수 순환변동치', D.krLead, 'kr', `${D.krLead.text}. 구성지표에 코스피가 들어 있어 주가 급락이 섞인 몫이 있다`),
      D.exports && dcard('일평균 수출', D.exports, 'ex', D.exports.text),
      D.usLead && dcard('미국 선행지수 (OECD)', D.usLead, 'us', `${D.usLead.text}. 미국이 꺾이면 한국 수출이 뒤따른다`),
      D.news && dcard('뉴스심리 (3개월 평균)', D.news, 'ns', `${D.news.text}. 선행지수보다 약 3개월 앞선다`)].filter(Boolean).join('') || wait;
    const colh = (who, q, c, sub) => `<div class="cy-colh"><div><b>${who}</b>${q ? ` <span class="cy-colq">${q}</span>` : ''}<div class="t3 f-sm">${sub}</div></div>${c ? F.chip(c.chip, c.tone) : ''}</div>`;
    const price = `<div class="cy-price">${colh('코스피는 비싼가', '', C.price, '잣대 다섯 개의 기준대로면 코스피 몇인가. 계산은 아래 2층')}` +
      (Yd ? `${kospiLine(Yd)}<div class="f-ql">${esc(C.price.text)}</div>` : wait) + '</div>';
    const body = top + `<div class="cy-two">` +
      `<div class="cy-col">${colh('김영익', '빨라지나 느려지나', C.speed, '선행지수가 오르면 비중을 늘리고, 꺾이면 줄인다. 2023년부터')}<div class="cy-d4">${dirs}</div>${price}</div>` +
      `<div class="cy-col cy-mn">${colh('문남중', '확장인가 침체인가', C.phase, '대신증권 2026년 11월 영상의 표 9줄 그대로. 위 다섯 줄은 긴축과 밸류 쪽, 아래 넷은 침체 쪽. 붉은 점선이 경보선')}${crashTable(C.checks, C.phase)}</div></div>`;
    let h = F.hero({
      head, headSrc: g?.why ? gSrc : '자동 문장: 숫자 규칙으로 씀. 이번 주 의견이 쓰면 그 문장으로 바뀜',
      body,
    });
    if (fail?.length) h += `<div class="f-warn">받지 못한 자료: ${esc(fail.join(', '))}. 그 칸은 비어 있습니다</div>`;
    h += F.sec('2층 근거', '가격: 잣대 다섯 개의 계산과 긴 흐름');

    if (Yd) {
      h += F.card({ title: '적정 코스피는 어디인가', small: '잣대 다섯 개', chip: [Yd.chip, Yd.tone],
        sub: `잣대마다 "기준대로면 코스피가 몇이어야 하나"를 구해 지금 ${fmt(Yd.kospi)}(${+Yd.asOf.slice(5, 7)}/${+Yd.asOf.slice(8)})과 견준다. 몸집 잣대는 크기에 비해, 버는 돈 잣대는 벌이에 비해 비싼지 본다`,
        body: `<div class="cy-std"><b>기준은 둘이다.</b> <b>추세</b>(경제 규모, 시중 돈, 수출): 이 비율들은 자본시장이 커지며 해마다 조금씩 올라서, 2003년 이후 오른 길을 직선으로 긋고 그 위의 지금 값을 기준으로 삼는다. <b>중앙값</b>(PBR, PER): 길게 보면 오르는 흐름이 없어 줄 세운 한가운데 값을 쓴다. 이익이 바닥일 때 튀는 PER(2001년 51배)에 끌려가지 않게 평균 대신 쓴다.</div>` +
          yardTable(Yd) + `<div class="f-mini" style="margin-top:14px">코스피와 두 묶음의 기준 범위 (최근 2년, 월말)</div>${fairChart(Yd)}` +
          `<div class="f-mini" style="margin-top:14px">잣대별로 길게 보면 <span class="t3">2005년부터, 세로축 로그 눈금(같은 % 차이는 같은 높이). 흰 선 = 코스피, 색 선 = 그 잣대의 기준대로면 코스피</span></div>${yardCharts(Yd)}`,
        mean: C.meaning.price });
    }
    return h;
  }

  const api = { render, kospiLine, dirChart, fairChart, yardChart };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CycleView = api;
})(this);
