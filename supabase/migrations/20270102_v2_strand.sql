-- 새 시스템의 한 줄기(최종 설계 7절 0번, 2027-01-02. 같은 날 아스트라의 독립 검증으로 고침). 관측 → 판단 글 → 실행 기록. 셋 다 덧붙이기만 한다(append_only는 20270101_predictions.sql의 것).
-- 쓰는 길은 아래 함수 넷뿐이고 서버 함수(service_role)만 부를 수 있다. 로그인한 화면은 읽기만 한다
-- v2_obs: 자료 한 칸. id = 이름|대상 기간|판. 고쳐 발표되면 새 판이 쌓이고 옛 판은 남는다
--   seq: 쌓인 차례. 판단마다 ‘몇 번까지 봤나’(upto)를 적어 그때 본 묶음을 정확히 되살린다. 시각으로 가르면 늦게 커밋된 줄이 섞인다
--   basis: backfill 처음 이을 때 한꺼번에 받은 지난 값(그때 알았다는 증거가 없다), live 그 뒤로 받은 값. pub_at 발표한 때(알 때만)
create table public.v2_obs (
  id text primary key,
  seq bigint not null unique,
  k text not null,
  period date not null,
  rev smallint not null check (rev >= 1),
  v numeric not null,
  unit text not null check (unit <> ''),
  src text not null check (src <> ''),
  pub_at timestamptz,
  basis text not null check (basis in ('live', 'backfill')),
  got_at timestamptz not null,
  restored boolean not null default true,
  unique (k, period, rev),
  check (id = k || '|' || period::text || '|' || rev::text)
);
-- v2_calls: 하루의 판단. draft 반박 받기 전, final 반박을 받고 고친 뒤. 하루에 하나씩만 남는다
--   네 시각(설계 3절): cutoff 자료 마감, seen_at 쓴 자료를 마지막으로 알게 된 때, written_at 확정, trade_at 그 뒤 처음 거래할 수 있는 장
--   opens: 그날 글의 기한(그날 뒤 처음 열리는 한국 장). late 기한 뒤에 확정한 글이라 성적에 넣지 않는다. prompt 지시문의 판
create table public.v2_calls (
  id text primary key,
  for_date date not null,
  kind text not null check (kind in ('day', 'sat')),
  stage text not null check (stage in ('draft', 'final')),
  upto bigint not null,
  cutoff timestamptz not null,
  seen_at timestamptz not null,
  written_at timestamptz not null,
  trade_at timestamptz not null,
  opens timestamptz not null,
  late boolean not null,
  rules text not null check (rules <> ''),
  prompt text not null check (prompt <> ''),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  audit jsonb not null check (coalesce(audit->'ok' = 'true'::jsonb and jsonb_typeof(audit->'lines') = 'array', false)),
  rebut jsonb,
  restored boolean not null default true,
  check (id = for_date::text || '|' || kind || '|' || stage),
  check ((kind = 'sat') = (extract(isodow from for_date) = 6)),
  check ((stage = 'final') = (rebut is not null)),
  check (seen_at <= cutoff and cutoff <= written_at and trade_at > written_at and late = (written_at >= opens)),
  -- 새로 사기가 막힌 날에 산다는 글은 남을 수 없다(4.1)
  check (coalesce(state->>'rules' = rules and jsonb_typeof(state->'facts') = 'object', false)),
  check (coalesce(case state->'kr'->>'entry' when '허용' then body->>'act' in ('산다', '골라서 산다', '사지 않는다', '줄인다') when '선별' then body->>'act' in ('골라서 산다', '사지 않는다', '줄인다') when '중단' then body->>'act' in ('사지 않는다', '줄인다') when '미확정' then body->>'act' in ('사지 않는다', '줄인다') end, false))
);
-- v2_runs: 단계가 돌았나. 실패와 늦음도 남긴다. 줄이 없는 날은 돌지 않은 날이다. send(밖으로 보낼 권리)는 하루에 한 번만 나간다. 그 줄의 id를 가진 쪽만 반박을 마무리한다. block은 검사에 걸려 보내지 못한 것
create table public.v2_runs (
  id uuid primary key default gen_random_uuid(),
  for_date date not null,
  step text not null check (step in ('collect', 'read', 'draft', 'block', 'send', 'rebut', 'final')),
  ok boolean not null,
  detail jsonb not null default '{}',
  at timestamptz not null,
  restored boolean not null default true
);
create index on public.v2_runs (for_date, step, at desc);
create unique index v2_runs_send_once on public.v2_runs (for_date) where step = 'send';

-- 아래 함수로 쓴 것만 그때 쓴 것이다. 그 밖의 길(백업 복원, SQL 편집기)로 들어온 줄에는 restored가 붙고 성적에서 빠진다
create function public.v2_stamp() returns trigger language plpgsql set search_path = '' as $$
begin new.restored := coalesce(current_setting('v2.live', true), '') <> '1'; return new; end $$;

-- 쌓인 마지막 번호. 번호가 1부터 이어져 있지 않으면(일부만 되돌린 DB) 멈춘다. 그 위에 새로 쌓거나 판단하면 나중에 빠진 것을 채울 때 옛 묶음의 내용이 바뀐다
create function public.v2_last() returns bigint language plpgsql security definer set search_path = '' as $$
declare n bigint; c bigint; begin select coalesce(max(seq), 0), count(*) into n, c from public.v2_obs; if n <> c then raise exception '자료 번호가 이어지지 않는다(% 까지인데 %건). 온전한 백업으로 먼저 되돌린다', n, c; end if; return n; end $$;

-- 관측 넣기. 같은 값이면 아무것도 하지 않고, 다르면 새 판을 쌓는다. 몇 번을 불러도 결과가 같다. 하나라도 이상하면 그 묶음은 모두 넣지 않는다
--   rows [{k, d, v, unit, src, pub, tol, edge}]  tol 이만큼 이하의 차이는 같은 값(다시 계산하며 생기는 끝자리). edge 이 선을 건너면 작은 차이라도 새 판이다
create function public.v2_put_obs(rows jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x record; o public.v2_obs; known text[]; added int := 0; revised int := 0; same int := 0; n bigint; t timestamptz; today date;
begin
  perform pg_advisory_xact_lock(20270102);   -- 관측을 넣는 일과 묶음을 읽는 일(v2_snapshot)은 차례로 한다
  t := clock_timestamp(); today := (t at time zone 'Asia/Seoul')::date; perform set_config('v2.live', '1', true);
  if exists (select 1 from jsonb_array_elements(rows) e where coalesce(jsonb_typeof(e->'v'), '') <> 'number' or coalesce(e->>'k', '') = '' or coalesce(e->>'unit', '') = '' or coalesce(e->>'src', '') = '' or coalesce(e->>'d', '') !~ '^\d{4}-\d\d-\d\d$') then raise exception '이름, 날짜, 숫자, 단위, 출처 가운데 빠지거나 모양이 다른 것이 있다'; end if;
  if exists (select 1 from jsonb_array_elements(rows) e where (e->>'d')::date > today or (e->>'pub')::timestamptz > t) then raise exception '오지 않은 날의 값이 있다'; end if;
  if exists (select 1 from jsonb_array_elements(rows) e group by e->>'k', e->>'d' having count(*) > 1) then raise exception '한 묶음에 같은 날의 값이 둘이다: %', (select e->>'k' || ' ' || (e->>'d') from jsonb_array_elements(rows) e group by e->>'k', e->>'d' having count(*) > 1 limit 1); end if;
  if exists (select 1 from (select e->>'k' k, e->>'unit' u from jsonb_array_elements(rows) e union select b.k, b.unit from public.v2_obs b where b.k in (select e->>'k' from jsonb_array_elements(rows) e)) z group by k having count(distinct u) > 1) then raise exception '단위가 전과 다르다'; end if;
  select coalesce(array_agg(distinct b.k), '{}') into known from public.v2_obs b; n := public.v2_last();
  for x in select e->>'k' k, (e->>'d')::date d, (e->>'v')::numeric v, e->>'unit' unit, e->>'src' src, (e->>'pub')::timestamptz pub, coalesce((e->>'tol')::numeric, 0) tol, (e->>'edge')::numeric edge from jsonb_array_elements(rows) e order by 1, 2 loop
    o := null; select * into o from public.v2_obs b where b.k = x.k and b.period = x.d order by b.rev desc limit 1;
    if o.id is not null and abs(o.v - x.v) <= x.tol and (x.edge is null or (o.v <= x.edge) = (x.v <= x.edge)) then same := same + 1; continue; end if;
    n := n + 1;
    insert into public.v2_obs (id, seq, k, period, rev, v, unit, src, pub_at, basis, got_at)
      values (x.k || '|' || x.d::text || '|' || (coalesce(o.rev, 0) + 1)::text, n, x.k, x.d, coalesce(o.rev, 0) + 1, x.v, x.unit, x.src, x.pub, case when x.k = any(known) then 'live' else 'backfill' end, t);
    if o.id is null then added := added + 1; else revised := revised + 1; end if;
  end loop;
  perform set_config('v2.live', '', true); return jsonb_build_object('added', added, 'revised', revised, 'same', same, 'upto', n);
end $$;

-- 묶음 읽기. p_upto를 안 주면 지금까지, 주면 그 번호까지의 마지막 판. 넣는 일이 끝나기를 기다렸다 읽으므로 나중에 같은 번호로 읽어도 똑같다
create function public.v2_snapshot(p_upto bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare n bigint; begin
  perform pg_advisory_xact_lock(20270102);
  n := public.v2_last(); if p_upto > n then raise exception '아직 없는 번호다: %', p_upto; end if; n := coalesce(p_upto, n);
  return jsonb_build_object('upto', n, 'at', clock_timestamp(), 'seen', (select max(got_at) from public.v2_obs where seq <= n),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(k, period, rev, v) order by k, period), '[]') from (select distinct on (k, period) k, period, rev, v from public.v2_obs where seq <= n order by k, period, rev desc) z));
end $$;

-- 실행 기록 한 줄. send는 하루에 한 번만 성공한다(두 번째는 null)
create function public.v2_log(p_date date, p_step text, p_ok boolean, p_detail jsonb default '{}') returns uuid language plpgsql security definer set search_path = '' as $$
declare r uuid; begin
  perform set_config('v2.live', '1', true);
  if p_step = 'send' then insert into public.v2_runs (for_date, step, ok, detail, at) values (p_date, p_step, p_ok, p_detail, clock_timestamp()) on conflict (for_date) where step = 'send' do nothing returning id into r;
  else insert into public.v2_runs (for_date, step, ok, detail, at) values (p_date, p_step, p_ok, p_detail, clock_timestamp()) returning id into r; end if;
  perform set_config('v2.live', '', true); return r;
end $$;

-- 판단 글 저장과 실행 기록을 한 번에. 이미 있으면 그대로 두고 had를 준다. 쓴 때와 늦음은 여기서 잰다
create function public.v2_save(c jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.v2_calls; d public.v2_calls; s public.v2_runs; i text := (c->>'for_date') || '|' || (c->>'kind') || '|' || (c->>'stage'); today date; rb jsonb := c->'rebut'; opens timestamptz := (c->>'opens')::timestamptz; w timestamptz;
begin
  perform pg_advisory_xact_lock(20270103); select * into r from public.v2_calls where id = i; if r.id is not null then return jsonb_build_object('had', true, 'late', r.late); end if;
  w := clock_timestamp(); today := (w at time zone 'Asia/Seoul')::date;
  if (c->>'for_date')::date > today or (c->>'for_date')::date < today - 5 then raise exception '오늘이나 바로 앞의 글만 쓸 수 있다: %', i; end if;
  if (opens at time zone 'Asia/Seoul')::time <> '09:00' or (opens at time zone 'Asia/Seoul')::date < (c->>'for_date')::date or (opens at time zone 'Asia/Seoul')::date > (c->>'for_date')::date + 12 then raise exception '기한이 이상하다: %', opens; end if;
  if c->>'stage' = 'draft' then
    if ((c->>'cutoff')::timestamptz at time zone 'Asia/Seoul')::date <> (c->>'for_date')::date then raise exception '자료 마감이 그날 것이 아니다: %', i; end if;
  else
    select * into d from public.v2_calls where id = (c->>'for_date') || '|' || (c->>'kind') || '|draft'; if d.id is null then raise exception '반박 받기 전의 글이 없다: %', i; end if;
    if d.upto <> (c->>'upto')::bigint or d.cutoff <> (c->>'cutoff')::timestamptz or d.rules <> c->>'rules' or d.opens <> opens or d.state->'facts' is distinct from c->'state'->'facts' then raise exception '반박 앞뒤의 자료가 다르다: %', i; end if;
    -- 누가 마무리할 수 있나: 보낸 쪽(token), 보낸 지 30분이 지나 답을 잃은 때(fail만), 검사에 걸려 보내지 못한 때(fail만). 다른 창이 기다리는 반박을 버리고 먼저 닫지 못한다
    select * into s from public.v2_runs where for_date = d.for_date and step = 'send';
    if s.id is not null then if s.id::text is distinct from c->>'token' and not (rb ? 'fail' and s.at < w - interval '30 minutes') then raise exception '다른 창이 반박을 받는 중이다: %', i; end if;
    elsif not (rb ? 'fail' and exists (select 1 from public.v2_runs where for_date = d.for_date and step = 'block')) then raise exception '보낸 적이 없다: %', i; end if;
    if rb ? 'fail' then if d.body is distinct from c->'body' then raise exception '반박을 못 받았는데 글이 바뀌었다: %', i; end if;
    else
      if coalesce(jsonb_typeof(rb->'list'), '') <> 'array' or coalesce(rb->>'verdict', '') = '' or exists (select 1 from jsonb_array_elements(rb->'list') e where coalesce(e->>'did', '') not in ('고침', '일부 고침', '안 고침') or coalesce(e->>'note', '') = '') then raise exception '반박마다 한 일이 적혀 있지 않다: %', i; end if;
      if (d.body is distinct from c->'body') <> exists (select 1 from jsonb_array_elements(rb->'list') e where e->>'did' <> '안 고침') then raise exception '고쳤다는 말과 글이 다르다: %', i; end if;
    end if;
  end if;
  perform set_config('v2.live', case when coalesce(d.restored, false) then '' else '1' end, true);   -- 되돌린 1차 글에서 이어 쓴 것도 되돌린 기록이다
  insert into public.v2_calls (id, for_date, kind, stage, upto, cutoff, seen_at, written_at, trade_at, opens, late, rules, prompt, state, body, audit, rebut)
    values (i, (c->>'for_date')::date, c->>'kind', c->>'stage', (c->>'upto')::bigint, (c->>'cutoff')::timestamptz, (c->>'seen_at')::timestamptz, w, (c->>'trade_at')::timestamptz, opens, w >= opens, c->>'rules', c->>'prompt', c->'state', c->'body', c->'audit', case when c->>'stage' = 'final' then rb end);
  if c->>'stage' = 'final' then insert into public.v2_runs (for_date, step, ok, detail, at) values ((c->>'for_date')::date, 'rebut', not rb ? 'fail', case when rb ? 'fail' then jsonb_build_object('why', rb->'fail') else jsonb_build_object('n', jsonb_array_length(rb->'list')) end, w); end if;
  insert into public.v2_runs (for_date, step, ok, detail, at) values ((c->>'for_date')::date, c->>'stage', true, jsonb_build_object('late', w >= opens), w);
  perform set_config('v2.live', '', true); return jsonb_build_object('had', false, 'late', w >= opens);
end $$;

do $$
declare q text; t text;
begin
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'market_opinions' and policyname = 'owner only';
  if q is null then raise exception 'market_opinions의 owner only 정책을 찾지 못함'; end if;
  foreach t in array array['v2_obs', 'v2_calls', 'v2_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner read" on public.%I for select to authenticated using (%s)', t, q);
    execute format('create trigger append_only before update or delete on public.%I for each row execute function public.append_only()', t);
    execute format('create trigger no_truncate before truncate on public.%I for each statement execute function public.append_only()', t);
    execute format('create trigger stamp before insert on public.%I for each row execute function public.v2_stamp()', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated, service_role', t);
  end loop;
end $$;
-- 채점을 그날의 판단과 본 자료(upto)까지 거슬러 보는 길. 예측은 지금 시스템의 predictions(토요일 그날만 잠긴다)이고, 늦게 썼거나 되돌린 것은 성적에 넣지 않는다
create view public.v2_graded with (security_invoker = true) as
  select p.id, p.for_date, p.k, p.name, p.p, p.base, r.hit, r.v, r.d, r.end_d, c.id as call_id, c.upto, c.rules, c.prompt from public.prediction_results r join public.predictions p using (id)
  join public.v2_calls c on c.for_date = p.for_date and c.stage = 'final' where not (c.late or c.restored or p.restored or r.restored);
revoke all on public.v2_graded from anon, authenticated, service_role; grant select on public.v2_graded to authenticated;
revoke execute on function public.v2_stamp(), public.v2_last(), public.v2_put_obs(jsonb), public.v2_snapshot(bigint), public.v2_log(date, text, boolean, jsonb), public.v2_save(jsonb) from public, anon, authenticated;
grant execute on function public.v2_put_obs(jsonb), public.v2_snapshot(bigint), public.v2_log(date, text, boolean, jsonb), public.v2_save(jsonb) to service_role;
