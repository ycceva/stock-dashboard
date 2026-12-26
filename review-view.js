// ★ 투자의견 제목 옆 칩을 누르면 칩 바로 아래에 뜨는 채점 레이어(12/26 사용자: 본문에는 투자의견만, 궁금할 때만 칩으로). 모양과 여닫는 법은 자료 점검 칩과 같다(index.html '.ck').
// 물음 넷에 답한다: 오늘 돌 것이 다 돌았나(CK), 오늘 의견이 채점을 읽고 썼나, 오류나 모순은 없나, 지난 의견이 맞았나(audit-core.js). 줄마다 무엇이 잘못됐고 어떻게 고치는지만 쓴다. 숫자 나열과 성적표는 두지 않는다. DB 글은 모두 esc를 거친다.
(function (root) {
  const { esc } = root.Frame || require('./frame.js');
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const chip = (c, t) => `<span class="vchip sm ${c}">${esc(t)}</span>`;
  const DID = { '반영': ['up', '고침'], '해당 없음': ['ph', '쓸 자리 없었음'], '반영 안 함': ['mid', '안 고침'] };
  const item = f => { const s = f.did ? DID[f.did] : f.due ? ['dn', '답 없음'] : null; return `<li>${esc(f.no)}<b>${esc(f.t)}${s ? ' ' + chip(...s) : ''}</b></li>`; };
  const list = L => (L.length ? `<ul class="au-l">${L.map(item).join('')}</ul>` : '');
  const ask = (q, c, body) => `<section><h3><span>${q}</span>${c}</h3>${body}</section>`;
  // 오늘 의견이 채점을 읽고 썼나
  function reading(r) {
    const c = { ok: ['up', '읽고 썼음'], part: ['mid', '일부만 반영'], no: ['dn', '안 읽고 씀'], none: ['dn', '오늘 의견 없음'], wait: ['ph', '오늘 의견 쓰기 전'], old: ['ph', '다음 의견부터 확인'] }[r.st];
    const t = r.st === 'ok' || r.st === 'part' ? [r.n ? `${md(r.of)} 채점의 고칠 점 ${r.n}개 가운데 ${r.did}개 고침` : `${md(r.of)} 채점에 고칠 점이 없었음`, r.miss.length && `답을 빠뜨린 것: ${r.miss.map(x => x.t).join(' / ')}`, r.same.length && `고쳤다는데 그대로인 것: ${r.same.map(x => x.t).join(' / ')}`].filter(Boolean)
      : r.st === 'no' ? [`${md(r.of)} 채점을 읽었다는 답이 없음`] : [];
    return ask('오늘 의견이 채점을 읽고 썼나', chip(...c), t.map(x => `<p>${esc(x)}</p>`).join(''));
  }
  // A: AuditCore.build, K: CheckCore.model
  function layer(A, K) {
    if (!A) return '';
    const ran = !K || K.cls === 'ph' ? chip('ph', '확인 중') : K.probs.length ? chip(K.cls, `${K.probs.length}개 빠짐`) : chip('up', '다 돌았음');
    const p = A.past, V = { '맞음': 'up', '빗나감': 'dn', '늦음': 'dn' };
    return `<div class="ck-box au" role="dialog" aria-labelledby="rvTitle"><div class="ck-h"><h2 id="rvTitle">채점과 고칠 점 <small>${md(A.d)} 의견</small></h2><button type="button" class="ck-x" aria-label="닫기">✕</button></div>` +
      ask('오늘 돌 것이 다 돌았나', ran, K?.probs?.length ? list(K.probs.map(x => ({ no: `${x.name}: ${x.now}`, t: x.todo }))) : '') +
      reading(A.read) +
      ask('오류나 모순은 없나', A.bad.length ? chip('dn', `${A.bad.length}개 있음`) : chip('up', '없음'), list(A.bad)) +
      ask('지난 의견이 맞았나', p ? chip(V[p.v] || 'mid', p.v) : chip('ph', '아직 이름'), (p ? `<p>${esc(p.text)}</p>` : '') + list(A.judged)) +
      (A.fixed.length ? ask('오늘 의견에서 고친 것', chip('up', `${A.fixed.length}개`), `<ul class="au-l done">${A.fixed.map(f => `<li>${esc(f.t)}</li>`).join('')}</ul>`) : '') + '</div>';
  }
  const api = { layer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReviewView = api;
})(this);
