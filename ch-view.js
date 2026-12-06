// 5 채널 6곳 탭 그리기 (시안 3판 docs/구성안/2026-12-04_채널_시안.html)
// 계산은 ch-core.js(ChCore.build 결과 M), 틀은 frame.js. 스타일은 index.html의 '.ch5-*' 묶음.
// 1층 판정 → 어느 쪽인가(하루 칸 30일) / 2층 근거(효친클럽, 채널별 태도 흐름). 3층 원문은 index.html 그대로.
// 판정 문장은 이 탭 자료로 쓴 자동 문장(투자의견은 투자의견 탭에만). o = { hyoItems: 효친클럽 최근 영상과 글, moods: DashCore.channelView moods }
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const CC = root.ChCore || (typeof require !== 'undefined' ? require('./ch-core.js') : null);
  const { esc } = F;
  const { CHANNELS } = CC;
  const COL = { '낙관': '#22c55e', '조심스러운 낙관': '#c5e86c', '중립': '#fcd34d', '신중': '#fdba74', '경계': '#ff7b7b' };
  const MEAN = [['낙관', '사거나 늘리자'], ['조심스러운 낙관', '들고 있거나 눌릴 때 사자'], ['중립', '확인하고 정하자'], ['신중', '현금 늘리고 줄이자'], ['경계', '하락 대비, 팔자']];
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const hm = t => { const k = new Date(Date.parse(t) + 9 * 3600e3).toISOString(); return `${+k.slice(5, 7)}/${+k.slice(8, 10)} ${k.slice(11, 13)}시`; };
  const chipH = (c, big) => (c ? `<span class="vchip ${big ? 'lg' : 'sm'} ${F.tone(c[1])}">${esc(c[0])}</span>` : '');

  function grid(M) {
    const { days, grid: G, first } = M.G;
    const lab = (d, i) => (i === 0 || ['01', '10', '20'].includes(d.slice(8)) || i === days.length - 1 ? md(d) : '');
    return `<table class="ch5-tgd"><tr><th></th>${days.map((d, i) => `<th>${lab(d, i)}</th>`).join('')}</tr>` +
      CHANNELS.map(c => `<tr${c === '효친클럽' ? ' class="hyo"' : ''}><td class="n">${esc(c)}${c === '효친클럽' ? ' ★' : ''}</td>` + days.map(d => {
        const x = G[c][d];
        if (x) return `<td><i class="tc" style="background:${COL[x.tone]}" title="${md(d)} ${esc(x.tone)}: ${esc(x.title)}"></i></td>`;
        return first && d >= first ? `<td><i class="tc none" title="${md(d)} 시장 판단 없음"></i></td>` : '<td><i class="tc pre"></i></td>';
      }).join('') + '</tr>').join('') + '</table>' +
      `<div class="ch5-lg">${MEAN.map(([t, m]) => `<span><i style="background:${COL[t]}"></i><b style="color:${COL[t]}">${t}</b> ${m}</span>`).join('')}` +
      `<span><i class="none"></i>시장 판단 없음</span><span><i class="pre"></i>자료 쌓이기 전${first ? `(${md(first)}부터)` : ''}</span></div>`;
  }
  // ── 2층 ──
  function hyoBox(items) {
    if (!items.length) return `<div class="ch5-hyo"><div class="h">★ 효친클럽 대표 의견</div><div class="t3" style="font-size:13px">최근 48시간 새 글과 영상 없음</div></div>`;
    return `<div class="ch5-hyo"><div class="h">★ 효친클럽 대표 의견 <span class="t3">가장 중요한 목소리라 따로 둔다. 최근 48시간</span></div>` +
      items.map(v => `<div class="q"><span class="w">${esc(hm(v.uploaded_at))}<small>${esc(v.kind === 'post' ? '텔레그램 글' : v.kind === 'comment' ? '운영진 댓글' : '유튜브')}${v.mood ? ' · ' + esc(v.mood) : ''}</small></span>` +
        `<span><b>${esc(v.title || '')}</b><br>${esc(String(v.summary || '').slice(0, 260))}${String(v.summary || '').length > 260 ? '…' : ''}</span></div>`).join('') + `</div>`;
  }
  function whyTable(M, moods) {
    return `<div class="ch5-wt hd"><span>채널</span><span>태도 흐름(30일)</span><span>최근 주제</span></div>` + CHANNELS.filter(c => c !== '효친클럽').map(c => {
      const q = M.Q[c], m = moods?.[c];
      const flow = q.flow.length ? q.flow.map(x => x.tone).join(' → ') : '시장 판단 없음';
      return `<div class="ch5-wt"><span><b>${esc(c)}</b></span><span style="color:${q.last ? COL[q.last.tone] : 'var(--tx3)'};font-weight:700">${esc(flow)}</span>` +
        `<span class="t2">${m?.topic ? esc(m.topic) + ` <span class="t3">(${esc(m.slot || '')})</span>` : '<span class="t3">–</span>'}</span></div>`;
    }).join('');
  }
  function render(M, o = {}) {
    const chip = M.chip;
    return F.hero({
      head: M.head, headSrc: '태도는 영상과 글마다 요약 예약이 고른 것을 날마다 모은 자동 문장',
      frame: '출연자가 무슨 말을 하느냐보다 <b>① 말이 바뀌나</b> <b>② 서로 같은 말을 하나</b>(모두 낙관으로 쏠리면 그것 자체가 경계 신호) <b>③ 시장이 그 말대로 움직이나</b>를 본다',
      body: `<div class="ch5-pnl"><div class="ch5-qh"><span class="ch5-qt">어느 쪽인가</span>${chipH(chip, true)}</div>` +
        `<div class="ch5-qq">칸 하나가 하루, 최근 30일. 그날 시장 전체에 대해 무엇을 권했나를 색으로(하루에 여러 번이면 가장 늦은 말). 칸에 마우스를 올리면 그날 제목</div>` +
        grid(M) + `<div class="ch5-ql">${esc(M.sideLine)}</div></div>`,
      up: '중립인 효친클럽이나 다른 채널이 근거를 들어 낙관 쪽으로 옮기고, 여러 곳이 오른다고 한 업종이 그 뒤에도 오를 때',
      dn: '급락이 이어지는데 낙관 쪽이 그대로일 때(말과 시장 엇갈림), 또는 효친클럽이 신중이나 경계로 내려갈 때',
      links: '종목 판단은 4번 탭, 모두 합친 판단은 투자의견',
    }) +
      F.sec('2층 근거', '') +
      F.card({ title: '어느 쪽인가', small: '채널마다 왜 그렇게 봤나', chip, body: hyoBox(o.hyoItems || []) + whyTable(M, o.moods) +
        `<div class="ch5-note t3">태도는 "다루는 주제가 신나는가"가 아니라 "시장 전체에 대해 사라, 들고 있어라, 기다려라, 줄여라 중 무엇을 권했나"다. 녹화일이 늦게 올라온 영상은 올라온 날로 센다</div>` }) +
      F.sec('3층 원문', '채널별 영상과 글, 요약 없는 기간');
  }

  const api = { render, COL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChView = api;
})(this);
