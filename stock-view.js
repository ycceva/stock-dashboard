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

  // ── 1층 ──
  function head(M) {
    const lines = M.groups.map(g => `<div><span class="${g.cls}">${esc(g.word)}</span>` +
      (g.items.length === 1 && g.items[0].cur?.one ? `${esc(g.items[0].name)}: ${esc(g.items[0].cur.one)}` : esc(g.items.map(s => s.name).join(', '))) + `</div>`).join('');
    const src = M.W ? (/시안/.test(M.W.coverage || '') ? M.W.coverage : `${md(M.weekOf)}(월) 주간의견의 관심섹터 기록`)
      : '섹터 방향과 한 줄, 새 후보는 일요일 주간 인사이트가 쓴다. 종목 신호는 지금도 자동 계산';
    return `<div class="f-headbox"><div class="f-h1">${esc(M.head)}</div><div class="f-src">${esc(src)}</div></div>` +
      (lines ? `<div class="sk-hls">${lines}</div>` : '') + `<div class="sk-hl2">${esc(M.sub)}</div>`;
  }
  function tiles(M) {
    return M.sectors.map((s, i) => {
      const ms = s.mine.slice(0, 3).map(r => `${esc(r.n)} <span class="${cls(r.chg)}">${sg(r.chg)}</span>`).join(', ') + (s.mine.length > 3 ? ` 외 ${s.mine.length - 3}` : '');
      return `<a class="sk-tile${s.quiet ? ' quiet' : ''}" href="#stock" data-open="sk-s-${i}">` +
        `<div class="sk-tn"><i style="background:${s.color}"></i><b>${esc(s.name)}</b><span class="sk-dw ${s.cls}">${esc(s.word)}</span></div>` +
        `<div class="sk-tl">${s.cur?.one ? esc(s.cur.one) : '<span class="t3">월요일 기록 전</span>'}</div>` +
        `<div class="sk-tm">${s.mine.length ? '내 종목 ' + ms : '<span class="t3">따라가는 종목 없음</span>'}</div></a>`;
    }).join('');
  }
  // 소식이나 리포트가 없을 때의 설명: 주봉 자리(12/8 사용자: 조용한 종목도 차트와 설명을 똑같이)
  function chartNote(r) {
    if (r.missing) return '주가 자료 없음';
    if (r.young) return `상장 ${r.young}주째라 이평선 없이 주봉 종가만`;
    const last = r.ev?.length ? r.ev[r.ev.length - 1] : null;
    return `5주선이 20주선 ${r.above ? '위' : '아래'} ${r.weeks ? r.weeks + '주째' : ''}, 주가는 20주선보다 ${sg(r.gap20)}` +
      (last ? `. 마지막 ${last.up ? '돌파' : '이탈'} ${md(last.d)}` : '. 최근 12주 돌파, 이탈 없음');
  }
  function sigRows(GC, rows) {
    return rows.map(r => {
      const why = r.news ? esc(r.news) : r.reps?.length ? esc(r.reps.map(x => `${brk(x.broker)} ${md(ymd(x.d))} ${x.title}`).join(' / ')) : `<span class="t2">${esc(chartNote(r))}</span>`;
      return `<div class="sk-row"><div class="sk-rn"><b>${esc(r.n)}</b><span>${esc(r.s || '섹터 없음')} · ${mkName(r)}</span></div>` +
        `<div class="sk-rc">${r.a ? GC.mini(r.a, { from: r.from, h: 44 }) : r.young ? youngChart(r, 44) : ''}</div><div class="sk-rs">${state(r)}</div>` +
        `<div class="sk-why"><b class="${cls(r.chg)}" title="${wkLabel(r)}">${sg(r.chg)}</b> ${why}</div>` +
        `<div class="sk-tg">${tgt(r)}</div>${star({ ...r, on: true })}</div>`;
    }).join('');
  }
  function addForm(M) {
    const opts = M.sectors.map(s => `<option>${esc(s.name)}</option>`).join('');
    return `<form class="sk-add" data-act="add-stock"><input name="q" placeholder="국내 종목명 또는 미국 티커" autocomplete="off"><select name="s"><option value="">섹터 없음</option>${opts}</select><button>추가</button></form>`;
  }
  function cands(M) {
    if (!M.W) return `<div class="t3 sk-note">일요일 주간 인사이트 기록 뒤에 채워진다</div>`;
    if (!M.cands.length) return `<div class="t3 sk-note">이번 주 새 후보 없음. 대부분의 주는 없음이 정상</div>`;
    return `<div class="sk-cds">` + M.cands.map(c => {
      const isSec = c.kind === '섹터';
      const btn = isSec ? `<button class="sk-addbtn" data-act="add-sector" data-name="${esc(c.name)}">+ 관심섹터로</button>`
        : c.code || /^[A-Z.]{1,6}$/.test(c.name) ? star({ mk: c.code ? 'KR' : 'US', c: c.code || c.name, n: c.name, s: c.sector || '', on: false }) : '';
      return `<div class="sk-cd"><div class="sk-cdh"><span class="vchip sm ${isSec ? 'info' : 'mid'}">${esc(c.kind || '종목')}</span><b>${esc(c.name)}</b></div>` +
        `<ul>${(Array.isArray(c.why) ? c.why : [c.why]).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
        (c.judge ? `<div class="sk-cdj">${esc(c.judge)}</div>` : '') + `<div>${btn}</div></div>`;
    }).join('') + `</div>`;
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
    return `<details class="d-card sk-scd" id="sk-s-${i}"${i === 0 ? ' open' : ''}><summary><i class="sk-sdot" style="background:${s.color}"></i><span class="d-ct">${esc(s.name)}</span>` +
      `<span class="sk-dw ${s.cls}">${esc(s.word)}</span><span class="t3 sk-sone">${esc(c.one || '')}</span>` +
      `<button class="sk-rm" data-act="rm-sector" data-name="${esc(s.name)}">관심 해제</button></summary>` +
      (s.cur ? `<div class="sk-sc2"><div><div class="f-mini">이번 주 판단 <span class="sk-dw ${s.cls}">${esc(s.word)}</span></div><div class="sk-one">${esc(c.view || c.one || '')}</div></div>` +
        `<div><div class="f-mini">다음 확인할 것</div>${nxt.length ? nxt.map(x => `<div class="sk-nx"><b>${esc(x.d || '')}</b>${esc(x.what || '')}</div>`).join('') : '<div class="t3 sk-nx">재료에 날짜 있는 일정 없음</div>'}</div></div>`
        : `<div class="t3 sk-note">일요일 주간 인사이트 기록 뒤에 이번 주 판단과 다음 확인할 것이 채워진다</div>`) +
      `<div class="f-mini" style="margin-top:12px">대표 종목 <span class="t3">주봉 30주, 5주선 노랑과 20주선 파랑. 목표가는 여섯 증권사의 1년 안 최근 리포트(미국은 네이버에 없어 비움). ★는 내 관심종목</span></div>` +
      (reps || mineRows ? reps + mineRows : '<div class="t3 sk-note">대표 종목 없음</div>') +
      (why.length ? `<div class="f-mini" style="margin-top:14px">이번 주 근거 <span class="t3">여섯 증권사 리포트와 채널</span></div>` +
        `<table class="f-t sk-it"><tr><th style="width:130px">지표</th><th>이번 주</th><th style="width:70px">방향</th><th style="width:150px">출처</th></tr>` +
        why.map(w => `<tr><td><b>${esc(w.item)}</b></td><td>${esc(w.fact)}</td><td><span class="vchip sm ${DIRC[w.dir] || 'ph'}">${esc(w.dir || '모름')}</span></td><td class="t3">${esc(w.src || '')}</td></tr>`).join('') + `</table>` : '') +
      `<div class="f-mini" style="margin-top:14px">주간 기록 <span class="t3">한 주 한 줄씩 쌓인다</span></div>${log || '<div class="t3 sk-note">아직 기록 없음</div>'}</details>`;
  }
  function removed(M) {
    if (!M.removed.length) return `<div class="d-card"><div class="t3" style="font-size:13px">지난 관심 <span>관심 해제한 종목은 여기 남는다(해제한 날, 그 뒤 등락)</span>: 아직 없음</div></div>`;
    return `<div class="d-card"><div class="f-mini">지난 관심 <span class="t3">해제한 날과 그 뒤 등락</span></div>` +
      M.removed.map(r => `<div class="sk-qr off"><b>${esc(r.n)}</b><span class="t3">${r.off ? md(r.off) + ' 해제' : ''} · 그 뒤 <span class="${cls(r.since)}">${sg(r.since)}</span></span>${star({ ...r, on: false })}</div>`).join('') + `</div>`;
  }

  // ── 3층 ──
  function fresh(GC, M) {
    if (!M.fresh.length) return '<div class="t3 sk-note">이번 주 새 돌파 없음</div>';
    return `<div class="sk-ggrid">` + M.fresh.map(f => `<div class="sk-gcd"><div class="top"><b>${esc(f.n)}</b><span>${f.m === 'P' ? '코스피' : '코스닥'} · ${cap(f.cap)}</span>${star({ ...f, on: f.mine })}</div>` +
      `<div class="px"><b>${won(f.px)}</b><span class="${cls(f.chg)}">이번 주 ${sg(f.chg)}</span> · 거래량 ${f.vr != null ? f.vr.toFixed(1) : '–'}배${f.reX ? ' · 12주 안 재돌파' : ''}` +
      (f.s ? ` · <span class="sk-mine">관심섹터 ${esc(f.s)}</span>` : '') + `</div>${GC.mini(f.a, { h: 70 })}</div>`).join('') + `</div>`;
  }
  const naver = (kind, nid) => `<a class="sk-src" href="https://stock.naver.com/research/${kind}/${esc(nid)}" target="_blank" rel="noopener">원문(PDF) ↗</a>`;
  function picks(M) {
    if (!M.picks.length) return '<div class="t3 sk-note">고른 종목 리포트 없음. 매일 아침 투자의견이 전날과 그날 리포트에서 고른다</div>';
    return `<table class="f-t sk-rt"><tr><th style="width:26px"></th><th style="width:52px">날짜</th><th style="width:170px">종목</th><th>정리와 원문 요약</th></tr>` +
      M.picks.map(p => `<tr><td>${p.code ? star({ mk: 'KR', c: p.code, n: p.name, s: p.sector || '', on: p.mine }) : ''}</td><td class="t3">${p.d ? md(ymd(p.d)) : ''}</td>` +
        `<td><b>${esc(p.name)}</b>${p.sector ? ` <span class="sk-mine">${esc(p.sector)}</span>` : ''}<div class="t3">${esc(brk(p.broker))}, ${esc(p.goal_text || '')}</div></td>` +
        `<td>${esc(p.one || '')}${p.rep ? `<div class="t3" style="margin-top:4px"><b>${esc(p.rep.title)}</b></div><div class="t3">${esc(p.rep.sum || '')}</div>` : ''}` +
        `${p.nid ? naver('company', p.nid) : ''}</td></tr>`).join('') + `</table>` +
      (M.W?.picks_skip ? `<div class="t3 sk-note">주간 기록에서 뺀 것: ${esc(M.W.picks_skip)}</div>` : '');
  }
  function indTable(rows) {
    if (!rows.length) return '<div class="t3 sk-note">없음</div>';
    return `<table class="f-t sk-rt"><tr><th style="width:52px">날짜</th><th style="width:64px">증권사</th><th style="width:300px">제목</th><th>요약 (원문은 네이버)</th></tr>` +
      rows.map(r => `<tr><td class="t3">${md(ymd(r.d))}</td><td>${esc(brk(r.broker))}</td><td><b>${esc(r.title)}</b></td>` +
        `<td class="t3">${esc(r.sum || '')}${naver('industry', r.nid)}</td></tr>`).join('') + `</table>`;
  }

  function render(M, GC) {
    M.sectors.forEach((s, i) => { s.color = PAL[i % PAL.length]; });
    const wk = M.wk ? `${md(M.wk)} 주` : '이번 주';
    return `<div class="f-hero sk">${head(M)}` +
      `<div class="sk-pnl"><div class="sk-qh"><span class="sk-qt">내 관심섹터</span><span class="t3">달라진 곳이 앞, 조용한 곳은 흐리게. 방향은 주가가 아니라 내 논리가 이번 주 리포트와 채널에서 강해졌나. 누르면 2층 상세</span>` +
        `<button class="sk-addin" data-act="add-sector">섹터 추가</button></div><div class="sk-tiles">${tiles(M) || '<div class="t3 sk-note">관심섹터 없음</div>'}</div></div>` +
      `<div class="sk-pnl"><div class="sk-qh"><span class="sk-qt">내 관심종목</span><span class="t3">골든크로스 화면과 같은 주봉(5주선, 20주선). 이번 주 돌파나 이탈, 큰 등락, 리포트, 소식이 있는 것만 펼침. 목표가는 여섯 증권사 최근 리포트(미국은 비움). ★를 누르면 관심 해제</span></div>` +
        `<div class="sk-rows">${sigRows(GC, M.sig) || '<div class="t3 sk-note">이번 주 신호나 소식 있는 종목 없음</div>'}</div>` +
        (M.quiet.length ? `<div class="sk-qh2">조용한 종목 ${M.quiet.length}개 <span class="t3">이번 주 신호와 소식은 없고, 설명은 주봉 자리</span></div><div class="sk-rows">${sigRows(GC, M.quiet)}</div>` : '') + addForm(M) + `</div>` +
      `<div class="sk-pnl"><div class="sk-qh"><span class="sk-qt">새 후보</span><span class="t3">있을 때만, 많아야 3개. 섹터는 인뎁스 리포트 둘 이상이나 리포트와 채널이 같은 계기, 종목은 내 섹터 안 거래량 실린 돌파나 두 곳 이상 언급</span></div>${cands(M)}</div>` +
      `</div>` +
      F.sec('2층 관심섹터 상세', '섹터를 누르면 다 펼쳐진다') + M.sectors.map((s, i) => scard(GC, s, i, M)).join('') + removed(M) +
      F.sec('3층 따로 볼 자료', '접지 않고 다 보여 준다. 관심 생긴 종목은 ☆로 추가') +
      `<div class="d-card"><div class="sk-qh"><span class="d-ct">주봉 골든크로스 이번 주 새 돌파</span><span class="t3">${M.fresh.length}종목, ${M.asOf ? md(M.asOf) : ''} 주${M.partial ? '(잠정, 금요일 마감에 확정)' : ''}, 거래량 동반, 시총순. 내 섹터 종목은 노란 글씨</span>` +
        `<a class="sk-addin" href="screener.html">골든크로스 화면 ↗</a></div>${fresh(GC, M)}</div>` +
      `<div class="d-card"><div class="sk-qh"><span class="d-ct">좋은 종목 리포트</span><span class="t3">${wk} ${M.compWeek}건 중(신한, KB, 삼성, 메리츠, 대신, 미래에셋). 매일 아침 투자의견이 고름. 신규 커버, 근거가 분명한 목표가 변화, 깊은 분석만</span></div>${picks(M)}</div>` +
      `<div class="d-card"><div class="sk-qh"><span class="d-ct">산업 리포트</span><span class="t3">인뎁스만, 같은 여섯 곳. ${wk} ${M.indThis.length}건(Weekly, 판매 실적, 코멘트는 제목으로 거르고, 짧은 이슈 노트는 주간의견이 거름)</span></div>` +
        `${indTable(M.indThis)}<div class="f-mini" style="margin-top:14px">지난주 ${M.indPrev.length}건</div>${indTable(M.indPrev)}</div>`;
  }

  const api = { render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StockView = api;
})(this);
