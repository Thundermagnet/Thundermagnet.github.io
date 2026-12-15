'use strict';
// Stage lighting reacts to game cues. Coordinates are CSS pixels, not a fixed resolution.
const stageFx=(()=>{
 const canvas=document.getElementById('stageFx'),ctx=canvas?.getContext('2d');
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const colors={ready:[106,245,231],pitch:[244,114,188],open:[103,244,229],lock:[225,125,245],bid:[255,130,193],hit:[255,195,95],exact:[255,205,85],over:[249,102,101],final:[172,152,255]};
 let w=0,h=0,raf=0,last=0,shots=[],bits=[];
 const rgba=(c,a)=>'rgba('+c.join(',')+','+Math.max(0,Math.min(1,a))+')';
 function resize(){
  if(!ctx)return;
  w=innerWidth;h=innerHeight;
  const ratio=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
 }
 function stop(){cancelAnimationFrame(raf);raf=0;shots=[];bits=[];last=0;ctx?.clearRect(0,0,w,h);}
 function frame(now){
  raf=0;const dt=Math.min(38,now-(last||now))/1000;last=now;
  ctx.clearRect(0,0,w,h);
  ctx.globalCompositeOperation='lighter';
  shots=shots.filter(s=>now-s.at<s.duration);
  for(const s of shots){
   const t=Math.max(0,(now-s.at)/s.duration),fade=(1-t)**2;
   const reach=Math.hypot(w,h), radius=s.small?25+t*reach*.25:40+(1-(1-t)**2)*reach*.66;
   const glow=ctx.createRadialGradient(s.x,s.y,0,s.x,s.y,radius);
   glow.addColorStop(0,rgba(s.c,(s.small?.13:.22)*fade));glow.addColorStop(1,rgba(s.c,0));
   ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
   for(let j=0;j<(s.small?1:2);j++){
    const size=Math.max(1,radius-j*32);
    ctx.beginPath();ctx.ellipse(s.x,s.y,size,size*.72,0,0,Math.PI*2);
    ctx.strokeStyle=rgba(s.c,fade*(j?.33:.55));ctx.lineWidth=j?2:4;ctx.stroke();
    if(j===0){ctx.lineWidth=1;ctx.strokeStyle=rgba([255,247,217],fade*.85);ctx.stroke();}
   }
   if(s.rig){
    for(const side of [-1,1]){
     const x=side<0?w*.08:w*.92, sweep=(t-.5)*w*.16*side;
     const g=ctx.createLinearGradient(x,0,s.x+sweep,s.y);
     g.addColorStop(0,rgba(s.c,fade*.43));g.addColorStop(1,rgba(s.c,fade*.04));
     ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(s.x+sweep-40-t*120,s.y+h*.25);ctx.lineTo(s.x+sweep+40+t*120,s.y+h*.25);ctx.closePath();ctx.fill();
    }
   }
  }
  bits=bits.filter(p=>now-p.at<p.life);
  for(const p of bits){
   p.vy+=dt*p.gravity;p.x+=p.vx*dt;p.y+=p.vy*dt;
   if(p.x<4||p.x>w-4){p.x=Math.max(4,Math.min(w-4,p.x));p.vx*=-.72;}
   if(p.y<4||p.y>h-5){p.y=Math.max(4,Math.min(h-5,p.y));p.vy*=-.6;}
   const fade=(1-(now-p.at)/p.life)**1.25;
   ctx.strokeStyle=rgba(p.c,fade*.72);ctx.lineWidth=p.size;ctx.lineCap='round';
   ctx.beginPath();ctx.moveTo(p.x-p.vx*.04,p.y-p.vy*.04);ctx.lineTo(p.x,p.y);ctx.stroke();
   ctx.fillStyle=rgba([255,250,225],fade);ctx.fillRect(p.x-1.3,p.y-1.3,2.6,2.6);
  }
  ctx.globalCompositeOperation='source-over';
  if(shots.length||bits.length)raf=requestAnimationFrame(frame);else last=0;
 }
 function fire(kind,node){
  if(!ctx||motion.matches||document.hidden||!colors[kind])return;
  if(!w||!h)resize();
  const r=node?.getBoundingClientRect(),visible=r&&r.width&&r.height;
  const x=visible?r.left+r.width/2:w*.48,y=visible?r.top+r.height/2:h*.47;
  const small=kind==='bid'||kind==='ready',big=kind==='exact'||kind==='final',c=colors[kind], at=performance.now();
  shots.push({x,y,c,at,small,rig:!small,duration:big?1550:small?500:950});
  if(shots.length>12)shots.shift();
  const count=big?82:small?7:kind==='over'?19:32;
  for(let i=0;i<count;i++){
   const angle=kind==='over'?.18+Math.random()*2.78:Math.random()*Math.PI*2;
   const speed=Math.min(w,1600)*(big?.15+Math.random()*.62:.08+Math.random()*.27);
   bits.push({x,y,c:big&&i%5===0?[255,126,191]:c,at,life:(big?880:400)+Math.random()*(big?850:480),vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
    size:1.2+Math.random()*(big?3.5:1.8),gravity:kind==='over'?540:big?250:50});
  }
  if(bits.length>250)bits.splice(0,bits.length-250);
  canvas.dataset.lastCue=kind;
  if(!raf)raf=requestAnimationFrame(frame);
 }
 window.addEventListener('resize',resize,{passive:true});
 motion.addEventListener('change',()=>{if(motion.matches)stop();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 return {fire,stop};
})();