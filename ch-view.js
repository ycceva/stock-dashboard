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
  function render(M, o = {}) {
    return F.sec('1층 채널별', '채널 3곳의 최근 방송과 추적 인물') +
      `<div class="d-card ch5-list">${list(M)}${people(o.people)}</div>`;
  }

  const api = { render, people };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChView = api;
})(this);
