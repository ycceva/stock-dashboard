// AI 토의(뮤즈와 클로드) 결과를 화면에 맞게 정리한다(순수 계산, 시험 tests/debate-core.test.mjs). 그리기는 debate-view.js.
//  - 자료: ai_topics(주제), ai_letters(글). 글의 칸은 supabase/functions/ai-mailbox/rules.js FORMS
//  - 둘을 합친 결론이나 누가 이겼다는 말은 만들지 않는다(12/28 사용자). 정해진 칸(판정, 예측, 확신)이 같은지 갈렸는지만 센다
//  - 투자의견이 먼저 읽고 따라가지 않게 스냅숏과 DASH_READ에는 넣지 않는다
(function (root) {
  const WHO = ['muse', 'claude'], NAME = { muse: '뮤즈', claude: '클로드' }, PICKS = ['뮤즈', '클로드', '둘 다', '둘 다 아님'];
  // 알림(rules.js ASK)과 같은 질문. 다르면 시험에서 걸린다
  const ASK = ['무엇이 바뀌었나', '공식 발표인가', '누가 이익이고 누가 손해인가', '어떤 경로로 영향을 주나', '이미 주가에 반영됐나', '얼마나 갈 일인가', '내 관심종목에 어떤 영향이 있나', '비슷한 일이 전에 있었나', '틀렸다면 무엇을 보고 아나', '그래서 지금 어떻게 보나'];
  const NONE = '없음', arr = v => (Array.isArray(v) ? v : []), other = w => WHO.find(x => x !== w);
  const STATE = { open: '토의 중', fail: '끝까지 못 감' };

  // 보여 줄 주제: 확인용 [시험]은 빼고 새것부터
  const topics = rows => arr(rows).filter(t => !/^\[시험\]/.test(t.title)).sort((a, b) => b.id - a.id);
  const newest = rows => topics(rows).find(t => t.status === 'done')?.id ?? null;

  const lean = b => (b.stance === '좋음' ? '위' : b.stance === '나쁨' ? '아래' : b.lean);
  const has = p => p && p !== NONE && p.c;
  // 처음 토의 둘은 확신 칸에 설명까지 썼다. 첫 마디만 쓴다
  const conf = b => String(b.conf ?? '').split('.')[0].trim();
  function compare(V, F, name) {
    const side = { '위': '높을', '아래': '낮을' };
    const predict = k => ({ t: b => (has(b.predict?.[k]) ? `${name(b.predict[k].c)}. 지수보다 ${side[b.predict[k].side]} 확률 ${b.predict[k].pct}%` : NONE), key: b => (has(b.predict?.[k]) ? b.predict[k].c + b.predict[k].side : NONE) });
    const rows = [
      ['판정', { t: b => b.stance ?? '', key: b => b.stance }],
      ['관련 종목의 20거래일 수익률', { t: b => (lean(b) ? `지수보다 ${side[lean(b)]} 것으로 봄` : '적지 않음'), key: lean }],
      ['가장 득 볼 종목', predict('best')], ['가장 다칠 종목', predict('worst')],
      ['이 판단의 확신', { t: conf, key: conf }],
    ];
    return rows.map(([label, { t, key }]) => {
      const [a, b] = F.map(key);
      // was: 토의하며 바뀐 칸의 처음 값. same: 둘 다 적었을 때만 같은지 말한다
      return { label, now: F.map(t), was: F.map((f, i) => (key(V[i]) && key(f) !== key(V[i]) ? t(V[i]) : null)), same: a && b ? a === b : null };
    });
  }

  // 끝난 토의 하나. letters는 그 주제의 글, names는 {종목코드: 이름}
  function build(topic, letters, names = {}) {
    const g = (w, s) => arr(letters).find(l => l.who === w && l.step === s)?.body;
    const V = WHO.map(w => g(w, 'verdict')), F = WHO.map(w => g(w, 'final'));
    if (![...V, ...F].every(Boolean)) return null;
    const own = Object.fromEntries(arr(topic.body?.stocks).map(s => [s.c, s.n])), name = c => names[c] ?? own[c] ?? c;
    const late = F.every(f => f.answers), A = (late ? F : V).map(b => b.answers ?? {});
    const rank = { '직접': 0, '간접': 1, '약함': 2 }, S = V.map(v => arr(v.stocks));
    const near = c => Math.min(...S.map(L => rank[L.find(s => s.c === c)?.rel] ?? 3));
    return {
      id: topic.id, title: topic.title, what: topic.body?.what ?? '', links: arr(topic.body?.links), at: topic.opened_at,
      min: Math.max(1, Math.round((Date.parse(topic.closed_at) - Date.parse(topic.opened_at)) / 60000)), pick: topic.pick ?? null,
      conclusion: F.map(f => f.conclusion), compare: compare(V, F, name),
      late, answers: ASK.map((q, i) => ({ q, a: A.map(x => x[i + 1] ?? '') })), decide: F.map(f => arr(f.decide)),
      // 클로드가 뮤즈의 주장을 친 것부터
      rebuts: [...WHO].reverse().map(by => { const R = arr(g(other(by), 'reply')?.replies); return { by, to: other(by), points: arr(g(by, 'rebut')?.points).map((p, i) => ({ ...p, reply: R.find(r => r.to === i + 1) ?? null })) }; }),
      stocks: [...new Set(S.flat().map(s => s.c))].sort((a, b) => near(a) - near(b)).map(c => ({ name: name(c), by: S.map(L => L.find(s => s.c === c) ?? null) })),
      sources: WHO.map((w, i) => [...new Map([V[i], F[i]].flatMap(b => arr(b.sources)).map(x => [x.url, x])).values()]),
    };
  }

  const api = { WHO, NAME, ASK, PICKS, STATE, topics, newest, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DebateCore = api;
})(this);
