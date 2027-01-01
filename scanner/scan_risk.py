"""코스피 급락 위험(2026-12-30 시험을 통과한 신호 넷). 투자의견이 확률을 정할 때 출발점으로 쓴다.

켜진 수마다 "그 뒤 40거래일 안에 코스피가 10% 넘게 빠진 비율"을 2007년 6월부터 세어 둔 표에서 찾는다.
  1 외국인: 최근 20거래일 코스피 순매도가 시총의 0.3% 넘음 (시험은 달마다 끝의 한 달 합으로 했다)
  2 미국 반도체지수(SOX)가 200일선 아래
  3 S&P500이 200일선 아래
  4 미국 신용: HYG ÷ IEF가 20거래일에 3% 넘게 떨어짐
고점을 맞히는 도구가 아니다. 켜진 때에도 60거래일 뒤 코스피는 평균 플러스였다(넷 다 켜진 때만 −0.5%). 파는 신호로 쓰지 않는다.
표를 바꾸려면 다시 시험한다. 시험 방법과 결과는 저장소 밖 기획안에 있다.

재료: 야후 일봉, data/kospi_chart.json(투자자별 순매수, 억 원), data/weekly.json(시총, 억 원). 앞 단계들이 받은 뒤에 돈다.
실행: python3 scanner/scan_risk.py
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

DATA = Path(__file__).resolve().parent.parent / "data"
KST = timezone(timedelta(hours=9))
BASE = 16                                 # 평소 비율 %
TABLE = {0: 10, 1: 20, 2: 27, 3: 26, 4: 44}   # 켜진 수: 비율 %
TIMES = {0: 14, 1: 28, 2: 19, 3: 16, 4: 9}    # 서로 다른 때의 수
FOREIGN, CREDIT = -0.3, -3.0


def closes(sym, blank=False):
    """{날짜: 종가}. blank면 장은 섰는데 값이 빈 날도 None으로 남긴다(날을 빼면 거래일을 잘못 센다)"""
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range=2y&interval=1d"
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=20) as r:
                x = json.load(r)["chart"]["result"][0]
            a = (x["indicators"].get("adjclose") or [{}])[0].get("adjclose") or x["indicators"]["quote"][0]["close"]
            return {time.strftime("%Y-%m-%d", time.gmtime(t)): v for t, v in zip(x["timestamp"], a) if v or blank}
        except Exception:
            if i == 2:
                raise
            time.sleep(2)


def below200(s):
    v = list(s.values())
    m = sum(v[-200:]) / 200
    return (v[-1] / m - 1) * 100


def build(sox, spx, hyg, ief, inv, cap):
    """inv {날짜: [외국인, 기관, 개인] 억 원}, cap 코스피 시총(억 원)"""
    if min(len(sox), len(spx)) < 200 or len(inv) < 20 or cap <= 0:
        raise ValueError("재료가 모자람")
    days = sorted(inv)[-20:]
    f = sum(inv[d][0] for d in days)
    r = [hyg[d] / ief[d] for d in sorted(set(hyg) & set(ief))]
    cr = (r[-1] / r[-21] - 1) * 100
    credit = round(cr, 1)
    raw = f / cap * 100
    a, b = below200(sox), below200(spx)
    items = [
        {"k": "foreign", "name": "외국인 20거래일 순매도", "on": raw <= FOREIGN, "now": f"{f / 1e4:+.1f}조 원, 시총의 {raw:+.3f}%", "line": "−0.3%", "asof": days[-1]},
        {"k": "sox", "name": "미국 반도체지수와 200일선", "on": a < 0, "now": f"200일선보다 {a:+.1f}%", "line": "0%", "asof": max(sox)},
        {"k": "spx", "name": "S&P500과 200일선", "on": b < 0, "now": f"200일선보다 {b:+.1f}%", "line": "0%", "asof": max(spx)},
        {"k": "credit", "name": "미국 신용(HYG÷IEF 20거래일)", "on": cr <= CREDIT, "now": f"{credit:+.1f}%", "line": "−3%", "asof": max(set(hyg) & set(ief))},
    ]
    n = sum(i["on"] for i in items)
    return {"asof": days[-1], "on": n, "p": TABLE[n], "times": TIMES[n], "base": BASE, "items": items,
            "note": "p = 켜진 수가 지금과 같았던 때, 그 뒤 40거래일 안에 코스피가 10% 넘게 빠진 비율 %(2007-06부터). base = 평소. "
                    "켜졌다고 파는 신호가 아니다. 고점 날에는 대개 꺼져 있었다."}


def closed(s, now=None):
    """장이 끝난 날만. 뉴욕 시각으로 오늘이고 16시 15분 전이면 아직 종가가 아니다"""
    t = now or datetime.now(ZoneInfo("America/New_York"))
    d = t.strftime("%Y-%m-%d")
    return {k: v for k, v in s.items() if k < d or (k == d and (t.hour, t.minute) >= (16, 15))}


def save_spx(spx):
    """예측 채점(predict-core.js)이 읽는 S&P500 종가"""
    rows = [[d, round(v, 2) if v else None] for d, v in sorted(closed(spx).items())][-520:]
    (DATA / "spx.json").write_text(json.dumps({"updated": datetime.now(KST).strftime("%Y-%m-%d %H:%M"), "day": rows}, separators=(",", ":")))


def main():
    kc = json.loads((DATA / "kospi_chart.json").read_text())
    wk = json.loads((DATA / "weekly.json").read_text())
    cap = sum(s["cap"] for s in wk["stocks"] if s["m"] == "P")
    sox, spx, hyg, ief = (closes(s, s == "^GSPC") for s in ("^SOX", "^GSPC", "HYG", "IEF"))
    save_spx(spx)
    spx = {d: v for d, v in spx.items() if v}
    out = build(sox, spx, hyg, ief, {d: v for d, v in kc["inv"].items() if v and v[0] is not None}, cap)
    out = {"updated": datetime.now(KST).strftime("%Y-%m-%d %H:%M"), **out}
    (DATA / "risk.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"급락 위험 {out['p']}% (평소 {BASE}%), 켜짐 {out['on']}개: " + ", ".join(f"{i['name']} {i['now']}" for i in out["items"]))


if __name__ == "__main__":
    try:
        main()
    except (KeyError, ValueError, OSError) as e:
        sys.exit(f"급락 위험을 못 셈: {type(e).__name__} {e}")
