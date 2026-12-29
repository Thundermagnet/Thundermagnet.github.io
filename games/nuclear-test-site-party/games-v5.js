
export const GAMES=Object.freeze([
 {id:'shell',title:'Fit the Shell',hint:'Drag a piece to its cutout. Twist with two fingers or press Q / E.'},
 {id:'pack',title:'Pack Explosives',hint:'Flick each puck into its matching pocket.'},
 {id:'route',title:'Route the Panel',hint:'Rotate the tiles to join the glowing terminals.'},
 {id:'memory',title:'Program the Sequence',hint:'Watch and repeat all three sequences.'}
]);
const SLATE=['diamond','circle','triangle','square'], ICONS=['◇','●','▲','■'];
const COLOR=['#ffcc77','#84e9c9','#ffa3bf','#b5aeff','#94d8ff'];
const PROPS=['car','crate','cone','antenna','shack'];
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const count=a=>a.filter(Boolean).length;
const rnd=(r,n)=>Math.floor(r()*n);
function makeRand(seed){
 let s=2166136261;
 for(const c of String(seed))s=Math.imul(s^c.charCodeAt(0),16777619);
 return ()=>((s=Math.imul(1664525,s)+1013904223|0)>>>0)/4294967296;
}
function shuffled(a,r){
 const copy=[...a];for(let i=copy.length-1;i>0;i--){const j=rnd(r,i+1);[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;
}
const RDIR=[-4,1,4,-1],OPP=[4,8,1,2],BIT=[1,2,4,8];
const rotate=(mask,steps)=>((mask<<steps)|(mask>>(4-steps)))&15;
function pipeSeed(r){
 const steps=shuffled([1,1,1,4,4,4],r),cells=[0],masks=Array(16).fill(0);masks[0]=8;masks[15]=2;
 for(const d of steps){const a=cells.at(-1),b=a+d;cells.push(b);masks[a]|=d===1?2:4;masks[b]|=d===1?8:1;}
 for(let i=0;i<16;i++)if(!masks[i])masks[i]=[3,5,9][rnd(r,3)];
 return {checkpoints:cells.slice(1,-1),tiles:masks.map(m=>rotate(m,rnd(r,4)))};
}
const SHAPES=[
 'M13 13H48L60 24H84V48L61 54L53 86H20L12 65H28V43H13Z',
 'M24 10H78V30H66V58L84 70V88H42V74H18V55H30V28H24Z',
 'M15 15H61V35L84 48V81H69L55 65H38L21 81H15V52L29 43Z',
 'M14 20H31L46 12L61 35H85V56H58V86H22V65L35 56L14 41Z',
 'M17 17H69L83 39L66 57L83 78H55L43 86L18 73V48L34 37H17Z',
 'M13 38H31L40 14H69L89 38 66 79H48L40 62H13Z',
 'M13 18H86V43H71L64 76H37V58H21L10 39Z',
 'M18 23H54L64 11 88 26V63L70 80 47 75 37 55H18Z',
 'M12 56L31 26H58L72 14 83 28V82H54L44 64H12Z',
 'M16 17H60L77 29V48H88V72L66 83H37L26 68H16V47L29 39Z'
];
const PARTS=['Shoulder Plate','Sight Housing','Fork Brace','Corner Collar','Notched Guard','Rib Cap','Vent Cover','Key Flange','Rail Saddle','Service Hatch'];
const SIGNAL_ICONS=['✦','◆','●','▲','■'];
const PACK_FLICKS=30;
const PACK_ORIGIN=Object.freeze({x:.5,y:.87});
const PACK_POS=[[.14,.24],[.38,.24],[.62,.24],[.86,.24]];
const PACK_ICONS=['✦','◆','●','▲','■'];
const PACK_WORDS=['star','diamond','circle','triangle','square'];
function packSeed(r){
 return {id:'pack',order:shuffled(Array.from({length:PACK_FLICKS},(_,i)=>i%4),r),targets:shuffled([0,1,2,3],r).map((i,slot)=>({i,x:PACK_POS[slot][0],y:PACK_POS[slot][1],r:.064}))};
}
function checkGesture(g){
 if(!g||typeof g!=='object')fail();
 return {dx:num(g.dx,-2,2),dy:num(g.dy,-2,2),ms:num(g.ms,16,1400,true)};
}
export function flickLanding(origin,g){
 const d=Math.hypot(g.dx,g.dy);
 if(d<.025)return {...origin};
 const bonus=Math.min(.44,d/g.ms*125)*(1-clamp((d-.16)/.24,0,1));
 const ratio=(d+bonus)/d;
 return {x:clamp(origin.x+g.dx*ratio,0,1),y:clamp(origin.y+g.dy*ratio,0,1)};
}
export function puckCoverage(d,hole,puck=.028){
 if(d>=hole+puck)return 0;
 if(d<=Math.abs(hole-puck))return Math.min(1,hole*hole/(puck*puck));
 const a=Math.acos(clamp((d*d+puck*puck-hole*hole)/(2*d*puck),-1,1));
 const b=Math.acos(clamp((d*d+hole*hole-puck*puck)/(2*d*hole),-1,1));
 return (puck*puck*(a-Math.sin(a)*Math.cos(a))+hole*hole*(b-Math.sin(b)*Math.cos(b)))/(Math.PI*puck*puck);
}
function pocketEntry(from,to,target){
 const dx=to.x-from.x,dy=to.y-from.y,len2=dx*dx+dy*dy;
 const x=from.x-target.x,y=from.y-target.y;
 if(puckCoverage(Math.hypot(x,y),target.r)>.5)return 0;
 if(len2<1e-12)return Infinity;
 const near=clamp(-(x*dx+y*dy)/len2,0,1);
 if(puckCoverage(Math.hypot(x+dx*near,y+dy*near),target.r)<=.5)return Infinity;
 // Search the entering half of the swept segment, even between render frames.
 let lo=0,hi=near;
 for(let i=0;i<28;i++){
  const t=(lo+hi)/2;
  if(puckCoverage(Math.hypot(x+dx*t,y+dy*t),target.r)>.5)hi=t;
  else lo=t;
 }
 return hi;
}
const PACK_BACK=.108, PACK_LEFT=.08, PACK_RIGHT=.92, PACK_BOTTOM=.92;
const PACK_REBOUND=.68, PACK_ROLL=.52, PACK_FRAME=120;
export function simulatePuck(c,g){
 const rawX=g.dx*1000/g.ms,rawY=g.dy*1000/g.ms;
 const cap=Math.min(1,2.55/Math.max(.001,Math.hypot(rawX,rawY)));
 let vx=rawX*cap,vy=rawY*cap,at=0,stop=.4,wallHit=null,hit=-1;
 let p={...PACK_ORIGIN};
 const frames=[{...p,shadowY:p.y+.012}];
 while(at<stop-1e-8&&hit<0){
  const frameEnd=Math.min(stop,at+1/PACK_FRAME);
  while(at<frameEnd-1e-8&&hit<0){
   const xTime=vx>0?(PACK_RIGHT-p.x)/vx:vx<0?(PACK_LEFT-p.x)/vx:Infinity;
   const yTime=vy<0?(PACK_BACK-p.y)/vy:vy>0?(PACK_BOTTOM-p.y)/vy:Infinity;
   const dt=Math.max(0,Math.min(frameEnd-at,xTime,yTime));
   const next={x:clamp(p.x+vx*dt,PACK_LEFT,PACK_RIGHT),y:clamp(p.y+vy*dt,PACK_BACK,PACK_BOTTOM)};
   let entry=Infinity;
   for(const pocket of c.targets){
    const t=pocketEntry(p,next,pocket);
    if(t<entry){entry=t;hit=pocket.i;}
   }
   if(hit>=0){p={x:p.x+(next.x-p.x)*entry,y:p.y+(next.y-p.y)*entry};break;}
   p=next;at+=dt;
   const side=xTime<=dt+1e-8,back=yTime<=dt+1e-8&&vy<0,bottom=yTime<=dt+1e-8&&vy>0;
   if(side||back){
    if(wallHit===null){wallHit=at;stop=at+PACK_ROLL;}
    if(side)vx=-vx*PACK_REBOUND;
    if(back){vx*=.72;vy=-vy*PACK_REBOUND;}
   }
   if(bottom)vy=0;
  }
  if(wallHit!==null){vx*=.967;vy*=.967;}
  frames.push({...p,shadowY:p.y+.012});
 }
 return {frames,hit,wallHit};
}
export function createChallenge(id,seed){
 const r=makeRand(id+':'+seed), pick=n=>rnd(r,n);
 switch(id){
  case 'shell':return {id,targets:shuffled(Array.from({length:10},(_,i)=>({x:.1+.2*(i%5),y:i<5?.25:.75,turn:pick(4)})),r),pieces:shuffled(Array.from({length:10},(_,i)=>i),r).map(i=>({i,turn:pick(4)}))};
  case 'memory':return {id,patterns:[3,5,7].map(n=>Array.from({length:n},()=>pick(4)))};
  case 'sort':return {id,queue:Array.from({length:10},()=>pick(4))};
  case 'tune':return {id,targets:[15+pick(71),15+pick(71)],initial:[0,100]};
  case 'pulse':return {id,signals:shuffled([1,1,1,1,1,0,0,0,0],r),lead:850,beat:875,hotFrom:140,hotTo:745};
  case 'route':return {id,...pipeSeed(r)};
  case 'pack':return packSeed(r);
  case 'wrangler':return {id,kinds:shuffled(PROPS,r),targets:Array.from({length:5},(_,i)=>({x:.22+r()*.56,y:.23+r()*.53,r:.13-i*.009}))};
  default:throw Error('Unknown trial.');
 }
}
function fail() {throw Error('Invalid trial submission.');}
function seq(v,max){if(!Array.isArray(v)||v.length>max)fail();return v;}
function num(v,min,max,integer=false){
 if(!Number.isFinite(v)||v<min||v>max||integer&&!Number.isInteger(v))fail();return v;
}
function pipes(c,turns){
 const tiles=c.tiles.map((m,i)=>rotate(m,turns[i]));
 const reached=new Set((tiles[0]&8)?[0]:[]);
 for(const i of reached)for(let d=0;d<4;d++){
  if(!(tiles[i]&BIT[d]))continue;
  const j=i+RDIR[d],x=i%4;
  if(j<0||j>=16||d===1&&x===3||d===3&&x===0||!(tiles[j]&OPP[d]))continue;
  reached.add(j);
 }
 return {reached,exit:reached.has(15)&&Boolean(tiles[15]&2),n:count(c.checkpoints.map(i=>reached.has(i)))};
}
const wrapTurn=t=>((t%4)+4)%4;
const turnError=(target,turn)=>Math.abs(wrapTurn(turn-target+2)-2);
const panelAngleFits=(target,turn)=>turnError(target.turn,turn)<=5/90+1e-8;
const panelPositionFits=(target,x,y)=>Math.abs(x-target.x)<=.078&&Math.abs(y-target.y)<=.18;
const panelFits=(target,turn,x,y)=>panelAngleFits(target,turn)&&panelPositionFits(target,x,y);
// The pad is near the bottom; amplify vertical drag so the entire range is reachable on a phone.
const WRANGLE_X=1.65,WRANGLE_Y=5.5;
const launch=(dx,dy)=>({x:clamp(.5+dx*WRANGLE_X,0,1),y:clamp(.88+dy*WRANGLE_Y,0,1)});
const WRANGLER_ORIGIN=Object.freeze({x:.5,y:.88});
const landing=(a,b)=>{
 const distance=Math.hypot(a.x-b.x,a.y-b.y);return distance<=b.r?20:distance<=b.r*1.5?10:0;
};
const score=(points,...breakdown)=>({points,breakdown});
export function evaluate(c,v){
 if(!c||!v||typeof v!=='object')fail();
 if(c.id==='shell'){
  const seen=new Set();
  for(const a of seq(v.panels,10)){
   if(!a||typeof a!=='object')fail();
   const i=num(a.i,0,9,true),angle=num(a.turn,0,4),x=num(a.x,0,1),y=num(a.y,0,1);
   if(panelFits(c.targets[i],angle,x,y))seen.add(i);
  }
  return score(seen.size*10,seen.size+' seated panels');
 }
 if(c.id==='memory'){
  const attempts=seq(v.patterns,3);let n=0;const hits=[];
  for(const [i,p] of c.patterns.entries()){
   const a=seq(attempts[i]??[],p.length).map(i=>num(i,0,3,true));let j=0;
   while(j<a.length&&a[j]===p[j])j++;
   hits.push(j+' / '+p.length);n+=j;
  }
  return score(Math.round(n*100/15),...hits.map((h,i)=>'Level '+(i+1)+': '+h));
 }
 if(c.id==='sort'){
  const n=count(seq(v.bins,10).map((b,i)=>num(b,0,3,true)===c.queue[i]));
  return score(n*10,n+' correct deliveries × 10');
 }
 if(c.id==='tune'){
  const values=seq(v.values,2);if(values.length!==2)fail();
  const steps=values.map((a,i)=>Math.max(0,50-3*Math.max(0,Math.abs(num(a,0,100,true)-c.targets[i])-3)));
  return score(steps[0]+steps[1],'Wave A: '+steps[0]+' / 50','Wave B: '+steps[1]+' / 50');
 }
 if(c.id==='pulse'){
  let hits=0,wrong=0;const seen=new Set();
  for(const a of seq(v.taps,9)){
   const time=num(a,0,c.beat*c.signals.length-1,true),i=Math.floor(time/c.beat),t=time%c.beat;
   if(seen.has(i))continue;seen.add(i);
   if(c.signals[i]&&t>=c.hotFrom&&t<=c.hotTo)hits++;else wrong++;
  }
  return score(Math.max(0,20*hits-10*wrong),hits+' green hits × 20',wrong+' false starts × −10');
 }
 if(c.id==='route'){
  const t=seq(v.turns,16).map(a=>num(a,0,3,true));if(t.length!==16)fail();
  const {n,exit}=pipes(c,t);
  return score(n*15+(exit?25:0),n+' connected stamps × 15',exit?'Outlet connected':'Outlet not connected');
 }
 if(c.id==='pack'){
  let fitted=0;
  for(const [n,item] of seq(v.flicks,c.order.length).entries()){
   if(!item||typeof item!=='object'||item.i!==c.order[n])fail();
   if(item.method!=='flick')fail();
   if(simulatePuck(c,checkGesture(item.g)).hit===item.i)fitted++;
  }
  return score(Math.round(fitted*100/c.order.length),fitted+' / '+c.order.length+' pockets hit');
 }
 if(c.id==='wrangler'){
  let clean=0,edge=0;
  const placements=seq(v.shots,5).map((shot,i)=>{
   let pos;
   if(Array.isArray(shot)&&shot.length===2){const [dx,dy]=shot.map(k=>num(k,-1,1));pos=launch(dx,dy);}
   else if(shot?.method==='flick')pos=flickLanding(WRANGLER_ORIGIN,checkGesture(shot.g));
   else fail();
   const n=landing(pos,c.targets[i]);
   if(n===20)clean++;else if(n===10)edge++;
   return {kind:c.kinds[i],...pos};
  });
  return {...score(20*clean+10*edge,clean+' clean landings × 20',edge+' edge landings × 10'),placements};
 }
 fail();
}

const SVG='http://www.w3.org/2000/svg';
function el(parent,tag,cls,text){
 const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;parent?.append(node);return node;
}
function sv(parent,tag,attrs){
 const node=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));parent?.append(node);return node;
}
function normalized(panel,e){
 const r=panel.getBoundingClientRect();
 return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)];
}
const words={car:'Vintage car',crate:'Cardboard crate',cone:'Traffic cone',antenna:'Toy antenna',shack:'Ranch house'};
const signs={crate:'▣',cone:'▲',antenna:'✶'};
function wranglerIcon(node,kind){
 if(kind!=='car'&&kind!=='shack'){node.textContent=signs[kind]??'◆';return;}
 node.replaceChildren();
 const svg=sv(node,'svg',{viewBox:'0 0 48 40',class:'mg-wrangler-art','aria-hidden':true});
 if(kind==='car'){
  sv(svg,'path',{d:'M3 24 9 21 17 12H30L37 20 44 21 46 27 44 31H4L2 29Z',fill:'#88d6c6',stroke:'#113124','stroke-width':1.8,'stroke-linejoin':'round'});
  sv(svg,'path',{d:'M13 20 19 14H24V20ZM27 14H30L35 20H27Z',fill:'#203c38'});
  sv(svg,'path',{d:'M6 25H41M4 29H44',fill:'none',stroke:'#fff1cc','stroke-width':1.5});
  for(const cx of [12,36]){sv(svg,'circle',{cx,cy:30,r:5.5,fill:'#1b2a20'});sv(svg,'circle',{cx,cy:30,r:2.1,fill:'#eedeb4'});}
 }else{
  sv(svg,'path',{d:'M4 21 23 10 43 21V33H4Z',fill:'#eac59a',stroke:'#544531','stroke-width':1.5});
  sv(svg,'path',{d:'M2 22 23 9 46 22M36 16V10H40V18',fill:'none',stroke:'#e3865f','stroke-width':3,'stroke-linejoin':'round'});
  sv(svg,'path',{d:'M10 23H21V28H10ZM30 23H37V28H30Z',fill:'#5a8c79',stroke:'#fff1cc','stroke-width':1});
  sv(svg,'path',{d:'M24 33V24H29V33M45 34H3',fill:'none',stroke:'#795638','stroke-width':1.5});
 }
}
export function mountChallenge(container,c,{startAt,endAt,now=Date.now,onResult,untimed=false}={}){
 const g=GAMES.find(g=>g.id===c.id);if(!g)fail();
 const start=Number.isFinite(startAt)?startAt:now();
 const end=Number.isFinite(endAt)?endAt:start+20000;
 const root=el(container,'section','mg-challenge');root.dataset.game=c.id;
 const title=el(root,'header','mg-heading');
 el(title,'h2','mg-title',g.title);el(title,'p','mg-description',g.hint);
 const box=el(root,'div','mg-board mg-'+c.id), foot=el(root,'footer','mg-status');
 const feedback=el(foot,'span','mg-feedback','');feedback.role='status';
 const clock=el(foot,'b','mg-clock','');
 let active=false,finished=false,disposed=false,timer,step=()=>{},v;
 const say=value=>{if(feedback.textContent!==value)feedback.textContent=value;};
 const done=()=>{if(finished||disposed)return;finished=true;clearInterval(timer);box.inert=true;root.dataset.phase='done';say('Logged');onResult?.(structuredClone(v));};
 const button=(p,text,click,cls='')=>{
  const b=el(p,'button','mg-btn '+cls,text);b.type='button';
  b.addEventListener('click',()=>{if(active&&!finished)click?.(b);});return b;
 };
 function tracker(node,actions){
  let id;
  const listeners=new AbortController(),opts={signal:listeners.signal};
  node.addEventListener('pointerdown',e=>{
   if(!active||finished||id!==undefined||e.button!==0)return;
   if(actions.start?.(e)===false)return;
   id=e.pointerId;try{node.setPointerCapture(id);}catch{}e.preventDefault();
  },opts);
  // Keep tracking even when the pointer leaves the board or the browser drops capture.
  window.addEventListener('pointermove',e=>{if(id===e.pointerId)actions.move?.(e);},opts);
  window.addEventListener('pointerup',e=>{if(id===e.pointerId){id=undefined;actions.end?.(e);}},opts);
  const cancel=()=>{if(id!==undefined){id=undefined;actions.cancel?.();}};
  window.addEventListener('pointercancel',e=>{if(id===e.pointerId)cancel();},opts);
  window.addEventListener('blur',cancel,opts);
  root.addEventListener('mg-cleanup',()=>listeners.abort(),{once:true});
 }

 function trackFlick(handle,field,{origin,select,preview,drag,fire,releaseVelocity=false}){
  let start,base,at,samples=[];
  tracker(handle,{
   start:e=>{if(select?.(e)===false)return false;const r=field.getBoundingClientRect();base=origin(e,r);start=[e.clientX,e.clientY,r.width,r.height];at=e.timeStamp;samples=[[e.clientX,e.clientY,e.timeStamp]];drag?.({dx:0,dy:0});},
   move:e=>{
    for(const p of (e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]))samples.push([p.clientX,p.clientY,p.timeStamp]);
    samples=samples.filter(p=>p[2]>=e.timeStamp-110).slice(-32);
    const sample=measure(e);drag?.(sample);if(Math.hypot(sample.dx,sample.dy)<.025)return;
    preview?.(flickLanding(base,sample),base);
   },
   end:e=>{
    const recent=releaseVelocity&&samples.find(p=>p[2]>=e.timeStamp-105&&p[2]<=e.timeStamp-12);
    const sample=recent?{dx:clamp((e.clientX-recent[0])/start[2],-2,2),dy:clamp((e.clientY-recent[1])/start[3],-2,2),ms:clamp(Math.round(e.timeStamp-recent[2]),16,1400)}:measure(e);
    drag?.(null);preview?.(null,base);
    if(releaseVelocity){
     const pixels=Math.hypot(sample.dx*start[2],sample.dy*start[3]);
     if(pixels<5||sample.dy>=0||(!recent&&e.timeStamp-at>500))return;
    }else if(Math.hypot(sample.dx,sample.dy)<.025)return;
    fire(flickLanding(base,sample),sample,base);
   },
   cancel:()=>{drag?.(null);preview?.(null,base);}
  });
  function measure(e){return {dx:clamp((e.clientX-start[0])/Math.max(1,start[2]),-2,2),dy:clamp((e.clientY-start[1])/Math.max(1,start[3]),-2,2),ms:clamp(Math.round(e.timeStamp-at),16,1400)};}
 }
 function point(node,p){node.style.left=p.x*100+'%';node.style.top=p.y*100+'%';}
 function center(node,field){
  const a=node.getBoundingClientRect(),b=field.getBoundingClientRect();
  return {x:(a.left+a.width/2-b.left)/b.width,y:(a.top+a.height/2-b.top)/b.height};
 }
 function fly(field,text,from,to,finish,opts={}){
  const ghost=el(field,'div','mg-flight',text);if(opts.color)ghost.style.color=opts.color;
  if(opts.draw)opts.draw(ghost);
  point(ghost,from);
  const x=(to.x-from.x)*field.clientWidth,y=(to.y-from.y)*field.clientHeight;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duration=reduced?20:280;
  ghost.animate?.([{transform:'translate(-50%,-50%) scale(1)'},{transform:'translate(calc(-50% + '+x+'px),calc(-50% + '+y+'px)) rotate(18deg) scale(.68)'}],{duration,easing:'cubic-bezier(.16,.86,.45,1)',fill:'forwards'});
  setTimeout(()=>{ghost.remove();if(!disposed&&!finished)finish?.();},duration);
 }

 if(c.id==='shell'){
  v={panels:[]};const donePanels=new Set(),turns=new Map(c.pieces.map(p=>[p.i,p.turn]));let selected=c.pieces[0].i;
  const field=el(box,'div','mg-panel-field'),bar=el(box,'div','mg-parts'),slots=[],cards=[];
  function badge(parent,i,turn,outline=false){
   const svg=sv(parent,'svg',{viewBox:'0 0 100 100','aria-hidden':true});
   const p=sv(svg,'path',{d:SHAPES[i],transform:'rotate('+(turn*90)+' 50 50)',fill:outline?'#100d08':COLOR[i%5],'fill-opacity':outline?1:.72,stroke:outline?'#a9895c':COLOR[i%5],'stroke-width':outline?3.5:2,'stroke-linejoin':'round'});
   if(!outline)p.style.filter='drop-shadow(0 3px 1px #0008)';
   return p;
  }
  const place=(slot,x,y)=>{
   if(slot!==selected||donePanels.has(selected)){say('Wrong slot');return;}
   const turn=turns.get(selected),target=c.targets[selected];
   if(!panelFits(target,turn,x,y)){say(!panelAngleFits(target,turn)?'Turn to match':'Aim at outline');return false;}
   stopDrag();
   v.panels.push({i:selected,turn,x,y});donePanels.add(selected);say(v.panels.length+' / 10');
   slots[selected].replaceChildren();badge(slots[selected],selected,target.turn);slots[selected].disabled=true;
   cards.find(card=>card.i===selected).node.disabled=true;
   if(v.panels.length===10){done();return true;}
   selected=c.pieces.find(p=>!donePanels.has(p.i)).i;paint();return true;
  };
  c.targets.forEach((t,i)=>{
   const b=button(field,'',()=>place(i,t.x,t.y),'mg-slot');
   b.style.setProperty('--x',100*t.x+'%'); b.style.setProperty('--y',100*t.y+'%');b.setAttribute('aria-label','Fit '+PARTS[i]);
   badge(b,i,t.turn,true);slots.push(b);
   el(b,'span','mg-slot-label',PARTS[i]);
  });
  const ghost=el(field,'div','mg-panel-ghost');ghost.hidden=true;
  function paint(){
   for(const card of cards){card.node.setAttribute('aria-pressed',String(card.i===selected));card.path.setAttribute('transform','rotate('+(turns.get(card.i)*90)+' 50 50)');}
  }
  const pointers=new Map();
  let drag=null,ghostPath=null;
  const coords=e=>[e.clientX,e.clientY];
  const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
  const separation=(a,b)=>Math.hypot(b[1]-a[1],b[0]-a[0]);
  function stopDrag(){
   const ids=[...pointers.keys()];pointers.clear();
   for(const id of ids){if(box.hasPointerCapture?.(id))box.releasePointerCapture(id);}
   drag=null;ghost.hidden=true;ghostPath=null;
  }
  function renderDrag(release=false){
   if(!drag||!drag.moved)return;
   const r=field.getBoundingClientRect();
   const x=(drag.center[0]-r.left)/r.width,y=(drag.center[1]-r.top)/r.height;
   if(!ghostPath){ghost.replaceChildren();ghostPath=badge(ghost,drag.i,turns.get(drag.i));}
   ghost.hidden=false;point(ghost,{x,y});
   ghostPath.setAttribute('transform','rotate('+(turns.get(drag.i)*90)+' 50 50)');
   if(x<0||x>1||y<0||y>1)return;
   const slot=c.targets.findIndex(t=>panelPositionFits(t,x,y));
   if(slot!==-1&&(release||(slot===drag.i&&panelAngleFits(c.targets[slot],turns.get(drag.i)))))place(slot,x,y);
  }
  c.pieces.forEach(({i,turn})=>{
   const b=button(bar,'',()=>{selected=i;paint();},'mg-card');b.dataset.piece=i;b.setAttribute('aria-label','Select '+PARTS[i]);
   cards.push({i,node:b,path:badge(b,i,turn)});el(b,'span','mg-slot-label',PARTS[i]);
  });
  box.addEventListener('pointerdown',e=>{
   if(!active||finished||e.button!==0||pointers.has(e.pointerId))return;
   if(drag){
    if(e.pointerType!=='touch'||pointers.size!==1||!drag.touch)return;
    pointers.set(e.pointerId,coords(e));
    drag.moved=true;
   }else{
    const card=e.target.closest('.mg-card');
    if(!card||card.disabled)return;
    selected=+card.dataset.piece;paint();card.focus({preventScroll:true});
    const r=card.querySelector('svg').getBoundingClientRect();
    drag={i:selected,touch:e.pointerType==='touch',moved:false,from:coords(e),center:[r.left+r.width/2,r.top+r.height/2]};
    pointers.set(e.pointerId,coords(e));
   }
   box.setPointerCapture?.(e.pointerId);
   if(drag.moved)renderDrag();
  });
  box.addEventListener('pointermove',e=>{
   if(!drag||!pointers.has(e.pointerId))return;
   const old=pointers.get(e.pointerId),prev=[...pointers.values()],p=coords(e);
   pointers.set(e.pointerId,p);
   drag.moved ||= separation(drag.from,p)>5;
   const count=pointers.size;
   drag.center[0]+=(p[0]-old[0])/count;
   drag.center[1]+=(p[1]-old[1])/count;
   if(count===2){
    const cur=[...pointers.values()];
    if(separation(...prev)>6&&separation(...cur)>6){
     const delta=angle(...cur)-angle(...prev);
     turns.set(drag.i,wrapTurn(turns.get(drag.i)+delta/(Math.PI/2)));paint();
    }
   }
   renderDrag();
  });
  box.addEventListener('pointerup',e=>{
   if(!drag||!pointers.has(e.pointerId))return;
   const last=pointers.size===1,old=pointers.get(e.pointerId);
   if(last){
    const p=coords(e);
    drag.center[0]+=p[0]-old[0];drag.center[1]+=p[1]-old[1];
    drag.moved ||= separation(drag.from,p)>5;
   }
   pointers.delete(e.pointerId);
   if(last){renderDrag(true);stopDrag();}
  });
  box.addEventListener('pointercancel',e=>{if(pointers.has(e.pointerId))stopDrag();});
  box.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))stopDrag();});
  const rotate=delta=>{
   if(!active||finished||donePanels.has(selected))return;
   const now=turns.get(selected),next=delta>0?Math.floor(now+1e-6)+1:Math.ceil(now-1e-6)-1;
   turns.set(selected,wrapTurn(next));paint();renderDrag();
  };
  box.addEventListener('keydown',e=>{
   const key=e.key.toLowerCase();
   if(key!=='q'&&key!=='e')return;
   e.preventDefault();
   if(!e.repeat)rotate(key==='q'?-1:1);
  });
  const controls=el(box,'div','mg-actions');
  button(controls,'Q / Turn left',()=>rotate(-1));
  button(controls,'E / Turn right',()=>rotate(1));

  paint();
 }
 if(c.id==='memory'){
  v={patterns:[[],[],[]]};let round=0,origin=start+300,last=-2,audio;
  const beep=i=>{try{audio??=new AudioContext();const o=audio.createOscillator(),g=audio.createGain(),at=audio.currentTime;o.type='triangle';o.frequency.value=[329.63,392,523.25,659.25][i];g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.10,at+.015);g.gain.exponentialRampToValueAtTime(.0001,at+.19);o.connect(g).connect(audio.destination);o.start();o.stop(at+.2);}catch{}};
  root.addEventListener('mg-cleanup',()=>audio?.close().catch(()=>{}),{once:true});
  const banner=el(box,'div','mg-guide','Watch');
  const grid=el(box,'div','mg-memory-grid');
  const tiles=['Green','Red','Amber','Blue'].map((shape,i)=>{
   const b=button(grid,SIGNAL_ICONS[i],()=>{
    if(now()<origin+c.patterns[round].length*490)return;
    const a=v.patterns[round],p=c.patterns[round],ok=i===p[a.length];a.push(i);beep(i);tiles[i].animate([{filter:'brightness(1.9)'},{filter:'brightness(1)'}],{duration:250});
    if(!ok||a.length===p.length){
     if(round===2){done();return;}
     round++;origin=now()+650;last=-2;say(ok?'Sequence locked':'Sequence missed');return;
    }say(a.length+' / '+p.length+' repeated.');
   },'mg-memory-tile');b.style.setProperty('--token',['#9cf365','#ff6661','#ffd454','#61beff'][i]);b.setAttribute('aria-label',shape);return b;
  });
  step=()=>{
   const elapsed=now()-origin,p=c.patterns[round],index=Math.floor(elapsed/490),watch=index<p.length;
   banner.textContent='LEVEL '+(round+1)+' / 3 • '+(watch?'Watch':'Repeat');
   const current=watch&&index>=0&&elapsed%490<300?p[index]:-1;
   if(current!==last){if(current>=0)beep(current);tiles.forEach((b,i)=>{b.dataset.lit=String(i===current);});last=current;}
  };
 }
 if(c.id==='sort'){
  v={bins:[]};const item=el(box,'div','mg-sort-crate'),guide=el(box,'div','mg-guide');
  const bins=el(box,'div','mg-sort-bins');
  const paint=()=>{
   const id=c.queue[v.bins.length];
   if(id===undefined)return;
   item.textContent=ICONS[id];item.style.setProperty('--token',COLOR[id]);guide.textContent='Supply crate '+(v.bins.length+1)+' / 10';
  };
  const submit=i=>{if(v.bins.length>=10)return;const correct=c.queue[v.bins.length]===i;v.bins.push(i);
   if(v.bins.length===10){done();return;}say(correct?'+10':'Miss');paint();};
  const targets=SLATE.map((shape,i)=>{
   const b=button(bins,ICONS[i],()=>{if(!inFlight)submit(i);},'mg-bin');b.setAttribute('aria-label','Supply cart '+shape);b.style.setProperty('--token',COLOR[i]);return b;
  });
  const aim=el(box,'i','mg-flick-aim');aim.hidden=true;let inFlight=false;
  trackFlick(item,box,{
   origin:()=>center(item,box),select:()=>!inFlight,
   preview:p=>{aim.hidden=!p;if(p)point(aim,p);},
   fire:(p,_g,from)=>{
    const r=box.getBoundingClientRect(),x=r.left+p.x*r.width,y=r.top+p.y*r.height;
    const i=targets.findIndex(b=>{const a=b.getBoundingClientRect();return x>=a.left&&x<=a.right&&Math.abs(y-(a.top+a.height/2))<a.height*.85;});
    if(i<0){say('Aim at a cart');return;}
    inFlight=true;item.style.visibility='hidden';
    fly(box,item.textContent,from,p,()=>{inFlight=false;item.style.visibility='';submit(i);},{color:COLOR[c.queue[v.bins.length]]});
   }
  });
  paint();
 }
 if(c.id==='tune'){
  v={values:[...c.initial]};
  for(const [i,target] of c.targets.entries()){
   const label=el(box,'label','mg-wave-label');el(label,'span','mg-guide','Wave '+(i===0?'A':'B'));
   const chart=sv(label,'svg',{viewBox:'0 0 300 62','aria-hidden':true});
   const curve=n=>Array.from({length:76},(_,x)=>[(x?'L':'M'),x*4,(31+Math.sin(x*.16 + n*.045)*(5+n*.22)).toFixed(2)].join(' ')).join(' ');
   for(const y of [14,31,48])sv(chart,'path',{d:'M0 '+y+'H300',stroke:'#ffffff14','stroke-width':1});
   sv(chart,'path',{d:curve(target),stroke:'#fff3dc','stroke-width':3,fill:'none'});
   const line=sv(chart,'path',{d:curve(v.values[i]),stroke:COLOR[i+1],'stroke-width':2.5,fill:'none'});
   const slider=el(label,'input','mg-slider');slider.type='range';slider.min=0;slider.max=100;slider.value=v.values[i];
   slider.addEventListener('input',()=>{if(!active||finished){slider.value=v.values[i];return;}
    v.values[i]=Number(slider.value);line.setAttribute('d',curve(v.values[i]));say(Math.abs(v.values[i]-target)<=3?'Wave locked.':'Match the white guide.');
   });
  }
  button(box,'Certify match',done,'mg-primary');
 }
 if(c.id==='pulse'){
  v={taps:[]};let origin=start+c.lead;const tapped=new Set();
  const guide=el(box,'div','mg-guide','Color filter');
  const fire=button(box,'WAIT',()=>{
   const t=Math.floor(now()-origin),i=Math.floor(t/c.beat);
   if(i<0||i>=c.signals.length||tapped.has(i))return;
   tapped.add(i);v.taps.push(t);
   say(c.signals[i]&&t%c.beat>=c.hotFrom&&t%c.beat<=c.hotTo?'+20':'−10');
  },'mg-pulse-hit');
  step=()=>{
   const t=Math.floor(now()-origin),i=Math.floor(t/c.beat);
   if(i>=c.signals.length){done();return;}
   const beat=t%c.beat,entry=i>=0&&beat>=c.hotFrom&&beat<=c.hotTo;
   const state=tapped.has(i)?'hit':entry?(c.signals[i]?'go':'red'):'wait';
   fire.dataset.signal=state;fire.textContent={go:'GO!',red:'STOP',wait:'WAIT',hit:'LOGGED'}[state];
   guide.textContent='Blank '+clamp(i+1,1,c.signals.length)+' / '+c.signals.length;
  };
 }
 if(c.id==='route'){
  v={turns:Array(16).fill(0)};const angles=Array(16).fill(0);let lock;root.addEventListener('mg-cleanup',()=>clearTimeout(lock),{once:true});const grid=el(box,'div','mg-route-grid');
  const guide=el(box,'div','mg-guide');
  const terminal=(kind,label)=>{const node=el(grid,'div','mg-route-terminal '+kind);node.dataset.live=String(kind==='source');el(node,'span','mg-route-socket');el(node,'span','mg-route-label',label);return node;};
  terminal('source','IN');const outlet=terminal('sink','OUT');
  const strokes=['M22 22V1','M22 22H43','M22 22V43','M22 22H1'];
  const tiles=c.tiles.map((mask,i)=>{
   const b=button(grid,'',()=>{v.turns[i]=++angles[i]%4;paint(true);},'mg-route-tile');
   b.style.gridArea=(Math.floor(i/4)+1)+' / '+(i%4+2);
   b.setAttribute('aria-label',(i===0?'Inlet tile':i===15?'Outlet tile':'Tile '+(i+1))+(c.checkpoints.includes(i)?', checkpoint':''));
   const p=sv(b,'svg',{viewBox:'0 0 44 44','aria-hidden':true});
   for(const [j,d] of strokes.entries())if(mask&BIT[j])sv(p,'path',{d,class:'mg-pipe'});
   if(c.checkpoints.includes(i))sv(p,'circle',{cx:22,cy:22,r:4,class:'mg-node'});
   return {b,p};
  });
  function paint(changed=false){
   const route=pipes(c,v.turns);
   tiles.forEach(({b,p},i)=>{
    p.style.transform='rotate('+(angles[i]*90)+'deg)';b.dataset.flow=String(route.reached.has(i));
   });
   outlet.dataset.live=String(route.exit);
   guide.textContent=route.exit?'PANEL LIVE':route.n+' / 5 nodes'; if(changed){clearTimeout(lock);if(route.exit&&route.n===5)lock=setTimeout(done,550);}
  }
  paint();
 }

 if(c.id==='pack'){
  v={flicks:[]};let airborne=false,raf=0;
  const field=el(box,'div','mg-pack-field');el(field,'div','mg-pack-rim');
  const pockets=c.targets.map(t=>{const b=el(field,'div','mg-pack-pocket',SIGNAL_ICONS[t.i]);
   b.style.setProperty('--token',COLOR[t.i]);b.style.width=b.style.height=t.r*200+'%';point(b,t);return b;});
  const zone=el(field,'div','mg-pack-launch','SWIPE UP FROM HERE');zone.setAttribute('aria-hidden','true');
  const shadow=el(field,'div','mg-pack-shadow');shadow.hidden=true;
  const puck=el(field,'div','mg-pack-puck'),guide=el(box,'div','mg-guide');
  root.addEventListener('mg-cleanup',()=>cancelAnimationFrame(raf),{once:true});
  function paint(){delete field.dataset.bank;const i=c.order[v.flicks.length];puck.style.transition='';point(puck,PACK_ORIGIN);puck.style.scale='';puck.textContent=SIGNAL_ICONS[i];puck.style.setProperty('--token',COLOR[i]);for(const [j,b] of pockets.entries()){b.dataset.active=String(c.targets[j].i===i);delete b.dataset.lit;} guide.textContent='PUCK '+(v.flicks.length+1)+' / '+c.order.length;}
  trackFlick(field,field,{origin:()=>PACK_ORIGIN,select:e=>!airborne&&e.clientY>=zone.getBoundingClientRect().top,releaseVelocity:true,
   drag:g=>{field.dataset.grabbed=String(!!g);point(puck,g?{x:clamp(PACK_ORIGIN.x+g.dx*.32,.08,.92),y:clamp(PACK_ORIGIN.y+g.dy*.32,.62,.94)}:PACK_ORIGIN);},
   fire:(_land,g)=>{
   if(airborne)return;airborne=true;const i=c.order[v.flicks.length],{frames,hit,wallHit}=simulatePuck(c,g),start=performance.now(),fit=i===hit;let bounced=false;
   v.flicks.push({i,method:'flick',g});
   const play=t=>{
    if(disposed||finished)return;const n=clamp(Math.floor((t-start)*.20),0,frames.length-1), frame=frames[n];point(puck,frame);shadow.hidden=n>=frames.length-1;point(shadow,{x:frame.x,y:frame.shadowY});
    if(!bounced&&wallHit!==null&&t-start>=wallHit*1000){bounced=true;field.dataset.bank='true';}
    if(n<frames.length-1){raf=requestAnimationFrame(play);return;}
    if(hit>=0){
     const index=c.targets.findIndex(p=>p.i===hit);
     puck.style.transition='left .13s ease-out, top .13s ease-out, scale .13s ease-out';
     point(puck,c.targets[index]);puck.style.scale='.12';
     pockets[index].dataset.lit=String(fit);
    }
    say(fit?'Matching hole':hit>=0?'Wrong hole':'Missed');
    setTimeout(()=>{if(disposed||finished)return;airborne=false;if(v.flicks.length===c.order.length)done();else paint();},125);
   };
   raf=requestAnimationFrame(play);
  }});
  paint();
 }
 if(c.id==='wrangler'){
  v={shots:[]};let flight=false,flightTimer;
  const guide=el(box,'div','mg-guide'),field=el(box,'div','mg-range-field');
  const zone=el(field,'div','mg-zone'),margin=el(field,'div','mg-zone-edge');
  const puck=el(field,'div','mg-prop');puck.setAttribute('aria-hidden','true');
  const aim=el(field,'div','mg-aim');aim.hidden=true;
  const label=el(box,'div','mg-actions');
  const xControl=el(label,'label','mg-control','Aim X'),xs=el(xControl,'input','mg-slider');
  const yControl=el(label,'label','mg-control','Aim Y'),ys=el(yControl,'input','mg-slider');
  for(const s of [xs,ys]){s.type='range';s.min=0;s.max=100;s.value=50;}
  const point=(node,x,y)=>{node.style.left=x*100+'%';node.style.top=y*100+'%';};
  function paint(){
   const i=v.shots.length,t=c.targets[i];if(!t)return;
   guide.textContent=words[c.kinds[i]]+' · '+(i+1)+' / 5';
   wranglerIcon(puck,c.kinds[i]);point(puck,.5,.88);point(zone,t.x,t.y);point(margin,t.x,t.y);
   zone.style.width=zone.style.height=t.r*200+'%';margin.style.width=margin.style.height=t.r*300+'%';
   point(aim,+xs.value/100,+ys.value/100);
  }
  function throwProp(entry,p){
   if(flight||finished||!active)return;
   const i=v.shots.length;flight=true;v.shots.push(entry);point(puck,p.x,p.y);puck.dataset.flight='true';aim.hidden=true;
   const value=landing(p,c.targets[i]);say(value===20?'+20':value===10?'+10':'Miss');
   if(i===4){flightTimer=setTimeout(done,390);return;}
   flightTimer=setTimeout(()=>{if(disposed||finished)return;flight=false;puck.dataset.flight='false';paint();},395);
  }
  trackFlick(puck,field,{
   origin:()=>WRANGLER_ORIGIN,select:()=>!flight,
   preview:p=>{aim.hidden=!p;if(p)point(aim,p.x,p.y);},
   fire:(p,g)=>throwProp({method:'flick',g},p)
  });
  for(const s of [xs,ys])s.addEventListener('input',()=>{if(!flight&&!finished){point(aim,+xs.value/100,+ys.value/100);aim.hidden=false;}});
  button(box,'Launch',()=>{const dx=(+xs.value/100-.5)/WRANGLE_X,dy=(+ys.value/100-.88)/WRANGLE_Y;throwProp([dx,dy],launch(dx,dy));},'mg-primary');
  paint();
  root.addEventListener('mg-cleanup',()=>clearTimeout(flightTimer),{once:true});
 }
 function tick(){
  if(finished||disposed)return;
  const t=now();active=t>=start;
  root.dataset.phase=active?'play':'brief';box.inert=!active;
  clock.textContent=!active?(Math.max(1,Math.ceil((start-t)/1000))+' to start'):untimed?'Practice':Math.max(0,Math.ceil((end-t)/1000))+'s';
  if(!untimed&&t>=end){done();return;}
  if(active)step();
 }
 tick();if(!finished)timer=setInterval(tick,40);
 const cleanup=()=>{disposed=true;clearInterval(timer);root.dispatchEvent(new Event('mg-cleanup'));root.remove();};
 cleanup.submit=()=>{if(untimed&&active)done();};return cleanup;
}
