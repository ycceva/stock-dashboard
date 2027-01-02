-- 복기(최종 설계 6.1, 6.3, 7절 2번·6번). 틀린 예측의 까닭과 고친 것, 원칙. 덧붙이기만 한다
-- v2_fixes: about 예측(predictions.id)이나 판단(v2_calls.id). 같은 것을 다시 적으면 새 줄이 쌓이고 마지막 것이 지금의 답이다
create table public.v2_fixes (
  id uuid primary key default gen_random_uuid(),
  about text not null check (length(about) between 3 and 120),
  cause text not null check (cause in ('자료 누락', '해석', '근거의 무게', '시점', '우연')),
  note text not null check (length(trim(note)) >= 5),
  was text not null default '',
  now text not null default '',
  review_on date,
  at timestamptz not null,
  restored boolean not null default true,
  check ((cause = '우연') = (now = '')),
  check ((now = '') = (review_on is null))
);
create index on public.v2_fixes (about, at desc);
-- v2_rules: 원칙. key 하나에 줄이 이어 쌓이고 마지막 줄이 지금 상태다. 후보는 글쓴이(서버 함수)가, 채택·유지·폐기는 로그인한 사용자만 정한다
create table public.v2_rules (
  id uuid primary key default gen_random_uuid(),
  key uuid not null default gen_random_uuid(),
  status text not null check (status in ('후보', '채택', '유지', '폐기')),
  body jsonb not null check (jsonb_typeof(body) = 'object' and body ?& array['text', 'when', 'act', 'except', 'evidence', 'counter']),
  at timestamptz not null default now(),
  restored boolean not null default true
);
create index on public.v2_rules (key, at desc);

create function public.v2_put_fix(f jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.v2_fixes; begin
  perform set_config('v2.live', '1', true); perform pg_advisory_xact_lock(20270105);
  if not exists (select 1 from public.predictions p join public.prediction_results r using (id) where p.id = f->>'about') and not exists (select 1 from public.v2_calls c where c.id = f->>'about') then raise exception '채점된 예측이나 저장된 판단이 아니다: %', f->>'about'; end if;
  select * into o from public.v2_fixes x where x.about = f->>'about' order by x.at desc limit 1;
  if o.id is not null and (o.cause, o.note, o.was, o.now) = (f->>'cause', f->>'note', f->>'was', f->>'now') and o.review_on is not distinct from (f->>'review_on')::date then return jsonb_build_object('had', true); end if;
  insert into public.v2_fixes (about, cause, note, was, now, review_on, at) values (f->>'about', f->>'cause', f->>'note', coalesce(f->>'was', ''), coalesce(f->>'now', ''), (f->>'review_on')::date, clock_timestamp());
  perform set_config('v2.live', '', true); return jsonb_build_object('had', false);
end $$;
create function public.v2_put_rule(r jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k uuid; begin
  perform set_config('v2.live', '1', true); perform pg_advisory_xact_lock(20270106);
  select x.key into k from public.v2_rules x where x.body->>'text' = r->>'text' limit 1; if k is not null then return jsonb_build_object('had', true, 'key', k); end if;
  insert into public.v2_rules (status, body, at) values ('후보', r, clock_timestamp()) returning key into k; perform set_config('v2.live', '', true); return jsonb_build_object('had', false, 'key', k);
end $$;
-- 사용자가 누른 것. 글은 바꿀 수 없고 상태만 새 줄로 쌓는다
create function public.v2_set_rule(k uuid, s text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.v2_rules; q text; ok boolean; begin
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'market_opinions' and policyname = 'owner only'; execute 'select ' || q into ok; if ok is not true then raise exception '본인만 정할 수 있다'; end if;
  if s not in ('채택', '유지', '폐기') then raise exception '채택, 유지, 폐기 가운데 하나'; end if; select * into o from public.v2_rules x where x.key = k order by x.at desc limit 1; if o.id is null then raise exception '없는 원칙이다'; end if; if o.status = s then return; end if;
  perform set_config('v2.live', '1', true); insert into public.v2_rules (key, status, body, at) values (k, s, o.body, clock_timestamp()); perform set_config('v2.live', '', true);
end $$;

do $$
declare q text; t text;
begin
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'market_opinions' and policyname = 'owner only'; if q is null then raise exception 'market_opinions의 owner only 정책을 찾지 못함'; end if;
  foreach t in array array['v2_fixes', 'v2_rules'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner read" on public.%I for select to authenticated using (%s)', t, q);
    execute format('create trigger append_only before update or delete on public.%I for each row execute function public.append_only()', t);
    execute format('create trigger no_truncate before truncate on public.%I for each statement execute function public.append_only()', t);
    execute format('create trigger stamp before insert on public.%I for each row execute function public.v2_stamp()', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated, service_role', t);
  end loop;
end $$;
revoke execute on function public.v2_put_fix(jsonb), public.v2_put_rule(jsonb), public.v2_set_rule(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.v2_put_fix(jsonb), public.v2_put_rule(jsonb) to service_role; grant execute on function public.v2_set_rule(uuid, text) to authenticated;
