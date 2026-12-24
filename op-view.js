// ★ 투자의견 탭 그리기 (시안 2판 docs/구성안/2026-12-06_투자의견_매일한번_시안.html). 계산은 op-core.js, 스타일은 index.html의 '.op8' 묶음.
// 맨 위 한 칸(판정, 한 줄 결론 | 내 메모, 판정과 시장 어긋남 경고, 누르는 것, 받치는 것, 할 일, 돈이 가는 곳, 조건. 12/18 시안, 12/21 어긋남과 돈이 가는 곳) → 6개 탭 종합(카드 6장) → 특이점 2단(여덟까지, 누르면 원문. 일정은 12/24에 6번 카드로 옮김) → 주간 인사이트(한눈에, 글 전체는 접음).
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

  // 판정과 시장의 어긋남(코드가 계산, 12/21): 켜졌을 때만 맨 위에
  const driftHtml = D => (D?.on ? `<div class="op8-drift"><b>판정과 시장이 어긋남</b>${esc(D.text)}<small>코드가 지수로 계산한 경고. 의견이 "왜 아직 ${esc(D.stance)}인가"를 답해야 한다</small></div>` : '');

  // ── 오늘 의견 ──
  function hero(M) {
    const D = M.day;
    if (!D) return `<section class="op8-hero op8-one"><div><div class="op8-htop"><span class="op8-when">오늘 의견</span></div><p class="op8-say t3">아직 쓴 의견이 없습니다. 투자의견은 매일 08:30에 씁니다.</p></div></section>`;
    const r = D.row, b = r.body || {};
    const old = D.current ? '' : `<div class="op8-old">오늘 의견은 08:30에 씁니다. 아래는 ${esc(dayL(r.for_date))} 의견입니다</div>`;
    const back = b.back?.days ? `<span class="op8-tag">복귀 의견, ${esc(String(b.back.days))}일 만</span>` : '';
    const when = `${dayL(r.for_date)} ${M.slot || ''}`.trim() + (M.prevDay?.stance && r.stance && M.prevDay.stance !== r.stance ? `, 어제 ${M.prevDay.stance}에서 바뀜` : M.days > 1 ? `, ${r.stance} ${M.days}일째` : '');
    const X = M.top, Gt = M.gates, C = M.conds;
    const scale = M.scale?.some(x => x.on) ? `<div class="op8-scale">${M.scale.map(x => `<span class="${x.on ? 'on ' + T(r.tone) : ''}">${esc(x.t)}</span>`).join('')}</div>` : '';
    const side = (t, cls, xs) => `<div class="op8-sd3 ${cls}"><h3>${t}</h3>${xs.length ? `<ul>${xs.map(i => `<li><div><b>${esc(i.t)}</b>${i.n ? `<small>${esc(i.n)}</small>` : ''}</div>${i.no ? `<i title="${i.no}번 탭">${i.no}</i>` : ''}</li>`).join('')}</ul>` : '<p class="t3">뚜렷한 것이 없습니다</p>'}</div>`;
    const three = X ? `<div class="op8-three">${side('누르는 것', 'dn', X.press)}${side('받치는 것', 'up', X.hold)}<div class="op8-sd3 do"><h3>오늘 할 일</h3><ol>${X.todo.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div></div>` : '';
    // 돈이 가는 곳(12/21): 지수 판정이 경계여도 주도 테마는 따로 판정한다. 테마마다 낮은 카드 한 장, 넷을 한 줄에(12/24 사용자: 요약 페이지는 한눈에 파악되게). 첫 줄 이름과 판정, 근거 숫자, 할 일
    const lead = X?.lead?.length ? `<div class="op8-lead"><h3>돈이 가는 곳 <small>지수 판정과 따로 본 테마</small></h3><div class="op8-lc">${X.lead.map(i => `<div class="op8-lcd ${T(i.tone)}"><div class="op8-lch"><b>${esc(i.name)}</b>${i.mk === 'US' ? '<em>미국</em>' : ''}${pill(i.v, i.tone)}</div>${i.n ? `<small>${esc(i.n)}</small>` : ''}${i.do ? `<p>${esc(i.do)}</p>` : ''}</div>`).join('')}</div></div>` : '';
    // 판단이 바뀌는 조건(12/22 사용자: 한눈에 알게): 옮겨 갈 판정마다 카드 한 장. 머리는 화살표와 그 판정, 몇 개 충족인지 막대,
    //  아래는 조건마다 ✓/○, 조건, 지금 값. 체크 항목이 없는 조건(옛 의견, 주간 시나리오)은 조건 글 그대로
    const condCard = x => {
      const its = x.items || [], done = its.filter(i => i.ok).length, up = x.tone === 'up';
      const head = `<div class="op8-cch"><span class="op8-cca">${up ? '▲' : '▼'}</span><span class="op8-cct">${esc(x.label)}</span>${its.length ? `<span class="op8-ccn"><em>${done}</em>/${its.length}</span>` : ''}</div>` +
        (its.length ? `<div class="op8-ccb">${its.map(i => `<i class="${i.ok ? 'on' : ''}"></i>`).join('')}</div>` : '');
      const body = its.length ? `<ul>${its.map(i => `<li class="${i.ok ? 'ok' : ''}"><i>${i.ok ? '✓' : ''}</i><div><span>${esc(i.t)}</span>${i.now ? `<small>지금 ${esc(i.now)}</small>` : ''}</div></li>`).join('')}</ul>` : `<p>${esc(x.t)}</p>`;
      return `<div class="op8-cc ${up ? 'up' : 'dn'}">${head}${body}</div>`;
    };
    const cs = C ? [...C.items.filter(x => x.tone === 'up'), ...C.items.filter(x => x.tone !== 'up')] : [];
    const conds = cs.length ? `<div class="op8-box op8-conds"><h3>판단이 바뀌는 조건 <small>${r.stance ? `지금은 ${esc(r.stance)}. ` : ''}카드의 조건이 다 맞으면 그 판정으로 옮긴다${C.src === 'weekly' ? ' (주간의견 기준)' : ''}</small></h3>` +
      (Gt?.changed ? `<div class="op8-gchg">어제와 조건이 달라졌습니다${Gt.chg ? `: ${esc(Gt.chg)}` : '. 이유가 적혀 있지 않습니다'}</div>` : '') +
      `<div class="op8-ccs n${cs.length}">${cs.map(condCard).join('')}</div></div>` : '';
    const say = M.say.map(p => `<p>${esc(p)}</p>`).join('');
    return `<section class="op8-hero op8-one"><div>${old}` +
      // 판정 줄 오른쪽은 내 메모 칸(12/22 사용자). 판정 칩은 제목 줄에 이미 있어 뺐다(12/22 사용자: 글 자리가 좁아짐). 칸 안은 index.html이 한 번 만든 textarea를 끼운다(다시 그려도 쓰던 글 유지)
      `<div class="op8-toprow"><div class="op8-top"><div><div class="op8-line">${esc(X ? X.line : r.headline || '')}</div><span class="op8-when">${esc(when)}${X?.next ? `. 다음 고비 ${esc(X.next)}` : ''}</span>${back}</div></div><div class="op8-memo" data-op-memo></div></div>` +
      driftHtml(M.drift) + scale + three + lead + conds + (say ? `<details class="op8-more"${X ? '' : ' open'}><summary>자세한 의견</summary>${say}</details>` : '') + `</div></section>`;
  }

  // ── 6개 탭 종합: 3열 2줄 작은 칸. 칸마다 같은 모양의 줄(항목, 색 판정, 옅은 보조 숫자)로 딱 보면 파악되게(12/6 사용자: 물가와 금리 칸처럼) ──
  const none = t => `<div class="op8-nofig">${esc(t)}</div>`;
  const errBox = t => `<div class="op8-nofig dn">${esc(t)}</div>`;
  // 1년 흐름 미니 차트(12/16 사용자: 영역을 많이 차지하지 않게 흐름만). 첫 선은 판정 색, 둘째 선(근원과 헤드라인, 10Y−3M)은 흐리게,
  //  ref는 기준선 점선(2% 목표, 10년 5%, 금리차 0, 엔 160, 하이일드 4.5), 끝점은 지금 값
  function mini(ls0, tone, ref) {
    const ls = (ls0 || []).filter(v => Array.isArray(v) && v.length > 1);
    if (!ls.length || !F.sc) return '<i class="op8-sp"></i>';
    const W = 72, H = 20, all = ls.flat().concat(ref == null ? [] : [ref]);
    const lo = Math.min(...all), hi = Math.max(...all), p = (hi - lo) * 0.12 || 0.1, c = F.C[tone] || F.C.grey;
    const Y = v => F.sc(v, lo - p, hi + p, H - 2, 2);
    let o = ref == null ? '' : `<line x1="0" x2="${W}" y1="${Y(ref).toFixed(1)}" y2="${Y(ref).toFixed(1)}" stroke="${F.C.grey}" opacity=".6" stroke-dasharray="2 2"/>`;
    ls.forEach((v, k) => {
      const X = i => F.sc(i, 0, v.length - 1, 1, W - 4);
      o += `<path d="${F.path(v.map((_, i) => X(i)), v.map(Y))}" fill="none" stroke="${k ? F.C.grey : c}" opacity="${k ? 0.6 : 1}" stroke-width="${k ? 1 : 1.5}"/>`;
      if (!k) o += `<circle cx="${X(v.length - 1).toFixed(1)}" cy="${Y(v.at(-1)).toFixed(1)}" r="2.2" fill="${c}"/>`;
    });
    return `<svg class="op8-sp" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${o}</svg>`;
  }
  // 20거래일 그림: 막대(+ 초록, − 빨강) 또는 선. 폭은 칸에 맞춰 늘어난다
  function flowSvg(vals, line, color = '#c9d2e3') {
    const W = 200, H = 34, n = vals.length, cw = W / n, v = vals.filter(x => x != null);
    if (!v.length) return '<svg></svg>';
    let o;
    if (line) {
      const lo = Math.min(...v), hi = Math.max(...v), pts = vals.map((x, i) => (x == null ? null : `${((i + 0.5) * cw).toFixed(1)},${(H - 3 - (x - lo) / (hi - lo || 1) * (H - 6)).toFixed(1)}`)).filter(Boolean);
      o = `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" vector-effect="non-scaling-stroke"/>`;
    } else {
      const up = Math.max(0, ...v), dn = Math.max(0, ...v.map(x => -x)), k = (H - 2) / (up + dn || 1), y0 = 1 + up * k;
      o = `<line x1="0" x2="${W}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="#3a4a6b" vector-effect="non-scaling-stroke"/>` +
        vals.map((x, i) => (!x ? '' : `<rect x="${(i * cw + cw * 0.15).toFixed(1)}" y="${(x > 0 ? y0 - x * k : y0).toFixed(1)}" width="${(cw * 0.7).toFixed(1)}" height="${Math.max(0.8, Math.abs(x) * k).toFixed(1)}" fill="${x > 0 ? '#22c55e' : '#ef5350'}"/>`)).join('');
    }
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${o}</svg>`;
  }
  // 한 줄: 점, 항목, 판정(색), (미니 차트), 보조 숫자
  const lines = rows => `<div class="op8-ln${rows.some(x => x.spark) ? ' sp' : ''}">${rows.map(x => `<div${x.note ? ` title="${esc(x.k + " " + x.v + ", " + x.note)}"` : ""}>${dot(x.tone || 'n')}` +
    `<span class="k">${esc(x.k)}</span><b class="${x.tone ? T(x.tone) : ''}">${esc(x.v)}</b>${x.spark ? mini(x.spark, x.tone, x.ref) : ''}${x.note ? `<small>${esc(x.note)}</small>` : ''}</div>`).join('')}</div>`;
  const asof = t => (t ? `<div class="op8-asof">${esc(t)}</div>` : '');
  const figs = {
    // 1 물가금리정책: 금리 성적표 열 줄과 1년 흐름
    1: x => (x ? lines(x.rows) + asof(x.asOf) : none('물가금리정책 자료를 불러오는 중')),
    // 2 경기와 밸류: 한 줄 결론 → 앤트로픽 ARR → 방향 셋 → 코스피 자리(2번 탭과 같은 그림)
    2: x => {
      if (!x) return none('경기와 밸류 자료를 불러오는 중');
      if (x.err) return errBox(x.err);
      const CV = root.CycleView, A = x.arr;
      return (x.line ? `<p class="op8-sum">${esc(x.line)}</p>` : '') +
        (A ? `<div class="op8-arr" title="06.ai 추정, ${esc(A.asOf)}까지"><div><span class="k">앤트로픽 연 매출(ARR)</span><b>${esc(A.big)}</b><em class="${T(A.tone)}">${esc(A.word)}</em></div><div>${flowSvg(A.vals, true, '#f2994a')}` +
          `<small><span>${A.was ? `1년 전 ${esc(A.was.v)}, ${A.was.x.toFixed(A.was.x >= 10 ? 0 : 1)}배` : ''}</span><span>4주 ${A.chg > 0 ? '+' : '−'}${Math.abs(Math.round(A.chg))}%</span></small></div></div>` : '') +
        (x.rows.length ? lines(x.rows) : '') + (x.yard && CV ? `<div class="op8-val">${CV.kospiLine(x.yard)}<p>${esc(x.price)}</p></div>` : '') + asof(x.asOf);
    },
    // 3 수급과 차트: 한 줄 결론 → 코스피 선과 수급 막대 네 줄(같은 날짜 축)
    3: x => (!x ? none('수급 자료를 불러오는 중') : x.err ? errBox(x.err) : `<p class="op8-sum">${esc(x.line)}</p><div class="op8-fl"><div class="hd"><span>${esc(x.span)}</span><span class="lg"><i class="up"></i>주가를 받침 <i class="dn"></i>누름</span><span>5일 합</span></div>` +
      (x.kospi ? `<div><div class="nm"><span>코스피</span><b class="${T(x.kospi.tone)}">${esc(x.kospi.word)}</b></div>${flowSvg(x.kospi.vals, true)}<div class="vl"><b>${esc(x.kospi.now)}</b><small>${esc(x.kospi.gap)}</small></div></div>` : '') +
      x.rows.map(r => `<div title="${esc(`${r.asOf}까지`)}"><div class="nm"><span>${esc(r.k)}</span><b class="${T(r.tone)}">${esc(r.v)}</b></div>${flowSvg(r.vals)}<div class="vl"><b class="${r.up ? 'up' : 'dn'}">${esc(r.txt)}</b></div></div>`).join('') + `</div>` + asof(x.asOf)),
    // 4 종목과 섹터: 방향별 한 줄
    4: x => (x ? `<div class="op8-sgrid">${x.groups.map(g => `<div class="op8-srow">${pill(g.word, g.tone)}<div><div class="op8-snames">${esc(g.names.join(', '))}</div>` +
      g.picks.map(p => `<div class="op8-odd" title="${esc(p.why)}"><b>${esc(p.n)}</b><b class="${p.up ? 'up' : 'dn'}">${esc(p.chg)}</b><small>${esc(p.vr)}</small><p>${p.news ? '<span>기사</span> ' : ''}${esc(p.why)}</p></div>`).join('') +
      (g.one ? `<p class="op8-one">${esc(g.one)}</p>` : '') + `</div></div>`).join('')}</div>` + asof(`섹터 판단 ${x.weekOf}${x.chgOf ? `, 종목 등락 ${x.chgOf}` : ''}`) : none('관심섹터 자료를 불러오는 중')),
    // 5 채널과 인물: 효친클럽 텔레그램 특징주 하루 치(12/24 사용자)
    5: x => (!x ? none('효친클럽 자료를 불러오는 중') : x.none ? none('최근 4일 특징주 글 없음')
      : `<div class="op8-ni"><div class="hd"><b>특징주${x.day ? ` ${esc(x.day)}` : ''}</b>${x.miss ? `<span class="dn">${esc(x.miss)}</span>` : ''}</div>` +
        x.lines.map(r => `<p>${r.k ? `<span class="k">${esc(r.k)}</span>` : ''}${esc(r.v)}</p>`).join('') +
        (x.more ? `<div class="t3">나머지 ${x.more}줄은 5번 탭</div>` : '') + `</div>`),
    // 6 경제 일정: 다가오는 주의할 일정(12/24 사용자: 아래 칸과 겹쳐 이리로 합침). 누르면 이유, 예상, 좋음, 주의
    6: x => schedHtml(x),
  };
  // 카드는 div로 둔다. a로 감싸면 안쪽 링크에서 브라우저가 카드를 잘라 버린다(12/24)
  function card(c, fig) {
    const v = c.v ? pill(c.v, c.tone) : '<span class="op8-pill n">판정 없음</span>';
    const chg = c.chg ? `<div class="op8-chg2">${esc(c.chg)}</div>` : '';
    let body;
    try { body = figs[c.no](fig); } catch (e) { console.error(c.no + '번 칸 그리기 실패:', e); body = `<div class="op8-nofig dn">그리기 실패: ${esc(e.message || e)}</div>`; }
    return `<div class="op8-card" data-go="${c.page}" title="${esc(c.why || '')}"><div class="op8-ch"><span class="op8-no">${c.no}</span><b>${esc(c.name)}</b>${v}</div>${chg}` +
      `<div class="op8-fig">${body}</div>${c.why && !fig?.line && !fig?.groups ? `<p class="op8-why">${esc(c.why)}</p>` : ''}</div>`;
  }
  function six(M) {
    const src = M.graded ? `판정은 ${dayL(M.graded.for_date)} ${M.graded.kind === 'daily' ? '오늘 의견' : '주간의견'}, 숫자는 각 탭의 지금 값. 누르면 그 탭으로` : '아직 판정이 없어 숫자만 보입니다. 누르면 그 탭으로';
    const tally = M.graded ? `<span class="op8-tally">` + M.overview.map(g => `<span class="${g.tone}">${dot(g.tone)}${g.label} <b>${g.items.length}</b></span>`).join('') + `</span>` : '';
    return `<section class="op8-sec">${sh('6개 탭 종합', src, tally)}<div class="op8-grid">${[...M.cards].sort((x, y) => x.no - y.no).map(c => card(c, M.figs[c.no])).join('')}</div></section>`;
  }

  // ── 특이점과 일정 ──
  // 한 줄에 제목과 '그래서'만, 누르면 의견의 원문과 출처가 다 나온다(12/18 사용자: 글이 많고 두꺼워 눈에 안 들어온다, 한눈에)
  const sents = t => String(t).split(/(?<=[.。])\s+/).filter(Boolean);
  function issuesHtml(I) {
    if (!I.length) return `<div class="op8-empty">오늘 의견에 특이점이 없습니다</div>`;
    const row = x => { const so = x.so || sents(x.body).at(-1) || '';
      return `<details class="op8-row"><summary>${dot(x.tone)}<div>${x.tag ? `<em>${esc(x.tag)}</em>` : ''}<b>${esc(x.head)}</b>${so ? `<span class="so">${esc(so)}</span>` : ''}</div></summary>` +
        `<div class="op8-full">${sents(x.body).map(t => `<p>${esc(t)}</p>`).join('')}<small>${[x.nos ? `근거 ${esc(x.nos)}` : '', x.src ? `출처 ${esc(x.src)}` : ''].filter(Boolean).join(', ')}</small></div></details>`; };
    // 2단(12/24 사용자). 앞 절반이 왼쪽이라 폰에서 한 줄로 서도 순서가 그대로다
    const half = Math.ceil(I.length / 2);
    return `<div class="op8-two">${[I.slice(0, half), I.slice(half)].filter(a => a.length).map(a => `<div class="op8-list">${a.map(row).join('')}</div>`).join('')}</div>`;
  }
  // 일정 목록: 6번 카드 안에 들어간다
  // 예상, 좋음, 주의 세 줄(있는 것만). 6번 탭(cal-view.js)도 같은 모양
  const planHtml = x => (x.exp || x.good || x.bad ? `<div class="pl-box">` + [['exp', '예상'], ['good', '좋음'], ['bad', '주의']]
    .filter(([k]) => x[k]).map(([k, l]) => `<div class="pl-row"><i class="pl-${k}">${l}</i><span>${esc(x[k])}</span></div>`).join('') + `</div>` : '');
  function schedHtml(S) {
    if (!S?.items.length) return none('2주 안 일정이 없습니다');
    // 좋음과 주의는 기준까지만(콜론 앞), 예상과 이유는 펼치면
    const cut = t => String(t).split(/:\s/)[0];
    const row = x => `<details class="op8-row${x.big ? ' hot' : ''}"><summary><div class="op8-sd">${esc(md(x.d))}${x.when ? `<small>${esc(x.when.replace(/\s*\(.*\)\s*$/, ''))}</small>` : ''}</div><div><b>${esc(x.t)}</b>` +
      (x.good || x.bad ? [['good', '좋음'], ['bad', '주의']].filter(([k]) => x[k]).map(([k, l]) => `<span class="gb"><i class="pl-${k}">${l}</i>${esc(cut(x[k]))}</span>`).join('') : x.w ? `<span class="so">${esc(x.w)}</span>` : '') +
      `</div></summary><div class="op8-full">${x.when ? `<p>${esc(x.when)}</p>` : ''}${x.w ? `<p>${esc(x.w)}</p>` : ''}${planHtml(x)}</div></details>`;
    const more = S.items.slice(5);
    return `<div class="op8-list">${S.items.slice(0, 5).map(row).join('')}${more.length ? `<details class="op8-rest"><summary>일정 ${more.length}개 더 보기</summary>${more.map(row).join('')}</details>` : ''}</div>`;
  }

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
  // 주간 인사이트: 판정과 한 줄 → 코스피 한 주와 지난주 일 → 옮겨 간 것, 이번 주 할 일, 지난 판단 채점 → 바뀌는 조건. 본문 전체는 접어 둔다(12/18)
  //  top이 없는 옛 주간은 제목, 코스피, 채점만 보이고 본문은 접는다. 옛 형식의 next는 본문 아래 문장으로 잇는다
  // 지난 판단 채점(12/21): 왼쪽 코드 채점(가격, Claude가 고칠 수 없음), 오른쪽 Claude 채점. 한 줄 전체
  function scoreRow(S, W) {
    const box = (t, body, cls = '') => `<div class="op8-sd3 ${cls}"><h3>${t}</h3>${body}</div>`;
    const LT = { '맞음': 'up', '무난': 'mid', '빗나감': 'dn', '늦음': 'dn', '자료 없음': 'n' };
    const pc = v => `<span class="${v > 0 ? 'up' : v < 0 ? 'dn' : ''}">${sgn(v)}%</span>`;
    const lines = [];
    for (const v of S?.verdicts || []) lines.push(`<li>${pill(v.label, LT[v.label] || 'mid')}<span>${esc(v.stance)} ${md(v.from)}~${v.to ? md(v.to) : '지금'}: 코스피 ${v.ks == null ? '–' : sgn(v.ks) + '%'}, 코스닥 ${v.kq == null ? '–' : sgn(v.kq) + '%'}</span></li>`);
    const P = S?.picks;
    if (P?.n) lines.push(`<li>${pill(P.beat * 2 > P.n ? '잘 고름' : '못 고름', P.beat * 2 > P.n ? 'up' : 'dn')}<span>주목 종목 ${P.n}개 중 ${P.beat}개가 지수보다 나음. 평균 ${sgn(P.mean)}%p, 중간값 ${sgn(P.median)}%p` +
      `${P.kr ? `. 국내 ${P.kr.n}개 ${sgn(P.kr.mean)}%p` : ''}${P.us ? `, 미국 ${P.us.n}개 ${sgn(P.us.mean)}%p` : ''}${P.noStock?.length ? `<small> 종목 없이 섹터만 적어 못 센 것 ${P.noStock.length}개</small>` : ''}</span></li>`);
    if (S?.story?.length) lines.push(`<li>${pill('엇갈림', 'dn')}<span>이야기는 이어짐인데 4주 지수보다 뒤처짐: ${S.story.map(x => `${esc(x.name)} ${sgn(x.diff)}%p`).join(', ')}</span></li>`);
    else if (S?.story) lines.push(`<li>${pill('없음', 'n')}<span>이야기는 이어짐인데 가격이 지수보다 크게 뒤처진 관심종목은 없다</span></li>`);
    const tbl = P?.rows?.length ? `<details class="op8-more"><summary>주목 종목 ${P.n}개 전부 보기</summary><table class="op8-sct"><thead><tr><th>종목</th><th>처음 고른 날</th><th>그 뒤</th><th>같은 기간 지수</th><th>차이</th></tr></thead><tbody>` +
      P.rows.map(x => `<tr><td>${esc(x.n)}${x.mk === 'US' ? ' <small>미국</small>' : ''}</td><td>${md(x.d)}</td><td>${pc(x.ret)}</td><td>${esc(x.bench)} ${pc(x.idx)}</td><td>${pc(x.diff)}p</td></tr>`).join('') +
      `</tbody></table><p class="t3" style="font-size:12px">기준은 처음 고른 날 직전 주 종가(주봉), 국내는 ${P.rows.some(x => x.bench === '코스닥') ? '코스피나 코스닥' : '코스피'}, 미국은 S&P500(SPY). 같은 종목을 여러 날 골라도 처음 고른 날 하나로 센다</p></details>` : '';
    const left = lines.length ? box('숫자 채점 <small>코드가 가격으로 계산, Claude가 고칠 수 없음</small>', `<ul class="op8-sc">${lines.join('')}</ul>${tbl}`) : '';
    const cnt = l => W.review.filter(x => x.label === l).length, half = cnt('절반 맞음');
    const right = W.review.length ? box(`Claude 채점 <small>맞음 ${cnt('맞음')}${half ? `, 절반 맞음 ${half}` : ''}, 놓침 ${cnt('놓침')}</small>`, `<ul class="op8-wr">${W.review.map(x => `<li>${pill(x.label, x.tone)}<span>${esc(x.s || x.t)}</span></li>`).join('')}</ul>`) : '';
    return left || right ? `<div class="op8-score">${left || box('숫자 채점', '<p class="t3">가격 자료를 불러오는 중</p>')}${right}</div>` : '';
  }
  function weeklyHtml(W, K, prev, S) {
    if (!W) return `<section class="op8-sec">${sh('주간 인사이트', '매주 일요일')}<div class="op8-mo"><b>첫 주간 인사이트는 일요일에 나온다</b>한 주의 매일 의견과 숫자를 묶어 무엇이 먼저 움직였는지, 지난주 판단에서 맞은 것과 놓친 것, 이번 주 판단을 쓴다.</div></section>`;
    const r = W.row, X = W.top, box = (t, body, cls = '') => `<div class="op8-sd3 ${cls}"><h3>${t}</h3>${body}</div>`;
    const was = prev?.stance && r.stance && prev.stance !== r.stance ? `, 지난주 ${prev.stance}에서 바뀜` : '';
    const chart = kline(K), kbox = chart ? box('코스피 한 주', chart) : '';
    const hap = X?.happened.length ? box('지난주에 일어난 일', `<ul>${X.happened.map(i => `<li>${dot(i.tone)}<div><b>${esc(i.t)}</b>${i.n ? `<small>${esc(i.n)}</small>` : ''}</div></li>`).join('')}</ul>`) : '';
    const mov = X?.moved.length ? box('무엇이 옮겨 갔나', `<ul class="op8-mv">${X.moved.map(i => `<li><small>${esc(i.k)}</small><div><span>${esc(i.from)}에서</span> <b>${esc(i.to)}</b></div></li>`).join('')}</ul>`) : '';
    const todo = X?.todo.length ? box('이번 주 할 일', `<ol>${X.todo.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`, 'do') : '';
    const ifs = X && (X.up || X.dn) ? `<div class="op8-box"><ul class="op8-cond">${[['up', '좋아지면'], ['dn', '나빠지면']].filter(([k]) => X[k]).map(([k, l]) => `<li>${pill(l, k)}<span>${esc(X[k])}</span></li>`).join('')}</ul></div>` : '';
    const text = W.text.split(/\n+/).filter(x => x.trim()).map(x => `<p>${esc(x.trim())}</p>`).join('') + W.next.map(x => `<p>${x.label ? `<b>${esc(x.label)}</b> ` : ''}${esc(x.t)}</p>`).join('') +
      (W.review.some(x => x.s) ? W.review.map(x => `<p><b>${esc(x.label)}</b> ${esc(x.t)}</p>`).join('') : '');
    const lead = [kbox, hap].filter(Boolean), rest = [mov, todo].filter(Boolean);
    return `<section class="op8-sec">${sh('주간 인사이트', '매주 일요일, 지난주 흐름에서 이번 주 판단까지')}<div class="op8-hero op8-one op8-wh"><div>` +
      `<div class="op8-top">${r.stance ? `<span class="op8-st ${T(r.tone)}">${esc(r.stance)}</span>` : ''}<div><div class="op8-line">${esc(X ? X.line : W.title)}</div><span class="op8-when">${esc(dayL(r.for_date))} 작성${esc(was)}${X?.next ? `. 이번 주 고비 ${esc(X.next)}` : ''}</span></div></div>` +
      (lead.length ? `<div class="op8-three n${lead.length}">${lead.join('')}</div>` : '') + (rest.length ? `<div class="op8-three n${rest.length}">${rest.join('')}</div>` : '') + scoreRow(S, W) + ifs +
      (text ? `<details class="op8-more"><summary>주간 글 전체 읽기</summary>${text}</details>` : '') + `</div></div></section>`;
  }
  function render(M) {
    return `<div class="op8">${hero(M)}${M.ev || ''}${six(M)}` +
      `<section class="op8-sec">${sh('특이점 이슈와 뉴스', '반응이 엇갈린 것, 처음 보인 신호. 누르면 자세히')}${issuesHtml(M.issues)}</section>` +
      weeklyHtml(M.weekly, M.kline, M.prevWeekly, M.score) + `</div>`;
  }

  const api = { render, scoreRow, driftHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OpView = api;
})(this);
