"""코스피200 선물 투자자별 순매수 당일 값 수집 (3번 탭 수급의 '외국인 선물' 줄용, 12/22 사용자 요청).

외국인 현물(코스피) 순매수에는 선물이 빠져 있어, 현물을 팔면서 선물을 사는지(헤지인지 이탈인지) 알 수 없다.
KRX 정보데이터시스템 첫 화면 '투자자별 매매동향' 칸이 로그인 없이 그날 하루치를 준다.
  getJsonData.cmd bld=dbms/MDC/MAIN/MDCMAIN00103, prodId=KR___FUK2I(밑줄 셋. pykrx의 KRDRVFUK2I로는 0만 옴)
  output: {TRD_DD, DD_TP: T_DD, INVST_TP: '외국인(십억원)', ACC_BID_TRDVAL, ACC_ASK_TRDVAL, NETBID_TRDVAL}
지난 날짜는 받지 않아(trdDd 무시, 12/22 확인) 평일마다 하루씩 data/futures.json에 쌓는다. 같은 날은 덮어쓴다.
통계 화면(15007, bld MDCSTAT13101)은 로그인하면 줄은 오지만 상품 인자를 못 맞춰 값이 0이라 쓰지 않는다.
.github/workflows/collect.yml에서 돈다. 선물 정규장은 15:45에 끝나므로 그 전에 돌면 그날 값은 잠정이라 저장하지 않는다.
자정부터 장 시작 전까지는 빈 응답이 온다. 그때는 저장하지 않고 성공으로 끝낸다(15:45, 18:50 수집이 받음).
단위는 현물(foreign_today.json)과 맞춰 억 원으로 바꿔 저장한다. 파이썬 기본 기능만 쓴다.

실행: python3 scanner/scan_futures.py
"""
import json
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

URL = "https://data.krx.co.kr/comm/bldAttendant/getJsonData.cmd"
REFERER = "https://data.krx.co.kr/contents/MDC/MAIN/main/index.cmd"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
KST = timezone(timedelta(hours=9))
OUT = Path(__file__).resolve().parent.parent / "data" / "futures.json"
KEEP = 500
CLOSE = (15, 50)  # 이 시각 전이면 그날 값은 장중 잠정
NAMES = {"foreign": "외국인", "institutional": "기관", "personal": "개인"}


def num(s):
    s = str(s or "").replace(",", "").strip()
    try:
        return float(s)
    except ValueError:
        return None


def fetch():
    body = urllib.parse.urlencode({"bld": "dbms/MDC/MAIN/MDCMAIN00103", "prodId": "KR___FUK2I"}).encode()
    req = urllib.request.Request(URL, data=body, headers={
        "User-Agent": UA, "Referer": REFERER, "X-Requested-With": "XMLHttpRequest"})
    with urllib.request.urlopen(req, timeout=30) as r:
        text = r.read().decode("utf-8", "replace")
    try:
        return json.loads(text).get("output") or []
    except ValueError:
        raise SystemExit(f"KRX 응답이 JSON이 아님(점검 중일 수 있음): {text[:120]!r}")


def main():
    rows = [r for r in fetch() if r.get("DD_TP", "T_DD") == "T_DD"]
    if not rows:
        # 자정이 지나면 장 시작 전까지 비어 있다(12/23 00:32 수집에서 확인). 저녁 수집이 그날 값을 받으므로 실패로 치지 않는다
        print("KRX 선물 투자자 동향이 아직 비어 있음(장 시작 전). 저장하지 않음")
        return
    biz = rows[0].get("TRD_DD", "")
    if len(biz) != 8 or not biz.isdigit():
        raise SystemExit(f"날짜가 없음: {rows[0]}")
    vals = {}
    for key, name in NAMES.items():
        r = next((r for r in rows if str(r.get("INVST_TP", "")).startswith(name)), None)
        if r is None:
            raise SystemExit(f"'{name}' 줄이 없음. 받은 줄: {[r.get('INVST_TP') for r in rows]}")
        if "십억" not in r["INVST_TP"]:
            raise SystemExit(f"단위가 바뀜: {r['INVST_TP']}")
        v = num(r.get("NETBID_TRDVAL"))
        vals[key] = None if v is None else int(round(v * 10))  # 십억 원 → 억 원
    if vals["foreign"] is None:
        raise SystemExit(f"외국인 값이 없음: {rows}")

    day = f"{biz[:4]}-{biz[4:6]}-{biz[6:]}"
    now = datetime.now(KST)
    if day == now.strftime("%Y-%m-%d") and (now.hour, now.minute) < CLOSE:
        print(f"{day}는 아직 장중이라 저장하지 않음")
        return

    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    keep = {d: [f, p, i] for d, f, p, i in zip(old.get("dates", []), old.get("foreign", []),
                                                 old.get("personal", []), old.get("institutional", []))}
    keep[day] = [vals["foreign"], vals["personal"], vals["institutional"]]
    dates = sorted(keep)[-KEEP:]
    out = {
        "updated": now.strftime("%Y-%m-%d %H:%M"),
        "unit": "억 원",
        "note": "KRX 코스피200 선물 투자자별 순매수(정규장, 당일 집계). 12/22부터 하루씩 쌓음",
        "dates": dates,
        "foreign": [keep[d][0] for d in dates],
        "personal": [keep[d][1] for d in dates],
        "institutional": [keep[d][2] for d in dates],
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    f = lambda v: "없음" if v is None else f"{v:+,}억"
    print(f"{day} 선물 외국인 {f(vals['foreign'])}, 개인 {f(vals['personal'])}, 기관 {f(vals['institutional'])} 저장 (모두 {len(dates)}일)")


if __name__ == "__main__":
    main()
