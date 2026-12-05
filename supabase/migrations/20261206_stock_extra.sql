-- 4 종목과 섹터: 미국 종목 주봉과 국내 종목 리포트 목표가(Edge Function stock-extra가 씀, 2026-12-06).
-- k = 'US:MU'(data {src, name, dates, p, r, partial}) 또는 'KR:005930'(data {tg: {nid, broker, d, title, goal, op, top} | null}).
create table public.stock_extra (
  k text primary key,
  data jsonb not null,
  at timestamptz not null default now()
);
comment on table public.stock_extra is '관심종목과 섹터 대표 종목의 미국 주봉(Yahoo)과 국내 리포트 목표가(네이버 여섯 증권사). stock-extra 함수가 수집 예약 때와 별을 새로 눌렀을 때 씀';
alter table public.stock_extra enable row level security;
-- 정책은 다른 표와 같은 owner only를 그대로 복사한다(공개 저장소에 이메일을 적지 않으려고)
do $$
declare q text;
begin
  select qual into q from pg_policies where schemaname='public' and tablename='research_reports' and policyname='owner only';
  execute format('create policy "owner only" on public.stock_extra for all to authenticated using (%s) with check (%s)', q, q);
end $$;

create or replace function public.call_stock_extra()
 returns bigint language sql security definer set search_path to ''
as $$
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/stock-extra',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$$;
revoke execute on function public.call_stock_extra() from public, anon, authenticated;

-- 자료 수집 예약(collect-morning 09:50 월~토, collect-evening 18:50 월~금)이 함께 부른다(따로 예약 만들지 않음)
create or replace function public.call_run_all()
 returns bigint language sql security definer set search_path to ''
as $function$
  select public.call_ingest_research('{}'::jsonb);
  select public.call_stock_extra();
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

-- sector_weekly에 두 칸: 좋은 종목 리포트에서 뺀 것(한 줄), 산업 리포트 중 인뎁스가 아니라고 본 nid(제목으로 못 거른 이슈 노트, 상장 기업 소개)
alter table public.sector_weekly add column if not exists picks_skip text, add column if not exists ind_skip jsonb;
