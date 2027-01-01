"""코스피 공매도와 대차잔고 수집 (외국인 유동성 칸의 공매도·대차 연료·방아쇠용).

KRX 정보데이터시스템(로그인 없음)에서 아래를 모아 data/short.json에 저장한다.
  - 투자자별 공매도 거래(코스피, 거래대금) [32003] srt/MDCSTAT30301: 외국인, 전체 공매도 금액(억 원), 2017년부터
  - 공매도 순보유잔고(코스피 전 종목) [33001] srt/MDCSTAT30501: 종목별 잔고 금액을 더한 시장 전체 잔고(억 원)
    잔고는 보고 의무 때문에 이틀쯤 늦게 나온다. 그래서 매번 최근 며칠은 다시 받는다.
그리고 공공데이터포털 금융위원회_주식대차거래정보(예탁결제원 자료)의 '주식 대차거래추이'(getStckLnbProgress)로
  - 대차잔고(상장주식 전체, 억 원과 주식 수), 그날 대차 체결·상환 주식 수. 저장소 비밀값 DATA_GO_KR_KEY.
    기준일 다음 영업일 오후 1시 이후에 나온다. KRX가 점검 중이어도 대차는 따로 받아 저장한다.
시장 전체 합계만 저장한다(종목별 자료는 저장하지 않는다).
2023-11-06 ~ 2025-03-30은 공매도 전면 금지 기간이라 공매도 거래가 0에 가깝다.

공개 저장소라 실행 기록이 공개되므로 키와 쿠키는 출력하지 않는다. 파이썬 기본 기능만 쓴다.
.github/workflows/collect.yml(매일 자료 수집)이 실행. KRX나 대차를 못 받으면 받은 것까지 저장하고 실패(종료 코드 1)로 끝낸다.

실행: DATA_GO_KR_KEY=... python3 scanner/scan_short.py
"""
import http.cookiejar
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

BASE = "https://data.krx.co.kr"
JSON_URL = BASE + "/comm/bldAttendant/getJsonData.cmd"
REFERER = BASE + "/contents/MDC/MDI/outerLoader/index.cmd"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
KST = timezone(timedelta(hours=9))
OUT = Path(__file__).resolve().parent.parent / "data" / "short.json"

TRADE_START = date(2017, 1, 1)  # 투자자별 공매도 거래는 2017년 5월부터 나온다
BAL_START = "2025-06-01"        # 잔고는 하루에 한 번씩 받아야 한다. 연료 차트(최근 1년)에 필요한 만큼만
MAX_PER_RUN = 150               # 한 번 실행에 받을 잔고 날짜 수. 한꺼번에 많이 받으면 KRX가 막는다(2026-12-02 900번쯤에서 막힘)
REFRESH_DAYS = 6                # 잔고가 늦게 나오므로 최근 며칠은 매번 다시 받는다
LEND_URL = "https://apis.data.go.kr/1160100/service/GetCMStckLnbInfoService/getStckLnbProgress"
LEND_START = "20250101"         # 대차잔고는 한 번에 기간으로 받는다(1년 추이 + 여유)

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def req(url, data=None, referer=None, ajax=False, retries=3, timeout=60):   # KRX가 작은 요청에도 10초를 넘길 때가 있다(12/30). 30초로는 모자랐다
    headers = {"User-Agent": UA}
    if referer:
        headers["Referer"] = referer
    if ajax:
        headers["X-Requested-With"] = "XMLHttpRequest"
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    for i in range(retries):
        try:
            with opener.open(urllib.request.Request(url, data=body, headers=headers), timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            if i == retries - 1:
                raise
            time.sleep(2 * (i + 1))


def open_site():
    """첫 화면을 한 번 열어 쿠키를 받는다. 통계 화면은 로그인이 필요 없다(2026-12-26 확인).
    KRX가 2026-12-25에 데이터 상품 구매 이력이 없는 회원 정보를 지우면서 로그인을 구매 고객용으로 바꿨다."""
    try:
        req(REFERER, retries=1, timeout=15)
    except urllib.error.HTTPError as e:
        # 점검·장애 때는 /comm/error/503.html로 보낸다(2026-12-02 밤에 확인)
        if e.code in (302, 307, 503):
            sys.exit(f"KRX 정보데이터시스템이 점검 중이거나 응답하지 않습니다 (HTTP {e.code}). 다음 실행 때 다시 받습니다.")
        print(f"KRX 첫 화면을 못 열어 건너뜀(HTTP {e.code})")
    except OSError as e:   # 첫 화면만 늦는 날이 있다. 자료 주소는 쿠키 없이도 답하므로 그대로 간다(2026-12-30 확인)
        print(f"KRX 첫 화면이 늦어 건너뜀({type(e).__name__})")


def krx(bld, **params):
    data = dict(params, bld=bld, locale="ko_KR", share="1", money="1", csvxls_isNo="false")
    return json.loads(req(JSON_URL, data, referer=REFERER, ajax=True)).get("OutBlock_1", [])


def num(s):
    s = str(s).replace(",", "").strip()
    try:
        return float(s)
    except ValueError:
        return 0.0


def fetch_trades(start, end):
    """투자자별 공매도 거래대금(코스피). 한 번에 2년까지만 받을 수 있어 나눠 받는다.
    STR_CONST_VAL1 기관, 2 개인, 3 외국인, 4 기타, 5 합계(원)"""
    out = {}
    s = start
    while s <= end:
        e = min(end, s + timedelta(days=700))
        for r in krx("dbms/MDC/STAT/srt/MDCSTAT30301", strtDd=s.strftime("%Y%m%d"), endDd=e.strftime("%Y%m%d"),
                     inqCondTpCd="2", mktTpCd="1"):
            d = r["TRD_DD"].replace("/", "-")
            out[d] = (round(num(r["STR_CONST_VAL3"]) / 1e8, 1), round(num(r["STR_CONST_VAL5"]) / 1e8, 1))
        s = e + timedelta(days=1)
        time.sleep(1)
    return out


def fetch_balance(d):
    """그날 코스피 전 종목 공매도 순보유잔고 금액 합계(억 원). 아직 안 나왔으면 None"""
    rows = krx("dbms/MDC/STAT/srt/MDCSTAT30501", trdDd=d.replace("-", ""), mktTpCd="1", searchType="1")
    total = sum(num(r.get("BAL_AMT", 0)) for r in rows)
    return round(total / 1e8, 1) if rows and total > 0 else None


def fetch_lending(start, end):
    """대차거래추이: 날짜별 시장 전체 대차잔고(원)와 체결·상환·잔고 주식 수. endBasDt는 그날 미포함."""
    key = os.getenv("DATA_GO_KR_KEY", "").strip()
    if not key:
        print("DATA_GO_KR_KEY 비밀값이 없어 대차잔고는 건너뜀")
        return None
    rows, page = [], 1
    while True:
        q = urllib.parse.urlencode({"serviceKey": key, "resultType": "json", "numOfRows": 1000, "pageNo": page,
                                    "beginBasDt": start, "endBasDt": end})
        with urllib.request.urlopen(urllib.request.Request(f"{LEND_URL}?{q}", headers={"User-Agent": UA}), timeout=30) as r:
            text = r.read().decode("utf-8", "replace")
        try:
            body = json.loads(text)["response"]["body"]
        except (ValueError, KeyError):
            # 키가 아직 활성화 전이거나 틀리면 XML 오류가 온다(키 자체는 출력하지 않는다)
            print("대차 API 응답이 이상함:", text[:300].replace(key, "***"))
            return None
        items = body.get("items", {}).get("item", []) or []
        if isinstance(items, dict):
            items = [items]
        rows += items
        if page * 1000 >= int(body.get("totalCount", 0)):
            break
        page += 1
    out = {}
    for it in rows:
        d = f"{it['basDt'][:4]}-{it['basDt'][4:6]}-{it['basDt'][6:8]}"
        out[d] = (round(num(it.get("balnStckAmt", 0)) / 1e8, 1), num(it.get("balnStckCnt", 0)),
                  num(it.get("cclStckCnt", 0)), num(it.get("rdptStckCnt", 0)))
    return out


def save(dates, trades, bal, lend):
    ld = sorted(lend)
    result = {
        "updated": datetime.now(KST).strftime("%Y-%m-%d %H:%M"),
        "unit": "억 원",
        "note": "코스피. forShort 외국인 공매도 거래대금, totShort 전체 공매도 거래대금, bal 공매도 순보유잔고 합계(이틀쯤 늦게 나옴). "
                "lend는 상장주식 전체 대차거래추이(예탁결제원): bal 잔고 금액(억 원), shares 잔고 주식 수, ccl 체결 주식 수, rdpt 상환 주식 수",
        "dates": dates,
        "forShort": [trades[d][0] for d in dates],
        "totShort": [trades[d][1] for d in dates],
        "bal": [bal.get(d) for d in dates],
        "lend": {
            "dates": ld,
            "bal": [lend[d][0] for d in ld],
            "shares": [lend[d][1] for d in ld],
            "ccl": [lend[d][2] for d in ld],
            "rdpt": [lend[d][3] for d in ld],
        },
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))


def main():
    old = json.loads(OUT.read_text()) if OUT.exists() else {"dates": [], "forShort": [], "totShort": [], "bal": []}
    bal = {d: v for d, v in zip(old["dates"], old["bal"]) if v is not None}
    trades = {d: (f, t) for d, f, t in zip(old["dates"], old["forShort"], old["totShort"])}
    ol = old.get("lend") or {"dates": []}
    lend = {d: (ol["bal"][i], ol["shares"][i], ol["ccl"][i], ol["rdpt"][i]) for i, d in enumerate(ol["dates"])}
    today = datetime.now(KST).date()

    # 1) 대차잔고(공공데이터포털): KRX와 따로
    bad = []
    try:
        got = fetch_lending(LEND_START, (today + timedelta(days=1)).strftime("%Y%m%d"))
        if got:
            lend.update(got)
            last = max(got)
            print(f"대차잔고: {len(got)}일, 최근 {last} {got[last][0]}억 원")
        else:
            bad.append("대차잔고")
    except Exception as e:  # noqa: BLE001
        bad.append("대차잔고")
        print("대차잔고 실패:", type(e).__name__, str(e)[:200])

    # 2) KRX 공매도: 점검 중이면 지난 자료를 그대로 두고 대차만 저장
    try:
        open_site()
        # 거래는 2년 단위라 몇 번이면 다 받아진다: 매번 처음부터 다시 받아 고쳐진 값도 반영
        got = fetch_trades(TRADE_START, today)
        if not got:
            raise ValueError("공매도 거래가 빈 응답")
    except (SystemExit, Exception) as e:  # noqa: BLE001  점검 페이지는 JSON이 아니라 해석 오류로 온다
        print("KRX 건너뜀(점검 중이거나 응답 이상):", type(e).__name__, str(e)[:150])
        dates = sorted(trades)
        save(dates, trades, bal, lend)
        print(f"저장: {OUT.name} (KRX 자료는 지난 값 그대로)")
        sys.exit("못 받은 자료: " + ", ".join(bad + ["KRX 공매도"]))
    trades.update(got)
    dates = sorted(trades)
    print(f"공매도 거래: {len(dates)}일 ({dates[0]} ~ {dates[-1]})")

    # 잔고: 아직 없는 날 + 최근 며칠
    recent = set(dates[-REFRESH_DAYS:])
    # 최근 며칠을 먼저, 그다음 빠진 날을 최근 쪽부터
    todo = sorted(recent, reverse=True) + [d for d in reversed(dates) if d >= BAL_START and d not in bal and d not in recent]
    todo = todo[:MAX_PER_RUN]
    print(f"공매도 잔고 받을 날: {len(todo)}일")
    # 하루 실패는 건너뛰고(다음 실행 때 다시 받음), 연속 실패하면 첫 화면을 다시 열고, 그래도 안 되면 받은 데까지 저장하고 끝낸다
    fails = 0
    for k, d in enumerate(todo, 1):
        try:
            v = fetch_balance(d)
            fails = 0
        except Exception as e:  # noqa: BLE001
            fails += 1
            print(f"  {d} 잔고 실패: {type(e).__name__}")
            if fails == 3:
                print("  연속 실패, 첫 화면을 다시 염")
                try:
                    open_site()
                except (SystemExit, Exception) as e2:  # noqa: BLE001
                    print(" ", type(e2).__name__, str(e2)[:150])
            if fails >= 6:
                print("  KRX 응답 없음, 받은 데까지 저장하고 끝냄(다음 실행 때 이어서 받음)")
                bad.append("공매도 잔고")
                break
            continue
        if v is None:
            bal.pop(d, None)
        else:
            bal[d] = v
        if k % 100 == 0:
            print(f"  {k}/{len(todo)} ({d})")
            save(dates, trades, bal, lend)
        time.sleep(1)

    save(dates, trades, bal, lend)
    last = next((d for d in reversed(dates) if bal.get(d) is not None), None)
    print(f"저장: {OUT.name}, 최근 잔고 {last} {bal.get(last)}억 원")
    if bad:
        sys.exit("못 받은 자료: " + ", ".join(bad))


if __name__ == "__main__":
    main()
