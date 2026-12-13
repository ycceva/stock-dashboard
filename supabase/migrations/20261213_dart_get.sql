-- DART 공시 목록을 데이터베이스가 대신 받는다(12/13).
-- DART 서버(opendart.fss.or.kr)는 TLS 1.2의 RSA 키 교환(AES128-GCM-SHA256) 하나만 받는데,
-- 서버 함수(Deno, rustls)는 이를 지원하지 않아 'HandshakeFailure'로 끊긴다. DB의 http 확장(libcurl, OpenSSL)은 된다.
-- trigger-scan이 키가 든 주소를 넘기면 받아서 본문만 돌려준다. opendart 주소만, 서버 함수(service_role)만 부를 수 있다.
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
