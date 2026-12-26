// ★ 투자의견 제목 옆 '반박' 칩을 누르면 칩 바로 아래에 뜨는 레이어(12/26 사용자: 투자의견이 반박을 읽고 쓰니 본문에는 투자의견만, 궁금할 때만 칩으로). 모양과 여닫는 법은 자료 점검 칩과 같다(index.html '.ck').
// 살아 있는 고칠 점(op_reviews fixes의 live, 많아야 셋)마다 no 반박과 t 고칠 점만. 채점, 근거 숫자, 결과는 스냅숏 review와 op_reviews에만 둔다. DB 글은 모두 esc를 거친다.
(function (root) {
  const { esc } = root.Frame || require('./frame.js');
  function layer(row, fixes) {
    if (!row || !fixes?.length) return '';
    const d = row.for_date;
    return `<div class="ck-box rv8" role="dialog" aria-labelledby="rvTitle"><div class="ck-h"><div><h2 id="rvTitle">반박과 고칠 점</h2><small>${+d.slice(5, 7)}/${+d.slice(8, 10)} 토요일</small></div><button type="button" class="ck-x" aria-label="닫기">✕</button></div>` +
      `<ul class="ck-ps">${fixes.map(f => `<li>${esc(f.no || f.why || '')}<b>${esc(f.t)}</b></li>`).join('')}</ul></div>`;
  }
  const api = { layer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReviewView = api;
})(this);
