"""KRX 정보데이터시스템 로그인 시험과 공매도·대차 화면의 요청 코드 찾기 (한 번만 돌리는 시험용).

깃허브 Actions에서 비밀값 KRX_ID, KRX_PW로 로그인한 뒤
  1) 로그인 결과 코드
  2) 화면(업종 공매도 순보유잔고, 대차거래 추이, 투자자별 공매도 거래)마다 쓰는 요청 코드(bld)와 그 주변 글자
  3) 그 코드로 최근 한 달 자료를 받아 본 결과(열 이름과 첫 줄들)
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
MENUS = {
    "MDC02030302": "개별업종 공매도 순보유잔고 [33002]",
    "MDC02030501": "대차거래 추이",
    "MDC02030203": "투자자별 공매도 거래 [32003]",
}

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


def find_blds(menu_id):
    """메뉴 화면 → 화면 안에서 부르는 .cmd/.jsp → 그 안의 bld 코드와 주변 글자"""
    _, page = req(f"{BASE}/contents/MDC/MDI/mdiLoader/index.cmd?menuId={menu_id}")
    found = {}
    screens = set(re.findall(r"/contents/MDC/STAT/[A-Za-z0-9_/]+\.(?:cmd|jsp)", page))
    print("  화면 주소:", sorted(screens) or "없음")
    for s in sorted(screens):
        try:
            _, js = req(BASE + s, referer=f"{BASE}/contents/MDC/MDI/mdiLoader/index.cmd?menuId={menu_id}")
        except Exception as e:  # noqa: BLE001
            print("  화면 못 엶:", s, e)
            continue
        for m in re.finditer(r"dbms/MDC/STAT/[A-Za-z]+/MDCSTAT\d+", js):
            if m.group(0) not in found:
                found[m.group(0)] = re.sub(r"\s+", " ", js[max(0, m.start() - 300):m.end() + 500])
    return found


def try_fetch(bld):
    end = date.today()
    start = end - timedelta(days=31)
    params = {
        "bld": bld, "locale": "ko_KR",
        "strtDd": start.strftime("%Y%m%d"), "endDd": end.strftime("%Y%m%d"),
        "trdDd": (end - timedelta(days=3)).strftime("%Y%m%d"),
        "mktId": "STK", "mktTpCd": "1", "inqCondTpCd": "2", "inqTpCd": "1",
        "share": "1", "money": "1", "csvxls_isNo": "false",
    }
    try:
        status, text = req(JSON_URL, params, referer=f"{BASE}/contents/MDC/MDI/outerLoader/index.cmd", ajax=True)
    except Exception as e:  # noqa: BLE001
        print("    요청 실패:", e)
        return
    try:
        j = json.loads(text)
    except ValueError:
        print("    JSON 아님:", status, text[:200])
        return
    for k, v in j.items():
        if isinstance(v, list):
            print(f"    {k}: {len(v)}줄")
            for row in v[:3]:
                print("     ", row)
        else:
            print(f"    {k}: {str(v)[:120]}")


def main():
    if not login():
        sys.exit("로그인 실패")
    for menu_id, name in MENUS.items():
        print(f"\n== {name} ({menu_id})")
        blds = find_blds(menu_id)
        for bld, around in blds.items():
            print(f"  [bld] {bld}\n    주변: {around}")
            try_fetch(bld)


if __name__ == "__main__":
    main()
