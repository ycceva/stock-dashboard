// 6 경제 일정 그리기 (시안 docs/구성안/2026-12-05_캘린더_시안.html)
// 계산은 cal-core.js(CalCore.build 결과 M), 틀은 frame.js. 스타일은 index.html의 '.cl6-*' 묶음.
// 판정 한 줄 → 세 칸(이달, 다음 달, 몇 달 후: 결론 한 줄, 일정과 왜, 준비) → 12개월 달력(큰 일정 금색, 누르면 고침)
(function (root) {
  const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
  const CC = root.CalCore || (typeof require !== 'undefined' ? require('./cal-core.js') : null);
  const { esc } = F;
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

  // 예상, 좋음, 주의 세 줄(있는 것만). 투자의견 '다가오는 주의할 일정'과 같은 모양(스타일 .pl-*)
  const plan = x => (x.exp || x.good || x.bad ? `<div class="pl-box">` + [['exp', '예상'], ['good', '좋음'], ['bad', '주의']]
    .filter(([k]) => x[k]).map(([k, l]) => `<div class="pl-row"><i class="pl-${k}">${l}</i><span>${esc(x[k])}</span></div>`).join('') + `</div>` : '');
  function top(M) {
    const src = M.asof ? `${md(M.asof)} ${M.by || '주간의견이 쓴 판단'}` + (M.stale ? `. ${M.age}일 지난 글이라 새 주간의견을 기다리는 중` : '') : '';
    const hero = `<div class="cl6-hero"><div class="k1">앞으로의 고비</div>` +
      `<div class="h">${M.head ? esc(M.head) : '<span class="t3">일요일 주간 인사이트가 세 칸을 쓰면 여기에 판정이 나온다</span>'}</div>` +
      (src ? `<div class="src">${esc(src)}</div>` : '') + `</div>`;
    if (!M.cells.length) return hero;
    return hero + `<div class="cl6-three">` + M.cells.map(c => `<div class="cl6-col">` +
      `<div class="when"><b>${esc(c.when)}</b>${esc(c.month)}</div><div class="one">${esc(c.one)}</div>` +
      c.items.map(x => `<div class="cl6-ev${x.past ? ' past' : ''}"><span class="d">${esc(x.d)}</span>` +
        `<span class="n">${esc(x.t)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span><span class="w">${esc(x.w || '')}</span>${plan(x)}</div>`).join('') +
      (c.prep ? `<div class="prep"><div><b>준비</b>${esc(c.prep)}</div></div>` : '') + `</div>`).join('') + `</div>`;
  }

  // 12개월 달력: months = [{ y, m(0~11), events: [{ id, d, end, t, a }] }], label = 날짜 글(index.html calDateLabel)
  function months(list, today, label) {
    return `<div class="cl6-grid">` + list.map((x, i) => `<div class="cl6-mon${i === 0 ? ' now' : ''}"><h3>${x.m + 1}월<small>${i === 0 ? '이번 달' : x.y}</small></h3>` +
      (x.events.length ? x.events.map(e => {
        const last = e.end || e.d;
        return `<div class="cl6-ce${CC.BIG.test(e.t) ? ' big' : ''}${last < today ? ' past' : ''}${e.d <= today && today <= last ? ' today' : ''}"` +
          `${e.id != null ? ` data-cal="${esc(e.id)}"` : ''}><span class="d">${esc(label(e))}</span><span>${esc(e.t)}</span></div>`;
      }).join('') : '<div class="t3" style="font-size:12px">일정 없음</div>') + `</div>`).join('') + `</div>`;
  }

  const api = { top, months };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CalView = api;
})(this);
