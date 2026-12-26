-- 5번 탭에 보이는 짧은 요약(12/26 사용자: 긴 요약은 안 읽게 된다. 핵심 결론과 근거만). 형식: 첫 줄 결론, '- ' 근거 줄, '볼 것:' 줄.
-- 자세한 summary는 그대로 두고 투자의견이 읽는다.
alter table public.yt_videos add column if not exists brief text;
