// 국내 주봉 중 data/weekly.json(시총 1000억 이상, scan_golden_cross.py)에 없는 종목을 네이버 fchart에서 읽는다(2026-12-28).
// 모양은 { n 이름, d 날짜, p 종가, v 거래량 }. 주차 맞추기와 거래량 배수는 화면의 gc-core.js join이 weekly.json 기준으로 한다.
export const WEEKLY = 'https://raw.githubusercontent.com/ycceva/stock-dashboard/main/data/weekly.json';
export const url = c => `https://fchart.stock.naver.com/sise.nhn?symbol=${c}&timeframe=week&count=60&requestType=0`;

export function parse(xml) {
  const n = (xml.match(/<chartdata[^>]*\sname="([^"]*)"/) || [])[1] || '';
  const rows = [...xml.matchAll(/data="(\d{8})\|([^"]+)"/g)].map(m => { const x = m[2].split('|'); return [m[1], +x[3], +x[4] || 0]; }).filter(x => x[1] > 0);
  return rows.length ? { n, d: rows.map(x => x[0]), p: rows.map(x => x[1]), v: rows.map(x => x[2]) } : null;
}
