// 1 물가금리정책 탭 그리기 (시안 docs/구성안/2026-12-03_물가금리_시안.html)
// 계산은 price-core.js(PriceCore.build 결과 P), 틀은 frame.js. 1층 판정, 다음 물가 발표, 금리 성적표. 2층 지표별 차트는 index.html.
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

  // ── 판정 칸 안 '다음 물가 발표' 한 줄(12/23 사용자: '물가와 연준이 가는 길'과 정부정책을 지우고 꼭 필요한 것만 1층에) ──
  // 발표 날짜, 시장 예상(투자의견 일정 sched), 연은 예측(클리블랜드 연은 나우캐스트 근원 전년비). 가까운 발표부터
  function expOf(ops, d, re) {
    for (const o of ops || []) for (const x of o.body?.sched || []) if (x.d === d && re.test(x.t || '') && x.exp) return { exp: x.exp, at: o.for_date };
    return null;
  }
  function nextLine(P, ops) {
    const I = P.infl, rel = P.relOf;
    if (!I || !rel) return '';
    const xs = ['PCE', 'CPI'].map(k => ({ k, x: rel[k] })).filter(o => o.x?.next).sort((a, b) => a.x.next.localeCompare(b.x.next));
    if (!xs.length) return '';
    const one = ({ k, x }) => {
      const nx = expOf(ops, x.next, new RegExp(k)), nc = I.nowcast?.[k];
      return `<b>${k}</b> ${md(x.next)}${x.nextOf ? `(${esc(x.nextOf)}분)` : ''}` + (nx ? `, 시장 예상 ${esc(nx.exp)}` : '') +
        (nc ? `, 연은 예측 근원 ${f2(nc.core.yoy)}%` : '');
    };
    return `<div class="pr-next"><span class="t3">다음 물가 발표</span> ${xs.map(one).join(' <span class="t3">|</span> ')}</div>`;
  }

  // ── 쪽 전체: 1층 판정, 다음 물가 발표, 금리 성적표. 아래는 index.html의 지표별 차트 ──
  // cal = 캘린더의 금리 결정일 { FOMC, SEP, BOK: { last, next } }, ops = 투자의견 목록(물가 발표의 시장 예상을 일정 sched에서 찾는다)
  function render(P, fail, cal, ops) {
    const V = P.verdict, head = V ? `${V.v}: ${V.why}` : '자료를 불러오는 중입니다';
    const fd = P.fed?.fromStatement;
    const body = nextLine(P, ops) + scorecard(P, cal) +
      `<div class="t3 f-sm" style="margin-top:8px">${fd ? `기준금리는 ${md(fd.d)} 연준 발표문 값(FRED는 하루쯤 늦게 반영). ` : ''}` +
      `2년물, 10년물, 하이일드는 FRED 매 영업일, ${P.dxy ? 'DXY와 엔은 야후 파이낸스 매일 종가' : '달러와 엔은 FRED 주 1회(5~10일 늦음)'}, 물가는 월별 발표, 한국 기준금리와 소비자물가는 한국은행 ECOS 월별. ` +
      `물가 지금 값은 1년 전 같은 달보다 몇 % 올랐나(전년비)</div>`;
    let h = F.hero({ head, headSrc: '숫자 규칙으로 쓴 이 탭의 판정', body });
    if (fail?.length) h += `<div class="f-warn">받지 못한 자료: ${esc(fail.join(', '))}. 그 칸은 비어 있습니다</div>`;
    return h;
  }

  // ── VIX 계기판(투자의견 제목 칸 오른쪽, 12/26 사용자: 자동차 계기판처럼). 눈금 10~50, 초록 20 아래, 노랑 20~30, 빨강 30 위 ──
  function vixGauge(x, failed) {
    if (!x) return failed ? '<div class="vx t3">VIX를 받지 못했습니다</div>' : '';
    const cx = 100, cy = 96, R = 72, ang = v => Math.PI * (1 - (Math.min(50, Math.max(10, v)) - 10) / 40);
    const at = (v, r) => `${(cx + r * Math.cos(ang(v))).toFixed(1)},${(cy - r * Math.sin(ang(v))).toFixed(1)}`;
    const arc = (a, b, c) => `<path d="M${at(a, R)} A${R},${R} 0 0 1 ${at(b, R)}" fill="none" stroke="${c}" stroke-width="15"/>`;
    const lab = v => { const [X, Y] = at(v, R + 18).split(','); return `<text x="${X}" y="${(+Y + 4).toFixed(1)}" text-anchor="middle">${v}</text>`; };
    const a = ang(x.v), nx = cx + 58 * Math.cos(a), ny = cy - 58 * Math.sin(a), px = 5 * Math.sin(a), py = 5 * Math.cos(a);
    const svg = `<svg viewBox="0 0 200 106" role="img" aria-label="VIX ${f1(x.v)}, ${esc(x.word)}">` + arc(10, 19.7, K.up) + arc(20.3, 29.7, K.mid) + arc(30.3, 50, K.dn) + [10, 20, 30, 40, 50].map(lab).join('') +
      `<polygon points="${(cx + px).toFixed(1)},${(cy + py).toFixed(1)} ${(cx - px).toFixed(1)},${(cy - py).toFixed(1)} ${nx.toFixed(1)},${ny.toFixed(1)}" fill="${K.tx}"/><circle cx="${cx}" cy="${cy}" r="8" fill="${K.tx}"/></svg>`;
    return `<div class="vx" title="${esc(`20 아래 평소, 20~30 흔들림, 30 위 공포. ${x.note}`)}">${svg}<div class="vx-t"><span class="vx-n">VIX 공포지수</span><span class="vx-v">${f1(x.v)}<span class="vchip sm ${x.tone}">${esc(x.word)}</span></span>` +
      `<span class="vx-d">${md(x.d)} 종가${x.ago == null ? '' : `, 한 달 전 ${f1(x.ago)}`}</span></div></div>`;
  }

  const api = { render, vixGauge, scorecard, expOf, nextLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PriceView = api;
})(this);
