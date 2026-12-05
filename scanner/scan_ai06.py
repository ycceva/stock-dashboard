"""AI 트래커 수집 (2 경기와 밸류 탭 맨 위 'AI 트래커' 칸).

06.ai(https://06.ai/trackers/)가 매일 올리는 CSV에서 화면에 쓸 요약 숫자만 뽑아 data/ai_tracker.json에 저장한다.
원본 CSV는 저장하지 않는다(사이트에 사용 조건 안내가 없어 요약 숫자와 출처 링크만 둔다).
  - AI 회사 매출(ARR): openai-anthropic-run-rate.csv (06.ai 추정). 2025년부터 주별 추정과 2027년 말까지 월별 예측
  - GPU 스팟 가격: nebius-spot-daily.csv (Nebius 스팟, 지역 전체 7일 평균, 달러/GPU 1시간). B300과 H100, 10/7부터 날마다
한 파일이 실패하면 그 칸만 지난 값을 둔다. 화면 계산은 ai-tracker.js가 한다.
.github/workflows/collect.yml(매일 자료 수집)에서 돈다.

실행: python3 scanner/scan_ai06.py
"""
import csv
import io
import json
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "ai_tracker.json"
BASE = "https://06.ai/data/"
KST = timezone(timedelta(hours=9))
UA = {"User-Agent": "Mozilla/5.0 (stock-dashboard data collector)"}


def rows(name):
    with urllib.request.urlopen(urllib.request.Request(BASE + name, headers=UA), timeout=60) as r:
        return list(csv.DictReader(io.StringIO(r.read().decode("utf-8"))))


# Nebius on-demand 값(달러/GPU 1시간). 06.ai GPU spot prices 쪽에 적힌 고정값, 범례의 'on-demand의 N%'에 쓴다
ON_DEMAND = {"B300": 9.50, "H100": 4.50}


def spot():
    """06.ai 트래커 목록의 'GPU spot prices' 차트 그대로: Nebius 스팟 7일 평균, 지역 전체, B300과 H100, 10/7부터 날마다"""
    rs = rows("nebius-spot-daily.csv")
    out = {}
    for g, od in ON_DEMAND.items():
        s = sorted([r["date"], round(float(r["avg_7d_to_day_end"]), 4)] for r in rs
                   if r["gpu"] == g and r["region"] == "all" and r["avg_7d_to_day_end"] and r["date"] >= "2026-10-07")
        if not s:
            raise ValueError(f"{g} 스팟 가격 없음")
        out[g] = {"avg7": s, "on_demand": od}
    return out


def revenue():
    """06.ai 트래커 목록의 'Anthropic & OpenAI ARR Forecast 2026–2027' 차트 그대로: 2025년부터 추정(주별) + 2027년 말까지 예측(월별)"""
    rs = rows("openai-anthropic-run-rate.csv")
    out = {}
    for lab in ("Anthropic", "OpenAI"):
        pick = lambda t: sorted([r["date"], float(r["run_rate_usd_b"])] for r in rs
                                if r["lab"] == lab and r["type"] == t and r["run_rate_usd_b"] and r["date"] >= "2025-01-01")
        est, fc = pick("estimate"), pick("forecast")
        if not est or not fc:
            raise ValueError(f"{lab} 추정 또는 예측 없음")
        out[lab.lower()] = {"est": est, "fc": fc}
    return out


def main():
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    old = {k: v for k, v in old.items() if k in ("source", "updated", "revenue", "spot")}
    out = {"source": "06.ai trackers (https://06.ai/trackers/). 매출과 예측은 06.ai 추정, GPU 스팟은 Nebius",
           "updated": datetime.now(KST).strftime("%Y-%m-%dT%H:%M:%S+09:00")}
    ok = 0
    for key, fn in (("revenue", revenue), ("spot", spot)):
        try:
            out[key] = fn()
            ok += 1
        except Exception as e:  # 한 칸 실패: 지난 값을 둔다
            print(f"{key} 실패: {e}", file=sys.stderr)
            if key in old:
                out[key] = old[key]
    if not ok:
        sys.exit("06.ai 자료를 하나도 받지 못했습니다")
    if {k: v for k, v in old.items() if k != "updated"} == {k: v for k, v in out.items() if k != "updated"}:
        print("AI 트래커 바뀐 것 없음")
        return
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"AI 트래커 저장: 받은 칸 {ok}/2")
    if ok < 2:
        sys.exit(1)


if __name__ == "__main__":
    main()
