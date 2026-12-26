// 미국 공시(SEC) 고르기(12/26). 회사별 공시 목록에서 주가를 바꿀 것만 남긴다. 화면 말은 stock-core.js filings가 붙인다.
//  - 목록 주소는 data.sec.gov/submissions/CIK##########.json. 종류와 날짜만 읽고 본문은 읽지 않는다(SEC가 본문 자동 읽기에는 연락처를 요구).
//  - SEC는 티커 대신 회사 번호를 쓴다. 티커 목록(www.sec.gov)은 자동 접근을 막아, 회사 번호는 여기 손으로 적는다(이름과 티커가 맞는지 12/26 확인).
//  - 빼는 것: 임원 매매 신고(4, 144), 실적(2.02, 내 종목 일정에 있음), 임원 변동(5.02), 기타(7.01, 8.01).
//  - 해외 회사(ARM, SEALSQ)는 수시 공시가 종류 없는 6-K라 증권 발행 서류만 잡힌다.
export const CIK = {
  PLTR: 1321655, BE: 1664703, SPCX: 1181412, CRWD: 1535527, ANT: 2130357, LAES: 1951222, IONQ: 1824920, ARM: 1973239,
  AMZN: 1018724, NXPI: 1413447, TMO: 97745, TWST: 1581280, ANET: 1596532, TEM: 1717115, NET: 1477333, OKTA: 1660134,
};
export const ITEMS = ['1.01', '1.02', '2.01', '2.03', '3.02', '4.02'];
export const FORMS = ['424B5', '424B7', 'S-3', 'S-3ASR'];
export const url = t => `https://data.sec.gov/submissions/CIK${String(CIK[t]).padStart(10, '0')}.json`;

// today: 'YYYY-MM-DD'. 최근 90일, 새것부터 [{ d, f 서류, i [8-K 항목], u 원문 }]
export function pick(sub, today) {
  const r = sub?.filings?.recent;
  if (!Array.isArray(r?.form) || !r.form.length) throw new Error('SEC 목록 모양이 바뀜');
  const from = new Date(Date.parse(today + 'T00:00:00Z') - 90 * 864e5).toISOString().slice(0, 10), out = [];
  r.form.forEach((f, k) => {
    const d = r.filingDate[k];
    if (!(d >= from)) return;
    const i = /^8-K(\/A)?$/.test(f) ? String(r.items[k] || '').split(',').filter(x => ITEMS.includes(x)) : [];
    if (!i.length && !FORMS.includes(f)) return;
    out.push({ d, f, i, u: `https://www.sec.gov/Archives/edgar/data/${+sub.cik}/${r.accessionNumber[k].replace(/-/g, '')}/${r.primaryDocument[k]}` });
  });
  return out.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
}
