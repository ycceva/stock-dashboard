"""새 시스템이 종목마다 받는 것(최종 설계 3.3, 7절 1번, 2027-01-02) → data/corp_log.json

  fin: 분기 실적과 배수. 국내(네이버) {종목: {q: {분기: [매출, 영업이익]} 억 원, e: {분기: [매출, 영업이익]} 전망, y: {해: [주당순이익, PER]}, ye: 전망인 해, p3: 지난 36개월 배수의 가운데}}
       미국(야후) {종목: {q: {분기: [매출, 순이익]} 백만 달러, s: [[분기, 실제 주당순이익, 예상]], pe: 지난 네 분기 배수, next: 다음 실적일}}
  news: 제목으로 거른 공시와 기사 {나라: {종목: [[종류, 날짜, 제목, 주소, 공시|기사]]}} 최근 나흘. 본문은 받지도 쌓지도 않는다. AI가 걸린 것만 열어 읽는다
쌓는 곳은 DB(v2_sets)이고 서버 함수 v2-sets가 읽어 넣는다. 못 받은 종목은 적지 않는다. 한쪽이 많이 비면 저장은 하고 실패(1)로 끝낸다.
"""
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path

import scan_fish as F

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "corp_log.json"
KST = timezone(timedelta(hours=9))
NAVER, DAYS, KEEP = "https://m.stock.naver.com/api/", 4, 6
# 앞의 것이 먼저다. 인수·합병은 미인주에서 꼭 확인한다(루멘텀)
KR = [("인수·합병", r"합병|인수|공개매수|경영권|주식교환"), ("공급계약", r"공급계약|수주"), ("증자·사채", r"유상증자|전환사채|신주인수권|교환사채|무상증자|감자"), ("시설투자", r"시설투자|신규시설|증설"), ("최대주주", r"최대주주|지분 매각|블록딜"),
      ("실적", r"잠정\)?실적|매출액또는손익|영업이익|어닝|실적 발표"), ("주식 취득", r"타법인주식|자기주식|자사주|소각"), ("위험", r"소송|거래정지|상장폐지|횡령|배임|불성실|리콜|영업정지")]
US = [("인수·합병", r"\bacqui|\bmerg(er|e|ing)\b|takeover|\bbuyout|tender offer|agrees? to (buy|sell)|to buy .{2,60} (for|in) |\btake.private|all-stock|stake sale"), ("공급계약", r"\bcontract|\baward|\border from|multi-year|partnership"), ("증자·사채", r"offering|convertible|notes due|at-the-market"), ("실적", r"\bearnings|quarter results|guidance|outlook|\bbeats?\b|\bmiss(es)?\b"), ("위험", r"lawsuit|investigation|probe|recall|downgrade|short seller|\bhack")]


def kind(title, table):
    return next((k for k, p in table if re.search(p, title, re.I)), None)


def n(x):
    try:
        return float(str(x).replace(",", ""))
    except ValueError:
        return None


def kr_fin(q, y):
    """네이버 분기·연간 재무 → fin 한 칸. 모양이 다르면 None"""
    try:
        def table(j):
            f = j["financeInfo"]
            return {c["key"]: c["isConsensus"] == "Y" for c in f["trTitleList"]}, {r["title"]: {k: n(v["value"]) for k, v in r["columns"].items()} for r in f["rowList"]}
        (kq, rq), (ky, ry) = table(q), table(y)
        out = {"q": {}, "e": {}, "y": {}, "ye": []}
        for k, est in kq.items():
            v = [rq["매출액"].get(k), rq["영업이익"].get(k)]
            if None not in v:
                out["e" if est else "q"][k] = v
        for k, est in ky.items():
            v = [ry["EPS"].get(k), ry["PER"].get(k)]
            if v[0] is not None:
                out["y"][k[:4]] = v
                if est:
                    out["ye"].append(k[:4])
        return out if out["q"] else None
    except (KeyError, TypeError):
        return None


def per3(months, y):
    """지난 36개월의 월말 주가 ÷ 그해 주당순이익의 가운데 값. 적자인 해의 달은 뺀다. 열두 달이 안 되면 None"""
    L = sorted(p / y[d[:4]][0] for d, p in months[-36:] if (y.get(d[:4]) or [0])[0] and y[d[:4]][0] > 0)
    k = len(L) // 2
    return round(L[k] if len(L) % 2 else (L[k - 1] + L[k]) / 2, 1) if len(L) >= 12 else None


def raw(x):
    return (x or {}).get("raw") if isinstance(x, dict) else None


def us_fin(j):
    try:
        r = j["quoteSummary"]["result"][0]
        e = r.get("earnings") or {}
        q = {x["date"]: [round(raw(x["revenue"]) / 1e6, 1), round(raw(x["earnings"]) / 1e6, 1)] for x in (e.get("financialsChart") or {}).get("quarterly") or [] if raw(x.get("revenue")) is not None and raw(x.get("earnings")) is not None}
        s = [[x["date"], raw(x["actual"]), raw(x["estimate"])] for x in (e.get("earningsChart") or {}).get("quarterly") or [] if raw(x.get("actual")) is not None and raw(x.get("estimate")) is not None]
        d = ((r.get("calendarEvents") or {}).get("earnings") or {}).get("earningsDate") or []
        return {"q": q, "s": s, "pe": raw((r.get("summaryDetail") or {}).get("trailingPE")), "next": datetime.fromtimestamp(raw(d[0]), timezone.utc).strftime("%Y-%m-%d") if d and raw(d[0]) else None} if q or s else None
    except (KeyError, TypeError, IndexError):
        return None


def pick(L):
    """인수·합병 먼저, 그다음 공시, 그다음 새것"""
    L = sorted(L, key=lambda r: r[1], reverse=True)
    return sorted(L, key=lambda r: (r[0] != "인수·합병", r[4] != "공시"))[:KEEP]


def kr_news(s, since, get=F.get):
    """공시 목록과 기사 제목. 둘 다 못 받으면 None"""
    c, names, out = s["c"], [s["n"], *(s.get("al") or [])], []
    a = get(f"{NAVER}stock/{c}/disclosure?pageSize=20&page=1", tries=2)
    b = get(f"{NAVER}news/stock/{c}?pageSize=20&page=1", tries=2)
    if a is None and b is None:
        return None
    for x in a or []:
        d, t = str(x.get("datetime", ""))[:10], str(x.get("title", ""))
        k = kind(t, KR)
        if d >= since and k:
            out.append([k, d, t[:90], f"https://m.stock.naver.com/domestic/stock/{c}/disclosure/{x.get('disclosureId')}", "공시"])
    for g in b or []:
        for x in (g.get("items") or [])[:1]:
            t, d = unescape(re.sub(r"<[^>]+>", "", str(x.get("titleFull") or x.get("title") or ""))), str(x.get("datetime", ""))
            d = f"{d[:4]}-{d[4:6]}-{d[6:8]}"
            k = kind(t, KR)
            if d >= since and k and any(m in t for m in names):      # 제목에 회사 이름이 없는 시장 기사는 뺀다
                out.append([k, d, t[:90], str(x.get("mobileNewsUrl") or ""), "기사"])
    return pick(out)


def us_news(c, xml, since):
    if not xml or "<item>" not in xml:
        return None
    out = []
    for it in re.findall(r"<item>(.*?)</item>", xml, re.S):
        g = {k: unescape(m.group(1).strip()) if (m := re.search(rf"<{k}>(.*?)</{k}>", it, re.S)) else "" for k in ("title", "link", "pubDate")}
        try:
            d = parsedate_to_datetime(g["pubDate"]).astimezone(KST).strftime("%Y-%m-%d")
        except (TypeError, ValueError):
            continue
        k = kind(g["title"], US)
        if d >= since and k:
            out.append([k, d, g["title"][:120], g["link"], "기사"])
    return pick(out)


def main():
    now = datetime.now(KST)
    today, since = now.strftime("%Y-%m-%d"), (now - timedelta(days=DAYS)).strftime("%Y-%m-%d")
    uni = json.loads((ROOT / "scanner" / "fish_universe.json").read_text())

    def kr(s):
        f = kr_fin(F.get(f"{NAVER}stock/{s['c']}/finance/quarter", tries=2), F.get(f"{NAVER}stock/{s['c']}/finance/annual", tries=2))
        if f:
            f["p3"] = per3([(r[0], r[4]) for r in F.fchart(s["c"], "month", 37) or []], f["y"])
        return f, kr_news(s, since)
    with ThreadPoolExecutor(6) as ex:
        K = list(ex.map(kr, uni["kr"]))
    F.get("https://fc.yahoo.com", raw=True, tries=1)
    crumb = (F.get("https://query1.finance.yahoo.com/v1/test/getcrumb", raw=True) or b"").decode()

    def us(s):
        f = us_fin(F.get(f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{s['c']}?modules=earnings,calendarEvents,summaryDetail&crumb={crumb}", tries=2)) if crumb and "<" not in crumb else None
        x = F.get(f"https://feeds.finance.yahoo.com/rss/2.0/headline?s={s['c']}&region=US&lang=en-US", raw=True, tries=2)
        return f, us_news(s["c"], (x or b"").decode("utf-8", "replace"), since)
    with ThreadPoolExecutor(4) as ex:
        U = list(ex.map(us, uni["us"]))
    out = {"updated": now.isoformat(timespec="seconds"), "at": today, "fin": {m: {s["c"]: r[0] for s, r in zip(uni[m], L) if r[0]} for m, L in (("kr", K), ("us", U))},
           "news": {m: {s["c"]: r[1] for s, r in zip(uni[m], L) if r[1]} for m, L in (("kr", K), ("us", U))}}
    got = {m: (sum(r[0] is not None for r in L), sum(r[1] is not None for r in L), len(L)) for m, L in (("kr", K), ("us", U))}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print("실적과 소식(실적, 소식, 모두):", got, "걸린 소식", {m: sum(map(len, v.values())) for m, v in out["news"].items()}, f"{time.time() - F.T0:.0f}초")
    if any(a < t * 0.6 or b < t * 0.6 for a, b, t in got.values()):
        raise SystemExit(f"못 받은 것이 많다 {got}")


if __name__ == "__main__":
    main()
