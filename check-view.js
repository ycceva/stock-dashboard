// 자료 점검 그리기(12/26): 머리 줄 칩 하나와, 누르면 칩 바로 아래에 붙는 레이어. 계산은 check-core.js, 스타일은 index.html의 '.ck'.
// 레이어는 문제만 자세히 쓰고, 최신인 자료는 이름과 날짜만 한 묶음으로 둔다(12/26 사용자: 내역이 너무 길다).
(function (root) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ST = { stop: ['dn', '멈춤'], part: ['mid', '일부'], try: ['info', '다시 받는 중'], wrong: ['mid', '어긋남'] };
  function layer(M) {
    const card = (p, i) => `<li><div class="ck-n"><span class="vchip sm ${ST[p.st][0]}">${ST[p.st][1]}</span><b>${esc(p.name)}</b><small>${esc(p.where)}</small></div>` +
      `<p>${esc(p.now)}. ${esc(p.why)}${p.tries ? `. 저절로 ${p.tries}번 다시 받았지만 안 됨` : ''}</p>` +
      `<p class="ck-do"><span>할 일</span>${esc(p.todo)}${p.fix ? ` <button type="button" class="ck-copy" data-ck="${i}">요청 글 복사</button>` : ''}</p></li>`;
    return `<div class="ck-box" role="dialog" aria-labelledby="ckTitle"><div class="ck-h"><div><h2 id="ckTitle">${esc(M.title)}</h2><small>${esc(M.at)}</small></div><button type="button" class="ck-x" aria-label="닫기">✕</button></div>` +
      (M.probs.length ? `<ul class="ck-ps">${M.probs.map(card).join('')}</ul>` : '') +
      [['예약', M.good.filter(g => g.job)], ['자료', M.good.filter(g => !g.job)]].map(([t, L]) => (L.length ? `<div class="ck-ok"><b>${t} ${L.length}개 돌았음</b><div>${L.map(g => `<span>${esc(g.name)} <i>${esc(g.d)}</i></span>`).join('')}</div></div>` : '')).join('') + `</div>`;
  }
  const api = { layer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CheckView = api;
})(this);
