// AI 토의(뮤즈와 클로드) 결과를 화면에 맞게 정리한다(순수 계산, 시험 tests/debate-core.test.mjs). 그리기는 debate-view.js.
//  - 자료: ai_topics(주제), ai_letters(글). 글의 칸은 supabase/functions/ai-mailbox/rules.js FORMS
//  - 화면에는 각자의 결론, 열 가지 답, 최근 토의 목록만 둔다(12/29 사용자). 반박, 종목 영향, 출처는 DB에만 쌓는다
//  - 둘을 합친 결론이나 누가 이겼다는 말은 만들지 않는다(12/28 사용자)
//  - 투자의견이 먼저 읽고 따라가지 않게 스냅숏과 DASH_READ에는 넣지 않는다
(function (root) {
  const WHO = ['muse', 'claude'], NAME = { muse: '뮤즈', claude: '클로드' };
  // 알림(rules.js ASK)과 같은 질문. 다르면 시험에서 걸린다
  const ASK = ['무엇이 바뀌었나', '공식 발표인가', '누가 이익이고 누가 손해인가', '어떤 경로로 영향을 주나', '이미 주가에 반영됐나', '얼마나 갈 일인가', '내 관심종목에 어떤 영향이 있나', '비슷한 일이 전에 있었나', '틀렸다면 무엇을 보고 아나', '그래서 지금 어떻게 보나'];

  // 보여 줄 주제: 확인용 [시험]과 끝까지 못 간 것은 빼고 새것부터
  const topics = rows => (rows ?? []).filter(t => t.status !== 'fail' && !/^\[시험\]/.test(t.title)).sort((a, b) => b.id - a.id);
  const newest = rows => topics(rows).find(t => t.status === 'done')?.id ?? null;

  // 끝난 토의 하나의 글 → 결론 둘과 열 가지 답
  function build(letters) {
    const g = step => WHO.map(w => (letters ?? []).find(l => l.who === w && l.step === step)?.body), V = g('verdict'), F = g('final');
    if (!F.every(Boolean)) return null;
    // 첫 토의(12/28)는 최종에 열 가지 답이 없어 첫 판정의 답을 쓴다
    const late = F.every(f => f.answers), A = late ? F : V;
    return { late, ends: F.map(f => ({ stance: f.stance, text: f.conclusion })), answers: ASK.map((q, i) => ({ q, a: A.map(x => x?.answers?.[i + 1] ?? '') })) };
  }

  const api = { WHO, NAME, ASK, topics, newest, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DebateCore = api;
})(this);
