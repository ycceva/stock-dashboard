-- 매일 자료 수집 예약: Supabase가 정해진 시각에 run-all 함수를 불러 깃허브 collect.yml을 돌린다.
-- 깃허브 자체 예약은 몇 시간 늦거나 빠져서(12/3, 12/4) 쓰지 않는다. 맥이 꺼져 있어도 돈다.
--   한국 09:50 월~토 = UTC 00:50 월~토 (토요일 것은 금요일 확정 공매도를 받는다)
--   한국 18:50 월~금 = UTC 09:50 월~금
-- 예약이 함수에 보여 줄 열쇠는 금고(vault)의 run_all_cron_key. 처음 한 번 무작위로 만들고, 사람 눈에 보이지 않는다.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'run_all_cron_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'run_all_cron_key', 'run-all 함수 예약 열쇠');
  end if;
end $$;

-- 함수가 받은 열쇠가 맞는지 본다. 함수(service_role)만 부를 수 있다.
create or replace function public.check_run_all_key(k text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'run_all_cron_key' and decrypted_secret = k);
$$;
revoke all on function public.check_run_all_key(text) from public, anon, authenticated;
grant execute on function public.check_run_all_key(text) to service_role;

-- 예약이 부르는 일: 금고에서 열쇠를 꺼내 run-all 함수를 부른다.
create or replace function public.call_run_all()
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/run-all',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$;
revoke all on function public.call_run_all() from public, anon, authenticated;

select cron.schedule('collect-morning', '50 0 * * 1-6', 'select public.call_run_all()');
select cron.schedule('collect-evening', '50 9 * * 1-5', 'select public.call_run_all()');
