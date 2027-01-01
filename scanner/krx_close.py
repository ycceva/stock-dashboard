"""국내 종목의 정규장 종가(KRX 전종목 시세, 로그인 없음).

네이버 증권의 일봉과 주봉 '종가'는 저녁 8시까지의 시간외 거래가 끝난 값이다. 2026-12-30에 대 보니 정규장 종가와
가운데 값 0.8%, 2% 넘게 다른 날이 15%였다(삼성전자 12/29 네이버 180,400원, KRX 181,100원).
그래서 종가만 KRX 값으로 바꾼다. 시가, 고가, 저가, 거래량은 네이버 값을 그대로 둔다.
KRX는 하루치 전 종목을 한 번에 준다(MDCSTAT01501). 느리거나 막히는 날이 있어, 못 받은 날은 네이버 값으로 두고
다음 실행이 채운다. 어느 날까지 정규장 값인지는 weekly.json과 fish_day.json(kr)의 krx에 날짜로 남긴다.

KRX 값은 액면분할과 무상증자를 거슬러 고치지 않은 값이고 네이버는 고친 값이다. 오늘 값은 둘이 같으므로 새 날만 KRX로 받고,
지난 날은 파일에 쌓인 값을 쓰되 네이버와 견줘 한꺼번에 달라졌으면(분할) 그 배수만큼 고친다(carry).

처음 한 번: python3 scanner/krx_close.py backfill
  지난 값을 KRX에서 날마다 물으면 막히므로, 정규장 종가이고 분할도 고쳐진 야후 일봉으로 weekly.json과 fish_day.json을 채운다.
"""
import json
import statistics
import time

from scan_short import JSON_URL, REFERER, req

BLD = "dbms/MDC/STAT/standard/MDCSTAT01501"
MIN_ROWS = 2000   # 장이 선 날은 2,800종목 안팎이다. 적으면 일부만 온 것이라 쓰지 않는다
SPLIT = 0.03      # 지난 값들이 네이버와 한쪽으로 이만큼 넘게 다르면 분할이나 증자로 본다(시간외 차이는 날마다 위아래로 섞여 가운데 값이 0에 가깝다)


def closes(ymd):
    """{종목코드: 정규장 종가}. 휴장일이거나 못 받으면 {}"""
    data = {"bld": BLD, "locale": "ko_KR", "mktId": "ALL", "trdDd": ymd, "share": "1", "money": "1", "csvxls_isNo": "false"}
    try:
        rows = json.loads(req(JSON_URL, data, referer=REFERER, ajax=True, retries=2, timeout=60)).get("OutBlock_1") or []
    except Exception as e:
        print(f"  KRX 종가 {ymd} 못 받음: {type(e).__name__}", flush=True)
        return {}
    out = {}
    for r in rows:
        v = str(r.get("TDD_CLSPRC", "")).replace(",", "")
        if v.isdigit() and int(v) > 0:
            out[r["ISU_SRT_CD"]] = int(v)
    if len(out) < MIN_ROWS:
        print(f"  KRX 종가 {ymd} 없음({len(out)}종목)", flush=True)
        return {}
    return out


def fetch(days):
    """날짜 여럿. {날짜: {종목: 종가}}, 받은 날만"""
    got = {}
    for d in days:
        c = closes(d)
        if c:
            got[d] = c
        time.sleep(0.7)
    return got


def carry(naver, old):
    """쌓아 둔 정규장 값(old {날짜: 값})을 지금 네이버 값(naver {날짜: 값})에 맞춘다. 분할이 있었으면 배수를 곱한다.
    겹치는 날이 셋이 안 되는데 값이 크게 다르면 분할인지 알 수 없으므로 옛 값을 버린다"""
    r = [naver[d] / v for d, v in old.items() if naver.get(d) and v]
    if len(r) < 3:
        return {} if any(abs(x - 1) >= SPLIT for x in r) else dict(old)
    f = statistics.median(r)
    if abs(f - 1) < SPLIT:
        return dict(old)
    return {d: round(v * f) for d, v in old.items() if v}


def regular(naver, old, new, last):
    """한 종목의 정규장 값만 {날짜: 종가}. 새로 받은 KRX 값 → 쌓아 둔 값 차례로 고른다. 둘 다 없는 날은 넣지 않는다.
    KRX 값은 분할을 고치지 않은 값이라, 시장의 마지막 날(last)이 아니면 네이버와 3% 안에서 같을 때만 쓴다(그 뒤에 분할이 있었으면 자가 다르다)"""
    good = {d: v for d, v in new.items() if naver.get(d) and v and (d == last or abs(naver[d] / v - 1) <= SPLIT + 1e-9)}
    return {**{d: v for d, v in carry(naver, old).items() if d in naver and v}, **good}


def merge(naver, old, new):
    """한 종목의 주봉(scan_golden_cross.py). {날짜: 종가}: 새로 받은 KRX 값 → 쌓아 둔 정규장 값 → 네이버 값 차례로 고른다"""
    kept = carry(naver, old)
    return {d: new.get(d) or kept.get(d) or v for d, v in naver.items()}


def backfill():
    import urllib.request
    from concurrent.futures import ThreadPoolExecutor
    from datetime import datetime, timedelta, timezone
    from pathlib import Path
    data = Path(__file__).resolve().parent.parent / "data"
    W, D = (json.loads((data / f).read_text()) for f in ("weekly.json", "fish_day.json"))
    now = datetime.now(timezone(timedelta(hours=9)))
    done = lambda d: d < now.strftime("%Y%m%d") or (now.hour, now.minute) >= (15, 50)
    mk = {s["c"]: s["m"] for s in W["stocks"]}

    def one(c):
        for tail in ((".KS", ".KQ") if mk.get(c) == "P" else (".KQ", ".KS")):
            try:
                r = urllib.request.Request(f"https://query1.finance.yahoo.com/v8/finance/chart/{c}{tail}?range=2y&interval=1d", headers={"User-Agent": "Mozilla/5.0"})
                x = json.load(urllib.request.urlopen(r, timeout=10))["chart"]["result"][0]
                return c, {time.strftime("%Y%m%d", time.gmtime(t + 32400)): v for t, v in zip(x["timestamp"], x["indicators"]["quote"][0]["close"]) if v}
            except Exception:
                continue
        return c, {}
    with ThreadPoolExecutor(8) as ex:
        Y = dict(ex.map(one, sorted({*mk, *D["kr"]["c"]})))
    odd, left = 0, {}

    def put(c, dates, v):
        """네이버 값과 25% 넘게 다르면(분할을 고친 때가 다름) 그 값은 두고 센다. 못 바꾼 날은 left에 적는다"""
        nonlocal odd
        out, left[c] = list(v), []
        for i, d in enumerate(dates):
            y = Y[c].get(d)
            if v[i] and y and done(d):
                if abs(y / v[i] - 1) > 0.25:
                    odd += 1
                    left[c].append(d)
                else:
                    out[i] = round(y)
            elif v[i] and done(d):
                left[c].append(d)
        return out
    for s in W["stocks"]:
        s["p"] = put(s["c"], W["dates"], s["p"])
    D["kr"]["c"] = {c: put(c, D["kr"]["d"], v) for c, v in D["kr"]["c"].items()}
    D["kr"]["odd"] = {c: left[c] for c in D["kr"]["c"] if left[c]}
    W["krx"], D["kr"]["krx"] = [d for d in W["dates"] if done(d)], [d for d in D["kr"]["d"] if done(d)]
    for f, x in (("weekly.json", W), ("fish_day.json", D)):
        (data / f).write_text(json.dumps(x, ensure_ascii=False, separators=(",", ":")))
    print(f"야후로 채움: {sum(1 for v in Y.values() if v)}/{len(Y)}종목, 너무 달라 둔 값 {odd}개")


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["backfill"]:
        backfill()
