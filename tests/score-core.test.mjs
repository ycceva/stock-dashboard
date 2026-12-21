import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const SC = createRequire(import.meta.url)('../score-core.js');

const day = (d, stance, picks) => ({ kind: 'daily', for_date: d, stance, body: { picks } });
// 2026-12-01부터 평일 일봉: 종가 배열
const series = (start, vals) => { const o = []; let t = Date.parse(start + 'T00:00:00Z'); for (const v of vals) { while ([0, 6].includes(new Date(t).getUTCDay())) t += 864e5; o.push([new Date(t).toISOString().slice(0, 10), v]); t += 864e5; } return o; };

test('판정 구간: 같은 판정이 이어지면 한 구간, 같은 날 두 번이면 나중 것', () => {
  const R = SC.runs([day('2026-12-03', '비중 유지'), day('2026-12-04', '비중 유지'), day('2026-12-12', '경계'), day('2026-12-13', '경계'), { kind: 'weekly', for_date: '2026-12-13', stance: '비중 확대' }]);
  assert.deepEqual(R.map(r => [r.stance, r.from, r.to, r.tone]), [['비중 유지', '2026-12-03', '2026-12-04', 'mid'], ['경계', '2026-12-12', '2026-12-13', 'dn']]);
});

test('어긋남: 경계인데 코스닥이 5% 넘게 오르면 켜짐, 사흘 전엔 안 켜짐', () => {
  const ix = { kospi: series('2026-12-07', [100, 101, 102, 103, 104, 104.5]), kosdaq: series('2026-12-07', [100, 102, 104, 105, 106, 107]) };
  const rows = [day('2026-12-08', '경계'), day('2026-12-14', '경계')];
  const D = SC.drift(rows, ix, '2026-12-14');
  assert.equal(D.ks, 4.5);
  assert.equal(D.kq, 7);
  assert.equal(D.on, true);
  assert.match(D.text, /경계 7일째\(12\/8부터\), 그사이 코스피 \+4\.5%, 코스닥 \+7\.0%\. 판정은 경계인데 시장은 올랐다/);
  assert.equal(SC.drift([day('2026-12-13', '경계')], ix, '2026-12-14').on, false);
  const flat = { kospi: series('2026-12-07', [100, 100, 101, 101, 102, 102]), kosdaq: series('2026-12-07', [100, 100, 101, 101, 102, 102]) };
  assert.equal(SC.drift(rows, flat, '2026-12-14').on, false);
});

test('판정 성적: 유지 중 크게 빠지면 늦음, 경계 중 오르면 빗나감', () => {
  const ix = { kospi: series('2026-12-01', [100, 99, 97, 95, 94, 94, 95, 96, 98, 99]), kosdaq: series('2026-12-01', [100, 99, 97, 95, 94, 94, 95, 96, 98, 99]) };
  const V = SC.verdicts([day('2026-12-02', '비중 유지'), day('2026-12-08', '경계'), day('2026-12-11', '경계')], ix);
  assert.equal(V[0].label, '늦음');
  assert.equal(V[0].to, '2026-12-07');
  assert.equal(V[1].label, '빗나감');
  assert.equal(V[1].live, true);
});

test('주목 종목에서 종목 꺼내기: items 우선, 글에서는 긴 이름 먼저, 티커, 섹터만이면 없음', () => {
  const kr = SC.krIndex({ stocks: [{ c: '006260', n: 'LS' }, { c: '010120', n: 'LS ELECTRIC' }, { c: '018260', n: '삼성에스디에스' }] });
  assert.deepEqual(SC.pickItems({ name: '전력기기(LS ELECTRIC, LS)' }, kr).map(x => x.c), ['010120', '006260']);
  assert.deepEqual(SC.pickItems({ name: '사이버보안(CRWD, NET, 삼성에스디에스)' }, kr).map(x => `${x.mk}:${x.c}`), ['KR:018260', 'US:CRWD', 'US:NET']);
  assert.deepEqual(SC.pickItems({ name: '로봇 부품(피지컬 AI)' }, kr), []);
  // 국내 이름표에 없는 국내 기업도 미국 티커로 잡지 않는다
  assert.deepEqual(SC.pickItems({ name: '메모리(SK하이닉스, 마이크론 MU), HD현대일렉트릭, LG씨엔에스' }, { names: [], code: {} }).map(x => x.c), ['MU']);
  assert.deepEqual(SC.pickItems({ name: 'x', items: [{ mk: 'US', c: 'PANW', n: '팔로알토' }] }, kr), [{ mk: 'US', c: 'PANW', n: '팔로알토' }]);
});

test('주목 종목 성적: 처음 고른 날 하나, 직전 주 종가 기준, 시장에 맞는 지수, 못 센 것', () => {
  const kr = { dates: ['20261128', '20261205', '20261212', '20261219'], stocks: [{ c: '000001', n: '가나다', m: 'Q', p: [100, 110, 120, 130] }, { c: '000002', n: '라마바', m: 'P', p: [100, 100, 95, 90] }] };
  const ix = { kospi: series('2026-11-24', Array.from({ length: 20 }, () => 100)), kosdaq: series('2026-11-24', Array.from({ length: 20 }, (_, i) => 100 + i)) };
  const spy = { src: 'yahoo', dates: ['20261124', '20261201', '20261208', '20261215'], p: [600, 600, 610, 620] };
  const us = { CRWD: { src: 'yahoo', dates: ['20261124', '20261201', '20261208', '20261215'], p: [400, 380, 360, 380] } };
  const rows = [day('2026-12-03', '비중 유지', [{ name: '가나다' }, { name: '사이버보안(CRWD)' }]), day('2026-12-08', '비중 유지', [{ name: '가나다, 라마바' }, { name: '지주사' }])];
  const P = SC.picks(rows, { kr, us, ix, spy });
  assert.equal(P.n, 3);
  const g = P.rows.find(x => x.c === '000001');
  assert.equal(g.d, '2026-12-03');
  assert.equal(g.bench, '코스닥');
  assert.equal(g.ret, 30);
  const c = P.rows.find(x => x.c === 'CRWD');
  assert.equal(c.bench, 'S&P500');
  assert.equal(c.base, '2026-11-28');
  assert.equal(c.ret, -5);
  assert.deepEqual(P.noStock, ['지주사']);
  assert.equal(P.beat, P.rows.filter(x => x.diff > 0).length);
});

test('이야기와 가격: 이어짐인데 4주 지수보다 5%p 넘게 뒤처지면', () => {
  const kr = { dates: ['20261121', '20261128', '20261205', '20261212', '20261219'], stocks: [{ c: '000001', n: '가나다', m: 'P', p: [100, 98, 95, 92, 90] }, { c: '000002', n: '라마바', m: 'P', p: [100, 101, 102, 103, 104] }] };
  const ix = { kospi: series('2026-11-17', Array.from({ length: 30 }, () => 100)), kosdaq: [] };
  const follow = { stocks: [{ mk: 'KR', c: '000001', n: '가나다' }, { mk: 'KR', c: '000002', n: '라마바' }] };
  const weeks = [{ stock_news: [{ name: '가나다', story: '이어짐', sw: '12/18 수주' }, { name: '라마바', story: '이어짐' }] }];
  const S = SC.story(follow, weeks, { kr, ix });
  assert.deepEqual(S.map(x => [x.name, x.diff]), [['가나다', -10]]);
});
