-- 트리거 에이전트
--  1단 trigger-scan 함수(규칙, 무료): 30분마다 정책 원문, 관심 종목 시세, (열쇠가 있으면) DART 공시를 훑어 새것만 trigger_candidates에 넣는다.
--     한국 09:00~16:30, 18:00~06:30 = UTC 00:00~07:30, 09:00~21:30
--  2단 클라우드 예약(10:00, 12:00, 14:00 한국): status='new' 후보를 읽고 판단해 triggers에 쓰고 Claude 앱으로 알린다.
--  08:30 투자의견은 지난 하루 triggers를 읽는다.

create table if not exists public.trigger_candidates (
  id bigint generated always as identity primary key,
  key text not null unique,        -- 같은 것을 두 번 넣지 않는 열쇠(kr:뉴스번호, px:종목:날짜:방향 등)
  found_at timestamptz not null default now(),
  src text not null,               -- policy, price, sector, dart
  title text not null,
  url text,
  code text,                       -- 종목 코드(시세, 공시)
  meta jsonb,                      -- 출처별 덧붙임(부처, 등락률, 거래량 배수 등)
  status text not null default 'new',  -- new, judged, skip
  judged_at timestamptz
);
create index if not exists trigger_candidates_new on public.trigger_candidates (status, found_at desc);

create table if not exists public.triggers (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null,              -- 정책, 산업, 종목
  size text not null,              -- 작음, 중간, 큼
  dir text not null,               -- 좋음, 나쁨
  interest boolean not null,       -- 관심 섹터, 관심 종목에 닿나
  headline text not null,
  why text not null,               -- 왜 이 크기, 이 방향인가
  market text,                     -- 반영 중, 미반영
  check_next text,                 -- 다음에 볼 것
  stocks jsonb,                    -- [{c, n, mk}]
  src_url text,
  cand_ids bigint[],
  alerted boolean not null default false,
  outcome jsonb                    -- 나중에 5일, 20일 뒤 결과
);
create index if not exists triggers_created on public.triggers (created_at desc);

alter table public.trigger_candidates enable row level security;
alter table public.triggers enable row level security;
do $$
declare q text; t text;
begin
  select pg_get_expr(polqual, polrelid) into q from pg_policy where polrelid = 'public.yt_runs'::regclass and polname = 'owner only';
  foreach t in array array['trigger_candidates', 'triggers'] loop
    if not exists (select 1 from pg_policy where polrelid = ('public.' || t)::regclass and polname = 'owner only') then
      execute format('create policy "owner only" on public.%I for all to authenticated using (%s) with check (%s)', t, q, q);
    end if;
  end loop;
end $$;

create or replace function public.call_trigger_scan()
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/trigger-scan',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$;
revoke all on function public.call_trigger_scan() from public, anon, authenticated;

select cron.schedule('trigger-scan', '*/30 0-7,9-21 * * *', 'select public.call_trigger_scan()');
