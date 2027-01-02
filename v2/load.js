// 새 화면의 자료 받기와 저장(지금 index.html의 같은 일을 옮긴 것). 계산은 load-core.js, 그리기는 app.js.
//  원자료 하나가 실패해도 나머지는 받는다. 실패한 것은 fail에 이름을 남기고 지난 값으로 메우지 않는다.
//  메모와 노트는 화면에만 건넨다: 전략 글(StrategyCore)이나 서버 함수에 넣지 않는다
(function (root) {
  'use strict';
  const LC = () => root.LoadCore;
  const SET_KEYS = ['kr.invest', 'sector.kr', 'sector.us', 'fish.kr', 'fish.us', 'px.kr', 'px.us', 'news.kr', 'news.us'];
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

  async function load(db) {
    const fail = [], today = kstDay();
    const got = async (name, job, ms = 30000) => {
      try { return await limit(Promise.resolve().then(job), ms); } catch (e) {
        console.warn(`${name} 받기 실패`, e);
        if (!fail.includes(name)) fail.push(name);
        return null;
      }
    };
    const table = (name, query) => got(name, () => all(query));
    const fn = (name, f, body) => got(name, () => invoke(db, f, body), 45000);
    const j = name => got(name, () => file(name));
    const ten = `${+today.slice(0, 4) - 11}-11-01`;
    const monthStart = `${today.slice(0, 7)}-01`, weekAgo = kstDay(7);

    const jobs = {
      // 새 시스템의 표(전략 글)
      calls: table('v2_calls', () => db.from('v2_calls').select('*').eq('stage', 'final').gte('for_date', kstDay(130)).order('for_date', { ascending: false })),
      sets: table('v2_sets', () => db.from('v2_sets').select('k,d,rev,v').in('k', SET_KEYS).gte('d', kstDay(125)).order('d', { ascending: false }).order('k').order('rev')),
      invest: table('v2_sets', () => db.from('v2_sets').select('d,rev,kospi:v->KOSPI').eq('k', 'kr.invest').gte('d', '2016-09-01').order('d').order('rev')),
      predictions: table('predictions', () => db.from('predictions').select('*').order('id')),
      results: table('prediction_results', () => db.from('prediction_results').select('*').order('id')),
      votes: table('op_votes', () => db.from('op_votes').select('*').order('id')),
      runs: table('v2_runs', () => db.from('v2_runs').select('*').order('at', { ascending: false }).order('id')),
      // 고친 것과 원칙 표는 아직 없을 수 있다
      fixes: all(() => db.from('v2_fixes').select('*').order('at').order('id')).catch(() => []),
      rules: all(() => db.from('v2_rules').select('*').order('at').order('id')).catch(() => []),
      // 관심종목, 섹터, 캘린더
      weekly: got('weekly.json', () => GC.loadData()),
      follow: got('관심 목록', () => GC.loadFollow(db)),
      weeks: got('sector_weekly', () => one(db.from('sector_weekly').select('*').order('for_date', { ascending: false }).limit(9))),
      extra: table('stock_extra', () => db.from('stock_extra').select('k,data').order('k')),
      reports: got('research_reports', () => one(db.from('research_reports').select('kind,nid,d,code,name,broker,title,op,goal,prev,sum,brief,indepth').gte('d', kstDay(24)).order('d', { ascending: false }).limit(400))),
      daily: got('market_opinions', () => one(db.from('market_opinions').select('id,kind,for_date,written_at,body').eq('kind', 'daily').order('for_date', { ascending: false }).order('written_at', { ascending: false }).limit(150))),
      lens: got('공부 리포트', () => one(db.from('study_notes').select('content').eq('id', 'lens').maybeSingle())),
      ev: got('종목 일정', () => one(db.from('calendar_events').select('id,event_date,end_date,title,approx,stk').not('stk', 'is', null).or(`event_date.gte.${today},end_date.gte.${today}`).order('event_date'))),
      cal: table('calendar_events', calQuery(db)),
      calWeek: got('sector_weekly', () => one(db.from('sector_weekly').select('for_date,cal').not('cal', 'is', null).order('for_date', { ascending: false }).limit(1))),
      // 채널
      videos: table('yt_videos', () => db.from('yt_videos').select('video_id,kind,channel,title,uploaded_at,brief,summary').gte('uploaded_at', monthStart < weekAgo ? monthStart : weekAgo).order('uploaded_at', { ascending: false }).order('video_id')),
      ytRuns: got('yt_runs', () => one(db.from('yt_runs').select('id,run_at').order('run_at', { ascending: false }).limit(1))),
      // 시장 자료
      obs: table('v2_obs', () => db.from('v2_obs').select('k,period,rev,v').in('k', OBS_KEYS).order('k').order('period').order('rev')),
      price: fn('미국 물가(FRED)', 'fred-rates', { price: true }),
      macro: fn('미국 금리와 환율(FRED)', 'fred-rates', { macro: true, start: ten }),
      lead: fn('미국 선행지수(FRED)', 'fred-rates', { lead: true }),
      krm: fn('한국 월별 지표(ECOS)', 'kr-rates', { monthly: true }),
      krd: fn('한국 국고채(ECOS)', 'kr-rates', { start: ten }),
      flow: fn('원/달러(ECOS)', 'kr-flow', {}),
      ai: j('ai_tracker.json'),
      kospiVal: j('kospi_val.json'),
      kospiChart: j('kospi_chart.json'),
      fishWk: j('fish_wk.json'),
      credit: j('credit.json'),
      collect: j('collect.json'),
      // 메모와 노트: 못 불러왔으면 화면이 칸을 잠근다
      memo: one(db.from('study_notes').select('content,updated_at').eq('id', 'op_memo').maybeSingle())
        .then(r => ({ ok: true, v: r?.content || '', at: r?.updated_at || null }), () => ({ ok: false })),
      notes: Promise.all(NOTE_IDS.map(id => one(db.from('study_notes').select('content').eq('id', id).maybeSingle())
        .then(r => ({ ok: true, html: r?.content || '' }), () => ({ ok: false })))),
    };
    const keys = Object.keys(jobs), values = await Promise.all(Object.values(jobs));
    const raw = Object.fromEntries(keys.map((k, i) => [k, values[i]]));
    if (raw.macro && root.PriceCore?.withFomc) raw.macro = root.PriceCore.withFomc(raw.macro);
    raw.calWeek = raw.calWeek?.[0] || null;

    const D = LC().build(raw);
    D.today = today;
    D.fail = fail;
    D.collect = raw.collect;
    D.memo = raw.memo;
    D.notes = raw.notes;
    D.votes = raw.votes;
    D.raw = raw;
    if (raw.predictions?.length && raw.results && root.V2Predict) try { const g = await root.V2Predict.grade(db, raw.predictions, raw.results); raw.results = g.results; D.stuck = g.stuck; } catch (e) { console.warn('예측 채점 실패', e); D.fail.push('예측 채점'); }
    await strategy(D, raw, today);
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
    LC().fillCard(T, D, at); LC().fillPicks(T, raw, at);
    merge(D, T);
  }
  const reopen = async (D, at) => { D.T = Object.fromEntries(['charts', 'moreCharts', 'read', 'rest', 'arch', 'cos', 'inds', 'real'].map(k => [k, D.T[k]])); await strategy(D, D.raw, D.today, at); return D; };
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
  const upsertNote = async (db, id, content) => {
    const updated_at = new Date().toISOString();
    await one(db.from('study_notes').upsert({ id, content, updated_at }));
    return updated_at;
  };

  // ── 저장 ──
  function io(db) {
    const calRows = async () => (await all(calQuery(db))).map(LC().calRow);
    return {
      vote: (for_date, v) => one(db.from('op_votes').insert({ for_date, v }).select().single()),   // 덧붙이기만 한다
      saveMemo: v => upsertNote(db, 'op_memo', v),
      saveNote: (i, html) => upsertNote(db, NOTE_IDS[i], html),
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

  root.V2Load = { load, io, merge, reopen };
})(window);
