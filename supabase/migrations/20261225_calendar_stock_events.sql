-- 종목 일정(보호예수 해제, 전환, 대주주 매도, 증자, 관심종목 실적)을 calendar_events에 같이 둔다. stk가 있으면 종목 일정이다.
-- 6번 탭과 매크로 일정은 stk is null만, 투자의견 띠와 4번 탭은 stk is not null만 읽는다.
-- stk: mk 'KR'|'US', c 종목코드, n 보일 이름(선택), k '매물'|'실적', so 그래서 한 줄, pct 비중(%)과 of 분모, sz 비중 대신 쓸 크기, ok 확인 여부, src 출처, url, more[] 상세, dtxt 날짜 미정일 때 말
alter table public.calendar_events add column if not exists stk jsonb;
alter table public.calendar_events drop constraint if exists calendar_events_stk_check;
alter table public.calendar_events add constraint calendar_events_stk_check check (stk is null or (jsonb_typeof(stk) = 'object' and stk ? 'mk' and stk ? 'c' and stk ? 'k'));
comment on column public.calendar_events.stk is '종목 일정이면 {mk,c,k,so,pct,of,sz,ok,src,url,more,dtxt}, 매크로와 시장 일정이면 null. 6번 탭은 null만, 투자의견 띠와 4번 탭은 null 아닌 것만 읽는다';
