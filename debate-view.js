// AI토의 진행결과: 투자의견 제목 옆 칩을 누르면 칩 바로 아래에 뜨는 창. 계산은 debate-core.js, 모양과 여닫는 법은 상단 점검칩과 같다(index.html '.ck').
// 최근 토의 목록 → 각자의 결론 → 열 가지 답. 이 셋만 둔다(12/29 사용자: 팝업에 맞게 간결하게). 길면 창 안에서 내려 본다. AI가 쓴 글이라 모두 esc를 거친다.
(function (root) {
  const { esc } = root.Frame || require('./frame.js'), { WHO, NAME, ...C } = root.DebateCore || require('./debate-core.js');
  const CLS = { muse: 'mu', claude: 'cl' }, md = t => { const d = new Date(Date.parse(t) + 9 * 36e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
  const who = w => `<span class="${CLS[w]}">${NAME[w]}</span>`;
  const SHOW = 3;  // 목록에 보일 주제 수. 그 앞 것은 '지난 토의'에서 고른다
  // o = {topics, cur, model(DebateCore.build), err}. model이 없으면 받는 중이거나 err
  function layer(o) {
    const T = o.topics, M = o.model, old = T.slice(SHOW).filter(t => t.status === 'done');
    const list = T.length ? `<div class="tk-ls">${T.slice(0, SHOW).map(t => `<button type="button" data-ai-t="${t.id}" class="${t.id === o.cur ? 'on' : ''}"${t.status === 'done' ? '' : ' disabled'}><small>${md(t.opened_at)}</small><span>${esc(t.title)}</span>${t.status === 'done' ? '' : '<small>토의 중</small>'}</button>`).join('')}` +
      (old.length ? `<select aria-label="지난 토의" data-ai-old><option value="">지난 토의 ${old.length}건</option>${old.map(t => `<option value="${t.id}"${t.id === o.cur ? ' selected' : ''}>${md(t.opened_at)} ${esc(t.title)}</option>`).join('')}</select>` : '') + '</div>' : '';
    const body = o.err ? `<p class="tk-note">토의를 못 불러왔습니다: ${esc(o.err)}</p>` : !M ? `<p class="tk-note">${o.cur ? '토의를 불러오는 중입니다.' : '아직 끝난 토의가 없습니다.'}</p>` :
      WHO.map((w, i) => `<div class="tk-c"><b>${who(w)} ${esc(M.ends[i].stance)}</b><p>${esc(M.ends[i].text)}</p></div>`).join('') +
      `<h3>열 가지 답${M.late ? '' : ' <small>첫 판정 때의 답</small>'}</h3>` +
      M.answers.map((x, i) => `<div class="tk-q"><b>${i + 1}. ${esc(x.q)}</b>${WHO.map((w, k) => `<p>${who(w)}${esc(x.a[k])}</p>`).join('')}</div>`).join('');
    return `<div class="ck-box tk" role="dialog" aria-labelledby="aiTitle"><div class="ck-h"><h2 id="aiTitle">AI토의 진행결과</h2><button type="button" class="ck-x" aria-label="닫기">✕</button></div>${list}<div class="tk-b" tabindex="0">${body}</div></div>`;
  }
  const api = { layer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DebateView = api;
})(this);
