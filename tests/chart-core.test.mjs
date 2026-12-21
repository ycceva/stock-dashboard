import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const CC = createRequire(import.meta.url)('../chart-core.js');

// 영업일 n개의 일봉: 종가 배열로 [날짜, 시, 고, 저, 종, 거래량]
const bars = closes => closes.map((c, i) => {
  const t = new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10);
  const o = i ? closes[i - 1] : c;
  return [t, o, Math.max(o, c) + 1, Math.min(o, c) - 1, c, 1000];
});
const src = closes => ({ day: bars(closes), week: [], inv: {} });

test('지표: 이동평균, RSI, MACD 기본값', () => {
  assert.deepEqual(CC.sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  const up = Array.from({ length: 30 }, (_, i) => 100 + i);
  assert.equal(CC.rsi(up).at(-1), 100);
  const m = CC.macd(up);
  assert.ok(m.m.at(-1) > 0);
});

test('추세: 꾸준히 오르면 정배열 상승 추세, 꾸준히 내리면 역배열 하락 추세', () => {
  const up = CC.build(src(Array.from({ length: 200 }, (_, i) => 1000 + i * 5)));
  assert.equal(up.trend.order, 'up');
  assert.equal(up.trend.name, '상승 추세');
  assert.match(up.watch, /20일선\(.+\) 위를 지키는 동안/);
  const dn = CC.build(src(Array.from({ length: 200 }, (_, i) => 3000 - i * 5)));
  assert.equal(dn.trend.order, 'dn');
  assert.equal(dn.trend.name, '하락 추세');
  assert.equal(dn.tiles[0].v, '역배열');
});

test('추세: 긴 하락 뒤 짧게 반등해 20일선을 넘으면 하락 추세 속 반등, 60일선이 볼 것', () => {
  const c = Array.from({ length: 190 }, (_, i) => 3000 - i * 8).concat([1500, 1560, 1620, 1690, 1760]);
  const r = CC.build(src(c));
  assert.equal(r.trend.order, 'dn');
  assert.ok(r.trend.above20);
  assert.equal(r.trend.name, '하락 추세 속 반등');
  assert.match(r.watch, /^60일선\(/);
  assert.match(r.price, /20일선\(.+\)은 넘었지만 60일선/);
});

test('온도: 급등한 날은 과열, 다음 날 식으면 과열 하루 만에 식음', () => {
  const c = Array.from({ length: 150 }, () => 1000).map((x, i) => x + (i % 2 ? 3 : -3));
  const hot = CC.build(src(c.concat([1150])));
  assert.equal(hot.temp.now, 'hot');
  const cool = CC.build(src(c.concat([1150, 1020])));
  assert.equal(cool.temp.label, '과열 하루 만에 식음');
});

test('외국인: ECOS 값(조 원)이 네이버 집계(억 원)를 덮고, 연속 일수를 센다', () => {
  const c = Array.from({ length: 150 }, (_, i) => 1000 + (i % 3));
  const s = src(c);
  const d = s.day.map(r => r[0]);
  d.forEach((x, i) => { s.inv[x] = [i >= 147 ? -5000 : 3000, 100, 0]; });
  const r = CC.build(s, { [d.at(-1)]: -1.2 });
  assert.equal(r.inv.foreign, -12000);
  assert.equal(r.inv.inst, 100);
  assert.equal(r.inv.foreignRun.n, 3);
  assert.equal(r.inv.foreignRun.pos, false);
  assert.match(r.rows[5].text, /−1\.20조/);
  assert.deepEqual(r.rows[5].chip, ['외국인 순매도 3일째', 'dn']);
});

test('주봉 순매수는 그 주 월요일로 모은다', () => {
  const w = CC.weekInv([['2026-12-04'], ['2026-11-28']], { '2026-12-01': [10, 1], '2026-12-04': [5, 2], '2026-11-27': [7, 0] });
  assert.deepEqual(w, [[15, 3], [7, 0]]);
});

test('자료가 모자라면 오류', () => {
  assert.throws(() => CC.build(src([1, 2, 3])), /모자람/);
});

test('지수 자리: 60일 신고가, 이평 배열, 20일 등락', () => {
  assert.equal(CC.indexState(bars([1, 2, 3])), null);
  const up = CC.indexState(bars(Array.from({ length: 80 }, (_, i) => 600 + i)));
  assert.equal(up.order, 'up');
  assert.equal(up.newHigh60, true);
  assert.equal(up.fromHi60, 0);
  assert.equal(up.chg20d, Math.round((679 / 659 - 1) * 10000) / 100);
  const dip = CC.indexState(bars([...Array.from({ length: 70 }, (_, i) => 600 + i), 650]));
  assert.equal(dip.newHigh60, false);
  assert.equal(dip.newHigh20, false);
  assert.equal(up.newHigh20, true);
  assert.ok(dip.fromHi60 < 0);
  const dn = CC.indexState(bars(Array.from({ length: 80 }, (_, i) => 900 - i)));
  assert.equal(dn.order, 'dn');
  assert.equal(dn.name, '역배열');
});

test('어느 지수가 앞서나: 20일 등락 차이 3%p, 60일선 갈림, 20일 고점', () => {
  const ks = { chg20d: 12.4, vs60: -5.3, newHigh20: false }, kq = { chg20d: 19.5, vs60: 1.6, newHigh20: true };
  const L = CC.indexLead(ks, kq);
  assert.equal(L.who, 'kq');
  assert.match(L.text, /코스닥이 앞선다/);
  assert.match(L.text, /60일선은 코스닥 위, 코스피 아래/);
  assert.match(L.text, /코스닥만 20일 고점/);
  assert.equal(CC.indexLead({ chg20d: 5, vs60: 1 }, { chg20d: 6, vs60: 1 }).who, 'same');
  assert.equal(CC.indexLead(null, kq), null);
});
