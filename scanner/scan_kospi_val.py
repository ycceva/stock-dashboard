"""코스피 지수 PER, 선행 PER, PBR, 배당수익률 수집 (경기와 밸류 탭의 '적정 코스피' 잣대용).

KRX 정보데이터시스템 [11009] 'PER/PBR/배당수익률(개별지수)' dbms/MDC/STAT/standard/MDCSTAT00702,
코스피 지수(indTpCd=1, indTpCd2=001. 지수 시세의 indIdx와 칸 이름이 다르다, pykrx와 같음)를 날짜별로 받아 data/kospi_val.json에 저장한다.
  - PER: 지난 실적(최근 4분기 순이익) 기준, PBR: 최근 순자산 기준, 선행 PER: 앞으로 12개월 예상 이익 기준(KRX가 주는 날만)
로그인은 scan_short.py와 같다(저장소 비밀값 KRX_ID, KRX_PW). 아이디·비밀번호·쿠키는 출력하지 않는다.
처음 실행 때는 2000년부터 1년씩 나눠 몰아 받고, 그다음부터는 최근 40일만 다시 받아 합친다.
칸 이름이 예상과 다르면 틀린 숫자를 저장하지 않고 받은 칸 이름을 출력한 뒤 멈춘다.
.github/workflows/collect.yml(매일 자료 수집)에서 공매도 수집 다음 단계로 돈다.

실행: KRX_ID=... KRX_PW=... python3 scanner/scan_kospi_val.py
"""
import json
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path

from scan_short import JSON_URL, KST, REFERER, login, req

OUT = Path(__file__).resolve().parent.parent / "data" / "kospi_val.json"
BLD = "dbms/MDC/STAT/standard/MDCSTAT00702"
START = date(2000, 1, 1)
REFRESH_DAYS = 40
# 저장 이름: KRX 칸 이름 후보(앞의 것부터 찾는다)
FIELDS = {
    "close": ["CLSPRC_IDX"],
    "per": ["WT_PER"],
    "fwdPer": ["FWD_PER"],
    "pbr": ["WT_STKPRC_NETASST_RTO"],
    "div": ["DIV_YD"],
}
NEED = ("close", "per", "pbr")  # 이 셋이 없으면 형식이 바뀐 것으로 본다


def val(s):
    """'12.34' → 12.34, '-'·빈칸·0 → None (KRX는 값이 없을 때 '-'나 0을 준다)"""
    s = str(s).replace(",", "").strip()
    try:
        v = float(s)
    except ValueError:
        return None
    return v if v != 0 else None


def fetch(s, e):
    data = {"bld": BLD, "indTpCd": "1", "indTpCd2": "001", "strtDd": s.strftime("%Y%m%d"),
            "endDd": e.strftime("%Y%m%d"), "locale": "ko_KR", "share": "1", "money": "1", "csvxls_isNo": "false"}
    text = req(JSON_URL, data, referer=REFERER, ajax=True)
    try:
        body = json.loads(text)
    except ValueError:
        print(f"  {s}~{e} 응답이 JSON이 아님: {text[:120]!r}")
        return []
    rows = body.get("output") or body.get("OutBlock_1") or []
    if not rows:
        # 빈 응답이면 모양만 남긴다(로그인 정보는 응답에 없다)
        print(f"  {s}~{e} 빈 응답. 칸: {list(body)[:8]}, 앞부분: {text[:160]!r}")
    return rows


def parse(rows):
    """KRX 행 목록 → {날짜: {close, per, fwdPer, pbr, div}}. 꼭 있어야 할 칸이 없으면 멈춘다."""
    if not rows:
        return {}
    keys = set(rows[0])
    pick = {}
    for name, cands in FIELDS.items():
        pick[name] = next((c for c in cands if c in keys), None)
    missing = [n for n in NEED if not pick[n]] + ([] if "TRD_DD" in keys else ["TRD_DD"])
    if missing:
        sys.exit(f"KRX 응답 형식이 바뀌었습니다. 없는 칸: {missing}. 받은 칸: {sorted(keys)}")
    out = {}
    for r in rows:
        d = r["TRD_DD"].replace("/", "-")
        out[d] = {n: (val(r[c]) if c else None) for n, c in pick.items()}
    return out


def save(rec):
    dates = sorted(d for d in rec if rec[d].get("close"))
    result = {
        "updated": datetime.now(KST).strftime("%Y-%m-%d %H:%M"),
        "source": "KRX 정보데이터시스템 PER/PBR/배당수익률(개별지수), 코스피",
        "note": "per 지난 4분기 순이익 기준(배), fwdPer 앞으로 12개월 예상 이익 기준(배, 없는 날은 null), "
                "pbr 순자산 기준(배), div 배당수익률(%), close 코스피 종가",
        "dates": dates,
        **{n: [rec[d].get(n) for d in dates] for n in FIELDS},
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    return dates


def main():
    rec = {}
    if OUT.exists():
        old = json.loads(OUT.read_text())
        for i, d in enumerate(old["dates"]):
            rec[d] = {n: old.get(n, [None] * len(old["dates"]))[i] for n in FIELDS}
    today = datetime.now(KST).date()
    # 2000년 1월 자료가 이미 있으면 최근 며칠만, 없으면 처음부터
    full = not rec or min(rec) > "2000-01-31"
    start = START if full else today - timedelta(days=REFRESH_DAYS)

    login()
    s, n = start, 0
    while s <= today:
        e = min(today, s + timedelta(days=364))
        got = parse(fetch(s, e))
        rec.update(got)
        n += len(got)
        s = e + timedelta(days=1)
        time.sleep(1)
    dates = save(rec)
    if not dates:
        sys.exit("받은 자료가 없습니다")
    last = dates[-1]
    r = rec[last]
    fwd_days = sum(1 for d in dates if rec[d].get("fwdPer"))
    print(f"{'처음부터' if full else '최근'} {n}일 받음. 저장 {len(dates)}일 ({dates[0]} ~ {last}). "
          f"최근 PER {r['per']}, 선행 PER {r['fwdPer']}, PBR {r['pbr']}. 선행 PER 있는 날 {fwd_days}일")


if __name__ == "__main__":
    main()
