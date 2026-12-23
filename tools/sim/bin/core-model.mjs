// The original's core rules as a small model (base numbers from docs/reviews/original-playthrough.md and the job table), played by heuristic bots.
const J=[ // place, wage, dependability, experience, degrees, outfit (0 casual,1 dress,2 suit)
['z',4,10,10,[],0],['z',6,20,20,[],1],['z',7,30,30,['jc'],2],['m',4,10,0,[],0],['m',5,20,10,[],0],['m',6,30,20,[],0],['m',7,40,30,['jc'],1],
['q',7,30,30,[],1],['q',9,40,40,['jc'],2],['q',12,50,50,['ba'],2],['s',5,30,20,[],1],['s',11,40,40,['el'],0],['s',14,40,40,['jc','el'],2],
['u',4,10,10,[],0],['u',11,50,40,['ac'],1],['u',20,60,50,['re'],1],['f',7,30,30,[],0],['f',8,30,30,['ts'],0],['f',9,40,40,['jc'],1],['f',10,40,40,['pe'],0],
['f',18,50,50,['ba'],2],['f',19,50,50,['en'],0],['f',22,60,60,['jc','en'],2],['f',23,60,60,['en','jc'],2],['f',25,70,70,['ba','en'],2],
['b',6,20,20,[],0],['b',10,40,40,['jc'],1],['b',14,50,50,['ba'],2],['b',19,60,60,['ba'],2],['b',22,70,70,['ba','ac'],2],
['k',5,10,10,[],0],['k',8,20,20,[],0],['k',12,30,30,['ts'],0],['k',15,40,40,['jc'],1],['k',18,50,50,['ba'],2],['r',6,20,20,[],0],['r',8,30,30,['jc'],0]]
 .map(([at,wage,dep,exp,deg,fit],id)=>({id,at,wage,dep,exp,deg,fit}));
const PRE={ts:null,el:'ts',pe:'ts',en:'pe',jc:null,ba:'jc',ac:'jc',gr:'ac',pd:'gr',re:'pd',pu:'re'};
const POS={l:0,r:1,h:2,w:3,z:4,m:5,q:6,s:7,u:8,e:9,f:10,b:11,k:12}; // round the ring
const DUR=[[110,1],[220,1],[250,2],[349,2],[412,2],[450,2],[513,2],[570,2],[1255,3],[1599,3]]; // happiness from things
const CL=[[73,11],[125,13],[295,13]];
export function game({seed=1,goal=50,kind='sharp',R={},max=80,N=1}){
  let a=seed*2654435761>>>0; const rnd=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}; const ri=(x,y)=>x+Math.floor(rnd()*(y-x+1));
  const o={rent:325,food:79,roll:true,fade:3,classH:6,start:200,extraFood:1,...R}, casual=kind==='casual';
  const p={cash:o.start,hap:0,dep:20,exp:10,done:new Set,cls:{},enr:0,job:null,wage:0,cl:[6,0,0],paid:true,owed:0,ext:0,relax:25,fridge:false,groc:0,things:0,ate:true,fee:new Set};
  const log={cash:[],hungry:0,doctor:0,refused:0,unlucky:0,docked:0,dockWeeks:0,late:0,jobs:[],fired:0,shifts:0,classes:0,wage:[],need:{}}; let idx=0,read=100;
  const goals=typeof goal==='number'?{m:goal,h:goal,e:goal,c:goal}:goal;
  const st=()=>({m:Math.min(100,Math.floor((p.cash-p.owed)/100)),h:p.hap,e:p.done.size?1+9*p.done.size:0,c:p.job?Math.min(100,Math.floor(p.dep/8)*10):0});
  const met=()=>{const x=st();return Object.keys(goals).filter(k=>x[k]>=goals[k]).length===4};
  const H=n=>{p.hap=Math.max(0,Math.min(100,p.hap+n))};
  const needDeg=Math.max(0,Math.ceil((goals.e-1)/9)), needDep=Math.ceil(goals.c/10)*8;
  // study order: cheap ladder to good jobs first
  const order=['jc','ba','ts','ac','pe','en','el','gr','pd','re','pu'];
  for(let w=1;w<=max;w++){
    read=Math.max(10,Math.min(190,read+ri(-3+(idx<0?2*idx:0),3+(idx>0?2*idx:0)))); const r=ri(-3,3); idx+=r>idx?1:r<idx?-1:0; const pr=b=>Math.round(b*Math.max(.5,(100+(read-100)*(read<100?5/3:5/3)*.6)/100));
    if(w>1){ if(met())return{w:w-1,log,p}; const x=ri(1,44); const c=x<=28?ri(5,20):x<=36?ri(15,55):ri(50,100); if(x>41)H(ri(2,4)); p.cash-=Math.min(p.cash,c); p.relax=Math.max(10,p.relax-1); }
    let t=0;
    const fed=p.ate||(p.fridge&&p.groc>0); if(!p.ate&&p.fridge&&p.groc>0)p.groc--; if(w>1&&!fed){log.hungry++;H(-2);t+=20;if(rnd()<.25){log.doctor++;H(-4);t+=10;p.cash-=Math.min(p.cash,p.cash<500?ri(30,50):ri(30,200));}} p.ate=false;
    let at='h'; const go=x=>{if(at===x)return true;const d=Math.abs(POS[at]-POS[x]),h=2+.65*Math.min(d,13-d);if(t+h>60){t=60;return false}t+=h;at=x;return t<60};
    if(casual)t+=ri(0,10); // dithering, detours
    const shut=new Set, rentWeek=w%4===0; let docked=false;
    const buy=c=>{if(p.cash<c)return false;p.cash-=c;return true};
    const outfit=f=>p.cl.findIndex((n,i)=>i>=f&&n>0)>=0;
    const hire=j=>{t+=4; if(j.deg.every(d=>p.done.has(d))&&p.exp>=j.exp&&p.dep>=(j.dep===10?0:j.dep)){ if(o.roll&&j.id!==3&&(shut.has(j.id)||rnd()*100>30+(p.dep+p.exp+10+8*p.done.size)/3)){shut.add(j.id);log.unlucky++;log.refused++;H(-1);return false} p.job=j;p.wage=pr(j.wage)||1;p.exp+=2;H(3);if(p.dep<10)p.dep=10;log.jobs.push([w,j.wage]);return true} log.refused++;H(-1);return false};
    // 1 a better job?
    const can=J.filter(j=>j.deg.every(d=>p.done.has(d))&&p.exp>=j.exp&&p.dep>=(j.dep===10?0:j.dep)&&pr(j.wage)>=(p.job?p.wage*(casual?1.6:1.2):0)&&(outfit(j.fit)||p.cash>=pr(CL[j.fit][0])+(p.owed||rentWeek?0:80))).sort((x,y)=>y.wage-x.wage);
    if(can.length&&(!p.job||!casual||rnd()<.5)){ if(go('e'))for(const j of can.slice(0,p.job?2:4)){ if(t>=56)break; if(hire(j))break; } if(!p.job&&t<56&&at==='e')hire(J[3]); }
    // 2 clothes
    if(p.job&&!(p.cl.some((n,i)=>i>=p.job.fit&&n>1))&&p.cash>=pr(CL[p.job.fit][0])&&go('q')){p.cash-=pr(CL[p.job.fit][0]);p.cl[p.job.fit]+=CL[p.job.fit][1];H(1)}
    // 3 food
    const eat=()=>{ if(p.ate||(p.fridge&&p.groc>0))return; if(!p.fridge&&!casual&&p.cash>1100&&go('z')){if(buy(pr(650))){p.fridge=true;H(1)}} if(p.fridge&&p.cash>=pr(190)&&go('k')){buy(pr(190));p.groc+=4;return} const c=pr(o.food); if(p.cash>=c&&go('m')){buy(c);p.ate=true} };
    const forgets=casual&&rnd()<.12; if(!forgets)eat();
    // 4 rent
    if(rentWeek||p.ext===2){ const pay=()=>p.cash>=o.rent&&go('r')&&buy(o.rent); p.paid=pay(); if(!p.paid&&p.ext!==2&&!casual&&go('r')){p.ext=2;p.deferred=true} else if(p.ext===2)p.ext=0; }
    // 5 rest of the week: work or study
    const work=()=>{ if(!p.job||t>=60)return false; if(!outfit(p.job.fit))return false; if(!go(p.job.at))return false; const h=Math.min(6,60-t); if(h<1)return false; let pay=Math.floor(p.wage*8*h/6); const g=p.wage*8; if(p.owed>0){docked=true;if(g/2>p.owed){pay-=p.owed;log.docked+=p.owed;p.owed=0}else{pay=g/2-2;p.owed-=Math.floor(g/2);log.docked+=g/2}} p.cash+=Math.max(0,Math.floor(pay)); t+=6; log.shifts++; if(p.exp<p.job.exp+20+5*p.done.size)p.exp++; if(p.dep<p.job.dep+20+5*p.done.size)p.dep++; return true };
    const next=()=>order.find(d=>!p.done.has(d)&&(!PRE[d]||p.done.has(PRE[d])));
    const cls=()=>{ const d=next(); if(!d||t>=60)return false; if(!p.fee.has(d)){const f=pr(50);if(p.cash<f+30)return false;if(!go('u'))return false;p.cash-=f;p.fee.add(d)} if(!go('u'))return false; p.cls[d]=(p.cls[d]||0)+1;t+=o.classH;log.classes++; if(p.cls[d]>=(o.mod||10)){p.done.add(d);H(5);p.dep+=5} return true };
    const wkLeft=(4-w%4)%4, bills=(o.food*1.1+20)+(o.rent)/4*(4-wkLeft)+(p.owed>0?0:0); const wageDay=p.wage*8||32;
    const wantShift=()=>Math.max(3,Math.ceil(Math.max(0,bills+(p.done.size>=needDeg?1e4:60)-p.cash)/wageDay)+(p.dep<needDep+3?1:0));
    let n=wantShift(); if(casual)n=Math.max(2,n+ri(-2,2)); const studyFirst=at==='u';
    const doWork=()=>{for(let i=0;i<n&&t<60;i++)if(!work())break}, doStudy=()=>{while(t<60&&(p.done.size<needDeg||p.wage<12))if(!cls())break};
    if(p.job&&at!=='u'){doWork();eat();doStudy()}else{doStudy();doWork()}
    if(p.done.size>=needDeg&&p.hap<goals.h&&t<=52&&go('h')){t+=6;H(2);p.relax=Math.min(50,p.relax+3)}
    while(t<60)if(!work())break;
    if(p.hap<goals.h&&p.things<DUR.length&&p.cash>DUR[p.things][0]+o.rent+200&&w>3){p.cash-=pr(DUR[p.things][0]);H(DUR[p.things][1]);p.things++}
    if(p.hap<goals.h&&p.cash>400){buy(pr(40));H(2)}
    // week end
    if((rentWeek&&!p.paid&&!p.deferred)||(p.deferred&&!rentWeek)){ if(!(p.deferred&&p.paid)){p.owed+=o.rent;log.late++} p.deferred=false } 
    if(docked)log.dockWeeks++;
    p.cl=p.cl.map(x=>Math.max(0,x-1)); p.dep=Math.max(0,p.dep-o.fade); if(p.job&&p.dep<p.job.dep-5&&p.job.dep>10){p.job=null;p.wage=0;log.fired++}
    {const y=st();for(const k in goals)if(log.need[k]&&y[k]<goals[k]&&!log.lost?.[k]){(log.lost??={})[k]=w}}
    log.cash.push(p.cash-p.owed);log.wage.push(p.job?p.job.wage:0);
    const x=st(); for(const k in goals)if(x[k]>=goals[k]&&!log.need[k])log.need[k]=w;
  } return{w:max+1,log,p};
}
const q=(xs,f)=>[...xs].sort((a,b)=>a-b)[Math.floor(f*(xs.length-1))], mean=xs=>xs.reduce((a,b)=>a+b,0)/Math.max(1,xs.length);
export function run(label,o,n=600){ const g=Array.from({length:n},(_,i)=>game({...o,seed:i+1})), W=g.map(x=>x.w);
  const at=k=>Math.round(q(g.filter(x=>x.log.cash.length>=k).map(x=>x.log.cash[k-1]),.5));
  console.log(label.padEnd(30),`weeks ${q(W,.1)}/${q(W,.5)}/${q(W,.9)}`,`| cash wk2,4,8,12: ${[2,4,8,12].map(k=>g.some(x=>x.log.cash.length>=k)?at(k):'-').join(',')}`,`| refused ${mean(g.map(x=>x.log.refused)).toFixed(1)} (luck ${mean(g.map(x=>x.log.unlucky)).toFixed(1)})`,`| late rent ${(100*mean(g.map(x=>+(x.log.late>0)))).toFixed(0)}%`,`hungry ${mean(g.map(x=>x.log.hungry)).toFixed(1)}`,`fired ${mean(g.map(x=>x.log.fired)).toFixed(1)}`,`| best wage by wk6,10: ${[6,10].map(k=>mean(g.filter(x=>x.log.wage[k-1]!==undefined).map(x=>x.log.wage[k-1])).toFixed(0)).join(',')}`,`| last goal ${['m','h','e','c'].map(k=>k+Math.round(100*mean(g.map(x=>+(Object.entries(x.log.need).sort((a,b)=>b[1]-a[1])[0]?.[0]===k))))).join(' ')}`);
}
if(import.meta.url === `file://${process.argv[1]}`){
 for(const kind of ['sharp','casual'])for(const goal of [20,30,40,50,70])run(`${kind} goals ${goal}`,{goal,kind});
}
