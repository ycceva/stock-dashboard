import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
const { BackupCore: B, backupAll } = require('../backup.js');
const read = f => fs.readFileSync(new URL(f, root), 'utf8');

// 지어낸 자료. limit: 서버가 한 번에 주는 행 수
const iso = i => new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString();
function sample() {
  const d = Object.fromEntries(B.TABLES.map(T => [T.t, [{ ...Object.fromEntries(T.key.map(k => [k, 1])), ...(T.date && { [T.date]: iso(1) }) }]]));
  d.yt_videos = Array.from({ length: 2300 }, (_, i) => ({ video_id: 'v' + String(i).padStart(4, '0'), run_id: 1, channel: '채널', title: i === 5 ? '</script><b>제목' : '제목' + i, uploaded_at: iso(i), stocks: [{ n: '종목', why: null }] }));
  d.study_notes = [{ id: 'freenote', content: '<b>노트 본문</b>' }, { id: 'people', content: '{"people":[{"name":"가나다"}]}' }];
  return d;
}
const fakeDb = (d, { limit = 1000, broken, short } = {}) => ({ from: t => ({ select: () => {
  const q = { order: () => q, range: async (a, b) => broken === t ? { error: { message: '막힘' } }
    : { data: short === t && a > 0 ? [] : (d[t] || []).slice(a, Math.min(b + 1, a + limit)), count: (d[t] || []).length } };
  return q;
} }) });

async function run(d, opt = {}) {
  let blob; const alerts = [];
  Object.assign(globalThis, { db: fakeDb(d, opt), SUPABASE_URL: 'https://x.test', SUPABASE_KEY: 'k', alert: m => alerts.push(m),
    window: opt.window || {}, document: { createElement: () => ({ click() {} }) } });
  const orig = [URL.createObjectURL, URL.revokeObjectURL, globalThis.setTimeout];
  URL.createObjectURL = b => (blob = b, 'x'); globalThis.setTimeout = () => 0;
  const btn = { textContent: '백업', disabled: false };
  try { await backupAll(btn); } finally { [URL.createObjectURL, URL.revokeObjectURL, globalThis.setTimeout] = orig; }
  return { html: blob && await blob.text(), alerts, btn };
}
const scriptOf = html => html.match(/<script>\n([\s\S]*?)<\/script>/)[1];

test('대시보드가 쓰는 표와 만든 표가 모두 백업 목록에 있다', () => {
  const files = ['', 'v2/'].flatMap(d => fs.readdirSync(new URL(d || '.', root)).filter(f => /\.(html|js)$/.test(f) && f !== 'backup.js').map(f => d + f));
  const used = files.flatMap(f => [...read(f).matchAll(/(storage\s*)?\.from\('([a-z_0-9]+)'\)/g)].filter(m => !m[1]).map(m => m[2]));
  const made = fs.readdirSync(new URL('supabase/migrations/', root)).flatMap(f =>
    [...read('supabase/migrations/' + f).matchAll(/create table (?:if not exists )?(?:public\.)?([a-z0-9_]+)/gi)].map(m => m[1]));
  // 뒤 마이그레이션에서 지운 표(drop table)는 뺀다
  const dropped = new Set(fs.readdirSync(new URL('supabase/migrations/', root)).flatMap(f =>
    [...read('supabase/migrations/' + f).matchAll(/drop table (?:if exists )?(?:public\.)?([a-z0-9_]+)/gi)].map(m => m[1])));
  const have = new Set(B.TABLES.map(T => T.t));
  assert.ok(used.length > 10 && made.length > 5);
  assert.deepEqual([...new Set([...used, ...made])].filter(t => t !== 'stock_images' && !dropped.has(t) && !have.has(t)), []);
});

test('모든 표를 끝까지 담는다(1000건 넘는 표, 서버 한도가 더 작을 때도)', async () => {
  const d = sample();
  for (const limit of [1000, 300]) {
    const { html, alerts, btn } = await run(d, { limit });
    assert.deepEqual(alerts, []);
    const ctx = {}; vm.createContext(ctx);
    vm.runInContext(scriptOf(html) + ';this.BACKUP = BACKUP; this.PLAN = PLAN;', ctx);
    for (const T of B.TABLES) assert.equal(JSON.stringify(ctx.BACKUP[T.t]), JSON.stringify(d[T.t]), T.t);
    assert.ok(html.includes('2,300') && html.includes('<b>노트 본문</b>') && html.includes('가나다'));
    assert.ok(!html.includes('</script><b>제목'));
    assert.deepEqual(btn, { textContent: '백업', disabled: false });
  }
});

test('한 표라도 못 읽거나 덜 읽히면 파일을 만들지 않고 알린다', async () => {
  for (const opt of [{ broken: 'calendar_events' }, { short: 'yt_videos' }]) {
    const { html, alerts } = await run(sample(), opt);
    assert.equal(html, undefined);
    assert.equal(alerts.length, 1);
    assert.match(alerts[0], /연간 캘린더.*막힘|2300건 중 1000건/);
  }
});

test('저장 창이 막히면 다운로드로 받고, 사용자가 취소하면 받지 않는다', async () => {
  const win = name => ({ showSaveFilePicker: async () => { throw Object.assign(new Error(name), { name }); } });
  assert.ok((await run(sample(), { window: win('SecurityError') })).html);
  const c = await run(sample(), { window: win('AbortError') });
  assert.equal(c.html, undefined); assert.deepEqual(c.alerts, []);
});

test('파일 속 복원 코드가 모든 표를 빠짐없이 되돌리고, 실패한 표는 이름을 알린다', async () => {
  const d = sample(), ctx = {};
  vm.createContext(ctx);
  vm.runInContext(scriptOf((await run(d)).html) + ';this.BACKUP = BACKUP; this.PLAN = PLAN;', ctx);
  const go = async fail => {
    const put = {}, keys = {}, order = [];
    const bad = await ctx.restoreAll({ from: t => ({ upsert: async (rows, o) => {
      if (t === fail) return { error: { message: '거절' } };
      if (!put[t]) order.push(t);
      (put[t] ||= []).push(...rows); keys[t] = o.onConflict; return {};
    } }) }, ctx.BACKUP, ctx.PLAN, () => {});
    return { put, keys, order, bad: [...bad] };
  };
  const ok = await go();
  for (const T of B.TABLES) assert.equal(JSON.stringify(ok.put[T.t]), T.add ? undefined : JSON.stringify(d[T.t]), T.t);   // 덧붙이기만 하는 표는 SQL로만 되돌린다
  const sql = ctx.restoreSql({ predictions: [{ id: 'a', why: "it's" }], op_votes: [] }, ctx.PLAN); assert.ok(sql.includes(`"it''s"`) && !sql.includes('op_votes')); assert.match(sql, /insert into public\.predictions .* on conflict \(id\) do nothing;/); assert.equal(ctx.restoreSql({}, ctx.PLAN), '');
  assert.deepEqual(B.TABLES.filter(T => T.add).map(T => T.t).sort(), ['op_votes', 'prediction_results', 'predictions', 'v2_calls', 'v2_fixes', 'v2_obs', 'v2_rules', 'v2_runs', 'v2_sets']);
  assert.equal(ok.keys.research_reports, 'kind,nid');
  assert.ok(ok.order.indexOf('yt_runs') < ok.order.indexOf('yt_videos'));
  const no = await go('calendar_events');
  assert.deepEqual(no.bad, ['연간 캘린더: 거절']);
  assert.equal(no.order.length, B.TABLES.filter(T => !T.add).length - 1);
});

test('로그인이 풀려 모두 0건이면 빈 백업을 만들지 않는다', async () => {
  const { html, alerts } = await run({});
  assert.equal(html, undefined);
  assert.match(alerts[0], /로그인/);
});
