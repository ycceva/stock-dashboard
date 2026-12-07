// 5 채널 6곳 탭 그리기 (시안 3판 docs/구성안/2026-12-04_채널_시안.html)
// 계산은 ch-core.js(ChCore.build 결과 M), 틀은 frame.js. 스타일은 index.html의 '.ch5-*' 묶음.
// 1층 채널 6곳 목록(태도 흐름, 최근 주제) / 2층 채널별 원문(index.html renderChannels, 2열). 12/7 사용자: 판정 칸(맨 위 상자)과 30일 칸, '어느 쪽인가', 공통 흐름 지움.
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
    return `<div class="ch5-wt hd"><span>채널</span><span>태도 흐름 <span class="t3">(최근 30일, 바뀐 날)</span></span><span>최근 주제</span></div>` + ORDER.map(c => {
      const q = M.Q[c], m = moods?.[c], f = q.flow.slice(-3);
      const flow = !f.length ? '<span class="t3">시장 판단 없음</span>'
        : f.map(x => tone(x.tone)).join(' → ') + ` <span class="t3">(${f.length > 1 ? ago(f[f.length - 1].d, M.today) + ' 바뀜' : '그대로'}${q.last ? `, 마지막 말 ${ago(q.last.d, M.today)}` : ''})</span>`;
      return `<div class="ch5-wt${c === '효친클럽' ? ' hyo' : ''}"><span><b>${esc(c)}</b></span><span>${flow}</span>` +
        `<span class="t2">${m?.topic ? esc(m.topic) + ` <span class="t3">(${esc(m.slot || '')})</span>` : '<span class="t3">–</span>'}</span></div>`;
    }).join('');
  }
  // o = { moods: DashCore.channelView moods }
  function render(M, o = {}) {
    return F.sec('1층 채널별', '채널 6곳의 태도 흐름과 최근 주제') +
      `<div class="d-card ch5-list">${list(M, o.moods)}<div class="ch5-note t3">태도는 "다루는 주제가 신나는가"가 아니라 "시장 전체에 대해 사라, 들고 있어라, 기다려라, 줄여라 중 무엇을 권했나"다. 하루에 여러 번이면 가장 늦은 말, 녹화가 늦게 올라온 영상은 올라온 날로 센다</div></div>`;
  }

  const api = { render, COL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChView = api;
})(this);
