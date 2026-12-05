// 근거 탭 공통 틀 (2 경기와 밸류부터 쓰고, 나머지 탭도 옮길 때 같이 쓴다)
// 층(사용자 정의): 1층 판정 → 2층 근거 요약 카드 → 3층 원래 차트(상세).
//  - 1층 hero: 판정 한 줄(주간의견 grades[no].why, 없으면 자동 문장) + 판단 틀 + 질문 카드 셋 + 늘릴 때/줄일 때 + 그래서
//  - 2층 card: 제목, 판단 틀, 칩, 내용, "뜻"(대시보드 규칙 문장), "그래서"(주간의견이 쓸 때만)
//  - 점검표 checklist: 지표 / 경보선 / 지금 / 판정(양호 초록, 주의 노랑, 경보 빨강). 1번 탭 급락 점검표도 같은 모양
// 스타일은 index.html의 '공통 틀' 묶음(.f-*). 글은 모두 esc를 거친다(화면 글은 숫자와 규칙 문장, 의견 글은 DB).
(function (root) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TONES = ['up', 'dn', 'mid', 'info', 'ph'];
  const tone = t => (TONES.includes(t) ? t : 'mid');
  const chip = (v, t, cls = '') => (v ? `<span class="vchip ${cls} ${tone(t)}">${esc(v)}</span>` : '');
  // SVG 색: 칩(vchip)과 같은 색 계열
  const C = { up: '#34d399', mid: '#fbbf24', dn: '#fb7185', info: '#60a5fa', grey: '#8b95a8', orange: '#f2994a',
    tx: '#e8edf5', tx2: '#a9b4c6', tx3: '#717e94', line: '#1e2a42', line2: '#2a3958', bg: '#0a1020' };

  // 1층 판정 상자
  // o = { head, headSrc, frame(HTML), qs: [질문 카드 HTML] 또는 body(HTML, 탭이 직접 짠 1층), mean(뜻), up, dn, so, links(HTML) }
  function hero(o) {
    const ifs = o.up || o.dn ? `<div class="f-ifs">` +
      (o.up ? `<div class="f-if up"><span class="l">늘릴 때</span><span>${esc(o.up)}</span></div>` : '') +
      (o.dn ? `<div class="f-if dn"><span class="l">줄일 때</span><span>${esc(o.dn)}</span></div>` : '') + '</div>' : '';
    return `<div class="f-hero">` +
      // 판정 한 줄은 금색 띠 상자, 판단 틀 설명은 그 아래 구분선 뒤로 (사용자 12/5: 헷갈리지 않게)
      `<div class="f-headbox"><div class="f-h1">${esc(o.head)}</div>` +
      (o.headSrc ? `<div class="f-src">${esc(o.headSrc)}</div>` : '') + `</div>` +
      (o.frame ? `<div class="f-frame"><span class="f-tag">판단 틀</span>${o.frame}</div>` : '') +
      (o.qs ? `<div class="f-q3">${o.qs.join('')}</div>` : '') + (o.body || '') +
      (o.mean ? `<div class="f-one"><b>뜻</b>${esc(o.mean)}</div>` : '') + ifs +
      // 그래서 칸은 so나 soWait를 줄 때만 (2번 탭은 쓰지 않음, 사용자 12/5)
      (o.so || o.soWait ? `<div class="f-so"><b>그래서</b>${o.so ? esc(o.so) : `<span class="t3">${esc(o.soWait)}</span>`}` +
        (o.links ? ` <span class="t3">${o.links}</span>` : '') + `</div>` : '') + `</div>`;
  }
  // 질문 카드: 제목, 칩, 무엇을 보나, 그림, 한 줄
  function q(title, sub, c, viz, line) {
    return `<div class="f-q"><div class="f-qh"><span class="f-qt">${esc(title)}</span>${c ? chip(c[0], c[1], 'lg') : ''}</div>` +
      `<div class="f-qq">${esc(sub)}</div><div class="f-qv">${viz}</div><div class="f-ql">${line}</div></div>`;
  }
  // 층 나눔 줄
  const sec = (label, note) => `<div class="f-sec">${esc(label)}${note ? `<span>${esc(note)}</span>` : ''}</div>`;
  // 2층 근거 카드
  function card(o) {
    return `<div class="d-card f-card"><div class="d-ch"><div><div class="d-ct">${esc(o.title)}${o.small ? ` <small class="f-small">${esc(o.small)}</small>` : ''}</div>` +
      (o.sub ? `<div class="d-cs">${esc(o.sub)}</div>` : '') + `</div>${o.chip ? chip(o.chip[0], o.chip[1]) : ''}</div>` +
      o.body + (o.mean ? `<div class="f-one"><b>뜻</b>${esc(o.mean)}</div>` : '') +
      (o.so ? `<div class="f-one so"><b>그래서</b>${esc(o.so)}</div>` : '') + `</div>`;
  }
  // 점검표: rows = [{ name, alarm, now, sub, label, tone, series?, line?, kind?, sep? }] (sep = 그 줄 위에 굵은 나눔선)
  // 줄에 series가 있으면 경보선 칸 대신 흐름 미니 차트(경보선은 점선, 경보선 글은 지표 이름 아래)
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
  // 미니 차트: 나온 그대로의 값. kind 'bar'(0 기준 막대) 또는 'line', line = 경보선(점선), tone = 판정 색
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

  // ── SVG 도구 ──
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
