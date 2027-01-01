// 자료 점검(12/26 새로 만듦): "오늘 자료를 믿어도 되나". 단계가 성공했다는 말 대신 파일 안의 마지막 날짜를 본다.
//  - judge: 수집 끝에 깃허브에서 돈다(scanner/check_data.mjs). 자료마다 가진 날짜와 있어야 할 날짜를 견줘 data/check.json을 만든다.
//  - model: 화면에서 돈다. check.json에 "수집이 돌았나", Claude 예약 둘, 여는 순간 받는 자료를 더해 칩 하나와 레이어 내용을 만든다(그리기 check-view.js).
// 있어야 할 날짜는 12/4~12/26 수집 45번에서 실제로 늦은 날 수를 재서 정했다. P = 오늘 앞의 마지막 거래일.
//  휴장일 표는 두지 않는다. 거래일은 시세 자료들이 가진 날짜를 합쳐서 안다. 그래서 휴장일은 멈춤이 아니다.
(function (root) {
  const DAY = 864e5;
  const iso = s => { const t = String(s || '').replace(/\D/g, '').slice(0, 8); return t.length === 8 ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : null; };
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const dow = d => new Date(d + 'T00:00:00Z').getUTCDay();
  const lastWith = (D, V) => { for (let i = (D || []).length - 1; i >= 0; i--) if (V?.[i] != null) return D[i]; return null; };
  const end = a => (a?.length ? a[a.length - 1] : null);
  const md = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '없음');
  const weekdayBefore = (d, n) => { while (n > 0) { d = addDays(d, -1); if (dow(d) % 6) n--; } return d; };

  // lag: P에서 거래일로 몇 칸 앞까지 와 있어야 정상인가. re: 다시 받을 스크립트(없으면 다시 받아도 소용없음)
  const SRC = [
    { id: 'foreign', step: 'foreign_today', name: '외국인 순매수', where: '3번 탭 수급', re: 'scan_foreign_today.py', lag: 0, have: f => end(f.foreign_today?.dates) },
    { id: 'futures', step: 'futures', name: '외국인 선물', where: '3번 탭 선물', re: 'scan_futures.py', once: true, lag: 0, have: f => end(f.futures?.dates) },
    { id: 'credit', step: 'credit', name: '신용잔고', where: '3번 탭 개인 빚', re: 'scan_credit.py', lag: 1, have: f => lastWith(f.credit?.dates, f.credit?.kospi) },
    { id: 'shortTrade', step: 'short', name: '공매도 거래', where: '3번 탭 숏 세력', re: 'scan_short.py', lag: 0, have: f => end(f.short?.dates) },
    { id: 'shortBal', step: 'short', name: '공매도 잔고', where: '3번 탭 숏 세력', re: 'scan_short.py', lag: 2, have: f => lastWith(f.short?.dates, f.short?.bal) },
    { id: 'lend', step: 'short', name: '대차잔고', where: '3번 탭 숏 세력', re: 'scan_short.py', lag: 1, have: f => end(f.short?.lend?.dates) },
    { id: 'per', step: 'kospi_val', name: '코스피 PER', where: '2번 탭 적정 코스피', re: 'scan_kospi_val.py', lag: 0, have: f => lastWith(f.kospi_val?.dates, f.kospi_val?.per) },
    { id: 'kchart', step: 'kchart', name: '코스피 차트', where: '3번 탭 차트', re: 'scan_kospi_chart.py', lag: 0, have: f => end(f.kospi_chart?.day)?.[0] },
    { id: 'weekly', step: 'weekly', name: '전 종목 주봉', where: '4번 탭 종목 신호', re: 'scan_golden_cross.py', lag: 0, have: f => iso(end(f.weekly?.dates)) },
    { id: 'fishKr', step: 'fish', name: '국내 종목 시세', where: '4번 탭과 돈이 가는 곳', re: 'scan_fish.py', lag: 0, have: f => iso(f.fish?.kr?.asof?.chart) },
    { id: 'krxClose', step: 'fish', name: '국내 정규장 종가', where: '4번 탭과 투자의견 채점', lag: 0, have: f => iso(end(f.fish_day?.kr?.krx)) },   // 못 받은 날은 다음 수집이 채운다. 그 사이에는 시간외 값
    { id: 'risk', step: 'risk', name: '급락 위험', where: '투자의견 확률', re: 'scan_risk.py', lag: 0, have: f => f.risk?.asof || null },
    { id: 'cons', step: 'fish', name: '국내 이익 전망', where: '4번 탭과 돈이 가는 곳', re: 'scan_fish.py --cons' },
    { id: 'fishUs', step: 'fish', name: '미국 종목 시세', where: '4번 탭과 돈이 가는 곳', re: 'scan_fish.py', want: c => weekdayBefore(c.today, 2), have: f => iso(f.fish?.us?.asof?.chart) }, // 미국 휴장 하루는 봐준다
    { id: 'research', step: 'research', name: '증권사 리포트', where: '4번 탭 리포트', re: 'scan_research.py', lag: 2, have: f => (f.research?.items || []).reduce((m, x) => (x.d > m ? x.d : m), '') || null },
    { id: 'ai06', step: 'ai06', name: 'AI 회사 매출', where: '2번 탭 AI 추적', re: 'scan_ai06.py', want: c => addDays(c.today, -4), have: f => end(f.ai_tracker?.revenue?.openai?.est)?.[0] },
    { id: 'cape', step: 'cape', name: '미국 CAPE', where: '2번 탭 밸류', re: 'scan_cape.py', want: c => addDays(c.today.slice(0, 8) + '01', -40).slice(0, 8) + '01', have: f => end(f.cape?.dates) },
  ];
  const FILES = ['foreign_today', 'futures', 'credit', 'short', 'kospi_val', 'kospi_chart', 'weekly', 'fish', 'fish_day', 'risk', 'research', 'ai_tracker', 'cape'];

  // 오늘 앞의 거래일들(오래된 것부터). 한 자료가 멈춰도 다른 시세가 날짜를 알려 준다
  function tradingDays(f, today) {
    const S = new Set([...(f.kospi_chart?.day || []).slice(-30).map(r => r[0]), ...(f.foreign_today?.dates || []), ...(f.short?.dates || []).slice(-30), iso(end(f.weekly?.dates)), iso(f.fish?.kr?.asof?.chart)]);
    return [...S].filter(d => d && d < today).sort();
  }

  // 이익 전망: 종목마다 마지막으로 답을 받은 날(consAt). 이틀 넘게 답을 못 받은 종목이 열에 하나를 넘으면 일부 빠짐
  function cons(f, today) {
    const A = f.fish?.kr?.fish || [], has = A.some(x => 'consAt' in x);  // 옛 파일에는 이 칸이 없다
    if (!A.length || !has) return null;
    const day = iso(f.fish.updated) || today, old = addDays(day, -2);
    const fresh = A.filter(x => x.consAt && iso(x.consAt) >= old).length, now = A.filter(x => iso(x.consAt) === day).length;
    return { n: A.length, fresh, now, bad: (A.length - fresh) * 10 > A.length };
  }

  // 실패 글을 사람이 읽을 까닭으로. 원문은 공개 파일에 남기지 않는다
  const WHY = [[/로그인/, '사이트가 로그인을 막음'], [/칸 이름|이상함|빈 응답|KeyError|IndexError|TypeError|JSONDecode/, '사이트가 주는 자료 모양이 바뀜'],
    [/점검 중이거나 응답하지/, '사이트가 점검 중'], [/HTTP Error 40[13]/, '사이트가 접속을 막음'], [/HTTP Error 404/, '자료 주소가 바뀜'],
    [/timed out|TimeoutError/, '사이트가 응답하지 않음'], [/URLError|Connection|HTTP Error 5/, '사이트에 연결되지 않음'], [/비밀값/, '접속 열쇠가 없음']];
  //  들여쓴 줄은 오류 위치를 보여 주는 코드 글이라 뺀다(timeout=30 같은 글자가 까닭으로 잡혔음)
  const whyOf = log => { const t = String(log || '').split('\n').filter(l => !/^\s/.test(l)).join('\n'); return WHY.find(([re]) => re.test(t))?.[1] || '까닭을 더 찾아봐야 함'; };

  // steps: {단계: success|failure}, whys: {단계: 까닭}, tries: {단계: 다시 받은 횟수}, prev: 지난 check.json(언제부터 멈췄나)
  function judge(f, o) {
    const T = tradingDays(f, o.today), steps = o.steps || {}, was = Object.fromEntries((o.prev?.items || []).map(i => [i.id, i])), items = [];
    for (const s of SRC) {
      const failed = steps[s.step] === 'failure', base = { id: s.id, name: s.name, where: s.where };
      let it;
      if (s.id === 'cons') {
        const c = cons(f, o.today); if (!c) continue;
        it = { ...base, st: c.bad ? 'part' : 'ok', have: `${c.fresh}종목`, want: `${c.n}종목`, again: c.now < c.n };
      } else {
        const want = s.want ? s.want(o) : T[T.length - 1 - s.lag] || null, have = s.have(f), late = !have || (want && have < want);
        it = { ...base, st: late ? 'stop' : 'ok', have, want, again: !!s.re && (failed || (late && !s.once)) };
      }
      if (it.st !== 'ok') {
        it.why = o.whys?.[s.step] || (failed ? '까닭을 더 찾아봐야 함' : s.once ? '그날 저녁에만 받을 수 있는 자료인데 놓침' : s.id === 'cons' ? '사이트가 느려 일부 종목만 답함' : '받기는 됐는데 새 날짜가 없음');
        if (s.once) it.once = true;
        it.since = (was[s.id]?.st && was[s.id].st !== 'ok' && was[s.id].since) || o.today;
        if (o.tries?.[s.step]) it.tries = o.tries[s.step];
      }
      items.push(it);
    }
    return items;
  }
  // 다시 받을 스크립트(겹치면 한 번만. 어장 전체를 다시 받으면 이익 전망도 같이 받는다)
  function retryList(items) {
    const L = new Map();
    for (const i of items) if (i.again) { const s = SRC.find(x => x.id === i.id); if (!L.has(s.re)) L.set(s.re, { re: s.re, step: s.step }); }
    if (L.has('scan_fish.py')) L.delete('scan_fish.py --cons');
    return [...L.values()];
  }

  // ── 화면 ──
  const kst = t => new Date(t + 9 * 3600e3).toISOString();
  // 끝났어야 할 마지막 수집의 시작 시각. 수집과 다시 받기에 50분을 준다
  function dueCollect(now) {
    for (let k = 0; k < 4; k++) {
      const d = addDays(kst(now).slice(0, 10), -k), w = dow(d);
      for (const t of ['18:50', '15:45', '08:00']) {
        if (w === 0 || (w === 6 && t !== '08:00')) continue;
        const at = Date.parse(`${d}T${t}:00+09:00`);
        if (at + 50 * 6e4 <= now) return at;
      }
    }
    return null;
  }
  const LIVE = { flow: '외국인 돈의 흐름', rates: '금리', price: '물가', cycle: '경기', kospi: '코스피 지수' };
  // 공시 일정(dart-events, 평일 19:05)이 끝났어야 할 마지막 시각. 10분을 준다
  function dueDart(now) {
    for (let k = 0; k < 4; k++) { const d = addDays(kst(now).slice(0, 10), -k), at = Date.parse(`${d}T19:05:00+09:00`); if (dow(d) % 6 && at + 10 * 6e4 <= now) return at; }
    return null;
  }
  // 반박이 나왔어야 할 마지막 토요일(10:00에 쓰기 시작, 한 시간을 준다)
  function dueReview(now) {
    const t = kst(now), d = t.slice(0, 10), back = (dow(d) + 1) % 7;
    return addDays(d, -(back === 0 && t.slice(11, 16) < '11:00' ? 7 : back));
  }
  const FIRST_REVIEW = '2026-12-26';
  // o: { check: data/check.json, checkErr, chAt: 마지막 채널 정리 시각, chYt: 그 정리의 { n 채널 영상 수, report 실행 기록 }, opDate: 마지막 매일 의견 날짜, rvDate: 마지막 반박 날짜,
  //      dart: 공시 일정의 마지막 실행 { at, n, added, fail }, loaded: {ch, op, rv, dart}, parts, now }
  function model(o) {
    const now = o.now || Date.now(), k = kst(now), today = k.slice(0, 10), hm = k.slice(11, 16), C = o.check, P = [], good = [];
    const app = n => `Claude 앱의 예약에서 "${n}"를 찾아 지금 실행`;
    if (!C) { if (!o.checkErr) return { cls: 'ph', label: '자료 확인 중', title: '자료를 확인하는 중입니다', probs: [], good: [] }; P.push({ name: '점검 기록', st: 'stop', now: '점검 파일을 읽지 못함', why: '파일이 없거나 연결이 끊김', where: '이 칩', todo: '새로고침. 그래도 같으면 "전부 다시 돌리기"' }); }
    else {
      const due = dueCollect(now), at = Date.parse(C.at);
      if (due && at < due) P.push({ name: '자료 수집', st: 'stop', now: `마지막 수집 ${md(kst(at).slice(0, 10))} ${kst(at).slice(11, 16)}`, why: `${md(kst(due).slice(0, 10))} ${kst(due).slice(11, 16)} 수집이 끝나지 않음`, where: '모든 탭의 시세와 수급', todo: '맨 위 "전부 다시 돌리기" 누르기' });
      const busy = C.phase === 'retry' && now - at < 40 * 6e4;
      for (const i of C.items || []) {
        const date = /종목$/.test(i.have || '') ? i.have : md(i.have);
        if (i.st === 'ok') { good.push({ name: i.name, d: date }); continue; }
        const st = busy && !i.once ? 'try' : i.st;
        P.push({ name: i.name, st, now: i.st === 'part' ? `${i.want} 가운데 ${i.have}만 받음` : `${date}까지 있음. ${md(i.want)} 자료가 있어야 함`, why: i.why, where: i.where, tries: i.tries || 0, since: i.since,
          todo: st === 'try' || i.once ? '없음' : i.st === 'part' ? '없음. 다음 수집 때 빠진 종목만 다시 받음' : 'Claude에게 고쳐 달라고 하기', fix: st === 'stop' && !i.once });
      }
    }
    if (o.loaded?.ch) { const d = o.chAt ? kst(Date.parse(o.chAt)).slice(0, 10) : null; if (hm >= '08:50' ? d !== today : !d || d < addDays(today, -1)) P.push({ name: '채널 정리', st: 'stop', now: `마지막 정리 ${md(d)}`, why: '예약이 돌지 않았거나 저장하지 못함', where: '5번 탭과 투자의견', todo: app('채널 정리') });
      else if (o.chYt && !o.chYt.n && /읽기 실패[^\n]*유튜브/.test(o.chYt.report || '')) P.push({ name: '유튜브 채널', st: 'stop', now: `${md(d)} 정리에 채널 영상이 하나도 없음`, why: '유튜브를 통째로 읽지 못함', where: '5번 탭과 투자의견', todo: app('채널 정리') });
      else good.push({ name: '채널 정리', d: md(d), job: true }); }
    if (o.loaded?.op) { const d = o.opDate || null; if (hm >= '09:10' ? d !== today : !d || d < addDays(today, -1)) P.push({ name: '투자의견', st: 'stop', now: `마지막 의견 ${md(d)}`, why: '예약이 돌지 않았거나 저장하지 못함', where: '투자의견 탭', todo: app('투자의견') }); else good.push({ name: '투자의견', d: md(d), job: true }); }
    if (o.loaded?.rv) { const w = dueReview(now), d = o.rvDate || null; if (w >= FIRST_REVIEW && (!d || d < w)) P.push({ name: '투자의견 반박', st: 'stop', now: `마지막 반박 ${md(d)}`, why: '토요일 예약이 돌지 않았거나 저장하지 못함', where: '투자의견 점검 칩', todo: app('투자의견 반박') }); else if (d) good.push({ name: '토요일 반박', d: md(d), job: true }); }
    if (o.loaded?.dart && o.dart) {
      const due = dueDart(now), at = Date.parse(o.dart.at), d = kst(at).slice(0, 10), bad = o.dart.fail?.length;
      if (due && at < due) P.push({ name: '공시 일정', st: 'stop', now: `마지막 확인 ${md(d)}`, why: '평일 19:05 확인이 끝나지 않음', where: '내 종목 일정', todo: 'Claude에게 고쳐 달라고 하기', fix: true });
      else if (bad) P.push({ name: '공시 일정', st: 'part', now: `${o.dart.n}종목 가운데 못 읽은 것이 있음`, why: o.dart.fail[0], where: '내 종목 일정', todo: '없음. 다음 평일 저녁에 다시 읽음' });
      else good.push({ name: '공시 일정', d: md(d), job: true });
    }
    for (const [key, name] of Object.entries(LIVE)) if (o.parts?.[key] === 'fail') P.push({ name, st: 'stop', now: '지금 화면에 못 불러옴', why: '여는 순간 받는 자료의 서버가 답하지 않음', where: '그 자료를 쓰는 탭', todo: '새로고침. 그래도 같으면 몇 분 뒤 다시 열기' });
    // 돌기는 했는데 화면끼리 어긋나거나 빈칸인 것(audit-core.js screens)
    for (const f of o.screens || []) P.push({ name: f.name, st: 'wrong', now: f.no, why: f.t, where: f.where, todo: 'Claude에게 고쳐 달라고 하기', fix: true });
    const by = s => P.filter(p => p.st === s), stop = by('stop'), wrong = by('wrong'), part = by('part'), tr = by('try');
    const names = L => L.slice(0, 2).map(x => x.name).join(', ') + (L.length > 2 ? ` 외 ${L.length - 2}` : '');
    const [cls, label, title] = stop.length ? ['dn', `${names(stop)} 멈춤`, `오늘 돌 것 가운데 ${stop.length}개가 안 돌았습니다`] : wrong.length ? ['mid', `${names(wrong)} 어긋남`, '다 돌았지만 화면에 어긋난 곳이 있습니다'] : part.length ? ['mid', `${names(part)} 일부 빠짐`, '일부만 받은 자료가 있습니다']
      : tr.length ? ['info', `${names(tr)} 다시 받는 중`, '빠진 자료를 다시 받고 있습니다. 할 일은 없습니다'] : ['up', '자료 정상', '오늘 돌 것이 다 돌았습니다'];
    return { cls, label, title, at: C ? `${md(kst(Date.parse(C.at)).slice(0, 10))} ${kst(Date.parse(C.at)).slice(11, 16)} 수집 기준` : '', probs: [...stop, ...wrong, ...part, ...tr], good };
  }
  // Claude에게 붙여 넣을 글
  const askText = p => `투자전략시스템 자료 점검: "${p.name}"이 ${p.st === 'wrong' ? `어긋나. ${p.now}. 고칠 방향: ${p.why}.` : `멈췄어. ${p.now}. 까닭: ${p.why}.`}${p.tries ? ` 저절로 ${p.tries}번 다시 받았지만 안 됐어.` : ''} 원인을 찾아 고치고 시험한 뒤, 올리기 전에 보여 줘.`;

  const api = { SRC, FILES, judge, retryList, tradingDays, cons, whyOf, dueCollect, dueDart, dueReview, model, askText, md };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CheckCore = api;
})(this);
