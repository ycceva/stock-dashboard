-- 1 물가금리정책 탭 '정부정책' 칸(사용자 12/10). 증시에 영향을 주는 한국과 미국 정부 정책을 정책마다 한 줄로 둔다.
-- 매일 08:10 채널 정리 예약(Sonnet)이 data/policy_raw.json(보도자료 목록)과 그날 채널 이야기를 보고 고른 것만 넣고 고친다.
-- 대시보드는 stage가 '끝'이 아닌 줄을 그린다. 끝난 정책도 지우지 않고 기록으로 남긴다(투자의견이 배우는 재료).
create table public.gov_policy (
  id text primary key,                 -- 짧은 영문 이름, 바뀌지 않음(예 kr-stab-fund, us-chip-export)
  region text not null check (region in ('kr', 'us')),
  cat text not null,                   -- 금리와 대출, 환율, 시장 개입, 제도와 세금, 산업, 무역, 재정
  name text not null,                  -- 화면에 나오는 정책 이름(짧게)
  stage text not null check (stage in ('검토', '발표', '국회', '시행', '끝')),
  dir text not null check (dir in ('up', 'down', 'mixed')),  -- 증시에 받침, 부담, 엇갈림
  what text not null,                  -- 무엇을 하나, 숫자 포함 한 줄
  impact text not null,                -- 증시 어디에 어떻게 닿나 한 줄
  sectors text[] not null default '{}',-- 영향 업종(채널 정리의 업종 목록 이름)
  next text,                           -- 다음에 확인할 것
  next_date date,                      -- 그 날짜(정해진 것만)
  first_date date not null,            -- 처음 공식 발표나 보도일
  changed date not null,               -- 단계나 내용이 마지막으로 바뀐 날
  src_name text,                       -- 마지막 근거 출처 이름(예 금융위원회 보도자료)
  src_url text,
  log jsonb not null default '[]',     -- [{d, stage, note, src}] 바뀐 기록, 오래된 것부터
  updated_at timestamptz not null default now()
);
comment on table public.gov_policy is '증시에 영향을 주는 정부정책(한국, 미국) 정책마다 한 줄: 단계, 방향, 내용, 영향, 다음 확인. 채널 정리 예약이 씀, 1번 탭 정부정책 칸이 읽음';
alter table public.gov_policy enable row level security;
-- 정책은 다른 표와 같은 owner only를 그대로 복사한다(공개 저장소에 이메일을 적지 않으려고)
do $$
declare q text;
begin
  select qual into q from pg_policies where schemaname='public' and tablename='research_reports' and policyname='owner only';
  execute format('create policy "owner only" on public.gov_policy for all to authenticated using (%s) with check (%s)', q, q);
end $$;
