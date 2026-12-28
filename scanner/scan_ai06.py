"""AI 트래커 수집 (2 경기와 밸류 탭 맨 위 'AI 트래커' 칸).

06.ai(https://06.ai/trackers/)가 매일 올리는 CSV에서 화면에 쓸 요약 숫자만 뽑아 data/ai_tracker.json에 저장한다.
원본 CSV는 저장하지 않는다(사이트에 사용 조건 안내가 없어 요약 숫자와 출처 링크만 둔다).
  - AI 회사 매출(ARR): 회사가 발표했거나 보도된 값(openai-anthropic-reported.csv)이 기준이고, 06.ai 추정(openai-anthropic-run-rate.csv: 2025년부터 주별,
    2027년 말까지 월별 예측)과 지금 추정의 80% 범위(openai-anthropic-forecast-log.csv)는 곁에 둔다(12/28 사용자: 추정을 확정된 값처럼 보이지 않게)
  - GPU 임대 지수: gpu-index-daily.csv (여러 업체가 내건 on-demand 가격을 06.ai가 모은 지수, 달러/GPU 1시간). B300과 H100, 10/26부터 날마다.
    전에 쓰던 Nebius 스팟은 한 회사 값이라 시장 시세로 볼 수 없어 뺐다(12/28 사용자). Ornn과 Silicon Data 지수는 이용 조건이 자동 수집이나 저장을 막아 받지 않는다. Silicon Data는 링크도 허락이 필요해 화면에는 Ornn 링크만 둔다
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


def rent():
    """06.ai 'GPU Compute Price Index'의 on-demand 지수 그대로: 전 세계 전체 업체, 업체마다 한 표, 위아래 20%를 뺀 평균. 확정된 날만"""
    rs = rows("gpu-index-daily.csv")
    out = {}
    for g in ("B300", "H100"):
        s = sorted([r["day"], round(float(r["usd_per_gpu_hour"]), 4), int(r["providers"])] for r in rs
                   if r["index"] == f"{g}.OD.GLB.ALL" and r["status"] == "final" and r["usd_per_gpu_hour"])
        if not s:
            raise ValueError(f"{g} 임대 지수 없음")
        out[g] = {"day": [x[:2] for x in s], "providers": s[-1][2]}
    return out


def revenue():
    """발표되거나 보도된 값 rep [기준일, 값, co(회사 발표) 또는 in(보도), 출처 이름, 주소], 06.ai 추정 est(주별)와 예측 fc(월별), 지금 추정의 범위"""
    rs, rp, log = rows("openai-anthropic-run-rate.csv"), rows("openai-anthropic-reported.csv"), rows("openai-anthropic-forecast-log.csv")
    out = {}
    for lab in ("Anthropic", "OpenAI"):
        pick = lambda t: sorted([r["date"], float(r["run_rate_usd_b"])] for r in rs
                                if r["lab"] == lab and r["type"] == t and r["run_rate_usd_b"] and r["date"] >= "2025-01-01")
        est, fc = pick("estimate"), pick("forecast")
        if not est or not fc:
            raise ValueError(f"{lab} 추정 또는 예측 없음")
        # 다른 회사가 추정한 값(tp), 목표(ob), 계산으로 얻은 값(dv)은 발표로 치지 않는다
        rep = sorted([r["refers_to"], float(r["value_usd_b"]), "co" if r["quality"] == "co" else "in", r["source"], r["url"]] for r in rp
                     if r["lab"] == lab and r["kind"] == "rr" and r["used"] == "True" and r["quality"] in ("co", "in", "lb") and r["refers_to"] >= "2025-01-01")
        if not rep:
            raise ValueError(f"{lab} 발표값 없음")
        now = [r for r in log if r["lab"] == lab.lower() and r["target"] == "now"]
        out[lab.lower()] = {"rep": rep, "est": est, "fc": fc, "range": [float(now[-1]["low"]), float(now[-1]["high"])] if now else None}
    return out


def main():
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    old = {k: v for k, v in old.items() if k in ("source", "updated", "revenue", "rent")}
    out = {"source": "06.ai trackers (https://06.ai/trackers/). 매출은 회사 발표와 보도, 추정과 예측은 06.ai, GPU 임대 지수는 여러 업체의 게시 가격",
           "updated": datetime.now(KST).strftime("%Y-%m-%dT%H:%M:%S+09:00")}
    ok = 0
    for key, fn in (("revenue", revenue), ("rent", rent)):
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
