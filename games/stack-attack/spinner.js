import { SPINNER_TIERS, clamp } from './catalog.js?v=private-aim-1';

const labels={easy:'Easy',medium:'Medium',hard:'Hard'};
const far=(fraction,r=50)=>[50+r*Math.sin(fraction*Math.PI*2),50-r*Math.cos(fraction*Math.PI*2)];
const svgNS='http://www.w3.org/2000/svg';
const element=(tag,attrs)=>{
 const e=document.createElementNS(svgNS,tag);
 for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));
 return e;
};

export function spinAngleAt(spin,serverNow){
 const progress=clamp((serverNow-spin.starts)/Math.max(1,spin.ends-spin.starts),0,1);
 return spin.rotation*(1-(1-progress)**2.6);
}

export function buildWheel(svg){
 for(const {tier,from,to,color} of SPINNER_TIERS){
  const [x0,y0]=far(from),[x1,y1]=far(to),[x,y]=far((from+to)/2,32.5);
  svg.append(element('path',{d:'M 50 50 L '+x0+' '+y0+' A 50 50 0 '+(to-from>.5?1:0)+' 1 '+x1+' '+y1+' Z',fill:color}));
  const text=element('text',{x,y,'dominant-baseline':'central','text-anchor':'middle'});
  text.textContent=labels[tier];
  svg.append(text);
 }
 svg.append(element('circle',{cx:50,cy:50,r:10,fill:'#162438',stroke:'#f2fbff','stroke-width':1.2}));
}
export const tierLabel=tier=>labels[tier]??'';
