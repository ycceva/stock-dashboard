-- 트리거 기능 삭제 (2026-12-24 사용자: 기능 자체가 필요 없음)
-- 순서: 백업 파일을 받아 둔다 → 새 화면을 올린다(옛 화면과 옛 백업 버튼은 이 표들을 읽는다) → Supabase SQL Editor에서 실행한다.
-- 되돌릴 수 없다. 함수 trigger-scan은 Supabase 화면(Edge Functions)에서 따로 지운다.
select cron.unschedule('trigger-scan');
drop function if exists public.call_trigger_scan();
drop function if exists public.dart_get(text);
drop table if exists public.triggers;
drop table if exists public.trigger_candidates;
