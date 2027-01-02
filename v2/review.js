// 복기(최종 설계 6절, 7절 2번·6번)를 그린다. 새 페이지를 만들지 않고 정한 화면 구성 안의 접힌 칸에 둔다: 평일은 예측 아래, 토요일은 지난주 채점 아래
//  계산은 learn-core.js가 했다. 여기서는 모양만. app.js가 도구(h, fold, tag, fmt, sign, shortDate)를 건넨다
(function(root){
"use strict";
const arr=v=>Array.isArray(v)?v.filter(a=>a!=null):[],obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const ORD={후보:0,채택:1,유지:1,폐기:2},SAYS={허용:"사도 됨",선별:"골라서만",중단:"멈춤",미확정:"확인 못 함"},GATE={허용:"up",선별:"mid",중단:"dn",미확정:"mid"},VT={"매수 준비":"up","실적 확인":"mid","눌림목 대기":"mid","길게 지켜봄":""};
const latest=L=>{const m=new Map();for(const r of arr(L))m.set(r.key,r);return [...m.values()].sort((a,b)=>ORD[a.status]-ORD[b.status])};
function html(T,u){
  const {h,fold,tag,fmt,sign,shortDate}=u,pts=v=>v==null?"—":`<b class="${sign(v)}">${v>0?"+":v<0?"−":""}${Math.abs(v)}%</b>`,table=(head,rows)=>`<div class="rvwrap"><table class="tbl">${head?`<thead><tr>${head.map(([t,n])=>`<th${n?' class="num"':""}>${t}</th>`).join("")}</tr></thead>`:""}<tbody>${rows.join("")}</tbody></table></div>`;
  const P=arr(T.past),G=obj(T.grade),W=arr(T.paths),S=obj(T.shares),K=obj(S.kr),U=obj(S.us),X=obj(T.used),R=latest(T.rulebook),out=[];
  if(P.length){
    const done=P.filter(x=>x.hit!=null),next=P.filter(x=>x.hit==null).map(x=>x.due).filter(Boolean).sort()[0];
    out.push(fold("지난 예측",done.length?`${done.length}개를 채점했다. ${G.res||""}`:next?`첫 채점은 ${shortDate(next)}`:"",`${P.length}건`,
      `<p class="src">평소 비율보다 높게(낮게) 본 쪽이 맞았나로 센다. 겹치지 않는 예측 30개가 쌓이기 전에는 좋고 나쁨을 말하지 않는다(지금 ${G.rep||0}개).${G.brier!=null?` 겹치지 않는 것의 확률 오차 ${G.brier}, 평소 비율만 말했을 때 ${G.base}. 작을수록 좋다.`:""}</p>`+
      table([["예측"],["말한 확률",1],["평소",1],["채점하는 날",1],["결과"],["까닭과 고친 것"]],P.slice(0,40).map(x=>{const ok=x.hit==null||x.p===x.base?null:x.p>x.base?x.hit===1:x.hit===0;
        return `<tr><th scope="row">${h(x.t)}<br><small class="quiet">${shortDate(x.for_date)} 잠금. ${h(x.why)}</small></th><td class="num strong">${h(x.p)}%</td><td class="num">${h(x.base)}%</td><td class="num">${shortDate(x.due)}</td><td>${x.hit==null?'<small class="quiet">기다리는 중</small>':tag(ok==null?"채점 못 함":ok?"맞음":"빗나감",ok==null?"mid":ok?"up":"dn")}</td><td class="muted">${x.cause?`${h(x.cause)}. ${h(x.note)}${x.fixed?`<br><b>고친 것</b> ${h(x.fixed)}`:""}`:ok===false?"토요일에 적는다":""}</td></tr>`})),"rv-past"));
  }
  const H=arr(T.short2);if(H.length){const d=H.filter(x=>x.rep&&x.hit!=null),z=(f)=>Math.round(d.reduce((s,x)=>s+f(x),0)/d.length*1e4)/1e4;
    out.push(fold("섹터 단기 방향의 성적",d.length?`겹치지 않게 ${d.length}번 가운데 ${d.filter(x=>(x.p>50)===(x.hit===1)).length}번 맞음`:`첫 채점은 ${shortDate(H.map(x=>x.due).sort()[0])}`,`${H.length}건`,`<p class="src">그날 그 섹터 명단의 가운데 수익률이 20거래일 뒤 지수보다 높았나로 센다.${d.length?` 확률 오차 ${z(x=>(x.p/100-x.hit)**2)}, 늘 50%라고 했을 때 0.25.`:""}</p>`+table([["섹터"],["방향"],["말한 확률",1],["채점하는 날",1],["결과"]],H.slice(0,40).map(x=>`<tr><th scope="row">${h(x.mk)} ${h(x.n)}<br><small class="quiet">${shortDate(x.on)}${x.rep?"":" · 앞 것과 겹침"}</small></th><td>${h({up:"위쪽",mid:"첫 신호",dn:"아래 조심"}[x.dir]||"")}</td><td class="num strong">${h(x.p)}%</td><td class="num">${shortDate(x.due)}</td><td>${x.hit==null?'<small class="quiet">기다리는 중</small>':tag((x.p>50)===(x.hit===1)?"맞음":"빗나감",(x.p>50)===(x.hit===1)?"up":"dn")}</td></tr>`)),"rv-short"))}
  if(W.length)out.push(fold("바로 산 것과 기다린 것",`${W[0].n}: ${W[0].st}`,`미인주 ${W.length}건`,
    `<p class="src">올린 뒤 처음 거래할 수 있는 날의 종가에 산 것과, 적어 둔 값에 닿은 다음 날 산 것을 같은 12주 동안 견준다. 실제 매매가 아니라 계산이고 비용(한국 0.3%, 미국 0.2%)을 뺐다.</p>`+
    table([["종목"],["상태"],["바로 샀으면",1],["기다렸으면",1],["그동안 지수",1],["가장 나쁜 때",1],["차이의 까닭"]],W.slice(0,30).map(x=>`<tr><th scope="row">${h(x.n)}<br><small class="quiet">${shortDate(x.on)}${x.limit!=null?` · 기다린 값 ${fmt(x.limit)}`:""}</small></th><td>${h(x.st)}${x.verdict?` · ${h(x.verdict)}`:""}${x.done===false?'<br><small class="quiet">진행 중</small>':""}${x.miss?'<br><small class="quiet">중간에 빠진 날이 있음</small>':""}</td><td class="num">${pts(x.a)}</td><td class="num">${pts(x.b)}</td><td class="num">${pts(x.market)}</td><td class="num">${pts(x.worst)}</td><td class="muted">${x.parts?`시장 ${pts(x.parts.market)}, 종목 값 ${pts(x.parts.stock)}, 중도 종료 ${pts(x.parts.exit)}, 비용 ${pts(x.parts.cost)}`:""}</td></tr>`)),"rv-path"));
  const side=(n,s)=>arr(s.rows).length?`<article><h4>${n} <small class="quiet">${s.days}일 가운데 모두 열린 날 ${s.open}일${s.unknown?`, 모르는 값이 있던 날 ${s.unknown}일`:""}</small></h4>${table(null,s.rows.map(r=>`<tr><th scope="row">${h(r.n)}</th><td class="num">${r.days}일</td><td class="num strong">${r.share}일 몫</td></tr>`))}</article>`:"";
  if(arr(K.rows).length||arr(U.rows).length)out.push(fold("무엇이 새로 사기를 막았나",(arr(K.rows)[0]||arr(U.rows)[0]).n,`${Math.max(K.days||0,U.days||0)}일`,`<p class="src">하루에 1을, 그날 막은 것들이 똑같이 나눠 갖는다. 그날 결정에서 맡은 몫이지 그것 때문에 벌거나 잃은 돈이 아니다.</p><div class="grid2">${side("한국",K)}${side("미국",U)}</div>`,"rv-share"));
  if(arr(X.rows).length)out.push(fold("자료가 글에 쓰였나",arr(X.idle).length?`한 번도 안 쓰인 것 ${X.idle.length}가지`:"모두 쓰임",`${X.rows.length}가지`,table([["자료"],["받은 날",1],["글에 쓴 날",1],["판정에 쓰나"]],X.rows.map(r=>`<tr><th scope="row">${h(r.n)}</th><td class="num">${r.days}</td><td class="num strong">${r.cited}</td><td class="muted">${r.rule?"판정의 조건":""}</td></tr>`)),"rv-used"));
  if(R.length)out.push(fold("원칙",R[0].body?.text||"",`${R.length}개`,R.map(r=>`<article class="rulecard"><h4>${tag(r.status,r.status==="폐기"?"dn":r.status==="후보"?"mid":"up")} ${h(r.body.text)}</h4><p><b>언제</b> ${h(r.body.when)} <b>할 일</b> ${h(r.body.act)} <b>예외</b> ${h(r.body.except)}</p><p class="muted"><b>근거</b> ${h(r.body.evidence)} <b>반례</b> ${h(r.body.counter)}</p><div class="actions">${["채택","유지","폐기"].filter(s=>s!==r.status).map(s=>`<button type="button" class="btn" data-action="rule" data-key="${h(r.key)}" data-value="${s}">${s}</button>`).join("")}</div></article>`).join(""),"rv-rules"));
  const C=arr(T.changed);if(C.length)out.push(fold("바로 앞 판단과 달라진 것",C.map(x=>x[0]).join(", "),`${C.length}가지`,table(null,C.map(x=>`<tr><th scope="row">${h(x[0])}</th><td class="muted">${h(x[1])}</td><td class="strong">${h(x[2])}</td></tr>`)),"rv-change"));
  return out.length?`<div class="rvs">${out.join("")}</div>`:"";
}
// 결론 아래 한 줄: 두 나라에서 새로 사도 되나
function gate(T,u){const e=obj(T.entry);return e.kr||e.us?`<p class="gate"><b>새로 사기</b><span>한국 ${u.tag(SAYS[e.kr]||"확인 못 함",GATE[e.kr])}</span><span>미국 ${u.tag(SAYS[e.us]||"확인 못 함",GATE[e.us])}</span>${arr(e.stops).length?`<small>멈춘 까닭: ${arr(e.stops).map(x=>u.h(x.n)).join(", ")}</small>`:""}</p>`:""}
// 섹터 줄에 붙는 두 나라의 판정(매수 준비, 실적 확인, 눌림목 대기, 길게 지켜봄)
function verdict(T,n,u){const s=obj(obj(T.sectorView)[n]);return s.kr||s.us?`<p class="sverdict">${[["한국",s.kr],["미국",s.us]].filter(x=>x[1]).map(([m,x])=>`<span>${m} ${u.tag(x.v,VT[x.v])}<small>상승 추세 ${x.up}/${x.n}, 이익 전망 오른 회사 ${x.estUp}/${x.estN}, 실물 ${x.real==null?"확인 못 함":x.real==="혼조"?"혼조(수출도 재고도 늘어남)":x.real?"늘어남":"줄어듦"}${x.chase?". 따라 사지 않음":""}</small></span>`).join("")}</p>`:""}
// 지난 판단 고르기
function days(T,u){const L=arr(T.days);return L.length>1?`<label class="olds">지난 판단 <select data-action="past">${L.map(d=>`<option value="${d}"${d===T.date?" selected":""}>${u.dateLabel(d,false,true)}</option>`).join("")}</select></label>`:""}
root.V2Review={html,gate,verdict,days,latest};if(typeof module!=="undefined"&&module.exports)module.exports=root.V2Review;
})(typeof window!=="undefined"?window:globalThis);
