// 4 종목과 섹터 탭 그리기 (시안 4판 docs/구성안/2026-12-04_종목섹터_시안.html)
// 계산은 stock-core.js(StockCore.build 결과 M), 주봉 차트는 gc-core.js(GC.mini). 스타일은 index.html의 '.sk-*' 묶음.
// 1층 판정 줄 → 내 관심섹터 보드 → 내 관심종목 → 새 후보 / 2층 섹터 상세 / 3층 골든크로스 새 돌파, 좋은 종목 리포트, 산업 리포트.
// 별(☆/★)과 추가 버튼은 data-* 속성만 달고, 저장은 index.html이 한다.
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const SC = root.StockCore || (typeof require !== 'undefined' ? require('./stock-core.js') : null);
  const { esc } = F;
  const { md, ymd } = SC;
  const PAL = ['#7fb0ff', '#f2c94c', '#c4b5fd', '#ff7b7b', '#2dd4bf', '#f472b6', '#a3e635', '#fb923c', '#93c5fd', '#fcd34d'];
  const sg = (v, d = 1) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%');
  const cls = v => (v == null || v === 0 ? '' : v > 0 ? 'up' : 'dn');
  const won = v => Math.round(v).toLocaleString('ko-KR');
  const man = v => (v >= 10000 ? `${+(v / 10000).toFixed(2)}만` : won(v));
  const price = r => (r.px == null ? '–' : r.mk === 'US' ? `$${r.px.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${won(r.px)}원`);
  const mkName = r => (r.mk === 'US' ? '미국' : '국내');
  const brk = b => String(b || '').replace('투자증권', '').replace('증권', '');
  const cap = eok => (eok >= 10000 ? `${(eok / 10000).toFixed(eok >= 100000 ? 0 : 1)}조` : `${won(eok)}억`);

  function star(r) {
    const on = !!r.on;
    return `<button class="sk-star${on ? ' on' : ''}" data-star="${esc(r.mk)}:${esc(r.c)}" data-n="${esc(r.n)}" data-s="${esc(r.s || '')}" title="${on ? '누르면 관심 해제' : '누르면 관심종목에 추가'}">${on ? '★' : '☆'}</button>`;
  }
  function state(r) {
    if (r.missing) return `<span class="sk-chip miss">주가 자료 없음</span>`;
    if (r.young) return `<span class="sk-chip new">${esc(SC.stateText(r))}</span>`;
    return `<span class="sk-chip ${r.above ? 'hold' : 'down'}">${esc(SC.stateText(r))}</span>`;
  }
  function tgt(r) {
    if (r.mk === 'US') return '<span class="t3">–</span>';
    const t = r.tg;
    if (t === undefined) return '<span class="t3">–</span>';
    if (!t) return '<span class="t3">1년 안 리포트 없음</span>';
    const when = `<span class="t3">${esc(brk(t.broker))} ${md(ymd(t.d))}</span>`;
    return t.goal ? `${man(t.goal)}${when}` : `<span class="t3">목표가 없음</span>${when}`;
  }
  // 상장 26주 전 종목: 이평선 없이 주봉 종가 선(GC.mini는 20주선이 필요)
  const youngChart = (r, h) => {
    const p = r.closes || [];
    if (p.length < 2) return '';
    const lo = Math.min(...p), hi = Math.max(...p), W = 200, X = i => 6 + i * (W - 12) / (p.length - 1), Y = v => h - 6 - (v - lo) / (hi - lo || 1) * (h - 12);
    return `<svg viewBox="0 0 ${W} ${h}" width="100%" height="${h}" preserveAspectRatio="none"><path d="${p.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('')}" fill="none" stroke="#7fb0ff" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  };
  const chart = (GC, r, h) => (r.a ? GC.mini(r.a, { h }) : r.young ? youngChart(r, h) : '');
  const hist = r => (r.ev?.length ? r.ev.map(e => `<span class="${e.up ? (e.vol ? 'u' : 'w') : 'd'}">${md(e.d)}${e.up ? '↑' + (e.vr != null ? e.vr.toFixed(1) + '배' : '') : '↓'}</span>`).join(' ') : '기간 안 돌파, 이탈 없음');
  const wkLabel = r => (r.partial ? '이번 주(진행 중)' : '이번 주');

  // ── 1층: 내 종목 일정(ev-view.js) 아래 내 관심종목 ──
  // 담은 이유(follow story, 12/18): 이유 한 줄과 깨지는 신호. 주간 판정이 있으면 칩과 그 한 줄을 앞에(마우스를 올리면 이어지는 신호)
  const STW = { '이어짐': 'up', '그대로': 'ph', '흔들림': 'mid', '깨짐': 'dn' };
  function story(r) {
    const s = r.story;
    if (!s) return '';
    if (s.ask) return `<div class="sk-story">${s.why ? esc(s.why) + ' ' : ''}<span class="t3">(다음 아침 Claude가 찾아 채움)</span></div>`;
    const now = s.now ? `<div class="sk-story"><span class="vchip sm ${STW[s.now.word] || 'ph'}">${esc(s.now.word)}</span> ${esc(s.now.one)}</div>` : '';
    const tip = s.on?.length ? '이어지는 신호: ' + s.on.join(', ') : '';
    return now + `<div class="sk-story" title="${esc(tip)}">${esc(s.why)}</div>` +
      (s.off?.length ? `<div class="sk-story off">깨지면: ${esc(s.off.join(', '))}</div>` : '');
  }
  // 미국 공시 한 줄(12/26). 종류와 날짜까지만이고 금액은 원문에서 본다. 굵게 하지 않는다(사용자)
  function filing(f) {
    if (!f) return '';
    if (f.no) return '<div class="sk-sec t3">공시 연결 전. Claude에게 회사 번호를 넣어 달라고 하면 이어진다</div>';
    const one = x => `${esc(x.t)} <a href="${esc(x.u)}" target="_blank" rel="noopener">원문</a>`;
    return (f.items.length ? `<div class="sk-sec">공시 ${md(f.d)} ${f.items.map(one).join(', ')}${f.issue ? ` <span class="t3">최근 90일에 주식 발행 공시 ${f.issue}번</span>` : ''}</div>` : '') +
      (f.stale ? `<div class="sk-sec t3">공시 확인이 ${md(f.stale)}에 멈춤</div>` : '');
  }
  function sigRows(GC, rows) {
    return rows.map(r => {
      // 소식이나 리포트가 없으면 비우고 아래 담은 이유로(12/18 사용자: 주봉 자리 설명은 칩과 차트로 보인다)
      const why = r.news ? esc(r.news) : r.reps?.length ? esc(r.reps.map(x => `${brk(x.broker)} ${md(ymd(x.d))} ${x.title}`).join(' / ')) : '';
      // 이름 아래는 사용자 메모(12/12 요청: 섹터, 국내 표시 대신). 고치면 바로 follow에 저장
      return `<div class="sk-row"><div class="sk-rn"><b>${esc(r.n)}</b><input class="sk-memo" data-memo="${esc(r.mk)}:${esc(r.c)}" value="${esc(r.memo || '')}" placeholder="메모" maxlength="60" title="${esc(r.memo || '짧은 메모. 쓰고 Enter나 다른 곳을 누르면 저장')}"></div>` +
        `<div class="sk-rc">${r.a ? GC.mini(r.a, { from: r.from, h: 44 }) : r.young ? youngChart(r, 44) : ''}</div><div class="sk-rs">${state(r)}</div>` +
        `<div class="sk-why"><span class="sk-chg ${cls(r.chg)}" title="${wkLabel(r)} 등락">${sg(r.chg)}</span> ${why}${filing(r.sec)}${story(r)}</div>` +
        `<div class="sk-tg">${tgt(r)}</div>${star({ ...r, on: true })}</div>`;
    }).join('');
  }
  function addForm(M) {
    const opts = M.sectors.map(s => `<option>${esc(s.name)}</option>`).join('');
    // 담은 이유(12/18): 쓴 만큼 넣고, 체크하면 다음 아침 투자의견이 리포트와 뉴스를 찾아 이유와 깨지는 신호를 채운다
    return `<form class="sk-add" data-act="add-stock"><input name="q" placeholder="국내 종목명 또는 미국 티커" autocomplete="off"><select name="s"><option value="">섹터 없음</option>${opts}</select>` +
      `<input name="why" class="sk-addwhy" placeholder="담은 이유 (짧게, 아는 만큼)" maxlength="200" autocomplete="off">` +
      `<label class="sk-addask"><input type="checkbox" name="ask" checked> 나머지는 Claude가 찾아 채움</label><button>추가</button></form>`;
  }
  // ── 2층 섹터 상세 ──
  const DIRC = { '좋아짐': 'up', '나빠짐': 'dn', '갈림': 'mid', '모름': 'ph' };
  function scard(GC, s, i, M) {
    const c = s.cur || {}, why = Array.isArray(c.why) ? c.why : [], nxt = Array.isArray(c.next) ? c.next : [];
    const reps = s.reps.map(r => `<div class="sk-mr"><div class="sk-mn"><b>${esc(r.n)}</b><div class="t3">${mkName(r)} · ${price(r)}</div></div>` +
      `<div class="sk-mc">${chart(GC, r, 56)}</div><div class="sk-ms">${state(r)}<div class="sk-hist">${r.young ? '상장 뒤 주봉 종가' : hist(r)}</div></div>` +
      `<div class="sk-num sk-mchg ${cls(r.chg)}">${sg(r.chg)}<small>${wkLabel(r)}</small></div><div class="sk-num sk-tg">${tgt(r)}</div>${star({ ...r, on: r.mine })}</div>`).join('');
    const mine = s.mine.filter(r => !s.reps.some(x => x.mk === r.mk && x.c === r.c));
    const mineRows = mine.map(r => `<div class="sk-mr"><div class="sk-mn"><b>${esc(r.n)}</b><div class="t3">${mkName(r)} · ${price(r)} · 내 종목</div></div>` +
      `<div class="sk-mc">${chart(GC, r, 56)}</div><div class="sk-ms">${state(r)}<div class="sk-hist">${r.young ? '상장 뒤 주봉 종가' : hist(r)}</div></div>` +
      `<div class="sk-num sk-mchg ${cls(r.chg)}">${sg(r.chg)}<small>${wkLabel(r)}</small></div><div class="sk-num sk-tg">${tgt(r)}</div>${star({ ...r, on: true })}</div>`).join('');
    const log = s.hist.filter(h => h.dir).reverse().map(h => `<div class="sk-lg"><span class="t3">${md(h.d)}</span><span><span class="sk-dw ${SC.DIRS[h.dir]?.[1] || 'gn'}">${esc(SC.DIRS[h.dir]?.[0] || h.dir)}</span> ${esc(h.one)}</span></div>`).join('');
    return `<details class="d-card sk-scd" id="sk-s-${i}"><summary><i class="sk-sdot" style="background:${s.color}"></i><span class="d-ct">${esc(s.name)}</span>` +
      `<span class="sk-dw ${s.cls}">${esc(s.word)}</span><span class="sk-sone">${s.day ? `<b>${md(s.day.d)}</b> ${esc(s.day.one)}` : esc(c.view || c.one || '')}</span>` +
      `<button class="sk-rm" data-act="rm-sector" data-name="${esc(s.name)}">관심 해제</button></summary>` +
      (s.cur ? `<div class="sk-sc2"><div><div class="f-mini">이번 주 판단 <span class="sk-dw ${SC.DIRS[s.wkDir]?.[1] || 'gn'}">${esc(SC.DIRS[s.wkDir]?.[0] || '기록 전')}</span> <span class="t3">${md(M.weekOf)} 주간 기록</span></div><div class="sk-one">${esc(c.view || c.one || '')}</div></div>` +
        `<div><div class="f-mini">다음 확인할 것</div>${nxt.length ? nxt.map(x => `<div class="sk-nx"><b>${esc(x.d || '')}</b>${esc(x.what || '')}</div>`).join('') : '<div class="t3 sk-nx">재료에 날짜 있는 일정 없음</div>'}</div></div>`
        : `<div class="t3 sk-note">토요일 투자의견이 주간 기록을 쓴 뒤에 이번 주 판단과 다음 확인할 것이 채워진다</div>`) +
      `<div class="f-mini" style="margin-top:12px">대표 종목 <span class="t3">주봉 30주, 5주선 노랑과 20주선 파랑. 목표가는 여섯 증권사의 1년 안 최근 리포트(미국은 네이버에 없어 비움). ★는 내 관심종목</span></div>` +
      (reps || mineRows ? reps + mineRows : '<div class="t3 sk-note">대표 종목 없음</div>') +
      (why.length ? `<div class="f-mini" style="margin-top:14px">이번 주 근거 <span class="t3">여섯 증권사 리포트와 채널</span></div>` +
        `<table class="f-t sk-it"><tr><th style="width:130px">지표</th><th>이번 주</th><th style="width:70px">방향</th><th style="width:150px">출처</th></tr>` +
        why.map(w => `<tr><td><b>${esc(w.item)}</b></td><td>${esc(w.fact)}</td><td><span class="vchip sm ${DIRC[w.dir] || 'ph'}">${esc(w.dir || '모름')}</span></td><td class="t3">${esc(w.src || '')}</td></tr>`).join('') + `</table>` : '') +
      `<div class="f-mini" style="margin-top:14px">주간 기록 <span class="t3">한 주 한 줄씩 쌓인다</span></div>${log || '<div class="t3 sk-note">아직 기록 없음</div>'}</details>`;
  }
  // ── 3층 ──
  function fresh(GC, M) {
    if (!M.fresh.length) return '<div class="t3 sk-note">이번 주 새 돌파 없음</div>';
    return `<div class="sk-ggrid">` + M.fresh.map(f => `<div class="sk-gcd"><div class="top"><b>${esc(f.n)}</b><span>${f.m === 'P' ? '코스피' : '코스닥'} · ${cap(f.cap)}</span>${star({ ...f, on: f.mine })}</div>` +
      `<div class="px"><b>${won(f.px)}</b><span class="${cls(f.chg)}">이번 주 ${sg(f.chg)}</span> · 거래량 ${f.vr != null ? f.vr.toFixed(1) : '–'}배${f.reX ? ' · 12주 안 재돌파' : ''}` +
      (f.s ? ` · <span class="sk-mine">관심섹터 ${esc(f.s)}</span>` : '') + `</div>${GC.mini(f.a, { h: 70 })}</div>`).join('') + `</div>`;
  }
  const naver = (kind, nid) => `<a class="sk-src" href="https://stock.naver.com/research/${kind}/${esc(nid)}" target="_blank" rel="noopener">원문(PDF) ↗</a>`;
  // 리포트 요약은 짧게(12/18 사용자: 원문 PDF가 있으니 한눈에 들어오는 요약만). 종목은 투자의견이 쓴 한 줄(one), 산업은 brief(첫 줄 주장, 다음 줄부터 근거)
  const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => `<div class="sk-bl">${esc(x)}</div>`).join('');
  function picks(M) {
    if (!M.picks.length) return '<div class="t3 sk-note">고른 종목 리포트 없음. 매일 아침 투자의견이 전날과 그날 리포트에서 고른다</div>';
    return `<table class="f-t sk-rt"><tr><th style="width:26px"></th><th style="width:52px">날짜</th><th style="width:170px">종목</th><th>요약 (더 보려면 원문)</th></tr>` +
      M.picks.map(p => `<tr><td>${p.code ? star({ mk: 'KR', c: p.code, n: p.name, s: p.sector || '', on: p.mine }) : ''}</td><td class="t3">${p.d ? md(ymd(p.d)) : ''}</td>` +
        `<td><b>${esc(p.name)}</b>${p.sector ? ` <span class="sk-mine">${esc(p.sector)}</span>` : ''}<div class="t3">${esc(brk(p.broker))}, ${esc(p.goal_text || '')}</div></td>` +
        `<td>${p.rep?.title ? `<div class="t3">${esc(p.rep.title)}</div>` : ''}${p.one ? `<div class="sk-bl">${esc(p.one)}</div>` : lines(p.rep?.brief)}` +
        `${p.nid ? naver('company', p.nid) : ''}</td></tr>`).join('') + `</table>` +
      (M.W?.picks_skip ? `<div class="t3 sk-note">주간 기록에서 뺀 것: ${esc(M.W.picks_skip)}</div>` : '');
  }
  function indTable(rows) {
    if (!rows.length) return '<div class="t3 sk-note">없음</div>';
    return `<table class="f-t sk-rt"><tr><th style="width:52px">날짜</th><th style="width:64px">증권사</th><th style="width:300px">제목</th><th>요약 (더 보려면 원문)</th></tr>` +
      rows.map(r => `<tr><td class="t3">${md(ymd(r.d))}</td><td>${esc(brk(r.broker))}</td><td><b>${esc(r.title)}</b></td>` +
        `<td>${r.brief ? lines(r.brief) : '<span class="t3">요약 전, 다음 아침 채널 정리가 쓴다</span>'}${naver('industry', r.nid)}</td></tr>`).join('') + `</table>`;
  }

  // 공부 리포트(12/13): 산업 리포트 카드 맨 위에 늘 고정. 정답이 아닌 한 관점. 접힌 줄에 강연의 한 줄 요지와 강연이 본 지금 단계, 펼치면 강연 내용 → Claude가 맞대 본 것 순서
  const yymm = d => { const s = ymd(d); return s ? `${s.slice(2, 4)}.${+s.slice(4, 6)}` : ''; };
  function lensItem(it) {
    const S = it.stageNow;
    const stages = `<div class="sk-lst">${(it.stages || []).map(s => `<div class="${S && s.from === S.from ? 'on' : s.to < (S?.from ?? 0) ? 'past' : ''}"><span>${s.from}~${String(s.to).slice(2)}</span><b>${esc(s.k)}</b><em>${esc(s.key)}</em></div>`).join('')}</div>`;
    const li = a => (a || []).map(x => `<li>${esc(x)}</li>`).join('');
    const pick = p => `<span class="sk-lp${p.mine ? ' mine' : p.rep ? ' rep' : ''}" title="${esc(p.why)}">${p.mine ? '★ ' : ''}${esc(p.n)}${p.mk === 'US' && p.n !== p.c ? ` <i>${esc(p.c)}</i>` : ''}</span>`;
    const groups = mk => [...new Set((it.picks || []).filter(p => p.mk === mk).map(p => p.g))]
      .map(g => `<div class="sk-lpg"><b>${esc(g)}</b>${it.picks.filter(p => p.mk === mk && p.g === g).map(pick).join('')}</div>`).join('');
    return `<details class="sk-lens"><summary>` +
      `<div class="sk-lh"><span class="sk-lk">공부 리포트</span><b>${esc(it.title)}</b><span class="t3">${esc(it.who)}, ${esc(it.kind)}, ${yymm(it.made)} 자료</span><span class="mb">펼치기</span></div>` +
      `<div class="sk-lone">${esc(it.one)}</div>` +
      (S ? `<div class="sk-lnow"><span>강연이 본 지금</span><b>${S.from}~${S.to} ${esc(S.k)}</b> ${esc(S.key)}</div>` : '') + `</summary>` +
      `<div class="sk-lb">` +
      `<div class="sk-lt">5년 흐름 <span class="t3">강연 내용. 노란 칸이 올해</span></div>${stages}` +
      (S ? `<div class="sk-ltx">${esc(S.what)}</div>` : '') +
      `<div class="sk-l2"><div><div class="sk-lt">핵심 명제</div><ol class="sk-ll">${li(it.theses)}</ol></div>` +
      `<div><div class="sk-lt">투자 바구니</div>${(it.baskets || []).map(b => `<div class="sk-lkv"><b>${esc(b.k)}</b><span>${esc(b.what)}</span></div>`).join('')}</div></div>` +
      `<div class="sk-lt">볼 것: 5대 구조 변수</div><table class="f-t sk-rt sk-lvt"><tr><th style="width:150px">변수</th><th style="width:34%">왜</th><th>볼 숫자</th></tr>` +
      (it.vars || []).map(v => `<tr><td><b>${esc(v.k)}</b></td><td class="t3">${esc(v.why)}</td><td>${esc(v.watch)}</td></tr>`).join('') + `</table>` +
      `<div class="sk-l2"><div><div class="sk-lt">주의해서 볼 신호</div><ol class="sk-ll">${li(it.signals)}</ol>` +
      (it.loop ? `<div class="sk-ltx t3">${esc(it.loop)}</div>` : '') + `</div>` +
      (it.matrix ? `<div><div class="sk-lt">시나리오 <span class="t3">가로 ${esc(it.matrix.x)}, 세로 ${esc(it.matrix.y)}</span></div><div class="sk-lmx">` +
        it.matrix.cells.map(c => `<div><b>${esc(c.k)}</b><span class="t3">${esc(c.at)}</span><span>${esc(c.what)}</span></div>`).join('') + `</div></div>` : '') + `</div>` +
      (it.extra?.length ? `<ul class="sk-ll sk-lx">${li(it.extra)}</ul>` : '') +
      `<div class="sk-lt">강연자가 꼽은 연구 출발점 <span class="t3">매수 추천 아님. ★ 내 관심종목, 노란 글씨 내 섹터 대표 종목. 이름에 마우스를 올리면 이유</span></div>` +
      `<div class="sk-l2"><div><div class="sk-lm">한국</div>${groups('KR')}</div><div><div class="sk-lm">미국</div>${groups('US')}</div></div>` +
      `<div class="sk-lcl">Claude가 정리한 것${it.added ? ` (${md(ymd(it.added))})` : ''}</div>` +
      `<div class="sk-l2"><div><div class="sk-lt">내 관심섹터의 자리</div>${(it.sectors || []).map(s => `<div class="sk-lkv"><b>${esc(s.s)}</b><span><em class="sk-lr r-${esc(s.role)}">${esc(s.role)}</em> ${esc(s.why)}</span></div>`).join('')}</div>` +
      `<div>${it.now ? `<div class="sk-lt">지금 자료와 맞대기 <span class="t3">${md(ymd(it.now.d))} 기준</span></div><ul class="sk-ll">${li(it.now.lines)}</ul>` : ''}` +
      (it.use?.length ? `<div class="sk-lt">공부해서 얻은 관점 <span class="t3">정답이 아니라 판단의 시야를 넓히는 데 쓴다</span></div><ul class="sk-ll">${li(it.use)}</ul>` : '') +
      (it.limits ? `<div class="sk-lt">한계</div><div class="sk-ltx t3">${esc(it.limits)}</div>` : '') + `</div></div>` +
      `</div></details>`;
  }

  function render(M, GC) {
    M.sectors.forEach((s, i) => { s.color = PAL[i % PAL.length]; });
    const wk = M.wk ? `${md(M.wk)} 주` : '이번 주';
    return `<div class="f-hero sk"><div class="sk-pnl"><div class="sk-qh"><span class="sk-qt">내 관심종목</span><span class="t3">골든크로스 화면과 같은 주봉(5주선, 20주선). 이번 주 돌파나 이탈, 큰 등락, 리포트, 소식이 있는 것만 펼침. 목표가는 여섯 증권사 최근 리포트(미국은 비움). ★를 누르면 관심 해제</span></div>` +
        `<div class="sk-rows">${sigRows(GC, M.sig) || '<div class="t3 sk-note">이번 주 신호나 소식 있는 종목 없음</div>'}</div>` +
        (M.quiet.length ? `<div class="sk-qh2">조용한 종목 ${M.quiet.length}개 <span class="t3">이번 주 신호와 소식 없음</span></div><div class="sk-rows">${sigRows(GC, M.quiet)}</div>` : '') + addForm(M) + `</div></div>` +
      F.sec('2층 관심섹터 상세', '늘 접혀 있고 누르면 펼쳐진다. 한 줄 아래는 이번 주 왜 뜨거운지') +
      `<div class="sk-s2bar"><button class="sk-addin" data-act="add-sector">섹터 추가</button></div>` + M.sectors.map((s, i) => scard(GC, s, i, M)).join('') +
      F.sec('3층 따로 볼 자료', '접지 않고 다 보여 준다. 관심 생긴 종목은 ☆로 추가') +
      `<div class="d-card"><div class="sk-qh"><span class="d-ct">주봉 골든크로스 이번 주 새 돌파</span><span class="t3">${M.fresh.length}종목, ${M.asOf ? md(M.asOf) : ''} 주${M.partial ? '(잠정, 금요일 마감에 확정)' : ''}, 거래량 동반, 시총순. 내 섹터 종목은 노란 글씨</span>` +
        `<a class="sk-addin" href="screener.html">골든크로스 화면 ↗</a></div>${fresh(GC, M)}</div>` +
      `<div class="d-card"><div class="sk-qh"><span class="d-ct">좋은 종목 리포트</span><span class="t3">${wk} ${M.compWeek}건 중(신한, KB, 삼성, 메리츠, 대신, 미래에셋). 매일 아침 투자의견이 고름. 신규 커버, 근거가 분명한 목표가 변화, 깊은 분석만</span></div>${picks(M)}</div>` +
      `<div class="d-card"><div class="sk-qh"><span class="d-ct">산업 리포트</span><span class="t3">인뎁스만, 같은 여섯 곳. ${wk} ${M.indThis.length}건(Weekly, 판매 실적, 코멘트는 제목으로 거르고, 짧은 이슈 노트는 투자의견이 거름)</span></div>` +
        (M.lens || []).map(lensItem).join('') + (M.lens?.length ? `<div class="f-mini" style="margin-top:14px">이번 주 ${M.indThis.length}건</div>` : '') +
        `${indTable(M.indThis)}<div class="f-mini" style="margin-top:14px">지난주 ${M.indPrev.length}건</div>${indTable(M.indPrev)}</div>`;
  }

  const api = { render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StockView = api;
})(this);
