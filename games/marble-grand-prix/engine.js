
export const W=960,H=540,R=11;
export const CLEARANCE=2*R*1.2;
export const KINDS=Object.freeze(['bumper','box','triangle','pins','spinner','bonus']);
export const POINTS=Object.freeze({bumper:50,box:15,triangle:25,pins:20,spinner:75,bonus:'+100 or ×2'});
export const DEFAULT_SIZE=Object.freeze({bumper:32,box:31,triangle:42,pins:32,spinner:42,bonus:54});
const LIMITS={bumper:[22,60],box:[20,58],triangle:[25,68],pins:[22,44],spinner:[26,60],bonus:[38,64]};
const TAU=Math.PI*2,clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const circle=(x,y,r)=>({type:'circle',x,y,r});
const segment=(ax,ay,bx,by,r=0)=>({type:'segment',ax,ay,bx,by,r});
const EPS=1e-5;
export function seedRandom(seed=1){
 let a=2166136261;for(const c of String(seed))a=Math.imul(a^c.charCodeAt(0),16777619);
 return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,a|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
}
export function spinnerAngle(o,t=0){
 return (o.rotation??0)+t*.00225;
}
// Machine geometry is the single source of truth for editor, checker and simulation.
// Coordinates and rotations are pixels in the 960×540 module, and radians.
export function geometry(o,t=0){
 if(!o||!KINDS.includes(o.kind))return [];
 const {x,y}=o,s=o.size??DEFAULT_SIZE[o.kind];
 const a=o.kind==='spinner'?spinnerAngle(o,t):o.rotation??0;
 const c=Math.cos(a),d=Math.sin(a),rot=(u,v)=>[x+u*c-v*d,y+u*d+v*c];
 const C=(u,v,r)=>circle(...rot(u,v),r);
 const S=(u,v,w,z,r)=>segment(...rot(u,v),...rot(w,z),r);
 if(o.kind==='bumper')return [C(0,0,s)];
 if(o.kind==='pins')return [-2,-1,0,1,2].map(i=>C(i*(s+17),0,6));
 if(o.kind==='spinner')return [C(0,0,8),S(-s,0,s,0,5),S(0,-s*.68,0,s*.68,5)];
 if(o.kind==='bonus')return [S(-s,-40,-s*.58,40,4),S(s,-40,s*.58,40,4)];
 const points=o.kind==='box'?[[-s,-s*.62],[s,-s*.62],[s,s*.62],[-s,s*.62]]:[[0,-s], [s,s*.65],[-s,s*.65]];
 return points.map(([u,v],i)=>S(u,v,...points[(i+1)%points.length],2));
}
function clearanceGeometry(o){return o.kind==='spinner'?[circle(o.x,o.y,(o.size??DEFAULT_SIZE.spinner)+5)]:geometry(o);}
function bounds(g){
 const b={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity};
 for(const c of g){
  const [l,r,t,h]=c.type==='circle'?[c.x,c.x,c.y,c.y]:[Math.min(c.ax,c.bx),Math.max(c.ax,c.bx),Math.min(c.ay,c.by),Math.max(c.ay,c.by)];
  b.l=Math.min(b.l,l-c.r);b.r=Math.max(b.r,r+c.r);b.t=Math.min(b.t,t-c.r);b.b=Math.max(b.b,h+c.r);
 }
 return b;
}
function nearest(c,x,y){
 if(c.type==='circle')return [c.x,c.y];
 const dx=c.bx-c.ax,dy=c.by-c.ay;
 const t=clamp(((x-c.ax)*dx+(y-c.ay)*dy)/(dx*dx+dy*dy||1),0,1);
 return [c.ax+t*dx,c.ay+t*dy];
}
function pointGap(c,x,y){const [a,b]=nearest(c,x,y);return Math.hypot(a-x,b-y)-c.r;}
function cross(x,y,a,b,c,d){return (c-a)*(y-b)-(d-b)*(x-a);}
function primitiveGap(a,b){
 if(a.type==='circle')return pointGap(b,a.x,a.y)-a.r;
 if(b.type==='circle')return pointGap(a,b.x,b.y)-b.r;
 const aa=cross(a.ax,a.ay,b.ax,b.ay,b.bx,b.by),ab=cross(a.bx,a.by,b.ax,b.ay,b.bx,b.by);
 const ba=cross(b.ax,b.ay,a.ax,a.ay,a.bx,a.by),bb=cross(b.bx,b.by,a.ax,a.ay,a.bx,a.by);
 if(aa*ab<0&&ba*bb<0)return -a.r-b.r;
 return Math.min(pointGap(b,a.ax,a.ay)-a.r,pointGap(b,a.bx,a.by)-a.r,pointGap(a,b.ax,b.ay)-b.r,pointGap(a,b.bx,b.by)-b.r);
}
function inside(g,x,y){
 let inside=false;
 for(const p of g){
  if((p.ay>y)!==(p.by>y)&&x<(p.bx-p.ax)*(y-p.ay)/(p.by-p.ay)+p.ax)inside=!inside;
 }
 return inside;
}
function boxDistance(a,b){return Math.hypot(Math.max(0,a.l-b.r,b.l-a.r),Math.max(0,a.t-b.b,b.t-a.b));}
function nearestGap(a,b){return Math.min(...a.g.flatMap(i=>b.g.map(j=>primitiveGap(i,j))));}
function filled(o){return o.kind==='box'||o.kind==='triangle';}
function wallTrap(o,g,b){
 // A face sloping downhill into a pinch below one marble's diameter
 // advertises an impassable route even though its outline fits on the board.
 if(!filled(o))return false;
 for(const p of g){

  if(p.bx<=p.ax)continue; // only surfaces a descending marble can land on
  const [loX,loY,hiX,hiY]=p.ay>p.by?[p.ax,p.ay,p.bx,p.by]:[p.bx,p.by,p.ax,p.ay];
  if(loY-hiY<8)continue;
  if((b.l<2*R&&loX<hiX-8&&loX-p.r<2*R+1)||(W-b.r<2*R&&loX>hiX+8&&W-loX-p.r<2*R+1))return true;
 }
 return false;
}
function pocket(entries){
 // In addition to local clearances, trace descending marble-center passages.
 // A two-row block of reachable-but-no-exit cells represents an open gravity trap.
 const unit=12,nx=Math.floor((W-2*R)/unit)+1,ny=Math.floor(H/unit)+1;
 const blocked=new Uint8Array(nx*ny),isSolid=(x,y)=>{
  for(const e of entries){
   if(x<e.b.l-R||x>e.b.r+R||y<e.b.t-R||y>e.b.b+R)continue;
   if(e.g.some(p=>pointGap(p,x,y)<R-1e-5)||filled(e.o)&&inside(e.g,x,y))return true;
  }return false;
 };
 for(let row=0;row<ny;row++)for(let col=0;col<nx;col++)blocked[row*nx+col]=+isSolid(R+col*unit,row*unit);
 const reach=forward=>{
  const out=new Uint8Array(nx*ny);
  for(let i=0;i<ny;i++){
   const row=forward?i:ny-1-i,prior=forward?row-1:row+1;
   for(let col=0;col<nx;col++){
    const k=row*nx+col;if(blocked[k])continue;
    if(!i||out[prior*nx+col]||(col>0&&out[prior*nx+col-1])||(col<nx-1&&out[prior*nx+col+1]))out[k]=1;
   }
   // Give a glancing marble space to roll sideways along a deflector.
   for(let col=1;col<nx;col++){const k=row*nx+col;if(!blocked[k]&&out[k-1])out[k]=1;}
   for(let col=nx-2;col>=0;col--){const k=row*nx+col;if(!blocked[k]&&out[k+1])out[k]=1;}
  }return out;
 };
 const from=reach(true),to=reach(false);
 for(let row=1;row<ny-1;row++)for(let col=0;col<nx;col++){
  const k=row*nx+col;
  if(!from[k]||to[k]||!from[k+nx]||to[k+nx])continue;
  const x=R+col*unit,y=row*unit;
  return entries.filter(e=>e.b.r>x-80&&e.b.l<x+80&&e.b.t<y+90&&e.b.b>y-45).map(e=>e.i);
 }
 if(!to.subarray(0,nx).some(Boolean))return entries.map(e=>e.i);
 return null;
}
export function validateModule(obstacles){
 if(!Array.isArray(obstacles))return [{indices:[],message:'Build a valid module.'}];
 if(obstacles.length>30)return [{indices:[],message:'Use no more than 30 obstacles per module.'}];
 const errors=[],entries=[];
 const push=(indices,message)=>errors.push({indices,message});
 for(const [i,o] of obstacles.entries()){
  if(!o||!KINDS.includes(o.kind)||![o.x,o.y,o.size??DEFAULT_SIZE[o.kind],o.rotation??0].every(Number.isFinite)||o.kind==='bonus'&&o.value!==undefined&&![100,2].includes(o.value)){
   push([i],'This piece is invalid.');continue;
  }
  const size=o.size??DEFAULT_SIZE[o.kind],[min,max]=LIMITS[o.kind];
  if(size<min||size>max){push([i],'This piece is outside its size range.');continue;}
  const g=clearanceGeometry(o),b=bounds(g),left=b.l,right=W-b.r;
  if(left<-EPS||right<-EPS||b.t<15-EPS||b.b>H-15+EPS)push([i],'Keep pieces inside the module and clear of its entry and exit.');
  else{
   for(const gap of [left,right])if(gap>EPS&&gap<=R+EPS){push([i],'Flush against the wall or leave more than half a marble of clearance.');break;}
   if(wallTrap(o,g,b))push([i],'This slope rolls marbles into the wall. Turn it inward or move it away.');
  }
  entries.push({i,o,g,b});
 }
 for(let a=0;a<entries.length;a++)for(let b=a+1;b<entries.length;b++){
  const m=entries[a],n=entries[b];
  if(boxDistance(m.b,n.b)>=CLEARANCE-EPS)continue;
  if(nearestGap(m,n)<CLEARANCE-EPS||
     filled(m.o)&&inside(m.g,n.o.x,n.o.y)||filled(n.o)&&inside(n.g,m.o.x,m.o.y))
   push([m.i,n.i],'Leave at least 1.2 marble widths between pieces.');
 }
 if(!errors.length&&entries.length){
  const trap=pocket(entries);if(trap)push(trap,'This route can trap a marble. Open a downward exit.');
 }
 return errors;
}

export const COUNTDOWN_MS=3000;
const DIV=112,GATE=222,LANES=5;
export function makeTower(modules,seed=1){
 if(!Array.isArray(modules)||modules.length>64)throw new RangeError('Tower has too many modules.');
 const random=seedRandom(seed),levels=[],dividers=[];
 function divider(top,index){
  const mode=index===0||random()<.5?'add':'multiply';
  const values=mode==='add'?[100,200,300,400,500]:[0,5,2,2+(random()<.55?1:0),3];
  for(let n=values.length-1;n>0;n--){const j=Math.floor(random()*(n+1));[values[n],values[j]]=[values[j],values[n]];}
  dividers.push({top,bottom:top+DIV,mode,lanes:values.map((value,i)=>({left:i*W/LANES,right:(i+1)*W/LANES,value}))});
  return top+DIV;
 }
 let y=divider(GATE,0);
 for(const [i,obstacles] of modules.entries()){
  levels.push({top:y,obstacles:obstacles.map(o=>({kind:o.kind,x:o.x,y:o.y,size:o.size??DEFAULT_SIZE[o.kind],rotation:o.rotation??0,...(o.kind==='bonus'?{value:o.value??100}:{})}))});
  y=divider(y+H,i+1);
 }
 return {width:W,height:y+166,mixer:{top:0,bottom:GATE},startWallY:GATE,modules:levels,dividers,finishY:y,catchY:y+137,incineratorX:W-88};
}
const DT=1/120, STEP=12, STEP_MS=100;
const MAX_POINTS=1e14;
const scored=(b,value,mode='add')=>{b.raw=Math.min(MAX_POINTS,mode==='multiply'?b.raw*value:b.raw+value);};
function hit(b,c,bounce=.25,moving=null){
 const [x,y]=nearest(c,b.x,b.y);
 const dx=b.x-x,dy=b.y-y,distance=Math.hypot(dx,dy),r=R+c.r;
 if(distance>=r)return false;
 const nx=distance>EPS?dx/distance:0,ny=distance>EPS?dy/distance:-1;
 b.x+=nx*(r-distance+.04);b.y+=ny*(r-distance+.04);
 const ux=moving?-(y-moving.y)*2.25:0,uy=moving?(x-moving.x)*2.25:0;
 const v=(b.vx-ux)*nx+(b.vy-uy)*ny;
 if(v<0){
  b.vx-=nx*v*(1+bounce);b.vy-=ny*v*(1+bounce);
 }
 return true;
}
function pair(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
 if(d>=2*R)return;
 const nx=d>EPS?dx/d:1,ny=d>EPS?dy/d:0,over=(2*R-d+.02)/2;
 a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;
 const sp=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
 if(sp>=0)return;
 const impulse=-sp*.76;
 a.vx-=nx*impulse;a.vy-=ny*impulse;b.vx+=nx*impulse;b.vy+=ny*impulse;
}
function collideMarbles(balls){
 const map=new Map(),side=2*R;
 for(const b of balls){
  if(b.time!==null)continue;
  const x=Math.floor(b.x/side),y=Math.floor(b.y/side);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const nearby=map.get((y+i)*1024+x+j);
   if(nearby)for(const a of nearby)pair(a,b);
  }
  const k=y*1024+x;
  if(!map.has(k))map.set(k,[]);
  map.get(k).push(b);
 }
}
function towerColliders(tower){
 const bands=new Map(),band=90;
 const insert=(entry,lo,hi)=>{
  for(let row=Math.floor(lo/band);row<=Math.floor(hi/band);row++){
   if(!bands.has(row))bands.set(row,[]);
   bands.get(row).push(entry);
  }
 };
 let serial=0;
 for(const m of tower.modules)for(const obstacle of m.obstacles){
  const o={...obstacle,y:obstacle.y+m.top},g=geometry(o),box=bounds(clearanceGeometry(o)),i=serial++;
  insert({o,g,i,box},box.t-R-12,box.b+R+12);
 }
 tower.dividers.forEach((d,i)=>{
  const g=d.lanes.slice(1).map(({left})=>segment(left,d.top+9,left,d.bottom-10,2));
  insert({g,divider:d,i},d.top-R,d.bottom+R);
 });
 return y=>bands.get(Math.floor(y/band))??[];
}
function finishedStep(b,tower){
 const desiredX=tower.incineratorX;
 const dx=desiredX-b.x;
 b.x+=clamp(dx,-610*DT,610*DT);
 const target=tower.finishY+44+((b.x-R)/(W-2*R))*69;
 b.y=Math.min(tower.catchY+12,Math.max(b.y,Math.min(target,b.y+460*DT)));
 if(Math.abs(desiredX-b.x)<4)b.y=Math.min(tower.catchY+12,b.y+650*DT);
 if(b.y>=tower.catchY+11)b.gone=true;
}
export function race(tower,playerIds,seed=1){
 const random=seedRandom(seed),frame=[];
 const cols=Math.min(24,Math.max(1,playerIds.length));
 const balls=playerIds.map((id,i)=>{
  const lane=i%cols;
  return {id,x:(lane+.5)*W/cols+(random()-.5)*10,y:48+Math.floor(i/cols)*24+random()*15,vx:(random()-.5)*760,vy:(random()-.5)*290,raw:0,time:null,hits:new Set(),bonuses:new Set(),divs:new Set(),maxY:0,stuck:0,drift:random()>.5?1:-1,gone:false};
 });
 const entries=towerColliders(tower),finished=[];
 const maxTicks=Math.round(Math.min(95,Math.max(34,13+tower.modules.length*3.45))/DT);
 const sample=()=>frame.push(balls.map(b=>[Math.round(b.x),Math.round(b.y),b.raw,b.gone?2:b.time===null?0:1]));
 sample();
 for(let tick=1;tick<=maxTicks;tick++){
  const ms=tick*DT*1000,closed=ms<COUNTDOWN_MS,finishedThisTick=[];
  for(const b of balls){
   if(b.time!==null){if(!b.gone)finishedStep(b,tower);continue;}
   const prevY=b.y;
   b.vy=Math.min(closed?440:710,b.vy+(closed?620:850)*DT);
   b.vx*=closed?.998:.999;
   if(closed&&tick%22===0){
    b.vx=clamp(b.vx+(random()-.5)*245,-480,480);
    b.vy=clamp(b.vy-100-random()*220,-365,390);
   }
   b.x+=b.vx*DT;b.y+=b.vy*DT;
   if(b.y<R){b.y=R;b.vy=Math.abs(b.vy)*.8+30;}
   if(closed&&b.y>tower.startWallY-R){b.y=tower.startWallY-R;b.vy=-Math.max(155,Math.abs(b.vy)*.88);}
   if(!closed){
    for(const item of entries(b.y)){
     if(item.divider){
      const d=item.divider;
      for(const c of item.g)hit(b,c,.32);
      if(b.y>=d.bottom-12&&!b.divs.has(item.i)){
       const lane=d.lanes.find(l=>b.x<l.right)??d.lanes.at(-1);
       scored(b,lane.value,d.mode);b.divs.add(item.i);
      }
      continue;
     }
     const {o,i}=item;
     if(b.x<item.box.l-R||b.x>item.box.r+R||b.y<item.box.t-R||b.y>item.box.b+R)continue;
     const g=o.kind==='spinner'?geometry(o,ms):item.g;
     const boost=o.kind==='bumper'?.87:o.kind==='spinner'?.64:o.kind==='pins'?.42:.19;
     let hitAny=false;
     for(const c of g)if(hit(b,c,boost,o.kind==='spinner'?o:null))hitAny=true;
     if(hitAny&&o.kind!=='bonus'&&!b.hits.has(i)){
      scored(b,POINTS[o.kind]);b.hits.add(i);
      if(o.kind==='bumper')b.vx+=88*Math.sign(b.x-o.x||b.drift);
     }
     if(o.kind==='bonus'&&!b.bonuses.has(i)){
      // Bonus counts only where the marble clears the two physical chute rails.
      const a=-(o.rotation??0),dx=b.x-o.x,dy=b.y-o.y,lx=dx*Math.cos(a)-dy*Math.sin(a),ly=dx*Math.sin(a)+dy*Math.cos(a);
      const inner=(o.size*.79-ly*o.size*.00525)-4-R;
      if(Math.abs(ly)<28&&Math.abs(lx)<inner){
       const v=o.value??100;scored(b,v,v===2?'multiply':'add');b.bonuses.add(i);
      }
     }
    }
    if(b.y>tower.finishY){
     b.time=ms-DT*1000*clamp((b.y-tower.finishY)/Math.max(EPS,b.y-prevY),0,1)-COUNTDOWN_MS;
     b.y=tower.finishY;finishedThisTick.push(b);
    }else{
     if(b.y>b.maxY+5){b.maxY=b.y;b.stuck=0;}else b.stuck+=DT;
     // Exact balances and multiplayer wedging shouldn't leave the heat indefinitely.
     if(b.stuck>1.05&&tick%28===0){
      const away=b.x<40?1:b.x>W-40?-1:Math.abs(b.vx)>14?Math.sign(b.vx):b.drift;
      b.vx=clamp(b.vx+away*155,-530,530);b.vy=Math.min(b.vy,-55);
     }
    }
   }
   b.vx=clamp(b.vx,-660,660);
   if(b.x<R){b.x=R;b.vx=Math.abs(b.vx)*.79;}
   if(b.x>W-R){b.x=W-R;b.vx=-Math.abs(b.vx)*.79;}
  }
  collideMarbles(balls);
  for(const b of balls){
   if(b.time!==null)continue;
   b.x=clamp(b.x,R,W-R);
   if(closed)b.y=clamp(b.y,R,tower.startWallY-R);
  }
  finishedThisTick.sort((a,b)=>a.time-b.time);
  finished.push(...finishedThisTick);
  if(tick%STEP===0){
   sample();
   if(balls.every(b=>b.gone))break;
  }
 }
 const scores=balls.map(b=>{
  const rank=finished.indexOf(b)+1,multiplier=[1,3,2,1.5][rank]??1;
  return {id:b.id,raw:b.raw,rank:rank||null,multiplier,total:b.raw*multiplier,timeMs:b.time===null?null:Math.round(b.time)};
 });
 return {stepMs:STEP_MS,frames:frame,durationMs:(frame.length-1)*STEP_MS,countdownMs:COUNTDOWN_MS,finishOrder:finished.map(b=>b.id),scores};
}
