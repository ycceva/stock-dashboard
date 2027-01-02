// 새 화면의 자료 받기와 저장(지금 index.html의 같은 일을 옮긴 것). 계산은 load-core.js, 그리기는 app.js.
//  다시 열 때는 지난번에 받은 ①을 기기에서 꺼내 먼저 그린다(saved). DB의 답을 기다리는 동안 빈 화면을 보이지 않게 한다(1/2 사용자). 메모, 노트, 내 답은 담지 않고 로그아웃하면 지운다
//  세 번에 나눠 그린다: ① 내 DB의 전략 글과 파일 ② 종목, 캘린더, 채널, 노트 ③ 바깥 자료(FRED, 한국은행)와 지난 기록. 느린 것 하나가 첫 화면을 붙잡지 않게 한다(1/2)
//  원자료 하나가 실패해도 나머지는 받는다. 실패한 것은 fail에 이름을 남기고 지난 값으로 메우지 않는다.
//  메모와 노트는 화면에만 건넨다: 전략 글(StrategyCore)이나 서버 함수에 넣지 않는다
(function (root) {
  'use strict';
  const LC = () => root.LoadCore;
  const RECENT = 16;   // 첫 화면에 쓰는 글의 날수(지난 토요일까지). 나머지 넉 달은 그린 뒤에 받는다
  // v2_obs에서 받는 월별 자료(반도체 수출 가격, 섹터 실물 수출물량)
  const OBS_KEYS = ['kr.expx.semi', ...['semi', 'pcb', 'semieq', 'comm', 'power', 'batt', 'cable'].map(k => 'kr.exvol.' + k)];
  const NOTE_IDS = ['freenote', 'freenote2'];
  const kstDay = (back = 0) => new Date(Date.now() + 9 * 3600e3 - back * 86400e3).toISOString().slice(0, 10);

  const limit = (p, ms) => new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('시간 초과')), ms);
    p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); });
  });
  const one = async q => { const { data, error } = await q; if (error) throw error; return data; };
  // 한 번에 주는 줄 수에 한도가 있어 끝까지 나눠 읽는다. query()는 매번 새 질의를 만든다
  async function all(query) {
    const out = [];
    for (;;) {
      const data = await one(query().range(out.length, out.length + 999));
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }
  async function invoke(db, fn, body) {
    const { data, error } = await db.functions.invoke(fn, { body });
    if (error) {
      let msg = error.message;
      try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch (e) { /* 본문이 없으면 위 글 */ }
      throw new Error(msg);
    }
    return data;
  }
  const file = async name => {
    const r = await fetch(`../data/${name}`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${name} ${r.status}`);
    return r.json();
  };

  // 캘린더: 이번 달부터 12개월(종목 일정은 빼고)
  function calQuery(db) {
    const t = kstDay(), y = +t.slice(0, 4), m = +t.slice(5, 7) - 1;
    const from = `${t.slice(0, 7)}-01`, to = new Date(Date.UTC(y, m + 12, 0)).toISOString().slice(0, 10);
    return () => db.from('calendar_events').select('id,event_date,end_date,title,category,approx').is('stk', null)
      .gte('event_date', from).lte('event_date', to).order('event_date').order('id');
  }

  // 바깥 자료는 받은 것을 브라우저에 두고 다음에 먼저 그린다. 시장 숫자만 둔다. 30분이 지났으면 뒤에서 새로 받고, 못 받으면 지난 값으로 메우지 않는다
  //  담는 곳은 IndexedDB다(앱 안에서 열린 브라우저에는 Cache API가 없을 수 있다). 꺼내기가 막히면 0.8초만 기다리고 없는 것으로 친다
  const FRESH = 30 * 60e3, keyOf = (f, b) => `out/${f}?${JSON.stringify(b)}`;
  const shelf = (() => {
    let opened;
    const open = () => opened ||= new Promise((ok, no) => {
      const q = root.indexedDB.open('v2', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
    });
    const run = (mode, f) => limit(open().then(d => new Promise((ok, no) => {
      const t = d.transaction('kv', mode), q = f(t.objectStore('kv'));
      t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error);
    })), mode === 'readonly' ? 800 : 5000);
    return { get: k => run('readonly', s => s.get(k)), put: (k, v) => run('readwrite', s => s.put(v, k)), empty: () => run('readwrite', s => s.clear()) };
  })();
  const kept = async (f, b) => { try { return (await shelf.get(keyOf(f, b))) || null; } catch { return null; } };
  const keep = async (f, b, data) => { try { await shelf.put(keyOf(f, b), { at: Date.now(), data }); } catch { /* 담을 곳이 없으면 다음에도 새로 받는다 */ } };
  // 1/2 저녁까지 담던 곳을 비운다
  const sweep = () => { for (const n of ['v2-first', 'v2-market']) root.caches?.delete(n).catch(() => {}); };

  const OUTSIDE = today => {
    const ten = `${+today.slice(0, 4) - 11}-11-01`;
    return {
      price: ['미국 물가(FRED)', 'fred-rates', { price: true }],
      macro: ['미국 금리와 환율(FRED)', 'fred-rates', { macro: true, start: ten }],
      lead: ['미국 선행지수(FRED)', 'fred-rates', { lead: true }],
      krm: ['한국 월별 지표(ECOS)', 'kr-rates', { monthly: true }],
      krd: ['한국 국고채(ECOS)', 'kr-rates', { start: ten }],
      flow: ['원/달러(ECOS)', 'kr-flow', {}],
    };
  };
  const fomc = (k, v) => (k === 'macro' && v && root.PriceCore?.withFomc ? root.PriceCore.withFomc(v) : v);

  // 지난번에 받은 ①. 글이 있을 때만 담는다. 내 글과 답(memo, votes)은 뺀다
  const remember = async ({ memo, votes, ...raw }) => { if (raw.calls?.length) try { await shelf.put('first', raw); } catch { /* 담을 곳이 없으면 다음에도 기다린다 */ } };
  const forget = async () => { sweep(); try { await shelf.empty(); } catch { /* 담은 것이 없다 */ } };
  async function saved() {
    sweep();
    try {
      const raw = await shelf.get('first'), today = kstDay(); if (!raw) return null;
      await Promise.all(Object.entries(OUTSIDE(today)).map(async ([k, [, f, b]]) => { raw[k] = fomc(k, (await kept(f, b))?.data || null); }));
      const D = Object.assign(LC().build(raw), { today, wait: ['fresh', 'rest', 'outside'], fail: [], collect: raw.collect, notes: [], raw, at: null });
      await strategy(D, raw, today); return D;
    } catch (e) { console.warn('지난번 글 꺼내기 실패', e); return null; }
  }

  // step: 앞의 두 번을 그리는 길. 없으면 다 받은 것만 돌려준다
  //  warm: 담아 둔 글을 이미 그렸다. 아니면 글이 오는 대로 그것부터 그린다
  async function load(db, step = null, at = null, warm = false) {
    const fail = [], today = kstDay(), raw = {};
    const got = async (name, job, ms = 30000) => {
      try { return await limit(Promise.resolve().then(job), ms); } catch (e) {
        console.warn(`${name} 받기 실패`, e);
        if (!fail.includes(name)) fail.push(name);
        return null;
      }
    };
    const table = (name, query) => got(name, () => all(query));
    const j = name => got(name, () => file(name));
    const monthStart = `${today.slice(0, 7)}-01`, weekAgo = kstDay(7);
    const finals = q => q.eq('stage', 'final').order('for_date', { ascending: false }), cut = kstDay(RECENT);
    const sets = (keys, from, to) => { const q = db.from('v2_sets').select('k,d,rev,v').in('k', keys).gte('d', from); return (to ? q.lt('d', to) : q).order('d', { ascending: false }).order('k').order('rev'); };
    // 십 년 치 수급은 세 해씩 한꺼번에 받는다(한 번에 천 줄까지라 차례로 받으면 세 번 기다린다)
    const years = [2016, 2019, 2022, 2025, 2028, 2031].filter(y => y <= +today.slice(0, 4)).map(y => [y === 2016 ? '2016-09-01' : `${y}-01-01`, `${y + 3}-01-01`]);
    const invest = ([a, b]) => all(() => db.from('v2_sets').select('d,rev,kospi:v->KOSPI').eq('k', 'kr.invest').gte('d', a).lt('d', b).order('d').order('rev'));

    // ① 전략 페이지의 글과 지표
    const first = {
      calls: table('v2_calls', () => finals(db.from('v2_calls').select('*')).gte('for_date', cut)),
      sets: table('v2_sets', () => sets(['px.kr', 'px.us', 'news.kr', 'news.us'], cut)),
      invest: got('v2_sets', async () => (await Promise.all(years.map(invest))).flat()),
      predictions: table('predictions', () => db.from('predictions').select('*').order('id')),
      results: table('prediction_results', () => db.from('prediction_results').select('*').order('id')),
      votes: table('op_votes', () => db.from('op_votes').select('*').order('id')),
      runs: table('v2_runs', () => db.from('v2_runs').select('*').gte('for_date', cut).order('at', { ascending: false }).order('id')),
      // 고친 것과 원칙 표는 아직 없을 수 있다
      fixes: all(() => db.from('v2_fixes').select('*').order('at').order('id')).catch(() => []),
      rules: all(() => db.from('v2_rules').select('*').order('at').order('id')).catch(() => []),
      obs: table('v2_obs', () => db.from('v2_obs').select('k,period,rev,v').in('k', OBS_KEYS).order('k').order('period').order('rev')),
      ai: j('ai_tracker.json'),
      kospiVal: j('kospi_val.json'),
      kospiChart: j('kospi_chart.json'),
      fishWk: j('fish_wk.json'),
      credit: j('credit.json'),
      collect: j('collect.json'),
      // 메모와 노트: 못 불러왔으면 화면이 칸을 잠근다
      memo: one(db.from('study_notes').select('content,updated_at').eq('id', 'op_memo').maybeSingle())
        .then(r => ({ ok: true, v: r?.content || '', at: r?.updated_at || null }), () => ({ ok: false })),
    };
    // ② 관심종목, 섹터, 캘린더, 채널, 노트
    const rest = {
      weekly: got('weekly.json', () => GC.loadData()),
      follow: got('관심 목록', () => GC.loadFollow(db)),
      weeks: got('sector_weekly', () => one(db.from('sector_weekly').select('*').order('for_date', { ascending: false }).limit(9))),
      extra: table('stock_extra', () => db.from('stock_extra').select('k,data').order('k')),
      reports: got('research_reports', () => one(db.from('research_reports').select('kind,nid,d,code,name,broker,title,op,goal,prev,sum,brief,indepth').gte('d', kstDay(24)).order('d', { ascending: false }).limit(400))),
      daily: got('market_opinions', () => one(db.from('market_opinions').select('id,kind,for_date,written_at,body').eq('kind', 'daily').order('for_date', { ascending: false }).order('written_at', { ascending: false }).limit(150))),
      lens: got('공부 리포트', () => one(db.from('study_notes').select('content').eq('id', 'lens').maybeSingle())),
      ev: got('종목 일정', () => one(db.from('calendar_events').select('id,event_date,end_date,title,approx,stk').not('stk', 'is', null).or(`event_date.gte.${today},end_date.gte.${today}`).order('event_date'))),
      cal: table('calendar_events', calQuery(db)),
      calWeek: got('sector_weekly', () => one(db.from('sector_weekly').select('for_date,cal').not('cal', 'is', null).order('for_date', { ascending: false }).limit(1))).then(r => r?.[0] || null),
      videos: table('yt_videos', () => db.from('yt_videos').select('video_id,kind,channel,title,uploaded_at,brief,summary').gte('uploaded_at', monthStart < weekAgo ? monthStart : weekAgo).order('uploaded_at', { ascending: false }).order('video_id')),
      ytRuns: got('yt_runs', () => one(db.from('yt_runs').select('id,run_at').order('run_at', { ascending: false }).limit(1))),
      notes: Promise.all(NOTE_IDS.map(id => one(db.from('study_notes').select('content,updated_at').eq('id', id).maybeSingle())
        .then(r => ({ ok: true, html: r?.content || '', at: r?.updated_at || null }), () => ({ ok: false })))),
    };
    // ③ 바깥 자료와 지난 기록
    const OUT = OUTSIDE(today);
    const old = Object.fromEntries(Object.entries(OUT).map(([k, [, f, b]]) => [k, kept(f, b)]));
    const outside = Object.fromEntries(Object.entries(OUT).map(([k, [name, f, b]]) => [k, old[k].then(c => (c && Date.now() - c.at < FRESH ? c.data
      : got(name, () => invoke(db, f, b), 45000).then(async v => { if (v) await keep(f, b, v); return v; })))]));
    const before = {
      calls: table('v2_calls', () => finals(db.from('v2_calls').select('*')).gte('for_date', kstDay(130)).lt('for_date', cut)),
      px: table('v2_sets', () => sets(['px.kr', 'px.us'], kstDay(125), cut)),
      runs: table('v2_runs', () => db.from('v2_runs').select('*').gte('for_date', kstDay(130)).lt('for_date', cut).order('at', { ascending: false }).order('id')),
    };

    const take = async jobs => { const keys = Object.keys(jobs), v = await Promise.all(Object.values(jobs)); return Object.fromEntries(keys.map((k, i) => [k, v[i]])); };
    // 나눠 그리는 사이에 사용자가 고친 것(관심 목록, 일정, 보던 날)은 다음 것이 덮지 않는다
    let last = null, was = {};
    async function make(wait) {
      const own = last && { follow: last.DB.follow !== was.follow, cal: last.DB.cal !== was.cal };
      if (own?.follow) raw.follow = last.DB.follow;
      const D = LC().build(raw);
      if (own?.cal) D.DB.cal = last.DB.cal;
      if (last) Object.assign(D.DB.extra, { ...last.DB.extra, ...D.DB.extra });
      Object.assign(D, { today, wait, fail: [...fail], collect: raw.collect, memo: raw.memo, notes: raw.notes, votes: raw.votes, raw, at: last ? last.at || null : at, stuck: raw.stuck });
      await strategy(D, raw, today, D.at);
      was = { follow: D.DB.follow, cal: D.DB.cal }; return last = D;
    }
    for (const [k, v] of Object.entries(await take(old))) raw[k] = fomc(k, v?.data || null);
    if (step && !warm) { raw.calls = await first.calls; if (raw.calls?.length) step(await make(['first', 'rest', 'outside'])); }
    const head = await take(first); Object.assign(raw, head); remember(head);
    if (step) step(await make(['rest', 'outside']));
    Object.assign(raw, await take(rest));
    if (step) step(await make(['outside']));
    for (const [k, v] of Object.entries(await take(outside))) raw[k] = fomc(k, v);
    const B = await take(before); for (const [k, v] of [['calls', B.calls], ['sets', B.px], ['runs', B.runs]]) if (raw[k] && v) raw[k] = [...raw[k], ...v];
    if (raw.predictions?.length && raw.results && root.V2Predict) try { const g = await root.V2Predict.grade(db, raw.predictions, raw.results); raw.results = g.results; raw.stuck = g.stuck; } catch (e) { console.warn('예측 채점 실패', e); fail.push('예측 채점'); }
    const D = await make([]);
    fillReps(db, D);
    return D;
  }

  // 전략 글의 나머지 칸: strategy-core.js가 D0.T와 같은 모양으로 준다. 없거나 실패하면 그 칸들만 비운다
  //  at: 지난 판단을 그때 저장된 모습으로 열 때의 날짜
  async function strategy(D, raw, today, at = null) {
    let T = {};
    try {
      if (root.StrategyCore?.toT) {
        T = await root.StrategyCore.toT({
          calls: raw.calls || [], sets: LC().latestRevs(raw.sets), predictions: raw.predictions || [], results: raw.results || [],
          votes: raw.votes || [], runs: raw.runs || [], fixes: raw.fixes || [], rules: raw.rules || [], today, at,
        }) || {};
      }
    } catch (e) { console.warn('전략 글 만들기 실패', e); D.fail.push('전략 글'); T = {}; }
    // 섹터의 아침 한 줄과 캘린더의 예상은 새 전략의 것을 먼저 쓴다. 없으면 기존 투자의견의 것이 남는다
    if (D.DB && T.date) { if (T.secs?.length) D.DB.daily = [{ for_date: T.date, body: { secs: T.secs } }, ...(raw.daily || [])]; if (T.sched?.length) D.DB.op = { sched: T.sched }; }
    LC().fillCard(T, D, at); LC().fillPicks(T, raw, at);
    merge(D, T);
  }
  const reopen = async (D, at) => { D.T = Object.fromEntries(['charts', 'moreCharts', 'read', 'rest', 'arch', 'cos', 'inds', 'real'].map(k => [k, D.T[k]])); D.at = at; await strategy(D, D.raw, D.today, at); return D; };
  // 차트의 계열과 이름은 여기서 만든 것을, 읽는 한 줄은 전략 글의 것을 쓴다
  function merge(D, T) {
    const reads = new Map([...(T.charts || []), ...(T.moreCharts || [])].map(c => [c?.t, c?.read]));
    const withRead = L => L.map(c => ({ ...c, read: reads.get(c.t) || '' }));
    const { picks, ...rest } = T;
    D.T = { ...rest, ...D.T, charts: withRead(D.T.charts), moreCharts: withRead(D.T.moreCharts) };
    D.picks = picks || [];
    return D;
  }

  // 대표 종목에 새로 넣은 미국 종목은 다음 수집 전이라 주봉이 없을 수 있어 그 종목만 바로 받는다
  function fillReps(db, D) {
    const need = Object.values(D.DB.follow?.reps || {}).flat().filter(([mk, c]) => mk === 'US' && !D.DB.extra['US:' + c]).map(([mk, c]) => ({ mk, c }));
    if (need.length) invoke(db, 'stock-extra', { only: need }).then(r => Object.assign(D.DB.extra, r?.data || {})).catch(e => console.warn('stock-extra 실패', e));
  }

  // 올리기 전에 줄인다(긴 쪽 1200px)
  function shrink(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob), img = new Image();
      img.onload = () => {
        const MAX = 1200, s = Math.min(1, MAX / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(b => (b ? resolve(b) : reject(new Error('그림을 못 읽음'))), 'image/jpeg', 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('그림을 못 읽음')); };
      img.src = url;
    });
  }
  // 내가 고치기 시작한 글(was)이 그대로일 때만 저장한다. 그사이 다른 기기나 창에서 바뀌었으면 덮지 않고 그 글을 돌려준다(clash)
  async function saveText(db, id, content, was, at) {
    const T = () => db.from('study_notes'), stamp = new Date().toISOString();
    for (let k = 0; k < 3; k++) {
      if (at) { const r = await one(T().update({ content, updated_at: stamp }).eq('id', id).eq('updated_at', at).select('updated_at')); if (r?.length) return { at: r[0].updated_at }; }
      const now = await one(T().select('content,updated_at').eq('id', id).maybeSingle());
      if (!now) { const { error } = await T().insert({ id, content, updated_at: stamp }); if (!error) return { at: stamp }; if (error.code !== '23505') throw error; at = null; continue; }
      if (now.content === content) return { at: now.updated_at };
      if ((now.content || '') !== was) return { clash: { v: now.content || '', at: now.updated_at } };
      if (!now.updated_at) { const r = await one(T().update({ content, updated_at: stamp }).eq('id', id).is('updated_at', null).select('updated_at')); if (r?.length) return { at: r[0].updated_at }; }
      at = now.updated_at;
    }
    throw new Error('저장이 거듭 엇갈림');
  }
  const TEXTS = ['op_memo', ...NOTE_IDS];
  // 새 글이 나왔나와 오늘 어디까지 돌았나만 가볍게 본다
  async function peek(db) {
    const [c, runs] = await Promise.all([one(db.from('v2_calls').select('id').eq('stage', 'final').order('for_date', { ascending: false }).limit(1)), one(db.from('v2_runs').select('for_date,step,ok,at').eq('for_date', kstDay()))]);
    return { id: c?.[0]?.id || null, runs: runs || [] };
  }

  // ── 저장 ──
  function io(db) {
    const calRows = async () => (await all(calQuery(db))).map(LC().calRow);
    return {
      vote: (for_date, v) => one(db.from('op_votes').insert({ for_date, v }).select().single()),   // 덧붙이기만 한다
      saveMemo: (v, was, at) => saveText(db, 'op_memo', v, was, at),
      saveNote: (i, html, was, at) => saveText(db, NOTE_IDS[i], html, was, at),
      texts: async () => { const L = await one(db.from('study_notes').select('id,content,updated_at').in('id', TEXTS)); return TEXTS.map(id => { const r = L.find(x => x.id === id); return r ? { v: r.content || '', at: r.updated_at || null } : null; }); },
      async uploadImage(blob) {
        const name = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
        const data = await one(db.storage.from('stock_images').upload(name, await shrink(blob), { contentType: 'image/jpeg' }));
        return db.storage.from('stock_images').getPublicUrl(data.path).data.publicUrl;
      },
      async deleteImage(src) {
        if (!src || !src.includes('/stock_images/')) return;
        try { await db.storage.from('stock_images').remove([src.split('/stock_images/')[1].split('?')[0]]); }
        catch (e) { console.warn('그림 삭제 실패', e); }
      },
      // 저장 직전 DB에서 다시 읽어 바꾼다(다른 화면에서 바꾼 것을 덮지 않게)
      async followEdit(change) {
        const F = await GC.loadFollow(db); change(F); await GC.saveFollow(db, F); return F;
      },
      fillExtra: async (mk, c) => (await invoke(db, 'stock-extra', { only: [{ mk, c }] }))?.data,
      async calSave(row, id) {
        const r = { ...row, updated_at: new Date().toISOString() };
        await one(id ? db.from('calendar_events').update(r).eq('id', id) : db.from('calendar_events').insert(r));
        return calRows();
      },
      async calDelete(id) {
        await one(db.from('calendar_events').delete().eq('id', id));
        return calRows();
      },
      logout: () => db.auth.signOut(),
      setRule: (key, status) => one(db.rpc('v2_set_rule', { k: key, s: status })),
      reopen,
      // 자료 전부 다시 받기: 서버 함수 run-all이 깃허브의 수집을 부른다. 30초마다 끝났는지 본다
      async runAll(say) {
        const r = await invoke(db, 'run-all', {});
        say(r.started ? '수집 중(깃허브). 3~5분 걸립니다' : (r.note || '이미 수집 중'));
        const t0 = Date.now();
        const poll = async () => {
          if (Date.now() - t0 > 60 * 60e3) { say('수집이 오래 걸립니다. 깃허브 Actions 화면을 확인하세요'); return; }
          const s = await invoke(db, 'run-all', { action: 'status' }).catch(() => null), last = s?.last;
          if (last && last.status === 'completed' && Date.parse(last.created_at) >= t0 - 5 * 60e3) {
            say(`수집 끝(${last.conclusion === 'success' ? '성공' : '확인 필요'}). 1~2분 뒤 새로 고치면 반영됩니다`);
            return;
          }
          setTimeout(poll, 30e3);
        };
        setTimeout(poll, 30e3);
      },
      backup: btn => root.backupAll(btn),
    };
  }

  root.V2Load = { load, saved, forget, io, merge, reopen, peek, saveText };
})(window);
