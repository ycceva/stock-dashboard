// ★ 투자의견 맨 아래 '채점과 반박' 칸과 맨 위 두 줄(12/26, 옛 주간 인사이트와 어긋남 경고를 대신함). 계산은 review-core.js, 스타일은 index.html의 '.rv8'.
// 채점은 코드가 가격으로 계산하고, 반박과 고칠 점은 의견을 쓰지 않은 다른 Claude가 토요일에 쓴다(표 op_reviews). DB 글은 모두 esc를 거친다.
(function (root) {
  const { esc } = root.Frame || require('./frame.js');
  const md = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ''), WD = '일월화수목금토';
  const dayL = d => `${md(d)} (${WD[new Date(d + 'T00:00:00Z').getUTCDay()]})`;
  const sgn = (v, u = '%') => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}${u}`);
  const num = v => `<td class="${v > 0 ? 'up' : v < 0 ? 'dn' : ''}">${sgn(v)}</td>`;
  const RES = { '맞음': 'up', '잘 고름': 'up', '지킴': 'up', '무난': 'mid', '비슷함': 'mid', '반반': 'mid', '먼저 바꿈': 'mid', '기준이 바뀜': 'mid', '빗나감': 'dn', '늦음': 'dn', '못 고름': 'dn', '안 지킴': 'dn' };
  const pill = (t, tone) => `<span class="op8-pill ${tone || RES[t] || 'n'}">${esc(t)}</span>`;

  // 맨 위 두 줄: 멈춰서 뺀 근거, 산 고칠 점에 대한 오늘 의견의 답. 없으면 그리지 않는다
  const DID = { '반영': 'up', '해당 없음': 'n', '반영 안 함': 'mid' };
  function notes(N) {
    if (!N) return '';
    const L = [];
    if (N.skip.length) L.push(`<li>${pill('뺀 근거', 'dn')}<span><b>${N.skip.map(s => esc(s.k)).join(', ')}</b>${[...new Set(N.skip.map(s => s.why).filter(Boolean))].map(w => ` ${esc(w)}`).join('')}</span></li>`);
    for (const f of N.fixes) L.push(`<li>${pill(f.did === '반영' ? '고칠 점 반영' : f.did === '해당 없음' ? '고칠 점, 오늘은 해당 없음' : '고칠 점, 반영 안 함', DID[f.did] || 'mid')}<span><b>${esc(f.name)}</b>${f.t ? ` ${esc(f.t)}` : ''}</span></li>`);
    return L.length ? `<ul class="rv8-notes">${L.join('')}</ul>` : '';
  }

  const sayS = r => r.v === '빗나감' ? (r.tone === 'dn' ? '줄이라고 한 동안 올랐다' : '사라고 한 동안 내렸다') : r.v === '맞음' ? (r.tone === 'dn' ? '줄이라고 한 동안 내렸다' : '사라고 한 동안 올랐다')
    : r.v === '늦음' ? `그대로 두라고 한 동안 크게 ${(r.ks + r.kq) < 0 ? '내렸다' : '올랐다'}` : r.v === '아직 이름' ? '닷새가 안 됨' : '크게 움직이지 않았다';
  const sayT = r => (r.res === '아직 이름' ? '닷새가 안 됨' : r.side === 'up' ? (r.diff >= 1 ? '지수보다 더 올랐다' : r.diff <= -1 ? '지수보다 못했다' : '지수와 비슷했다') : r.diff <= -1 ? '피하라고 했고 지수보다 못했다' : r.diff >= 1 ? '피하라고 했는데 지수보다 나았다' : '지수와 비슷했다');
  function condText(c) {
    const L = [];
    for (const l of c.late) L.push(`${md(l.from)}에 "${l.to}" 조건이 다 맞았는데 ${l.days}일 동안 판정을 그대로 뒀다${l.cost != null ? `. 그사이 지수 ${sgn(l.cost)}` : ''}`);
    for (const f of c.flips) if (f.all) L.push(`${md(f.d)} ${f.to}로 바꿀 때 전날 조건은 ${f.all}개 중 ${f.done}개만 맞아 있었다`.replace(`${f.all}개 중 ${f.all}개만`, `${f.all}개 모두`));
    if (c.moved.length) L.push(`까닭을 적지 않고 조건을 바꾼 날 ${c.moved.length}번(${c.moved.slice(-3).map(md).join(', ')})`);
    return L.join('. ') || (c.days ? `${md(c.since)}부터 조건이 다 맞은 날이 없었다` : '조건마다 맞았는지 적은 의견이 아직 없다');
  }
  function score(S) {
    if (!S) return '<div class="op8-sd3"><h3>채점</h3><p class="t3">가격 자료를 불러오는 중입니다</p></div>';
    const tbl = (h, rows) => `<table class="rv8-t"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
    const span = r => `<span class="rv8-d">${md(r.from)}~${r.to ? md(r.to) : '지금'}</span>`;
    const st = [...S.stances].reverse().map(r => `<tr><td><b>${esc(r.stance)}</b> ${span(r)}<small>${sayS(r)}</small></td><td>${pill(r.v)}</td>${num(r.ks)}${num(r.kq)}</tr>`);
    const th = S.themes.map(r => `<tr><td><b>${esc(r.name)}</b> ${r.mk === 'US' ? '미국' : '국내'}, ${esc(r.v)} ${span(r)}<small>${sayT(r)}</small></td><td>${pill(r.res)}</td>${num(r.ret)}${num(r.idx)}</tr>`);
    const P = S.picks, a = P?.rows[0], z = P?.rows.at(-1), one = x => `${esc(x.n)} ${sgn(x.diff, '%p')}`;
    const pk = P?.n ? `<p class="rv8-p">${pill(P.res)}<span><b>주목 종목</b> ${P.old ? `고른 지 닷새 넘은 ${P.old}개 중 ${P.beat}개가 지수보다 나았다(가운데 값 ${sgn(P.median, '%p')})` : `${P.n}개 모두 고른 지 닷새가 안 됨`}. 가장 나은 것 ${one(a)}, 가장 못한 것 ${one(z)}${P.none.length ? `. 종목을 적지 않아 못 센 것: ${P.none.map(esc).join(', ')}` : ''}</span></p>` : '';
    return `<div class="rv8-two"><div class="op8-sd3"><h3>지수 판정과 주목 종목 <small>최근 4주</small></h3>${tbl(['판정', '결과', '코스피', '코스닥'], st)}<p class="rv8-p">${pill(S.conds.res)}<span><b>판단이 바뀌는 조건</b> ${condText(S.conds)}</span></p>${pk}</div>` +
      `<div class="op8-sd3"><h3>돈이 가는 곳 <small>고른 날 아침부터</small></h3>${th.length ? tbl(['테마', '결과', '테마', '지수'], th) : '<p class="t3">채점할 테마가 아직 없습니다</p>'}</div></div>`;
  }
  const FS = { good: ['효과 있음', 'up'], bad: ['효과 없어 버림', 'dn'] };
  function fixes(L, today) {
    if (!L.length) return '';
    const row = f => {
      const a = f.a, live = f.state === 'live', ans = [a.did && `반영 ${a.did}일`, a.na && `해당 없음 ${a.na}일`, a.no && `반영 안 함 ${a.no}일`, a.silent && `답 없음 ${a.silent}일`].filter(Boolean).join(', ');
      return `<li class="${live ? 'live' : ''}"><div class="rv8-fh"><b>${esc(f.t)}</b>${live ? pill(f.until > today ? `${md(f.until)}에 확인` : '확인할 때가 됨', 'n') : pill(...(FS[f.state] || ['끝남', 'n']))}</div>` +
        (f.why && live ? `<p>${esc(f.why)}</p>` : '') + (live && f.how ? `<p><span>확인 방법</span>${esc(f.how)}</p>` : '') + (f.result ? `<p><span>결과</span>${esc(f.result)}</p>` : '') +
        `<p><span>투자의견의 답</span>${ans || '아직 없음. 다음 투자의견부터 답한다'}</p></li>`;
    };
    return `<div class="op8-sd3 rv8-fix"><h3>고칠 점 <small>한 번에 셋까지. 4주 뒤 효과가 없으면 버린다</small></h3><ul>${L.map(row).join('')}</ul></div>`;
  }
  // M: { score 채점, row op_reviews 최신 줄, fixes [{...고칠 점, a 답 세기}], today, err }
  function section(M) {
    const b = M.row?.body, reb = Array.isArray(b?.rebut) ? b.rebut.filter(r => r && r.said && r.but).slice(0, 3) : [];
    const when = [M.row ? `반박 ${dayL(M.row.for_date)}` : '', M.score ? `채점은 ${md(M.score.asOf)} 종가까지` : ''].filter(Boolean).join(', ');
    return `<section class="op8-sec"><div class="op8-sh"><h2>채점과 반박</h2><span>채점은 코드가 가격으로 계산, 반박은 의견을 쓰지 않은 다른 Claude가 토요일마다</span></div><div class="op8-hero op8-one rv8"><div>` +
      `<div class="op8-line">${esc(b?.headline || (M.err ? `반박을 불러오지 못했습니다 (${M.err})` : '첫 반박은 토요일에 나옵니다'))}</div><span class="op8-when">${esc(when)}</span>${score(M.score)}` +
      (reb.length ? `<div class="op8-sd3 rv8-reb"><h3>반박</h3>${b.own?.v ? `<p class="rv8-own"><b>의견을 읽기 전에 따로 낸 판정: ${esc(b.own.v)}</b> ${esc(b.own.why || '')}</p>` : ''}<table><thead><tr><th>투자의견이 한 말</th><th>이렇게도 봐야 한다</th></tr></thead><tbody>` +
        reb.map(r => `<tr><td>${esc(r.said)}${r.d ? `<small>${esc(r.d)}</small>` : ''}</td><td>${esc(r.but)}${r.proof ? `<small>${esc(r.proof)}</small>` : ''}</td></tr>`).join('') + `</tbody></table></div>` : '') + fixes(M.fixes || [], M.today) + `</div></div></section>`;
  }
  const api = { notes, section, score, condText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReviewView = api;
})(this);
