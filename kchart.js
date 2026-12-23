// 3 수급과 차트 탭의 코스피 차트 그리기 (시안 4판 docs/구성안/시안_스크립트/수급차트/chart.js에서 옮김)
// 일봉과 주봉, 기간 선택, 이동평균선(5, 20, 60, 120), 볼린저밴드(20, 2), 거래량, 외국인과 기관 순매수, RSI(14), MACD OSC(12, 26, 9).
// 계산은 chart-core.js(ChartCore.calc). KChart.mount(el, { day: S, week: SW, kq: 코스닥 일봉 S })
// 코스닥(12/23 사용자)은 투자자별 자료가 없어 외국인, 기관 칸 없이 일봉만 그린다
(function (root) {
  const UP = '#22c55e', DN = '#ef5350', GOLD = '#f2c94c', BLUE = '#4f8ff7', VIO = '#b48cff', WHITE = '#e8edf7';
  const MAS = [[5, WHITE], [20, GOLD], [60, BLUE], [120, VIO]];

  // ── 그리기 ──
  const W = 1300, L = 58, R = 74;
  const PANELS = [
    { k: 'price', h: 290 }, { k: 'vol', h: 52, t: '거래량' }, { k: 'f', h: 84, t: '외국인 순매수(조 원)' }, { k: 'i', h: 84, t: '기관 순매수(조 원)' },
    { k: 'rsi', h: 100, t: 'RSI(14)' }, { k: 'osc', h: 96, t: 'MACD OSC(12, 26, 9)' },
  ];
  const GAP = 20;
  const fmt = (v, d = 0) => (v == null ? '–' : v.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d }));
  const sgn = v => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v)));
  const jo = v => (v / 1e4).toFixed(v >= 1e5 ? 0 : 1) + '조'; // 억 원 → 조 원
  const line = (xs, ys, col, w = 1.3, dash = '') => {
    const p = []; xs.forEach((x, k) => { if (ys[k] != null) p.push(`${x.toFixed(1)},${ys[k].toFixed(1)}`); });
    return p.length ? `<polyline fill="none" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} points="${p.join(' ')}"/>` : '';
  };
  function niceStep(span, n) { const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => span / s <= n) || p * 10; }

  function draw(S, from, weekly) {
    const panels = S.noFlow ? PANELS.filter(p => p.k !== 'f' && p.k !== 'i') : PANELS;
    const n = S.c.length - from, cw = (W - L - R) / n, X = k => L + cw * (k + 0.5), bw = Math.max(1, cw * 0.64);
    const idx = [...Array(n).keys()].map(k => from + k), xs = idx.map((_, k) => X(k));
    let y0 = 8, o = [];
    const H = panels.reduce((s, p) => s + p.h + GAP, 0) + 14;
    o.push(`<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block" class="kc-svg">`);
    for (const P of panels) {
      const top = y0 + (P.t ? 14 : 0), h = P.h - (P.t ? 14 : 0);
      if (P.t) o.push(`<text x="${L}" y="${y0 + 9}" font-size="11.5" font-weight="700" fill="#a9b4c9">${P.t}</text>`);
      let lo, hi, Y;
      if (P.k === 'price') {
        const vals = []; idx.forEach(i => { vals.push(S.h[i], S.l[i]); [S.bbHi[i], S.bbLo[i], ...MAS.map(([m]) => S.ma[m][i])].forEach(x => x != null && vals.push(x)); });
        lo = Math.min(...vals); hi = Math.max(...vals); const pad = (hi - lo) * 0.03; lo -= pad; hi += pad;
        Y = v => top + (hi - v) / (hi - lo) * h;
        const st = niceStep(hi - lo, 6);
        for (let v = Math.ceil(lo / st) * st; v < hi; v += st) o.push(`<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#1b2740"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" font-size="10.5" fill="#6f7c96" text-anchor="end">${fmt(v)}</text>`);
        const hiP = [], loP = [];
        idx.forEach((i, k) => { if (S.bbHi[i] != null) { hiP.push(`${X(k).toFixed(1)},${Y(S.bbHi[i]).toFixed(1)}`); loP.unshift(`${X(k).toFixed(1)},${Y(S.bbLo[i]).toFixed(1)}`); } });
        if (hiP.length) o.push(`<polygon points="${hiP.concat(loP).join(' ')}" fill="${BLUE}" fill-opacity=".07"/>`);
        o.push(line(xs, idx.map(i => (S.bbHi[i] == null ? null : Y(S.bbHi[i]))), BLUE, 1, '3 3'), line(xs, idx.map(i => (S.bbLo[i] == null ? null : Y(S.bbLo[i]))), BLUE, 1, '3 3'));
        idx.forEach((i, k) => {
          const col = S.c[i] >= S.o[i] ? UP : DN, y1 = Y(Math.max(S.o[i], S.c[i])), y2 = Y(Math.min(S.o[i], S.c[i]));
          o.push(`<line x1="${X(k).toFixed(1)}" x2="${X(k).toFixed(1)}" y1="${Y(S.h[i]).toFixed(1)}" y2="${Y(S.l[i]).toFixed(1)}" stroke="${col}"/><rect x="${(X(k) - bw / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, y2 - y1).toFixed(1)}" fill="${col}"/>`);
        });
        for (const [m, col] of MAS) {
          const ys = idx.map(i => (S.ma[m][i] == null ? null : Y(S.ma[m][i])));
          o.push(line(xs, ys, col, m === 5 ? 1 : 1.4));
          const last = S.ma[m][idx[n - 1]];
          if (last != null) o.push(`<text x="${W - R + 5}" y="${(Y(last) + 4).toFixed(1)}" font-size="10.5" font-weight="700" fill="${col}">${weekly ? m + '주' : m + '일'}</text>`);
        }
      } else if (P.k === 'vol') {
        hi = Math.max(...idx.map(i => S.v[i])); Y = v => top + h - v / hi * h;
        idx.forEach((i, k) => o.push(`<rect x="${(X(k) - bw / 2).toFixed(1)}" y="${Y(S.v[i]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(top + h - Y(S.v[i])).toFixed(1)}" fill="${S.c[i] >= S.o[i] ? UP : DN}" fill-opacity=".5"/>`));
      } else if (P.k === 'f' || P.k === 'i') {
        // 하루 큰 값 하나에 막대가 다 눌리지 않게, 큰 쪽 5%를 빼고 눈금을 잡는다. 넘치는 막대는 끝에서 자르고 점을 찍는다
        const a = idx.map(i => S[P.k][i]), abs = a.filter(x => x != null).map(Math.abs).sort((x, y) => x - y);
        const m = Math.max(1, (abs[Math.floor(abs.length * 0.95)] ?? 1) * 1.3);
        Y = v => top + h / 2 - Math.max(-m, Math.min(m, v)) / m * (h / 2);
        o.push(`<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="#2c3d60"/>`);
        a.forEach((v, k) => {
          if (v == null) return;
          o.push(`<rect x="${(X(k) - bw / 2).toFixed(1)}" y="${Math.min(Y(v), Y(0)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.6, Math.abs(Y(v) - Y(0))).toFixed(1)}" fill="${v >= 0 ? UP : DN}" fill-opacity=".8"/>`);
          if (Math.abs(v) > m) o.push(`<circle cx="${X(k).toFixed(1)}" cy="${(v > 0 ? top - 2 : top + h + 2).toFixed(1)}" r="2" fill="${v >= 0 ? UP : DN}"/>`);
        });
        o.push(`<text x="${L - 6}" y="${top + 9}" font-size="10.5" fill="#6f7c96" text-anchor="end">+${jo(m)}</text><text x="${L - 6}" y="${Y(0) + 4}" font-size="10.5" fill="#6f7c96" text-anchor="end">0</text><text x="${L - 6}" y="${top + h}" font-size="10.5" fill="#6f7c96" text-anchor="end">−${jo(m)}</text>`);
        const lv = a[n - 1]; if (lv != null) o.push(`<text x="${W - R + 5}" y="${(Y(lv) + 4).toFixed(1)}" font-size="10.5" font-weight="700" fill="${lv >= 0 ? UP : DN}">${lv >= 0 ? '+' : '−'}${jo(Math.abs(lv))}</text>`);
        if (a.some(x => x == null)) o.push(`<text x="${L + 4}" y="${top + h - 2}" font-size="10" fill="#6f7c96">자료 없는 기간 있음</text>`);
      } else if (P.k === 'rsi') {
        Y = v => top + (100 - v) / 100 * h;
        o.push(`<rect x="${L}" y="${Y(70)}" width="${W - L - R}" height="${Y(30) - Y(70)}" fill="#4f8ff7" fill-opacity=".05"/>`);
        for (const v of [30, 50, 70]) o.push(`<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#2c3d60" stroke-dasharray="3 3"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="10" fill="#6f7c96" text-anchor="end">${v}</text>`);
        o.push(line(xs, idx.map(i => (S.rsi[i] == null ? null : Y(S.rsi[i]))), '#e8edf7', 1.4));
        const rv = S.rsi[idx[n - 1]]; if (rv != null) o.push(`<text x="${W - R + 5}" y="${(Y(rv) + 4).toFixed(1)}" font-size="10.5" font-weight="700" fill="#e8edf7">${rv.toFixed(0)}</text>`);
      } else if (P.k === 'osc') {
        // OSC 막대만 그린다. MACD선과 시그널선을 같이 그리면 눈금이 선에 맞춰져 막대가 납작해진다
        const m = Math.max(...idx.map(i => Math.abs(S.osc[i])));
        Y = v => top + h / 2 - v / m * (h / 2);
        o.push(`<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="#2c3d60"/>`);
        idx.forEach((i, k) => { const v = S.osc[i]; o.push(`<rect x="${(X(k) - bw / 2).toFixed(1)}" y="${Math.min(Y(v), Y(0)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.6, Math.abs(Y(v) - Y(0))).toFixed(1)}" fill="${v >= 0 ? UP : DN}" fill-opacity=".75"/>`); });
        const ov = S.osc[idx[n - 1]]; o.push(`<text x="${W - R + 5}" y="${(Y(ov) + 4).toFixed(1)}" font-size="10.5" font-weight="700" fill="${ov >= 0 ? UP : DN}">${sgn(ov)}</text>`);
      }
      y0 += P.h + GAP;
    }
    // 아래 날짜: 일봉은 달이 바뀔 때, 주봉은 분기가 바뀔 때
    let last = '';
    idx.forEach((i, k) => {
      const d = S.d[i], key = weekly ? d.slice(0, 4) + Math.floor((+d.slice(5, 7) - 1) / 3) : d.slice(0, 7);
      if (key !== last && k > 0) { o.push(`<line x1="${X(k)}" x2="${X(k)}" y1="8" y2="${y0 - GAP}" stroke="#16223a"/><text x="${X(k)}" y="${y0 - 4}" font-size="10.5" fill="#6f7c96" text-anchor="middle">${d.slice(2, 4)}/${d.slice(5, 7)}</text>`); }
      last = key;
    });
    o.push(`<line class="kc-x" x1="0" x2="0" y1="8" y2="${y0 - GAP}" stroke="#a9b4c9" stroke-opacity=".5" visibility="hidden"/>`);
    o.push(`<rect class="kc-hit" x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent"/></svg>`);
    return { svg: o.join(''), X, cw, from, n };
  }

  const sj = v => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + (Math.abs(v) / 1e4).toFixed(2) + '조');
  function info(S, i, weekly) {
    if (i == null) return '';
    const ch = i > 0 ? (S.c[i] / S.c[i - 1] - 1) * 100 : null;
    const pb = S.bbHi[i] != null ? (S.c[i] - S.bbLo[i]) / (S.bbHi[i] - S.bbLo[i]) : null;
    return `<b>${S.d[i]}${weekly ? ' 주' : ''}</b> 종가 <b>${fmt(S.c[i], 2)}</b> <span class="${ch >= 0 ? 'up' : 'dn'}">${ch == null ? '' : (ch >= 0 ? '+' : '') + ch.toFixed(2) + '%'}</span>
      <span>시 ${fmt(S.o[i])} 고 ${fmt(S.h[i])} 저 ${fmt(S.l[i])}</span>
      ${MAS.map(([m, col]) => `<span style="color:${col}">${m}${weekly ? '주' : '일'} ${fmt(S.ma[m][i])}</span>`).join('')}
      <span>볼린저 %b ${pb == null ? '–' : pb.toFixed(2)}</span><span>RSI ${S.rsi[i] == null ? '–' : S.rsi[i].toFixed(0)}</span><span>OSC ${sgn(S.osc[i])}</span>
      ${S.noFlow ? '' : `<span>외국인 <b class="${S.f[i] >= 0 ? 'up' : 'dn'}">${sj(S.f[i])}</b></span><span>기관 <b class="${S.i[i] >= 0 ? 'up' : 'dn'}">${sj(S.i[i])}</b></span>`}`;
  }

  const PERIODS = { day: [['3개월', 63], ['6개월', 126], ['1년', 250], ['3년', 750]], week: [['1년', 52], ['3년', 156], ['5년', 260]], kq: [['3개월', 63], ['6개월', 126], ['1년', 250]] };
  function mount(el, S) {
    let ix = 'kospi', tf = 'day', per = '6개월';
    if (!S.week) PERIODS.week = null;
    // 코스닥은 일봉만: tf 'kq'로 둔다
    el.innerHTML = `<div class="kc-bar">${S.kq ? '<div class="kc-seg" data-g="ix"><button data-v="kospi">코스피</button><button data-v="kosdaq">코스닥</button></div>' : ''}<div class="kc-seg" data-g="tf"><button data-v="day">일봉</button>${S.week ? '<button data-v="week">주봉</button>' : ''}</div><div class="kc-seg" data-g="per"></div>
      <div class="kc-lg">${MAS.map(([m, c]) => `<span><i style="background:${c}"></i><em data-ma="${m}">${m}일</em></span>`).join('')}<span><i style="background:${BLUE};opacity:.5"></i>볼린저(20, 2)</span></div></div>
      <div class="kc-info"></div><div class="kc-body"></div>`;
    const body = el.querySelector('.kc-body'), inf = el.querySelector('.kc-info'), perBox = el.querySelector('[data-g="per"]');
    const tfBox = el.querySelector('[data-g="tf"]');
    function render() {
      const key = ix === 'kosdaq' ? 'kq' : tf;
      if (!PERIODS[key].some(p => p[0] === per)) per = PERIODS[key][1][0];
      perBox.innerHTML = PERIODS[key].map(([t]) => `<button data-v="${t}" class="${t === per ? 'on' : ''}">${t}</button>`).join('');
      el.querySelectorAll('[data-g="ix"] button').forEach(b => b.classList.toggle('on', b.dataset.v === ix));
      tfBox.style.display = ix === 'kosdaq' ? 'none' : '';
      el.querySelectorAll('[data-g="tf"] button').forEach(b => b.classList.toggle('on', b.dataset.v === tf));
      el.querySelectorAll('[data-ma]').forEach(e => (e.textContent = e.dataset.ma + (key === 'week' ? '주' : '일')));
      const s = S[key], len = PERIODS[key].find(p => p[0] === per)[1], from = Math.max(0, s.c.length - len);
      const g = draw(s, from, key === 'week');
      body.innerHTML = g.svg;
      inf.innerHTML = info(s, s.c.length - 1, key === 'week');
      const svg = body.querySelector('svg'), xl = svg.querySelector('.kc-x');
      svg.addEventListener('mousemove', e => {
        const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, k = Math.round((x - L) / g.cw - 0.5);
        if (k < 0 || k >= g.n) return;
        xl.setAttribute('x1', g.X(k)); xl.setAttribute('x2', g.X(k)); xl.setAttribute('visibility', 'visible');
        inf.innerHTML = info(s, g.from + k, key === 'week');
      });
      svg.addEventListener('mouseleave', () => { xl.setAttribute('visibility', 'hidden'); inf.innerHTML = info(s, s.c.length - 1, key === 'week'); });
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const g = b.parentElement.dataset.g; if (g === 'ix') ix = b.dataset.v; else if (g === 'tf') tf = b.dataset.v; else if (g === 'per') per = b.dataset.v; else return;
      render();
    });
    render();
  }
  root.KChart = { mount };
})(this);
