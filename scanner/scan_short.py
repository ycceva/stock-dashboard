"""코스피 공매도 자료 수집 (외국인 수급 차트의 공매도 연료·방아쇠용).

KRX 정보데이터시스템에 로그인해서(저장소 비밀값 KRX_ID, KRX_PW) 아래를 모아 data/short.json에 저장한다.
  - 투자자별 공매도 거래(코스피, 거래대금) [32003] srt/MDCSTAT30301: 외국인, 전체 공매도 금액(억 원), 2017년부터
  - 공매도 순보유잔고(코스피 전 종목) [33001] srt/MDCSTAT30501: 종목별 잔고 금액을 더한 시장 전체 잔고(억 원)
    잔고는 보고 의무 때문에 이틀쯤 늦게 나온다. 그래서 매번 최근 며칠은 다시 받는다.
시장 전체 합계만 저장한다(종목별 자료는 저장하지 않는다).
2023-11-06 ~ 2025-03-30은 공매도 전면 금지 기간이라 공매도 거래가 0에 가깝다.

공개 저장소라 실행 기록이 공개되므로 아이디·비밀번호·쿠키는 출력하지 않는다.
로그인 순서는 pykrx(pykrx/website/comm/auth.py)와 같다. 파이썬 기본 기능만 쓴다.
평일 매일 저녁(한국 18:30) 깃허브 Actions가 자동 실행(.github/workflows/krx-short.yml).

실행: KRX_ID=... KRX_PW=... python3 scanner/scan_short.py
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
LOGIN_PAGE = BASE + "/contents/MDC/COMS/client/MDCCOMS001.cmd"
LOGIN_JSP = BASE + "/contents/MDC/COMS/client/view/login.jsp?site=mdc"
LOGIN_URL = BASE + "/contents/MDC/COMS/client/MDCCOMS001D1.cmd"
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

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def req(url, data=None, referer=None, ajax=False, retries=3):
    headers = {"User-Agent": UA}
    if referer:
        headers["Referer"] = referer
    if ajax:
        headers["X-Requested-With"] = "XMLHttpRequest"
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    for i in range(retries):
        try:
            with opener.open(urllib.request.Request(url, data=body, headers=headers), timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            if i == retries - 1:
                raise
            time.sleep(2 * (i + 1))


def login():
    login_id, login_pw = os.getenv("KRX_ID"), os.getenv("KRX_PW")
    if not (login_id and login_pw):
        sys.exit("KRX_ID 또는 KRX_PW 비밀값이 없습니다")
    try:
        req(LOGIN_PAGE)
    except urllib.error.HTTPError as e:
        # 점검·장애 때는 /comm/error/503.html로 보낸다(2026-12-02 밤에 확인)
        if e.code in (302, 307, 503):
            sys.exit(f"KRX 정보데이터시스템이 점검 중이거나 응답하지 않습니다 (HTTP {e.code}). 다음 실행 때 다시 받습니다.")
        raise
    req(LOGIN_JSP, referer=LOGIN_PAGE)
    payload = {"mbrNm": "", "telNo": "", "di": "", "certType": "", "mbrId": login_id, "pw": login_pw}
    code = json.loads(req(LOGIN_URL, payload, referer=LOGIN_PAGE)).get("_error_code", "")
    if code == "CD011":  # 다른 곳에 로그인돼 있음 → 이어서 로그인
        payload["skipDup"] = "Y"
        code = json.loads(req(LOGIN_URL, payload, referer=LOGIN_PAGE)).get("_error_code", "")
    if code != "CD001":
        sys.exit(f"KRX 로그인 실패 (코드 {code}; CD010이면 KRX 비밀번호 변경 필요)")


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


def save(dates, trades, bal):
    result = {
        "updated": datetime.now(KST).strftime("%Y-%m-%d %H:%M"),
        "unit": "억 원",
        "note": "코스피. forShort 외국인 공매도 거래대금, totShort 전체 공매도 거래대금, bal 공매도 순보유잔고 합계(이틀쯤 늦게 나옴)",
        "dates": dates,
        "forShort": [trades[d][0] for d in dates],
        "totShort": [trades[d][1] for d in dates],
        "bal": [bal.get(d) for d in dates],
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))


def main():
    old = json.loads(OUT.read_text()) if OUT.exists() else {"dates": [], "forShort": [], "totShort": [], "bal": []}
    bal = {d: v for d, v in zip(old["dates"], old["bal"]) if v is not None}

    login()
    today = datetime.now(KST).date()
    # 거래는 2년 단위라 몇 번이면 다 받아진다: 매번 처음부터 다시 받아 고쳐진 값도 반영
    trades = fetch_trades(TRADE_START, today)
    dates = sorted(trades)
    print(f"공매도 거래: {len(dates)}일 ({dates[0]} ~ {dates[-1]})")

    # 잔고: 아직 없는 날 + 최근 며칠
    recent = set(dates[-REFRESH_DAYS:])
    # 최근 며칠을 먼저, 그다음 빠진 날을 최근 쪽부터
    todo = sorted(recent, reverse=True) + [d for d in reversed(dates) if d >= BAL_START and d not in bal and d not in recent]
    todo = todo[:MAX_PER_RUN]
    print(f"공매도 잔고 받을 날: {len(todo)}일")
    # 하루 실패는 건너뛰고(다음 실행 때 다시 받음), 연속 실패하면 다시 로그인, 그래도 안 되면 받은 데까지 저장하고 끝낸다
    fails = 0
    for k, d in enumerate(todo, 1):
        try:
            v = fetch_balance(d)
            fails = 0
        except Exception as e:  # noqa: BLE001
            fails += 1
            print(f"  {d} 잔고 실패: {type(e).__name__}")
            if fails == 3:
                print("  연속 실패, 다시 로그인")
                try:
                    login()
                except SystemExit as e2:
                    print(" ", e2)
            if fails >= 6:
                print("  KRX 응답 없음, 받은 데까지 저장하고 끝냄(다음 실행 때 이어서 받음)")
                break
            continue
        if v is None:
            bal.pop(d, None)
        else:
            bal[d] = v
        if k % 100 == 0:
            print(f"  {k}/{len(todo)} ({d})")
            save(dates, trades, bal)
        time.sleep(1)

    save(dates, trades, bal)
    last = next((d for d in reversed(dates) if bal.get(d) is not None), None)
    print(f"저장: {OUT.name}, 최근 잔고 {last} {bal.get(last)}억 원")


if __name__ == "__main__":
    main()
