"""KRX 정보데이터시스템 로그인 시험과 공매도·대차 화면의 요청 코드 찾기 (한 번만 돌리는 시험용).

깃허브 Actions에서 비밀값 KRX_ID, KRX_PW로 로그인한 뒤
  1) 로그인 결과 코드
  2) 공매도 통계 화면(srt/MDCSTAT301~320.jsp)마다 제목, 요청 코드(bld), 입력칸 이름
  3) 그 코드로 최근 자료를 받아 본 결과(열 이름과 첫 줄들)
를 출력한다. 공개 저장소라 실행 기록이 공개되므로 아이디·비밀번호·쿠키는 절대 출력하지 않는다.
로그인 순서는 pykrx(pykrx/website/comm/auth.py)와 같다. 파이썬 기본 기능만 쓴다.

실행: KRX_ID=... KRX_PW=... python3 scanner/krx_probe.py
"""
import http.cookiejar
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import date, timedelta

BASE = "https://data.krx.co.kr"
LOGIN_PAGE = BASE + "/contents/MDC/COMS/client/MDCCOMS001.cmd"
LOGIN_JSP = BASE + "/contents/MDC/COMS/client/view/login.jsp?site=mdc"
LOGIN_URL = BASE + "/contents/MDC/COMS/client/MDCCOMS001D1.cmd"
JSON_URL = BASE + "/comm/bldAttendant/getJsonData.cmd"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def req(url, data=None, referer=None, ajax=False):
    headers = {"User-Agent": UA}
    if referer:
        headers["Referer"] = referer
    if ajax:
        headers["X-Requested-With"] = "XMLHttpRequest"
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    with opener.open(urllib.request.Request(url, data=body, headers=headers), timeout=20) as r:
        return r.status, r.read().decode("utf-8", "replace")


def login():
    login_id, login_pw = os.getenv("KRX_ID"), os.getenv("KRX_PW")
    if not (login_id and login_pw):
        sys.exit("KRX_ID 또는 KRX_PW 비밀값이 없습니다")
    req(LOGIN_PAGE)
    req(LOGIN_JSP, referer=LOGIN_PAGE)
    payload = {"mbrNm": "", "telNo": "", "di": "", "certType": "", "mbrId": login_id, "pw": login_pw}
    _, text = req(LOGIN_URL, payload, referer=LOGIN_PAGE)
    code = json.loads(text).get("_error_code", "")
    if code == "CD011":  # 다른 곳에 로그인돼 있음 → 이어서 로그인
        payload["skipDup"] = "Y"
        _, text = req(LOGIN_URL, payload, referer=LOGIN_PAGE)
        code = json.loads(text).get("_error_code", "")
    print("로그인 결과 코드:", code, "(CD001 = 성공, CD010 = 비밀번호 변경 필요)")
    return code == "CD001"


def screen(n):
    """공매도 통계 화면(srt/MDCSTATnnn.jsp)을 열어 제목, 요청 코드(bld), 입력칸 이름을 뽑는다"""
    url = f"{BASE}/contents/MDC/STAT/srt/MDCSTAT{n}.jsp"
    try:
        _, js = req(url, referer=f"{BASE}/contents/MDC/MDI/mdiLoader/index.cmd")
    except Exception as e:  # noqa: BLE001
        print(f"\n== srt/MDCSTAT{n}: 못 엶 ({e})")
        return []
    blds = sorted(set(re.findall(r"dbms/MDC/STAT/[A-Za-z]+/MDCSTAT\d+", js)))
    if not blds:
        return []
    text = re.sub(r"<[^>]+>", " ", js)
    titles = sorted(set(re.findall(r"[가-힣][가-힣 ()]{3,30}(?:공매도|대차|잔고|거래)[가-힣 ()]{0,20}", text)))[:8]
    fields = sorted(set(re.findall(r'name="([A-Za-z0-9_]+)"[^>]*?(?:value="([^"]*)")?', js)))
    print(f"\n== srt/MDCSTAT{n}")
    print("  제목 후보:", titles)
    print("  입력칸:", fields[:40])
    print("  bld:", blds)
    return blds


def try_fetch(bld):
    end = date.today()
    start = end - timedelta(days=40)
    base = {
        "bld": bld, "locale": "ko_KR",
        "strtDd": start.strftime("%Y%m%d"), "endDd": end.strftime("%Y%m%d"),
        "mktId": "STK", "mktTpCd": "1", "inqCondTpCd": "2", "inqTpCd": "1", "searchType": "1",
        "share": "1", "money": "1", "csvxls_isNo": "false",
    }
    # 하루치 조회 화면은 최근 영업일을 찾을 때까지 하루씩 앞으로
    for back in range(0, 8):
        params = dict(base, trdDd=(end - timedelta(days=back)).strftime("%Y%m%d"))
        try:
            status, text = req(JSON_URL, params, referer=f"{BASE}/contents/MDC/MDI/outerLoader/index.cmd", ajax=True)
            j = json.loads(text)
        except Exception as e:  # noqa: BLE001
            print("    요청 실패:", e)
            return
        lists = {k: v for k, v in j.items() if isinstance(v, list)}
        if any(lists.values()):
            break
    print(f"  [{bld}] trdDd={params['trdDd']} strtDd~endDd={params['strtDd']}~{params['endDd']}")
    for k, v in j.items():
        if isinstance(v, list):
            print(f"    {k}: {len(v)}줄")
            for row in v[:2]:
                print("     ", row)
            if len(v) > 2:
                print("      ... 마지막:", v[-1])


def history(bld, **params):
    """과거 자료가 언제부터 있는지: 지정한 조건으로 받아 줄 수와 처음, 마지막 줄을 출력"""
    data = dict(params, bld=bld, locale="ko_KR", share="1", money="1", csvxls_isNo="false")
    try:
        _, text = req(JSON_URL, data, referer=f"{BASE}/contents/MDC/MDI/outerLoader/index.cmd", ajax=True)
        rows = json.loads(text).get("OutBlock_1", [])
    except Exception as e:  # noqa: BLE001
        print(f"  [{bld}] {params} 실패: {e}")
        return
    print(f"  [{bld}] {params} → {len(rows)}줄")
    if rows:
        print("    처음:", rows[0])
        print("    끝:", rows[-1])


def main():
    if not login():
        sys.exit("로그인 실패")
    # 1) 대차 화면 찾기: 공매도 통계(srt) 311~400번
    for n in range(311, 401):
        if n == 319:
            continue
        for bld in screen(n):
            try_fetch(bld)
    # 2) 지난 기록이 언제부터 있나
    print("\n== 과거 자료 확인")
    history("dbms/MDC/STAT/srt/MDCSTAT30301", strtDd="20240101", endDd="20251231", inqCondTpCd="2", mktTpCd="1")
    history("dbms/MDC/STAT/srt/MDCSTAT30301", strtDd="20160601", endDd="20180531", inqCondTpCd="2", mktTpCd="1")
    for d in ("20160701", "20200102", "20230102", "20250102"):
        history("dbms/MDC/STAT/srt/MDCSTAT30501", trdDd=d, mktTpCd="1", searchType="1")


if __name__ == "__main__":
    main()
