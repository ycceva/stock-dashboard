-- 5번 탭 추적 인물 (2026-12-09, 삼프로TV 칸 대신)
-- 인물 영상은 yt_videos에 kind 'person', video_id 'p:<유튜브 id>:<이름>'(한 영상에 두 사람이 나오면 사람마다 한 줄), guests = 이름.
-- org: 그 영상에서 소개된 소속과 직함(소속이 바뀌는 것을 따라가는 기록. 사람을 찾는 기준은 아님)
alter table public.yt_videos add column if not exists org text;
-- 인물 목록은 study_notes id 'people'(JSON 글: name, field, anchors, not, queries, org, org_log, pending). 정책은 study_notes 것 그대로
