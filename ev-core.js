// 내 종목 일정 계산(12/25, 시안 docs/구성안/2026-12-25_종목일정_시안.html). 그리기는 ev-view.js
// 재료: calendar_events 중 stk가 있는 행(보호예수 해제, 전환, 대주주 매도, 증자, 관심종목 실적). 매크로와 시장 일정(stk 없음)은 6번 탭에만.
// 관심종목에 있는 종목만 보인다. ★를 풀면 그 종목 일정도 빠지고, 행은 남아 다시 넣으면 돌아온다.
(function (root) {
  const SOON = 14, MID = 100, STRIP = 3, BIG = 10;  // 가까운 일정(일), 그다음 묶음 끝(일), 투자의견 띠 최대 줄, 금색 비중(%)
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

  // DB 행 → 화면 한 줄 재료. stk.n이 있으면 그 이름(관심 목록에 티커로 적힌 종목). names = Map('KR:356680' → 이름)
  function item(r, names, today) {
    const s = r.stk || {}, key = `${s.mk}:${s.c}`, und = !!s.dtxt;
    const live = !und && !!r.end_date && r.event_date <= today && r.end_date >= today;
    return { id: r.id, key, n: names.has(key) ? s.n || names.get(key) : null, t: r.title, d: r.event_date, end: r.end_date || null, approx: !!r.approx, k: s.k, so: s.so || '',
      pct: typeof s.pct === 'number' ? s.pct : null, of: s.of || '', sz: s.sz || '', ok: s.ok === true, src: s.src || '', url: /^https?:\/\//.test(s.url || '') ? s.url : '',
      more: Array.isArray(s.more) ? s.more : [], dtxt: s.dtxt || '', live, left: und ? null : days(today, r.event_date) };
  }
  // 같은 종목 일정이 2주 안에 둘 이상이면 띠에서는 한 줄. 비중은 분모가 같고 기간이 겹칠 때만 더한다
  function merge(L) {
    if (L.length === 1) return L[0];
    const m = [...L].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1))[0], rest = L.filter(x => x !== m);
    const add = rest.filter(x => x.pct != null && m.pct != null && x.of === m.of && x.d <= (m.end || m.d) && (x.end || x.d) >= m.d);
    const sum = add.reduce((a, x) => a + x.pct, m.pct ?? 0), first = L.reduce((a, x) => (x.d < a.d ? x : a));
    return { ...m, d: first.d, live: L.some(x => x.live), left: Math.min(...L.map(x => x.left)), end: L.map(x => x.end || '').sort().pop() || null, approx: first.approx,
      so: `이 밖에 ${rest.map(x => `${x.live ? `~${md(x.end)}` : md(x.d) + (x.end ? '부터' : '')} ${x.t}`).join('. ')}`,
      pct: m.pct == null ? null : +sum.toFixed(1), of: add.length ? `합계, ${m.of}` : m.of, more: [...m.more, ...rest.flatMap(x => [`${md(x.d)}${x.end ? `~${md(x.end)}` : ''} ${x.t}. ${x.so}`, ...x.more])] };
  }
  // rows가 null이면 못 불러온 것(없음과 구분)
  function build({ rows, follow, today }) {
    if (!rows) return { err: true, list: [], groups: [], strip: [], soon: 0 };
    const names = new Map((follow?.stocks || []).map(s => [`${s.mk}:${s.c}`, s.n]));
    const list = rows.filter(r => r.stk).map(r => item(r, names, today)).filter(x => x.n && (x.dtxt || (x.end || x.d) >= today))
      .sort((a, b) => !!a.dtxt - !!b.dtxt || b.live - a.live || a.d.localeCompare(b.d));
    const soon = list.filter(x => x.left != null && x.left <= SOON), by = new Map();
    soon.forEach(x => by.set(x.key, [...(by.get(x.key) || []), x]));
    const strip = [...by.values()].map(merge).sort((a, b) => b.live - a.live || a.d.localeCompare(b.d));
    const groups = [['지금부터 2주', soon], ['그다음 석 달', list.filter(x => x.left > SOON && x.left <= MID)], ['더 뒤와 날짜 미정', list.filter(x => x.left == null || x.left > MID)]]
      .map(([t, items]) => ({ t, items })).filter(g => g.items.length);
    return { err: false, list, groups, strip: strip.slice(0, STRIP), soon: soon.length, near: soon.length > 0 };
  }
  // 매일 투자의견이 읽는 스냅샷
  function snapshot(M) {
    if (M.err) return { error: '종목 일정을 못 불러옴' };
    return { note: '내 관심종목만의 일정(매물, 실적). 시장 일정 calendar와 따로다. approx는 예상 날짜, confirmed가 false면 출처 확인 전, pct의 분모는 of. 물량이 풀린다고 곧 하락은 아니다',
      items: M.list.map(x => ({ name: x.n, code: x.key, d: x.dtxt ? null : x.d, end: x.end || undefined, when: x.dtxt || undefined, ongoing: x.live || undefined, approx: x.approx || undefined, kind: x.k,
        t: x.t, so: x.so || undefined, pct: x.pct ?? undefined, of: x.of || undefined, size: x.sz || undefined, confirmed: x.ok, src: x.src || undefined })) };
  }
  const api = { build, snapshot, SOON, BIG, md };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EvCore = api;
})(this);
