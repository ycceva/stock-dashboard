-- 투자의견 반박(2026-12-26). 의견을 쓰지 않은 다른 Claude가 토요일마다 한 줄 쓴다. 채점 숫자는 여기에 없다(화면이 가격으로 새로 계산. review-core.js).
-- body: headline, own {v, why}(의견을 읽기 전에 따로 낸 판정), rebut [{said, d, but, proof}](셋까지),
--   fixes [{id, t, why, how, from, until, state live|good|bad, result}](산 고칠 점은 셋까지. 최신 줄의 목록이 지금 것이다)
create table public.op_reviews (
  for_date date primary key check (extract(isodow from for_date) = 6),  -- 그 주 토요일(늦게 써도 토요일 날짜로)
  written_at timestamptz not null default now(),
  body jsonb not null
);
alter table public.op_reviews enable row level security;
-- 정책은 다른 표와 같은 owner only를 그대로 복사한다(공개 저장소에 이메일을 적지 않으려고)
do $$
declare q text;
begin
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'market_opinions' and policyname = 'owner only';
  if q is null then raise exception 'market_opinions의 owner only 정책을 찾지 못함'; end if;
  execute format('create policy "owner only" on public.op_reviews for all to authenticated using (%s) with check (%s)', q, q);
end $$;
