"""종목 수집 전체를 가짜 응답으로 세 번 돌린다: python3 tests/scan-main.test.py
첫날 KRX에서 한 종목(B)이 빠지고, 다음 수집은 KRX를 다시 받지만 B의 주봉만 비어 점수 계산이 실패한다.
시간외 값(10,400)이 정규장 값으로 읽히면 안 된다. 고친 값(10,300)과 정규장 표시는 함께 바뀌어야 한다(2027-01-01 아스트라의 반례)"""
import contextlib
import io
import json
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scanner"))
import scan_fish as F


class Mem:
    def __init__(self, x): self.v = json.dumps(x)
    def read_text(self): return self.v
    def write_text(self, s): self.v = s
    def exists(self): return True


class Clock(datetime):
    @classmethod
    def now(cls, tz=None): return cls(2026, 12, 4, 18, 50, tzinfo=tz) if step == 1 else cls(2026, 12, 5, 8, 0, tzinfo=tz)


D = [d.strftime("%Y%m%d") for d in (date(2026, 12, 4) - timedelta(i) for i in range(111, -1, -1)) if d.weekday() < 5][-80:]
codes = ["A", "B", *map(str, range(31))]
bars = lambda v: [[d, 10000, 10500, 9700, v if d == D[-1] else 10000, 1] for d in D]
F.datetime, F.UNI = Clock, Mem({m: [{"c": c, "n": c, "sec": "X"} for c in codes] for m in ("kr", "us")})
F.WEEKLY = Mem({"stocks": [{"c": c, "p": [], "cap": 4000} for c in codes]})
F.OUT, F.OUT_WK, F.OUT_DAY = Mem({}), Mem({}), Mem({"kr": {"d": D[:-1], "krx": D[:-1], "c": {c: [10000] * 79 for c in codes}}})
F.news_kr, F.get, F.save_est, F.time.sleep = (lambda *a: None), (lambda *a, **k: None), (lambda *a: None), (lambda *a: None)
F.us_raw = lambda s, c: (bars(10000), None, 4000, s["c"], None)
F.kr_raw = lambda s, *a: (bars(10400 if s["c"] == "B" else 10000), [] if step == 2 and s["c"] == "B" else bars(10000)[::5], [{"d": d, "c": 10000, "o": 0, "f": 0} for d in D[-30:]], (True, None))
F.krx_close.fetch = lambda ds: {d: {c: 10300 if c == "B" else 10000 for c in codes if step > 1 or c != "B"} for d in ds}
seen = []
for step in (1, 2, 3):
    log = io.StringIO()
    with contextlib.redirect_stdout(log):
        F.main()
    t = json.loads(F.OUT_DAY.v)["kr"]
    seen.append((t["c"]["B"][-1], D[-1] in t["krx"], D[-1] in t["odd"].get("B", []), "division by zero" in log.getvalue()))
assert seen == [(10400, True, True, False), (10300, True, False, True), (10300, True, False, False)], seen
print("종목 수집 전체 시험 통과")
