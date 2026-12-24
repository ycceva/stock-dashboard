// 점검 (index.html 머리 줄 신호등)
// 점검: Supabase health_runs(함수 health-check가 09:10, 19:20에 씀)의 마지막 한 줄 → 신호등 하나와 문제 목록.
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

  const api = { health };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WatchCore = api;
})(this);
