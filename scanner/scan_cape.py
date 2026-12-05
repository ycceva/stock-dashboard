"""미국 S&P500 CAPE(실러 경기조정 PER) 수집 (2 경기와 밸류 탭, 문남중 급락 조건 점검의 '장기 밸류에이션' 줄).

실러 교수 공식 자료(shillerdata.com의 ie_data.xls, 매달 갱신)에서 월별 CAPE를 받아 data/cape.json에 저장한다.
엑셀(.xls, BIFF8) 칸 값을 표준 라이브러리만으로 읽는다(패키지 설치 없음): 숫자 칸(NUMBER, RK, MULRK)과 수식 칸의 저장된 값.
'Data' 시트의 첫 칸은 날짜(2026.1 = 2026년 10월), 13번째 칸(M)이 CAPE다.
칸 배치가 바뀌었는지 2000년 3월 값(닷컴 꼭대기 약 44)으로 확인하고, 다르면 저장하지 않고 멈춘다.
.github/workflows/collect.yml(매일 자료 수집)에서 돈다. 자료는 한 달에 한 번 바뀌므로 바뀐 날만 커밋된다.

실행: python3 scanner/scan_cape.py
"""
import json
import re
import struct
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "cape.json"
PAGE = "https://shillerdata.com/"
CAPE_COL = 12
KEEP_FROM = 1990  # 화면은 최근 2년만 그리고, 평균은 전체로 따로 계산해 둔다
KST = timezone(timedelta(hours=9))
UA = {"User-Agent": "Mozilla/5.0 (stock-dashboard data collector)"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def rk(v):
    m = v >> 2
    if v & 2:
        x = float(m if m < 2**29 else m - 2**30)
    else:
        x = struct.unpack("<d", struct.pack("<Q", (v & 0xFFFFFFFC) << 32))[0]
    return x / 100 if v & 1 else x


def cells(b):
    """BIFF 기록을 훑어 (행, 열) → 숫자. 시트 구분 없이 모으므로 날짜 칸으로 Data 시트 줄만 고른다."""
    out = {}
    i, n = 0, len(b) - 4
    while i < n:
        t, ln = struct.unpack_from("<HH", b, i)
        if t == 0x0203 and ln == 14:  # NUMBER
            r, c, _, v = struct.unpack_from("<HHHd", b, i + 4)
            out[(r, c)] = v
        elif t == 0x0006 and ln >= 20:  # FORMULA: 저장된 결과(숫자일 때만)
            r, c, _ = struct.unpack_from("<HHH", b, i + 4)
            raw = b[i + 10:i + 18]
            if raw[6:8] != b"\xff\xff":
                out[(r, c)] = struct.unpack("<d", raw)[0]
        elif t == 0x027E and ln == 10:  # RK
            r, c, _, v = struct.unpack_from("<HHHI", b, i + 4)
            out[(r, c)] = rk(v)
        elif t == 0x00BD and 6 < ln < 2000 and (ln - 6) % 6 == 0:  # MULRK
            r, c = struct.unpack_from("<HH", b, i + 4)
            for k in range((ln - 6) // 6):
                _, v = struct.unpack_from("<HI", b, i + 8 + k * 6)
                out[(r, c + k)] = rk(v)
        i += 1
    return out


def main():
    page = get(PAGE).decode("utf-8", "replace")
    m = re.search(r'href="([^"]*ie_data\.xls[^"]*)"', page)
    if not m:
        sys.exit("ie_data.xls 링크를 찾지 못했습니다")
    url = m.group(1)
    url = "https:" + url if url.startswith("//") else url
    cs = cells(get(url))

    rows = {}
    for (r, c), v in cs.items():
        if c != 0 or not (1871 <= v < 2100):
            continue
        y = int(v)
        mo = round((v - y) * 100)
        cape = cs.get((r, CAPE_COL))
        if 1 <= mo <= 12 and cape is not None and 3 < cape < 100:
            rows[f"{y}-{mo:02d}-01"] = round(cape, 2)
    dates = sorted(rows)
    if len(dates) < 1200:
        sys.exit(f"CAPE 줄이 너무 적습니다({len(dates)}개). 칸 배치가 바뀌었는지 확인")
    chk = rows.get("2000-03-01")
    if chk is None or not 40 < chk < 48:
        sys.exit(f"2000년 3월 CAPE가 {chk}: 칸 배치가 바뀐 것 같아 저장하지 않습니다")
    last = datetime.strptime(dates[-1], "%Y-%m-%d").replace(tzinfo=KST)
    if datetime.now(KST) - last > timedelta(days=150):
        sys.exit(f"마지막 달이 {dates[-1]}로 오래됐습니다. 출처 파일이 바뀌었는지 확인")

    allv = [rows[d] for d in dates]
    keep = [d for d in dates if int(d[:4]) >= KEEP_FROM]
    out = {
        "source": "Robert J. Shiller, shillerdata.com ie_data.xls (CAPE, 월별)",
        "mean": round(sum(allv) / len(allv), 1),
        "meanFrom": dates[0][:4],
        "dates": keep,
        "cape": [rows[d] for d in keep],
    }
    old = json.loads(OUT.read_text()) if OUT.exists() else None
    if old and old.get("dates") == out["dates"] and old.get("cape") == out["cape"]:
        print(f"CAPE 바뀐 것 없음 (마지막 {dates[-1][:7]} {rows[dates[-1]]})")
        return
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"CAPE 저장: {len(keep)}개월, 마지막 {dates[-1][:7]} {rows[dates[-1]]}, {out['meanFrom']}년 이후 평균 {out['mean']}")


if __name__ == "__main__":
    main()
