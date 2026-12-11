// 4 종목과 섹터 1층 '어장' 그리기 (시안 docs/구성안/2026-12-10_어장_시안.html, 사용자 12/10 확정)
// 계산은 fish-core.js(FishCore.build 결과). 스타일은 index.html의 '.fs-*' 묶음.
// 옆에서 본 바다(canvas 2D): 수심 = 차트, 가로 = 수급, 크기 = 핫이슈, 색 = 차트 추세(한국식 상승 빨강, 하락 파랑), 진하기 = 시총, 팔딱 = 기세.
// 이름은 금색 상자 안(차트와 수급 60 이상: 명당은 금색, 핫이슈만 모자라면 흰색), 팔딱, 내 관심종목(★), 신규 상장, 합계 상위 12에만.
// 물고기를 누르면 그 자리에 창(관심종목 추가/빼기, 주봉 차트 보기). 주봉 차트는 data/fish_wk.json을 처음 열 때 읽는다.
// mount(el, model, {onStar(f), loadWk()})는 다시 그릴 때마다 불러도 된다: 탭, 투망, 고른 물고기, 열린 창은 ST에 남는다.
(function (root) {
  const FC = root.FishCore;
  const ST = { mk: 'kr', net: '전체', sel: null, pop: false, modal: null };
  let I = null, loop = false;  // 지금 그리는 바다(한 번에 하나)

  const $c = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const md = s => (s ? `${+String(s).slice(4, 6)}/${+String(s).slice(6, 8)}` : '');
  const capTxt = c => (c >= 10000 ? `${(c / 10000).toFixed(c >= 100000 ? 0 : 1)}조` : `${Math.round(c).toLocaleString()}억`);
  const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  const secName = f => (f.sub ? `${f.sec} › ${f.sub}` : f.sec);
  const fmt = x => (x >= 1000 ? Math.round(x).toLocaleString() : (+x).toFixed(2));

  // 색: 차트 추세(상승 빨강, 하락 파랑, 가운데 회색) + 진하기 = 시총
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const RED = [232, 52, 60], BLUE = [48, 120, 240], GREY = [150, 160, 180], WHITE = [236, 240, 248], DARK = [40, 10, 20];
  const hue = x => (x >= 55 ? RED : x <= 45 ? BLUE : GREY);
  const capT = c => Math.max(0, Math.min(1, (Math.log10(Math.max(c, 1)) - 3.48) / (6.5 - 3.48)));
  const fishColor = f => { const t = capT(f.cap); return mix(mix(hue(f.x), WHITE, (1 - t) * 0.62), DARK, t * 0.18); };

  // 눈금: 가운데(40~80)를 넓힌 꺾은선
  const H = 640, L = 76, R = 24, TOP = 34, BOT = H - 56, ZONE = 60;
  const PX = [[0, 0], [25, 0.1], [50, 0.34], [60, 0.5], [75, 0.76], [100, 1]], PY = [[0, 0], [25, 0.12], [50, 0.38], [60, 0.55], [75, 0.8], [100, 1]];
  const pwl = (T, s) => { s = Math.max(T[0][0], Math.min(T[T.length - 1][0], s)); for (let k = 1; k < T.length; k++) if (s <= T[k][0]) { const [a, fa] = T[k - 1], [b, fb] = T[k]; return fa + (fb - fa) * (s - a) / (b - a); } return 1; };
  const lenOf = f => 0.64 * Math.max(20, Math.min(84, 20 + (f.z - 35) / 65 * 64));  // 사용자 12/10 20% 줄임, 12/11 다시 20% 줄임
  const FONT = '700 10.8px Pretendard Variable, Pretendard, sans-serif';            // 사용자 12/10: 12px에서 10% 줄임
  // 이름표 빈자리 찾기: 제자리에서 가까운 순서의 후보(4px 간격, 가로 ±240, 세로 ±200)
  const OFFS = []; for (let dy = -200; dy <= 200; dy += 4) for (let dx = -240; dx <= 240; dx += 4) OFFS.push([dx, dy]);
  OFFS.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]));
  const labelOf = (f, mk) => (f.fav ? '★ ' : '') + (mk === 'us' ? f.c : f.n) + (f.new ? ' · 신규' : '');

  function mount(el, model, opts) {
    if (!el || !model) return;
    if (I) { I.ro?.disconnect(); I.io?.disconnect(); }
    const D = () => model[ST.mk] || { fish: [], asof: {} };
    el.innerHTML = '';
    const sea = $c('div', 'fs-sea');
    const bar = $c('div', 'fs-bar', `<b class="fs-ti">어장</b>
      <span class="fs-tabs"><button data-m="kr">국내 바다</button><button data-m="us">미국 바다</button></span>
      <input class="fs-q" list="fsNames" placeholder="종목 이름"><datalist id="fsNames"></datalist>
      <button class="fs-b go" data-a="fish">낚시하기</button><select class="fs-net"></select>
      <button class="fs-b" data-a="my">★ 내 종목만</button><span class="fs-sp"></span><span class="fs-asof"></span>`);
    const ocean = $c('div', 'fs-ocean'), cv = $c('canvas'), tip = $c('div', 'fs-tip'), pop = $c('div', 'fs-pop');
    ocean.append(cv, tip, pop);
    const lg = $c('div', 'fs-lg', `<span><b>수심 = 차트</b>수면 쪽 상승 추세</span><span><b>가로 = 수급</b>오른쪽 돈이 들어옴</span><span><b>크기 = 핫이슈</b>클수록 뜨거움</span>
      <span><b>색 = 차트 추세</b><i style="background:${rgb(RED)}"></i>상승 <i style="background:${rgb(GREY)}"></i>중립 <i style="background:${rgb(BLUE)}"></i>하락</span>
      <span><b>진하기 = 시총</b><i style="background:${rgb(mix(RED, WHITE, 0.62))}"></i>소형 <i style="background:${rgb(mix(RED, DARK, 0.18))}"></i>대형</span>
      <span><b>팔딱</b>기세(5일 새 차트·수급, 핫이슈 급등, 거래량 폭발)</span>`);
    sea.append(bar, ocean, lg); el.append(sea);
    const ctx = cv.getContext('2d'), q = bar.querySelector('.fs-q'), netSel = bar.querySelector('.fs-net'), myBtn = bar.querySelector('[data-a=my]');
    const me = I = { ro: null, io: null, visible: true, W: 0, dpr: 1, bg: null, fish: [], labels: new Set(), hov: null, ctx, cv, ocean, model };
    const X = s => L + pwl(PX, s) * (me.W - L - R), Y = s => BOT - pwl(PY, s) * (BOT - TOP);

    function shown(o) {
      if (!o.f.show) return false;
      if (ST.net === '★') return o.f.fav;
      if (ST.net === '전체') return true;
      const [s, sub] = ST.net.split(' › ');
      return o.f.sec === s && (!sub || o.f.sub === sub);
    }
    function pickLabels() {
      me.labels = new Set();
      const vis = me.fish.filter(o => o.show);
      if (ST.net !== '전체') { vis.forEach(o => me.labels.add(o.i)); return; }
      vis.forEach(o => { if (FC.inBox(o.f) || FC.isHot(o.f) || o.f.fav || o.f.new) me.labels.add(o.i); });
      [...vis].sort((a, b) => (b.f.x + b.f.y + b.f.z) - (a.f.x + a.f.y + a.f.z)).slice(0, 12).forEach(o => me.labels.add(o.i));
    }
    function layout() {
      ctx.font = FONT;
      me.fish.forEach(o => { o.show = shown(o); o.tx = X(o.f.y); o.ty = Y(o.f.x); o.ax = o.tx; o.ay = o.ty; o.lw = ctx.measureText(o.label).width + 6; });
      pickLabels();
      const lab = me.fish.filter(o => o.show && me.labels.has(o.i));
      // 이름 붙은 물고기는 중요한 것(명당, 세 축 합)부터 제자리에서 가장 가까운 빈자리에 놓는다(12/11: 서로 밀어내기는 명당 구석에서 벽에 막혀 겹쳤음).
      // 칸은 이름표 폭과 헤엄 폭(좌우 3~10px)까지 잡는다. 옮겨진 물고기는 고르거나 마우스를 올리면 제자리에 점과 선(frame)
      const ext = o => ({ hw: Math.max(o.len / 2, o.lw / 2) + 6 + 7 * (o.f.pw || 0), up: o.len * 0.17 + 3, dn: o.len * 0.17 + 17.5 });
      const placed = [];
      const hit = (e, x, y) => placed.some(p => Math.abs(x - p.ax) < e.hw + p.e.hw && y - e.up < p.ay + p.e.dn && p.ay - p.e.up < y + e.dn);
      [...lab].sort((a, b) => (FC.inZone(b.f) - FC.inZone(a.f)) || ((b.f.x + b.f.y + b.f.z) - (a.f.x + a.f.y + a.f.z))).forEach(o => {
        const e = o.e = ext(o), x0 = L + e.hw, x1 = me.W - R - e.hw, y0 = TOP - 6 + e.up, y1 = BOT + 4;
        const cx = Math.max(x0, Math.min(x1, o.tx)), cy = Math.max(y0, Math.min(y1, o.ty));
        // 명당 상자(차트와 수급 60 이상) 안팎은 바꾸지 않는다: 같은 쪽 빈자리가 없을 때만 넘어간다
        const zx = X(ZONE), zy = Y(ZONE), side = (x, y) => x >= zx && y <= zy, mine = FC.inBox(o.f);
        const ok = (dx, dy, keep) => { const x = cx + dx, y = cy + dy; return x >= x0 && x <= x1 && y >= y0 && y <= y1 && (!keep || side(x, y) === mine) && !hit(e, x, y); };
        const at = OFFS.find(([dx, dy]) => ok(dx, dy, true)) || OFFS.find(([dx, dy]) => ok(dx, dy, false));
        o.ax = cx + (at ? at[0] : 0); o.ay = cy + (at ? at[1] : 0); placed.push(o);
      });
    }
    function drawBg() {
      const W = me.W, c = document.createElement('canvas'); c.width = W * me.dpr; c.height = H * me.dpr; me.bg = c;
      const g = c.getContext('2d'); g.scale(me.dpr, me.dpr);
      let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1a6a98'); gr.addColorStop(0.5, '#0f4a78'); gr.addColorStop(1, '#08223c'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const zx = X(ZONE), zy = Y(ZONE);
      gr = g.createLinearGradient(zx, 0, W, zy); gr.addColorStop(0, 'rgba(242,201,76,.05)'); gr.addColorStop(1, 'rgba(242,201,76,.12)');
      g.fillStyle = gr; g.fillRect(zx, TOP - 22, W - R - zx, zy - TOP + 22);
      g.setLineDash([6, 5]); g.strokeStyle = 'rgba(242,201,76,.75)'; g.lineWidth = 1.3; g.strokeRect(zx, TOP - 22, W - R - zx, zy - TOP + 22); g.setLineDash([]);
      g.font = '800 13px Pretendard Variable, Pretendard, sans-serif'; g.fillStyle = '#f2c94c'; g.textAlign = 'left';
      g.fillText('명당 구역 · 차트와 수급 60 이상 · 금색 이름 = 핫이슈도 60 이상(명당), 흰 이름 = 핫이슈만 모자람', zx + 8, TOP - 8);
      g.fillStyle = 'rgba(8,20,40,.55)'; g.fillRect(0, 0, L - 8, H);
      gr = g.createLinearGradient(0, Y(100), 0, Y(0)); gr.addColorStop(0, rgb(RED)); gr.addColorStop(0.5, rgb(GREY)); gr.addColorStop(1, rgb(BLUE));
      g.fillStyle = gr; g.fillRect(L - 14, Y(100), 4, Y(0) - Y(100));
      g.font = '700 11px Pretendard Variable, Pretendard, sans-serif'; g.textAlign = 'right';
      [[95, '95 상승'], [75, '75'], [60, '60'], [50, '50 중립'], [25, '25'], [5, '5 하락']].forEach(([s, t]) => {
        g.fillStyle = s === 60 ? '#f2c94c' : 'rgba(220,230,245,.85)'; g.fillText(t, L - 18, Y(s) + 4);
        g.strokeStyle = s === 60 ? 'rgba(242,201,76,.25)' : 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(L, Y(s)); g.lineTo(W - R, Y(s)); g.stroke();
      });
      g.save(); g.translate(13, (Y(100) + Y(0)) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.font = '800 12px Pretendard Variable, Pretendard, sans-serif'; g.fillStyle = '#cfe0ff';
      g.fillText('차트 (수심) · 위로 갈수록 상승 추세', 0, 0); g.restore();
      const by = BOT + 24; g.textAlign = 'center'; g.font = '700 11px Pretendard Variable, Pretendard, sans-serif';
      [[0, '0'], [25, '25'], [50, '50 중립'], [60, '60'], [75, '75'], [100, '100']].forEach(([s, t]) => {
        g.fillStyle = s === 60 ? '#f2c94c' : 'rgba(220,230,245,.8)'; g.fillText(t, X(s), by);
        g.strokeStyle = s === 60 ? 'rgba(242,201,76,.25)' : 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(X(s), TOP - 22); g.lineTo(X(s), BOT + 8); g.stroke();
      });
      g.font = '800 12px Pretendard Variable, Pretendard, sans-serif'; g.fillStyle = '#cfe0ff';
      g.fillText('← 돈이 빠짐        수급 (가로)        돈이 들어옴 →', (L + W - R) / 2, by + 18);
    }
    function resize(force) {
      const nw = Math.max(ocean.clientWidth, 980); if (!force && Math.abs(nw - me.W) < 3) return;
      me.W = nw; me.dpr = Math.min(root.devicePixelRatio || 1, 2); cv.width = me.W * me.dpr; cv.height = H * me.dpr; cv.style.width = me.W + 'px'; cv.style.height = H + 'px';
      layout(); drawBg();
    }
    function texts() {
      const a = D().asof || {}, sv = Object.values(model.sectors || {}).filter(v => v.d).sort((x, y) => y.d.localeCompare(x.d)), s = sv[0];
      bar.querySelector('.fs-asof').innerHTML = `<span class="fs-chip">차트 ${md(a.chart)} 종가</span><span class="fs-chip">수급 ${md(a.flow)}</span>` +
        `<span class="fs-chip" title="섹터 점수는 매일 08:30 투자의견의 섹터 판단(없으면 일요일 주간 기록). 종목 재료, 뉴스 급증, 리포트, 채널 급증, 컨센서스 가점은 매일">핫이슈 ${s ? md(s.d) + (s.daily ? ' 섹터 판단' : ' 주간 섹터 판단') + ' + 뉴스, 재료' : '뉴스, 재료 매일'}</span>`;
      [...bar.querySelectorAll('.fs-tabs button')].forEach(b => b.classList.toggle('on', b.dataset.m === ST.mk));
      myBtn.classList.toggle('go', ST.net === '★');
      bar.querySelector('#fsNames').innerHTML = D().fish.filter(f => f.show).map(f => `<option value="${esc(f.n)}">` + (ST.mk === 'us' ? `<option value="${esc(f.c)}">` : '')).join('');
      netSel.innerHTML = ['전체', ...FC.SECS.flatMap(s => (FC.SUBS[s] ? [s, ...FC.SUBS[s].map(k => `${s} › ${k}`)] : [s]))]
        .map(s => `<option value="${esc(s)}"${s === ST.net ? ' selected' : ''}>${s === '전체' ? '섹터 투망: 전체' : FC.ICON[s.split(' › ')[0]] + ' ' + esc(s)}</option>`).join('');
    }
    function build() {
      me.fish = D().fish.map((f, i) => ({ f, i, len: lenOf(f), col: fishColor(f), ph: (i * 2.399) % 6.28, label: labelOf(f, ST.mk) }));
      texts(); resize(true);
    }
    const idxOf = c => me.fish.findIndex(o => o.f.c === c);

    // 그리기
    function drawFish(o, x, y, face, wag, rot, dim) {
      const len = o.len, h = len * 0.34, c = o.col, hl = mix(c, WHITE, 0.5), dk = mix(c, [10, 20, 40], 0.35);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(face, 1); ctx.globalAlpha = dim ? 0.7 : 1;
      if (FC.inZone(o.f)) { ctx.shadowColor = 'rgba(242,201,76,.95)'; ctx.shadowBlur = 14; }
      ctx.save(); ctx.translate(-len * 0.42, 0); ctx.rotate(wag); ctx.fillStyle = rgb(dk); ctx.beginPath();
      ctx.moveTo(4, 0); ctx.lineTo(-len * 0.2, -h * 0.62); ctx.quadraticCurveTo(-len * 0.12, 0, -len * 0.2, h * 0.62); ctx.closePath(); ctx.fill(); ctx.restore();
      const gr = ctx.createLinearGradient(0, -h / 2, 0, h / 2); gr.addColorStop(0, rgb(dk)); gr.addColorStop(0.45, rgb(c)); gr.addColorStop(0.8, rgb(hl)); gr.addColorStop(1, 'rgb(240,244,250)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(len * 0.5, 0); ctx.bezierCurveTo(len * 0.3, -h * 0.62, -len * 0.25, -h * 0.55, -len * 0.44, 0); ctx.bezierCurveTo(-len * 0.25, h * 0.55, len * 0.3, h * 0.62, len * 0.5, 0); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = rgb(dk); ctx.beginPath(); ctx.moveTo(len * 0.05, -h * 0.45); ctx.lineTo(-len * 0.1, -h * 0.85); ctx.lineTo(-len * 0.18, -h * 0.38); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(len * 0.33, -h * 0.08, Math.max(1.6, h * 0.11), 0, 7); ctx.fill();
      ctx.fillStyle = '#0a0f1c'; ctx.beginPath(); ctx.arc(len * 0.34, -h * 0.08, Math.max(0.9, h * 0.06), 0, 7); ctx.fill();
      ctx.restore();
    }
    me.bubbles = [];
    me.frame = (t) => {
      if (!me.visible || document.hidden || !me.bg || !me.cv.isConnected) return;
      const W = me.W; ctx.setTransform(me.dpr, 0, 0, me.dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.drawImage(me.bg, 0, 0, W, H);
      const bb = me.bubbles;
      if (Math.random() < 0.2) bb.push({ x: Math.random() * W, y: H, r: 1 + Math.random() * 2.5, v: 18 + Math.random() * 25 });
      ctx.strokeStyle = 'rgba(200,230,255,.4)'; ctx.lineWidth = 1;
      for (let k = bb.length - 1; k >= 0; k--) { const b = bb[k]; b.y -= b.v / 60; b.x += Math.sin(b.y / 20) * 0.2; if (b.y < 4) { bb.splice(k, 1); continue; } ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.stroke(); }
      const si = ST.sel != null ? idxOf(ST.sel) : -1;
      if (si >= 0 && me.fish[si].show) {
        const o = me.fish[si], px = X(o.f.y5), py = Y(o.f.x5);
        ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(o.cx ?? o.ax, o.cy ?? o.ay); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill(); ctx.font = FONT; ctx.textAlign = 'center'; ctx.fillText('5일 전', px, py - 8);
      }
      me.fish.forEach(o => {  // 빈자리로 옮겨진 물고기는 고르거나 마우스를 올렸을 때만 제자리에 점, 옅은 선(12/11 사용자: 늘 보이는 줄은 어수선)
        if (!o.show || (o.i !== si && o.i !== me.hov) || Math.hypot(o.ax - o.tx, o.ay - o.ty) < 18) return;
        ctx.strokeStyle = 'rgba(220,235,255,.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(o.tx, o.ty); ctx.lineTo(o.cx ?? o.ax, o.cy ?? o.ay); ctx.stroke();
        ctx.fillStyle = 'rgba(220,235,255,.55)'; ctx.beginPath(); ctx.arc(o.tx, o.ty, 2, 0, 7); ctx.fill();
      });
      const order = me.fish.filter(o => o.show).sort((a, b) => (me.labels.has(a.i) - me.labels.has(b.i)) || (b.len - a.len));
      order.forEach(o => {
        const pw = o.f.pw, amp = 3 + 7 * pw, w = 0.35 + 1.4 * pw, s = Math.sin(t * w + o.ph), face = Math.cos(t * w + o.ph) >= 0 ? 1 : -1;
        let x = o.ax + amp * s, y = o.ay + 2.5 * Math.sin(t * 1.3 + o.ph * 2), rot = 0;
        if (FC.isHot(o.f)) { const T = 1.5 - 0.5 * pw, u = ((t + o.ph) % T) / T; if (u < 0.3) { const k = u / 0.3; y -= 16 * Math.sin(Math.PI * k); rot = 0.45 * Math.sin(2 * Math.PI * k) * face; if (Math.random() < 0.25) bb.push({ x, y: y + 6, r: 1.5 + Math.random() * 2, v: 40 }); } }
        o.cx = x; o.cy = y; drawFish(o, x, y, face, (0.25 + 0.3 * pw) * Math.sin(t * (4 + 12 * pw) + o.ph), rot, !me.labels.has(o.i));
      });
      ctx.textAlign = 'center'; ctx.font = FONT; ctx.lineJoin = 'round';
      order.forEach(o => {
        const s = o.i === si || o.i === me.hov; if (!me.labels.has(o.i) && !s) return;
        const ly = o.cy + o.len * 0.17 + 11.7;
        ctx.lineWidth = 3.1; ctx.strokeStyle = 'rgba(5,15,35,.9)'; ctx.strokeText(o.label, o.cx, ly);
        ctx.fillStyle = FC.inZone(o.f) ? '#f2c94c' : s ? '#fff' : 'rgba(235,242,252,.95)'; ctx.fillText(o.label, o.cx, ly);
        if (s) { ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(o.cx, o.cy, o.len * 0.62, o.len * 0.34 + 6, 0, 0, 7); ctx.stroke(); }
      });
    };

    // 고르기와 창
    function hit(e) {
      const b = cv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; let best = null, bd = 1e9;
      me.fish.forEach(o => { if (!o.show || o.cx == null) return; const dx = (mx - o.cx) / (o.len * 0.6 + 4), dy = (my - o.cy - 4) / (o.len * 0.25 + 10), d = dx * dx + dy * dy; const w = me.labels.has(o.i) ? d * 0.8 : d; if (d < 1 && w < bd) { bd = w; best = o.i; } });
      return [best, mx, my];
    }
    function showPop() {
      const k = idxOf(ST.sel); if (k < 0 || !me.fish[k].show) { pop.style.display = 'none'; ST.pop = false; return; }
      const o = me.fish[k], f = o.f;
      pop.innerHTML = `<div class="fs-pn">${f.fav ? '★ ' : ''}${esc(f.n)}${ST.mk === 'us' ? ` <span class="t3">${esc(f.c)}</span>` : ''}${f.new ? ' <span class="fs-chip au">신규</span>' : ''}</div>
        <div class="fs-ps">${esc(secName(f))} · 차트 ${Math.round(f.x)} · 수급 ${Math.round(f.y)} · 핫이슈 ${Math.round(f.z)}${FC.inZone(f) ? ' · <span class="au">명당</span>' : ''}${FC.isHot(f) ? ' · <span class="au">팔딱</span>' : ''}</div>
${whyHot(f)}
        <div class="fs-pb"><button class="fs-add${f.fav ? ' on' : ''}" data-a="fav">${f.fav ? '★ 관심종목 (빼기)' : '☆ 관심종목에 추가'}</button><button class="fs-go2" data-a="chart">주봉 차트 보기</button></div>`;
      pop.style.display = 'block'; ST.pop = true;
      const x = o.cx ?? o.ax, y = o.cy ?? o.ay, w = pop.offsetWidth, h = pop.offsetHeight;
      pop.style.left = Math.max(4, Math.min(me.W - w - 4, x - w / 2)) + 'px';
      pop.style.top = (y - o.len * 0.3 - h - 10 < 4 ? y + o.len * 0.3 + 14 : y - o.len * 0.3 - h - 10) + 'px';
    }
    const hidePop = () => { pop.style.display = 'none'; ST.pop = false; };
    function select(c) {
      ST.sel = c; const k = idxOf(c); if (k < 0) return;
      if (!me.fish[k].show) { ST.net = '전체'; texts(); layout(); }
      ocean.scrollLeft = Math.max(0, me.fish[k].ax - ocean.clientWidth / 2);
    }
    cv.addEventListener('mousemove', e => {
      const [i, mx, my] = hit(e); me.hov = i; cv.style.cursor = i != null ? 'pointer' : 'default';
      if (i == null || (ST.pop && me.fish[i].f.c === ST.sel)) { tip.style.display = 'none'; return; }
      const f = me.fish[i].f; tip.style.display = 'block';
      tip.innerHTML = `<b>${esc(f.n)}</b> <span class="t3">${esc(secName(f))}</span><br>차트 ${Math.round(f.x)} · 수급 ${Math.round(f.y)} · 핫이슈 ${Math.round(f.z)}<br><span class="t3">누르면 관심종목 등록, 주봉 차트</span>`;
      tip.style.left = Math.min(mx + 14, me.W - 220) + 'px'; tip.style.top = (my + 12) + 'px';
    });
    cv.addEventListener('mouseleave', () => { me.hov = null; tip.style.display = 'none'; });
    cv.addEventListener('click', e => { const [i] = hit(e); tip.style.display = 'none'; if (i != null) { ST.sel = me.fish[i].f.c; showPop(); } else { hidePop(); ST.sel = null; } });
    pop.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const k = idxOf(ST.sel); if (k < 0) return; const f = me.fish[k].f;
      if (b.dataset.a === 'fav') { b.disabled = true; opts?.onStar?.(f); } else { hidePop(); openChart(f, opts); }
    });
    bar.addEventListener('click', e => {
      const t = e.target.closest('.fs-tabs button');
      if (t && t.dataset.m !== ST.mk) { ST.mk = t.dataset.m; ST.net = '전체'; ST.sel = null; hidePop(); q.value = ''; build(); ocean.scrollLeft = ocean.scrollWidth; return; }
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'my') { hidePop(); ST.net = ST.net === '★' ? '전체' : '★'; texts(); layout(); }
      if (a === 'fish') fishing();
    });
    netSel.addEventListener('change', () => { ST.net = netSel.value; hidePop(); texts(); layout(); });
    function fishing() {
      const v = q.value.trim().toUpperCase(); if (!v) return;
      const F = D().fish, f = F.find(x => x.n.toUpperCase() === v || x.c === v) || F.find(x => x.n.toUpperCase().includes(v));
      if (!f) return;
      if (!f.show) { alert(`${f.n}은(는) 시총 기준 밖이라 어장에 없어요. 관심종목에 넣으면 보입니다.`); return; }
      select(f.c); setTimeout(showPop, 60);
    }
    q.addEventListener('keydown', e => { if (e.key === 'Enter') fishing(); });

    me.io = new IntersectionObserver(es => { me.visible = es[0].isIntersecting; }); me.io.observe(ocean);
    me.ro = new ResizeObserver(() => resize()); me.ro.observe(ocean);
    const restoring = ST.sel != null;
    build();
    if (restoring) { const k = idxOf(ST.sel); if (k >= 0) ocean.scrollLeft = Math.max(0, me.fish[k].ax - ocean.clientWidth / 2); if (ST.pop) showPop(); }
    else ocean.scrollLeft = ocean.scrollWidth;  // 휴대폰에서는 명당 쪽(오른쪽)부터
    if (ST.modal) { const f = D().fish.find(x => x.c === ST.modal); if (f) modalHead(f); }
    if (!loop) { loop = true; const t0 = performance.now(); const tick = now => { requestAnimationFrame(tick); I?.frame((now - t0) / 1000); }; requestAnimationFrame(tick); }
  }

  // 물고기 창의 핫이슈 근거 한 줄: 섹터 판단 말고 종목에 붙은 것만(재료, 뉴스 급증, 리포트, 채널 급증)
  function whyHot(f) {
    const z = f.zb || {}, a = [];
    if (f.cats?.length) a.push(esc(f.cats[0]));
    if (z.뉴스 > 0) a.push(`뉴스 24시간 ${f.news.n}건(평소 하루 ${f.news.base})`);
    if (z.리포트 > 0 && f.reps?.length) a.push(esc(f.reps[0]));
    if (z.채널 > 0) a.push(`채널 언급 5일 ${f.mc}번(평소 ${Math.round(f.mcBase * 10) / 10})`);
    return a.length ? `<div class="fs-ps2">${a.slice(0, 3).join('<br>')}</div>` : '';
  }

  // ── 주봉 차트 창 (body에 하나) ──
  let MD = null, mF = null, mG = null, mOpts = null;
  function modalEl() {
    if (MD) return MD;
    MD = $c('div', 'fs-modal', `<div class="fs-mbox"><div class="fs-mh"><div><div class="fs-mn"></div><div class="fs-mm"></div></div>
      <div class="fs-mbt"><button class="fs-add" data-a="fav"></button><button class="fs-x" data-a="x">닫기 ✕</button></div></div>
      <div class="fs-mc"><canvas></canvas><div class="fs-mtip"></div><div class="fs-mload t3">주봉 불러오는 중</div></div>
      <div class="fs-mk"><span>주봉 60주</span><span><i style="background:#f2c94c"></i>5주선</span><span><i style="background:#c792ff"></i>20주선</span><span>캔들 빨강 상승, 파랑 하락 · 아래 막대는 거래량</span></div></div>`);
    document.body.append(MD);
    MD.addEventListener('click', e => {
      if (e.target === MD || e.target.closest('[data-a=x]')) return closeChart();
      if (e.target.closest('[data-a=fav]') && mF) { e.target.disabled = true; mOpts?.onStar?.(mF); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeChart(); });
    root.addEventListener('resize', () => { if (MD.classList.contains('on') && mF?._wc) drawWeek(); });
    const wc = MD.querySelector('canvas'), tip = MD.querySelector('.fs-mtip');
    wc.addEventListener('mousemove', e => {
      if (!mG) return; const b = wc.getBoundingClientRect(), mx = e.clientX - b.left, i = Math.floor((mx - mG.PL) / mG.bw);
      if (i < 0 || i >= mG.n) { tip.style.display = 'none'; return; }
      const [d, o, h, l, c] = mG.w[i], pc = i ? mG.w[i - 1][4] : o;
      tip.innerHTML = `<b>20${d.slice(0, 2)}.${+d.slice(2, 4)}.${+d.slice(4, 6)} 주</b> <span style="color:${c >= pc ? '#ff8a8a' : '#7fb0ff'}">${sgn(Math.round((c / pc - 1) * 1000) / 10)}%</span><br>시 ${fmt(o)} · 고 ${fmt(h)} · 저 ${fmt(l)} · 종 ${fmt(c)}<br><span class="t3">5주선 ${mG.m5[i] ? fmt(mG.m5[i]) : '-'} · 20주선 ${mG.m20[i] ? fmt(mG.m20[i]) : '-'}</span>`;
      tip.style.display = 'block'; const x = mG.xi(i); tip.style.left = (x > mG.cw / 2 ? x - tip.offsetWidth - 12 : x + 12) + 'px'; tip.style.top = '10px';
    });
    wc.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    return MD;
  }
  function closeChart() { if (!MD) return; MD.classList.remove('on'); ST.modal = null; mF = null; }
  function modalHead(f) {
    mF = { ...f, _wc: mF?._wc }; const m = modalEl();
    m.querySelector('.fs-mn').innerHTML = `${f.fav ? '★ ' : ''}${esc(f.n)}${f.mk === 'us' ? ` <span class="t3" style="font-size:14px">${esc(f.c)}</span>` : ''}${f.new ? ' <span class="fs-chip au">신규 상장</span>' : ''}`;
    m.querySelector('.fs-mm').innerHTML = `${esc(secName(f))} · 시총 ${capTxt(f.cap)} · 종가 ${fmt(f.px)}${f.mk === 'kr' ? '원' : '달러'} (${sgn(f.chg)}%) · 차트 ${Math.round(f.x)} · 수급 ${Math.round(f.y)} · 핫이슈 ${Math.round(f.z)}` +
      `${FC.inZone(f) ? ' · <span class="au">명당</span>' : ''}${FC.isHot(f) ? ' · <span class="au">팔딱</span>' : ''}`;
    const b = m.querySelector('[data-a=fav]'); b.disabled = false; b.className = 'fs-add' + (f.fav ? ' on' : ''); b.textContent = f.fav ? '★ 관심종목 (빼기)' : '☆ 관심종목에 추가';
  }
  function openChart(f, opts) {
    mOpts = opts; mF = null; ST.modal = f.c; const m = modalEl(); modalHead(f); m.classList.add('on');
    const load = m.querySelector('.fs-mload'), cv = m.querySelector('canvas'); load.style.display = 'block'; load.textContent = '주봉 불러오는 중'; cv.style.visibility = 'hidden';
    Promise.resolve(opts?.loadWk?.()).then(wk => {
      if (!mF || mF.c !== f.c) return;
      const w = wk?.[f.mk]?.[f.c];
      if (!w?.length) { load.textContent = '주봉 자료가 아직 없어요(다음 수집 뒤)'; return; }
      mF._wc = w; load.style.display = 'none'; cv.style.visibility = 'visible'; drawWeek();
    }).catch(() => { load.textContent = '주봉을 못 불러왔어요'; });
  }
  function drawWeek() {
    const wc = MD.querySelector('canvas'), g = wc.getContext('2d'), w = mF._wc, n = w.length;
    const cw = wc.parentElement.clientWidth, ch = Math.min(420, Math.max(280, cw * 0.48)), r = Math.min(root.devicePixelRatio || 1, 2);
    wc.width = cw * r; wc.height = ch * r; wc.style.height = ch + 'px'; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, cw, ch);
    const PL = 8, PR = 64, PT = 8, VH = ch * 0.18, PB = 22, ph = ch - PT - PB - VH - 8;
    const cl = w.map(x => x[4]), maN = k => cl.map((_, i) => (i < k - 1 ? null : cl.slice(i - k + 1, i + 1).reduce((a, b) => a + b, 0) / k)), m5 = maN(5), m20 = maN(20);
    let lo = Math.min(...w.map(x => x[3])), hi = Math.max(...w.map(x => x[2])); const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
    const vx = Math.max(...w.map(x => x[5])) || 1, bw = (cw - PL - PR) / n, xi = i => PL + bw * (i + 0.5), yp = v => PT + (hi - v) / (hi - lo) * ph;
    g.font = '11px Pretendard Variable, Pretendard, sans-serif'; g.textAlign = 'left';
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = yp(v); g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(PL, y); g.lineTo(cw - PR, y); g.stroke(); g.fillStyle = '#7d8aa5'; g.fillText(fmt(v), cw - PR + 6, y + 4); }
    g.textAlign = 'center'; let lastM = '';
    w.forEach((x, i) => { const m = x[0].slice(2, 4); if (m !== lastM && i > 0 && ['01', '04', '07', '10'].includes(m)) { g.fillStyle = '#7d8aa5'; g.fillText((m === '01' ? '20' + x[0].slice(0, 2) + '.' : '') + (+m) + '월', xi(i), ch - 6); g.strokeStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.moveTo(xi(i), PT); g.lineTo(xi(i), ch - PB); g.stroke(); } lastM = m; });
    w.forEach((x, i) => {
      const [, o, h, l, c, v] = x, col = c >= o ? '#ef4452' : '#3d8bfd', X0 = xi(i), bwid = Math.max(1.5, bw * 0.62);
      g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(X0, yp(h)); g.lineTo(X0, yp(l)); g.stroke();
      const y1 = yp(Math.max(o, c)), y2 = yp(Math.min(o, c)); g.fillStyle = col; g.fillRect(X0 - bwid / 2, y1, bwid, Math.max(1, y2 - y1));
      const vh = v / vx * VH; g.globalAlpha = 0.45; g.fillRect(X0 - bwid / 2, ch - PB - vh, bwid, vh); g.globalAlpha = 1;
    });
    const line = (a, col) => { g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); let st = false; a.forEach((v, i) => { if (v == null) return; st ? g.lineTo(xi(i), yp(v)) : g.moveTo(xi(i), yp(v)); st = true; }); g.stroke(); };
    line(m20, '#c792ff'); line(m5, '#f2c94c');
    const lc = cl[n - 1], ly = yp(lc); g.fillStyle = lc >= w[n - 1][1] ? '#ef4452' : '#3d8bfd'; g.fillRect(cw - PR + 2, ly - 9, PR - 4, 18);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '700 11px Pretendard Variable, Pretendard, sans-serif'; g.fillText(fmt(lc), cw - PR + 6, ly + 4);
    mG = { PL, bw, n, cw, m5, m20, xi, w };
  }

  const api = { mount, openChart, state: ST };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FishView = api;
})(this);
