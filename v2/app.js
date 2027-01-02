// 새 화면 그리기(완성 시안의 코드). 자료는 안에 두지 않고 draw(D, io)로 받는다. D는 load.js가 만들고, io는 저장하는 손이다.
//  전략 글(D.T)의 칸이 비면 ‘아직 없음’, 표를 못 받았으면 ‘못 받음’이라고 적고 나머지는 그린다
(function (root) {
'use strict';
const $=s=>document.querySelector(s);
const $$=(s,root=document)=>Array.from(root.querySelectorAll(s));
const h=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const arr=v=>Array.isArray(v)?v.filter(a=>a!=null):[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const finite=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
const number=v=>finite(v)?Number(v):null;
const clamp=(a,l,r)=>Math.max(l,Math.min(r,a));
const txt=(v,f="—")=>v===null||v===undefined||v===""?f:h(v);
const fmt=(v,d=2)=>finite(v)?Number(v).toLocaleString("ko-KR",{maximumFractionDigits:d}).replace(/^-/, "−"):"—";
const pct=(v,signed=false)=>finite(v)?(signed&&Number(v)>0?"+":"")+fmt(v)+"%":"—";
const tone=v=>["up","mid","dn"].includes(v)?v:"";
const sign=v=>finite(v)?Number(v)>0?"up":Number(v)<0?"dn":"":"";
const tag=(v,t="")=>`<span class="pill ${tone(t)}">${txt(v)}</span>`;
const chev='<span class="chev" aria-hidden="true"></span>';
const noData=(label="자료 없음")=>`<div class="empty">${h(label)}</div>`;
const button=(action,label,cls="btn",attrs="")=>`<button type="button" data-action="${action}" class="${cls}" ${attrs}>${h(label)}</button>`;
const splitLine=(v)=>h(v).replace(/\n/g,"<br>");
const days=["일","월","화","수","목","금","토"];
const categories={m:"지표·정책",x:"만기·수급",e:"실적·행사",f:"휴장·기타"};
const cat=c=>Object.hasOwn(categories,c)?c:"f";
const pad=v=>String(v).padStart(2,"0");
const iso=(y,m,d)=>`${y}-${pad(m)}-${pad(d)}`;
function dateKey(v){
  const s=String(v??"").replace(/[-./]/g,"").slice(0,8);
  if(!/^\d{8}$/.test(s))return "";
  const y=+s.slice(0,4),m=+s.slice(4,6),d=+s.slice(6);
  const t=new Date(Date.UTC(y,m-1,d));
  return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?iso(y,m,d):"";
}
function stamp(v){const k=dateKey(v);return k?Date.parse(k+"T00:00:00Z"):NaN}
function fromTs(v){return Number.isFinite(v)?new Date(v).toISOString().slice(0,10):""}
// 날짜는 한국 시간
function today(){return dateKey(D.today)||new Date(Date.now()+9*3600e3).toISOString().slice(0,10)}
function dateLabel(v,full=false,day=false){
  const k=dateKey(v);
  if(!k)return "—";
  const dt=new Date(stamp(k));
  return `${full?k.slice(0,4)+". ":""}${+k.slice(5,7)}. ${+k.slice(8)}.${day?" ("+days[dt.getUTCDay()]+")":""}`;
}
function shortDate(v){
  const k=dateKey(v);
  return k?`${+k.slice(5,7)}/${+k.slice(8)}`:"—";
}
function spanDate(v){
  const e=dateKey(v.end);
  return shortDate(v.d)+(e&&e!==dateKey(v.d)?" ~ "+shortDate(e):"");
}
function minusMonths(ts,n){
  const d=new Date(ts),day=d.getUTCDate();
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-n);
  const max=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(Math.min(max,day));
  return d.getTime();
}
function segments(action,options,chosen,cls=""){
  return `<div class="seg ${cls}">${options.map(([v,label])=>`<button type="button" data-action="${action}" data-value="${h(v)}" aria-pressed="${String(v)===String(chosen)}">${h(label)}</button>`).join("")}</div>`;
}
function section(id,title,body,tools="",sub=""){
  return `<section class="section" id="${id}"><div class="sectionhead"><div class="heading"><h2>${h(title)}</h2>${sub?`<p>${h(sub)}</p>`:""}</div>${tools?`<div class="tools">${tools}</div>`:""}</div>${body}</section>`;
}
function fold(title,desc,what,body,id=""){
  return `<details class="fold"${id?` id="${id}"`:""}><summary><strong>${h(title)}</strong><span class="desc">${h(desc)}</span><small>${h(what)}</small>${chev}</summary><div class="foldbody">${body}</div></details>`;
}
function titlebar(title,sub="",tools=""){
  return `<div class="pagehead"><div><h1>${h(title)}</h1>${sub?`<p>${h(sub)}</p>`:""}</div><div class="tools">${tools}</div></div>`;
}
let D={},T={},kRows=[],kLong=[],seriesCache=new Map();
function initData(data){
  D=obj(data);T=obj(D.T);DB=obj(D.DB);D.DB=DB;seriesCache.clear();
  kRows=arr(D.kospi).map(r=>[stamp(r[0]),...Array.from({length:7},(_,i)=>number(r[i+1]))]);
  kLong=arr(D.kospiW).map(r=>[stamp(r[0]),...r.slice(1).map(number)]);
  kRows=kRows.map((r,i,all)=>{const o=r.slice();for(let j=4;j<7;j++){const w=i<19?[]:all.slice(i-19,i+1);o[j]=w.length&&w.every(x=>x[j]!=null)?w.reduce((s,x)=>s+x[j],0):null}return o});
}
function series(name){
  const id=String(name??"");
  if(seriesCache.has(id))return seriesCache.get(id);
  let result=[];
  if(id==="kospi.foreign20"||id==="kospi.credit"){
    result=kRows.map(r=>[r[0],r[id==="kospi.foreign20"?4:7]]);
  }else{
    const src=obj(D.series);
    result=Object.hasOwn(src,id)?arr(src[id]).filter(Array.isArray).map(a=>[stamp(a[0]),number(a[1])]).filter(a=>Number.isFinite(a[0])).sort((a,b)=>a[0]-b[0]):[];
  }
  seriesCache.set(id,result);
  return result;
}
function notify(msg,undo=false){
  clearTimeout(toastTimer);
  const box=$("#toast");
  box.innerHTML=`<span>${h(msg)}</span>${undo?button("undo","되돌리기",""):""}`;
  box.hidden=false;
  toastTimer=setTimeout(()=>{box.hidden=true},undo?7000:3600);
}
function autoSize(el){
  if(!el)return;
  el.style.height="auto";
  el.style.height=Math.max(el.scrollHeight+2,parseFloat(getComputedStyle(el).minHeight)||0)+"px";
}
// 같은 글이면 건드리지 않는다
const put=(el,html)=>{if(el._html!==html){el._html=html;el.innerHTML=html}};
// 지금 화면 a를 새로 만든 b와 견주어 다른 곳만 바꾼다. 차트는 자료가 같으면 그린 것을 둔다. 펼친 칸과 글 쓰는 칸의 높이는 화면의 것을 지킨다
const jobOf=e=>e._job||jobs.get(+e.dataset.plot);
function release(e){
  if(e.nodeType!==1)return;
  for(const x of [...(e.matches("[data-plot]")?[e]:[]),...$$("[data-plot]",e)]){observer?.unobserve(x);jobs.delete(+x.dataset.plot)}
}
const takeOut=e=>{release(e);e.remove()},swap=(x,y)=>{release(x);x.replaceWith(y)};
function patch(a,b){
  let x=a.firstChild;
  for(const y of [...b.childNodes]){
    if(y.id&&x&&x.id!==y.id){
      let z=x;while(z&&z.id!==y.id)z=z.nextSibling;
      if(!z){a.insertBefore(y,x);continue}
      while(x!==z){const n=x.nextSibling;takeOut(x);x=n}
    }
    if(!x){a.append(y);continue}
    const next=x.nextSibling;
    if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName)swap(x,y);
    else if(x.nodeType!==1){if(x.data!==y.data)x.data=y.data}
    else if(x.dataset?.plot){
      if(x.className===y.className&&x._job&&!x.querySelector(".chartempty")&&JSON.stringify(x._job)===JSON.stringify(jobOf(y)))release(y);else swap(x,y);
    }else{
      const mine=n=>n==="open"&&x.nodeName==="DETAILS"||n==="style"&&x.nodeName==="TEXTAREA";
      for(const {name} of [...x.attributes])if(!mine(name)&&!y.hasAttribute(name))x.removeAttribute(name);
      for(const {name,value} of [...y.attributes])if(!mine(name)&&x.getAttribute(name)!==value)x.setAttribute(name,value);
      if(x.nodeName==="TEXTAREA"){if(x.value!==y.value)x.value=y.value}else patch(x,y);
    }
    x=next;
  }
  while(x){const n=x.nextSibling;takeOut(x);x=n}
}
const jobs=new Map();
let jobCounter=0;
const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(entries=>{
  for(const e of entries)if(e.contentRect.width>0)drawSlot(e.target);
}):null;
function slot(type,data,height,cls="",label=""){
  const id=++jobCounter;
  jobs.set(id,{type,data,height,label});
  return `<div class="plot ${cls}" data-plot="${id}" style="height:${height}px"${type==="spark"?` role="img" aria-label="${h(label)}"`:` aria-label="${h(label)}"`}></div>`;
}
function mount(root){
  for(const el of $$("[data-plot]",root)){
    const id=+el.dataset.plot;
    if(!jobs.has(id))continue;
    el._job=jobs.get(id);jobs.delete(id);
    if(observer)observer.observe(el);
    if(el.clientWidth>0)drawSlot(el);
  }
  for(const el of $$("textarea[data-grow]",root))autoSize(el);
}
function setHTML(root,html){
  if(!root)return;
  for(const el of $$("[data-plot]",root))observer?.unobserve(el);
  root.innerHTML=html;
  mount(root);
}
function drawSlot(el,force=false){
  const w=el.clientWidth,j=el._job;
  if(!w||!j||(!force&&el._width===w))return;
  el._width=w;
  el.onpointermove=null;el.onpointerleave=null;el.onkeydown=null;el.onfocus=null;el.onblur=null;
  if(j.type==="spark")drawSpark(el,w,j);
  else if(j.type==="line")drawLine(el,w,j);
  else if(j.type==="kospi")drawKospi(el,w,j);
}
if(typeof document!=="undefined")document.addEventListener("toggle",e=>{
  if(e.target.tagName==="DETAILS"&&e.target.open)requestAnimationFrame(()=>{
    for(const a of $$("[data-plot]",e.target))drawSlot(a,true);
  });
},true);
let resizeFrame;
if(typeof window!=="undefined"&&window.addEventListener)window.addEventListener("resize",()=>{
  cancelAnimationFrame(resizeFrame);
  resizeFrame=requestAnimationFrame(()=>{
    for(const a of $$("textarea[data-grow]"))autoSize(a);
    if(!observer)for(const a of $$("[data-plot]"))drawSlot(a);
  });
});
const ink="#b4b6bf",green="#85cdaa",red="#d78c74",gray="#798dd0",gold="#9ba1b7",grid="rgba(163,172,207,.09)",axis="#9097ad";
const refCol=c=>({"#daaa7d":"#d78c74","#80a5d4":"#82c6d5"}[c]||c);
const svg=(w,height,body)=>`<svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" aria-hidden="true" focusable="false">${body}</svg>`;
const line=(x,y,a,b,color=grid,extra="")=>`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${color}" ${extra}/>`;
const st=(x,y,t,size=11,color=axis,anchor="start",weight=400)=>`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}">${h(t)}</text>`;
const circle=(x,y,r,color)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const path=(d,color,width=1.7,dash="")=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash?` stroke-dasharray="${dash}"`:""}/>`;
const coord=x=>Number(x.toFixed(2));
function trace(points,x,y){
  let d="",newPart=true;
  for(const p of points){
    if(!finite(p[1])){newPart=true;continue}
    d+=(newPart?"M":"L")+coord(x(p[0]))+" "+coord(y(p[1]))+" ";
    newPart=false;
  }
  return d;
}
function rangeOf(values,zero=false){
  const v=values.filter(finite).map(Number);
  if(!v.length)return [0,1];
  let lo=Math.min(...v),hi=Math.max(...v);
  if(zero){lo=Math.min(0,lo);hi=Math.max(0,hi)}
  const delta=hi-lo||Math.max(Math.abs(hi)*.04,1);
  if(lo===hi){lo-=delta*.5;hi+=delta*.5}
  return [lo,hi];
}
function spark(p,label,height=34){
  const points=arr(p).map(v=>number(Array.isArray(v)?v[1]:v));
  const valid=points.filter(finite);
  const desc=valid.length?`${label||"추세"} ${fmt(valid[0])}에서 ${fmt(valid.at(-1))}`:`${label||"추세"} 자료 없음`;
  return slot("spark",points,height,"spark",desc);
}
function drawSpark(el,w,j){
  const v=j.data,H=j.height,valid=v.filter(finite);
  if(!valid.length){el.innerHTML='<div class="chartempty">—</div>';return}
  const [lo,hi]=rangeOf(valid),x=i=>3+(w-6)*(v.length===1?.5:i/(v.length-1)),y=n=>4+(H-8)*(hi-n)/(hi-lo);
  const d=trace(v.map((a,i)=>[i,a]),x,y);
  let last=v.length-1;while(last>0&&!finite(v[last]))last--;
  el.innerHTML=svg(w,H,(H>50?`<path d="${d}L${coord(x(last))} ${H}L3 ${H}Z" fill="#82c6d5" opacity=".16"/>`:"")+path(d,"#82c6d5",H>50?2.1:1.7)+circle(x(last),y(v[last]),H>50?3.2:2.4,"#82c6d5"));
}
function nearest(values,n){
  let l=0,r=values.length-1;
  while(l<r){const m=(l+r)>>1;if(values[m]<n)l=m+1;else r=m}
  return l>0&&Math.abs(values[l-1]-n)<=Math.abs(values[l]-n)?l-1:l;
}
function interactive(el,dates,xAt,show,clear,label){
  let current=dates.length-1;
  const update=i=>{
    current=clamp(i,0,dates.length-1);
    const desc=show(current);
    el.setAttribute("aria-valuenow",String(current+1));
    el.setAttribute("aria-valuetext",desc||dateLabel(fromTs(dates[current]),true));
  };
  el.tabIndex=0;el.setAttribute("role","slider");
  el.setAttribute("aria-label",label+" 날짜별 값");
  el.setAttribute("aria-valuemin","1");el.setAttribute("aria-valuemax",String(dates.length));
  el.setAttribute("aria-valuenow",String(dates.length));
  el.setAttribute("aria-valuetext",dateLabel(fromTs(dates.at(-1)),true));
  el.onpointermove=e=>{
    if(e.pointerType==="touch"&&e.buttons===0)return;
    const rect=el.getBoundingClientRect();
    update(nearest(xAt,e.clientX-rect.left));
  };
  el.onpointerdown=e=>{if(e.pointerType==="touch")update(nearest(xAt,e.clientX-el.getBoundingClientRect().left))};
  el.onpointerleave=()=>{if(document.activeElement!==el)clear()};
  el.onfocus=()=>update(current);
  el.onblur=clear;
  el.onkeydown=e=>{
    let n=current;
    if(e.key==="ArrowLeft"||e.key==="ArrowDown")n--;
    else if(e.key==="ArrowRight"||e.key==="ArrowUp")n++;
    else if(e.key==="Home")n=0;
    else if(e.key==="End")n=dates.length-1;
    else if(e.key==="PageDown")n-=10;
    else if(e.key==="PageUp")n+=10;
    else if(e.key==="Escape"){el.blur();return}
    else return;
    e.preventDefault();update(n);
  };
}
function lineSlot(sets,names,ref,label,height=154,months=0,dash,colors,dots,marks){
  return slot("line",{sets,names,ref:number(ref),months,dash,colors,dots,marks},height,"",label);
}
function drawLine(el,w,j){
  let {sets,names,ref,months}=j.data;
  const H=j.height;
  let all=sets.flat().filter(a=>Number.isFinite(a[0]));
  if(!all.some(a=>finite(a[1]))){
    el.innerHTML=`<div class="chartempty">${lost("outside")}</div>`;return;
  }
  const end=Math.max(...all.map(a=>a[0]));
  const min=months?minusMonths(end,months):-Infinity;
  sets=sets.map(s=>s.filter(a=>a[0]>=min&&a[0]<=end));
  all=sets.flat();
  const valid=all.filter(a=>finite(a[1]));
  if(!valid.length){el.innerHTML='<div class="chartempty">자료 없음</div>';return}
  const dates=[...new Set(all.map(a=>a[0]))].sort((a,b)=>a-b);
  const [lo,hi]=rangeOf([...valid.map(a=>a[1]),ref]);
  const span=hi-lo;
  const decimals=span<.1?3:span<10?2:span<100?1:0;
  const axisVal=v=>fmt(v,decimals);
  const left=4,right=w-Math.min(73,Math.max(38,Math.max(axisVal(lo).length,axisVal(hi).length)*6.7+9));
  const top=13,bottom=H-25;
  const x=t=>dates.length===1?(left+right)/2:left+(right-left)*(t-dates[0])/(dates.at(-1)-dates[0]);
  const y=v=>top+(bottom-top)*(hi-v)/(hi-lo);
  let out="";
  const ticks=[hi,(lo+hi)/2,lo];
  for(const tick of ticks){
    out+=line(left,y(tick),right,y(tick));
    if(ref===null||Math.abs(y(tick)-y(ref))>12)out+=st(w-1,y(tick)+4,axisVal(tick),10.5,axis,"end");
  }
  if(ref!==null){
    out+=line(left,y(ref),right,y(ref),gold,'stroke-dasharray="4 4"');
    out+=st(w-1,y(ref)+4,fmt(ref),10.5,gold,"end",600);
  }
  const timeLabel=t=>{
    const d=new Date(t);
    return dates.at(-1)-dates[0]>150*86400000?`${String(d.getUTCFullYear()).slice(-2)}.${pad(d.getUTCMonth()+1)}`:`${d.getUTCMonth()+1}/${d.getUTCDate()}`;
  };
  if(dates.length===1)out+=st(x(dates[0]),H-4,timeLabel(dates[0]),10.5,axis,"middle");
  else{
    out+=st(left,H-4,timeLabel(dates[0]),10.5);
    if(dates.length>3&&w>235){
      const midT=(dates[0]+dates.at(-1))/2;
      const t=dates[nearest(dates,midT)];
      if(x(t)>left+48&&x(t)<right-48)out+=st(x(t),H-4,timeLabel(t),10.5,axis,"middle");
    }
    out+=st(right,H-4,timeLabel(dates.at(-1)),10.5,axis,"end");
  }
  const dash=j.data.dash||[],dots=j.data.dots||[],colors=(j.data.colors||["#82c6d5","#6e85cc","#d5c284","#d78c74"]).map(refCol);
  const colOf=i=>colors[dash.includes(i)?(i-2)%colors.length:i%colors.length];
  const maps=sets.map(s=>new Map(s));
  if(sets.length===1){const s=sets[0].filter(a=>finite(a[1])),g="g"+(++jobCounter);if(s.length>1)out+=`<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#82c6d5" stop-opacity=".25"/><stop offset="1" stop-color="#82c6d5" stop-opacity=".01"/></linearGradient></defs><path d="${trace(s,x,y)}L${coord(x(s.at(-1)[0]))} ${bottom}L${coord(x(s[0][0]))} ${bottom}Z" fill="url(#${g})"/>`}
  if(dash.length&&sets[dash[0]]?.length){
    const ds=sets[dash[0]].filter(a=>finite(a[1]));
    if(ds.length){const sx=x(ds[0][0]);if(sx>left&&sx<right)out+=`<rect x="${coord(sx)}" y="${top}" width="${coord(right-sx)}" height="${coord(bottom-top)}" fill="rgba(93,117,195,.065)" rx="4"/>`+line(sx,top,sx,bottom,"rgba(153,162,198,.3)",'stroke-dasharray="2 3"');}
  }
  sets.forEach((s,i)=>{
    const color=colOf(i);
    out+=path(trace(s,x,y),color,dash.includes(i)?2:2.3,dash.includes(i)?"5 4":"");
    const v=s.filter(a=>finite(a[1]));
    if(v.length){
      const p=v.at(-1);
      if(dots.includes(i)){
        for(const a of v.slice(0,-1))out+=circle(x(a[0]),y(a[1]),2.3,color);
        out+=`<circle cx="${coord(x(p[0]))}" cy="${coord(y(p[1]))}" r="4.3" fill="${color}" stroke="#171925" stroke-width="1.5"/>`;
      }else{
        out+=`<circle cx="${coord(x(p[0]))}" cy="${coord(y(p[1]))}" r="6.5" fill="${color}" opacity=".20"/>`+circle(x(p[0]),y(p[1]),3.2,color);
        if(v.length<4)for(const a of v.slice(0,-1))out+=circle(x(a[0]),y(a[1]),2.3,color);
      }
    }
  });
  // 회사가 한 말과 계약: 그날이 든 주에 점을 찍고, 올리면 날짜와 한 줄이 나온다
  const mk=new Map();for(const [d,t] of arr(j.data.marks)){const k=dates.find(a=>a>=stamp(d))??dates.at(-1);mk.set(k,[...(mk.get(k)||[]),`${shortDate(d)} ${t}`])}
  for(const k of mk.keys()){const v=maps[0].get(k);if(finite(v))out+=`<circle class="evdot" cx="${coord(x(k))}" cy="${coord(y(v))}" r="4.6"/>`}
  out+='<g data-cursor visibility="hidden"></g>';
  el.innerHTML=svg(w,H,out)+'<div class="tip" hidden></div>';
  const cursor=el.querySelector("[data-cursor]"),tip=el.querySelector(".tip");
  const show=i=>{
    const t=dates[i],xx=x(t);
    let body=line(xx,top-4,xx,bottom,"rgba(153,162,198,.55)",'stroke-dasharray="3 3"');
    const values=[dateLabel(fromTs(t),true)];
    maps.forEach((m,k)=>{
      const v=m.get(t);
      if(!finite(v))return;
      body+=circle(xx,y(v),3.5,colOf(k));
      let label=String(names[k]??"").replace(/\s*[+−-]?[\d,.]+(?:%p?|억|조)?\s*$/,"").trim();
      if(!label)label=sets.length===1?j.label:String(names[k]??"");
      values.push(`${label} ${fmt(v,4)}`);
    });
    if(mk.has(t))values.push(...mk.get(t));
    cursor.innerHTML=body;cursor.setAttribute("visibility","visible");
    tip.textContent=values.join("\n");tip.hidden=false;
    tip.style.left=xx>w*.53?"5px":"auto";tip.style.right=xx>w*.53?"auto":"5px";
    return values.join(", ");
  };
  interactive(el,dates,dates.map(x),show,()=>{cursor.setAttribute("visibility","hidden");tip.hidden=true},j.label);
}
function lateText(rows,r,k,text){
  if(k<4||finite(r[k]))return text(r[k],k);
  const q=rows.filter(a=>a[0]<=r[0]&&finite(a[k])).at(-1);
  return q?`${text(q[k],k)} (${shortDate(fromTs(q[0]))})`:"못 받음";
}
function drawKospi(el,w,j){
  const H=j.height;
  const all=j.data.months>12?kLong:kRows,last=all.at(-1)?.[0];
  const rows=Number.isFinite(last)?all.filter(r=>r[0]>=minusMonths(last,j.data.months)):[];
  if(!rows.length){el.innerHTML='<div class="chartempty">자료 없음</div>';return}
  const narrow=w<550,left=narrow?102:134,right=w-(narrow?8:58);
  const rowspec=[
    {n:"코스피",k:1,other:2,h:116},
    {n:"거래량",k:3,h:54,bar:true},
    {n:"외국인",k:4,h:74,flow:true},
    {n:"연기금",k:5,h:74,flow:true},
    {n:"사모펀드",k:6,h:74,flow:true},
    {n:"신용잔고",k:7,h:72}
  ];
  const dates=rows.map(r=>r[0]);
  const x=i=>left+(right-left)*(rows.length===1?.5:i/(rows.length-1));
  let out=st(1,15,dateLabel(fromTs(dates.at(-1)),true),narrow?11:12,ink,"start",650);
  out=out.replace("<text ","<text data-kdate ");
  const tickCount=narrow?3:6;
  let tickIndex=[...new Set(Array.from({length:tickCount},(_,i)=>Math.round((rows.length-1)*i/(tickCount-1))))];
  for(const i of tickIndex){
    const d=new Date(dates[i]),xx=x(i);
    out+=line(xx,26,xx,H-24,"rgba(153,162,198,.065)");
    const label=j.data.months>12?`${String(d.getUTCFullYear()).slice(-2)}.${pad(d.getUTCMonth()+1)}`:shortDate(fromTs(dates[i]));
    out+=st(xx,H-6,label,10.5,axis,i===0?"start":i===rows.length-1?"end":"middle");
  }
  let top=26;
  const scales=[];
  const valueText=(v,k)=>finite(v)?(k>=4&&k<=6&&v>0?"+":"")+fmt(v,k<=2?2:1):"—";
  for(const spec of rowspec){
    const {n,k,other,h:height,bar,flow}=spec;
    const values=rows.map(a=>a[k]);
    if(other)values.push(...rows.map(a=>a[other]));
    const enough=values.some(finite);
    let [lo,hi]=rangeOf(values,bar||flow);
    if(bar)lo=0;
    const t=top+8,b=top+height-9;
    const y=v=>t+(b-t)*(hi-v)/(hi-lo||1);
    scales.push({k,y,t,b,other,enough});
    out+=line(0,top,w,top,"rgba(153,162,198,.10)");
    out+=st(2,top+19,n,narrow?12:13,ink,"start",650);
    const label=(k,yy,color=ink)=>st(2,yy,lateText(rows,rows.at(-1),k,valueText),narrow?11.5:13,color,"start",600).replace("<text ",`<text data-kvalue="${k}" `);
    out+=label(k,top+37);
    if(other){
      out+=st(2,top+61,"60일선",11,axis);
      out+=label(other,top+78,gray);
    }
    if(flow||k===7)out+=st(2,top+54,flow?"20일 · 억 원":"억 원",10,axis);
    if(enough){
      if(!narrow){
        out+=st(w-1,t+5,fmt(hi,0),10,axis,"end");
        if(!bar)out+=st(w-1,b,fmt(lo,0),10,axis,"end");
      }
      if(flow||bar)out+=line(left,y(0),right,y(0),"rgba(153,162,198,.28)");
      if(bar||flow){
        const bw=clamp((right-left)/rows.length*.8,.65,7);
        let upPath="",downPath="";
        rows.forEach((r,i)=>{
          if(!finite(r[k]))return;
          const seg=`M${coord(x(i))} ${coord(y(0))}V${coord(y(r[k]))}`;
          if(r[k]<0)downPath+=seg;else upPath+=seg;
        });
        out+=`<path d="${upPath}" stroke="${bar?"#5c678d":green}" stroke-width="${bw}" stroke-linecap="round" fill="none"/><path d="${downPath}" stroke="${red}" stroke-width="${bw}" stroke-linecap="round" opacity=".88" fill="none"/>`;
      }else{
        out+=path(trace(rows.map((r,i)=>[i,r[k]]),i=>x(i),y),ink,narrow?1.5:1.9);
        if(other)out+=path(trace(rows.map((r,i)=>[i,r[other]]),i=>x(i),y),gray,1.6,"5 3");
        if(rows.length===1&&finite(rows[0][k]))out+=circle(x(0),y(rows[0][k]),2.5,ink);
      }
    }else out+=st((left+right)/2,top+height/2+4,"못 받음",11,axis,"middle");
    top+=height;
  }
  out+=line(0,top,w,top,"rgba(153,162,198,.10)")+'<g data-cross></g>';
  el.innerHTML=svg(w,H,out);
  const cross=el.querySelector("[data-cross]");
  const show=i=>{
    const r=rows[i],xx=x(i);
    const date=dateLabel(fromTs(r[0]),true);
    el.querySelector("[data-kdate]").textContent=date;
    let cursor=line(xx,24,xx,top,"rgba(153,162,198,.55)",'stroke-dasharray="3 3"');
    const desc=[date];
    for(const [idx,s] of scales.entries()){
      for(const k of [s.k,s.other].filter(Boolean)){
        const node=el.querySelector(`[data-kvalue="${k}"]`);
        node.textContent=lateText(rows,r,k,valueText);
        if(k>=4&&k<=6)node.setAttribute("fill",r[k]>0?green:r[k]<0?red:ink);
        if(finite(r[k]))cursor+=circle(xx,s.y(r[k]),k===2?2.5:3,k===2?gray:k>=4&&k<=6?r[k]<0?red:green:ink);
        desc.push(`${k===2?"60일선":rowspec[idx].n} ${valueText(r[k],k)}`);
      }
    }
    cross.innerHTML=cursor;
    return desc.join(", ");
  };
  const reset=()=>{const text=show(rows.length-1);cross.innerHTML="";el.setAttribute("aria-valuenow",String(rows.length));el.setAttribute("aria-valuetext",text)};
  interactive(el,dates,rows.map((_,i)=>x(i)),show,reset,j.label);
  reset();
}
// ── 상태 ──
const pages=["전략","관심종목","연간 캘린더","채널과 리포트","자유노트"];
const PATH=["","watch","calendar","channel","note"],pageOf=()=>typeof location==="undefined"?0:Math.max(0,PATH.indexOf(location.hash.slice(1))),seat={};   // 페이지마다 주소가 있어 뒤로 가기와 새로 고침이 된다
let page=0,mode="",marketPeriod=12,kPeriod=12,pickI=0,focusBefore=null,toastTimer=0;
let IO={},SK=null,EVQ=null,DB={},TODAY="";
// 메모, 노트, 내 답은 자료를 다시 받아 그려도 그대로 둔다. state: 'loading' | 'ok' | 'fail'
const memo={v:"",saved:"",at:null,state:"loading",msg:""};
const notes=[0,1].map(()=>({v:"",saved:"",at:null,state:"loading",msg:""}));
const votes={rows:[],state:"loading",busy:false,msg:""};

const failed=(...k)=>k.some(x=>arr(D.fail).includes(x));
const calls=()=>failed("v2_calls");
const waiting=k=>arr(D.wait).includes(k),lost=k=>waiting(k)?"불러오는 중":"못 받음";   // 나눠 그리는 동안 아직 안 온 것은 못 받은 것이 아니다
// 빈 칸: 표를 못 받은 것과 아직 없는 것을 가른다
const none=(fail=calls())=>`<div class="empty">${fail?"못 받음":"아직 없음"}</div>`;
const filled=v=>Array.isArray(v)?v.length>0:v&&typeof v==="object"?Object.keys(v).length>0:v!==undefined&&v!==null&&v!=="";
const GCx=()=>typeof GC!=="undefined"?GC:root.GC;
const when=v=>{const t=Date.parse(v);if(!Number.isFinite(t))return "";const k=new Date(t+9*3600e3).toISOString();return `${+k.slice(5,7)}/${+k.slice(8,10)} ${k.slice(11,16)}`};

const isSat=d=>!!d&&new Date(d+"T00:00:00Z").getUTCDay()===6;
// 다른 날에 ‘토요일’을 누르면 지난 토요일의 글을 연다. ‘평일’을 누르면 보던 날로 돌아온다
let before=null;
async function goMode(v){
  const sat=v==="sat"?arr(T.days).find(d=>isSat(d)&&d<=T.date):null,to=v==="sat"?(isSat(T.date)?null:sat):before,from=T.date===T.days?.[0]?"":T.date;
  if(to!=null&&IO.reopen){try{await IO.reopen(D,to||null)}catch{notify("그날의 글을 열지 못했습니다");return}before=v==="sat"?from:null;mode=v;draw(D);root.scrollTo?.({top:0,behavior:"instant"});return}
  before=null;mode=v;render();
}
function draw(data,io,same=false){
  if(io)IO=io;
  initData(data);
  TODAY=today();
  if(!mode)mode=isSat(TODAY)?"sat":"day";   // 일요일은 평일과 같다(1/2 사용자)
  takeSaved();
  build();
  pickI=clamp(pickI,0,Math.max(0,arr(D.picks).length-1));
  if(typeof document!=="undefined"&&$("#main"))render(false,same);
}
// 이어서 온 자료로 다시 그린다. 바뀐 곳만 고쳐 깜빡이지 않게 하고(1/2 사용자), 보던 자리와 펼쳐 둔 칸은 그대로 둔다
function refresh(data,io){
  const name=d=>d.id||d.querySelector("summary")?.textContent.slice(0,40),open=new Set($$("#main details[open]").map(name)),y=scrollY,at=$$("#main section[id]").filter(e=>e.getBoundingClientRect().top<140).at(-1),top=at?.getBoundingClientRect().top;
  draw(data,io,true);for(const d of $$("#main details"))if(open.has(name(d)))d.open=true;
  const now=y>0&&at&&document.getElementById(at.id);scrollTo({top:now?scrollY+now.getBoundingClientRect().top-top:y,behavior:"instant"});
}
// 불러온 메모와 노트, 내 답을 받는다. 이미 불러온 것은 덮지 않는다
function takeSaved(){
  const m=D.memo;
  if(m&&m.ok!==false&&memo.state==="ok")takeText(-1,m);
  if(m&&memo.state!=="ok")Object.assign(memo,m.ok===false?{state:"fail"}:{v:m.v||"",saved:m.v||"",at:m.at||null,state:"ok"});
  arr(D.notes).forEach((n,i)=>{
    if(!notes[i])return;if(notes[i].state==="ok"){if(n&&n.ok!==false&&typeof n==="object")takeText(i,{v:n.html||"",at:n.at||null});return}
    const o=typeof n==="string"?{ok:true,html:n}:n;
    Object.assign(notes[i],o.ok===false?{state:"fail"}:{v:o.html||"",saved:o.html||"",at:o.at||null,state:"ok"});
  });
  if(D.votes){const L=arr(D.votes),has=new Set(L.map(r=>r.id));votes.rows=[...L,...votes.rows.filter(r=>!has.has(r.id))];votes.state="ok";votes.msg=""}
  else if(failed("op_votes"))votes.state="fail";
}
function build(){
  SK=null;EVQ=null;
  const G=GCx(),S=root.StockCore,E=root.EvCore;
  if(!DB.follow||!G)return;
  try{
    const weekly=DB.weekly||{dates:[],stocks:[],weeks:[]};
    weekly.byCode=weekly.byCode||new Map(arr(weekly.stocks).map(s=>[s.c,s]));
    if(S)SK=S.build(G,{weekly,follow:DB.follow,weeks:DB.weeks,extra:DB.extra||{},reports:DB.reports,lens:DB.lens,today:TODAY,daily:DB.daily});
    if(E)EVQ=E.build({rows:DB.ev,follow:DB.follow,today:TODAY});
  }catch(e){console.warn("종목 계산 실패",e);SK=null}
}

// ── 전략 ──
const sect=(id,title,body,tools="",sub="",bare=false)=>section(id,title,body,tools,sub).replace('class="section"',`class="section${bare?" bare":""}"`);
const cssTone=v=>["up","mid","dn"].includes(v)?v:"";
const memoStamp=()=>memo.msg||(memo.state==="loading"?"불러오는 중":memo.state==="fail"?"불러오기 실패. 새로 고쳐 주세요":memo.at?`${when(memo.at)} 저장`:"");
// 글 칸 하나: -1 내 메모, 0·1 자유노트. 다른 기기에서 먼저 고쳤으면 저장을 멈추고 어떻게 할지 묻는다
const slotOf=i=>i<0?memo:notes[i],plainOf=v=>{const t=String(v).replace(/<[^>]*>/g," ").replace(/&\w+;/g," ").replace(/\s+/g," ").trim();return t.length>80?t.slice(0,80)+"…":t||"(빈 글)"};
const clashBox=i=>{const c=slotOf(i).clash;return c?`<div class="clash" role="alert"><p><b>다른 기기나 창에서 이 글을 먼저 고쳤습니다.</b> 아직 저장하지 않았습니다.<br><small>저쪽 글: ${h(plainOf(c.v))}</small></p><div class="actions">${[["both","둘 다 남기기"],["mine","이 글로 저장"],["theirs","저쪽 글로 바꾸기"]].map(([k,n])=>`<button type="button" class="btn" data-action="clash" data-key="${i}" data-value="${k}">${n}</button>`).join("")}</div></div>`:""};
const showClash=i=>{const el=typeof document!=="undefined"&&document.getElementById(`clash${i}`);if(el)el.innerHTML=clashBox(i)};
const fillText=i=>{if(typeof document==="undefined")return;const el=i<0?$("#memo"):$(`[data-fnote="${i}"]`),n=slotOf(i);if(!el)return;if(i<0){el.value=n.v;autoSize(el)}else el.innerHTML=n.v};
// 다른 곳에서 고친 새 글을 받는다. 여기서 쓰던 것이 있으면 건드리지 않는다(저장할 때 묻는다)
function takeText(i,r){const n=slotOf(i);if(!r||n.state!=="ok"||n.clash||n.v!==n.saved||(n.at&&r.at&&Date.parse(r.at)<=Date.parse(n.at)))return false;n.at=r.at||n.at;if(r.v===n.v)return false;n.v=n.saved=r.v;return true}
async function pull(){if(!IO.texts)return;try{const L=await IO.texts();L.forEach((r,k)=>{const el=typeof document!=="undefined"&&(k?$(`[data-fnote="${k-1}"]`):$("#memo"));if(takeText(k-1,r)&&el)fillText(k-1)})}catch(e){console.warn("메모 다시 읽기 실패",e)}}
async function settleClash(i,how){
  const n=slotOf(i),c=n.clash;if(!c)return;n.clash=null;n.saved=c.v;n.at=c.at;
  if(how==="theirs")n.v=c.v;else if(how==="both")n.v=i<0?`${c.v}\n\n${n.v}`:`${c.v}<br><br>${n.v}`;
  showClash(i);fillText(i);if(i<0){memoMsg("");await saveMemo()}else{noteMsg(i,"");await saveNote(i)}
}
const memoBox=()=>`<div class="memo"><label for="memo">내 메모</label><textarea data-grow rows="1" id="memo" spellcheck="false" placeholder="${memo.state==="ok"?"생각나는 것을 적어 두세요.":""}"${memo.state==="ok"?"":" disabled"}>${h(memo.v)}</textarea><small class="memost" id="memost">${h(memoStamp())}</small><div id="clash-1">${clashBox(-1)}</div></div>`;
const voteDate=()=>dateKey(mode==="sat"?T.date:T.dayDate);
const myVote=d=>votes.rows.filter(r=>r.for_date===d).reduce((a,r)=>(!a||String(r.at||"")>=String(a.at||"")?r:a),null)?.v;
function voteBox(){
  const d=voteDate(),v=d?myVote(d):null,off=!d||votes.state!=="ok"||votes.busy;
  const msg=votes.state==="fail"?"내 답을 못 불러옴":votes.msg;
  return `<div class="vote" role="group" aria-label="이 결론에 대한 내 답"><div>${[["yes","동의"],["no","비동의"],["dk","모름"]].map(([a,n])=>`<button type="button" data-action="vote" data-value="${a}" aria-pressed="${v===a}"${off?" disabled":""}>${n}</button>`).join("")}</div>${msg?`<small class="dn">${h(msg)}</small>`:""}</div>`;
}
const concBox=(k,c)=>{c=arr(c);return `<div class="conc"><div class="conctop"><p class="kicker">${k}</p>${voteBox()}</div>${c[0]?`<h1>${h(c[0])}</h1><p class="then">${h(c[1])}</p>`:none()}</div>`};
const shortBox=()=>`<div class="short"><div class="between"><h3>섹터 단기 방향</h3><small>앞으로 20거래일</small></div>${arr(T.short).length?arr(T.short).map(x=>`<div class="sh"><span class="shd ${h(x.dir)}">${{up:"↗",mid:"→",dn:"↘"}[x.dir]||""} ${h(x.w)}</span><b>${h(x.n)} <small>${h(x.mk)}</small></b><span>${h(x.why)}<em>${h(x.do)}</em></span><small class="shp">${x.p==null?"확률 안 적음":`시장보다 나을 확률 <b>${h(x.p)}%</b>`}</small></div>`).join(""):none()}<p class="src">방향은 시험한 신호가 아니라 판단이다. 20거래일 뒤 지수보다 나았는지로 채점한다(평소 50%). 반짝 투자는 총 투자금의 5% 안에서만.</p></div>`;
const RV=()=>root.V2Review||{html:()=>"",gate:()=>"",verdict:()=>"",days:()=>""},kit={h,fold,tag,fmt,sign,shortDate,dateLabel};
const pastLog=t=>waiting("outside")?'<p class="src">지난 기록은 불러오는 중</p>':RV().html(t,kit);   // 일부만 온 기록으로 센 수를 보이지 않는다
const core=()=>`<article class="card corebox">${RV().gate(T,kit)}${arr(T.core).length?`<dl class="core">${arr(T.core).map(r=>`<div><dt>${h(r[0])}</dt><dd>${h(r[1])}</dd><small>${h(r[2])}</small></div>`).join("")}</dl>`:none()}${shortBox()}${arr(T.why).length?`<details class="more"><summary>자세한 까닭과 출처 ${chev}</summary><div class="whys">${arr(T.why).map(w=>`<div><h3>${h(w.t)}</h3><p>${h(w.b)}</p><small>${h(w.s)}</small></div>`).join("")}</div></details>`:""}</article>`;
const weekdays=()=>`<section id="overview" style="display:grid;gap:16px"><div class="dayhead">${concBox(T.date&&T.date!==TODAY?`${dateLabel(T.date,false,true)}의 결론`:"오늘의 결론",T.conclusion)}${memoBox()}</div>${core()}</section>`;
// 토요일(1/2 사용자): 지난주를 돌아보고 다음 주에 볼 것만. 차트, 섹터, 미인주, 쟁점은 같은 날의 평일 화면에 있다
const comparison=()=>{const a=arr(T.areas);return `<section id="comparison" class="satconc">${concBox("다음 주의 결론",arr(T.satConclusion).map((x,i)=>i?x:String(x).replace(/^오늘은 /,"")))}<article class="card corebox">${RV().gate(T,kit)}${arr(T.core).length?`<dl class="core">${arr(T.core).map(r=>`<div><dt>${h(r[0])}</dt><dd>${h(r[1])}</dd><small>${h(r[2])}</small></div>`).join("")}</dl>`:none()}${a.length?fold("일곱 영역의 판정",T.clash||"",`${a.length}개 영역`,`<table class="tbl"><tbody>${a.map(r=>`<tr><th style="width:18%">${h(r[0])}</th><td class="strong" style="width:26%">${h(r[1])}</td><td class="muted">${h(r[2])}</td></tr>`).join("")}</tbody></table>`):""}</article></section>`};
function overview(){
  const flow=arr(T.flow),week=arr(T.week);
  return `<section class="hero" id="overview"><article class="card story"><p class="kicker">지난주 돌아보기</p>${T.saturdayTitle?`<h1>${h(T.saturdayTitle)}</h1>`:""}${flow.length?`<dl>${flow.map(a=>`<div class="fl"><dt>${h(String(a.head??"").replace(/\.$/,""))}</dt><dd>${h(a.body)}</dd></div>`).join("")}</dl>`:none()}</article>
  <div class="col">${memoBox()}<article class="card" id="changed"><h2 style="margin-bottom:9px">달라진 숫자</h2>${week.length?week.map(a=>`<div class="wk"><b>${h(a.name)}</b><span><b class="v ${cssTone(a.tone)}">${h(a.now)}</b> ${a.before?`<span class="was">${h(a.before)}${/예상|없음/.test(a.before)?"":"에서"}</span>`:""}</span><span class="rd_">${h(a.read)}</span></div>`).join(""):none()}</article></div></section>`;
}
function cardSpark(lines,ref,t,dashLines,spColors){
  const ls=arr(lines).filter(v=>arr(v).length>1);if(!ls.length)return "";
  const dl=arr(dashLines);
  const W=150,H=40,all=ls.flat().concat(dl.flat()).concat(ref==null?[]:[ref]).filter(finite),lo=Math.min(...all),hi=Math.max(...all),p=(hi-lo)*.12||.1,Y=v=>4+(H-8)*(hi+p-v)/(hi-lo+2*p),col={up:"#85cdaa",mid:"#d5c284",dn:"#d78c74"}[t]||"#82c6d5";
  let o=ref==null?"":line(4,Y(ref),W-6,Y(ref),"rgba(153,162,198,.48)",'stroke-dasharray="3 3"');
  const splitX=dl.length?W-36:W-6;
  ls.slice().reverse().forEach((v,kk)=>{
    const k=ls.length-1-kk,c=spColors?refCol(spColors[k%spColors.length]):(k?"#828aa4":col);
    const Xx=i=>4+(splitX-4)*i/(v.length-1);
    o+=path(v.map((a,i)=>(i?"L":"M")+coord(Xx(i))+" "+coord(Y(a))).join(""),c,k&&!spColors?1.6:2.2);
    o+=circle(Xx(v.length-1),Y(v.at(-1)),k&&!spColors?2.4:3.2,c);
    if(dl[k]&&dl[k].length>1){
      const dv=dl[k],Xd=i=>splitX+(W-6-splitX)*i/(dv.length-1);
      o+=path(dv.map((a,i)=>(i?"L":"M")+coord(Xd(i))+" "+coord(Y(a))).join(""),c,1.9,"3 3");
      o+=circle(Xd(dv.length-1),Y(dv.at(-1)),2.5,c);
    }
  });
  return svg(W,H,o);
}
function card(){
  let g="";
  const rows=arr(T.card);
  return sect("card","이 결론에 쓴 지표",rows.length?`<div class="sc-r hd"><span>항목과 왜 중요한가</span><span>지금</span><span>1년 전</span><span>1년 흐름</span><span>기준선</span><span>위치와 전략에 준 것</span><span>발표</span></div>`+rows.map(r=>{
    const gh=r.g!==g?`<div class="sc-g">${h(r.g)}</div>`:"";g=r.g;
    return gh+`<div class="sc-r"><div class="nm"><b>${h(r.n)}</b><small>${h(r.why)}</small></div><div class="nw"><b class="${cssTone(r.tone)}">${h(r.now)}</b><small>${h(r.asof)}</small></div><div class="y1">${h(r.y1)}</div><div class="sp">${cardSpark(r.sp,r.ref,r.tone,r.spDash,r.spColors)}</div><div class="ln">${h(r.line)}</div><div class="ps">${tag(r.pos,r.tone)}<small>${h(r.sub)}</small></div><div class="rl">${arr(r.rel).map((x,i)=>!i&&/^다음/.test(x)?`<b>${h(x)}</b>`:`<small>${h(x)}</small>`).join("")}</div></div>`;
  }).join(""):none(),"","점선은 기준선, 회색 선은 둘째 값");
}
function pickBody(a){
  const q=arr(a.q).filter(Array.isArray);
  const max=Math.max(1,...q.map(v=>number(v[1])||0));
  const points=arr(a.p).filter(Array.isArray).map(v=>[stamp(v[0]),number(v[1])]).filter(v=>Number.isFinite(v[0])).sort((x,y)=>x[0]-y[0]);
  return `<div class="pickbody"><article><h4>주가와 기준선</h4><div class="legend"><span><i class="swatch"></i>주봉</span>${a.lineName?`<span><i class="swatch ref"></i>${h(a.lineName)}</span>`:""}<span><i class="swatch ev"></i>회사가 한 말과 계약</span></div>
    ${lineSlot([points],[a.name],a.line,a.name,183,0,null,null,null,a.ev)}<ul class="evlist">${arr(a.ev).map(e=>`<li><b>${shortDate(e[0])}</b>${h(e[1])}</li>`).join("")}</ul><p>${h(a.chartNote)}</p></article>
    <article><h4>${txt(a.qUnit,"분기 매출과 이익률")}</h4>
    ${q.length?`<table class="tbl"><thead><tr><th>분기</th><th class="num">매출</th><th class="num">이익률</th></tr></thead><tbody>${q.map(v=>`<tr class="${v[3]?"forecast":""}"><th scope="row">${h(v[0])}${v[3]&&!String(v[0]).includes("전망")?" 전망":""}</th><td class="num"><span class="qbar"><i style="width:${clamp((number(v[1])||0)/max*100,0,100)}%"></i>${fmt(v[1])}</span></td><td class="num">${pct(v[2])}</td></tr>`).join("")}</tbody></table>`:none()}
    <p>${h(a.companyNote)}</p></article>
    <article><h4>업사이드</h4>${[["좋은 쪽",a.upBest],["기준",a.upside],["나쁜 쪽",a.upWorst]].map(([label,v])=>`<div class="scenario"><span>${label}</span><strong class="num ${sign(v)}">${pct(v,true)}</strong></div>`).join("")}${a.upNo?`<p>${h(a.upNo)}</p>`:""}<p>${h(a.valueNote)}</p>${a.upHow?`<p class="quiet">${h(a.upHow)}</p>`:""}</article>
    </div>`;
}
function picks(){
  const L=arr(D.picks),a=L[pickI];
  if(!a)return sect("picks","미인주",none());
  return sect("picks","미인주",`<div class="ptabs" role="tablist">${L.map((x,i)=>`<button type="button" role="tab" data-action="pick" data-value="${i}" aria-selected="${i===pickI}"><b>${h(x.name)}</b><span class="num">${pct(x.upside,true)}</span></button>`).join("")}</div><div class="ppanel" role="tabpanel"><div class="phead"><h3>${h(a.name)}</h3><span>${h(a.px)}</span><b>${h(a.act)}</b></div>${a.gate==="선별"?'<p class="pgate">지금은 골라서만 사는 때라 승인 전 후보다. 살지는 직접 정한다.</p>':a.gate==="중단"?'<p class="pgate">지금은 새로 사기를 멈춘 때다. 지켜보는 후보다.</p>':""}<div class="pfacts"><div><small>${h(a.name)} 주가</small>${h(a.chart)}</div><div><small>${h(a.name)} 실적</small>${h(a.company)}</div><div><small>${h(a.name)} 값</small>${h(a.value)}</div></div>${pickBody(a)}${a.flow?`<p class="pstory"><b>20거래일 순매수</b> 외국인 ${fmt(a.flow[0])}억, 연기금 ${fmt(a.flow[1])}억, 사모 ${fmt(a.flow[2])}억 원(KRX)</p>`:""}${[["이야기",a.story],["깨지는 신호",a.breaks],["인수·합병",a.deal]].filter(x=>x[1]).map(x=>`<p class="pstory"><b>${x[0]}</b> ${h(x[1])}</p>`).join("")}<p class="src">업사이드는 예측이 아니라 계산한 값이다. 증권사 이익 전망 평균에 지금 배수와 섹터 가운데 배수의 중간을 곱했다. 시험한 적은 없다.</p></div>`);
}
const basis=a=>a.basis?`<p class="src"><b>어떻게 셌나</b> ${h(a.basis)}</p>`:"";
const advice=a=>`${a.text?`<p class="explain">${h(a.text)}</p>`:""}${basis(a)}${a.advice?`<div class="advice"><strong>그래서</strong>${h(a.advice)}</div>`:""}`;
const panel=(title,a,body)=>`<article><h3>${title}</h3>${arr(a.rows).length?`<p class="what">${h(a.title??"")}</p>${body(arr(a.rows))}${advice(a)}`:none()}</article>`;
const crashPanel=a=>panel("급락",a,rows=>rows.map(r=>`<div class="odds"><div class="between"><b>${h(r.n)}</b><small class="quiet">${h(r.src)}</small></div><div class="oline"><span>이때</span><i class="now" style="width:${(number(r.p)||0)*1.9}%"></i><em>${h(r.p)}%</em></div><div class="oline"><span>평소</span><i style="width:${(number(r.base)||0)*1.9}%"></i><em>${h(r.base)}%</em></div></div>`).join(""));
const directionPanel=a=>panel("방향",a,rows=>rows.map(r=>{
  const q=arr(r.q),lo=q[0],mid=q[2],hi=q[4];
  if(![lo,mid,hi,r.now].every(finite))return `<div class="way"><div class="between"><b>${h(r.n)}</b></div>${none()}</div>`;
  const a0=lo-(hi-lo)*.04,a1=hi+(hi-lo)*.04,p=v=>clamp((v-a0)/(a1-a0||1)*100,0,100);
  return `<div class="way"><div class="between"><b>${h(r.n)}</b><small class="muted">${h(r.at)}</small></div><div class="track"><span class="here" style="left:${p(r.now)}%">지금 ${fmt(Math.round(r.now))}</span><i style="left:${p(lo)}%;width:${p(hi)-p(lo)}%"></i><u style="left:${p(r.now)}%"></u></div><div class="ends"><span><b>${fmt(lo)}</b><small>나쁜 쪽 끝</small></span><span><b>${fmt(mid)}</b><small>한가운데</small></span><span><b>${fmt(hi)}</b><small>좋은 쪽 끝</small></span></div><p class="upp">지금보다 오를 확률 <b>${h(r.up)}%</b> <small>평소 ${h(r.base)}%</small></p></div>`;
}).join(""));
function cyclePanel(a){
  return `<article><h3>슈퍼사이클</h3>${arr(a.rows).length?`<p class="what">네 칸이 차례로 차는지 본다</p><div class="cyclegrid muted"><span></span>${arr(a.cols).map(c=>`<span>${h(c)}</span>`).join("")}</div>${arr(a.rows).map(r=>`<div class="cycleline"><div class="cyclegrid"><b>${h(r.n)}</b>${arr(r.v).map(n=>`<span class="cyclemark v${Number(n)}">${["아직","일부","참"][n]||"—"}</span>`).join("")}</div><p>${h(r.now)}</p></div>`).join("")}${advice(a)}`:none()}</article>`;
}
const lockedTable=l=>`<table class="tbl"><thead><tr><th>예측</th><th class="num">과거 비율</th><th>무엇을 셌나</th><th class="num">채점하는 날</th></tr></thead><tbody>${l.map(r=>`<tr><th>${h(r[0])}</th><td class="num strong">${h(r[1])}</td><td class="muted" style="padding-left:18px">${h(r[2])}</td><td class="num">${h(r[3])}</td></tr>`).join("")}</tbody></table>`;
function predictions(){
  const l=arr(T.locked);
  return sect("predictions","예측",`<div class="forecastgrid">${crashPanel(obj(T.crash))}${directionPanel(obj(T.direction))}${cyclePanel(obj(T.cycle))}</div>`+pastLog(T),"","",true);
}
function conditions(){
  const c=(a,t,k)=>a?`<div class="condition ${k}"><b class="${t}">${h(a.c)}</b><p>${h(a.then)}</p><p class="act">${h(a.do)}</p></div>`:'<div class="condition n">해당 없음</div>';
  return sect("conditions","이것이 오면",arr(T.ifs).length?`${T.rules?`<p class="rules">${h(T.rules)}</p>`:""}<div class="ifrow ifhead"><span></span><span class="up">좋은 쪽</span><span class="dn">나쁜 쪽</span></div>${arr(T.ifs).map(a=>`<div class="ifrow"><strong>${h(a.d)}</strong>${c(a.good,"up","g")}${c(a.bad,"dn","b")}</div>`).join("")}`:none());
}
function chartCells(charts){
  return `<div class="chartgrid">${charts.map(a=>{const k=arr(a.s),n=arr(a.names),one=k.length===1,cols=a.colors;
    const has=k.some(id=>series(id).length);
    return `<figure class="chartcell"><h3>${h(a.t)}</h3>${!has?"":one?`<div class="bigv">${h(n[0]).replace(/ (\(.*\))$/," <small>$1</small>")}</div>`:`<div class="legend" style="margin-top:5px">${n.map((x,i)=>{const isRef=/^점선/.test(x),st=cols&&!isRef&&cols[i]?` style="background:${refCol(cols[i])}"`:"";return `<span><i class="swatch ${isRef?"ref":"l"+i}"${st}></i>${h(x)}</span>`}).join("")}</div>`}${has?lineSlot(k.map(series),a.tips||n,a.ref??null,a.t,one?132:143,marketPeriod+(a.fwd||0),a.dash,cols,a.dots):`<div class="chartempty miss" style="height:${one?132:143}px">못 받음</div>`}<figcaption>${a.read?h(a.read):'<span class="quiet">읽기 아직 없음</span>'}</figcaption>${a.src?`<small class="src">${h(a.src)}</small>`:""}</figure>`}).join("")}</div>`;
}
function market(){
  const m=arr(T.moreCharts);
  return sect("market","시장 자료",chartCells(arr(T.charts))+fold("더 보는 지표",m.map(a=>a.t).join(" · "),`차트 ${m.length}개`,chartCells(m),"morecharts"),segments("market-period",[[6,"6개월"],[12,"1년"],[36,"3년"],[120,"10년"]],marketPeriod),"점선은 기준선",true);
}
function kospi(){
  const reads=arr(T.flowRead);
  const miss=[failed("v2_sets")&&"수급",failed("credit.json")&&"신용잔고",failed("kospi_val.json")&&failed("kospi_chart.json")&&"코스피"].filter(Boolean);
  const end=kRows.at(-1);
  const flowAt=dateKey(arr(D.kospi).filter(r=>finite(r[4])).at(-1)?.[0]);
  return `<section class="section" id="flow"><div class="sectionhead"><div class="heading"><h2>코스피와 수급</h2>${T.flowTitle?`<p class="detailtitle">${h(T.flowTitle)}</p>`:""}</div>${segments("kospi-period",[[6,"6개월"],[12,"1년"],[36,"3년"],[120,"10년"]],kPeriod)}</div>
  <div class="between flex" style="margin-bottom:9px"><div class="legend"><span><i class="swatch" style="background:#b4b6bf"></i>코스피</span><span><i class="swatch l1"></i>60일선</span><span>수급은 20거래일 누적${kPeriod>12?". 한 주에 한 점, 거래량은 하루 평균":""}${kPeriod>36?". 거래량은 2022년, 신용잔고는 2021년 11월부터":""}</span></div><small class="quiet">날짜별 값은 마우스나 방향키로 확인</small></div>
  <div class="flowchart">${kRows.length?slot("kospi",{months:kPeriod,of:[kRows.length,kLong.length,kRows.at(-1)]},520,"","코스피와 수급"):`<div class="empty">${lost("first")}</div>`}</div>
  <small class="src">코스피 KRX${end?` ${shortDate(fromTs(end[0]))}`:""} · 외국인·연기금·사모 KRX(새 시스템 기록)${flowAt?` ${shortDate(flowAt)}`:""} · 거래량 네이버 · 신용잔고 금융투자협회${miss.length?` · 못 받음: ${miss.join(", ")}`:""}</small>
  <div class="grid4 flowread">${reads.length?reads.map(a=>`<article><h4>${h(a.n)}</h4><p>${h(a.t)}</p></article>`).join(""):none()}</div></section>`;
}
function debate(){
  const a=obj(T.debate),side=(t,L,c)=>`<div><h4 class="${c}">${t}</h4><ul>${arr(L).map(s=>`<li>${h(s[0])} <small class="quiet">${h(s[1])}</small></li>`).join("")}</ul></div>`;
  return sect("debate","쟁점",a.q?`<div class="debatehead"><h3>${h(a.q)}</h3><p>${h(a.answer)}</p></div><div class="grid2 debatecols">${side("이어진다는 근거",a.go,"up")}${side("꺾인다는 근거",a.stop,"dn")}</div><p class="debatewhere">${h(a.where)}</p>`:none());
}
// 섹터: 지금 시스템의 칸을 그대로 쓰고, 줄 앞에 한국과 미국 막대를, 펼친 안에 실물을 더한다. 화면에 붙인 뒤 채운다
const sectors=()=>sect("sectors","섹터",`<div class="cur secs" id="secbox">${SK?"":`<div class="empty">${lost("rest")}</div>`}</div>`,'<div class="legend"><span><i class="swatch"></i>시장보다 강함(오른쪽)</span><span><i class="swatch" style="background:var(--dn)"></i>시장보다 약함(왼쪽)</span></div>',"막대는 13주 동안 그 나라 시장보다 얼마나 더 올랐나. 누르면 이번 주 판단, 다음 확인할 것, 대표 종목, 근거, 주간 기록, 실물");
function fillSectors(from=document){
  const box=from.querySelector("#secbox");if(!box||!SK)return;
  let t;
  try{t=document.createElement("div");t.innerHTML=root.StockView.render(SK,GCx())}catch(e){console.warn("섹터 그리기 실패",e);box.innerHTML='<div class="empty">못 받음</div>';return}
  const bars=obj(T.bars),mx=Math.max(1e-9,...Object.values(bars).flat().filter(finite).map(Math.abs));
  const bar=v=>!finite(v)?'<em class="quiet">자료 없음</em>':`<em class="bars" role="img" aria-label="시장보다 ${v>0?"강함":"약함"}"><i class="${v<0?"minus":""}" style="width:${Math.abs(v)/mx*50}%;${v<0?"right":"left"}:50%"></i></em>`;
  box.innerHTML="";
  for(const c of [...t.querySelectorAll(".sk-scd")]){
    const n=c.querySelector(".d-ct")?.textContent,b=bars[n];
    if(b)c.querySelector(".sk-sone")?.insertAdjacentHTML("beforebegin",`<span class="sbars"><span>한국${bar(b[0])}</span><span>미국${bar(b[1])}</span></span>`);
    c.insertAdjacentHTML("beforeend",RV().verdict(T,n,kit));
    const r=obj(T.real)[n];
    c.insertAdjacentHTML("beforeend",r&&arr(r.s).some(id=>series(id).length)?`<div class="sreal"><h4>실물 · 한국 수출물량지수<small>석 달 평균, 2020년이 100. 이름 옆은 1년 전보다 (한국은행, ${h(r.m)})</small></h4><div class="legend">${arr(r.names).map((x,i)=>`<span><i class="swatch l${i}"></i>${h(x)}</span>`).join("")}</div>${lineSlot(r.s.map(series),r.names,null,"수출물량지수",150,36,null,["#82c6d5","#6e85cc","#d5c284"])}</div>`:`<p class="sreal none"><b>실물</b> ${r?"못 받음":"아직 없음"}</p>`);
    box.append(c);
  }
  if(!box.children.length)box.innerHTML=none(false);
  unlink(box);mount(box);
}
function issues(){
  const list=arr(T.issues);
  return sect("issues","특이점과 뉴스",list.length?`<div class="issues">${list.map(a=>`<details class="issuerow"><summary><span class="dot ${cssTone(a.tone)}"></span><span><strong>${h(a.head)}</strong><span class="so">${h(a.so)}</span></span><small>${h(a.tag)}</small>${chev}</summary>
  <div class="body"><p>${h(a.body)}</p><small>출처 · ${txt(a.src)}</small></div></details>`).join("")}</div>`:none(),"","열면 자세한 내용과 출처");
}
function schedule(){
  const list=arr(T.sched);
  return sect("schedule","경제 일정",list.length?`<div class="schedlabels"><span>날짜</span><span>일정</span><span class="up">좋음</span><span class="dn">주의</span><span></span></div>${list.map(a=>`<details class="schedrow"><summary class="schedline">
  <time>${dateLabel(a.d,false,true)}<small>${h(a.when)}</small></time><strong>${h(a.t)}</strong><span><b class="mobilelabel up">좋음</b>${txt(a.good)}</span><span><b class="mobilelabel dn">주의</b>${txt(a.bad)}</span>${chev}</summary>
  <div class="expanded"><div><h4>예상</h4><p>${txt(a.exp)}</p></div><div><h4>보는 이유</h4><p>${txt(a.why)}</p></div></div></details>`).join("")}`:none(),"","열면 예상과 보는 이유");
}
function score(){
  const rows=arr(T.score).filter(Array.isArray),log=pastLog({...T,past:arr(T.past).filter(x=>!(x.for_date>=T.date))});   // 이번 주에 잠근 예측은 ‘다음 주에 볼 것’에 한 번만 나온다
  return sect("score","지난주 채점",rows.length?`<table class="tbl scoretable"><thead><tr><th>지난주 판단</th><th>쓴 자료</th><th>실제 결과</th><th>채점</th><th>배운 점과 고친 것</th></tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${h(r[0])}</th><td class="muted" data-n="쓴 자료">${h(r[1])}</td><td data-n="결과">${h(r[2])}</td><td data-n="채점">${tag(r[3],r[3]==="맞음"?"up":r[3]==="빗나감"?"dn":"mid")}</td><td class="read" data-n="배운 점">${h(r[4])}${r[5]?`<small><b>고친 것</b>${h(r[5])}</small>`:r[4]?"":'<span class="quiet">고칠 것 없음</span>'}</td></tr>`).join("")}</tbody></table>`:none(),"","",true).replace(/<\/section>$/,"")+(log?fold("쌓인 기록","지난 예측, 산 것과 기다린 것, 새로 사기를 막은 것","",log):"")+"</section>";
}
function nextweek(){
  const end=T.date?new Date(Date.parse(T.date+"T00:00:00Z")+9*864e5).toISOString().slice(0,10):"",S=arr(T.sched).filter(a=>!end||a.d<=end),Q=arr(T.questions),l=arr(T.locked);
  return sect("nextweek","다음 주에 볼 것",(S.length?`<table class="tbl nexttable"><thead><tr><th>날짜</th><th>일정</th><th class="up">좋게 나오면</th><th class="dn">나쁘게 나오면</th></tr></thead><tbody>${S.map(a=>`<tr><th scope="row">${dateLabel(a.d,false,true)}<small>${h(a.when)}</small></th><td class="strong">${h(a.t)}</td><td data-n="좋으면">${txt(a.good)}</td><td data-n="나쁘면">${txt(a.bad)}</td></tr>`).join("")}</tbody></table>`:none())
    +(Q.length?`<h3 class="subh">다음 토요일에 답할 물음</h3><div class="questions"><ul>${Q.map(q=>`<li>${h(q)}${/[?？]$/.test(q)?"":"?"}</li>`).join("")}</ul></div>`:"")
    +(l.length?fold("이번 주에 잠근 예측",`${l[0][0]} · ${l[0][1]}`,`예측 ${l.length}개`,lockedTable(l)):failed("predictions")?none(true):""))
    +`<p class="tomore">차트, 섹터, 미인주, 쟁점은 평일 화면에 있다 <button type="button" class="btn" data-action="mode" data-value="day">평일 화면 보기</button></p>`;
}
// 칸 하나가 어긋난 값에 멈춰도 나머지는 그린다
const safe=f=>{try{return f()}catch(e){console.warn("칸 그리기 실패",f.name,e);return '<section class="section"><div class="empty">이 칸을 그리지 못함</div></section>'}};
const DAYSEC=[weekdays,card,picks,predictions,conditions,market,kospi,debate,sectors,issues,schedule];
const SATSEC=[overview,score,comparison,nextweek];
const strategy=()=>(mode==="sat"?SATSEC:DAYSEC).map(safe).join("");

// ── 관심종목: 지금 시스템의 코드와 구성 그대로 ──
const watchPage=()=>`<div class="cur" id="wbox"></div>`;
function fillWatch(from=document){
  const b=from.querySelector("#wbox");if(!b)return;
  if(!SK){b.innerHTML='<div class="empty">관심종목을 못 받음</div>';return}
  try{
    const t=document.createElement("div");t.innerHTML=root.StockView.render(SK,GCx());
    b.innerHTML=(EVQ?root.EvView.all(EVQ):"")+(failed("weekly.json")?'<div class="empty">주봉 자료를 못 받음</div>':"");
    const hero=t.querySelector(".f-hero.sk");if(hero)b.append(hero);unlink(b);
  }catch(e){console.warn("관심종목 그리기 실패",e);b.innerHTML='<div class="empty">관심종목을 그리지 못함</div>'}
}

// ── 연간 캘린더 ──
const lab=e=>{const[,m,d]=e.d.split("-").map(Number);let s=`${m}/${d}`;if(e.end){const[,a,b]=e.end.split("-").map(Number);s+=a===m?`-${b}`:`-${a}/${b}`}return(e.a?"~":"")+s},ord={m:0,x:1,e:2,f:3};
const calendarPage=()=>`<div class="cur" id="cbox"></div>`;
function months12(){
  const y0=+TODAY.slice(0,4),m0=+TODAY.slice(5,7)-1;
  return Array.from({length:12},(_,i)=>{const y=y0+Math.floor((m0+i)/12),m=(m0+i)%12;return {y,m,events:arr(DB.cal).filter(e=>e.d.startsWith(`${y}-${pad(m+1)}-`)).sort((a,b)=>a.d.localeCompare(b.d)||ord[a.c]-ord[b.c])}});
}
function fillCal(from=document){
  const box=from.querySelector("#cbox");if(!box)return;
  if(!DB.cal){box.innerHTML='<div class="empty">일정을 못 받음. 새로 고쳐 주세요</div>';return}
  try{
    const R=DB.week;
    box.innerHTML=root.CalView.top(root.CalCore.build({today:TODAY,cal:R?{asof:R.for_date,...R.cal}:null,by:R?.cal?.by,events:DB.cal,sched:DB.op?.sched}))+`<div class="f-sec">12개월 전체 일정<span>매월 1일 예약 작업이 일정 DB를 갱신한다. 일정을 누르면 고침</span></div><div class="cl6-legend"><span><span class="big">금색</span>은 큰 일정(위 세 칸에서 왜 중요한지 보는 종류). ~는 날짜 예상, 흐린 글씨는 지난 일정. 미국 일정은 미국 날짜.</span>${button("cal-add","＋ 일정 추가","btn")}</div>`+root.CalView.months(months12(),TODAY,lab);
    unlink(box);
  }catch(e){console.warn("캘린더 그리기 실패",e);box.innerHTML='<div class="empty">캘린더를 그리지 못함</div>'}
}
function calForm(ev){
  showDialog(ev?"일정 수정":"일정 추가",`<form id="calform" data-id="${ev?h(ev.id):""}"><div class="grid2"><label>시작일<input type="date" name="d" required value="${ev?h(ev.d):TODAY}"></label><label>종료일 (선택)<input type="date" name="end" value="${h(ev?.end||"")}"></label></div><label>내용<input name="t" required value="${ev?h(ev.t):""}" placeholder="일정 이름"></label><label>분류<select name="c">${Object.entries(categories).map(([k,v])=>`<option value="${k}" ${(ev?ev.c:"e")===k?"selected":""}>${v}</option>`).join("")}</select></label><label class="chk"><input type="checkbox" name="a" ${ev?.a?"checked":""}> 예상(미확정) 일정, 날짜 앞에 ~ 표시</label><div class="err dn" id="calerr"></div><div class="actions split">${ev?button("cal-del","삭제","light"):"<span></span>"}<button class="primary">저장</button></div></form>`);
}

// ── 자유노트: 저장 모양은 지금 시스템 그대로(cell-link, chip) ──
const noteHint=n=>n.state==="loading"?"불러오는 중":n.state==="fail"?"불러오기 실패. 빈 글로 덮지 않게 잠가 두었다. 새로 고쳐 주세요":"";
const notePage=()=>`<div class="fnotes">${notes.map((n,i)=>`<section class="fnote"><h2 id="fn${i}">자유노트 ${i+1}<small class="notest ${n.state==="fail"?"dn":""}" data-notest="${i}">${h(n.msg||noteHint(n))}</small></h2><div id="clash${i}">${clashBox(i)}</div><div class="fnote-area" contenteditable="${n.state==="ok"}" role="textbox" aria-multiline="true" aria-labelledby="fn${i}" data-fnote="${i}" data-ph="${n.state==="ok"?"자유롭게 적어 두세요.":""}">${n.state==="ok"?n.v:""}</div></section>`).join("")}</div>`;

// ── 채널과 리포트 ──
function repBasisMap(){
  const m=new Map();
  for(const d of arr(DB.daily))for(const r of arr(d?.body?.reps))if(r?.name&&r?.d&&r?.one)m.set(r.name+"|"+r.d,r.one);
  for(const w of arr(DB.weeks))for(const r of arr(w?.picks))if(r?.name&&r?.d&&r?.one&&!m.has(r.name+"|"+r.d))m.set(r.name+"|"+r.d,r.one);
  return m;
}
function channelPost(r){
  const why=arr(r.why);
  return `<article class="chpost"><div class="chpost-head"><h3>${h(r.t)}</h3><time>${shortDate(r.d)}</time></div>`+
    `<div><span class="chpost-lbl">${why.length?"결론":"요지"}</span><p class="chpost-conc">${h(r.one)}</p></div>`+
    (why.length?`<div class="chpost-why"><span class="chpost-lbl">근거</span><ul>${why.map(x=>`<li>${h(x)}</li>`).join("")}</ul></div>`:"")+
    (r.see?`<div class="chpost-see"><b>볼 것</b> ${h(r.see)}</div>`:"")+`</article>`;
}
function channelPage(){
  const posts=[...arr(T.read),...arr(T.rest)],chFail=failed("yt_videos","yt_runs");
  const at=D.chAt?`마지막 정리(${when(D.chAt)}) 기준 24시간 안의 글`:"마지막 정리 기준 24시간 안의 글";
  const chSections=[["ch-hyo","효친클럽",["효친클럽"]],["ch-kb","KB증권",["깨비증권 마블TV","KB증권"]],["ch-meritz","메리츠증권",["메리츠증권"]]].map(([id,name,match])=>{
    const items=posts.filter(r=>match.includes(r.ch));
    const body=chFail?'<div class="ch-empty">못 받음</div>':items.length?`<div class="ch-list">${items.map(channelPost).join("")}</div>`:`<div class="ch-empty">24시간 안에 올라온 글 없음</div>`;
    return section(id,name,body,chFail?"":tag(`${items.length}건`,items.length?"up":""),at);
  }).join("");
  const basisMap=repBasisMap(),cos=arr(T.cos);
  const mine=cos.filter(c=>c.mine),oth=cos.filter(c=>!c.mine),man=v=>v==null?"목표가 없음":v>=10000?`${+(v/10000).toFixed(2)}만`:fmt(v);
  const goalChange=r=>{
    if(!r.goal)return `<span class="quiet">목표가 없음</span>`;
    if(r.prev&&r.prev!==r.goal){const d=Math.round((r.goal/r.prev-1)*100);return `<b>${man(r.goal)}</b><i class="${d>0?"up":"dn"}">${d>0?"▲ 올림":"▼ 내림"} ${Math.abs(d)}%</i>`}
    return `<b>${man(r.goal)}</b><i class="quiet">${r.prev?"유지":"이전 목표가 자료 없음"}</i>`;
  };
  const co=c=>{
    const r=c.all[0],one=basisMap.get(c.n+"|"+r.d)||String(r.brief||"").split("\n").map(x=>x.trim()).filter(Boolean).join(" ");
    return `<details class="corow"><summary><b>${h(c.n)}</b><span class="goalchg num">${goalChange(r)}</span><span>${h(r.title)}</span><small>${h(r.broker)} ${shortDate(r.d)}</small><small>${c.all.length>1?`지난 것 ${c.all.length-1}`:""}</small>${chev}</summary><div class="body">${one?`<div class="basis-one"><small>근거</small>${h(one)}</div>`:""}${c.all.map(x=>`<p><b>${shortDate(x.d)} ${h(x.broker)}</b> ${h(x.title)} · ${h(x.op||"의견 없음")}, ${x.goal?`목표가 ${fmt(x.goal)}원${x.prev&&x.prev!==x.goal?` (전 ${fmt(x.prev)}원)`:""}`:"목표가 없음"}</p>`).join("")}</div></details>`;
  };
  const indRow=r=>{
    const lines=String(r.brief||"").split("\n").map(x=>x.trim()).filter(Boolean),one=lines[0]||"",rest=lines.slice(1);
    return `<details class="corow ind"><summary><span><span class="ind-title">${h(r.title)}</span>${one?`<span class="ind-one">${h(one)}</span>`:""}</span><small>${h(r.broker)} ${shortDate(r.d)}</small>${chev}</summary><div class="body">${rest.length?`<div class="basis-one"><small>근거</small>${rest.map(x=>`<p>${h(x)}</p>`).join("")}</div>`:`<p>${h(r.brief||"요약 없음")}</p>`}</div></details>`;
  };
  const inds=arr(T.inds).map(g=>arr(g.all).slice(0,5).map(indRow).join("")).join("");
  const body=failed("research_reports")?'<div class="empty">못 받음</div>':`<h3 class="subh">내 종목</h3>${mine.map(co).join("")||noData(failed("관심 목록")?"못 받음":"최근 리포트 없음")}<h3 class="subh">산업</h3>${inds||noData("최근 리포트 없음")}${oth.length?fold("다른 회사",`${oth.slice(0,6).map(c=>c.n).join(", ")} 등`,`${oth.length}곳`,oth.map(co).join("")):""}`;
  return chSections+section("reports","리포트",body,"","결론 한 줄과 목표가 변화. 누르면 근거. 네이버 증권 리서치, 최근 3주");
}

// ── 머리, 메뉴, 팝업 ──
const unlink=r=>r.querySelectorAll("a").forEach(a=>{if(/^원문/.test(a.textContent.trim()))a.remove();else a.replaceWith(...a.childNodes)});
const ICON=["M3 12l4-5 4 3 6-7M3 17h14","M10 2.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 14.3l-4.6 2.5.9-5.2L2.5 8l5.2-.7z","M3.5 5h13v12h-13zM3.5 9h13M7 3v4M13 3v4","M3.5 4.5h13v9h-7l-3.5 3v-3h-2.5z","M4.5 3h8l3 3v11h-11zM7.5 8h5M7.5 11h5M7.5 14h3"];
const MENU={day:[["overview","결론"],["card","결론에 쓴 지표"],["picks","미인주"],["predictions","예측"],["conditions","이것이 오면"],["market","시장 자료"],["flow","코스피와 수급"],["debate","쟁점"],["sectors","섹터"],["issues","특이점과 뉴스"],["schedule","경제 일정"]],
 sat:[["overview","지난주 돌아보기"],["score","지난주 채점"],["comparison","다음 주 결론"],["nextweek","다음 주에 볼 것"]]};
const checkCount=()=>{const c=obj(T.check);return (Number.isFinite(c.count)?c.count:[c.late,c.fixed].filter(Boolean).length)+arr(D.fail).length+arr(D.stuck).length};   // 늦거나 못 받은 것의 수
// 맨 위의 알림: 오늘 글이 없는데 지난 글이 보이면 그렇다고 적는다. 지난 판단을 일부러 연 때는 날짜 줄이 말한다
function notice(){
  const last=T.days?.[0],now=D.clock||new Date(Date.now()+9*3600e3).toISOString().slice(11,16),box=(tone,b,t)=>`<div class="notice ${tone}" role="${tone==="dn"?"alert":"status"}"><b>${b}</b> ${t}</div>`;
  if(page||calls()||T.date!==last)return "";
  const old=last?`아래는 ${dateLabel(last,false,true)}에 쓴 글이다.`:"";
  if(waiting("fresh")&&last!==TODAY)return box("","새 글이 있는지 확인하는 중이다.",old);
  if(last===TODAY)return T.late?box("mid","장이 열린 뒤에 쓴 글이다.","성적에는 넣지 않는다."):"";
  if(now<"08:20")return box("","오늘 글은 8시 20분에 쓰기 시작한다.",old);
  if(now<"09:10")return box("mid","오늘 글을 쓰는 중이다.",`나오면 저절로 바뀐다. ${old}`);
  const S=new Set(arr(D.raw?.runs).filter(r=>r.for_date===TODAY&&r.ok).map(r=>r.step)),why=S.has("draft")?"1차 글까지 쓰고 마지막 글을 저장하지 못했다.":S.has("read")?"자료는 읽었는데 글을 저장하지 못했다.":"아침 예약이 돌지 않았다. 맥이 잠들었거나 오르카가 꺼져 있었을 수 있다.";
  return box("dn","오늘 글이 없다.",`${why} ${old} 오늘의 판단으로 읽지 않는다.`);
}
const showNotice=()=>{const el=$("#notice");if(el){const x=notice();if(el.innerHTML!==x)el.innerHTML=x}};
// 1분마다 부른다. runs는 오늘 돈 단계
function tick(runs){if(D.raw&&runs){const k=r=>`${r.for_date}|${r.step}|${r.at}`,has=new Set(arr(D.raw.runs).map(k));D.raw.runs=[...runs.filter(r=>!has.has(k(r))),...arr(D.raw.runs)]}showNotice()}
function renderHeader(){showNotice();
  put($("#nav"),pages.map((p,i)=>`<button type="button" data-action="page" data-value="${i}" ${page===i?'aria-current="page"':""}><svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${ICON[i]}"/></svg>${p}</button>`).join(""));
  put($("#utility"),`<button type="button" data-action="rebut">반박<span class="count">${arr(T.rebut?.list).length}</span></button><button type="button" data-action="check">점검<span class="count">${checkCount()}</span></button>${button("backup","백업","")}`);
  const L=page===0?MENU[mode]:page===3?[["ch-hyo","효친클럽"],["ch-kb","KB증권"],["ch-meritz","메리츠증권"],["reports","리포트"]]:[];
  put($("#menu"),L.map(([v,n])=>`<button type="button" data-action="jump" data-value="${v}">${n}</button>`).join(""));
  $("#menuwrap").hidden=!L.length;
  const day=mode==="day",d=day?T.dayDate:T.date,asof=day?T.dayAsOf:T.asOf;
  put($("#when"),(page===0?`<b>${dateLabel(d||TODAY,true,true)}</b>${segments("mode",[["day","평일"],["sat","토요일"]],mode,"dark")}<small>${d?h(asof):calls()?"글을 못 받음":"글이 아직 없음"}${d&&d!==T.days?.[0]?". 그때 저장된 모습":""}</small>${RV().days(T,kit)}`:`<b>${pages[page]}</b>`)
    +(arr(D.fail).length?`<small class="dn failline">못 받음: ${h(arr(D.fail).join(", "))}</small>`:""));
  spy();
}
// 위에 고정된 머리와 차례의 높이를 재어, 눌러서 간 칸이 그 밑에 가리지 않게 한다
function pin(){
  const t=$(".top"),top=getComputedStyle(t).position==="sticky"?t.offsetHeight:0,w=$("#menuwrap"),bar=!w.hidden&&getComputedStyle(w.parentNode).display==="block"?w.offsetHeight:0,S=document.documentElement.style;
  S.setProperty("--top",top+"px");S.setProperty("--pin",top+bar+14+"px");return top+bar+14;
}
function spy(){
  const B=$$("#menu button"),line=pin()+28,E=document.documentElement;let on=null;
  for(const b of B){const e=document.getElementById(b.dataset.value);if(e&&e.getBoundingClientRect().top<line)on=b}
  on=scrollY>0&&scrollY+innerHeight>=E.scrollHeight-4?B.at(-1):on||B[0];
  if(spy.want)on=B.find(b=>b.dataset.value===spy.want)||on;   // 눌러서 간 칸. 맨 아래의 짧은 칸은 위까지 올라오지 못해 자리로는 알 수 없다
  for(const b of B)b.classList.toggle("on",b===on);
  const w=$("#menuwrap");if(on&&on!==spy.on&&w.scrollWidth>w.clientWidth)w.scrollTo({left:on.offsetLeft-w.clientWidth/2+on.offsetWidth/2,behavior:"smooth"});   // 한 줄에 다 안 들어가면 지금 칸이 보이게 민다
  spy.on=on;
}
function goPage(i){if(i!==page){seat[page]=scrollY;history.pushState(null,"",location.pathname+location.search+(PATH[i]?"#"+PATH[i]:""))}page=i;render()}
const pageHTML=i=>i&&waiting("rest")?'<div class="empty">불러오는 중</div>':[strategy,watchPage,calendarPage,channelPage,notePage][i]();
function render(top=true,same=false){
  const m=$("#main"),key=page+mode,fill=from=>{if(page===0)fillSectors(from);if(page===1)fillWatch(from);if(page===2)fillCal(from)};
  closeImg();spy.want=null;renderHeader();
  if(same&&m._key===key){
    const t=document.createElement("main");t.innerHTML=pageHTML(page);fill(t);patch(m,t);mount(m);
    for(const e of $$("[data-plot]",m))if(e._job&&!e._width)drawSlot(e);
  }else{setHTML(m,pageHTML(page));fill(document)}
  m._key=key;
  if(top)window.scrollTo({top:0,behavior:"instant"});
}
function replaceSection(id,html){const o=$("#"+id);if(!o)return;const t=document.createElement("div");t.innerHTML=html;const n=t.firstElementChild;for(const el of $$("[data-plot]",o))observer?.unobserve(el);o.replaceWith(n);mount(n)}
function showDialog(title,body){
  const d=$("#dialog");
  if(!d.open)focusBefore=document.activeElement;
  $("#dialogtitle").textContent=title;
  setHTML($("#dialogbody"),body);
  if(!d.open)d.showModal();
  d.scrollTop=0;
  (d.querySelector("[autofocus]")||d.querySelector(".close"))?.focus({preventScroll:true});
}
function closeDialog(){const d=$("#dialog");if(d.open)d.close()}
function rebutBody(){
  const a=obj(T.rebut),list=arr(a.list);
  if(!a.verdict&&!list.length)return none();
  return `${a.verdict?`<p class="lead">${h(a.verdict)}</p>`:""}${list.map(r=>`<dl class="review"><div><dt>전략의 말</dt><dd>${h(r.said)}</dd></div><div class="flaw"><dt>반박</dt><dd>${h(r.flaw)}</dd></div><div class="done"><dt>클로드가 한 일</dt><dd><b>${h(r.did)}</b>${h(r.note)}</dd></div></dl>`).join("")}`;
}
const rebutDialog=()=>showDialog(`반박 (${arr(T.rebut?.list).length})`,rebutBody());
function checkBody(){
  const n={data:"자료",late:"늦은 것",num:"숫자",fixed:"고친 것",flow:"흐름"};
  const rows=Object.entries(obj(T.check)).filter(([k,v])=>k!=="count"&&filled(v)).map(([k,v])=>[n[k]||k,v]);
  if(arr(D.stuck).length)rows.push(["채점 못 한 예측",D.stuck.map(x=>`${x.id}: ${x.why}`).join(" / ")]);
  if(arr(D.fail).length)rows.unshift(["이 화면이 못 받은 것",arr(D.fail).join(", ")]);
  if(D.collect?.at)rows.push(["자료 수집",`${when(D.collect.at)}${Object.entries(obj(D.collect.steps)).some(([,v])=>v==="failure")?" · 실패 있음: "+Object.entries(D.collect.steps).filter(([,v])=>v==="failure").map(([k])=>k).join(", "):""}`]);
  return `${rows.length?`<dl>${rows.map(([k,v])=>`<div class="checkrow"><dt>${h(k)}</dt><dd>${h(v)}</dd></div>`).join("")}</dl>`:none()}<div class="actions split">${button("run-all","자료 전부 다시 받기","primary")}${button("logout","로그아웃","light")}</div>`;
}
const checkDialog=()=>showDialog("점검",checkBody());
const backupBody=()=>`<dl><div class="checkrow"><dt>지금 받기</dt><dd>모든 기록을 파일 하나로 받는다. 내 메모도 들어간다.</dd></div><div class="checkrow"><dt>일요일 자동</dt><dd>맥에는 모두 저장하고, iCloud에는 <b>메모를 빼고</b> 저장한다.</dd></div><div class="checkrow"><dt>되돌리기</dt><dd>받은 파일을 열어 ‘복원 시작’을 누른다.</dd></div></dl><div class="actions">${button("backup-run","백업 파일 받기","primary")}</div>`;
const backupDialog=()=>showDialog("백업",backupBody());

// ── 저장 ──
const need=name=>{if(typeof IO[name]==="function")return IO[name];notify("저장할 수 없는 화면입니다.");return null};
let memoTimer=0,memoSaving=Promise.resolve();
function memoInput(v){memo.v=v;clearTimeout(memoTimer);memoTimer=setTimeout(saveMemo,800)}
// 앞의 저장이 끝난 뒤에 다음 것을 보낸다(늦게 끝난 옛 글이 새 글을 덮지 않게)
function saveMemo(){
  clearTimeout(memoTimer);
  return memoSaving=memoSaving.then(async()=>{
    if(memo.state!=="ok"||memo.clash||memo.v===memo.saved||!IO.saveMemo)return;
    const v=memo.v;memoMsg("저장 중...");
    try{const r=await IO.saveMemo(v,memo.saved,memo.at);if(r?.clash){memo.clash=r.clash;memoMsg("저장 안 함");showClash(-1);return}memo.saved=v;memo.at=r?.at||r;memoMsg("")}
    catch(e){console.warn("메모 저장 실패",e);memoMsg("저장 실패")}
  });
}
function memoMsg(m){memo.msg=m;const el=typeof document!=="undefined"&&$("#memost");if(el)el.textContent=memoStamp()}
const noteTimers=[0,0],noteSaving=[Promise.resolve(),Promise.resolve()];
function noteMsg(i,m){notes[i].msg=m;const el=typeof document!=="undefined"&&$(`[data-notest="${i}"]`);if(el){el.textContent=m||noteHint(notes[i]);el.classList.toggle("dn",/실패/.test(m))}}
function noteKeep(a){
  const i=+a.dataset.fnote,n=notes[i];if(!n||n.state!=="ok"||!a.isConnected)return;
  if(a.innerHTML==="<br>")a.innerHTML="";
  n.v=a.innerHTML;clearTimeout(noteTimers[i]);noteTimers[i]=setTimeout(()=>saveNote(i),1500);
}
function saveNote(i){
  clearTimeout(noteTimers[i]);
  return noteSaving[i]=noteSaving[i].then(async()=>{
    const n=notes[i];if(n.state!=="ok"||n.clash||n.v===n.saved||!IO.saveNote)return;
    const v=n.v;noteMsg(i,"저장 중...");
    try{const r=await IO.saveNote(i,v,n.saved,n.at);if(r?.clash){n.clash=r.clash;noteMsg(i,"저장 안 함");showClash(i);return}n.saved=v;n.at=r?.at||r||n.at;noteMsg(i,"저장됨")}
    catch(e){console.warn("노트 저장 실패",e);noteMsg(i,"저장 실패")}
  });
}
const dirty=()=>memo.state==="ok"&&memo.v!==memo.saved||notes.some(n=>n.state==="ok"&&n.v!==n.saved)||votes.busy;
async function vote(v){
  const d=voteDate();if(!d||votes.busy||votes.state!=="ok"||myVote(d)===v)return;
  const f=need("vote");if(!f)return;
  const again=()=>{const el=typeof document!=="undefined"&&$(".vote");if(el){el.outerHTML=voteBox();$(`.vote [data-value="${v}"]`)?.focus({preventScroll:true})}};
  votes.busy=true;votes.msg="";again();
  try{const row=await f(d,v);votes.rows=[...votes.rows,row]}catch(e){console.warn("내 답 저장 실패",e);votes.msg="저장 실패. 다시 눌러 주세요"}
  votes.busy=false;again();
}
// 관심 목록 고치기: 저장 직전 DB에서 다시 읽어 바꾸는 일은 IO가 한다
let followBusy=false;
async function editFollow(fn){
  const f=need("followEdit");if(!f||followBusy||!DB.follow)return false;
  followBusy=true;let ok=false;
  try{DB.follow=D.DB.follow=await f(fn);ok=true}catch(e){alert("관심 목록 저장 실패: "+(e.message||e))}
  followBusy=false;build();
  if(page===1)fillWatch();else if(page===0)replaceSection("sectors",sectors()),fillSectors();
  return ok;
}
const ymdNow=()=>TODAY.replace(/-/g,"");
const inFav=(mk,c)=>arr(DB.follow?.stocks).some(s=>s.mk===mk&&s.c===c);
// 별로 더하면 담은 이유 없이 ask(다음 아침에 찾아 채운다). 해제한 종목은 남기지 않는다
async function toggleFollow(mk,c,n,s,why,ask=true){
  let added=false;
  const ok=await editFollow(F=>{
    F.stocks=F.stocks||[];delete F.removed;
    const i=F.stocks.findIndex(x=>x.mk===mk&&x.c===c);
    if(i>=0){F.stocks.splice(i,1);added=false}
    else{const story=why||ask?{d:ymdNow(),why:why||"",...(ask?{ask:true}:{})}:undefined;F.stocks.push({mk,c,n,s:s||"",at:ymdNow(),...(story?{story}:{})});added=true}
  });
  if(!ok)return;
  notify(`${n} ${added?"관심종목에 추가":"관심 해제"}`);
  if(added&&IO.fillExtra&&!DB.extra?.[`${mk}:${c}`]){
    try{Object.assign(DB.extra,await IO.fillExtra(mk,c)||{});build();if(page===1)fillWatch()}catch(e){console.warn("stock-extra 실패",e)}
  }
}
function addStock(f){
  const q=f.q.value.trim(),s=f.s.value,why=f.why.value.trim(),ask=f.ask.checked;
  if(!q)return;
  if(/^[A-Za-z][A-Za-z.\-]{0,5}$/.test(q)){const c=q.toUpperCase();if(inFav("US",c)){notify("이미 관심종목입니다.");return}toggleFollow("US",c,c,s,why,ask);return}
  const L=arr(DB.weekly?.stocks),bare=x=>x.replace(/\s/g,"");
  const st=L.find(x=>x.c===q||x.n===q)||L.find(x=>bare(x.n)===bare(q));
  if(!st){alert(`'${q}'을(를) 국내 종목 주봉 자료에서 못 찾았어요. 종목명이나 6자리 코드, 미국은 티커로 넣어 주세요.`);return}
  if(inFav("KR",st.c)){notify(`${st.n}은(는) 이미 관심종목입니다.`);return}
  toggleFollow("KR",st.c,st.n,s,why,ask);
}
async function calSave(form){
  const err=m=>{const el=$("#calerr");if(el)el.textContent=m};
  const row={event_date:form.d.value,end_date:form.end.value||null,title:form.t.value.trim(),category:form.c.value,approx:form.a.checked};
  if(!row.event_date||!row.title)return err("시작일과 내용을 입력해 주세요.");
  if(row.end_date&&row.end_date<row.event_date)return err("종료일이 시작일보다 빠릅니다.");
  const f=need("calSave");if(!f)return;
  const btn=form.querySelector(".primary");btn.disabled=true;
  try{DB.cal=D.DB.cal=await f(row,form.dataset.id||null);closeDialog();fillCal();notify("일정 저장")}
  catch(e){btn.disabled=false;err("저장 실패: "+(e.message||e))}
}
async function calDelete(id){
  const f=need("calDelete");if(!f||!confirm("이 일정을 삭제할까요?"))return;
  try{DB.cal=D.DB.cal=await f(id);closeDialog();fillCal();notify("일정 삭제")}
  catch(e){const el=$("#calerr");if(el)el.textContent="삭제 실패: "+(e.message||e)}
}

// ── 이미지 크기 조절과 삭제(지금 시스템 그대로) ──
let imgBar=null,imgHandle=null,imgSel=null;
function closeImg(){imgBar?.remove();imgHandle?.remove();imgBar=imgHandle=null;imgSel?.classList.remove("img-selected");if(imgSel&&!imgSel.className)imgSel.removeAttribute("class");imgSel=null}
function placeImg(img){
  const r=img.getBoundingClientRect();
  if(imgBar){const bh=imgBar.offsetHeight||32,bw=imgBar.offsetWidth||180;let t=r.top-bh-6;if(t<4)t=r.bottom+4;let l=r.left;if(l+bw>innerWidth-4)l=innerWidth-bw-4;imgBar.style.top=t+"px";imgBar.style.left=l+"px"}
  if(imgHandle){imgHandle.style.top=(r.bottom-7)+"px";imgHandle.style.left=(r.right-7)+"px"}
}
// 고른 표시(img-selected)는 저장되는 글에 남기지 않는다
function imgChanged(area){const on=imgSel;on?.classList.remove("img-selected");noteKeep(area);on?.classList.add("img-selected")}
function resizeImg(img,w){img.style.width=Math.max(40,w)+"px";img.style.height="auto"}
function openImg(img){
  closeImg();
  const area=img.closest(".fnote-area");if(!area||notes[+area.dataset.fnote]?.state!=="ok")return;
  imgSel=img;img.classList.add("img-selected");
  const bar=imgBar=document.createElement("div");bar.className="img-toolbar";
  const add=(label,cls,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.className=cls;b.onmousedown=e=>e.preventDefault();b.onclick=e=>{e.stopPropagation();e.preventDefault();fn()};bar.append(b)};
  add("크게 보기","",()=>{$("#lightboxImg").src=img.src;$("#lightbox").classList.add("on");closeImg()});
  add("−","img-size-btn",()=>{resizeImg(img,(img.offsetWidth||200)-30);imgChanged(area);placeImg(img)});
  add("＋","img-size-btn",()=>{resizeImg(img,(img.offsetWidth||200)+30);imgChanged(area);placeImg(img)});
  add("✕","del",()=>{const src=img.src;closeImg();img.remove();noteKeep(area);saveNote(+area.dataset.fnote);IO.deleteImage?.(src)});
  document.body.append(bar);
  const hd=imgHandle=document.createElement("div");hd.className="img-resize-handle";document.body.append(hd);
  requestAnimationFrame(()=>placeImg(img));
  hd.addEventListener("pointerdown",ev=>{
    ev.preventDefault();ev.stopPropagation();
    const x0=ev.clientX,w0=img.offsetWidth||200;hd.setPointerCapture(ev.pointerId);
    hd.onpointermove=m=>{resizeImg(img,w0+m.clientX-x0);placeImg(img)};
    hd.onpointerup=()=>{hd.onpointermove=hd.onpointerup=null;imgChanged(area)};
  });
}

// ── 꼬리표와 링크(지금 시스템의 모양) ──
const ZWS="\u200b";
const chipClass=p=>p==="!"?"chip chip-orange":p==="?"?"chip chip-green":"chip";
function noteDress(a){
  const w=document.createTreeWalker(a,NodeFilter.SHOW_TEXT),L=[];
  while(w.nextNode())if(!w.currentNode.parentElement.closest(".chip,.cell-link,a"))L.push(w.currentNode);
  for(const n of L){
    const re=/\[([!?]?)([^\]\n]{1,60})\]|(https?:\/\/[^\s<>"]+)/g,f=document.createDocumentFragment();let k=0,m;
    while((m=re.exec(n.data))){
      f.append(n.data.slice(k,m.index));
      const x=document.createElement("span");x.contentEditable="false";x.className=m[3]?"cell-link":chipClass(m[1]);x.textContent=m[3]||m[2];
      f.append(x);if(!m[3])f.append(ZWS);k=re.lastIndex;
    }
    if(k){f.append(n.data.slice(k));n.replaceWith(f)}
  }
}
// ']'를 치면 그 자리에서 꼬리표로
function chipNow(){
  const S=getSelection();if(!S?.rangeCount)return;
  const node=S.getRangeAt(0).startContainer,pos=S.getRangeAt(0).startOffset;
  if(node.nodeType!==3||node.parentElement?.classList.contains("chip"))return;
  const m=node.textContent.slice(0,pos).match(/\[([!?]?)([^\]\n]{1,60})\]$/);if(!m)return;
  const span=document.createElement("span");span.className=chipClass(m[1]);span.contentEditable="false";span.textContent=m[2];
  const zws=document.createTextNode(ZWS),f=document.createDocumentFragment();
  f.append(node.textContent.slice(0,pos-m[0].length),span,zws,node.textContent.slice(pos));
  node.replaceWith(f);
  const r=document.createRange();r.setStartAfter(zws);r.collapse(true);S.removeAllRanges();S.addRange(r);
}
// 꼬리표는 지우기 키 한 번에 지운다
function chipDelete(e){
  const S=getSelection();if(!S?.rangeCount||!S.getRangeAt(0).collapsed)return;
  const {startContainer:node,startOffset:at}=S.getRangeAt(0),back=e.key==="Backspace";
  let c=null;
  if(node.nodeType===3){
    if(back&&(at===0||at===1&&node.textContent[0]===ZWS)){c=node.previousSibling;if(c?.classList?.contains("chip")&&at===1)node.deleteData(0,1)}
    else if(!back&&at>=node.textContent.replaceAll(ZWS,"").length)c=node.nextSibling;
  }else c=node.childNodes[back?at-1:at];
  if(c?.classList?.contains("chip")){e.preventDefault();c.remove()}
}
function insertAtCursor(el,area){
  const S=getSelection();
  if(S?.rangeCount&&area.contains(S.anchorNode)){
    const r=S.getRangeAt(0);r.deleteContents();const after=document.createTextNode(ZWS);r.insertNode(after);r.insertNode(el);r.setStartAfter(after);r.collapse(true);S.removeAllRanges();S.addRange(r);
  }else area.append(el);
}
async function pasteImage(e,area){
  const g=[...(e.clipboardData?.items||[])].find(x=>x.type.startsWith("image/"))?.getAsFile();
  if(!g)return;
  e.preventDefault();
  const f=need("uploadImage");if(!f)return;
  const i=+area.dataset.fnote;noteMsg(i,"이미지 처리 중...");
  try{
    const img=document.createElement("img");img.src=await f(g);
    // 올리는 사이 화면을 옮겼으면 그 노트의 끝에 붙인다
    if(area.isConnected){insertAtCursor(img,area);noteKeep(area)}
    else{notes[i].v+=img.outerHTML;const now=$(`[data-fnote="${i}"]`);if(now)now.innerHTML=notes[i].v}
    await saveNote(i);
  }catch(x){console.warn("이미지 올리기 실패",x);noteMsg(i,"이미지 올리기 실패")}
}

// ── 누르기와 입력 ──
function onClick(e){
  const img=e.target.closest(".fnote-area img");
  if(img){e.stopPropagation();openImg(img);return}
  if(!e.target.closest(".img-toolbar,.img-resize-handle"))closeImg();
  if(e.target.closest("#lightbox")){$("#lightbox").classList.remove("on");return}
  const link=e.target.closest(".fnote-area .cell-link");
  if(link){const u=link.textContent.trim();if(/^https?:\/\//.test(u))window.open(u,"_blank","noopener");return}
  const sb=e.target.closest("[data-star]");
  if(sb){e.preventDefault();const[mk,c]=sb.dataset.star.split(":");sb.disabled=true;toggleFollow(mk,c,sb.dataset.n,sb.dataset.s).finally(()=>{sb.disabled=false});return}
  const sa=e.target.closest("button[data-act]");
  if(sa&&sa.dataset.act==="add-sector"){e.preventDefault();const name=(sa.dataset.name||prompt("더할 관심섹터 이름")||"").trim();if(name)editFollow(F=>{F.sectors=F.sectors||[];if(!F.sectors.includes(name))F.sectors.push(name)});return}
  if(sa&&sa.dataset.act==="rm-sector"){e.preventDefault();const name=sa.dataset.name;if(confirm(`${name}을(를) 관심섹터에서 뺄까요? 지난 기록과 대표 종목은 남습니다.`))editFollow(F=>{F.sectors=(F.sectors||[]).filter(x=>x!==name)});return}
  const op=e.target.closest("[data-open]");
  if(op){e.preventDefault();const d=document.getElementById(op.dataset.open);if(d){d.open=true;d.scrollIntoView({behavior:"smooth",block:"start"})}return}
  const ef=e.target.closest("[data-evf]");if(ef){root.EvView.filter(ef);return}
  const ce=e.target.closest("[data-cal]");if(ce){const ev=arr(DB.cal).find(x=>String(x.id)===ce.dataset.cal);if(ev)calForm(ev);return}
  const b=e.target.closest("button[data-action]");if(!b||b.disabled)return;const a=b.dataset.action,v=b.dataset.value;
  if(a==="page")goPage(+v);else if(a==="home")goPage(0);else if(a==="clash")settleClash(+b.dataset.key,v);else if(a==="mode")goMode(v)
  else if(a==="jump"){$("#"+v)?.scrollIntoView({block:"start"});spy.want=v;spy()}
  else if(a==="vote")vote(v)
  else if(a==="rule"){const k=b.dataset.key;b.disabled=true;IO.setRule(k,v).then(()=>{const o=arr(T.rulebook).filter(r=>r.key===k).at(-1);T.rulebook=[...arr(T.rulebook),{...o,status:v}];render(false);const f=$("#rv-rules");if(f)f.open=true}).catch(()=>{b.disabled=false;notify("저장하지 못했습니다. 다시 눌러 주세요")})}
  else if(a==="market-period"){const o=$("#morecharts")?.open;marketPeriod=+v;replaceSection("market",market());if(o)$("#morecharts").open=true}
  else if(a==="kospi-period"){kPeriod=+v;replaceSection("flow",kospi())}
  else if(a==="pick"){pickI=+v;replaceSection("picks",picks());$(`[data-action="pick"][data-value="${v}"]`)?.focus({preventScroll:true})}
  else if(a==="rebut")rebutDialog();else if(a==="check")checkDialog();else if(a==="backup")backupDialog();else if(a==="close")closeDialog();
  else if(a==="cal-add"){if(DB.cal)calForm(null)}
  else if(a==="cal-del")calDelete($("#calform").dataset.id);
  else if(a==="logout"){const f=need("logout");if(f&&confirm("로그아웃 하시겠어요?"))Promise.all([saveMemo(),saveNote(0),saveNote(1)]).then(f)}
  else if(a==="run-all"){const f=need("runAll");if(f&&confirm("자료를 새로 받습니다(3~5분). 채널 정리와 투자의견은 앱의 예약에서 따로 실행합니다. 진행할까요?")){b.disabled=true;f(notify).catch(x=>{b.disabled=false;notify("실패: "+(x.message||x))})}}
  else if(a==="backup-run"){const f=need("backup");if(f)f(b)}
}
function onInput(e){
  const t=e.target;
  if(t.matches("textarea[data-grow]"))autoSize(t);
  if(t.id==="memo"){if(memo.state==="ok")memoInput(t.value);return}
  const a=t.closest?.("[data-fnote]");
  if(a){
    const S=getSelection(),n=S.rangeCount&&S.getRangeAt(0).startContainer;
    if(n&&n.nodeType===3&&n.textContent[S.getRangeAt(0).startOffset-1]==="]")chipNow();
    noteKeep(a);
  }
}
function onKeydown(e){
  if(e.key==="Enter"&&e.target.matches?.("input[data-memo]")){e.target.blur();return}
  const a=e.target.closest?.("[data-fnote]");if(!a)return;
  if(e.key==="Backspace"||e.key==="Delete"){chipDelete(e);return}
  if(e.key!=="Enter"||e.isComposing)return;
  // 줄바꿈은 <br>로(그림 옆으로 글이 흐르게)
  e.preventDefault();
  const S=getSelection();if(!S?.rangeCount)return;
  const r=S.getRangeAt(0);r.deleteContents();const br=document.createElement("br");r.insertNode(br);r.setStartAfter(br);r.collapse(true);S.removeAllRanges();S.addRange(r);
  noteKeep(a);
}
function start(){
  document.addEventListener("click",onClick);
  document.addEventListener("input",onInput);
  document.addEventListener("keydown",onKeydown);
  document.addEventListener("focusout",e=>{
    if(e.target.id==="memo")saveMemo();
    const a=e.target.closest?.("[data-fnote]");
    if(a&&notes[+a.dataset.fnote]?.state==="ok"){noteDress(a);noteKeep(a);saveNote(+a.dataset.fnote)}
  });
  // Safari는 칸 밖을 눌러도 contenteditable의 blur가 안 터지는 때가 있다
  document.addEventListener("mousedown",e=>{const a=document.activeElement;if(a?.matches?.("[data-fnote]")&&!a.contains(e.target)&&!e.target.closest(".img-toolbar"))a.blur()});
  document.addEventListener("paste",e=>{const a=e.target.closest?.("[data-fnote]");if(a&&a.isContentEditable)pasteImage(e,a)});
  // 관심종목 메모: 고친 뒤 Enter나 칸 밖을 누르면 저장
  document.addEventListener("change",e=>{
    if(e.target.dataset?.action==="past"){const d=e.target.value;e.target.disabled=true;IO.reopen(D,d).then(x=>{before=null;mode=isSat(d)?"sat":"day";draw(x)}).catch(()=>{e.target.disabled=false;notify("지난 판단을 열지 못했습니다")});return}
    const m=e.target.closest?.("input[data-memo]");if(!m)return;
    const[mk,c]=m.dataset.memo.split(":"),v=m.value.trim();
    editFollow(F=>{const x=arr(F.stocks).find(s=>s.mk===mk&&s.c===c);if(x){if(v)x.memo=v;else delete x.memo}});
  });
  document.addEventListener("submit",e=>{
    const f=e.target;
    if(f.id==="calform"){e.preventDefault();calSave(f)}
    else if(f.dataset.act==="add-stock"){e.preventDefault();addStock(f)}
  });
  addEventListener("resize",()=>spy());
  for(const k of ["wheel","touchmove","keydown","pointerdown"])addEventListener(k,()=>{spy.want=null},{passive:true});   // 손으로 움직이면 다시 자리로 정한다
  addEventListener("scroll",()=>{cancelAnimationFrame(spy.f);spy.f=requestAnimationFrame(spy);if(imgSel)placeImg(imgSel)},{passive:true});
  addEventListener("beforeunload",e=>{if(dirty()){saveMemo();saveNote(0);saveNote(1);e.preventDefault();e.returnValue=""}});
  $("#dialog").addEventListener("click",e=>{const r=e.currentTarget.getBoundingClientRect();if(e.target===e.currentTarget&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))closeDialog()});
}
if(typeof document!=="undefined"&&document.getElementById("main")){
  page=pageOf();history.scrollRestoration="manual";start();
  addEventListener("popstate",()=>{closeDialog();const i=pageOf();if(i===page)return;seat[page]=scrollY;page=i;render(false);scrollTo({top:seat[i]||0,behavior:"instant"})});
}

const api={draw,refresh,tick,pull,notice,settleClash,notify,dirty,pageHTML,rebutBody,checkBody,backupBody,saveMemo,memoInput,vote,
  setMode(m){mode=m},goMode,setPage(i){page=i},goPage,state:()=>({memo,notes,votes,mode,page,at:D.at||null,last:arr(D.raw?.calls)[0]?.id||null})};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.V2App=api;
})(typeof window!=="undefined"?window:globalThis);
