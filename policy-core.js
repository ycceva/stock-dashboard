// 1 물가금리정책 탭 '정부정책' 칸 계산 (그리기 price-view.js policy, 테스트 tests/policy-core.test.mjs)
// 재료는 Supabase gov_policy(정책마다 한 줄). 매일 08:10 채널 정리 예약이 data/policy_raw.json과 채널 이야기에서 골라 고친다.
// 화면은 단계가 '끝'이 아닌 정책만. 판정은 정책 수를 세는 자동 문장(받치는 쪽과 누르는 쪽 이름을 그대로 보여 준다).
(function (root) {
  const STAGES = ['검토', '발표', '국회', '시행'];
  const DIR = { up: { word: '받침', tone: 'up' }, down: { word: '부담', tone: 'dn' }, mixed: { word: '엇갈림', tone: 'mid' } };
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);  // b − a, 날짜 'YYYY-MM-DD'
  const NEW_DAYS = 3;  // 이 날수 안에 바뀐 정책은 '새'
  const SHOW_DAYS = 7; // 화면 표는 이 날수 안에 바뀌었거나 다음 확인 날이 이 날수 안인 정책만(12/16 사용자: 발표 뒤 일주일 지나면 안 보여도 됨). 판정과 투자의견 스냅샷은 진행 중 전부

  function build(rows, today) {
    const all = (rows || []).map(r => ({
      ...r,
      step: STAGES.indexOf(r.stage),                       // 0~3, 끝이면 −1
      fresh: r.changed != null && days(r.changed, today) <= NEW_DAYS,
      dday: r.next_date ? days(today, r.next_date) : null,  // 다음 확인 날까지 남은 날(지났으면 음수)
      dirWord: (DIR[r.dir] || DIR.mixed).word,
      tone: (DIR[r.dir] || DIR.mixed).tone,
    }));
    const live = all.filter(r => r.stage !== '끝');
    // 순서: 새로 바뀐 것 → 다음 확인 날이 가까운 것(지난 것 포함) → 날짜 없는 것은 최근에 바뀐 순
    live.sort((a, b) => (b.fresh - a.fresh) ||
      ((a.dday == null) - (b.dday == null)) || ((a.dday ?? 0) - (b.dday ?? 0)) ||
      (a.changed < b.changed ? 1 : a.changed > b.changed ? -1 : 0));
    // 다음 확인 날이 7일 안에 다가오는 정책은 오래 안 바뀌었어도 남긴다(12/16 사용자)
    const shown = live.filter(r => (r.changed && days(r.changed, today) <= SHOW_DAYS) || (r.dday != null && r.dday >= 0 && r.dday <= SHOW_DAYS));
    const up = live.filter(r => r.dir === 'up'), dn = live.filter(r => r.dir === 'down'), mx = live.filter(r => r.dir === 'mixed');
    const chip = !live.length ? null : up.length > dn.length ? ['받침 우세', 'up'] : dn.length > up.length ? ['부담 우세', 'dn'] : ['엇갈림', 'mid'];
    const lastChanged = all.reduce((m, r) => (r.changed && r.changed > m ? r.changed : m), '');
    const lastUpdated = all.reduce((m, r) => (r.updated_at && r.updated_at > m ? r.updated_at : m), '');
    // 판정 한 줄: 받치는 쪽과 누르는 쪽을 나란히(어느 쪽이 더 많은지보다 무엇이 엇갈리는지가 판단 재료)
    const head = !live.length ? '진행 중인 정책이 없습니다'
      : up.length && dn.length ? `받치는 정책 ${up.length}개, 누르는 정책 ${dn.length}개가 함께 간다`
        : up.length ? `받치는 정책만 ${up.length}개 진행 중` : dn.length ? `누르는 정책만 ${dn.length}개 진행 중` : `방향이 엇갈리는 정책 ${mx.length}개`;
    // 30일 안에 확인할 날
    const soon = live.filter(r => r.dday != null && r.dday >= 0 && r.dday <= 30).sort((a, b) => a.dday - b.dday);
    return { live, shown, up, dn, mx, chip, head, soon, lastChanged, lastUpdated, count: all.length };
  }

  // 투자의견이 읽는 모양(DASH_SNAPSHOT.policy)
  function snapshot(PL) {
    if (!PL) return null;
    return {
      head: PL.head, chip: PL.chip?.[0] || null,
      live: PL.live.map(r => ({ region: r.region === 'us' ? '미국' : '한국', cat: r.cat, name: r.name, stage: r.stage, dir: r.dirWord,
        what: r.what, impact: r.impact, sectors: r.sectors || [], next: r.next || null, nextDate: r.next_date || null, dday: r.dday,
        changed: r.changed, isNew: r.fresh, src: r.src_name || null })),
      soon30d: PL.soon.map(r => ({ name: r.name, nextDate: r.next_date, next: r.next })),
      lastChanged: PL.lastChanged || null,
      note: '증시에 닿는 한국과 미국 정부 정책(DB gov_policy, 매일 08:10 채널 정리가 정책브리핑 부처 보도자료, 한국은행, 연준, 백악관, USTR, 연방관보와 채널 이야기에서 골라 고침). dir 받침은 증시를 받치는 쪽, 부담은 누르는 쪽. stage는 검토 → 발표 → 국회 → 시행(끝난 것은 빠짐). 증시가 반응하는 때는 주로 발표와 시행이니, 단계가 바뀐 정책(isNew)과 30일 안의 확인 날(soon30d)을 근거 1번에 반영하고 일정이면 sched에도 넣는다. 연준은 정책 발표(FOMC 결정, 의장과 위원 연설의 방향 전환, 잭슨홀)만 여기 있고 숫자(점도표, 시장 기대 경로)는 price에 있다',
    };
  }

  const api = { build, snapshot, STAGES, days, SHOW_DAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PolicyCore = api;
})(this);
