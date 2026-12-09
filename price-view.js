// 1 물가금리정책 탭 그리기 (시안 docs/구성안/2026-12-03_물가금리_시안.html)
// 계산은 price-core.js(PriceCore.build 결과 P), 틀은 frame.js. 1층 판정과 사슬 → 정부정책(policy-core.js) → 2층 근거 카드 일곱. 지표별 원래 차트(2층 아래)는 index.html.
// 판정 문장은 이 탭 숫자로 쓴 자동 문장(투자의견은 투자의견 탭에만), nextSep = 다음 점도표 FOMC 결정일(캘린더)
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const { C: K, sc, path, T, svg, hline, dot, esc } = F;
  const f1 = v => (v == null ? '–' : v.toFixed(1)), f2 = v => (v == null ? '–' : v.toFixed(2));
  const sg = (v, d = 2) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d));
  const md = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const col = t => K[t] || K.grey;
  const yy = d => `${d.slice(2, 4)}/${d.slice(5, 7)}`;
  const diamond = (x, y, c, s = 6) => `<rect x="${(x - s).toFixed(1)}" y="${(y - s).toFixed(1)}" width="${s * 2}" height="${s * 2}" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})" fill="${c}"/>`;

  // ── 1층 ──
  // 사슬 6칸: 칸마다 이름, 큰 글, 작은 글, 1년 흐름, 한 줄
  function spark(v, c) {
    if (!v || v.length < 2) return '';
    const W = 150, H = 36, lo = Math.min(...v), hi = Math.max(...v), p = (hi - lo) * 0.1 || 0.1;
    const X = i => sc(i, 0, v.length - 1, 3, W - 3), Y = x => sc(x, lo - p, hi + p, H - 3, 4);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" class="f-svg">` +
      `<path d="${path(v.map((_, i) => X(i)), v.map(Y))}" fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function chain(P) {
    const N = P.chain;
    if (!N.length) return '';
    const neq = P.gap != null && Math.abs(P.gap) >= 0.25;
    return `<div class="pr-chain">` + N.map((n, i) => {
      const c = col(n.tone);
      const ar = i === 0 ? '' : `<div class="pr-ar${n.name === '시장 기대' && neq ? ' ne' : ''}">${n.name === '시장 기대' ? (neq ? '≠' : '=') : '→'}</div>`;
      return ar + `<div class="pr-nd"><div class="nh"><i style="background:${c}"></i>${esc(n.no)} ${esc(n.name)}</div>` +
        `<div class="nv" style="color:${c}">${esc(n.big)}</div><div class="ns">${esc(n.sub)}</div>${spark(n.spark, c)}<div class="nt">${esc(n.note)}</div></div>`;
    }).join('') + `</div>`;
  }
  // ② 연준과 ③ 시장의 엇갈림: 지금, 연준 목표, 시장 기대 정점을 한 줄에
  function gapLine(P) {
    const fed = P.fed, m = P.mkt;
    if (!fed || !m) return '';
    const vals = [fed.mid, fed.peak, m.now.peak].filter(x => x != null);
    const a = Math.floor((Math.min(...vals) - 0.15) * 4) / 4, z = Math.ceil((Math.max(...vals) + 0.15) * 4) / 4;
    const X = v => sc(v, a, z, 30, 490);
    let o = `<line x1="20" y1="48" x2="500" y2="48" stroke="${K.line2}" stroke-width="2"/>`;
    for (let t = a; t <= z + 1e-9; t += 0.25) o += T(X(t), 106, t.toFixed(2), { size: 10, anchor: 'middle' });
    if (fed.peak != null) {
      const x0 = X(Math.min(fed.peak, m.now.peak)), x1 = X(Math.max(fed.peak, m.now.peak));
      o += `<rect x="${x0.toFixed(1)}" y="40" width="${(x1 - x0).toFixed(1)}" height="16" fill="${K.mid}" opacity=".18"/>` +
        T((x0 + x1) / 2, 72, `엇갈림 ${sg(P.gap)}%p`, { size: 12, weight: 800, fill: K.mid, anchor: 'middle' });
      o += dot(X(fed.peak), 48, 8, K.info, true) + T(X(fed.peak), 20, `연준 목표 ${f2(fed.peak)}%`, { size: 11.5, weight: 800, fill: K.info, anchor: 'middle' });
    }
    const mc = col(m.chip[1]);
    o += dot(X(fed.mid), 48, 8, K.tx, true) + T(X(fed.mid), 88, `지금 ${f2(fed.mid)}%`, { size: 11.5, weight: 800, fill: K.tx, anchor: 'middle' });
    o += dot(X(m.now.peak), 48, 8, mc, true) + T(X(m.now.peak), 88, `시장 기대 ${f2(m.now.peak)}%`, { size: 11.5, weight: 800, fill: mc, anchor: 'middle' });
    return svg(520, 110, o);
  }
  // ③ 시장 기대 정점: 6개월 전, 3개월 전, 1개월 전, 지금 + 연준 목표 점선
  function peakBars(P) {
    const m = P.mkt, fed = P.fed;
    const bars = [['6개월 전', m.m6], ['3개월 전', m.m3], ['1개월 전', m.m1], ['지금', m.now]].filter(x => x[1]);
    const vals = bars.map(x => x[1].peak).concat(fed?.peak != null ? [fed.peak] : []);
    const a = Math.min(...vals, fed?.mid ?? Infinity) - 0.4, z = Math.max(...vals) + 0.05, Y = v => sc(v, a, z, 74, 14);
    let o = '';
    bars.forEach(([lb, x], i) => {
      const cx = 80 + i * 120, y = Y(x.peak), last = i === bars.length - 1;
      o += `<rect x="${cx - 36}" y="${y.toFixed(1)}" width="72" height="${(74 - y).toFixed(1)}" rx="4" fill="${last ? col(m.chip[1]) : K.grey}" opacity="${last ? 1 : 0.55}"/>` +
        T(cx, y - 5, f2(x.peak), { size: 12, weight: 800, fill: K.tx, anchor: 'middle' }) + T(cx, 92, lb, { anchor: 'middle' });
    });
    if (fed?.peak != null) o += hline(20, 500, Y(fed.peak), { stroke: K.info, dash: true }) + T(22, Y(fed.peak) + 13, `연준 목표 ${f1(fed.peak)}%`, { fill: '#7fb0ff' });
    return svg(520, 96, o);
  }
  // 판정이 바뀌는 신호: 이름, 막대, 지금 → 기준, 상태
  function triggers(P) {
    const row = s => {
      const c = s.tone === 'grey' ? K.grey : col(s.tone);
      const u = s.unit.split(' ')[0];
      return `<div class="pr-tg"><span class="tn">${esc(s.name)}</span><span class="tb"><i style="width:${Math.round(s.prog * 100)}%;background:${c}"></i></span>` +
        `<span class="tv">${esc(`${s.side === 'good' && s.name.includes('꺾임') ? sg(s.cur) : f2(s.cur)}${u} → ${f2(s.thr)}${u}`)}</span><span class="ts" style="color:${c}">${s.st}</span></div>`;
    };
    const g = P.triggers.filter(s => s.side === 'good'), b = P.triggers.filter(s => s.side === 'bad');
    return `<div class="f-mini">판정이 바뀌는 신호 <span class="t3">(막대가 찰수록 기준선에 가까움)</span></div>` +
      (g.length ? `<div class="pr-tgh up">좋아지는 신호</div>${g.map(row).join('')}` : '') +
      (b.length ? `<div class="pr-tgh dn">나빠지는 신호</div>${b.map(row).join('')}` : '');
  }

  // ── 2층 그림 ──
  // ── 물가가 다시 붙나 (12/7 사용자: 지금 얼마, 지난번 얼마, 예상은 얼마였나, 앞으로는이 바로 보이게) ──
  // 지금 수준 색: 3% 이상 빨강, 2.5% 이상 노랑, 그 아래 초록(연준 목표 2%)
  const lvl = v => (v == null ? K.grey : v >= 3 ? K.dn : v >= 2.5 ? K.mid : K.up);
  const pp = v => (v == null ? '–' : `${sg(v)}%p`);
  // 13개월 흐름 작은 선: 2% 점선, 마지막 점
  function spark13(ps) {
    if (!ps?.length) return '';
    const W = 150, H = 40, v = ps.map(x => x[1]), lo = Math.min(2, ...v) - 0.15, hi = Math.max(...v) + 0.15;
    const X = i => sc(i, 0, ps.length - 1, 4, W - 6), Y = x => sc(x, lo, hi, H - 4, 4), c = lvl(v.at(-1));
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="f-svg">` +
      `<line x1="4" x2="${W - 6}" y1="${Y(2).toFixed(1)}" y2="${Y(2).toFixed(1)}" stroke="${K.info}" stroke-dasharray="3 3" opacity=".8"/>` +
      `<path d="${path(ps.map((_, i) => X(i)), v.map(Y))}" fill="none" stroke="${c}" stroke-width="2"/>` + dot(X(ps.length - 1), Y(v.at(-1)), 3.5, c, true) + `</svg>`;
  }
  // 물가 성적표: 줄마다 지금, 지난달에서, 1년 전, 1년 흐름, 최근 석 달 속도, 발표
  function scoreTable(I, rel) {
    const order = ['근원 PCE', '근원 CPI', 'PCE', 'CPI'], rows = order.map(n => I.rows.find(r => r.name === n)).filter(Boolean);
    const relTxt = r => { const x = rel?.[r.rk]; if (!x) return '–'; return [x.last && `지난 ${md(x.last)}`, x.next && `<b>다음 ${md(x.next)}</b> <span class="t3">(${esc(x.nextOf || '')}분)</span>`].filter(Boolean).join('<br>'); };
    return `<div class="pr-stw"><table class="pr-st"><tr><th>지표</th><th>지금 <span class="t3">(전년비)</span></th><th>지난달 → 지금</th><th>1년 전</th><th>1년 흐름 <span class="t3">(점선 2%)</span></th><th>최근 석 달 속도 <span class="t3">(연율)</span></th><th>발표</th></tr>` +
      rows.map(r => {
        const d = r.prev == null ? null : r.yoy - r.prev, spd = r.ann3 > r.yoy + 0.1 ? ['빨라짐', K.dn] : r.ann3 < r.yoy - 0.1 ? ['느려짐', K.up] : ['비슷', K.tx2];
        return `<tr${r.fed ? ' class="fed"' : ''}><td><b>${esc(r.name)}</b>${r.fed ? '<div class="t3">연준이 보는 물가</div>' : r.name === 'CPI' ? '<div class="t3">시장이 먼저 반응</div>' : ''}</td>` +
          `<td><span class="big" style="color:${lvl(r.yoy)}">${f2(r.yoy)}%</span><div class="t3">${+r.ym.slice(5)}월분${r.est ? ' (추정)' : ''}</div></td>` +
          `<td>${f2(r.prev)}% → ${f2(r.yoy)}%<div style="color:${d == null ? K.tx2 : d > 0.02 ? K.dn : d < -0.02 ? K.up : K.tx2}">${d == null ? '' : d > 0.02 ? `${pp(d)} 오름` : d < -0.02 ? `${pp(d)} 내림` : '그대로'}</div></td>` +
          `<td>${r.y1 == null ? '<span class="t3">–</span>' : f2(r.y1) + '%' + (r.y1est ? '<div class="t3 f-sm">(발표 없던 달, 추정)</div>' : '')}</td><td>${spark13(r.spark)}</td>` +
          `<td><b style="color:${spd[1]}">${f1(r.ann3)}% ${spd[0]}</b><div class="t3">전월비 ${sg(r.mom)}%</div></td><td class="rl">${relTxt(r)}</td></tr>`;
      }).join('') + `</table></div>`;
  }
  // 투자의견 일정(sched)에서 그 발표의 예상: ops = market_opinions 최근 것부터. 그 날짜와 이름이 맞는 가장 최근 기록
  function expOf(ops, d, re) {
    for (const o of ops || []) for (const x of o.body?.sched || []) if (x.d === d && re.test(x.t || '') && x.exp) return { exp: x.exp, good: x.good, bad: x.bad, at: o.for_date };
    return null;
  }
  function nextBox(I, rel, ops) {
    const one = (k, name, lastRows) => {
      const x = rel?.[k];
      if (!x) return '';
      const re = new RegExp(k === 'CPI' ? 'CPI' : 'PCE'), nx = x.next && expOf(ops, x.next, re), ls = x.last && expOf(ops, x.last, re);
      const nc = I.nowcast?.[k], core = I.rows.find(r => r.name === (k === 'CPI' ? '근원 CPI' : '근원 PCE'));
      const res = lastRows.map(r => `${r.name} ${sg(r.mom)}%`).join(', ');
      return `<div class="pr-nx"><div class="h"><b>${esc(name)}</b>${x.next ? ` <span class="d">${md(x.next)} 발표</span> <span class="t3">${esc(x.nextOf || '')}분</span>` : ''}</div>` +
        (x.next ? `<div><span class="k">시장 예상</span>${nx ? `${esc(nx.exp)} <span class="t3">(${md(nx.at)} 투자의견 일정)</span>` : '<span class="t3">월가 컨센서스는 아직 없음(보통 발표 1주 전쯤 나옴). 투자의견 일정에 들어오면 여기에 뜬다</span>'}</div>` : '') +
        (x.next && nc ? `<div title="클리블랜드 연은 물가 나우캐스트. 매 영업일 유가, 휘발유값과 지난 물가로 이번 달 물가를 미리 추정하는 모형. 월가 컨센서스와 다를 수 있다"><span class="k">연은 예측</span>${esc(name.split(' ').pop())} 전월비 <b>${f2(nc.head.mom)}%</b>, 근원 <b>${f2(nc.core.mom)}%</b> → 전년비 ${f2(nc.head.yoy)}%, 근원 <b style="color:${lvl(nc.core.yoy)}">${f2(nc.core.yoy)}%</b>` +
          ` <span class="t3">(${md(nc.asOf)}${core ? `, 지금 근원 ${f2(core.yoy)}%${nc.core.yoy - core.yoy >= 0.05 ? '보다 높음' : nc.core.yoy - core.yoy <= -0.05 ? '보다 낮음' : '와 비슷'}` : ''})</span></div>` : '') +
        (nx?.good ? `<div><span class="k up">좋으면</span>${esc(nx.good)}</div>` : '') + (nx?.bad ? `<div><span class="k dn">나쁘면</span>${esc(nx.bad)}</div>` : '') +
        (x.last ? `<div class="t3" style="margin-top:4px"><span class="k">지난 발표</span>${md(x.last)} ${esc(x.lastOf || '')}분 전월비 ${esc(res)}${ls ? `, 그때 예상 ${esc(ls.exp)}` : ''}</div>` : '') + `</div>`;
    };
    const rs = k => I.rows.filter(r => r.rk === k).sort((a, b) => a.name.length - b.name.length);
    return one('CPI', '소비자물가 CPI', rs('CPI')) + one('PCE', '개인소비지출 물가 PCE', rs('PCE'));
  }
  // 앞으로: 근원 PCE 3년 흐름 + 연준 연말 전망(점선) + 목표 2%
  function aheadChart(I) {
    const C = I.rows.find(r => r.name === '근원 PCE');
    const hs = (I.hist || []).map(x => [x[0].slice(0, 7), x[1]]);
    if (!C || !hs.length) return '';
    const pj = (I.proj?.core || []).map(([y, v]) => [`${y}-12`, v]);
    const W = 560, H = 190, l = 40, r = 470, t = 16, b = H - 22;
    const ym2n = ym => +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1, n0 = ym2n(hs[0][0]), n1 = Math.max(ym2n(hs.at(-1)[0]), ...pj.map(x => ym2n(x[0])));
    const vals = [...hs.map(x => x[1]), ...pj.map(x => x[1]), 2], lo = Math.floor(Math.min(...vals) * 2) / 2 - 0.25, hi = Math.ceil(Math.max(...vals) * 2) / 2 + 0.25;
    const X = ym => sc(ym2n(ym), n0, n1, l, r), Y = v => sc(v, lo, hi, b, t), c = lvl(C.yoy);
    let o = '';
    for (let v = Math.ceil(lo * 2) / 2; v <= hi; v += 0.5) o += `<line x1="${l}" x2="${r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${K.line}" opacity=".6"/>` + T(l - 5, Y(v) + 4, `${v}%`, { size: 10, anchor: 'end' });
    o += hline(l, r, Y(2), { stroke: K.info, dash: true }) + T(r + 4, Y(2) + 4, '목표 2%', { fill: '#7fb0ff', size: 11 });
    for (let y = +hs[0][0].slice(0, 4) + 1; y <= +String(n1 / 12 | 0); y++) o += T(X(`${y}-01`), H - 4, String(y), { size: 10.5, anchor: 'middle' });
    const nowX = X(hs.at(-1)[0]);
    o += `<rect x="${nowX.toFixed(1)}" y="${t}" width="${(r - nowX).toFixed(1)}" height="${b - t}" fill="${K.tx3 || '#6f7c96'}" opacity=".07"/>` + T(nowX + 5, t + 11, '연준 전망', { size: 10.5 });
    o += `<path d="${path(hs.map(x => X(x[0])), hs.map(x => Y(x[1])))}" fill="none" stroke="${c}" stroke-width="2.4"/>`;
    if (pj.length) o += `<path d="${path([nowX, ...pj.map(x => X(x[0]))], [Y(hs.at(-1)[1]), ...pj.map(x => Y(x[1]))])}" fill="none" stroke="${K.info}" stroke-width="2" stroke-dasharray="5 4"/>` +
      // 첫 전망 글자는 오른쪽으로 비켜 '지금' 글자와 겹치지 않게
      pj.map((x, i) => diamond(X(x[0]), Y(x[1]), K.info, 5) + T(X(x[0]) + (i ? 0 : 8), Y(x[1]) - 10, `${x[0].slice(2, 4)}년 말 ${f1(x[1])}%`, { size: 11, weight: 800, fill: '#9cc2ff', anchor: i ? 'middle' : 'start' })).join('');
    const y1 = hs.find(x => x[0] === `${+C.ym.slice(0, 4) - 1}${C.ym.slice(4)}`);
    if (y1) o += dot(X(y1[0]), Y(y1[1]), 3.5, K.tx2) + T(X(y1[0]), Y(y1[1]) + 16, `1년 전 ${f2(y1[1])}%`, { size: 10.5, anchor: 'middle' });
    o += dot(nowX, Y(C.yoy), 5, c, true) + T(nowX - 8, Y(C.yoy) - 10, `지금 ${f2(C.yoy)}%`, { size: 12, weight: 800, fill: c, anchor: 'end' });
    return svg(W, H, o);
  }

  // 날짜 선 차트: ps = [[날짜, 값]], refs = [{v, label, c}], zones = [{lo, hi, c, label}]
  function lineChart(ps, o = {}) {
    if (!ps?.length) return '';
    const W = 560, H = o.h || 150, l = 40, r = 540, t = 12, b = H - 22, v = ps.map(x => x[1]);
    const ext = [...v, ...(o.refs || []).map(x => x.v), ...(o.zones || []).flatMap(z => [z.lo])];
    let lo = Math.min(...ext), hi = Math.max(...ext); const p = (hi - lo) * 0.08 || 0.2; lo -= p; hi += p;
    const X = i => sc(i, 0, ps.length - 1, l, r), Y = x => sc(x, lo, hi, b, t), c = o.color || K.tx;
    let s = '';
    for (const z of o.zones || []) {
      if (z.lo >= hi) continue;
      const y0 = Y(Math.min(z.hi, hi)), y1 = Y(Math.max(z.lo, lo));
      s += `<rect x="${l}" y="${y0.toFixed(1)}" width="${r - l}" height="${(y1 - y0).toFixed(1)}" fill="${z.c}" opacity=".13"/>` + T(l + 6, y0 + 12, z.label, { fill: z.c });
    }
    for (const x of o.refs || []) s += hline(l, r, Y(x.v), { stroke: x.c || K.info, dash: true }) + T(l - 4, Y(x.v) + 4, x.label, { fill: x.c || K.info, anchor: 'end' });
    s += `<path d="${path(ps.map((_, i) => X(i)), v.map(Y))}" fill="none" stroke="${c}" stroke-width="2.2"/>`;
    s += dot(X(ps.length - 1), Y(v.at(-1)), 5, c, true) + T(r - 8, Y(v.at(-1)) - 9, o.fmt ? o.fmt(v.at(-1)) : f1(v.at(-1)), { size: 12, weight: 800, fill: K.tx, anchor: 'end' });
    for (let k = 0; k < 6; k++) { const i = Math.round(k * (ps.length - 1) / 5); s += T(X(i), H - 4, yy(ps[i][0]), { size: 10, anchor: 'middle' }); }
    return svg(W, H, s);
  }
  // 연준: 2024년부터 정책금리(흰 선)와 점도표 연말 중간값(파란 마름모, 점선), 장기 중립(점선)
  function fedChart(fed, today) {
    const W = 560, H = 210, l = 40, r = 540, t = 8, b = 186;
    const dots = fed.dots.filter(([y]) => y <= +today.slice(0, 4) + 2);
    const tEnd = (dots.at(-1)?.[0] ?? +today.slice(0, 4)) + 1, t0 = 2024;
    const tx = d => { const y = +d.slice(0, 4), doy = (Date.parse(d) - Date.UTC(y, 0, 1)) / (365.25 * 864e5); return y + doy; };
    const X = x => sc(x, t0, tEnd, l, r);
    const vs = [...fed.hist.map(x => x[1]), ...dots.map(x => x[1]), fed.longRun ?? fed.mid];
    const lo = Math.floor(Math.min(...vs) - 0.3), hi = Math.ceil(Math.max(...vs) + 0.3), Y = v => sc(v, lo, hi, b, t);
    let o = '';
    for (let v = lo; v <= hi; v++) o += hline(l, r, Y(v)) + T(l - 6, Y(v) + 4, `${v}%`, { anchor: 'end' });
    const xn = X(tx(fed.d));
    o += `<line x1="${xn.toFixed(1)}" y1="${t}" x2="${xn.toFixed(1)}" y2="${b}" stroke="${K.tx3}" stroke-dasharray="3 3"/>` + T(xn + 4, t + 10, '지금', { fill: K.tx2 });
    const hs = fed.hist.filter((_, i, a) => i % 5 === 0 || i === a.length - 1);
    o += `<path d="${path(hs.map(x => X(tx(x[0]))), hs.map(x => Y(x[1])))}" fill="none" stroke="${K.tx}" stroke-width="2.4"/>`;
    const dp = dots.map(([y, v]) => [X(y + 1), Y(v), v]);
    if (dp.length) o += `<path d="${path([xn, ...dp.map(p => p[0])], [Y(fed.mid), ...dp.map(p => p[1])])}" fill="none" stroke="${K.info}" stroke-width="2.2" stroke-dasharray="6 4"/>`;
    dp.forEach(([x, y, v]) => { o += diamond(x, y, K.info) + T(x, y - 12, f1(v), { size: 11, weight: 800, fill: '#7fb0ff', anchor: 'middle' }); });
    if (fed.longRun != null) o += `<line x1="${l}" y1="${Y(fed.longRun).toFixed(1)}" x2="${r}" y2="${Y(fed.longRun).toFixed(1)}" stroke="${K.info}" stroke-dasharray="1 4"/>` +
      T(r - 2, Y(fed.longRun) + 14, `장기 중립 ${f1(fed.longRun)}%`, { fill: '#7fb0ff', anchor: 'end' });
    for (let y = t0; y <= tEnd; y++) o += T(X(y), H - 6, String(y), { anchor: 'middle' });
    return svg(W, H, o);
  }
  // 시장: 지금, 1, 3, 6개월 전에 본 앞으로 2년 금리 길 + 점도표 연말
  function mktChart(m, fed, today) {
    const W = 560, H = 230, l = 60, r = 530, t = 14, b = 200, X = mo => sc(mo, 0, 26, l, r);
    const lines = [['6개월 전', m.m6, '#4b5a78'], ['3개월 전', m.m3, K.grey], ['1개월 전', m.m1, K.mid], ['지금', m.now, col(m.chip[1])]].filter(x => x[1]);
    const y0 = +today.slice(0, 4), mo0 = +today.slice(5, 7);
    const dots = (fed?.dots || []).map(([y, v]) => [(y - y0) * 12 + (12 - mo0) + 0.5, v, y]).filter(([mo]) => mo >= 0 && mo <= 26);
    const vs = [...lines.flatMap(x => x[1].pts.map(p => p[1])), ...dots.map(d => d[1])];
    const lo = Math.floor((Math.min(...vs) - 0.1) * 2) / 2, hi = Math.ceil((Math.max(...vs) + 0.1) * 2) / 2, Y = v => sc(v, lo, hi, b, t);
    let o = '';
    for (let v = lo; v <= hi + 1e-9; v += 0.5) o += hline(l, r, Y(v)) + T(l - 6, Y(v) + 4, `${v.toFixed(1)}%`, { anchor: 'end' });
    [[0, '지금'], [3, '3개월'], [6, '6개월'], [12, '1년'], [24, '2년 뒤']].forEach(([mo, s]) => { o += T(X(mo), H - 6, s, { anchor: 'middle' }); });
    // 이름표가 겹치지 않게 아래에서 위로 14px 이상 띄움
    const tags = lines.map(([lb, p, c]) => ({ lb, c, y: Y(p.peak), v: p.peak })).sort((p, q) => q.y - p.y);
    tags.forEach((g, i) => { if (i && tags[i - 1].y - g.y < 14) g.y = tags[i - 1].y - 14; });
    for (const [lb, p, c] of lines) {
      const last = lb === '지금', xs = p.pts.map(q => X(q[0])), ys = p.pts.map(q => Y(q[1]));
      o += `<path d="${path(xs, ys)}" fill="none" stroke="${c}" stroke-width="${last ? 3 : 2}"/>` + dot(xs.at(-1), ys.at(-1), 4, c);
      const g = tags.find(q => q.lb === lb);
      o += T(xs.at(-1) + 8, g.y + 4, `${lb} ${f2(g.v)}%`, { size: 11, weight: 800, fill: c });
    }
    dots.forEach(([mo, v, y], i) => { o += diamond(X(mo), Y(v), K.info) + T(X(mo) + (i ? 0 : 12), Y(v) + 22, `점도표 ${y}말 ${f1(v)}%`, { size: 10.5, fill: '#7fb0ff', anchor: i ? 'middle' : 'start' }); });
    return svg(W, H, o) + `<div class="pr-lg">${lines.map(([lb, , c]) => `<span><i style="background:${c}"></i>${lb}</span>`).join('')}<span><i class="dm"></i>연준 점도표</span></div>`;
  }
  // 게이지: 값 하나를 lo~hi 줄 위에. marks = [{v, label, c}] (그 값부터 오른쪽은 그 색)
  function gauge(v, lo, hi, marks, label, c) {
    const X = x => sc(Math.max(lo, Math.min(hi, x)), lo, hi, 20, 540);
    let o = `<rect x="20" y="30" width="520" height="10" rx="5" fill="${K.line}"/>`;
    marks.forEach((m, i) => {
      const x0 = X(m.v), x1 = i < marks.length - 1 ? X(marks[i + 1].v) : 540;
      o += `<rect x="${x0.toFixed(1)}" y="30" width="${(x1 - x0).toFixed(1)}" height="10" fill="${m.c}" opacity=".35"/>` +
        `<line x1="${x0.toFixed(1)}" y1="24" x2="${x0.toFixed(1)}" y2="46" stroke="${m.c}" stroke-width="2"/>` + T(x0, 62, m.label, { size: 11, fill: m.c, anchor: 'middle' });
    });
    return svg(560, 70, o + dot(X(v), 35, 9, c, true) + T(X(v), 17, label, { size: 13, weight: 800, fill: K.tx, anchor: 'middle' }));
  }
  const tiles = ts => `<div class="pr-tiles">${ts.filter(Boolean).map(x => `<div class="pr-tl"><div class="l">${esc(x[0])}</div><div class="v ${x[3] || ''}">${esc(x[1])}</div><div class="s">${esc(x[2])}</div></div>`).join('')}</div>`;
  const tn = (v, good) => (v == null ? '' : v * good > 0 ? 'up' : v * good < 0 ? 'dn' : '');

  // ── 1층 아래 정부정책 (계산 policy-core.js, 12/10 사용자) ──
  // 판정 한 줄 → 받치는 쪽과 누르는 쪽 이름 → 정책 표(정책과 내용 | 단계 | 증시에 | 다음 확인). 끝난 정책은 DB에만 남는다
  function policy(PL, err, today) {
    const ymd = d => (d && today && d.slice(0, 4) !== today.slice(0, 4) ? `${d.slice(2, 4)}년 ${md(d)}` : md(d));  // 올해가 아니면 해를 붙인다
    const head = `<div class="d-ch"><div><div class="d-ct">정부정책 <small class="f-small">증시에 닿는 한국과 미국 정책${PL ? `, 진행 중 ${PL.live.length}건` : ''}</small></div></div>${PL?.chip ? F.chip(PL.chip[0], PL.chip[1]) : ''}</div>`;
    if (!PL) return `<div class="d-card f-card pl-card">${head}<div class="f-wait">${err ? `정책 자료를 받지 못했습니다 (${esc(err)})` : '정책 자료를 불러오는 중입니다'}</div></div>`;
    const names = (xs, w, t) => (xs.length ? `<span><b class="${t}">${w}</b> ${xs.map(r => esc(r.name)).join(', ')}</span>` : '');
    const sides = `<div class="pl-sides">${names(PL.up, '받침', 'up')}${names(PL.dn, '부담', 'dn')}${names(PL.mx, '엇갈림', 'mid')}</div>`;
    const ICON = { up: '▲', dn: '▼', mid: '◆' };
    const rows = PL.live.map(r => {
      const nm = r.src_url ? `<a class="nm" href="${esc(r.src_url)}" target="_blank" rel="noopener" title="${esc(r.src_name || '원문')}">${esc(r.name)}</a>` : `<span class="nm">${esc(r.name)}</span>`;
      const dd = r.dday == null ? '' : r.dday < 0 ? ` <span class="pl-dd past">(지남)</span>` : ` <span class="pl-dd">(${r.dday === 0 ? '오늘' : `${r.dday}일 남음`})</span>`;
      return `<div class="pl-r">` +
        `<div><span class="pl-rg ${r.region}">${r.region === 'us' ? '미국' : '한국'}</span><span class="t3 f-sm">${esc(r.cat)}</span><br>${nm}${r.fresh ? '<span class="pl-new">새</span>' : ''}<div class="w">${esc(r.what)}</div></div>` +
        `<div><b>${esc(r.stage)}</b><div class="pl-st">${PC_STAGES.map((_, i) => `<i${i <= r.step ? ' class="on"' : ''}></i>`).join('')}</div><span class="t3 f-sm">${ymd(r.changed)} 바뀜</span></div>` +
        `<div><span class="pl-dir ${r.tone}">${ICON[r.tone]} ${esc(r.dirWord)}</span><div class="im">${esc(r.impact)}</div></div>` +
        `<div class="nx">${r.next ? esc(r.next) : '<span class="t3">정해진 것 없음</span>'}${r.next_date ? `<div><b>${md(r.next_date)}</b>${dd}</div>` : ''}</div>` +
        `</div>`;
    }).join('');
    const hd = `<div class="pl-r hd"><span>정책</span><span>단계</span><span>증시에</span><span>다음 확인</span></div>`;
    return `<div class="d-card f-card pl-card">${head}<div class="pl-head">${esc(PL.head)}</div>${sides}` + (PL.live.length ? hd + rows : '') +
      `<div class="t3 f-sm" style="margin-top:8px">매일 08:10 채널 정리가 정책브리핑 부처 보도자료, 한국은행, 연준, 백악관, USTR, 연방관보와 채널에서 나온 정책 이야기 중 증시에 닿는 것만 골라 고친다. 정책 이름을 누르면 근거 원문.` +
      (PL.lastChanged ? ` 마지막 변화 ${md(PL.lastChanged)}` : '') + `</div></div>`;
  }
  const PC_STAGES = ['검토', '발표', '국회', '시행'];

  // ── 쪽 전체 ──
  // ops = 투자의견 목록(최근 것부터, 물가 발표의 시장 예상을 일정 sched에서 찾는다), PL = 정부정책(PolicyCore.build), plErr = 그 오류
  function render(P, fail, nextSep, today, ops, PL, plErr) {
    const wait = '<div class="f-wait">자료를 받지 못했습니다</div>';
    const V = P.verdict, head = V?.why || '자료를 불러오는 중입니다';
    const fed = P.fed, m = P.mkt, I = P.infl;
    const sepLine = fed?.peak != null && m ? `<div class="pr-cs">${nextSep ? `${md(nextSep)} 점도표` : '다음 점도표'}가 ${f1(fed.peak)}%를 지키면 시장 기대가 내려올 여지, 올라오면 부담 확인</div>` : '';
    const body = chain(P) +
      `<div class="pr-twin"><div class="pr-pn">` + (m && fed ? `<div class="f-mini">② 연준과 ③ 시장의 엇갈림 <span class="t3">(앞으로 1~2년 금리)</span></div>${gapLine(P)}` +
        `<div class="f-mini" style="margin-top:6px">③ 시장 기대 정점은 어떻게 움직였나</div>${peakBars(P)}${sepLine}` : wait) +
      `</div><div class="pr-pn">${P.triggers.length ? triggers(P) : wait}</div></div>`;
    let h = F.hero({
      head, headSrc: '숫자 규칙으로 쓴 이 탭의 판정',
      body,
    });
    if (fail?.length) h += `<div class="f-warn">받지 못한 자료: ${esc(fail.join(', '))}. 그 칸은 비어 있습니다</div>`;
    h += policy(PL, plErr, today);
    h += F.sec('2층 근거', '사슬 여섯 고리를 하나씩');

    // 물가 (두 칸 너비): 한 줄 → 물가 성적표 → 다음 발표와 예상 | 앞으로(연준 전망) → 미는 힘
    if (I) {
      const C = I.rows.find(r => r.name === '근원 PCE'), pc = I.proj?.core || [];
      const lead = C ? `근원 PCE <b style="color:${lvl(C.yoy)}">${f2(C.yoy)}%</b>(${+C.ym.slice(5)}월분), 연준 목표 2%보다 ${f2(C.yoy - 2)}%p 높다` +
        (pc.length ? `. 연준은 ${pc.map(([y, v]) => `${String(y).slice(2)}년 말 ${f1(v)}%`).join(', ')}로 내려온다고 본다 <span class="t3">(${md(I.proj.date)} 경제전망)</span>` : '') : '';
      h += F.card({ title: '물가가 다시 붙나', small: I.short, chip: I.chip,
        body: `<div class="pr-lead">${lead}</div>` + scoreTable(I, P.relOf) +
          `<div class="t3 f-sm" style="margin-top:4px">지금 = 1년 전 같은 달보다 몇 % 올랐나. 속도 = 최근 석 달 오른 만큼이 1년 이어지면 몇 %인가(지금보다 높으면 다시 빨라지는 중). 전월비 = 지난달보다 몇 %. 시장 예상은 보통 전월비로 나온다` +
          (I.rows.some(r => r.est) ? '. 추정 = 미발표 달이 걸려 앞뒤 달 사이로 계산' : '') + `</div>` +
          `<div class="pr-g2" style="margin-top:14px"><div><div class="f-mini">다음 발표와 시장 예상 <span class="t3">(연은 예측 = 클리블랜드 연은 나우캐스트, 매일 갱신하는 모형 추정)</span></div>${nextBox(I, P.relOf, ops)}</div>` +
          `<div><div class="f-mini">앞으로 <span class="t3">(근원 PCE 흐름, 점선은 연준 연말 전망 중간값)</span></div>${aheadChart(I)}</div></div>` +
          `<div class="f-mini" style="margin-top:10px">물가를 미는 힘</div><div class="pr-forces">${I.forces.map(x => `<div class="fc"><i style="background:${col(x.tone)}"></i>${esc(x.name)} <b style="color:${col(x.tone)}">${esc(x.val)}</b> ${esc(x.what)} <span class="t3 f-sm">${esc(x.note)}</span></div>`).join('')}</div>`,
        mean: I.meaning });
    }

    const cards = [];
    if (fed) cards.push(F.card({ title: '연준은 어디로 가겠다고 하나', small: fed.peak != null ? `${f1(fed.peak)}%에서 멈춤` : '', chip: fed.chip,
      body: (fed.dots.length ? fedChart(fed, today) : '<div class="f-wait">점도표 자료가 없습니다</div>') + tiles([
        ['정책금리', `${f2(fed.lo)}~${f2(fed.hi)}%`, fed.last ? `${md(fed.last.d)} ${fed.last.dir === 'up' ? '인상' : '인하'}` : ''],
        fed.dots.length && [`점도표 ${fed.dots.slice(0, 2).map(x => String(x[0]).slice(2) + '말').join(' / ')}`, fed.dots.slice(0, 2).map(x => f1(x[1])).join(' / ') + '%', `${md(fed.sepDate)} 발표, ${fed.steps}`],
        fed.real != null && ['실질정책금리', `${sg(fed.real)}%p`, `기준금리 − PCE(${+fed.realYm.slice(5)}월)${Math.abs(fed.real) < 0.25 ? ', 0에 붙음' : ''}`, fed.real < 0 ? 'dn' : fed.real < 0.5 ? 'mid' : 'up'],
      ]), mean: fed.meaning }));
    if (m) cards.push(F.card({ title: '시장은 어디로 갈 거라고 보나', small: `정점 ${f2(m.now.peak)}%`, chip: m.chip,
      body: mktChart(m, fed, today) + tiles([
        ['기대 정점', `${f2(m.now.peak)}%`, m.steps, m.now.peak > m.now.mid + 0.25 ? 'dn' : m.now.peak < m.now.mid - 0.25 ? 'up' : ''],
        ['6개월 변화', m.c6 == null ? '–' : `${sg(m.c6)}%p`, m.rising ? '계속 높아짐' : m.falling ? '계속 낮아짐' : `한 달 ${sg(m.c1)}%p`, tn(m.c6, -1)],
        ['인하 기대', m.cuts ? `있음` : '없음', m.cuts ? `가장 낮은 곳 ${f2(m.now.low)}%` : '2년 안', m.cuts ? 'up' : 'dn'],
      ]) + `<div class="t3 f-sm" style="margin-top:6px">단기 국채(3개월, 6개월, 1년, 2년)로 만든 근사. 기간 프리미엄이 섞여 실제 기대보다 조금 높게 나올 수 있다</div>`,
      mean: m.meaning }));
    const L = P.long;
    if (L) cards.push(F.card({ title: '장기금리가 주식을 누르나', small: `${f2(L.v)}%`, chip: L.chip,
      body: lineChart(L.hist, { h: 160, zones: [{ lo: 4.5, hi: 5, c: K.mid, label: '주의 4.5%' }, { lo: 5, hi: 99, c: K.dn, label: '부담 5%' }], fmt: x => f1(x) + '%' }) + tiles([
        ['미 10년', `${f2(L.v)}%`, L.since ? `${md(L.since)}부터 5% 위` : `한 달 ${sg(L.m1.abs)}%p`, L.chip[1] === 'mid' ? 'mid' : L.chip[1]],
        L.s3 != null && ['10년−3개월', `${sg(L.s3)}%p`, L.s3lab],
        L.s2 != null && ['10년−2년', `${sg(L.s2)}%p`, L.s2lab],
      ]), mean: L.meaning }));
    const D = P.dollar, Yn = P.yen, X = P.fx;
    if (X) cards.push(F.card({ title: '달러와 엔', small: X.small, chip: X.chip,
      body: (D ? `<div class="f-mini">달러 인덱스 <span class="t3">(연준 광의, 1년)</span></div>${lineChart(X.hist, { h: 120, fmt: x => f1(x) })}` : '') +
        (Yn ? `<div class="f-mini" style="margin-top:4px">엔/달러 <span class="t3">(160엔 위는 일본 개입 경계)</span></div>` +
          gauge(Yn.v, 140, 166, [{ v: 155, label: '155', c: K.mid }, { v: 160, label: '160', c: K.dn }], `${f1(Yn.v)}엔`, Yn.v >= 160 ? K.dn : Yn.v >= 155 ? K.mid : K.tx2) : ''),
      mean: X.meaning }));
    const Cr = P.credit;
    if (Cr) cards.push(F.card({ title: '신용은 괜찮나', small: `${f2(Cr.v)}%p`, chip: Cr.chip,
      body: gauge(Cr.v, 2, 6, [{ v: 4.5, label: '주의 4.5', c: K.mid }, { v: 5.2, label: '위험 5.2', c: K.dn }], `${f2(Cr.v)}%p`, col(Cr.chip[1])) +
        `<div class="f-mini">하이일드 스프레드 <span class="t3">(1년, 투기등급 회사채 금리 − 국채 금리)</span></div>${lineChart(Cr.hist, { h: 120, color: col(Cr.chip[1]), fmt: x => f2(x) })}`,
      mean: Cr.meaning }));
    const B = P.bok;
    if (B) cards.push(F.card({ title: '한국은행은', small: B.small, chip: B.chip,
      body: tiles([['기준금리', `${f2(B.rate)}%`, B.movesText], ['소비자물가', `${f2(B.cpi)}%`, `${+B.cpiYm.slice(5)}월 전년비`],
        ['실질정책금리', `${sg(B.real)}%p`, B.flip ? `${+B.flip.slice(5)}월 ${B.real >= 0 ? '플러스' : '마이너스'} 전환` : '', B.real >= 0 ? 'up' : 'dn']]),
      mean: B.meaning }));
    h += `<div class="pr-cards">${cards.join('')}</div>`;
    return h;
  }

  const api = { render, policy, chain, gapLine, peakBars, scoreTable, expOf, aheadChart, lineChart, fedChart, mktChart, gauge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PriceView = api;
})(this);
