// 5 채널과 블로그 탭 그리기 (시안 3판 docs/구성안/2026-12-04_채널_시안.html, 12/9 삼프로 대신 추적 인물)
// 계산은 ch-core.js(ChCore.build 결과 M), 틀은 frame.js. 스타일은 index.html의 '.ch5-*' 묶음.
// 1층 채널 6곳(유튜브와 텔레그램 5곳, 이은택 블로그) 목록과 추적 인물 한 줄(태도 흐름, 최근 주제) / 2층 채널별 원문(index.html renderChannels, 2열). 12/7 사용자: 판정 칸(맨 위 상자)과 30일 칸, '어느 쪽인가', 공통 흐름 지움.
// 판정 문장은 이 탭 자료로 쓴 자동 문장(투자의견은 투자의견 탭에만).
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const CC = root.ChCore || (typeof require !== 'undefined' ? require('./ch-core.js') : null);
  const { esc } = F;
  const COL = { '낙관': '#22c55e', '조심스러운 낙관': '#c5e86c', '중립': '#fcd34d', '신중': '#fdba74', '경계': '#ff7b7b' };

  const SHORT = CC.SHORT, ORDER = CC.ORDER;
  const ago = (d, today) => { const n = Math.round((Date.parse(today) - Date.parse(d)) / 864e5); return n <= 0 ? '오늘' : `${n}일 전`; };
  const tone = t => `<b style="color:${COL[t] || 'var(--tx2)'}">${esc(t)}</b>`;

  // ── 1층: 채널 6곳 목록(태도 흐름, 최근 주제) ──
  function list(M, moods) {
    return `<div class="ch5-wt hd"><span>채널</span><span>태도 흐름 <span class="t3">(최근 30일, 바뀐 날)</span></span><span>최근 방송, 글과 판단</span></div>` + ORDER.map(c => {
      const q = M.Q[c], m = moods?.[c], f = q.flow.slice(-3), lv = M.latest?.[c];
      // 최근 방송이 마지막 판단보다 뒤면(뉴스만 전한 방송) 옛 태도를 지금 태도처럼 보이지 않게 '지금 판단 없음'으로(12/8 사용자: 한경이 여전히 판단 5일 전)
      const stale = q.last && lv && q.last.d < lv.d;
      const flow = !f.length ? '<span class="t3">시장 판단 없음</span>'
        : stale ? `<b class="t2">지금 판단 없음</b> <span class="t3">(최근 방송은 뉴스와 전망 숫자만. 마지막 판단은 ${ago(q.last.d, M.today)} ${esc(q.last.tone)})</span>`
        : f.map(x => tone(x.tone)).join(' → ') + ` <span class="t3">(${f.length > 1 ? ago(f[f.length - 1].d, M.today) + ' 바뀜' : '그대로'})</span>`;
      const recent = lv ? `<b>${ago(lv.d, M.today)}</b> ${esc(lv.title)}${lv.one ? `<br><span class="t3">${esc(lv.one)}</span>` : ''}` : '<span class="t3">최근 8일 없음</span>';
      return `<div class="ch5-wt${c === '효친클럽' ? ' hyo' : ''}"><span><b>${esc(c)}</b></span><span>${flow}</span>` +
        `<span class="t2">${recent}${m?.topic && !stale ? `<br><span class="t3">판단: ${esc(m.topic)} (${esc(m.slot || '')})</span>` : ''}</span></div>`;
    }).join('');
  }
  // ── 1층 채널 표의 마지막 줄 '추적 인물'(people-core.js 결과 P, 12/9 사용자: 따로 표를 두면 길다).
  //    둘째 칸은 최근 7일 출연한 사람만 한 줄씩 태도 흐름, 셋째 칸은 출연 없는 사람과 소속 표시. 영상별 요약은 2층 카드 ──
  function people(P) {
    if (!P) return '';
    const seen = P.list.filter(x => x.week.length), none = P.list.filter(x => !x.week.length);
    const flow = x => {
      const f = x.flow.slice(-3);
      return !f.length ? '<span class="t3">시장 판단 없음</span>'
        : f.map(y => tone(y.tone)).join(' → ') + ` <span class="t3">(${f.length > 1 ? ago(f[f.length - 1].d, P.today) + ' 바뀜' : '그대로'}, ${ago(x.last.d, P.today)} 출연)</span>`;
    };
    const who = seen.length ? seen.map(x => `<b>${esc(x.name)}</b> ${flow(x)}`).join('<br>') : '<span class="t3">최근 7일 출연 없음</span>';
    const flags = P.list.flatMap(x => [
      x.change ? `<span class="ch5-org">${esc(x.name)} 소속 바뀜 ${esc(x.change.from)} → ${esc(x.change.to)}</span>` : '',
      x.pending ? `<span class="ch5-org">${esc(x.name)} 확인 필요: ${esc(x.pending)}</span>` : ''].filter(Boolean));
    const side = [none.length ? `<span class="t3">최근 7일 출연 없음: ${none.map(x => esc(x.name)).join(', ')}</span>` : '', ...flags,
      `<span class="t3">영상별 요약은 2층 '추적 인물' 카드</span>`].filter(Boolean).join('<br>');
    return `<div class="ch5-wt ppl"><span><b>추적 인물</b><br><span class="t3">${seen.length}/${P.list.length}명 출연</span></span><span>${who}</span><span class="t2">${side}</span></div>`;
  }
  // o = { moods: DashCore.channelView moods, people: PeopleCore.build 결과 }
  function render(M, o = {}) {
    return F.sec('1층 채널별', '채널 5곳, 이은택 블로그, 추적 인물의 태도 흐름, 최근 주제') +
      `<div class="d-card ch5-list">${list(M, o.moods)}${people(o.people)}<div class="ch5-note t3">태도는 "다루는 주제가 신나는가"가 아니라 "시장 전체에 대해 사라, 들고 있어라, 기다려라, 줄여라 중 무엇을 권했나"다. 하루에 여러 번이면 가장 늦은 말, 녹화가 늦게 올라온 영상은 올라온 날로 센다. 추적 인물은 어느 채널에 나오든 그 사람이 한 말만 본다</div></div>`;
  }

  const api = { render, people, COL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChView = api;
})(this);
