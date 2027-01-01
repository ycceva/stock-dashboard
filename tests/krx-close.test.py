"""정규장 종가 합치기 시험: python3 tests/krx-close.test.py (지어낸 자료, 인터넷 없음)"""
import sys
from datetime import datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scanner"))
import krx_close as K
import scan_golden_cross as G
import scan_fish as F

nv = {"1": 1004, "2": 1010, "3": 989, "4": 1020}
assert K.merge(nv, {"1": 1000, "2": 1012, "3": 990}, {"4": 1015}) == {"1": 1000, "2": 1012, "3": 990, "4": 1015}   # 새 값 → 쌓인 값
assert K.merge(nv, {"1": 1000}, {}) == {"1": 1000, "2": 1010, "3": 989, "4": 1020}                                  # 못 받은 날은 네이버
half = {d: v / 2 for d, v in nv.items()}
assert K.merge(half, {"1": 1000, "2": 1012, "3": 990}, {"4": 508}) == {"1": 501, "2": 507, "3": 496, "4": 508} or \
       all(abs(K.merge(half, {"1": 1000, "2": 1012, "3": 990}, {"4": 508})[d] / t - 1) < .01 for d, t in {"1": 500, "2": 506, "3": 495, "4": 508}.items())  # 2대 1 분할

asked = []
def fake(days):
    asked.append(list(days)); return {d: {"A": 200} for d in days if d != "20261211"}
K.fetch = fake
rows = {"20261211": (101, 5), "20261218": (102, 5), "20261230": (103, 5)}
got = [({"code": "A"}, dict(rows), None)]
old = {"dates": ["20261211", "20261218"], "krx": ["20261218"], "stocks": [{"c": "A", "p": [101, 100]}]}
# 이번 주는 늘 새로 받고, 빠진 지난 주를 채우고, 받아 둔 주는 묻지 않는다
assert G.regular(got, sorted(rows), old, datetime(2026, 12, 30, 19, 0)) == ["20261218", "20261230"]
assert asked == [["20261230", "20261211"]] and got[0][1] == {"20261211": (101, 5), "20261218": (100, 5), "20261230": (200, 5)}
# 장이 끝나기 전에는 오늘 값을 묻지 않는다
asked.clear(); G.regular([({"code": "A"}, dict(rows), None)], sorted(rows), old, datetime(2026, 12, 30, 10, 0)); assert asked == [["20261211"]]

day = [["20261228", 1, 105, 95, 100.0, 9], ["20261229", 1, 105, 99, 103.0, 9]]; week = [["20261224", 1, 120, 90, 100.0, 9], ["20261229", 1, 105, 95, 103.0, 9]]
asked.clear(); r = (None, day, week)
krx, odd, fix = F.regular([(r, None)], {"d": ["20261228"], "krx": ["20261228"], "c": {"A": [98]}}, {"dates": ["20261224"], "krx": ["20261224"], "stocks": [{"c": "A", "p": [99]}]})
fix("A", r)
assert asked == [["20261229"]] and krx == ["20261228", "20261229"]
assert [d[4] for d in day] == [98.0, 200.0] and day[1][2] == 200.0   # 고가도 종가를 품는다
assert [w[4] for w in week] == [99, 200.0]

# 앞선 날: 45일보다 오래된 정규장 날짜와 값을 잃지 않고, 그사이 분할이면 옛 값도 같은 배수로 고친다
asked.clear(); day = [["20261228", 1, 105, 95, 100.0, 9], ["20261229", 1, 105, 99, 103.0, 9]]
krx, _, _ = F.regular([((None, day, []), None)], {"d": ["20260901", "20261228"], "krx": ["20260901", "20261228"], "c": {"A": [90, 98]}}, {})
assert krx == ["20260901", "20261228", "20261229"]
new = [[f"2026122{i}", 0, 0, 0, 50.0 + i, 1] for i in range(1, 5)]
T = F.day_table({"A": new}, {"d": ["20260901", "20261221", "20261222", "20261223"], "c": {"A": [80, 102, 104, 106], "B": [7, None, 8, 9]}}, 130)
assert T["d"][0] == "20260901" and T["c"]["A"] == [40.0, 51.0, 52.0, 53.0, 54.0] and T["c"]["B"] == [7, None, 8, 9, None]
T = F.day_table({"A": new}, {"d": ["20260901", "20261221", "20261222", "20261223"], "c": {"A": [80, 51.5, 52, 53]}}, 130)
assert T["c"]["A"][0] == 80 and len(F.day_table({"A": new}, {}, 2)["d"]) == 2
# 네이버가 80일을 주면 80일 모두 정규장 값으로 되돌리고, 정규장 값이 없는 종목의 날은 따로 적는다
D = [f"2026{m:02d}{d:02d}" for m in range(1, 7) for d in range(1, 23)][:131]
prev = {"d": D[:130], "krx": D[:130], "c": {"A": [100] * 130, "B": [None if i == 120 else 100 for i in range(130)]}}
F.krx_close.fetch = lambda days: {d: {"A": 100} for d in days}
rows = {c: [[d, 1, 101, 99, 101.0, 9] for d in D[-80:]] for c in "AB"}
krx, odd, fix = F.regular([((None, rows[c], []), None) for c in "AB"], prev, {})
for c in "AB":
    fix(c, (None, rows[c], []))
assert krx == D and all(x[4] == 100 for x in rows["A"]) and {c: sorted(v) for c, v in odd.items() if v} == {"B": [D[120], D[130]]}
T = F.day_table(rows, prev, 130)
assert T["d"] == D[1:] and set(T["c"]["A"]) == {100}
krx, odd, _ = F.regular([(None, "실패")], {**prev, "odd": {"B": [D[120]]}}, {})
assert krx == D[:130] and {c: v for c, v in odd.items() if v} == {"B": {D[120]}}                                                                   # 모두 못 받은 날에도 표시를 잃지 않는다
T = F.day_table({"A": new[2:]}, {"d": ["20260901", "20261222", "20261223"], "c": {"A": [100, 104, 106]}}, 130)
assert T["c"]["A"] == [None, None, 53.0, 54.0] or T["c"]["A"] == [53.0, 54.0]                                     # 겹치는 날이 모자라면 앞선 값을 버린다
assert [F.est_kr("A", {"v": [123, x]}, 2026)[3] for x in ("0", "0.0", 0, None, "", "1,234")] == [None] * 5 + [1234.0]


def steps(runs, prev):
    """수집을 여러 번 흉내 낸다. runs [(종목별 일봉 {종목: {날짜: 네이버 값}}, KRX {날짜: {종목: 값}})]. 마지막 표와 물어본 날들"""
    log = []
    for nv, kx in runs:
        F.krx_close.fetch = lambda ds: log.append(ds) or {d: kx[d] for d in ds if d in kx}
        got = {c: (None, [[d, v, v, v, float(v), 1] for d, v in L.items()], []) for c, L in nv.items()}
        krx, odd, fix = F.regular([(r, None) for r in got.values()], prev, {}, ["A", "B"])
        for c, r in got.items():
            fix(c, r)
        T = F.day_table({c: r[1] for c, r in got.items()}, prev, 130)
        T["krx"] = [d for d in krx if d in T["d"]]
        T["odd"] = {c: L for c, v in odd.items() if (L := sorted(d for d in v if d in T["krx"]))}
        prev = T
    see = lambda c, d: None if d not in prev["krx"] or d in prev["odd"].get(c, []) else prev["c"][c][prev["d"].index(d)]
    return see, log


W1 = [f"202612{d:02d}" for d in (21, 22, 23, 24, 28, 29, 30)]
base = {"d": W1[:4], "krx": W1[:4], "c": {"A": [99] * 4, "B": [99] * 4}}
nv = lambda n, v=101: {d: v for d in W1[:n]}
kx = {d: {"A": 99, "B": 99} for d in W1}
see, _ = steps([({"A": nv(5), "B": nv(5)}, {}), ({"A": nv(6)}, kx)], base)
assert see("A", W1[4]) == 99 and see("B", W1[4]) is None                                   # 못 받은 종목의 시간외 값(101)을 정규장 값으로 읽지 않는다
see, log = steps([({"A": nv(5), "B": nv(5)}, {}), ({"A": nv(6)}, kx), ({"A": nv(7), "B": nv(7)}, kx)], base)
assert [see("B", d) for d in W1[4:]] == [99] * 3 and set(log[-1]) == {W1[6], W1[5], W1[4]}   # 다음 날 받으면 빠진 날을 다시 물어 채운다
see, _ = steps([({"A": nv(5), "B": nv(5)}, {}), ({"A": nv(7), "B": nv(7)}, {**kx, W1[4]: {"A": 97, "B": 99}})], base)
assert see("A", W1[4]) is None and see("B", W1[4]) == 99                                   # 나중에 받은 날의 값이 3% 넘게 다르면 분할과 구별되지 않아 모르는 값으로 둔다
half = {d: 50 for d in W1}
see, _ = steps([({"A": nv(5, 100), "B": nv(5, 100)}, {}), ({"A": half, "B": half}, {**{d: {"A": 100, "B": 100} for d in W1[:6]}, W1[6]: {"A": 50, "B": 50}})], {**base, "c": {"A": [100] * 4, "B": [100] * 4}})
assert see("A", W1[6]) == 50 and see("A", W1[0]) == 50 and see("A", W1[4]) is None and see("A", W1[5]) is None   # 분할 전날을 나중에 받으면 자가 달라 쓰지 않는다
short = {d: 50 for d in W1[2:]}
see, _ = steps([({"A": short, "B": short}, {W1[6]: {"A": 50, "B": 50}})], {**base, "c": {"A": [100] * 4, "B": [100] * 4}})
assert [see("A", d) for d in W1[:4]] == [None] * 4 and see("A", W1[6]) == 50                # 겹치는 날이 모자란 분할이면 옛 값을 버린다
R = lambda n, k, last: K.regular({"20261229": n}, {}, {"20261229": k}, last)
assert [bool(R(n, 10000, "20261230")) for n in (10300, 9700, 10310, 9690)] == [True, True, False, False] and R(10400, 9900, "20261229") == {"20261229": 9900}   # 정확히 3%까지. 시장의 마지막 날은 그대로 쓴다
see, _ = steps([({"A": nv(6), "B": nv(6)}, {d: {"A": 99} for d in W1[4:6]}), ({"A": nv(7), "B": nv(6)}, {**kx, W1[5]: {"A": 99, "B": 97}})], base)
assert see("B", W1[5]) is None                                                            # 한 종목만 일봉이 늦어도 지난 날의 3% 제한은 같다
assert K.merge({"1": 10400, "2": 1}, {}, {"1": 9900}) == {"1": 9900, "2": 1}                 # 주봉은 받은 KRX 값을 그대로 쓴다
assert [F.as_num(x) for x in ("NaN", "inf", "-Infinity", "", None, "1,234", 5)] == [None] * 5 + [1234, 5]
print("정규장 종가 시험 통과")
