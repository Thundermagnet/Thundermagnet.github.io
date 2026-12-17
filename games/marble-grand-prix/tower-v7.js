import {W,H,R,geometry,makeTower,race,MIXER_TICK_MS,seedRandom,stepMixer} from './engine-v7.js?v=7';

const TAU=2*Math.PI,clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), lerp=(a,b,t)=>a+(b-a)*t;
const easeOut=t=>1-(1-t)**3;
const compactScore=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1});
const rail='#fff3df', plate=['#25151e','#291723'];
const polygonKinds=new Set(['box','square','rectangle','triangle','rightTriangle','rightTriangleLeft','rightTriangleLong','rightTriangleLongLeft']);

export function cameraBand(tower,leadY,{countdown=false,finished=false,full=false}={}){
 if(full)return tower.height/2;
 if(countdown)return Math.max(tower.startWallY/2,H*.36);
 if(finished)return (tower.finishY+tower.height)/2-H*.20;
 const mixer=Math.max(tower.startWallY/2,H*.36),finish=(tower.finishY+tower.height)/2-H*.18;
 if(!Number.isFinite(leadY)||leadY<=mixer)return mixer;
 // Both dividers and modules are framing anchors. Ease between their centers
 // instead of switching an entire module's worth of camera travel at a seam.
 let from=mixer;
 const ease=(a,b)=>{
  const t=clamp((leadY-a)/(b-a),0,1);
  return lerp(a,b,t*t*(3-2*t));
 };
 for(const [i,d] of tower.dividers.entries()){
  const mid=(d.top+d.bottom)*.5;
  if(leadY<=mid)return ease(from,mid);
  from=mid;
  if(tower.modules[i]){
   const center=tower.modules[i].top+H*.5;
   if(leadY<=center)return ease(from,center);
   from=center;
  }
 }
 return ease(from,finish);
}
export function boardScale(w,h,tower,full){
 return full ? Math.min(w*.70/W,h*.73/Math.max(tower.height,520))
             : Math.min(w*(w<700?.94:.82)/W,h/(H+70));
}
export function advancePlayback(previous,observed,dt){
 if(previous===null)return observed;
 // Polling estimates server time repeatedly. A jittery response must not
 // rewind the canvas or move it forward by several frames in one paint.
 const projected=previous+dt;
 return projected+clamp(observed-projected,-dt*.08,dt*.08);
}
export function lobbySlot(index,tower){
 const spacing=2*R+8, rowSize=15, col=index%rowSize;
 const side=col===0?0:Math.ceil(col/2)*(col%2?-1:1);
 return [W*.5+side*spacing,tower.startWallY-R-12-Math.floor(index/rowSize)*spacing,0,0,0];
}
// Use only the current playback frame to place racers still on the track.
export function projectedStandings(playerIds, banked, frame, heatScores=[], complete=false, previous=[]){
 const scores=new Map(heatScores.map(s=>[s.id,s])),oldRank=new Map(previous.map((id,i)=>[id,i]));
 const moving=playerIds.map((id,i)=>({id,i,ball:frame?.[i]})).filter(({ball})=>ball&&ball[3]===0);
 moving.sort((a,b)=>b.ball[1]-a.ball[1]||a.i-b.i);
 const finished=frame?.filter(b=>b[3]!==0).length??0;
 const ranks=new Map(moving.map((p,i)=>[p.id,finished+i+1]));
 return playerIds.map((id,i)=>{
  const ball=frame?.[i], settled=complete||(ball&&ball[3]!==0), score=settled?scores.get(id):null;
  const multiplier=score?.multiplier??([3,2,1.5][(ranks.get(id)??0)-1]??1);
  const heat=score?.total??((ball?.[2]??0)*multiplier);
  return {id,total:(banked.get(id)??0)+heat,multiplier};
 }).sort((a,b)=>b.total-a.total||(oldRank.get(a.id)??playerIds.length)-(oldRank.get(b.id)??playerIds.length));
}
export function createTowerView(canvas,{gameNow,avatar,live}){
 const ctx=canvas.getContext('2d'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let width=1,height=1,dpr=1,frame,s,tower=makeTower([],1),replay=null,key='',overview=false;
 let camera=null,cameraVelocity=0,scale=0,lastFrameAt=0,lastIndex=-1,follow=-1,lastOy=0,intro=null,playback=null;
 let roll=[],lastStatus=[],lastScore=[],pops=[],impactPtr=0,impacts=[];
 const received=new Map(),players=new Map(),lobbyMarbles=new Map();
 let lobbyTick=0,lobbyDebt=0,lobbyRandom=seedRandom('lobby');
 const lobbyPoint=b=>[b.x,b.y,0,0,b.spin];
 function resize(){
  width=canvas.clientWidth||1;height=canvas.clientHeight||1;dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
 }
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 function update(state){
  s=state;
  for(const p of s.players)players.set(p.id,p);
  for(const m of s.modules)if(m.obstacles&&!received.has(m.owner+':'+m.index))received.set(m.owner+':'+m.index,performance.now());
  const buildKey=JSON.stringify([s.towerSeed,s.modules.map(x=>x.obstacles)]);
  if(key!==buildKey){key=buildKey;tower=makeTower(s.modules.map(x=>x.obstacles||[]),s.towerSeed??1);}
  if(s.phase==='lobby'){
   if(!lobbyMarbles.size){lobbyRandom=seedRandom(s.code??'lobby');lobbyTick=lobbyDebt=0;}
   const joined=new Set(s.players.map(p=>p.id));
   for(const id of lobbyMarbles.keys())if(!joined.has(id))lobbyMarbles.delete(id);
   for(const [i,p] of s.players.entries()){
    const prior=lobbyMarbles.get(p.id);
    if(prior){prior.player=p;continue;}
    const [x,y]=lobbySlot(i,tower),random=seedRandom(p.id);
    const body={player:p,x,y,vx:(random()-.5)*520,vy:-160-random()*170,spin:0,slot:i};
    body.previous=lobbyPoint(body);
    lobbyMarbles.set(p.id,body);
   }
  }else{lobbyMarbles.clear();lobbyTick=lobbyDebt=0;}
  const heatKey=String(s.heat)+':'+String(s.current?.seed);
  if(s.phase==='heat'&&s.current&&replay?.key!==heatKey){
   replay={key:heatKey,...race(tower,s.players.map(p=>p.id),s.current.seed)};
   intro=reduce?null:{when:performance.now(),fromOy:clamp(lastOy,-height*.51,height*.32),fromScale:scale};
   overview=false;lastIndex=-1;cameraVelocity=0;follow=-1;playback=null;impactPtr=0;roll=[];lastStatus=[];lastScore=[];pops=[];impacts=[];
  }else if(s.phase!=='heat'){replay=null;overview=false;intro=null;}
 }
 function line(ax,ay,bx,by,stroke,strokeW=4){
  ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.strokeStyle=stroke;ctx.lineWidth=strokeW;ctx.stroke();
 }
 function circle(x,y,r,fill){ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=fill;ctx.fill();}
 function ring(x,y,r,stroke,lw){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();
 }
 function text(value,x,y,color,px,align='center'){
  ctx.font='900 '+px+'px system-ui,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(value,x,y);
 }
 function bumper(q,at,globalY){
  const {x,y,r}=q;
  let pulse=0;
  if(!reduce)for(const e of impacts){
   if(Math.abs(e.x-x)<r+2&&Math.abs(e.y-y-globalY)<r+2)pulse=Math.max(pulse,1-clamp((at-e.at)/420,0,1));
  }
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#541925');g.addColorStop(.58,'#a63c31');g.addColorStop(1,'#2d1326');
  ctx.save();
  ctx.shadowColor=pulse?'#ffeabc':'#ff5d4d';
  ctx.shadowBlur=(10+19*pulse)*Math.max(.45,scale);
  circle(x,y,r,g);
  ring(x,y,r-2,pulse?'#fff6d0':'#ff704e',Math.max(2,r*.1));
  ctx.shadowBlur=0;
  ring(x,y,r*.61,'#ffb36f94',Math.max(1,r*.065));
  ring(x,y,r*.28,pulse?'#fff2ab':'#a74d5e',Math.max(1,r*.05));
  if(pulse){
   ctx.globalAlpha=pulse*.7;
   ring(x,y,r+(1-pulse)*30,'#ffbe73',3);
  }
  ctx.restore();
 }
 function obstacle(o,t,globalY){
  const gs=geometry(o,t);
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  if(polygonKinds.has(o.kind)&&gs.length){
   ctx.beginPath();ctx.moveTo(gs[0].ax,gs[0].ay);
   for(const q of gs)ctx.lineTo(q.bx,q.by);
   ctx.closePath();ctx.fillStyle='#fff7ed';ctx.fill();ctx.strokeStyle='#ffc185';ctx.lineWidth=2;ctx.stroke();
  }else if(o.kind==='bumper'){
   for(const q of gs)bumper(q,t,globalY);
  }else{
   if(o.kind==='bonus'){
    ctx.beginPath();
    for(const [i,p] of [[0,[gs[0]?.ax,gs[0]?.ay]],[1,[gs[0]?.bx,gs[0]?.by]],[2,[gs[1]?.bx,gs[1]?.by]],[3,[gs[1]?.ax,gs[1]?.ay]]])i?ctx.lineTo(...p):ctx.moveTo(...p);
    ctx.closePath();ctx.fillStyle='#ffb9402e';ctx.fill();
   }
   for(const q of gs){
    if(q.type==='circle'){
     const g=ctx.createRadialGradient(q.x-q.r*.3,q.y-q.r*.36,1,q.x,q.y,q.r);
     g.addColorStop(0,'#fff9e7');g.addColorStop(.52,'#ffd492');g.addColorStop(1,'#9c473e');
     circle(q.x,q.y,q.r,g);
    }else{
     line(q.ax,q.ay,q.bx,q.by,'#25131c',q.r*2+6);
     line(q.ax,q.ay,q.bx,q.by,o.kind==='bonus'?'#ffd05b':'#ff8a51',q.r*2);
    }
   }
   if(o.kind==='bonus')text(o.value===2||o.mode==='multiply'||o.bonus==='x2'?'×2':'+100',o.x,o.y,'#fff0b1',23);
  }
  ctx.restore();
 }
 function labels(b,next,k,p){
  if(!b||b[3]===2)return;
  const x=lerp(b[0],next?.[0]??b[0],k),y=lerp(b[1],next?.[1]??b[1],k);
  const value=b[2]>=10000?compactScore.format(b[2]):String(b[2]);
  const name=p.name??'',label=name.length>19?name.slice(0,18)+'…':name;
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.lineWidth=4;ctx.strokeStyle='#170c16';ctx.fillStyle='#fff3dc';
  ctx.font='800 16px system-ui,sans-serif';
  ctx.strokeText(label,x,y-R-12);ctx.fillText(label,x,y-R-12);
  ctx.font='950 '+Math.min(22,Math.floor(76/value.length))+'px system-ui,sans-serif';
  ctx.strokeText(value,x,y);ctx.fillText(value,x,y);ctx.restore();
 }
 function divider(d,at){
  const mul=d.mode==='multiply', duration=Math.max(1,d.bottom-d.top);
  for(const [i,l] of d.lanes.entries()){
   const base=mul?(l.value===0?'#651c35':l.value===5?'#cb6122':'#92392c'):
      ['#763335','#9c4230','#b65d2b','#ca6a25','#db892b'][clamp(Math.round(l.value/100)-1,0,4)];
   const g=ctx.createLinearGradient(0,d.top,0,d.bottom);
   g.addColorStop(0,base+'b9');g.addColorStop(.54,base);g.addColorStop(1,base+'93');
   ctx.fillStyle=g;ctx.fillRect(l.left,d.top,l.right-l.left,duration);
   if(!reduce&&at>0&&l.value!==0){
    const y=(at*.08+i*27)%duration+d.top;
    ctx.fillStyle='#fff1a214';ctx.fillRect(l.left,y,l.right-l.left,Math.min(3,d.bottom-y));
   }
   if(i)line(l.left,d.top,l.left,d.bottom,rail,5);
   text((mul?'×':'+')+l.value,(l.left+l.right)/2,(d.top+d.bottom)/2, l.value===0?'#ffb6a0':'#fff0bf',Math.min(28,((l.right-l.left)-6)/(mul?1.45:2.75)));
  }
  line(0,d.top,W,d.top,'#ffe1b673',2);line(0,d.bottom,W,d.bottom,'#ffe1b673',2);
 }
 function marble(b,next,k,p,i){
  if(!b||b[3]===2)return;
  const x=lerp(b[0],next?.[0]??b[0],k),y=lerp(b[1],next?.[1]??b[1],k),r=R;
  const image=avatar(p)?.img,pic=image?.complete&&image.naturalWidth?image:null;
  const tint=p.color||'#ffb956';
  const a=b[4]??roll[i]??0, angle=reduce?0:lerp(a,next?.[4]??a+(next?.[0]-b[0]||0)/r,k);
  // Same clipped image, face rotation, fallback shading, and rim as Party Plinko.
  ctx.save();ctx.translate(x,y);ctx.shadowColor=tint;ctx.shadowBlur=r*.85*ctx.getTransform().a;
  circle(0,0,r,tint);ctx.shadowBlur=0;
  ctx.save();ctx.clip();ctx.rotate(angle);
  if(pic)ctx.drawImage(pic,-r,-r,r*2,r*2);
  else{
   const sphere=ctx.createRadialGradient(-r*.35,-r*.4,0,0,0,r*1.03);
   sphere.addColorStop(0,'white');sphere.addColorStop(.3,tint);sphere.addColorStop(1,'#171025');
   ctx.fillStyle=sphere;ctx.fillRect(-r,-r,r*2,r*2);
  }
  ctx.restore();
  if(!pic){
   const shine=ctx.createRadialGradient(-r*.31,-r*.45,1,0,0,r*1.2);
   shine.addColorStop(0,'#ffffffaf');shine.addColorStop(.37,'#ffffff0e');
   shine.addColorStop(.65,'#00000000');shine.addColorStop(1,'#0a001dd1');
   circle(0,0,r,shine);
  }
  ctx.strokeStyle=tint;ctx.lineWidth=1.75;ctx.stroke();ctx.restore();
 }
 function gate(at,heat){
  const y=tower.startWallY;
  const opening=heat&&at>=replay.countdownMs;
  if(!opening){line(0,y,W,y,rail,10);return;}
  if(reduce)return;
  const left=1-easeOut(clamp((at-replay.countdownMs)/330,0,1));
  if(left>0){
   line(0,y,W*.5*left,y,rail,10);line(W,y,W-W*.5*left,y,rail,10);
  }
 }
 function finish(){
  const y=tower.finishY,goal=tower.incineratorX??W/2, throat=tower.throatWidth??R*3.8;
  const mouthY=tower.catchY??tower.height-R;
  const slope=tower.catchWalls??[
   {ax:0,ay:y,bx:goal-throat/2,by:mouthY},{ax:W,ay:y,bx:goal+throat/2,by:mouthY}
  ];
  const walls=[...slope.map(e=>({ax:e.ax,ay:y,bx:e.ax,by:e.ay})),...slope,...slope.map(e=>({ax:e.bx,ay:e.by,bx:e.bx,by:tower.height}))];
  const g=ctx.createLinearGradient(0,y,0,tower.height);
  g.addColorStop(0,'#3b2028');g.addColorStop(.72,'#762d36');g.addColorStop(1,'#110b12');
  ctx.save();ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.lineTo(W,y+(tower.catchLead??0));ctx.lineTo(goal+throat/2,mouthY);
  ctx.lineTo(goal+throat/2,tower.height);ctx.lineTo(goal-throat/2,tower.height);ctx.lineTo(goal-throat/2,mouthY);ctx.lineTo(0,y+(tower.catchLead??0));
  ctx.closePath();ctx.fillStyle=g;ctx.fill();
  ctx.fillStyle='#ffc88caa';
  for(let i=0;i<24;i++)for(let j=0;j<2;j++)if((i+j)%2===0)ctx.fillRect(i*W/24,y-12+j*6,W/24,6);
  ctx.restore();
  return walls;
 }
 function collectEffects(balls,index,now,elapsed){
  const timeline=replay.impacts??[];
  // Skip missed effects if the browser joined midway through a running heat.
  while(impactPtr<timeline.length&&timeline[impactPtr].at<=elapsed){
   const e=timeline[impactPtr++];
   if(!reduce&&elapsed-e.at<420)impacts.push(e);
  }
  impacts=impacts.filter(e=>elapsed-e.at<420);
  if(lastIndex!==index&&balls){
   const previous=replay.frames[Math.max(0,index-1)];
   for(const [i,b] of balls.entries()){
    if(b[4]===undefined&&lastIndex>=0)roll[i]=(roll[i]??0)+(b[0]-(previous?.[i]?.[0]??b[0]))/R;
    if(!reduce&&lastIndex>=0){
     if(lastStatus[i]===0&&b[3]===1)pops.push({x:b[0],y:b[1],at:now,tint:s.players[i]?.color??rail,finish:true});
     else if(b[3]===0&&Number.isFinite(lastScore[i])&&lastScore[i]!==b[2]){
      const delta=b[2]-lastScore[i];
      pops.push({x:b[0],y:b[1],at:now,tint:delta>0?'#ffd28a':'#ff8e83',delta});
     }
    }
    lastStatus[i]=b[3];lastScore[i]=b[2];
   }
   lastIndex=index;
  }
  pops=pops.filter(e=>now-e.at<650);
 }
 function paintEffects(now){
  for(const p of pops){
   const age=clamp((now-p.at)/650,0,1);
   ctx.globalAlpha=(1-age)**1.3;
   if(p.finish)ring(p.x,p.y,(1+age*2.1)*R,p.tint,3.5*(1-age)+1);
   else text((p.delta>0?'+':'')+p.delta.toLocaleString(),clamp(p.x,R*2,W-R*2),p.y-R-45*easeOut(age),p.tint,25);
  }
  ctx.globalAlpha=1;
 }
 function paint(now){
  frame=requestAnimationFrame(paint);
  if(!s)return;
  const realDt=lastFrameAt?Math.max(0,now-lastFrameAt):0;
  const dt=clamp(realDt,0,100)||16.7;lastFrameAt=now;
  const heat=s.phase==='heat'&&replay&&s.current;
  if(heat)playback=advancePlayback(playback,gameNow()-s.current.startsAt,realDt);
  const elapsed=heat?Math.max(0,playback):0;
  const index=heat?Math.min(replay.frames.length-1,Math.floor(elapsed/replay.stepMs)):0;
  const balls=heat?replay.frames[index]:null,next=heat?replay.frames[index+1]:null;
  const blend=heat?clamp(elapsed/replay.stepMs-index,0,1):0;
  const count=heat?Math.max(0,Math.ceil((replay.countdownMs-elapsed)/1000)):0;
  const full=s.phase==='build'||overview;
  const targetScale=boardScale(width,height,tower,full);
  scale=scale?lerp(scale,targetScale,reduce?1:1-Math.exp(-dt/235)):targetScale;
  const racers=balls?.map((b,i)=>({b,i})).filter(({b})=>b[3]===0)||[];
  const leader=racers.reduce((a,b)=>!a||a.b[1]<b.b[1]?b:a,null);
  const current=racers.find(b=>b.i===follow);
  // Latch the leading marble through close ties. A lead change, or the old leader
  // finishing, can hand the view off to a relevant still-running marble.
  const relevant=current&&leader&&leader.b[1]-current.b[1]<R*1.3?current:leader;
  let lead=relevant?.b[1],marbleY=lead;
  if(relevant){
   const {i,b}=relevant;
   const future=replay.frames[index+Math.round(195/replay.stepMs)]?.[i];
   // Look down the track slightly so a fast marble doesn't outrun the camera.
   marbleY=lead=lerp(b[1],next?.[i]?.[1]??b[1],blend);
   if(!count&&future?.[3]===0)lead+=clamp(future[1]-lead,0,180);
   follow=i;
  }
  let goal=cameraBand(tower,lead,{full,countdown:!!count||s.phase==='lobby',finished:s.phase==='results'||(heat&&!racers.length)});
  if(!full)goal=Math.max(goal,height*.405/Math.max(scale,.001));
  const center=full?height*.56:height*.53;
  if(camera===null||reduce){camera=goal;cameraVelocity=0;}
  else{
   // Critically damped pan: continuous speed even across handoffs and seams.
   const omega=full?.010:.011, offset=camera-goal;
   const carry=cameraVelocity+omega*offset, decay=Math.exp(-omega*dt);
   const next=goal+(offset+carry*dt)*decay;
   // Limit fast handoffs between distant marbles without altering race speed.
   const panLimit=(full?1.8:.95)*dt;
   camera+=clamp(next-camera,-panLimit,panLimit);
   cameraVelocity=clamp((cameraVelocity-omega*carry*dt)*decay,-panLimit/dt,panLimit/dt);
  }
  if(heat&&!full&&!count&&Number.isFinite(marbleY)){
   // Keep the marble and the lane exits on-screen if a long drop outruns the pan.
   const divider=tower.dividers.find(d=>marbleY>=d.top-R&&marbleY<=d.bottom);
   camera=Math.max(camera,Math.max(marbleY+R,divider?.bottom??0)-(height*.91-center)/scale);
  }
  let oy=center-camera*scale;
  // Animate the top-edge offset rather than independently zooming and panning
  // a tower-sized world offset. This keeps the mixer visible from the first tick.
  if(heat&&intro&&!full){
   const t=easeOut(clamp((now-intro.when)/540,0,1));
   scale=lerp(intro.fromScale||targetScale,targetScale,t);
   const mixGoal=Math.max(cameraBand(tower,0,{countdown:true}),height*.405/targetScale);
   oy=lerp(intro.fromOy,center-mixGoal*targetScale,t);
   camera=(center-oy)/scale;cameraVelocity=0;
   if(t>=1)intro=null;
  }
  lastOy=oy;
  const ox=(width-W*scale)/2;
  const minY=-oy/Math.max(scale,.001),maxY=(height-oy)/Math.max(scale,.001);
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
  // Keep the backdrop quiet: no floating confetti or dotted vertical lines.
  const glow=ctx.createLinearGradient(0,0,0,height);
  glow.addColorStop(0,'#23141d');glow.addColorStop(.58,'#331821');glow.addColorStop(1,'#160e1a');
  ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
  if(heat)collectEffects(balls,index,now,elapsed);
  ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);
  ctx.fillStyle='#1e151e';ctx.fillRect(0,0,W,tower.finishY);
  const mixer=ctx.createLinearGradient(0,0,W,tower.mixer.bottom);
  mixer.addColorStop(0,'#522435');mixer.addColorStop(.52,'#693026');mixer.addColorStop(1,'#462033');
  ctx.fillStyle=mixer;ctx.fillRect(0,tower.mixer.top,W,tower.mixer.bottom-tower.mixer.top);
  for(const d of tower.dividers)if(d.bottom>=minY&&d.top<=maxY)divider(d,elapsed);
  for(const [i,m] of tower.modules.entries()){
   if(m.top+H<minY||m.top>maxY)continue;
   const slot=s.modules[i],placed=Array.isArray(slot?.obstacles),stamp=slot?received.get(slot.owner+':'+slot.index):null;
   const progress=stamp==null||reduce?1:clamp((now-stamp)/650,0,1);
   ctx.fillStyle=plate[i%2];ctx.fillRect(0,m.top,W,H);
   if(placed){
    ctx.save();ctx.beginPath();ctx.rect(0,m.top,W,H);ctx.clip();
    const landing=m.top-190*(1-progress)**3+Math.sin(progress*TAU*2)*Math.max(0,1-progress)*7;
    ctx.translate(0,landing);
    ctx.fillStyle=plate[(i+1)%2];ctx.fillRect(0,0,W,H);
    if(progress<1){
     ctx.fillStyle='rgba(255,157,73,'+((1-progress)*.5)+')';ctx.fillRect(0,0,W,H);
     line(0,H,W,H,'#ffd587',4+5*(1-progress));
    }
    for(const o of m.obstacles)obstacle(o,elapsed,m.top);
    ctx.restore();
   }else{
    ctx.save();ctx.setLineDash([14,15]);ctx.strokeStyle='#b5695371';ctx.lineWidth=3;ctx.strokeRect(18,m.top+15,W-36,H-30);ctx.restore();
   }
   if(full)text(String(i+1),W*.5,m.top+H*.51,placed?'#ff987055':'#ffba778a',79);
  }
  const walls=finish();
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor='#ff9c65';ctx.shadowBlur=14;
  gate(elapsed,heat);
  line(0,tower.mixer.top,0,tower.finishY,rail,9);line(W,tower.mixer.top,W,tower.finishY,rail,9);
  for(const w of walls)line(w.ax,w.ay,w.bx,w.by,rail,9);
  ctx.restore();
  if(balls){
   for(const [i,p] of s.players.entries())marble(balls[i],next?.[i],blend,p,i);
   for(const [i,p] of s.players.entries())labels(balls[i],next?.[i],blend,p);
  }else if(s.phase==='lobby'){
   const bodies=[...lobbyMarbles.values()];
   if(!reduce){
    lobbyDebt+=Math.min(realDt,100);
    while(lobbyDebt>=MIXER_TICK_MS){
     for(const b of bodies)b.previous=lobbyPoint(b);
     stepMixer(bodies,tower,lobbyRandom,++lobbyTick);lobbyDebt-=MIXER_TICK_MS;
    }
   }
   for(const b of bodies){
    const k=lobbyDebt/MIXER_TICK_MS;
    marble(b.previous,lobbyPoint(b),k,b.player,b.slot);
    labels(b.previous,lobbyPoint(b),k,b.player);
   }
  }
  if(heat&&!reduce)paintEffects(now);
  ctx.restore();
  if(full&&s.phase==='build')for(const [i,m] of tower.modules.entries()){
   const yy=oy+(m.top+H*.45)*scale,player=players.get(s.modules[i]?.owner);
   if(yy>100&&yy<height-20&&player&&width>600)text(player.name.slice(0,20),(width+W*scale)/2+11,yy,'#ffe4be',12,'left');
  }
  if(heat)live?.({countdown:count,go:elapsed>=replay.countdownMs&&elapsed<replay.countdownMs+650,complete:elapsed>=replay.durationMs,
   frame:balls,heatScores:replay.scores});
 }
 frame=requestAnimationFrame(paint);
 return {update,toggleOverview(){overview=!overview;intro=null;return overview;},close(){observer.disconnect();cancelAnimationFrame(frame);}};
}
