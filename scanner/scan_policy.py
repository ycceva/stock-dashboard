"""정부정책 원문 목록 수집 (1 물가금리정책 탭 '정부정책' 칸의 재료).

증시에 닿을 수 있는 부처의 보도자료와 미국 정부 발표 제목을 최근 7일치만 모아 data/policy_raw.json에 저장한다.
고르기(증시에 영향을 주는지, 어느 단계인지)는 여기서 하지 않는다. 매일 08:10 채널 정리 예약(Sonnet)이
이 파일을 읽고 판단해 Supabase gov_policy 표를 고친다. 화면은 gov_policy만 읽는다.
  - 한국 부처 보도자료: 정책브리핑(korea.kr) 보도자료 목록, 부처 코드(repCode)별. 제목과 본문 앞 200자
  - 한국은행 기준금리 변경: 한국은행 '기준금리 추이' 표 최근 6번
  - 미국: 백악관 대통령 조치와 팩트시트(RSS), USTR 보도(RSS), 연방관보의 상무부 BIS(수출 통제, 232 관세)와 USTR(301 관세) 문서,
    연준 통화정책 발표(FOMC 성명, 의사록)와 위원 연설(잭슨홀 포함)(RSS)
한 출처가 실패하면 그 출처만 지난 값을 두고 fail에 적는다. .github/workflows/collect.yml(매일 자료 수집)에서 돈다.

실행: python3 scanner/scan_policy.py
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "policy_raw.json"
KST = timezone(timedelta(hours=9))
UA = {"User-Agent": "Mozilla/5.0 (stock-dashboard data collector)"}
KEEP_DAYS = 7

# 증시에 닿을 수 있는 부처만(정책브리핑 부처 코드). 나머지 부처는 받지 않는다
KR_DEPTS = {
    "C00003": "금융위원회",        # 증안펀드, 공매도, 자본시장 제도
    "A00041": "재정경제부",        # 세제, 외환, 경제정책방향
    "A00040": "기획예산처",        # 추경, 예산
    "A00015": "산업통상부",        # 산업 지원, 통상과 관세
    "A00033": "과학기술정보통신부",  # AI, 반도체 연구
    "A00004": "국무조정실",        # 범부처 대책
    "A00006": "국토교통부",        # 부동산 대책(돈의 흐름)
    "A00019": "기후에너지환경부",    # 원전, 전력
}


def get(url, tries=3):
    # 12/10 아침 정책브리핑이 한 번 연결을 끊어 한국 목록 전체가 빠졌다. 잠깐 끊긴 것은 쉬었다 다시 받는다
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(10 * (i + 1))


def clean(s, n=None):
    s = html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(s or "")))  # RSS 설명은 태그가 한 번 더 이스케이프돼 있다
    s = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s)).strip()
    return s[:n] if n else s


def korea_kr(start, end):
    """정책브리핑 보도자료 목록, 부처마다 최대 4쪽(쪽당 약 10건)"""
    out = []
    for code, dept in KR_DEPTS.items():
        for page in range(1, 5):
            q = urllib.parse.urlencode({"repCodeType": "", "repCode": code, "startDate": start, "endDate": end, "pageIndex": page})
            h = get(f"https://www.korea.kr/briefing/pressReleaseList.do?{q}")
            # 본문 앞부분(lead) 안에 링크가 있어 </a>로 자르면 날짜가 잘린다. 항목은 다음 항목 링크까지로 나눈다
            items = re.findall(r'<a href="/briefing/pressReleaseView\.do\?newsId=(\d+)[^"]*">(.*?)(?=<a href="/briefing/pressReleaseView|<div class="paging|$)', h, re.S)
            for nid, body in items:
                d = re.search(r'class="source">\s*<span>(20\d\d)[.-](\d\d)[.-](\d\d)', body)  # 날짜 표기가 2026.12.09와 2026-12-09 둘 다 나온다
                t = re.search(r"<strong>(.*?)</strong>", body, re.S)
                if not (d and t):
                    continue
                lead = re.search(r'<span class="lead">(.*?)</span>', body, re.S)
                out.append({"id": f"kr:{nid}", "d": f"{d[1]}-{d[2]}-{d[3]}", "src": dept, "title": clean(t[1]),
                            "lead": clean(lead[1] if lead else "", 200),
                            "url": f"https://www.korea.kr/briefing/pressReleaseView.do?newsId={nid}"})
            if len(items) < 10:
                break
    return out


def bok_rate():
    """한국은행 기준금리 추이 표의 최근 변경 6번 [{d, rate}]"""
    h = get("https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643")
    body = h[h.find("<tbody"):]
    rows = re.findall(r"<tr>(.*?)</tr>", body, re.S)
    out = []
    for r in rows:
        c = [clean(x) for x in re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)]
        if len(c) >= 3:
            y, md, v = c[0], re.findall(r"\d+", c[1]), c[2]
            if len(md) == 2 and re.fullmatch(r"\d+(\.\d+)?", v):
                out.append({"d": f"{y}-{int(md[0]):02d}-{int(md[1]):02d}", "rate": float(v)})
        if len(out) >= 6:
            break
    return out


def rss(url, src, since):
    x = get(url)
    out = []
    cd = lambda m: (m[1] if m else "").replace("<![CDATA[", "").replace("]]>", "").strip()  # 연준 피드는 날짜까지 CDATA로 감싼다
    for it in re.findall(r"<item>(.*?)</item>", x, re.S):
        t, l, p, desc = (cd(re.search(rf"<{k}>(.*?)</{k}>", it, re.S)) for k in ("title", "link", "pubDate", "description"))
        if not (t and l and p):
            continue
        d = parsedate_to_datetime(p).astimezone(KST).date().isoformat()
        if d < since:
            continue
        out.append({"id": "us:" + l, "d": d, "src": src, "title": clean(t), "lead": clean(desc, 200), "url": clean(l)})
    return out


def fed_register(since):
    """연방관보의 상무부 BIS(수출 통제, 232 관세)와 USTR(301 관세) 문서"""
    q = urllib.parse.urlencode([("per_page", 60), ("order", "newest"), ("conditions[agencies][]", "industry-and-security-bureau"),
                                ("conditions[agencies][]", "trade-representative-office-of-united-states"),
                                ("conditions[publication_date][gte]", since)] +
                               [("fields[]", f) for f in ("title", "publication_date", "html_url", "type", "abstract", "document_number", "agencies")])
    j = json.loads(get(f"https://www.federalregister.gov/api/v1/documents.json?{q}"))
    return [{"id": "fr:" + r["document_number"], "d": r["publication_date"], "src": f"연방관보 {'USTR' if any('Trade Representative' in (a.get('name') or '') for a in r.get('agencies', [])) else '상무부 BIS'} ({r['type']})", "title": r["title"],
             "lead": clean(r.get("abstract") or "", 200), "url": r["html_url"]} for r in j.get("results", [])]


def main():
    now = datetime.now(KST)
    since = (now - timedelta(days=KEEP_DAYS)).date().isoformat()
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    res, fail = {}, []
    jobs = {
        "kr": lambda: korea_kr(since, now.date().isoformat()),
        "bok": bok_rate,
        "us_wh": lambda: rss("https://www.whitehouse.gov/presidential-actions/feed/", "백악관 대통령 조치", since)
        + rss("https://www.whitehouse.gov/fact-sheets/feed/", "백악관 팩트시트", since),
        "us_ustr": lambda: rss("https://ustr.gov/rss.xml", "USTR", since),
        "us_fr": lambda: fed_register(since),
        # 연준: FOMC 성명, 의사록, 정책 발표와 위원 연설(잭슨홀 연설도 여기 올라온다)
        "us_fed": lambda: rss("https://www.federalreserve.gov/feeds/press_monetary.xml", "연준 통화정책 발표", since)
        + rss("https://www.federalreserve.gov/feeds/speeches.xml", "연준 연설", since),
    }
    for k, fn in jobs.items():
        try:
            res[k] = fn()
        except Exception as e:  # 한 출처가 막혀도 나머지는 저장
            print(f"{k} 실패: {e}", file=sys.stderr)
            fail.append(k)
    # 지난 파일과 합친다(실패한 출처는 지난 값 유지). 7일 지난 것은 버린다
    def merge(new, prev):
        m = {x["id"]: x for x in (prev or []) if x["d"] >= since}
        m.update({x["id"]: x for x in (new or [])})
        return sorted(m.values(), key=lambda x: x["d"], reverse=True)
    # 미국 출처마다 src 앞말. 이번에 받은 출처는 새 값으로, 실패한 출처는 지난 값을 둔다
    US = {"us_wh": "백악관", "us_ustr": "USTR", "us_fr": "연방관보", "us_fed": "연준"}
    us_new = [x for k in US if k in res for x in res[k]]
    us_keep = [x for x in old.get("us", []) if not any(x["src"].startswith(US[k]) for k in US if k in res)]
    out = {
        "at": now.isoformat(timespec="seconds"),
        "since": since,
        "note": "정부정책 원문 목록(최근 7일). 고르기는 채널 정리 예약이 한다. kr = 정책브리핑 부처 보도자료, bok = 한국은행 기준금리 변경, us = 백악관, USTR 보도, 연방관보(상무부 BIS, USTR), 연준(통화정책 발표와 연설)",
        "kr": merge(res.get("kr"), old.get("kr")) if "kr" in res else merge(None, old.get("kr")),
        "bok": res.get("bok", old.get("bok", [])),
        "us": merge(us_new, us_keep),
        "fail": fail,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(f"한국 {len(out['kr'])}건, 미국 {len(out['us'])}건, 한은 {len(out['bok'])}번, 실패 {fail or '없음'}")
    if len(fail) == len(jobs):
        sys.exit(1)


if __name__ == "__main__":
    main()
