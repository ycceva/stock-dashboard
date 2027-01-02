-- 새 시스템의 기록(최종 설계 7절 1번, 2027-01-02). 날마다 한 묶음씩 쌓는 자료: 주체별 수급, 이익 전망, 섹터의 자리. 덧붙이기만 한다
-- v2_obs는 판정에 쓰는 숫자 하나하나이고, v2_sets는 종목이 많아 하루치를 한 줄(jsonb)에 담는 것이다. 판정의 묶음 번호(upto)와 섞이지 않게 표를 나눴다
--   k: kr.invest {KOSPI|종목: [외국인, 연기금, 사모] 억 원} · est.kr {종목: {회계연도: [평균, 최저, 최고]}} 억 원 · est.us {종목: {회계연도 끝 달: [평균, 최저, 최고, 추정 수]}} 달러
--      sector.kr, sector.us {섹터: {n, up, vs20w, chart, flow}} · fish.kr, fish.us {종목: [차트, 수급, 20주선 대비 %, 상승 추세 1|0]}
--   d: 대상 날(장이 선 날. 이익 전망은 받은 날). rev: 고쳐지거나 빠진 종목이 채워지면 새 판. 옛 판은 남는다
create table public.v2_sets (
  id text primary key,
  k text not null check (k ~ '^[a-z]+\.(kr|us|invest)$'),
  d date not null,
  rev smallint not null check (rev >= 1),
  v jsonb not null check (jsonb_typeof(v) = 'object' and v <> '{}'::jsonb),
  src text not null check (src <> ''),
  basis text not null check (basis in ('live', 'backfill')),
  got_at timestamptz not null,
  restored boolean not null default true,
  unique (k, d, rev),
  check (id = k || '|' || d::text || '|' || rev::text)
);

-- 묶음 넣기. sets [{k, d, v, src}]. 지난 판에 있던 종목이 이번에 빠졌으면 지난 값을 그대로 둔다(못 받은 것이지 없어진 것이 아니다). 달라진 것이 없으면 아무것도 하지 않는다
--   basis: 대상 날에서 열흘 안에 받았으면 live, 더 지난 것은 backfill(그때 알았다는 증거가 없다)
create function public.v2_put_sets(sets jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x record; o public.v2_sets; m jsonb; added int := 0; revised int := 0; same int := 0; t timestamptz; today date;
begin
  perform pg_advisory_xact_lock(20270104);
  t := clock_timestamp(); today := (t at time zone 'Asia/Seoul')::date; perform set_config('v2.live', '1', true);
  if exists (select 1 from jsonb_array_elements(sets) e where coalesce(jsonb_typeof(e->'v'), '') <> 'object' or coalesce(e->>'k', '') = '' or coalesce(e->>'src', '') = '' or coalesce(e->>'d', '') !~ '^\d{4}-\d\d-\d\d$') then raise exception '이름, 날짜, 값, 출처 가운데 빠지거나 모양이 다른 것이 있다'; end if;
  if exists (select 1 from jsonb_array_elements(sets) e where (e->>'d')::date > today) then raise exception '오지 않은 날의 값이 있다'; end if;
  if exists (select 1 from jsonb_array_elements(sets) e group by e->>'k', e->>'d' having count(*) > 1) then raise exception '한 묶음에 같은 날이 둘이다'; end if;
  for x in select e->>'k' k, (e->>'d')::date d, e->'v' v, e->>'src' src from jsonb_array_elements(sets) e order by 1, 2 loop
    o := null; select * into o from public.v2_sets b where b.k = x.k and b.d = x.d order by b.rev desc limit 1;
    m := coalesce(o.v, '{}'::jsonb) || x.v; if o.id is not null and m = o.v then same := same + 1; continue; end if;
    insert into public.v2_sets (id, k, d, rev, v, src, basis, got_at)
      values (x.k || '|' || x.d::text || '|' || (coalesce(o.rev, 0) + 1)::text, x.k, x.d, coalesce(o.rev, 0) + 1, m, x.src, case when x.d >= today - 10 then 'live' else 'backfill' end, t);
    if o.id is null then added := added + 1; else revised := revised + 1; end if;
  end loop;
  perform set_config('v2.live', '', true); return jsonb_build_object('added', added, 'revised', revised, 'same', same);
end $$;

do $$
declare q text;
begin
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'market_opinions' and policyname = 'owner only';
  if q is null then raise exception 'market_opinions의 owner only 정책을 찾지 못함'; end if;
  alter table public.v2_sets enable row level security;
  execute format('create policy "owner read" on public.v2_sets for select to authenticated using (%s)', q);
end $$;
create trigger append_only before update or delete on public.v2_sets for each row execute function public.append_only();
create trigger no_truncate before truncate on public.v2_sets for each statement execute function public.append_only();
create trigger stamp before insert on public.v2_sets for each row execute function public.v2_stamp();
revoke all on public.v2_sets from anon, authenticated, service_role; grant select on public.v2_sets to authenticated, service_role;
revoke execute on function public.v2_put_sets(jsonb) from public, anon, authenticated; grant execute on function public.v2_put_sets(jsonb) to service_role;

-- 실행 기록에 단계 하나(sets)를 더한다. 있던 줄은 그대로다
alter table public.v2_runs drop constraint v2_runs_step_check;
alter table public.v2_runs add constraint v2_runs_step_check check (step in ('collect', 'sets', 'read', 'draft', 'block', 'send', 'rebut', 'final'));

-- 자료의 쓰임(5절): 마지막 글마다 읽은 자료 하나하나가 글에 쓰였나, 어느 줄에 쓰였나. 쓰이지 않았으면 line이 비어 있다. 판정(사도 되는 조건, 급락 신호)에만 쓰인 것은 rule이 참이다
create view public.v2_used with (security_invoker = true) as
  select c.id as call_id, c.for_date, f.k, f.x->>'t' as shown, f.x->>'d' as data_date, coalesce((f.x->>'old')::boolean, false) as old,
    (select array_agg(distinct u->>'line') from jsonb_array_elements(c.audit->'used') u where u->>'k' = f.k) as line,
    f.k in ('kospi60', 'foreign20', 'y10', 'foreignCap', 'sox200', 'credit20', 'drawdown') as rule
  from public.v2_calls c cross join lateral jsonb_each(c.state->'facts') f(k, x) where c.stage = 'final' and not c.restored;
revoke all on public.v2_used from anon, authenticated, service_role; grant select on public.v2_used to authenticated;

-- v2-sets를 부르는 예약. 아침 수집이 올린 파일을 읽는다. 두 번 불러도 겹치지 않는다
create function public.call_v2_sets() returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/v2-sets',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'run_all_cron_key')),
    body := '{}'::jsonb, timeout_milliseconds := 120000);
$$;
revoke all on function public.call_v2_sets() from public, anon, authenticated;
select cron.schedule('v2-sets', '27,42 23 * * 0-5', 'select public.call_v2_sets()');
