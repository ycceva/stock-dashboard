// ★ 투자의견 점검: 투자의견 제목 옆 칩을 누르면 칩 바로 아래에 뜨는 레이어(12/26 사용자: 본문에는 투자의견만, 궁금할 때만 칩으로). 모양과 여닫는 법은 상단 점검칩과 같다(index.html '.ck').
// 네 항목만 둔다. 오류, 모순, 지난 의견은 무엇이 걸렸고, 다시 쓰면서 어떻게 고쳤고, 보고 썼는지(audit-core.js). 읽은 자료는 1~6번 탭을 끝까지 받아 갔는지(read-core.js). 오늘 돌 것이 다 돌았나는 상단 점검칩의 일이다. DB 글은 모두 esc를 거친다.
(function (root) {
  const { esc } = root.Frame || require('./frame.js');
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const chip = (c, t) => `<span class="vchip sm ${c}">${esc(t)}</span>`;
  const ST = { ok: ['up', '고침'], did: ['up', '반영'], same: ['dn', '고쳤다는데 그대로'], miss: ['dn', '답 없음'], na: ['ph', '쓸 자리 없었음'], no: ['mid', '까닭 쓰고 둠'] };
  const SEEN = { ok: ['up', '✓ 보고 썼음'], part: ['mid', '일부만 고침'], no: ['dn', '안 보고 씀'] };
  // 고쳤으면 어떻게 고쳤는지, 아니면 어떻게 고쳐야 하는지
  //  '고침'은 다시 확인한 것(숫자는 코드, 모순은 찾은 Claude), '반영'은 확인할 수 없어 의견의 답만 보고 적은 것
  const item = f => `<li>${esc(f.no)}<b>${esc(/^(ok|did|na|no)$/.test(f.st) ? f.how : f.t)}${ST[f.st] ? ' ' + chip(...ST[f.st]) : ''}</b></li>`;
  const V = { '맞음': 'up', '빗나감': 'dn', '늦음': 'dn' };
  // 읽은 자료: 탭 여섯 칸 한 줄. 빠진 칸이 있을 때만 탭마다 한 줄로 이름을 적는다
  function reads(r) {
    const head = (c, k) => `<h3><span>읽은 자료 ${c}</span>${k}</h3>`;
    if (!r.st) return `<section>${head(chip('ph', '다음 의견부터 확인'), '')}</section>`;
    if (r.st === 'no') return `<section>${head(chip('ph', '확인 전'), chip('dn', '읽은 기록 없음'))}</section>`;
    const T = [1, 2, 3, 4, 5, 6].map(n => ({ n, got: r.tabs[n][0], all: r.tabs[n][1] })), sum = k => T.reduce((a, x) => a + x[k], 0);
    const cell = x => (x.got < x.all ? ['mid', `${x.got}/${x.all}`] : ['up', '✓']);
    const names = (L, n) => L.filter(x => x[0] === n).map(x => x[1]), lines = [];
    for (const n of [0, 1, 2, 3, 4, 5, 6]) {
      const m = names(r.miss, n), z = names(r.none, n), t = n ? `${n}번 탭` : '공통 자료';
      if (m.length) lines.push(`${t} ${n && !r.tabs[n][0] ? '전부' : m.join(', ')}: ${r.open ? '읽다 말아 못 읽음' : '끝까지 못 읽음'}`);
      if (z.length) lines.push(`${t} ${z.join(', ')}: 자료가 비어 있음`);
    }
    return `<section>${head(r.st === 'ok' ? chip('ph', `${sum('all')}칸`) : chip('mid', `${sum('all')}칸 중 ${sum('got')}칸`), r.st === 'ok' ? chip('up', '✓ 다 읽음') : chip('mid', '일부 못 읽음'))}` +
      `<div class="rd">${T.map(x => { const [c, t] = cell(x); return `<span class="${c}"><b>${x.n}</b>${t}</span>`; }).join('')}</div>${lines.length ? `<p>${lines.map(esc).join('<br>')}</p>` : ''}</section>`;
  }
  // A: AuditCore.build
  function layer(A) {
    if (!A) return '';
    const p = A.past, rows = A.rows.map(r => {
      const last = r.name === '지난 의견', c = last ? (p ? chip(V[p.v] || 'mid', p.v) : chip('ph', '아직 이름')) : r.items.length ? chip(r.items.every(x => x.st === 'ok') ? 'ph' : 'mid', `${r.items.length}개`) : chip('ph', r.off ? '못 봄' : A.nums ? '없음' : '확인 전');
      // 무엇을 얼마나 확인했나. 확인하지 않은 것을 "없음"이라 하지 않는다
      const did = r.name === '오류' && A.nums ? `숫자 ${A.nums.all}개 가운데 ${A.nums.met}개를 자료와 맞댐${A.out?.[0] ? `. 자료에 없는 것은 중요한 ${A.out[0]}개를 웹에서 찾아 ${A.out[1]}개 확인` : ''}` : r.off ? '다른 Claude가 못 돌아 찾지 못함' : last && p ? p.text : '';
      return `<section><h3><span>${r.name} ${c}</span>${r.seen ? chip(...SEEN[r.seen]) : ''}</h3>${did ? `<p>${esc(did)}</p>` : ''}${r.items.length ? `<ul class="au-l">${r.items.map(item).join('')}</ul>` : ''}</section>`;
    });
    const how = A.old ? '다음 의견부터 점검을 보고 다시 씀' : A.rows[0].seen === 'no' ? '점검을 안 보고 씀' : '1차로 쓰고, 점검을 보고 다시 씀';
    return `<div class="ck-box au" role="dialog" aria-labelledby="rvTitle"><div class="ck-h"><div><h2 id="rvTitle">투자의견 점검</h2><small>${md(A.d)} 의견. ${how}</small></div><button type="button" class="ck-x" aria-label="닫기">✕</button></div>${rows.join('')}${reads(A.read)}</div>`;
  }
  const api = { layer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReviewView = api;
})(this);
