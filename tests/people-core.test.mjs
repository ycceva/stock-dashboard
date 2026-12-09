import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const PC = require('../people-core.js');

const at = (d, h) => new Date(Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00+09:00`)).toISOString();
const r = (name, d, h, mood, title = 't', channel = 'c', summary = '요지\n- 근거') => ({ guests: name, uploaded_at: at(d, h), mood, title, channel, summary });

test('목록 읽기: 깨진 글이면 빈 목록', () => {
  assert.deepEqual(PC.parse('{깨짐').people, []);
  assert.equal(PC.parse(JSON.stringify({ people: [{ name: '가' }] })).people[0].name, '가');
});

test('사람별 최근 출연, 태도 흐름, 7일 출연 수, 다른 사람 영상은 안 섞임', () => {
  const people = [{ name: '가', org: 'A증권' }, { name: '나', org: 'B대' }];
  const rows = [r('가', '2026-12-03', 9, '중립'), r('가', '2026-12-07', 20, '신중: 금리'), r('가', '2026-12-08', 9, '신중'),
    r('나', '2026-11-20', 9, '낙관', '옛 영상', '언더스탠딩')];
  const P = PC.build({ people, rows, today: '2026-12-09' });
  const a = P.list[0], b = P.list[1];
  assert.equal(a.last.d, '2026-12-08');
  assert.deepEqual(a.flow.map(f => f.tone), ['중립', '신중']);
  assert.equal(a.week.length, 3);
  assert.equal(b.week.length, 0);
  assert.equal(b.last.ch, '언더스탠딩');
  assert.equal(P.head, '2명 중 최근 7일 출연 1명(가 3회)');
});

test('소속 바뀜: 30일 안 기록만 표시, 확인 필요는 머리글에', () => {
  const people = [
    { name: '가', org: 'C자산운용 대표', org_log: [{ org: 'A증권 이사', first: '2026-01-01' }, { org: 'C자산운용 대표', first: '2026-12-01', title: '새 영상' }] },
    { name: '나', org: 'B대 교수', org_log: [{ org: 'D대 교수', first: '2026-01-01' }, { org: 'B대 교수', first: '2026-10-01' }] },
    { name: '다', org: 'E', pending: '소개된 소속이 F로 다름, 같은 사람인지 확인 전' },
  ];
  const P = PC.build({ people, rows: [], today: '2026-12-09' });
  assert.deepEqual(P.list[0].change, { from: 'A증권 이사', to: 'C자산운용 대표', d: '2026-12-01', title: '새 영상' });
  assert.equal(P.list[1].change, null);
  assert.match(P.head, /소속 바뀜: 가.*확인 필요: 다/);
  const S = PC.snapshot(P);
  assert.equal(S.people[0].orgChange, 'A증권 이사 → C자산운용 대표 (12/1 처음 확인)');
});
