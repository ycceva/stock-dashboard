// 6 경제 일정 계산 (2026-12-06, 시안 docs/구성안/2026-12-05_캘린더_시안.html)
// 사용자 목적: 앞으로 어떤 경제 일정이 있고 왜 중요한지, 이달, 다음 달, 몇 달 후에 무엇을 준비할지. 복잡하게 만들지 않는다.
// 재료: 세 칸 글은 sector_weekly.cal(일요일 주간 인사이트가 씀, 12/6 전에는 월요일 주간의견), 일정은 calendar_events.
// cal = { asof, head, cells: [{ ym: '2026-12', to: '2026-12', one, items: [{ d, end, t, sub, w }], prep }] }
(function (root) {
  // 큰 일정: 세 칸에서 '왜 중요'를 설명하는 종류. 12개월 달력에서 금색
  const BIG = /FOMC(?!\(전략)|美 CPI|美 고용보고서|일본은행|금통위|엔비디아|브로드컴|마이크론|M7|삼성전자 잠정|CES|양회|잭슨홀|MSCI|네마녀|리밸런싱|정기변경|재구성|북클로징|윈도드레싱|펀드 결산/;
  const ymOf = d => d.slice(0, 7);
  const ymDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  const mon = ym => `${+ym.slice(5, 7)}월`;
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);

  // 세 칸: 기록의 달을 오늘 기준으로 다시 이름 붙인다(달이 바뀌면 지난 칸은 빠지고 다음 칸이 '이달'이 된다)
  function cells(cal, today) {
    const now = ymOf(today);
    return (cal?.cells || []).filter(c => (c.to || c.ym) >= now).map(c => {
      const k = ymDiff(now, c.ym);
      const to = c.to || c.ym;
      const items = (c.items || []).map(x => ({ ...x, past: !!x.end && x.end < today }));
      return {
        when: k <= 0 ? '이달' : k === 1 ? '다음 달' : '몇 달 후',
        month: to === c.ym ? mon(c.ym) : `${+c.ym.slice(5, 7)}~${mon(to)}`,
        one: c.one || '', prep: c.prep || '', items,
      };
    }).slice(0, 3);
  }

  // 예상, 좋음, 주의(exp, good, bad): 세 칸 기록에 없으면 오늘 의견의 sched에서 같은 날, 같은 이름 일정의 것을 빌린다(12/6)
  const PL = ['exp', 'good', 'bad'];
  const words = t => String(t || '').replace(/[美韓中日]/g, ' ').split(/[^0-9A-Za-z가-힣]+/).filter(w => w.length >= 2);
  function withPlan(items, sched) {
    const S = (sched || []).filter(s => s && s.d && PL.some(k => s[k]));
    return items.map(x => {
      if (PL.some(k => x[k]) || !x.end) return x;
      const w = words(x.t), s = S.find(s => s.d === x.end && words(s.t).some(a => w.includes(a)));
      return s ? { ...x, ...Object.fromEntries(PL.filter(k => s[k]).map(k => [k, s[k]])) } : x;
    });
  }
  function build(o) {
    const today = o.today, cal = o.cal || null;
    const ev = (o.events || []).filter(e => e && e.d);
    const big = e => BIG.test(e.t || '');
    const upcoming = ev.filter(e => (e.end || e.d) >= today).sort((a, b) => a.d.localeCompare(b.d));
    const next = upcoming.find(big) || null;
    const age = cal?.asof ? Math.round((Date.parse(today) - Date.parse(cal.asof)) / 86400e3) : null;
    return {
      today, asof: cal?.asof || null, by: o.by || '', head: cal?.head || '', cells: cells(cal, today).map(c => ({ ...c, items: withPlan(c.items, o.sched) })), next,
      stale: age != null && age > 9,  // 주간 인사이트가 한 번 빠지면 알림
      age,
    };
  }

  // 예약이 읽는 요약(DASH_SNAPSHOT.calendar에 덧붙임): 화면의 판정 한 줄, 세 칸 본문(결론, 일정과 왜, 준비), 앞으로 7달 큰 일정
  function snapshot(M, events, today) {
    const end = addDays(today, 213);
    const bigs = (events || []).filter(e => (e.end || e.d) >= today && e.d <= end && BIG.test(e.t || ''))
      .sort((a, b) => a.d.localeCompare(b.d))
      .map(e => ({ d: e.d, ...(e.end && e.end !== e.d ? { end: e.end } : {}), t: e.t, ...(e.a ? { approx: true } : {}) }));
    const cellsOut = M.cells.map(c => ({ when: c.when, month: c.month, one: c.one, prep: c.prep || undefined,
      items: c.items.map(x => ({ d: x.d, t: x.t, ...(x.sub ? { sub: x.sub } : {}), ...(x.w ? { why: x.w } : {}), ...Object.fromEntries(PL.filter(k => x[k]).map(k => [k, x[k]])), ...(x.past ? { past: true } : {}) })) }));
    return { calAsOf: M.asof, by: M.by || undefined, stale: M.stale || undefined, ageDays: M.age, head: M.head, cells: cellsOut, bigNext7m: bigs, rule: '큰 일정은 세 칸에서 왜 중요한지 설명할 종류(FOMC, CPI, 일본은행, 금통위, AI 실적, 만기, 지수 재구성, 펀드 결산 등)' };
  }

  const api = { BIG, cells, build, withPlan, snapshot, ymDiff };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CalCore = api;
})(this);
