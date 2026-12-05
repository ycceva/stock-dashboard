"""증권사 종목 리포트 수집 (4번 종목과 섹터, 투자의견 근거용).

네이버 증권 리서치(stock.naver.com/research/company)가 쓰는 주소에서 날짜별 종목 리포트를 받아
data/research.json에 쌓는다. PDF는 열지 않는다. 목록에 제목, 증권사, 투자의견, 목표가, 요약 본문이 같이 온다.
  목록: https://stock.naver.com/api/stockSecurity/researches/v2/company?index=0&size=50&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
        {hasNext, totalCount, items: [{nid, title, content, brokerName, writeDate, itemCode, itemName, goalPrice, opinionText, readCount}]}
  상세: .../company/{nid} → prevGoalPrice(직전 목표가), priceAtWriteDate(작성일 주가)
목표가가 있는 리포트만 상세를 한 번 부른다(직전 목표가와 작성일 주가를 받으려고). 하루 20번 안팎, 1초 간격.
네이버가 공식으로 열어 둔 주소가 아니라 바뀌면 멈춘다. 그때는 실패로 끝나고 이전 파일은 그대로 둔다.
리포트는 그날 낮까지 늦게 올라오기도 해서 실행마다 최근 3일을 다시 받아 합친다. 최근 60일만 남긴다.
걸러 올리기(목표가 하향, 의견 변경, 신규 커버, 반응 엇갈림, 관심 테마)는 대시보드 쪽 계산이 한다.
파이썬 기본 기능만 쓴다. 평일 아침과 저녁에 .github/workflows/collect.yml(매일 자료 수집)이 돌린다.

실행: python3 scanner/scan_research.py
"""
import html
import json
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE = "https://stock.naver.com/api/stockSecurity/researches/v2/company"
HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"),
    "Referer": "https://stock.naver.com/research/company",
}
KST = timezone(timedelta(hours=9))
OUT = Path(__file__).resolve().parent.parent / "data" / "research.json"
DAYS_BACK = 3      # 오늘 포함 최근 며칠을 다시 받나
KEEP_DAYS = 60
PAGE = 50
PAUSE = 1.0
SUM_MAX = 700      # 요약 본문 최대 글자 수
# 사용자가 보는 여섯 증권사만 받는다(사용자 12/5). 누적은 Supabase research_reports(ingest-research 함수)가 따로 한다
BROKERS = {"신한투자증권", "KB증권", "삼성증권", "메리츠증권", "대신증권", "미래에셋증권"}

# 증권사마다 다른 의견 표기를 셋으로 모은다. 모르는 표기는 원문 그대로 둔다.
OP_MAP = {
    "buy": "Buy", "매수": "Buy", "strong buy": "Buy", "outperform": "Buy", "overweight": "Buy", "trading buy": "Buy",
    "hold": "Hold", "중립": "Hold", "neutral": "Hold", "marketperform": "Hold", "market perform": "Hold", "보유": "Hold",
    "sell": "Sell", "매도": "Sell", "underperform": "Sell", "reduce": "Sell", "비중축소": "Sell",
    "없음": "", "": "", "nr": "", "not rated": "",
}


def num(s):
    if s is None:
        return None
    s = str(s).replace(",", "").strip()
    if not s:
        return None
    try:
        v = float(s)
    except ValueError:
        return None
    return int(v) if v.is_integer() else v


def clean(text):
    """HTML 본문을 한 덩어리 글로. 문단 사이는 한 칸 띄운다."""
    t = re.sub(r"<br\s*/?>|</p>", " ", text or "", flags=re.I)
    t = html.unescape(re.sub(r"<[^>]+>", "", t))
    t = re.sub(r"\s+", " ", t).strip()
    return t if len(t) <= SUM_MAX else t[:SUM_MAX].rstrip() + "…"


def norm_op(text):
    t = (text or "").strip()
    return OP_MAP.get(t.lower(), t)


def from_list(x):
    """목록 한 줄 → 저장 모양"""
    goal = num(x.get("goalPrice"))
    return {
        "nid": str(x.get("nid", "")),
        "d": x.get("writeDate", ""),
        "code": x.get("itemCode") or "",
        "name": x.get("itemName") or "",
        "broker": x.get("brokerName") or "",
        "title": (x.get("title") or "").strip(),
        "op": norm_op(x.get("opinionText")),
        "goal": goal if goal else None,
        "sum": clean(x.get("content")),
        "reads": num(x.get("readCount")),
    }


def need_detail(it):
    return bool(it.get("goal")) and "prev" not in it


def apply_detail(it, d):
    it["prev"] = num(d.get("prevGoalPrice")) or None   # 없거나 0이면 신규 커버
    it["px"] = num(d.get("priceAtWriteDate"))


def build(old_items, fresh, details, today, keep_days=KEEP_DAYS):
    """old_items: 이전 파일의 items, fresh: 이번에 받은 목록 줄(저장 모양), details: {nid: 상세 응답}"""
    by = {it["nid"]: dict(it) for it in old_items if it.get("nid")}
    for it in fresh:
        prev = by.get(it["nid"], {})
        merged = {**prev, **it}
        for k in ("prev", "px"):          # 상세는 한 번 받으면 다시 받지 않는다
            if k in prev:
                merged[k] = prev[k]
        by[it["nid"]] = merged
    for nid, d in details.items():
        if nid in by:
            apply_detail(by[nid], d)
    cut = (datetime.strptime(today, "%Y-%m-%d") - timedelta(days=keep_days)).strftime("%Y-%m-%d")
    items = [it for it in by.values() if it.get("d", "") >= cut]
    items.sort(key=lambda it: (it.get("d", ""), int(it["nid"]) if it["nid"].isdigit() else 0), reverse=True)
    return items


def get(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)
    if isinstance(data, dict) and data.get("detailCode"):
        raise RuntimeError(f"{url} → {data.get('detailCode')}: {data.get('message')}")
    return data


def fetch_day(day):
    rows, index = [], 0
    while True:
        q = urllib.parse.urlencode({"index": index, "size": PAGE, "startDate": day, "endDate": day})
        page = get(f"{BASE}?{q}")
        rows += page.get("items") or []
        time.sleep(PAUSE)
        if not page.get("hasNext") or index > 20:
            return rows
        index += 1


def main():
    now = datetime.now(KST)
    today = now.strftime("%Y-%m-%d")
    days = [(now - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(DAYS_BACK)]
    fresh = []
    for day in days:
        fresh += [from_list(x) for x in fetch_day(day) if (x.get("brokerName") or "") in BROKERS]

    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    old_items = [it for it in old.get("items", []) if it.get("broker") in BROKERS]
    known = {it["nid"]: it for it in old_items}
    details, failed = {}, 0
    for it in fresh:
        base = {**known.get(it["nid"], {}), **it}
        if not need_detail(base) or not it["nid"].isdigit():
            continue
        try:
            details[it["nid"]] = get(f"{BASE}/{it['nid']}")
        except Exception as e:  # 상세 하나가 실패해도 나머지는 저장
            failed += 1
            print(f"상세 실패 {it['nid']} {it['name']}: {e}")
        time.sleep(PAUSE)

    items = build(old_items, fresh, details, today)
    out = {
        "updated": now.strftime("%Y-%m-%d %H:%M"),
        "source": "네이버 증권 리서치 종목분석 중 신한투자증권, KB증권, 삼성증권, 메리츠증권, 대신증권, 미래에셋증권(제목, 의견, 목표가, 요약). 비공식 주소",
        "fields": "d 작성일, op 의견(Buy, Hold, Sell, 빈칸은 의견 없음), goal 목표가, prev 직전 목표가(없으면 신규 커버), px 작성일 주가, sum 요약",
        "items": items,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"{', '.join(days)} 리포트 {len(fresh)}건 받음, 상세 {len(details)}건(실패 {failed}), 저장 {len(items)}건")


if __name__ == "__main__":
    main()
