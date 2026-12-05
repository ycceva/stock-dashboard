// 1 물가와 금리 탭 그리기 (시안 docs/구성안/2026-12-03_물가금리_시안.html)
// 계산은 price-core.js(PriceCore.build 결과 P), 틀은 frame.js. 1층 판정과 사슬 → 2층 근거 카드 일곱. 3층 원래 차트는 index.html.
// g = 주간의견 body.grades["1"] { v, tone, why, so } (없으면 자동 문장), nextSep = 다음 점도표 FOMC 결정일(캘린더)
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
  // 줄마다 전년비(회색 점)와 최근 3개월 연율(색 점)
  function dumbbell(rows) {
    const all = rows.flatMap(r => [r.yoy, r.ann3]), a = Math.min(1, Math.floor(Math.min(...all))), z = Math.max(6, Math.ceil(Math.max(...all)));
    const X = v => sc(v, a, z, 92, 510), H = 34 * rows.length + 24;
    let o = '';
    for (let t = a; t <= z; t++) o += t === 2
      ? `<line x1="${X(2).toFixed(1)}" y1="8" x2="${X(2).toFixed(1)}" y2="${H - 14}" stroke="${K.info}" stroke-dasharray="3 3"/>` + T(X(2), H - 2, '목표 2%', { fill: '#7fb0ff', anchor: 'middle' })
      : T(X(t), H - 2, `${t}%`, { size: 10, anchor: 'middle' });
    rows.forEach((r, i) => {
      const y = 22 + i * 34, up = r.ann3 > r.yoy + 0.1, dn = r.ann3 < r.yoy - 0.1, c = up ? K.dn : dn ? K.up : K.grey;
      o += T(0, y + 4, r.name + (r.est ? '*' : ''), { size: 12.5, weight: 700, fill: K.tx }) +
        `<line x1="${X(r.yoy).toFixed(1)}" y1="${y}" x2="${X(r.ann3).toFixed(1)}" y2="${y}" stroke="${c}" stroke-width="3"/>` +
        dot(X(r.yoy), y, 6, K.tx2) + dot(X(r.ann3), y, 6, c) +
        T(Math.max(X(r.ann3), X(r.yoy)) + 10, y + 4, `${f1(r.ann3)}%`, { size: 11.5, weight: 800, fill: c });
    });
    return svg(560, H, o);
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

  // ── 쪽 전체 ──
  function render(P, g, gSrc, fail, nextSep, today) {
    const wait = '<div class="f-wait">자료를 받지 못했습니다</div>';
    const V = P.verdict, head = g?.why || V?.why || '자료를 불러오는 중입니다';
    const fed = P.fed, m = P.mkt, I = P.infl;
    const sepLine = fed?.peak != null && m ? `<div class="pr-cs">${nextSep ? `${md(nextSep)} 점도표` : '다음 점도표'}가 ${f1(fed.peak)}%를 지키면 시장 기대가 내려올 여지, 올라오면 부담 확인</div>` : '';
    const body = chain(P) +
      `<div class="pr-twin"><div class="pr-pn">` + (m && fed ? `<div class="f-mini">② 연준과 ③ 시장의 엇갈림 <span class="t3">(앞으로 1~2년 금리)</span></div>${gapLine(P)}` +
        `<div class="f-mini" style="margin-top:6px">③ 시장 기대 정점은 어떻게 움직였나</div>${peakBars(P)}${sepLine}` : wait) +
      `</div><div class="pr-pn">${P.triggers.length ? triggers(P) : wait}</div></div>`;
    let h = F.hero({
      head, headSrc: g?.why ? gSrc : '자동 문장: 숫자 규칙으로 씀. 이번 주 의견이 쓰면 그 문장으로 바뀜',
      body, so: g?.so || '',
    });
    if (fail?.length) h += `<div class="f-warn">받지 못한 자료: ${esc(fail.join(', '))}. 그 칸은 비어 있습니다</div>`;
    h += F.sec('2층 근거', '사슬 여섯 고리를 하나씩');

    // 물가 (두 칸 너비)
    if (I) h += F.card({ title: '물가가 다시 붙나', small: I.short, chip: I.chip,
      body: `<div class="pr-g2"><div><div class="f-mini">회색 점 = 1년 전년비, 색 점 = 최근 3개월 속도. 오른쪽으로 뻗을수록 다시 빨라짐</div>${dumbbell(I.rows)}` +
        (I.rows.some(r => r.est) ? `<div class="t3 f-sm">* 2025년 10월 CPI 미발표로 그 달이 걸린 값은 앞뒤 달 사이로 계산한 추정</div>` : '') + `</div>` +
        `<div><div class="f-mini">근원 PCE 전년비 <span class="t3">(연준이 가장 보는 물가)</span></div>${lineChart(I.hist, { color: col(I.chip?.[1]), refs: [{ v: 2, label: '2%' }], fmt: x => f1(x) + '%' })}` +
        `<div class="pr-forces">${I.forces.map(x => `<div class="fc"><i style="background:${col(x.tone)}"></i>${esc(x.name)} <b style="color:${col(x.tone)}">${esc(x.val)}</b> ${esc(x.what)} <span class="t3 f-sm">${esc(x.note)}</span></div>`).join('')}</div></div></div>`,
      mean: I.meaning });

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

  const api = { render, chain, gapLine, peakBars, dumbbell, lineChart, fedChart, mktChart, gauge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PriceView = api;
})(this);
