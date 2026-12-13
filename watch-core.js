// 점검과 트리거 (index.html 머리 줄 신호등, 투자의견 탭 "오늘 잡힌 트리거" 칸)
// 점검: Supabase health_runs(함수 health-check가 09:10, 19:20에 씀)의 마지막 한 줄 → 신호등 하나와 문제 목록.
// 트리거: Supabase triggers(클라우드 예약이 10, 12, 14시에 판단해 씀) → 오늘과 어제 것, 큰 것과 관심 것 먼저.
(function (root) {
  const HOUR = 3600e3;
  const ST = { ok: { cls: 'up', label: '점검 정상' }, warn: { cls: 'mid', label: '점검 주의' }, fail: { cls: 'dn', label: '점검 문제' } };

  // 마지막 점검이 하루(26시간) 넘게 없으면 점검 자체가 멈춘 것으로 본다
  function health(row, now = Date.now()) {
    if (!row) return { cls: 'ph', label: '점검 기록 없음', items: [], at: null, stale: true };
    const stale = now - Date.parse(row.run_at) > 26 * HOUR;
    const s = ST[row.status] || ST.warn;
    const items = (Array.isArray(row.items) ? row.items : []).filter((i) => i && i.st !== 'skip');
    return {
      cls: stale ? 'mid' : s.cls,
      label: stale ? '점검 멈춤' : s.label,
      items: stale ? [{ name: '점검', st: 'warn', why: '하루 넘게 점검 기록이 없음(Supabase 예약 확인)' }, ...items] : items,
      at: row.run_at, slot: row.slot, stale,
    };
  }

  const SIZE = { 큼: 3, 중간: 2, 작음: 1 };
  // 한국 날짜 키(YYYY-MM-DD)
  const kstKey = (iso) => new Date(Date.parse(iso) + 9 * HOUR).toISOString().slice(0, 10);
  const prevKey = (key) => new Date(Date.parse(key + 'T00:00:00Z') - 24 * HOUR).toISOString().slice(0, 10);

  // 오늘(한국)과 어제 트리거. 오늘 것 먼저, 그 안에서 크기 큰 것, 관심 것, 최근 것 순
  function triggers(rows, today) {
    const y = prevKey(today);
    return (Array.isArray(rows) ? rows : [])
      .map((r) => ({ ...r, day: kstKey(r.created_at) }))
      .filter((r) => r.day === today || r.day === y)
      .sort((a, b) => (b.day === today) - (a.day === today) || (SIZE[b.size] || 0) - (SIZE[a.size] || 0) ||
        (b.interest === true) - (a.interest === true) || Date.parse(b.created_at) - Date.parse(a.created_at))
      .map((r) => ({ ...r, isToday: r.day === today, dirCls: r.dir === '좋음' ? 'up' : r.dir === '나쁨' ? 'dn' : 'ph' }));
  }

  const api = { health, triggers, kstKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WatchCore = api;
})(this);
