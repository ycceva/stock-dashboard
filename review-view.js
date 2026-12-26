// ★ 투자의견 점검: 투자의견 제목 옆 칩을 누르면 칩 바로 아래에 뜨는 레이어(12/26 사용자: 본문에는 투자의견만, 궁금할 때만 칩으로). 모양과 여닫는 법은 상단 점검칩과 같다(index.html '.ck').
// 오류, 모순, 지난 의견 세 항목만 둔다. 항목마다 무엇이 걸렸고, 다시 쓰면서 어떻게 고쳤고, 보고 썼는지 체크한다(audit-core.js). 오늘 돌 것이 다 돌았나는 상단 점검칩의 일이다. DB 글은 모두 esc를 거친다.
(function (root) {
  const { esc } = root.Frame || require('./frame.js');
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const chip = (c, t) => `<span class="vchip sm ${c}">${esc(t)}</span>`;
  const ST = { ok: ['up', '고침'], same: ['dn', '고쳤다는데 그대로'], miss: ['dn', '답 없음'], left: ['dn', '안 고침'], na: ['ph', '쓸 자리 없었음'], no: ['mid', '까닭 쓰고 둠'] };
  const SEEN = { ok: ['up', '✓ 보고 썼음'], part: ['mid', '일부만 고침'], no: ['dn', '안 보고 씀'] };
  // 고쳤으면 어떻게 고쳤는지, 아니면 어떻게 고쳐야 하는지
  //  '고침'은 코드가 저장된 글을 다시 점검해 확인한 것. 지난 의견의 고칠 점은 코드가 확인할 수 없어 의견의 답만 보고 '반영'이라 쓴다
  const item = f => `<li>${esc(f.no)}<b>${esc(/^(ok|na|no)$/.test(f.st) ? f.how : f.t)}${ST[f.st] ? ' ' + chip(...(f.st === 'ok' && f.kind === '판단' ? ['up', '반영'] : ST[f.st])) : ''}</b></li>`;
  const V = { '맞음': 'up', '빗나감': 'dn', '늦음': 'dn' };
  // A: AuditCore.build
  function layer(A) {
    if (!A) return '';
    const p = A.past, rows = A.rows.map(r => {
      const last = r.name === '지난 의견', c = last ? (p ? chip(V[p.v] || 'mid', p.v) : chip('ph', '아직 이름')) : r.items.length ? chip(r.items.every(x => x.st === 'ok') ? 'ph' : 'mid', `${r.items.length}개`) : chip('ph', '없음');
      return `<section><h3><span>${r.name} ${c}</span>${r.seen ? chip(...SEEN[r.seen]) : ''}</h3>${last && p ? `<p>${esc(p.text)}</p>` : ''}${r.items.length ? `<ul class="au-l">${r.items.map(item).join('')}</ul>` : ''}</section>`;
    });
    const how = A.old ? '다음 의견이 이것을 보고 다시 씀' : A.rows[0].seen === 'no' ? '점검을 안 보고 씀' : '1차로 쓰고, 점검을 보고 다시 씀';
    return `<div class="ck-box au" role="dialog" aria-labelledby="rvTitle"><div class="ck-h"><div><h2 id="rvTitle">투자의견 점검</h2><small>${md(A.d)} 의견. ${how}</small></div><button type="button" class="ck-x" aria-label="닫기">✕</button></div>${rows.join('')}</div>`;
  }
  const api = { layer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReviewView = api;
})(this);
