// AI토의 진행결과: 투자의견 제목 옆 칩을 누르면 칩 바로 아래에 뜨는 창(구성안 12/29 사용자 결정). 계산은 debate-core.js, 모양과 여닫는 법은 상단 점검칩과 같다(index.html '.ck').
// 결론 둘 → 마지막 판단 비교 → 네 칸(열 가지 답, 반박과 답, 관심종목 영향, 출처) → 누구 논리가 더 납득됐나. AI가 쓴 글이라 모두 esc를 거치고, 링크는 http(s)만 단다.
(function (root) {
  const { esc } = root.Frame || require('./frame.js'), C = root.DebateCore || require('./debate-core.js');
  const { WHO, NAME } = C, CLS = { muse: 'mu', claude: 'cl' };
  const kst = t => new Date(Date.parse(t) + 9 * 36e5), md = t => { const d = kst(t); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; }, hm = t => kst(t).toISOString().slice(11, 16);
  const chip = (c, t) => `<span class="vchip sm ${c}">${esc(t)}</span>`, who = w => `<span class="${CLS[w]}">${NAME[w]}</span>`;
  const host = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.hostname.replace(/^www\./, '') : null; } catch { return null; } };
  const link = u => (host(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(host(u))}</a>` : '');
  const line = (w, html) => `<div class="ai-l">${who(w)}<div>${html}</div></div>`;
  const TABS = [['ans', '열 가지 답'], ['reb', '반박과 답'], ['stk', '관심종목 영향'], ['src', '출처']];
  const HOW = { '받아침': 'info', '받아들임': 'up', '주장을 다듬음': 'mid', '보류': 'ph' }, BASIS = { '원문 확인': '원문을 열어 확인', '논리만': '논리만 따짐', '못 엶': '원문을 못 엶' };

  const compare = rows => `<div class="ai-cmp"><div class="ai-r h"><span>마지막 판단</span>${WHO.map(who).join('')}<span></span></div>${rows.map(r =>
    `<div class="ai-r"><span class="k">${esc(r.label)}</span>${WHO.map((w, i) => `<span class="v ${CLS[w]}2">${esc(r.now[i])}${r.was[i] ? `<span class="was">처음에는 ${esc(r.was[i])}</span>` : ''}</span>`).join('')}${r.same == null ? '<span></span>' : r.same ? chip('ph', '같음') : chip('mid', '갈림')}</div>`).join('')}</div>`;

  const PANEL = {
    ans: M => (M.late ? '' : '<p class="ai-note">최종에 열 가지 답을 받기 전에 한 토의라 첫 판정 때의 답입니다.</p>') +
      M.answers.map((x, i) => `<div class="ai-q"><b>${i + 1}. ${esc(x.q)}</b>${WHO.map((w, k) => line(w, esc(x.a[k]))).join('')}</div>`).join('') +
      `<div class="ai-q"><b>판가름 날 것</b>${WHO.map((w, i) => line(w, M.decide[i].map(d => `${esc(d.what)} (${esc(d.date)})`).join('<br>'))).join('')}</div>`,
    reb: M => M.rebuts.map(b => `<div class="ai-h">${who(b.by)}의 반박과 ${who(b.to)}의 답</div>` + b.points.map(p => { const r = p.reply;
      return `<div class="ai-rb"><b>${esc(p.t)}</b><p>${esc(p.why)} ${link(p.src)}</p><div class="ai-an"><div>${who(b.to)}의 답 ${r ? chip(HOW[r.how] || 'ph', r.how) + (BASIS[r.basis] ? chip('ph', BASIS[r.basis]) : '') : chip('dn', '답하지 않음')}</div>` +
        (r ? `<p>${esc(r.why)}</p>${r.fixed ? `<p class="fx"><b>고친 주장:</b> ${esc(r.fixed)}</p>` : ''}` : '') + '</div></div>'; }).join('')).join(''),
    stk: M => (M.stocks.length ? '<p class="ai-note">첫 판정 때 쓴 것입니다. 직접, 간접, 약함은 이 일과 얼마나 이어지는지입니다.</p>' : '<p class="ai-note">닿는 관심종목이 없는 토의입니다.</p>') +
      M.stocks.map(s => `<div class="ai-q"><b>${esc(s.name)}</b>${WHO.map((w, i) => { const x = s.by[i]; return line(w, x ? `${chip(x.rel === '직접' ? 'info' : 'ph', x.rel)} ${esc(x.why)}<small>주가가 도로 빠질 위험: ${esc(x.risk)}</small>` : '다루지 않음'); }).join('')}</div>`).join(''),
    src: M => WHO.map((w, i) => { const S = M.sources[i], n = S.filter(x => x.used).length;
      return `<div class="ai-h">${who(w)} ${n}곳을 쓰고 ${S.length - n}곳은 쓰지 않음</div><ul class="ai-src">${S.map(x => `<li>${link(x.url)} ${x.used ? '' : chip('ph', '쓰지 않음')} ${esc(x.note)}</li>`).join('')}</ul>`; }).join(''),
  };

  // o = {topics, cur, model(DebateCore.build), tab, err, saveErr}. model이 없으면 받는 중이거나 err
  const SHOW = 5;  // 단추로 보일 주제 수. 그 앞 것은 목록에서 고른다
  function layer(o) {
    const T = o.topics, M = o.model, state = t => (t.status === 'done' ? '' : ` (${C.STATE[t.status]})`), old = T.slice(SHOW).filter(t => t.status === 'done');
    const pick = T.length ? `<div class="ai-ls">${T.slice(0, SHOW).map(t => `<button type="button" data-ai-t="${t.id}" class="${t.id === o.cur ? 'on' : ''}"${t.status === 'done' ? '' : ' disabled'}><small>${md(t.opened_at)}</small>${esc(t.title)}${state(t)}</button>`).join('')}` +
      (old.length ? `<select aria-label="지난 토의" data-ai-old><option value="">지난 토의 ${old.length}건</option>${old.map(t => `<option value="${t.id}"${t.id === o.cur ? ' selected' : ''}>${md(t.opened_at)} ${esc(t.title)}</option>`).join('')}</select>` : '') + '</div>' : '';
    const body = o.err ? `<p class="ai-note">토의를 못 불러왔습니다: ${esc(o.err)}</p>` : !M ? `<p class="ai-note">${o.cur ? '토의를 불러오는 중입니다.' : '아직 끝난 토의가 없습니다.'}</p>` :
      `<h3>${esc(M.title)}</h3><p class="ai-what">${esc(M.what)}</p><p class="ai-at">${md(M.at)} ${hm(M.at)}부터 ${M.min}분 동안 토의. 원문 ${M.links.map(link).filter(Boolean).join(', ') || '없음'}</p>` +
      `<div class="ai-2">${WHO.map((w, i) => `<div class="ai-c"><b>${who(w)}의 결론</b><p>${esc(M.conclusion[i])}</p></div>`).join('')}</div>${compare(M.compare)}` +
      `<div class="ai-tabs">${TABS.map(([k, t]) => `<button type="button" data-ai-tab="${k}" class="${k === o.tab ? 'on' : ''}" aria-pressed="${k === o.tab}">${t}</button>`).join('')}</div><div>${PANEL[o.tab](M)}</div>` +
      `<div class="ai-pick"><b>누구 논리가 더 납득됐나요?</b>${C.PICKS.map(p => `<button type="button" data-ai-pick="${p}" class="${M.pick === p ? 'on' : ''}" aria-pressed="${M.pick === p}">${p}</button>`).join('')}${o.saveErr ? `<span class="dn">저장 못 함: ${esc(o.saveErr)}</span>` : ''}</div>`;
    return `<div class="ck-box ai" role="dialog" aria-labelledby="aiTitle"><div class="ck-h"><div><h2 id="aiTitle">AI토의 진행결과</h2><small>뮤즈와 클로드가 따로 찾고 서로 반박한 뒤 각자 낸 결론입니다. 둘을 합치지 않습니다.</small></div><button type="button" class="ck-x" aria-label="닫기">✕</button></div>${pick}${body}</div>`;
  }
  const api = { layer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DebateView = api;
})(this);
