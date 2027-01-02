// 투자전략시스템 백업 (index.html에서 쓴다). 페이지의 전역 db, SUPABASE_URL, SUPABASE_KEY를 그대로 쓴다.
// Supabase의 모든 표를 한 파일에 담는다. 새 표를 만들면 TABLES에 한 줄 넣는다(빠지면 tests/backup.test.mjs가 실패한다).
const BackupCore = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 시각은 한국 시간으로 보여 준다
  const kst = s => {
    const t = new Date(s);
    return isNaN(t) ? String(s ?? '') : new Date(t.getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  };
  const join = (...a) => a.filter(Boolean).join(' · ');

  // 순서 = 파일에서 보이는 순서이자 복원 순서(yt_videos가 yt_runs를 가리키므로 yt_runs가 먼저).
  // add: 덧붙이기만 하는 표. 화면에서 넣으면 쓴 때가 지금으로 바뀌므로 복원 단추는 건드리지 않고, 관리자가 SQL 편집기에서 돌릴 글(restoreSql)을 내준다
  // key: 기본 키(쪽 나눠 읽기와 복원에 쓴다), date: 최근 날짜로 보여 줄 칸, title: 한 건의 제목
  const TABLES = [
    { t: 'market_opinions',  name: '투자의견',              key: ['id'], date: 'for_date', title: r => join(r.for_date, r.stance, r.headline) },
    { t: 'op_reviews',       name: '투자의견 반박과 고칠 점', key: ['for_date'], date: 'for_date', title: r => join(r.for_date, r.body?.headline) },
    { t: 'predictions',      name: '잠근 예측',             add: true, key: ['id'], date: 'for_date', title: r => join(r.id, r.p == null ? '' : r.p + '%') },
    { t: 'prediction_results', name: '예측 채점',           add: true, key: ['id'], date: 'graded_at', title: r => join(r.id, r.hit ? '맞음' : '아님') },
    { t: 'op_votes',         name: '결론에 대한 내 답',     add: true, key: ['id'], date: 'at', title: r => join(r.for_date, { yes: '동의', no: '비동의', dk: '모름' }[r.v]) },
    { t: 'v2_obs',           name: '새 시스템: 자료',       add: true, key: ['id'], date: 'got_at', title: r => join(r.k, r.period, r.rev > 1 ? `${r.rev}번째 판` : '', `${r.v} ${r.unit}`) },
    { t: 'v2_sets',          name: '새 시스템: 날마다의 기록', add: true, key: ['id'], date: 'got_at', title: r => join(r.k, r.d, r.rev > 1 ? `${r.rev}번째 판` : '', `${Object.keys(r.v || {}).length}개`) },
    { t: 'v2_fixes',         name: '새 시스템: 고친 것',     add: true, key: ['id'], date: 'at', title: r => join(r.about, r.cause, r.note) },
    { t: 'v2_rules',         name: '새 시스템: 원칙',       add: true, key: ['id'], date: 'at', title: r => join(r.status, r.body?.text) },
    { t: 'v2_runs',          name: '새 시스템: 실행 기록',  add: true, key: ['id'], date: 'at', title: r => join(r.for_date, r.step, r.ok ? '' : '실패') },
    { t: 'v2_calls',         name: '새 시스템: 판단',       add: true, key: ['id'], date: 'for_date', title: r => join(r.id, r.body?.act, r.late ? '늦게 씀' : '') },
    { t: 'yt_runs',          name: '채널 정리',             key: ['id'], date: 'run_at', title: r => join(kst(r.run_at), r.slot, `영상 ${r.video_count ?? 0}개`) },
    { t: 'yt_videos',        name: '채널과 인물 영상',      key: ['video_id'], date: 'uploaded_at', title: r => join(kst(r.uploaded_at), r.channel, r.guests, r.title) },
    { t: 'sector_weekly',    name: '섹터 주간 정리',        key: ['for_date'], date: 'for_date', title: r => r.for_date },
    { t: 'stock_extra',      name: '종목별 추가 자료',      key: ['k'], date: 'at', title: r => r.k },
    { t: 'research_reports', name: '증권사 리포트',         key: ['kind', 'nid'], date: 'd', title: r => join(r.d, r.broker, r.name || r.ind, r.title) },
    { t: 'calendar_events',  name: '연간 캘린더',           key: ['id'], date: 'event_date', title: r => join(r.event_date + (r.end_date ? ' ~ ' + r.end_date : ''), r.category, r.title) },
    { t: 'study_notes',      name: '노트와 관심 목록',      key: ['id'], date: 'updated_at', title: r => NOTE_NAMES[r.id] || r.id },
    { t: 'entries',          name: '월별 분석',             key: ['id'], title: r => r.month },
    { t: 'timeline',         name: '연간 타임라인(예전)',   key: ['month'], title: r => r.month + '월' },
    { t: 'ai_topics',        name: 'AI 토의 주제',          key: ['id'], date: 'opened_at', title: r => join(kst(r.opened_at), r.title) },
    { t: 'ai_letters',       name: 'AI 토의 글',            key: ['id'], date: 'at', title: r => join(kst(r.at), r.who === 'muse' ? '뮤즈' : '클로드', r.step) },
    { t: 'share_page',       name: '공유 쪽 숫자 사본',     key: ['id'], date: 'at', title: r => join(kst(r.at), r.id) },
  ];
  const NOTE_NAMES = { freenote: '자유노트 1', freenote2: '자유노트 2', follow: '팔로업 종목', gc_watch: '골든크로스 관심 종목', lens: '공부 리포트', people: '추적 인물' };

  // 표 하나를 끝까지 읽는다. 한 번에 주는 행 수에 한도가 있어 나눠 읽고, 전체 건수와 맞는지 확인한다.
  async function readTable(db, T) {
    const rows = [];
    for (;;) {
      let q = db.from(T.t).select('*', { count: 'exact' });
      for (const k of T.key) q = q.order(k);
      const { data, error, count } = await q.range(rows.length, rows.length + 999);
      if (error) throw new Error(`${T.name}(${T.t}) 읽기 실패: ${error.message}`);
      rows.push(...data);
      if (rows.length >= count) return rows;
      if (!data.length) throw new Error(`${T.name}(${T.t}) ${count}건 중 ${rows.length}건만 읽혔습니다`);
    }
  }
  async function readAll(db, onStep) {
    let n = 0;
    const got = await Promise.all(TABLES.map(async T => {
      const rows = await readTable(db, T);
      onStep?.(++n, TABLES.length);
      return [T.t, rows];
    }));
    // 로그인이 풀리면 서버는 오류 대신 0건을 준다 → 빈 파일을 백업으로 남기지 않는다
    if (got.every(([, rows]) => !rows.length)) throw new Error('읽힌 자료가 없습니다. 로그인이 풀렸는지 확인해 주세요.');
    return { exported_at: new Date().toISOString(), ...Object.fromEntries(got) };
  }

  const latest = (T, rows) => {
    if (!T.date) return '';
    const v = rows.map(r => r[T.date]).filter(Boolean).sort().pop();
    return !v ? '' : v.length > 10 ? kst(v) : v;
  };

  // 값 하나를 읽을 수 있게: 묶음은 안쪽까지 펼친다
  function show(v) {
    if (v === null || v === undefined || v === '') return '';
    if (Array.isArray(v)) return v.length ? `<ul>${v.map(x => `<li>${show(x)}</li>`).join('')}</ul>` : '';
    if (typeof v === 'object') return Object.entries(v).map(([k, x]) => [k, show(x)]).filter(([, h]) => h)
      .map(([k, h]) => `<div class="kv"><span class="k">${esc(k)}</span> ${h}</div>`).join('');
    if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v)) return kst(v);
    return `<span class="tx">${esc(v)}</span>`;
  }

  // 복원: 백업 파일 안에서 돈다(이 함수의 글자를 그대로 파일에 넣으므로 바깥 이름을 쓰지 않는다)
  async function restoreAll(db, backup, plan, say) {
    const bad = [];
    for (const { t, name, key, add } of plan) {
      if (add) continue;
      const rows = backup[t] || [];
      for (let i = 0; i < rows.length; i += 200) {
        say(`${name} 복원 중... ${i}/${rows.length}`);
        const { error } = await db.from(t).upsert(rows.slice(i, i + 200), { onConflict: key.join(',') });
        if (error) { bad.push(`${name}: ${error.message}`); break; }
      }
    }
    return bad;
  }
  // 덧붙이기만 하는 표를 되돌리는 SQL. 쓴 때를 그대로 넣고, 이미 있는 줄은 두며, DB가 restored로 표시한다. 이것도 파일에 그대로 들어간다
  //  같은 이름의 다른 예측이 이미 있으면 그 결과는 넣지 않는다(남의 결과가 붙는다). 마지막에 내용이 달라 넣지 않은 것을 표로 보여 준다
  function restoreSql(backup, plan) {
    const L = plan.filter(p => p.add && (backup[p.t] || []).length), esc = x => JSON.stringify(x).replace(/'/g, "''"); if (!L.length) return '';
    const rows = t => `jsonb_populate_recordset(null::public.${t}, (select rows from _restore where t = '${t}'))`, body = (x, t) => `to_jsonb(${x}) - 'restored'${t === 'prediction_results' ? " - 'graded_at'" : ''}`;
    const match = `exists (select 1 from ${rows('predictions')} b join public.predictions cur on cur.id = b.id where b.id = r.id and ${body('b')} = ${body('cur')})`;
    return ['drop table if exists pg_temp._restore;', 'create temp table _restore (t text, rows jsonb);', ...L.map(({ t }) => `insert into _restore values ('${t}', '${esc(backup[t])}');`),
      // 새 시스템의 판단은 1차 글부터, 마지막 글은 같은 1차 글이 있을 때만, 그리고 자료(v2_obs, v2_sets)와 실행 기록(v2_runs)이 하나도 어긋나거나 빠지지 않았을 때만 넣는다(자료 번호가 1부터 끝까지 이어져야 한다). 어긋난 자료 위에 옛 판단을 얹으면 무엇을 보고 쓴 글인지 달라진다
      ...L.flatMap(({ t, key }) => (t !== 'v2_calls' ? [`insert into public.${t} select r.* from ${rows(t)} r${t === 'prediction_results' ? ` where ${match}` : ''} on conflict${t.startsWith('v2_') ? '' : ` (${key.join(', ')})`} do nothing;`]
        : ['draft', 'final'].map(s => `insert into public.v2_calls select r.* from ${rows(t)} r where r.stage = '${s}' ${['v2_obs', 'v2_runs', 'v2_sets'].map(o => `and not exists (select 1 from ${rows(o)} b left join public.${o} cur on cur.id = b.id where cur.id is null or ${body('b', o)} <> ${body('cur', o)})`).join(' ')} and r.upto <= (select count(*) from ${rows('v2_obs')} b) and (select count(*) = max(b.seq) and min(b.seq) = 1 from ${rows('v2_obs')} b) and (select count(*) from public.v2_obs cur where cur.seq <= r.upto) = r.upto and exists (select 1 from ${rows('v2_runs')} b where b.for_date = r.for_date and b.step = '${s}')${s === 'final' ? ` and exists (select 1 from ${rows('v2_runs')} b where b.for_date = r.for_date and b.step = 'rebut') and exists (select 1 from ${rows('v2_runs')} b where b.for_date = r.for_date and (b.step = 'send' or b.step = 'block' and r.rebut ? 'fail'))` : ''}${s === 'final' ? ` and exists (select 1 from ${rows(t)} b join public.v2_calls cur on cur.id = b.id where b.id = r.for_date::text || '|' || r.kind || '|draft' and ${body('b', t)} = ${body('cur', t)})` : ''} on conflict do nothing;`))),
      L.map(({ t, name }) => `select '${name}' as "되돌리지 않은 것", b.id::text as id, case when h.id is null then '맞는 예측이 없다' else '이미 있는 것과 내용이 다르다' end as "까닭" from ${rows(t)} b left join public.${t} h on h.id = b.id where h.id is null or ${body('b', t)} <> ${body('h', t)}`).join(' union all ') + ';'].join('\n');
  }

  return { TABLES, NOTE_NAMES, esc, kst, show, latest, readAll, restoreAll, restoreSql };
})();

// ── 백업 ── (btn: 누른 버튼. 글자를 "모으는 중"으로 바꿨다가 되돌린다)
async function backupAll(btn) {
  const B = BackupCore, { esc } = B;
  const btnText = btn.textContent;
  btn.textContent = '자료 모으는 중...'; btn.disabled = true;
  try {
    const data = await B.readAll(db, (n, all) => { btn.textContent = `자료 모으는 중 ${n}/${all}`; });

    // ── 이미지 URL 수집 ──
    const imgUrls = new Set();
    data.study_notes.forEach(n => {
      if (!n.content) return;
      for (const m of n.content.matchAll(/<img[^>]+src="([^"]+)"/g)) imgUrls.add(m[1]);
    });
    data.entries.forEach(e => {
      ['macro','company','top_pick'].forEach(f => {
        for (const m of (e[f]||'').matchAll(/\[img:(?:[^|]+\|)?([^\]]+)\]/g)) imgUrls.add(m[1]);
      });
    });

    // ── URL → base64 변환 ──
    const b64 = {};
    await Promise.all([...imgUrls].map(async url => {
      try {
        const blob = await fetch(url).then(r => r.blob());
        b64[url] = await new Promise(res => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result);
          fr.onerror = () => res(url);
          fr.readAsDataURL(blob);
        });
      } catch { b64[url] = url; }
    }));

    // ── HTML 내 img src 치환 ──
    const embedImgs = html =>
      html.replace(/(<img[^>]+src=")([^"]+)(")/g,
        (_, pre, url, post) => pre + (b64[url] || url) + post);

    // ── entries raw → HTML 렌더 (칩 + 이미지) ──
    const renderRaw = raw => {
      if (!raw) return '';
      let html = '', i = 0;
      while (i < raw.length) {
        if (raw[i] === '[') {
          const end = raw.indexOf(']', i);
          if (end === -1) { html += raw[i++]; continue; }
          const token = raw.slice(i+1, end);
          if (token.startsWith('img:')) {
            const pipe = token.indexOf('|');
            const src  = pipe > 0 ? token.slice(pipe+1) : token.slice(4);
            const w    = pipe > 0 ? ' style="width:' + token.slice(4, pipe) + ';max-width:100%"' : ' style="max-width:100%"';
            html += `<img src="${b64[src]||src}"${w} style="${w.slice(8,-1)};border-radius:3px;display:block;margin:4px 0">`;
          } else if (token.startsWith('!')) {
            html += `<span class="chip chip-orange">${token.slice(1)}</span>`;
          } else if (token.startsWith('?')) {
            html += `<span class="chip chip-green">${token.slice(1)}</span>`;
          } else {
            html += `<span class="chip">${token}</span>`;
          }
          i = end + 1;
        } else if (raw[i] === '\n') {
          html += '<br>'; i++;
        } else {
          html += raw[i++];
        }
      }
      return html;
    };

    // 한 건의 본문. 노트는 쓴 모양 그대로(관심 목록은 JSON이라 펼쳐서), 월별 분석은 칩과 그림까지, 나머지는 칸 이름과 값
    const RAW = { entries: ['macro', 'company', 'top_pick', 'watchlist'], timeline: ['quant', 'market'] };
    const bodyOf = (t, r) => {
      if (t === 'study_notes') {
        try { const j = JSON.parse(r.content); if (j && typeof j === 'object') return B.show(j); } catch {}
        return embedImgs(r.content || '');
      }
      if (RAW[t]) return RAW[t].filter(k => r[k]).map(k => `<div class="kv"><span class="k">${k}</span> ${renderRaw(r[k])}</div>`).join('');
      return B.show(r);
    };
    const sections = B.TABLES.map(T => {
      const rows = [...data[T.t]];
      if (T.date) rows.sort((a, b) => String(b[T.date] || '').localeCompare(String(a[T.date] || '')));
      return `<details class="sec" id="s-${T.t}"><summary>${T.name} <span class="n">${rows.length.toLocaleString('ko-KR')}건</span></summary>
${rows.map(r => `<details class="row"><summary>${esc(T.title(r))}</summary><div class="note-box">${bodyOf(T.t, r) || '<span class="k">내용 없음</span>'}</div></details>`).join('\n')}
</details>`;
    }).join('\n');
    const total = B.TABLES.reduce((s, T) => s + data[T.t].length, 0);
    const index = B.TABLES.map(T => `<tr><td><a href="#s-${T.t}" onclick="document.getElementById('s-${T.t}').open=true">${T.name}</a></td><td class="r">${data[T.t].length.toLocaleString('ko-KR')}</td><td>${B.latest(T, data[T.t])}</td></tr>`).join('');

    const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>투자전략시스템 백업 — ${B.kst(data.exported_at).slice(0,10)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, sans-serif; font-size: 14px; line-height: 1.6; background: #141414; color: #e2e2e2; padding: 24px; max-width: 1080px; margin: 0 auto; }
  h1 { font-size: 20px; margin-bottom: 4px; }
  .meta { font-size: 13px; color: #999; margin-bottom: 20px; }
  a { color: #8ab8ec; }
  table { width: 100%; max-width: 620px; border-collapse: collapse; background: #1c1c1c; border: 1px solid #2e2e2e; margin-bottom: 24px; }
  th, td { padding: 7px 12px; font-size: 13px; text-align: left; border-bottom: 1px solid #2a2a2a; }
  th { background: #252525; color: #ccc; }
  .r { text-align: right; font-variant-numeric: tabular-nums; }
  .sec { border: 1px solid #2e2e2e; border-radius: 8px; margin-bottom: 10px; background: #191919; }
  .sec > summary { padding: 12px 14px; font-size: 15px; font-weight: 600; cursor: pointer; }
  .sec .n { font-size: 12px; font-weight: 400; color: #999; }
  .row { border-top: 1px solid #262626; }
  .row > summary { padding: 8px 14px; font-size: 13px; color: #ccc; cursor: pointer; overflow-wrap: anywhere; }
  .note-box { padding: 10px 16px 14px; font-size: 13px; line-height: 1.7; color: #c4c4c4; overflow-wrap: anywhere; }
  .note-box img { max-width: 100%; border-radius: 4px; margin: 4px 0; }
  .note-box ul { padding-left: 18px; }
  .kv { margin: 2px 0; }
  .kv .kv { margin-left: 14px; }
  .k { color: #8d8d8d; font-size: 12px; margin-right: 4px; }
  .tx { white-space: pre-wrap; }
  .restore-box { margin-top: 32px; padding: 18px; background: #1a2030; border: 1px solid #2a3a55; border-radius: 8px; }
  .restore-box h2 { font-size: 15px; color: #8ab8ec; }
  .restore-box p { font-size: 13px; color: #aab; margin: 8px 0 14px; }
  .restore-btn { padding: 8px 22px; background: #2a5a9a; border: none; border-radius: 5px; color: #fff; font-size: 13px; cursor: pointer; font-family: inherit; }
  .restore-btn:hover { background: #3a6aaa; }
  .restore-btn:disabled { opacity: .5; cursor: default; }
  #restoreLog { margin-top: 12px; font-size: 13px; min-height: 18px; white-space: pre-wrap; }
  .chip { display:inline-block; font-size:11px; font-weight:500; padding:1px 6px; border-radius:3px; margin:0 2px 2px 0; background:#1a3050; color:#7ab0e0; }
  .chip-orange { background:#2e1a08; color:#e8924a; }
  .chip-green  { background:#0e2414; color:#52c46e; }
</style>
</head>
<body>
<h1>투자전략시스템 백업</h1>
<div class="meta">백업 일시 ${B.kst(data.exported_at)} · 자료 ${B.TABLES.length}가지, 모두 ${total.toLocaleString('ko-KR')}건</div>

<table>
  <thead><tr><th>담긴 자료</th><th class="r">건수</th><th>마지막 날짜</th></tr></thead>
  <tbody>${index}</tbody>
</table>

${sections}

<div class="restore-box">
  <h2>↩ Supabase에 복원하기</h2>
  <p>위 자료 전부를 Supabase에 다시 넣습니다.<br>
  <strong>백업에 있는 기록은 지금 내용 대신 백업 때 내용으로 바뀝니다.</strong> 백업 뒤에 새로 생긴 기록은 지워지지 않습니다.</p>
  <button class="restore-btn" onclick="doRestore()">복원 시작</button>
  <div id="restoreLog"></div>
  <div id="restoreSql" hidden>
    <p>잠근 예측, 예측 채점, 내 답은 아무도 고칠 수 없는 기록이라 위 단추로 되돌리지 않습니다. 없어졌을 때만 아래 글을 Supabase의 SQL 편집기에 붙여 실행하세요. 이미 있는 것은 그대로 두고, 내용이 달라 되돌리지 않은 것은 결과 표에 나옵니다. 되돌린 예측은 성적에서 빠집니다.</p>
    <textarea readonly rows="6" style="width:100%" onclick="this.select()"></textarea>
  </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"><\/script>
<script>
const BACKUP = ${JSON.stringify(data).replace(/</g, '\\u003c')};
const PLAN = ${JSON.stringify(B.TABLES.map(({ t, name, key, add }) => ({ t, name, key, add })))};
const SUPA_URL = '${SUPABASE_URL}';
const SUPA_KEY = '${SUPABASE_KEY}';
${B.restoreAll}
${B.restoreSql}
const SQL = restoreSql(BACKUP, PLAN);
if (SQL && typeof document !== 'undefined') { const box = document.getElementById('restoreSql'); box.hidden = false; box.querySelector('textarea').value = SQL; }

async function doRestore() {
  const btn = document.querySelector('.restore-btn');
  const log = document.getElementById('restoreLog');
  const say = (m, c) => { log.textContent = m; log.style.color = c || '#999'; };
  btn.disabled = true; say('복원 중...');
  try {
    const db = supabase.createClient(SUPA_URL, SUPA_KEY);
    const email = prompt('복원하려면 로그인이 필요합니다. 이메일:');
    const password = email ? prompt('비밀번호:') : null;
    if (!email || !password) throw new Error('로그인 정보가 없어 취소했습니다.');
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const bad = await restoreAll(db, BACKUP, PLAN, say);
    if (bad.length) throw new Error('다음은 복원하지 못했습니다. 나머지는 복원했습니다.\\n' + bad.join('\\n'));
    say('✓ 복원 완료! 투자전략시스템을 새로고침하면 반영됩니다.', '#6fd37f');
  } catch(e) {
    say('오류: ' + e.message, '#e88b8b');
    btn.disabled = false;
  }
}
<\/script>
</body>
</html>`;

    const filename = '투자전략시스템_백업_' + B.kst(data.exported_at).slice(0,10) + '.html';
    const blob = new Blob([html], { type: 'text/html' });

    // Chrome/Edge: 저장 위치 선택. 버튼을 누른 지 오래되면 브라우저가 창을 막으므로 그때는 다운로드 폴더로 받는다.
    if (window.showSaveFilePicker) {
      try {
        const fh = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: 'HTML 파일', accept: { 'text/html': ['.html'] } }],
        });
        const writable = await fh.createWritable();
        await writable.write(blob);
        await writable.close();
        return;
      } catch(e) { if (e.name !== 'SecurityError') throw e; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch(e) {
    if (e.name !== 'AbortError') alert('백업 실패: ' + e.message);
  } finally {
    btn.textContent = btnText; btn.disabled = false;
  }
}

if (typeof module !== 'undefined') module.exports = { BackupCore, backupAll };
