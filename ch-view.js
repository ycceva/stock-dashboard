// 5 채널과 인물 탭 그리기 (시안 3판 docs/구성안/2026-12-04_채널_시안.html, 12/9 삼프로 대신 추적 인물)
// 계산은 ch-core.js(ChCore.build 결과 M)와 people-core.js, 틀은 frame.js. 스타일은 index.html의 '.ch5-*' 묶음.
// 1층 채널 3곳의 최근 방송과 추적 인물 한 줄 / 2층 채널별 원문(index.html renderChannels, 2열).
// 12/23 사용자: 한국경제TV, 체슬리TV와 채널 태도 흐름을 지움. 추적 인물은 최근 2일.
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const CC = root.ChCore || (typeof require !== 'undefined' ? require('./ch-core.js') : null);
  const { esc } = F;

  const ORDER = CC.ORDER;
  const ago = (d, today) => { const n = Math.round((Date.parse(today) - Date.parse(d)) / 864e5); return n <= 0 ? '오늘' : `${n}일 전`; };

  // ── 1층: 채널마다 최근 방송과 요지 한 줄 ──
  function list(M) {
    return `<div class="ch5-wt hd"><span>채널</span><span>최근 방송과 요지</span></div>` + ORDER.map(c => {
      const lv = M.latest?.[c];
      const recent = lv ? `<b>${ago(lv.d, M.today)}</b> ${esc(lv.title)}${lv.one ? `<br><span class="t3">${esc(lv.one)}</span>` : ''}` : '<span class="t3">최근 8일 없음</span>';
      return `<div class="ch5-wt${c === '효친클럽' ? ' hyo' : ''}"><span><b>${esc(c)}</b></span><span class="t2">${recent}</span></div>`;
    }).join('');
  }
  // ── 1층 마지막 줄 '추적 인물'(people-core.js 결과 P): 최근 2일 출연한 사람은 그 방송, 나머지는 마지막 출연 날과 제목 ──
  function people(P) {
    if (!P) return '';
    const seen = P.list.filter(x => x.recent.length), rest = P.list.filter(x => !x.recent.length);
    const who = seen.length ? seen.map(x => `<b>${esc(x.name)}</b> ${x.recent.map(v => `${esc(v.channel || '')} ${esc(v.title || '')}`).join(', ')}`).join('<br>') : '<span class="t3">최근 2일 출연 없음</span>';
    const last = rest.map(x => `${esc(x.name)} ${x.last ? `${ago(x.last.d, P.today)} ${esc(x.last.ch)}` : '출연 기록 없음'}`).join(', ');
    const flags = P.list.flatMap(x => [
      x.change ? `<span class="ch5-org">${esc(x.name)} 소속 바뀜 ${esc(x.change.from)} → ${esc(x.change.to)}</span>` : '',
      x.pending ? `<span class="ch5-org">${esc(x.name)} 확인 필요: ${esc(x.pending)}</span>` : ''].filter(Boolean));
    const side = [last ? `<span class="t3">그 밖의 마지막 출연: ${last}</span>` : '', ...flags].filter(Boolean).join('<br>');
    return `<div class="ch5-wt ppl"><span><b>추적 인물</b><br><span class="t3">${seen.length}/${P.list.length}명 출연</span></span><span>${who}${side ? `<br>${side}` : ''}</span></div>`;
  }
  // o = { people: PeopleCore.build 결과 }
  // ── 2층 영상과 글 하나: 올린 때와 종류 → 제목 → 결론, 근거, 볼 것(12/26 사용자: 긴 요약은 안 읽게 된다) → 보고서 표 ──
  const hm = iso => { const k = new Date(Date.parse(iso) + 9 * 3600e3).toISOString(); return `${+k.slice(5, 7)}/${+k.slice(8, 10)} ${k.slice(11, 16)}`; };
  const link = v => (v.url ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title)}</a>` : esc(v.title));
  function brief(v) {
    const b = CC.brief(v), row = (k, h) => (h ? `<span>${k}</span><div>${h}</div>` : '');
    const dir = v.direction ? row('방향', esc(v.direction)) : '';
    if (!b) return (v.summary ? long(v.summary) : '') + (dir ? `<div class="d-bf">${dir}</div>` : '');
    return `<div class="d-bf"><span>결론</span><div class="one">${esc(b.one)}</div>${row('근거', b.why.length ? `<ul>${b.why.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '')}${row('볼 것', esc(b.see))}${dir}</div>`;
  }
  // 짧은 요약이 없는 줄: 자세한 요약 그대로. 첫 줄은 머리, 나머지는 줄마다 목록
  function long(t) {
    const L = String(t).split(/\n+/).map(x => x.trim().replace(/^[-•]\s*/, '')).filter(Boolean);
    return `<div class="d-sum"><div class="d-sl">${esc(L[0] || '')}</div>${L.length > 1 ? `<ul>${L.slice(1).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`;
  }
  // 보고서 표: 증권사, 종목이나 제목, 한 줄 요약, 목표가(12/8 사용자: 제목만 늘어놓으면 알 수 없다)
  function repTable(reps) {
    const rows = (reps || []).filter(r => r && (r.title || r.stock));
    if (!rows.length) return '';
    return `<table class="ch5-rep"><tr><th>증권사</th><th>종목·제목</th><th>한 줄 요약</th><th>목표가</th></tr>` +
      rows.map(r => `<tr><td>${esc(String(r.broker || '').replace('투자증권', '').replace('증권', ''))}</td>` +
        `<td>${r.stock ? `<b>${esc(r.stock)}</b><br>` : ''}<span class="t3">${esc(r.title || '')}</span></td>` +
        `<td>${esc(r.claim || '')}${r.opinion ? ` <span class="t3">(${esc(r.opinion)})</span>` : ''}</td><td>${esc(r.target || '–')}</td></tr>`).join('') + `</table>`;
  }
  // 카드 하나의 목록. 투자 내용 없는 글(인사, 링크 안내)은 맨 아래 한 줄로 모은다. 보고서가 붙은 댓글창은 늘 펼친다
  function items(L, c) {
    const idle = v => CC.brief(v)?.none && !(v.reports || []).length, off = L.filter(idle);
    return `<div class="items">${L.filter(v => !idle(v)).map(v => {
      const kind = v.kind === 'post' ? (/^tgc:/.test(v.video_id || '') ? '운영진 댓글' : '텔레그램 글') : '';
      return `<div class="d-it"><div class="meta">${[v.uploaded_at ? hm(v.uploaded_at) : '', kind, v.guests ? esc(v.guests) : ''].filter(Boolean).join(' · ')}</div>` +
        `<div class="tt">${link(v)}</div>${brief(v)}${c === '효친클럽' ? repTable(v.reports) : ''}</div>`;
    }).join('')}${off.length ? `<div class="d-it none">투자 내용 없는 글 ${off.length}개: ${off.map(link).join(', ')}</div>` : ''}</div>`;
  }
  function render(M, o = {}) {
    return F.sec('1층 채널별', '채널 3곳의 최근 방송과 추적 인물') +
      `<div class="d-card ch5-list">${list(M)}${people(o.people)}</div>`;
  }

  const api = { render, people, items };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChView = api;
})(this);
