#!/usr/bin/env python3
"""올라간 우체통을 지어낸 토의 한 건으로 끝까지 돌려 본다. 뮤즈와 벨을 붙이기 전에, 함수를 고쳐 다시 배포했을 때 쓴다.
열쇠 둘은 물어볼 때 붙여 넣는다. 화면에 보이지 않고 어디에도 저장하지 않는다.
제목이 [시험]인 토의 한 건이 DB에 남는다(우체통에는 지우기가 없다). 다른 토의나 알림이 있으면 건드리지 않고 멈춘다."""
import getpass, json, sys, time, urllib.error, urllib.request

URL = sys.argv[1] if len(sys.argv) > 1 else "https://mwpyzhshhrzpmdmmuhzb.supabase.co/functions/v1/ai-mailbox"
RUN = time.strftime("test-%m%d-%H%M%S")
K = {}


def call(who, op, want=200, **b):
    h = {"Content-Type": "application/json", **({"x-mailbox-key": K[who]} if who in K else {})}
    q = urllib.request.Request(URL, json.dumps({"op": op, **b}).encode(), h)
    try:
        with urllib.request.urlopen(q, timeout=60) as r:
            code, body = r.status, json.load(r)
    except urllib.error.HTTPError as e:
        code, body = e.code, json.loads(e.read() or b"{}")
    if code != want:
        sys.exit(f"❌ {who} {op}: {want}이어야 하는데 {code}. {json.dumps(body, ensure_ascii=False)[:500]}")
    return body


def check(name, ok):
    print(("✅ " if ok else "❌ ") + name)
    if not ok:
        sys.exit(1)


call("none", "list", 401)
K["muse"] = getpass.getpass("뮤즈 열쇠(MAILBOX_MUSE_KEY): ").strip()
K["claude"] = getpass.getpass("클로드 열쇠(MAILBOX_CLAUDE_KEY): ").strip()
first = call("muse", "list")
check("두 열쇠가 저마다 통한다", "alerts" in first and "alerts" not in call("claude", "list"))
if first["topics"] or first["alerts"]:
    sys.exit("멈춤: 열린 토의나 보낼 알림이 이미 있다. 진짜 토의를 건드리지 않으려고 시험하지 않았다.")

C, SRC = "011070", "https://example.com/test"
side = {"c": C, "side": "아래", "pct": 55}
stance = {"stance": "지켜봄", "lean": "아래", "until": "시험", "conf": "낮음"}
bar = {k: "시험" for k in ("source", "path", "vsIndex", "story", "wrong")}
ten = {str(i): "시험" for i in range(1, 11)}
verdict = {"claim": "시험 글", "evidence": {"text": "시험", "src": SRC}, "predict": {"best": "없음", "worst": side}, "breaks": "시험", "official": "소문", **stance,
           "answers": ten, "bar": bar, "stocks": [{"c": C, "rel": "약함", "why": "시험", "when": "시험", "risk": "시험"}], "sources": [{"url": SRC, "used": True}]}
rebut = {"points": [{"t": "시험", "why": "시험"}], "checked": "시험"}
reply = {"replies": [{"to": 1, "how": "받아침", "basis": "논리만", "why": "시험"}]}
final = {"conclusion": "시험 결론", "answers": ten, "bar": bar, **stance, "evidence": {"text": "시험", "src": SRC}, "predict": {"best": "없음", "worst": side},
         "claims": [{"claim": "시험 글", "how": "지킴", "why": "시험"}], "held": "없음", "decide": [{"what": "시험", "date": "시험"}]}

T = call("muse", "open", key=RUN + "-open", title="[시험] 우체통 확인", what="지어낸 주제", when="오늘", links=[SRC], stocks=[C], asked=True)["topic"]
seen = lambda who: {(x["who"], x["step"]) for x in call(who, "read", topic=T)["letters"]}
send = lambda who, step, body, want=200: call(who, "send", want, key=f"{RUN}-{who}-{step}", topic=T, step=step, body=body)

r = call("claude", "read", topic=T)
check(f"주제를 열고 시세를 찍었다(못 받은 종목 {len(r['quotes']['miss'])}개)", len(r["quotes"]["list"]) > 4 and "material" not in r)
check("우체통 시세를 읽지 않은 판정은 돌려보낸다", any(x.startswith("quotes_at") for x in send("muse", "verdict", verdict, 422)["bad"]))
verdict["quotes_at"] = r["quotes"]["at"]
check("빈 칸이 있는 글은 돌려보낸다", "claim" in send("muse", "verdict", {**verdict, "claim": ""}, 422)["bad"])
send("muse", "verdict", verdict)
check("뮤즈 판정은 클로드가 내기 전에 안 보인다", not seen("claude"))
check("같은 편지는 한 번만 들어간다", send("muse", "verdict", verdict).get("dup") is True)
send("claude", "verdict", verdict)
r = call("claude", "read", topic=T)
check("둘 다 내면 판정이 열리고 자료 묶음이 온다", len(r["letters"]) == 2 and isinstance(r.get("material"), list) and isinstance(r["material"][0]["price"], dict))
print("   자료 묶음:", ", ".join(f"{k} {'없음' if r['material'][0][k] in ('없음', []) else '있음'}" for k in ("flow", "profitForecast", "events", "reports")))
send("claude", "rebut", rebut)
check("클로드 반박은 뮤즈가 내기 전에 안 보인다", ("클로드", "rebut") not in seen("muse"))
send("muse", "rebut", rebut)
send("muse", "reply", reply)
send("claude", "reply", reply)
check("60자가 넘는 답은 돌려보낸다", "answers.3" in send("claude", "final", {**final, "answers": {**ten, "3": "가" * 61}}, 422)["bad"][0])
send("claude", "final", final)
check("클로드 최종은 뮤즈가 내기 전에 안 보인다", ("클로드", "final") not in seen("muse"))
check("최종이 다 들어오면 토의가 닫힌다", send("muse", "final", final)["status"] == "done")
check("끝난 뒤에는 글 여덟이 모두 보인다", len(seen("claude")) == 8)
got = call("muse", "alert")["alerts"]
if got:
    check("알림 글을 받고, 두 번 주지 않는다", got[0]["topic"] == T and "시험 결론" in got[0]["text"] and not call("muse", "alert")["alerts"])
else:
    print("ℹ️ 지금은 알림을 보내는 때가 아니다(급하지 않은 것은 저녁 7시부터 밤 12시). 이 시험 알림은 그때 뮤즈에게 간다.")
print(f"\n끝까지 돌았다. 남은 시험 토의 번호: {T}")
