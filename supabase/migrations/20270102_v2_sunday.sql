-- 일요일도 평일처럼(1/2 사용자). 아침 수집(한국 08:00)과 새 시스템의 쌓기 둘을 날마다 돌린다. 낮과 저녁 수집은 그대로 월~금
select cron.schedule('collect-morning', '0 23 * * *', 'select public.call_run_all()');
select cron.schedule('v2-collect', '16,36 23 * * *', 'select public.call_v2_collect()');
select cron.schedule('v2-sets', '18,42 23 * * *', 'select public.call_v2_sets()');
