// 4 종목과 섹터 계산 (2026-12-06, 시안 4판 docs/구성안/2026-12-04_종목섹터_시안.html)
// 목표: 내 관심섹터와 관심종목을 매주 따라가며 흐름을 보다가 빅사이클을 잡는다. 달라진 것만 눈에 띄게, 조용한 것은 흐리게.
// 재료
//  - follow: study_notes 'follow' {sectors: [이름], stocks: [{mk, c, n, s(섹터), memo(사용자 메모), at, story?}], reps: {섹터: [[mk, c, n]]}}. 해제한 종목은 남기지 않는다(12/18 사용자)
//  - weekly: data/weekly.json(국내 전 종목 주봉, GC.loadData 결과), extra: stock_extra {'US:MU': {dates, p, r, partial}, 'KR:005930': {tg}}
//  - weeks: sector_weekly 최근 행들(for_date 내림차순): 섹터 방향과 한 줄, 근거, 늘릴 때와 줄일 때, 다음, 종목 소식, 새 후보, 좋은 리포트
//  - reports: research_reports 최근 3주(종목과 산업, 여섯 증권사)
//  - daily: market_opinions daily 행들. body.reps = 그날 아침 고른 좋은 종목 리포트(sector_weekly picks와 같은 모양)
//  - lens: study_notes 'lens' {items: [공부 리포트]}(12/13, 첫 건 정지훈 '2035 테크 중심 미래 시나리오'). today: 강연이 본 지금 단계를 고를 날
// 판단(섹터 방향, 한 줄, 새 후보, 리포트 고르기, 종목 소식)은 토요일 투자의견이 쓴다. 여기서는 주가 신호와 정렬, 묶기만 한다.
(function (root) {
  const DIRS = {  // sector_weekly dir → 화면 말과 색 class
    '강화': ['강해짐', 'gup'], '약화': ['약해짐', 'gdn'], '바뀜': ['논리 바뀜', 'gau'], '갈림': ['갈림', 'gmid'],
    '그대로': ['그대로', 'gn'], '자료 없음': ['근거 없음', 'gn'] };
  const ORDER = ['강화', '약화', '바뀜', '갈림', '자료 없음', '그대로'];
  const QUIET = new Set(['그대로', '자료 없음']);  // 1층 판정 줄에 올리지 않는 방향
  const BIG = 15, NEAR = 5;  // 이번 주 ±15% 이상, 주가가 20주선 아래 5% 안(아래에서 붙음, 시안 4판)
  const pct = (a, b) => (a && b ? Math.round((b / a - 1) * 1000) / 10 : null);
  const md = d => { const s = String(d).replace(/\D/g, ''); return `${+s.slice(4, 6)}/${+s.slice(6, 8)}`; };
  const ymd = d => String(d || '').replace(/\D/g, '').slice(0, 8);
  // 한 주의 월요일(YYYYMMDD)
  function monday(d) {
    const s = ymd(d), t = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)));
    t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
    return t.toISOString().slice(0, 10).replace(/-/g, '');
  }
  const addDays = (d, n) => { const s = ymd(d), t = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8) + n)); return t.toISOString().slice(0, 10).replace(/-/g, ''); };

  // 종목 하나의 주봉(국내는 weekly.json, 미국은 stock_extra). 없으면 null
  function series(mk, c, weekly, extra) {
    if (mk === 'KR') { const st = weekly?.byCode?.get(c); return st ? { st: { ...st, dates: weekly.dates }, dates: weekly.dates, partial: !!weekly.partialWeek } : null; }
    const u = extra?.['US:' + c];
    if (!u?.p?.length) return null;
    // 상장한 지 26주가 안 된 종목(앤트로픽 ANT, 12/7)은 이평선 없이 주가와 등락만
    return { st: { c, n: u.name, p: u.p, r: u.r || [], dates: u.dates }, dates: u.dates, partial: !!u.partial, young: u.p.length <= 25 };
  }

  // 종목 한 줄: 주봉 상태, 이번 주 등락, 신호. at(별을 누른 날)부터의 돌파와 이탈 기록
  function stockRow(GC, x, ctx) {
    // story: 담은 이유(12/18 사용자: 채팅에서 묻고 합의한 내러티브를 붙여 두면 주간 기록이 이어지는지 본다). {d, why, on: [이어지는 신호], off: [깨지는 신호]}
    const story = x.story?.why || x.story?.ask ? { ...x.story, now: ctx.storyNow?.get(x.n) || null } : null;
    const row = { mk: x.mk, c: x.c, n: x.n, s: x.s || '', memo: x.memo || '', at: x.at || null, story, tg: ctx.extra?.['KR:' + x.c]?.tg ?? null, sec: x.mk === 'US' ? filings(ctx.extra?.['US:' + x.c]?.sec, ctx.today) : null };
    const S = series(x.mk, x.c, ctx.weekly, ctx.extra);
    if (!S) return { ...row, missing: true, sig: [], hasSig: false, news: ctx.news.get(x.n) || '' };
    if (S.young) {
      const p = S.st.p, L = p.length - 1, chg = L ? pct(p[L - 1], p[L]) : null, news = ctx.news.get(x.n) || '';
      const sig = [...(chg != null && Math.abs(chg) >= BIG ? ['큰 등락'] : []), ...(news ? ['소식'] : []), ...(row.sec?.week ? ['공시'] : [])];
      return { ...row, young: p.length, closes: p, px: p[L], chg, week: S.dates[L], partial: S.partial, ev: [], reps: [], news, sig, hasSig: sig.length > 0 };
    }
    const a = GC.analyze(S.st), L = a.last, D = S.dates;
    let from = x.at ? D.findIndex(d => d >= ymd(x.at)) : -1;
    if (from < 0) from = Math.max(0, L - 11);
    const t = GC.track(a, from), lastEv = a.events[a.events.length - 1];
    const px = S.st.p[L], chg = pct(S.st.p[L - 1], px), ma20 = a.l[L];
    const gap20 = ma20 ? pct(ma20, px) : null;
    const wk = monday(D[L]);
    const reps = x.mk === 'KR' ? ctx.reports.filter(r => r.kind === 'company' && r.code === x.c && ymd(r.d) >= wk) : [];
    const news = ctx.news.get(x.n) || '';
    const sig = [];
    if (t.thisWeek === 'up') sig.push('돌파');
    if (t.thisWeek === 'down') sig.push('이탈');
    if (chg != null && Math.abs(chg) >= BIG) sig.push('큰 등락');
    if (gap20 != null && gap20 < 0 && gap20 >= -NEAR) sig.push('20주선 바로 아래');
    if (reps.length) sig.push('리포트');
    if (news) sig.push('소식');
    if (row.sec?.week) sig.push('공시');
    return { ...row, a, from, px, chg, gap20, above: a.above, weeks: t.weeks, thisWeek: t.thisWeek,
      vr: lastEv && lastEv.i === L ? lastEv.vr : null, ev: t.ev.map(e => ({ d: D[e.i], up: e.up, vol: e.vol, vr: e.vr })),
      week: D[L], partial: S.partial, reps, news, sig, hasSig: sig.length > 0 };
  }
  // 미국 공시(stock_extra US 행의 sec, 고르기는 supabase/functions/stock-extra/sec.js). 최근 30일 안 가장 새 날의 것만 한 줄로
  const SEC8 = { '1.01': '중요 계약', '1.02': '중요 계약 끝남', '2.01': '인수나 매각 완료', '2.03': '새 빚', '3.02': '주식 발행', '4.02': '재무제표 정정' };
  const SECF = { '424B5': '증권 발행 서류', '424B7': '기존 주주가 주식을 팔 수 있게 하는 서류', 'S-3': '증권 발행 사전등록, 아직 발행한 것은 아님', 'S-3ASR': '증권 발행 사전등록, 아직 발행한 것은 아님' };
  function filings(sec, today) {
    if (!sec) return null;
    if (sec.no) return { no: true };
    const t = ymd(today), stale = sec.at && ymd(sec.at) < addDays(t, -4) ? ymd(sec.at) : null, L = (sec.list || []).filter(x => ymd(x.d) >= addDays(t, -90));
    const d = L.length ? L.reduce((m, x) => (x.d > m ? x.d : m), '') : null;
    if (!d || ymd(d) < addDays(t, -30)) return stale ? { stale, items: [] } : null;
    const seen = new Set(), items = [];
    for (const x of L.filter(x => x.d === d).sort((a, b) => (b.i?.length ? 1 : 0) - (a.i?.length ? 1 : 0))) {  // 무슨 일인지 말하는 8-K가 앞
      const w = (x.i?.length ? x.i.map(k => SEC8[k]) : [SECF[x.f]]).filter(k => k && !seen.has(k));
      w.forEach(k => seen.add(k));
      if (w.length) items.push({ t: w.join(', '), u: x.u });
    }
    const issue = new Set(L.filter(x => x.i?.includes('3.02')).map(x => x.d)).size;
    return { d: ymd(d), items, issue: issue > 1 ? issue : 0, week: ymd(d) >= addDays(t, -6), stale };
  }
  const filingText = f => (f?.items?.length ? `${md(f.d)} ${f.items.map(x => x.t).join(', ')}${f.issue ? ` (최근 90일 주식 발행 공시 ${f.issue}번)` : ''}` : undefined);
  // 상태 칩 글: 위 3주째, 아래 2주째
  function stateText(r) {
    if (r.missing) return '주가 자료 없음';
    if (r.young) return `상장 ${r.young}주째`;
    return `${r.above ? '위' : '아래'} ${r.weeks ? r.weeks + '주째' : '(상장 뒤 20주 안 됨)'}`;
  }

  // 섹터 방향의 8주 기록: 최근 기록 주부터 거꾸로 8칸(왼쪽이 오래된 주)
  function history(name, weeks) {
    const byWeek = new Map(weeks.map(w => [ymd(w.for_date), (w.sectors || []).find(s => s.name === name)]));
    if (!weeks.length) return [];
    const last = ymd(weeks[0].for_date), out = [];
    for (let k = 7; k >= 0; k--) {
      const d = addDays(last, -7 * k), s = byWeek.get(d);
      out.push({ d, dir: s?.dir || null, one: s?.one || '' });
    }
    return out;
  }

  // 공부 리포트(study_notes 'lens', 12/13): 사용자가 공부하라고 준 산업 전망(세미나, 인뎁스). 정답도 판정 기준도 아닌 한 관점(사용자 12/13).
  // 주마다 사라지는 산업 리포트와 달리 늘 보인다. 여기서는 강연이 본 지금 단계(올해가 든 stages)를 고르고, 강연자 종목과 내 섹터에 내 목록 표시만 붙인다
  function lensOf(L, F, today) {
    const items = Array.isArray(L?.items) ? L.items : [];
    if (!items.length) return [];
    const year = +ymd(today || new Date().toISOString()).slice(0, 4);
    const mine = new Set((F.stocks || []).map(x => `${x.mk}:${x.c}`));
    const rep = new Set(Object.values(F.reps || {}).flat().map(([mk, c]) => `${mk}:${c}`));
    const mySec = new Set(F.sectors || []);
    return items.map(it => ({
      ...it,
      stageNow: (it.stages || []).find(s => s.from <= year && year <= s.to) || null,
      picks: (it.picks || []).map(p => ({ ...p, mine: mine.has(`${p.mk}:${p.c}`), rep: rep.has(`${p.mk}:${p.c}`) })),
      sectors: (it.sectors || []).map(s => ({ ...s, my: mySec.has(s.s) })),
    }));
  }

  function build(GC, o) {
    GC.join(o.weekly, o.extra);  // 시총 1000억 아래 관심종목의 주봉
    const F = o.follow || {}, weeks = (o.weeks || []).slice().sort((x, y) => (ymd(y.for_date) > ymd(x.for_date) ? 1 : -1));
    const W = weeks[0] || null;
    const news = new Map((W?.stock_news || []).filter(n => n?.name).map(n => [n.name, String(n.news || '').trim()]));
    // 주간 기록의 내러티브 판정(stock_news의 story: 이어짐, 그대로, 흔들림, 깨짐 / sw: 한 줄)
    const storyNow = new Map((W?.stock_news || []).filter(n => n?.name && n.story).map(n => [n.name, { word: String(n.story), one: String(n.sw || '').trim(), d: W.for_date }]));
    const ctx = { weekly: o.weekly, extra: o.extra || {}, reports: o.reports || [], news, storyNow, today: o.today || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) };
    const followed = new Set((F.stocks || []).map(x => `${x.mk}:${x.c}`));

    // 관심종목: 신호 있는 것(큰 등락 순)과 조용한 것
    const stocks = (F.stocks || []).map(x => stockRow(GC, x, ctx));
    const sig = stocks.filter(r => r.hasSig).sort((p, q) => Math.abs(q.chg ?? 0) - Math.abs(p.chg ?? 0));
    const quiet = stocks.filter(r => !r.hasSig);

    // 관심섹터: 이번 기록의 방향, 한 줄, 근거. 달라진 곳이 앞, 조용한 곳은 뒤
    // 매일 08:30 투자의견의 섹터 판단(body.secs)이 주간 기록보다 새로우면 방향과 한 줄은 그것으로(메뉴 칩, 섹터 줄, 투자의견 4번 카드가 같은 말). 자세한 판단과 근거는 주간 기록
    const repsOf = F.reps || {};
    const DY = (o.daily || []).filter(x => x?.body?.secs?.length && (!W || ymd(x.for_date) > ymd(W.for_date))).sort((x, y) => (ymd(y.for_date) > ymd(x.for_date) ? 1 : -1))[0] || null;
    const sectors = (F.sectors || []).map(name => {
      const cur = (W?.sectors || []).find(s => s.name === name) || null;
      const wkDir = cur?.dir && DIRS[cur.dir] ? cur.dir : null, dy = DY?.body.secs.find(s => s.name === name && DIRS[s.dir]) || null, dir = dy?.dir || wkDir;
      return { name, cur, dir, wkDir, day: dy ? { d: ymd(DY.for_date), one: String(dy.one || '').trim() } : null, one: String((dy ? dy.one : cur?.one) || '').trim(), word: dir ? DIRS[dir][0] : '기록 전', cls: dir ? DIRS[dir][1] : 'gn',
        quiet: !dir || QUIET.has(dir), mine: stocks.filter(r => r.s === name).sort((p, q) => Math.abs(q.chg ?? 0) - Math.abs(p.chg ?? 0)),
        reps: (repsOf[name] || []).map(([mk, c, n]) => stockRow(GC, { mk, c, n, s: name }, ctx)).map(r => ({ ...r, mine: followed.has(`${r.mk}:${r.c}`) })),
        hist: history(name, weeks) };
    }).sort((p, q) => (p.dir ? ORDER.indexOf(p.dir) : 9) - (q.dir ? ORDER.indexOf(q.dir) : 9));

    // 1층 판정 줄: 달라진 섹터(방향마다 이름 묶음)
    const changed = sectors.filter(s => !s.quiet);
    const groups = ORDER.filter(d => !QUIET.has(d)).map(d => ({ dir: d, word: DIRS[d][0], cls: DIRS[d][1], items: changed.filter(s => s.dir === d) })).filter(g => g.items.length);
    const cands = (W?.candidates || []).filter(c => c?.name).slice(0, 3);
    const head = !W && !DY ? '관심섹터 기록 전' : changed.length ? `이번 주 달라진 섹터 ${changed.length}곳` : '이번 주 달라진 관심섹터 없음';
    const sub = `내 종목 ${stocks.length}개 중 신호나 소식 있는 종목 ${sig.length}개` + (W ? `, 새 후보 ${cands.length}개` : '');

    // 3층 ① 주봉 골든크로스 이번 주 새 돌파(거래량 동반), 시총순. 내 섹터(관심종목, 대표 종목) 종목 표시
    const secOfCode = new Map();
    for (const [name, arr] of Object.entries(repsOf)) for (const [mk, c] of arr) if (mk === 'KR') secOfCode.set(c, name);
    for (const x of F.stocks || []) if (x.mk === 'KR' && x.s) secOfCode.set(x.c, x.s);
    const fresh = [];
    if (o.weekly?.stocks) {
      for (const st of o.weekly.stocks) {
        const a = GC.analyze(st), e = a.events[a.events.length - 1];
        if (!(e && e.up && e.vol && e.i === a.last)) continue;
        const reX = a.events.filter(x => x.up && x.i > a.last - GC.RECENT).length > 1;
        fresh.push({ mk: 'KR', c: st.c, n: st.n, m: st.m, cap: st.cap, px: st.p[a.last], chg: pct(st.p[a.last - 1], st.p[a.last]), vr: e.vr, reX,
          s: secOfCode.get(st.c) || '', mine: followed.has('KR:' + st.c), a });
      }
      fresh.sort((x, y) => y.cap - x.cap);
    }

    // 3층 ② 좋은 종목 리포트: 투자의견이 고른 것(nid로 원문 요약을 붙임). ③ 인뎁스 산업 리포트: 이번 주와 지난주
    const byNid = new Map((o.reports || []).map(r => [`${r.kind}:${r.nid}`, r]));
    // 날짜는 원문 리포트(nid)의 날짜가 기준. 원문이 없으면 기록에 적힌 것을 읽는다('2026-12-01'도 '12/1'도, 12/7 '0/0' 고침)
    const pickDay = (p, rep) => {
      if (rep?.d) return ymd(rep.d);
      const m = String(p.d || '').match(/^(\d{1,2})\/(\d{1,2})$/);
      if (!m) return ymd(p.d).length === 8 ? ymd(p.d) : null;
      const y = +String(W?.for_date || '').slice(0, 4) || new Date().getFullYear(), mm = +m[1];
      return `${mm > +String(W?.for_date || '').slice(5, 7) + 1 ? y - 1 : y}${String(mm).padStart(2, '0')}${m[2].padStart(2, '0')}`;
    };
    // 매일 아침 투자의견이 고른 것(market_opinions daily body.reps, 12/8부터)을 이번 주 것만 앞에, 주간 기록(W.picks)을 뒤에. 같은 nid는 한 번
    const dailies = (o.daily || []).filter(x => x?.for_date && Array.isArray(x.body?.reps));
    const dWeek = dailies.length ? monday(dailies.reduce((m, x) => (ymd(x.for_date) > m ? ymd(x.for_date) : m), '')) : '';
    const fromDaily = dailies.filter(x => ymd(x.for_date) >= dWeek).sort((a, b) => (ymd(b.for_date) > ymd(a.for_date) ? 1 : -1))
      .flatMap(x => x.body.reps.map(p => ({ ...p, by: ymd(x.for_date) })));
    const seen = new Set();
    const picks = [...fromDaily, ...(W?.picks || [])].filter(p => { const k = String(p.nid || `${p.broker}:${p.name}`); if (seen.has(k)) return false; seen.add(k); return true; })
      .map(p => { const rep = byNid.get('company:' + p.nid) || null; return { ...p, d: pickDay(p, rep), rep, mine: p.code ? followed.has('KR:' + p.code) : false }; });
    const skip = new Set((W?.ind_skip || []).map(String));
    const lastDay = (o.reports || []).reduce((m, r) => (ymd(r.d) > m ? ymd(r.d) : m), '');
    const wk = lastDay ? monday(lastDay) : '', pwk = wk ? addDays(wk, -7) : '';
    const ind = (o.reports || []).filter(r => r.kind === 'industry' && r.indepth !== false && !skip.has(String(r.nid)))
      .sort((x, y) => (ymd(y.d) > ymd(x.d) ? 1 : -1));
    const indThis = ind.filter(r => ymd(r.d) >= wk), indPrev = ind.filter(r => ymd(r.d) >= pwk && ymd(r.d) < wk);
    const compWeek = (o.reports || []).filter(r => r.kind === 'company' && ymd(r.d) >= wk).length;

    // 메뉴 칩: 강해진 섹터 먼저, 없으면 약해진, 없으면 바뀐 곳
    const pick = d => sectors.filter(s => s.dir === d).map(s => s.name);
    const chip = !W && !DY ? null : pick('강화').length ? [pick('강화').slice(0, 2).join(', ') + ' 강화', 'up']
      : pick('약화').length ? [pick('약화').slice(0, 2).join(', ') + ' 약화', 'dn']
      : changed.length ? [changed.slice(0, 2).map(s => s.name).join(', ') + ' ' + changed[0].dir, 'mid'] : ['그대로', 'ph'];

    return { W, weekOf: W ? ymd(W.for_date) : null, secOf: ymd((DY || W)?.for_date) || null, head, sub, groups, sectors, stocks, sig, quiet, cands, fresh, picks,
      indThis, indPrev, wk, compWeek, chip, lens: lensOf(o.lens, F, o.today), asOf: o.weekly?.dates?.at(-1) || null, partial: !!o.weekly?.partialWeek };
  }

  // 예약이 읽는 요약(DASH_SNAPSHOT.stock): 화면 1~3층에 글자와 숫자로 나온 것 전부(12/6 대조). 리포트 요약 전문은 research_reports에서 직접
  function snapshot(M) {
    const tg = r => (r.mk === 'US' || r.tg === undefined ? undefined : !r.tg ? '1년 안 리포트 없음'
      : { goal: r.tg.goal || null, broker: r.tg.broker || null, d: r.tg.d ? md(ymd(r.tg.d)) : null });
    const st = r => ({ name: r.n, mk: r.mk, code: r.c, sector: r.s || null, state: stateText(r), thisWeek: r.thisWeek || null,
      price: r.px ?? null, chgWeekPct: r.chg ?? null, gap20Pct: r.gap20 ?? null, volX: r.vr ?? null, partial: r.partial || undefined, signals: r.sig, week: r.week || null,
      news: r.news || undefined, filing: filingText(r.sec),
      story: r.story ? { since: r.story.d ? md(ymd(r.story.d)) : null, why: r.story.why, on: r.story.on || undefined, off: r.story.off || undefined, lastWeek: r.story.now ? `${r.story.now.word}${r.story.now.one ? ': ' + r.story.now.one : ''}` : undefined } : undefined,
      reports: r.reps?.length ? r.reps.map(x => `${x.broker} ${md(ymd(x.d))} ${x.title}`) : undefined, target: tg(r),
      crosses: r.ev?.length ? r.ev.map(e => `${md(e.d)} ${e.up ? '돌파' + (e.vr != null ? ` 거래량 ${e.vr.toFixed(1)}배` : '') : '이탈'}`) : undefined });
    const sec = s => {
      const c = s.cur || {};
      return { name: s.name, dir: s.wkDir, word: s.wkDir ? DIRS[s.wkDir][0] : '기록 전', one: c.one || null, daily: s.day ? { d: md(s.day.d), dir: s.dir, one: s.day.one } : undefined, view: c.view || undefined,
        ifUp: c.ifs?.up || undefined, ifDown: c.ifs?.down || undefined,
        next: Array.isArray(c.next) && c.next.length ? c.next.map(x => `${x.d || ''} ${x.what || ''}`.trim()) : undefined,
        evidence: Array.isArray(c.why) && c.why.length ? c.why.map(w => ({ item: w.item, fact: w.fact, dir: w.dir || '모름', src: w.src || '' })) : undefined,
        reps: s.reps.map(st), log8w: s.hist.filter(h => h.dir).map(h => `${md(h.d)} ${h.dir}${h.one ? ': ' + h.one : ''}`) };
    };
    return {
      head: M.head, sub: M.sub, lines: M.groups.map(g => `${g.word}: ${g.items.map(s => s.name).join(', ')}`),
      sectorWeek: M.weekOf, asOfKr: M.asOf, partialKr: M.partial,
      sectors: M.sectors.map(sec),
      stocks: M.stocks.map(st),
      candidates: M.cands.map(c => ({ kind: c.kind, name: c.name, why: c.why || undefined, judge: c.judge || undefined })),
      freshAll: M.fresh.map(f => ({ name: f.n, market: f.m === 'P' ? '코스피' : '코스닥', capEok: f.cap, price: f.px, chgWeekPct: f.chg, volX: f.vr, reCross12w: f.reX || undefined, sector: f.s || undefined, mine: f.mine || undefined })),
      reportPicks: M.picks.map(p => ({ d: p.d ? md(ymd(p.d)) : null, name: p.name, sector: p.sector || undefined, broker: p.broker, goal: p.goal_text || undefined, one: p.one || '', title: p.rep?.title || undefined, nid: p.nid || undefined })),
      reportPicksSkip: M.W?.picks_skip || undefined, companyReportsThisWeek: M.compWeek,
      industryThisWeek: M.indThis.map(r => `${md(ymd(r.d))} ${r.broker} ${r.title}`), industryLastWeek: M.indPrev.map(r => `${md(ymd(r.d))} ${r.broker} ${r.title}`),
      lens: M.lens.length ? {
        note: '공부 리포트: 사용자가 공부하라고 준 산업 전망 자료(세미나, 인뎁스). 정답이나 판정 기준이 아니라 한 사람의 관점이고 미래는 모른다(사용자 12/13). 매일 대조하거나 이 틀로 뉴스를 분류하지 않는다. 판단의 시야를 넓히는 배경지식으로만 쓰고, 이 자료를 근거로 판정을 정하거나 바꾸지 않으며, 의견에서 언급할 의무도 없다. 판단은 늘 1~6번 탭과 리포트, 채널의 지금 자료로 한다. 강연 내용은 made 날짜 자료라 숫자는 지금 자료로 확인한다. sectors, now, limits, use는 Claude가 added 날 정리한 것. picks는 강연자가 꼽은 연구 출발점이지 매수 추천이 아니다(mine은 내 관심종목, rep은 내 섹터 대표 종목)',
        items: M.lens.map(it => ({
          title: it.title, who: it.who, kind: it.kind, made: it.made, added: it.added, one: it.one,
          stageNow: it.stageNow ? `${it.stageNow.from}~${it.stageNow.to} ${it.stageNow.k}: ${it.stageNow.what}. ${it.stageNow.key}` : null,
          stagesNext: (it.stages || []).filter(s => it.stageNow && s.from > it.stageNow.to).map(s => `${s.from}~${s.to} ${s.k}: ${s.key}`),
          theses: it.theses, loop: it.loop, signals: it.signals,
          vars: (it.vars || []).map(v => `${v.k}(${v.why}): ${v.watch}`),
          baskets: (it.baskets || []).map(b => `${b.k}: ${b.what}`),
          matrix: it.matrix ? `${it.matrix.x} x ${it.matrix.y}. ` + it.matrix.cells.map(c => `${c.k}(${c.at}): ${c.what}`).join(' / ') : undefined,
          extra: it.extra,
          picks: it.picks.map(p => `${p.n}(${p.c}) ${p.g}: ${p.why}${p.mine ? ', mine' : p.rep ? ', rep' : ''}`),
          sectors: it.sectors.map(s => `${s.s} ${s.role}: ${s.why}`),
          now: it.now ? { d: it.now.d, lines: it.now.lines } : undefined, limits: it.limits, use: it.use,
        })),
      } : undefined,
      note: '4번 탭 1층(판정 줄, 관심섹터, 관심종목, 새 후보), 2층(섹터 상세: 이번 주 판단 view, 늘릴 때 ifUp, 줄일 때 ifDown, 다음 확인 next, 근거 표 evidence, 대표 종목 reps, 8주 기록 log8w), 3층(골든크로스 새 돌파 전체 freshAll, 좋은 종목 리포트 reportPicks, 인뎁스 산업 리포트 제목). 리포트 요약 전문은 research_reports(nid)에서 읽는다. 주봉 5주선과 20주선(골든크로스 화면과 같은 기준). state는 5주선이 20주선 위 또는 아래, 몇 주째. 신호: 돌파, 이탈, 큰 등락(주 ±15%), 20주선 바로 아래(주가가 20주선 아래 5% 안), 리포트(여섯 증권사 이번 주), 소식(지난 주간 기록). target은 여섯 증권사 1년 안 최근 목표가(원). 미국은 Yahoo 주봉, partial이면 그 주 진행 중. 섹터 판단과 새 후보, 리포트 고르기는 일요일 주간 인사이트(12/6 전에는 월요일 투자의견)가 쓴 것. 4층 내 메모는 판단에 쓰지 않아 넣지 않았다. stocks의 story는 사용자가 채팅에서 묻고 합의해 붙인 담은 이유(내러티브)다: why는 왜 담았나, on은 이어지는 신호, off는 깨지는 신호, lastWeek는 지난 주간 판정. 검증할 가설이지 좋게 기울일 근거가 아니다. 그 내러티브를 받치거나 깨는 소식, 리포트, 주가 반응이 있으면 그 종목 이름과 함께 쓰고, off 신호가 켜지면 issues에 적는다',
    };
  }

  const api = { DIRS, ORDER, BIG, NEAR, build, snapshot, lensOf, stockRow, filings, stateText, history, monday, md, ymd, pct };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StockCore = api;
})(this);
