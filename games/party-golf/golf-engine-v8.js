/* Shared by the host, every phone, and the scoring server. World units are CSS-independent. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.Golf=api;})(globalThis,()=>{
'use strict';
const W=660,H=900,U=60,R=9,DT=1/120,MAX=880, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rand=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
const center=(x,y)=>[(x+.5)*U,(y+.5)*U];
const key=(x,y)=>x+','+y;
const setting=v=>Number.isInteger(v)?clamp(v,0,100):50;
const parForComplexity=v=>{const c=setting(v);return c<25?2:c<65?3:c<85?4:5;};
function scoreTerm(strokes,par=3){
 if(!Number.isInteger(strokes)||strokes<1)return '';
 if(strokes===1)return 'Hole-in-One';
 const delta=strokes-par;
 return ({'-3':'Double Eagle','-2':'Eagle','-1':'Birdie',0:'Par',1:'Bogey',2:'Double Bogey',3:'Triple Bogey'})[delta]??(delta>0?'+'+delta:String(delta));
}
function generate(seed,index=0,version=5,settings={}){
 if(version>=8){const complexity=setting(settings.complexity);return {...generateTree(seed,index,true,true,complexity,setting(settings.obstacleCount),true),friction:126,par:parForComplexity(complexity)};}
 if(version>=6)return {...generateTree(seed,index,true,true,version>=7?setting(settings.complexity):50,version>=7?setting(settings.obstacleCount):50),friction:126};
 if(version===3||version===4||version===5)return generateTree(seed,index,version>=4,version===5);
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

function generateTree(seed,index,longRamps,shortBranches,complexity=50,density=50,extended=false) {
 const r=rand((seed+Math.imul(index+1,2654435761)^0x70f451e3)|0);
 const dirs=[[1,0],[0,-1],[-1,0],[0,1]], sizes=[[1,1],[1,2],[2,1],[2,2]];
 // At 50 the route generator and all RNG draws remain identical to the old default.
 const pathLength=7+Math.min(2,Math.floor(index/2))+Math.round((complexity-50)*(extended?.08:.06));
 const branchLimit=Math.round(complexity/25),branchChance=clamp(.28+(complexity-50)*.009,0,.78);
 const between=(n)=>Math.floor(r()*n);
 let tiles,pieces,spine;
 function insert(x,y,w,h,parent=-1){
  const p={id:pieces.length,x,y,w,h,parent,links:[]};
  pieces.push(p);
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)tiles.set(key(i,j),p.id);
  return p;
 }
 function candidates(p,heading,branch=false){
  const result=[];
  for(let s=0;s<4;s++){
   if(s===(heading+2)%4&&!branch)continue;
   for(const [w,h] of sizes){
    const count=s%2?p.w+w-1:p.h+h-1;
    for(let off=0;off<count;off++){
     const x=s===0?p.x+p.w:s===2?p.x-w:p.x-w+1+off;
     const y=s===3?p.y+p.h:s===1?p.y-h:p.y-h+1+off;
     if(x<1||y<1||x+w>W/U-1||y+h>H/U-1)continue;
     const covers=(i,j)=>i>=x&&i<x+w&&j>=y&&j<y+h;
     const occupied=(i,j)=>covers(i,j)||tiles.has(key(i,j));
     let bad=false;
     for(let j=y;j<y+h&&!bad;j++)for(let i=x;i<x+w&&!bad;i++){
      if(tiles.has(key(i,j))){bad=true;break;}
      // Exactly one parent: incidental touches must not create shortcuts or cycles.
      bad=dirs.some(([dx,dy])=>{const t=tiles.get(key(i+dx,j+dy));return t!==undefined&&t!==p.id;});
     }
     for(let j=y-1;j<y+h&&!bad;j++)for(let i=x-1;i<x+w&&!bad;i++){
      const a=occupied(i,j),b=occupied(i+1,j),c=occupied(i,j+1),d=occupied(i+1,j+1);
      // Avoid a diagonal pinch where two rail contours meet at a point.
      bad=(a&&d&&!b&&!c)||(b&&c&&!a&&!d);
     }
     if(!bad){
      const weight=branch?1:s===heading?1.65:s===1?1.55:s===3?.48:1;
      // Longer straight modules give grades room without increasing their spawn odds.
      const axialLong=s%2?h===2&&w===1:w===2&&h===1;
      const base=longRamps&&!branch&&axialLong?weight*(s===heading?2.2:1.65):weight;
      result.push({x,y,w,h,s,score:-Math.log(1-r())/base});
     }
    }
   }
  }
  return result.sort((a,b)=>a.score-b.score);
 }
 function connect(a,b,s){a.links.push({id:b.id,side:s});b.links.push({id:a.id,side:(s+2)%4});}
 // Retry full routes rather than returning a tee and cup with no interesting path between them.
 for(let attempt=0;attempt<128;attempt++){
  tiles=new Map();pieces=[];spine=[];
  const [w,h]=sizes[between(sizes.length)];
  let p=insert(2+between(6),H/U-1-h,w,h),heading=1;
  spine.push(p);
  while(spine.length<pathLength){
   const next=candidates(p,heading)[0];if(!next)break;
   const q=insert(next.x,next.y,next.w,next.h,p.id);
   connect(p,q,next.s);p=q;heading=next.s;spine.push(p);
  }
  if(spine.length===pathLength&&(branchLimit===0||spine.slice(1,-1).some(p=>candidates(p,0,true).some(q=>!shortBranches||(q.w===1&&q.h===1)))))break;
  if(attempt===127)spine=[];
 }
 if(spine.length!==pathLength){
  tiles=new Map();pieces=[];spine=[];
  for(let i=0;i<pathLength;i++){
   const p=insert(5,13-i,1,1,i-1);
   if(i)connect(spine.at(-1),p,1);
   spine.push(p);
  }
 }
 let branches=0;
 const parents=spine.slice(1,-1).map(p=>({p,k:r()})).sort((a,b)=>a.k-b.k);
 for(const {p,k} of parents){
  if(shortBranches?(branches>=branchLimit||(branches>0&&k>=branchChance)):(k>=.50&&branches>0))continue;
  const next=candidates(p,0,true).find(q=>!shortBranches||(q.w===1&&q.h===1));if(!next)continue;
  const q=insert(next.x,next.y,next.w,next.h,p.id);connect(p,q,next.s);branches++;
  if(!shortBranches&&r()<.32){
   const end=candidates(q,next.s,true)[0];
   if(end){const leaf=insert(end.x,end.y,end.w,end.h,q.id);connect(q,leaf,end.s);}
  }
 }
 const cells=[...tiles.keys()].map(p=>p.split(',').map(Number)), gridEdges=[];
 for(const [x,y] of cells){
  const a=x*U,b=y*U,c=a+U,d=b+U;
  if(!tiles.has(key(x-1,y)))gridEdges.push([a,b,a,d,1,0]);
  if(!tiles.has(key(x+1,y)))gridEdges.push([c,b,c,d,-1,0]);
  if(!tiles.has(key(x,y-1)))gridEdges.push([a,b,c,b,0,1]);
  if(!tiles.has(key(x,y+1)))gridEdges.push([a,d,c,d,0,-1]);
 }
 const {edges,cuts}=bevelCorners(gridEdges,rand((seed^Math.imul(index+1,2246822519)^0x34af81b2)|0),shortBranches ? .40 : .20);
 const mid=p=>[(p.x+p.w/2)*U,(p.y+p.h/2)*U];
 const safePieces=[spine[0],spine.at(-1)],tee=mid(safePieces[0]),cup=mid(safePieces[1]),ramps=[],obstacles=[];
 const onRamp=p=>ramps.some(t=>t.piece===p.id||(t.pieces||[]).includes(p.id));
 for(const p of pieces){
  const [a,b]=p.links;
  if((p.w===2&&p.h===2)||p.links.length!==2||(a.side+2)%4!==b.side||(longRamps&&onRamp(p))||r()>=(shortBranches ? .48 : .15))continue;
  if(!longRamps){
   ramps.push({piece:p.id,x:p.x*U,y:p.y*U,w:p.w*U,h:p.h*U,axis:a.side%2?'y':'x',down:r()<.5?-1:1});
   continue;
  }

  // Grow straight grade spans into neighboring aligned pieces, but never across a fork.
  // Reserve the full span before placing props. A one-tile ramp is not long enough.
  const axis=a.side%2?'y':'x',used=new Set([p.id]), travel=(p.links.find(e=>e.id===p.parent).side<2?-1:1)*(axis==='x'?1:-1);
  const uphill=r()<.5, along=axis==='x'?'w':'h',wide=axis==='x'?'h':'w',cross=axis==='x'?'y':'x';
  const span=[p],target=Math.max(2,2*p[along]);
  let length=p[along];
  for(const link of p.links){
   let next=pieces[link.id],prev=p;
   while(length<target&&next&&!used.has(next.id)&&!safePieces.includes(next)&&!onRamp(next)
       &&next[wide]===p[wide]&&next[cross]===p[cross]
       &&(next.w!==2||next.h!==2)&&next.links.length===2
       &&next.links.some(e=>e.id===prev.id&&e.side===(link.side+2)%4)
       &&next.links.some(e=>e.side===link.side)){
    if(length+next[along]>Math.max(3,target))break;
    used.add(next.id);span.push(next);length+=next[along];prev=next;
    next=pieces[next.links.find(e=>e.side===link.side).id];
   }
  }
  if(length<2)continue;
  ramps.push({piece:p.id,pieces:[...used],x:Math.min(...span.map(q=>q.x))*U,y:Math.min(...span.map(q=>q.y))*U,
              w:(axis==='x'?length:p.w)*U,h:(axis==='y'?length:p.h)*U,axis,down:uphill?-travel:travel,uphill});

 }
 const distanceToBox=(x,y,a,b,c,d)=>Math.hypot(x-clamp(x,a,c),y-clamp(y,b,d));
 const distanceToWall=(x,y,a,b,c,d)=>{const [u,v]=segmentPoint(x,y,a,b,c,d);return Math.hypot(x-u,y-v);};
 const outsideCut=(x,y)=>cuts.some(([a,b,c,d,[u,v],[w,z]])=>x>=a&&x<=c&&y>=b&&y<=d&&(w-u)*(y-v)-(z-v)*(x-u)<0);
 function touches(o,p){
  return distanceToBox(o.x,o.y,p.x*U,p.y*U,(p.x+p.w)*U,(p.y+p.h)*U)<o.r+(o.type==='wheel'?5:0);
 }

 // A conservative, ball-width clearance map uses the spinner's whole swept disk.
 // Compute rail clearance once; adding a prop may not seal off any branch or the cup.
 const step=6,cols=W/step+1,rows=H/step+1;
 let free,samples;
 function prepareClearance(){
 free=new Int16Array(cols*rows);samples=[];
 for(const [cx,cy] of cells){
  for(let y=cy*U;y<(cy+1)*U;y+=step)for(let x=cx*U;x<(cx+1)*U;x+=step){
   if(outsideCut(x,y)||edges.some(([a,b,c,d])=>distanceToWall(x,y,a,b,c,d)<R+2))continue;
   const i=y/step*cols+x/step;
   free[i]=tiles.get(key(cx,cy))+1;samples.push([i,x,y]);
  }
 }
 }
 const teeNode=tee[1]/step*cols+tee[0]/step,cupNode=cup[1]/step*cols+cup[0]/step;
 const clearance=o=>o.r+(o.type==='wheel'?5:0)+R+2;
 function keepsRoute(o){
  if(!free)prepareClearance();
  const open=free.slice(),blocked=[...obstacles,o].map(p=>[p.x,p.y,clearance(p)**2]);
  for(const [i,x,y] of samples)if(blocked.some(([a,b,r2])=>(x-a)**2+(y-b)**2<r2))open[i]=0;
  const queue=[teeNode],found=new Set();let cupOpen=false;
  open[teeNode]=0;
  for(let head=0;head<queue.length;head++){
   const i=queue[head];
   found.add(free[i]);if(i===cupNode)cupOpen=true;
   if(cupOpen&&found.size===pieces.length)return true;
   for(const n of [i-1,i+1,i-cols,i+cols])if(open[n]){open[n]=0;queue.push(n);}
  }
  return false;
 }

 function place(p,type){
  for(let tryNo=0;tryNo<48;tryNo++){
   const x=(p.x+r()*p.w)*U,y=(p.y+r()*p.h)*U;
   const solid=type==='square'||type==='triangle';
   const radius=solid?11+between(7):type==='bumper'?9+between(5):12+between(5),outer=radius+(type==='wheel'?5:0);
   // Preserve a small physical gap from rails before testing the whole route.
   if(outsideCut(x,y)||edges.some(([a,b,c,d])=>distanceToWall(x,y,a,b,c,d)<outer+(solid?2*R+1:5)))continue;
   if(safePieces.some(q=>distanceToBox(x,y,q.x*U,q.y*U,(q.x+q.w)*U,(q.y+q.h)*U)<outer+1))continue;
   if([tee,cup].some(([a,b])=>Math.hypot(x-a,y-b)<outer+28))continue;
   if(ramps.some(t=>distanceToBox(x,y,t.x,t.y,t.x+t.w,t.y+t.h)<outer))continue;
   if(obstacles.some(o=>Math.hypot(x-o.x,y-o.y)<outer+o.r+(o.type==='wheel'?5:0)+2*R+1))continue;
   const o={type,x,y,r:radius,piece:p.id};

   if(solid){
    const count=type==='square'?4:3,angle=(type==='square'?Math.PI/4:-Math.PI/2)+between(8)*Math.PI/4;
    o.points=Array.from({length:count},(_,i)=>{const a=angle+i*2*Math.PI/count;return [x+radius*Math.cos(a),y+radius*Math.sin(a)];});
   }
   if(type==='wheel')Object.assign(o,{phase:r()*2*Math.PI,omega:(r()<.5?-1:1)*(1.4+r()*.7)});
   if(!keepsRoute(o))continue;
   obstacles.push(o);return;
  }
 }
 // The 5% modifier is independent for each non-ramp piece; repeats stop at the first failed roll.
 for(const p of pieces){
  if(safePieces.includes(p)||onRamp(p))continue;
  const chance=r()<.05?.40:.10;
  while(r()<chance)place(p,'bumper');
 }
 for(const p of pieces){
  if(safePieces.includes(p)||onRamp(p)||obstacles.some(o=>o.type==='bumper'&&touches(o,p)))continue;
  if(r()<.10)place(p,'wheel');
 }

 if(shortBranches){
  // Solid obstacles use their enclosing circle for placement clearance, but bank off the actual faces.
  for(const p of pieces){
   if(safePieces.includes(p)||onRamp(p)||obstacles.some(o=>touches(o,p)))continue;
   // Clearance rejects some rolls; .67 lands near twice as many actual blocks.
   if(r()<.67)place(p,r()<.5?'square':'triangle');
  }
 }

 // Density never changes terrain or baseline obstacle locations. For low settings remove a
 // deterministic subset; for high settings add extras through the same clearance checks.
 const tone=between(4);
 if(density<50){
  const sample=rand((seed^Math.imul(index+1,16777619)^0x19cd0303)|0);
  const keep=Math.round(obstacles.length*density/50);
  const chosen=new Set(obstacles.map((_,i)=>({i,k:sample()})).sort((a,b)=>a.k-b.k).slice(0,keep).map(v=>v.i));
  for(let i=obstacles.length-1;i>=0;i--)if(!chosen.has(i))obstacles.splice(i,1);
 }
 if(density>50){
  const order=pieces.filter(p=>!safePieces.includes(p)&&!onRamp(p)).map(p=>({p,weight:r()})).sort((a,b)=>a.weight-b.weight);
  for(const {p} of order.slice(0,Math.round(order.length*(density-50)/50))){
   place(p,['bumper','square','triangle','wheel'][between(4)]);
  }
 }
 return {seed,index,tee,cup,guides:spine.map(mid),pieces,cells,gridEdges,edges,obstacles,ramps,tone,...(longRamps?{sweptCup:true}:{})};
}


function bevelCorners(gridEdges,r,chance=.20){
 const edges=[],cuts=[];
 for(const loop of boundaries({edges:gridEdges})){
  const outline=[];
  for(let i=0;i<loop.length;i++){
   const a=loop[(i+loop.length-1)%loop.length],p=loop[i],b=loop[(i+1)%loop.length];
   const ux=Math.sign(p[0]-a[0]),uy=Math.sign(p[1]-a[1]),vx=Math.sign(b[0]-p[0]),vy=Math.sign(b[1]-p[1]);
   if(ux*vy-uy*vx>0&&r()<chance){
    const d=12+r()*8,from=[p[0]-ux*d,p[1]-uy*d],to=[p[0]+vx*d,p[1]+vy*d];
    outline.push(from,to);
    cuts.push([Math.min(p[0],from[0],to[0]),Math.min(p[1],from[1],to[1]),
               Math.max(p[0],from[0],to[0]),Math.max(p[1],from[1],to[1]),from,to]);
   }else outline.push(p);
  }
  for(let i=0;i<outline.length;i++){
   const [a,b]=outline[i],[c,d]=outline[(i+1)%outline.length],len=Math.hypot(c-a,d-b);
   edges.push([a,b,c,d,(b-d)/len,(c-a)/len]);
  }
 }
 return {edges,cuts};
}
function segmentPoint(x,y,a,b,c,d){
 if(a===c||b===d)return [clamp(x,Math.min(a,c),Math.max(a,c)),clamp(y,Math.min(b,d),Math.max(b,d))];
 const dx=c-a,dy=d-b,t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy),0,1);
 return [a+t*dx,b+t*dy];
}

function rampAt(hole,x,y){
 return (hole.ramps||[]).find(p=>x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h);
}
function boundaries(hole){
 const vertices=new Map();
 for(const [ax,ay,bx,by,nx,ny] of hole.edges){
  const flip=(bx-ax)*ny-(by-ay)*nx<0,a=flip?[bx,by]:[ax,ay],b=flip?[ax,ay]:[bx,by];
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

 function collideSolid(o){
  if((x-o.x)**2+(y-o.y)**2>(o.r+R)**2)return;
  let inside=true,closest=Infinity,px,py,outX,outY;
  for(let j=0;j<o.points.length;j++){
   const [a,b]=o.points[j],[c,d]=o.points[(j+1)%o.points.length],dx=c-a,dy=d-b;
   if(dx*(y-b)-dy*(x-a)<0)inside=false;
   const [u,v]=segmentPoint(x,y,a,b,c,d),dist=(x-u)**2+(y-v)**2;
   if(dist<closest){
    const len=Math.hypot(dx,dy);closest=dist;px=u;py=v;outX=dy/len;outY=-dx/len;
   }
  }
  if(!inside&&closest>=R*R)return;
  const distance=Math.sqrt(closest);
  const nx=inside||distance<1e-6?outX:(x-px)/distance,ny=inside||distance<1e-6?outY:(y-py)/distance;
  x=px+nx*(R+.025);y=py+ny*(R+.025);
  if(vx*nx+vy*ny<0){bump(nx,ny,.78);if(!hit)hit='wall';}
 }

 for(i=1;i<=960;i++){
  const px0=x,py0=y;
  x+=vx*DT;y+=vy*DT;
  if(hole.sweptCup){
   // Find the nearest point along this whole physics step, not just the new ball position.
   const [cx,cy]=hole.cup,dx=x-px0,dy=y-py0,n=dx*dx+dy*dy;
   const t=n?clamp(((cx-px0)*dx+(cy-py0)*dy)/n,0,1):0;
   if((px0+t*dx-cx)**2+(py0+t*dy-cy)**2<=225){x=cx;y=cy;sunk=true;hit='cup';break;}
  }
  for(const [ax,ay,bx,by,nx,ny] of hole.edges){
   if(x<Math.min(ax,bx)-R||x>Math.max(ax,bx)+R||y<Math.min(ay,by)-R||y>Math.max(ay,by)+R)continue;
   const [px,py]=segmentPoint(x,y,ax,ay,bx,by);
   const ex=x-px,ey=y-py,d=Math.hypot(ex,ey);
   if(d>=R)continue;
   const face=(ex*nx+ey*ny>=0)&&d>.001;
   const rx=face?ex/d:nx,ry=face?ey/d:ny;
   x=px+rx*(R+.025);y=py+ry*(R+.025);
   if(vx*rx+vy*ry<0){bump(rx,ry,.78);if(!hit)hit='wall';}
  }
  if(cool)cool--;
  for(const o of hole.obstacles){
   if(o.type==='square'||o.type==='triangle'){collideSolid(o);continue;}
   if(o.type==='bumper'){circle(o.x,o.y,o.r+R,'bumper',240);}
   if(o.type==='slide'&&Math.abs(x-o.x)<o.w/2&&Math.abs(y-o.y)<o.h/2){vx=vx*.965+o.dx*14;vy=vy*.965+o.dy*14;if(!cool){hit='slide';cool=14;}}
   if(o.type==='wheel'&&Math.hypot(x-o.x,y-o.y)<o.r+R+8){
    const a=findAngle(o,phase+i*DT),ux=Math.cos(a),uy=Math.sin(a),p=clamp((x-o.x)*ux+(y-o.y)*uy,-o.r,o.r);
    circle(o.x+ux*p,o.y+uy*p,R+5,'wheel',135);circle(o.x,o.y,R+8,'wheel',100);
   }
  }
  const slope=rampAt(hole,x,y);
  if(slope){if(slope.axis==="x")vx+=slope.down*182*DT;else vy+=slope.down*182*DT;}
  const speed=Math.hypot(vx,vy);
  if(!hole.sweptCup&&Math.hypot(x-hole.cup[0],y-hole.cup[1])<=15&&speed<350){x=hole.cup[0];y=hole.cup[1];sunk=true;hit='cup';break;}
  if(speed<12&&!slope)break;
  const settle=Math.min(.995,Math.max(0,(speed-(hole.friction??118)*DT)/speed),MAX/speed);
  vx*=settle;vy*=settle;
  if(i%6===0||hit){path.push([Math.round(x*10)/10,Math.round(y*10)/10,i,hit||null]);hit='';}
 }
 const end=[Math.round(x*10)/10,Math.round(y*10)/10];path.push([...end,Math.min(i,960),hit||null]);
 return {end,sunk,path,ms:Math.round(Math.min(i,960)*1000*DT)};
}
function dragVector(x,y,span,version){
 const distance=Math.hypot(x,y);
 if(!distance)return {dx:0,dy:0};
 if(version<6){const k=Math.min(1,distance/112)/distance;return {dx:x*k,dy:y*k};}
 // The same eased power drives the meter, aim line, prediction and submitted vector.
 const raw=clamp(distance/Math.max(1,span),0,1);
 const k=raw*(.68+.32*raw)/distance;
 return {dx:x*k,dy:y*k};
}
return {W,H,U,R,DT,MAX,generate,simulate,findAngle,clamp,boundaries,rampAt,dragVector,parForComplexity,scoreTerm};
});