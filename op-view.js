// ★ 투자의견 탭 그리기 (시안 2판 docs/구성안/2026-12-06_투자의견_매일한번_시안.html). 계산은 op-core.js, 스타일은 index.html의 '.op8' 묶음.
// 오늘 의견(네 문장, 지금 할 일 | 바뀌는 조건, 자료 점검) → 6개 탭 종합(세 칸 + 카드 6장) → 특이점 | 일정 → 주목 → 주간 인사이트 → 월간 인사이트.
// 그림은 HTML로 그려 글자가 줄지 않게 한다(코스피 선만 SVG, 칸 폭과 비슷한 viewBox). 의견 글(DB)은 모두 esc를 거친다.
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const { esc } = F;
  const md = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const dayL = d => (d ? `${md(d)} (${WD[new Date(d + 'T00:00:00Z').getUTCDay()]})` : '');
  const T = t => (['up', 'mid', 'dn', 'info', 'n'].includes(t) ? t : 'mid');
  const pill = (v, t) => (v ? `<span class="op8-pill ${T(t)}">${esc(v)}</span>` : '');
  const dot = t => `<i class="op8-dot ${T(t)}"></i>`;
  const sh = (title, sub, extra = '') => `<div class="op8-sh"><h2>${esc(title)}</h2>${extra}${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
  const SIDE = { up: '우호', mid: '엇갈림', dn: '부담' };
  const sgn = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`;

  // ── 오늘 의견 ──
  function hero(M) {
    const D = M.day;
    if (!D) return `<section class="op8-hero op8-one"><div><div class="op8-htop"><span class="op8-when">오늘 의견</span></div><p class="op8-say t3">아직 쓴 의견이 없습니다. 투자의견은 매일 08:30에 씁니다.</p></div></section>`;
    const r = D.row, b = r.body || {};
    const old = D.current ? '' : `<div class="op8-old">오늘 의견은 08:30에 씁니다. 아래는 ${esc(dayL(r.for_date))} 의견입니다</div>`;
    const back = b.back?.days ? `<span class="op8-tag">복귀 의견, ${esc(String(b.back.days))}일 만</span>` : '';
    const same = M.prevDay?.stance && r.stance ? (M.prevDay.stance === r.stance ? '어제와 같음' : `어제 ${M.prevDay.stance}에서 바뀜`) : '';
    const say = M.say.map(p => `<p class="op8-say">${esc(p)}</p>`).join('');
    const C = M.conds, K = M.check;
    const side = (C ? `<div class="op8-box"><h3>판단이 바뀌는 조건${C.src === 'weekly' ? ' <small>주간의견 기준</small>' : ''}</h3><ul class="op8-cond">` +
      C.items.map(x => `<li>${pill(x.label, x.tone === 'up' ? 'up' : 'dn')}<span>${esc(x.t)}</span></li>`).join('') + `</ul></div>` : '') +
      (K ? `<div class="op8-box"><h3>자료 점검</h3><div class="op8-chk">` + K.items.map(x => `<span${x.miss ? ' class="dn"' : ''}>${esc(x.k)}</span><span${x.miss ? ' class="dn"' : ''}>${esc(x.v)}</span>`).join('') +
        `</div>${K.note ? `<div class="op8-ok">${esc(K.note)}</div>` : ''}</div>` : '');
    return `<section class="op8-hero${side ? '' : ' op8-one'}"><div>` +
      `<div class="op8-htop">${pill(r.stance || '의견', r.tone)}${back}<span class="op8-when">오늘 의견, ${esc(dayL(r.for_date))} ${esc(M.slot || '')}${same ? `, ${esc(same)}` : ''}</span></div>` +
      old + say + (b.action ? `<div class="op8-act"><b>지금 할 일</b>${esc(b.action)}</div>` : '') + `</div>` +
      (side ? `<div class="op8-side">${side}</div>` : '') + `</section>`;
  }

  // ── 6개 탭 그림 ──
  const list = rows => `<ul class="op8-list">${rows.map(x => `<li>${x.tone ? dot(x.tone) : ''}<span class="op8-lk">${esc(x.k)}</span><span class="op8-lv">${esc(x.v)}</span></li>`).join('')}</ul>`;
  const none = t => `<div class="op8-nofig">${esc(t)}</div>`;
  const figs = {
    1: x => (x ? list(x) : none('물가와 금리 자료를 불러오는 중')),
    2: x => {
      if (!x) return none('경기와 밸류 자료를 불러오는 중');
      const bars = x.bars.length ? `<div class="op8-cap">기준대로면 코스피보다 지금 몇 %${x.chip ? `, ${esc(x.chip)}` : ''}</div><div class="op8-dv">` + x.bars.map(b => {
        const w = Math.min(50, Math.abs(b.pct) / x.max * 50);
        return `<div class="op8-dvr"><span class="op8-dvn">${esc(b.name)}</span><span class="op8-dvt"><i class="${b.pct > 0 ? 'dn' : 'up'}" style="${b.pct > 0 ? 'left:50%' : `left:${50 - w}%`};width:${w.toFixed(1)}%"></i></span><b class="${b.pct > 0 ? 'dn' : 'up'}">${sgn(b.pct, 0)}%</b></div>`;
      }).join('') + `</div>` : '';
      return bars + (x.rows.length ? `<div class="op8-mt">${list(x.rows)}</div>` : '');
    },
    3: x => {
      if (!x) return none('수급 자료를 불러오는 중');
      const bars = x.bars.length ? `<div class="op8-cap">외국인 하루 순매수 (조 원, 최근 ${x.bars.length}거래일)</div><div class="op8-fbars">` + x.bars.map(b => {
        const h = b.v == null ? 0 : Math.abs(b.v) / x.max * 100;
        return `<div class="op8-fb" title="${esc(md(b.d))} ${b.v == null ? '휴장 또는 아직' : sgn(b.v, 2) + '조'}"><div class="op8-fu">${b.v > 0 ? `<i class="up" style="height:${h.toFixed(0)}%"></i>` : ''}</div><div class="op8-fd">${b.v < 0 ? `<i class="dn" style="height:${h.toFixed(0)}%"></i>` : ''}</div></div>`;
      }).join('') + `</div><div class="op8-fx"><span>${esc(md(x.bars[0].d))}</span><span>${esc(x.run)}</span><span>${esc(md(x.bars.at(-1).d))}</span></div>` : '';
      return bars + (x.trio.length ? `<div class="op8-trio">${x.trio.map(t => `<div><span>${esc(t.k)}</span><b${t.tone ? ` class="${T(t.tone)}"` : ''}>${esc(t.v)}</b></div>`).join('')}</div>` : '');
    },
    4: x => (x ? `<div class="op8-sgrid">${x.groups.map(g => `<div class="op8-srow">${pill(g.word, g.tone)}<span class="op8-snames">${g.names.map(n => `<em>${esc(n)}</em>`).join('')}</span></div>`).join('')}</div>` +
      (x.weekOf ? `<div class="op8-cap op8-mt">관심섹터 방향, ${esc(x.weekOf)} 주간 기록</div>` : '') : none('관심섹터 자료를 불러오는 중')),
    5: x => (x ? `<table class="op8-tbl"><thead><tr><th>채널</th>${x.days.map(d => `<th>${esc(md(d))}</th>`).join('')}</tr></thead><tbody>` +
      x.rows.map(r => `<tr><td>${esc(r.c)}</td>${r.cells.map(c => `<td>${c ? pill(c.t, c.tone) : '<span class="op8-none">판단 없음</span>'}</td>`).join('')}</tr>`).join('') + `</tbody></table>` : none('채널 자료를 불러오는 중')),
    6: x => (x ? `<div class="op8-big"><b class="gold">${x.dday ? 'D-' + x.dday : 'D-DAY'}</b><span>${esc(md(x.big.d))} ${esc(x.big.t)}</span></div>` +
      (x.list.length ? `<div class="op8-mt">${list(x.list.map(e => ({ k: md(e.d), v: e.t })))}</div>` : '') : none('일정을 불러오는 중')),
  };
  function card(c, fig) {
    const badge = c.chg ? `<span class="op8-chg">${esc(c.chg)}</span>` : c.same ? '<span class="op8-same">전과 같음</span>' : '';
    const v = c.v ? `<div class="op8-verdict ${c.tone}">${dot(c.tone)}${esc(c.v)}${c.v === SIDE[c.tone] ? '' : `<span>${SIDE[c.tone]}</span>`}</div>`
      : `<div class="op8-verdict t3">판정 없음</div>`;
    return `<a class="op8-card" data-go="${c.page}"><div class="op8-ch"><span class="op8-no">${c.no}</span><b>${esc(c.name)}</b>${badge}</div>${v}` +
      `<div class="op8-fig">${figs[c.no](fig)}</div>${c.why ? `<p class="op8-why">${esc(c.why)}</p>` : '<p class="op8-why"></p>'}<span class="op8-go">${c.no}번 탭 자세히 →</span></a>`;
  }
  function six(M) {
    const src = M.graded ? `판정은 ${dayL(M.graded.for_date)} ${M.graded.kind === 'daily' ? '오늘 의견' : '주간의견'}. 그림은 각 탭의 지금 숫자. 카드를 누르면 그 탭으로` : '아직 판정을 쓴 의견이 없어 그림만 보입니다. 카드를 누르면 그 탭으로';
    const ov = M.graded ? `<div class="op8-ov">` + M.overview.map(g => `<div class="op8-ovcol ${g.tone}"><div class="op8-ovh">${dot(g.tone)}${g.label}<b>${g.items.length}</b></div>` +
      (g.items.length ? g.items.map(c => `<span class="op8-ovc" data-go="${c.page}">${c.no} ${esc(c.name)}</span>`).join('') : '<span class="op8-ovn">없음</span>') + `</div>`).join('') + `</div>` : '';
    return `<section class="op8-sec">${sh('6개 탭 종합', src)}${ov}<div class="op8-grid">${M.cards.map(c => card(c, M.figs[c.no])).join('')}</div></section>`;
  }

  // ── 특이점과 일정 ──
  function issuesHtml(I) {
    if (!I.length) return `<div class="op8-empty">오늘 의견에 특이점이 없습니다</div>`;
    return I.map(x => `<div class="op8-issue"><div class="op8-ih">${pill(x.tag, x.tone)}<b>${esc(x.head)}</b>${x.nos ? `<span class="op8-nos">근거 ${esc(x.nos)}</span>` : ''}</div>` +
      (x.body ? `<p>${esc(x.body)}</p>` : '') + (x.src ? `<div class="op8-src">출처 ${esc(x.src)}</div>` : '') + `</div>`).join('');
  }
  function schedHtml(S) {
    if (!S.items.length) return `<div class="op8-empty">14일 안 일정이 없습니다</div>`;
    return `<div class="op8-sched">` + S.items.map(x => `<div class="op8-sr${x.big ? ' hot' : ''}"><div class="op8-sd">${esc(md(x.d))}${x.when ? `<small>${esc(x.when)}</small>` : ''}</div><b>${esc(x.t)}</b>${x.w ? `<span>${esc(x.w)}</span>` : ''}</div>`).join('') + `</div>`;
  }
  const SCHED_SRC = { day: '14일 안, 한국 시간. 왜 중요한지는 오늘 의견', cal: '14일 안. 왜 중요한지는 6번 탭 세 칸 기록', events: '14일 안. 6번 탭 일정 이름' };

  // ── 주목 ──
  const picksHtml = P => (P.length ? `<div class="op8-picks">` + P.map(p => `<div class="op8-pick"><div class="op8-ph">${p.kind ? pill(p.kind, 'n') : ''}<b class="${T(p.tone)}">${esc(p.name)}</b></div>` +
    `<p>${esc(p.reason)}</p>${p.cond ? `<div class="op8-pc"><span>산다면</span>${esc(p.cond)}</div>` : ''}${p.sources.length ? `<div class="op8-src">출처 ${esc(p.sources.join(', '))}</div>` : ''}</div>`).join('') + `</div>`
    : `<div class="op8-empty">오늘 의견이 고른 섹터와 종목이 없습니다</div>`);

  // ── 인사이트 ──
  function kline(K) {
    if (!K || K.pts.length < 2) return '';
    const w = 640, h = 220, L = 52, R = 18, Tp = 26, B = 30, v = K.pts.map(p => p[1]);
    const lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.12 || 1, a = lo - pad, z = hi + pad;
    const X = i => L + i * (w - L - R) / (K.pts.length - 1), Y = x => Tp + (z - x) / (z - a) * (h - Tp - B);
    const step = Math.pow(10, Math.floor(Math.log10((z - a) / 2))) * ((z - a) / Math.pow(10, Math.floor(Math.log10((z - a) / 2))) > 5 ? 2 : 1);
    let grid = '';
    for (let g = Math.ceil(a / step) * step; g <= z; g += step) grid += `<line x1="${L}" x2="${w - R}" y1="${Y(g).toFixed(0)}" y2="${Y(g).toFixed(0)}" stroke="#1e2a44"/><text x="${L - 8}" y="${(Y(g) + 4).toFixed(0)}" text-anchor="end" class="ax">${Math.round(g).toLocaleString()}</text>`;
    const b0 = X(K.band) - 10, b1 = X(K.pts.length - 1) + 10;
    const band = K.band > 0 ? `<rect x="${b0.toFixed(0)}" y="${Tp - 6}" width="${(b1 - b0).toFixed(0)}" height="${h - Tp - B + 6}" rx="8" fill="#4f8ff7" opacity=".09"/><text x="${((b0 + b1) / 2).toFixed(0)}" y="${h - B - 8}" text-anchor="middle" class="ax" fill="#8fb6ff">그 주</text>` : '';
    const pts = K.pts.map((p, i) => `${X(i).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ');
    const hiI = v.indexOf(hi), last = K.pts.length - 1, chg = (v[last] / v[K.band > 0 ? K.band - 1 : 0] - 1) * 100;
    const labs = [0, Math.round(last / 3), Math.round(last * 2 / 3), last].map(i => `<text x="${X(i).toFixed(1)}" y="${h - 8}" text-anchor="middle" class="ax">${md(K.pts[i][0])}</text>`).join('');
    const hiL = hiI !== last ? `<circle cx="${X(hiI).toFixed(1)}" cy="${Y(hi).toFixed(1)}" r="5" fill="#e8edf7" stroke="#111a2e" stroke-width="2"/><text x="${(X(hiI) - 12).toFixed(1)}" y="${(Y(hi) + 5).toFixed(1)}" text-anchor="end" class="lb">고점 ${Math.round(hi).toLocaleString()}</text>` : '';
    const lst = `<circle cx="${X(last).toFixed(1)}" cy="${Y(v[last]).toFixed(1)}" r="5" fill="${chg >= 0 ? '#34d399' : '#ef5350'}" stroke="#111a2e" stroke-width="2"/>` +
      `<text x="${X(last).toFixed(1)}" y="${(Y(v[last]) + (hiI === last ? -12 : 24)).toFixed(1)}" text-anchor="end" class="lb">${md(K.pts[last][0])} ${Math.round(v[last]).toLocaleString()}${K.band > 0 ? ` (그 주 ${sgn(chg)}%)` : ''}</text>`;
    return `<svg class="op8-kl" viewBox="0 0 ${w} ${h}" role="img" aria-label="코스피 종가">${grid}${band}<polyline points="${pts}" fill="none" stroke="#a9b4c6" stroke-width="2" stroke-linejoin="round"/>${hiL}${lst}${labs}</svg>`;
  }
  const rvList = xs => `<ul class="op8-rv">${xs.map(x => `<li>${pill(x.label, x.tone)}<span>${esc(x.t)}</span></li>`).join('')}</ul>`;
  function weeklyHtml(W, K) {
    if (!W) return `<section class="op8-sec">${sh('주간 인사이트', '매주 일요일')}<div class="op8-mo"><b>첫 주간 인사이트는 일요일에 나온다</b>한 주의 매일 의견과 숫자를 묶어 무엇이 먼저 움직였는지, 지난주 판단에서 맞은 것과 놓친 것, 이번 주 판단을 쓴다.</div></section>`;
    const side = (W.review.length ? `<h3>지난 판단 돌아보기</h3>${rvList(W.review)}` : '') +
      (W.next.length ? `<h3${W.review.length ? ' class="op8-mt2"' : ''}>이번 주 판단</h3>${rvList(W.next)}` : '');
    return `<section class="op8-sec">${sh('주간 인사이트', '한 주의 매일 의견과 숫자를 묶음', `<span class="op8-tag">${esc(dayL(W.row.for_date))}</span>`)}<div class="op8-wk${side ? '' : ' op8-one'}">` +
      `<div class="op8-panel"><h3>${esc(W.title)}</h3>${kline(K)}${W.text ? `<p>${esc(W.text)}</p>` : ''}</div>` + (side ? `<div class="op8-panel">${side}</div>` : '') + `</div></section>`;
  }
  function monthlyHtml(Mo) {
    if (!Mo) return `<section class="op8-sec">${sh('월간 인사이트', '매달 1일')}<div class="op8-mo"><b>첫 월간 인사이트는 1/1에 나온다</b>한 달의 매일 의견과 주간 인사이트를 모아 시장이 어디서 어디로 갔는지, 의견이 어떻게 바뀌었는지, 맞은 것과 놓친 것, 다음 달 판단을 쓴다.</div></section>`;
    return `<section class="op8-sec">${sh('월간 인사이트', '', `<span class="op8-tag">${esc(dayL(Mo.row.for_date))}</span>`)}<div class="op8-wk">` +
      `<div class="op8-panel"><h3>${esc(Mo.title)}</h3>${Mo.text ? `<p>${esc(Mo.text)}</p>` : ''}</div>` +
      `<div class="op8-panel">${Mo.review.length ? `<h3>지난달 판단 돌아보기</h3>${rvList(Mo.review)}` : ''}${Mo.next.length ? `<h3${Mo.review.length ? ' class="op8-mt2"' : ''}>다음 달 판단</h3>${rvList(Mo.next)}` : ''}</div></div></section>`;
  }

  function render(M) {
    return `<div class="op8">${hero(M)}${six(M)}` +
      `<section class="op8-sec op8-two"><div>${sh('특이점 이슈와 뉴스', '반응이 엇갈린 것, 처음 보인 신호')}${issuesHtml(M.issues)}</div>` +
      `<div>${sh('다가오는 주의할 일정', SCHED_SRC[M.sched.src])}${schedHtml(M.sched)}</div></section>` +
      `<section class="op8-sec">${sh('주목할 섹터와 종목', '많아야 세 개, 산다면 조건까지')}${picksHtml(M.picks)}</section>` +
      weeklyHtml(M.weekly, M.kline) + monthlyHtml(M.monthly) + `</div>`;
  }

  const api = { render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OpView = api;
})(this);
