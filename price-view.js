// 1 물가금리정책 탭 그리기 (시안 docs/구성안/2026-12-03_물가금리_시안.html)
// 계산은 price-core.js(PriceCore.build 결과 P), 틀은 frame.js. 1층 판정과 금리 성적표 → 정부정책(policy-core.js). 2층 지표별 차트는 index.html.
// 판정 문장은 이 탭 숫자로 쓴 자동 문장(투자의견은 투자의견 탭에만)
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const { C: K, sc, path, dot, esc } = F;
  const f1 = v => (v == null ? '–' : v.toFixed(1)), f2 = v => (v == null ? '–' : v.toFixed(2));
  const sg = (v, d = 2) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d));
  const md = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const col = t => K[t] || K.grey;

  // ── 1층 금리 성적표 (12/10 사용자, 12/16 고침): 줄마다 항목과 왜 중요한가 | 지금 | 1년 전 | 1년 흐름 | 기준선 | 위치 | 발표 ──
  // 12/16 사용자: 2층 물가 표의 좋은 점(큰 흐름 차트, 1년 전, 발표)을 1층 틀에 가져옴. 설명 문구와 기준선 칸은 그대로
  // 1년 흐름: 첫 선은 그 줄 색, 둘째 선(근원과 헤드라인 중 다른 쪽, 10Y−3M, 한국 소비자물가)은 흐리게, ref는 기준선 점선, 끝점은 지금
  function spark(lines, c, ref) {
    const ls = (lines || []).filter(v => v && v.length > 1);
    if (!ls.length) return '';
    const W = 150, H = 40, all = ls.flat().concat(ref == null ? [] : [ref]);
    const lo = Math.min(...all), hi = Math.max(...all), p = (hi - lo) * 0.12 || 0.1;
    const Y = x => sc(x, lo - p, hi + p, H - 4, 4);
    let o = ref == null ? '' : `<line x1="4" x2="${W - 6}" y1="${Y(ref).toFixed(1)}" y2="${Y(ref).toFixed(1)}" stroke="${K.info}" stroke-dasharray="3 3" opacity=".8"/>`;
    ls.slice().reverse().forEach((v, kk) => {
      const k = ls.length - 1 - kk, X = i => sc(i, 0, v.length - 1, 4, W - 6);
      o += `<path d="${path(v.map((_, i) => X(i)), v.map(Y))}" fill="none" stroke="${k ? K.grey : c}" stroke-width="${k ? 1.4 : 2}" opacity="${k ? 0.6 : 1}"/>`;
      if (!k) o += dot(X(v.length - 1), Y(v.at(-1)), 3.5, c, true);
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="f-svg">${o}</svg>`;
  }
  // 발표: 물가는 지난과 다음(몇 월분), 금리 결정은 캘린더의 FOMC, 점도표, 금통위(cal), 시장 금리는 매 영업일
  function relCell(r, cal) {
    const x = r.rel;
    if (!x) return '<span class="t3">–</span>';
    if (x.every) return `<span class="t3">${esc(x.every)}</span>`;
    const y = x.cal ? { ...(cal?.[x.cal] || {}), ...(x.last ? { last: x.last } : {}) } : x;
    const nm = { FOMC: 'FOMC', SEP: '점도표', BOK: '금통위' }[x.cal] || '';
    const out = [y.last && `지난 ${md(y.last)}`, y.next && `<b>다음 ${md(y.next)}</b>${y.nextOf ? ` <span class="t3">(${esc(y.nextOf)}분)</span>` : nm ? ` <span class="t3">${nm}</span>` : ''}`].filter(Boolean);
    return out.length ? out.join('<br>') : '<span class="t3">–</span>';
  }
  function scorecard(P, cal) {
    const rows = P.card || [];
    if (!rows.length) return '';
    const hd = `<div class="pr-sc-r hd"><span>항목과 왜 중요한가</span><span>지금</span><span>1년 전</span><span>1년 흐름</span><span>기준선</span><span>위치</span><span>발표</span></div>`;
    let g = null;
    return `<div class="pr-sc">${hd}` + rows.map(r => {
      const c = col(r.tone), sp = r.dots ? spark([[P.fed.mid, ...r.dots.map(x => x[1])]], c) : spark(r.spark, c, r.ref);
      const gh = r.grp && r.grp !== g ? `<div class="pr-sc-g">${esc(r.grp)}</div>` : '';
      g = r.grp;
      return gh + `<div class="pr-sc-r"><div class="nm"><b>${esc(r.name)}</b><div class="w">${esc(r.why)}</div></div>` +
        `<div class="nw"><span class="big" style="color:${c}">${esc(r.big)}</span><div class="t3">${esc(r.asOf || '')}</div></div>` +
        `<div class="y1">${r.y1 ? esc(r.y1) : '<span class="t3">–</span>'}</div>` +
        `<div class="sp">${sp}${r.dots ? `<div class="t3 f-sm">${esc(r.dots.map(x => `${String(x[0]).slice(2)}말 ${f1(x[1])}`).join(' · '))}</div>` : ''}</div>` +
        `<div class="ln">${esc(r.line || '')}</div>` +
        `<div class="ps"><b style="color:${c}">${esc(r.pos || '')}</b><div class="t3">${esc(r.sub || '')}</div></div>` +
        `<div class="rl">${relCell(r, cal)}</div></div>`;
    }).join('') + `</div>`;
  }

  // ── 1층 아래 '물가와 연준이 가는 길'(12/16 사용자: 2층 근거를 지운 뒤 다시 살림) 다음 물가 발표 | 근원 PCE 앞으로 | 연준 점도표, 아래에 물가를 미는 힘 ──
  const T = F.T, svg = F.svg, hline = F.hline;
  const diamond = (x, y, c, s = 6) => `<rect x="${(x - s).toFixed(1)}" y="${(y - s).toFixed(1)}" width="${s * 2}" height="${s * 2}" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})" fill="${c}"/>`;
  const lvl = v => (v == null ? K.grey : v >= 3 ? K.dn : v >= 2.5 ? K.mid : K.up);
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
  function ahead(P, today, ops) {
    const I = P.infl, fed = P.fed;
    if (!I && !fed) return '';
    const C = I?.rows.find(r => r.name === '근원 PCE'), pc = I?.proj?.core || [];
    const lead = C ? `근원 PCE <b style="color:${lvl(C.yoy)}">${f2(C.yoy)}%</b>(${+C.ym.slice(5)}월분), 연준 목표 2%보다 ${f2(C.yoy - 2)}%p 높다` +
      (pc.length ? `. 연준은 ${pc.map(([y, v]) => `${String(y).slice(2)}년 말 ${f1(v)}%`).join(', ')}로 내려온다고 본다 <span class="t3">(${md(I.proj.date)} 경제전망)</span>` : '') : '';
    const cols = [
      I && `<div><div class="f-mini">다음 물가 발표와 시장 예상 <span class="t3">(연은 예측 = 클리블랜드 연은 나우캐스트, 매일 갱신하는 모형 추정)</span></div>${nextBox(I, P.relOf, ops)}</div>`,
      I && `<div><div class="f-mini">근원 PCE 앞으로 <span class="t3">(점선은 연준 연말 전망 중간값)</span></div>${aheadChart(I)}</div>`,
      fed && `<div><div class="f-mini">연준 점도표 <span class="t3">(흰 선 기준금리, 파란 점선 연말 중간값, 점선 장기 중립)</span></div>${fed.dots.length ? fedChart(fed, today) : '<div class="f-wait">점도표 자료가 없습니다</div>'}${fed.meaning ? `<div class="t3 f-sm">${esc(fed.meaning)}</div>` : ''}</div>`,
    ].filter(Boolean);
    const forces = I?.forces?.length ? `<div class="f-mini" style="margin-top:12px">물가를 미는 힘</div><div class="pr-forces">${I.forces.map(x => `<div class="fc"><i style="background:${col(x.tone)}"></i>${esc(x.name)} <b style="color:${col(x.tone)}">${esc(x.val)}</b> ${esc(x.what)} <span class="t3 f-sm">${esc(x.note)}</span></div>`).join('')}</div>` : '';
    return F.card({ title: '물가와 연준이 가는 길', small: I?.short || '', chip: I?.chip,
      body: (lead ? `<div class="pr-lead">${lead}</div>` : '') + `<div class="pr-g3">${cols.join('')}</div>` + forces, mean: I?.meaning });
  }

  // ── 1층 아래 정부정책 (계산 policy-core.js, 12/10 사용자) ──
  // 판정 한 줄 → 받치는 쪽과 누르는 쪽 이름 → 정책 표(정책과 내용 | 단계 | 증시에 | 다음 확인). 끝난 정책은 DB에만 남는다
  function policy(PL, err, today) {
    const ymd = d => (d && today && d.slice(0, 4) !== today.slice(0, 4) ? `${d.slice(2, 4)}년 ${md(d)}` : md(d));  // 올해가 아니면 해를 붙인다
    const head = `<div class="d-ch"><div><div class="d-ct">정부정책 <small class="f-small">증시에 닿는 한국과 미국 정책${PL ? `, 진행 중 ${PL.live.length}건, 보이는 것 ${PL.shown.length}건` : ''}</small></div></div>${PL?.chip ? F.chip(PL.chip[0], PL.chip[1]) : ''}</div>`;
    if (!PL) return `<div class="d-card f-card pl-card">${head}<div class="f-wait">${err ? `정책 자료를 받지 못했습니다 (${esc(err)})` : '정책 자료를 불러오는 중입니다'}</div></div>`;
    const names = (xs, w, t) => (xs.length ? `<span><b class="${t}">${w}</b> ${xs.map(r => esc(r.name)).join(', ')}</span>` : '');
    const by = d => PL.shown.filter(r => r.dir === d);
    const sides = `<div class="pl-sides">${names(by('up'), '받침', 'up')}${names(by('down'), '부담', 'dn')}${names(by('mixed'), '엇갈림', 'mid')}</div>`;
    const ICON = { up: '▲', dn: '▼', mid: '◆' };
    const rows = PL.shown.map(r => {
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
        // 일주일 넘게 바뀌지 않은 정책은 표에서 숨김(판정 한 줄과 투자의견에는 들어감)
    const hid = PL.live.length - PL.shown.length;
    return `<div class="d-card f-card pl-card">${head}<div class="pl-head">${esc(PL.head)}</div>${sides}` + (PL.shown.length ? hd + rows : `<div class="t3" style="margin-top:6px">최근 일주일 바뀐 정책이 없습니다</div>`) +
      (hid ? `<div class="t3 f-sm" style="margin-top:6px">일주일 넘게 바뀐 것 없고 확인 날도 일주일 밖인 ${hid}건은 숨김(판정 한 줄에는 들어감)</div>` : '') +
      `<div class="t3 f-sm" style="margin-top:8px">매일 08:10 채널 정리가 정책브리핑 부처 보도자료, 한국은행, 연준, 백악관, USTR, 연방관보와 채널에서 나온 정책 이야기 중 증시에 닿는 것만 골라 고친다. 정책 이름을 누르면 근거 원문.` +
      (PL.lastChanged ? ` 마지막 변화 ${md(PL.lastChanged)}` : '') + `</div></div>`;
  }
  const PC_STAGES = ['검토', '발표', '국회', '시행'];

  // ── 쪽 전체: 1층 판정과 금리 성적표 → 물가와 연준이 가는 길 → 정부정책. 2층 근거 카드는 12/16 사용자 요청으로 지움(좋은 점은 성적표로 옮김), 아래는 index.html의 지표별 차트 ──
  // cal = 캘린더의 금리 결정일 { FOMC, SEP, BOK: { last, next } }, ops = 투자의견 목록(물가 발표의 시장 예상을 일정 sched에서 찾는다), PL = 정부정책, plErr = 그 오류
  function render(P, fail, cal, today, ops, PL, plErr) {
    const V = P.verdict, head = V ? `${V.v}: ${V.why}` : '자료를 불러오는 중입니다';
    const fd = P.fed?.fromStatement;
    const body = scorecard(P, cal) +
      `<div class="t3 f-sm" style="margin-top:8px">${fd ? `기준금리는 ${md(fd.d)} 연준 발표문 값(FRED는 하루쯤 늦게 반영). ` : ''}` +
      `2년물, 10년물, 하이일드는 FRED 매 영업일, ${P.dxy ? 'DXY와 엔은 야후 파이낸스 매일 종가' : '달러와 엔은 FRED 주 1회(5~10일 늦음)'}, 물가는 월별 발표, 한국 기준금리와 소비자물가는 한국은행 ECOS 월별. ` +
      `물가 지금 값은 1년 전 같은 달보다 몇 % 올랐나(전년비)</div>`;
    let h = F.hero({ head, headSrc: '숫자 규칙으로 쓴 이 탭의 판정', body });
    if (fail?.length) h += `<div class="f-warn">받지 못한 자료: ${esc(fail.join(', '))}. 그 칸은 비어 있습니다</div>`;
    return h + ahead(P, today, ops) + policy(PL, plErr, today);
  }

  const api = { render, policy, scorecard, expOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PriceView = api;
})(this);
