"""코스피 차트 자료 수집 (3 수급과 차트 탭의 코스피 차트와 차트 판정용).

  일봉 800일, 주봉 260주: 네이버 증권 fchart(시, 고, 저, 종, 거래량)
    https://fchart.stock.naver.com/sise.nhn?symbol=KOSPI&timeframe=day&count=800&requestType=0
  코스닥 일봉 260일(kq): 같은 주소 symbol=KOSDAQ. 지수끼리 비교해 돈이 대형주와 중소형 테마 중 어디로 가는지 본다(12/21)
  투자자별 순매수(외국인, 기관, 개인, 억 원): 네이버 증권 모바일 API 날짜별 집계
    https://m.stock.naver.com/api/index/KOSPI/trend?bizdate=YYYYMMDD
    여러 날을 한 번에 주는 주소가 없어 날짜마다 부른다. 이미 받은 날은 건너뛰고, 최근 3거래일은 다시 받는다.
    외국인은 화면에서 ECOS 값(flow-core.js)을 먼저 쓰고, 기관은 이 값만 쓴다.
장중(15:50 전)에 돌리면 오늘 일봉과 투자자 값은 잠정이라 저장하지 않는다. 주봉의 이번 주 칸은 어제까지의 값이다.
결과: data/kospi_chart.json {updated, day: [[날짜, 시, 고, 저, 종, 거래량]], week: [...], kq: [...], inv: {날짜: [외국인, 기관, 개인]}}
.github/workflows/collect.yml에서 돈다. 파이썬 기본 기능만 쓴다.

실행: python3 scanner/scan_kospi_chart.py
"""
import json
import re
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
KST = timezone(timedelta(hours=9))
OUT = Path(__file__).resolve().parent.parent / "data" / "kospi_chart.json"
CLOSE = (15, 50)
REFRESH = 3      # 최근 몇 거래일은 다시 받는다(잠정 값이 바뀔 수 있어서)
MAX_NEW = 120    # 한 번에 새로 받는 날 수 상한(처음이나 오래 빠졌을 때)


def get(url, enc="utf-8"):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode(enc, "replace")


def bars(tf, n, sym="KOSPI"):
    t = get(f"https://fchart.stock.naver.com/sise.nhn?symbol={sym}&timeframe={tf}&count={n}&requestType=0", "euc-kr")
    rows = []
    for m in re.finditer(r'data="(\d{8})\|([\d.]+)\|([\d.]+)\|([\d.]+)\|([\d.]+)\|(\d+)"', t):
        d, o, h, l, c, v = m.groups()
        rows.append([f"{d[:4]}-{d[4:6]}-{d[6:]}", float(o), float(h), float(l), float(c), int(v)])
    if len(rows) < n // 2:
        raise SystemExit(f"{tf} 봉이 너무 적음: {len(rows)}")
    return rows


def num(s):
    s = (s or "").replace(",", "").replace("+", "").strip()
    try:
        return int(float(s))
    except ValueError:
        return None


def main():
    now = datetime.now(KST)
    today = now.strftime("%Y-%m-%d")
    live = (now.hour, now.minute) < CLOSE
    day, week = bars("day", 800), bars("week", 260)
    if live and day[-1][0] == today:
        day = day[:-1]  # 장중 잠정 봉은 버린다
    try:
        kq = bars("day", 260, "KOSDAQ")
        if live and kq[-1][0] == today:
            kq = kq[:-1]
    except BaseException as e:  # 코스닥을 못 받아도 코스피 자료는 저장한다
        print("코스닥 실패", e)
        kq = None

    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    inv = {d: v for d, v in (old.get("inv") or {}).items()}
    days = [r[0] for r in day]
    want = [d for d in days if d not in inv][-MAX_NEW:] + [d for d in days[-REFRESH:] if d in inv]
    got = fail = 0
    for d in want:
        try:
            j = json.loads(get("https://m.stock.naver.com/api/index/KOSPI/trend?bizdate=" + d.replace("-", "")))
            if j.get("bizdate") == d.replace("-", ""):
                f, i, p = num(j.get("foreignValue")), num(j.get("institutionalValue")), num(j.get("personalValue"))
                if f is not None:
                    inv[d] = [f, i, p]
                    got += 1
        except Exception as e:  # 하루 실패는 다음 수집 때 다시 받는다
            fail += 1
            print("fail", d, e)
        time.sleep(0.05)
    keep = set(days)
    inv = {d: inv[d] for d in sorted(inv) if d in keep}
    out = {
        "updated": now.strftime("%Y-%m-%d %H:%M"),
        "unit": "지수, 거래량 천 주, 순매수 억 원",
        "note": "네이버 증권 코스피 일봉, 주봉, 투자자별 순매수, 코스닥 일봉(kq). 장중 잠정 값은 넣지 않음",
        "day": day, "week": week, "kq": kq if kq is not None else old.get("kq"), "inv": inv,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"day {len(day)} {day[-1][0]} week {len(week)} inv {len(inv)} (새로 {got}, 실패 {fail})")
    if fail and not got:
        raise SystemExit("투자자 값을 하나도 못 받음")


if __name__ == "__main__":
    main()
