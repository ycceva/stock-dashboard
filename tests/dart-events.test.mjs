import { test } from 'node:test';
import assert from 'node:assert/strict';
import { events, plan } from '../supabase/functions/dart-events/rules.js';
const today = '2026-12-25';
const cb = { rcept_no: '20260129000562', bd_tm: '5', cvrqpd_bgd: '2027년 01월 30일', cv_prc: '14,213', cvisstk_cnt: '1,758,953', cvisstk_tisstk_vs: '3.63' };

test('전환사채: 시작일, 물량, 비중, 전환가. 지난 것은 뺀다', () => {
  const [e, ...rest] = events({ c: '347700', today, dec: { cvbdIsDecsn: [cb, { ...cb, bd_tm: '4', cvrqpd_bgd: '2026년 03월 07일' }] } });
  assert.equal(rest.length, 0);
  assert.deepEqual([e.event_date, e.title, e.stk.pct, e.approx, e.stk.ok], ['2027-01-30', '5회차 전환 시작, 176만 주', 3.6, false, true]);
  assert.match(e.stk.so, /14,213원/);
});
test('거래계획: 신고 30일 뒤 첫 평일부터 30일, 엑스게이트 실제 두 건과 같다', () => {
  const list = [['20261204', '김태화', '20261204000646'], ['20261119', '가비아', '20261119000307'], ['20261023', '김태화', '20261023000473']]
    .map(([rcept_dt, flr_nm, rcept_no]) => ({ rcept_dt, flr_nm, rcept_no, report_nm: '임원ㆍ주요주주특정증권등거래계획보고서' }));
  const E = events({ c: '356680', today, list });
  assert.deepEqual(E.map(e => [e.event_date, e.end_date, e.approx, e.stk.ok]), [['2027-01-04', '2027-02-02', true, false], ['2026-12-21', '2027-01-19', true, false]]);
  assert.doesNotMatch(E[0].title, /매도/);
  const back = [...list, { rcept_dt: '20261210', flr_nm: '김태화', rcept_no: '20261210000001', report_nm: '거래계획철회보고서' }];
  assert.deepEqual(events({ c: '356680', today, list: back }).map(e => e.word), ['가비아']);
});
test('무상증자 신주 상장: 배수와 권리락 안내', () => {
  const [e] = events({ c: '448900', today, dec: { fricDecsn: [{ rcept_no: '1', nstk_asstd: '2027년 01월 04일', nstk_lstprd: '2027년 01월 29일', nstk_ostk_cnt: '12,148,914', bfic_tisstk_ostk: '6,074,457' }] } });
  assert.deepEqual([e.event_date, e.stk.sz], ['2027-01-29', '3배']);
  assert.match(e.stk.more[0], /1\/4.*급락이 아니다/);
});
test('유상증자: 증권신고서의 청약일', () => {
  const [e] = events({ c: '1', today, dec: { piicDecsn: [{ rcept_no: '1', bfic_tisstk_ostk: '1,000,000' }], estkRs: [{ title: '일반사항', list: [{ rcept_no: '9', sbd: '2027년 01월 11일 ~ 2027년 01월 12일', pymd: '2027년 01월 19일', asstd: '2026년 12월 01일' }] }, { title: '증권의종류', list: [{ rcept_no: '9', stkcnt: '200,000' }] }] } });
  assert.deepEqual([e.event_date, e.end_date, e.title, e.stk.pct], ['2027-01-11', '2027-01-12', '유상증자 청약, 20만 주', 20]);
});
test('손으로 넣은 행은 건너뛰고, 넣었던 행은 새 공시일 때만 고친다', () => {
  const E = events({ c: '347700', today, dec: { cvbdIsDecsn: [cb] } });
  assert.equal(plan(E, []).add.length, 1);
  assert.equal('word' in plan(E, []).add[0], false);
  assert.equal(plan(E, [{ id: 1, event_date: '2027-01-31', title: '전환 시작', stk: { mk: 'KR', c: '347700', k: '매물' } }]).skip.length, 1);
  assert.equal(plan(E, [{ id: 1, event_date: '2027-01-31', title: '전환 시작', stk: { mk: 'KR', c: '000000', k: '매물' } }]).add.length, 1);
  const was = r => [{ id: 2, event_date: '2027-01-30', title: 'x', stk: { ...E[0].stk, rcept: r } }];
  assert.deepEqual([plan(E, was(cb.rcept_no)).add.length, plan(E, was(cb.rcept_no)).upd.length, plan(E, was('20260102000001')).upd.length], [0, 0, 1]);
});
