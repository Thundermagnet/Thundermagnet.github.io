(function(root,factory){const p=factory();if(typeof module==='object')module.exports=p;else root.PartyMotion=p;})(globalThis,()=>{
'use strict';
const W=640,H=680,LEGACY_R=15,R=17, floor=620, bins=[100,250,500,1000,500,250,100], step=1/120;
const BOUNCE_PHYSICS=2,CURRENT_PHYSICS=3,LEGACY_PHYSICS=1,BUMPER_PREVIOUS_PHYSICS=4,BUMPER_PHYSICS=5,BOUNCE_BOOST=1.4;
const WALL=13,DIVIDER_TOP=floor-62,BIN_WIDTH=(W-WALL*2)/bins.length,BIN_THICKNESS=1.5,REPLAY_BUFFER=750;
const binLeft=i=>WALL+i*BIN_WIDTH;
const binFor=x=>Math.max(0,Math.min(bins.length-1,Math.floor((x-WALL)/BIN_WIDTH)));
function binSafeX(bin,x,radius){
 const inset=radius+BIN_THICKNESS+.06,left=binLeft(bin),right=binLeft(bin+1);
 return Math.max(left+inset,Math.min(right-inset,x));
}
const pins=[];
for(let row=0;row<8;row++){let n=row%2?8:7, stride=74;for(let i=0;i<n;i++)pins.push([W/2+(i-(n-1)/2)*stride,118+row*58,8]);}
const BUMPER_WALLS=[
 [13,64,78,144],[78,144,78,285],[78,285,13,334],
 [627,64,562,144],[562,144,562,285],[562,285,627,334]
];
const BUMPER_PINS=[];
for(let row=0;row<4;row++){
 const n=row%2?6:7;
 for(let i=0;i<n;i++)BUMPER_PINS.push([W/2+(i-(n-1)/2)*64,153+row*48,8]);
}
for(let i=0;i<8;i++)BUMPER_PINS.push([66+i*(508/7),508,8]);
const BUMPER_BODIES=[
 {id:'left',points:[[78,350],[172,406],[108,440],[75,410]]},
 {id:'right',points:[[562,350],[468,406],[532,440],[565,410]]},
 {id:'center',x:320,y:421,radius:27}
];
const OLD_WALLS=[[13,57,128,155],[128,155,128,292],[128,292,13,348],[627,57,512,155],[512,155,512,292],[512,292,627,348]];
const OLD_PINS=[];
for(let row=0;row<3;row++){
 const n=row%2?4:5;
 for(let i=0;i<n;i++)OLD_PINS.push([W/2+(i-(n-1)/2)*70,172+row*51,8]);
}
for(let i=0;i<7;i++)OLD_PINS.push([68+i*84,508,8]);
const OLD_BUMPERS=[
 {id:'left',points:[[13,353],[128,407],[13,457]]},
 {id:'right',points:[[627,353],[512,407],[627,457]]}
];
const OLD_BUMPER_GEOMETRY={pins:OLD_PINS,walls:OLD_WALLS,bumpers:OLD_BUMPERS};

const CLASSIC_GEOMETRY={pins,walls:[],bumpers:[]};
const BUMPER_GEOMETRY={pins:BUMPER_PINS,walls:BUMPER_WALLS,bumpers:BUMPER_BODIES};
const BUMPER_CEILING=13;
const STRONG_BUMPER_GEOMETRY={...BUMPER_GEOMETRY,ceiling:BUMPER_CEILING};
const boardGeometry=(board='classic',physics=BUMPER_PHYSICS)=>board==='bumper'?(physics>=BUMPER_PHYSICS?STRONG_BUMPER_GEOMETRY:physics>=BUMPER_PREVIOUS_PHYSICS?BUMPER_GEOMETRY:OLD_BUMPER_GEOMETRY):CLASSIC_GEOMETRY;
function hitBoardLine(p,x1,y1,x2,y2,inward,bumper){
 const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy);
 const along=((p.x-x1)*dx+(p.y-y1)*dy)/(len*len);
 if(along<-p.radius/len||along>1+p.radius/len)return false;
 const q=Math.max(0,Math.min(1,along)),px=x1+dx*q,py=y1+dy*q;
 let nx=inward*dy/len,ny=-inward*dx/len;
 const tx=p.x-px,ty=p.y-py;
 if(along<=0||along>=1){
   const d=Math.hypot(tx,ty);
   if(d>=p.radius||d<1e-6)return false;
   if(tx*nx+ty*ny>0){nx=tx/d;ny=ty/d;}
 }
 const distance=tx*nx+ty*ny;
 if(distance>=p.radius)return false;
 p.x+=(p.radius-distance+.12)*nx;p.y+=(p.radius-distance+.12)*ny;
 const impact=p.vx*nx+p.vy*ny;
 if(impact>=0)return false;
 const bounce=bumper?1.45:.85;
 p.vx-=(1+bounce)*impact*nx;p.vy-=(1+bounce)*impact*ny;
 if(bumper){
   p.vx=inward*Math.max(270,Math.min(540,Math.abs(p.vx)));
   p.vy=Math.max(60,Math.min(530,p.vy));
 }
 return true;
}
function popBumper(p,body){
 let nx,ny,distance;
 if(body.points){
   let best=Infinity,inside=true,exitDistance=-Infinity,exitX=0,exitY=0;
   const winding=body.id==='left'?1:-1;
   for(let i=0;i<body.points.length;i++){
     const [x,y]=body.points[i],[bx,by]=body.points[(i+1)%body.points.length];
     const dx=bx-x,dy=by-y,len=Math.hypot(dx,dy);
     const ox=winding*dy/len,oy=-winding*dx/len;
     const side=(p.x-x)*ox+(p.y-y)*oy;
     if(side>0)inside=false;
     if(side>exitDistance){exitDistance=side;exitX=ox;exitY=oy;}
     const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.y-y)*dy)/(len*len)));
     const ax=p.x-x-t*dx,ay=p.y-y-t*dy,squared=ax*ax+ay*ay;
     if(squared<best){best=squared;distance=Math.sqrt(best);nx=distance?ax/distance:ox;ny=distance?ay/distance:oy;}
   }
   if(inside){distance=exitDistance;nx=exitX;ny=exitY;}
 }else{
   const dx=p.x-body.x,dy=p.y-body.y,d=Math.hypot(dx,dy);
   nx=d?dx/d:1;ny=d?dy/d:0;distance=d-body.radius;
 }
 if(distance>=p.radius)return false;
 p.x+=(p.radius-distance+.12)*nx;p.y+=(p.radius-distance+.12)*ny;
 const approach=p.vx*nx+p.vy*ny;
 if(approach>=0)return false;
 // Separate the outgoing bumper kick from motion already tangent to its face.
 const tangentX=p.vx-approach*nx,tangentY=p.vy-approach*ny;
 const impulse=Math.min(730,Math.max(210,-2.16*approach));
 p.vx+=impulse*nx;p.vy+=impulse*ny;
 if(body.points){
   // The chamber-facing face pops toward play; outer faces still reflect away from the solid.
   const inward=body.id==='left'?1:-1;
   if(nx*inward>.15)p.vx=inward*Math.max(285,Math.abs(p.vx));
 }
 p.vy=Math.max(-135,p.vy);
 const speed=Math.hypot(p.vx,p.vy);
 if(speed>630){p.vx*=630/speed;p.vy*=630/speed;}
 if(p.physics>=BUMPER_PHYSICS){
   p.vx=tangentX+2*(p.vx-tangentX);
   p.vy=tangentY+2*(p.vy-tangentY); p.popDrag=22;
 }
 return true;
}
function tickBumperBoard(p){
 p.bumperHit=null;
 if(p.physics<BUMPER_PREVIOUS_PHYSICS){
   for(let i=0;i<OLD_WALLS.length;i++)hitBoardLine(p,...OLD_WALLS[i],i<3?1:-1,false);
   for(let i=0;i<OLD_BUMPERS.length;i++){
     const {id,points:[a,b,c]}=OLD_BUMPERS[i],side=i===0?1:-1;
     const [from,to]=p.y<=b[1]?[a,b]:[b,c];
     if(hitBoardLine(p,...from,...to,side,true))p.bumperHit=id;
   }
   return;
 }
 for(let i=0;i<BUMPER_WALLS.length;i++){
   const [x1,y1,x2,y2]=BUMPER_WALLS[i];
   hitBoardLine(p,x1,y1,x2,y2,i<3?1:-1,false);
 }
 for(const body of BUMPER_BODIES)if(popBumper(p,body))p.bumperHit=body.id;
}

const MIN_DROP_X=45,MAX_DROP_X=595;
const lanes=Array.from({length:13},(_,i)=>MIN_DROP_X+(MAX_DROP_X-MIN_DROP_X)*i/12);
const clampDrop=x=>Math.max(MIN_DROP_X,Math.min(MAX_DROP_X,x));
const closestLane=x=>Math.round((clampDrop(x)-MIN_DROP_X)/(MAX_DROP_X-MIN_DROP_X)*(lanes.length-1));
function launch(lane,seed,radius=R,physics=CURRENT_PHYSICS,dropX,board='classic'){let a=seed>>>0; a^=a<<13;a^=a>>>17;a^=a<<5;
 return{radius,physics,...(board==='bumper'?{board}:{}),x:dropX===undefined?lanes[lane]:clampDrop(dropX),y:45,vx:((a>>>0)/4294967296-.5)*70,vy:15,spin:0,t:0,bin:-1};}
function tick(p){
 if(p.bin>=0)return p;
 const R=p.radius,boost=p.physics>=BOUNCE_PHYSICS?BOUNCE_BOOST:1;
 const wallBounce=Math.min(1,.82*boost),pegBounce=1+.52*boost,binBounce=1+.55*boost;
 const strongerBumper=p.board==='bumper'&&p.physics>=BUMPER_PHYSICS; const previousX=p.x; p.t++;
 if(strongerBumper&&p.popDrag>0){p.popDrag--; if(p.vy<0)p.vy*=.85;p.vx*=.975;}
 p.vy+=700*step;p.x+=p.vx*step;p.y+=p.vy*step;
 if(strongerBumper&&p.y<R+BUMPER_CEILING){p.y=R+BUMPER_CEILING;p.vy=Math.abs(p.vy)*wallBounce;}
 if(p.x<R+13){p.x=R+13;p.vx=Math.abs(p.vx)*wallBounce;}
 if(p.x>W-R-13){p.x=W-R-13;p.vx=-Math.abs(p.vx)*wallBounce;}
 if(p.board==='bumper')tickBumperBoard(p);
 for(const [px,py,pr] of boardGeometry(p.board,p.physics).pins){
  if(Math.abs(p.y-py)>R+pr) continue;
  const dx=p.x-px,dy=p.y-py,d=Math.hypot(dx,dy),rr=pr+R;
  if(d>=rr)continue;
  let nx=d>1e-7?dx/d:1,ny=d>1e-7?dy/d:0;
  if(Math.abs(nx)<.02)nx=p.vx>=0?.026:-.026;
  p.x=px+nx*(rr+.05);p.y=py+ny*(rr+.05);
  const dot=p.vx*nx+p.vy*ny;if(dot<0){p.vx=(p.vx-pegBounce*dot*nx)*.91;p.vy=(p.vy-pegBounce*dot*ny)*.9;if(Math.abs(p.vx)<35)p.vx=nx>=0?44:-44;}
 }
 if(p.physics>=CURRENT_PHYSICS&&p.y>DIVIDER_TOP-R-BIN_THICKNESS){
   const rr=R+BIN_THICKNESS;
   for(let i=1;i<bins.length;i++){
     const x=binLeft(i),dx=p.x-x;
     if(p.y<=DIVIDER_TOP){
       const dy=p.y-DIVIDER_TOP,d=Math.hypot(dx,dy);
       if(d>=rr)continue;
       const nx=d>1e-7?dx/d:0,ny=d>1e-7?dy/d:-1;
       const dot=p.vx*nx+p.vy*ny;
       p.x=x+nx*(rr+.05);p.y=DIVIDER_TOP+ny*(rr+.05);
       if(dot<0){p.vx-=binBounce*dot*nx;p.vy-=binBounce*dot*ny;}
     }else if(Math.abs(dx)<rr||((previousX-x)*dx<0)){
       const side=Math.sign(previousX-x)||Math.sign(dx)||1;
       p.x=x+side*(rr+.05);
       if(p.vx*side<0)p.vx=-p.vx*.66*boost;
     }
   }
 }else if(p.physics<CURRENT_PHYSICS&&p.y>floor-62){
   const width=(W-26)/bins.length;
   for(let i=1;i<bins.length;i++){
     const x=13+i*width,dx=p.x-x;
     if(p.y<floor-62+R){
       const dy=p.y-(floor-62),d=Math.hypot(dx,dy);if(d>=R+2)continue;
       const nx=d?dx/d:1,ny=d?dy/d:0,dot=p.vx*nx+p.vy*ny;
       p.x=x+nx*(R+2.05);p.y=floor-62+ny*(R+2.05);
       if(dot<0){p.vx-=binBounce*dot*nx;p.vy-=binBounce*dot*ny;}
     }else if(Math.abs(dx)<R+2){let dir=dx===0?(p.vx>=0?-1:1):Math.sign(dx);p.x=x+dir*(R+2.05);p.vx=dir*Math.abs(p.vx)*.66*boost;}
   }
 }
 p.spin+=p.vx*step/R;
 if(p.y>=floor||p.t>=(strongerBumper?1440:1200)){p.y=floor;p.bin=binFor(p.x);if(p.physics>=CURRENT_PHYSICS)p.x=binSafeX(p.bin,p.x,R);}
 return p;
}
const BOX_SIZE=17, BOX_TIME=12000;
function randomWord(z){
 z=Math.imul(z^(z>>>16),0x7feb352d);z=Math.imul(z^(z>>>15),0x846ca68b);return (z^(z>>>16))>>>0;
}
function boxAt(epoch,salt,now,claimTimes=[]){
 let start=epoch;
 for(let i=claimTimes.length-1;i>=0;i--){
   if(claimTimes[i]<=now){start=claimTimes[i];break;}
 }
 const elapsed=Math.max(0,now-start),cycle=Math.floor(elapsed/BOX_TIME);
 const id=start+':'+cycle,age=elapsed-cycle*BOX_TIME;
 const rng=randomWord((salt|0)^Math.imul(Math.floor(start-epoch)+cycle+1,0x9e3779b1)),q=age/BOX_TIME;
 const path=36+(W-72)*q,direction=(rng&16)?-1:1;
 const y=231+(rng>>>8)%138+42*Math.sin(q*Math.PI*2+(rng>>>22)*.009);
 return {id,age,x:direction>0?path:W-path,y,mult:2+(rng&3)};
}
function firstBoxHit(p,box){
 const dx=Math.max(0,Math.abs(p.x-box.x)-BOX_SIZE),dy=Math.max(0,Math.abs(p.y-box.y)-BOX_SIZE);
 return dx*dx+dy*dy<=p.radius*p.radius;
}
function result(lane,seed,radius=R,findBox,physics=CURRENT_PHYSICS,dropX,board='classic'){
 const p=launch(lane,seed,radius,physics,dropX,board);let bonus; const bumperHits=[];
 while(p.bin<0){
   tick(p);
   if(p.bumperHit)bumperHits.push({id:p.bumperHit,tick:p.t});
   if(!bonus&&findBox&&p.bin<0&&p.y>160&&p.y<460){
     const box=findBox(p.t);
     if(box&&firstBoxHit(p,box))bonus={...box,tick:p.t};
   }
 }
 return {bin:p.bin,points:bins[p.bin],ticks:p.t,...(p.board==='bumper'?{bumperHits}:{}),...(bonus?{bonus}:{})};
}
const TRACE_EVERY=4;
function traceDrop(d){
 const p=launch(d.lane,d.seed,d.radius??LEGACY_R,d.physics??LEGACY_PHYSICS,d.x,d.board);
 const packed=[],write=(n)=>packed.push(n&255,(n>>>8)&255);
 const save=()=>{write(Math.round(p.x*32));write(Math.round(p.y*32));const spin=(p.spin%(2*Math.PI)+2*Math.PI)%(2*Math.PI);write(Math.round(spin*65536/(2*Math.PI))&65535);};
 save();
 for(let tickIndex=1;tickIndex<=d.ticks;tickIndex++){
   if(p.bin<0)tick(p);
   if(tickIndex===d.ticks){p.x=binSafeX(d.bin,p.x,p.radius);p.y=floor;save();}
   else if(tickIndex%TRACE_EVERY===0)save();
 }
 return Uint8Array.from(packed);
}
return {W,H,R,LEGACY_R,floor,bins,pins,lanes,step,launch,tick,result,BOUNCE_PHYSICS,CURRENT_PHYSICS,BUMPER_PHYSICS,BUMPER_PREVIOUS_PHYSICS,binFor,binLeft,binSafeX,BIN_WIDTH,DIVIDER_TOP,REPLAY_BUFFER,traceDrop,TRACE_EVERY,LEGACY_PHYSICS,MIN_DROP_X,MAX_DROP_X,clampDrop,closestLane,boardGeometry,boxAt,BOX_SIZE,BOX_TIME};
});
