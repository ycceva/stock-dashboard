"""개인 빚(신용잔고, 예탁금, 미수금, 반대매매) 수집 (3번 탭 '개인 빚은 과열인가' 카드용, 12/22 사용자 합의).

공공데이터포털 '금융위원회_금융투자협회종합통계정보'(15094809, 12/22 활용 승인). 키는 저장소 비밀값 DATA_GO_KR_KEY(공매도 수집과 같음).
  getGrantingOfCreditBalanceInfo: crdTrFingWhl 신용융자 전체, crdTrFingScrs 코스피, crdTrFingKosdaq 코스닥 (원)
  getSecuritiesMarketTotalCapitalInfo: invrDpsgAmt 투자자 예탁금, brkTrdUcolMny 위탁매매 미수금,
    brkTrdUcolMnyVsOppsTrdAmt 미수금 대비 반대매매 금액 (원), ucolMnyVsOppsTrdRlImpt 반대매매 비중 (%)
영업일 하루 뒤 13시쯤 올라온다. 처음 실행 때는 API가 주는 가장 앞부터 몰아 받고, 그다음부터는 최근 40일만 다시 받아 합친다.
칸 이름이 바뀌면 틀린 숫자를 저장하지 않고 멈춘다. 키와 요청 주소는 출력하지 않는다.
data/credit.json에 억 원으로 저장한다. .github/workflows/collect.yml(매일 자료 수집)에서 돈다.

실행: DATA_GO_KR_KEY=... python3 scanner/scan_credit.py
"""
import json
import os
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

BASE = "https://apis.data.go.kr/1160100/service/GetKofiaStatisticsInfoService/"
KST = timezone(timedelta(hours=9))
OUT = Path(__file__).resolve().parent.parent / "data" / "credit.json"
START = date(2000, 1, 1)
REFRESH_DAYS = 40
# 저장 이름: (API 이름, 칸, 나눌 값). 억 원은 1e8로 나누고 비중(%)은 그대로
FIELDS = {
    "total": ("getGrantingOfCreditBalanceInfo", "crdTrFingWhl", 1e8),
    "kospi": ("getGrantingOfCreditBalanceInfo", "crdTrFingScrs", 1e8),
    "kosdaq": ("getGrantingOfCreditBalanceInfo", "crdTrFingKosdaq", 1e8),
    "deposit": ("getSecuritiesMarketTotalCapitalInfo", "invrDpsgAmt", 1e8),
    "unpaid": ("getSecuritiesMarketTotalCapitalInfo", "brkTrdUcolMny", 1e8),
    "forced": ("getSecuritiesMarketTotalCapitalInfo", "brkTrdUcolMnyVsOppsTrdAmt", 1e8),
    "forcedPct": ("getSecuritiesMarketTotalCapitalInfo", "ucolMnyVsOppsTrdRlImpt", 1),
}


def num(s):
    try:
        return float(str(s).replace(",", "").strip())
    except ValueError:
        return None


def fetch(op, key, start, end):
    """한 API의 기간 자료 전부(1000건씩 나눠 받음) → {basDt: item}"""
    out, page = {}, 1
    while True:
        q = urllib.parse.urlencode({"serviceKey": key, "resultType": "json", "numOfRows": 1000, "pageNo": page,
                                    "beginBasDt": start.strftime("%Y%m%d"), "endBasDt": end.strftime("%Y%m%d")})
        with urllib.request.urlopen(urllib.request.Request(BASE + op + "?" + q, headers={"User-Agent": "Mozilla/5.0"}), timeout=60) as r:
            text = r.read().decode("utf-8", "replace")
        try:
            body = json.loads(text)["response"]["body"]
        except (ValueError, KeyError):
            raise SystemExit(f"{op} 응답이 이상함: {text[:200].replace(key, '***')}")
        items = body.get("items", {}).get("item", []) or []
        if isinstance(items, dict):
            items = [items]
        for it in items:
            out[it["basDt"]] = it
        if not items or page * 1000 >= int(body.get("totalCount", 0)):
            return out
        page += 1


def main():
    key = os.getenv("DATA_GO_KR_KEY", "").strip()
    if not key:
        raise SystemExit("DATA_GO_KR_KEY 비밀값이 없습니다")
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    rows = {d: {k: old[k][i] for k in FIELDS if k in old} for i, d in enumerate(old.get("dates", []))}
    end = datetime.now(KST).date()
    start = end - timedelta(days=REFRESH_DAYS) if rows else START
    got = {op: fetch(op, key, start, end) for op in {v[0] for v in FIELDS.values()}}
    for op, items in got.items():
        if items:
            sample = next(iter(items.values()))
            miss = [c for o, c, _ in FIELDS.values() if o == op and c not in sample]
            if miss:
                raise SystemExit(f"{op} 칸 이름이 바뀜. 없는 칸: {miss}. 받은 칸: {sorted(sample)}")
    for op, items in got.items():
        for bas, it in items.items():
            d = f"{bas[:4]}-{bas[4:6]}-{bas[6:8]}"
            row = rows.setdefault(d, {})
            for k, (o, c, div) in FIELDS.items():
                if o == op:
                    v = num(it.get(c))
                    row[k] = None if v is None else (round(v / div) if div != 1 else round(v, 2))
    dates = sorted(rows)
    out = {
        "updated": datetime.now(KST).strftime("%Y-%m-%d %H:%M"),
        "unit": "억 원(forcedPct는 %)",
        "note": "금융투자협회 종합통계(공공데이터포털). 신용융자 잔고 전체, 코스피, 코스닥, 투자자 예탁금, 위탁매매 미수금, 미수금 대비 반대매매 금액과 비중. 영업일 하루 뒤",
        "dates": dates,
        **{k: [rows[d].get(k) for d in dates] for k in FIELDS},
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    last = dates[-1] if dates else "없음"
    r = rows.get(last, {})
    print(f"{dates[0] if dates else '?'}~{last} {len(dates)}일 저장. 마지막: 신용 코스피 {r.get('kospi')}억, 코스닥 {r.get('kosdaq')}억, 반대매매 {r.get('forced')}억({r.get('forcedPct')}%)")


if __name__ == "__main__":
    main()
