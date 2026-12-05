-- 4 종목과 섹터의 주별 기록(사용자 12/5). 주간의견 예약(월요일)이 한 줄 쓴다. 대시보드가 최근 8주를 읽어 관심섹터 기록과 2층 주간 기록을 그린다.
-- 관심 목록은 study_notes id 'follow'(JSON: sectors, stocks)에 둔다. 대시보드 별로 더하고 빼고, 예약이 읽는다.
create table public.sector_weekly (
  for_date date primary key,          -- 쓴 월요일(한국 날짜)
  sectors jsonb not null,             -- [{name, dir, one, why:[{item, fact, dir, src}], ifs:{up, down}, next:[{d, what}]}]
  stock_news jsonb,                   -- 관심종목 이번 주 소식 [{name, news}]
  candidates jsonb,                   -- 새 후보 0~3 [{kind, name, code, why:[..], judge}]
  picks jsonb,                        -- 좋은 종목 리포트 [{nid, name, broker, d, goal_text, one, sector}]
  coverage text,                      -- 쓴 자료 시점과 빠진 자료
  created_at timestamptz not null default now()
);
comment on table public.sector_weekly is '관심섹터 주별 기록: 방향, 한 줄, 이번 주 근거, 늘릴 때와 줄일 때, 다음 확인할 것, 관심종목 소식, 새 후보, 좋은 리포트. 주간의견 예약(월요일)이 씀';
alter table public.sector_weekly enable row level security;
-- 정책은 다른 표와 같은 owner only를 그대로 복사한다(공개 저장소에 이메일을 적지 않으려고)
do $$
declare q text;
begin
  select qual into q from pg_policies where schemaname='public' and tablename='research_reports' and policyname='owner only';
  execute format('create policy "owner only" on public.sector_weekly for all to authenticated using (%s) with check (%s)', q, q);
end $$;
