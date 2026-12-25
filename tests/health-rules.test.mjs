// 채널 정리 점검 규칙. 문장은 실제 실행 기록에서 가져옴
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportFlags, channelState, dartState } from '../supabase/functions/health-check/rules.js';

const BAD = `구간 12/22 23:50Z ~ 12/23 23:3xZ.
읽기 실패: 유튜브 채널 목록 @hs_academy, @KBIAHLL, @meritzon (videos와 streams 모두 오류 no ytInitialData).
읽기 실패: 댓글창 4294967869(52개), 4294967871(26개) 모두 두 번 열었으나 댓글 수 0으로 읽힘.
추적 인물: 유튜브 읽기 실패로 이번 구간 확인하지 못함.
네프콘(네이버) 본문 확인 불가: 나잇효, 모닝효 글.`;

test('12/24처럼 유튜브를 통째로 못 읽으면 문제', () => {
  const s = channelState({ total: 7, videos: 0, report: BAD });
  assert.equal(s.st, 'fail');
  assert.equal(s.why[0], '유튜브를 통째로 못 읽음(채널 영상 0건)');
  assert.equal(reportFlags(BAD).length, 3);
});

test('매일 있는 일은 경고하지 않는다', () => {
  for (const l of ['못 읽음: K2ycfrN5YUQ(12/23 모닝효 라이브 진행 중, ytPending로 이월)',
    '읽기 실패: 네이버 링크 본문 확인 불가: 네이버 차단, 효친 PDF는 열지 않음', '읽기 실패: 없음', '읽기 실패 없음',
    '못 읽음: 모닝효 1216(1ZyJXOlaeEw), 08:30에도 생방송 중이라 다음에 확인', '못 읽음: 모닝효 12/17, 자막 아직 없음(ytPending)',
    '읽기 실패: stock.naver.com(네이버 증권 리서치), 접근 거부',
    '효친: 글 7, 댓글창 2(운영진 댓글 22개), 영상 1 저장. 읽기 실패: 네이버 링크 본문(12/8 나잇효 네프콘)'])
    assert.deepEqual(reportFlags(l), [], l);
  assert.deepEqual(channelState({ total: 15, videos: 8, report: '읽기 실패: 없음' }), { st: 'ok', why: [] });
});

test('일부만 못 읽으면 주의', () => {
  for (const l of ['읽기 실패: 댓글창 4294967852와 4294967854(다시 불러온 뒤 열리지 않음)', '읽기 실패: 1223 나잇효, no transcript',
    '읽기 실패: 텔레그램 글 음성(듣지 않음), 네이버 네프콘 본문, 댓글방 4294967808(스레드 전환 오류)', '인물 검색 막힘', '⚠️ 저장 실패: 사유'])
    assert.equal(channelState({ total: 10, videos: 5, report: l }).st, 'warn', l);
  assert.equal(channelState({ total: 5, videos: 0, report: '' }).st, 'warn');
  assert.equal(channelState({ total: 0, videos: 0, report: null }).st, 'warn');
  assert.deepEqual(channelState({ total: 9, videos: 4, report: '', late: '5분 늦음' }), { st: 'warn', why: ['5분 늦음'] });
});

test('공시 일정: 오늘 성공, 일부 실패, 기록 없음, 어제 기록, 시각 전', () => {
  const since = new Date('2026-12-28T19:00:00+09:00'), at = '2026-12-28T10:05:40Z';
  assert.deepEqual(dartState({ at, n: 17, added: 1, fail: [] }, since), { st: 'ok', why: '17종목 확인, 새 일정 1건' });
  assert.equal(dartState({ at, n: 17, added: 0, fail: ['스피어 목록: 끊김'] }, since).st, 'warn');
  assert.equal(dartState(null, since).st, 'fail');
  assert.equal(dartState({ at: '2026-12-25T10:05:40Z', n: 17, added: 0, fail: [] }, since).st, 'fail');
  assert.equal(dartState(null, since, false).st, 'skip');
});
