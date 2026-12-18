-- 화면용 짧은 요약(12/18). 4번 탭 3층 산업 리포트가 sum 대신 이것을 보여 준다. 투자의견 예약이 매일 비어 있는 것을 채운다
alter table public.research_reports add column if not exists brief text;
comment on column public.research_reports.brief is '화면용 짧은 요약(세 줄 안, 줄바꿈으로 나눔). 투자의견 예약이 쓴다(12/18). sum은 네이버 원문 요약 그대로';
