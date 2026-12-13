-- 점검 에이전트: 매일 아침과 저녁에 "예약이 제대로 돌았나"를 확인해 health_runs에 한 줄씩 남긴다.
--   한국 09:10 매일 = UTC 00:10 (08:00 수집, 08:10 채널 정리, 08:30 투자의견이 끝난 뒤)
--   한국 19:20 월~금 = UTC 10:20 월~금 (18:50 수집이 끝난 뒤)
-- 결과는 대시보드 머리 줄 신호등이 읽고, 문제는 트리거 예약(10, 12, 14시)이 Claude 앱 알림으로 함께 알린다.
-- 함수 열쇠는 run-all과 같은 금고 값(run_all_cron_key)을 쓴다.

create table if not exists public.health_runs (
  id bigint generated always as identity primary key,
  run_at timestamptz not null default now(),
  slot text not null,            -- morning, evening, manual
  status text not null,          -- ok, warn, fail
  items jsonb not null,          -- [{k, name, st, why}]
  summary text not null,
  notified_at timestamptz        -- 트리거 예약이 알림에 실었으면 그 시각
);
create index if not exists health_runs_run_at on public.health_runs (run_at desc);
alter table public.health_runs enable row level security;

-- 정책 조건은 기존 표(yt_runs)의 "owner only"를 그대로 복사한다(공개 저장소라 주소를 파일에 쓰지 않는다)
do $$
declare q text;
begin
  select pg_get_expr(polqual, polrelid) into q from pg_policy where polrelid = 'public.yt_runs'::regclass and polname = 'owner only';
  if not exists (select 1 from pg_policy where polrelid = 'public.health_runs'::regclass and polname = 'owner only') then
    execute format('create policy "owner only" on public.health_runs for all to authenticated using (%s) with check (%s)', q, q);
  end if;
end $$;

-- 최근 하루 pg_cron 실패(함수가 cron 스키마를 직접 못 읽어서 따로 연다)
create or replace function public.health_cron_failures()
returns table (jobname text, start_time timestamptz, status text, msg text)
language sql
security definer
set search_path = ''
as $$
  select j.jobname, d.start_time, d.status, left(d.return_message, 200)
  from cron.job_run_details d join cron.job j on j.jobid = d.jobid
  where d.start_time > now() - interval '24 hours' and d.status <> 'succeeded'
  order by d.start_time desc limit 10;
$$;
revoke all on function public.health_cron_failures() from public, anon, authenticated;
grant execute on function public.health_cron_failures() to service_role;

create or replace function public.call_health_check(slot text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/health-check',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')
    ),
    body := jsonb_build_object('slot', slot),
    timeout_milliseconds := 30000
  );
$$;
revoke all on function public.call_health_check(text) from public, anon, authenticated;

select cron.schedule('health-morning', '10 0 * * *', $$select public.call_health_check('morning')$$);
select cron.schedule('health-evening', '20 10 * * 1-5', $$select public.call_health_check('evening')$$);
