-- 읽기 전용 공유 쪽(12/22): 다른 AI(뮤즈, 피클)가 링크로 읽는 시장 숫자, 관심종목, 투자의견.
-- share_page 'main' = 대시보드가 열릴 때 저장하는 숫자(index.html shareData). 로그인한 주인만 쓰고 읽는다.
-- 밖에서는 Edge Function share가 열쇠(vault 'share_page_key')를 맞춰 본 뒤 이 한 줄과 최근 투자의견만 글로 내준다.
create table public.share_page (
  id text primary key,
  data jsonb not null,
  at timestamptz not null default now()
);
comment on table public.share_page is '읽기 전용 공유 쪽의 숫자 사본. 대시보드가 열릴 때 씀, share 함수가 읽음';
alter table public.share_page enable row level security;
-- 정책은 다른 표와 같은 owner only를 그대로 복사한다(공개 저장소에 이메일을 적지 않으려고)
do $$
declare q text;
begin
  select qual into q from pg_policies where schemaname='public' and tablename='research_reports' and policyname='owner only';
  execute format('create policy "owner only" on public.share_page for all to authenticated using (%s) with check (%s)', q, q);
end $$;

-- 열쇠는 DB 안에서 무작위로 만든다(저장소에 적지 않음). 주소를 바꾸려면 vault에서 이 값을 새로 바꾼다
select vault.create_secret(encode(extensions.gen_random_bytes(16), 'hex'), 'share_page_key', '읽기 전용 공유 쪽 주소 열쇠');

create or replace function public.check_share_key(k text)
 returns boolean language sql security definer set search_path to ''
as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'share_page_key' and decrypted_secret = k);
$$;
revoke execute on function public.check_share_key(text) from public, anon, authenticated;
grant execute on function public.check_share_key(text) to service_role;
