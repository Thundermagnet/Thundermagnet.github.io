import {W,H,R,geometry,makeTower,race} from './engine.js?v=1';
const inks={bumper:'#ff8652',box:'#e97050',triangle:'#f0a544',pins:'#fff0bd',spinner:'#ff4d4a',bonus:'#ffd557'};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const material=['#9d2e28','#ac501b','#ba6830','#d27726','#e09c36'];
export function createTowerView(canvas,{gameNow,avatar,live}){
 const ctx=canvas.getContext('2d'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let width=1,height=1,dpr=1,frame,s,tower=makeTower([],1),replay=null,key='',overview=false,viewY=0,scale=0;
 const received=new Map(),players=new Map();
 const trans=(a,b,t)=>a+(b-a)*t;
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
  if(s.phase==='heat'&&s.current&&replay?.seed!==s.current.seed){
   replay={seed:s.current.seed,...race(tower,s.players.map(p=>p.id),s.current.seed)};
   overview=false;
  }else if(s.phase!=='heat'){replay=null;overview=false;}
 }
 function line(ax,ay,bx,by,stroke,strokeW=4){
  ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.strokeStyle=stroke;ctx.lineWidth=strokeW;ctx.stroke();
 }
 function circle(x,y,r,fill){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
 function text(value,x,y,color,px,align='center'){
  ctx.font='900 '+px+'px system-ui,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(value,x,y);
 }
 function obstacle(o,t){
  const color=inks[o.kind]||'#ffb954';
  if(o.kind==='bonus'){
   ctx.fillStyle='#f6a83326';ctx.fillRect(o.x-(o.size||54),o.y-(o.size||54),(o.size||54)*2,(o.size||54)*2);
   text(o.mode==='multiply'||String(o.value).includes('2')||o.bonus==='x2'?'×2':'+100',o.x,o.y,'#fff0b1',23);
  }
  for(const q of geometry(o,t)){
   ctx.save();ctx.lineCap='round';
   if(q.type==='circle'){
    circle(q.x,q.y,q.r+3,'#f6c07c33');circle(q.x,q.y,q.r,color);
    circle(q.x-q.r*.24,q.y-q.r*.24,Math.max(2,q.r*.24),'#fff5cda0');
   }else{
    line(q.ax,q.ay,q.bx,q.by,'#3f171a',q.r*2+8);
    line(q.ax,q.ay,q.bx,q.by,color,q.r*2);line(q.ax,q.ay-1,q.bx,q.by-1,'#ffeccf9c',2);
   }
   ctx.restore();
  }
 }
 function divider(d,index){
  const mul=d.mode==='multiply';
  for(const [i,l] of d.lanes.entries()){
   const colors=mul?(l.value===0?['#67253a','#ffa88e']:l.value===5?['#b95516','#fff4b6']:['#743522','#ffc883']):[material[clamp(Math.round(l.value/100)-1,0,material.length-1)],'#fff1c6'];
   ctx.fillStyle=colors[0];ctx.fillRect(l.left,d.top,l.right-l.left,d.bottom-d.top);
   if(i)line(l.left,d.top+9,l.left,d.bottom-10,'#fff1df',4);
   text((mul?'×':'+')+l.value,(l.left+l.right)/2,(d.top+d.bottom)/2,colors[1],31);
  }
  line(0,d.top,W,d.top,'#ffc28b69',2);line(0,d.bottom,W,d.bottom,'#ffc28b69',2);
 }
 function marble(b,next,k,p){
  if(!b||b[3]===2)return;
  const x=trans(b[0],next?.[0]??b[0],k),y=trans(b[1],next?.[1]??b[1],k),r=R;
  ctx.save();ctx.shadowColor=p.color;ctx.shadowBlur=12/Math.max(.2,scale);
  circle(x,y,r+3,p.color);ctx.shadowBlur=0;
  const image=avatar(p)?.img;
  if(image?.complete&&image.naturalWidth){
   ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();
   ctx.drawImage(image,x-r,y-r,2*r,2*r);ctx.restore();
  }else{circle(x,y,r,'#ffcc72');circle(x-3,y-3,3,'#fff6cb');}
  ctx.restore();
 }
 function paint(now){
  frame=requestAnimationFrame(paint);
  if(!s)return;
  const heat=s.phase==='heat'&&replay&&s.current;
  const elapsed=heat?Math.max(0,gameNow()-s.current.startsAt):0;
  const index=heat?Math.min(replay.frames.length-1,Math.floor(elapsed/replay.stepMs)):0;
  const balls=heat?replay.frames[index]:null,next=heat?replay.frames[index+1]:null;
  const factor=heat?Math.min(1,elapsed/replay.stepMs-index):0;
  const count=heat?Math.max(0,Math.ceil((replay.countdownMs-elapsed)/1000)):0,full=!heat||overview;
  const wCap=width*.47/W, hCap=height*.74/Math.max(tower.height,780);
  const targetScale=full?Math.min(wCap,hCap):Math.min(wCap,Math.max(hCap,height*.69/1100));
  const liveBalls=balls?.filter(b=>b[3]===0)||[];
  const goal=full?tower.height/2:
   count?tower.startWallY/2:liveBalls.length?Math.max(...liveBalls.map(b=>b[1]))+100:tower.finishY+65;
  const step=reduce?1:.1;
  scale=scale?trans(scale,targetScale,step):targetScale;viewY=viewY?trans(viewY,goal,step):goal;
  const oy=(full?height*.57:height*.55)-viewY*scale,ox=(width-W*scale)/2;
  const minY=-oy/scale,maxY=(height-oy)/scale;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
  const glow=ctx.createRadialGradient(width*.5,height*.63,0,width*.5,height*.63,width*.62);
  glow.addColorStop(0,'#783126');glow.addColorStop(.47,'#31151d');glow.addColorStop(1,'#150b13');
  ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#ff934829';
  for(let i=0;i<44;i++){
   const x=((i*137.508)%100)/100*width,y=((i*37.347-now*(reduce?0:.004))%100+100)%100*height*.01;
   circle(x,y,1+(i%4)*.38,'#ffbd7744');
  }
  ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);
  ctx.fillStyle='#1c111b';ctx.fillRect(0,0,W,tower.height);
  ctx.fillStyle='#4a2027';ctx.fillRect(0,tower.mixer.top,W,tower.mixer.bottom);
  text('MIXER',W/2,tower.startWallY*.43,'#ffbf8e',52);
  if(!heat||count)line(0,tower.startWallY,W,tower.startWallY,'#fff8dd',10);
  for(const [i,d] of tower.dividers.entries())if(d.bottom>=minY&&d.top<=maxY)divider(d,i);
  for(const [i,m] of tower.modules.entries()){
   if(m.top+H<minY||m.top>maxY)continue;
   const slot=s.modules[i],placed=slot?.obstacles!==null, stamp=slot?received.get(slot.owner+':'+slot.index):null;
   const progress=stamp==null||reduce?1:clamp((now-stamp)/480,0,1);
   ctx.fillStyle=i%2?'#2c1722':'#362026';ctx.fillRect(0,m.top,W,H);
   if(placed){
    ctx.save();ctx.beginPath();ctx.rect(0,m.top,W,H);ctx.clip();
    ctx.translate(0,m.top-150*(1-progress)**3);
    if(progress<1){ctx.fillStyle='rgba(255,145,52,'+((1-progress)*.55)+')';ctx.fillRect(0,0,W,H);}
    for(const o of m.obstacles)obstacle(o,elapsed);
    ctx.restore();
   }else{
    ctx.save();ctx.setLineDash([14,15]);ctx.strokeStyle='#b569535c';ctx.lineWidth=3;ctx.strokeRect(18,m.top+15,W-36,H-30);ctx.restore();
   }
   if(full)text(String(i+1),W*.5,m.top+H*.51,placed?'#ff987055':'#ffba778a',79);
  }
  const f=tower.finishY,inc=tower.incineratorX;
  line(0,f,W,f,'#ffd083',5);line(0,f+44,W,f+117,'#fff1df',6);
  ctx.fillStyle='#981e25';ctx.fillRect(inc-44,f+102,88,61);
  ctx.save();ctx.shadowColor='#ff6732';ctx.shadowBlur=18;
  for(let i=0;i<5;i++){
   const x=inc-24+i*12,y=f+150,h=24+i%3*8+(reduce?0:Math.sin(now*.014+i*3)*7);
   ctx.beginPath();ctx.moveTo(x-9,y);ctx.quadraticCurveTo(x-10,y-h*.54,x+3,y-h);ctx.quadraticCurveTo(x+12,y-h*.23,x+8,y);
   ctx.fillStyle=i%2?'#ff6b2e':'#ffd15a';ctx.fill();
  }
  ctx.restore();
  text('INCINERATOR',inc-53,f+151,'#fff0c8',18,'right');
  ctx.save();ctx.shadowColor='#ff983d';ctx.shadowBlur=18;
  line(0,0,0,tower.height,'#fff5df',9);line(W,0,W,tower.height,'#fff5df',9);
  ctx.restore();
  if(balls)for(const [i,p] of s.players.entries())marble(balls[i],next?.[i],factor,p);
  ctx.restore();
  if(full&&s.phase==='build')for(const [i,m] of tower.modules.entries()){
   const yy=oy+(m.top+H*.45)*scale,me=players.get(s.modules[i]?.owner);
   if(yy>100&&yy<height-20&&me&&width>600)text(me.name.slice(0,20),(width+W*scale)/2+11,yy,'#ffe4be',12,'left');
  }
  if(heat)live?.({countdown:count,complete:elapsed>=replay.durationMs,frame:balls,scores:elapsed>=replay.durationMs?replay.scores:null});
 }
 frame=requestAnimationFrame(paint);
 return {update,toggleOverview(){overview=!overview;return overview;},close(){observer.disconnect();cancelAnimationFrame(frame);}};
}
