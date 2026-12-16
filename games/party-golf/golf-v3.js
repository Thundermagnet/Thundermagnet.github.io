'use strict';
const $=id=>document.getElementById(id), G=Golf, canvas=$('course'),ctx=canvas.getContext('2d');
const API='https://us-central1-thundermagnet-backend.cloudfunctions.net/partyGolf';
const SESSION='party-golf-seat-v1', COLORS={mint:'#62ffbe',gold:'#ffce65',flame:'#ff775e',ocean:'#54cfff',orchid:'#e6a7ff',white:'#f1fffd'};
const labels=['Smiley','Serious portrait','Surprised face','Access denied','Rotisserie chicken','Rubber chicken','Shark','Startled Possum','Grumpy Fish','Laser Lightshow'];
const avatarSrc=id=>'./avatars/ball-'+id+([8,9].includes(id)?'.svg':'.jpg');
const clean=s=>s.toUpperCase().replace(/[^A-HJ-NP-Z]/g,'').slice(0,4);
const freshKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
let session=null,room=null,me=null,layout='landing', cursor=0, roster=new Map(), pixels=new Map(), photoQueue=[],photoActive=0;
let course=null,baseCanvas=null, viewBounds=null, localShot=null,drag=null,selected=0,trail='mint',photo='',mode='',codeJob=0,photoJob=0;
let clock=0,clockReady=false,currentTimer=0,pollJob=0,noticeTimer=0,busy=false,advancing=false,advanceAt=0,waitUntil=0,overviewUntil=0, raf=0;
let width=0,height=0,zoom=1,ox=0,oy=0,dpr=1,fitCache=null,scoreboard='',lastTime=0;
const replays=new Map(), seen=new Map(), rowCache=new Map(), bursts=[];
function save(){try{if(session)sessionStorage.setItem(SESSION,JSON.stringify(session));else sessionStorage.removeItem(SESSION);}catch{}}
function say(s=''){clearTimeout(noticeTimer);$('notice').textContent=s;$('notice').hidden=!s;if(s)noticeTimer=setTimeout(()=>say(),4400);}
function show(id){layout=id; for(const name of ['landing','setup','joiner','game'])$(name).hidden=name!==id;document.body.classList.toggle('in-game',id==='game');if(id==='game'&&!raf)raf=requestAnimationFrame(draw);}
async function call(op,data={}){
 const stamp=Date.now();
 const resp=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:session?.code,token:session?.token,id:session?.id,op,...data}),cache:'no-store',signal:AbortSignal.timeout(9000)});
 const result=await resp.json();
 if(!resp.ok)throw Object.assign(new Error(result.error||'Lobby unavailable.'),{status:resp.status});
 if(typeof result.server==='number'){
  const estimate=result.server-(stamp+Date.now())/2;
  if(!clockReady||Math.abs(estimate-clock)>1000){clock=estimate;clockReady=true;}else if(Date.now()-stamp<600){clock=clock*.88+estimate*.12;}
 }
 return result;
}
const serverTime=()=>Date.now()+clock;
function viewJoin(code=''){$('code').value=clean(code);show('joiner');lookup();}
function lookup(){
 const job=++codeJob;
 photoJob++;photo='';selected=0;mode='';$('photo').value='';$('preview').hidden=true;$('cameraText').textContent='Take a selfie';
 $('selfie').hidden=$('presets').hidden=true;$('joinSubmit').disabled=true;$('code').value=clean($('code').value);
 for(const b of $('avatars').children)b.setAttribute('aria-pressed','false');
 if($('code').value.length!==4)return;
 setTimeout(async()=>{
  if(job!==codeJob||layout!=='joiner')return;
  try{const v=await call('info',{code:$('code').value});if(job!==codeJob||layout!=='joiner')return;
   mode=v.mode;$('selfie').hidden=mode!=='selfie';$('presets').hidden=mode!=='preset';say();
  }catch(e){if(job===codeJob)say(e.message);}
 },180);
}
function choices(){
 for(const [i,name] of labels.entries()){
  const b=document.createElement('button'),img=new Image();b.type='button';b.title=name;b.setAttribute('aria-label',name);b.setAttribute('aria-pressed','false');
  img.src=avatarSrc(i+1);img.alt='';img.draggable=false;b.append(img);
  b.onclick=()=>{selected=i+1;for(const v of $('avatars').children)v.setAttribute('aria-pressed',String(v===b));if(mode==='preset')$('joinSubmit').disabled=false;};
  $('avatars').append(b);
 }
 for(const [name,color] of Object.entries(COLORS)){
  const b=document.createElement('button'),s=document.createElement('i');b.type='button';b.title=name;b.setAttribute('aria-label',name+' trail');b.setAttribute('aria-pressed',String(name===trail));
  s.className='swatch';s.style.setProperty('--swatch',color);b.append(s);
  b.onclick=()=>{trail=name;for(const v of $('trails').children)v.setAttribute('aria-pressed',String(v===b));};$('trails').append(b);
 }
}
$('photo').onchange=async()=>{
 const file=$('photo').files[0],job=++photoJob;if(!file)return;
 try{
  const img=new Image(),url=URL.createObjectURL(file);img.src=url;
  try{await img.decode();}finally{URL.revokeObjectURL(url);}
  if(job!==photoJob||mode!=='selfie')return;
  const c=document.createElement('canvas');c.width=c.height=128;
  const sz=Math.min(img.naturalWidth,img.naturalHeight);c.getContext('2d').drawImage(img,(img.naturalWidth-sz)/2,(img.naturalHeight-sz)/2,sz,sz,0,0,128,128);
  photo=c.toDataURL('image/jpeg',.76);$('preview').src=photo;$('preview').hidden=false;$('cameraText').textContent='Retake selfie';$('joinSubmit').disabled=false;
 }catch{say('Could not open that photo. Try another.');}
};
function urlFor(code){const link=new URL(location.pathname,location.origin);link.searchParams.set('join',code);return link;}
function qr(code){
 const link=urlFor(code),q=qrcode(0,'M');q.addData(link.href);q.make();
 const target=$('qr'),n=q.getModuleCount(),s=5;target.width=target.height=(n+8)*s;
 const c=target.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,target.width,target.height);c.fillStyle='#000';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))c.fillRect((x+4)*s,(y+4)*s,s,s);
 $('qrLink').href=link.href;$('roomCode').textContent=code;
}
function startSession(s,r){
 session=s;save();cursor=0;roster.clear();replays.clear();seen.clear();pixels.clear();rowCache.clear();photoQueue=[];scoreboard='';localShot=null;me=null;clockReady=false;course=null;room=null;currentTimer=0;advancing=false;advanceAt=0;
 document.body.classList.toggle('player',!s.host);document.body.classList.toggle('host',s.host);
 if(s.host)qr(s.code);
 show('game');if(r)syncRoom(r);clearTimeout(pollJob);poll();
}
function exitRoom(msg=''){clearTimeout(pollJob);session=null;room=null;course=null;drag=null;busy=false;save();show('landing');say(msg);const u=new URL(location.href);u.searchParams.delete('join');history.replaceState(null,'',u);}
$('make').onclick=()=>show('setup');$('join').onclick=()=>viewJoin();for(const b of document.querySelectorAll('[data-back]'))b.onclick=()=>{++codeJob;show('landing');say();};
$('code').oninput=lookup;
$('makeForm').onsubmit=async e=>{
 e.preventDefault();if(busy)return;const form=new FormData(e.target),button=e.submitter;busy=button.disabled=true;
 try{const v=await call('make',{mode:form.get('mode'),count:Number(form.get('count')),courseVersion:3});startSession({host:true,code:v.room.code,token:v.token},v.room);}
 catch(e){say(e.message);}finally{busy=button.disabled=false;}
};
$('joinForm').onsubmit=async e=>{
 e.preventDefault();if(busy||!mode)return;busy=$('joinSubmit').disabled=true;
 try{const v=await call('join',{code:$('code').value,name:$('name').value,trail,...(mode==='preset'?{avatar:selected}:{photo})});
  startSession({host:false,code:v.room.code,id:v.id,token:v.token,localPhoto:mode==='selfie'?photo:''},v.room);
 }catch(e){say(e.message);}finally{busy=$('joinSubmit').disabled=false;}
};
$('copy').onclick=async()=>{const url=urlFor(session.code).href;try{await navigator.clipboard.writeText(url);say('Join link copied.');}catch{say(url);}};
$('start').onclick=async()=>{if(busy)return;busy=true;$('start').disabled=true;try{const v=await call('start');syncRoom(v.room);}catch(e){say(e.message);}finally{busy=false;}};
$('close').onclick=()=>$('end').showModal();$('cancelEnd').onclick=()=>$('end').close();
$('confirmEnd').onclick=async()=>{if(busy)return;busy=true;try{await call('close');$('end').close();exitRoom('Lobby closed.');}catch(e){say(e.message);}finally{busy=false;}};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{say('Fullscreen is unavailable in this browser.');}};
$('overview').onclick=()=>{overviewUntil=performance.now()+3000;};
function syncRoom(r){
 const newHole=room?.hole!==r.hole;
 if(room&&r.hole<room.hole)return;
 if(room?.stage==='final'&&r.stage!=='final')return;
 room=r;
 if(newHole||!course){if(newHole)me=null;cursor=0;replays.clear();seen.clear();bursts.length=0;localShot=null;drag=null;waitUntil=0;overviewUntil=performance.now()+2650;course=G.generate(r.seed,Math.max(0,r.hole),r.courseVersion||1);buildCourse();fitCache=null;}
 $('holeText').textContent=r.stage==='lobby'?'':('Hole '+(r.hole+1)+' / '+r.count);
 $('start').hidden=r.stage!=='lobby';
}
function picture(p){
 if(!p||(!p.avatar&&!p.hasPhoto))return null;
 const key=p.avatar?'avatar'+p.avatar:p.id;
 if(pixels.has(key))return pixels.get(key);
 if(p.avatar||p.id===session.id){
  const image=new Image();image.src=p.avatar?avatarSrc(p.avatar):session.localPhoto||'';pixels.set(key,image);return image;
 }
 if(session.host){pixels.set(key,null);photoQueue.push(p.id);fetchPhotos();}
 return null;
}
function fetchPhotos(){
 while(photoActive<4&&photoQueue.length&&session?.host){
  const id=photoQueue.shift(),current=session;photoActive++;
  call('photo',{id}).then(v=>{if(session!==current)return;const img=new Image();img.src=v.photo;pixels.set(id,img);scoreboard='';}).catch(()=>{}).finally(()=>{photoActive--;fetchPhotos();});
 }
}
function accept(p){
 if(!p)return;
 const previous=session.host?roster.get(p.id):me;
 if(previous?.shot&&p.shot&&previous.shot.at>p.shot.at)return;
 if(session.host){roster.set(p.id,p);picture(p);}else{if(!me||p.strokes>=me.strokes||me.holes.length!==p.holes.length)me=p;}
 const shot=p.shot;if(!shot||seen.get(p.id)===shot.key)return;
 const t=performance.now();
 if(serverTime()-shot.at>Math.max(2400,shot.ms+1600)){seen.set(p.id,shot.key);return;}
 let frames;try{frames=JSON.parse(shot.path);}catch{return;}
 if(!frames?.length)return;
 seen.set(p.id,shot.key);
 const pending=!session.host&&localShot?.key===shot.key;
 replays.set(p.id,{...shot,frames,start:pending?localShot.start:t,hitIndex:0});
 if(pending)localShot=null;
}
function updateScores(){
 if(!session?.host)return;
 const sorted=[...roster.values()].sort((a,b)=>(a.finished?a.total:a.total+a.strokes)-(b.finished?b.total:b.total+b.strokes)||b.holes.length-a.holes.length||a.joined-b.joined);
 const skip=sorted.length>13?Math.floor(serverTime()/5000)%Math.ceil((sorted.length-5)/8):0;
 const subset=sorted.length<=13?sorted:[...sorted.slice(0,5),...sorted.slice(5+skip*8,13+skip*8)];
 const v=subset.map(p=>[p.id,p.strokes,p.finished,p.total,picture(p)?.src||''].join(':')).join('|')+'#'+room.hole;
 if(v===scoreboard)return;
 scoreboard=v;
 for(const [id,row] of rowCache){if(!subset.some(p=>p.id===id)){row.remove();rowCache.delete(id);}}
 for(const p of subset){
  let row=rowCache.get(p.id);
  if(!row){row=document.createElement('div');row.className='seat';for(let i=0;i<4;i++)row.append(document.createElement(i===1?'img':i===3?'strong':'span'));row.children[1].className='avatar';row.children[1].alt='';row.children[2].className='playerName';rowCache.set(p.id,row);}
  row.children[0].textContent=sorted.indexOf(p)+1;const pic=picture(p);row.children[1].hidden=!pic?.src;if(pic?.src&&row.children[1].src!==pic.src)row.children[1].src=pic.src;
  row.children[2].textContent=p.name;row.children[3].textContent=room.stage==='lobby'?'':room.stage==='final'?String(p.total):p.finished?p.total+' ✓':p.total+' + '+p.strokes;
  $('leaders').append(row);
 }
}
async function poll(){
 const s=session;if(!s)return;
 try{
  const v=await call('state',{since:cursor,hole:room?.hole});
  if(s!==session)return;
  if(room&&v.room.hole<room.hole)return;
  syncRoom(v.room);
  if(s.host){if(v.full)roster.clear();for(const p of v.players)accept(p);cursor=v.since;$('start').disabled=busy||roster.size===0;updateScores();maybeAdvance();}
  else accept(v.me);
 }catch(e){if(s!==session)return;if([401,403,404].includes(e.status)){exitRoom(e.message);return;}}
 finally{if(s===session){clearTimeout(pollJob);pollJob=setTimeout(poll,s.host&&room?.stage==='play'?630:room?.stage==='play'?1100:1450);}}
}
async function maybeAdvance(){
 if(!session?.host||advancing||room?.stage!=='play'||performance.now()<advanceAt)return;
 const t=serverTime(), all=roster.size>0&&[...roster.values()].every(p=>p.finished&&!replays.has(p.id));
 if(!all&&t<room.deadline+2500)return;
 advancing=true;advanceAt=performance.now()+1250;
 const current=session;
 try{const v=await call('advance',{hole:room.hole});if(current===session)syncRoom(v.room);}catch{}finally{advancing=false;}
}
function buildCourse(){
 const b=document.createElement('canvas'),quality=2;b.width=G.W*quality;b.height=G.H*quality;
 const c=b.getContext('2d');c.scale(quality,quality);
 const greens=[['#4a932e','#4f992f','#356f27'],['#418b2c','#478f2e','#2d6825'],['#498c27','#508f2a','#356920'],['#438c34','#488f38','#30692c']][course.tone];
 const xs=course.cells.map(x=>x[0]),ys=course.cells.map(x=>x[1]);viewBounds={l:Math.min(...xs)*G.U-16,r:(Math.max(...xs)+1)*G.U+16,t:Math.min(...ys)*G.U-15,b:(Math.max(...ys)+1)*G.U+15};
 const walls=new Path2D();
 for(const loop of G.boundaries(course)){
  walls.moveTo(...loop[0]);
  for(const point of loop.slice(1))walls.lineTo(...point);
  walls.closePath();
 }
 c.save();c.clip(walls,'evenodd');
 for(const [x,y] of course.cells){c.fillStyle=greens[y%2];c.fillRect(x*G.U,y*G.U,G.U,G.U);}
 // Texture is baked once into the backdrop, not redrawn every frame.
 const rng=(()=>{let seed=course.seed^123456;return()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;})();
 for(let i=0;i<6500;i++){const x=rng()*G.W,y=rng()*G.H;c.fillStyle=i%3===0?'#c8e58719':'#23401f1a';c.fillRect(x,y,.9+rng()*1.5,.8+rng()*2);}
 for(const ramp of course.ramps||[]){
  c.save();
  const horizontal=ramp.axis==='x';
  c.translate(ramp.x+(horizontal?ramp.w:0),ramp.y);
  if(horizontal)c.rotate(Math.PI/2);
  const w=horizontal?ramp.h:ramp.w,h=horizontal?ramp.w:ramp.h,down=horizontal?-ramp.down:ramp.down;
  const shade=c.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,down>0?'#b0d86388':'#214f13a2');
  shade.addColorStop(.52,'#609f2225');
  shade.addColorStop(1,down>0?'#214f13a2':'#b0d86388');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
  c.fillStyle='#b9e37c70';c.fillRect(0,down>0?0:h-1,w,1);
  c.fillStyle='#244b2b5c';c.fillRect(0,down>0?h-1:0,w,1);
  c.strokeStyle='#e8ffb790';c.lineWidth=2;c.lineJoin='round';c.lineCap='round';
  for(let y=h/2-(h>75?17:0);y<h-18;y+=34){
   for(const p of (w>75?[.27,.5,.73]:[.5])){
    const x=w*p;c.beginPath();c.moveTo(x-7,y-4*down);c.lineTo(x,y+3*down);c.lineTo(x+7,y-4*down);c.stroke();
   }
  }
  c.restore();
 }
 c.restore();
 // Trace each joined perimeter as a single path. Corner joins never overlap.
 c.lineJoin='round';c.lineCap='round';
 c.save();c.translate(0,3);c.strokeStyle='#092611dd';c.lineWidth=13;c.stroke(walls);c.restore();
 c.strokeStyle='#9fae8a';c.lineWidth=10;c.stroke(walls);
 c.strokeStyle='#f1f2d9';c.lineWidth=6;c.stroke(walls);
 c.strokeStyle='#fffce6';c.lineWidth=2;c.stroke(walls);
 const [tx,ty]=course.tee;c.strokeStyle='#ddffc598';c.lineWidth=2;c.setLineDash([4,5]);c.beginPath();c.arc(tx,ty,20,0,Math.PI*2);c.stroke();c.setLineDash([]);
 const [x,y]=course.cup;c.fillStyle='#112a17';c.beginPath();c.ellipse(x,y,18,17,0,0,7);c.fill();c.lineWidth=3;c.strokeStyle='#f3ffd9';c.stroke();
 c.strokeStyle='#fff7d1';c.lineWidth=2;c.beginPath();c.moveTo(x+13,y-5);c.lineTo(x+13,y-40);c.stroke();c.fillStyle='#ffd67f';c.beginPath();c.moveTo(x+13,y-40);c.lineTo(x+37,y-33);c.lineTo(x+13,y-25);c.fill();
 baseCanvas=b;
}
function setWorld(time,focus){
 const rect=canvas.getBoundingClientRect();if(rect.width<5||rect.height<5)return false;
 const ratio=Math.min(devicePixelRatio||1,2);if(rect.width!==width||rect.height!==height||dpr!==ratio){width=rect.width;height=rect.height;dpr=ratio;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);fitCache=null;}
 const bounds=viewBounds, z=Math.min((width-14)/(bounds.r-bounds.l),(height-14)/(bounds.b-bounds.t));
 const cx=(bounds.r+bounds.l)/2,cy=(bounds.b+bounds.t)/2,baseX=width/2-cx*z,baseY=height/2-cy*z;
 let target=[z,baseX,baseY];
 if(!session.host&&focus&&room.stage==='play'&&width<=850&&time>overviewUntil&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const zz=Math.max(z,Math.min(1.25,z*1.8)), clampX=G.clamp(width/2-focus[0]*zz,Math.min(baseX,width-bounds.r*zz-7),Math.max(baseX,7-bounds.l*zz)), clampY=G.clamp(height/2-focus[1]*zz,Math.min(baseY,height-bounds.b*zz-7),Math.max(baseY,7-bounds.t*zz));
  target=[zz,clampX,clampY];
 }
 if(!fitCache){[zoom,ox,oy]=target;fitCache=true;}
 if(!drag){const k=1-Math.exp(-Math.min(40,time-lastTime)/75);zoom+=(target[0]-zoom)*k;ox+=(target[1]-ox)*k;oy+=(target[2]-oy)*k;}
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);ctx.translate(ox,oy);ctx.scale(zoom,zoom);return true;
}
function replay(p,time){
 const a=p.id===session.id&&localShot?localShot:replays.get(p.id);
 if(!a)return {xy:p.pos||course.tee,playing:false};
 const f=a.frames,t=Math.max(0,time-a.start)*.12,end=f.at(-1)[2],dtime=(time-a.start);
 if(t>=end&&dtime>Math.max(a.ms,420)+170){if(a!==localShot)replays.delete(p.id);return {xy:[f.at(-1)[0],f.at(-1)[1]],playing:false};}
 let j=0;while(j+1<f.length&&f[j+1][2]<=t)j++;
 const n=f[Math.min(j+1,f.length-1)],v=f[j],pct=G.clamp((t-v[2])/Math.max(1,n[2]-v[2]),0,1);
 while(a.hitIndex<j){const particle=f[++a.hitIndex];if(particle[3]&&particle[3]!=='slide'){if(bursts.length>=120)bursts.shift();bursts.push({x:particle[0],y:particle[1],t:time,c:particle[3]==='cup'?'#ffdf74':COLORS[p.trail],cup:particle[3]==='cup'});}}
 return {xy:[v[0]+(n[0]-v[0])*pct,v[1]+(n[1]-v[1])*pct],f,j,playing:true,sunk:a.sunk&&t>=end};
}
function obstacleDraw(o,t){
 if(o.type==='bumper'){
  const {x,y,r}=o, top=y-12, ry=r*.82;
  const shadow=ctx.createRadialGradient(x+5,y+9,r*.3,x+5,y+9,r*1.48);shadow.addColorStop(0,'#14260b99');shadow.addColorStop(1,'#14260b00');
  ctx.fillStyle=shadow;ctx.beginPath();ctx.ellipse(x+5,y+9,r*1.55,r*1.23,0,0,7);ctx.fill();
  const base=ctx.createLinearGradient(x-r,0,x+r,0);base.addColorStop(0,'#205949');base.addColorStop(.32,'#4a9877');base.addColorStop(.67,'#20584a');base.addColorStop(1,'#123e32');
  ctx.fillStyle=base;ctx.fillRect(x-r,top,r*2,12);ctx.beginPath();ctx.ellipse(x,y,r,ry,0,0,7);ctx.fill();
  ctx.beginPath();ctx.ellipse(x,y,r,ry,0,0,Math.PI);ctx.strokeStyle='#c69a46';ctx.lineWidth=2;ctx.stroke();
  const lid=ctx.createLinearGradient(x-r,top-r,x+r,top+r);lid.addColorStop(0,'#d8ffe8');lid.addColorStop(.43,'#76ae92');lid.addColorStop(1,'#3d866c');
  ctx.fillStyle=lid;ctx.beginPath();ctx.ellipse(x,top,r,ry,0,0,7);ctx.fill();ctx.strokeStyle='#edffe4';ctx.lineWidth=1.5;ctx.stroke();
  const cap=ctx.createRadialGradient(x-r*.25,top-r*.2,1,x,top,r*.74);cap.addColorStop(0,'#b8efd0');cap.addColorStop(.46,'#50ac82');cap.addColorStop(1,'#26674d');
  ctx.fillStyle=cap;ctx.beginPath();ctx.ellipse(x,top-1,r*.66,ry*.64,0,0,7);ctx.fill();ctx.strokeStyle='#f4d47d';ctx.lineWidth=2.5;ctx.stroke();
 }else if(o.type==='slide'){
  ctx.fillStyle='#062f4a';ctx.fillRect(o.x-o.w/2-3,o.y-o.h/2-3,o.w+6,o.h+6);
  ctx.fillStyle='#237db5';ctx.fillRect(o.x-o.w/2,o.y-o.h/2,o.w,o.h);
  ctx.lineWidth=3;ctx.strokeStyle='#80dcfb';for(let j=-1;j<=1;j++){const yy=o.y+j*20+5;ctx.beginPath();ctx.moveTo(o.x-10,yy);ctx.lineTo(o.x,yy-8);ctx.lineTo(o.x+10,yy);ctx.stroke();}
 }else{
  const a=G.findAngle(o,t);ctx.save();ctx.translate(o.x,o.y);ctx.fillStyle='#5b3b81';ctx.beginPath();ctx.arc(0,0,11,0,7);ctx.fill();
  ctx.rotate(a);ctx.lineCap='round';ctx.lineWidth=10;ctx.strokeStyle='#e5beff';ctx.beginPath();ctx.moveTo(-o.r,0);ctx.lineTo(o.r,0);ctx.stroke();ctx.lineWidth=3;ctx.strokeStyle='#945eea';ctx.stroke();ctx.fillStyle='#703ca8';ctx.beginPath();ctx.arc(0,0,7,0,7);ctx.fill();ctx.restore();
 }
}
function drawBall(p,info){
 const [x,y]=info.xy,color=COLORS[p.trail]||COLORS.mint;
 if(info.playing&&info.j>0){const start=Math.max(0,info.j-9);
  for(let k=start;k<=info.j;k++){const a=info.f[k],b=k<info.j?info.f[k+1]:info.xy;
   ctx.globalAlpha=.08+.61*(k-start+1)/(info.j-start+1);ctx.lineWidth=2+6*(k-start+1)/(info.j-start+1);ctx.lineCap='round';ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}
  ctx.globalAlpha=1;
 }
 if(info.sunk)return;
 ctx.fillStyle='#00211d9e';ctx.beginPath();ctx.arc(x+1,y+4,12,0,7);ctx.fill();
 ctx.save();ctx.beginPath();ctx.arc(x,y,10.5,0,7);ctx.clip();ctx.fillStyle=color;ctx.fillRect(x-12,y-12,24,24);
 const img=picture(p);if(img?.complete&&img.naturalWidth)ctx.drawImage(img,x-11,y-11,22,22);ctx.restore();
 ctx.lineWidth=2;ctx.strokeStyle=color;ctx.beginPath();ctx.arc(x,y,10.5,0,7);ctx.stroke();
 if(info.playing&&session.host){ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#092620';ctx.strokeText(p.name,x,y-15,115);ctx.fillStyle='#fff';ctx.fillText(p.name,x,y-15,115);}
}
function hud(time,remaining){
 if(time-currentTimer<100)return;currentTimer=time;
 if(room.stage==='lobby')$('remaining').textContent=session.host?roster.size+' joined':'Waiting for host';
 else if(room.stage==='final')$('remaining').textContent='Final';
 else if(session.host)$('remaining').textContent=[...roster.values()].filter(p=>p.finished).length+'/'+roster.size+' finished · '+Math.max(0,Math.ceil(remaining/1000))+'s';
 else $('remaining').textContent=Math.max(0,Math.ceil(remaining/1000))+'s';
 let text='';
 if(room.stage==='lobby'&&!session.host)text='Waiting for host';
 else if(room.stage==='final'){
  if(session.host){const best=Math.min(...[...roster.values()].map(p=>p.total));const winners=[...roster.values()].filter(p=>p.total===best);text=winners.length===1?winners[0].name+' wins':winners.length>1?'Tie · '+best+' strokes':'Final scores';}
  else text=me?me.total+' strokes':'Finished';
 }else if(room.stage==='play'&&serverTime()<room.start)text='Hole '+(room.hole+1);
 else if(room.stage==='play'&&!session.host&&me?.finished&&!replays.has(me.id))text=me.shot?.sunk?'Holed in '+me.strokes:'Hole finished';
 if(text!==$('roundMessage').textContent)$('roundMessage').textContent=text;$('roundMessage').hidden=!text;
 if(!session.host){$('strokeText').textContent=room.stage==='play'?'Strokes: '+(me?.strokes||0):'';$('hint').textContent=room.stage!=='play'?'':me?.finished?'Total: '+me.total:localShot||replays.size?'Rolling…':'Pull back to putt';}
 if(session.host){updateScores();maybeAdvance();}
}
function draw(time){
 raf=0;if(layout!=='game'||!session)return;raf=requestAnimationFrame(draw);if(!course||!room)return;
 const t=serverTime(),remain=room.deadline-t, focus=!session.host&&me?replay(me,time).xy:null;
 if(!setWorld(time,focus))return;lastTime=time;
 ctx.drawImage(baseCanvas,0,0,G.W,G.H);
 for(const o of course.obstacles)obstacleDraw(o,Math.max(0,(t-room.start)/1000));
 const active=room.stage==='play'?(session.host?[...roster.values()]:me?[me]:[]):[];
 const drawn=active.map(p=>({p,a:replay(p,time)})).sort((a,b)=>Number(a.a.playing)-Number(b.a.playing));
 for(const {p,a} of drawn){if(!p.finished||a.playing)drawBall(p,a);}
 for(let i=bursts.length-1;i>=0;i--){const b=bursts[i],ratio=(time-b.t)/420;if(ratio>=1){bursts.splice(i,1);continue;}ctx.beginPath();ctx.arc(b.x,b.y,9+ratio*(b.cup?41:23),0,7);ctx.strokeStyle=b.c||'#fff';ctx.lineWidth=b.cup?4:2;ctx.globalAlpha=(1-ratio)*.86;ctx.stroke();}ctx.globalAlpha=1;
 if(drag){const [x,y]=drag.ball;const p=vector(drag);const sz=Math.hypot(p.dx,p.dy);if(sz>.02){
  ctx.strokeStyle='#f4ffdf';ctx.lineWidth=2.5;ctx.setLineDash([4,5]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+p.dx*88,y+p.dy*88);ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle=COLORS[me?.trail]||COLORS.mint;ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,17,-Math.PI/2,-Math.PI/2+Math.min(1,sz)*Math.PI*2);ctx.stroke();
 }}
 hud(time,remain);
}
const vector=d=>{const x=d.x0-d.x1,y=d.y0-d.y1,m=Math.hypot(x,y),k=m?Math.min(1,m/112)/m:0;return {dx:x*k,dy:y*k};};
function releaseDrag(){drag=null;$('meter').firstElementChild.style.transform='scaleX(0)';}
canvas.onpointerdown=e=>{
 if(!session||session.host||room?.stage!=='play'||serverTime()<room.start||serverTime()>=room.deadline||!me||me.finished||localShot||replays.has(me.id)||performance.now()<waitUntil||drag||e.button!==0)return;
 const rect=canvas.getBoundingClientRect(),p=me.pos||course.tee;
 if(Math.hypot(e.clientX-rect.left-(p[0]*zoom+ox),e.clientY-rect.top-(p[1]*zoom+oy))>Math.max(31,zoom*24))return;
 e.preventDefault();canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x0:e.clientX,y0:e.clientY,x1:e.clientX,y1:e.clientY,ball:p};
};
canvas.onpointermove=e=>{if(drag?.id!==e.pointerId)return;drag.x1=e.clientX;drag.y1=e.clientY;const v=vector(drag);$('meter').firstElementChild.style.transform='scaleX('+Math.hypot(v.dx,v.dy)+')';};
canvas.onpointercancel=e=>{if(drag?.id===e.pointerId)releaseDrag();};canvas.onlostpointercapture=canvas.onpointercancel;
canvas.onpointerup=async e=>{
 if(drag?.id!==e.pointerId)return;drag.x1=e.clientX;drag.y1=e.clientY;const {dx,dy}=vector(drag),start=drag.ball;releaseDrag();
 if(Math.hypot(dx,dy)<.035)return;
 const key=freshKey(),hole=room.hole,s=session,shot=G.simulate(course,start,dx,dy,Math.max(0,(serverTime()-room.start)/1000));
 localShot={...shot,key,frames:shot.path,start:performance.now(),hitIndex:0};waitUntil=performance.now()+850;
 try{let v;const data={hole,shotId:key,dx,dy};try{v=await call('shot',data);}catch(e){if(e.status&&e.status<500)throw e;v=await call('shot',data);}
  if(s===session&&room.hole===hole){syncRoom(v.room);accept(v.me);waitUntil=Math.max(waitUntil,performance.now()+90);}
 }catch(e){if(s===session){localShot=null;say(e.message);}}
};
choices();
const query=clean(new URL(location.href).searchParams.get('join')||'');
let saved;try{saved=JSON.parse(sessionStorage.getItem(SESSION));}catch{}
if(saved?.token&&(!query||saved.code===query)&&!(saved.host&&query))startSession(saved);
else if(query)viewJoin(query);
