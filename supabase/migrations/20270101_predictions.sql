-- 예측 기록, 채점 결과, 내 답(2027-01-01 사용자. 같은 날 아스트라의 독립 검증으로 고침). 셋 다 덧붙이기만 한다: 고치기와 지우기를 DB가 막는다. 계산은 predict-core.js.
-- predictions: 토요일에만 잠근다. id = 날짜|물음|이름. px 기준 종가 {d, v}, items 그날 섹터 명단 전부 [{c, v 종가 또는 null}], base 평소 비율 %. 물음마다 base와 days가 정해져 있다
create table public.predictions (
  id text primary key,
  for_date date not null check (extract(isodow from for_date) = 6),
  k text not null,
  name text not null default '',
  p smallint not null check (p between 1 and 99),
  base smallint not null,
  days smallint not null,
  px jsonb not null,
  items jsonb,
  why text not null check (length(trim(why)) >= 5),
  fact text,
  written_at timestamptz not null default now(),
  restored boolean not null default false,
  check ((k, base, days) in (('ks_drop10', 16, 40), ('sp_drop10', 9, 40), ('ks_up20', 56, 20), ('sp_up20', 63, 20), ('sec_kr', 50, 20), ('sec_us', 50, 20))),
  check (case when k in ('sec_kr', 'sec_us') then name <> '' and coalesce(jsonb_typeof(items) = 'array' and jsonb_array_length(items) >= 3, false) else name = '' and items is null end),
  check (coalesce(jsonb_typeof(px->'v') = 'number' and (px->>'v')::numeric > 0, false)),
  check (coalesce((px->>'d')::date between for_date - 10 and for_date - 1, false)),
  check (id = for_date::text || '|' || k || case when name <> '' then '|' || name else '' end),
  -- 쓴 때(한국 시각)가 바로 그 토요일이고, 아침 수집이 끝난 뒤여야 한다
  check ((written_at at time zone 'Asia/Seoul')::date = for_date and (written_at at time zone 'Asia/Seoul')::time >= '08:30')
);
-- prediction_results: 창이 끝난 예측의 결과 하나. 한 번 매기면 바뀌지 않는다. d 정해진 날, end_d 창이 끝난 날, v 실제 값 %(섹터는 지수보다 나은 %p)
create table public.prediction_results (
  id text primary key references public.predictions(id),
  hit smallint not null check (hit in (0, 1)),
  d date not null,
  end_d date not null,
  v numeric not null,
  graded_at timestamptz not null default now(),
  restored boolean not null default false,
  check (d <= end_d)
);
-- op_votes: 그날 결론에 대한 내 답. 바꿔 누르면 새 줄이 쌓이고 마지막 것이 내 답이다. 전략을 쓰는 예약은 결과가 나온 것만 읽는다
create table public.op_votes (
  id uuid primary key default gen_random_uuid(),
  for_date date not null,
  v text not null check (v in ('yes', 'no', 'dk')),
  at timestamptz not null default now(),
  restored boolean not null default false
);
create index on public.op_votes (for_date, at desc);

create function public.append_only() returns trigger language plpgsql set search_path = '' as $$
begin raise exception '%는 덧붙이기만 한다. 고치거나 지울 수 없다', tg_table_name; end $$;

-- 쓴 때는 서버가 정한다. 로그인한 화면에서는 다른 시각을 넣어도 지금으로 바뀐다(지난 날짜로 거슬러 쓸 수 없다).
-- 백업에서 되돌리는 것은 관리자(SQL 편집기)만 할 수 있고 restored로 표시되어 성적에서 빠진다
create function public.stamp_now() returns trigger language plpgsql set search_path = '' as $$
declare admin boolean := current_user not in ('authenticated', 'anon'); t timestamptz;
begin
  if tg_table_name = 'predictions' then
    t := new.written_at; if not admin then new.written_at := now(); end if;
  elsif tg_table_name = 'prediction_results' then
    t := new.graded_at; if not admin then new.graded_at := now(); end if;
  else
    t := new.at; if not admin then new.at := now(); end if;
  end if;
  new.restored := admin and t is distinct from now();
  return new;
end $$;

-- 기준일이 평일이고, 섹터 명단이 온전한가: 줄마다 종목 코드와 값(양수 또는 null), 같은 종목은 한 번, 값이 있는 종목이 셋 이상이고 열에 여덟 이상
create function public.check_prediction() returns trigger language plpgsql set search_path = '' as $$
declare n int; ok int; codes int; wrong int; begin
  if extract(isodow from (new.px->>'d')::date) > 5 then raise exception '기준일이 주말이다: %', new.id; end if;
  if jsonb_typeof(new.items) = 'array' then
    select count(*), count(*) filter (where jsonb_typeof(x->'v') = 'number' and (x->>'v')::numeric > 0), count(distinct x->>'c'),
      count(*) filter (where jsonb_typeof(x) <> 'object' or coalesce(jsonb_typeof(x->'c') <> 'string', true) or coalesce(x->>'c', '') = '' or coalesce(jsonb_typeof(x->'v') not in ('number', 'null'), true) or case when jsonb_typeof(x->'v') = 'number' then (x->>'v')::numeric <= 0 else false end)
      into n, ok, codes, wrong from jsonb_array_elements(new.items) x;
    if wrong > 0 or codes < n or ok < 3 or ok < n * 0.8 then raise exception '섹터 명단이 온전하지 않다: %', new.id; end if;
  end if;
  return new;
end $$;
create trigger check_prediction before insert on public.predictions for each row execute function public.check_prediction();

-- 결과가 예측과 앞뒤가 맞나. 잘못된 채점이 영구히 남는 것을 막는다. 휴장은 모르므로 평일 수로 가장 이른 만기만 막고, 정확한 거래일은 predict-core.js가 센다
create function public.check_result() returns trigger language plpgsql set search_path = '' as $$
declare q public.predictions; drop10 boolean; us boolean; seoul timestamp := now() at time zone 'Asia/Seoul'; begin
  select * into q from public.predictions where id = new.id;
  if q.id is null then raise exception '없는 예측이다: %', new.id; end if;
  drop10 := q.k in ('ks_drop10', 'sp_drop10'); us := q.k in ('sp_drop10', 'sp_up20', 'sec_us');
  if new.d <= q.for_date or extract(isodow from new.d) > 5 or extract(isodow from new.end_d) > 5 then raise exception '잠근 뒤의 장이 선 날이 아니다: %', new.id; end if;
  if (select count(*) from generate_series(q.for_date + 1, new.end_d, interval '1 day') g where extract(isodow from g) < 6) < q.days then raise exception '창이 끝나기 전의 결과다: %', new.id; end if;
  if new.d <> new.end_d and not (drop10 and new.hit = 1) then raise exception '정해진 날이 창의 끝이 아니다: %', new.id; end if;
  -- 마지막 날의 종가가 나온 뒤인가(한국 그날 15:45, 미국 다음 날 06:15. predict-core.js의 final과 같다)
  if seoul < new.end_d + (case when us then interval '1 day 6 hours 15 minutes' else interval '15 hours 45 minutes' end) then raise exception '아직 오지 않은 종가의 결과다: %', new.id; end if;
  if new.hit <> (case when drop10 then (new.v <= -10)::int else (new.v > 0)::int end) then raise exception '값과 맞고 틀림이 어긋난다: % %', new.id, new.v; end if;
  return new;
end $$;
create trigger check_result before insert on public.prediction_results for each row execute function public.check_result();

-- 정책은 다른 표와 같은 owner only를 그대로 복사한다(공개 저장소에 이메일을 적지 않으려고). 읽기와 넣기만 연다
do $$
declare q text; t text;
begin
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'market_opinions' and policyname = 'owner only';
  if q is null then raise exception 'market_opinions의 owner only 정책을 찾지 못함'; end if;
  foreach t in array array['predictions', 'prediction_results', 'op_votes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner read" on public.%I for select to authenticated using (%s)', t, q);
    execute format('create policy "owner add" on public.%I for insert to authenticated with check (%s)', t, q);
    execute format('create trigger append_only before update or delete on public.%I for each row execute function public.append_only()', t);
    execute format('create trigger no_truncate before truncate on public.%I for each statement execute function public.append_only()', t);
    execute format('create trigger stamp before insert on public.%I for each row execute function public.stamp_now()', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke update, delete, truncate on public.%I from authenticated', t);
  end loop;
end $$;
revoke execute on function public.append_only(), public.stamp_now(), public.check_result(), public.check_prediction() from public, anon, authenticated;
