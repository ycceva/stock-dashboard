-- 효친클럽 텔레그램 글과 운영진 댓글의 원문(12/28 사용자: 요약만이 아니라 원문도 쌓는다). 채널 정리 예약이 새 글부터 넣는다. 화면은 읽지 않는다.
-- 유튜브 자막 원문은 길어서 여기 두지 않고 맥의 데이터백업/자막/에 둔다(예약/자막_받기.py).
alter table public.yt_videos add column if not exists raw text;
comment on column public.yt_videos.raw is '텔레그램 글(kind post)의 원문. 댓글창은 운영진 댓글만 "HH:MM 이름: 글". 요약은 summary와 brief';
comment on column public.research_reports.brief is '리포트의 주장과 근거. 첫 줄 주장, 다음 줄부터 근거(줄바꿈으로 나눔). 종목과 산업 모두. 채널 정리 예약이 쓴다(12/28). sum은 네이버 소개 글 그대로';
