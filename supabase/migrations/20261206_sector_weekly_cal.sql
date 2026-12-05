-- 6 경제 일정: 세 칸(이달, 다음 달, 몇 달 후)의 판정, 결론, 일정과 왜, 준비.
-- 주간의견이 월요일마다 sector_weekly 한 줄을 쓸 때 함께 쓴다(사용자 12/5 결정). 화면은 cal이 있는 가장 최근 줄을 읽는다.
-- cal = { asof, by?, head, cells: [{ ym, to?, one, items: [{ d, end, t, sub?, w }], prep }] }
alter table public.sector_weekly add column if not exists cal jsonb;
