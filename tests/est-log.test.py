"""이익 전망 쌓기 시험: python3 tests/est-log.test.py (지어낸 자료)"""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scanner"))
import est_log as E

H = {}
assert E.add(H, "kr", "A", 2027, "20270101", 100) and not E.add(H, "kr", "A", 2027, "20270102", 100)          # 그대로면 안 적는다
assert E.add(H, "kr", "A", 2027, "20270103", 110) and E.add(H, "kr", "A", 2027, "20270103", 120)               # 같은 날은 마지막 값
assert H["kr"]["A"]["2027"] == [["20270101", 100.0], ["20270103", 120.0]]
assert not E.add(H, "kr", "A", 2027, "20270102", 50) and H["kr"]["A"]["2027"][0] == ["20270101", 100.0]        # 지난 값은 고치지 않는다
assert E.add(H, "kr", "A", 2027, "20270103", 100) and H["kr"]["A"]["2027"] == [["20270101", 100.0]]
assert E.add(H, "kr", "A", 2028, "20270103", 300) and not E.add(H, "us", "B", None, "20270103", 1) and not E.add(H, "us", "B", 2027, "20270103", None)
with tempfile.TemporaryDirectory() as t:
    p = Path(t) / "e.json"
    assert E.save([("us", "B", 2027, 1.23456), ("us", "B", 2027, 1.23456)], "20270101", p) == 1 and json.loads(p.read_text())["us"]["B"]["2027"] == [["20270101", 1.2346]]
    assert E.save([("us", "B", 2027, 1.2346)], "20270103", p) == 0 and E.save([("us", "B", 2027, 9)], "20270102", p) == 0      # 그대로인 날 뒤에 앞선 날을 끼워 넣지 못한다
    assert json.loads(p.read_text())["us"]["B"]["2027"] == [["20270101", 1.2346]]
    p.write_text("{깨짐")
    try:
        E.save([("us", "B", 2027, 2)], "20270105", p); raise SystemExit("깨진 파일을 덮어썼다")
    except ValueError:
        assert p.read_text() == "{깨짐"
print("통과")
