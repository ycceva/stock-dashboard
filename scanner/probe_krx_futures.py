"""시험용(한 번 돌리고 지움): KRX '파생상품 투자자별 거래실적'(메뉴 MDC0201050302, 화면 15007, bld MDCSTAT13101)의 입력 칸 찾기.

bld는 맞았는데(투자자별 줄이 옴) 상품 인자를 몰라 값이 모두 0이었다. 로그인한 채로 화면 조각을 열어 입력 칸 이름을 읽는다.
로그인은 scan_short.py와 같다. 아이디, 비밀번호, 쿠키는 출력하지 않는다. 화면 글과 시장 숫자만 출력한다.
"""
import re

from scan_short import BASE, login, req

MENU = BASE + "/contents/MDC/MDI/mdiLoader/index.cmd?menuId=MDC0201050302"
OUTER = BASE + "/contents/MDC/MDI/outerLoader/index.cmd?screenId={}&locale=ko_KR"


def show(name, html):
    flat = re.sub(r"\s+", " ", html)
    print(f"[{name}] {len(html)}자")
    print("  bld:", sorted(set(re.findall(r"dbms/[A-Za-z_]+/STAT/\w+/MDCSTAT\w+", flat)))[:10])
    print("  칸:", sorted(set(re.findall(r'name="([A-Za-z0-9_]+)"', flat)))[:40])
    print("  선택지:", re.findall(r'<option value="([^"]*)"[^>]*>([^<]{0,24})<', flat)[:30])
    for m in list(re.finditer(r"MDCSTAT131|screenId|15007", flat))[:6]:
        print("  주변:", flat[max(0, m.start() - 160):m.end() + 200])
    # 조회 함수가 넘기는 인자 묶음(자바스크립트)
    for m in list(re.finditer(r"bld\s*:\s*'[^']*131\d\d[^']*'", flat))[:4]:
        print("  조회:", flat[max(0, m.start() - 300):m.end() + 400])


def main():
    login()
    print("로그인 됨")
    for sid in ("MDCSTAT131", "MDCSTAT130"):
        try:
            show(sid, req(OUTER.format(sid), referer=MENU))
        except Exception as ex:
            print(f"[{sid}] 실패 {type(ex).__name__}")
    show("메뉴", req(MENU, referer=BASE))


if __name__ == "__main__":
    main()
