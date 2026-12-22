"""시험용(한 번 돌리고 지움): KRX 파생상품 투자자별 거래실적 bld MDCSTAT13101을 맞는 상품 코드(KR___FUK2I)로 불러 보기.

상품 코드는 KRX 첫 화면 '투자자별 매매동향' 위젯에서 찾았다(KRDRVFUK2I가 아니라 KR___FUK2I).
로그인은 scan_short.py와 같다. 아이디, 비밀번호, 쿠키는 출력하지 않는다. 시장 숫자만 출력한다.
"""
import json
from datetime import date, timedelta

from scan_short import BASE, JSON_URL, login, req

REF = BASE + "/contents/MDC/MDI/mdiLoader/index.cmd?menuId=MDC0201050302"
BLD = "dbms/MDC/STAT/standard/MDCSTAT13101"
K200 = "KR___FUK2I"


def call(extra, days=10):
    e = date.today()
    s = e - timedelta(days=days)
    data = dict(extra, bld=BLD, prodId=K200, strtDd=s.strftime("%Y%m%d"), endDd=e.strftime("%Y%m%d"),
                locale="ko_KR", share="1", money="1", csvxls_isNo="false")
    body = json.loads(req(JSON_URL, data, referer=REF, ajax=True))
    rows = body.get("output") or []
    print(f"{extra} {days}일: {len(rows)}줄, 칸 {list(rows[0]) if rows else ''}")
    for r in rows[:14]:
        print("   ", r)


def main():
    login()
    print("로그인 됨")
    call({})
    call({"inqTpCd": "2", "trdVolVal": "2", "askBid": "3"})
    call({"inqTpCd": "2", "trdVolVal": "2", "askBid": "3"}, days=800)


if __name__ == "__main__":
    main()
