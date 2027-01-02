// 예측 잠그기와 채점(지금 화면 index.html의 DASH_PREDICT, DASH_SCORE를 그대로 옮김). 계산은 predict-core.js, 규칙은 DB(predictions, prediction_results. 덧붙이기만)
//  창이 끝난 예측은 이 화면이나 지금 화면을 여는 순간 채점해 한 번만 넣는다. 두 화면이 함께 열려도 먼저 넣은 것이 답이다
(function (root) {
  'use strict';
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  async function source() {
    const j = f => fetch(`../data/${f}.json`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(`${f} ${r.status}`); return r.json(); }), [kospi, spx, day, fish] = await Promise.all(['kospi_chart', 'spx', 'fish_day', 'fish'].map(j));
    return { ...root.PredictCore.source({ kospi, spx, day, fish }, today()), open: root.JudgeCore.open };
  }
  // 기한이 온 것을 채점해 넣고 새 결과까지 합쳐 돌려준다. stuck 기한은 됐는데 못 매긴 것
  async function grade(db, predictions, results) {
    const D = root.PredictCore.due(predictions, results, await source(), today()), out = [...results];
    for (const r of D.rows) { const { data, error } = await db.from('prediction_results').upsert(r, { onConflict: 'id', ignoreDuplicates: true }).select(); if (error) D.stuck.push({ id: r.id, why: `저장 거절: ${error.message}` }); else if (data?.length) out.push(...data); else { const { data: have } = await db.from('prediction_results').select('*').eq('id', r.id).maybeSingle(); if (have) out.push(have); } }
    return { results: out, stuck: D.stuck };
  }
  root.DASH_PREDICT = async list => {
    try { const L = root.PredictCore.lock(list, await source(), today()); if (L.bad.length) return { ok: false, bad: L.bad }; const { error } = await root.V2DB.from('predictions').insert(L.rows); if (error) throw error; return { ok: true, n: L.rows.length }; } catch (e) { return { ok: false, bad: [String(e.message || e)] }; }
  };
  root.V2Predict = { grade };
})(window);
