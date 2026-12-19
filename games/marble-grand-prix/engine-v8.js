
export const W=960,H=540;
// Party Plinko classic at the same board-relative scale: r=17, g=700,
// wall restitution capped at 1, and 74-unit pin pitch on a 640-wide board.
const PLINKO_SCALE=W/640;
export const R=17*PLINKO_SCALE;
const GRAVITY=700*PLINKO_SCALE,PIN_SPACING=74*PLINKO_SCALE,PIN_RADIUS=8*PLINKO_SCALE;
const PIN_BOUNCE=.52*1.4,PIN_X=.91,PIN_Y=.9;
export const CLEARANCE=2*R*1.1;
// Give each divider a full marble's worth of turning room beyond its rounded rail tips.
export const DIVIDER_CLEARANCE=CLEARANCE+2.25;
export const KINDS=Object.freeze(['bumper','box','square','rectangle','triangle','rightTriangle','rightTriangleLeft','rightTriangleLong','rightTriangleLongLeft','pins','offsetPins','spinner','bonus']);
export const POINTS=Object.freeze({bumper:50,box:15,square:15,rectangle:15,triangle:25,rightTriangle:25,rightTriangleLeft:25,rightTriangleLong:30,rightTriangleLongLeft:30,pins:20,offsetPins:20,spinner:75,bonus:'+100 or ×2'});
export const DEFAULT_SIZE=Object.freeze({bumper:40.5,box:38,square:31,rectangle:38,triangle:42,rightTriangle:42,rightTriangleLeft:42,rightTriangleLong:56,rightTriangleLongLeft:56,pins:32,offsetPins:32,spinner:42,bonus:67});
export const SIZE_LIMITS=Object.freeze({bumper:[22,60],box:[20,68],square:[20,58],rectangle:[20,68],triangle:[25,68],rightTriangle:[25,68],rightTriangleLeft:[25,68],rightTriangleLong:[30,84],rightTriangleLongLeft:[30,84],pins:[32,32],offsetPins:[32,32],spinner:[26,60],bonus:[60,85]});
const TAU=Math.PI*2,clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const circle=(x,y,r)=>({type:'circle',x,y,r});
const segment=(ax,ay,bx,by,r=0)=>({type:'segment',ax,ay,bx,by,r});
const EPS=1e-5;
export function seedRandom(seed=1){
 let a=2166136261;for(const c of String(seed))a=Math.imul(a^c.charCodeAt(0),16777619);
 return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,a|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
}
export const isPinRow=kind=>kind==='pins'||kind==='offsetPins';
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
 if(isPinRow(o.kind)){
  const count=o.kind==='offsetPins'?7:8;
  return Array.from({length:count},(_,i)=>circle(W/2+(i-(count-1)/2)*PIN_SPACING,y,PIN_RADIUS));
 }
 if(o.kind==='spinner')return [C(0,0,8),S(-s,0,s,0,5),S(0,-s,0,s,5)];
 if(o.kind==='bonus')return [S(-s,-40,-s*.58,40,4),S(s,-40,s*.58,40,4)];
 const isBox=['box','square','rectangle'].includes(o.kind),hh=o.kind==='square'?s:s*.54;
 const hhRight=o.kind.includes('Long')?s*.35:s, left=o.kind.endsWith('Left');
 const points=isBox?[[-s,-hh],[s,-hh],[s,hh],[-s,hh]]:
  o.kind==='triangle'?[[0,-s],[s,s*.65],[-s,s*.65]]:
  left?[[-s,hhRight],[s,-hhRight],[s,hhRight]]:[[-s,-hhRight],[s,hhRight],[-s,hhRight]];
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
function filled(o){return ['box','square','rectangle','triangle','rightTriangle','rightTriangleLeft','rightTriangleLong','rightTriangleLongLeft'].includes(o.kind);}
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
  if(isPinRow(o.kind)&&(Math.abs(o.x-W/2)>EPS||Math.abs(o.rotation??0)>EPS)){
   push([i],'Pin rows span the whole track and only move up or down.');continue;
  }
  const size=o.size??DEFAULT_SIZE[o.kind],[min,max]=SIZE_LIMITS[o.kind];
  if(size<min||size>max){push([i],'This piece is outside its size range.');continue;}
  const g=clearanceGeometry(o),b=bounds(g),left=b.l,right=W-b.r;
  if(left<-EPS||right<-EPS||b.t<-EPS||b.b>H+EPS)push([i],'Keep pieces inside the module.');
  else if(b.t<DIVIDER_CLEARANCE-EPS||b.b>H-DIVIDER_CLEARANCE+EPS)push([i],'Keep the divider entry and exit bands clear for marbles.');
  else{
   for(const gap of [left,right])if(gap>EPS&&gap<CLEARANCE-EPS){push([i],'Place flush against the wall or leave at least 1.1 marble widths.');break;}
   if(wallTrap(o,g,b))push([i],'This slope rolls marbles into the wall. Turn it inward or move it away.');
  }
  entries.push({i,o,g,b});
 }
 for(let a=0;a<entries.length;a++)for(let b=a+1;b<entries.length;b++){
  const m=entries[a],n=entries[b];
  if(boxDistance(m.b,n.b)>=CLEARANCE-EPS)continue;
  if(nearestGap(m,n)<CLEARANCE-EPS||
     filled(m.o)&&inside(m.g,n.o.x,n.o.y)||filled(n.o)&&inside(n.g,m.o.x,m.o.y))
   push([m.i,n.i],'Leave at least 1.1 marble widths between pieces.');
 }
 if(!errors.length&&entries.length){
  const trap=pocket(entries);if(trap)push(trap,'This route can trap a marble. Open a downward exit.');
 }
 return errors;
}

export const COUNTDOWN_MS=3000;
export const HEAT_REVEAL_MS=6200;
// Store a running match total, not separate multiplied heat totals.
export function settleHeat(scores,previous=new Map()){
 return scores.map(s=>{
  const banked=(previous.get(s.id)??0)+s.raw;
  const multiplier=[1,3,2,1.5][s.rank]??1;
  return {...s,banked,multiplier,total:banked*multiplier};
 });
}
const DIV=112,GATE=222,RAIL_RADIUS=2.25,LANES=Math.floor(W/(2*R+2*RAIL_RADIUS+4));
export function makeTower(modules,seed=1){
 if(!Array.isArray(modules)||modules.length>64)throw new RangeError('Tower has too many modules.');
 const random=seedRandom(seed),levels=[],dividers=[];
 function divider(top,index){
  const mode=index===0?'add':index===modules.length?'multiply':random()<.5?'add':'multiply';
  const values=Array.from({length:LANES},(_,i)=>mode==='add'?100*(1+i%5):i===0?0:i===1?5:random()<.5?2:3);
  for(let n=values.length-1;n>0;n--){const j=Math.floor(random()*(n+1));[values[n],values[j]]=[values[j],values[n]];}
  dividers.push({top,bottom:top+DIV,mode,lanes:values.map((value,i)=>({left:i*W/LANES,right:(i+1)*W/LANES,value}))});
  return top+DIV;
 }
 let y=divider(GATE,0);
 for(const [i,obstacles] of modules.entries()){
  levels.push({top:y,obstacles:obstacles.map(o=>({kind:o.kind,x:o.x,y:o.y,size:o.size??DEFAULT_SIZE[o.kind],rotation:o.rotation??0,...(o.kind==='bonus'?{value:o.value??100}:{})}))});
  y=divider(y+H,i+1);
 }
 const catchLead=2*R+12,catchY=y+catchLead+224,incineratorX=W/2,throatWidth=138;
 const catchWalls=[{ax:0,ay:y+catchLead,bx:incineratorX-throatWidth/2,by:catchY},{ax:W,ay:y+catchLead,bx:incineratorX+throatWidth/2,by:catchY}];
 return {width:W,height:catchY+102,mixer:{top:0,bottom:GATE},startWallY:GATE,modules:levels,dividers,finishY:y,catchLead,catchY,catchWalls,throatWidth,incineratorX};
}
const DT=1/120, STEP=2, STEP_MS=1000/60;
const FALL_LIMIT=650*PLINKO_SCALE;
const REBOUND_GAIN=1.5*.8;
const BUMPER_KICK_GAIN=1.25;
const TRACK_WALL_RESTITUTION=.8;
const DIVIDER_WALL_RESTITUTION=.924*.8;
const MAX_POINTS=1e14;
const scored=(b,value,mode='add')=>{b.raw=Math.min(MAX_POINTS,mode==='multiply'?b.raw*value:b.raw+value);};
function hit(b,c,bounce=.25,moving=null,kind=null){
 const [x,y]=nearest(c,b.x,b.y);
 const dx=b.x-x,dy=b.y-y,distance=Math.hypot(dx,dy),r=R+c.r;
 if(distance>=r)return false;
 let nx=distance>EPS?dx/distance:0;
 const ny=distance>EPS?dy/distance:-1;
 if((kind==='pins'||kind==='divider')&&Math.abs(nx)<.02&&ny<-.5)nx=(Math.abs(b.vx)>1?Math.sign(b.vx):b.drift)*.026;
 const push=r-distance+(kind==='pins'?.05:.12)*PLINKO_SCALE;
 b.x+=nx*push;b.y+=ny*push;
 const ux=moving?-(y-moving.y)*2.25:0,uy=moving?(x-moving.x)*2.25:0;
 const v=(b.vx-ux)*nx+(b.vy-uy)*ny;
 if(v>=0)return false;
 if(kind==='bumper'){
  // Kick away from the surface without leaving a drag effect on the marble.
  const rebound=BUMPER_KICK_GAIN*REBOUND_GAIN*clamp(-v*1.16,180*PLINKO_SCALE,360*PLINKO_SCALE);
  b.vx+=(rebound-v)*nx;b.vy+=(rebound-v)*ny;
 }else{
  const kick=(1+bounce*REBOUND_GAIN)*v;
  b.vx-=nx*kick;b.vy-=ny*kick;
  if(kind==='pins'){
   b.vx*=PIN_X;b.vy*=PIN_Y;
   if(Math.abs(b.vx)<35*PLINKO_SCALE)b.vx=(nx>=0?44:-44)*PLINKO_SCALE;
  }
 }
 return true;
}
function pushOutFilled(b,g,bounce){
 // A ball/ball correction can push a center into a solid polygon. Resolve
 // against the closest outward face, never deeper into the block.
 if(!inside(g,b.x,b.y))return false;
 let wall,best=-Infinity,normal;
 for(const s of g){
  const dx=s.bx-s.ax,dy=s.by-s.ay,l=Math.hypot(dx,dy),nx=dy/l,ny=-dx/l;
  const d=(b.x-s.ax)*nx+(b.y-s.ay)*ny;
  if(d>best){wall=s;best=d;normal=[nx,ny];}
 }
 const [nx,ny]=normal;
 const shift=R+wall.r-best+.08;
 b.x+=nx*shift;b.y+=ny*shift;
 const impact=b.vx*nx+b.vy*ny;
 if(impact<0){b.vx-=(1+bounce*REBOUND_GAIN)*impact*nx;b.vy-=(1+bounce*REBOUND_GAIN)*impact*ny;}
 return impact<0;
}
function collideDivider(b,item,previousX){
 const d=item.divider;
 for(const c of item.g){
  if(b.y>d.top&&b.y<d.bottom&&(previousX-c.ax)*(b.x-c.ax)<=0){
   const side=Math.sign(previousX-c.ax)||Math.sign(b.x-c.ax)||b.drift;
   b.x=c.ax+side*(R+c.r+.08);
   if(b.vx*side<0)b.vx=-b.vx*DIVIDER_WALL_RESTITUTION;
  }else if(hit(b,c,.45,null,'divider')&&b.y<=d.top){
   // A head-on hit must clear the rounded tip, not bounce in place.
   const side=Math.sign(b.x-c.ax)||b.drift;
   b.vx=side*Math.max(96,Math.abs(b.vx));b.vy=Math.max(-120,b.vy);
  }
 }
}
// Each marble carries its own most recently cleared divider boundary. Apply it
// both to swept movement and to separation from other marbles; the channel
// itself stays open for marbles still approaching from above.
export function preventDividerBackflow(b){
 if(b.y>=b.dividerFloor)return;
 b.y=b.dividerFloor;
 b.vy=Math.max(0,b.vy);
}
function commitDividerExit(b,tower){
 const next=tower.dividers[b.nextDivider];
 if(!next||b.y<next.bottom)return;
 scoreDivider(b,next,b.nextDivider);
 b.dividerFloor=next.bottom;
 b.nextDivider++;
}
function scoreDivider(b,d,i){
 if(b.y<d.bottom-12||b.divs.has(i))return;
 const lane=d.lanes.find(l=>b.x<l.right)??d.lanes.at(-1);
 b.divs.add(i);
 // Each divider pays once per marble, against its current heat score.
 scored(b,lane.value,d.mode);
}
function pair(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
 if(d>=2*R)return;
 const nx=d>EPS?dx/d:1,ny=d>EPS?dy/d:0,over=(2*R-d+.02)/2;
 a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;
 const sp=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
 if(sp>=0)return;
 const impulse=-sp*(1+.52*REBOUND_GAIN)*.5;
 a.vx-=nx*impulse;a.vy-=ny*impulse;b.vx+=nx*impulse;b.vy+=ny*impulse;
}
function collideMarbles(balls){
 const map=new Map(),side=2*R;
 for(const b of balls){
  if(b.gone)continue;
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
export const MIXER_TICK_MS=1000/120;
function mixerStir(b,random){
 b.vx=clamp(b.vx+(random()-.5)*245,-480,480);
 b.vy=clamp(b.vy-100-random()*220,-365,390);
}
function mixerWalls(b,tower){
 if(b.y<R){b.y=R;b.vy=Math.abs(b.vy)*.8+30;}
 if(b.y>tower.startWallY-R){b.y=tower.startWallY-R;b.vy=-Math.max(155,Math.abs(b.vy)*.88);}
 if(b.x<R){b.x=R;b.vx=Math.abs(b.vx)*.79;}
 if(b.x>W-R){b.x=W-R;b.vx=-Math.abs(b.vx)*.79;}
}
export function stepMixer(balls,tower,random,tick){
 for(const b of balls){
  b.vy=Math.min(555,b.vy+620*DT);
  if(tick%22===0)mixerStir(b,random);
  b.x+=b.vx*DT;b.y+=b.vy*DT;b.spin+=b.vx*DT/R;
  mixerWalls(b,tower);
 }
 collideMarbles(balls);
 for(const b of balls)mixerWalls(b,tower);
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
  const g=d.lanes.slice(1).map(({left})=>segment(left,d.top,left,d.bottom,RAIL_RADIUS));
  insert({g,divider:d,i},d.top-R,d.bottom+R);
 });
 return y=>bands.get(Math.floor(y/band))??[];
}
function finishedStep(b,tower){
 b.vy=Math.min(FALL_LIMIT,b.vy+GRAVITY*DT);
 b.x+=b.vx*DT;b.y+=b.vy*DT;
 const w=tower.throatWidth*.5,mid=tower.incineratorX;
 for(const [i,s] of tower.catchWalls.entries()){
  const dx=s.bx-s.ax,dy=s.by-s.ay,len=Math.hypot(dx,dy);
  const nx=(i?-1:1)*dy/len,ny=(i?1:-1)*dx/len;
  const t=((b.x-s.ax)*dx+(b.y-s.ay)*dy)/(len*len);
  if(b.y<s.ay||t<-.06||t>1.06)continue;
  const distance=(b.x-s.ax)*nx+(b.y-s.ay)*ny;
  if(distance>=R)continue;
  b.x+=(R-distance+.08)*nx;b.y+=(R-distance+.08)*ny;
  const approach=b.vx*nx+b.vy*ny;
  if(approach<0){b.vx-=(1+.08*REBOUND_GAIN)*approach*nx;b.vy-=(1+.08*REBOUND_GAIN)*approach*ny;}
 }
 if(b.y>tower.catchY){
  const l=mid-w+R,r=mid+w-R;
  if(b.x<l){b.x=l;b.vx=Math.abs(b.vx)*.55;}
  if(b.x>r){b.x=r;b.vx=-Math.abs(b.vx)*.55;}
 }else{
  if(b.x<R){b.x=R;b.vx=Math.abs(b.vx)*.85;}
  if(b.x>W-R){b.x=W-R;b.vx=-Math.abs(b.vx)*.85;}
 }
 b.spin+=b.vx*DT/R;
 if(b.y>=tower.catchY+76)b.gone=true;
}
export function race(tower,playerIds,seed=1,{record=true}={}){
 const random=seedRandom(seed),frame=[],impacts=[];
 const cols=Math.min(17,Math.max(1,playerIds.length));
 const balls=playerIds.map((id,i)=>{
  const lane=i%cols;
  return {id,x:(lane+.5)*W/cols+(random()-.5)*10,y:48+Math.floor(i/cols)*57+random()*8,vx:(random()-.5)*760,vy:(random()-.5)*290,raw:0,time:null,hits:new Set(),bonuses:new Set(),divs:new Set(),nextDivider:0,dividerFloor:-Infinity,stuck:0,previousX:0,spin:0,drift:random()>.5?1:-1,gone:false};
 });
 const entries=towerColliders(tower),finished=[];
 // A 32-module tower needs more headroom with stronger rebounds; short races end immediately as before.
 const maxTicks=Math.round(Math.min(160,Math.max(34,15+tower.modules.length*4.55))/DT);
 let sampledAt=0;
 const sample=tick=>{sampledAt=tick;if(record)frame.push(balls.map(b=>[Math.round(b.x*10)/10,Math.round(b.y*10)/10,b.raw,b.gone?2:b.time===null?0:1,Math.round(b.spin*1000)/1000]));};
 sample(0);
 for(let tick=1;tick<=maxTicks;tick++){
  const ms=tick*DT*1000,closed=ms<COUNTDOWN_MS,releasing=ms>=COUNTDOWN_MS&&(tick-1)*DT*1000<COUNTDOWN_MS,finishedThisTick=[];
  for(const b of balls){
   if(b.time!==null){if(!b.gone)finishedStep(b,tower);continue;}
   const prevY=b.y;b.previousX=b.x;
   // Mixer energy ends at the gate. Releasing matches the modest downward
   // launch speed and lateral range of a regular Party Plinko drop.
   if(releasing){b.vx=clamp(b.vx,-35*PLINKO_SCALE,35*PLINKO_SCALE);b.vy=15*PLINKO_SCALE;}
   b.vy=Math.min(closed?555:FALL_LIMIT,b.vy+(closed?620:GRAVITY)*DT);
   if(closed&&tick%22===0)mixerStir(b,random);
   b.x+=b.vx*DT;b.y+=b.vy*DT;
   if(b.y<R){b.y=R;b.vy=Math.abs(b.vy)*.8+30;}
   if(closed&&b.y>tower.startWallY-R){b.y=tower.startWallY-R;b.vy=-Math.max(155,Math.abs(b.vy)*.88);}
   if(!closed){
    preventDividerBackflow(b);
    for(const item of entries(b.y)){
     if(item.divider){
      collideDivider(b,item,b.previousX);
      continue;
     }
     const {o,i}=item;
     if(b.x<item.box.l-R||b.x>item.box.r+R||b.y<item.box.t-R||b.y>item.box.b+R)continue;
     const g=o.kind==='spinner'?geometry(o,ms):item.g;
     // Only the first strike powers a bumper, so it cannot juggle one ball.
     const powered=o.kind==='bumper'&&!b.hits.has(i);
     const pins=isPinRow(o.kind);
     const boost=pins?PIN_BOUNCE:o.kind==='spinner'?.72:o.kind==='bumper'?.48:.66;
     let hitAny=filled(o)&&pushOutFilled(b,g,boost);
     for(const c of g)if(hit(b,c,boost,o.kind==='spinner'?o:null,powered?'bumper':pins?'pins':null))hitAny=true;
     if(record&&hitAny&&powered&&impacts.length<10000)impacts.push({at:Math.round(ms),x:o.x,y:o.y,kind:'bumper'});
     if(hitAny&&o.kind!=='bonus'&&!b.hits.has(i)){
      scored(b,POINTS[o.kind]);b.hits.add(i);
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
    preventDividerBackflow(b);
    commitDividerExit(b,tower);
    if(b.y>tower.finishY){
     b.time=ms-DT*1000*clamp((b.y-tower.finishY)/Math.max(EPS,b.y-prevY),0,1)-COUNTDOWN_MS;
     b.y=tower.finishY;finishedThisTick.push(b);
    }else{
     // A deterministic tiny release is reserved for actual stationary contacts,
     // not normal rolls or rebounds that briefly move upward.
     b.stuck=Math.abs(b.vx)<8&&Math.abs(b.vy)<14?b.stuck+DT:0;
     if(b.stuck>1.25){b.vx=38*PLINKO_SCALE*(b.x<R*2?1:b.x>W-R*2?-1:b.drift);b.stuck=0;}
    }
   }
   b.vx=clamp(b.vx,-1800,1800); b.spin+=b.vx*DT/R;
   if(b.x<R){b.x=R;b.vx=Math.abs(b.vx)*(closed?.79:TRACK_WALL_RESTITUTION);}
   if(b.x>W-R){b.x=W-R;b.vx=-Math.abs(b.vx)*(closed?.79:TRACK_WALL_RESTITUTION);}
  }
  for(const b of balls)b.previousX=b.x;
  collideMarbles(balls);
  for(const b of balls){
   if(b.gone)continue;
   b.x=clamp(b.x,R,W-R);
   if(closed)b.y=clamp(b.y,R,tower.startWallY-R);
   else{
    preventDividerBackflow(b);
    if(b.time===null){
     for(const item of entries(b.y))if(item.divider){
      collideDivider(b,item,b.previousX);scoreDivider(b,item.divider,item.i);
     }
     preventDividerBackflow(b);
     commitDividerExit(b,tower);
    }
   }
  }
  finishedThisTick.sort((a,b)=>a.time-b.time);
  finished.push(...finishedThisTick);
  if(tick%STEP===0){
   sample(tick);
   if(balls.every(b=>b.gone))break;
  }
 }
 const scores=balls.map(b=>{
  const rank=finished.indexOf(b)+1;
  return {id:b.id,raw:b.raw,rank:rank||null,timeMs:b.time===null?null:Math.round(b.time)};
 });
 return {stepMs:STEP_MS,frames:frame,durationMs:sampledAt/STEP*STEP_MS,countdownMs:COUNTDOWN_MS,impacts,finishOrder:finished.map(b=>b.id),scores};
}
