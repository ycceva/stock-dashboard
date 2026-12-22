"""시험용(한 번 돌리고 지움): KRX '파생상품 투자자별 거래실적'(메뉴 MDC0201050302, 화면 15007)의 bld와 인자 찾기.

화면 번호와 bld는 같은 간격으로 짝이 맞는다: 12008 투자자별(주식) = MDCSTAT022xx, 15006 전체상품 거래실적 = MDCSTAT13001.
그래서 15007은 MDCSTAT131xx로 보고, 인자 조합을 바꿔 가며 불러 본다.
로그인은 scan_short.py와 같다. 아이디, 비밀번호, 쿠키는 출력하지 않는다. 칸 이름과 시장 숫자만 출력한다.
"""
import json
from datetime import date, timedelta

from scan_short import BASE, JSON_URL, login, req

REF = BASE + "/contents/MDC/MDI/mdiLoader/index.cmd?menuId=MDC0201050302"
BLDS = ["dbms/MDC/STAT/standard/MDCSTAT13101"]
K200 = "KRDRVFUK2I"  # 코스피200 선물
COMBOS = [dict(c, prodId=K200) for c in (
    {"mktTpCd": "T", "rghtTpCd": "T"},
    {"mktTpCd": "T"},
    {"mktTpCd": "1"},
    {"mktTpCd": "2"},
    {"mktTpCd": "T", "rghtTpCd": "T", "inqTpCd": "1"},
    {"mktTpCd": "T", "rghtTpCd": "T", "inqTpCd": "2"},
    {"mktTpCd": "T", "rghtTpCd": "T", "subProdId": K200},
    {"mktTpCd": "T", "rghtTpCd": "T", "secugrpId": "FU"},
    {"isuCd": K200, "mktTpCd": "T"},
    {"prodTpCd": "F", "mktTpCd": "T"},
)] + [{"mktTpCd": "T", "rghtTpCd": "T", "secugrpId": "FU"}, {"mktTpCd": "T", "rghtTpCd": "T"}]


def call(bld, extra):
    e = date.today()
    s = e - timedelta(days=10)
    data = dict(extra, bld=bld, strtDd=s.strftime("%Y%m%d"), endDd=e.strftime("%Y%m%d"),
                locale="ko_KR", share="1", money="1", csvxls_isNo="false")
    try:
        text = req(JSON_URL, data, referer=REF, ajax=True)
    except Exception as ex:
        print(f"  {bld[-12:]} {extra}: 요청 실패 {type(ex).__name__}")
        return
    try:
        body = json.loads(text)
    except ValueError:
        print(f"  {bld[-12:]} {extra}: JSON 아님 {text[:80]!r}")
        return
    rows = next((v for v in body.values() if isinstance(v, list)), [])
    print(f"  {bld[-12:]} {extra}: 묶음 {list(body)[:4]}, {len(rows)}줄, 칸 {list(rows[0]) if rows else ''}")
    nz = any(str(v).replace(",", "").strip("-0. ") for r in rows for k, v in r.items() if k.startswith(("ACC_", "NETBID")))
    print("      값 있음" if nz else "      모두 0")
    for r in rows:
        if r.get("INVST_TP_NM") in ("외국인", "개인", "기관합계") or not r.get("INVST_TP_NM"):
            print("     ", r)


def main():
    login()
    print("로그인 됨")
    for bld in BLDS:
        for extra in COMBOS:
            call(bld, extra)


if __name__ == "__main__":
    main()
