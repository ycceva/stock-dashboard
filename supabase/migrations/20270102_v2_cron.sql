-- v2-collect를 부르는 예약. 아침 수집(08:00에 시작해 20분 안팎)이 끝난 뒤 한 번, 늦은 날을 위해 한 번 더. 두 번 불러도 겹치지 않는다
create function public.call_v2_collect() returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/v2-collect',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')),
    body := '{}'::jsonb, timeout_milliseconds := 120000);
$$;
revoke all on function public.call_v2_collect() from public, anon, authenticated;
select cron.schedule('v2-collect', '24,36 23 * * 0-5', 'select public.call_v2_collect()');
