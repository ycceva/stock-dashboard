-- 관심종목의 국내 공시 일정(전환사채, 증자, 임원과 주요주주 거래계획)을 찾는 함수 dart-events의 DB 쪽(2026-12-25).
-- dart_get은 12/24 트리거 기능과 함께 지웠던 것을 그대로 되살린 것이다.
-- DART 서버(opendart.fss.or.kr)는 TLS 1.2의 RSA 키 교환만 받아 서버 함수(Deno, rustls)에서는 끊긴다. DB의 http 확장(OpenSSL)은 된다.
create extension if not exists http with schema extensions;

create or replace function public.dart_get(url text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r extensions.http_response;
begin
  if url !~ '^https://opendart\.fss\.or\.kr/api/[a-zA-Z_]+\.json\?' then
    raise exception 'dart_get: opendart 주소만 받는다';
  end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '20000');
  r := extensions.http_get(url);
  if r.status <> 200 then
    raise exception 'dart_get: HTTP %', r.status;
  end if;
  return r.content;
end;
$$;

revoke all on function public.dart_get(text) from public, anon, authenticated;
grant execute on function public.dart_get(text) to service_role;

-- 금고의 열쇠로 dart-events를 부른다(call_stock_extra와 같은 길)
create or replace function public.call_dart_events(body jsonb default '{}'::jsonb)
 returns bigint language sql security definer set search_path to ''
as $$
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/dart-events',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')),
    body := body,
    timeout_milliseconds := 150000
  );
$$;
revoke execute on function public.call_dart_events(jsonb) from public, anon, authenticated;

-- 한국 19:05 월~금(UTC 10:05): 관심종목의 새 공시 일정을 찾아 넣는다(collect-evening 18:50 뒤)
select cron.schedule('dart-evening', '5 10 * * 1-5', 'select public.call_dart_events()');

-- 점검(health-check)이 읽는 마지막 저장 실행의 답. 실패한 실행의 답에는 n이 없어 잡히지 않는다(= 성공 기록 없음). 답은 몇 시간 뒤 저절로 지워진다
create or replace function public.health_dart_events()
 returns jsonb language sql security definer set search_path to ''
as $$
  select jsonb_build_object('at', r.created, 'n', r.content::jsonb -> 'n', 'added', jsonb_array_length(r.content::jsonb -> 'add'), 'fail', r.content::jsonb -> 'fail')
  from net._http_response r
  where r.status_code = 200 and r.content like '{"dry":false,"n":%' and r.content like '%"codes":%'
  order by r.id desc limit 1;
$$;
revoke all on function public.health_dart_events() from public, anon, authenticated;
grant execute on function public.health_dart_events() to service_role;
