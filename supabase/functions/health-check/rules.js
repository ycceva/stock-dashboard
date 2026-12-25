// 채널 정리 점검 규칙(순수 계산, 시험 tests/health-rules.test.mjs)
// 12/24: 유튜브 세 채널과 추적 인물을 통째로 못 읽었는데 "7건 정상"이라 한 일로 실행 기록의 '읽기 실패'와 영상 0건을 본다.
const cut = (s, n) => (s.length > n ? s.slice(0, n) + "…" : s);
const FLAG = /기준점 저장 실패|저장 실패|⚠️|로그인 필요|검색 막힘|도구 고침/;
const MISS = /읽기 실패|못 읽음/;
// 매일 있는 일이라 경고하지 않는 것: 네이버 차단, 열지 않는 파일, 방송 중이거나 자막이 아직 없는 영상
const DAILY = /네이버|네프콘|naver|PDF|음성|첨부|회원 ?전용|라이브|방송 중|진행 중|자막 (아직 )?없음/i;
// 이 말이 있으면 매일 있는 일과 섞여 있어도 경고한다
const CORE = /유튜브|채널 목록|추적 인물|댓글창|댓글방/;

export function reportFlags(rep) {
  return (rep ?? "").split(/\n|(?<=\.)\s+-\s+/).map((l) => l.trim().replace(/^[-\s]+/, "")).filter((l) => {
    if (FLAG.test(l)) return true;
    const m = l.match(MISS);
    if (!m) return false;
    const what = l.slice(m.index + m[0].length);
    if (/^[:\s]*없음/.test(what)) return false;
    return CORE.test(what) || !DAILY.test(what);
  }).map((l) => `실행 기록: ${cut(l, 140)}`);
}

// 채널 정리 한 줄의 상태. videos는 이번 정리에 묶인 채널 영상 수(글과 인물 제외), late는 늦음 문구(없으면 "")
export function channelState({ total, videos, report, late = "" }) {
  const flags = reportFlags(report);
  const dead = videos === 0 && flags.some((f) => /유튜브/.test(f));
  const why = [
    total > 0 ? "" : "기록은 있으나 0건",
    dead ? "유튜브를 통째로 못 읽음(채널 영상 0건)" : total > 0 && videos === 0 ? "채널 영상 0건(쉬는 날이 아니면 확인 필요)" : "",
    late,
    ...flags,
  ].filter(Boolean);
  return { st: dead ? "fail" : why.length ? "warn" : "ok", why };
}

// 공시 일정(dart-events) 한 줄의 상태. r = 마지막 저장 실행의 답 {at, n, added, fail[]}(없으면 null), since = 오늘 기준 시각, due = 끝났어야 할 때인가
export function dartState(r, since, due = true) {
  if (!r?.at || new Date(r.at) < since) return due ? { st: "fail", why: "오늘 성공한 기록 없음" } : { st: "skip", why: "아직 도는 시각 전" };
  const f = r.fail ?? [];
  return f.length ? { st: "warn", why: `일부 못 읽음: ${cut(f.join(", "), 200)}` } : { st: "ok", why: `${r.n}종목 확인, 새 일정 ${r.added}건` };
}
