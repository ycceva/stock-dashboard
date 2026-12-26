-- 옛 점검(health-check, 12/11)을 없앤다. 자료가 멈췄는지는 check-core.js가 자료의 날짜로 직접 본다(12/26). 서버 함수 health-check도 지운다.
select cron.unschedule('health-morning');
select cron.unschedule('health-evening');
drop function if exists public.call_health_check(text);
drop function if exists public.health_cron_failures();
drop function if exists public.health_dart_events();
drop table if exists public.health_runs;
