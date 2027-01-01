"""이익 전망을 날짜별로 쌓는다(2027-01-01 사용자: 지난 값은 나중에 되살리기 어렵다). data/est_hist.json

{"at": 마지막으로 받은 날, "kr": {종목: {회계연도: [[받은 날 YYYYMMDD, 값], ...]}}, "us": {...}}. 값은 국내가 내년 영업이익 전망(억 원), 미국이 다음 회계연도 주당순이익 전망(달러)이다. 둘은 서로 견주지 않는다.
받은 날 기준이라 '그날 알 수 있던 값'이 그대로 남는다. 값이 바뀐 날만 적는다. 같은 날 다시 받으면 그날 값을 고친다. 지난 날의 값은 고치지 않는다.
회계연도를 나눠 적는 까닭: 해가 바뀌면 '내년'이 가리키는 해가 달라져, 한 줄로 이으면 전망이 뛴 것처럼 보인다.
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "est_hist.json"


def add(H, m, code, fy, day, v):
    """한 값을 더한다. 적었으면 True"""
    if v is None or not fy:
        return False
    L = H.setdefault(m, {}).setdefault(code, {}).setdefault(str(fy), [])
    v = round(float(v), 4)
    if L and L[-1][0] > day:          # 지난 날로 거슬러 적지 않는다
        return False
    redo = bool(L) and L[-1][0] == day
    if redo:
        if L[-1][1] == v:
            return False
        L.pop()
    if L and L[-1][1] == v:
        return redo                   # 오늘 값이 어제 값으로 되돌아왔으면 오늘 줄만 사라진다
    L.append([day, v])
    return True


def load(path=OUT):
    try:
        return json.loads(path.read_text())
    except FileNotFoundError:
        return {}                     # 깨진 파일은 빈 것으로 치지 않는다(지난 기록을 덮어쓰지 않으려고 오류로 둔다)


def save(rows, day, path=OUT):
    """rows [(나라, 종목, 회계연도, 값)]. 바뀐 줄 수를 돌려준다"""
    H = load(path)
    if day < H.get("at", ""):         # 마지막으로 받은 날보다 앞선 값은 받지 않는다. 그사이 값이 그대로였어도 지난 기록을 바꾸게 된다
        return 0
    was = H.get("at")
    H["at"] = day
    n = sum(add(H, m, c, fy, day, v) for m, c, fy, v in rows)
    if n or was != day:
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(H, ensure_ascii=False, separators=(",", ":")))
        tmp.replace(path)
    return n
