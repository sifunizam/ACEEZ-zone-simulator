const S=require('../sim.js');
const q=S.quantile, H=18;
const base=Object.assign({},S.REPORT_DEFAULTS);
const scen={Pessimistic:Object.assign({},base,S.PRESETS.pessimistic),Baseline:base,Optimistic:Object.assign({},base,S.PRESETS.optimistic)};
const out={};
for(const [k,P] of Object.entries(scen)){
 const mc=S.monteCarlo(P,1000,2024);
 const f=(a)=>[q(a,.1),q(a,.5),q(a,.9)].map(x=>+x.toFixed(3));
 const fin=k=>mc.runs.map(r=>r.months[H-1][k]);
 out[k]={pG1:mc.pG1,pG2:mc.pG2,pScale:mc.pScale,pRed:mc.pRedesign,pStop:mc.pStop,
  placed:f(mc.placedFinal),certified:f(fin('certified')),enrolled:f(fin('enrolled')),share:f(mc.shareFinal),smeValue:f(fin('smeValue')),local:f(fin('localValue')),retention:f(fin('retention')),score:f(mc.scores),
  mou:f(mc.runs.map(r=>r.mou)), res6:f(mc.runs.map(r=>r.months[5].residents)), sme6:f(mc.runs.map(r=>r.months[5].smes)),certRate:f(fin('certRate')),
  contractsWon:f(fin('contractsWon')),income:f(fin('income'))};
 if(k==='Baseline'){ out.fanPlaced=mc.fan.placed; out.fanShare=mc.fan.smeShare;
   // literal gate 2 at M12 (6-month placement, matured cohorts) 
   const lit=mc.runs.map(r=>{const m=r.months[11];return m.placeRate6==null?0:m.placeRate6});
   out.literalG2place=f(lit);
   out.literalG2pass=mc.runs.filter(r=>{const m=r.months[11];return (m.certRate||0)>=0.7 && (m.placeRate6||0)>=0.5}).length/1000;
   out.firstCert=f(mc.runs.map(r=>{const c=r.cohorts[0];return c?c.end:99}));
 }
}
const sens=S.sensitivity(base,200);
out.sens=sens.map(s=>({k:s.key,label:s.label,lo:s.lo,hi:s.hi,sLo:+s.sLo.toFixed(1),sHi:+s.sHi.toFixed(1),base:+s.base.toFixed(1),pLo:+s.placedLo.toFixed(1),pHi:+s.placedHi.toFixed(1),shLo:+s.shareLo.toFixed(3),shHi:+s.shareHi.toFixed(3)}));
// break-even style: win rate threshold for 10% share median
const thr={};
for (const [key,vals] of Object.entries({winRate:[0.10,0.14,0.18,0.22,0.26,0.30],lotSplit:[0.3,0.4,0.5,0.6,0.7,0.8],commitment:[0.4,0.5,0.6,0.75,0.9],placeRate:[0.4,0.45,0.5,0.58,0.65,0.7]})){
 thr[key]=vals.map(v=>{const P=Object.assign({},base,{[key]:v});const mc=S.monteCarlo(P,300,77);return {v,pScale:mc.pScale,share:+q(mc.shareFinal,.5).toFixed(3),placed:q(mc.placedFinal,.5)};});
}
out.thr=thr;
// other airports
out.sites={};
for (const [c,pax] of [['PEN',8.6],['KUL',63.3],['BKI',8.6],['KCH',5.9],['LGK',3.0]]){const P=S.defaultsFor(pax,c==='PEN');const mc=S.monteCarlo(P,300,99);out.sites[c]={enrol:P.enrolTarget,tPlace:mc.runs[0].targets.placeN,placed:q(mc.placedFinal,.5),share:+q(mc.shareFinal,.5).toFixed(3),pScale:mc.pScale,pool:P.poolM,local:Math.round(q(mc.runs.map(r=>r.months[H-1].localValue),.5))};}
console.log(JSON.stringify(out,null,1));
