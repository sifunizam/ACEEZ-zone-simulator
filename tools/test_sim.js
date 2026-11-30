const S=require('../sim.js');
const P=Object.assign({},S.REPORT_DEFAULTS);
const r=S.run(P,1);
console.log("mou",r.mou,"gates",r.gates,r.gateData,"index",r.index,'score',r.score,r.verdict,'comp',r.comp);
r.months.forEach(m=>console.log(m.t,m.residents,m.smes,m.smesReady,m.enrolled,m.certified,m.certRate&&m.certRate.toFixed(2),m.placed,m.placeRate6&&m.placeRate6.toFixed(2),(m.smeShare*100).toFixed(1),(m.smeValue/1e6).toFixed(2),(m.totalValue/1e6).toFixed(1),m.retention.toFixed(3),(m.localValue/1e6).toFixed(1)));
console.log('events',r.events.length);
for (const k of ['pessimistic','baseline','optimistic']){const Q=Object.assign({},P,S.PRESETS[k]);const mc=S.monteCarlo(Q,300);console.log(k,'G1',mc.pG1.toFixed(2),'G2',mc.pG2.toFixed(2),'scale',mc.pScale.toFixed(2),'redesign',mc.pRedesign.toFixed(2),'stop',mc.pStop.toFixed(2),"idx",mc.meanIndex.toFixed(1),'placed p50',S.quantile(mc.placedFinal,.5),'share p50',S.quantile(mc.shareFinal,.5).toFixed(3));}
let t=Date.now();const sens=S.sensitivity(P,60);console.log('sens ms',Date.now()-t);sens.forEach(s=>console.log(s.key,s.sLo.toFixed(1),s.sHi.toFixed(1),s.placedLo.toFixed(0),s.placedHi.toFixed(0)));
const Z=Object.assign({},P,{volatility:0});console.log('det',S.run(Z,1).score,S.run(Z,99).score);
