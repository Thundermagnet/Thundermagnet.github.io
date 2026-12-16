/* Shared by the host, every phone, and the scoring server. World units are CSS-independent. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.Golf=api;})(globalThis,()=>{
'use strict';
const W=660,H=900,U=60,R=9,DT=1/120,MAX=880, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rand=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
const center=(x,y)=>[(x+.5)*U,(y+.5)*U];
const key=(x,y)=>x+','+y;
function generate(seed,index=0,version=2){
 const r=rand((seed+Math.imul(index+1,2654435761))|0),pick=a=>a[Math.floor(r()*a.length)];
 const lanes=pick([[3,7,4],[7,3,6],[3,6,7],[7,4,3],[4,7,3],[6,3,7]]);
 const [a,b,c]=lanes, j=pick(version<2?[8,9,10]:[9,10,11]), k=pick(version<2?[3,4,5]:[3,4]);
 const bend=index===0&&r()<.52;
 const path=bend?[[a,13],[a,j],[b,j],[b,1]]:[[a,13],[a,j],[b,j],[b,k],[c,k],[c,1]];
 const tiles=new Set();
 const mark=(x,y)=>{for(let sy=-1;sy<=1;sy++)for(let sx=-1;sx<=1;sx++)tiles.add(key(x+sx,y+sy));};
 for(let i=1;i<path.length;i++){
  let [x,y]=path[i-1], [ex,ey]=path[i]; for(;;){mark(x,y);if(x===ex&&y===ey)break;x+=Math.sign(ex-x);y+=Math.sign(ey-y);}
 }
 const cells=[...tiles].map(p=>p.split(',').map(Number)),edges=[];
 for(const [x,y] of cells){const a=x*U,b=y*U,c=a+U,d=b+U;
  if(!tiles.has(key(x-1,y)))edges.push([a,b,a,d,1,0]);
  if(!tiles.has(key(x+1,y)))edges.push([c,b,c,d,-1,0]);
  if(!tiles.has(key(x,y-1)))edges.push([a,b,c,b,0,1]);
  if(!tiles.has(key(x,y+1)))edges.push([a,d,c,d,0,-1]);
 }
 const obstacles=[], side=r()<.5?-1:1;
 const [bx,by]=center(a,12);obstacles.push({type:'bumper',x:bx+side*54,y:by,r:21+Math.floor(r()*5)});
 const ramps=[];
 if(version<2){
  if(index>0||r()<.62){const [x,y]=center(b,j-2);obstacles.push({type:'slide',x:x-side*54,y:y+20,w:39,h:83,dx:side*.23,dy:-1});}
 }else{
  // The terrain fills the straight corridor from rail to rail, with no prop collider.
  const [x,y]=center(b,bend?j-4:(j+k)/2);
  ramps.push({x:x-1.5*U,y:y-.5*U,w:3*U,h:U,down:r()<.5?-1:1});
 }
 if(index>0){const [x,y]=center(b,j-(version<2?1.35:1.0));obstacles.push({type:'wheel',x:x+side*54,y,r:29,phase:r()*6.283,omega:(r()<.5?-1:1)*(1.4+r()*.7)});}
 if(index>2&&!bend){const [x,y]=center(c,2);obstacles.push({type:'bumper',x:x-side*53,y,r:19});}
 const tee=center(...path[0]),cup=center(...path.at(-1)), guides=path.map(p=>center(...p));
 return {seed,index,tee,cup,guides,cells,edges,obstacles,ramps,tone:Math.floor(r()*4)};
}
function rampAt(hole,x,y){
 return (hole.ramps||[]).find(p=>x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h);
}
function boundaries(hole){
 const vertices=new Map();
 for(const [ax,ay,bx,by,nx,ny] of hole.edges){
  const flip=nx>0||ny<0,a=flip?[bx,by]:[ax,ay],b=flip?[ax,ay]:[bx,by];
  vertices.set(key(...a),{a,b});
 }
 const loops=[];
 while(vertices.size){
  const begin=vertices.values().next().value, chain=[begin.a];let edge=begin;
  do{vertices.delete(key(...edge.a));chain.push(edge.b);edge=vertices.get(key(...edge.b));}while(edge);
  chain.pop();
  const turns=chain.filter((p,i)=>{
   const a=chain[(i+chain.length-1)%chain.length],b=chain[(i+1)%chain.length];
   return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);
  });
  if(turns.length>=3)loops.push(turns);
 }
 return loops;
}
function findAngle(o,t){return o.phase+o.omega*t;}
function simulate(hole,start,dx,dy,phase=0){
 const mag=Math.hypot(dx,dy), k=mag?Math.min(mag,1)/mag:0;
 let [x,y]=start,vx=dx*k*MAX,vy=dy*k*MAX,sunk=false,cool=0,hit='',path=[[Math.round(x*10)/10,Math.round(y*10)/10,0]],i=0;
 function bump(nx,ny,restitution,boost=0){
  const dot=vx*nx+vy*ny;
  if(dot<0){vx-=dot*(1+restitution)*nx;vy-=dot*(1+restitution)*ny;if(boost){vx+=nx*boost;vy+=ny*boost;}}
 }
 function circle(cx,cy,r,type,boost){let nx=x-cx,ny=y-cy,d=Math.hypot(nx,ny);if(d>=r)return;
  if(d<.001){nx=1;ny=0;d=1;}else{nx/=d;ny/=d;}
  x=cx+nx*(r+.03);y=cy+ny*(r+.03);bump(nx,ny,.80,cool?0:boost);
  if(!cool){hit=type;cool=14;}
 }
 for(i=1;i<=960;i++){
  x+=vx*DT;y+=vy*DT;
  for(const [ax,ay,bx,by,nx,ny] of hole.edges){
   if(x<Math.min(ax,bx)-R||x>Math.max(ax,bx)+R||y<Math.min(ay,by)-R||y>Math.max(ay,by)+R)continue;
   const px=clamp(x,Math.min(ax,bx),Math.max(ax,bx)),py=clamp(y,Math.min(ay,by),Math.max(ay,by));
   const ex=x-px,ey=y-py,d=Math.hypot(ex,ey);
   if(d>=R)continue;
   const face=(ex*nx+ey*ny>=0)&&d>.001;
   const rx=face?ex/d:nx,ry=face?ey/d:ny;
   x=px+rx*(R+.025);y=py+ry*(R+.025);
   if(vx*rx+vy*ry<0){bump(rx,ry,.78);if(!hit)hit='wall';}
  }
  if(cool)cool--;
  for(const o of hole.obstacles){
   if(o.type==='bumper'){circle(o.x,o.y,o.r+R,'bumper',240);}
   if(o.type==='slide'&&Math.abs(x-o.x)<o.w/2&&Math.abs(y-o.y)<o.h/2){vx=vx*.965+o.dx*14;vy=vy*.965+o.dy*14;if(!cool){hit='slide';cool=14;}}
   if(o.type==='wheel'&&Math.hypot(x-o.x,y-o.y)<o.r+R+8){
    const a=findAngle(o,phase+i*DT),ux=Math.cos(a),uy=Math.sin(a),p=clamp((x-o.x)*ux+(y-o.y)*uy,-o.r,o.r);
    circle(o.x+ux*p,o.y+uy*p,R+5,'wheel',135);circle(o.x,o.y,R+8,'wheel',100);
   }
  }
  const slope=rampAt(hole,x,y);
  if(slope)vy+=slope.down*182*DT;
  const speed=Math.hypot(vx,vy);
  if(Math.hypot(x-hole.cup[0],y-hole.cup[1])<=15&&speed<350){x=hole.cup[0];y=hole.cup[1];sunk=true;hit='cup';break;}
  if(speed<12&&!slope)break;
  const settle=Math.min(.995,Math.max(0,(speed-118*DT)/speed),MAX/speed);
  vx*=settle;vy*=settle;
  if(i%6===0||hit){path.push([Math.round(x*10)/10,Math.round(y*10)/10,i,hit||null]);hit='';}
 }
 const end=[Math.round(x*10)/10,Math.round(y*10)/10];path.push([...end,Math.min(i,960),hit||null]);
 return {end,sunk,path,ms:Math.round(Math.min(i,960)*1000*DT)};
}
return {W,H,U,R,DT,MAX,generate,simulate,findAngle,clamp,boundaries,rampAt};
});