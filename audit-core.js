// ★ 채점(12/26 사용자: 채점은 오늘 돌 것이 다 돌았나, 오류는 없나, 지난 의견이 맞았나이고, 고칠 점은 오류와 모순을 고치라는 의견과 개선점, 투자의견은 그것을 반영한 결과다).
//  돌았나는 check-core.js, 가격 성적은 review-core.js가 계산한다. 여기서는 의견 글을 자료와 맞대어 틀린 곳과 앞뒤가 안 맞는 곳을 찾고, 셋을 고칠 점 하나로 잇는다.
//  투자의견 예약은 저장하기 전에 초안을 같은 규칙(window.DASH_AUDIT)에 넣어, 걸린 것이 없어질 때까지 고친다. 그래서 "고쳤다"는 말이 아니라 다시 채점한 결과로 고침을 정한다.
//  찾은 것 { id, kind: 오류|모순|판단, who: 의견|화면, no 무엇이 잘못됐나, t 어떻게 고치나 }
(function (root) {
  const R = root.ReviewCore || require('./review-core.js');
  const arr = x => (Array.isArray(x) ? x : []), norm = s => String(s || '').replace(/\s/g, '');
  const num = s => +String(s).replace(/,/g, ''), f0 = x => Math.round(x).toLocaleString('en-US');
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`, iso = s => (s && s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s);
  const BY_CODE = ['wrong-num', 'cond-late', 'price-gap', 'line-moved', 'alert-missed', 'chase'];
  const FAR = 8, BIG = 2.5;   // 20일선에서 8% 넘게 떨어져 있으면 눌림을 기다릴 거리가 아니다. 코스피가 하루 2.5% 넘게 움직이면 큰 날이다
  const before = (S, d) => arr(S).filter(x => x[0] < d && x[1] != null);
  const avg = (S, n) => (S.length >= n ? S.slice(-n).reduce((a, x) => a + x[1], 0) / n : null);
  // 그날 아침에 알 수 있던 마지막 종가가 20일선에서 몇 % 위인가
  function gap20(day, mk, c, d) {
    const T = day?.[mk === 'US' ? 'us' : 'kr'], v = T?.c?.[c]; if (!v) return null;
    const S = before(T.d.map((x, i) => [iso(x), v[i]]), d), m = avg(S, 20);
    return m ? { px: S.at(-1)[1], ma: m, pct: (S.at(-1)[1] / m - 1) * 100 } : null;
  }

  // 1) 살 수 없는 말: 눌림에서 산다면서 가격이 없고, 고른 종목이 모두 20일선에서 멀다
  const dip = p => p?.tone === 'up' && /눌림/.test(p.cond || '') && !/\d[\d,.]*\s*(원|달러)/.test(p.cond || '');
  const farPicks = (r, src) => arr(r.body?.picks).filter(dip).map(p => {
    const G = arr(p.items).filter(x => x?.c).map(x => ({ ...x, g: gap20(src.day, x.mk, x.c, r.for_date) })).filter(x => x.g);
    return G.length && G.every(x => x.g.pct > FAR) ? { name: p.name, x: G[0] } : null;
  }).filter(Boolean);
  function price(D, src) {
    const r = D.at(-1), F = farPicks(r, src)[0], none = arr(r.body?.top?.todo).some(t => /가격 미정/.test(t));
    if (!F && !none) return null;
    let n = 1; if (F) while (D.at(-1 - n) && farPicks(D.at(-1 - n), src).some(p => p.name === F.name)) n++;
    return { id: 'price-gap', kind: '모순', who: '의견', n, no: F ? `20일선까지 내려오면 산다는데 ${F.x.n}는 그보다 ${Math.round(F.x.g.pct)}% 위다${n > 1 ? `. ${n}일째 같은 말이다` : ''}` : '사라면서 살 가격이 없다',
      t: '살 가격을 숫자로 적고, 멀면 지금은 사지 않는다고 쓴다' };
  }

  // 2) 틀린 숫자: 조건에 적은 코스피 종가와 20일선, 60일선을 일봉으로 다시 계산해 견준다
  function numbers(D, src) {
    const r = D.at(-1), S = before(src.ix?.kospi, r.for_date), txt = arr(r.body?.conds).flatMap(c => arr(c?.items)).filter(i => /코스피/.test(i?.t || '')).map(i => i.now || '').join(' / ');
    for (const [k, re, v] of [['20일선', /20일선 ([\d,]{4,})/, avg(S, 20)], ['60일선', /60일선 ([\d,]{4,})/, avg(S, 60)], ['종가', /(?:^|\/ )([\d,]{5,}),/, S.at(-1)?.[1]]]) {
      const m = txt.match(re); if (m && v && Math.abs(num(m[1]) / v - 1) > 0.003) return { id: 'wrong-num', kind: '오류', who: '의견', no: `코스피 ${k}을 ${m[1]}이라 적었는데 자료는 ${f0(v)}이다`, t: '자료의 숫자로 고친다' };
    }
    return null;
  }

  // 3) 합격선 이동: 같은 일정의 좋음이나 나쁨 기준 숫자를 지난 이레 안에 까닭 없이 바꿨다. 가장 새 이동 하나만
  const line = s => String(s || '').split(/[:：]/)[0], key = s => `${s.d}|${norm(s.t).replace(/^(美|미국|韓|한국)/, '').replace(/\(.*?\)/g, '')}`;
  const unit = s => (line(s).match(/([+\-−]?[\d.,]+)\s*(억 달러|조|만|%)/) || []).slice(1);
  function moved(D) {
    const from = R.addDays(D.at(-1).for_date, -7), now = new Map(arr(D.at(-1).body?.sched).map(s => [key(s), s]));
    for (let i = D.length - 1; i > 0 && D[i - 1].for_date >= from; i--) for (const s of arr(D[i - 1].body?.sched)) {
      const x = now.get(key(s)); if (!x || /기준을|합격선/.test(x.w || '')) continue;
      const [a, u] = unit(s.good), [b, w] = unit(x.good);
      if (a && b && u === w && num(a) !== num(b)) return { id: 'line-moved', kind: '모순', who: '의견', no: `${x.t.replace(/\(.*?\)/g, '').trim()}의 "좋음" 기준을 ${a}${u}에서 ${b}${w}로 말없이 바꿨다`, t: '한 번 적은 기준은 그대로 두고, 바꾸면 까닭을 적는다' };
    }
    return null;
  }

  // 4) 조건을 안 지킴: 조건이 다 켜졌는데 판정이 그대로다
  function condLate(D, src, today) {
    const L = R.conds(D, src, today).late.find(l => l.last === D.at(-1).for_date);
    return L ? { id: 'cond-late', kind: '모순', who: '의견', no: `"${L.to}" 조건이 모두 켜졌는데 판정을 그대로 뒀다`, t: '조건대로 바꾸거나, 안 바꾸는 까닭을 숫자로 적는다' } : null;
  }

  // 5) 빠뜨린 경보: 켜진 전환점 경보가 글에 없다
  const WORD = { us10y: /10년물/, yen: /엔/, hy: /하이일드/, mich: /기대인플레|미시간/ };
  function alarms(D, src) {
    const txt = JSON.stringify(D.at(-1).body || {}), L = arr(src.alerts).filter(a => !(WORD[a.k] ? WORD[a.k].test(txt) : txt.includes(String(a.name).split(' ').pop())));
    return L.length ? { id: 'alert-missed', kind: '오류', who: '의견', no: `켜진 경보 ${L.map(a => a.name).join(', ')}을 다루지 않았다`, t: '켜진 경보는 빠짐없이 적는다' } : null;
  }

  // 6) 화면끼리 어긋남과 빈칸: 투자의견이 아니라 대시보드를 고쳐야 하는 것
  function screens(src) {
    const out = [], w = src.flow?.week;
    if (/돌아오기 시작|들어오는 중/.test(src.flow?.head || '') && w < 0) out.push({ id: 'flow-word', kind: '모순', who: '화면', no: `3번 탭은 외국인 돈이 돌아온다는데, 외국인은 이번 주 ${Math.abs(w).toFixed(1)}조를 팔았다`, t: '외국인이 팔고 있으면 돌아온다는 말을 쓰지 않는다' });
    const no = Object.entries({ CPI: 'CPI', PCE: 'PCE', JOBS: '고용' }).filter(([k]) => src.rel?.[k] && !src.rel[k].next).map(x => x[1]);
    if (no.length) out.push({ id: 'rel-blank', kind: '오류', who: '화면', no: `1번 탭의 다음 발표일이 비어 있다(${no.join(', ')})`, t: '캘린더의 날짜로 채운다' });
    return out;
  }

  // 지난 의견이 맞았나: 끝난 판정 가운데 가장 새것과, 틀렸으면 까닭. 까닭은 바꾼 날 앞의 하루 움직임에서 찾는다
  function past(D, src, S) {
    const L = arr(S?.stances), p = L.filter(x => x.to).at(-1); if (!p) return null;
    const jump = d => { const k = before(src.ix?.kospi, d); return k.length > 1 ? (k.at(-1)[1] / k.at(-2)[1] - 1) * 100 : 0; };
    const rank = { up: 1, mid: 0, dn: -1 }, chase = L.map((x, i) => ({ ...x, by: jump(x.from), way: i ? rank[x.tone] - rank[L[i - 1].tone] : 0 })).filter(x => x.way && Math.sign(x.by) === Math.sign(x.way) && Math.abs(x.by) >= BIG);
    const early = arr(S.conds?.flips).filter(f => f.all && f.done < f.all).at(-1);
    const me = chase.find(x => x.from === p.from), miss = p.v === '빗나감' || p.v === '늦음', mv = `코스피가 ${Math.abs(p.ks).toFixed(1)}% ${p.ks < 0 ? '내렸다' : '올랐다'}`;
    return { v: p.v, stance: p.stance, from: p.from, to: p.to, text: `${md(p.from)}~${md(p.to)} "${p.stance}"${me ? `. ${Math.abs(me.by).toFixed(1)}% ${me.by < 0 ? '떨어진' : '오른'} 다음 날 바꿨는데, 그 뒤 ${mv}` : `, 그동안 ${mv}`}`,
      fix: chase.length > 1 || (me && miss) ? { id: 'chase', kind: '판단', who: '의견', no: `${chase.length > 1 ? `최근 판정을 바꾼 ${chase.length}번 모두` : ''} 크게 움직인 다음 날 따라 바꿨다${early ? `. ${md(early.d)}에는 조건 ${early.all}개 가운데 ${early.done}개만 켜져 있었다` : ''}`.trim(), t: '하루 움직임이 아니라 적어 둔 조건이 켜졌을 때만 바꾼다' } : null };
  }

  // src: { ix, day, fish, alerts: 켜진 경보, flow: { head: 3번 탭 결론, week: 외국인 이번 주 }, rel: 발표일 표 }
  function find(D, src, today) { return D.length ? [numbers(D, src), condLate(D, src, today), price(D, src), moved(D), alarms(D, src)].filter(Boolean) : []; }

  // 셋을 잇는다. ops 매일 의견, row 토요일 반박, S ReviewCore.build
  // late: 오늘 의견이 나왔어야 할 시각(09:10)이 지났나
  function build({ ops, row, src, S, today, late }) {
    const D = R.dailies(ops).filter(r => r.for_date <= today); if (!D.length) return null;
    const op = D.at(-1), P = past(D, src, S), now = find(D, src, today), was = D.length > 1 ? find(D.slice(0, -1), src, D.at(-2).for_date) : [];
    // 토요일 반박이 남긴 고칠 점. 코드가 스스로 확인하는 것은 코드 판정만 쓴다. 의견이 반박보다 뒤에 쓰였을 때만 답을 본다
    const due = f => op.for_date > (f.from || '') && (f.from < row.for_date || !(Date.parse(op.written_at) < Date.parse(row.written_at)));
    const live = R.liveFixes(row).filter(f => !BY_CODE.includes(f.id)).map(f => { const a = due(f) ? arr(op.body?.fixes).find(x => x?.id === f.id) : null; return { id: f.id, kind: '판단', who: '의견', no: f.no || f.why, t: f.t, did: a?.did || null, due: due(f) }; });
    const judged = [...(P?.fix ? [P.fix] : []), ...live];
    return { read: read(D, row, src, today, late), ask: asks(D, row, src, S), d: op.for_date, bad: [...now, ...screens(src)], past: P, judged, fixed: was.filter(w => !now.some(n => n.id === w.id)), n: now.length + screens(src).length + judged.filter(f => f.did !== '반영').length };
  }
  // 투자의견이 오늘 채점을 읽고 썼나(12/26 사용자). 의견은 채점의 물음(asks)마다 body.fixes에 답하고, 어느 의견의 채점을 읽었는지 body.audited에 날짜를 남긴다.
  //  답이 있다는 말만 믿지 않는다. 물음은 여기서 직전 의견으로 다시 계산해 맞춰 보고, "반영"이라고 했는데 코드가 또 찾으면 그대로라고 적는다
  const SINCE = '2026-12-26';   // 이 날까지의 의견은 이 채점이 생기기 전에 썼다
  // 직전까지의 의견 D를 채점했을 때 다음 의견이 답해야 할 것. 경보는 그사이 켜지고 꺼질 수 있어 답을 묻지 않는다(저장 전 채점이 막는다)
  function asks(D, row, src, S, at) {
    if (!D.length) return [];
    const fix = past(D, src, S)?.fix, sat = R.liveFixes(row).filter(f => !BY_CODE.includes(f.id) && !(at && Date.parse(row.written_at) > Date.parse(at)));
    return [...find(D, src, D.at(-1).for_date).filter(f => f.id !== 'alert-missed'), ...(fix ? [fix] : []), ...sat].map(f => ({ id: f.id, no: f.no || f.why, t: f.t }));
  }
  function read(D, row, src, today, late) {
    const op = D.at(-1), was = D.slice(0, -1), d = was.at(-1)?.for_date;
    if (op.for_date < today) return { st: late ? 'none' : 'wait', of: op.for_date };
    if (op.for_date <= SINCE || !was.length) return { st: 'old' };
    const A = asks(was, row, src, { stances: R.stances(was, src.ix, op.for_date), conds: R.conds(was, src, op.for_date) }, op.written_at), F = arr(op.body?.fixes), again = find(D, src, today);
    const L = A.map(a => { const x = F.find(f => f?.id === a.id); return { ...a, did: x?.did || null, same: x?.did === '반영' && again.some(f => f.id === a.id) }; });
    const miss = L.filter(x => !x.did), same = L.filter(x => x.same);
    return { st: op.body?.audited !== d || (L.length && miss.length === L.length) ? 'no' : miss.length || same.length ? 'part' : 'ok', of: d, n: L.length, miss, same, did: L.filter(x => x.did === '반영' && !x.same).length };
  }
  // 저장 전 초안 { stance, body }를 오늘 의견으로 놓고 본다. 직전 채점의 물음에 답을 빠뜨렸는지도 본다
  function draft(d, ops, src, today, row, at) {
    const D = [...R.dailies(ops).filter(r => r.for_date < today), { kind: 'daily', for_date: today, written_at: at || new Date().toISOString(), stance: d.stance, body: d.body || {} }], r = read(D, row, src, today), out = find(D, src, today);
    if (r.st === 'no' || r.miss?.length) out.push({ id: 'answers', kind: '오류', who: '의견', no: `${md(r.of)} 채점에 답하지 않았다(audited ${D.at(-1).body.audited || '없음'}, 답 없는 id ${r.miss.map(x => x.id).join(', ') || '없음'})`, t: `audited에 ${r.of}을 쓰고 fixes에 id마다 답한다` });
    return out;
  }
  const api = { asks, read, build, draft, find, gap20, past, screens };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AuditCore = api;
})(typeof window !== 'undefined' ? window : this);
