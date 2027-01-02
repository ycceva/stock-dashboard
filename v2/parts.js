// 완성 시안에 든 공통 스크립트 여덟을 그대로 옮긴 것(저장소의 같은 이름 파일에서 주석을 빼고 새 화면의 색만 바꾼 판).
// 다른 점 하나: gc-core의 주봉 주소는 이 폴더 기준의 '../data/weekly.json'

// ───── frame ─────
(function (root) {
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TONES = ['up', 'dn', 'mid', 'info', 'ph'];
const tone = t => (TONES.includes(t) ? t : 'mid');
const chip = (v, t, cls = '') => (v ? `<span class="vchip ${cls} ${tone(t)}">${esc(v)}</span>` : '');
const C = { up: '#85cdaa', mid: '#d5c284', dn: '#d78c74', info: '#6e85cc', grey: '#8e94a8', orange: '#d78c74',
tx: '#b4b6bf', tx2: '#aaaeba', tx3: '#8e94a8', line: 'rgba(163,172,207,.11)', line2: 'rgba(163,172,207,.20)', bg: '#171925' };
function hero(o) {
const ifs = o.up || o.dn ? `<div class="f-ifs">` +
(o.up ? `<div class="f-if up"><span class="l">늘릴 때</span><span>${esc(o.up)}</span></div>` : '') +
(o.dn ? `<div class="f-if dn"><span class="l">줄일 때</span><span>${esc(o.dn)}</span></div>` : '') + '</div>' : '';
return `<div class="f-hero">` +
`<div class="f-headbox"><div class="f-h1">${esc(o.head)}</div>` +
(o.headSrc ? `<div class="f-src">${esc(o.headSrc)}</div>` : '') + `</div>` +
(o.frame ? `<div class="f-frame"><span class="f-tag">판단 틀</span>${o.frame}</div>` : '') +
(o.qs ? `<div class="f-q3">${o.qs.join('')}</div>` : '') + (o.body || '') +
(o.mean ? `<div class="f-one"><b>뜻</b>${esc(o.mean)}</div>` : '') + ifs +
(o.so || o.soWait ? `<div class="f-so"><b>그래서</b>${o.so ? esc(o.so) : `<span class="t3">${esc(o.soWait)}</span>`}` +
  (o.links ? ` <span class="t3">${o.links}</span>` : '') + `</div>` : '') + `</div>`;
}
function q(title, sub, c, viz, line) {
return `<div class="f-q"><div class="f-qh"><span class="f-qt">${esc(title)}</span>${c ? chip(c[0], c[1], 'lg') : ''}</div>` +
`<div class="f-qq">${esc(sub)}</div><div class="f-qv">${viz}</div><div class="f-ql">${line}</div></div>`;
}
const sec = (label, note) => `<div class="f-sec">${esc(label)}${note ? `<span>${esc(note)}</span>` : ''}</div>`;
function card(o) {
return `<div class="d-card f-card"><div class="d-ch"><div><div class="d-ct">${esc(o.title)}${o.small ? ` <small class="f-small">${esc(o.small)}</small>` : ''}</div>` +
(o.sub ? `<div class="d-cs">${esc(o.sub)}</div>` : '') + `</div>${o.chip ? chip(o.chip[0], o.chip[1]) : ''}</div>` +
o.body + (o.mean ? `<div class="f-one"><b>뜻</b>${esc(o.mean)}</div>` : '') +
(o.so ? `<div class="f-one so"><b>그래서</b>${esc(o.so)}</div>` : '') + `</div>`;
}
function checklist(rows) {
const viz = rows.some(r => r.series);
const head = viz ? ['지표 (경보선)', '흐름, 최근 2년', '지금', ''] : ['지표', '경보선', '지금', ''];
return `<div class="f-ck${viz ? ' viz' : ''} hd">${head.map(h => `<span>${esc(h)}</span>`).join('')}</div>` + rows.map(r =>
`<div class="f-ck${viz ? ' viz' : ''}${r.sep ? ' sep' : ''}">` +
(viz ? `<span class="n1">${esc(r.name)}<small>${esc(r.alarm)}</small></span><span>${r.series?.length ? spark(r.series, r) : ''}</span>`
  : `<span class="n1">${esc(r.name)}</span><span class="t3">${esc(r.alarm)}</span>`) +
`<span>${r.now != null ? `<b>${esc(r.now)}</b> ` : ''}<span class="t3 f-sm">${esc(r.sub)}</span></span>` +
`<span class="f-st ${tone(r.tone)}"><i></i>${esc(r.label)}</span></div>`).join('');
}
function spark(p, o = {}) {
const W = 150, H = 36, v = p.map(x => x[1]), ln = o.line;
let lo = Math.min(...v, ln ?? Infinity, o.kind === 'bar' ? 0 : Infinity), hi = Math.max(...v, ln ?? -Infinity, o.kind === 'bar' ? 0 : -Infinity);
const pad = (hi - lo) * 0.1 || 1; lo -= pad; hi += pad;
const col = C[o.tone] || C.info, Y = x => sc(x, lo, hi, H - 2, 2);
let s = '';
if (ln != null) s += `<line x1="0" y1="${Y(ln).toFixed(1)}" x2="${W}" y2="${Y(ln).toFixed(1)}" stroke="${C.dn}" stroke-dasharray="3 2" opacity=".75"/>`;
if (o.kind === 'bar') {
const bw = W / v.length, y0 = Y(0);
v.forEach((x, i) => { const y = Y(x); s += `<rect x="${(i * bw + 0.5).toFixed(1)}" y="${Math.min(y, y0).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${Math.max(0.8, Math.abs(y - y0)).toFixed(1)}" fill="${x < 0 ? C.dn : i === v.length - 1 ? col : C.grey}" opacity="${i === v.length - 1 ? 1 : 0.55}"/>`; });
} else {
const X = i => sc(i, 0, v.length - 1, 2, W - 4);
s += `<path d="${path(v.map((_, i) => X(i)), v.map(Y))}" fill="none" stroke="${C.tx2}" stroke-width="1.4"/>` + dot(X(v.length - 1), Y(v.at(-1)), 2.8, col);
}
return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="f-svg">${s}</svg>`;
}
const sc = (v, a, b, p, q2) => p + (v - a) / (b - a) * (q2 - p);
const path = (xs, ys) => xs.map((x, i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + ys[i].toFixed(1)).join(' ');
const T = (x, y, s, o = {}) => `<text x="${x.toFixed ? x.toFixed(1) : x}" y="${y.toFixed ? y.toFixed(1) : y}" font-size="${o.size || 10.5}"` +
`${o.weight ? ` font-weight="${o.weight}"` : ''} fill="${o.fill || C.tx3}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}>${esc(s)}</text>`;
const svg = (w, h, inner) => `<svg viewBox="0 0 ${w} ${h}" width="100%" class="f-svg">${inner}</svg>`;
const hline = (x1, x2, y, o = {}) => `<line x1="${x1}" y1="${y.toFixed(1)}" x2="${x2}" y2="${y.toFixed(1)}" stroke="${o.stroke || C.line}"${o.dash ? ' stroke-dasharray="4 3"' : ''}/>`;
const dot = (x, y, r, fill, ring) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}"${ring ? ` stroke="${C.bg}" stroke-width="1.5"` : ''}/>`;
const fmt = v => Math.round(v).toLocaleString('en-US');
const ymLabel = d => `${d.slice(2, 4)}년 ${+d.slice(5, 7)}월`;

const api = { esc, chip, tone, hero, q, sec, card, checklist, spark, C, sc, path, T, svg, hline, dot, fmt, ymLabel };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.Frame = api;
})(this);

// ───── gc-core ─────
const GC = (() => {
const SHORT = 5, LONG = 20;
const VOL_X = 1.5;   // 돌파 주 거래량이 직전 20주 평균의 몇 배 이상이어야 돌파로 인정하는지
const REBOUND = 4;   // 이탈 뒤 이 주 수 안에 다시 돌파 못 하면 제외
const RECENT = 12;   // "12주 안 재돌파" 표시 기준(주)
const CHART = 30;    // 미니차트에 그릴 주 수
const FOLLOW_ID = 'follow';
let PARTIAL = false;  // 마지막 주봉이 진행 중(금요일 마감 전)이면 true — 그 주 돌파·이탈은 잠정

function sma(p, n) {
const out = new Array(p.length).fill(null);
for (let i = n - 1; i < p.length; i++) {
let sum = 0, ok = true;
for (let j = i - n + 1; j <= i; j++) { if (p[j] == null) { ok = false; break; } sum += p[j]; }
if (ok) out[i] = sum / n;
}
return out;
}
function analyze(st) {
const p = st.p, r = st.r || [], s = sma(p, SHORT), l = sma(p, LONG), last = p.length - 1;
const sign = p.map((_, i) => s[i] == null || l[i] == null ? null : (s[i] > l[i] ? 1 : -1));
const events = [];
for (let i = 1; i <= last; i++) {
if (sign[i] != null && sign[i - 1] != null && sign[i] !== sign[i - 1]) {
  const up = sign[i] === 1, vr = r[i] ?? null;
  events.push({ i, up, vr, vol: up && vr != null && vr >= VOL_X, tent: PARTIAL && i === last });
}
}
return { st, s, l, sign, events, last, above: sign[last] === 1 };
}
function track(a, from) {
const ev = a.events.filter(e => e.i >= from);
const hadDown = ev.some(e => !e.up && e.i > from);
const kind = !a.above ? 'down' : hadDown ? 're' : 'hold';
let expiredAt = null, wait = null;
const lastFull = PARTIAL ? a.last - 1 : a.last;  // 4주 셈은 확정된 주까지만
for (const d of ev) {
if (d.up || d.i === from) continue;
const nextUp = a.events.find(e => e.up && e.i > d.i);
const gap = (nextUp ? nextUp.i : Infinity) - d.i;
if (gap > REBOUND && d.i + REBOUND <= lastFull) { expiredAt = d.i + REBOUND; break; }
if (!nextUp) wait = REBOUND - (a.last - d.i);
}
const lastEv = a.events[a.events.length - 1];
const weeks = lastEv ? a.last - lastEv.i + 1 : null;  // 지금 상태가 몇 주째인지
const thisWeek = lastEv && lastEv.i === a.last ? (lastEv.up ? 'up' : 'down') : null;
const base = a.st.p[from], now = a.st.p[a.last];
const ret = base && now ? (now / base - 1) * 100 : null;
return { from, ev, kind, weeks, thisWeek, ret, expiredAt, wait };
}
function recentStory(a, start) {
let after = start - 1;
for (const e of a.events) {
if (!e.up || !e.vol || e.i <= after) continue;
const t = track(a, e.i);
if (t.expiredAt == null) return t;
after = t.expiredAt;
}
return null;
}

function stateLabel(t) {
if (t.expiredAt != null) return `이탈 뒤 ${REBOUND}주 반등 없음`;
const tent = PARTIAL && t.thisWeek ? '(잠정)' : '';
if (t.thisWeek === 'up') return (t.kind === 're' ? '이번 주 재돌파' : '이번 주 돌파') + tent;
if (t.thisWeek === 'down') return `이번 주 이탈${tent} · ${REBOUND}주 안에 반등해야`;
const w = t.weeks ? ` ${t.weeks}주째` : '';
if (t.kind === 'hold') return t.ev.some(e => e.up) ? `유지${w}` : `위${w}`;
if (t.kind === 're') return `재돌파 뒤 유지${w}`;
if (t.wait != null) return `이탈${w} · ${t.wait}주 남음`;
return t.ev.some(e => e.up) ? `이탈${w}` : `아래${w}`;
}
let dataPromise = null;
function loadData() {
if (!dataPromise) {
dataPromise = fetch('../data/weekly.json', { cache: 'no-store' })
  .then(r => { if (!r.ok) throw new Error('주봉 데이터 ' + r.status); return r.json(); })
  .then(d => { PARTIAL = !!d.partialWeek; d.byCode = new Map(d.stocks.map(st => [st.c, st])); return d; });
}
return dataPromise;
}
const weekOf = d => Math.floor((Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) / 864e5 + 3) / 7);
function join(D, extra) {
if (!D?.byCode || !D.dates?.length) return D;
for (const [k, x] of Object.entries(extra || {})) {
const c = k.slice(3), w = x?.wk, cur = D.byCode.get(c);
if (!k.startsWith('KR:') || !w?.d?.length || (cur && !cur.out)) continue;
const at = new Map(w.d.map((d, i) => [weekOf(d), i])), idx = D.dates.map(d => at.get(weekOf(d)));
if (idx[idx.length - 1] == null) { D.byCode.delete(c); continue; }  // 이번 주 봉이 아직 없으면 지난 값을 이번 주처럼 보이지 않는다
const p = idx.map(i => (i == null ? null : w.p[i])), v = idx.map(i => (i == null ? null : w.v[i]));
for (let i = 1; i < p.length; i++) if (p[i] == null && p[i - 1] != null) { p[i] = p[i - 1]; v[i] = 0; }
const scale = D.partialWeek && D.weekDays ? 5 / D.weekDays : 1;
const r = v.map((x, i) => {
  const pv = v.slice(Math.max(0, i - 20), i).filter(y => y != null), sum = pv.reduce((a, b) => a + b, 0);
  return x == null || pv.length < 20 || !sum ? null : Math.round(x * (i === v.length - 1 ? scale : 1) / (sum / 20) * 10) / 10;
});
D.byCode.set(c, { c, n: w.n, out: true, p, r });
}
return D;
}
async function joinFrom(db, D) {
const { data, error } = await db.from('stock_extra').select('k,data').like('k', 'KR:%');
if (error) { console.warn('작은 종목 주봉 로드 실패', error); return D; }
return join(D, Object.fromEntries((data || []).map(r => [r.k, r.data])));
}
async function loadFollow(db) {
const { data, error } = await db.from('study_notes').select('content').eq('id', FOLLOW_ID).maybeSingle();
if (error) throw error;
try { return JSON.parse(data?.content || '{}'); } catch { return {}; }
}
async function saveFollow(db, F) {
const { error } = await db.from('study_notes')
.upsert({ id: FOLLOW_ID, content: JSON.stringify(F), updated_at: new Date().toISOString() });
if (error) throw error;
}
async function loadWatch(db) {
const F = await loadFollow(db);
return (F.stocks || []).filter(x => x.mk === 'KR').map(x => ({ c: x.c, n: x.n, at: x.at }));
}
async function saveWatch(db, list) {
const F = await loadFollow(db), old = new Map((F.stocks || []).filter(x => x.mk === 'KR').map(x => [x.c, x]));
const kr = list.map(w => ({ ...(old.get(w.c) || {}), mk: 'KR', c: w.c, n: w.n, at: w.at }));
F.stocks = [...kr, ...(F.stocks || []).filter(x => x.mk !== 'KR')];
delete F.removed;  // 해제한 종목은 남기지 않는다(12/18 사용자)
await saveFollow(db, F);
}
const ymdToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
function indexOf(dates, ymd) {
let i = dates.findIndex(d => d >= ymd);
if (i < 0) i = dates.length - 1;
return i;
}
function mini(a, opt = {}) {
const W = 300, H = opt.h || 60, P = 4;
const n = Math.min(CHART, a.st.p.length), off = a.st.p.length - n;
const cut = arr => arr.slice(off);
const pc = cut(a.st.p), s = cut(a.s), l = cut(a.l);
const vals = [...pc, ...s, ...l].filter(v => v != null);
if (!vals.length) return '';
const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
const x = i => P + (W - 2 * P) * i / (n - 1);
const y = v => P + (H - 2 * P) * (1 - (v - lo) / span);
const path = arr => {
let d = '', pen = false;
arr.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); pen = true; });
return d;
};
const line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" vector-effect="non-scaling-stroke"/>`;
let marks = '';
if (opt.from != null && opt.from >= off) {
const fx = x(opt.from - off);
marks += `<line x1="${fx}" x2="${fx}" y1="0" y2="${H}" stroke="rgba(153,162,198,.45)" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`;
}
const dots = a.events.filter(e => e.i >= off).map(e => {
const left = (x(e.i - off) / W * 100).toFixed(2), top = y(s[e.i - off]).toFixed(1);
return `<i class="gc-dot ${e.up ? (e.vol ? 'up' : 'up weak') : 'dn'}${e.tent ? ' tent' : ''}" style="left:${left}%;top:${top}px"></i>`;
}).join('');
return `<div class="gc-chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">${marks}
${line(path(pc), 'var(--price)', 1)}${line(path(l), 'var(--ma20)', 1.6)}${line(path(s), 'var(--yellow)', 1.6)}</svg>${dots}</div>`;
}
async function badge(db, el) {
try {
const [d, watch] = await Promise.all([loadData(), loadWatch(db)]);
let n = 0;
for (const w of watch) {
  const st = d.byCode.get(w.c); if (!st) continue;
  const a = analyze(st);
  const t = track(a, indexOf(d.dates, w.at));
  if (t.thisWeek && t.expiredAt == null) n++;
}
el.textContent = n ? `${PARTIAL ? '잠정 ' : ''}변화 ${n}` : '';
el.style.display = n ? '' : 'none';
} catch (e) { console.warn('골든크로스 표시 실패', e); }
}

return { RECENT, VOL_X, REBOUND, analyze, track, recentStory, stateLabel, loadData, loadWatch, saveWatch, loadFollow, saveFollow, join, joinFrom, indexOf, mini, badge,
isPartial: () => PARTIAL };
})();

// ───── stock-core ─────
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
function monday(d) {
const s = ymd(d), t = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)));
t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
return t.toISOString().slice(0, 10).replace(/-/g, '');
}
const addDays = (d, n) => { const s = ymd(d), t = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8) + n)); return t.toISOString().slice(0, 10).replace(/-/g, ''); };
function series(mk, c, weekly, extra) {
if (mk === 'KR') { const st = weekly?.byCode?.get(c); return st ? { st: { ...st, dates: weekly.dates }, dates: weekly.dates, partial: !!weekly.partialWeek } : null; }
const u = extra?.['US:' + c];
if (!u?.p?.length) return null;
return { st: { c, n: u.name, p: u.p, r: u.r || [], dates: u.dates }, dates: u.dates, partial: !!u.partial, young: u.p.length <= 25 };
}
function stockRow(GC, x, ctx) {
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
function stateText(r) {
if (r.missing) return '주가 자료 없음';
if (r.young) return `상장 ${r.young}주째`;
return `${r.above ? '위' : '아래'} ${r.weeks ? r.weeks + '주째' : '(상장 뒤 20주 안 됨)'}`;
}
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
const storyNow = new Map((W?.stock_news || []).filter(n => n?.name && n.story).map(n => [n.name, { word: String(n.story), one: String(n.sw || '').trim(), d: W.for_date }]));
const ctx = { weekly: o.weekly, extra: o.extra || {}, reports: o.reports || [], news, storyNow, today: o.today || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) };
const followed = new Set((F.stocks || []).map(x => `${x.mk}:${x.c}`));
const stocks = (F.stocks || []).map(x => stockRow(GC, x, ctx));
const sig = stocks.filter(r => r.hasSig).sort((p, q) => Math.abs(q.chg ?? 0) - Math.abs(p.chg ?? 0));
const quiet = stocks.filter(r => !r.hasSig);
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
const changed = sectors.filter(s => !s.quiet);
const groups = ORDER.filter(d => !QUIET.has(d)).map(d => ({ dir: d, word: DIRS[d][0], cls: DIRS[d][1], items: changed.filter(s => s.dir === d) })).filter(g => g.items.length);
const cands = (W?.candidates || []).filter(c => c?.name).slice(0, 3);
const head = !W && !DY ? '관심섹터 기록 전' : changed.length ? `이번 주 달라진 섹터 ${changed.length}곳` : '이번 주 달라진 관심섹터 없음';
const sub = `내 종목 ${stocks.length}개 중 신호나 소식 있는 종목 ${sig.length}개` + (W ? `, 새 후보 ${cands.length}개` : '');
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
const byNid = new Map((o.reports || []).map(r => [`${r.kind}:${r.nid}`, r]));
const pickDay = (p, rep) => {
if (rep?.d) return ymd(rep.d);
const m = String(p.d || '').match(/^(\d{1,2})\/(\d{1,2})$/);
if (!m) return ymd(p.d).length === 8 ? ymd(p.d) : null;
const y = +String(W?.for_date || '').slice(0, 4) || new Date().getFullYear(), mm = +m[1];
return `${mm > +String(W?.for_date || '').slice(5, 7) + 1 ? y - 1 : y}${String(mm).padStart(2, '0')}${m[2].padStart(2, '0')}`;
};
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
const pick = d => sectors.filter(s => s.dir === d).map(s => s.name);
const chip = !W && !DY ? null : pick('강화').length ? [pick('강화').slice(0, 2).join(', ') + ' 강화', 'up']
: pick('약화').length ? [pick('약화').slice(0, 2).join(', ') + ' 약화', 'dn']
: changed.length ? [changed.slice(0, 2).map(s => s.name).join(', ') + ' ' + changed[0].dir, 'mid'] : ['그대로', 'ph'];

return { W, weekOf: W ? ymd(W.for_date) : null, secOf: ymd((DY || W)?.for_date) || null, head, sub, groups, sectors, stocks, sig, quiet, cands, fresh, picks,
indThis, indPrev, wk, compWeek, chip, lens: lensOf(o.lens, F, o.today), asOf: o.weekly?.dates?.at(-1) || null, partial: !!o.weekly?.partialWeek };
}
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

// ───── stock-view ─────
(function (root) {
const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
const SC = root.StockCore || (typeof require !== 'undefined' ? require('./stock-core.js') : null);
const { esc } = F;
const { md, ymd } = SC;
const PAL = ['#425490', '#82c6d5', '#d5c284', '#d78c74', '#aaa9dd', '#85cdaa', '#e1a98f', '#798dd0', '#7cb8d9', '#d7c881'];
const sg = (v, d = 1) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%');
const cls = v => (v == null || v === 0 ? '' : v > 0 ? 'up' : 'dn');
const won = v => Math.round(v).toLocaleString('ko-KR');
const man = v => (v >= 10000 ? `${+(v / 10000).toFixed(2)}만` : won(v));
const price = r => (r.px == null ? '–' : r.mk === 'US' ? `$${r.px.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${won(r.px)}원`);
const mkName = r => (r.mk === 'US' ? '미국' : '국내');
const brk = b => String(b || '').replace('투자증권', '').replace('증권', '');
const cap = eok => (eok >= 10000 ? `${(eok / 10000).toFixed(eok >= 100000 ? 0 : 1)}조` : `${won(eok)}억`);

function star(r) {
const on = !!r.on;
return `<button class="sk-star${on ? ' on' : ''}" data-star="${esc(r.mk)}:${esc(r.c)}" data-n="${esc(r.n)}" data-s="${esc(r.s || '')}" title="${on ? '누르면 관심 해제' : '누르면 관심종목에 추가'}">${on ? '★' : '☆'}</button>`;
}
function state(r) {
if (r.missing) return `<span class="sk-chip miss">주가 자료 없음</span>`;
if (r.young) return `<span class="sk-chip new">${esc(SC.stateText(r))}</span>`;
return `<span class="sk-chip ${r.above ? 'hold' : 'down'}">${esc(SC.stateText(r))}</span>`;
}
function tgt(r) {
if (r.mk === 'US') return '<span class="t3">–</span>';
const t = r.tg;
if (t === undefined) return '<span class="t3">–</span>';
if (!t) return '<span class="t3">1년 안 리포트 없음</span>';
const when = `<span class="t3">${esc(brk(t.broker))} ${md(ymd(t.d))}</span>`;
return t.goal ? `${man(t.goal)}${when}` : `<span class="t3">목표가 없음</span>${when}`;
}
const youngChart = (r, h) => {
const p = r.closes || [];
if (p.length < 2) return '';
const lo = Math.min(...p), hi = Math.max(...p), W = 200, X = i => 6 + i * (W - 12) / (p.length - 1), Y = v => h - 6 - (v - lo) / (hi - lo || 1) * (h - 12);
return `<svg viewBox="0 0 ${W} ${h}" width="100%" height="${h}" preserveAspectRatio="none"><path d="${p.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('')}" fill="none" stroke="#82c6d5" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
};
const chart = (GC, r, h) => (r.a ? GC.mini(r.a, { h }) : r.young ? youngChart(r, h) : '');
const hist = r => (r.ev?.length ? r.ev.map(e => `<span class="${e.up ? (e.vol ? 'u' : 'w') : 'd'}">${md(e.d)}${e.up ? '↑' + (e.vr != null ? e.vr.toFixed(1) + '배' : '') : '↓'}</span>`).join(' ') : '기간 안 돌파, 이탈 없음');
const wkLabel = r => (r.partial ? '이번 주(진행 중)' : '이번 주');
const STW = { '이어짐': 'up', '그대로': 'ph', '흔들림': 'mid', '깨짐': 'dn' };
function story(r) {
const s = r.story;
if (!s) return '';
if (s.ask) return `<div class="sk-story">${s.why ? esc(s.why) + ' ' : ''}<span class="t3">(다음 아침 Claude가 찾아 채움)</span></div>`;
const now = s.now ? `<div class="sk-story"><span class="vchip sm ${STW[s.now.word] || 'ph'}">${esc(s.now.word)}</span> ${esc(s.now.one)}</div>` : '';
const tip = s.on?.length ? '이어지는 신호: ' + s.on.join(', ') : '';
return now + `<div class="sk-story" title="${esc(tip)}">${esc(s.why)}</div>` +
(s.off?.length ? `<div class="sk-story off">깨지면: ${esc(s.off.join(', '))}</div>` : '');
}
function filing(f) {
if (!f) return '';
if (f.no) return '<div class="sk-sec t3">공시 연결 전. Claude에게 회사 번호를 넣어 달라고 하면 이어진다</div>';
const one = x => `${esc(x.t)} <a href="${esc(x.u)}" target="_blank" rel="noopener">원문</a>`;
return (f.items.length ? `<div class="sk-sec">공시 ${md(f.d)} ${f.items.map(one).join(', ')}${f.issue ? ` <span class="t3">최근 90일에 주식 발행 공시 ${f.issue}번</span>` : ''}</div>` : '') +
(f.stale ? `<div class="sk-sec t3">공시 확인이 ${md(f.stale)}에 멈춤</div>` : '');
}
function sigRows(GC, rows) {
return rows.map(r => {
const why = r.news ? esc(r.news) : r.reps?.length ? esc(r.reps.map(x => `${brk(x.broker)} ${md(ymd(x.d))} ${x.title}`).join(' / ')) : '';
return `<div class="sk-row"><div class="sk-rn"><b>${esc(r.n)}</b><input class="sk-memo" data-memo="${esc(r.mk)}:${esc(r.c)}" value="${esc(r.memo || '')}" placeholder="메모" maxlength="60" title="${esc(r.memo || '짧은 메모. 쓰고 Enter나 다른 곳을 누르면 저장')}"></div>` +
  `<div class="sk-rc">${r.a ? GC.mini(r.a, { from: r.from, h: 44 }) : r.young ? youngChart(r, 44) : ''}</div><div class="sk-rs">${state(r)}</div>` +
  `<div class="sk-why"><span class="sk-chg ${cls(r.chg)}" title="${wkLabel(r)} 등락">${sg(r.chg)}</span> ${why}${filing(r.sec)}${story(r)}</div>` +
  `<div class="sk-tg">${tgt(r)}</div>${star({ ...r, on: true })}</div>`;
}).join('');
}
function addForm(M) {
const opts = M.sectors.map(s => `<option>${esc(s.name)}</option>`).join('');
return `<form class="sk-add" data-act="add-stock"><input name="q" placeholder="국내 종목명 또는 미국 티커" autocomplete="off"><select name="s"><option value="">섹터 없음</option>${opts}</select>` +
`<input name="why" class="sk-addwhy" placeholder="담은 이유 (짧게, 아는 만큼)" maxlength="200" autocomplete="off">` +
`<label class="sk-addask"><input type="checkbox" name="ask" checked> 나머지는 Claude가 찾아 채움</label><button>추가</button></form>`;
}
const DIRC = { '좋아짐': 'up', '나빠짐': 'dn', '갈림': 'mid', '모름': 'ph' };
function scard(GC, s, i, M) {
const c = s.cur || {}, why = Array.isArray(c.why) ? c.why : [], nxt = Array.isArray(c.next) ? c.next : [];
const reps = s.reps.map(r => `<div class="sk-mr"><div class="sk-mn"><b>${esc(r.n)}</b><div class="t3">${mkName(r)} · ${price(r)}</div></div>` +
`<div class="sk-mc">${chart(GC, r, 56)}</div><div class="sk-ms">${state(r)}<div class="sk-hist">${r.young ? '상장 뒤 주봉 종가' : hist(r)}</div></div>` +
`<div class="sk-num sk-mchg ${cls(r.chg)}">${sg(r.chg)}<small>${wkLabel(r)}</small></div><div class="sk-num sk-tg">${tgt(r)}</div>${star({ ...r, on: r.mine })}</div>`).join('');
const mine = s.mine.filter(r => !s.reps.some(x => x.mk === r.mk && x.c === r.c));
const mineRows = mine.map(r => `<div class="sk-mr"><div class="sk-mn"><b>${esc(r.n)}</b><div class="t3">${mkName(r)} · ${price(r)} · 내 종목</div></div>` +
`<div class="sk-mc">${chart(GC, r, 56)}</div><div class="sk-ms">${state(r)}<div class="sk-hist">${r.young ? '상장 뒤 주봉 종가' : hist(r)}</div></div>` +
`<div class="sk-num sk-mchg ${cls(r.chg)}">${sg(r.chg)}<small>${wkLabel(r)}</small></div><div class="sk-num sk-tg">${tgt(r)}</div>${star({ ...r, on: true })}</div>`).join('');
const log = s.hist.filter(h => h.dir).reverse().map(h => `<div class="sk-lg"><span class="t3">${md(h.d)}</span><span><span class="sk-dw ${SC.DIRS[h.dir]?.[1] || 'gn'}">${esc(SC.DIRS[h.dir]?.[0] || h.dir)}</span> ${esc(h.one)}</span></div>`).join('');
return `<details class="d-card sk-scd" id="sk-s-${i}"><summary><i class="sk-sdot" style="background:${s.color}"></i><span class="d-ct">${esc(s.name)}</span>` +
`<span class="sk-dw ${s.cls}">${esc(s.word)}</span><span class="sk-sone">${s.day ? `<b>${md(s.day.d)}</b> ${esc(s.day.one)}` : esc(c.view || c.one || '')}</span>` +
`<button class="sk-rm" data-act="rm-sector" data-name="${esc(s.name)}">관심 해제</button></summary>` +
(s.cur ? `<div class="sk-sc2"><div><div class="f-mini">이번 주 판단 <span class="sk-dw ${SC.DIRS[s.wkDir]?.[1] || 'gn'}">${esc(SC.DIRS[s.wkDir]?.[0] || '기록 전')}</span> <span class="t3">${md(M.weekOf)} 주간 기록</span></div><div class="sk-one">${esc(c.view || c.one || '')}</div></div>` +
  `<div><div class="f-mini">다음 확인할 것</div>${nxt.length ? nxt.map(x => `<div class="sk-nx"><b>${esc(x.d || '')}</b>${esc(x.what || '')}</div>`).join('') : '<div class="t3 sk-nx">재료에 날짜 있는 일정 없음</div>'}</div></div>`
  : `<div class="t3 sk-note">토요일 투자의견이 주간 기록을 쓴 뒤에 이번 주 판단과 다음 확인할 것이 채워진다</div>`) +
`<div class="f-mini" style="margin-top:12px">대표 종목 <span class="t3">주봉 30주, 5주선 노랑과 20주선 파랑. 목표가는 여섯 증권사의 1년 안 최근 리포트(미국은 네이버에 없어 비움). ★는 내 관심종목</span></div>` +
(reps || mineRows ? reps + mineRows : '<div class="t3 sk-note">대표 종목 없음</div>') +
(why.length ? `<div class="f-mini" style="margin-top:14px">이번 주 근거 <span class="t3">여섯 증권사 리포트와 채널</span></div>` +
  `<table class="f-t sk-it"><tr><th style="width:130px">지표</th><th>이번 주</th><th style="width:70px">방향</th><th style="width:150px">출처</th></tr>` +
  why.map(w => `<tr><td><b>${esc(w.item)}</b></td><td>${esc(w.fact)}</td><td><span class="vchip sm ${DIRC[w.dir] || 'ph'}">${esc(w.dir || '모름')}</span></td><td class="t3">${esc(w.src || '')}</td></tr>`).join('') + `</table>` : '') +
`<div class="f-mini" style="margin-top:14px">주간 기록 <span class="t3">한 주 한 줄씩 쌓인다</span></div>${log || '<div class="t3 sk-note">아직 기록 없음</div>'}</details>`;
}
function fresh(GC, M) {
if (!M.fresh.length) return '<div class="t3 sk-note">이번 주 새 돌파 없음</div>';
return `<div class="sk-ggrid">` + M.fresh.map(f => `<div class="sk-gcd"><div class="top"><b>${esc(f.n)}</b><span>${f.m === 'P' ? '코스피' : '코스닥'} · ${cap(f.cap)}</span>${star({ ...f, on: f.mine })}</div>` +
`<div class="px"><b>${won(f.px)}</b><span class="${cls(f.chg)}">이번 주 ${sg(f.chg)}</span> · 거래량 ${f.vr != null ? f.vr.toFixed(1) : '–'}배${f.reX ? ' · 12주 안 재돌파' : ''}` +
(f.s ? ` · <span class="sk-mine">관심섹터 ${esc(f.s)}</span>` : '') + `</div>${GC.mini(f.a, { h: 70 })}</div>`).join('') + `</div>`;
}
const naver = (kind, nid) => `<a class="sk-src" href="https://stock.naver.com/research/${kind}/${esc(nid)}" target="_blank" rel="noopener">원문(PDF) ↗</a>`;
const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => `<div class="sk-bl">${esc(x)}</div>`).join('');
function picks(M) {
if (!M.picks.length) return '<div class="t3 sk-note">고른 종목 리포트 없음. 매일 아침 투자의견이 전날과 그날 리포트에서 고른다</div>';
return `<table class="f-t sk-rt"><tr><th style="width:26px"></th><th style="width:52px">날짜</th><th style="width:170px">종목</th><th>요약 (더 보려면 원문)</th></tr>` +
M.picks.map(p => `<tr><td>${p.code ? star({ mk: 'KR', c: p.code, n: p.name, s: p.sector || '', on: p.mine }) : ''}</td><td class="t3">${p.d ? md(ymd(p.d)) : ''}</td>` +
  `<td><b>${esc(p.name)}</b>${p.sector ? ` <span class="sk-mine">${esc(p.sector)}</span>` : ''}<div class="t3">${esc(brk(p.broker))}, ${esc(p.goal_text || '')}</div></td>` +
  `<td>${p.rep?.title ? `<div class="t3">${esc(p.rep.title)}</div>` : ''}${p.one ? `<div class="sk-bl">${esc(p.one)}</div>` : lines(p.rep?.brief)}` +
  `${p.nid ? naver('company', p.nid) : ''}</td></tr>`).join('') + `</table>` +
(M.W?.picks_skip ? `<div class="t3 sk-note">주간 기록에서 뺀 것: ${esc(M.W.picks_skip)}</div>` : '');
}
function indTable(rows) {
if (!rows.length) return '<div class="t3 sk-note">없음</div>';
return `<table class="f-t sk-rt"><tr><th style="width:52px">날짜</th><th style="width:64px">증권사</th><th style="width:300px">제목</th><th>요약 (더 보려면 원문)</th></tr>` +
rows.map(r => `<tr><td class="t3">${md(ymd(r.d))}</td><td>${esc(brk(r.broker))}</td><td><b>${esc(r.title)}</b></td>` +
  `<td>${r.brief ? lines(r.brief) : '<span class="t3">요약 전, 다음 아침 채널 정리가 쓴다</span>'}${naver('industry', r.nid)}</td></tr>`).join('') + `</table>`;
}
const yymm = d => { const s = ymd(d); return s ? `${s.slice(2, 4)}.${+s.slice(4, 6)}` : ''; };
function lensItem(it) {
const S = it.stageNow;
const stages = `<div class="sk-lst">${(it.stages || []).map(s => `<div class="${S && s.from === S.from ? 'on' : s.to < (S?.from ?? 0) ? 'past' : ''}"><span>${s.from}~${String(s.to).slice(2)}</span><b>${esc(s.k)}</b><em>${esc(s.key)}</em></div>`).join('')}</div>`;
const li = a => (a || []).map(x => `<li>${esc(x)}</li>`).join('');
const pick = p => `<span class="sk-lp${p.mine ? ' mine' : p.rep ? ' rep' : ''}" title="${esc(p.why)}">${p.mine ? '★ ' : ''}${esc(p.n)}${p.mk === 'US' && p.n !== p.c ? ` <i>${esc(p.c)}</i>` : ''}</span>`;
const groups = mk => [...new Set((it.picks || []).filter(p => p.mk === mk).map(p => p.g))]
.map(g => `<div class="sk-lpg"><b>${esc(g)}</b>${it.picks.filter(p => p.mk === mk && p.g === g).map(pick).join('')}</div>`).join('');
return `<details class="sk-lens"><summary>` +
`<div class="sk-lh"><span class="sk-lk">공부 리포트</span><b>${esc(it.title)}</b><span class="t3">${esc(it.who)}, ${esc(it.kind)}, ${yymm(it.made)} 자료</span><span class="mb">펼치기</span></div>` +
`<div class="sk-lone">${esc(it.one)}</div>` +
(S ? `<div class="sk-lnow"><span>강연이 본 지금</span><b>${S.from}~${S.to} ${esc(S.k)}</b> ${esc(S.key)}</div>` : '') + `</summary>` +
`<div class="sk-lb">` +
`<div class="sk-lt">5년 흐름 <span class="t3">강연 내용. 노란 칸이 올해</span></div>${stages}` +
(S ? `<div class="sk-ltx">${esc(S.what)}</div>` : '') +
`<div class="sk-l2"><div><div class="sk-lt">핵심 명제</div><ol class="sk-ll">${li(it.theses)}</ol></div>` +
`<div><div class="sk-lt">투자 바구니</div>${(it.baskets || []).map(b => `<div class="sk-lkv"><b>${esc(b.k)}</b><span>${esc(b.what)}</span></div>`).join('')}</div></div>` +
`<div class="sk-lt">볼 것: 5대 구조 변수</div><table class="f-t sk-rt sk-lvt"><tr><th style="width:150px">변수</th><th style="width:34%">왜</th><th>볼 숫자</th></tr>` +
(it.vars || []).map(v => `<tr><td><b>${esc(v.k)}</b></td><td class="t3">${esc(v.why)}</td><td>${esc(v.watch)}</td></tr>`).join('') + `</table>` +
`<div class="sk-l2"><div><div class="sk-lt">주의해서 볼 신호</div><ol class="sk-ll">${li(it.signals)}</ol>` +
(it.loop ? `<div class="sk-ltx t3">${esc(it.loop)}</div>` : '') + `</div>` +
(it.matrix ? `<div><div class="sk-lt">시나리오 <span class="t3">가로 ${esc(it.matrix.x)}, 세로 ${esc(it.matrix.y)}</span></div><div class="sk-lmx">` +
  it.matrix.cells.map(c => `<div><b>${esc(c.k)}</b><span class="t3">${esc(c.at)}</span><span>${esc(c.what)}</span></div>`).join('') + `</div></div>` : '') + `</div>` +
(it.extra?.length ? `<ul class="sk-ll sk-lx">${li(it.extra)}</ul>` : '') +
`<div class="sk-lt">강연자가 꼽은 연구 출발점 <span class="t3">매수 추천 아님. ★ 내 관심종목, 노란 글씨 내 섹터 대표 종목. 이름에 마우스를 올리면 이유</span></div>` +
`<div class="sk-l2"><div><div class="sk-lm">한국</div>${groups('KR')}</div><div><div class="sk-lm">미국</div>${groups('US')}</div></div>` +
`<div class="sk-lcl">Claude가 정리한 것${it.added ? ` (${md(ymd(it.added))})` : ''}</div>` +
`<div class="sk-l2"><div><div class="sk-lt">내 관심섹터의 자리</div>${(it.sectors || []).map(s => `<div class="sk-lkv"><b>${esc(s.s)}</b><span><em class="sk-lr r-${esc(s.role)}">${esc(s.role)}</em> ${esc(s.why)}</span></div>`).join('')}</div>` +
`<div>${it.now ? `<div class="sk-lt">지금 자료와 맞대기 <span class="t3">${md(ymd(it.now.d))} 기준</span></div><ul class="sk-ll">${li(it.now.lines)}</ul>` : ''}` +
(it.use?.length ? `<div class="sk-lt">공부해서 얻은 관점 <span class="t3">정답이 아니라 판단의 시야를 넓히는 데 쓴다</span></div><ul class="sk-ll">${li(it.use)}</ul>` : '') +
(it.limits ? `<div class="sk-lt">한계</div><div class="sk-ltx t3">${esc(it.limits)}</div>` : '') + `</div></div>` +
`</div></details>`;
}

function render(M, GC) {
M.sectors.forEach((s, i) => { s.color = PAL[i % PAL.length]; });
const wk = M.wk ? `${md(M.wk)} 주` : '이번 주';
return `<div class="f-hero sk"><div class="sk-pnl"><div class="sk-qh"><span class="sk-qt">내 관심종목</span><span class="t3">골든크로스 화면과 같은 주봉(5주선, 20주선). 이번 주 돌파나 이탈, 큰 등락, 리포트, 소식이 있는 것만 펼침. 목표가는 여섯 증권사 최근 리포트(미국은 비움). ★를 누르면 관심 해제</span></div>` +
  `<div class="sk-rows">${sigRows(GC, M.sig) || '<div class="t3 sk-note">이번 주 신호나 소식 있는 종목 없음</div>'}</div>` +
  (M.quiet.length ? `<div class="sk-qh2">조용한 종목 ${M.quiet.length}개 <span class="t3">이번 주 신호와 소식 없음</span></div><div class="sk-rows">${sigRows(GC, M.quiet)}</div>` : '') + addForm(M) + `</div></div>` +
F.sec('2층 관심섹터 상세', '늘 접혀 있고 누르면 펼쳐진다. 한 줄 아래는 이번 주 왜 뜨거운지') +
`<div class="sk-s2bar"><button class="sk-addin" data-act="add-sector">섹터 추가</button></div>` + M.sectors.map((s, i) => scard(GC, s, i, M)).join('') +
F.sec('3층 따로 볼 자료', '접지 않고 다 보여 준다. 관심 생긴 종목은 ☆로 추가') +
`<div class="d-card"><div class="sk-qh"><span class="d-ct">주봉 골든크로스 이번 주 새 돌파</span><span class="t3">${M.fresh.length}종목, ${M.asOf ? md(M.asOf) : ''} 주${M.partial ? '(잠정, 금요일 마감에 확정)' : ''}, 거래량 동반, 시총순. 내 섹터 종목은 노란 글씨</span>` +
  `<a class="sk-addin" href="screener.html">골든크로스 화면 ↗</a></div>${fresh(GC, M)}</div>` +
`<div class="d-card"><div class="sk-qh"><span class="d-ct">좋은 종목 리포트</span><span class="t3">${wk} ${M.compWeek}건 중(신한, KB, 삼성, 메리츠, 대신, 미래에셋). 매일 아침 투자의견이 고름. 신규 커버, 근거가 분명한 목표가 변화, 깊은 분석만</span></div>${picks(M)}</div>` +
`<div class="d-card"><div class="sk-qh"><span class="d-ct">산업 리포트</span><span class="t3">인뎁스만, 같은 여섯 곳. ${wk} ${M.indThis.length}건(Weekly, 판매 실적, 코멘트는 제목으로 거르고, 짧은 이슈 노트는 투자의견이 거름)</span></div>` +
  (M.lens || []).map(lensItem).join('') + (M.lens?.length ? `<div class="f-mini" style="margin-top:14px">이번 주 ${M.indThis.length}건</div>` : '') +
  `${indTable(M.indThis)}<div class="f-mini" style="margin-top:14px">지난주 ${M.indPrev.length}건</div>${indTable(M.indPrev)}</div>`;
}

const api = { render };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.StockView = api;
})(this);

// ───── ev-core ─────
(function (root) {
const SOON = 14, MID = 100, STRIP = 3, BIG = 10;  // 가까운 일정(일), 그다음 묶음 끝(일), 투자의견 띠 최대 줄, 금색 비중(%)
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
function item(r, names, today) {
const s = r.stk || {}, key = `${s.mk}:${s.c}`, und = !!s.dtxt;
const live = !und && !!r.end_date && r.event_date <= today && r.end_date >= today;
return { id: r.id, key, n: names.has(key) ? s.n || names.get(key) : null, t: r.title, d: r.event_date, end: r.end_date || null, approx: !!r.approx, k: s.k, so: s.so || '',
pct: typeof s.pct === 'number' ? s.pct : null, of: s.of || '', sz: s.sz || '', ok: s.ok === true, src: s.src || '', url: /^https?:\/\//.test(s.url || '') ? s.url : '',
more: Array.isArray(s.more) ? s.more : [], dtxt: s.dtxt || '', live, left: und ? null : days(today, r.event_date) };
}
function merge(L) {
if (L.length === 1) return L[0];
const m = [...L].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1))[0], rest = L.filter(x => x !== m);
const add = rest.filter(x => x.pct != null && m.pct != null && x.of === m.of && x.d <= (m.end || m.d) && (x.end || x.d) >= m.d);
const sum = add.reduce((a, x) => a + x.pct, m.pct ?? 0), first = L.reduce((a, x) => (x.d < a.d ? x : a));
return { ...m, d: first.d, live: L.some(x => x.live), left: Math.min(...L.map(x => x.left)), end: L.map(x => x.end || '').sort().pop() || null, approx: first.approx,
so: `이 밖에 ${rest.map(x => `${x.live ? `~${md(x.end)}` : md(x.d) + (x.end ? '부터' : '')} ${x.t}`).join('. ')}`,
pct: m.pct == null ? null : +sum.toFixed(1), of: add.length ? `합계, ${m.of}` : m.of, more: [...m.more, ...rest.flatMap(x => [`${md(x.d)}${x.end ? `~${md(x.end)}` : ''} ${x.t}. ${x.so}`, ...x.more])] };
}
function build({ rows, follow, today }) {
if (!rows) return { err: true, list: [], groups: [], strip: [], soon: 0 };
const names = new Map((follow?.stocks || []).map(s => [`${s.mk}:${s.c}`, s.n]));
const list = rows.filter(r => r.stk).map(r => item(r, names, today)).filter(x => x.n && (x.dtxt || (x.end || x.d) >= today))
.sort((a, b) => !!a.dtxt - !!b.dtxt || b.live - a.live || a.d.localeCompare(b.d));
const soon = list.filter(x => x.left != null && x.left <= SOON), by = new Map();
soon.forEach(x => by.set(x.key, [...(by.get(x.key) || []), x]));
const strip = [...by.values()].map(merge).sort((a, b) => b.live - a.live || a.d.localeCompare(b.d));
const groups = [['지금부터 2주', soon], ['그다음 석 달', list.filter(x => x.left > SOON && x.left <= MID)], ['더 뒤와 날짜 미정', list.filter(x => x.left == null || x.left > MID)]]
.map(([t, items]) => ({ t, items })).filter(g => g.items.length);
return { err: false, list, groups, strip: strip.slice(0, STRIP), soon: soon.length, near: soon.length > 0 };
}
function snapshot(M) {
if (M.err) return { error: '종목 일정을 못 불러옴' };
return { note: '내 관심종목만의 일정(매물, 실적). 시장 일정 calendar와 따로다. approx는 예상 날짜, confirmed가 false면 출처 확인 전, pct의 분모는 of. 물량이 풀린다고 곧 하락은 아니다',
items: M.list.map(x => ({ name: x.n, code: x.key, d: x.dtxt ? null : x.d, end: x.end || undefined, when: x.dtxt || undefined, ongoing: x.live || undefined, approx: x.approx || undefined, kind: x.k,
  t: x.t, so: x.so || undefined, pct: x.pct ?? undefined, of: x.of || undefined, size: x.sz || undefined, confirmed: x.ok, src: x.src || undefined })) };
}
const api = { build, snapshot, SOON, BIG, md };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.EvCore = api;
})(this);

// ───── ev-view ─────
(function (root) {
const node = typeof module !== 'undefined' && module.exports;
const { esc } = node ? require('./frame.js') : root.Frame, C = node ? require('./ev-core.js') : root.EvCore;
const WD = '일월화수목금토', { md } = C;
function when(e) {
if (e.dtxt) return ['날짜 미정', e.dtxt];
if (e.live) return ['진행 중', `~${md(e.end)}`];
return [e.left > 0 ? `D-${e.left}` : '오늘', `${e.approx ? '~' : ''}${md(e.d)}${e.end ? `~${md(e.end)}` : ` ${WD[new Date(e.d + 'T00:00:00Z').getUTCDay()]}`}`];
}
const size = e => (e.pct == null ? `<span class="ev-z">${e.sz ? `<b>${esc(e.sz)}</b><small>${esc(e.of)}</small>` : ''}</span>`
: `<span class="ev-z${e.pct >= C.BIG ? ' big' : ''}"><b>${e.pct}%</b><small>${esc(e.of)}</small><i><u style="width:${Math.max(3, Math.min(100, e.pct))}%"></u></i></span>`);
function line(e) {
const [k, s] = when(e);
return `<details class="ev-r${e.live ? ' live' : ''}" data-k="${esc(e.k)}"><summary><span class="ev-d"><b>${k}</b><small>${esc(s)}</small></span><span class="ev-n">${esc(e.n)}</span>` +
`<span class="ev-t"><b>${esc(e.t)}</b><em>${esc(e.so)}</em></span>${size(e)}</summary><div class="ev-more">${e.more.map(x => `<p>${esc(x)}</p>`).join('')}` +
`<small>${e.ok ? '확인' : '확인 전'}: ${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.src)}</a>` : esc(e.src || '출처 없음')}</small></div></details>`;
}
const fail = '<div class="t3 ev-no">종목 일정을 못 불러왔어요. 새로고침하면 다시 받습니다</div>';
function strip(M) {
if (!M || (!M.err && !M.strip.length)) return '';  // 2주 안에 없으면 칸을 만들지 않는다
return `<section class="ev-strip"><div class="ev-h"><h2>내 종목 일정</h2><span>2주 안에 내 종목만 흔들 수 있는 일. 시장 일정은 아래 6번 카드</span>${M.err ? '' : `<a href="#stock" data-go="stock">전체 ${M.list.length}개 보기</a>`}</div>${M.err ? fail : M.strip.map(line).join('')}</section>`;
}
function all(M) {
if (!M) return '';
const n = k => M.list.filter(e => e.k === k).length;
const head = `<div class="ev-h"><h2>내 종목 일정</h2><span>~는 예상 날짜. 줄을 누르면 자세히</span>` + (M.list.length ? `<div class="ev-f"><button class="on" data-evf="">전부 ${M.list.length}</button><button data-evf="매물">매물 ${n('매물')}</button><button data-evf="실적">실적 ${n('실적')}</button></div>` : '') + `</div>`;
const body = M.err ? fail : !M.list.length ? '<div class="t3 ev-no">관심종목에 잡힌 일정이 없습니다</div>'
: M.groups.map((g, i) => (i === 0 && M.near ? `<div class="ev-g"><h3>${g.t}</h3>${g.items.map(line).join('')}</div>`
  : `<details class="ev-g ev-fold"><summary><b>${g.t}</b><em>${g.items.length}개</em><span>${esc([...new Set(g.items.map(e => e.n))].join(', '))}</span></summary>${g.items.map(line).join('')}</details>`)).join('');
return `<section class="ev-strip ev-all">${head}${body}</section>`;
}
function filter(btn) {
const box = btn.closest('.ev-all'), k = btn.dataset.evf;
box.querySelectorAll('[data-evf]').forEach(b => b.classList.toggle('on', b === btn));
box.querySelectorAll('.ev-r').forEach(r => { r.hidden = !!k && r.dataset.k !== k; });
box.querySelectorAll('.ev-g').forEach(g => { g.hidden = ![...g.querySelectorAll('.ev-r')].some(r => !r.hidden); if (g.tagName === 'DETAILS') g.open = !!k; });
}
const api = { strip, all, filter };
if (node) module.exports = api;
else root.EvView = api;
})(this);

// ───── cal-core ─────
(function (root) {
const BIG = /FOMC(?!\(전략)|美 CPI|美 고용보고서|일본은행|금통위|엔비디아|브로드컴|마이크론|M7|삼성전자 잠정|CES|양회|잭슨홀|MSCI|네마녀|리밸런싱|정기변경|재구성|북클로징|윈도드레싱|펀드 결산/;
const ymOf = d => d.slice(0, 7);
const ymDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
const mon = ym => `${+ym.slice(5, 7)}월`;
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
function cells(cal, today) {
const now = ymOf(today);
return (cal?.cells || []).filter(c => (c.to || c.ym) >= now).map(c => {
const k = ymDiff(now, c.ym);
const to = c.to || c.ym;
const items = (c.items || []).map(x => ({ ...x, past: !!x.end && x.end < today }));
return {
  when: k <= 0 ? '이달' : k === 1 ? '다음 달' : '몇 달 후',
  month: to === c.ym ? mon(c.ym) : `${+c.ym.slice(5, 7)}~${mon(to)}`,
  one: c.one || '', prep: c.prep || '', items,
};
}).slice(0, 3);
}
const PL = ['exp', 'good', 'bad'];
const words = t => String(t || '').replace(/[美韓中日]/g, ' ').split(/[^0-9A-Za-z가-힣]+/).filter(w => w.length >= 2);
function withPlan(items, sched) {
const S = (sched || []).filter(s => s && s.d && PL.some(k => s[k]));
return items.map(x => {
if (PL.some(k => x[k]) || !x.end) return x;
const w = words(x.t), s = S.find(s => s.d === x.end && words(s.t).some(a => w.includes(a)));
return s ? { ...x, ...Object.fromEntries(PL.filter(k => s[k]).map(k => [k, s[k]])) } : x;
});
}
function build(o) {
const today = o.today, cal = o.cal || null;
const ev = (o.events || []).filter(e => e && e.d);
const big = e => BIG.test(e.t || '');
const upcoming = ev.filter(e => (e.end || e.d) >= today).sort((a, b) => a.d.localeCompare(b.d));
const next = upcoming.find(big) || null;
const age = cal?.asof ? Math.round((Date.parse(today) - Date.parse(cal.asof)) / 86400e3) : null;
return {
today, asof: cal?.asof || null, by: o.by || '', head: cal?.head || '', cells: cells(cal, today).map(c => ({ ...c, items: withPlan(c.items, o.sched) })), next,
stale: age != null && age > 9,  // 토요일 기록이 한 번 빠지면 알림
age,
};
}
function snapshot(M, events, today) {
const end = addDays(today, 213);
const bigs = (events || []).filter(e => (e.end || e.d) >= today && e.d <= end && BIG.test(e.t || ''))
.sort((a, b) => a.d.localeCompare(b.d))
.map(e => ({ d: e.d, ...(e.end && e.end !== e.d ? { end: e.end } : {}), t: e.t, ...(e.a ? { approx: true } : {}) }));
const cellsOut = M.cells.map(c => ({ when: c.when, month: c.month, one: c.one, prep: c.prep || undefined,
items: c.items.map(x => ({ d: x.d, t: x.t, ...(x.sub ? { sub: x.sub } : {}), ...(x.w ? { why: x.w } : {}), ...Object.fromEntries(PL.filter(k => x[k]).map(k => [k, x[k]])), ...(x.past ? { past: true } : {}) })) }));
return { calAsOf: M.asof, by: M.by || undefined, stale: M.stale || undefined, ageDays: M.age, head: M.head, cells: cellsOut, bigNext7m: bigs, rule: '큰 일정은 세 칸에서 왜 중요한지 설명할 종류(FOMC, CPI, 일본은행, 금통위, AI 실적, 만기, 지수 재구성, 펀드 결산 등)' };
}

const api = { BIG, cells, build, withPlan, snapshot, ymDiff };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.CalCore = api;
})(this);

// ───── cal-view ─────
(function (root) {
const F = root.Frame || (typeof require !== 'undefined' ? require('./frame.js') : null);
const CC = root.CalCore || (typeof require !== 'undefined' ? require('./cal-core.js') : null);
const { esc } = F;
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const plan = x => (x.exp || x.good || x.bad ? `<div class="pl-box">` + [['exp', '예상'], ['good', '좋음'], ['bad', '주의']]
.filter(([k]) => x[k]).map(([k, l]) => `<div class="pl-row"><i class="pl-${k}">${l}</i><span>${esc(x[k])}</span></div>`).join('') + `</div>` : '');
function top(M) {
const src = M.asof ? `${md(M.asof)} ${M.by || '투자의견이 쓴 판단'}` + (M.stale ? `. ${M.age}일 지난 글이라 새 글을 기다리는 중` : '') : '';
const hero = `<div class="cl6-hero"><div class="k1">앞으로의 고비</div>` +
`<div class="h">${M.head ? esc(M.head) : '<span class="t3">토요일 투자의견이 세 칸을 쓰면 여기에 판정이 나온다</span>'}</div>` +
(src ? `<div class="src">${esc(src)}</div>` : '') + `</div>`;
if (!M.cells.length) return hero;
return hero + `<div class="cl6-three">` + M.cells.map(c => `<div class="cl6-col">` +
`<div class="when"><b>${esc(c.when)}</b>${esc(c.month)}</div><div class="one">${esc(c.one)}</div>` +
c.items.map(x => `<div class="cl6-ev${x.past ? ' past' : ''}"><span class="d">${esc(x.d)}</span>` +
  `<span class="n">${esc(x.t)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span><span class="w">${esc(x.w || '')}</span>${plan(x)}</div>`).join('') +
(c.prep ? `<div class="prep"><div><b>준비</b>${esc(c.prep)}</div></div>` : '') + `</div>`).join('') + `</div>`;
}
function months(list, today, label) {
return `<div class="cl6-grid">` + list.map((x, i) => `<div class="cl6-mon${i === 0 ? ' now' : ''}"><h3>${x.m + 1}월<small>${i === 0 ? '이번 달' : x.y}</small></h3>` +
(x.events.length ? x.events.map(e => {
  const last = e.end || e.d;
  return `<div class="cl6-ce${CC.BIG.test(e.t) ? ' big' : ''}${last < today ? ' past' : ''}${e.d <= today && today <= last ? ' today' : ''}"` +
    `${e.id != null ? ` data-cal="${esc(e.id)}"` : ''}><span class="d">${esc(label(e))}</span><span>${esc(e.t)}</span></div>`;
}).join('') : '<div class="t3" style="font-size:12px">일정 없음</div>') + `</div>`).join('') + `</div>`;
}

const api = { top, months };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.CalView = api;
})(this);
