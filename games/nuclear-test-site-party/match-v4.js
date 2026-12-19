
export const RECAP=Object.freeze({bars:1900,dial:1250,apply:7400,total:9150});
export const TIMES=Object.freeze({brief:3000,trial:45000,grace:1700,between:1700+RECAP.total,countdown:4000,detonation:10000});
export const trialDuration=id=>id==='pack'?30000:TIMES.trial;
export const recapBonusTime=count=>count>12?2500:0;
export function pointFlight(earned,age,duration=1400){
 const count=Math.min(12,Math.max(0,Math.round(earned)));
 const packets=[];let landed=0;
 for(let i=0;i<count;i++){
  const value=Math.floor((i+1)*earned/count)-Math.floor(i*earned/count);
  const t=(age-duration*(.12+.43*i/Math.max(1,count-1)))/(duration*.39);
  if(t>=1)landed+=value;
  packets.push({value,t});
 }
 return {packets,landed};
}
export function workQuality(players){
 const rows=players.map(p=>({id:p.id,name:p.name,points:Math.min(100,Math.max(0,Number(p.points)||0))}));
 const earned=rows.reduce((n,p)=>n+p.points,0),possible=rows.length*100;
 return {rows,earned,possible,ratio:possible?earned/possible:0};
}
export const STAGE_GOALS=Object.freeze([8,16,24,32,40,48,56,64]);
export const JOB_ORDER=Object.freeze([
 {id:'shell',label:'Fit the shell',install:'Shell seated'},
 {id:'pack',label:'Pack Explosives',install:'Payload seated'},
 {id:'route',label:'Route the Panel',install:'Panel lit'},
 {id:'memory',label:'Program the Sequence',install:'Program locked'}
].map(Object.freeze));
// Seeds vary the contents of each trial. They never change construction order.
export function makeSequence(){return JOB_ORDER.map(({id})=>id);}
// Display-only curve; the existing room field and old bests keep their prior scale.
export function powerKilotons(fraction){
 const f=Math.max(0,Math.min(1,Number.isFinite(fraction)?fraction:0));
 return 5000*Math.expm1(5*f)/Math.expm1(5);
}
export function powerLabel(fraction){
 const kt=powerKilotons(fraction);
 return kt>=1000?(kt/1000).toFixed(2)+' megatons':(kt===0?'0':kt.toFixed(1))+' kilotons';
}
export function metrics(points,players){
 const possible=100*JOB_ORDER.length*Math.max(1,Number.isInteger(players)?players:1);
 const earned=Math.max(0,Math.min(possible,Number.isFinite(points)?points:0));
 const ratio=earned/possible,megatons=Math.round(ratio*1000)/10;
 const stage=STAGE_GOALS.filter(cut=>earned*100>=cut*possible).length;
 return {points:earned,possible,megatons,stage};
}
