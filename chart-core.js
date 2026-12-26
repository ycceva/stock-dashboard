// 3 수급과 차트 탭의 코스피 차트 계산과 차트 판정 (시안 4판, docs/구성안/2026-12-04_수급차트_시안.html)
// 자료: data/kospi_chart.json(scanner/scan_kospi_chart.py: 네이버 일봉 800일, 주봉 260주, 투자자별 순매수 억 원).
//  외국인 순매수는 수급 계산(flow-core.js)과 같은 값을 쓴다: ECOS(당일은 네이버 집계)를 조 원으로 받아 억 원으로 덮는다. 기관은 네이버.
// 지표: 이동평균 5, 20, 60, 120, 볼린저밴드(20, 2), RSI(14), MACD(12, 26, 9) OSC, 거래량 20일 평균.
// 판정(규칙은 시안에서 정함, 바꿀 수 있음):
//  - 추세: 20, 60, 120일선 배열과 종가 위치. 정배열이면 상승 추세(종가가 20일선 아래면 상승 추세 속 조정),
//    역배열이면 하락 추세(종가가 20일선 위면 하락 추세 속 반등), 나머지는 추세 혼조.
//  - 온도: 과열 = %b 0.9 이상, RSI 70 이상, 20일선과 +8% 이상 중 하나. 바닥권 = %b 0 이하 또는 RSI 30 이하.
// 문장은 숫자로 정해지는 "뜻"만 쓴다. 판정 한 줄은 투자의견 grades["3"]이 쓴다.
(function (root) {
  const MAS = [5, 20, 60, 120];
  const sma = (a, n) => a.map((_, i) => (i < n - 1 ? null : a.slice(i - n + 1, i + 1).reduce((s, x) => s + x, 0) / n));
  const ema = (a, n) => { const k = 2 / (n + 1), o = [a[0]]; for (let i = 1; i < a.length; i++) o.push(o[i - 1] + k * (a[i] - o[i - 1])); return o; };
  function boll(a, n = 20, k = 2) {
    const m = sma(a, n);
    const sd = a.map((_, i) => { if (i < n - 1) return null; const w = a.slice(i - n + 1, i + 1); return Math.sqrt(w.reduce((s, x) => s + (x - m[i]) ** 2, 0) / n); });
    return { mid: m, hi: m.map((x, i) => (x == null ? null : x + k * sd[i])), lo: m.map((x, i) => (x == null ? null : x - k * sd[i])) };
  }
  function rsi(a, n = 14) {
    const o = a.map(() => null); if (a.length <= n) return o;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) { const d = a[i] - a[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
    g /= n; l /= n; o[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    for (let i = n + 1; i < a.length; i++) { const d = a[i] - a[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    return o;
  }
  function macd(a, f = 12, s = 26, g = 9) {
    const ef = ema(a, f), es = ema(a, s), m = ef.map((x, i) => x - es[i]);
    const sig = ema(m, g);
    return { m, sig, osc: m.map((x, i) => x - sig[i]) };
  }
  const monday = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
  // 주봉 날짜마다 그 주의 일별 순매수 합(억 원)
  function weekInv(week, inv) {
    const sum = {};
    for (const d of Object.keys(inv)) { const k = monday(d), [f, i] = inv[d]; sum[k] = sum[k] || [0, 0]; sum[k][0] += f ?? 0; sum[k][1] += i ?? 0; }
    return week.map(r => sum[monday(r[0])] || [null, null]);
  }
  // 지수 한 개의 자리(코스피와 코스닥을 나란히 놓고 돈이 대형주와 중소형 테마 중 어디로 가는지 보려고, 12/21).
  // rows: [[날짜, 시, 고, 저, 종, 거래량]]. 61일 미만이면 null.
  // order: 5 > 20 > 60일선이면 up, 반대면 dn, 나머지 mix. newHigh20, newHigh60: 종가가 직전 20, 60거래일 종가보다 모두 높음.
  function indexState(rows) {
    if (!rows || rows.length < 61) return null;
    const c = rows.map(r => r[4]), n = c.length, last = c[n - 1], r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
    const ch = k => r2((last / c[n - 1 - k] - 1) * 100);
    const ma = k => c.slice(n - k).reduce((s, x) => s + x, 0) / k;
    const m5 = ma(5), m20 = ma(20), m60 = ma(60), prevHi = Math.max(...c.slice(n - 61, n - 1)), hi60 = Math.max(prevHi, last), prevHi20 = Math.max(...c.slice(n - 21, n - 1));
    const order = m5 > m20 && m20 > m60 ? 'up' : m5 < m20 && m20 < m60 ? 'dn' : 'mix';
    return { asOf: rows[n - 1][0], close: r2(last), chg1d: ch(1), chg5d: ch(5), chg20d: ch(20),
      ma20: r1(m20), ma60: r1(m60), vs20: r2((last / m20 - 1) * 100), vs60: r2((last / m60 - 1) * 100),
      newHigh20: last > prevHi20, hi60: r2(hi60), fromHi60: r2((last / hi60 - 1) * 100), newHigh60: last > prevHi, order,
      name: { up: '정배열', dn: '역배열', mix: '혼조' }[order] };
  }
  // 코스피와 코스닥 중 어디가 앞서나: 20일 등락 차이 3%p를 넘으면 앞선 쪽, 아니면 같이. 60일선 위치가 갈리면 그것도 쓴다
  function indexLead(ks, kq) {
    if (!ks || !kq) return null;
    const gap = Math.round((kq.chg20d - ks.chg20d) * 10) / 10, f = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
    const who = gap > 3 ? 'kq' : gap < -3 ? 'ks' : 'same';
    const head = { kq: '코스닥이 앞선다. 돈이 대형주보다 중소형 테마로 간다', ks: '코스피가 앞선다. 돈이 대형주로 간다', same: '두 지수가 같이 움직인다' }[who];
    const side = (x, n) => `${n} ${x.vs60 >= 0 ? '위' : '아래'}`;
    const ma = (ks.vs60 >= 0) !== (kq.vs60 >= 0) ? ` 60일선은 ${side(kq, '코스닥')}, ${side(ks, '코스피')}.` : '';
    const hi = kq.newHigh20 && !ks.newHigh20 ? ' 코스닥만 20일 고점을 넘었다.' : ks.newHigh20 && !kq.newHigh20 ? ' 코스피만 20일 고점을 넘었다.' : '';
    return { who, gap, text: `최근 20거래일 코스닥 ${f(kq.chg20d)}%, 코스피 ${f(ks.chg20d)}%. ${head}.${ma}${hi}` };
  }
  // 봉과 지표(그리기와 판정이 같이 쓴다)
  function calc(rows, invRows) {
    const c = rows.map(r => r[4]), bb = boll(c), md = macd(c);
    return {
      d: rows.map(r => r[0]), o: rows.map(r => r[1]), h: rows.map(r => r[2]), l: rows.map(r => r[3]), c, v: rows.map(r => r[5]),
      ma: Object.fromEntries(MAS.map(n => [n, sma(c, n)])), bbHi: bb.hi, bbLo: bb.lo, rsi: rsi(c),
      macd: md.m, sig: md.sig, osc: md.osc, vma: sma(rows.map(r => r[5]), 20),
      f: invRows.map(x => x[0]), i: invRows.map(x => x[1]),
    };
  }

  // ── 글 도구 ──
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const f0 = v => Math.round(v).toLocaleString('en-US');
  const sg = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  const jo = (eok, d = 2) => sg(eok / 1e4, d) + '조';
  const pct = (a, b) => (a / b - 1) * 100;
  const p2 = v => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2);

  // 같은 부호가 끝에서 며칠 이어졌나, 그 앞 반대 부호 구간
  function runs(vals) {
    const v = vals.filter(x => x != null);
    if (!v.length) return null;
    const pos = v.at(-1) > 0;
    let k = v.length - 1, n = 0, s = 0;
    while (k >= 0 && (v[k] > 0) === pos) { n++; s += v[k]; k--; }
    let m = 0, t = 0;
    while (k >= 0 && (v[k] > 0) !== pos) { m++; t += v[k]; k--; }
    return { pos, n, sum: s, prevN: m, prevSum: t };
  }

  // day/week: [[날짜, 시, 고, 저, 종, 거래량]], inv: {날짜: [외국인, 기관, 개인] 억 원}, foreign: {날짜: 조 원}(있으면 외국인을 덮음)
  function build(src, foreign) {
    if (!src?.day?.length || src.day.length < 130) throw new Error('코스피 일봉 자료가 모자람');
    const inv = {};
    for (const [d, v] of Object.entries(src.inv || {})) inv[d] = [v[0], v[1], v[2]];
    for (const [d, v] of Object.entries(foreign || {})) { if (v == null) continue; inv[d] = inv[d] ? [Math.round(v * 1e4), inv[d][1], inv[d][2]] : [Math.round(v * 1e4), null, null]; }
    const S = calc(src.day, src.day.map(r => inv[r[0]] || [null, null]));
    const SW = src.week?.length ? calc(src.week, weekInv(src.week, inv)) : null;
    const N = S.c.length - 1, C = S.c, M = S.ma;
    const pb = i => (S.bbHi[i] == null ? null : (C[i] - S.bbLo[i]) / (S.bbHi[i] - S.bbLo[i]));
    const gap20 = i => pct(C[i], M[20][i]);
    const hot = i => pb(i) >= 0.9 || S.rsi[i] >= 70 || gap20(i) >= 8;
    const cold = i => pb(i) <= 0 || S.rsi[i] <= 30;
    const last20 = [...Array(20).keys()].map(k => N - 19 + k);

    // 추세
    const m20 = M[20][N], m60 = M[60][N], m120 = M[120][N];
    const order = m20 > m60 && m60 > m120 ? 'up' : m20 < m60 && m60 < m120 ? 'dn' : 'mix';
    const above20 = C[N] > m20, above60 = C[N] > m60;
    const trendName = order === 'up' ? (above20 ? '상승 추세' : '상승 추세 속 조정') : order === 'dn' ? (above20 ? '하락 추세 속 반등' : '하락 추세') : '추세 혼조';
    const trendTone = order === 'up' ? (above20 ? 'up' : 'mid') : order === 'dn' ? (above20 ? 'mid' : 'dn') : 'mid';
    const rel = (a, b) => (a > b ? '&gt;' : a < b ? '&lt;' : '=');
    const maLine = `20일 ${f0(m20)} ${rel(m20, m60)} 60일 ${f0(m60)} ${rel(m60, m120)} 120일 ${f0(m120)}`;
    const m20up = m20 > M[20][N - 5];
    // 20일선이 하루 단위로 오르기 시작한 날
    let k20 = N; while (k20 > N - 20 && M[20][k20] > M[20][k20 - 1]) k20--;
    const m20since = k20 < N ? S.d[k20 + 1] : null;

    // 위치
    const lo60i = [...Array(60).keys()].map(k => N - 59 + k).reduce((a, i) => (S.l[i] < S.l[a] ? i : a), N - 59);
    const hi250i = [...Array(Math.min(250, N + 1)).keys()].map(k => N - Math.min(249, N) + k).reduce((a, i) => (S.h[i] > S.h[a] ? i : a), N - Math.min(249, N));

    // 온도
    const tempNow = hot(N) ? 'hot' : cold(N) ? 'cold' : 'mid';
    let lastHot = null, lastCold = null;
    for (let i = N; i >= N - 9; i--) { if (lastHot == null && hot(i)) lastHot = i; if (lastCold == null && cold(i)) lastCold = i; }
    const tempTxt = { hot: '과열', cold: '바닥권', mid: '보통' }[tempNow];
    let tempLine = `%b ${p2(pb(N))}, RSI ${S.rsi[N].toFixed(0)}, 20일선과 ${sg(gap20(N))}%`;
    let tempV = tempTxt;
    if (tempNow === 'mid' && lastHot != null) { tempV = lastHot === N - 1 ? '과열 하루 만에 식음' : '과열에서 식음'; tempLine = `${md(S.d[lastHot])} %b ${p2(pb(lastHot))}, 20일선과 ${sg(gap20(lastHot))}%로 과열 칸 → ${md(S.d[N])} %b ${p2(pb(N))}`; }
    else if (tempNow === 'mid' && lastCold != null) { tempV = '바닥권에서 벗어남'; tempLine = `${md(S.d[lastCold])} %b ${p2(pb(lastCold))}, RSI ${S.rsi[lastCold].toFixed(0)} → ${md(S.d[N])} %b ${p2(pb(N))}, RSI ${S.rsi[N].toFixed(0)}`; }

    const tiles = [
      { l: '추세', v: order === 'up' ? '정배열' : order === 'dn' ? '역배열' : '혼조', tone: order === 'up' ? 'up' : order === 'dn' ? 'dn' : 'mid',
        s: `${maLine}. ` + (above60 ? `60일선 위 ${sg(pct(C[N], m60))}%` : `60일선까지 ${sg(pct(m60, C[N]))}%`) },
      { l: '위치', v: `20일선 ${above20 ? '위' : '아래'} ${sg(gap20(N))}%`, tone: 'mid',
        s: `${md(S.d[lo60i])} 저점 ${f0(S.l[lo60i])}에서 ${sg(pct(C[N], S.l[lo60i]), 0)}%, ${md(S.d[hi250i])} 고점 ${f0(S.h[hi250i])}에서 ${sg(pct(C[N], S.h[hi250i]), 0)}%` },
      { l: '온도', v: tempV, tone: tempNow === 'hot' ? 'dn' : tempNow === 'cold' ? 'up' : '', s: tempLine },
    ];

    // 2층 분석 표
    const chip = (t, tone) => [t, tone];
    const pbs = last20.map(pb), pbMin = Math.min(...pbs), pbMax = Math.max(...pbs);
    const pbMinD = S.d[last20[pbs.indexOf(pbMin)]], pbMaxD = S.d[last20[pbs.indexOf(pbMax)]];
    const pbN = pb(N);
    const bbChip = pbN >= 1 ? chip('상단 밖', 'dn') : pbN >= 0.8 ? chip('상단 근처', 'mid') : pbN <= 0 ? chip('하단 밖', 'up') : pbN <= 0.2 ? chip('하단 근처', 'mid') : chip('밴드 가운데', 'info');
    const rs = last20.map(i => S.rsi[i]), rMin = Math.min(...rs), rMax = Math.max(...rs);
    const rN = S.rsi[N];
    const oN = S.osc[N], oP = S.osc[N - 1];
    let ko = N; while (ko > 0 && (S.osc[ko - 1] > 0) === (oN > 0)) ko--;
    const oDays = N - ko + 1;
    const oPeak = last20.filter(i => i >= ko).reduce((a, i) => (Math.abs(S.osc[i]) > Math.abs(S.osc[a]) ? i : a), ko);
    const grow = Math.abs(oN) > Math.abs(oP);
    const oscChip = oN > 0 ? chip(grow ? '플러스, 커지는 중' : '플러스, 줄어듦', grow ? 'up' : 'mid') : chip(grow ? '마이너스, 커지는 중' : '마이너스, 줄어듦', grow ? 'dn' : 'mid');
    const vr = i => S.v[i] / S.vma[i - 1];
    const v5 = [N - 4, N - 3, N - 2, N - 1, N].map(vr);
    const big = v5.some(x => x >= 1.5);
    const fRun = runs(S.f.slice(-60));
    const iSum5 = S.i.slice(-5).reduce((s, x) => s + (x ?? 0), 0), fSum5 = S.f.slice(-5).reduce((s, x) => s + (x ?? 0), 0);
    const fN = S.f[N], iN = S.i[N];
    const rows = [
      { name: '추세(이동평균)', chip: chip(order === 'up' ? '정배열' : order === 'dn' ? '역배열' : '혼조', order === 'up' ? 'up' : order === 'dn' ? 'dn' : 'mid'),
        text: `${maLine}. 20일선은 ` + (m20since ? `${md(m20since)}부터 하루 단위로 오르고 있고` : '하루 단위로는 내리고 있고') +
          ` 5일 전(${f0(M[20][N - 5])})보다 ${m20up ? '높다' : '아직 낮다'}. <b>${trendName}</b>` },
      { name: '볼린저밴드(20, 2)', chip: bbChip,
        text: `최근 20거래일 %b 가장 낮은 날 ${md(pbMinD)} ${p2(pbMin)}, 가장 높은 날 ${md(pbMaxD)} ${p2(pbMax)}, ${md(S.d[N])} ${p2(pbN)}. 0 아래는 하단 밖, 1 위는 상단 밖` },
      { name: 'RSI(14)', chip: chip(`${rN.toFixed(0)} ${rN >= 70 ? '과열' : rN <= 30 ? '침체' : '중립'}`, rN >= 70 ? 'dn' : rN <= 30 ? 'up' : 'info'),
        text: `최근 20거래일 ${rMin.toFixed(0)}~${rMax.toFixed(0)}, ${md(S.d[N])} ${rN.toFixed(0)}로 50 ${rN >= 50 ? '위' : '아래'}. ` +
          (rMax >= 70 ? '과열선(70)에 닿은 날이 있었다' : rMin <= 30 ? '침체선(30)에 닿은 날이 있었다' : '과열선(70)과 침체선(30) 어느 쪽에도 닿지 않았다') },
      { name: 'MACD OSC(12, 26, 9)', chip: oscChip,
        text: `${md(S.d[ko])} ${oN > 0 ? '플러스' : '마이너스'}로 돌아 ${oDays}거래일째. ${md(S.d[oPeak])} ${sg(S.osc[oPeak], 0)}이 가장 컸고 ${md(S.d[N])} ${sg(oN, 0)}. MACD선(${sg(S.macd[N], 0)})은 0 ${S.macd[N] >= 0 ? '위' : '아래'}` },
      { name: '거래량', chip: chip(`${vr(N).toFixed(2)}배`, vr(N) >= 1.5 ? 'mid' : 'info'),
        text: `${md(S.d[N])} 거래량은 20일 평균의 ${vr(N).toFixed(2)}배, 최근 5일은 ${Math.min(...v5).toFixed(2)}~${Math.max(...v5).toFixed(2)}배. ` +
          (big ? `1.5배 넘게 몰린 날이 있었다(${[N - 4, N - 3, N - 2, N - 1, N].filter(i => vr(i) >= 1.5).map(i => `${md(S.d[i])} ${C[i] >= C[i - 1] ? '오른 날' : '내린 날'}`).join(', ')})` : '어느 쪽도 크게 몰리지 않았다') },
      { name: '외국인, 기관', chip: fRun ? chip(`외국인 순${fRun.pos ? '매수' : '매도'} ${fRun.n}일째`, fRun.pos ? 'up' : 'dn') : chip('자료 없음', 'ph'),
        text: fRun ? `${md(S.d[N])} 외국인 <b>${fN == null ? '–' : jo(fN)}</b>, 기관 ${iN == null ? '–' : jo(iN)}. 최근 5일 합계 외국인 ${jo(fSum5, 1)}, 기관 ${jo(iSum5, 1)}. ` +
          (fRun.prevN ? `그 앞 ${fRun.prevN}일은 연속 순${fRun.pos ? '매도' : '매수'}(${jo(fRun.prevSum, 1)})` : '') : '투자자별 자료가 없다' },
    ];

    // 볼 것: 추세에 따라 가격 조건 두 개
    const watch = order === 'dn' && above20 ? `60일선(${f0(m60)})을 넘으면 추세가 따라온 것이다. 20일선(${f0(m20)}) 아래로 마감하고 외국인이 계속 팔면 반등이 꺾인 것이다.`
      : order === 'dn' ? `20일선(${f0(m20)})을 넘고 외국인이 사기 시작하면 반등의 시작이다. 그 전까지는 하락 추세다.`
      : order === 'up' && above20 ? `20일선(${f0(m20)}) 위를 지키는 동안 추세는 이어진다. 60일선(${f0(m60)}) 아래로 내려가면 추세가 꺾인 것이다.`
      : order === 'up' ? `60일선(${f0(m60)})에서 버티면 조정이다. 그 아래로 마감하면 추세가 꺾일 수 있다.`
      : `20일선(${f0(m20)})과 60일선(${f0(m60)}) 중 어느 쪽으로 벗어나는지가 다음 방향이다.`;
    const price = order === 'dn' && above20 ? `20일선(${f0(m20)})은 넘었지만 60일선(${f0(m60)})은 아직 ${pct(m60, C[N]).toFixed(0)}% 위에 있다.`
      : order === 'dn' ? `종가가 20일선(${f0(m20)}) 아래이고 이동평균이 역배열이다.`
      : order === 'up' && above20 ? `종가가 20일선(${f0(m20)}) 위이고 이동평균이 정배열이다.`
      : order === 'up' ? `정배열이지만 종가가 20일선(${f0(m20)}) 아래로 내려왔다.`
      : `이동평균이 엉켜 있다. 종가는 20일선 ${above20 ? '위' : '아래'}, 60일선 ${above60 ? '위' : '아래'}.`;

    return {
      asOf: S.d[N], close: C[N], chg1dPct: pct(C[N], C[N - 1]), S, SW,
      trend: { order, name: trendName, tone: trendTone, ma20: m20, ma60: m60, ma120: m120, ma20Rising5d: m20up, above20, above60, gap20Pct: gap20(N), to60Pct: pct(m60, C[N]) },
      pos: { low60: { d: S.d[lo60i], v: S.l[lo60i], fromPct: pct(C[N], S.l[lo60i]) }, high250: { d: S.d[hi250i], v: S.h[hi250i], fromPct: pct(C[N], S.h[hi250i]) } },
      temp: { now: tempNow, label: tempV, pctB: pbN, rsi: rN, lastHot: lastHot == null ? null : S.d[lastHot], lastCold: lastCold == null ? null : S.d[lastCold] },
      osc: { now: oN, prev: oP, days: oDays, since: S.d[ko], macd: S.macd[N] },
      vol: { ratio: vr(N), last5: v5 },
      inv: { foreign: fN, inst: iN, foreign5: fSum5, inst5: iSum5, foreignRun: fRun },
      tiles, rows, price, watch,
    };
  }

  const api = { build, calc, sma, ema, rsi, macd, boll, weekInv, runs, monday, indexState, indexLead, MAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChartCore = api;
})(this);
