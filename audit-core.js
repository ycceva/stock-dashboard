// ★ 투자의견 점검(12/26 사용자: 오류와 모순은 시장과 종목에 대한 수치와 현황의 오류와 모순이다. 수치는 코드가, 모순은 의견을 쓰지 않은 다른 Claude가 찾고, 투자의견 Claude가 그것을 다 보고 2차로 다시 쓴다).
//  오류 = 자료와 다른 숫자(num-core.js)와 다른 Claude가 웹에서 확인해 틀린 숫자. 모순 = 다른 Claude가 찾은 것(window.DASH_FOUND). 지난 의견 = 끝난 판정이 맞았나(review-core.js)와 토요일 반박의 고칠 점.
//  글 쓰는 규칙(살 가격, 말없이 바꾼 기준, 켜진 경보와 조건)은 저장하기 전에 고치게만 하고 화면에는 보이지 않는다.
//  "고쳤다"는 말이 아니라 다시 확인한 결과로 고침을 정한다: 숫자는 코드가 글을 다시 보고, 모순은 찾은 Claude가 다시 본다. 오늘 돌 것이 다 돌았나는 상단 점검칩(check-core.js)의 일이다.
//  찾은 것 { id, kind: 오류|모순|판단|규칙, no 무엇이 잘못됐나, t 어떻게 고치나 }
(function (root) {
  const R = root.ReviewCore || require('./review-core.js'), N = root.NumCore || require('./num-core.js'), RD = root.ReadCore || require('./read-core.js');
  const arr = x => (Array.isArray(x) ? x : []), norm = s => String(s || '').replace(/\s/g, '');
  const num = s => +String(s).replace(/,/g, '');
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`, iso = s => (s && s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s);
  const BY_CODE = ['cond-late', 'early-flip', 'no-prob', 'price-gap', 'line-moved', 'alert-missed', 'chase'];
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
    return { id: 'price-gap', kind: '규칙', n, no: F ? `20일선까지 내려오면 산다는데 ${F.x.n}는 그보다 ${Math.round(F.x.g.pct)}% 위다${n > 1 ? `. ${n}일째 같은 말이다` : ''}` : '사라면서 살 가격이 없다',
      t: '살 가격을 숫자로 적고, 멀면 지금은 사지 않는다고 쓴다' };
  }

  // 2) 합격선 이동: 같은 일정의 좋음이나 나쁨 기준 숫자를 지난 이레 안에 까닭 없이 바꿨다. 가장 새 이동 하나만
  const line = s => String(s || '').split(/[:：]/)[0], key = s => `${s.d}|${norm(s.t).replace(/^(美|미국|韓|한국)/, '').replace(/\(.*?\)/g, '')}`;
  const unit = s => (line(s).match(/([+\-−]?[\d.,]+)\s*(억 달러|조|만|%)/) || []).slice(1);
  function moved(D) {
    const from = R.addDays(D.at(-1).for_date, -7), now = new Map(arr(D.at(-1).body?.sched).map(s => [key(s), s]));
    for (let i = D.length - 1; i > 0 && D[i - 1].for_date >= from; i--) for (const s of arr(D[i - 1].body?.sched)) {
      const x = now.get(key(s)); if (!x || /기준을|합격선/.test(x.w || '')) continue;
      const [a, u] = unit(s.good), [b, w] = unit(x.good);
      if (a && b && u === w && num(a) !== num(b)) return { id: 'line-moved', kind: '규칙', no: `${x.t.replace(/\(.*?\)/g, '').trim()}의 "좋음" 기준을 ${a}${u}에서 ${b}${w}로 말없이 바꿨다`, t: '한 번 적은 기준은 그대로 두고, 바꾸면 까닭을 적는다' };
    }
    return null;
  }

  // 3) 조건을 안 지킴: 조건이 다 켜졌는데 판정이 그대로다
  function condLate(D, src, today) {
    const L = R.conds(D, src, today).late.find(l => l.last === D.at(-1).for_date);
    return L ? { id: 'cond-late', kind: '규칙', no: `"${L.to}" 조건이 모두 켜졌는데 판정을 그대로 뒀다`, t: '조건대로 바꾸거나, 안 바꾸는 까닭을 숫자로 적는다' } : null;
  }

  // 3-1) 조건이 켜지기 전에 판정을 바꿈(뒤따라 바꾸기). 밤사이 새로 켜졌거나 조건에 없던 일이 생겼으면 body.flip { why }에 확인한 사실을 적는다
  function early(D, src, today) {
    const r = D.at(-1), f = R.conds(D, src, today).flips.find(x => x.d === r.for_date); if (!f || (f.all && f.done === f.all) || String(r.body?.flip?.why || '').length >= 10) return null;
    return { id: 'early-flip', kind: '규칙', no: `${f.from}에서 ${f.to}(으)로 바꿨는데 ${f.all ? `어제 적은 조건 ${f.all}개 가운데 ${f.done}개만 켜져 있었다` : '어제 의견에 그리로 가는 조건이 없었다'}`, t: '어제 판정으로 되돌리거나, 밤사이 새로 확인된 사실과 숫자를 body.flip.why에 적는다' };
  }
  // 3-2) 확률이 없음. 급락 위험 자료(data/risk.json)를 받은 날부터 본다
  function noProb(D, src) {
    if (!src.risk) return null;
    const b = D.at(-1).body || {}, ok = p => typeof p === 'number' && p >= 0 && p <= 100, miss = [];
    for (const k of ['drop10', 'up20']) if (!arr(b.fc).some(f => f?.k === k && ok(f.p) && f.why)) miss.push(k);
    if (arr(b.picks).some(p => p?.tone === 'up' && !ok(p.p))) miss.push('picks의 p');
    return miss.length ? { id: 'no-prob', kind: '규칙', no: `확률이 빠졌다(${miss.join(', ')})`, t: '과거 비율에서 시작해 올리거나 내린 까닭과 함께 적는다' } : null;
  }

  // 4) 빠뜨린 경보: 켜진 전환점 경보가 글에 없다
  const WORD = { us10y: /10년물/, yen: /엔/, hy: /하이일드/, mich: /기대인플레|미시간/ };
  function alarms(D, src) {
    const txt = JSON.stringify(D.at(-1).body || {}), L = arr(src.alerts).filter(a => !(WORD[a.k] ? WORD[a.k].test(txt) : txt.includes(String(a.name).split(' ').pop())));
    return L.length ? { id: 'alert-missed', kind: '규칙', k: L.map(a => a.k), no: `켜진 경보 ${L.map(a => a.name).join(', ')}을 다루지 않았다`, t: '켜진 경보는 빠짐없이 적는다' } : null;
  }

  // 5) 화면끼리 어긋남과 빈칸: 투자의견이 아니라 대시보드를 고쳐야 하는 것이라 상단 점검칩이 보여 준다
  function screens(src) {
    const out = [], w = src.flow?.week;
    if (/돌아오기 시작|들어오는 중/.test(src.flow?.head || '') && w < 0) out.push({ id: 'flow-word', name: '3번 탭 문구', where: '3번 탭 수급', no: `3번 탭은 외국인 돈이 돌아온다는데, 외국인은 이번 주 ${Math.abs(w).toFixed(1)}조를 팔았다`, t: '외국인이 팔고 있으면 돌아온다는 말을 쓰지 않는다' });
    const no = Object.entries({ CPI: 'CPI', PCE: 'PCE', JOBS: '고용' }).filter(([k]) => src.rel?.[k] && !src.rel[k].next).map(x => x[1]);
    if (no.length) out.push({ id: 'rel-blank', name: '다음 발표일', where: '1번 탭 물가', no: `1번 탭의 다음 발표일이 비어 있다(${no.join(', ')})`, t: '캘린더의 날짜로 채운다' });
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
      fix: chase.length > 1 || (me && miss) ? { id: 'chase', kind: '판단', no: `${chase.length > 1 ? `최근 판정을 바꾼 ${chase.length}번 모두` : ''} 크게 움직인 다음 날 따라 바꿨다${early ? `. ${md(early.d)}에는 조건 ${early.all}개 가운데 ${early.done}개만 켜져 있었다` : ''}`.trim(), t: '하루 움직임이 아니라 적어 둔 조건이 켜졌을 때만 바꾼다' } : null };
  }

  // 글 쓰는 규칙에 걸린 것. src: { ix, day, fish, alerts: 켜진 경보, snap: window.DASH_SNAPSHOT, flow: { head: 3번 탭 결론, week: 외국인 이번 주 }, rel: 발표일 표 }
  function find(D, src, today) { return D.length ? [condLate(D, src, today), early(D, src, today), noProb(D, src), price(D, src), moved(D), alarms(D, src)].filter(Boolean) : []; }
  // 지난 의견에서 나온 고칠 점: 끝난 판정이 틀린 까닭과 토요일 반박. 코드가 스스로 확인하는 것은 코드 판정만 쓴다
  const lessons = (D, row, src, S) => [past(D, src, S)?.fix, ...R.liveFixes(row).filter(f => !BY_CODE.includes(f.id)).map(f => ({ id: f.id, kind: '판단', no: f.no || f.why, t: f.t }))].filter(Boolean);
  const slim = ({ id, kind, no, t, n }) => ({ id, kind, no, t, ...(n ? { n } : {}) });

  // 1차 글의 숫자를 자료와 맞댄다. bad 자료와 다른 것(같은 대상의 같은 숫자가 여러 칸이면 하나로), ask 자료에 없어 다른 Claude가 볼 것
  function numbers(body, snap) {
    const L = N.scan(body, snap), by = new Map(), v = x => String(+(+x).toFixed(2)).replace('-', '−');
    for (const x of L.filter(x => x.st === 'bad')) if (!by.has(`${x.name}|${x.n}`)) by.set(`${x.name}|${x.n}`, { id: `n${by.size + 1}`, kind: '오류', n: x.n, name: x.name, near: x.near, no: `${x.name} 숫자가 다르다. 글 ${x.n}, 자료 ${v(x.is)}${(x.n.match(/[^\d.,]+$/) || [''])[0]}`, t: '자료의 숫자로 고친다' });
    return { bad: [...by.values()], ask: L.filter(x => x.st === 'ask').map(x => ({ where: x.where, n: x.n, near: x.near })), count: { all: L.length, met: L.filter(x => x.st !== 'ask').length } };
  }
  // ── 헛경보(1/1 사용자) ── 12/27~1/1에 코드가 잡은 숫자 오류 20건이 모두 "해당 없음"으로 끝났고, 같은 살 가격을 닷새 내리 잡았다.
  //  한 번 "해당 없음"으로 끝난 대상과 숫자(가나보안 290,000원)는 2주 동안 오류로 올리지 않고 다른 Claude가 볼 것(ask)으로 넘긴다. 없애는 것이 아니라 묻는 쪽으로 옮긴다
  const QUIET = 14, errKey = x => (m => (m ? `${m[1]}|${norm(m[2]).replace(/,/g, '')}` : null))(String(x?.no || '').match(/^(.+?) 숫자가 다르다\. 글 (.+?), 자료 /));
  const waived = (was, today) => new Set(was.filter(r => r.for_date >= R.addDays(today, -QUIET)).flatMap(r => arr(r.body?.seen?.list).filter(x => x?.kind === '오류' && arr(r.body.fixes).find(f => f?.id === x.id)?.did === '해당 없음').map(errKey)).filter(Boolean));
  function numbersFor(body, snap, was, today) {
    const M = numbers(body, snap), W = waived(was, today), hush = M.bad.filter(x => W.has(errKey(x)));
    return { ...M, bad: M.bad.filter(x => !hush.includes(x)).map((x, i) => ({ ...x, id: `n${i + 1}` })), ask: [...M.ask, ...hush.map(x => ({ where: '전에 해당 없음', n: x.n, near: x.near }))], hush: hush.length };
  }
  // 경보가 얼마나 맞았나: 코드가 올린 숫자 오류 가운데 실제로 고친 것. from부터 센다(검사기를 고친 날부터 세어야 지난 헛경보와 섞이지 않는다)
  function alarmScore(D, from) {
    const L = D.filter(r => r.for_date >= from).flatMap(r => arr(r.body?.seen?.list).filter(x => x?.kind === '오류' && /^n\d/.test(x.id)).map(x => arr(r.body.fixes).find(f => f?.id === x.id)?.did || null));
    return { from, n: L.length, real: L.filter(x => x === '반영').length, fake: L.filter(x => x === '해당 없음').length };
  }
  // 다른 Claude가 찾은 것: 모순은 많아야 다섯, 어긋나는 두 가지(a, b)를 댄 것만. 밖에서 온 숫자가 틀렸으면 오류
  const found = f => [...arr(f?.list).filter(x => x?.no && x.t && x.a && x.b).slice(0, 5).map((x, i) => ({ id: `c${i + 1}`, kind: '모순', no: x.no, t: x.t })),
    ...arr(f?.out).filter(x => x?.v === '다름' && x.is && !x.in).map((x, i) => ({ id: `o${i + 1}`, kind: '오류', no: `${x.n}은 ${x.is}`, t: `확인한 값으로 고친다(${x.src})` }))];

  // ── 1차로 쓰고, 점검을 보고, 다시 썼나(12/26 사용자) ──
  //  예약이 1차 글을 넣고(window.DASH_AUDIT) 다른 Claude가 모순을 찾아 넣으면(window.DASH_FOUND), 볼 것 list와 도장 key를 준다. 예약은 그것을 body.seen에 그대로 넣고, 다시 쓰면서 id마다 body.fixes에 답한다.
  //  도장은 날짜와 id로 만든다. 점검을 안 돌렸거나 걸린 것을 빼고 적으면 맞지 않는다
  const SINCE = '2026-12-26';   // 이 날까지의 의견은 이 순서와 읽은 기록이 생기기 전에 썼다
  const stamp = (d, L) => { let h = 5381; for (const c of `${d}|${L.map(x => x.id).join(',')}`) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
  const seenOf = (b, d) => (Array.isArray(b?.seen?.list) && b.seen.list.every(x => x?.id) && b.seen.key === stamp(d, b.seen.list) ? b.seen : null);
  const answer = (b, id) => arr(b?.fixes).find(f => f?.id === id && f.did && f.t);
  // d: { stance, body, found: 다른 Claude가 찾은 것(못 돌았으면 null), again: 다시 본 결과, read: 1~6번 탭을 어디까지 받아 갔나(read-core.js) }
  //  seen = 보고 다시 쓸 것, ask = 자료에 없는 숫자, left = 저장하기 전에 남은 것
  function draft(d, ops, src, today, row) {
    const was = R.dailies(ops).filter(r => r.for_date < today), body = d.body || {}, rules = find([...was, { kind: 'daily', for_date: today, written_at: new Date().toISOString(), stance: d.stance, body }], src, today).map(slim);
    let seen = seenOf(body, today), M = null;
    if (!seen) {
      const S = { stances: R.stances(was, src.ix, today), conds: R.conds(was, src, today) }; M = numbersFor(body, src.snap || {}, was, today);
      const list = [...M.bad, ...found(d.found), ...(was.length ? lessons(was, row, src, S) : [])].map(slim);
      seen = { key: stamp(today, list), list, nums: M.count, ...(M.hush ? { hush: M.hush } : {}), ...(d.found ? { out: [arr(d.found.out).length, arr(d.found.out).filter(x => /^(맞음|다름)$/.test(x?.v)).length] } : { alone: true }) };
    }
    // 다시 쓴 글: 숫자는 코드가 처음부터 다시 맞대고(새로 들어간 틀린 숫자도 잡는다), 모순은 찾은 Claude의 답을 쓴다. 결과는 seen.again에 남긴다
    const back = !M, now = back ? numbersFor(body, src.snap || {}, was, today).bad : [], fresh = now.filter(x => !seen.list.some(y => errKey(y) === errKey(x))).map((x, i) => ({ ...slim(x), id: `new${i + 1}` }));
    if (back) seen = { ...seen, again: { ...d.again, ...Object.fromEntries(seen.list.filter(x => x.n).map(x => [x.id, now.some(y => errKey(y) === errKey(x)) ? 'same' : 'ok'])) } };
    // 읽은 기록은 늘 지금 것으로. 끝까지 읽고도 못 읽은 칸은 화면에 남기고, 안 읽었거나 읽다 만 것은 저장하기 전에 마저 읽게 한다
    const read = d.read || RD.valid(seen.read, today); if (read) seen = { ...seen, read };
    if (!read || read.open) rules.push({ id: 'read', kind: '규칙', no: read ? '1~6번 탭 자료를 읽다 말았다' : '1~6번 탭 자료를 읽은 기록이 없다', t: 'DASH_READ로 끝까지 읽고, 빠졌던 내용을 글에 반영한다' });
    const no = seen.list.filter(x => !answer(body, x.id)), same = seen.list.filter(x => answer(body, x.id)?.did === '반영' && seen.again?.[x.id] === 'same');
    return { seen, ...(M ? { ask: M.ask } : {}), left: [...rules, ...fresh, ...same.map(x => ({ ...x, t: `아직 그대로다. ${x.t}` })), ...(no.length || !seenOf(body, today) ? [{ id: 'answers', kind: '규칙', no: `점검을 보고 다시 썼다는 답이 없다(${no.map(x => x.id).join(', ') || 'seen'})`, t: 'seen을 그대로 넣고 fixes에 id마다 어떻게 고쳤는지 쓴다' }] : [])] };
  }

  // 화면에 보일 점검: 오류, 모순, 지난 의견은 항목마다 걸린 것과 "보고 썼나", 읽은 자료(read)는 탭마다 다 받아 갔나
  //  read.st: ok 다 읽음, part 일부 못 읽음(빈 칸 포함), no 읽은 기록 없음, null 기록이 생기기 전 의견
  //  st: ok 고침(다시 확인함), did 고쳤다고 답함(확인은 못 함), same 고쳤다는데 그대로, miss 답 없음, na 쓸 자리 없었음, no 까닭을 쓰고 안 고침, next 다음 의견이 볼 것
  function build({ ops, row, src, S, today }) {
    const D = R.dailies(ops).filter(r => r.for_date <= today); if (!D.length) return null;
    const op = D.at(-1), b = op.body, seen = seenOf(b, op.for_date), old = op.for_date <= SINCE, P = past(D, src, S);
    const st = (x, a) => (!a ? 'miss' : a.did === '반영' ? ({ same: 'same', ok: 'ok' }[seen.again?.[x.id]] || 'did') : { '해당 없음': 'na', '반영 안 함': 'no' }[a.did] || 'miss');
    const items = seen ? seen.list.map(x => { const a = answer(b, x.id); return { ...x, how: a?.t || null, st: st(x, a) }; }) : [];
    for (const f of lessons(D, row, src, S)) if (!items.some(x => x.id === f.id)) items.push({ ...slim(f), st: 'next' });
    const rows = [['오류', '오류'], ['모순', '모순'], ['지난 의견', '판단']].map(([name, kind]) => {
      const L = items.filter(x => x.kind === kind), bad = L.some(x => /^(miss|same)$/.test(x.st)), off = kind === '모순' && seen?.alone;
      return { name, items: L, off, seen: old || off ? null : !seen ? 'no' : bad ? 'part' : 'ok' };
    });
    const log = RD.valid(seen?.read, op.for_date), read = old && !log ? { st: null } : !log ? { st: 'no' } : { ...log, st: log.miss.length || log.none.length ? 'part' : 'ok' };
    return { d: op.for_date, old, rows, read, alarm: alarmScore(D, R.addDays(today, -28)), nums: seen?.nums || null, out: seen?.out ?? null, past: P, cls: old ? (items.length ? 'mid' : 'up') : !seen || read.st === 'no' ? 'dn' : read.st === 'part' || rows.some(r => r.off || r.seen === 'part') ? 'mid' : 'up' };
  }
  const api = { build, draft, find, gap20, numbers, numbersFor, alarmScore, past, screens, stamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AuditCore = api;
})(typeof window !== 'undefined' ? window : this);
