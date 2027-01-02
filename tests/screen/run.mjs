// 화면 검사: 지어낸 자료로 새 화면(v2/app.html)을 크롬에 띄워 실제로 눌러 보고 잰다.
//  node tests/screen/run.mjs            지금 화면. 그림이 필요하면 --shots <폴더>
//  node tests/screen/run.mjs --root <폴더>  다른 판의 화면(옛 문제를 잡는지 볼 때)
//  칸과 순서의 정답은 저장소 밖의 화면기획서가 갖고 있다. 여기에 베껴 두지 않는다
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, open, serve, sleep } from './browser.js';
import { SCENES, fakeClient, outside, tables } from './fixture.js';

// 동시에 돌리는 갈래. 빠뜨린 검사가 있으면 run이 실패한다
export const PARTS = [['평일'], ['켜둔화면'], ['토요일', '오늘글없음', '늦은자료'], ['다시열기', '일년치'], ['휴대폰'], ['이어그리기']];
const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..');
export const PLAN = path.resolve(REPO, '../2027-01-01_화면기획서.md');
export const FIRST_MS = 2000, AGAIN_MS = 1000, PHONE = 390, WIDE = 1440;   // 합격선은 ~/Claude/지침/개발.md의 ‘마지막 검증’

// 기획서에서 정답을 읽는다. 표의 모양이 바뀌어 못 읽으면 조용히 넘기지 않고 실패한다
export function plan(md) {
  const part = (a, b) => { const i = md.indexOf(a), j = md.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error(`기획서에서 ‘${a}’를 못 찾음`); return md.slice(i, j); };
  const rows = s => s.split('\n').filter(l => /^\|\s*\d+\s*\|/.test(l)).map(l => l.split('|')[2].replace(/\*\*/g, '').trim()), head = part('### 1.1', '### 1.2');
  const bold = re => (head.match(re)?.[1] || '').split('·').map(x => x.trim()).filter(Boolean);
  const P = { pages: bold(/다섯 페이지\(\*\*(.+?)\*\*\)/), popups: bold(/오른쪽 끝에 \*\*(.+?)\*\*/), day: rows(part('### 1.2', '### 1.3')), sat: rows(part('### 1.5', '### 1.6')), charts: part('### 1.4', '### 1.5').split('\n').filter(l => /^\|/.test(l) && !/^\|[-|\s]+$/.test(l)).flatMap(l => l.split('|').slice(2, -1).map(x => x.trim())) };
  for (const [k, n] of [['pages', 2], ['popups', 1], ['day', 2], ['sat', 2], ['charts', 3]]) if (P[k].length < n) throw new Error(`기획서에서 ${k}를 못 읽음`);
  return P;
}

// ── 화면 안에서 도는 것 ──
const clock = now => `{const R=Date,T=R.parse(${JSON.stringify(now)}),t0=performance.now();let jump=0;window.__jump=ms=>{jump+=ms};const n=()=>T+performance.now()-t0+jump;window.Date=class extends R{constructor(...a){super(...(a.length?a:[n()]))}static now(){return Math.floor(n())}};
window.__asked=[];for(const [k,v] of [['confirm',false],['alert',undefined],['prompt',null]])window[k]=m=>{__asked.push(k+': '+m);return v};window.open=u=>{__asked.push('open '+u);return null};
window.__first=null;const look=()=>{const e=document.querySelector('#main .conc h1, #main .story h1');if(e&&e.textContent.trim()&&e.offsetWidth)__first??=performance.now();else requestAnimationFrame(look)};requestAnimationFrame(look)}`;
const INPAGE = `(()=>{
  const seen=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&e.checkVisibility({visibilityProperty:true})};
  const name=e=>(e.getAttribute('aria-label')||e.innerText||e.value||e.className||e.tagName).toString().replace(/\\s+/g,' ').trim().slice(0,40);
  const kind=e=>e.tagName==='SUMMARY'?'펼침':e.dataset.action?'action:'+e.dataset.action+(/^(page|jump|mode|vote|pick|market-period|kospi-period)$/.test(e.dataset.action)?':'+e.dataset.value:''):e.dataset.act?'act:'+e.dataset.act:e.dataset.star?'별표':'기타:'+String(e.className).split(' ')[0];
  window.__K={seen,name,kind,
    list:(root,cap)=>{const n={},L=[...document.querySelectorAll(root+' button,'+root+' summary')].filter(e=>seen(e)&&!e.disabled);window.__list=L;return L.map((e,i)=>({i,k:kind(e),n:name(e)})).filter(x=>(n[x.k]=(n[x.k]||0)+1)<=cap)},
    wide:w=>{const out=[];if(document.documentElement.scrollWidth>w)out.push('화면 전체가 '+document.documentElement.scrollWidth+'로 넓어짐');
      for(const e of document.querySelectorAll('#approot *')){if(!seen(e)||e.closest('svg')&&e.tagName!=='svg')continue;const r=e.getBoundingClientRect();if(r.right<=w+1&&r.left>=-1)continue;let p=e.parentElement,ok=false;for(;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(s.overflowX)&&q.right<=w+1&&q.left>=-1){ok=true;break}}if(!ok&&!out.some(x=>x.endsWith(name(e))))out.push(e.tagName.toLowerCase()+'.'+String(e.className.baseVal??e.className).split(' ')[0]+' '+Math.round(r.left)+'~'+Math.round(r.right)+' '+name(e))}return out.length?[out.slice(0,2).join(', ')]:[]},
    junk:()=>[...new Set((document.querySelector('#approot').innerText.match(/.{0,20}(undefined|NaN|\\[object |Infinity).{0,20}/g)||[]))].slice(0,5),
    state:()=>{const d=document.querySelector('#dialog');return [location.hash,Math.round(scrollY),d.open,d.open?document.querySelector('#dialogtitle').textContent:'',__asked.length,__writes.length,__invoked.length,__mut].join('|')},
  };
  window.__mut=0;new MutationObserver(L=>{for(const m of L)if(!(m.type==='attributes'&&/^(style|data-plot|aria-value)/.test(m.attributeName)))__mut++}).observe(document.querySelector('#approot'),{subtree:true,childList:true,attributes:true,characterData:true});
})()`;

// 기기에 담긴 것 전부
const SHELF = `new Promise((ok,no)=>{const q=indexedDB.open('v2',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onerror=()=>no(q.error);q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').getAll();g.onsuccess=()=>{q.result.close();ok(JSON.stringify(g.result))}}})`;

export async function run({ root = REPO, shots = null, only = null } = {}) {
  const bad = [], facts = {}, fail = (where, what) => bad.push(`[${where}] ${what}`), P = fs.existsSync(PLAN) ? plan(fs.readFileSync(PLAN, 'utf8')) : null; if (!P) facts['칸과 순서'] = '화면기획서가 없어 못 봄';
  const web = await serve(path.resolve(root)), B = await launch().catch(e => { web.close(); throw e; }), OUT = outside();
  const fakeOf = (scene, more = {}) => `(${fakeClient})(${JSON.stringify({ db: tables(scene), out: OUT, opt: { ...SCENES[scene], ...more } })})`;
  async function view(scene, width, hash = '') {
    const opt = SCENES[scene], page = await open(B, { url: web.url, width, height: width < 600 ? 844 : 900, first: clock(opt.now), fake: fakeOf(scene) });
    page.name = `${scene} ${width}`; await page.go(`${web.url}/v2/app.html${hash}`); await page.until('window.__first!=null||document.querySelector("#main")?.textContent.includes("불러오지 못했습니다")', 8000, '첫 글').catch(() => {});
    page.first = await page.ev('window.__first'); if (page.first == null) fail(page.name, '8초가 지나도 첫 글이 안 나옴');
    await page.ev(INPAGE); return page;
  }
  const settled = p => p.until('!document.querySelector("#main").textContent.includes("불러오는 중")', 8000, '나머지 자료').catch(e => fail(p.name, e.message));
  const snap = async (p, n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.shot(path.join(shots, `${p.name.replace(' ', '_')}_${n}.png`)); } };
  const clean = async (p, where) => { for (const x of await p.ev('__K.junk()')) fail(where, `깨진 글자: ${x}`); };
  const close = async p => { for (const e of new Set(p.log.errors)) fail(p.name, `화면 오류: ${e}`); for (const u of new Set(p.log.leaks)) fail(p.name, `가짜 자료로 막히지 않은 바깥 주소: ${u}`); await p.close(); };
  // 맥이 바쁜 때의 한 번으로 떨어뜨리지 않는다: 늦으면 두 번까지 더 열어 가장 빠른 것으로 본다
  const quick = async (p, scene, width) => { const where = p.name; for (let k = 0; k < 2 && p.first > FIRST_MS; k++) { const q = await view(scene, width); await q.close(); if (q.first) p.first = Math.min(p.first, q.first); } if (p.first > FIRST_MS) fail(where, `첫 글이 ${(p.first / 1000).toFixed(1)}초(합격선 ${FIRST_MS / 1000}초)`); facts[`첫 글 ${where}`] = `${(p.first / 1000).toFixed(2)}초`; };

  // 접힌 칸까지 펼쳐 단추를 실제 자리에서 누르고 무엇이라도 바뀌나 본다. 같은 일을 하는 단추가 줄지어 있으면 앞의 둘만. 못 누른 단추는 세어 적는다
  async function press(p, where, box = '#approot', skip = /^$/) {
    await unfold(p); const L = (await p.ev(`__K.list(${JSON.stringify(box)},2)`)).filter(x => !skip.test(x.k)); let n = 0;
    for (const x of L) {
      await p.ev('document.querySelectorAll("#main details:not([open])").forEach(d=>{d.open=true})'); let at = null; for (let k = 0; k < 12 && !at; k++) { if (k) await sleep(50); at = await p.ev(`(()=>{const L=__K.list(${JSON.stringify(box)},2).filter(x=>x.k===${JSON.stringify(x.k)}&&x.n===${JSON.stringify(x.n)}),e=L.length&&__list[L[0].i];if(!e)return null;if(e.getAttribute('aria-current')||e.getAttribute('aria-pressed')==='true'||e.classList.contains('on')&&!e.dataset.star)return 'on';e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect(),X=r.left+r.width/2,Y=r.top+r.height/2,t=document.elementFromPoint(X,Y);return {X,Y,hit:e===t||e.contains(t),by:t?__K.name(t):'화면 밖'}})()`); }
      if (at === 'on') continue; if (!at) { (facts['사라져서 못 누른 단추'] ||= []).push(`${where} ‘${x.n}’`); continue; } n++; if (!at.hit) { fail(where, `‘${x.n}’ 단추를 ${at.by}이(가) 가려 누를 수 없음`); continue; }
      const was = await p.ev('__K.state()'), errs = p.log.errors.length; await p.click(at.X, at.Y); let moved = false; for (let i = 0; i < 16 && !moved; i++) { moved = await p.ev('__K.state()') !== was; if (!moved) await sleep(25); }
      if (!moved) fail(where, `‘${x.n}’ 단추를 눌러도 아무 일이 없음`); if (p.log.errors.length > errs) fail(where, `‘${x.n}’ 단추를 누르니 오류: ${p.log.errors.at(-1)}`);
      if (x.k !== 'action:close') await p.ev(`(()=>{const d=document.querySelector('#dialog');if(d.open&&!${JSON.stringify(box)}.includes('dialog'))d.close()})()`);
      if (/^action:page/.test(x.k)) break;
    }
    return n;
  }
  const unfold = p => p.ev(`(async()=>{for(let k=0;k<3;k++){document.querySelectorAll('#approot details:not([open])').forEach(d=>d.open=true);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}})()`);
  const toPage = async (p, i) => { await p.ev(`document.querySelector('#nav [data-value="${i}"]').click()`); await sleep(60); };
  // 칸의 이름은 제목이나 차례 메뉴 둘 중 하나가 기획서와 같으면 된다
  async function layout(p, want, where) {
    const got = await p.ev(`(()=>{const m=Object.fromEntries([...document.querySelectorAll('#menu button')].map(b=>[b.dataset.value,b.innerText.trim()]));return {menu:Object.keys(m),box:[...document.querySelectorAll('#main section[id]')].filter(__K.seen).map(s=>({id:s.id,n:[...new Set([m[s.id],s.querySelector('.kicker,h2')?.innerText.trim()].filter(Boolean))]}))}})()`);
    const say = got.box.map(x => x.n[0] || x.id); if (got.box.length !== want.length || want.some((w, i) => !got.box[i]?.n.includes(w))) fail(where, `칸과 순서가 기획서와 다름\n    기획서: ${want.join(' · ')}\n    화면:   ${say.join(' · ')}`);
    if (got.menu.join() !== got.box.map(x => x.id).join()) fail(where, `차례 메뉴와 칸이 어긋남: ${got.menu.join(' · ')}`);
  }

  const T = {
    async 평일() {
      const p = await view('day', WIDE); if (p.first == null) return close(p); await quick(p, 'day', WIDE); await settled(p); await snap(p, '전략');
      if (P) {
        await layout(p, P.day, p.name); const at = await p.ev(`({nav:[...document.querySelectorAll('#nav button')].map(b=>b.innerText.trim()),pop:[...document.querySelectorAll('#utility button')].map(b=>b.innerText.replace(/[\\d\\s]/g,'')),charts:[...document.querySelectorAll('#market h3,#market h4')].map(x=>x.innerText.trim())})`);
        if (at.nav.join() !== P.pages.join()) fail(p.name, `페이지가 기획서와 다름: ${at.nav.join(' · ')}`); if (at.pop.join() !== P.popups.join()) fail(p.name, `오른쪽 위 단추가 기획서와 다름: ${at.pop.join(' · ')}`);
        const key = s => s.replace(/\(.*?\)|연환산 매출|[\s,·$]/g, ''), miss = P.charts.slice(0, 9).filter((c, i) => !key(at.charts[i] || '').includes(key(c).replace('ARR', ''))); if (miss.length) fail(p.name, `시장 자료의 차트나 순서가 기획서와 다름: ${miss.join(', ')}\n    화면: ${at.charts.slice(0, 9).join(' · ')}`);
      }
      facts['누른 단추'] = 0;
      for (let i = 0; i < 5; i++) {
        const where = `${p.name} ${P?.pages[i] || i}`; await toPage(p, i); facts['누른 단추'] += await press(p, where, '#main') + await press(p, where, '#menuwrap'); await clean(p, where); await snap(p, `${i}쪽`);
      }
      // 맨 위 줄: 페이지 다섯, 뒤로 가기, 팝업 셋
      await toPage(p, 0);
      for (const i of [1, 2, 3, 4, 0]) { const c = await p.ev(`(()=>{const e=document.querySelector('#nav [data-value="${i}"]'),r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`); await p.click(...c); await sleep(60); facts['누른 단추']++; if (await p.ev('V2App.state().page') !== i) fail(p.name, `페이지 단추 ‘${P?.pages[i] || i}’을(를) 눌러도 넘어가지 않음`); }
      await p.ev('history.back()'); await sleep(200); if (await p.ev('window.V2App?.state().page') !== 4) { fail(p.name, '뒤로 가기를 해도 앞 페이지로 돌아가지 않음'); return close(p); }
      await toPage(p, 0);
      for (const a of ['rebut', 'check', 'backup']) {
        const c = await p.ev(`(()=>{const e=document.querySelector('#utility [data-action="${a}"]'),r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`); await p.click(...c); await sleep(60); facts['누른 단추']++;
        if (!await p.ev('document.querySelector("#dialog").open')) { fail(p.name, `${a} 팝업이 열리지 않음`); continue; }
        facts['누른 단추'] += await press(p, `${p.name} ${a} 팝업`, '#dialog', /^action:close/); await clean(p, `${p.name} ${a} 팝업`); await p.ev('document.querySelector("#dialog .close")?.click()'); if (await p.ev('document.querySelector("#dialog").open')) fail(p.name, `${a} 팝업이 닫히지 않음`);
      }
      // 새로 고쳐도 보던 페이지
      await toPage(p, 2); await p.ev('location.reload()').catch(() => {}); await sleep(300); await p.until('window.V2App&&V2App.state().page===2', 4000).catch(() => fail(p.name, '새로 고치면 보던 페이지를 잃음')); await close(p);
    },
    async 켜둔화면() {
      const p = await view('day', WIDE); if (p.first == null) return close(p); p.name = '켜 둔 화면'; await settled(p); await p.until('loadedAt>0', 8000, '첫 불러오기');
      const memo = () => p.ev('__db.study_notes.find(x=>x.id==="op_memo").content'); await p.ev('document.querySelector("#memo").focus()'); await p.S('Input.insertText', { text: ' 덧붙인 글' }); await p.until('__db.study_notes.find(x=>x.id==="op_memo").content.includes("덧붙인 글")', 3000).catch(() => fail(p.name, '메모를 써도 저장되지 않음'));
      // 새 글을 받는 사이에 쓰기 시작한다: 쓰는 동안은 화면도 커서도 그대로, 쓰기를 마치면 쓴 글을 지닌 채 새 글로 바뀐다
      const fresh = 'document.querySelector("#main").textContent.includes("새로 나온 조건")'; await p.ev('document.activeElement.blur()'); await p.until('!V2App.dirty()', 4000, '메모 저장');
      await p.ev('(()=>{const c=JSON.parse(JSON.stringify(__db.v2_calls[0]));c.id="new";c.for_date="2027-01-05";c.audit.lines[1][1]="새로 나온 조건";__db.v2_calls.unshift(c);__jump(864e5);document.dispatchEvent(new Event("visibilitychange"))})()');
      await p.ev('document.querySelector("#memo").focus()'); await p.S('Input.insertText', { text: ' 쓰는 중' }); await sleep(2500);
      if (await p.ev(fresh) || await p.ev('document.activeElement?.id') !== 'memo') fail(p.name, '메모를 쓰는 중에 화면이 바뀌어 커서를 잃음');
      await p.ev('document.activeElement.blur()'); await p.until(fresh, 4000).catch(() => fail(p.name, '새 글이 나와도 켜 둔 화면이 바뀌지 않음')); await sleep(300);
      if (!(await memo()).includes('쓰는 중') || !await p.ev('document.querySelector("#memo").value.includes("쓰는 중")')) fail(p.name, '새 글로 바뀐 뒤 쓰던 메모를 잃음'); await close(p);
    },
    async 토요일() { const p = await view('sat', WIDE); if (p.first == null) return close(p); await quick(p, 'sat', WIDE); await settled(p); if (P) await layout(p, P.sat, p.name); facts['누른 단추'] = (facts['누른 단추'] || 0) + await press(p, p.name, '#main'); await clean(p, p.name); await snap(p, '토요일'); await close(p); },
    async 오늘글없음() {
      const p = await view('none', WIDE); if (p.first == null) return close(p); await settled(p); const t = await p.ev('(()=>{const e=document.querySelector("#notice");return e&&__K.seen(e)?e.innerText:""})()'), k = await p.ev('document.querySelector("#main .kicker")?.innerText||""');
      if (!/오늘 글이 없다/.test(t)) fail(p.name, '오늘 글이 없는데 알림이 없음'); if (/^오늘의 결론/.test(k)) fail(p.name, '지난 글을 ‘오늘의 결론’이라고 보임'); await snap(p, '알림'); await close(p);
    },
    async 늦은자료() {
      const p = await view('slow', WIDE); if (p.first == null) return close(p); await quick(p, 'slow', WIDE); await p.until('document.querySelector(".failline")?.textContent.includes("research_reports")', 5000).catch(() => fail(p.name, '못 받은 자료의 이름을 화면에 적지 않음'));
      if (!await p.ev('document.querySelector("#sectors")&&!document.querySelector("#sectors").textContent.includes("불러오는 중")')) fail(p.name, '바깥 자료 하나가 늦으면 섹터까지 안 나옴'); await close(p);
    },
    // 어제 본 기기로 오늘 다시 연다: 지난 글이 바로 나오되 오늘 것이라고 하지 않고, 새 글로 바뀐다. 기기에 내 글을 남기지 않고, 로그인이 풀리면 지난 글도 지운다
    async 다시열기() {
      const p = await view('none', PHONE); if (p.first == null) return close(p); p.name = '다시 열기'; await settled(p); await sleep(200);
      if (/지어낸 내 메모|지어낸 노트|"v":"(yes|no|dk)"/.test(await p.ev(SHELF))) fail(p.name, '메모, 노트, 내 답이 기기에 남음');
      let turn = 0; const again = async (...a) => { p.swap(fakeOf(...a)); await p.go(`${web.url}/v2/app.html?n=${++turn}`); await sleep(150); };
      let best = Infinity; for (let k = 0; k < 3 && best > AGAIN_MS; k++) {
        await again('day', { auth: 600 }); await p.until('window.__first!=null', 8000).catch(() => {}); const at = await p.ev('({ms:window.__first,k:document.querySelector("#main .kicker")?.innerText,n:document.querySelector("#notice")?.innerText,busy:document.querySelector("#main").innerText.trim()==="불러오는 중"})'); if (at.ms == null) break; best = Math.min(best, at.ms);
        if (!k) { if (/^오늘의 결론/.test(at.k)) fail(p.name, '지난 글을 오늘의 결론이라고 보임'); if (!/확인하는 중/.test(at.n || '')) fail(p.name, `새 글을 확인하는 동안의 표시가 없음: ${at.n}`); }
        await p.until('/^오늘의 결론/.test(document.querySelector("#main .kicker")?.innerText)&&!document.querySelector("#notice").innerText', 6000).catch(() => fail(p.name, '오늘 글로 바뀌지 않음')); await settled(p);
      }
      facts['첫 글 다시 열기'] = `${(best / 1000).toFixed(2)}초`; if (!(best <= AGAIN_MS)) fail(p.name, `첫 글이 ${(best / 1000).toFixed(1)}초(합격선 ${AGAIN_MS / 1000}초)`);
      if (await p.ev('document.querySelector("#memo").value') !== '지어낸 내 메모' || await p.ev('document.querySelector("#memo").disabled')) fail(p.name, '다시 열면 메모를 못 씀');
      await again('day', { out: true }); await p.until('!document.querySelector("#auth").hidden', 4000).catch(() => fail(p.name, '로그인이 풀렸는데 로그인 칸이 안 나옴')); await sleep(300); if ((await p.ev(SHELF)).length > 2 || await p.ev('!!document.querySelector("#main .conc")')) fail(p.name, '로그인이 풀렸는데 지난 글이 남음'); await close(p);
    },
    // 자료가 나눠 와도 깜빡이지 않는다: 먼저 그린 칸을 지우고 다시 그리지 않으면서, 처음부터 그린 것과 같은 화면이 된다(1/2 사용자)
    async 이어그리기() {
      for (const scene of ['sat', 'day']) {
        const p = await view(scene, PHONE); if (p.first == null) { await close(p); continue; } const done = () => p.until('loadedAt>0', 8000, '다 불러오기'), paths = []; await done();
        for (let i = 0; i < 5; i++) { await toPage(p, i); paths.push(await p.ev('location.hash')); }
        for (let i = 0; i < (scene === 'day' ? 5 : 1); i++) {
          const where = `${p.name} ${P?.pages[i] || i} 다시 열기`; p.swap(fakeOf(scene, { later: 36e5 * (i + 1) })); await p.go(`${web.url}/v2/app.html?n=${i}${paths[i]}`); await p.until('window.V2App&&document.querySelector("#main")?.offsetWidth&&!document.querySelector("#main>.empty")', 8000, where).catch(() => {});
          await p.ev('window.__was=[...document.querySelectorAll("#main>*, #main h1, #main h2, #main .kicker")].filter(e=>e.offsetWidth)'); if (i === 0) { const busy = await p.ev('[...document.querySelectorAll("#approot *")].filter(e=>!e.children.length&&/불러오는 중/.test(e.textContent)&&e.checkVisibility({visibilityProperty:true})&&e.getBoundingClientRect().top<innerHeight).map(e=>e.id||e.className||e.tagName)'); if (busy.length) fail(where, `담아 둔 글이 있는데 첫 화면에 ‘불러오는 중’이 보임: ${busy.join(', ')}`); }
          await done(); await sleep(150); await p.ev('window.__K2=e=>e.checkVisibility()'); const lost = await p.ev('__was.filter(e=>!e.isConnected).map(e=>(e.id||e.textContent).trim().slice(0,20))'); if (lost.length) fail(where, `그린 칸을 지우고 다시 그려 깜빡임: ${lost.slice(0, 4).join(' · ')}`);
          const text = 'document.querySelector("#main").innerText.replace(/\\s+/g," ")+[...document.querySelectorAll("#main .plot")].filter(__K2).flatMap(e=>[...e.querySelectorAll("path")].map(x=>x.getAttribute("d"))).join(" ")', now = await p.ev(text); await toPage(p, i ? 0 : 1); await toPage(p, i); const anew = await p.ev(text); if (now !== anew) { let k = 0; while (now[k] === anew[k]) k++; fail(where, `이어 그린 화면이 새로 그린 것과 다름: ‘${now.slice(Math.max(0, k - 15), k + 30)}’ / ‘${anew.slice(Math.max(0, k - 15), k + 30)}’`); }
        }
        await close(p);
      }
    },
    async 일년치() { const p = await view('year', WIDE); if (p.first != null) await quick(p, 'year', WIDE); await close(p); },
    async 휴대폰() {
      for (const scene of ['day', 'sat']) {
        const p = await view(scene, PHONE); if (p.first == null) { await close(p); continue; } if (scene === 'day') await quick(p, 'day', PHONE); await settled(p);
        for (let i = 0; i < (scene === 'day' ? 5 : 1); i++) {
          const where = `${p.name} ${P?.pages[i] || i}`; if (scene === 'day') await toPage(p, i); facts[`길이 ${where}`] = await p.ev('(document.documentElement.scrollHeight/innerHeight).toFixed(1)+"화면"');
          const small = await p.ev(`(()=>{const L=[...document.querySelectorAll('#main button,#main summary')].filter(__K.seen).map(e=>[Math.round(Math.min(e.getBoundingClientRect().width,e.getBoundingClientRect().height)),__K.name(e)]).filter(x=>x[0]<32).sort((a,b)=>a[0]-b[0]);return L.length?L.length+'개, 가장 작은 것 '+L[0][0]+'px ‘'+L[0][1]+'’':''})()`); if (small) facts[`32px보다 작은 단추 ${where}`] = small;
          for (const x of await p.ev(`__K.wide(${PHONE})`)) fail(where, `옆으로 넘침: ${x}`); await unfold(p); for (const x of await p.ev(`__K.wide(${PHONE})`)) fail(`${where} 펼침`, `옆으로 넘침: ${x}`); await clean(p, `${where} 펼침`); await snap(p, `${i}쪽_펼침`);
        }
        // 아래로 내려도 맨 위 줄과 차례가 모두 보이나(1/2 사용자). 차례로 간 칸이 그 밑에 가리지 않나
        await p.ev('document.querySelectorAll("#main details[open]").forEach(d=>d.open=false)');
        for (let i = 0; i < (scene === 'day' ? 5 : 1); i++) {
          const where = `${p.name} ${P?.pages[i] || i}`; if (scene === 'day') await toPage(p, i); await p.ev('scrollTo({top:700,behavior:"instant"})'); await sleep(80); if (!await p.ev('scrollY>150')) continue;
          const gone = await p.ev(`[...document.querySelectorAll('#nav button,#utility button')].filter(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !(e===t||e.contains(t))}).map(e=>e.innerText.replace(/\\s+/g,' ').trim())`); if (gone.length) fail(where, `아래로 내리면 맨 위 단추가 안 보임: ${gone.join(' · ')}`);
          const bar = 'Math.max(document.querySelector(".top").getBoundingClientRect().bottom,document.querySelector("#menuwrap").hidden?0:document.querySelector("#menuwrap").getBoundingClientRect().bottom)'; facts[`고정된 높이 ${where}`] = await p.ev(`Math.round(${bar})+'px(화면의 '+Math.round(${bar}/innerHeight*100)+'%)'`);
          const under = await p.ev(`(async()=>{const out=[];for(const b of document.querySelectorAll('#menu button')){b.click();await new Promise(r=>setTimeout(r,40));if(document.getElementById(b.dataset.value).getBoundingClientRect().top<${bar}-1)out.push(b.innerText)}return out})()`); if (under.length) fail(where, `차례로 간 칸이 메뉴에 가림: ${under.join(' · ')}`);
        }
        // 아이폰은 글자가 16px보다 작은 입력칸을 누르면 화면을 확대하고 되돌리지 않는다
        if (scene === 'day') { const small = new Set(); for (const i of [0, 1, 2, 4]) { await toPage(p, i); if (i === 2) await p.ev('document.querySelector(\'[data-action="cal-add"]\')?.click()'); await sleep(60); for (const x of await p.ev(`[...document.querySelectorAll('input:not([type=checkbox]),textarea,select,[contenteditable=true]')].filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).map(e=>(e.id||e.name||e.className||e.dataset.action||e.tagName)+' '+getComputedStyle(e).fontSize)`)) small.add(x); await p.ev('(()=>{const d=document.querySelector("#dialog");if(d.open)d.close()})()'); } if (small.size) fail(p.name, `누르면 아이폰이 화면을 확대하는 입력칸: ${[...small].slice(0, 12).join(', ')}`); }
        if (scene === 'day') for (const a of ['rebut', 'check', 'backup']) { await p.ev(`document.querySelector('#utility [data-action="${a}"]').click()`); await sleep(60); for (const x of await p.ev(`__K.wide(${PHONE})`)) fail(`${p.name} ${a} 팝업`, `옆으로 넘침: ${x}`); await p.ev('document.querySelector("#dialog").close()'); }
        await close(p);
      }
    },
  };
  if (Object.keys(T).sort().join() !== PARTS.flat().sort().join()) fail('갈래', 'PARTS에 빠졌거나 없는 검사가 있음');
  const time = Date.now(); try { for (const [n, f] of Object.entries(T)) if (!only || only.includes(n)) { const t = Date.now(); try { await f(); } catch (e) { fail(n, `검사가 끝까지 못 감: ${e.message}`); } facts[`걸린 시간 ${n}`] = `${((Date.now() - t) / 1000).toFixed(1)}초`; } } finally { await B.quit(); web.close(); }
  facts['걸린 시간'] = `${((Date.now() - time) / 1000).toFixed(1)}초`; return { bad: [...new Set(bad)], facts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; }, r = await run({ root: arg('--root'), shots: arg('--shots'), only: arg('--only')?.split(',') });
  for (const [k, v] of Object.entries(r.facts)) console.log(`${k}: ${v}`); console.log(r.bad.length ? `\n불합격 ${r.bad.length}건\n${r.bad.join('\n')}` : '\n합격'); process.exit(r.bad.length ? 1 : 0);
}
