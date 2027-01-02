"""새 시스템이 날마다 쌓을 것 가운데 밖에서 받아야 하는 것(최종 설계 7절 1번, 2027-01-02) → data/daily_log.json

  inv: 외국인·연기금·사모의 순매수(억 원). {날짜: {"KOSPI": [외국인, 연기금, 사모], 종목코드: [...]}} 최근 열 거래일
       KRX 투자자별 순매수상위종목(MDCSTAT02401)은 주체 하나의 전 종목을 한 번에 준다. 하루에 세 번만 묻는다. 지수는 투자자별 거래실적(MDCSTAT02203)
       셋을 합치지 않는다(1/1 사용자). 목록에 없는 종목은 그날 그 주체가 사고팔지 않은 것이라 0이다
  est: 이익 전망의 평균·최저·최고. 국내 {종목: {회계연도: [평균, 최저, 최고]}} 영업이익 억 원(와이즈리포트. 최저·최고가 낡았으면 비운다), 미국 {종목: {회계연도 끝 달: [평균, 최저, 최고, 추정 수]}} 주당순이익 달러(야후)
       rev는 국내 다음 회계연도 전망의 변화 [해, 한 달 %, 석 달 %].
       eps는 국내 주당순이익 전망(원). 모양은 kr과 같다. 업사이드 계산에 쓴다
       올해와 내년 둘을 받는다. 해가 바뀌어도 같은 회계연도가 끊기지 않게 하려는 것이다
여기는 오늘 받은 것만 둔다. 쌓는 곳은 DB(v2_sets)이고 서버 함수 v2-sets가 이 파일을 읽어 넣는다.
하나를 못 받아도 나머지는 저장하고 실패(종료 코드 1)로 끝낸다. 못 받은 종목은 적지 않는다. 지난 값으로 메우지 않는다.

실행: python3 scanner/scan_log.py          날마다
      python3 scanner/scan_log.py back <파일>  처음 한 번. 지난 값(지수 수급 2015년부터, 종목 수급 60거래일, 국내 이익 전망 열두 달)을 파일에 쓴다
"""
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from scan_short import BASE, JSON_URL, req

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "daily_log.json"
KST = timezone(timedelta(hours=9))
REF = BASE + "/contents/MDC/MDI/mdiLoader/index.cmd"
WHO = {"9000": 1000, "6000": 100, "3100": 200}   # 외국인, 연기금, 사모와 장이 선 날 그 목록에 있어야 할 가장 적은 종목 수(12/30: 2,627, 509, 935)
INDEX = ("TRDVAL10", "TRDVAL7", "TRDVAL4")       # 지수 표에서 같은 셋의 칸
DAYS, AGAIN = 10, 3                              # 파일에 둘 거래일 수와 날마다 다시 받을 거래일 수


def won(s):
    return round(int(str(s).replace(",", "")) / 1e8, 1)


def krx(bld, **p):
    data = {"bld": "dbms/MDC/STAT/standard/" + bld, "locale": "ko_KR", "share": "1", "money": "1", "csvxls_isNo": "false", **p}
    j = json.loads(req(JSON_URL, data, referer=REF, ajax=True, retries=2, timeout=40))
    return next(v for v in j.values() if isinstance(v, list))


def stocks(ymd, codes, ask=krx):
    """{종목: [외국인, 연기금, 사모]}. 하나라도 목록이 모자라면 그날은 받지 못한 것이다"""
    got = []
    for who, least in WHO.items():
        rows = {r["ISU_SRT_CD"]: won(r["NETBID_TRDVAL"]) for r in ask("MDCSTAT02401", mktId="ALL", invstTpCd=who, strtDd=ymd, endDd=ymd)}
        if len(rows) < least:
            raise ValueError(f"{ymd} 주체 {who}: {len(rows)}종목뿐")
        got.append(rows)
        time.sleep(0.3)
    return {c: [g.get(c, 0.0) for g in got] for c in codes}


def index(a, b, ask=krx):
    rows = ask("MDCSTAT02203", inqTpCd="2", trdVolVal="2", askBid="3", mktId="STK", etf="", etn="", elw="", strtDd=a, endDd=b, detailView="1")
    return {r["TRD_DD"].replace("/", "-"): [won(r[k]) for k in INDEX] for r in rows}


def flows(have, days, codes, ask=krx):
    """파일에 있던 것에 모자란 날과 최근 사흘을 더한다. days는 코스피 일봉의 거래일"""
    out, bad = {}, []
    want = days[-DAYS:]
    try:
        ix = index(want[0].replace("-", ""), want[-1].replace("-", ""), ask)
    except Exception as e:
        ix, bad = {}, [f"지수: {type(e).__name__} {e}"]
    for d in want:
        old = have.get(d)
        new = old
        if not old or d in want[-AGAIN:]:
            try:
                new = {**(old or {}), **stocks(d.replace("-", ""), codes, ask)}
            except Exception as e:
                bad.append(f"{type(e).__name__} {e}")
        if d in ix:
            new = {**(new or {}), "KOSPI": ix[d]}
        elif not bad:
            bad.append(f"{d} 지수 값이 없다")
        if new:
            out[d] = new
    return out, bad


WISE = "https://navercomp.wisereport.co.kr/company/ajax/"
OLD = 45     # 최저·최고의 날짜가 이보다 오래됐으면 지금 값이 아니다


def kr_years(c, day, get, years):
    """(지금의 평균 {회계연도: 억 원}, 달마다의 [평균, 최저, 최고] {회계연도: {날짜: [...]}}). 답을 못 받으면 None
    평균은 해마다의 전망 표(flag=2)에서, 최저·최고는 추이 표(cF5002)에서 받는다. 추이 표는 그 회계연도가 시작되면 갱신이 멈춘다(1/2 확인: 2026년 것은 2026-01-02가 끝)"""
    ref = "https://navercomp.wisereport.co.kr/v2/company/c1050001.aspx?cmp_cd=" + c
    t = get(f"{WISE}c1050001_data.aspx?flag=2&cmp_cd={c}&finGubun=MAIN&frq=0&sDT={day}&chartType=svg", ref=ref, tries=2, timeout=8)
    if t is None:
        return None
    now, eps = {}, {}
    for r in t.get("JsonData") or []:
        for k, D in (("OP", now), ("EPS", eps)):
            try:
                if r["YYMM"].endswith("(E)") and float(r[k].replace(",", "")):
                    D[r["YYMM"][:4]] = float(r[k].replace(",", ""))
            except (KeyError, AttributeError, ValueError):
                pass
    past, pe = {}, {}
    for y in years if now else ():
        j = get(f"{WISE}cF5002.aspx?cmp_cd={c}&dt={day}&yymm={y}12&frq=Y&acc_cd=121500&fingubun=MAIN&chartType=svg", ref=ref, tries=2, timeout=8)
        for k, D in (("chart2", past), ("chart1", pe)):
            try:
                b = json.loads(j[k])
                D[str(y)] = {d.replace("/", "-"): [a, *m] for d, a, m in zip(b["categories"], b["avg"], b["min_max"]) if good(a, m)}
            except (KeyError, TypeError, ValueError):
                pass
    return now, past, eps, pe


def kr_rev(c, day, now, get):
    """다음 회계연도 영업이익 전망의 한 달·석 달 변화 %. 다음 해 = 실적이 아직 안 나온 첫 해의 그다음 해(1~3월에는 지난해 실적이 아직이라 올해다). 해가 바뀌어도 같은 해를 잇는다"""
    Y = sorted(now)
    if len(Y) < 2:
        return None
    j = get(f"{WISE}cF5001.aspx?cmp_cd={c}&dt={day}&yymm={Y[1]}12&frq=Y&acc_cd=121500&fingubun=MAIN&chartType=svg", ref="https://navercomp.wisereport.co.kr/", tries=2, timeout=8)
    try:
        b = json.loads(j["chart2"])
        L = sorted((d.replace("/", "-"), v) for d, v in zip(b["categories"], b["select_item"]) if isinstance(v, (int, float)) and v)
    except (KeyError, TypeError, ValueError):
        return None
    t = date.fromisoformat(f"{day[:4]}-{day[4:6]}-{day[6:]}")

    def ago(n):
        e = (t - timedelta(days=n)).isoformat()
        P = [v for d, v in L if d <= e]
        return round((now[Y[1]] / P[-1] - 1) * 100, 1) if P and P[-1] > 0 else None
    return [Y[1], ago(30), ago(91)]


def kr_now(g, today):
    """{회계연도: [평균, 최저, 최고]}. 최저·최고가 낡았거나 평균과 어긋나면 비운다"""
    now, past = g[:2]
    edge = (date.fromisoformat(today) - timedelta(days=OLD)).isoformat()
    out = {}
    for y, a in now.items():
        L = past.get(y) or {}
        v = L[max(L)][1:] if L and max(L) >= edge else None
        out[y] = [a, *v] if v and good(a, v) else [a, None, None]
    return out


def good(a, m):
    """평균이 최저와 최고 사이에 있는 온전한 값인가"""
    return all(isinstance(x, (int, float)) for x in (a, *(m or [None]))) and len(m) == 2 and a != 0 and m[0] <= a + 0.01 and a <= m[1] + 0.01


def us_years(j):
    """야후 답에서 올해(0y)와 내년(+1y)"""
    out = {}
    for x in j["quoteSummary"]["result"][0]["earningsTrend"]["trend"]:
        e = x.get("earningsEstimate") or {}
        v = [(e.get(k) or {}).get("raw") for k in ("avg", "low", "high", "numberOfAnalysts")]
        if x.get("period") in ("0y", "+1y") and x.get("endDate") and good(v[0], v[1:3]):
            out[x["endDate"][:7]] = v
    return out


def estimates(uni, today):
    import scan_fish as F
    day, years, bad = today.replace("-", ""), (int(today[:4]), int(today[:4]) + 1), []
    with ThreadPoolExecutor(4) as ex:
        got = list(ex.map(lambda s: kr_years(s["c"], day, F.get, years), uni["kr"]))
        rev = list(ex.map(lambda z: kr_rev(z[0]["c"], day, z[1][0], F.get) if z[1] else None, zip(uni["kr"], got)))
    kr = {s["c"]: v for s, g in zip(uni["kr"], got) if g and (v := kr_now(g, today))}
    eps = {s["c"]: v for s, g in zip(uni["kr"], got) if g and len(g) > 2 and (v := kr_now(g[2:], today))}
    miss = sum(g is None for g in got)
    if miss:
        bad.append(f"국내 이익 전망 {miss}종목 못 받음")
    F.get("https://fc.yahoo.com", raw=True, tries=1)
    crumb = (F.get("https://query1.finance.yahoo.com/v1/test/getcrumb", raw=True) or b"").decode()
    us = {}
    if crumb and "<" not in crumb:
        def one(s):
            try:
                return us_years(F.get(f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{s['c']}?modules=earningsTrend&crumb={crumb}", tries=2))
            except (KeyError, TypeError, IndexError):
                return None
        with ThreadPoolExecutor(4) as ex:
            us = {s["c"]: v for s, v in zip(uni["us"], ex.map(one, uni["us"])) if v}
    if len(us) < len(uni["us"]) * 0.7:
        bad.append(f"미국 이익 전망 {len(us)}종목만 받음")
    return {"at": today, "kr": kr, "us": us, "eps": eps, "rev": {s["c"]: r for s, r in zip(uni["kr"], rev) if r}}, bad, got


def main():
    today = datetime.now(KST).strftime("%Y-%m-%d")
    uni = json.loads((ROOT / "scanner" / "fish_universe.json").read_text())
    days = [r[0] for r in json.loads((ROOT / "data" / "kospi_chart.json").read_text())["day"]]
    codes = [s["c"] for s in uni["kr"]]
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    inv, bad = flows(old.get("inv") or {}, days, codes)
    est, bad2, _ = estimates(uni, today)
    if not est["kr"] and not est["us"]:
        est = old.get("est") or est       # 받은 날(at)이 함께 남으므로 오늘 값으로 잘못 쌓이지 않는다
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps({"updated": datetime.now(KST).isoformat(timespec="seconds"), "inv": inv, "est": est}, ensure_ascii=False, separators=(",", ":")))
    tmp.replace(OUT)
    print(f"수급 {len(inv)}일(마지막 {max(inv, default='없음')}), 이익 전망 국내 {len(est['kr'])}, 미국 {len(est['us'])}종목")
    if bad + bad2:
        raise SystemExit("못 받은 것: " + "; ".join(map(str, bad + bad2))[:600])


def back(path):
    today = datetime.now(KST).strftime("%Y-%m-%d")
    uni = json.loads((ROOT / "scanner" / "fish_universe.json").read_text())
    days = [r[0] for r in json.loads((ROOT / "data" / "kospi_chart.json").read_text())["day"]]
    codes, inv = [s["c"] for s in uni["kr"]], {}
    a = date(2015, 1, 1)
    while a <= date.today():
        b = min(a + timedelta(days=180), date.today())
        for d, v in index(a.strftime("%Y%m%d"), b.strftime("%Y%m%d")).items():
            inv[d] = {"KOSPI": v}
        a = b + timedelta(days=1)
        time.sleep(0.3)
    for d in days[-60:]:
        inv[d].update(stocks(d.replace("-", ""), codes))
    est = {}
    for s, g in zip(uni["kr"], estimates(uni, today)[2]):
        for y, L in (g[1] if g else {}).items():
            for d, v in L.items():
                est.setdefault(d, {}).setdefault(s["c"], {})[y] = v
    Path(path).write_text(json.dumps({"inv": inv, "est": est}, separators=(",", ":")))
    print(f"지난 값: 수급 {len(inv)}일({min(inv)}부터), 이익 전망 {len(est)}달")


if __name__ == "__main__":
    back(sys.argv[2]) if sys.argv[1:2] == ["back"] else main()
