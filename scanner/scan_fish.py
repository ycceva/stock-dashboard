"""어장 자료 수집 (4 종목과 섹터 탭 1층 '어장'. 시안 docs/구성안/2026-12-10_어장_시안.html, 사용자 12/10 확정).

종목을 물고기로, 세 축에 띄운다. 여기서는 주가로 계산하는 두 축(차트, 수급)과 이익 컨센서스, 주봉 캔들을 받는다.
핫이슈(섹터 판단, 리포트, 채널 언급)와 팔딱(기세)은 Supabase 자료가 필요해 화면(fish-core.js)이 계산한다.

  차트(수심) 0~100: 일봉 5일선/20일선 간격(±8%면 거의 끝)과 주봉 5주선/20주선 간격(±15%)을 반씩. 50이 중립.
       상장 20거래일 전 종목은 20일선 대신 상장 뒤 평균선, 주봉 대신 상장 뒤 수익률(±30%).
  수급(가로) 0~100: 국내는 외국인+기관 순매수 금액 ÷ 시총(최근 20거래일 ±1%, 5거래일 ±0.5%를 반씩).
       네이버 모바일 trend(외국인, 기관 합계). KRX 외국인+연기금+사모펀드 합계로 바꾸는 것은 다음 일(맥에 KRX 계정이 없어 깃허브에서 시험).
       미국은 투자자별 자료가 없어 오른 날 거래대금 − 내린 날 거래대금을 거래대금 합으로 나눈 값(20거래일 ±0.35, 5거래일 ±0.5).
  5일 전 값(x5, y5): 5거래일 전까지의 자료로 같은 계산. 팔딱과 '5일 전 자리' 점선에 쓴다.
  이익 컨센서스: 국내는 와이즈리포트 다음 해 영업이익 추정 추이(월말 점), 미국은 Yahoo 다음 회계연도 EPS 추정(지금, 7, 30, 90일 전).
       m1, m3 = 지금 대비 1개월, 3개월 변화(%). p1, p3 = 5일 전 시점의 같은 값.
  종목 뉴스(국내만, 사용자 12/10 요청 '핫이슈가 주간이면 늦다'): 네이버 종목 뉴스에서 제목에 종목 이름이 든 기사만 센다
       (시장 전체 기사도 종목마다 붙어서). n = 최근 24시간 건수, base = 이틀 전부터 20일 하루 평균(h에 3일 이상 쌓였을 때),
       n5와 base5 = 5거래일 전 날의 같은 값. h = 날짜별 건수(지난 fish.json과 합쳐 25일).
       t = 최근 24시간 제목 셋(투자의견 예약이 호재와 악재를 가린다). 가점 계산은 fish-core.js.

들고 남(사용자 12/10 확정):
  - 시총 3000억 이상이면 들어오고, 이미 있던 종목은 2500억 아래로 2주(14일) 머물러야 빠진다. low = 2500억 아래로 내려간 첫날.
  - 신규 상장은 20거래일부터. 그 전이라도 5거래일이 지났고 차트와 수급이 모두 65 이상이면 먼저 넣는다.
  - 내 관심종목은 시총과 상관없이 보인다(화면이 follow로 정함). 그래서 명단의 모든 종목을 받고 in으로만 가른다.
  - 점수가 나쁘다고 빠지지 않는다(바닥으로 가라앉을 뿐). 상장폐지나 거래정지로 자료가 끊기면 지난 값을 7일까지만 쓴다.
명단: scanner/fish_universe.json(섹터 분류는 Claude 판단, 매달 점검). 국내 시총은 data/weekly.json(이 작업 앞 단계).
결과: data/fish.json(점수), data/fish_wk.json(주봉 60주 캔들, '주봉 차트 보기' 창에서만 읽음),
     data/fish_day.json(하루 종가 130거래일까지와 SPY, 투자의견 채점 review-core.js가 읽음).
국내 종가는 KRX 정규장 값이다(krx_close.py). 네이버 일봉 종가에는 저녁 8시까지의 시간외 거래가 들어 있다. fish_day.json의 kr.krx가 정규장 값인 날이다.
장중(15:50 전)에 돌리면 국내 오늘 일봉과 수급은 잠정이라 쓰지 않는다.
.github/workflows/collect.yml에서 돈다. 파이썬 기본 기능만 쓴다.

실행: python3 scanner/scan_fish.py (이익 컨센서스를 못 받은 국내 종목만 다시: --cons)
"""
import html
import http.cookiejar
import json
import math
import re
import statistics
import sys
import time
import threading
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
from datetime import datetime, timedelta, timezone
from pathlib import Path

import est_log
import krx_close

ROOT = Path(__file__).resolve().parent.parent
UNI = ROOT / "scanner" / "fish_universe.json"
WEEKLY = ROOT / "data" / "weekly.json"
OUT = ROOT / "data" / "fish.json"
OUT_WK = ROOT / "data" / "fish_wk.json"
OUT_DAY = ROOT / "data" / "fish_day.json"
TAB_N = 130   # 하루 종가 표에 남기는 길이. 20거래일 예측을 몇 달 늦게 열어도 채점할 수 있게 한다
DAY_N = 45   # 채점은 최근 4주를 본다. 기준이 될 앞날과 휴장을 넉넉히 넣은 길이
KST = timezone(timedelta(hours=9))
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
CAP_IN, CAP_OUT, OUT_DAYS = 3000, 2500, 14   # 억 원, 2500억 아래로 머문 날 수
NEW_MIN, NEW_FULL, NEW_BAR = 5, 20, 65
STALE_DAYS = 7

WORKERS = 6   # 국내 종목을 동시에 받는 수(12/10 깃허브 서버에서 한 종목 20초, 166종목 58분이 걸려서)
T0 = time.time()
CONS_BREAK = 12   # 와이즈리포트가 이만큼 잇따라 답이 없으면 나머지는 건너뛴다(12/26 한 번에 18분 걸림). 빠진 종목은 수집 끝에 --cons로 다시 받는다
CONS_BAD = [0]
STAT, STAT_LOCK = {}, threading.Lock()   # 주소별 걸린 시간과 실패 수(느린 곳 찾기)
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def get(url, ref=None, raw=False, enc=None, tries=3, timeout=25):
    h = {"User-Agent": UA}
    if ref:
        h["Referer"] = ref
    u = urlparse(url)
    host = u.netloc + "/" + "/".join(x for x in u.path.strip("/").split("/")[:4] if x and not re.search(r"\d|^[A-Z.\-]+$", x))
    t0, ok = time.time(), None
    for i in range(tries):
        try:
            with op.open(urllib.request.Request(url, headers=h), timeout=timeout) as r:
                b = r.read()
                ok = b if raw else (b.decode(enc, "replace") if enc else json.loads(b))
                break
        except Exception:
            time.sleep(1 + i)
    with STAT_LOCK:
        st = STAT.setdefault(host, [0, 0.0, 0])
        st[0] += 1; st[1] += time.time() - t0; st[2] += ok is None
    return ok


def clamp(v, a=0.0, b=100.0):
    return max(a, min(b, v))


def ma(a, n):
    a = a[-n:]
    return sum(a) / len(a)


def r1(v):
    return None if v is None else round(v, 1)


# ---------- 축 계산 ----------
def chart(dc, wk):
    gD = (ma(dc, 5) / ma(dc, 20) - 1) * 100
    if len(dc) < NEW_FULL:
        gW = (dc[-1] / dc[0] - 1) * 100
        return clamp(50 + 25 * math.tanh(gD / 8) + 25 * math.tanh(gW / 30)), gD, gW
    gW = (ma(wk, 5) / ma(wk, 20) - 1) * 100
    return clamp(50 + 25 * math.tanh(gD / 8) + 25 * math.tanh(gW / 15)), gD, gW


def chart_word(gD, gW, new):
    if new:
        return "상장 뒤 오름" if gW > 0 else "상장 뒤 내림"
    if gD > 0 and gW > 0:
        return "상승 추세"
    if gD > 0:
        return "반등 중, 주봉은 아직 아래"
    if gW > 0:
        return "주봉은 위, 단기 숨 고르기"
    return "하락 추세"


def flow_word(r20, r5):
    if r20 > 0 and r5 > 0:
        return "들어오는 중"
    if r20 < 0 and r5 < 0:
        return "빠지는 중"
    if r5 > 0:
        return "막 들어오기 시작"
    return "들어오다 멈춤"


def eok(v):
    s = "+" if v > 0 else "−" if v < 0 else ""
    v = abs(v)
    return f"{s}{v/10000:.2f}조" if v >= 10000 else f"{s}{v:,.0f}억"


def flow_kr(fl, cap, label="최근 20거래일"):
    amt = [((x["f"] + x["o"]) * x["c"]) / 1e8 for x in fl]
    f20 = sum(x["f"] * x["c"] for x in fl[-20:]) / 1e8
    o20 = sum(x["o"] * x["c"] for x in fl[-20:]) / 1e8
    n20, n5 = sum(amt[-20:]), sum(amt[-5:])
    r20, r5 = n20 / cap * 100, n5 / cap * 100
    Y = clamp(50 + 25 * math.tanh(r20 / 1.0) + 25 * math.tanh(r5 / 0.5))
    streak = 0
    for v in reversed(amt):
        if v != 0 and (v > 0) == (amt[-1] > 0):
            streak += 1
        else:
            break
    streak = streak if amt[-1] > 0 else -streak
    txt = [f"{label} 외국인 {eok(f20)}, 기관 {eok(o20)} (시총의 {r20:+.2f}%)",
           f"최근 5거래일 {eok(n5)}" + (f" · {abs(streak)}일 연속 순{'매수' if streak > 0 else '매도'}" if streak else "")]
    return Y, flow_word(r20, r5), txt


def flow_us(day, label="최근 20거래일"):
    sg = []
    for a, b in zip(day[:-1], day[1:]):
        v = (b[5] or 0) * b[4]
        sg.append(v if b[4] > a[4] else -v if b[4] < a[4] else 0)
    r20 = sum(sg[-20:]) / (sum(abs(x) for x in sg[-20:]) or 1)
    r5 = sum(sg[-5:]) / (sum(abs(x) for x in sg[-5:]) or 1)
    Y = clamp(50 + 25 * math.tanh(r20 / 0.35) + 25 * math.tanh(r5 / 0.5))
    up20 = sum(1 for x in sg[-20:] if x > 0)
    txt = [f"{label} 거래대금의 {abs(r20)*100:.0f}%가 {'오른' if r20 >= 0 else '내린'} 날 쪽에 실림 (오른 날 {up20}일)",
           f"최근 5거래일 {abs(r5)*100:.0f}% {'오른' if r5 >= 0 else '내린'} 날 쪽 · 투자자별 자료가 없어 거래대금 방향으로 대신"]
    return Y, flow_word(r20, r5), txt


def weekly_candles(day):
    out, last = [], None
    for d in day:
        k = datetime.strptime(d[0], "%Y%m%d").isocalendar()[:2]
        if k != last:
            out.append([d[0], d[1], d[2], d[3], d[4], d[5] or 0]); last = k
        else:
            w = out[-1]
            w[0] = d[0]; w[2] = max(w[2], d[2]); w[3] = min(w[3], d[3]); w[4] = d[4]; w[5] += d[5] or 0
    return out


def candles(rows, kr, n=60):
    return [[w[0][2:], *(int(v) if kr else round(v, 2) for v in w[1:5]), int(w[5] or 0)] for w in rows[-n:]]


def pct(new, old):
    if new is None or old is None or old == 0:
        return None
    return round((new - old) / abs(old) * 100, 1)


def cons_kr(c, upto=None):
    if not c:
        return None, None
    pts = [(datetime.strptime(d, "%Y/%m/%d"), v) for d, v in zip(c["d"], c["v"]) if v]
    if upto:
        pts = [p for p in pts if p[0] <= upto]
    if len(pts) < 2:
        return None, None
    last_d, last_v = pts[-1]

    def ago(days):
        old = [v for d, v in pts if d <= last_d - timedelta(days=days)]
        return pct(last_v, old[-1]) if old else None
    return ago(28), ago(85)


# ---------- 받기 ----------
def day_table(px, prev, n=DAY_N):
    """{종목: [[YYYYMMDD, 시, 고, 저, 종, 량]]} → {"d": [날짜], "c": {종목: [종가]}}. 이번에 못 받은 종목과, 이번에 받은 것보다 앞선 날은 지난 표의 값을 쓴다.
    그사이 분할이 있었으면(겹치는 날의 값이 한꺼번에 달라짐) 앞선 날도 그 배수로 고친다. 그러지 않으면 한 종목 안에서 앞뒤 값의 자가 달라진다.
    겹치는 날이 셋이 안 되어 분할인지 알 수 없으면 앞선 날을 버린다(틀린 수익률보다 모르는 것이 낫다)"""
    M = {c: {d: x for d, x in zip(prev.get("d", []), v) if x is not None} for c, v in prev.get("c", {}).items()}
    for c, day in px.items():
        new = {d[0]: round(d[4], 2) for d in day}
        old, first = M.get(c, {}), min(new, default="")
        r = [new[d] / v for d, v in old.items() if new.get(d) and v]
        f = statistics.median(r) if len(r) >= 3 else 1 if r and all(abs(x - 1) < krx_close.SPLIT for x in r) else None
        f = 1 if f and abs(f - 1) < krx_close.SPLIT else f
        M[c] = {**({d: round(v * f, 2) for d, v in old.items() if d < first} if f else {}), **new}
    dates = sorted({d for m in M.values() for d, v in m.items() if v is not None})[-n:]
    C = {c: [m.get(d) for d in dates] for c, m in M.items()}
    return {"d": dates, "c": {c: v for c, v in C.items() if any(x is not None for x in v)}}


def fchart(code, tf, n):
    t = get(f"https://fchart.stock.naver.com/sise.nhn?symbol={code}&timeframe={tf}&count={n}&requestType=0", enc="euc-kr") or ""
    return [[d[0]] + [float(v) for v in d[1:]] for d in (x.split("|") for x in re.findall(r'data="([^"]+)"', t))]


def regular(got, prev, weekly, codes=()):
    """국내 일봉과 주봉의 종가를 정규장 값으로 바꾼다. got은 (받은 것, 오류) 목록, prev는 지난 fish_day.json의 kr, codes는 명단의 종목.
    정규장 값을 받은 날짜 krx와, 그 날짜인데도 정규장 값이 없는 종목 odd {종목: [날짜]}를 돌려준다. 값이 정규장 것인지는 둘을 함께 봐야 안다.
    일봉은 새 날만 KRX에서 받고 지난 날은 쌓인 값을 쓴다. 최근 닷새 안에 빠진 종목이 있으면 그날을 다시 묻는다. 주봉은 앞 단계(scan_golden_cross.py)가 바꿔 둔 값을 쓴다"""
    days = sorted({d[0] for r, _ in got if r for d in r[1]})   # 받은 날 모두. 일부만 고치면 나머지는 네이버 값으로 덮이는데 정규장 표시는 남는다
    was_krx, odd = set(prev.get("krx", [])), {c: set(v) for c, v in prev.get("odd", {}).items()}
    lack = [d for d in reversed(days[-DAY_N:]) if d not in was_krx]
    again = [d for d in reversed(days[-5:]) if d in was_krx and any(d in v for v in odd.values())]
    new = krx_close.fetch((lack + again)[:5])
    krx = sorted(was_krx | set(new))
    was = {c: {d: x for d, x in zip(prev.get("d", []), v) if x is not None and d in was_krx and d not in odd.get(c, ())} for c, v in prev.get("c", {}).items()}
    wk = {s["c"]: {d: v for d, v in zip(weekly.get("dates", []), s["p"]) if d in weekly.get("krx", []) and v} for s in weekly.get("stocks", [])}
    # 이번에 일봉을 못 받은 종목은 새 날의 값을 확인하지 못했다. 표에 남은 네이버 값이 정규장 값으로 읽히지 않게 먼저 모두 적어 두고, 받은 종목만 one이 지운다
    for c in {*prev.get("c", {}), *codes}:
        odd.setdefault(c, set()).update(d for d in new if d not in was_krx)

    def put(rows, P):
        for x in rows:
            if x[0] in P:
                x[4] = float(P[x[0]]); x[2] = max(x[2], x[4]); x[3] = min(x[3], x[4])

    def one(code, r):
        nv = {d[0]: d[4] for d in r[1]}
        P = krx_close.regular(nv, was.get(code, {}), {d: m[code] for d, m in new.items() if code in m}, days[-1])
        put(r[1], P)
        odd[code] = {d for d in nv if d in krx and d not in P} | {d for d in odd.get(code, ()) if d not in nv}
        W = krx_close.carry({w[0]: w[4] for w in r[2]}, wk.get(code, {}))
        if r[2] and r[2][-1][0] in P:
            W[r[2][-1][0]] = P[r[2][-1][0]]
        put(r[2], W)
    return krx, odd, one


def num(s):
    return int(str(s).replace(",", "").replace("+", "") or 0)


def as_num(x):
    """숫자로. 비었거나 글자면 None"""
    try:
        v = float(str(x).replace(",", ""))
    except ValueError:
        return None
    return v if math.isfinite(v) else None


def cons_raw(c, today, cyear):
    """(답을 받았나, 이익 추정 추이). 답은 왔는데 추정이 없는 종목은 (True, None)"""
    if CONS_BAD[0] >= CONS_BREAK:
        return False, None
    j = get(f"https://navercomp.wisereport.co.kr/company/ajax/cF5001.aspx?cmp_cd={c}&dt={today}&yymm={cyear + 1}12&frq=Y&acc_cd=121500&fingubun=MAIN&chartType=svg",
            ref="https://navercomp.wisereport.co.kr/", tries=1, timeout=8)
    with STAT_LOCK:
        CONS_BAD[0] = CONS_BAD[0] + 1 if j is None else 0
    if j is None:
        return False, None
    try:
        c2 = json.loads(j["chart2"])
        return True, {"d": c2["categories"], "v": [as_num(x) for x in c2["select_item"]]}
    except Exception:
        return True, None


def cons_rec(cons, d5):
    m1, m3 = cons_kr(cons)
    p1, p3 = cons_kr(cons, datetime.strptime(d5, "%Y%m%d"))
    return {"m1": m1, "m3": m3, "p1": p1, "p3": p3}


def est_kr(c, cons, year):
    """쌓을 줄: (나라, 종목, 회계연도, 지금 전망)"""
    v = (cons or {}).get("v") or [None]
    return ("kr", c, year + 1, as_num(v[-1]) or None)   # 마지막 칸이 비었거나 0이면 오늘은 모르는 것이다. 지난달 값을 오늘 값으로 적지 않는다


def save_est(rows, today):
    """이익 전망 쌓기. 실패해도 어장 저장을 막지 않는다"""
    try:
        print("이익 전망 쌓음", est_log.save(rows, today), "줄 바뀜", flush=True)
    except Exception as e:
        print("이익 전망 쌓기 실패", type(e).__name__, e, flush=True)


def refill_cons():
    """오늘 답을 못 받은 국내 종목의 이익 컨센서스만 다시 받는다. 하나도 못 받으면 실패로 끝낸다"""
    now = datetime.now(KST)
    today = now.strftime("%Y%m%d")
    data = json.loads(OUT.read_text())
    todo = [f for f in data["kr"]["fish"] if f.get("consAt") != today]
    with ThreadPoolExecutor(3) as ex:
        got = list(ex.map(lambda f: cons_raw(f["c"], today, now.year), todo))
    n = 0
    for f, (ok, cons) in zip(todo, got):
        if ok:
            f["cons"], f["consAt"] = cons_rec(cons, f["d5"]), today
            n += 1
    print(f"이익 컨센서스 다시 받기: {len(todo)}종목 중 {n}종목 받음")
    save_est([est_kr(f["c"], cons, now.year) for f, (ok, cons) in zip(todo, got) if ok], today)
    if n:
        OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    if n < len(todo):
        raise SystemExit("timed out: 와이즈리포트가 일부 종목에 답하지 않음")


def kr_raw(s, today, intraday, cyear):
    day = fchart(s["c"], "day", 80)
    week = fchart(s["c"], "week", 60)
    tr = get(f"https://m.stock.naver.com/api/stock/{s['c']}/trend?pageSize=30") or []
    flow = [{"d": t["bizdate"], "f": num(t["foreignerPureBuyQuant"]), "o": num(t["organPureBuyQuant"]), "c": num(t["closePrice"])} for t in tr][::-1]
    if intraday:
        day = [d for d in day if d[0] != today]
        flow = [x for x in flow if x["d"] != today]
    return day, week, flow, cons_raw(s["c"], today, cyear)


def mend_us(day, dates, vols, b):
    """Yahoo 일봉은 최근 하루 이틀의 종가가 비어 올 때가 있다(12/24: 12/22가 빠져 엔비디아 +4.4%가 −0.4%로 나옴).
    마지막 날과 그 앞날이 비었으면 네이버 종가와 전일 대비로 메우고, 그날 등락은 네이버 값을 돌려준다(날짜가 다르면 None)."""
    try:
        d = b["localTradedAt"][:10].replace("-", "")
        px, diff, chg = (float(str(b[k]).replace(",", "")) for k in ("closePrice", "compareToPreviousClosePrice", "fluctuationsRatio"))
    except (KeyError, TypeError, ValueError):
        return None
    if d in dates:
        i, have = dates.index(d), {x[0] for x in day}
        for k, v in ((i - 1, round(px - diff, 4)), (i, px)):
            if k >= 0 and dates[k] not in have:
                day.append([dates[k], v, v, v, v, vols[k] or 0])
        day.sort(key=lambda x: x[0])
    return chg if day and day[-1][0] == d else None


def us_rows(r):
    q = r["indicators"]["quote"][0]
    return [[time.strftime("%Y%m%d", time.gmtime(t)), o, h, l, c, v]
            for t, o, h, l, c, v in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"], q["volume"]) if c is not None and o is not None]


def us_raw(s, crumb):
    j = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{s['c']}?range=1y&interval=1d")
    r = j["chart"]["result"][0]
    q = r["indicators"]["quote"][0]
    day = us_rows(r)
    b = get(f"https://api.stock.naver.com/stock/{s['rc']}/basic") or {}
    chg = mend_us(day, [time.strftime("%Y%m%d", time.gmtime(t)) for t in r["timestamp"]], q["volume"], b)
    cons = None
    if crumb:
        t = get(f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{s['c']}?modules=earningsTrend&crumb={crumb}")
        try:
            tr = {x["period"]: x for x in t["quoteSummary"]["result"][0]["earningsTrend"]["trend"]}["+1y"]["epsTrend"]
            cons = {k: (tr.get(k) or {}).get("raw") for k in ("current", "7daysAgo", "30daysAgo", "90daysAgo")}
            cons["fy"] = str({x["period"]: x for x in t["quoteSummary"]["result"][0]["earningsTrend"]["trend"]}["+1y"].get("endDate") or "")[:7]
            if cons["current"] is None:
                cons = None
        except Exception:
            pass
    cap = int(float(b.get("marketValueKrwRaw") or 0) / 1e8)
    return day, cons, cap, b.get("stockName") or s["n"], chg


def name_re(s):
    """기사 제목에서 종목을 찾는 식. 짧은 영문 이름(LS, KT)은 다른 낱말 속에 든 것을 뺀다. al은 다른 이름(LS일렉트릭 등)."""
    alts = []
    for n in [s["n"], *s.get("al", [])]:
        if re.fullmatch(r"[A-Za-z]{1,3}", n):
            alts.append(rf"(?<![A-Za-z]){n}(?![ A-Za-z&가-힣])")
        else:
            alts.append(re.escape(n).replace(r"\ ", r"\s*"))
    return re.compile("|".join(alts))


def news_kr(s, now, d5, prev_h):
    """제목에 종목 이름이 든 네이버 종목 뉴스. 21일을 덮거나 세 쪽(150건)까지 받는다.
    h = 날짜별 건수(받은 기사가 하루를 다 덮은 날만, 지난 기록과 합쳐 25일). 기사가 많은 종목은 한 번에 며칠을 못 덮어 h가 쌓여야 평소 건수가 나온다."""
    pat = name_re(s)
    items, oldest = [], now
    for page in (1, 2, 3):
        g = get(f"https://m.stock.naver.com/api/news/stock/{s['c']}?pageSize=50&page={page}") or []
        got = [i for grp in g for i in grp.get("items", [])]
        for i in got:
            try:
                t = datetime.strptime(i["datetime"], "%Y%m%d%H%M").replace(tzinfo=KST)
            except Exception:
                continue
            oldest = min(oldest, t)
            title = html.unescape(i.get("titleFull") or i.get("title") or "")
            if pat.search(title):
                items.append((t, title))
        if len(got) < 50:
            oldest = now - timedelta(days=60)  # 더 없음: 받은 기간 전체를 다 덮은 것
            break
        if oldest < now - timedelta(days=21):
            break
    h = {k: v for k, v in (prev_h or {}).items() if k >= (now - timedelta(days=25)).strftime("%Y%m%d")}
    day0 = now.replace(hour=0, minute=0, second=0, microsecond=0)
    for k in range(1, 22):
        ds = day0 - timedelta(days=k)
        if ds < oldest:
            break
        h[ds.strftime("%Y%m%d")] = sum(1 for t, _ in items if ds <= t < ds + timedelta(days=1))

    def base(end_day):
        """end_day 이틀 전부터 20일 하루 평균(3일 이상 있을 때만)"""
        e = datetime.strptime(end_day, "%Y%m%d")
        v = [h[d] for d in ((e - timedelta(days=k)).strftime("%Y%m%d") for k in range(2, 22)) if d in h]
        return round(sum(v) / len(v), 2) if len(v) >= 3 else None
    n = sum(1 for t, _ in items if t >= now - timedelta(hours=24))
    t = [f"{x[0].strftime('%m/%d %H:%M')} {x[1]}" for x in sorted(items, reverse=True) if x[0] >= now - timedelta(hours=24)][:3]
    return {"n": n, "base": base(now.strftime("%Y%m%d")), "n5": h.get(d5), "base5": base(d5), "t": t, "h": dict(sorted(h.items()))}


# ---------- 한 종목 ----------
def score(day, wk, flow_fn, cap_for_flow, cons):
    """day: [[날짜, 시, 고, 저, 종, 거래량]], wk: 주봉 종가. flow_fn(잘린 자료) → (Y, 말, 글)"""
    dc = [d[4] for d in day]
    vol = [d[5] or 0 for d in day]
    new = len(dc) if len(dc) < NEW_FULL else 0
    X, gD, gW = chart(dc, wk)
    X5 = chart(dc[:-5], wk[:-1])[0] if len(dc) - 5 >= NEW_MIN else X
    Y, fw, ftxt = flow_fn(0)
    Y5 = flow_fn(5)[0]
    vr = vol[-1] / ((sum(vol[-21:-1]) / len(vol[-21:-1])) or 1) if len(vol) > 1 else 1
    chg = (dc[-1] / dc[-2] - 1) * 100 if len(dc) > 1 else 0
    return {"x": r1(X), "y": r1(Y), "x5": r1(X5), "y5": r1(Y5), "gD": r1(gD), "gW": r1(gW), "cw": chart_word(gD, gW, new),
            "fw": fw, "ftxt": ftxt, "vr": r1(vr), "chg": r1(chg), "px": dc[-1], "new": new, "d5": day[-6][0] if len(day) > 5 else day[0][0]}


def member(prev, cap, today_dt, sc):
    """(어장에 넣나, low 날짜). prev = 지난 기록(없으면 None)"""
    young_ok = not sc["new"] or min(sc["x"], sc["y"]) >= NEW_BAR
    was_in = bool(prev and prev.get("in"))
    low = None
    if cap >= CAP_IN:
        cap_ok = True
    elif was_in and cap >= CAP_OUT:
        cap_ok = True
    elif was_in:
        low = (prev.get("low") or today_dt.strftime("%Y%m%d"))
        cap_ok = (today_dt - datetime.strptime(low, "%Y%m%d").replace(tzinfo=KST)).days < OUT_DAYS
    else:
        cap_ok = False
    return cap_ok and young_ok, low


def main():
    global T0
    T0 = time.time()
    now = datetime.now(KST)
    today = now.strftime("%Y%m%d")
    intraday = now.weekday() < 5 and (now.hour, now.minute) < (15, 50)
    uni = json.loads(UNI.read_text())
    weekly = json.loads(WEEKLY.read_text()) if WEEKLY.exists() else {"stocks": []}
    capkr = {s["c"]: s["cap"] for s in weekly.get("stocks", [])}
    prev = json.loads(OUT.read_text()) if OUT.exists() else {}
    prevwk = json.loads(OUT_WK.read_text()) if OUT_WK.exists() else {}
    prevday = json.loads(OUT_DAY.read_text()) if OUT_DAY.exists() else {}
    px = {"kr": {}, "us": {}}
    est = []
    pk = {m: {x["c"]: x for x in prev.get(m, {}).get("fish", [])} for m in ("kr", "us")}
    out = {"updated": now.isoformat(timespec="seconds"), "intraday": intraday}
    wkout = {"kr": {}, "us": {}}
    fails = {"kr": [], "us": []}

    # 국내: 받기는 동시에, 고르기는 명단 순서대로
    def fetch_kr(s):
        cap = capkr.get(s["c"])
        if cap is None:
            raise ValueError("시총 없음(weekly.json 밖)")
        day, week, flow, cons = kr_raw(s, today, intraday, now.year)
        if len(day) < NEW_MIN or len(flow) < NEW_MIN:
            raise ValueError(f"자료 모자람 {len(day)}일")
        return cap, day, week, flow, cons

    def safe(fn, s):
        try:
            return fn(s), None
        except Exception as e:
            return None, e
    with ThreadPoolExecutor(WORKERS) as ex:
        got = list(ex.map(lambda s: safe(fetch_kr, s), uni["kr"]))
    krx, odd, fix = regular(got, prevday.get("kr", {}), weekly, [s["c"] for s in uni["kr"]])
    for s, (r, _) in zip(uni["kr"], got):
        if r:   # 고친 값과 정규장 표시(odd)는 함께 바뀌어야 한다. 뒤의 점수 계산이 실패해도 종가 표에는 고친 값이 들어간다
            fix(s["c"], r)
            px["kr"][s["c"]] = r[1]
    fish, asof, asof_flow, d5 = [], "", "", ""
    later = []
    for s, (r, err) in zip(uni["kr"], got):
        p = pk["kr"].get(s["c"])
        try:
            if err:
                raise err
            cap, day, week, flow, (cons_ok, cons) = r
            wk = [w[4] for w in week]
            lab = f"상장 뒤 {len(day)}거래일" if len(day) < NEW_FULL else "최근 20거래일"
            sc = score(day, wk, lambda k: flow_kr(flow[:len(flow) - k] if k else flow, cap, lab), cap, cons)
            # 답을 못 받으면 지난 값과 그 날짜를 그대로 둔다(미국과 같음)
            c, c_at = (cons_rec(cons, sc["d5"]), today) if cons_ok else ((p or {}).get("cons") or cons_rec(None, sc["d5"]), (p or {}).get("consAt"))
            if cons_ok:
                est.append(est_kr(s["c"], cons, now.year))
            ok, low = member(p, cap, now, sc)
            rec = {"c": s["c"], "n": s["n"], "al": s.get("al"), "sec": s["sec"], "cap": cap, "in": ok, "low": low, **sc,
                   "cons": c, "consAt": c_at, "news": None, "at": today}
            fish.append(rec); later.append((s, rec, p))
            wkout["kr"][s["c"]] = candles(week, True)
            asof = max(asof, day[-1][0]); asof_flow = max(asof_flow, flow[-1]["d"]); d5 = max(d5, sc["d5"])
        except Exception as e:
            fails["kr"].append(f"{s['n']}({e})")
            if p and (now - datetime.strptime(p.get("at", today), "%Y%m%d").replace(tzinfo=KST)).days <= STALE_DAYS:
                fish.append(p)
                if s["c"] in prevwk.get("kr", {}):
                    wkout["kr"][s["c"]] = prevwk["kr"][s["c"]]

    # 종목 뉴스(동시에). 못 받으면 지난 날짜별 기록만 남긴다
    def fetch_news(t):
        s, rec, p = t
        prev_news = (p or {}).get("news") or {}
        try:
            return news_kr(s, now, rec["d5"], prev_news.get("h"))
        except Exception:
            return {"n": None, "base": None, "n5": None, "base5": None, "t": [], "h": prev_news.get("h") or {}} if prev_news else None
    with ThreadPoolExecutor(WORKERS) as ex:
        for (s, rec, p), nw in zip(later, ex.map(fetch_news, later)):
            rec["news"] = nw
    out["kr"] = {"asof": {"chart": asof, "flow": asof_flow, "d5": d5}, "fish": fish}
    print("국내", len(fish), "어장", sum(1 for f in fish if f.get("in")), "실패", len(fails["kr"]), fails["kr"][:8], f"{time.time() - T0:.0f}초", flush=True)

    # 미국
    get("https://fc.yahoo.com", raw=True)
    crumb = (get("https://query1.finance.yahoo.com/v1/test/getcrumb", raw=True) or b"").decode()
    if not crumb or "<" in crumb:
        crumb = ""
    fish, asof, d5 = [], "", ""
    for s in uni["us"]:
        p = pk["us"].get(s["c"])
        try:
            day, cons, cap, name, chg = us_raw(s, crumb)
            if len(day) < NEW_MIN:
                raise ValueError(f"자료 모자람 {len(day)}일")
            if not cap and p:
                cap = p["cap"]
            if cons:
                est.append(("us", s["c"], cons.get("fy"), cons["current"]))
            if cons is None and p:  # Yahoo가 막히면 지난 컨센서스를 그대로
                c = p.get("cons") or {}
            else:
                c = {"m1": pct(cons and cons["current"], cons and cons["30daysAgo"]), "m3": pct(cons and cons["current"], cons and cons["90daysAgo"]),
                     "p1": pct(cons and cons["7daysAgo"], cons and cons["30daysAgo"]), "p3": pct(cons and cons["7daysAgo"], cons and cons["90daysAgo"])}
            wk = [w[4] for w in weekly_candles(day)]
            lab = f"상장 뒤 {len(day)}거래일" if len(day) < NEW_FULL else "최근 20거래일"
            sc = score(day, wk, lambda k: flow_us(day[:len(day) - k] if k else day, lab), cap, cons)
            if chg is not None:
                sc["chg"] = r1(chg)
            ok, low = member(p, cap, now, sc)
            fish.append({"c": s["c"], "n": name, "sec": s["sec"], "cap": cap, "in": ok, "low": low, **sc, "cons": c, "at": today})
            wkout["us"][s["c"]] = candles(weekly_candles(day), False); px["us"][s["c"]] = day
            asof = max(asof, day[-1][0]); d5 = max(d5, sc["d5"])
        except Exception as e:
            fails["us"].append(f"{s['c']}({e})")
            if p and (now - datetime.strptime(p.get("at", today), "%Y%m%d").replace(tzinfo=KST)).days <= STALE_DAYS:
                fish.append(p)
                if s["c"] in prevwk.get("us", {}):
                    wkout["us"][s["c"]] = prevwk["us"][s["c"]]
        time.sleep(0.15)
    out["us"] = {"asof": {"chart": asof, "flow": asof, "d5": d5}, "fish": fish, "cons": bool(crumb)}
    print("미국", len(fish), "어장", sum(1 for f in fish if f.get("in")), "실패", len(fails["us"]), fails["us"][:8], "컨센서스", "받음" if crumb else "못 받음(지난 값)", f"{time.time() - T0:.0f}초", flush=True)
    for h, (n, sec, bad) in sorted(STAT.items(), key=lambda x: -x[1][1]):
        print(f"  {h}: {n}번, 평균 {sec / n:.1f}초, 실패 {bad}", flush=True)

    if len(out["kr"]["fish"]) < 30 or len(out["us"]["fish"]) < 30:
        raise SystemExit("받은 종목이 너무 적어 저장하지 않는다")
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    OUT_WK.write_text(json.dumps(wkout, ensure_ascii=False, separators=(",", ":")))
    save_est(est, today)
    try:   # 미국 테마와 종목을 견줄 지수(SPY). 못 받으면 지난 값
        px["us"]["SPY"] = us_rows(get("https://query1.finance.yahoo.com/v8/finance/chart/SPY?range=3mo&interval=1d")["chart"]["result"][0])
    except Exception as e:
        print("SPY 실패", type(e).__name__, flush=True)
    tab = {m: day_table(px[m], prevday.get(m, {}), TAB_N) for m in ("kr", "us")}
    tab["kr"]["krx"] = [d for d in krx if d in tab["kr"]["d"]]
    tab["kr"]["odd"] = {c: L for c, v in odd.items() if c in tab["kr"]["c"] and (L := sorted(d for d in v if d in tab["kr"]["krx"]))}
    OUT_DAY.write_text(json.dumps({"updated": out["updated"], **tab}, separators=(",", ":")))
    print("국내 정규장 종가", len(krx), "일, 마지막", krx[-1] if krx else "없음", flush=True)


if __name__ == "__main__":
    refill_cons() if "--cons" in sys.argv else main()
