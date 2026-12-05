-- 증권사 리포트 누적(사용자 12/5): 네이버 증권 중 신한투자증권, KB증권, 삼성증권, 메리츠증권, 대신증권, 미래에셋증권만.
-- 종목 리포트(company)와 산업 리포트(industry). 기간 제한 없이 쌓고, 가치가 없어진 것은 3개월 정기 점검 때 정리한다.
-- 쓰는 곳: Edge Function ingest-research. 따로 예약을 두지 않고 자료 수집 예약이 부르는 call_run_all()이 함께 부른다.
-- 읽는 곳: 대시보드 4 종목과 섹터, 주간의견 예약. 11/20~12/4는 12/5에 채움.
create table public.research_reports (
  kind text not null check (kind in ('company', 'industry')),
  nid text not null,
  d date not null,
  broker text not null,
  analyst text,
  code text,            -- 종목 코드(종목 리포트)
  name text,            -- 종목 이름(종목 리포트)
  ind text,             -- 업종(산업 리포트)
  title text not null,
  op text,              -- 투자의견(Buy, Hold, Sell, 원문)
  goal numeric,         -- 목표가
  prev numeric,         -- 직전 목표가(네이버 상세. 커버리지 개시면 남의 숫자일 수 있음)
  px numeric,           -- 쓴 날 주가
  sum text,             -- 요약 본문(최대 1500자)
  reads integer,
  indepth boolean,      -- 산업 리포트: 제목으로 거른 인뎁스 후보(Weekly, Daily, 판매 실적, 코멘트, 후기 등은 false)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (kind, nid)
);
comment on table public.research_reports is '증권사 리포트 누적: 네이버 증권 중 여섯 증권사(신한, KB, 삼성, 메리츠, 대신, 미래에셋)의 종목, 산업 리포트. ingest-research 함수가 매일 씀';
create index research_reports_d on public.research_reports (d desc);
create index research_reports_code on public.research_reports (code) where code is not null;
alter table public.research_reports enable row level security;
-- 정책은 다른 표(market_opinions, yt_videos)와 같은 owner only. 공개 저장소라 이메일은 적지 않는다(DB에는 실제 값으로 넣음)
create policy "owner only" on public.research_reports for all to authenticated
  using ((auth.jwt() ->> 'email') = '<사용자 이메일>') with check ((auth.jwt() ->> 'email') = '<사용자 이메일>');

-- 함수를 부른다(run-all과 같은 열쇠). body로 기간을 줄 수 있다: {"from":"2026-11-20","to":"2026-11-25"}
create or replace function public.call_ingest_research(body jsonb default '{}'::jsonb)
 returns bigint language sql security definer set search_path to ''
as $$
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/ingest-research',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')),
    body := body,
    timeout_milliseconds := 150000
  );
$$;
revoke execute on function public.call_ingest_research(jsonb) from public, anon, authenticated;

-- 자료 수집 예약(collect-morning 09:50 월~토, collect-evening 18:50 월~금)이 리포트 누적도 같이 한다(사용자 12/5: 따로 예약 만들지 않음).
create or replace function public.call_run_all()
 returns bigint language sql security definer set search_path to ''
as $function$
  select public.call_ingest_research('{}'::jsonb);
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/run-all',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$function$;
