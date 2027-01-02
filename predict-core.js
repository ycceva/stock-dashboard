// ★ 예측 기록과 채점 (2027-01-01 사용자: 화면보다 예측을 먼저 쌓고, 놓친 상승도 손실과 똑같이 채점한다. 같은 날 아스트라의 독립 검증으로 고침)
//  예측은 토요일에 물음, 확률, 기준값을 함께 잠근다(표 predictions, 덧붙이기만). 창이 끝까지 지나면 코드가 채점해 prediction_results에 한 번만 남긴다.
//  채점을 저장하는 까닭: 종목 종가는 몇 달치만 남아, 볼 때마다 새로 계산하면 지난 예측의 시작 값이 사라진다.
//  자료는 source가 만든다: { ix: {kospi, spx}, day: {kr, us}, cal: {kr, us}, at: {kospi, spx, fish, list}, fish }. settle을 거친 확정 종가만 쓴다. at은 수집한 때(한국 시각)다.
//  cal은 종목 표에서 읽은 장이 선 날(한 종목이라도 값이 있는 날)이다. 지수에서 하루가 통째로 빠지면 지수만 봐서는 휴장과 구별되지 않아, 둘이 맞을 때만 잠그고 매긴다.
//  빠진 값, 낡은 값, 나중에 고쳐진 값은 0이나 틀림으로 치지 않고 까닭을 낸다.
(function (root) {
  const arr = x => (Array.isArray(x) ? x : []), isNum = x => typeof x === 'number' && isFinite(x);
  const DAY = 86400e3, addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const r2 = x => Math.round(x * 100) / 100, pct = (a, b) => (b / a - 1) * 100;
  const mid = a => { const b = [...a].sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
  // 물음. days 거래일, base 과거에 그냥 일어난 비율 %(과거 연구와 최종 설계 3.2), ix 재는 지수
  const Q = {
    ks_drop10: { ix: 'kospi', days: 40, base: 16, down: -10, t: '코스피가 40거래일 안에 10% 이상 빠진다' },
    sp_drop10: { ix: 'spx', days: 40, base: 9, down: -10, t: 'S&P 500이 40거래일 안에 10% 이상 빠진다' },
    ks_up20: { ix: 'kospi', days: 20, base: 56, t: '코스피가 20거래일 뒤 지금보다 높다' },
    sp_up20: { ix: 'spx', days: 20, base: 63, t: 'S&P 500이 20거래일 뒤 지금보다 높다' },
    // 반짝 섹터: 시장이 경계여도 짧게 앞설 곳(1/1 사용자). 명단 종목 수익률의 가운데 값이 그 나라 지수보다 높은가
    sec_kr: { ix: 'kospi', days: 20, base: 50, sec: true, t: '이 섹터가 20거래일 동안 코스피보다 낫다' },
    sec_us: { ix: 'spx', days: 20, base: 50, sec: true, t: '이 섹터가 20거래일 동안 S&P 500보다 낫다' },
  };
  const NEED = ['ks_drop10', 'sp_drop10', 'ks_up20', 'sp_up20'], FAR = 15;
  const id = p => [p.for_date, p.k, p.name].filter(Boolean).join('|');

  // 확정 종가만 남긴다. 한국은 그날 15:45, 미국은 다음 날 06:15(한국 시각) 뒤에 수집한 값이어야 종가다. today 뒤의 날짜도 버린다
  const kst = t => { const m = String(t || '').match(/^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)/); return m ? `${m[1]} ${m[2]}` : ''; };
  const final = (d, at, us) => kst(at) >= (us ? `${addDays(d, 1)} 06:15` : `${d} 15:45`);
  const settle = (S, at, us, today) => arr(S).filter(x => x[0] <= today && final(x[0], at, us));
  // 잠그는 토요일 앞의 마지막 장이 끝난 뒤에 수집했나. 그랬다면 자료의 마지막 날이 실제 마지막 장이다(금요일이 휴장이면 그 앞날)
  const fresh = (at, us, sat) => final(addDays(sat, -1), at, us);
  //  판정과 저장은 소수 여섯째 자리로 맞춘 값으로 한다. DB(check_result)가 같은 값을 다시 따지므로 둘의 자가 같아야 한다
  const r6 = x => Math.round(x * 1e6) / 1e6 || 0, same = (a, b) => Math.round(a * 100) === Math.round(b * 100), EPS = 1e-9;   // same: 파일에 적힌 자리(소수 둘째)까지 같은가
  // 수집 파일 넷 → 자료. 국내 종목은 정규장 종가로 바꾼 날(krx)만, 그날 못 바꾼 종목(odd)은 뺀다
  function source({ kospi: k, spx: s, day: d, fish: f }, today) {
    const iso = x => `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6)}`, krx = new Set(arr(d.kr.krx)), odd = d.kr.odd || {};
    const tab = (T, us, ok = () => true) => Object.fromEntries(Object.entries(T.c).map(([c, v]) => [c, settle(T.d.map((x, i) => [iso(x), ok(c, x) ? v[i] : null]), d.updated, us, today)]));
    const cal = (T, us) => { const V = Object.values(T.c); return settle(T.d.filter((_, i) => V.some(v => v[i] != null)).map(x => [iso(x)]), d.updated, us, today).map(x => x[0]); };
    return { ix: { kospi: settle(k.day.map(r => [r[0], r[4]]), k.updated, false, today), spx: settle(s.day, s.updated, true, today) }, at: { kospi: k.updated, spx: s.updated, fish: d.updated, list: f.updated }, fish: f,
      day: { kr: tab(d.kr, false, (c, x) => krx.has(x) && !arr(odd[c]).includes(x)), us: tab(d.us, true) }, cal: { kr: cal(d.kr, false), us: cal(d.us, true) } };
  }

  // 잠그기: 기준값과 그날 명단의 값을 코드가 채운다. 글쓴이는 물음, 확률, 까닭만 낸다. → { rows, bad: 저장하면 안 되는 까닭 }
  function lock(list, src, today) {
    const rows = [], bad = [], seen = new Set();
    if (new Date(today + 'T00:00:00Z').getUTCDay() !== 6) bad.push('예측은 토요일에 잠근다');
    for (const p of arr(list)) {
      const q = Q[p?.k], tag = `${p?.k}${p?.name ? ' ' + p.name : ''}`;
      if (!q) { bad.push(`모르는 물음: ${p?.k}`); continue; }
      if (!Number.isInteger(p.p) || p.p < 1 || p.p > 99) { bad.push(`${tag}: 확률은 1~99의 정수`); continue; }
      if (!p.why || String(p.why).trim().length < 5) { bad.push(`${tag}: 까닭이 없다`); continue; }
      if (Math.abs(p.p - q.base) > FAR && !p.fact) { bad.push(`${tag}: 평소 ${q.base}%에서 ${FAR}%p 넘게 벗어나려면 확인한 사실(fact)이 있어야 한다`); continue; }
      const us = q.ix === 'spx', m = us ? 'us' : 'kr';
      if (!fresh(src.at?.[q.ix], us, today)) { bad.push(`${tag}: 지수를 마지막 장이 끝난 뒤에 받지 않았다(${kst(src.at?.[q.ix]) || '받은 때 없음'})`); continue; }
      const b = arr(src.ix?.[q.ix]).filter(x => x[0] < today).at(-1); if (!b || !isNum(b[1])) { bad.push(`${tag}: 기준 지수 값이 없다`); continue; }
      // 지수의 마지막 날이 어제(금요일)면 확실하다. 아니면 휴장이었는지, 그날 값이 빠진 것인지 종목 표로 확인한다
      const c = arr(src.cal?.[m]).filter(d => d < today).at(-1); if (b[0] !== addDays(today, -1) && !(fresh(src.at?.fish, us, today) && c === b[0])) { bad.push(`${tag}: 마지막 장이 언제였는지 확인되지 않는다(지수 ${b[0]}, 종목 ${c || '없음'})`); continue; }
      const row = { for_date: today, k: p.k, name: q.sec ? p.name : '', p: p.p, base: q.base, days: q.days, px: { d: b[0], v: b[1] }, items: null, why: String(p.why).trim(), fact: p.fact ? String(p.fact) : null };
      if (q.sec) {
        if (!fresh(src.at?.fish, us, today) || !fresh(src.at?.list, us, today)) { bad.push(`${tag}: 종목이나 명단을 마지막 장이 끝난 뒤에 받지 않았다`); continue; }
        // 명단은 빠짐없이 잠근다. 값이 없는 종목도 v: null로 남겨, 뒤에 결과를 바꿀 수 있었는지 따진다
        row.items = arr(src.fish?.[m]?.fish).filter(f => f.in && f.sec === p.name).map(f => { const x = arr(src.day?.[m]?.[f.c]).find(y => y[0] === b[0]); return { c: f.c, v: x && isNum(x[1]) ? x[1] : null }; });
        const ok = row.items.filter(x => x.v != null).length; if (ok < 3 || ok < row.items.length * 0.8) { bad.push(`${tag}: 명단 ${row.items.length}곳 가운데 ${ok}곳만 ${b[0]} 값이 있다`); continue; }
      }
      const i = id(row); if (seen.has(i)) { bad.push(`${tag}: 두 번 적었다`); continue; } seen.add(i); rows.push({ id: i, ...row });
    }
    for (const k of NEED) if (!rows.some(r => r.k === k)) bad.push(`${Q[k].t}: 빠졌다`);
    return { rows: bad.length ? [] : rows, bad };
  }

  // 채점 하나 → { hit 1|0, d 정해진 날, end 창이 끝난 날, v 실제 값 } 또는 { wait, hold: 기한은 됐는데 못 매기는 까닭인가 }
  //  급락도 창이 끝난 뒤에 매긴다. 닿은 날 바로 매기면 창이 언제 끝나는지 몰라, 겹치는 예측을 골라낼 수 없다
  function grade(p, src, today) {
    const q = Q[p.k]; if (!q || !isNum(p.px?.v)) return { wait: '모르는 물음이거나 기준값이 없다', hold: true };
    const S = arr(src.ix?.[q.ix]), a = S.findIndex(x => x[0] === p.px.d);
    if (a < 0) return { wait: '기준 날짜가 자료에 없다', hold: true };
    // 창이 끝났나를 지수와 종목 표로 따로 센다. 표에는 있는데 지수에 없는 날이 있으면 날을 잘못 센 것이다
    const W = S.slice(a + 1, a + 1 + q.days), full = W.length === q.days, cal = arr(src.cal?.[q.ix === 'spx' ? 'us' : 'kr']), C = cal.filter(d => d > p.px.d), stop = full ? W.at(-1)[0] : C[q.days - 1], has = new Set(S.map(x => x[0]));
    const late = [...S.map(x => x[0]), ...cal].find(d => d > p.px.d && d < p.for_date); if (late) return { wait: `기준일 ${p.px.d} 뒤 잠그기 전에 장이 선 날(${late})이 있었다`, hold: true };
    const lost = stop && C.find(d => d <= stop && !has.has(d)); if (lost) return { wait: `${lost} 지수 값이 빠졌다`, hold: true };
    if (!full) { const z = S.at(-1)[0], dead = !!today && addDays(z, 11) < today; return { wait: dead ? `지수가 ${z}에서 멈췄다` : `${W.length}/${q.days}거래일`, hold: dead }; }
    if (cal.length && cal[0] > W[0][0]) return { wait: '장이 선 날을 확인할 종목 표가 지나갔다', hold: true };
    if (!(cal.at(-1) >= stop)) return { wait: `${stop}까지 장이 선 날을 종목 표로 확인하기 전`, hold: true };
    if (!isNum(S[a][1]) || !same(S[a][1], p.px.v)) return { wait: `기준값이 바뀌었다(잠근 값 ${p.px.v}, 지금 ${S[a][1]})`, hold: true };
    // 지수와 종목 표에서 같은 날이 함께 빠지면 창이 뒤로 밀려 답이 뒤집힌다. 휴장일 목록(src.open)으로 장이 선 날을 따로 세어 하나라도 다르면 매기지 않는다
    if (src.open) { const m = q.ix === 'spx' ? 'us' : 'kr', D = S.slice(a, a + 1 + q.days).map(x => x[0]); let d = p.px.d; for (let i = 1; i < D.length; i++) { do d = addDays(d, 1); while (!src.open(m, d)); if (D[i] !== d) return { wait: `장이 선 날이 어긋난다(있어야 할 날 ${d}, 지수 ${D[i]}). 휴장이면 휴장일 목록에 더한다`, hold: true }; } }
    const gap = W.find(x => !isNum(x[1])); if (gap) return { wait: `${gap[0]} 지수 값이 비어 있다`, hold: true };
    const end = stop, ix = pct(p.px.v, W.at(-1)[1]);
    if (q.down) { const h = W.find(x => r6(pct(p.px.v, x[1])) <= q.down), low = h || W.reduce((m, x) => (x[1] < m[1] ? x : m)); return { hit: h ? 1 : 0, d: h ? h[0] : end, end, v: r6(pct(p.px.v, low[1])) }; }
    if (!q.sec) return { hit: r6(ix) > 0 ? 1 : 0, d: end, end, v: r6(ix) };
    // 시작과 끝을 같은 표에서 읽는다. 시작 값이 잠근 값과 같을 때만 쓴다. 어느 한쪽이 없거나, 분할이나 정정으로 시작 값이 달라졌으면 모르는 종목이다(분할인지 정정인지 값만으로 가르지 않는다)
    const T = src.day?.[p.k === 'sec_us' ? 'us' : 'kr'] || {}, at = (c, d) => { const y = arr(T[c]).find(z => z[0] === d)?.[1]; return isNum(y) && y > 0 ? y : null; };
    const R = arr(p.items).map(x => { const s = isNum(x?.v) ? at(x.c, p.px.d) : null, e = s == null ? null : at(x.c, end); return e != null && same(s, x.v) ? pct(s, e) : null; }), none = R.filter(x => x == null).length;
    if (!R.length || none === R.length) return { wait: `${end} 종목 값이 없다`, hold: true };
    // 모르는 종목이 가장 나빴을 때와 가장 좋았을 때의 답이 같아야 매긴다. 사라진 종목을 빼고 재면 성적이 좋아 보인다
    const g = z => r6(mid(R.map(x => (x == null ? z : x))) - ix), lo = g(-1e6), hi = g(1e6);
    const v = r6(mid(R.filter(x => x != null)) - ix);
    return (lo > 0) === (hi > 0) && (v > 0) === (lo > 0) ? { hit: v > 0 ? 1 : 0, d: end, end, v, n: R.length - none } : { wait: `종목 ${none}곳의 값이 없거나 고쳐져 답이 갈린다`, hold: true };
  }
  // 창이 끝났고 아직 결과가 없는 것만. rows 저장할 줄, stuck 창이 끝났는데(또는 한참 지났는데) 못 매긴 것
  const over = p => addDays(p.for_date, Math.ceil((Q[p.k]?.days || p.days) * 1.6) + 7);
  function due(preds, results, src, today) {
    const has = new Set(arr(results).map(r => r.id)), rows = [], stuck = [];
    for (const p of arr(preds)) {
      if (has.has(p.id)) continue; let g; try { g = grade(p, src, today); } catch (e) { g = { wait: `기록을 읽지 못함: ${e.message}`, hold: true }; }   // 잘못된 한 줄이 나머지 채점을 막지 않는다
      if (g.wait == null) rows.push({ id: p.id, hit: g.hit, d: g.d, end_d: g.end, v: g.v }); else if (g.hold || today > over(p)) stuck.push({ id: p.id, why: g.wait });
    }
    return { rows, stuck };
  }

  // 성적. 확률 오차(brier)는 (확률 − 결과)²의 평균으로 작을수록 좋고, base는 늘 평소 비율만 말했을 때의 값이다.
  //  대표(rep): 같은 대상은 앞 대표의 창이 실제로 끝난 날 이후를 기준으로 시작한 것만 센다. 대표가 30개가 안 되면 판단하지 않는다
  //  restored(나중에 관리자가 되돌려 넣은 예측이나 결과)는 그날 쓴 것인지 DB가 보증하지 못하므로 성적에서 빼고 수만 적는다
  function score(preds, results) {
    const H = new Map(arr(results).map(r => [r.id, r])), last = new Map(), all = [], L = arr(preds).filter(p => !p.restored && !H.get(p.id)?.restored && Q[p.k]);
    for (const p of [...L].sort((a, b) => a.for_date.localeCompare(b.for_date))) {
      const g = `${p.k}|${p.name || ''}`, r = H.get(p.id), rep = !last.has(g) || p.px.d >= last.get(g); if (rep) last.set(g, r?.end_d || over(p));
      all.push({ ...p, rep, hit: r?.hit ?? null, v: r == null ? null : +r.v, d: r?.d ?? null });
    }
    const sum = L => { const D = L.filter(x => x.hit != null), m = f => (D.length ? D.reduce((s, x) => s + f(x), 0) / D.length : null), b = m(x => (x.p / 100 - x.hit) ** 2), z = m(x => (x.base / 100 - x.hit) ** 2), r = x => (x == null ? null : Math.round(x * 1e4) / 1e4);
      return { n: L.length, done: D.length, hits: D.filter(x => x.hit).length, brier: r(b), base: r(z), gain: b == null ? null : z - b }; };
    const rep = sum(all.filter(x => x.rep));
    return { all: sum(all), rep, rows: all, restored: arr(preds).length - L.length, res: rep.done < 30 ? '아직 이름' : Math.abs(rep.gain) < EPS ? '평소 비율과 같음' : rep.gain > 0 ? '평소 비율보다 나음' : '평소 비율보다 못함' };
  }

  // ── 조심한 값: 놓친 상승과 피한 하락을 같은 자로 잰다 ──
  //  경계·비중 축소처럼 새로 사지 않은 구간마다, 그냥 지수를 들고 있었다면 얼마였나. 오르면 놓친 상승, 내리면 피한 하락이고 둘의 합이 조심의 성적이다
  //  값은 의견이 나온 뒤 첫 종가부터, 판정이 바뀐 뒤 첫 종가까지다
  const CARE = new Set(['경계', '비중 축소', '비중축소']);
  function care(ops, S, name = '코스피') {
    const D = [...new Map(arr(ops).filter(o => o?.for_date && o.stance).sort((a, b) => a.for_date.localeCompare(b.for_date) || String(a.written_at || '').localeCompare(String(b.written_at || ''))).map(o => [o.for_date, o])).values()], runs = [];
    for (const o of D) { const on = CARE.has(o.stance.trim()), L = runs.at(-1); if (on && L && !L.end) L.last = o.for_date; else if (on) runs.push({ from: o.for_date, last: o.for_date, end: null }); else if (L && !L.end) L.end = o.for_date; }
    const P = arr(S).filter(x => isNum(x[1])), at = d => P.findIndex(x => x[0] >= d);
    // 판정이 바뀌었지만 그 뒤 종가가 아직 없으면 지금까지의 값을 잠정(open)으로 둔다
    const rows = runs.map(r => { const a = at(r.from), z = r.end ? at(r.end) : -1, e = z < 0 ? P.length - 1 : z; if (a < 0 || e <= a) return { ...r, ret: null }; const v = pct(P[a][1], P[e][1]); return { ...r, open: z < 0, ret: r2(v), missed: Math.max(v, 0), saved: Math.max(-v, 0) }; }).filter(r => r.ret != null);
    const t = k => rows.reduce((s, r) => s + r[k], 0), missed = t('missed'), saved = t('saved');
    return { name, rows, missed: r2(missed), saved: r2(saved), net: r2(saved - missed), res: rows.filter(r => !r.open).length < 5 ? '아직 이름' : saved > missed ? '조심해서 나았음' : '조심해서 손해' };
  }

  // ── 내 답: 동의·비동의·모름(1/1 사용자). 결과를 바꾸지 않고, 나중에 시스템의 말과 누가 맞았나만 본다 ──
  const VOTES = { yes: '동의', no: '비동의', dk: '모름' };
  //  votes [{for_date, v}] 하루의 마지막 답만. hits [{for_date, hit}] 그날 결론의 채점 결과
  function votes(list, hits) {
    const M = new Map(); for (const x of [...arr(list)].sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')))) if (VOTES[x?.v]) M.set(x.for_date, x.v);
    const H = new Map(arr(hits).map(x => [x.for_date, x.hit])), n = { yes: 0, no: 0, dk: 0 }, win = { yes: [0, 0], no: [0, 0] };
    for (const [d, v] of M) { n[v]++; const h = H.get(d); if (v !== 'dk' && h != null) { win[v][1]++; if (v === 'yes' ? h : !h) win[v][0]++; } }
    return { n, win, days: M.size, today: d => M.get(d) || null };
  }
  const api = { Q, NEED, VOTES, id, source, settle, fresh, lock, grade, due, score, care, votes, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PredictCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
