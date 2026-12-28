// 2 경기와 밸류 탭 1층 맨 위 'AI 트래커'. 06.ai 트래커 목록의 차트 두 개를 그대로 옮긴다(사용자 12/5):
//  왼쪽 'Anthropic & OpenAI ARR'(큰 숫자는 발표되거나 보도된 마지막 값, 추정과 예측은 점선. 12/28 사용자: 추정이 확정된 값처럼 보이지 않게. 2025년부터 2026년 말까지, 보통 눈금), 오른쪽 GPU 임대 지수(06.ai 'GPU Compute Price Index' on-demand, B300과 H100, 로그 눈금. 12/28 사용자: Nebius 한 회사 스팟 대신)
// 자료는 data/ai_tracker.json(scanner/scan_ai06.py가 매일 06.ai CSV에서 뽑음). 숫자는 나온 그대로.
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const DAY = 864e5;
  const back = (s, days) => { if (!s?.length) return null; const t = Date.parse(s.at(-1)[0]) - days * DAY; for (let i = s.length - 1; i >= 0; i--) if (Date.parse(s[i][0]) <= t) return s[i]; return null; };
  const pct = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);
  const dirOf = p => (p == null ? null : p > 3 ? 'up' : p < -3 ? 'dn' : 'flat');
  const LAB = { Anthropic: '#f2994a', OpenAI: '#60a5fa', B300: '#f2994a', H100: '#60a5fa' };   // 06.ai처럼 두 색
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const bn = v => `$${Math.round(v)}B`, bn5 = v => `$${Math.round(v / 5) * 5}B`;   // 06.ai 표기: 지금은 정수, 예측은 5 단위
  const one = (key, name, s, big, unit, sub) => { const [d, v] = s.at(-1), p = pct(v, back(s, 28)?.[1]); return { key, name, big: big(v), unit, sub, chg: p, dir: dirOf(p), asOf: d, series: s }; };

  // 발표되거나 보도된 값끼리만 견준다. 25일 넘게 떨어진 값 둘로 30일 증가율을 내고 그 앞 구간과 비교(1%p 안이면 비슷). 45일 넘게 새 값이 없으면 판정하지 않는다
  const daysOf = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;
  function reported(rep, today) {
    if (!rep?.length) return null;
    const before = r => rep.filter(x => daysOf(x[0], r[0]) >= 25).at(-1), pace = (a, b) => (a && b ? ((b[1] / a[1]) ** (30 / daysOf(a[0], b[0])) - 1) * 100 : null);
    const r = rep.at(-1), p = before(r), q = p && before(p), now = pace(p, r), prev = pace(q, p), y = rep.filter(x => daysOf(x[0], r[0]) >= 350).at(-1);
    const [word, tone] = daysOf(r[0], today) > 45 ? ['새 발표 없음', 'mid'] : now == null ? ['비교할 값 없음', 'mid'] : now < -3 ? ['줄어드는 중', 'dn'] : now <= 3 ? ['멈춤', 'mid']
      : prev == null || Math.abs(now - prev) <= 1 ? ['계속 느는 중', 'up'] : now > prev ? ['점점 빨리 느는 중', 'up'] : ['늘지만 느려지는 중', 'mid'];
    return { d: r[0], v: r[1], by: r[2] === 'co' ? '회사 발표' : '보도', src: r[3], url: r[4], now, prev, from: p?.[0] || null, word, tone, was: y ? { d: y[0], v: y[1] } : null };
  }

  function build(j) {
    if (!j) return null;
    const cards = [];
    // AI 회사 매출(ARR): big은 발표되거나 보도된 마지막 값, est와 fc는 06.ai 추정과 예측
    const yEnd = (fc, y) => fc.find(x => x[0] === `${y}-12-31`)?.[1];
    const labs = [['Anthropic', j.revenue?.anthropic, LAB.Anthropic], ['OpenAI', j.revenue?.openai, LAB.OpenAI]]
      .filter(([, r]) => r?.est?.length && r?.fc?.length)
      .map(([nm, r, col]) => { const o = one('lab', nm, r.est, bn), rep = reported(r.rep, o.asOf); return { ...o, big: rep ? bn(rep.v) : o.big, est: o.big, range: r.range || null, rep, dots: r.rep || [], col, fc: r.fc, e26: yEnd(r.fc, 2026), e27: yEnd(r.fc, 2027) }; });
    if (labs.length) cards.push({ key: 'revenue', name: 'AI 회사 매출', unit: 'ARR, 최근 한 달을 1년 치로 늘린 값', labs, asOf: labs.map(l => l.asOf).sort().at(-1) });
    // GPU 임대 지수(여러 업체가 내건 on-demand 가격의 평균): 범례는 확정된 마지막 날 값, 4주 변화, 업체 수
    const gpus = ['B300', 'H100'].map(g => [g, j.rent?.[g]]).filter(([, r]) => r?.day?.length)
      .map(([g, r]) => ({ ...one('gpu', g, r.day, v => `$${v.toFixed(2)}`), col: LAB[g], firms: r.providers }));
    if (gpus.length) cards.push({ key: 'rent', name: 'GPU 임대 지수', unit: '여러 업체의 게시 가격 평균', labs: gpus, asOf: gpus.map(l => l.asOf).sort().at(-1) });
    return { cards, updated: j.updated };
  }

  function render(A) {
    if (!A?.cards?.length) return '';
    const esc = F.esc;
    // 매출 차트(12/7 사용자: 로그 눈금에 2027년 예측까지 넣으니 y축이 넓어 지금 94와 51의 차이가 안 보임):
    // 보통 눈금, 2025년부터 2026년 말 예측까지. 지금 값과 2026년 말 예측은 차트 안에 숫자로. 2027년 말 예측은 범례 글로
    const duo = L => {
      const W = 720, H = 250, l0 = 46, r0 = W - 70, t0p = 14, b0 = H - 22;
      const t0 = Date.parse('2025-01-01'), t1 = Date.parse('2026-12-31');
      const known = l => { const k = l.series.filter(x => !l.rep || x[0] <= l.rep.d); return k.length ? k : l.series; };   // 마지막 발표까지는 실선, 뒤는 점선
      const fc26 = l => l.fc.filter(x => Date.parse(x[0]) <= t1);
      const v = L.flatMap(l => [...l.series, ...fc26(l)]).map(x => x[1]);
      const step = Math.max(...v) > 160 ? 50 : 25, hi = Math.ceil(Math.max(...v) * 1.08 / step) * step;
      const X = d => F.sc(Date.parse(d), t0, t1, l0, r0), Y = y => F.sc(y, 0, hi, b0, t0p);
      const xn = X(L.map(l => l.asOf).sort().at(-1));
      let g = `<rect x="${xn.toFixed(1)}" y="${t0p}" width="${(r0 - xn).toFixed(1)}" height="${b0 - t0p}" class="ai-proj"/>` +
        `<text x="${(xn + 6).toFixed(1)}" y="${t0p + 12}" class="ai-w4t">예측</text>`;
      for (let y = 0; y <= hi; y += step) g += `<line x1="${l0}" x2="${r0}" y1="${Y(y).toFixed(1)}" y2="${Y(y).toFixed(1)}" class="ai-gl"/><text x="${l0 - 6}" y="${(Y(y) + 4).toFixed(1)}" text-anchor="end">$${y}B</text>`;
      g += ['2025-01-01', '2025-07-01', '2026-01-01', '2026-07-01'].map(d => `<text x="${(X(d) + 2).toFixed(1)}" y="${H - 6}">${d.slice(0, 4)}${d.slice(5, 7) === '07' ? '.7' : ''}</text>`).join('');
      const line = (s, dash) => `<path d="${F.path(s.map(x => X(x[0])), s.map(x => Y(x[1])))}" fill="none" stroke="currentColor" stroke-width="2.4"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
      // 숫자 글자가 겹치지 않게: 두 값이 가까우면 아래 것을 내림
      const lab = pts => { const ps = pts.slice().sort((a, b) => a.y - b.y); for (let i = 1; i < ps.length; i++) if (ps[i].y - ps[i - 1].y < 16) ps[i].y = ps[i - 1].y + 16; return ps; };
      const now = lab(L.map(l => ({ y: Y(l.series.at(-1)[1]) - 10, t: l.est, c: l.col, x: X(l.series.at(-1)[0]) })));
      const end = lab(L.map(l => { const f = fc26(l).at(-1); return f ? { y: Y(f[1]) + 4, t: bn(f[1]), c: l.col, x: X(f[0]) + 6 } : null; }).filter(Boolean));
      return `<svg viewBox="0 0 ${W} ${H}" class="f-svg ai-duo">` + g + L.map(l => `<g style="color:${l.col}">` +
        line(known(l)) + line([known(l).at(-1), ...l.series.filter(x => x[0] > known(l).at(-1)[0]), ...fc26(l)], true) +
        l.dots.filter(x => Date.parse(x[0]) >= t0).map((x, i, a) => F.dot(X(x[0]), Y(x[1]), i === a.length - 1 ? 5 : 3, l.col)).join('') + `</g>`).join('') +
        now.map(p => `<text x="${(p.x - 8).toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="end" class="ai-val" style="fill:${p.c}">추정 ${p.t}</text>`).join('') +
        end.map(p => `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" class="ai-val" style="fill:${p.c}">${p.t}</text>`).join('') + `</svg>`;
    };
    // GPU 임대 지수: 10/26부터 날마다, 로그 눈금, 두 선
    const rentSvg = L => {
      const W = 360, H = 240, l0 = 40, r0 = W - 8, t0p = 10, b0 = H - 22;
      const all = L.flatMap(l => l.series), v = all.map(x => x[1]), lg = Math.log10;
      const t = all.map(x => Date.parse(x[0])), t0 = Math.min(...t), t1 = Math.max(...t);
      const lo = lg(Math.min(...v) * 0.85), hi = lg(Math.max(...v) * 1.15);
      const ticks = [0.5, 1, 2, 3, 5, 7, 10, 15, 20].filter(y => lg(y) >= lo && lg(y) <= hi);
      const X = d => F.sc(Date.parse(d), t0, t1, l0, r0), Y = y => F.sc(lg(y), lo, hi, b0, t0p);
      let g = ticks.map(y => `<line x1="${l0}" x2="${r0}" y1="${Y(y).toFixed(1)}" y2="${Y(y).toFixed(1)}" class="ai-gl"/><text x="${l0 - 5}" y="${(Y(y) + 4).toFixed(1)}" text-anchor="end">$${y}</text>`).join('');
      const months = [...new Set(all.map(x => x[0].slice(0, 7)))].map(m => m + '-01').filter(d => Date.parse(d) >= t0);
      g += [all.map(x => x[0]).sort()[0], ...months].filter((d, i, a) => a.indexOf(d) === i && (i === 0 || X(d) - X(a[0]) > 45))
        .map(d => `<text x="${X(d).toFixed(1)}" y="${H - 6}">${md(d)}</text>`).join('');
      return `<svg viewBox="0 0 ${W} ${H}" class="f-svg ai-duo">` + g + L.map(l => `<path d="${F.path(l.series.map(x => X(x[0])), l.series.map(x => Y(x[1])))}" fill="none" stroke="${l.col}" stroke-width="2.2"/>` +
        F.dot(X(l.series.at(-1)[0]), Y(l.series.at(-1)[1]), 4, l.col)).join('') + `</svg>`;
    };
    // 매출은 왼쪽 큰 칸, GPU 임대 지수는 오른쪽(범례 위, 차트, 아래에 거래가 지수 링크)
    const rev = A.cards.find(c => c.key === 'revenue'), sp = A.cards.find(c => c.key === 'rent');
    const rent = sp ? `<div class="ai-c"><div class="ai-ct">${esc(sp.name)} <small>${esc(sp.unit)}</small></div>` +
      `<div class="ai-legend ai-col">${sp.labs.map(l => `<span class="ai-lab"><i style="background:${l.col}"></i><b>${esc(l.name)}</b> <span class="ai-lv">${esc(l.big)}</span> <small class="t3">GPU 1시간${l.chg != null ? ` · 4주 ${l.chg < 0 ? '−' : '+'}${Math.abs(l.chg).toFixed(1)}%` : ''}${l.firms ? ` · ${l.firms}곳` : ''}</small></span>`).join('')}</div>` +
      `<div class="ai-chart">${rentSvg(sp.labs)}</div>` +
      `<div class="ai-sub t3">${sp.labs.map(l => `<span class="ai-ln" style="background:${l.col}"></span>${esc(l.name)}`).join(' ')} · ${md(sp.asOf)}까지, 로그 눈금</div>` +
      `<div class="ai-sub t3">내건 가격이라 실제 거래가가 내려도 늦게 보일 수 있음. 실제 임대가 쪽은 <a href="https://data.ornn.com/markets/b300" target="_blank" rel="noopener">Ornn</a>에서 확인</div></div>` : '';
    const big = rev ? `<div class="ai-c ai-wide"><div class="ai-ct">${esc(rev.name)} <small>${esc(rev.unit)}</small></div>` +
      `<div class="ai-legend">${rev.labs.map(l => `<span class="ai-lab"><i style="background:${l.col}"></i><b>${esc(l.name)}</b> <span class="ai-lv">${esc(l.big)}</span> <small class="t3">${l.rep ? `${md(l.rep.d)} ${l.rep.url ? `<a href="${esc(l.rep.url)}" target="_blank" rel="noopener">${esc(l.rep.by)}</a>` : esc(l.rep.by)} · ` : ''}지금 추정 ${esc(l.est)}${l.range ? ` (${bn(l.range[0])}~${bn(l.range[1])})` : ''}</small></span>`).join('')}</div>` +
      `<div class="ai-chart">${duo(rev.labs)}</div><div class="ai-sub t3">점은 발표되거나 보도된 값, 점선은 마지막 발표 뒤의 06.ai 추정과 예측. 연말 예측: ${rev.labs.map(l => `${esc(l.name)} 2026년 ${bn(l.e26)}, 2027년 ${bn5(l.e27)}`).join(' · ')}</div></div>` : '';
    return `<div class="ai-box"><div class="ai-h"><b>AI 트래커</b><span class="t3">출처 <a href="https://06.ai/trackers/" target="_blank" rel="noopener">06.ai</a></span></div>` +
      `<div class="ai-cards${rev && sp ? '' : ' no-rev'}">${big}${rent}</div></div>`;
  }

  const api = { build, render, reported };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AiTracker = api;
})(this);
