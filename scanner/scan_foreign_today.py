"""코스피 외국인 순매수 당일 값 수집 (외국인 유동성 칸용).

한국은행 ECOS는 외국인 순매수(802Y001)를 다음 영업일에야 올린다. 그 사이 하루를 채우려고
네이버 증권 모바일 API의 코스피 투자자 동향(그날 하루치)을 받아 data/foreign_today.json에 하루씩 쌓는다.
  https://m.stock.naver.com/api/index/KOSPI/integration → dealTrendInfo
  {bizdate, personalValue, foreignValue, institutionalValue}, 단위 억 원
옛 네이버 금융 '투자자별 매매동향' 페이지는 2026년에 닫혀서 이 API를 쓴다. 여러 날을 한 번에 주는 주소는 없어
평일마다 하루씩 쌓는다. 대시보드는 ECOS에 아직 없는 최근 날만 이 값으로 채운다(flow-core.js withToday).
장 마감 뒤(평일 18:37, 21:07, 다음 날 07:07, .github/workflows/krx-short.yml)에 돌린다. 장중에 돌리면 그날 값은 잠정이라 저장하지 않는다.
최근 60일만 남긴다. 파이썬 기본 기능만 쓴다.

실행: python3 scanner/scan_foreign_today.py
"""
import json
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

URL = "https://m.stock.naver.com/api/index/KOSPI/integration"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
KST = timezone(timedelta(hours=9))
OUT = Path(__file__).resolve().parent.parent / "data" / "foreign_today.json"
KEEP = 60
CLOSE = (15, 50)  # 이 시각 전이면 그날 값은 장중 잠정


def num(s):
    s = (s or "").replace(",", "").replace("+", "").strip()
    try:
        v = float(s)
    except ValueError:
        return None
    return int(v) if v.is_integer() else v


def main():
    with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": UA}), timeout=30) as r:
        info = json.load(r).get("dealTrendInfo") or {}
    biz = info.get("bizdate", "")
    if len(biz) != 8 or not biz.isdigit():
        raise SystemExit(f"투자자 동향 날짜가 없음: {info}")
    day = f"{biz[:4]}-{biz[4:6]}-{biz[6:]}"
    now = datetime.now(KST)
    if day == now.strftime("%Y-%m-%d") and (now.hour, now.minute) < CLOSE:
        print(f"{day}는 아직 장중이라 저장하지 않음")
        return
    vals = {k: num(info.get(k + "Value")) for k in ("foreign", "personal", "institutional")}
    if vals["foreign"] is None:
        raise SystemExit(f"외국인 값이 없음: {info}")

    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    rows = {d: [f, p, i] for d, f, p, i in zip(old.get("dates", []), old.get("foreign", []),
                                                 old.get("personal", []), old.get("institutional", []))}
    rows[day] = [vals["foreign"], vals["personal"], vals["institutional"]]
    dates = sorted(rows)[-KEEP:]
    out = {
        "updated": now.strftime("%Y-%m-%d %H:%M"),
        "unit": "억 원",
        "note": "네이버 증권 코스피 투자자 동향(당일 집계). ECOS에 아직 없는 날만 대시보드가 쓴다",
        "dates": dates,
        "foreign": [rows[d][0] for d in dates],
        "personal": [rows[d][1] for d in dates],
        "institutional": [rows[d][2] for d in dates],
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    f = lambda v: "없음" if v is None else f"{v:+,.0f}억"
    print(f"{day} 외국인 {f(vals['foreign'])}, 개인 {f(vals['personal'])}, 기관 {f(vals['institutional'])} 저장 (모두 {len(dates)}일)")


if __name__ == "__main__":
    main()
