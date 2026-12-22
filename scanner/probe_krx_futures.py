"""시험용(한 번 돌리고 지움): KRX '파생상품 투자자별 거래실적'(메뉴 MDC0201050302)의 자료 코드(bld)와 칸 찾기.

로그인은 scan_short.py와 같다. 아이디, 비밀번호, 쿠키는 출력하지 않는다. 시세 숫자와 칸 이름만 출력한다.
1) 메뉴 화면에서 화면 번호(MDCSTATxxxxx)를 찾는다.
2) 화면 조각에서 bld와 입력 칸 이름을 찾는다.
3) 찾은 bld로 최근 열흘을 불러 칸 이름과 앞 몇 줄을 보인다.
"""
import json
import re
from datetime import date, timedelta

from scan_short import BASE, JSON_URL, REFERER, login, req

MENU = BASE + "/contents/MDC/MDI/mdiLoader/index.cmd?menuId=MDC0201050302"
SCREEN = BASE + "/contents/MDC/STAT/standard/{}.cmd"
# 화면 번호를 못 찾으면 둘러볼 후보(파생상품 통계 쪽)
CANDS = [f"MDCSTAT{a}{b:02d}" for a in (130, 131, 132, 133, 134, 135, 136) for b in (1, 2, 3, 4)]


def title(html):
    m = re.search(r"<h2[^>]*>(.*?)</h2>", html, re.S) or re.search(r"<title>(.*?)</title>", html, re.S)
    return re.sub(r"\s+", " ", re.sub("<[^>]+>", "", m.group(1))).strip()[:60] if m else "?"


def look(sid):
    html = req(SCREEN.format(sid), referer=MENU)
    blds = sorted(set(re.findall(r"dbms/MDC/STAT/[A-Za-z]+/MDCSTAT\d+", html)))
    names = sorted(set(re.findall(r'name="([A-Za-z0-9_]+)"', html)))
    opts = re.findall(r'<option value="([^"]*)"[^>]*>([^<]{0,20})<', html)
    print(f"[{sid}] {title(html)} | bld {blds} | 칸 {names[:25]} | 선택지 {opts[:20]}")
    return blds, names


def call(bld, extra):
    e = date.today()
    s = e - timedelta(days=10)
    data = dict(extra, bld=bld, strtDd=s.strftime("%Y%m%d"), endDd=e.strftime("%Y%m%d"),
                locale="ko_KR", share="1", money="1", csvxls_isNo="false")
    text = req(JSON_URL, data, referer=REFERER, ajax=True)
    try:
        body = json.loads(text)
    except ValueError:
        print(f"  {bld} {extra}: JSON 아님 {text[:100]!r}")
        return
    rows = body.get("output") or body.get("OutBlock_1") or []
    print(f"  {bld} {extra}: {len(rows)}줄, 칸 {list(rows[0]) if rows else list(body)[:6]}")
    for r in rows[:4]:
        print("   ", r)


def main():
    login()
    print("로그인 됨")
    menu = req(MENU, referer=BASE)
    sids = sorted(set(re.findall(r"MDCSTAT\d{5}", menu)))
    paths = sorted(set(re.findall(r"/contents/[^\"' ]+", menu)))[:10]
    print(f"메뉴 화면 {len(menu)}자, 화면 번호 {sids}, 경로 {paths}")
    found = []
    for sid in (sids or CANDS):
        try:
            blds, names = look(sid)
        except Exception as ex:  # 없는 화면은 건너뜀
            print(f"[{sid}] 실패 {type(ex).__name__}")
            continue
        found += [(b, names) for b in blds]
    tried = set()
    for bld, names in found:
        if bld in tried:
            continue
        tried.add(bld)
        call(bld, {})
        # 흔한 선택 칸: 시장 구분, 상품, 조회 단위
        for extra in ({"prodId": "KRDRVFUK2I"}, {"inqTpCd": "1"}, {"inqTpCd": "2", "prodId": "KRDRVFUK2I"}):
            if any(k in names for k in extra):
                call(bld, extra)


if __name__ == "__main__":
    main()
