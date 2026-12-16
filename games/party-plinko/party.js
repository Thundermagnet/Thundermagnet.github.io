'use strict';
const P=PartyMotion,$=id=>document.getElementById(id);
const colors=['#ff9b46','#65eaff','#97ff8b','#eca0ff','#ff73a8','#ffee6b','#6193ff','#ff675f','#6fffd1','#af94ff','#ffc59d','#fff8e7'];
const idKey='party-plinko-session-v1', panels=['home','hostsetup','joinview','host','player'];
let session,view='home',imageData='',photoJob=0, polling, failures=0, locked=false, pendingDrop=null, aimX=P.W/2, hosts=[], pixels=new Map(), fetching=new Set(), revealed=new Set(), seen=new Set(), fx=[], balls=[], players=new Map(), scoreText='', paintAt=0, nowState=false, raf=0;
let phoneVersion='',phoneSize=0;const phoneRows=new Map();let boxState=null,serverDelta=0,bursts=[],currentRound=0,afterShot=0;const goldTrails=new Map(),TRAIL_LIFETIME=420;
const query=new URL(location.href).searchParams.get('join');
function joinURL(code){const url=new URL(location.pathname,location.origin);url.searchParams.set('join',code);return url;}
function drawLobbyQr(code){
 const c=$('lobbyQr'), link=$('lobbyQrLink');
 link.hidden=true;
 if(typeof qrcode!=='function')return;
 const url=joinURL(code), qr=qrcode(0,'M');qr.addData(url.href);qr.make();
 const n=qr.getModuleCount(),scale=5,quiet=4;
 c.width=c.height=(n+2*quiet)*scale;
 const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#000';
 for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(qr.isDark(r,col))ctx.fillRect((col+quiet)*scale,(r+quiet)*scale,scale,scale);
 link.href=url.href;link.hidden=false;
}
const cleanCode=s=>s.toUpperCase().replace(/[^A-HJ-NP-Z]/g,'').slice(0,4);
const say=t=>{if($('notice').textContent!==t)$('notice').textContent=t;};
function show(which){view=which;document.body.classList.toggle('host-view',which==='host');for(const name of panels)$(name).hidden=name!==which;$('lobbyTitle').hidden=which!=='host'&&which!=='player';if(which!=='host')resetPointer();}
async function call(op,extra={}){
 const r=await fetch('https://us-central1-thundermagnet-backend.cloudfunctions.net/partyPlinko',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,code:session?.code,token:session?.token,...extra}),cache:'no-store',signal:AbortSignal.timeout(10000)});
 const data=await r.json();if(!r.ok)throw Object.assign(new Error(data.error||'Could not reach the lobby.'),{status:r.status});return data;
}
const presetNames=['Smiley','Serious portrait','Surprised face','Access denied','Rotisserie chicken','Rubber chicken','Shark','Startled Possum','Grumpy Fish','Laser Lightshow'];
const presetURL=id=>Number.isInteger(id)&&id>=1&&id<=presetNames.length?'./avatars/ball-'+id+(id===8||id===9?'.svg':'.jpg'):null;
let imageChoiceMode='',joinMode='',selectedAvatar=0,joinLookup=0,lookupTimer,joining=false;
function clearJoinImage(){
 photoJob++;imageData='';selectedAvatar=0;
 $('photo').value='';$('preview').removeAttribute('src');$('preview').hidden=true;$('cameraLabel').textContent='Take a selfie';
 for(const option of $('avatarGrid').children)option.setAttribute('aria-pressed','false');
}
function setJoinMode(mode){
 joinMode=mode;imageChoiceMode=mode;
 $('selfieControls').hidden=mode!=='selfie';$('presetControls').hidden=mode!=='preset';if(mode==='preset')loadAvatarGrid();
 $('formButton').disabled=!mode||joining;
}
function checkJoinCode(immediate=false){
 clearTimeout(lookupTimer);const lookup=++joinLookup,code=cleanCode($('code').value);
 clearJoinImage();setJoinMode('');say('');
 if(code.length!==4)return;
 const check=async()=>{
  if(view!=='joinview'||lookup!==joinLookup)return;
  say('Checking lobby...');
  try{
   const result=await call('join-info',{code});
   if(view!=='joinview'||lookup!==joinLookup)return;
   if(result.imageMode!=='selfie'&&result.imageMode!=='preset')throw Error('Could not load the lobby’s image options.');
   setJoinMode(result.imageMode);say('');
  }catch(error){if(view==='joinview'&&lookup===joinLookup)say(error.message);}
 };
 if(immediate)check();else lookupTimer=setTimeout(check,230);
}
for(const [i,name] of presetNames.entries()){
 const n=i+1,button=document.createElement('button'),pic=document.createElement('img');
 button.type='button';button.className='avatar-option';button.setAttribute('aria-label',name);button.setAttribute('aria-pressed','false');button.title=name;
 pic.alt='';pic.draggable=false;button.append(pic);
 button.onclick=()=>{if(imageChoiceMode!=='preset'||joining||$('savePlayerImage').disabled)return;selectedAvatar=n;for(const option of $('avatarGrid').children)option.setAttribute('aria-pressed',String(option===button));say('');};
 $('avatarGrid').append(button);
 button.dataset.src=presetURL(n);
}
function loadAvatarGrid(){for(const button of $('avatarGrid').children){const img=button.firstElementChild;if(!img.hasAttribute('src'))img.src=button.dataset.src;}}
function positionImageChoice(slot){const parent=$(slot);parent.append($('selfieControls'),$('presetControls'));}
function playerImageChoice(ready){
 if(!session||session.host)return;
 const mode=session.imageMode??'selfie';
 session.imageReady=ready;
 if(!ready&&($('playerImageForm').hidden||imageChoiceMode!==mode)){
  clearJoinImage();positionImageChoice('playerImageSlot');setJoinMode(mode);
 }
 if(ready&&!$('playerImageForm').hidden){clearJoinImage();positionImageChoice('joinImageSlot');setJoinMode('');}
 $('playerImageForm').hidden=ready;$('dropControls').hidden=!ready;
}
function joinView(code=''){positionImageChoice('joinImageSlot');show('joinview');$('code').value=cleanCode(code);checkJoinCode(true);(code?$('name'):$('code')).focus();}
function start(s){resetPhoneScores();photoRevision.clear();bumperFlares.clear();session=s;currentRound=s.round??0;afterShot=0;goldTrails.clear();boxState=null;bursts=[];applyPreferences(s);sessionStorage.setItem(idKey,JSON.stringify(s));failures=0;nowState=false;scoreText='';hosts=[];players.clear();seen.clear();revealed.clear();pixels.clear();fetching.clear();balls=[];fx=[];pendingDrop=null;
 if(s.host){$('room').textContent=s.code;drawLobbyQr(s.code);resetRankings();$('empty').hidden=false;$('closeBox').open=false;show('host');if(matchMedia('(hover: hover) and (pointer: fine)').matches)armIdle();paintAt=-Infinity;raf=requestAnimationFrame(renderHost);}
 else{show('player');playerImageChoice(s.imageReady??true);setAim(P.W/2);$('you').textContent=s.name||'Your drops';updateLeft(s.left??(s.maxShots??3),s.maxShots);$('yourScore').textContent='';}
 poll();
}
function leave(message=''){resetPhoneScores();photoRevision.clear();bumperFlares.clear();if($('settingsDialog').open)$('settingsDialog').close();clearTimeout(polling);cancelAnimationFrame(raf);session=undefined;sessionStorage.removeItem(idKey);
 clearTimeout(idleTimer);resetPointer();goldTrails.clear();seen.clear();revealed.clear();pixels.clear();fetching.clear();players.clear();
 balls=[];fx=[];bursts=[];boxState=null;hosts=[];lastDrops=[];pendingDrop=null;locked=false;imageData='';photoJob++;scoreText='';
 resetRankings();$('empty').hidden=false;$('room').textContent='';$('you').textContent='';$('left').textContent='';$('yourScore').textContent='';
 clearJoinImage();positionImageChoice('joinImageSlot');setJoinMode('');$('playerImageForm').hidden=true;$('dropControls').hidden=false;
 $('lobbyQrLink').removeAttribute('href');$('lobbyQrLink').hidden=true;$('lobbyQr').width=0;
 $('lobbyTitle').textContent='';if(document.body.dataset.theme)delete document.body.dataset.theme;
 hostArena=null;g.clearRect(0,0,P.W,P.H);
 history.replaceState(null,'',location.pathname);show('home');say(message);}
function updateLeft(n,max=session?.maxShots??3){if(!session)return;session.left=n;session.maxShots=max;$('left').textContent=max===0?'Unlimited shots':n+' / '+max+' left';$('drop').disabled=session.imageReady===false||locked||(max!==0&&n===0);$('drop').textContent=max!==0&&n===0?'All balls dropped':pendingDrop&&!locked?'Retry last drop':'Drop ball';if($('lane').disabled!==!!pendingDrop)$('lane').disabled=!!pendingDrop;}
const photoRevision=new Map(),bumperFlares=new Map();
async function photoFor(id,s){
 const person=players.get(id),revision=person?.imageRevision,mode=s.imageMode;
 if(revision===undefined||pixels.has(id)||fetching.has(id))return;fetching.add(id);
 try{const url=s.imageMode==='preset'?presetURL(players.get(id)?.avatarId):(await call('photo',{player:id})).photo;if(session!==s||!url)return;const pic=new Image();pic.src=url;await pic.decode();if(session===s&&s.imageMode===mode&&players.get(id)?.imageRevision===revision){pixels.set(id,pic);rankingPhoto(id);}}
 catch{}finally{if(session===s)fetching.delete(id);}
}

const rankingRows=new Map(), rankingFlights=new Set();
let rankingLeader=null,rankingOrder='';
function resetRankings(){
 for(const flight of rankingFlights){flight.anim.cancel();flight.el.remove();}
 rankingFlights.clear();
 for(const entry of rankingRows.values()){cancelAnimationFrame(entry.ticker);entry.row.getAnimations({subtree:true}).forEach(a=>a.cancel());}
 rankingRows.clear();rankingLeader=null;rankingOrder='';$('scores').replaceChildren();
}
function invalidateImage(id){
 pixels.delete(id);const row=rankingRows.get(id);if(row){row.photo.hidden=true;row.photo.removeAttribute('src');}
}
function rankingPhoto(id){
 const entry=rankingRows.get(id),pic=pixels.get(id);
 if(entry&&pic&&entry.photo.src!==pic.src){entry.photo.src=pic.src;entry.photo.hidden=false;}
}
function makeRankingRow(p){
 const row=document.createElement('li'), rank=document.createElement('span'), face=document.createElement('span'),
   photo=document.createElement('img'), crown=document.createElement('span'), name=document.createElement('span'), score=document.createElement('b');
 row.className='rank-row';row.dataset.player=p.id;
 row.style.setProperty('--ball-tint',colors[p.color]||colors[0]);
 rank.className='rank-number';rank.setAttribute('aria-hidden','true');
 face.className='rank-ball';photo.alt='';photo.hidden=true;photo.draggable=false;
 crown.className='rank-crown';crown.textContent='♛';crown.hidden=true;crown.setAttribute('aria-hidden','true');
 name.className='rank-name';name.textContent=p.name;
 score.className='rank-score';
 face.append(photo,crown);row.append(rank,face,name,score);
 const entry={row,rank,face,photo,crown,name,score,target:null,display:0,ticker:0,shift:null,flash:null};
 rankingRows.set(p.id,entry);rankingPhoto(p.id);return entry;
}
function rankTotal(entry,total,animate){
 if(entry.target===total)return;
 cancelAnimationFrame(entry.ticker);
 const from=entry.display;entry.target=total;
 const draw=n=>{entry.display=n;entry.score.textContent=n.toLocaleString();};
 if(!animate||reducedMotion.matches||total<=from){draw(total);return;}
 const start=performance.now()+125;
 const tick=t=>{
   const q=Math.min(1,Math.max(0,(t-start)/380));
   draw(Math.round(from+(total-from)*(1-(1-q)**3)));
   if(q<1)entry.ticker=requestAnimationFrame(tick);
 };
 entry.ticker=requestAnimationFrame(tick);
}
function rankCenter(el){
 const r=el.getBoundingClientRect();
 return {x:r.left+r.width/2,y:r.top+r.height/2};
}
function rankVisible(el){
 const a=el.getBoundingClientRect(),b=$('scores').getBoundingClientRect();
 return a.bottom>b.top&&a.top<b.bottom&&a.right>0&&a.left<innerWidth&&a.bottom>0&&a.top<innerHeight;
}
function rankFly(text,kind,from,to){
 if(reducedMotion.matches||typeof Element.prototype.animate!=='function')return;
 const el=document.createElement('span');el.setAttribute('aria-hidden','true');
 el.className='rank-flight '+kind;el.textContent=text;el.style.left=from.x+'px';el.style.top=from.y+'px';
 document.body.append(el);
 const dx=to.x-from.x,dy=to.y-from.y;
 const anim=el.animate([
  {transform:'translate(-50%,-50%) scale(.78)',opacity:.9},
  {transform:'translate(calc(-50% + '+(dx*.50)+'px),calc(-50% + '+(dy*.42-32)+'px)) scale(1.12)',opacity:1,offset:.52},
  {transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) scale(.68)',opacity:.16}
 ],{duration:kind==='crown-flight'?430:390,easing:'cubic-bezier(.18,.62,.35,1)'});
 const record={anim,el};rankingFlights.add(record);
 const done=()=>{el.remove();rankingFlights.delete(record);};anim.finished.then(done,done);
}
function addRows(list,landings=[]){
 $('empty').hidden=list.length>0;
 const oldLeader=rankingLeader,animate=landings.length>0&&!reducedMotion.matches;
 const landingByPlayer=new Map();
 for(const l of landings){
  const group=landingByPlayer.get(l.pid)||[];group.push(l);landingByPlayer.set(l.pid,group);
 }
 const ranked=[...list].sort((a,b)=>b.score-a.score||Number(b.id===oldLeader)-Number(a.id===oldLeader));
 {
  const ids=new Set(ranked.map(p=>p.id));
  for(const [id,entry] of rankingRows)if(!ids.has(id)){cancelAnimationFrame(entry.ticker);entry.row.remove();rankingRows.delete(id);}
 }
 const order=ranked.map(p=>p.id).join(','), moves=rankingOrder!==order;
 const before=new Map();
 if(moves&&animate)for(const [id,e] of rankingRows)before.set(id,e.row.getBoundingClientRect().top);
 const old=rankingRows.get(oldLeader);
 const from=animate&&old&&rankVisible(old.row)?rankCenter(old.crown):null;
 rankingLeader=ranked[0]?.score>0?ranked[0].id:null;
 const holder=$('scores'), entries=ranked.map(p=>rankingRows.get(p.id)||makeRankingRow(p)), anchors=new Map();
 if(moves){
  for(const e of entries)e.shift?.cancel();
  entries.forEach((e,i)=>{if(holder.children[i]!==e.row)holder.insertBefore(e.row,holder.children[i]||null);});
  rankingOrder=order;
  if(animate)for(const [i,e] of entries.entries()){
   const top=before.get(ranked[i].id),dy=top-e.row.getBoundingClientRect().top;
   if(Number.isFinite(dy)&&Math.abs(dy)>1){anchors.set(e,{score:rankCenter(e.score)});e.shift=e.row.animate([{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],{duration:460,easing:'cubic-bezier(.2,.8,.22,1)'});}
  }
 }
 for(const [i,p] of ranked.entries()){
  const e=entries[i], batch=landingByPlayer.get(p.id);
  const rank=String(i+1);if(e.rank.textContent!==rank)e.rank.textContent=rank;
  e.crown.hidden=p.id!==rankingLeader;
  e.row.classList.toggle('rank-leader',p.id===rankingLeader);
  rankTotal(e,p.score,animate&&!!batch);
  if(!batch)continue;
  const jackpot=batch.some(l=>l.jackpot);
  if(animate){
   e.flash?.cancel();
   e.flash=e.face.animate([{boxShadow:'0 0 0 0 '+(jackpot?'#ffd878':'var(--ball-tint)'),filter:'brightness(1.08)'},{boxShadow:'0 0 '+(jackpot?'24':'13')+'px 5px '+(jackpot?'#ffd878':'var(--ball-tint)'),offset:.3},{boxShadow:'0 0 0 0 transparent',filter:'brightness(1)'}],{duration:jackpot?650:420,easing:'ease-out'});
   if(jackpot)e.row.animate([{backgroundColor:'#f4bd4d88'},{backgroundColor:'transparent'}],{duration:620,easing:'ease-out'});
   if(rankVisible(e.row)){
    const to=anchors.get(e)?.score||rankCenter(e.score);
    for(const l of batch)rankFly('+'+l.points.toLocaleString(),jackpot?'jackpot-flight':'points-flight',l.from,to);
   }
  }
 }
 if(animate&&rankingLeader&&rankingLeader!==oldLeader){
  const e=rankingRows.get(rankingLeader);
  if(rankVisible(e.row)){
   const to=rankCenter(e.crown);
   const offset=anchors.get(e);if(offset)to.y+=offset.score.y-rankCenter(e.score).y;
   if(from){rankFly('♛','crown-flight',from,to);e.crown.animate([{opacity:0},{opacity:0,offset:.77},{opacity:1}],{duration:465});}
   else e.crown.animate([{transform:'scale(.65)',opacity:.2},{transform:'scale(1.3)',opacity:1,offset:.55},{transform:'scale(1)'}],{duration:380});
  }
 }
}

function resetPhoneScores(){
 phoneVersion='';phoneSize=0;phoneRows.clear();$('phoneScores').replaceChildren();$('phoneScores').parentElement.hidden=true;
}
function updatePhoneScores(members,self){
 const list=$('phoneScores'),ordered=[...members].sort((a,b)=>b.score-a.score);
 const valid=new Set(ordered.map(p=>p.id));
 for(const [id,row] of phoneRows)if(!valid.has(id)){row.remove();phoneRows.delete(id);}
 ordered.forEach((p,i)=>{
  let row=phoneRows.get(p.id);
  if(!row){
   row=document.createElement('li');
   const place=document.createElement('span'), name=document.createElement('span'), score=document.createElement('b');
   place.className='phone-rank';name.className='phone-name';
   name.textContent=p.name;row.append(place,name,score);
   if(p.id===self){row.className='phone-self';name.textContent+=' (you)';}
   phoneRows.set(p.id,row);
  }
  if(row.children[0].textContent!==String(i+1))row.children[0].textContent=String(i+1);
  const text=p.score.toLocaleString();if(row.children[2].textContent!==text)row.children[2].textContent=text;
  if(list.children[i]!==row)list.insertBefore(row,list.children[i]||null);
 });
 phoneSize=members.length;list.parentElement.hidden=!phoneSize;
}
function syncRound(round){
 if(round<=currentRound)return;
 currentRound=round;session.round=round;afterShot=0;goldTrails.clear();bumperFlares.clear();
 seen.clear();revealed.clear();balls=[];fx=[];bursts=[];boxState=null;lastDrops=[];nowState=false;
 pendingDrop=null;locked=false;scoreText='';
 if(session.host){resetRankings();hosts=hosts.map(p=>({...p,score:0,banked:0}));updateHostScores();}
 else{resetPhoneScores();updateLeft(session.maxShots===0?null:session.maxShots);$('yourScore').textContent='Score: 0';}
 paintAt=-Infinity;
}
async function poll(){
 clearTimeout(polling);const s=session;if(!s)return;
 try {
  const sent=performance.now(),data=await call('state',s.host?{afterShot}:{boardVersion:phoneVersion}),received=performance.now();if(session!==s)return;
  if((data.round??0)<currentRound){polling=setTimeout(poll,150);return;}
  syncRound(data.round??0);
  if(Number.isFinite(data.serverNow))serverDelta=data.serverNow-(sent+received)*.5;
  if(failures&& !locked)say('');failures=0;
  if((data.preferenceVersion??0)<(s.preferenceVersion??0)){polling=setTimeout(poll,180);return;}
  applyPreferences(data);
  if(!s.host&&typeof data.imageReady==='boolean')playerImageChoice(data.imageReady);
  if(s.host){
   s.maxShots=data.maxShots??3;players=new Map(data.players.map(p=>[p.id,p]));
   for(const p of data.players){if(photoRevision.get(p.id)!==p.imageRevision){invalidateImage(p.id);photoRevision.set(p.id,p.imageRevision);}}
   const photoPriority=new Set([...(data.drops??[]).slice(-160).reverse().map(d=>d.pid),...data.players.map(p=>p.id)]);
   for(const pid of photoPriority){if(fetching.size>=6)break;photoFor(pid,s);}
   boxState=data.box?{...data.box,claimTimes:Object.values(data.box.claims??{}).sort((a,b)=>a-b)}:null;lastDrops=data.drops;
   const paths=new Map((data.paths??[]).map(entry=>[entry.seq,entry.frames]));
   const retained=new Map(lastDrops.map(d=>[d.pid+':'+d.id,d]));
   for(const key of seen)if(!retained.has(key)){seen.delete(key);revealed.delete(key);}
   balls=balls.filter(b=>retained.has(b.key));for(const b of balls)b.d=retained.get(b.key);
   for(const d of lastDrops){
    const unique=d.pid+':'+d.id;if(seen.has(unique))continue;seen.add(unique);
    afterShot=Math.max(afterShot,d.seq??0);
    const age=received+serverDelta-d.at;if(age>d.ticks*1000/120+P.REPLAY_BUFFER+800){revealed.add(unique);continue;}
    const trace=decodeTrace(paths.get(d.seq),d.ticks),onTime=d.at-serverDelta+P.REPLAY_BUFFER;
    // Don't skip the visible launch when a live poll lands after the scheduled start.
    const start=nowState?Math.max(onTime,received+65):onTime;
    balls.push({d,key:unique,p:P.launch(d.lane,d.seed,d.radius??P.LEGACY_R,d.physics??P.LEGACY_PHYSICS,d.x,d.board),trace,start});
   }
   hosts=data.players;updateHostScores();
  }else if(Array.isArray(data.players)){
   phoneVersion=data.boardVersion||'';updatePhoneScores(data.players,data.self);
   const p=data.players.find(x=>x.id===data.self);
    if(p){if(!locked)updateLeft(p.left,data.maxShots);const text='Score: '+p.score.toLocaleString();if(text!==scoreText){scoreText=text;$('yourScore').textContent=text;}}
  }
  nowState=true;
 }catch(e){
  if(session!==s)return;if(e.status===404||e.status===403){leave('That lobby is no longer open.');return;}
  failures++;if(failures>=2)say('Connection interrupted. Reconnecting…');
 }
 if(session===s)polling=setTimeout(poll,document.hidden?5000:failures?Math.min(6000,900*failures):s.host?(hosts.length?580:1000):(phoneSize>=60?3600:phoneSize>=24?2200:1100)+Math.random()*420);
}
function clockFace(g,x,y,r,tint,angle,pic){
 g.save();g.translate(x,y);g.shadowColor=tint;g.shadowBlur=r*.85*g.getTransform().a;g.fillStyle=tint;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();g.shadowBlur=0;
 g.save();g.clip();g.rotate(angle);if(pic){g.drawImage(pic,-r,-r,r*2,r*2);}
 else{const sphere=g.createRadialGradient(-r*.35,-r*.4,0,0,0,r*1.03);sphere.addColorStop(0,'white');sphere.addColorStop(.3,tint);sphere.addColorStop(1,'#171025');g.fillStyle=sphere;g.fillRect(-r,-r,r*2,r*2);}
 g.restore();if(!pic){const shine=g.createRadialGradient(-r*.31,-r*.45,1,0,0,r*1.2);shine.addColorStop(0,'#ffffffaf');shine.addColorStop(.37,'#ffffff0e');shine.addColorStop(.65,'#00000000');shine.addColorStop(1,'#0a001dd1');g.fillStyle=shine;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();}
 g.strokeStyle=tint;g.lineWidth=1.75;g.stroke();g.restore();
}
function drawNickname(g,x,y,r,tint,name){
 if(!name)return;
 g.save();g.font='800 16px system-ui';g.textAlign='center';g.textBaseline='middle';
 const textWidth=Math.min(185,g.measureText(name).width),w=textWidth+16,h=24;
 const cx=Math.max(w/2+8,Math.min(P.W-w/2-8,x)),cy=Math.max(h/2+4,y-r-h/2-7);
 g.fillStyle='#101020ed';g.strokeStyle=tint;g.lineWidth=1.2;
 g.beginPath();g.roundRect(cx-w/2,cy-h/2,w,h,7);g.fill();g.stroke();
 g.fillStyle='#fff';g.fillText(name,cx,cy,textWidth);g.restore();
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const snow=Array.from({length:60},(_,i)=>({
 x:(i*137.5078)%1*P.W,y:(i*0.61803399)%1*(P.H+24),speed:18+(i*13)%38,
 phase:i*2.39996,radius:.85+(i*7)%17/10,opacity:.19+(i*5)%9/20
}));
function drawWinter(ctx,t){
 ctx.save();ctx.fillStyle='#ecf9ff';
 for(const flake of snow){
  const y=(flake.y+t*flake.speed)%(P.H+24)-12;
  const x=flake.x+Math.sin(t*.63+flake.phase)*(6+flake.radius*5);
  ctx.globalAlpha=flake.opacity;ctx.beginPath();ctx.arc(x,y,flake.radius,0,Math.PI*2);ctx.fill();
 }
 const pins=P.boardGeometry(session?.board,session?.boardPhysics).pins;
 for(let i=0;i<pins.length;i++){
  const [x,y]=pins[i];
  const light=Math.pow((1+Math.sin(t*(1.45+i%5*.25)+i*2.39996))*.5,11);
  if(light<.07)continue;
  ctx.fillStyle=i%3===0?'#fff0bc':i%3===1?'#fff0f4':'#e9fff0';
  ctx.globalAlpha=light*.84;ctx.beginPath();ctx.arc(x-2,y-3,1.4+light*1.8,0,Math.PI*2);ctx.fill();
  if(light>.66){
   ctx.globalAlpha=(light-.66)*1.65;
   ctx.fillRect(x-7,y-3,10,1);ctx.fillRect(x-2,y-8,1,10);
  }
 }
 ctx.restore();
}
const SLOT_WIDTH=P.BIN_WIDTH,slotLeft=P.binLeft;
function decodeTrace(base64,ticks){
 if(!base64)return null;
 try{
   const raw=atob(base64),count=Math.ceil(ticks/P.TRACE_EVERY)+1;
   if(raw.length!==6*count)return null;
   const frames=new Uint16Array(3*count);
   for(let i=0;i<frames.length;i++)frames[i]=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);
   return frames;
 }catch{return null;}
}
function sampleTrace(trace,tick,total,p){
 const lo=Math.floor(tick/P.TRACE_EVERY),end=trace.length/3-1;
 const i=Math.min(lo,end),j=Math.min(i+1,end);
 const a=i*3,b=j*3,start=i*P.TRACE_EVERY,stop=Math.min(total,j*P.TRACE_EVERY);
 const q=stop>start?Math.max(0,Math.min(1,(tick-start)/(stop-start))):0;
 p.x=(trace[a]+(trace[b]-trace[a])*q)/32;
 p.y=(trace[a+1]+(trace[b+1]-trace[a+1])*q)/32;
 const delta=((trace[b+2]-trace[a+2]+32768)&65535)-32768;
 p.spin=(trace[a+2]+delta*q)*(2*Math.PI/65536);
 const seconds=(stop-start)*P.step||P.step;
 p.vx=(trace[b]-trace[a])/(32*seconds);p.vy=(trace[b+1]-trace[a+1])/(32*seconds);
 p.t=tick;
}
function advanceDrop(ball,t){
 const {d,p,trace}=ball,tick=Math.min(d.ticks,Math.max(0,(t-ball.start)*.12));
 if(trace)sampleTrace(trace,tick,d.ticks,p);
 else while(p.t<Math.floor(tick)&&p.bin<0)P.tick(p);
 if(tick<d.ticks)return null;
 const x=P.binSafeX(d.bin,p.x,p.radius);
 return {x,bin:d.bin,points:d.points??P.bins[d.bin]*(d.bonus?.mult??1),mult:d.bonus?.mult??1};
}
function pathPolygon(g,points){
 g.beginPath();g.moveTo(...points[0]);for(let i=1;i<points.length;i++)g.lineTo(...points[i]);g.closePath();
}
function paintBumper(g,b,charge=0){
 const round=Number.isFinite(b.radius),pts=b.points;
 const [x,y]=round?[b.x,b.y]:pts.reduce(([x,y],[px,py])=>[x+px/pts.length,y+py/pts.length],[0,0]);
 const side=b.id==='left'?1:-1,scale=g.getTransform().a;
 const outline=(size=1,ox=0,oy=0)=>{
  if(round){g.beginPath();g.arc(x+ox,y+oy,b.radius*size,0,2*Math.PI);}
  else pathPolygon(g,pts.map(([px,py])=>[x+ox+(px-x)*size,y+oy+(py-y)*size]));
 };
 g.save();g.lineJoin='round';g.lineCap='round';
 // Bolt the body to a dark mounting plate, then add a beveled face and a lit rubber lip.
 outline(1.03,2,6);g.fillStyle='#080816';g.shadowColor='#000';g.shadowBlur=11*scale;g.fill();g.shadowBlur=0;
 const metal=g.createLinearGradient(x-32,y-43,x+26,y+42);
 metal.addColorStop(0,'#e0e9ff');metal.addColorStop(.24,'#657491');metal.addColorStop(.55,'#303c57');metal.addColorStop(1,'#111a30');
 outline();g.fillStyle=metal;g.fill();g.strokeStyle='#0c0920';g.lineWidth=2;g.stroke();
 outline(.88);
 const lip=g.createLinearGradient(x-28,y-29,x+28,y+22);
 if(round){lip.addColorStop(0,'#fff8d0');lip.addColorStop(.42,'#ffca57');lip.addColorStop(1,'#c65831');}
 else{lip.addColorStop(0,'#cbfff2');lip.addColorStop(.43,'#52e8d3');lip.addColorStop(1,'#167781');}
 g.strokeStyle=lip;g.lineWidth=4;g.shadowColor=round?'#ffbb42':'#52ffe0';g.shadowBlur=(5+20*charge)*scale;g.stroke();g.shadowBlur=0;
 outline(.70);
 const rubber=g.createLinearGradient(x,y-30,x,y+30);
 rubber.addColorStop(0,round?'#aa5327':'#174d59');rubber.addColorStop(.32,round?'#5b331f':'#112939');rubber.addColorStop(1,'#0e1327');
 g.fillStyle=rubber;g.fill();g.strokeStyle='#d3ebfa63';g.lineWidth=1;g.stroke();
 if(round){
  const center=g.createRadialGradient(x-5,y-6,0,x,y,b.radius*.58);
  center.addColorStop(0,'#fff6c4');center.addColorStop(.37,'#ffca58');center.addColorStop(.72,'#bf632e');center.addColorStop(1,'#70351f');
  outline(.55);g.fillStyle=center;g.fill();g.strokeStyle='#ffe7a3';g.stroke();
  g.strokeStyle='#663620';g.lineWidth=1.7;
  g.beginPath();g.moveTo(x-7,y);g.lineTo(x+7,y);g.moveTo(x,y-7);g.lineTo(x,y+7);g.stroke();
 }else{
  g.strokeStyle='#b7ffed';g.lineWidth=4;g.beginPath();g.moveTo(x-side*8,y+8);g.lineTo(x+side*10,y);g.lineTo(x-side*8,y-8);g.stroke();
  for(const idx of [0,pts.length-1]){
   const [px,py]=pts[idx],sx=x+(px-x)*.67,sy=y+(py-y)*.67;
   g.beginPath();g.arc(sx,sy,3,0,2*Math.PI);g.fillStyle='#b7c8da';g.fill();
   g.strokeStyle='#32394d';g.lineWidth=1;g.beginPath();g.moveTo(sx-1.8,sy+1);g.lineTo(sx+1.8,sy-1);g.stroke();
  }
 }
 if(charge>0){
  g.globalAlpha=charge*.61;outline(.70);g.fillStyle=round?'#fff5ba':'#c8ffed';g.fill();
  if(!reducedMotion.matches){
   const age=1-charge;g.strokeStyle=round?'#ffcf74':'#84ffdc';g.lineWidth=2;
   g.globalAlpha=charge*.70;outline(1+age*.85);g.stroke();
   const count=round?14:8;
   for(let i=0;i<count;i++){
    const angle=round?i*2*Math.PI/count:(i-3.5)*.25+(side<0?Math.PI:0);
    const r=23+age*(43+(i%4)*10),q=r+5+charge*10;
    g.beginPath();g.moveTo(x+Math.cos(angle)*r,y+Math.sin(angle)*r);g.lineTo(x+Math.cos(angle)*q,y+Math.sin(angle)*q);g.stroke();
   }
  }
 }
 g.restore();
}

function paintSolidWalls(g,geometry,holiday){
 const floor=P.floor, edge=P.binLeft(0);
 const left=[[edge,0]],right=[[P.W-edge,0]];
 for(const [x1,y1,x2,y2] of geometry.walls){
  const wall=(x1+x2)/2<P.W/2?left:right;
  wall.push([x1,y1],[x2,y2]);
 }
 left.push([edge,floor]);right.push([P.W-edge,floor]);
 for(const [outer,path] of [[0,left],[P.W,right]]){
  const direction=outer===0?1:-1;
  const nearest=path[0][0],metal=g.createLinearGradient(outer,0,outer+direction*(geometry.walls.length?91:15),0);
  metal.addColorStop(0,holiday?'#20352f':'#211a38');
  metal.addColorStop(.34,holiday?'#4f6253':'#524467');
  metal.addColorStop(.73,holiday?'#354c43':'#34304e');
  metal.addColorStop(1,holiday?'#63776b':'#66557f');
  pathPolygon(g,[[outer,0],...path,[outer,floor]]);
  g.fillStyle=metal;g.fill();
  // The brightest face stays on the solid side of the physical collision edge.
  const bevel=path.slice().reverse().map(([x,y])=>[Math.max(0,Math.min(P.W,x-direction*5)),y]);
  pathPolygon(g,[...path,...bevel]);g.fillStyle=holiday?'#9f9f7c':'#a08ab8';g.fill();
  g.fillStyle=holiday?'#1a2625':'#1b1329';g.fillRect(direction>0?0:nearest+7,0,5,floor);
 }
 if(Number.isFinite(geometry.ceiling)){
  const ceiling=geometry.ceiling,cap=g.createLinearGradient(0,0,0,ceiling);
  cap.addColorStop(0,holiday?'#33433a':'#30263e');
  cap.addColorStop(.72,holiday?'#54675b':'#645574');
  cap.addColorStop(1,holiday?'#a49872':'#9a85aa');
  g.fillStyle=cap;g.fillRect(0,0,P.W,ceiling);
 }
 const base=g.createLinearGradient(0,floor,0,P.H);
 base.addColorStop(0,holiday?'#87917a':'#8582a0');
 base.addColorStop(.10,holiday?'#414938':'#4c425c');
 base.addColorStop(.32,holiday?'#283230':'#262137');
 base.addColorStop(1,holiday?'#171f23':'#161222');
 g.fillStyle=base;g.fillRect(0,floor,P.W,P.H-floor);
}
function makeBoard(width,height,board=session?.board,physics=session?.boardPhysics,theme=document.body.dataset.theme){
 const c=document.createElement('canvas');c.width=width;c.height=height;const g=c.getContext('2d');g.scale(width/P.W,height/P.H);
 const holiday=theme==='christmas';
 const bc=g.createLinearGradient(0,0,0,P.H);bc.addColorStop(0,holiday?'#193d37':'#211240');bc.addColorStop(.37,holiday?'#101e25':'#100f25');bc.addColorStop(1,holiday?'#492531':'#251444');g.fillStyle=bc;g.fillRect(0,0,P.W,P.H);
 const geometry=P.boardGeometry(board,physics);
 paintSolidWalls(g,geometry,holiday);
 for(const b of geometry.bumpers)paintBumper(g,b);
 for(const [x,y,r] of geometry.pins){const pg=g.createRadialGradient(x-2,y-3,0,x,y,r+2);pg.addColorStop(0,'#fef1ff');pg.addColorStop(.27,holiday?(y%3===1?'#ffc9c9':'#caffdd'):'#c2a1fe');pg.addColorStop(.7,holiday?(y%3===1?'#b64754':'#237d65'):'#553da6');pg.addColorStop(1,'#211147');g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=pg;g.fill();}
 const w=SLOT_WIDTH;
 for(let i=0;i<P.bins.length;i++){const x=slotLeft(i),v=P.bins[i];const tint=v===1000?'#ffe087':v===500?'#87ffd7':v===250?'#a6baff':'#d0a7ff';g.fillStyle=tint+'22';g.fillRect(x+3,570,w-6,P.floor-570);if(i){g.fillStyle=holiday?'#58705e':'#615772';g.fillRect(x-3,P.DIVIDER_TOP,6,P.floor-P.DIVIDER_TOP);g.fillStyle=tint+'a0';g.fillRect(x-1,P.DIVIDER_TOP,2,P.floor-P.DIVIDER_TOP);}g.fillStyle=tint;g.textAlign='center';g.font='900 23px system-ui';g.fillText(v,x+w*.5,657);}
 return c;
}
function drawBoardPreviews(root,theme='default'){
 for(const preview of root.querySelectorAll('[data-board-preview]')){
  if(preview.dataset.previewTheme===theme)continue;
  const ctx=preview.getContext('2d'),board=preview.dataset.boardPreview;
  ctx.drawImage(makeBoard(preview.width,preview.height,board,P.BUMPER_PHYSICS,theme),0,0);
  preview.dataset.previewTheme=theme;
 }
}
const g=$('display').getContext('2d');
let hostArena=null;
function boardLayer(ctx,cached){
 const c=ctx.canvas,dpr=window.devicePixelRatio||1;
 // Only the rendering resolution changes; gameplay keeps its original coordinates.
 const scale=Math.min(3,(c.clientWidth*dpr)/P.W);
 if(scale<=0)return cached;
 const width=Math.max(1,Math.round(P.W*scale)),height=Math.max(1,Math.round(P.H*scale));
 if(c.width!==width||c.height!==height){c.width=width;c.height=height;cached=null;}
 if(cached)return cached;
 ctx.setTransform(width/P.W,0,0,height/P.H,0,0);
 return makeBoard(width,height);
}
function refreshBoard(){
 if(view==='host')paintAt=-Infinity;
}
const boardResize=new ResizeObserver(refreshBoard);
boardResize.observe(g.canvas);
window.addEventListener('resize',refreshBoard);
const GOLD='#ffc449';
function drawBonusBox(ctx,box){
 const r=P.BOX_SIZE,x=box.x,y=box.y,fade=.76+.24*Math.min(1,box.age/320,(P.BOX_TIME-box.age)/430);
 ctx.save();ctx.globalAlpha=fade;ctx.shadowBlur=15*ctx.getTransform().a;ctx.shadowColor=GOLD;
 const gradient=ctx.createLinearGradient(x-r,y-r,x+r,y+r);gradient.addColorStop(0,'#ffe899');gradient.addColorStop(.24,'#ffb72d');gradient.addColorStop(.76,'#73320b');gradient.addColorStop(1,'#eaa537');
 ctx.fillStyle=gradient;ctx.strokeStyle='#fff2bb';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(x-r,y-r,2*r,2*r,6);ctx.fill();ctx.stroke();
 ctx.shadowBlur=0;ctx.fillStyle='#321703';ctx.beginPath();ctx.roundRect(x-13,y-11,26,22,4);ctx.fill();
 ctx.fillStyle='#fff3b1';ctx.font='900 16px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('x'+box.mult,x,y+.5);ctx.restore();
}
function goldBurst(t,bonus){
 const sparks=reducedMotion.matches?[]:Array.from({length:64},(_,i)=>{
  const a=i*Math.PI/32+(Math.random()-.5)*.22,speed=440+Math.random()*710;
  return {vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:.85+Math.random()*.58,thick:1+Math.random()*2.4};
 });
 bursts.push({t,x:bonus.x,y:bonus.y,sparks,static:reducedMotion.matches});
}
function reflect(value,lo,hi){
 const span=hi-lo,phase=((value-lo)%(span*2)+span*2)%(span*2);
 return lo+(phase>span?span*2-phase:phase);
}
function drawGoldBursts(ctx,t){
 bursts=bursts.filter(b=>t-b.t<(b.static?400:1450));
 if(!bursts.length)return;
 ctx.save();ctx.lineCap='round';
 for(const b of bursts){
  const age=(t-b.t)/1000;
  if(age<.58){
   ctx.globalAlpha=Math.max(0,1-age/(b.static?.4:.58))**2;
   ctx.strokeStyle='#fff0a2';ctx.lineWidth=3;ctx.beginPath();ctx.arc(b.x,b.y,23+(b.static?0:190*age),0,Math.PI*2);ctx.stroke();
   if(!b.static){ctx.globalAlpha*=.48;ctx.strokeStyle=GOLD;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(b.x,b.y,41+255*age,0,Math.PI*2);ctx.stroke();}
  }
  for(const s of b.sparks){
   if(age>=s.life)continue;
   const d=(1-Math.exp(-age*.57))/.57,tail=(1-Math.exp(-Math.max(0,age-.028)*.57))/.57;
   const x=reflect(b.x+s.vx*d,13,P.W-13),y=reflect(b.y+s.vy*d,54,629);
   ctx.globalAlpha=(1-age/s.life)**1.25;ctx.strokeStyle=GOLD;ctx.lineWidth=s.thick;
   ctx.beginPath();ctx.moveTo(reflect(b.x+s.vx*tail,13,P.W-13),reflect(b.y+s.vy*tail,54,629));ctx.lineTo(x,y);ctx.stroke();
   ctx.fillStyle='#fff4b5';ctx.beginPath();ctx.arc(x,y,s.thick*.65,0,Math.PI*2);ctx.fill();
  }
 }
 ctx.restore();
}
function recordGoldTrail(b,t){
 if(reducedMotion.matches)return;
 const {x,y}=b.p;
 const trail=goldTrails.get(b.key)||[];
 let last=trail[trail.length-1];
 if(last&&t-last.t>TRAIL_LIFETIME){trail.length=0;last=null;}
 if(!last||(t-last.t>=12&&Math.hypot(x-last.x,y-last.y)>=1)){
   trail.push({x,y,t});goldTrails.set(b.key,trail);
 }
}
function drawGoldenTrails(ctx,t){
 if(!goldTrails.size)return;
 if(reducedMotion.matches){goldTrails.clear();return;}
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 for(const [key,trail] of goldTrails){
   while(trail.length&&t-trail[0].t>=TRAIL_LIFETIME)trail.shift();
   if(!trail.length){goldTrails.delete(key);continue;}
   for(let i=1;i<trail.length;i++){
     const a=trail[i-1],b=trail[i],fade=Math.max(0,1-(t-a.t)/TRAIL_LIFETIME);
     ctx.strokeStyle=GOLD;ctx.lineWidth=2+fade*9;ctx.globalAlpha=fade*.66;
     ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
     ctx.strokeStyle='#fff2b1';ctx.lineWidth=1+fade*2;ctx.globalAlpha=fade*.54;
     ctx.stroke();
   }
 }
 ctx.restore();
}
function renderHost(t=0){
 if(!session?.host||view!=='host')return;
 const winter=document.body.dataset.theme==="christmas";
 const now=t+serverDelta-P.REPLAY_BUFFER,windowBox=boxState&&P.boxAt(boxState.epoch,boxState.salt,now,boxState.claimTimes);
 const box=windowBox;
 if(!balls.length&&!fx.length&&!bursts.length&&!goldTrails.size&&!box&&!(winter&&!reducedMotion.matches)&&t-paintAt<200){raf=requestAnimationFrame(renderHost);return;}
 paintAt=t;hostArena=boardLayer(g,hostArena);if(!hostArena){raf=requestAnimationFrame(renderHost);return;}g.drawImage(hostArena,0,0,P.W,P.H);
 if(winter)drawWinter(g,reducedMotion.matches?0:t/1000);
 if(box)drawBonusBox(g,box);drawGoldenTrails(g,t);
 const nameplates=[],landings=[];
 for(let i=balls.length-1;i>=0;i--){
  const b=balls[i],landing=advanceDrop(b,t),hits=b.d.bumperHits??[];
  while((b.nextBumper??0)<hits.length){const hit=hits[b.nextBumper??0],at=b.start+hit.tick*1000/120;if(t<at)break;b.nextBumper=(b.nextBumper??0)+1;if(t-at<420&&b.d.board===session.board)bumperFlares.set(hit.id,Math.max(at,bumperFlares.get(hit.id)??0));}
  const p=b.p,player=players.get(b.d.pid),bonus=b.d.bonus;
  const gold=bonus&&t>=b.start+bonus.tick*1000/120;
  const tint=gold?GOLD:colors[player?.color??0];
  if(gold&&!b.flared){b.flared=true;if(now-bonus.at<1600)goldBurst(t,bonus);}
  if(landing){fx.push({...landing,t,tint,pic:pixels.get(b.d.pid),spin:p.spin,radius:p.radius});revealed.add(b.key);balls.splice(i,1);
   const rect=g.canvas.getBoundingClientRect();
   landings.push({pid:b.d.pid,points:landing.points,jackpot:P.bins[landing.bin]===Math.max(...P.bins)||landing.mult>1,
    from:{x:rect.left+slotLeft(landing.bin)*rect.width/P.W+SLOT_WIDTH*.5*rect.width/P.W,y:rect.top+595*rect.height/P.H}});
  }else if(p.bin<0){if(gold)recordGoldTrail(b,t);clockFace(g,p.x,p.y,p.radius,tint,p.spin,pixels.get(b.d.pid));if(player?.name)nameplates.push([p.x,p.y,p.radius,tint,player.name]);}
 }
 for(const b of P.boardGeometry(session.board,session.boardPhysics).bumpers){const age=t-(bumperFlares.get(b.id)??-1e6);if(age>=0&&age<420)paintBumper(g,b,Math.exp(-age/140));else if(age>=420)bumperFlares.delete(b.id);}
 if(landings.length)updateHostScores(landings);drawGoldBursts(g,t);
 for(const args of nameplates)drawNickname(g,...args);
 fx=fx.filter(f=>t-f.t<1000);
 for(const f of fx){
  const age=t-f.t,q=age/1000,left=slotLeft(f.bin),cx=left+SLOT_WIDTH*.5;
  g.save();g.beginPath();g.rect(left+2,P.DIVIDER_TOP,SLOT_WIDTH-4,112);g.clip();
  g.globalAlpha=(1-q)*.48;g.fillStyle=f.tint;g.fillRect(left+3,570,SLOT_WIDTH-6,96);
  if(age<185){
   g.globalAlpha=1-age/185;clockFace(g,f.x,P.floor+age*.09,f.radius*(1-age/300),f.tint,f.spin,f.pic);
  }
  g.globalAlpha=Math.min(1,1.7-q*1.6);g.textAlign='center';g.textBaseline='middle';g.font='900 23px system-ui';
  g.fillStyle='#fff7df';g.fillText('+'+f.points.toLocaleString(),cx,595,SLOT_WIDTH-12);
  if(f.mult>1){g.font='800 13px system-ui';g.fillText(P.bins[f.bin]+' × '+f.mult,cx,575,SLOT_WIDTH-12);}
  g.restore();
 }
 raf=requestAnimationFrame(renderHost);
}
let lastDrops=[];
function updateHostScores(landings=[]){
 const points=new Map(hosts.map(p=>[p.id,p.banked||0]));
 for(const d of lastDrops)if(revealed.has(d.pid+':'+d.id))points.set(d.pid,(points.get(d.pid)||0)+d.points);
 addRows(hosts.map(p=>({...p,score:points.get(p.id)||0})),landings);
}
$('join').onclick=()=>joinView(query||'');
$('back').onclick=()=>{if(joining)return;++joinLookup;clearTimeout(lookupTimer);clearJoinImage();setJoinMode('');show('home');say('');$('join').focus();};
$('code').oninput=e=>{e.currentTarget.value=cleanCode(e.currentTarget.value);checkJoinCode();};
$('make').onclick=()=>{show('hostsetup');say('');$('makeForm').reset();drawBoardPreviews($('makeForm'));$('startLobby').disabled=true;document.querySelector('#makeForm input').focus();};
$('hostBack').onclick=()=>{show('home');say('');$('make').focus();};
$('makeForm').onchange=()=>{const data=new FormData($('makeForm'));$('startLobby').disabled=!data.get('imageMode')||!data.get('board');};
$('makeForm').onsubmit=async e=>{
 e.preventDefault();const data=new FormData(e.currentTarget),imageMode=data.get('imageMode'),board=data.get('board');
 if(!imageMode||!board||$('startLobby').disabled)return;
 $('startLobby').disabled=true;$('hostBack').disabled=true;say('');
 try{start(await call('make',{imageMode,board}));}
 catch(e){say(e.message);}
 finally{$('startLobby').disabled=false;$('hostBack').disabled=false;}
};
$('photo').onchange=async e=>{
 const job=++photoJob,file=e.target.files[0];if(imageChoiceMode!=='selfie'||!file)return;
 $('formButton').disabled=true;$('savePlayerImage').disabled=true;say('');
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();if(job!==photoJob)return;
  const c=document.createElement('canvas');c.width=c.height=144;
  const m=Math.min(img.width,img.height),ctx=c.getContext('2d',{alpha:false});
  ctx.drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,144,144);
  for(const f of [.82,.72,.56,.43]){imageData=c.toDataURL('image/jpeg',f);if(imageData.length<=20000)break;}
  if(imageData.length>20000)throw Error('Too large');
  $('preview').src=imageData;$('preview').hidden=false;$('cameraLabel').textContent='Retake selfie';
 }catch{if(job===photoJob){imageData='';$('preview').hidden=true;$('cameraLabel').textContent='Take a selfie';say('Couldn’t open that image. Try another selfie.');}}
 finally{URL.revokeObjectURL(url);if(job===photoJob){$('formButton').disabled=joining||!joinMode;$('savePlayerImage').disabled=false;}}
};
$('form').onsubmit=async e=>{
 e.preventDefault();if(!joinMode||joining)return;
 if(joinMode==='selfie'&&!imageData){say('Take a selfie first.');$('photo').focus();return;}
 if(joinMode==='preset'&&!selectedAvatar){say('Choose a ball image first.');$('avatarGrid').firstElementChild.focus();return;}
 const name=$('name').value.trim(),image=joinMode==='preset'?{avatarId:selectedAvatar}:{photo:imageData};
 joining=true;$('formButton').disabled=true;$('code').disabled=true;$('back').disabled=true;say('');
 try{const s=await call('join',{code:cleanCode($('code').value),name,...image});clearJoinImage();start({...s,name});}
 catch(err){say(err.message);}
 finally{joining=false;$('formButton').disabled=!joinMode;$('code').disabled=false;$('back').disabled=false;}
};
$('playerImageForm').onsubmit=async e=>{
 e.preventDefault();const active=session,button=$('savePlayerImage'),mode=imageChoiceMode;
 if(!active||active.host||button.disabled)return;
 if(mode==='selfie'?!imageData:!selectedAvatar){say(mode==='selfie'?'Take a selfie first.':'Choose a ball image first.');return;}
 button.disabled=true;say('');
 try{const result=await call('image',mode==='selfie'?{photo:imageData}:{avatarId:selectedAvatar});if(session===active&&(result.preferenceVersion??0)>=(active.preferenceVersion??0)){applyPreferences(result);playerImageChoice(true);updateLeft(active.left);}}
 catch(err){if(session===active)say(err.message);}
 finally{button.disabled=false;}
};
$('share').onclick=async()=>{
 const url=joinURL(session.code);
 try{await navigator.clipboard.writeText(url.href);say('Join link copied.');}
 catch{say('Join at this page with code '+session.code+'.');}
};
$('close').onclick=async()=>{
 $('close').disabled=true;
 try{await call('close');leave('Lobby ended.');}
 catch(e){say(e.message);}
 finally{$('close').disabled=false;}
};
function setAim(x){
 if(pendingDrop||!Number.isFinite(x))return;aimX=P.clampDrop(x);$('lane').value=String(aimX);
}
$('lane').oninput=e=>setAim(e.currentTarget.valueAsNumber);
$('lane').onkeydown=e=>{
 const dir={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];if(!dir)return;
 e.preventDefault();setAim(aimX+dir*(e.shiftKey?18:5));
};
$('drop').onclick=async()=>{
 if(locked||!session||session.imageReady===false||(session.maxShots!==0&&session.left<=0))return;
 locked=true;updateLeft(session.left);say('');
 const bytes=crypto.getRandomValues(new Uint8Array(12));
 const nonce=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
 pendingDrop ||= {x:aimX,nonce,round:currentRound};
 let left=session.left,max=session.maxShots,$session=session,round=currentRound;
 try{const data=await call('drop',pendingDrop);if(round!==currentRound)return;left=data.left;max=data.maxShots??max;pendingDrop=null;}
 catch(e){if(round!==currentRound)return;if(e.status&&e.status<500)pendingDrop=null;say(pendingDrop?'Could not confirm that drop. Retry it from the same spot.':e.message);}
 finally{if(session===$session&&round===currentRound){locked=false;updateLeft(left,max);}}
};
let theater=false,idleTimer;
function armIdle(){
 clearTimeout(idleTimer);
 idleTimer=setTimeout(()=>{if(view==='host'&&!$('settingsDialog').open)document.body.classList.add('host-idle');},5000);
}
function resetPointer(){
 clearTimeout(idleTimer);
 document.body.classList.remove('host-idle');
 delete document.body.dataset.customCursor;
}
function showPointer(e){
 if(view!=='host'||e.pointerType!=='mouse'||$('settingsDialog').open){resetPointer();return;}
 const c=$('hostCursor');c.style.transform='translate('+e.clientX+'px,'+e.clientY+'px)';
 c.classList.toggle('over-action',!!e.target.closest?.('button,a,summary'));
 document.body.dataset.customCursor='on';document.body.classList.remove('host-idle');
 armIdle();
}
document.addEventListener('pointermove',showPointer,{passive:true});
document.addEventListener('pointerdown',showPointer,{passive:true});
document.documentElement.addEventListener('pointerleave',()=>{delete document.body.dataset.customCursor;if(view==='host')armIdle();});
document.addEventListener('focusin',e=>{if(e.target.matches?.(':focus-visible'))resetPointer();});
function applyPreferences(data){
 if(!session)return;
 if(data.maxShots!==undefined)session.maxShots=data.maxShots;
 const title=data.title??session.title??'Party Plinko',theme=data.theme??session.theme??'default';
 session.title=title;session.theme=theme;session.preferenceVersion=data.preferenceVersion??session.preferenceVersion??0;
 const oldMode=session.imageMode;session.imageMode=data.imageMode??session.imageMode??'selfie';
 if(session.host&&oldMode&&oldMode!==session.imageMode){for(const id of pixels.keys())invalidateImage(id);photoRevision.clear();fx=[];}
 const board=data.board??session.board??'classic',boardPhysics=data.boardPhysics??(board===session.board?session.boardPhysics:undefined);
 if(session.board!==board||session.boardPhysics!==boardPhysics||document.body.dataset.board!==board){session.board=board;session.boardPhysics=boardPhysics;document.body.dataset.board=board;hostArena=null;paintAt=-Infinity;bumperFlares.clear();}
 const closeHelp=session.imageMode==='preset'?'This closes the game and clears the scores.':'This closes the game and removes the selfies.';
 if($('closeHelp').textContent!==closeHelp)$('closeHelp').textContent=closeHelp;
 if($('lobbyTitle').textContent!==title)$('lobbyTitle').textContent=title;
 if(document.body.dataset.theme!==theme){
   document.body.dataset.theme=theme;hostArena=null;paintAt=-Infinity;
 }
}
function updateFullscreen(){
 const active=!!document.fullscreenElement||theater;
 document.body.classList.toggle('theater-mode',theater);
 $('fullscreen').setAttribute('aria-pressed',String(active));
 $('fullscreenLabel').textContent=active?'Exit fullscreen':'Fullscreen';
}
$('fullscreen').onclick=async()=>{
 if(document.fullscreenElement){try{await document.exitFullscreen();}catch{say('Could not exit fullscreen. Press Escape.');}updateFullscreen();return;}
 if(theater){theater=false;updateFullscreen();return;}
 if(typeof document.documentElement.requestFullscreen==='function'&&document.fullscreenEnabled){
   try{await document.documentElement.requestFullscreen();updateFullscreen();return;}catch{}
 }
 theater=true;updateFullscreen();
};
document.addEventListener('fullscreenchange',updateFullscreen);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&theater&&!$('settingsDialog').open){theater=false;updateFullscreen();}
});
$('settings').onclick=()=>{
 if(!session?.host)return;
 $('maxShots').value=String(session.maxShots??3);$('titleInput').value=session.title??'Party Plinko';$('themeInput').value=session.theme??'default';$('settingsForm').elements.namedItem('board').value=session.board??'classic';drawBoardPreviews($('settingsForm'),$('themeInput').value);$('imageModeInput').value=session.imageMode??'selfie';resetPointer();
 $('settingsNotice').hidden=true;$('resetPrompt').hidden=true;$('resetLobby').hidden=false;
 $('settingsDialog').showModal();
};
$('themeInput').onchange=()=>drawBoardPreviews($('settingsForm'),$('themeInput').value);
$('cancelSettings').onclick=()=>$('settingsDialog').close();
$('settingsForm').onsubmit=async e=>{
 e.preventDefault();
 if(!session?.host)return;
 const active=session, button=$('saveSettings'), notice=$('settingsNotice');
 button.disabled=true;notice.hidden=true;
 try{
   const data=await call('settings',{maxShots:$('maxShots').valueAsNumber,title:$('titleInput').value,theme:$('themeInput').value,board:$('settingsForm').elements.namedItem('board').value,imageMode:$('imageModeInput').value});
   if(session!==active)return;
   applyPreferences(data);$('settingsDialog').close();
 }catch(err){notice.textContent=err.message;notice.hidden=false;}
 finally{button.disabled=false;}
};
$('resetLobby').onclick=()=>{$('resetLobby').hidden=true;$('resetPrompt').hidden=false;$('cancelReset').focus();};
$('cancelReset').onclick=()=>{$('resetPrompt').hidden=true;$('resetLobby').hidden=false;$('resetLobby').focus();};
$('confirmReset').onclick=async()=>{
 if(!session?.host)return;
 const active=session,button=$('confirmReset'),notice=$('settingsNotice');
 button.disabled=true;notice.hidden=true;
 try{const result=await call('reset',{round:currentRound});if(session!==active)return;
   syncRound(result.round);$('settingsDialog').close();say('Lobby reset.');
 }catch(error){notice.textContent=error.message;notice.hidden=false;}
 finally{button.disabled=false;}
};
$('settingsDialog').addEventListener('close',()=>{if(matchMedia('(hover: hover) and (pointer: fine)').matches)armIdle();});
let old;try{old=JSON.parse(sessionStorage.getItem(idKey));}catch{}
if(old?.token&&(!query||(!old.host&&old.code===cleanCode(query))))start(old);
else if(query)joinView(query);
