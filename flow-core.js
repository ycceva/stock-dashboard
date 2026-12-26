// 외국인 유동성 계산과 해석 (index.html '외국인 유동성: 지금 늘고 있나' 칸이 쓴다).
// 자료: kr-flow 함수(ECOS 외국인 순매수·시총·환율, iShares EWY·EEM·IEMG 일별 주식 수와 NAV),
//       data/short.json(KRX 코스피 공매도 거래·순보유잔고 합계, 예탁결제원 대차거래추이. 매일 저녁 자동 수집).
//       data/foreign_today.json(네이버 증권 코스피 외국인 순매수 당일 집계. ECOS가 하루 늦어서 그 사이 날만 채운다).
//       detail에만: data/futures.json(KRX 코스피200 선물 외국인 순매수, 12/22부터 하루씩), data/credit.json(금투협 신용잔고, 예탁금, 반대매매).
//
// [방아쇠] 돈이 지금 늘고 있나: 오늘, 이번 주(최근 5거래일), 이번 달(최근 20거래일) 합계를 지난주, 지난달과 비교한다.
//  모든 흐름은 '하루에 얼마나 늘고 줄었나(조 원)'로 맞춘다.
//  - 외국인 현물 순매수(ECOS).
//  - 해외 ETF 자금 = EPFR 펀드플로우(유료) 대용. 순유입 = 주식 수 변화 × 그날 NAV(달러).
//    EWY는 전부, EEM과 IEMG는 한국 비중만큼(지금 비중을 과거에도 쓴다. 대략값).
//    EEM, IEMG는 원자료의 주식 수가 드문드문 바뀌어(1년에 수십 번) 하루, 주 단위 시점은 EWY보다 덜 정확하다.
//  - 공매도 순증: 코스피 공매도 잔고의 시가총액 대비 비율 변화 × 그날 시가총액. 주가가 올라 잔고 금액만 커진 부분을 뺀다.
//    음수 = 공매도를 갚는 중(숏커버링). 잔고는 이틀쯤 늦게 나온다.
//  - 대차 순증 = (그날 대차 체결 주식 수 − 상환 주식 수) × 그날 평균 단가(잔고 금액 ÷ 잔고 주식 수). 상장주식 전체.
//    양수 = 공매도하려고 새로 빌려 감(대기 물량 증가), 음수 = 갚는 중. 하루 늦게 나온다.
//  - 외국인 공매도 거래: 기간 하루 평균을 지난 같은 기간 평균과 비교(%).
//  - 원/달러: 기간 동안의 변화. 내리면(원화 강세) 외국인에게 환차익이라 들어오는 쪽.
//  판정 신호: 외국인 이번 주 순매수, 해외 ETF 이번 주 순유입, 원/달러 이번 주 하락, 공매도 이번 주 감소, 대차 이번 주 감소.
//   켜진 신호가 절반을 넘으면 '돈이 들어오는 쪽'. 이번 달 외국인 합계가 아직 마이너스면 '유입 전환', 플러스면 '유입'.
//   절반 이하면 이번 달 합계가 플러스일 때 '유입 둔화', 마이너스일 때 '유출'.
// [연료] 얼마나 비워 뒀나: 같은 흐름의 1개월, 6개월, 1년 합계(조 원)와 지금 상태, 1년 추이.
// [해석] 줄마다 판정 배지와 한 줄 풀이, 지표 설명(DESC), 맨 위 결론·행동·주의. 규칙은 interpretRow, interpretFuel, summarize.
// 주의: 2004년 이후로 확인해 보면 이런 신호는 지금 돈의 방향을 빨리 보여 줄 뿐, 이후 코스피 수익률을 크게 가르지는 않았다.
(function (root) {
  const WEEK = 5, MONTH = 20, SPARK = 60;
  const STATES = { in: '유입', turn: '유입 전환', fade: '유입 둔화', out: '유출' };
  // 지표 설명: 이 숫자가 무엇이고 왜 보나
  const DESC = {
    FOREIGN: '외국인이 코스피에서 산 금액 − 판 금액. 외국인 돈의 흐름을 가장 직접 보여 줌.',
    FUND: '미국에 상장된 한국, 신흥국 ETF에 새로 들어온 돈 중 한국 몫. 해외 펀드가 한국에 돈을 넣는지(EPFR 대용).',
    BAL: '공매도로 판 뒤 아직 갚지 않은 물량의 하루 변화. 줄면 되사서 갚는 중(숏커버링)이라 주가에 받침.',
    LEND: '공매도하려고 빌려 간 주식의 하루 변화(빌림 − 갚음). 늘면 공매도 대기 물량이 쌓임.',
    FSHORT: '외국인이 하루에 공매도로 판 금액. 늘면 하락에 거는 힘이 세짐.',
    FX: '원/달러 환율. 원화가 강해지면 외국인은 주가 수익에 환차익까지 얻어 들어올 유인이 커짐.',
  };
  const FUEL_DESC = {
    FOREIGN: '외국인이 그동안 판 만큼 한국 비중이 낮아져 있음. 많이 팔았을수록 돌아올 여지가 큼.',
    ETF: '해외 ETF로 들어온 한국 자금의 합계. 계속 들어오면 지수를 받치는 돈.',
    BAL: '그동안 쌓인 공매도. 반등 때 되사야 할 연료이자 하락 베팅의 크기.',
    LEND: '그동안 쌓인 대차. 공매도 대기 물량이자 나중에 갚아야 할 물량.',
  };

  // 값이 있는 날만 골라 { dates, values }
  function pick(data, id) {
    const dates = [], values = [];
    (data.series[id] || []).forEach((v, i) => { if (v != null) { dates.push(data.dates[i]); values.push(v); } });
    return { dates, values };
  }

  const sum = a => a.reduce((s, v) => s + v, 0);
  const avg = a => (a.length ? sum(a) / a.length : null);
  // 끝에서 from번째부터 n개(from = 0이면 가장 최근 n개)
  const tail = (a, n, from = 0) => (a.length >= n + from ? a.slice(a.length - n - from, a.length - from) : null);

  // 날짜순 기준 자료에서 d 이전(포함) 가장 최근 값
  function stepper(base) {
    let j = -1;
    return d => {
      while (j + 1 < base.dates.length && base.dates[j + 1] <= d) j++;
      return j < 0 ? null : base.values[j];
    };
  }

  // ECOS는 외국인 순매수를 다음 영업일에야 올린다. 그 사이 날은 네이버 증권 당일 집계(data/foreign_today.json)로 채운다.
  // ECOS 마지막 날보다 뒤인 날만 붙이고, ECOS에 그날이 들어오면 ECOS 값을 쓴다. extra = 당일 집계로 채운 날.
  function withToday(fnb, today) {
    const last = fnb.dates[fnb.dates.length - 1] || '';
    const dates = [...fnb.dates], values = [...fnb.values], extra = [];
    (today?.dates || []).forEach((d, i) => {
      const v = today.foreign?.[i];
      if (d > last && v != null) { dates.push(d); values.push(v); extra.push(d); }
    });
    return { dates, values, extra };
  }

  // 펀드 순유입(달러): 주식 수와 NAV가 다 있는 날끼리 앞날과의 주식 수 차이 × 그날 NAV × 그날 한국 비중
  //  한국 비중은 오늘 값만 공개된다. 과거 비중은 상대 성과로 거꾸로 추정한다:
  //  그날 비중 = 오늘 비중 × (EWY NAV 그날/오늘) ÷ (그 펀드 NAV 그날/오늘). 한국이 신흥국보다 더 오르면 비중이 커진 만큼.
  //  MSCI 분기 조정은 반영하지 못한다. EWY는 한국 100%라 그대로.
  function fundFlows(data, names, weights, anchor = 'EWY') {
    const byDate = new Map();
    const lastOf = id => { const a = data.series[id] || []; for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
    const ankNav = data.series[anchor + '_NAV'] || [], ankLast = lastOf(anchor + '_NAV');
    for (const n of names) {
      const w = weights[n];
      if (!w) continue;
      const navLast = lastOf(n + '_NAV'), drift = n !== anchor && ankLast && navLast;
      let prev = null, ank = null;
      data.dates.forEach((d, i) => {
        if (ankNav[i] != null) ank = ankNav[i];
        const s = data.series[n + '_SH']?.[i], nav = data.series[n + '_NAV']?.[i];
        if (s == null || nav == null) return;
        const wd = drift && ank ? w * (ank / ankLast) / (nav / navLast) : w;
        if (prev != null) byDate.set(d, (byDate.get(d) || 0) + (s - prev) * nav * wd);
        prev = s;
      });
    }
    const dates = [...byDate.keys()].sort();
    return { dates, values: dates.map(d => byDate.get(d)) };
  }

  // 달러 흐름을 그날(없으면 직전 날) 원/달러로 원화로
  function toWon(flow, fx) {
    const at = stepper(fx);
    return { dates: flow.dates, values: flow.dates.map((d, i) => flow.values[i] * (at(d) ?? 0)) };
  }

  // 공매도 순증(억 원): 잔고/시총 비율의 하루 변화 × 그날 시총
  function shortFlows(bal, mcap) {
    const at = stepper(mcap);
    const dates = [], values = [];
    let prev = null;
    bal.dates.forEach((d, i) => {
      const m = at(d);
      if (!m) return;
      const r = bal.values[i] / m;
      if (prev != null) { dates.push(d); values.push((r - prev) * m); }
      prev = r;
    });
    return { dates, values };
  }

  // 대차 순증(억 원): (체결 − 상환 주식 수) × 그날 평균 단가
  function lendFlows(lend) {
    const dates = [], values = [];
    (lend?.dates || []).forEach((d, i) => {
      const amt = lend.bal[i], sh = lend.shares[i];
      if (amt == null || !sh || lend.ccl[i] == null || lend.rdpt[i] == null) return;
      dates.push(d);
      values.push((lend.ccl[i] - lend.rdpt[i]) * amt / sh);
    });
    return { dates, values };
  }

  // 흐름 지표: 기간 합계와 지난 같은 기간 합계
  function flowRow(base, scale) {
    const v = base.values.map(x => x / scale);
    const w = tail(v, WEEK), pw = tail(v, WEEK, WEEK), m = tail(v, MONTH), pm = tail(v, MONTH, MONTH);
    return {
      kind: 'flow', dates: base.dates, values: v,
      today: v.length ? v[v.length - 1] : null,
      week: w && sum(w), prevWeek: pw && sum(pw),
      month: m && sum(m), prevMonth: pm && sum(pm),
    };
  }

  // 잔고·가격 지표: 기간 동안의 변화
  function levelRow(base, scale) {
    const v = base.values.map(x => x / scale);
    const n = v.length, last = n ? v[n - 1] : null;
    const back = k => (n > k ? last - v[n - 1 - k] : null);
    return { kind: 'level', dates: base.dates, values: v, now: last, today: back(1), week: back(WEEK), month: back(MONTH) };
  }

  // 공매도 거래처럼 '평균이 늘었나'를 보는 지표: 하루 평균과 지난 같은 기간 평균 대비 %
  function rateRow(base, scale) {
    const v = base.values.map(x => x / scale);
    const pct = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);
    const w = avg(tail(v, WEEK) || []), pw = avg(tail(v, WEEK, WEEK) || []);
    const m = avg(tail(v, MONTH) || []), pm = avg(tail(v, MONTH, MONTH) || []);
    return {
      kind: 'rate', dates: base.dates, values: v, today: v.length ? v[v.length - 1] : null,
      week: w, weekPct: pct(w, pw), month: m, monthPct: pct(m, pm),
    };
  }

  // 최근 days일 누적(기간 첫날 = 0)
  function cumLine(base, scale, endDate, days) {
    const cut = new Date(Date.parse(endDate) - days * 86400000).toISOString().slice(0, 10);
    const from = base.dates.findIndex(d => d > cut);
    if (from < 0) return null;
    const dates = base.dates.slice(from).filter(d => d <= endDate);
    if (!dates.length) return null;
    let s = 0;
    const values = base.values.slice(from, from + dates.length).map(x => (s += x / scale));
    const now = values[values.length - 1], hi = Math.max(...values);
    return { dates, values, now, hi, fromHi: now - hi };
  }

  // ── 해석 ─────────────────────────────────────────────
  // 조사: 끝 글자 받침에 따라 '으로/로', '은/는'
  const jong = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 ? c % 28 : 0; };
  const ro = w => w + (jong(w) && jong(w) !== 8 ? '으로' : '로');
  const eun = w => w + (jong(w) ? '은' : '는');
  const f1 = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : 1);

  // 흐름 줄 한 줄 풀이. words: [늘 때 말, 줄 때 말], good: +1이면 플러스가 들어오는 쪽
  function flowText(r, unit, words) {
    const [plus, minus] = words;
    const w = r.week, p = r.prevWeek;
    if (w == null) return null;
    const goodNow = w * r.good > 0;
    const badge = goodNow ? '들어오는 쪽' : '나가는 쪽';
    const word = w > 0 ? plus : minus;
    let t, short;
    if (p == null) { t = `이번 주 ${word} ${f1(w)}${unit}`; short = word; }
    else if ((w > 0) !== (p > 0)) { t = `이번 주 ${ro(word)} 돌아섬 (${f1(p)} → ${f1(w)}${unit})`; short = `${ro(word)} 돌아섬`; }
    else if (Math.abs(w) > Math.abs(p)) { t = `${word} 규모가 커지는 중 (${f1(p)} → ${f1(w)}${unit})`; short = `${word} 커지는 중`; }
    else { t = `${eun(word)} 이어지지만 규모는 줄어듦 (${f1(p)} → ${f1(w)}${unit})`; short = `${word} 줄어드는 중`; }
    if (r.month != null && (r.month > 0) !== (w > 0)) t += `. 이번 달 합계는 아직 ${f1(r.month)}${unit}`;
    return { text: t, short, tone: goodNow ? 'up' : 'dn', badge };
  }

  function interpretRow(r) {
    if (r.missing) return null;
    switch (r.key) {
      case 'FOREIGN': return flowText(r, '조', ['순매수', '순매도']);
      case 'FUND': return flowText(r, '억$', ['유입', '유출']);
      case 'BAL': {
        const t = flowText(r, '조', ['공매도 증가', '숏커버링']);
        if (t) { t.text += r.week < 0 ? ': 공매도를 갚으려 되사는 중, 주가에 받침' : ': 하락에 거는 공매도가 늘어남'; t.badge = r.week < 0 ? '숏커버링' : '공매도 증가'; t.short = r.week < 0 ? '되사서 갚는 중, 주가에 받침' : '하락 베팅 늘어남'; }
        return t;
      }
      case 'LEND': {
        const t = flowText(r, '조', ['대차 증가', '대차 상환']);
        if (t) { t.text += r.week > 0 ? ': 공매도용으로 주식을 새로 빌려 가는 중, 공매도 대기 물량이 쌓임' : ': 빌린 주식을 갚는 중, 공매도 대기 물량이 줄어듦'; t.badge = r.week > 0 ? '경계' : '대차 상환'; t.short = r.week > 0 ? '공매도 대기 물량 쌓이는 중' : '빌린 주식 갚는 중'; }
        return t;
      }
      case 'FSHORT': {
        if (r.weekPct == null) return null;
        const p = r.weekPct;
        if (Math.abs(p) < 10) return { text: `외국인 공매도는 지난주와 비슷 (${f1(p)}%)`, short: '지난주와 비슷', tone: '', badge: '비슷' };
        return p < 0
          ? { text: `외국인 공매도가 지난주보다 ${Math.abs(p).toFixed(0)}% 줄어듦: 하락 베팅이 약해짐`, short: '하락 베팅 약해짐', tone: 'up', badge: '약해짐' }
          : { text: `외국인 공매도가 지난주보다 ${p.toFixed(0)}% 늘어남: 하락 베팅이 강해짐`, short: '하락 베팅 강해짐', tone: 'dn', badge: '강해짐' };
      }
      case 'FX': {
        if (r.week == null) return null;
        return r.week < 0
          ? { text: `이번 주 ${Math.abs(r.week).toFixed(1)}원 내림(원화 강세): 외국인에게 환차익이라 들어올 유인`, short: '원화 강세, 환차익 기대', tone: 'up', badge: '들어올 유인' }
          : { text: `이번 주 ${r.week.toFixed(1)}원 오름(원화 약세): 외국인에게 환손실이라 빠질 유인`, short: '원화 약세, 환손실 부담', tone: 'dn', badge: '빠질 유인' };
      }
    }
    return null;
  }

  function interpretFuel(r) {
    if (r.missing || r.y1 == null) return null;
    switch (r.key) {
      case 'FOREIGN':
        return r.y1 < 0
          ? { text: `1년간 ${f1(-r.y1).replace('+', '')}조를 팔아 한국 비중을 크게 줄여 둠: 다시 사들일 여지(연료)가 큼`, short: '많이 팔아 둬서 돌아올 여지 큼', tone: 'up', badge: '연료 큼' }
          : { text: `1년간 ${f1(r.y1)}조를 사 들여 이미 비중이 높음: 추가로 살 여지는 작음`, short: '이미 많이 사서 여지 작음', tone: 'dn', badge: '연료 작음' };
      case 'ETF': {
        const stall = r.m6 != null && Math.abs(r.m1) < Math.abs(r.m6) / 12;
        return {
          text: `1년간 ${f1(r.y1)}조${r.m6 != null ? `, 6개월 ${f1(r.m6)}조` : ''}, 최근 1개월 ${f1(r.m1)}조` +
            (stall ? ': 들어오던 ETF 자금이 최근 멈춤' : r.m1 > 0 ? ': ETF 자금이 계속 들어오는 중' : ': ETF 자금이 최근 빠지는 중'),
          tone: stall ? '' : r.m1 > 0 ? 'up' : 'dn',
          badge: stall ? '멈춤' : r.m1 > 0 ? '유입 중' : '유출 중',
          short: stall ? '들어오다 최근 한 달 멈춤' : r.m1 > 0 ? '계속 들어오는 중' : '최근 빠지는 중',
        };
      }
      case 'BAL':
      case 'LEND': {
        const what = r.key === 'BAL' ? '공매도' : '대차';
        const span = r.m6 ?? r.y1;
        return span > 0
          ? { text: `${what}가 ${r.m6 != null ? '6개월' : '그동안'} ${f1(span)}조 쌓임: 반등 때 되사야 할 물량(숏커버링 연료)이지만, 아직은 하락에 건 돈이 많다는 뜻`, short: '반등 때 되사야 할 물량, 하락 베팅도 많음', tone: 'dn', badge: '숏 쌓임' }
          : { text: `${what}가 ${r.m6 != null ? '6개월' : '그동안'} ${f1(span)}조 풀림: 하락 베팅이 줄어든 상태`, short: '하락 베팅이 줄어든 상태', tone: 'up', badge: '숏 풀림' };
      }
    }
    return null;
  }

  // 맨 위 결론: 한 줄 결론, 행동, 주의할 점
  function summarize(state, by, fuelBy) {
    const HEAD = {
      turn: '외국인 돈이 막 돌아오기 시작했어요. 다만 한 달 합계는 아직 마이너스라 추세가 굳은 건 아니에요.',
      in: '외국인 돈이 들어오는 중이고, 한 달 합계도 플러스예요.',
      fade: '한 달로는 들어왔지만, 이번 주는 들어오는 힘이 약해졌어요.',
      out: '외국인 돈이 빠지는 중이에요.',
    };
    const ACT = {
      turn: '초기 신호 구간. 한 번에 사기보다 나눠서 비중을 늘리고, 다음 주에도 외국인 순매수와 ETF 유입이 이어지는지 확인하세요.',
      in: '추세 유입 구간. 보유는 유지하고 조정 때 추가를 생각할 수 있어요. 신호가 절반 아래로 떨어지면 경계로 바꾸세요.',
      fade: '새로 사는 건 잠시 쉬고 지켜보세요. 다음 주 외국인이 순매도로 돌아서는지가 관건이에요.',
      out: '비중 늘리기는 보류하세요. 아래 신호가 절반 넘게 켜질 때까지 기다리는 게 안전해요.',
    };
    // 주의할 점: tone 'up' = 좋은 쪽 근거, 'dn' = 경계할 점
    const notes = [];
    if (by.BAL && !by.BAL.missing && by.BAL.week < 0 && by.FOREIGN?.week > 0) notes.push({ tone: 'up', text: '숏커버링과 외국인 순매수가 같이 나왔어요. 반등 초기에 자주 보이는 조합이에요.' });
    if (fuelBy.FOREIGN && !fuelBy.FOREIGN.missing && fuelBy.FOREIGN.y1 < 0) notes.push({ tone: 'up', text: `연료가 넉넉해요. 외국인이 1년간 ${f1(-fuelBy.FOREIGN.y1).replace('+', '')}조를 팔아 둬서, 돌아오면 살 여지가 커요.` });
    if (by.LEND && !by.LEND.missing && by.LEND.week > 0) notes.push({ tone: 'dn', text: '대차가 계속 늘고 있어요. 공매도할 물량이 쌓이는 중이라 반등이 막힐 수 있어요.' });
    if (by.FUND && by.FOREIGN && by.FUND.week != null && by.FOREIGN.week != null && (by.FUND.week > 0) !== (by.FOREIGN.week > 0)) {
      notes.push(by.FOREIGN.week > 0
        ? { tone: 'dn', text: '외국인은 사는데 해외 ETF로는 돈이 빠졌어요. 지수 자금은 아직 안 들어와요.' }
        : { tone: 'dn', text: '해외 ETF로는 들어오는데 외국인 전체는 팔았어요. 큰손 매도가 더 커요.' });
    }
    // 신호는 절반 넘게 켜졌는데 외국인은 이번 주에도 팔았으면, 돌아온다거나 들어온다고 쓰지 않는다(12/26 채점에서 걸린 모순)
    const w = by.FOREIGN?.week;
    if ((state === 'turn' || state === 'in') && w < 0) return { head: `돈을 받치는 신호는 늘었지만, 외국인은 이번 주에도 ${f1(-w).replace('+', '')}조를 팔았어요. 돌아왔다고 보기엔 일러요.`,
      action: '비중 늘리기는 외국인이 한 주 합계로 사기 시작하는지 확인한 뒤에 하세요.', notes };
    return { head: state ? HEAD[state] : null, action: state ? ACT[state] : null, notes };
  }

  // ── 질문 카드 4장: 제목에 결론, 판정 칩, 핵심 숫자 3개, 마지막 해석 한 줄 ──
  // 숫자 표시: 조와 억$는 100 이상 0자리, 1 이상 1자리, 그 아래 2자리. 원은 1자리, 억은 0자리
  function fmt(v, unit, sign = true) {
    if (v == null) return '–';
    const a = Math.abs(v);
    const dg = unit === '억' ? 0 : unit === '원' ? 1 : a >= 100 ? 0 : a >= 1 ? 1 : 2;
    const body = a.toLocaleString('ko-KR', { minimumFractionDigits: dg, maximumFractionDigits: dg }) + unit;
    return (sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : '') + body;
  }
  const toneOf = (v, good) => (v == null || v === 0 ? '' : v * good > 0 ? 'up' : 'dn');

  function themeFlow(F, E) {
    const fUp = F.week > 0, eUp = E.week > 0;
    const started = fUp && F.prevWeek != null && F.prevWeek <= 0;
    const chip = fUp && eUp ? { text: started ? '유입 시작' : '유입', tone: 'up' }
      : !fUp && !eUp ? { text: '유출', tone: 'dn' } : { text: '엇갈림', tone: 'mid' };
    let insight = `외국인 현물은 지난주 ${fmt(F.prevWeek, '조')}에서 이번 주 ${fmt(F.week, '조')}` +
      (started ? ', 순매수로 돌아섰어요. ' : !fUp && F.prevWeek > 0 ? ', 순매도로 돌아섰어요. ' : '예요. ') +
      `해외 ETF는 ${fmt(E.week, '억$')}` + (fUp === eUp ? '로 같은 방향이라 신호가 강해요.' : '로 방향이 엇갈려 신호가 약해요.');
    if (F.month != null && (F.month > 0) !== fUp) insight += ` 다만 이번 달 합계는 아직 ${fmt(F.month, '조')}라 추세가 바뀌었다고 보기엔 일러요.`;
    return {
      key: 'FLOW', title: '외국인 돈은 지금', conclusion: F.note?.short, chip,
      ask: '외국인 현물 순매수와 해외 ETF 자금이 이번 주 어느 쪽으로 움직였나',
      tiles: [
        { label: '외국인 이번 주', value: fmt(F.week, '조'), sub: `지난주 ${fmt(F.prevWeek, '조')}`, tone: toneOf(F.week, 1), hl: true },
        { label: '해외 ETF 이번 주', value: fmt(E.week, '억$'), sub: `지난주 ${fmt(E.prevWeek, '억$')}`, tone: toneOf(E.week, 1) },
        { label: '외국인 이번 달', value: fmt(F.month, '조'), sub: `지난달 ${fmt(F.prevMonth, '조')}`, tone: toneOf(F.month, 1) },
      ],
      insight,
    };
  }

  function themeFuel(FU, ET) {
    if (FU.missing) return null;
    const ratio = ET && !ET.missing && FU.y1 ? Math.abs(ET.y1 / FU.y1) * 100 : null;
    const insight = FU.y1 < 0
      ? `외국인은 1년간 ${fmt(-FU.y1, '조', false)}를 팔아 한국 비중을 크게 낮춰 뒀어요. ` +
        (ratio != null ? `해외 ETF로는 ${fmt(ET.y1, '조', false)}가 ${ET.y1 >= 0 ? '들어왔지만' : '빠졌고'} 외국인 매도의 ${ratio.toFixed(0)}% 수준이에요. ` +
          ({ '멈춤': '최근 한 달은 그마저 멈췄어요. ', '유입 중': '최근에도 들어오는 중이에요. ', '유출 중': '최근엔 빠지는 중이에요. ' }[ET.note?.badge] || '') : '') +
        '외국인 매도가 멈추면 되돌아올 여지가 커요.'
      : `외국인은 1년간 ${fmt(FU.y1, '조', false)}를 사 들여 이미 비중이 높아요. 추가로 살 여지는 작아요.`;
    return {
      key: 'FUEL', title: '연료: 그동안 비워 둔 자리', conclusion: `1년 ${fmt(FU.y1, '조')}`,
      chip: { text: FU.note?.badge, tone: FU.note?.tone },
      ask: '외국인이 1년간 얼마나 팔아 한국 비중을 낮춰 뒀나, 해외 ETF 자금은 쌓였나',
      tiles: [
        { label: '외국인 1년', value: fmt(FU.y1, '조'), sub: FU.status, tone: toneOf(FU.y1, 1), hl: true },
        { label: '외국인 6개월', value: fmt(FU.m6, '조'), sub: `1개월 ${fmt(FU.m1, '조')}`, tone: toneOf(FU.m6, 1) },
        ET && !ET.missing
          ? { label: '해외 ETF 1년', value: fmt(ET.y1, '조'), sub: `1개월 ${fmt(ET.m1, '조')}, ${ET.note?.badge || ''}`, tone: toneOf(ET.y1, 1) }
          : { label: '해외 ETF 1년', value: '–', sub: '자료 없음', tone: '' },
      ],
      insight,
    };
  }

  function themeShort(B, L, S) {
    if (B.missing && L.missing) return null;
    const bDown = !B.missing && B.week < 0, lUp = !L.missing && L.week > 0;
    const chip = B.missing || L.missing ? { text: B.missing ? L.note?.badge : B.note?.badge, tone: (B.missing ? L : B).note?.tone }
      : bDown && !lUp ? { text: '숏커버링', tone: 'up' }
      : !bDown && lUp ? { text: '숏 증가', tone: 'dn' } : { text: '엇갈림', tone: 'mid' };
    const conclusion = [B.missing ? null : bDown ? '공매도는 갚는 중' : '공매도 늘어남',
      L.missing ? null : lUp ? '대차는 쌓이는 중' : '대차도 상환'].filter(Boolean).join(', ');
    const parts = [];
    if (!B.missing) parts.push(`공매도는 이번 주 ${fmt(B.week, '조')}${bDown ? '로 줄어 되사서 갚는 숏커버링이 나왔어요.' : '로 늘어 하락 베팅이 커졌어요.'}`);
    if (!L.missing) parts.push(`대차는 ${fmt(L.week, '조')}${lUp ? '로 늘어 공매도할 주식을 계속 빌려 가는 중이라, 반등이 막힐 수 있어요.' : '로 줄어 빌린 주식을 갚는 중이에요.'}`);
    if (!S.missing && S.weekPct != null) parts.push(`외국인 공매도 거래는 지난주보다 ${Math.abs(S.weekPct).toFixed(0)}% ${S.weekPct < 0 ? '줄었어요.' : '늘었어요.'}`);
    return {
      key: 'SHORT', title: '숏 세력', conclusion, chip,
      ask: '공매도를 갚고 있나(숏커버링), 공매도할 주식을 더 빌려 가나',
      tiles: [
        B.missing ? { label: '공매도 이번 주', value: '–', sub: '자료 수집 중', tone: '' }
          : { label: '공매도 이번 주', value: fmt(B.week, '조'), sub: `지난주 ${fmt(B.prevWeek, '조')}`, tone: toneOf(B.week, -1), hl: true },
        L.missing ? { label: '대차 이번 주', value: '–', sub: '자료 수집 중', tone: '' }
          : { label: '대차 이번 주', value: fmt(L.week, '조'), sub: `지난주 ${fmt(L.prevWeek, '조')}`, tone: toneOf(L.week, -1) },
        S.missing ? { label: '외국인 공매도', value: '–', sub: '자료 수집 중', tone: '' }
          : { label: '외국인 공매도 하루 평균', value: fmt(S.week, '억', false), sub: S.weekPct == null ? '' : `지난주보다 ${S.weekPct > 0 ? '+' : S.weekPct < 0 ? '−' : ''}${Math.abs(S.weekPct).toFixed(0)}%`, tone: toneOf(S.weekPct, -1) },
      ],
      insight: parts.join(' '),
    };
  }

  function themeFx(X, ma) {
    const strong = X.week < 0;
    const below = ma != null && X.now < ma;
    return {
      key: 'FX', title: '환율', conclusion: `${strong ? '원화 강세' : '원화 약세'}, 이번 주 ${fmt(X.week, '원')}`,
      chip: { text: X.note?.badge, tone: X.note?.tone },
      ask: '외국인이 주가 수익에 더해 환차익을 기대할 수 있나',
      tiles: [
        { label: '원/달러 지금', value: fmt(X.now, '원', false), sub: ma == null ? '' : `20일 평균 ${fmt(ma, '원', false)}`, tone: below ? 'up' : 'dn', hl: true },
        { label: '이번 주', value: fmt(X.week, '원'), sub: '5거래일 변화', tone: toneOf(X.week, -1) },
        { label: '이번 달', value: fmt(X.month, '원'), sub: '20거래일 변화', tone: toneOf(X.month, -1) },
      ],
      insight: (ma == null ? '' : `원/달러가 20일 평균보다 ${below ? '아래로 내려왔어요' : '위에 있어요'}. `) +
        (strong ? '원화가 강해지면 외국인은 주가 수익에 환차익까지 얻어 들어올 유인이 커져요.' : '원화가 약해지면 외국인은 환손실 부담에 팔 유인이 커져요.'),
    };
  }

  // 차트 자료: 날짜를 합쳐 여러 선을 한 표로
  function mergeLines(lines) {
    const dates = [...new Set(lines.flatMap(l => l.dates))].sort();
    return { dates, series: lines.map(l => { const m = new Map(l.dates.map((d, i) => [d, l.values[i]])); return dates.map(d => m.get(d) ?? null); }) };
  }
  // 최근 days일 누적(첫날 = 그날 값)
  function cumFrom(r, endDate, days) {
    const cut = new Date(Date.parse(endDate) - days * 86400000).toISOString().slice(0, 10);
    const from = r.dates.findIndex(d => d > cut);
    if (from < 0) return { dates: [], values: [] };
    let s = 0;
    return { dates: r.dates.slice(from), values: r.values.slice(from).map(v => (s += v)) };
  }

  // today: data/foreign_today.json(없어도 됨). ECOS에 아직 없는 최근 날의 외국인 순매수를 채운다.
  function build(data, short, today) {
    const fnb = withToday(pick(data, 'FNB'), today);
    const asOf = fnb.dates[fnb.dates.length - 1];
    const weights = { EWY: 1, EEM: (data.korea?.EEM ?? 0) / 100, IEMG: (data.korea?.IEMG ?? 0) / 100 };
    const fund = fundFlows(data, ['EWY', 'EEM', 'IEMG'], weights);
    const fx = pick(data, 'FX');
    const mcap = pick(data, 'MCAP');
    const bal = { dates: [], values: [] }, fshort = { dates: [], values: [] };
    if (short?.dates) {
      short.dates.forEach((d, i) => {
        if (short.bal?.[i] != null) { bal.dates.push(d); bal.values.push(short.bal[i]); }
        if (short.forShort?.[i] != null) { fshort.dates.push(d); fshort.values.push(short.forShort[i]); }
      });
    }
    const sflow = shortFlows(bal, mcap);
    const lflow = lendFlows(short?.lend);
    const lendNow = short?.lend?.bal?.length ? short.lend.bal[short.lend.bal.length - 1] / 1e4 : null;
    const balNow = bal.values.length ? bal.values[bal.values.length - 1] / 1e4 : null;

    // good: +1이면 값이 클수록 한국으로 돈이 들어오는 쪽, -1이면 작을수록(줄수록)
    const rows = [
      { key: 'FOREIGN', name: '외국인 현물 순매수', sub: '코스피', unit: '조', good: 1, ...flowRow(fnb, 1e4) },
      { key: 'FUND', name: '해외 ETF 자금', sub: 'EPFR 대용: EWY + EEM, IEMG의 한국 몫', unit: '억$', good: 1, ...flowRow(fund, 1e8) },
      sflow.dates.length
        ? { key: 'BAL', name: '공매도 순증', sub: `코스피, 주가 영향 뺌, 이틀 늦음. 잔고 ${balNow?.toFixed(1)}조`, unit: '조', good: -1, ...flowRow(sflow, 1e4) }
        : { key: 'BAL', name: '공매도 순증', sub: 'KRX 자료 수집 중', missing: true },
      lflow.dates.length
        ? { key: 'LEND', name: '대차 순증', sub: `빌림 − 갚음, 상장주식 전체, 하루 늦음. 잔고 ${lendNow?.toFixed(1)}조`, unit: '조', good: -1, ...flowRow(lflow, 1e4) }
        : { key: 'LEND', name: '대차 순증', sub: '공공데이터 자료 수집 중', missing: true },
      fshort.dates.length
        ? { key: 'FSHORT', name: '외국인 공매도 거래', sub: '하루 평균, 지난 같은 기간 대비', unit: '억', good: -1, ...rateRow(fshort, 1) }
        : { key: 'FSHORT', name: '외국인 공매도 거래', sub: 'KRX 자료 수집 중', missing: true },
      { key: 'FX', name: '원/달러', sub: '내리면 원화 강세', unit: '원', good: -1, ...levelRow(fx, 1) },
    ];
    for (const r of rows) {
      if (r.missing) continue;
      r.asOf = r.dates[r.dates.length - 1];
      r.spark = { dates: r.dates.slice(-SPARK), values: r.values.slice(-SPARK) };
      r.note = interpretRow(r);
      r.desc = DESC[r.key];
    }

    const by = Object.fromEntries(rows.map(r => [r.key, r]));
    const sig = (key, name, test) => ({ name, on: !by[key] || by[key].missing || by[key].week == null ? null : test(by[key].week) });
    const signals = [
      sig('FOREIGN', '외국인 이번 주 순매수', w => w > 0),
      sig('FUND', '해외 ETF 이번 주 순유입', w => w > 0),
      sig('FX', '원/달러 이번 주 하락', w => w < 0),
      sig('BAL', '공매도 이번 주 감소(숏커버링)', w => w < 0),
      sig('LEND', '대차 이번 주 감소', w => w < 0),
    ].filter(s => s.on != null);
    const on = signals.filter(s => s.on).length, n = signals.length;
    const majority = on * 2 > n;
    const month = by.FOREIGN.month;
    const state = month == null ? null : month < 0 ? (majority ? 'turn' : 'out') : (majority ? 'in' : 'fade');

    // 연료 표: 같은 흐름의 1개월, 6개월, 1년 합계(조 원). 자료가 1년이 안 되면 있는 데까지.
    const fundWon = toWon(fund, fx);
    const fuelRow = (key, name, sub, base, scale, good, status) => {
      const at = days => cumLine(base, scale, asOf, days);
      const year = at(365);
      if (!year) return { key, name, sub: '자료 수집 중', missing: true };
      const r = {
        key, name, sub, unit: '조', good,
        m1: at(31)?.now ?? null, m6: at(183)?.now ?? null, y1: year.now,
        fromHi: year.fromHi, since: year.dates[0], asOf: year.dates[year.dates.length - 1],
        status: status(year), spark: { dates: year.dates, values: year.values },
      };
      // 자료가 반년이 안 되면 6개월 칸은 비운다
      if (Date.parse(r.asOf) - Date.parse(r.since) < 150 * 86400000) r.m6 = null;
      r.note = interpretFuel(r);
      r.desc = FUEL_DESC[key];
      return r;
    };
    const fmt = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1) + '조';
    const fuel = [
      fuelRow('FOREIGN', '외국인 누적 순매수', '코스피 현물', fnb, 1e4, 1, y => `1년 고점 대비 ${fmt(y.fromHi)}`),
      fuelRow('ETF', '해외 ETF 누적 자금', 'EWY + EEM, IEMG 한국 몫, 원화 환산', fundWon, 1e12, 1, y => `1년 고점 대비 ${fmt(y.fromHi)}`),
      sflow.dates.length
        ? fuelRow('BAL', '공매도 누적 순증', '주가 영향 뺌, 쌓이면 나중에 되사야 할 물량', sflow, 1e4, -1, () => `지금 잔고 ${balNow.toFixed(1)}조`)
        : { key: 'BAL', name: '공매도 누적 순증', sub: 'KRX 자료 수집 중', missing: true },
      lflow.dates.length
        ? fuelRow('LEND', '대차 누적 순증', '공매도 대기 물량', lflow, 1e4, -1, () => `지금 잔고 ${lendNow.toFixed(1)}조`)
        : { key: 'LEND', name: '대차 누적 순증', sub: '공공데이터 자료 수집 중', missing: true },
    ];
    const fuelBy = Object.fromEntries(fuel.map(r => [r.key, r]));

    // 질문 카드와 차트
    const fr = by.FOREIGN, CH = 63; // 최근 3개월쯤(거래일)
    const sum5 = fr.values.map((_, i, a) => (i >= 4 ? a[i] + a[i - 1] + a[i - 2] + a[i - 3] + a[i - 4] : null));
    const fxr = by.FX;
    const ma20 = fxr.values.map((_, i, a) => (i >= 19 ? a.slice(i - 19, i + 1).reduce((x, y) => x + y, 0) / 20 : null));
    const shortLines = ['BAL', 'LEND'].filter(k => !by[k].missing).map(k => ({ key: k, ...cumFrom(by[k], asOf, 92) }));
    const charts = {
      FLOW: {
        dates: fr.dates.slice(-CH), unit: '조',
        series: [
          { label: '외국인 하루 순매수', bars: true, values: fr.values.slice(-CH) },
          { label: '최근 5일 합계', color: '#e0b45e', values: sum5.slice(-CH) },
        ],
      },
      FUEL: (() => {
        const ls = [fuelBy.FOREIGN, fuelBy.ETF].filter(r => r && !r.missing);
        const m = mergeLines(ls.map(r => r.spark));
        return { dates: m.dates, unit: '조', series: ls.map((r, k) => ({ label: r.key === 'FOREIGN' ? '외국인 1년 누적' : '해외 ETF 1년 누적', color: r.key === 'FOREIGN' ? '#7fb6f0' : '#6fd3a2', values: m.series[k] })) };
      })(),
      SHORT: (() => {
        const m = mergeLines(shortLines);
        return { dates: m.dates, unit: '조', series: shortLines.map((l, k) => ({ label: l.key === 'BAL' ? '공매도 3개월 누적' : '대차 3개월 누적', color: l.key === 'BAL' ? '#e0b45e' : '#e88b8b', values: m.series[k] })) };
      })(),
      FX: {
        dates: fxr.dates.slice(-CH), unit: '원',
        series: [
          { label: '원/달러', color: '#7fb6f0', values: fxr.values.slice(-CH) },
          { label: '20일 평균', color: '#777', dash: [4, 3], values: ma20.slice(-CH) },
        ],
      },
    };
    const themes = [
      themeFlow(by.FOREIGN, by.FUND),
      themeFuel(fuelBy.FOREIGN, fuelBy.ETF),
      themeShort(by.BAL, by.LEND, by.FSHORT),
      themeFx(by.FX, ma20[ma20.length - 1]),
    ].filter(Boolean).map((t, k) => ({ ...t, no: k + 1, chart: charts[t.key] }));

    // todayDates: ECOS 반영 전이라 네이버 증권 당일 집계로 채운 외국인 순매수 날짜(화면에 표시)
    // mcap: 유가증권시장 시가총액(억 원). detail의 신용잔고 ÷ 시가총액에 쓴다
    return { asOf, todayDates: fnb.extra, rows, signals, on, n, state, fuel, weights, themes, summary: summarize(state, by, fuelBy), mcap, digest: digest(by) };
  }

  // 수급 요약 하나(12/24 사용자: 투자의견 3번 카드와 3번 탭이 다른 말을 한다). 바둑판, 탭 판정 문장, 투자의견 카드가 모두 이것을 쓴다.
  //  기간은 최근 5거래일 합, 부호는 바둑판과 같다(+가 주가를 받치는 쪽: 공매도와 대차는 갚은 금액)
  function digest(by) {
    const days = by.FOREIGN.dates.slice(-20);
    const WORD = { FUND: ['들어오는 중', '빠지는 중', '들어오다 멈춤', '빠지다 멈춤'], BAL: ['갚는 중', '새로 쌓이는 중', '거의 그대로', '거의 그대로'], LEND: ['갚는 중', '새로 빌리는 중', '거의 그대로', '거의 그대로'] };
    const rows = [['FOREIGN', '외국인'], ['FUND', '해외 ETF'], ['BAL', '공매도'], ['LEND', '대차']].filter(([k]) => by[k] && !by[k].missing && by[k].week != null).map(([key, name]) => {
      const r = by[key], g = r.good, s5 = r.week * g, p5 = r.prevWeek == null ? null : r.prevWeek * g, m = new Map(r.dates.map((d, i) => [d, r.values[i] * g]));
      let word, tone = s5 > 0 ? 'up' : 'dn';
      if (key === 'FOREIGN') {
        const u = streak(r), was = u.prev?.n >= 3 ? `${u.prev.n}일 ${u.pos ? '팔다' : '사다'} ` : '';
        if (u.n > 1) { word = `${u.n}일째 ${u.pos ? '사는' : '파는'} 중`; tone = u.pos ? 'up' : 'dn'; }
        else if (was) { const stop = Math.abs(u.sum) < 0.1; word = `${was}하루 ${stop ? '멈춤' : u.pos ? '삼' : '팖'}`; tone = 'mid'; }
        else word = s5 > 0 ? '사는 쪽' : '파는 쪽';
      } else {
        // 앞 5거래일의 10분의 1도 안 되면 멈춘 것으로 본다
        const stop = p5 != null && Math.abs(s5) < Math.abs(p5) * 0.1;
        word = WORD[key][stop ? (p5 > 0 ? 2 : 3) : s5 > 0 ? 0 : 1];
        if (stop) tone = 'mid';
      }
      return { key, name, unit: r.unit, asOf: r.dates.at(-1), s5, txt: `${s5 > 0 ? '+' : s5 < 0 ? '−' : ''}${Math.abs(s5).toFixed(Math.abs(s5) >= 1 ? 1 : 2)}${r.unit}`, word, tone, vals: days.map(d => m.get(d) ?? null) };
    });
    const names = t => { const a = rows.filter(r => r.key !== 'FOREIGN' && r.tone === t).map(r => r.name); return a.length === 2 ? `${a[0]}와 ${a[1]}` : a.join(', '); };
    const F0 = rows.find(r => r.key === 'FOREIGN'), good = names('up'), bad = names('dn');
    const line = [F0 && `외국인은 ${F0.word}`, [good && `${eun(good)} 받치는 쪽`, bad && `${eun(bad)} 누르는 쪽`].filter(Boolean).join(', ')].filter(Boolean).join('. ');
    return { days, rows, line };
  }

  // ── 3 수급과 차트 탭 시안 4판의 수급 숫자 (build 결과 F와 short.json으로) ──
  //  grid: 최근 20거래일 하루치 값. 모든 줄이 같은 규칙: +가 주가를 받치는 쪽(외국인, ETF는 들어온 돈, 공매도와 대차는 갚은 금액)
  //  칸 상태: 값, 'hol'(그 시장 휴장, 뒤에는 값이 있음), 'wait'(아직 안 나옴)
  const mon = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const jo = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '조';
  const amt = (v, d = 1) => Math.abs(v).toFixed(d) + '조';
  const usd = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '억$';
  // 주별 합계 [그 주 월요일, 합계, 그 주 마지막 자료 날짜]. 화면 막대 이름은 마지막 날짜(12/7: '11/30'이 그 주 시작일이라 낡아 보였음)
  function weekSums(r) {
    const m = {}, end = {};
    r.dates.forEach((d, i) => { const k = mon(d); m[k] = (m[k] || 0) + r.values[i]; if (!end[k] || d > end[k]) end[k] = d; });
    return Object.entries(m).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => [k, v, end[k]]);
  }
  // 끝에서 같은 부호가 며칠 이어졌나, 그 앞 반대 부호 구간
  function streak(r) {
    const v = r.values, n = v.length;
    if (!n) return null;
    const pos = v[n - 1] > 0;
    let k = n - 1, s = 0;
    while (k >= 0 && (v[k] > 0) === pos) { s += v[k]; k--; }
    const run = { pos, n: n - 1 - k, sum: s, from: r.dates[k + 1] };
    let j = k, t = 0;
    while (j >= 0 && (v[j] > 0) !== pos) { t += v[j]; j--; }
    run.prev = k >= 0 ? { n: k - j, sum: t, from: r.dates[j + 1], to: r.dates[k] } : null;
    return run;
  }
  // 외국인 선물(data/futures.json, 억 원) → { dates, values } 조 원
  function futSeries(fut) {
    const r = { dates: [], values: [] };
    (fut?.dates || []).forEach((d, i) => { const v = fut.foreign?.[i]; if (v != null) { r.dates.push(d); r.values.push(v / 1e4); } });
    return r;
  }
  // 값 v가 배열 a에서 몇 % 자리인가(0 = 가장 낮음, 100 = 가장 높음)
  const pctRank = (a, v) => (a.length ? (a.filter(x => x < v).length + a.filter(x => x === v).length / 2) / a.length * 100 : null); // 같은 값은 가운데 자리
  const qAt = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : null; };

  // 개인 빚(data/credit.json, 억 원): 신용잔고 코스피 ÷ 유가증권시장 시가총액, 코스닥 잔고 위치, 반대매매, 예탁금
  //  기준(12/23, 2021-10~ 금투협 자료 5년): 코스피 비율이 자료 기간 상위 10% 안이면 과열, 하위 30%면 낮음.
  //  반대매매 5일 평균이 자료 기간 상위 10% 안이면 급증. 코스닥은 시가총액 자료가 없어 잔고 금액 위치(주가 영향 포함)로 본다.
  function creditDetail(C, mcap) {
    if (!C?.dates?.length) return null;
    const pts = k => { const p = []; C.dates.forEach((d, i) => { const v = C[k]?.[i]; if (v != null) p.push([d, v]); }); return p; };
    const ks = pts('kospi'), kq = pts('kosdaq'), fo = pts('forced'), fp = pts('forcedPct'), dep = pts('deposit');
    if (!ks.length) return null;
    const at = mcap?.dates?.length ? stepper(mcap) : null;
    const ratio = at ? ks.map(([d, v]) => [d, at(d) ? v / at(d) * 100 : null]).filter(x => x[1] != null) : [];
    const rv = ratio.map(x => x[1]), rNow = ratio.at(-1) || null;
    const rPct = rNow ? pctRank(rv, rNow[1]) : pctRank(ks.map(x => x[1]), ks.at(-1)[1]);
    const level = rPct >= 90 ? ['과열', 'dn'] : rPct <= 30 ? ['낮음', 'up'] : ['보통', 'mid'];
    const fv = fo.map(x => x[1]), m5 = fv.map((_, i) => (i >= 4 ? sum(fv.slice(i - 4, i + 1)) / 5 : null)).filter(v => v != null);
    const f5 = m5.at(-1), f5p90 = qAt(m5, 0.9), f5p50 = qAt(m5, 0.5), spike = f5 != null && f5 >= f5p90 && f5 > f5p50;
    const kqv = kq.map(x => x[1]), kqNow = kq.at(-1), kq20 = kq.length > 20 ? kqNow[1] - kq.at(-21)[1] : null;
    const ksNow = ks.at(-1), ks20 = ks.length > 20 ? ksNow[1] - ks.at(-21)[1] : null;
    const depNow = dep.at(-1);
    const out = {
      asOf: C.dates.at(-1), since: C.dates[0],
      kospi: { now: ksNow[1] / 1e4, chg20: ks20 == null ? null : ks20 / 1e4, ratio: rNow?.[1] ?? null, ratioPct: rPct, ratioP30: qAt(rv, 0.3), ratioP90: qAt(rv, 0.9),
        ratioHi: rv.length ? ratio.reduce((a, b) => (b[1] > a[1] ? b : a)) : null, hist: ratio.length ? ratio : null },
      kosdaq: kqNow ? { now: kqNow[1] / 1e4, chg20: kq20 == null ? null : kq20 / 1e4, lo: Math.min(...kqv) / 1e4, hi: Math.max(...kqv) / 1e4, posPct: pctRank(kqv, kqNow[1]) } : null,
      forced: fo.length ? { last: fo.at(-1)[1], lastPct: fp.at(-1)?.[1] ?? null, avg5: f5, p50: f5p50, p90: f5p90, spike, top: fo.reduce((a, b) => (b[1] > a[1] ? b : a)),
        days: fo.slice(-60) } : null,
      deposit: depNow ? { now: depNow[1] / 1e4, creditToDeposit: (C.total?.at(-1) ?? null) != null ? C.total.at(-1) / depNow[1] * 100 : null } : null,
      level, chip: spike ? ['반대매매 급증', 'dn'] : level,
    };
    const yrs = Math.round((Date.parse(out.asOf) - Date.parse(out.since)) / 3.156e10);
    const K = out.kospi, Q = out.kosdaq, Fd = out.forced;
    out.insight = (K.ratio != null
      ? `코스피 신용잔고는 ${K.now.toFixed(1)}조로 시가총액의 ${K.ratio.toFixed(2)}%, 자료가 있는 ${yrs}년 중 ${K.ratioPct >= 50 ? `상위 ${Math.max(1, Math.round(100 - K.ratioPct))}%` : `하위 ${Math.max(1, Math.round(K.ratioPct))}%`}(${level[0]})다. `
      : `코스피 신용잔고는 ${K.now.toFixed(1)}조로 ${yrs}년 중 ${K.ratioPct >= 50 ? `상위 ${Math.max(1, Math.round(100 - K.ratioPct))}%` : `하위 ${Math.max(1, Math.round(K.ratioPct))}%`}다(시가총액을 못 받아 금액 기준). `) +
      (Q ? `코스닥은 ${Q.now.toFixed(1)}조로 ${yrs}년 범위의 ${Q.posPct <= 30 ? '바닥권' : Q.posPct >= 90 ? '꼭대기' : '중간'}이다. ` : '') +
      (Fd ? `반대매매는 최근 5일 평균 ${Math.round(Fd.avg5)}억으로 ${yrs}년 중앙값(${Math.round(Fd.p50)}억)${Fd.avg5 >= Fd.p50 ? '보다 많다' : '보다 적다'}` +
        (Fd.spike ? `. 상위 10% 선(${Math.round(Fd.p90)}억)을 넘어 빚진 매물이 강제로 나오고 있다` : '') + '. ' : '') +
      (spike || level[0] === '과열' ? '하락이 오면 빚이 매도를 키울 수 있는 상태다.' : '지금은 빚이 하락을 크게 키울 상태는 아니다.');
    return out;
  }

  function detail(F, short, ext = {}) {
    const by = Object.fromEntries(F.rows.map(r => [r.key, r])), fu = Object.fromEntries((F.fuel || []).map(r => [r.key, r]));
    const ok = k => by[k] && !by[k].missing;
    const fr = by.FOREIGN, days = fr.dates.slice(-20);
    const fut = futSeries(ext.fut);
    const cell = (r, neg) => {
      if (!r || r.missing) return days.map(() => 'wait');
      const m = new Map(r.dates.map((d, i) => [d, r.values[i]])), last = r.dates[r.dates.length - 1];
      return days.map(d => (m.has(d) ? (neg ? -m.get(d) : m.get(d)) : d < last ? 'hol' : 'wait'));
    };
    const grid = {
      days,
      rows: [
        { key: 'FOREIGN', name: '외국인 순매수', unit: '조', cells: cell(fr) },
        // 선물은 12/22부터 쌓는다. 그 전 날은 'pre'(수집 전)
        { key: 'FUT', name: '외국인 선물', unit: '조', cells: (() => { const m = new Map(fut.dates.map((d, i) => [d, fut.values[i]])), first = fut.dates[0], last = fut.dates.at(-1);
          return days.map(d => (m.has(d) ? m.get(d) : !first || d < first ? 'pre' : d < last ? 'hol' : 'wait')); })() },
        { key: 'FUND', name: '해외 ETF 유입', unit: '억$', cells: cell(by.FUND) },
        { key: 'BAL', name: '공매도 상환', unit: '조', cells: cell(by.BAL, true) },
        { key: 'LEND', name: '대차 상환', unit: '조', cells: cell(by.LEND, true) },
      ],
    };

    // 외국인: 며칠째, 몇 주째
    const run = streak(fr), wk = weekSums(fr), w26 = wk.slice(-26), w10 = wk.slice(-10);
    let c = 0;
    const cum26 = w26.map(([, v]) => (c += v));
    const foreign = {
      today: fr.today, asOf: fr.asOf, run, month: fr.month, prevMonth: fr.prevMonth, y1: fu.FOREIGN?.y1 ?? null,
      weeks: w26, cum26, thisWeek: wk.at(-1), lastWeek: wk.at(-2) || null,
      neg10: w10.filter(([, v]) => v < 0).length, pos10: w10.filter(([, v]) => v > 0).map(([d]) => d),
    };
    foreign.chip = foreign.thisWeek[1] > 0 ? ['순매수 주', 'up'] : ['순매도 주', 'dn'];
    // 선물: 이번 주(현물과 같은 주) 합계, 며칠째, 현물과 같은 쪽인가. 선물은 계약 금액 기준 순매수
    if (fut.dates.length) {
      const wkf = weekSums(fut), tw = wkf.find(x => x[0] === foreign.thisWeek[0]) || null, frun = streak(fut);
      const sp = foreign.thisWeek[1], fv = tw ? tw[1] : null;
      // 선물이 현물의 10%와 0.1조보다 작으면 짝을 따지지 않는다(12/23: +0.02조를 현물 −1.6조와 견줘 '헤지성'이라 부르는 건 과함)
      const small = fv != null && Math.abs(fv) < Math.max(0.1, Math.abs(sp) * 0.1);
      const pair = fv == null ? null : small ? (sp > 0 ? ['현물 매수, 선물 미미', 'up'] : ['현물 매도, 선물 미미', 'dn'])
        : sp > 0 && fv > 0 ? ['둘 다 매수', 'up'] : sp < 0 && fv < 0 ? ['둘 다 매도', 'dn'] : sp < 0 && fv > 0 ? ['헤지성 매도', 'mid'] : ['엇갈림', 'mid'];
      foreign.fut = { asOf: fut.dates.at(-1), since: fut.dates[0], n: fut.dates.length, today: fut.values.at(-1), week: fv, weekDays: tw ? fut.dates.filter(d => mon(d) === tw[0]).length : 0, run: frun, pair };
      if (pair) foreign.chip = pair;
      const what = { '둘 다 매수': '현물과 선물을 함께 사는 진짜 유입에 가깝다', '둘 다 매도': '현물과 선물을 함께 파는 진짜 이탈에 가깝다',
        '헤지성 매도': '현물을 팔면서 선물은 사고 있어 빠져나간다기보다 위험을 줄이거나 차익을 맞추는 쪽에 가깝다',
        '엇갈림': '현물은 사면서 선물은 팔고 있어 오른 만큼 위험을 덜어 두는 쪽이다',
        '현물 매수, 선물 미미': '선물 쪽 움직임이 작아 현물 흐름을 그대로 본다', '현물 매도, 선물 미미': '선물 쪽 움직임이 작아 현물 흐름을 그대로 본다' };
      foreign.futLine = `선물(코스피200, ${md(foreign.fut.since)}부터 쌓는 중)은 ${md(foreign.fut.asOf)} ${jo(foreign.fut.today, 2)}` +
        (fv != null ? `, 이번 주 ${foreign.fut.weekDays}일 ${jo(fv, 2)}다. 이번 주 현물 ${jo(sp)}와 견주면 ${what[pair[0]]}` : '') + '.';
    }
    const pos = foreign.pos10, big = pos.length ? pos.reduce((a, d) => (wk.find(x => x[0] === d)[1] > wk.find(x => x[0] === a)[1] ? d : a)) : null;
    foreign.insight = `26주 동안 ${amt(cum26.at(-1), 0)}를 ${cum26.at(-1) >= 0 ? '샀다' : '팔았다'}. 최근 10주 가운데 순매수 주는 ` +
      (pos.length ? `${pos.map(d => md(d) + ' 주').join(', ')} ${pos.length}주` : '없다') +
      (big && big === foreign.thisWeek[0] ? `이고, 이번 주 ${jo(foreign.thisWeek[1])}가 그중 크다` : pos.length ? '이다' : '') +
      `. ${foreign.thisWeek[1] > 0 ? '다음 주도 플러스인지가 확인할 점이다' : '순매수 주로 돌아서는지가 확인할 점이다'}`;

    // 해외 ETF
    let etf = null;
    if (ok('FUND')) {
      const E = by.FUND, ew = weekSums(E).slice(-26), s = n => sum(E.values.slice(-n));
      let k = 0; const up = ew.at(-1)[1] > 0;
      for (let i = ew.length - 1; i >= 0 && (ew[i][1] > 0) === up; i--) k++;
      etf = { asOf: E.asOf, week: E.week, weeks: ew, days: E.dates.slice(-10).map((d, i) => [d, E.values.slice(-10)[i]]), streakWeeks: k, streakUp: up, sum5: s(5), sum20: s(20), sum60: s(60), sum250: s(250), y1Won: fu.ETF?.y1 ?? null,
        chip: up ? ['유입', 'up'] : ['유출', 'dn'], cum: { FOREIGN: fu.FOREIGN?.spark || null, ETF: fu.ETF?.spark || null } };
      etf.insight = (etf.y1Won != null && foreign.y1 != null
        ? `1년 동안 해외 ETF로 ${amt(etf.y1Won)}가 ${etf.y1Won >= 0 ? '들어오는' : '빠지는'} 사이 외국인 현물은 ${amt(foreign.y1, 0)}를 ${foreign.y1 >= 0 ? '샀다' : '팔았다'}. ` +
          (etf.y1Won > 0 && foreign.y1 < 0 ? '판 쪽은 패시브가 아니라 종목을 골라 사고파는 외국인이다. ' : '') : '') +
        `ETF는 60일로는 ${usd(etf.sum60)} ${etf.sum60 >= 0 ? '들어왔고' : '빠졌고'} 최근 ${k}주 연속 ${up ? '들어오고' : '빠지고'} 있다`;
    }

    // 숏 세력: 공매도 잔고와 대차 잔고
    const lvl = (dates, vals) => { const p = []; (dates || []).forEach((d, i) => { if (vals?.[i] != null) p.push([d, vals[i] / 1e4]); }); return p; };
    const side = (key, levels) => {
      if (!ok(key)) return null;
      const r = by[key], y = levels.slice(-250).map(x => x[1]), lo = Math.min(...y), hi = Math.max(...y), now = levels.at(-1);
      const st = streak(r);
      return { asOf: r.asOf, week: r.week, prevWeek: r.prevWeek, run: st, now: now?.[1] ?? null, nowDate: now?.[0] ?? null, lo, hi, posPct: hi > lo ? (now[1] - lo) / (hi - lo) * 100 : null,
        up20: r.values.slice(-20).filter(v => v > 0).length, bars: { dates: r.dates.slice(-20), values: r.values.slice(-20).map(v => -v) } };
    };
    const bal = side('BAL', lvl(short?.dates, short?.bal)), lend = side('LEND', lvl(short?.lend?.dates, short?.lend?.bal));
    let shorts = null;
    if (bal || lend) {
      const bDn = bal && bal.week < 0, lUp = lend && lend.week > 0;
      const chip = bal && lend ? (bDn && !lUp ? ['물러남', 'up'] : !bDn && lUp ? ['쌓임', 'dn'] : ['엇갈림', 'mid']) : ['일부 자료', 'ph'];
      const act = v => (v < 0 ? `${Math.abs(v).toFixed(2)}조를 갚았다` : `${v.toFixed(2)}조가 새로 쌓였다`);
      const fp = ok('FSHORT') ? by.FSHORT.weekPct : null;
      shorts = { bal, lend, chip, fshortWeekPct: fp,
        title: bal && lend ? `공매도는 ${bDn ? '갚고' : '쌓이고'}, 대차는 ${lUp ? '쌓인다' : '줄어든다'}` : '',
        insight: (bal ? `공매도는 최근 5거래일 ${act(bal.week)}. ` : '') +
          (lend ? `대차는 그 앞 5거래일 ${lend.prevWeek < 0 ? `${Math.abs(lend.prevWeek).toFixed(2)}조를 갚았는데` : `${lend.prevWeek.toFixed(2)}조가 쌓였고`}, 최근 5거래일 ${act(lend.week)}. ` : '') +
          (bDn && lUp ? '반등을 따라 숏을 덮는 돈과 새로 빌려 두는 돈이 함께 움직인다. ' : '') +
          (fp == null ? '' : `외국인 공매도 거래는 지난주보다 ${Math.abs(fp).toFixed(0)}% ${fp > 0 ? '늘었다' : '줄었다'}.`) };
    }

    // 원화
    let fx = null;
    if (ok('FX')) {
      const X = by.FX, d = X.dates.slice(-63), v = X.values.slice(-63), lo = Math.min(...v), hi = Math.max(...v), now = v.at(-1);
      const p = hi > lo ? (now - lo) / (hi - lo) * 100 : 50;
      fx = { asOf: X.asOf, now, week: X.week, today: X.today, lo, hi, hiDate: d[v.indexOf(hi)], posPct: p, dates: d, values: v,
        place: p < 1 ? '3개월 최저' : p > 99 ? '3개월 최고' : `3개월 범위 하위 ${p.toFixed(0)}%`,
        chip: X.week < 0 ? ['우호', 'up'] : X.week > 0 ? ['부담', 'dn'] : ['그대로', 'mid'] };
      fx.insight = `원/달러가 최근 5거래일 ${Math.abs(X.week).toFixed(1)}원 ${X.week < 0 ? '내려' : '올라'} ${fx.place}인 ${Math.round(now).toLocaleString('en-US')}원이다. ` +
        (X.week < 0 ? '외국인에게는 주가 수익에 환차익이 더해지는 쪽이다' : '외국인에게는 환차손 부담이 커지는 쪽이다');
    }

    // 그래서: 돈, 걸리는 점
    const F1 = v => jo(v, 1);
    let money;
    if (run.prev && !run.pos) money = `외국인이 ${md(run.prev.from)}부터 ${run.prev.n}일 연속 ${run.prev.sum > 0 ? '사다가' : '팔다가'}(${F1(run.prev.sum)}) ` +
      (run.n === 1 ? `${md(fr.asOf)} 하루 ${F1(run.sum)}를 팔았다.` : `${md(run.from)}부터 ${run.n}일째 팔고 있다(${F1(run.sum)}).`);
    else if (run.prev && run.pos) money = `외국인이 ${md(run.prev.from)}부터 ${run.prev.n}일 연속 팔다가(${F1(run.prev.sum)}) ` +
      (run.n === 1 ? `${md(fr.asOf)} ${F1(run.sum)}를 샀다.` : `${md(run.from)}부터 ${run.n}일째 사고 있다(${F1(run.sum)}).`);
    else money = `외국인이 ${run.n}일째 ${run.pos ? '사고' : '팔고'} 있다(${F1(run.sum)}).`;
    if (fr.month != null) money += ` 한 달(20거래일)로 보면 ${(fr.month > 0) !== run.pos ? '아직 ' : ''}${F1(fr.month)}, ${fr.month > 0 ? '들어온' : '빠진'} 쪽이다.`;
    const risks = [];
    if (bal && lend && bal.week < 0 && lend.up20 >= 11) risks.push(`공매도는 갚고 있지만, 공매도하려고 빌려 두는 주식(대차)은 최근 20일 중 ${lend.up20}일 늘었다.`);
    else if (lend && lend.up20 >= 11) risks.push(`공매도하려고 빌려 두는 주식(대차)이 최근 20일 중 ${lend.up20}일 늘었다.`);
    if (bal && bal.week > 0) risks.push(`공매도 잔고가 최근 5거래일 ${bal.week.toFixed(2)}조 늘었다.`);
    if (etf && !etf.streakUp) risks.push(`해외 ETF에서 ${etf.streakWeeks}주 연속 돈이 빠지고 있다.`);
    if (fx && fx.week > 0) risks.push(`원/달러가 최근 5거래일 ${fx.week.toFixed(1)}원 올라 외국인에게 환차손 부담이다.`);
    if (fr.month != null && fr.month < 0 && run.pos) risks.push(`외국인 20거래일 합계는 아직 ${F1(fr.month)}다.`);
    // 개인 빚: 과열이거나 반대매매가 급증하면 걸리는 점 맨 앞
    const credit = creditDetail(ext.credit, F.mcap);
    if (credit?.forced?.spike) risks.unshift(`반대매매가 최근 5일 평균 ${Math.round(credit.forced.avg5)}억으로 5년 상위 10% 안이다. 빚진 매물이 강제로 나오고 있다.`);
    else if (credit?.level[0] === '과열') risks.unshift(`코스피 신용잔고가 시가총액 대비 5년 상위 ${Math.max(1, Math.round(100 - credit.kospi.ratioPct))}%다. 하락이 오면 반대매매가 매도를 키울 수 있다.`);
    if (foreign.fut?.pair?.[0] === '둘 다 매도') risks.push(`외국인이 이번 주 현물과 선물을 함께 팔고 있다(선물 ${jo(foreign.fut.week, 2)}).`);
    return { grid, foreign, etf, shorts, credit, fx, money, risk: risks[0] || '수급 쪽에서 크게 걸리는 점은 없다.', risks };
  }

  const api = { build, detail, creditDetail, futSeries, streak, weekSums, STATES, withToday, fundFlows, toWon, shortFlows, lendFlows, interpretRow, fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlowCore = api;
})(this);
