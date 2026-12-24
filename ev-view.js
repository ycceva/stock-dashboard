// 내 종목 일정 그리기: strip = 투자의견 탭 의견 바로 아래(최대 3줄), all = 4번 탭 맨 위(옛 어장 자리). 계산은 ev-core.js
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const { esc } = node ? require('./frame.js') : root.Frame, C = node ? require('./ev-core.js') : root.EvCore;
  const WD = '일월화수목금토', { md } = C;
  function when(e) {
    if (e.dtxt) return ['날짜 미정', e.dtxt];
    if (e.live) return ['진행 중', `~${md(e.end)}`];
    return [e.left > 0 ? `D-${e.left}` : '오늘', `${e.approx ? '~' : ''}${md(e.d)}${e.end ? `~${md(e.end)}` : ` ${WD[new Date(e.d + 'T00:00:00Z').getUTCDay()]}`}`];
  }
  const size = e => (e.pct == null ? `<span class="ev-z">${e.sz ? `<b>${esc(e.sz)}</b><small>${esc(e.of)}</small>` : ''}</span>`
    : `<span class="ev-z${e.pct >= C.BIG ? ' big' : ''}"><b>${e.pct}%</b><small>${esc(e.of)}</small><i><u style="width:${Math.max(3, Math.min(100, e.pct))}%"></u></i></span>`);
  function line(e) {
    const [k, s] = when(e);
    return `<details class="ev-r${e.live ? ' live' : ''}" data-k="${esc(e.k)}"><summary><span class="ev-d"><b>${k}</b><small>${esc(s)}</small></span><span class="ev-n">${esc(e.n)}</span>` +
      `<span class="ev-t"><b>${esc(e.t)}</b><em>${esc(e.so)}</em></span>${size(e)}</summary><div class="ev-more">${e.more.map(x => `<p>${esc(x)}</p>`).join('')}` +
      `<small>${e.ok ? '확인' : '확인 전'}: ${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.src)}</a>` : esc(e.src || '출처 없음')}</small></div></details>`;
  }
  const fail = '<div class="t3 ev-no">종목 일정을 못 불러왔어요. 새로고침하면 다시 받습니다</div>';
  function strip(M) {
    if (!M || (!M.err && !M.strip.length)) return '';  // 2주 안에 없으면 칸을 만들지 않는다
    return `<section class="ev-strip"><div class="ev-h"><h2>내 종목 일정</h2><span>2주 안에 내 종목만 흔들 수 있는 일. 시장 일정은 아래 6번 카드</span>${M.err ? '' : `<a href="#stock" data-go="stock">전체 ${M.list.length}개 보기</a>`}</div>${M.err ? fail : M.strip.map(line).join('')}</section>`;
  }
  function all(M) {
    if (!M) return '';
    const n = k => M.list.filter(e => e.k === k).length;
    const head = `<div class="ev-h"><h2>내 종목 일정</h2><span>~는 예상 날짜. 줄을 누르면 자세히</span>` + (M.list.length ? `<div class="ev-f"><button class="on" data-evf="">전부 ${M.list.length}</button><button data-evf="매물">매물 ${n('매물')}</button><button data-evf="실적">실적 ${n('실적')}</button></div>` : '') + `</div>`;
    const body = M.err ? fail : !M.list.length ? '<div class="t3 ev-no">관심종목에 잡힌 일정이 없습니다</div>'
      : M.groups.map((g, i) => (i === 0 && M.near ? `<div class="ev-g"><h3>${g.t}</h3>${g.items.map(line).join('')}</div>`
        : `<details class="ev-g ev-fold"><summary><b>${g.t}</b><em>${g.items.length}개</em><span>${esc([...new Set(g.items.map(e => e.n))].join(', '))}</span></summary>${g.items.map(line).join('')}</details>`)).join('');
    return `<section class="ev-strip ev-all">${head}${body}</section>`;
  }
  // 거르기 단추: 고르면 접힌 묶음도 펼치고, 맞는 줄이 없는 묶음은 숨긴다
  function filter(btn) {
    const box = btn.closest('.ev-all'), k = btn.dataset.evf;
    box.querySelectorAll('[data-evf]').forEach(b => b.classList.toggle('on', b === btn));
    box.querySelectorAll('.ev-r').forEach(r => { r.hidden = !!k && r.dataset.k !== k; });
    box.querySelectorAll('.ev-g').forEach(g => { g.hidden = ![...g.querySelectorAll('.ev-r')].some(r => !r.hidden); if (g.tagName === 'DETAILS') g.open = !!k; });
  }
  const api = { strip, all, filter };
  if (node) module.exports = api;
  else root.EvView = api;
})(this);
