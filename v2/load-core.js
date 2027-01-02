// 새 화면의 자료 계산: load.js가 받은 원자료를 app.js가 그리는 모양(D)으로 바꾼다. 받는 일과 화면은 여기 없다.
//  받지 못한 자료(null)는 빈 계열로 두고 지난 값으로 메우지 않는다. 화면이 '못 받음'이라고 적는다
(function (root) {
  'use strict';
  const dep = (name, path) => root[name] || (typeof require === 'function' ? require(path) : null);
  const DAY = 86400e3;
  const arr = v => (Array.isArray(v) ? v : []);
  const num = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  const compact = d => String(d ?? '').slice(0, 10).replace(/-/g, '');
  const dashed = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
  const ts = d => Date.parse(dashed(compact(d)) + 'T00:00:00Z');
  const kday = t => new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10);
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const weekKey = d => Math.floor((ts(d) / DAY + 3) / 7);
  const md = d => `${+d.slice(4, 6)}/${+d.slice(6, 8)}`;
  const month = d => `${+d.slice(4, 6)}월`;
  const signed = (v, n = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(n);
  const comma = (v, n = 0) => v.toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n });
  const FROM = '20161201';

  // ── 계열: [['YYYYMMDD', 값]] 날짜 오름차순, 빈 값은 뺀다 ──
  //  res = 서버 함수 응답 { dates, series: { KEY: [...] } }
  const pick = (res, key) => arr(res?.dates).map((d, i) => [compact(d), res.series?.[key]?.[i]]).filter(r => num(r[1])).map(r => [r[0], Number(r[1])]);
  const pairs = (dates, values) => arr(dates).map((d, i) => [compact(d), values?.[i]]).filter(r => num(r[1])).map(r => [r[0], Number(r[1])]);
  const since = (v, from = FROM) => v.filter(r => r[0] >= from);
  const weekly = v => [...new Map(v.map(r => [weekKey(r[0]), r])).values()];
  const monthly = v => [...new Map(v.map(r => [r[0].slice(0, 6), r])).values()];
  // 전년 같은 달과 견준 증감률(%)
  function yoy(v) {
    const at = new Map(v.map(r => [r[0].slice(0, 6), r[1]]));
    return v.map(([d, x]) => {
      const p = at.get(`${+d.slice(0, 4) - 1}${d.slice(4, 6)}`);
      return p ? [d, round((x / p - 1) * 100)] : null;
    }).filter(Boolean);
  }
  // 그날까지의 마지막 값
  function atOrBefore(v, d) {
    let l = 0, r = v.length;
    while (l < r) { const m = (l + r) >> 1; if (v[m][0] <= d) l = m + 1; else r = m; }
    return l ? v[l - 1][1] : null;
  }
  const minus = (a, b) => { const m = new Map(b); return a.filter(r => m.has(r[0])).map(r => [r[0], round(r[1] - m.get(r[0]))]); };
  const last = v => v.at(-1) || null;

  // ── v2_obs의 월별 자료. rows: [{k, period, rev, v}]. 같은 k와 period는 판(rev)이 가장 큰 것 ──
  function obsSeries(rows, k) {
    const m = new Map();
    for (const r of arr(rows)) {
      if (r.k !== k || !num(r.v)) continue;
      const d = compact(r.period), o = m.get(d);
      if (!o || r.rev > o.rev) m.set(d, r);
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([d, r]) => [d, Number(r.v)]);
  }
  // 석 달 평균. 이어진 석 달이 다 있는 달만
  const monthNo = d => +d.slice(0, 4) * 12 + +d.slice(4, 6);
  const avg3 = v => v.map((r, i) => (i > 1 && monthNo(r[0]) - monthNo(v[i - 2][0]) === 2 ? [r[0], round(mean([v[i - 2][1], v[i - 1][1], r[1]]), 1)] : null)).filter(Boolean);

  // 섹터 실물: 한국 수출물량지수(한국은행). [이름, v2_obs의 끝 이름]
  const REAL = {
    'AI HW': [['반도체', 'semi'], ['기판', 'pcb'], ['반도체장비', 'semieq']],
    '광네트워크': [['통신장비', 'comm']],
    '전력 ESS 원전': [['전력기기', 'power'], ['전지', 'batt'], ['전선', 'cable']],
  };
  // S의 rx… 계열(석 달 평균)로 섹터별 {s, names, m}. 이름 옆은 1년 전 석 달 평균과의 차이
  function realSectors(S) {
    return Object.fromEntries(Object.entries(REAL).map(([sector, items]) => {
      const ids = items.map(([n]) => 'rx' + n);
      const end = ids.map(id => last(S[id])?.[0]).filter(Boolean).sort().at(-1) || null;
      const names = items.map(([n]) => {
        const now = last(S['rx' + n]);
        if (!now) return `${n} 못 받음`;
        const ago = S['rx' + n].find(r => monthNo(r[0]) === monthNo(now[0]) - 12);
        const diff = ago ? `${signed((now[1] / ago[1] - 1) * 100, 0)}%` : '1년 전 없음';
        return `${n} ${diff}${now[0] === end ? '' : ` (${month(now[0])})`}`;
      });
      return [sector, { s: ids, names, m: end ? month(end) : '' }];
    }));
  }

  // ── 시장 지표 ──
  //  raw: price, macro, lead (fred-rates), krm, krd (kr-rates), flow (kr-flow), kospiVal, ai (data/*.json). 못 받은 것은 null
  function series(raw) {
    const { price, macro, lead, krm, krd, flow, kospiVal, ai } = raw;
    const S = {};
    const cpiAll = yoy(pick(price, 'CPI'));
    S.pce = since(yoy(pick(price, 'COREPCE')));
    S.cpi = since(yoy(pick(price, 'CORECPI')));
    S.hcpi = since(cpiAll);
    S.hpce = since(yoy(pick(price, 'PCE')));
    S.wage = since(yoy(pick(price, 'AHE')));
    S.mich = since(pick(price, 'MICH'));
    const y10 = pick(macro, 'DGS10'), y2 = pick(macro, 'DGS2'), m3 = pick(macro, 'DGS3MO'), ff = pick(macro, 'FEDU'), be = pick(macro, 'BEI10');
    S.y10 = since(y10); S.y2 = since(y2); S.ff = since(ff);
    S.vix = since(pick(macro, 'VIX')); S.hy = since(pick(macro, 'HY'));
    S.dxy = since(pick(macro, 'DOLLAR')); S.jpy = since(pick(macro, 'JPY')); S.oil = since(pick(macro, 'WTI'));
    S.be = since(be); S.r10 = since(minus(y10, be));
    S.b5 = since(weekly(pick(macro, 'B5Y5Y')));
    S.s2 = since(minus(y10, y2));
    S.s3 = since(minus(y10, m3));
    // 2년물에서 기준금리 범위의 가운데(상단 − 0.125)를 뺀 값
    S.path = since(weekly(y2.map(([d, v]) => { const f = atOrBefore(ff, d); return f == null ? null : [d, round(v - (f - 0.125))]; }).filter(Boolean)));
    S.uscli = since(pick(lead, 'CLI'));
    S.krlead = since(pick(krm, 'CYCLE'));
    S.krb = since(pick(krm, 'BOKRATE'));
    S.kr10 = since(pick(krd, 'KTB10'));
    S.krw = since(pick(flow, 'FX'));
    S.exday = [];
    if (krm && krd) {
      const X = dep('ExportCore', '../exports-core.js');
      const e = X.dailyAvg(krm, krd);
      S.exday = since(pairs(e.dates, e.values));
    }
    // 반도체 수출의 가격(달러 기준 수출물가)과 물량(수출물량지수) 전년비
    S.exPrice = since(yoy(obsSeries(raw.obs, 'kr.expx.semi')));
    S.exVol = since(yoy(obsSeries(raw.obs, 'kr.exvol.semi')));
    for (const [n, k] of Object.values(REAL).flat()) S['rx' + n] = avg3(obsSeries(raw.obs, 'kr.exvol.' + k));
    for (const k of ['per', 'pbr']) S[k] = since(weekly(pairs(kospiVal?.dates, kospiVal?.[k]).filter(r => r[1] > 0)), '20170101');
    Object.assign(S, arrSeries(ai));
    return S;
  }

  // AI 회사 연환산 매출: 실선은 발표·보도, 점선은 마지막 발표부터 06.ai의 추정과 그해 말 예측
  function arrSeries(ai) {
    const out = {};
    for (const [key, name, solid, dotted] of [['anthropic', '앤트로픽', 'arrAnthropic', 'arrAfc'], ['openai', 'OpenAI', 'arrOpenAI', 'arrOfc']]) {
      const r = ai?.revenue?.[key];
      const rep = arr(r?.rep).map(x => [compact(x[0]), Number(x[1])]);
      const est = arr(r?.est).map(x => [compact(x[0]), Number(x[1])]);
      const tail = rep.at(-1);
      const ahead = tail ? est.filter(x => x[0] > tail[0]) : est;
      const end = ahead.at(-1)?.[0] ?? tail?.[0] ?? '';
      const yearEnd = [`${(tail?.[0] ?? end).slice(0, 4)}1231`, end].sort().at(-1);
      const fc = arr(r?.fc).map(x => [compact(x[0]), Number(x[1])]).filter(x => x[0] > end && x[0] <= yearEnd);
      out[solid] = rep;
      out[dotted] = [...(tail ? [[tail[0], tail[1]]] : []), ...ahead, ...fc];
    }
    return out;
  }

  // 이름 끝에 지금 값을, 아래에 출처와 날짜를 붙인다
  function charts(S, raw) {
    const v = k => last(S[k] || []);
    const when = (k, mon) => { const p = v(k); return p ? (mon ? month(p[0]) : md(p[0])) : '못 받음'; };
    const named = (k, label, f) => { const p = v(k); return p ? `${label} ${f(p[1])}` : `${label} 못 받음`; };
    const one = (k, f, mon) => { const p = v(k); return p ? `${f(p[1])} (${mon ? month(p[0]) : md(p[0])})` : '못 받음'; };
    const pct2 = x => x.toFixed(2) + '%', pct1 = x => x.toFixed(1) + '%', f1 = x => x.toFixed(1);
    const chart = (t, s, names, src, extra = {}) => ({ t, s, names, src, ref: null, ...extra });
    const srcOf = (who, parts) => `${who} · ${parts}`;
    const each = (keys, labels, mon) => keys.map((k, i) => `${labels[i]} ${when(k, mon)}`).join(', ');
    const dxyName = raw.macro?.src?.DOLLAR === 'DXY' ? 'ICE 달러인덱스(야후)' : '연준 광의 달러(FRED)';
    const oilSrc = raw.macro?.src?.WTI ? '야후' : 'EIA(FRED)';
    const jpySrc = raw.macro?.src?.JPY ? '야후' : 'FRED';
    const ai = raw.ai?.revenue;
    const arrName = (k, est, label) => {
      const r = v(k), e = arr(ai?.[est]?.est).at(-1);
      return r ? `${label} 발표 $${Math.round(r[1])}B(${month(r[0])})${e ? ` · 추정 $${Math.round(e[1])}B` : ''}` : `${label} 못 받음`;
    };
    const aiAt = raw.ai?.updated ? compact(raw.ai.updated) : '';
    return {
      charts: [
        chart('미국 물가', ['pce', 'cpi', 'hcpi'], [named('pce', '근원 PCE', pct2), named('cpi', '근원 CPI', pct2), named('hcpi', 'CPI', pct2)], srcOf('FRED, 전년비', each(['pce', 'cpi', 'hcpi'], ['근원 PCE', '근원 CPI', 'CPI'], true)), { ref: 2 }),
        chart('미국 금리', ['y10', 'y2', 'ff'], [named('y10', '10년', pct2), named('y2', '2년', pct2), named('ff', '기준', pct2)], srcOf('FRED', each(['y10', 'y2', 'ff'], ['10년', '2년', '기준'], false))),
        chart('VIX', ['vix'], [one('vix', f1)], 'CBOE(FRED) · 종가', { ref: 20 }),
        chart('한국 선행지수 순환변동치', ['krlead'], [one('krlead', f1, true)], '통계청(한국은행 ECOS)', { ref: 100 }),
        chart('한국 일평균 수출, 억 달러', ['exday'], [one('exday', f1, true)], '통관 수출액(ECOS) ÷ 조업일수'),
        chart('미국 선행지수(OECD)', ['uscli'], [one('uscli', x => x.toFixed(2), true)], 'OECD(FRED)', { ref: 100 }),
        chart('하이일드 가산금리', ['hy'], [one('hy', x => x.toFixed(2) + '%p')], 'ICE BofA(FRED)', { ref: 4.5 }),
        chart('AI 회사 연환산 매출(ARR), $B', ['arrAnthropic', 'arrOpenAI', 'arrAfc', 'arrOfc'],
          [arrName('arrAnthropic', 'anthropic', '앤트로픽'), arrName('arrOpenAI', 'openai', 'OpenAI'), '점선 06.ai 추정·올해 말 예측'],
          srcOf('발표·보도와 06.ai', aiAt ? `${md(aiAt)} 받음` : '못 받음'),
          { tips: ['앤트로픽 발표·보도($B)', 'OpenAI 발표·보도($B)', '앤트로픽 06.ai 추정·예측($B)', 'OpenAI 06.ai 추정·예측($B)'], dash: [2, 3], dots: [0, 1], fwd: 0, colors: ['#daaa7d', '#80a5d4'] }),
        chart('한국 반도체 수출, 전년비', ['exPrice', 'exVol'], [named('exPrice', '가격', x => signed(x, 0) + '%'), named('exVol', '물량', x => signed(x, 0) + '%')],
          srcOf('한국은행 수출물가(달러)·수출물량지수', each(['exPrice', 'exVol'], ['가격', '물량'], true)), { ref: 0 }),
      ],
      moreCharts: [
        chart('달러인덱스', ['dxy'], [one('dxy', f1)], dxyName),
        chart('엔/달러', ['jpy'], [one('jpy', f1)], jpySrc, { ref: 160 }),
        chart('원/달러', ['krw'], [one('krw', x => comma(x))], '한국은행 매매기준율(ECOS)'),
        chart('유가(WTI), 달러', ['oil'], [one('oil', f1)], oilSrc),
        chart('한국 국고 10년과 기준금리', ['kr10', 'krb'], [named('kr10', '국고 10년', pct2), named('krb', '기준', pct2)], srcOf('ECOS', `국고 ${when('kr10')}, 기준 ${when('krb', true)}`)),
        chart('미국 10년물 나누기', ['r10', 'be'], [named('r10', '실질', pct2), named('be', '기대물가', pct2)], srcOf('FRED', each(['r10', 'be'], ['실질', '기대물가'], false))),
        chart('기대인플레', ['b5', 'mich'], [named('b5', '5년 뒤 5년', pct2), named('mich', '미시간대 1년', pct1)], srcOf('FRED, 미시간대', `5년 뒤 5년 ${when('b5')}, 미시간대 ${when('mich', true)}`)),
        chart('미국 시간당 임금, 전년비', ['wage', 'hcpi'], [named('wage', '임금', pct1), named('hcpi', 'CPI', pct1)], srcOf('FRED', each(['wage', 'hcpi'], ['임금', 'CPI'], true))),
        chart('미국 장단기 금리차', ['s2', 's3'], [named('s2', '10년−2년', x => signed(x)), named('s3', '10년−3개월', x => signed(x))], srcOf('FRED', each(['s2', 's3'], ['10년−2년', '10년−3개월'], false)), { ref: 0 }),
        chart('시장이 보는 금리 경로', ['path'], [v('path') ? `${signed(v('path')[1])}%p` : '못 받음'], srcOf('FRED, 2년물 − 기준금리 가운데', when('path')), { ref: 0 }),
        chart('코스피 PER', ['per'], [v('per') ? `${v('per')[1].toFixed(2)}배 (${md(v('per')[0])})` : '못 받음'], 'KRX, 지난 네 분기 이익'),
        chart('코스피 PBR', ['pbr'], [v('pbr') ? `${v('pbr')[1].toFixed(2)}배 (${md(v('pbr')[0])})` : '못 받음'], 'KRX, 순자산'),
      ],
    };
  }

  // ── 코스피와 수급 ──
  //  행: [날짜, 코스피, 60일선, 거래량(백만 주), 외국인, 연기금, 사모(억 원), 신용잔고(억 원)]
  //  일간의 수급은 그날 값(화면이 20일을 더한다), 주간의 수급은 그 주 마지막 날까지 20거래일 합. 하루라도 비면 합도 비운다
  //  invest: v2_sets 'kr.invest' 줄 [{d, rev, kospi: [외국인, 연기금, 사모]}]. 같은 날은 마지막 판을 쓴다
  function latestRevs(rows) {
    const m = new Map();
    for (const r of arr(rows)) {
      const k = `${r.k ?? ''}|${r.d}`, o = m.get(k);
      if (!o || (r.rev ?? 0) > (o.rev ?? 0)) m.set(k, r);
    }
    return [...m.values()].sort((a, b) => String(b.d).localeCompare(String(a.d)) || String(a.k).localeCompare(String(b.k)));
  }
  function kospiRows({ kospiVal, kospiChart, credit, invest }) {
    const close = new Map(pairs(arr(kospiChart?.day).map(r => r[0]), arr(kospiChart?.day).map(r => r[4])));
    for (const [d, c] of pairs(kospiVal?.dates, kospiVal?.close)) close.set(d, c);
    const days = [...close.keys()].sort();
    const flow = new Map(latestRevs(invest).filter(r => Array.isArray(r.kospi) && r.kospi.length === 3).map(r => [compact(r.d), r.kospi]));
    const cred = new Map(pairs(credit?.dates, credit?.total));
    const vd = new Map(arr(kospiChart?.day).map(r => [compact(r[0]), num(r[5]) ? r[5] / 1000 : null]));
    const vw = new Map(arr(kospiChart?.week).map(r => [weekKey(r[0]), num(r[5]) ? r[5] / 5000 : null]));
    const ma = i => (i < 59 ? null : Math.round(mean(days.slice(i - 59, i + 1).map(d => close.get(d)))));
    const day = days.map((d, i) => {
      const f = flow.get(d);
      return [d, round(close.get(d)), ma(i), vd.get(d) == null ? null : Math.round(vd.get(d)), ...(f ? f.map(x => (num(x) ? Math.round(x) : null)) : [null, null, null]), cred.get(d) ?? null];
    });
    const sum20 = (i, c) => {
      if (i < 19) return null;
      const a = day.slice(i - 19, i + 1).map(r => r[c]);
      return a.every(num) ? a.reduce((s, x) => s + x, 0) : null;
    };
    const byWeek = new Map();
    day.forEach((r, i) => { const k = weekKey(r[0]), o = byWeek.get(k) || { vol: [] }; o.i = i; if (r[3] != null) o.vol.push(r[3]); byWeek.set(k, o); });
    const week = [...byWeek].map(([k, { i, vol }]) => {
      const r = day[i];
      const v = vol.length ? Math.round(mean(vol)) : vw.get(k) == null ? null : Math.round(vw.get(k));
      return [r[0], r[1], r[2], v, sum20(i, 4), sum20(i, 5), sum20(i, 6), r[7]];
    }).filter(r => r[0] >= '20161201');
    return { kospi: day.slice(-300), kospiW: week };
  }

  // ── 채널: 마지막 정리에서 24시간 안에 올라온 글 ──
  //  videos: yt_videos 줄, runs: yt_runs 줄. 둘 중 하나를 못 받았으면 at = null
  function channels({ videos, runs }) {
    const Ch = dep('ChCore', '../ch-core.js');
    const runAt = arr(runs).map(r => r.run_at).filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) || null;
    const mine = arr(videos).filter(x => x.kind !== 'person' && Ch.CHANNELS.includes(x.channel) && x.uploaded_at);
    const read = [], rest = [];
    if (runAt) {
      const from = Date.parse(runAt) - DAY;
      for (const v of mine.filter(x => Date.parse(x.uploaded_at) >= from).sort((a, b) => Date.parse(b.uploaded_at) - Date.parse(a.uploaded_at))) {
        const b = Ch.brief(v);
        if (b?.none) continue;
        const base = { ch: v.channel, d: kday(v.uploaded_at), t: v.title || '' };
        if (b && b.why.length) read.push({ ...base, one: b.one, why: b.why, see: b.see });
        else rest.push({ ...base, one: Ch.oneOf(v) });
      }
    }
    return { at: videos && runs ? runAt : null, read, rest, arch: archive(mine, runAt, Ch) };
  }
  // 그달에 쌓인 글 수
  function archive(videos, runAt, Ch) {
    if (!runAt) return [];
    const ym = kday(runAt).slice(0, 7);
    const L = videos.filter(v => kday(v.uploaded_at).startsWith(ym));
    if (!L.length) return [];
    const ch = Ch.CHANNELS.map(c => [c, L.filter(v => v.channel === c).length]);
    const wk = new Map();
    for (const v of L) {
      const d = kday(v.uploaded_at);
      const mon = addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
      wk.set(mon, (wk.get(mon) || 0) + 1);
    }
    return [{ m: `${ym.slice(0, 4)}년 ${+ym.slice(5)}월`, n: L.length, ch, none: L.filter(v => Ch.brief(v)?.none).length, sum: [], wk: [...wk].sort().map(([d, n]) => [`${+d.slice(5, 7)}/${+d.slice(8)} 주`, n]) }];
  }

  // ── 리포트 ──
  function reports({ reports: rows, follow }) {
    const held = new Set(arr(follow?.stocks).filter(s => s.mk === 'KR').map(s => s.c));
    const sorted = [...arr(rows)].sort((a, b) => String(b.d).localeCompare(String(a.d)));
    const by = new Map();
    for (const r of sorted.filter(x => x.kind === 'company' && x.name)) {
      const o = by.get(r.name) || { n: r.name, mine: false, all: [] };
      if (held.has(r.code)) o.mine = true;
      o.all.push({ d: r.d, broker: r.broker, title: r.title, op: r.op || '', goal: num(r.goal) && +r.goal > 0 ? +r.goal : null, prev: num(r.prev) && +r.prev > 0 ? +r.prev : null, brief: r.brief || '' });
      by.set(r.name, o);
    }
    const ind = sorted.filter(x => x.kind === 'industry' && (x.brief || x.indepth)).slice(0, 10).map(r => ({ d: r.d, broker: r.broker, title: r.title, brief: r.brief || '' }));
    return { cos: [...by.values()].sort((a, b) => Number(b.mine) - Number(a.mine) || b.all[0].d.localeCompare(a.all[0].d)), inds: ind.length ? [{ n: '산업', all: ind }] : [] };
  }

  // ── 관심종목, 캘린더, 섹터가 쓰는 표 ──
  const calRow = r => ({ id: r.id, d: r.event_date, end: r.end_date || undefined, t: r.title, c: r.category, a: !!r.approx });
  function db(raw) {
    const extra = raw.extra ? Object.fromEntries(raw.extra.map(r => [r.k, r.data])) : {};
    let lens = null;
    try { lens = raw.lens?.content ? JSON.parse(raw.lens.content) : null; } catch { lens = null; }
    const daily = arr(raw.daily);
    return {
      follow: raw.follow || null,
      weekly: raw.weekly || null,
      extra, lens, daily,
      weeks: arr(raw.weeks),
      reports: arr(raw.reports),
      ev: raw.ev || null,
      cal: raw.cal ? raw.cal.map(calRow) : null,
      week: raw.calWeek || null,
      op: { sched: daily[0]?.body?.sched },
    };
  }

  // 원자료 전부 → D
  function build(raw) {
    const S = series(raw);
    const { charts: top, moreCharts } = charts(S, raw);
    // raw.runs는 v2_runs 표라서 유튜브 수집 기록(ytRuns)을 따로 넘긴다
    const ch = channels({ videos: raw.videos, runs: raw.ytRuns });
    const rp = reports(raw);
    return {
      series: S,
      ...kospiRows(raw),
      DB: db(raw),
      T: { charts: top, moreCharts, read: ch.read, rest: ch.rest, arch: ch.arch, cos: rp.cos, inds: rp.inds, real: realSectors(S) },
      chAt: ch.at,
    };
  }

  // ── 전략 글의 지표 줄에 1년 흐름과 1년 전 값을 붙인다. 글쓴이가 아니라 화면이 받은 자료에서 온다 ──
  const YOY = new Set(['cpi', 'hcpi', 'pce', 'hpce', 'exPrice', 'exVol']);
  //  asof: 지난 판단을 열 때의 날짜. 그 뒤의 값은 쓰지 않는다
  function fillCard(T, D, asof = null) {
    const lim = asof ? compact(asof) : '99999999', S = Object.fromEntries(Object.entries(D.series || {}).map(([k, L]) => [k, (L || []).filter(r => String(r[0]) <= lim)])), K = (D.kospi || []).filter(r => String(r[0]) <= lim), f20 = K.map((r, i, L) => { const w = i < 19 ? [] : L.slice(i - 19, i + 1).map(x => x[4]); return [r[0], w.length && w.every(num) ? w.reduce((s, x) => s + x, 0) : null]; }).filter(r => r[1] != null), cr = K.filter(r => num(r[7])).map(r => [r[0], r[7]]);
    const of = k => (k === 'foreign20' ? f20 : k === 'credit' ? cr : (S[k] || []).filter(r => num(r[1]))), jo = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v / 1e4).toFixed(1)}조`, show = (k, v) => (k === 'foreign20' ? jo(v) : k === 'credit' ? `${(v / 1e4).toFixed(1)}조` : /^arr/.test(k) ? `$${Math.round(v)}B` : k === 'vix' ? v.toFixed(1) : /^ex/.test(k) ? `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v))}` : v.toFixed(2)), unit = k => (YOY.has(k) || k === 'y10' ? '%' : k === 'hy' ? '%p' : '');
    for (const r of arr(T.card)) {
      const L = arr(r.spKey).map(k => [k, of(k)]).filter(([, s]) => s.length > 1); if (!L.length) continue; const ago = s => { const e = s.at(-1)[0], d = `${+e.slice(0, 4) - 1}${e.slice(4)}`, p = s.filter(x => x[0] <= d).at(-1); return p ? p[1] : null; };
      r.sp = L.map(([k, s]) => { const e = s.at(-1)[0], from = `${+e.slice(0, 4) - 1}${e.slice(4)}`, w = s.filter(x => x[0] >= from).map(x => x[1]), n = Math.max(1, Math.ceil(w.length / 52)); return w.filter((_, i) => (w.length - 1 - i) % n === 0); });
      const old = L.map(([k, s]) => [k, ago(s)]); if (old.every(x => x[1] != null)) r.y1 = old.map(([k, v]) => show(k, v)).join(' / ') + unit(L[0][0]);
      if (r.live === 'arr') { r.now = L.map(([k, s]) => show(k, s.at(-1)[1])).join(' / '); const e = L.map(([, s]) => s.at(-1)[0]).sort().at(-1); r.asof = `발표 ${+e.slice(4, 6)}/${+e.slice(6)}`; const up = L.map(([, s]) => s.at(-1)[1] > s.at(-2)[1]); r.pos = up.every(Boolean) ? '늘어남' : up.some(Boolean) ? '한쪽만 늘어남' : '멈춤'; r.tone = up.every(Boolean) ? 'up' : up.some(Boolean) ? 'mid' : 'dn'; }
      if (r.live === 'credit') { const s = L[0][1], v = s.at(-1)[1], p = s.slice(-21)[0][1]; r.now = show('credit', v); r.asof = `${+s.at(-1)[0].slice(4, 6)}/${+s.at(-1)[0].slice(6)}`; r.pos = v < p ? '가벼워짐' : '무거워짐'; r.tone = v < p ? 'up' : 'mid'; }
    }
    T.card = arr(T.card).filter(r => !r.live || r.now); return T;
  }
  // 미인주의 주봉과 20주선, 회사의 공시와 계약
  function fillPicks(T, raw, asof = null) {
    const lim = asof ? compact(asof) : '99999999';
    for (const a of arr(T.picks)) { const w = (raw.fishWk?.[a.m]?.[a.c] || []).filter(r => `20${r[0]}` <= lim); if (w?.length) { a.p = w.map(r => [`20${r[0]}`, r[4]]); if (w.length >= 20) { const m = w.slice(-20).reduce((s, r) => s + r[4], 0) / 20; a.line = Math.round(m * 100) / 100; a.lineName = `20주선 ${a.m === 'us' ? '$' + a.line.toFixed(2) : Math.round(m).toLocaleString('en-US') + '원'}`; } }
      const seen = new Set(), ev = []; for (const s of arr(raw.sets)) if (s.k === `news.${a.m}` && compact(s.d) <= lim) for (const x of arr(s.v?.[a.c])) if (/공급계약|시설투자|증자|인수|실적/.test(x[0]) && (a.m === 'us' || x[4] === '공시') && !seen.has(x[1] + x[2])) { seen.add(x[1] + x[2]); ev.push([compact(x[1]), x[2]]); } a.ev = ev.sort((x, y) => (x[0] < y[0] ? -1 : 1)).slice(-5); }
    return T;
  }
  const api = { fillCard, fillPicks, pick, yoy, minus, weekly, monthly, atOrBefore, series, obsSeries, realSectors, arrSeries, charts, latestRevs, kospiRows, channels, reports, calRow, db, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LoadCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
