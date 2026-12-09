// 5번 탭 '추적 인물' 계산 (2026-12-09, 삼프로TV 칸 대신)
// 사용자가 따르는 주식 인사가 어느 채널에 나오든 찾아, 그 사람이 한 말만 요약한 것을 사람별로 묶는다.
// 재료: study_notes 'people'(인물 목록, 구분 단서, 소속 기록), yt_videos kind 'person'(video_id 'p:<영상>:<이름>', guests = 이름,
//       org = 그 영상에서 소개된 소속, mood = 시장 전체에 대해 권한 것 다섯 낱말).
// 소속은 사람을 찾는 기준이 아니라 기록이다. 바뀌면 목록의 org_log에 남고 화면에 한동안 표시한다.
(function (root) {
  const TONES = ['낙관', '조심스러운 낙관', '중립', '신중', '경계'];
  const kday = t => new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10);
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const toneOf = m => { const s = String(m || '').trim(); return TONES.find(t => s === t || s.startsWith(t + ':')) || null; };
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

  // 목록 읽기: study_notes content(JSON 글) → { people: [...] }. 깨졌으면 빈 목록
  function parse(content) {
    try { const o = typeof content === 'string' ? JSON.parse(content) : content; return Array.isArray(o?.people) ? o : { people: [] }; }
    catch { return { people: [] }; }
  }

  // o = { people: parse 결과의 people, rows: yt_videos kind 'person', today: 'YYYY-MM-DD' }
  function build(o) {
    const today = o.today, week = addDays(today, -6);
    const list = (o.people || []).map(p => {
      const items = (o.rows || []).filter(v => v.guests === p.name && v.uploaded_at)
        .sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
      // 태도 흐름: 날마다 가장 늦은 말, 다른 태도로 바뀐 순서
      const byDay = new Map();
      for (const v of items.slice().reverse()) { const t = toneOf(v.mood); if (t) byDay.set(kday(v.uploaded_at), t); }
      const flow = [];
      for (const [d, tone] of [...byDay.entries()].sort()) if (!flow.length || flow[flow.length - 1].tone !== tone) flow.push({ d, tone });
      const last = items[0] || null;
      // 소속 바뀜: 목록의 마지막 기록이 최근 30일 안이면 표시
      const log = p.org_log || [];
      const ch = log.length > 1 ? log[log.length - 1] : null;
      const change = ch && ch.first && daysBetween(ch.first, today) <= 30 ? { from: log[log.length - 2].org, to: ch.org, d: ch.first, title: ch.title || '' } : null;
      return {
        name: p.name, org: p.org || '', field: p.field || '', pending: p.pending || null, change,
        last: last ? { d: kday(last.uploaded_at), ch: last.channel || '', title: last.title || '', url: last.url || '', one: String(last.summary || '').split(/\n+/)[0].trim(), tone: toneOf(last.mood) } : null,
        lastTone: flow.length ? flow[flow.length - 1] : null, flow,
        week: items.filter(v => kday(v.uploaded_at) >= week),
        n30: items.filter(v => kday(v.uploaded_at) >= addDays(today, -29)).length,
      };
    });
    const seen = list.filter(x => x.week.length);
    const head = !list.length ? '추적 인물 목록이 비어 있다'
      : `${list.length}명 중 최근 7일 출연 ${seen.length}명` + (seen.length ? `(${seen.map(x => `${x.name} ${x.week.length}회`).join(', ')})` : '')
        + (list.some(x => x.change) ? `. 소속 바뀜: ${list.filter(x => x.change).map(x => x.name).join(', ')}` : '')
        + (list.some(x => x.pending) ? `. 확인 필요: ${list.filter(x => x.pending).map(x => x.name).join(', ')}` : '');
    return { today, list, head };
  }

  // 투자의견 예약이 읽는 요약(DASH_SNAPSHOT.channels.people). 화면에 나온 글 전부 + 최근 7일 요약 원문
  function snapshot(P) {
    return {
      head: P.head,
      people: P.list.map(x => ({
        name: x.name, org: x.org, field: x.field,
        orgChange: x.change ? `${x.change.from} → ${x.change.to} (${md(x.change.d)} 처음 확인)` : undefined,
        pending: x.pending || undefined,
        toneFlow: x.flow.slice(-4).map(f => `${md(f.d)} ${f.tone}`),
        last: x.last ? `${md(x.last.d)} ${x.last.ch}: ${x.last.title}` : null,
        week: x.week.map(v => ({ d: md(kday(v.uploaded_at)), ch: v.channel, title: v.title, mood: v.mood || null, summary: v.summary || '' })),
      })),
      note: '추적 인물은 사용자가 따르는 주식 인사. 어느 채널에 나오든 그 사람이 한 말만 요약. 모두 출연자 주장이며 맞는지는 평가하지 않는다. 태도는 시장 전체에 대해 권한 것',
    };
  }

  const api = { parse, build, snapshot, toneOf, kday };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PeopleCore = api;
})(this);
