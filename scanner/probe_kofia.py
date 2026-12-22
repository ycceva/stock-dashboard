"""시험용(한 번 돌리고 지움): 공공데이터포털 '금융위원회_금융투자협회종합통계정보'(15094809) 활용 승인 확인.

신용공여 잔고(코스피, 코스닥 따로)와 증시자금(예탁금, 미수금, 반대매매)이 최근 며칠 오는지와 칸 이름만 본다.
키는 저장소 비밀값 DATA_GO_KR_KEY(공매도 수집과 같음). 키와 요청 주소는 출력하지 않는다.
"""
import json
import os
import urllib.parse
import urllib.request
from datetime import date, timedelta

BASE = "https://apis.data.go.kr/1160100/service/GetKofiaStatisticsInfoService/"
OPS = ["getGrantingOfCreditBalanceInfo", "getSecuritiesMarketTotalCapitalInfo"]


def main():
    key = os.getenv("DATA_GO_KR_KEY", "").strip()
    if not key:
        raise SystemExit("DATA_GO_KR_KEY 비밀값이 없음")
    end = date.today()
    start = end - timedelta(days=20)
    for op in OPS:
        q = urllib.parse.urlencode({"serviceKey": key, "resultType": "json", "numOfRows": 30, "pageNo": 1,
                                    "beginBasDt": start.strftime("%Y%m%d"), "endBasDt": end.strftime("%Y%m%d")})
        try:
            with urllib.request.urlopen(urllib.request.Request(BASE + op + "?" + q, headers={"User-Agent": "Mozilla/5.0"}), timeout=30) as r:
                text = r.read().decode("utf-8", "replace")
        except Exception as ex:
            print(f"[{op}] 요청 실패 {type(ex).__name__} {getattr(ex, 'code', '')}")
            continue
        try:
            body = json.loads(text)["response"]["body"]
        except (ValueError, KeyError):
            print(f"[{op}] 응답 이상(승인 전이면 XML 오류):", text[:300].replace(key, "***"))
            continue
        items = body.get("items", {}).get("item", []) or []
        if isinstance(items, dict):
            items = [items]
        items.sort(key=lambda it: it.get("basDt", ""))
        print(f"[{op}] 전체 {body.get('totalCount')}건, 받은 {len(items)}건, 칸 {list(items[0]) if items else ''}")
        for it in items[-5:]:
            print("   ", it)


if __name__ == "__main__":
    main()
