// 읽기 전용 공유 쪽(뮤즈, 피클이 링크로 읽음)의 한국 시장 칸 계산: 두 지수, 코스피 차트, 수급, 어장, 관심섹터와 관심종목, 코드 채점.
// 대시보드 화면(index.html shareData)과 링크 서버(supabase/functions/share)가 이 파일 하나를 같이 쓴다.
// 12/22 사용자: 링크는 로그인 없는 공개 주소이고, 누가 대시보드를 열지 않아도 늘 최근 수집과 같아야 한다.
// 그래서 서버가 링크를 여는 순간 공개 수집 파일(data/)과 DB로 이 계산을 돌린다. 계산 자체는 각 *-core.js 그대로(서버도 깃허브에서 같은 파일을 받아 씀).
// raw: { kc 코스피 차트, flow kr-flow 응답, short, ft foreign_today, weekly GC.loadData, follow, weeks sector_weekly, extra stock_extra 맵,
//        reports research_reports, fish, yt yt_videos, lens, ops market_opinions(최근 150) }
// C: { FlowCore, ChartCore, FlowView, StockCore, FishCore, ScoreCore, GC }. today: 'YYYY-MM-DD'(한국 날짜)
(function (root) {
  const r2 = v => (v == null || !isFinite(v) ? null : Math.round(v * 100) / 100);
  const pick = (o, keys) => o && Object.fromEntries(keys.filter(k => o[k] != null).map(k => [k, o[k]]));
  const tryOr = (f, errs, name) => { try { return f(); } catch (e) { errs.push(`${name}: ${e.message || e}`); return null; } };

  function flowPart(F, FD, CH, FlowView) {
    const R = Object.fromEntries(F.rows.map(r => [r.key, r]));
    const row = (k, keys, extra) => {
      const r = R[k];
      if (!r || r.missing) return { missing: true };
      const o = { asOf: r.asOf || r.dates?.[r.dates.length - 1] || null };
      keys.forEach(x => { if (r[x] != null) o[x] = r2(r[x]); });
      return { ...o, ...extra };
    };
    const run = x => x && { buying: x.pos, days: x.n, sum: r2(x.sum), from: x.from, before: x.prev && { days: x.prev.n, sum: r2(x.prev.sum), from: x.prev.from, to: x.prev.to } };
    const a = FD ? FlowView.verdict(F, CH) : null;
    return {
      asOf: F.asOf,
      verdict: a ? { v: a.v, tone: a.tone, why: a.why } : null,
      foreign: row('FOREIGN', ['today', 'week', 'prevWeek', 'month', 'prevMonth'], { unit: '조', sameDayFromNaver: F.todayDates || [] }),
      run: FD ? run(FD.foreign.run) : null,
      usdkrw: row('FX', ['now', 'week', 'month'], { unit: '원, week와 month는 변화' }),
      etf: FD?.etf ? { sum5: r2(FD.etf.sum5), sum20: r2(FD.etf.sum20), streakWeeks: FD.etf.streakWeeks, streakInflow: FD.etf.streakUp } : null,
      // 외국인 선물(12/22부터 쌓음, 조 원)과 이번 주 현물과의 짝
      futures: FD?.foreign?.fut ? { since: FD.foreign.fut.since, asOf: FD.foreign.fut.asOf, last: r2(FD.foreign.fut.today), week: r2(FD.foreign.fut.week), weekDays: FD.foreign.fut.weekDays,
        runDays: FD.foreign.fut.run.n, runBuying: FD.foreign.fut.run.pos, withSpot: FD.foreign.fut.pair?.[0] || null } : null,
      // 개인 빚(금투협, 영업일 하루 뒤)
      credit: FD?.credit ? { asOf: FD.credit.asOf, since: FD.credit.since, chip: FD.credit.chip[0], kospi: r2(FD.credit.kospi.now), kospiPctOfMcap: FD.credit.kospi.ratio == null ? null : Math.round(FD.credit.kospi.ratio * 1000) / 1000,
        kospiRankPct: Math.round(FD.credit.kospi.ratioPct), kosdaq: r2(FD.credit.kosdaq?.now), kosdaqRankPct: FD.credit.kosdaq ? Math.round(FD.credit.kosdaq.posPct) : null,
        forcedAvg5: FD.credit.forced ? Math.round(FD.credit.forced.avg5) : null, forcedMedian: FD.credit.forced ? Math.round(FD.credit.forced.p50) : null, forcedTop10: FD.credit.forced ? Math.round(FD.credit.forced.p90) : null,
        deposit: r2(FD.credit.deposit?.now) } : null,
    };
  }

  function chartPart(CH) {
    return {
      asOf: CH.asOf, close: CH.close, chg1dPct: r2(CH.chg1dPct),
      trend: { name: CH.trend.name, order: CH.trend.order, ma20: Math.round(CH.trend.ma20), ma60: Math.round(CH.trend.ma60), ma120: Math.round(CH.trend.ma120), ma20Rising5d: CH.trend.ma20Rising5d, gap20Pct: r2(CH.trend.gap20Pct), to60Pct: r2(CH.trend.to60Pct) },
      position: { low60d: { date: CH.pos.low60.d, v: Math.round(CH.pos.low60.v), fromPct: r2(CH.pos.low60.fromPct) }, high1y: { date: CH.pos.high250.d, v: Math.round(CH.pos.high250.v), fromPct: r2(CH.pos.high250.fromPct) } },
      temperature: { label: CH.temp.label, pctB: r2(CH.temp.pctB), rsi: r2(CH.temp.rsi), lastHot: CH.temp.lastHot, lastCold: CH.temp.lastCold },
      volumeVs20d: r2(CH.vol.ratio),
      investors: { foreign: r2(CH.inv.foreign / 1e4), inst: CH.inv.inst == null ? null : r2(CH.inv.inst / 1e4), foreign5d: r2(CH.inv.foreign5 / 1e4), inst5d: r2(CH.inv.inst5 / 1e4), unit: '조 원' },
    };
  }

  function market(raw, C, today) {
    const errs = [], out = { indices: null, chart: null, flow: null, fish: null, sectors: [], stocks: [], score: null };
    const ops = raw.ops || [], daily = ops.filter(x => x.kind === 'daily'), kc = raw.kc;

    // 3번 탭: 두 지수(코스피 차트 파일만으로), 수급과 차트(외국인은 수급 계산과 같은 값으로 차트에 덮음)
    out.indices = tryOr(() => {
      const ks = C.ChartCore.indexState(kc?.day), kq = C.ChartCore.indexState(kc?.kq);
      return ks && kq ? { kospi: ks, kosdaq: kq, lead: C.ChartCore.indexLead(ks, kq) } : null;
    }, errs, '두 지수');
    const F = raw.flow ? tryOr(() => C.FlowCore.build(raw.flow, raw.short, raw.ft), errs, '수급') : null;
    if (F) {
      const FD = tryOr(() => C.FlowCore.detail(F, raw.short, { fut: raw.fut, credit: raw.credit }), errs, '수급 세부');
      const CH = kc ? tryOr(() => {
        const fr = F.rows.find(r => r.key === 'FOREIGN');
        return C.ChartCore.build(kc, Object.fromEntries(fr.dates.map((d, i) => [d, fr.values[i]])));
      }, errs, '코스피 차트') : null;
      out.flow = tryOr(() => flowPart(F, FD, CH, C.FlowView), errs, '수급 요약');
      out.chart = CH ? tryOr(() => chartPart(CH), errs, '차트 요약') : null;
    }

    // 4번 탭: 관심섹터와 관심종목(주봉), 어장
    const st = s => pick(s, ['name', 'mk', 'code', 'sector', 'state', 'price', 'chgWeekPct', 'gap20Pct', 'volX', 'partial', 'signals', 'news', 'target', 'story']);
    if (raw.follow) {
      const K = tryOr(() => C.StockCore.snapshot(C.StockCore.build(C.GC, { weekly: raw.weekly, follow: raw.follow, weeks: raw.weeks, extra: raw.extra, reports: raw.reports, lens: raw.lens, today, daily })), errs, '종목과 섹터');
      if (K) {
        out.sectors = (K.sectors || []).map(s => ({ ...pick(s, ['name', 'word', 'dir', 'one', 'view', 'ifUp', 'ifDown', 'next']), reps: (s.reps || []).map(r => pick(r, ['name', 'mk', 'chgWeekPct'])) }));
        out.stocks = (K.stocks || []).map(st);
      }
      if (raw.fish) {
        const fs = tryOr(() => C.FishCore.snapshot(C.FishCore.build(raw.fish, { weeks: raw.weeks, daily, reports: raw.reports, yt: raw.yt, follow: raw.follow, today })), errs, '어장');
        out.fish = fs ? { kr: pick(fs.kr, ['asof', 'bySector']), us: pick(fs.us, ['asof', 'bySector']) } : null;
      }
    }

    // 코드 채점: 판정과 시장의 어긋남, 판정 구간 성적, 주목 종목과 관심종목 성적
    const ix = kc?.day && kc?.kq ? { kospi: kc.day.map(r => [r[0], r[4]]), kosdaq: kc.kq.map(r => [r[0], r[4]]) } : null;
    if (ix) out.score = tryOr(() => {
      const S = C.ScoreCore, extra = raw.extra || {};
      const us = Object.fromEntries(Object.entries(extra).filter(([k]) => k.startsWith('US:')).map(([k, v]) => [k.slice(3), v]));
      const src = { kr: raw.weekly, us, ix, spy: us.SPY };
      const picks = raw.weekly ? S.picks(ops, src) : null;
      return {
        drift: S.drift(ops, ix, today) || null, verdicts: S.verdicts(ops, ix) || [],
        story: (raw.weekly && raw.follow ? S.story(raw.follow, raw.weeks, src) : null) || [],
        picks: picks ? { ...pick(picks, ['n', 'beat', 'mean', 'median', 'since', 'noStock']), rows: (picks.rows || []).slice(0, 30).map(x => pick(x, ['n', 'mk', 'd', 'bench', 'ret', 'idx', 'diff'])) } : null,
      };
    }, errs, '코드 채점');

    if (errs.length) out.errors = errs;
    return out;
  }

  const api = { market };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShareCore = api;
})(this);
