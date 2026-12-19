'use strict';
const $=id=>document.getElementById(id), G=Golf, Booth=GolfBooth, canvas=$('course'),ctx=canvas.getContext('2d');
const soloOnly=globalThis.GOLF_SOLO_ONLY===true;
const API='https://us-central1-thundermagnet-backend.cloudfunctions.net/partyGolf';


let boothKey='',spokenKey='',boothTape=null,fieldLoading=false,fieldRetry=0,spotlight=null;
const voiceAvailable=typeof window.SpeechSynthesisUtterance==='function'&&!!window.speechSynthesis;
let voiceOn=voiceAvailable;
try{if(localStorage.getItem('party-golf-narrator')==='off')voiceOn=false;}catch{}
function setVoice(enabled){
 voiceOn=!!enabled&&voiceAvailable;
 $('voice').textContent=voiceOn?'Voice on':'Voice off';$('voice').setAttribute('aria-pressed',String(voiceOn));
 if(!voiceOn&&voiceAvailable){spotlight?.finishVoice?.();speechSynthesis.cancel();spokenKey='';}
}
function speakLines(key,lines,active=true){
 if(!voiceOn||!active||spokenKey===key)return;
 spokenKey=key;
 try{
  speechSynthesis.cancel();
  for(const line of lines){
   const speech=new SpeechSynthesisUtterance(line);speech.lang='en-US';speech.rate=1.10;speech.pitch=.89;
   speechSynthesis.speak(speech);
  }
 }catch{}
}
function resetBooth(){
 clearTimeout(spotlight?.voiceWatch);spotlight=null;
 if(voiceAvailable)speechSynthesis.cancel();
 boothKey='';spokenKey='';boothTape=null;fieldLoading=false;fieldRetry=0;$('booth').hidden=true;delete $('booth').dataset.spotlight;
}
function boothCaption(badge,name,score,line,tone){
 const section=document.createElement('article'),header=document.createElement('header');
 section.className='booth-card';section.dataset.tone=tone;
 for(const [value,tag,cls] of [[badge,'span','booth-badge'],[name,'strong','booth-name'],[score,'span','booth-score']]){
  const el=document.createElement(tag);el.className=cls;el.textContent=value;header.append(el);
 }
 const sentence=document.createElement('p');sentence.className='booth-line';sentence.textContent=line;
 section.append(header,sentence);return section;
}
function strokes(n){return n+(n===1?' stroke':' strokes');}
function currentPar(){return course?.par??G.parForComplexity(room?.complexity);}
function showSpotlight(prefix,cards,elapsed){
 const panel=$('booth');
 if(elapsed<0){panel.hidden=true;return false;}
 if(spotlight?.key!==prefix)spotlight={key:prefix,clock:Booth.spotlightClock(cards)};
 const current=spotlight,time=performance.now(),card=current.clock.next(time),index=current.clock.index;
 if(current.clock.done){const keep=room.stage==='final'&&cards.length>0;panel.hidden=!keep;return keep;}
 if(card){
  panel.hidden=false;panel.dataset.spotlight='on';
  const badge={best:'Best of the hole',worst:'Worst of the hole',winner:'Winner',loser:'Last place',tie:'Tie'}[card.kind];
  const score=card.holed===true?G.scoreTerm(card.score,currentPar())+' | '+strokes(card.score):strokes(card.score);
  const el=boothCaption(badge,card.name,score,card.line,card.kind);
  el.querySelector('.booth-name').remove();
  const text=el.querySelector('.booth-line');
  if(card.lineParts?.length>1){
   text.replaceChildren();
   card.lineParts.forEach((part,i)=>{
    if(i){const name=document.createElement('strong');name.className='spotlight-name';name.textContent=card.name;text.append(name);}
    text.append(document.createTextNode(part));
   });
  }
  panel.replaceChildren(el);
  const finish=()=>{
   if(spotlight!==current||index!==current.clock.index)return;
   clearTimeout(current.voiceWatch);
   current.clock.finish(index,performance.now());
  };
  current.finishVoice=finish;
  if(!voiceOn)finish();
  else try{
   speechSynthesis.cancel();
   const speech=new SpeechSynthesisUtterance(card.line);
   speech.lang='en-US';speech.rate=1.10;speech.pitch=.89;
   speech.onstart=()=>{
    if(spotlight!==current||index!==current.clock.index)return;
    clearTimeout(current.voiceWatch);
    current.voiceWatch=setTimeout(()=>{speechSynthesis.cancel();finish();},Math.max(9000,card.line.length*125));
   };
   speech.onend=finish;speech.onerror=finish;
   // Browsers sometimes block speech before a gesture; never leave the card waiting for an event that won't come.
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(spotlight!==current||index!==current.clock.index||!voiceOn||panel.hidden){finish();return;}
    current.voiceWatch=setTimeout(()=>{if(spotlight===current&&index===current.clock.index){speechSynthesis.cancel();finish();}},2800);
    try{speechSynthesis.speak(speech);}catch{finish();}
   }));
  }catch{finish();}
 }
 return true;
}
function showField(t,replay){
 const hole=room.hole,match=matchOf(room),roundKey=room.code+':'+match+':'+hole;
 const s=session,current=course;
 const active=()=>session===s&&room?.stage==='recap'&&matchOf(room)===match&&room.hole===hole;
 if(boothTape&&!fieldLoading&&replay.ready===false&&t<replay.start-650&&performance.now()>=fieldRetry){
  fieldLoading=true;
  call('replayReady',{hole}).then(v=>{if(active())syncRoom(v.room);}).catch(()=>{}).finally(()=>{
   if(active()){fieldLoading=false;fieldRetry=performance.now()+700;}
  });
 }
 if(!boothTape&&!fieldLoading&&performance.now()>=fieldRetry){
  fieldLoading=true;
  call('replay',{hole:room.hole}).then(async v=>{
   if(!active())return;
   const tape=await Booth.parallelTimelineAsync(G,current,v.tracks,active);
   if(active()&&tape)boothTape=tape;
  }).catch(()=>{}).finally(()=>{
   if(active()){fieldLoading=false;fieldRetry=performance.now()+(boothTape?0:700);}
  });
 }
 if(t<replay.start)return {stroke:0,total:0,balls:[],field:true,commentary:false};
 let commentary=t>=replay.end&&replay.cards.length>0;
 if(room.courseVersion>=6)commentary=showSpotlight(roundKey,replay.cards,t-replay.end);
 else {
  const key=roundKey+(commentary?':cards':':motion');
  if(key!==boothKey){
   boothKey=key;$('booth').hidden=!commentary;
   if(commentary)$('booth').replaceChildren(...replay.cards.map(p=>boothCaption(p.kind==='best'?'Best':'Worst',p.name,strokes(p.score),p.line,p.kind)));
  }
  if(commentary)speakLines(key,replay.cards.map(p=>p.line),t<replay.end+2200);
 }
 if(!boothTape)return {stroke:0,total:0,balls:[],field:true,commentary};
 return {...Booth.parallelFrame(G,boothTape,t-replay.start,replay.end-replay.start),field:true,commentary};
}
function showBooth(t){
 if(!session.host)return null;
 const replay=room.stage==='recap'?room.recap:null,w=room.stage==='final'?room.winner:null;
 if(replay?.field)return showField(t,replay);
 if(room.stage==='final'&&room.finalCards?.length){
  if(room.courseVersion>=6){showSpotlight('final:'+room.code+':'+matchOf(room),room.finalCards,t-(room.finalStarted??t));return null;}
  const key='final:'+room.hole;
  if(boothKey!==key){
   boothKey=key;$('booth').hidden=false;
   $('booth').replaceChildren(...room.finalCards.map(p=>boothCaption(p.kind==='winner'?'Winner':'Last place',p.name,strokes(p.score),p.line,p.kind)));
  }
  speakLines(key,room.finalCards.map(p=>p.line));return null;
 }
 const key=replay?'recap:'+room.hole:w?'award:'+room.hole:'';
 if(key!==boothKey){
  boothKey=key;$('booth').hidden=!key;
  const cards=replay?replay.entries.map(p=>boothCaption(
   replay.entries.length===1?'Replay':p.kind==='best'?(p.tied?'Tied best':'Best'):(p.tied?'Tied worst':'Worst'),
   p.name,p.shots.length?(strokes(p.score)+(p.score===9?' · Not holed':'')):'No shots',p.line,p.kind
  )):w?[boothCaption(w.count===1?'Winner':'Tied winners',
   w.names.join(', ')+(w.count>w.names.length?' + '+(w.count-w.names.length):''),strokes(w.total),w.line,'winner')]:[];
  $('booth').replaceChildren(...cards);
  if(replay)boothTape=Booth.parallelTimeline(G,course,replay.entries);
 }
 if(w)speakLines(key,[w.line]);
 if(!replay||!boothTape)return null;
 const elapsed=t-replay.start;
 speakLines(key,replay.entries.map(p=>p.line),elapsed>=0&&elapsed<2400);
 return Booth.parallelFrame(G,boothTape,elapsed,replay.until-replay.start);
}

const SESSION='party-golf-seat-v1', COLORS={mint:'#62ffbe',gold:'#ffce65',flame:'#ff775e',ocean:'#54cfff',orchid:'#e6a7ff',white:'#f1fffd'};
const labels=['Smiley','Serious portrait','Surprised face','Access denied','Rotisserie chicken','Rubber chicken','Shark','Startled Possum','Grumpy Fish','Laser Lightshow'];
const avatarSrc=id=>'./avatars/ball-'+id+([8,9].includes(id)?'.svg':'.jpg');
const clean=s=>s.toUpperCase().replace(/[^A-HJ-NP-Z]/g,'').slice(0,4);
const matchOf=r=>r?.match??0;
const freshKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
let soloSetup=false,soloOptions=null,soloFinish='',session=null,room=null,me=null,layout='landing', cursor=0, roster=new Map(), pixels=new Map(), photoQueue=[],photoActive=0;
let course=null,baseCanvas=null, viewBounds=null, localShot=null,drag=null,selected=0,trail='mint',photo='',mode='',codeJob=0,photoJob=0;
let clock=Date.now()-performance.now(),clockReady=false,currentTimer=0,pollJob=0,noticeTimer=0,busy=false,advancing=false,advanceAt=0,waitUntil=0, raf=0;
let width=0,height=0,zoom=1,ox=0,oy=0,dpr=1,scoreboard='';
const replays=new Map(), seen=new Map(), rowCache=new Map(), bursts=[];
function save(){try{if(session&&!session.solo)sessionStorage.setItem(SESSION,JSON.stringify(session));else sessionStorage.removeItem(SESSION);}catch{}}
function say(s=''){clearTimeout(noticeTimer);$('notice').textContent=s;$('notice').hidden=!s;if(s)noticeTimer=setTimeout(()=>say(),4400);}
function show(id){layout=id; for(const name of ['landing','setup','joiner','game'])$(name).hidden=name!==id;document.body.classList.toggle('in-game',id==='game');if(id==='game'&&!raf)raf=requestAnimationFrame(draw);}
async function call(op,data={}){
 if(soloOnly||session?.solo)throw Error('Solo does not use a server.');
 const stamp=performance.now();
 const resp=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:session?.code,token:session?.token,id:session?.id,op,match:matchOf(room),courseVersion:8,...data}),cache:'no-store',signal:AbortSignal.timeout(9000)});
 const result=await resp.json();
 if(!resp.ok)throw Object.assign(new Error(result.error||'Lobby unavailable.'),{status:resp.status});
 if(typeof result.server==='number'){
  const receive=performance.now(),estimate=result.server-(stamp+receive)/2;
  if(!clockReady){clock=estimate;clockReady=true;}
  else if(receive-stamp<800){clock+=G.clamp((estimate-clock)*.18,-80,80);}
 }
 return result;
}
const serverTime=()=>performance.now()+clock;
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
 resetBooth();
 session=s;save();cursor=0;roster.clear();replays.clear();seen.clear();pixels.clear();rowCache.clear();photoQueue=[];scoreboard='';localShot=null;me=null;if(!r)clockReady=false;course=null;room=null;currentTimer=0;advancing=false;advanceAt=0;
 document.body.classList.remove('solo');$('soloActions').hidden=true;
 document.body.classList.toggle('player',!s.host);document.body.classList.toggle('host',s.host);
 if(s.host)qr(s.code);
 show('game');if(r)syncRoom(r);clearTimeout(pollJob);poll();
}
function exitRoom(msg=''){resetBooth();clearTimeout(pollJob);session=null;room=null;course=null;drag=null;busy=false;save();show('landing');say(msg);if(!soloOnly){const u=new URL(location.href);u.searchParams.delete('join');history.replaceState(null,'',u);}}
function setup(isSolo){
 soloSetup=isSolo;$('setupTitle').textContent=isSolo?'Solo Play':'Make Lobby';
 $('setupSubmit').textContent=isSolo?'Start round':'Make Lobby';
 $('ballMode').hidden=isSolo;$('ballMode').disabled=isSolo;show('setup');
}
function startSolo(options){
 clearTimeout(pollJob);resetBooth();releaseDrag();
 soloOptions={...options};soloFinish='';session={host:false,solo:true,id:'solo'};save();
 clock=Date.now()-performance.now();clockReady=false;scoreboard='';room=null;course=null;
 document.body.classList.remove('host');document.body.classList.add('solo','player');
 $('soloActions').hidden=false;$('soloNext').hidden=true;$('roundMessage').hidden=true;
 show('game');loadSoloHole(0,crypto.getRandomValues(new Uint32Array(1))[0],[]);
}
function loadSoloHole(hole,seed,holes){
 const start=serverTime();soloFinish='';$('soloNext').hidden=true;
 syncRoom({...soloOptions,seed,hole,match:0,courseVersion:8,stage:'play',start,deadline:start+60000});
 me={id:session.id,name:'You',avatar:0,trail:'mint',strokes:0,total:holes.reduce((a,b)=>a+b,0),holes:[...holes],pos:course.tee,finished:false,shot:null};
}
function finishSoloHole(reason){
 if(soloFinish)return;
 soloFinish=reason;me.finished=true;const score=reason==='holed'?me.strokes:9;
 me.holes.push(score);me.total+=score;releaseDrag();
 $('soloNext').textContent=room.hole+1===room.count?'See scorecard':'Next hole';$('soloNext').hidden=false;currentTimer=0;
}
function soloHUD(time,remaining){
 if(time-currentTimer<70)return;currentTimer=time;
 if(room.stage==='play'&&!soloFinish&&!localShot&&remaining<=0)finishSoloHole('time');
 $('remaining').textContent=room.stage==='final'?'Final':soloFinish?'':Math.max(0,Math.ceil(remaining/1000))+'s';
 let message='';
 if(room.stage==='final')message=strokes(me.total)+' total | Par '+G.parForComplexity(room.complexity)*room.count;
 else if(soloFinish==='holed')message=G.scoreTerm(me.strokes,currentPar())+' | Holed in '+strokes(me.strokes);
 else if(soloFinish)message=(soloFinish==='time'?'Time expired':'Stroke limit')+' | 9 on the scorecard';
 const notice=$('roundMessage');if(notice.textContent!==message)notice.textContent=message;notice.hidden=!message;notice.classList.toggle('holed-result',!!message);
 $('strokeText').textContent=room.stage==='final'?'':('Strokes: '+me.strokes);
 $('hint').textContent=soloFinish?('Total: '+strokes(me.total)):localShot?'Rolling.':'Drag anywhere to putt';
}
$('soloNext').onclick=()=>{
 if(!session?.solo)return;
 if(room.stage==='final'){startSolo(soloOptions);return;}
 if(!soloFinish)return;
 if(room.hole+1<room.count){loadSoloHole(room.hole+1,room.seed,me.holes);return;}
 room.stage='final';$('soloNext').textContent='Play again';
 roster.clear();roster.set(me.id,me);updateScores();$('ranking').hidden=false;currentTimer=0;
};
$('soloExit').onclick=()=>{document.body.classList.remove('solo');$('soloActions').hidden=true;exitRoom();};
$('make').onclick=()=>setup(false);$('solo').onclick=()=>setup(true);$('join').onclick=()=>viewJoin();for(const b of document.querySelectorAll('[data-back]'))b.onclick=()=>{++codeJob;show('landing');say();};
$('code').oninput=lookup;
for(const id of ['complexity','obstacleCount']){
 const slider=$(id),readout=$(id+'Value');
 slider.oninput=()=>{readout.value=slider.value+'%'+(id==='complexity'?' | Par '+G.parForComplexity(Number(slider.value)):'');};
}
$('makeForm').onsubmit=async e=>{
 e.preventDefault();if(busy)return;const form=new FormData(e.target),button=e.submitter;
 if(soloSetup){startSolo({count:Number(form.get('count')),complexity:Number(form.get('complexity')),obstacleCount:Number(form.get('obstacleCount'))});return;}
 busy=button.disabled=true;
 try{const v=await call('make',{mode:form.get('mode'),count:Number(form.get('count')),complexity:Number(form.get('complexity')),obstacleCount:Number(form.get('obstacleCount')),showcase:true,allReplay:true});startSession({host:true,code:v.room.code,token:v.token},v.room);}
 catch(e){say(e.message);}finally{busy=button.disabled=false;}
};
$('joinForm').onsubmit=async e=>{
 e.preventDefault();if(busy||!mode)return;busy=$('joinSubmit').disabled=true;
 try{const v=await call('join',{code:$('code').value,name:$('name').value,trail,...(mode==='preset'?{avatar:selected}:{photo})});
  startSession({host:false,code:v.room.code,id:v.id,token:v.token,localPhoto:mode==='selfie'?photo:''},v.room);
 }catch(e){if(e.status===409){++codeJob;show('landing');}say(e.message);}finally{busy=$('joinSubmit').disabled=false;}
};
$('copy').onclick=async()=>{const url=urlFor(session.code).href;try{await navigator.clipboard.writeText(url);say('Join link copied.');}catch{say(url);}};
$('start').onclick=async()=>{if(busy||roster.size<2)return;busy=true;$('start').disabled=true;try{const v=await call('start');syncRoom(v.room);}catch(e){say(e.message);}finally{busy=false;}};
$('close').onclick=()=>$('end').showModal();$('cancelEnd').onclick=()=>$('end').close();
$('confirmEnd').onclick=async()=>{if(busy)return;busy=true;try{await call('close');$('end').close();exitRoom('Lobby closed.');}catch(e){say(e.message);}finally{busy=false;}};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{say('Fullscreen is unavailable in this browser.');}};
$('playAgain').onclick=async()=>{
 if(!session?.host||room?.stage!=='final'||busy)return;
 const s=session;busy=$('playAgain').disabled=true;
 try{const v=await call('playAgain');if(session===s)syncRoom(v.room);}
 catch(e){if(session===s)say(e.message);}
 finally{busy=$('playAgain').disabled=false;}
};
function syncRoom(r){
 const newMatch=matchOf(r)>matchOf(room),newHole=newMatch||room?.hole!==r.hole;
 if(room&&(matchOf(r)<matchOf(room)||(!newMatch&&r.hole<room.hole)))return false;
 if(!newMatch&&room?.stage==='final'&&r.stage!=='final')return false;
 if(!newHole&&room?.stage==='recap'&&(r.stage==='play'||(room.recap?.ready===true&&r.recap?.ready===false)))return false;
 if(newMatch){roster.clear();scoreboard='';advanceAt=0;advancing=false;}
 if(newHole||room?.stage!==r.stage){resetBooth();if(r.stage==='recap'){replays.clear();bursts.length=0;localShot=null;drag=null;}}

 room=r;
 $('voice').hidden=!(session.host&&r.showcase&&voiceAvailable);
 if(newHole||!course){if(newHole)me=null;cursor=0;replays.clear();seen.clear();bursts.length=0;localShot=null;releaseDrag();waitUntil=0;course=G.generate(r.seed,Math.max(0,r.hole),r.courseVersion||1,r);buildCourse();}
 $('holeText').textContent=r.stage==='lobby'?'':('Hole '+(r.hole+1)+' / '+r.count+' | Par '+currentPar());
 $('start').hidden=r.stage!=='lobby';
 $('playAgain').hidden=!(session.host&&r.stage==='final');
 if(newMatch){$('start').disabled=true;$('remaining').textContent='';$('roundMessage').hidden=true;currentTimer=0;updateScores();}
 $('ranking').hidden=!!session.solo;
 $('hostPanel').hidden=r.stage!=='lobby';
 document.body.classList.toggle('round-active',r.stage!=='lobby');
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
 const shot=p.shot;if(room.stage!=='play'||!shot||seen.get(p.id)===shot.key)return;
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
 if(!session?.host&&!session?.solo)return;
 const sorted=[...roster.values()].sort((a,b)=>(a.finished?a.total:a.total+a.strokes)-(b.finished?b.total:b.total+b.strokes)||b.holes.length-a.holes.length||a.joined-b.joined);
 const stamp=JSON.stringify([room.hole,room.stage,room.count,...sorted.map(p=>[p.id,p.strokes,p.finished,p.total,p.holes,picture(p)?.src||''])]);
 if(stamp===scoreboard)return;
 scoreboard=stamp;
 const head=$('scoreHead'),body=$('leaders');
 if(head.children.length!==room.count+2){
  head.replaceChildren();
  for(const title of ['Player',...Array.from({length:room.count},(_,i)=>i+1),'Total']){
   const cell=document.createElement('th');cell.scope='col';cell.textContent=title;
   if(typeof title==='number')cell.setAttribute('aria-label','Hole '+title);
   head.append(cell);
  }
 }
 for(const [id,row] of rowCache)if(!roster.has(id)){row.remove();rowCache.delete(id);}
 const rows=[];
 for(const p of sorted){
  let row=rowCache.get(p.id);
  if(!row){
   row=document.createElement('tr');
   const label=document.createElement('th'),img=document.createElement('img'),name=document.createElement('span');
   label.scope='row';img.className='avatar';img.alt='';name.className='playerName';name.textContent=p.name;label.title=p.name;
   label.append(img,name);row.append(label);rowCache.set(p.id,row);
  }
  const img=row.firstElementChild.firstElementChild,src=picture(p)?.src;
  img.hidden=!src;if(src&&img.src!==src)img.src=src;
  while(row.children.length<room.count+2)row.append(document.createElement('td'));
  for(let i=0;i<room.count;i++){
   const cell=row.children[i+1],active=i===room.hole&&room.stage==='play'&&!p.finished;
   cell.textContent=p.holes[i]??(active?p.strokes:'–');cell.classList.toggle('current',i===room.hole&&room.stage==='play');
   if(active)cell.setAttribute('aria-label',p.strokes+' strokes in progress');else cell.removeAttribute('aria-label');
  }
  row.lastElementChild.textContent=p.total+(!p.finished&&room.stage==='play'?p.strokes:0);
  rows.push(row);
 }
 body.replaceChildren(...rows);
}

async function poll(){
 const s=session;if(!s)return;
 try{
  const v=await call('state',{since:cursor,hole:room?.hole,stage:room?.stage});
  if(s!==session)return;
  if(syncRoom(v.room)===false)return;
  if(s.host){if(v.full)roster.clear();for(const p of v.players)accept(p);cursor=v.since;$('start').disabled=busy||roster.size<2;updateScores();maybeAdvance();}
  else accept(v.me);
 }catch(e){if(s!==session)return;if([401,403,404,426].includes(e.status)){exitRoom(e.message);return;}}
 finally{if(s===session){clearTimeout(pollJob);pollJob=setTimeout(poll,s.host&&room?.stage==='play'?630:room?.stage==='play'?1100:1450);}}
}
async function maybeAdvance(){
 if(!session?.host||advancing||!['play','recap'].includes(room?.stage)||performance.now()<advanceAt)return;
 const t=serverTime(), modern=room.courseVersion>=6;
 const all=roster.size>0&&[...roster.values()].every(p=>p.finished&&!replays.has(p.id)&&(!modern||p.shot?.sunk===true));
 const commentaryDone=modern&&room.stage==='recap'&&spotlight?.clock.done===true;
 if(room.stage==="recap"?(!commentaryDone&&(t<room.recapUntil||(modern&&spotlight))):!all&&t<room.deadline+(modern?0:2500))return;
 advancing=true;advanceAt=performance.now()+1250;
 const current=session;
 try{const v=await call('advance',{hole:room.hole,stage:room.stage,commentaryDone});if(current===session)syncRoom(v.room);}catch{}finally{advancing=false;}
}
function buildCourse(){
 const greens=[['#4a932e','#4f992f','#356f27'],['#418b2c','#478f2e','#2d6825'],['#498c27','#508f2a','#356920'],['#438c34','#488f38','#30692c']][course.tone];
 const xs=course.cells.map(x=>x[0]),ys=course.cells.map(x=>x[1]);viewBounds={l:Math.min(...xs)*G.U-16,r:(Math.max(...xs)+1)*G.U+16,t:Math.min(...ys)*G.U-15,b:(Math.max(...ys)+1)*G.U+15};
 const {l,r,t,b:bottom}=viewBounds;
 const b=document.createElement('canvas'),quality=2;
 b.width=Math.ceil((r-l)*quality);b.height=Math.ceil((bottom-t)*quality);
 const c=b.getContext('2d');c.scale(quality,quality);c.translate(-l,-t);
 const walls=new Path2D();
 for(const loop of G.boundaries(course)){
  walls.moveTo(...loop[0]);
  for(const point of loop.slice(1))walls.lineTo(...point);
  walls.closePath();
 }
 // Paint continuous rows through one outline; never tile the grass with individual rects.
 c.save();c.clip(walls);
 c.fillStyle=greens[0];c.fillRect(l,t,r-l,bottom-t);
 c.fillStyle=greens[1];
 for(let y=Math.floor(t/G.U);y*G.U<bottom;y++)if(Math.abs(y%2)===1)c.fillRect(l,y*G.U,r-l,G.U);
 // Texture is baked once into the backdrop, not redrawn every frame.
 const rng=(()=>{let seed=course.seed^123456;return()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;})();
 for(let i=0;i<6500;i++){const x=l+rng()*(r-l),y=t+rng()*(bottom-t);c.fillStyle=i%3===0?'#c8e58719':'#23401f1a';c.fillRect(x,y,.9+rng()*1.5,.8+rng()*2);}
 for(const ramp of course.ramps||[]){

  const horizontal=ramp.axis==='x',downhill=ramp.down;
  const rises=ramp.uphill??(downhill>0);
  const travel=rises?-downhill:downhill;
  const x0=ramp.x+(horizontal&&travel<0?ramp.w:0),y0=ramp.y+(!horizontal&&travel<0?ramp.h:0);
  const x1=x0+(horizontal?ramp.w*travel:0),y1=y0+(!horizontal?ramp.h*travel:0);
  // Shade from the entrance, on the actual course axis. No screen-facing light direction.
  const shade=c.createLinearGradient(x0,y0,x1,y1);
  shade.addColorStop(0,greens[Math.floor(y0/G.U)%2]);
  shade.addColorStop(1,rises?'#e8f4c7':'#233e26');
  c.save();
  c.globalAlpha=.5;
  c.fillStyle=shade;c.fillRect(ramp.x,ramp.y,ramp.w,ramp.h);
  c.restore();
  c.save();
  c.translate(ramp.x+(horizontal?ramp.w:0),ramp.y);
  if(horizontal)c.rotate(Math.PI/2);
  const w=horizontal?ramp.h:ramp.w,h=horizontal?ramp.w:ramp.h,down=horizontal?-downhill:downhill;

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
 c.strokeStyle='#f7f4db';c.lineWidth=5;c.stroke(walls);
 const [tx,ty]=course.tee;c.strokeStyle='#ddffc598';c.lineWidth=2;c.setLineDash([4,5]);c.beginPath();c.arc(tx,ty,20,0,Math.PI*2);c.stroke();c.setLineDash([]);
 const [x,y]=course.cup;c.fillStyle='#112a17';c.beginPath();c.arc(x,y,17,0,2*Math.PI);c.fill();c.lineWidth=3;c.strokeStyle='#f3ffd9';c.stroke();
 baseCanvas=b;
}
function setWorld(){
 const rect=canvas.getBoundingClientRect();if(rect.width<5||rect.height<5)return false;
 const ratio=Math.min(devicePixelRatio||1,2,4096/Math.max(rect.width,rect.height),Math.sqrt(8000000/(rect.width*rect.height)));if(rect.width!==width||rect.height!==height||dpr!==ratio){width=rect.width;height=rect.height;dpr=ratio;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}
 const bounds=viewBounds,pad=Math.min(14,width/4,height/4),z=Math.min((width-pad)/(bounds.r-bounds.l),(height-pad)/(bounds.b-bounds.t));
 const cx=(bounds.r+bounds.l)/2,cy=(bounds.b+bounds.t)/2,baseX=width/2-cx*z,baseY=height/2-cy*z;
 zoom=z;ox=baseX;oy=baseY;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);ctx.translate(ox,oy);ctx.scale(zoom,zoom);return true;
}
function replay(p,time){
 const a=p.id===session.id&&localShot?localShot:replays.get(p.id);
 if(!a)return {xy:p.pos||course.tee,playing:false};
 const f=a.frames,t=Math.max(0,time-a.start)*.12,end=f.at(-1)[2],dtime=(time-a.start);
 if(t>=end&&dtime>Math.max(a.ms,420)+170){
  if(session.solo&&a===localShot){localShot=null;if(a.sunk)finishSoloHole('holed');else if(me.strokes>=8)finishSoloHole('limit');}
  else if(a!==localShot)replays.delete(p.id);
  return {xy:[f.at(-1)[0],f.at(-1)[1]],playing:false};
 }
 let j=0;while(j+1<f.length&&f[j+1][2]<=t)j++;
 const n=f[Math.min(j+1,f.length-1)],v=f[j],pct=G.clamp((t-v[2])/Math.max(1,n[2]-v[2]),0,1);
 while(a.hitIndex<j){const particle=f[++a.hitIndex];if(particle[3]&&particle[3]!=='slide'){if(bursts.length>=120)bursts.shift();bursts.push({x:particle[0],y:particle[1],t:time,c:particle[3]==='cup'?'#ffdf74':COLORS[p.trail],cup:particle[3]==='cup'});}}
 return {xy:[v[0]+(n[0]-v[0])*pct,v[1]+(n[1]-v[1])*pct],f,j,playing:true,sunk:a.sunk&&t>=end};
}
function obstacleDraw(o,t){
 if(o.type==='bumper'){
  const {x,y,r}=o;
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle='#143b37';ctx.fill();
  ctx.strokeStyle='#f4cd77';ctx.lineWidth=2;ctx.stroke();
  ctx.beginPath();ctx.arc(x,y,Math.max(3,r*.44),0,2*Math.PI);ctx.fillStyle='#acebb2';ctx.fill();

 }else if(o.type==='square'||o.type==='triangle'){
  ctx.fillStyle='#f7f4db';ctx.beginPath();ctx.moveTo(...o.points[0]);
  for(const p of o.points.slice(1))ctx.lineTo(...p);
  ctx.closePath();ctx.fill();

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
 const [x,y]=info.xy,color=info.ink||COLORS[p.trail]||COLORS.mint;
 if(info.playing&&info.j>0){const start=Math.max(0,info.j-9);
  for(let k=start;k<=info.j;k++){const a=info.f[k],b=k<info.j?info.f[k+1]:info.xy;
   ctx.globalAlpha=.08+.61*(k-start+1)/(info.j-start+1);ctx.lineWidth=2+6*(k-start+1)/(info.j-start+1);ctx.lineCap='round';ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}
  ctx.globalAlpha=1;
 }
 if(info.sunk)return;
 ctx.save();ctx.beginPath();ctx.arc(x,y,10.5,0,7);ctx.clip();ctx.fillStyle=color;ctx.fillRect(x-12,y-12,24,24);
 const img=picture(p);if(img?.complete&&img.naturalWidth)ctx.drawImage(img,x-11,y-11,22,22);ctx.restore();
 ctx.lineWidth=2;ctx.strokeStyle=color;ctx.beginPath();ctx.arc(x,y,10.5,0,7);ctx.stroke();
 if(info.playing&&session.host&&!info.hideLabel){ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#092620';ctx.strokeText(p.name,x,y+(info.labelOffset??-15),115);ctx.fillStyle='#fff';ctx.fillText(p.name,x,y+(info.labelOffset??-15),115);}
}
function hud(time,remaining){
 if(time-currentTimer<100)return;currentTimer=time;
 if(room.stage==='lobby')$('remaining').textContent=session.host?(roster.size<2?roster.size+' / 2 needed':roster.size+' joined'):'Waiting for host';
 else if(room.stage==='recap'){if(!session.host)$('remaining').textContent='Replay';}
 else if(room.stage==='final')$('remaining').textContent='Final';
 else if(session.host)$('remaining').textContent=[...roster.values()].filter(p=>p.finished).length+'/'+roster.size+' finished · '+Math.max(0,Math.ceil(remaining/1000))+'s';
 else $('remaining').textContent=Math.max(0,Math.ceil(remaining/1000))+'s';
 let text='';
 const holed=!session.host&&room.stage!=='lobby'&&me?.finished&&me.shot?.sunk&&!localShot&&!replays.has(me.id);
 if(holed)text=G.scoreTerm(me.strokes,currentPar())+' | Holed in '+strokes(me.strokes);
 else if(room.stage==='lobby'&&!session.host)text='Waiting for host';
 else if(room.stage==='final'){
  if(session.host&&(room.winner||room.finalCards?.length))text='';
  else if(session.host){const best=Math.min(...[...roster.values()].map(p=>p.total));const winners=[...roster.values()].filter(p=>p.total===best);text=winners.length===1?winners[0].name+' wins':winners.length>1?'Tie · '+best+' strokes':'Final scores';}
  else text=me?me.total+' strokes':'Finished';
 }else if(room.stage==='recap'&&!session.host)text='Replay on main screen';
 else if(room.stage==='play'&&serverTime()<room.start)text='Hole '+(room.hole+1)+' | Par '+currentPar();
 else if(room.stage==='play'&&!session.host&&me?.finished&&!replays.has(me.id))text=me.shot?.sunk?'':'Stroke limit';
 if(text!==$('roundMessage').textContent){
  if(holed){const title=document.createElement('strong'),detail=document.createElement('small');title.textContent=G.scoreTerm(me.strokes,currentPar());detail.textContent=' | Holed in '+strokes(me.strokes);$('roundMessage').replaceChildren(title,detail);}
  else $('roundMessage').textContent=text;
 }$('roundMessage').hidden=!text;$('roundMessage').classList.toggle('holed-result',!!holed);
 if(!session.host){$('strokeText').textContent=room.stage==='play'?'Strokes: '+(me?.strokes||0):'';$('hint').textContent=holed?'Total: '+strokes(me.total):room.stage!=='play'?'':me?.finished?'Total: '+me.total:localShot||replays.size?'Rolling…':'Drag anywhere to putt';}
 if(session.host){updateScores();maybeAdvance();}
}
function draw(time){
 raf=0;if(layout!=='game'||!session)return;raf=requestAnimationFrame(draw);if(!course||!room)return;

 const t=serverTime(),highlight=showBooth(t),remain=room.deadline-t;
 if(!setWorld())return;
 ctx.drawImage(baseCanvas,viewBounds.l,viewBounds.t,viewBounds.r-viewBounds.l,viewBounds.b-viewBounds.t);
 const phases=highlight?.balls.filter(x=>x.a.playing&&!x.a.sunk).map(x=>x.a.phase)||[];
 for(const o of course.obstacles){
  obstacleDraw(o,phases[0]??Math.max(0,(t-room.start)/1000));
  // Replay the other historical spinner angle faintly, without hiding either ball.
  if(o.type==='wheel'&&phases.length>1&&Math.abs(Math.sin(o.omega*(phases[1]-phases[0])))>.16){
   ctx.save();ctx.globalAlpha=.32;obstacleDraw(o,phases[1]);ctx.restore();
  }
 }
 if(highlight)for(const {p,a} of highlight.balls){
  drawBall(p,highlight.field?{...a,hideLabel:highlight.balls.length>12}:{...a,ink:p.kind==='worst'?'#ffad97':'#88ffcc',labelOffset:p.kind==='worst'?23:-15});
 }
 if(highlight&&time-currentTimer>=100)$('remaining').textContent=highlight.commentary?'Hole results':highlight.total?'Replay · Shot '+highlight.stroke+' / '+highlight.total:'Replay';

 const active=room.stage==='play'?(session.host?[...roster.values()]:me?[me]:[]):[];
 const drawn=active.map(p=>({p,a:replay(p,time)})).sort((a,b)=>Number(a.a.playing)-Number(b.a.playing));
 for(const {p,a} of drawn){if(!p.finished||a.playing)drawBall(p,a);}
 for(let i=bursts.length-1;i>=0;i--){const b=bursts[i],ratio=(time-b.t)/420;if(ratio>=1){bursts.splice(i,1);continue;}ctx.beginPath();ctx.arc(b.x,b.y,9+ratio*(b.cup?41:23),0,7);ctx.strokeStyle=b.c||'#fff';ctx.lineWidth=b.cup?4:2;ctx.globalAlpha=(1-ratio)*.86;ctx.stroke();}ctx.globalAlpha=1;
 if(drag){const [x,y]=drag.ball;const p=vector(drag);const sz=Math.hypot(p.dx,p.dy);if(sz>.02){
  ctx.strokeStyle='#f4ffdf';ctx.lineWidth=2.5;ctx.setLineDash([4,5]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+p.dx*88,y+p.dy*88);ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle=COLORS[me?.trail]||COLORS.mint;ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,17,-Math.PI/2,-Math.PI/2+Math.min(1,sz)*Math.PI*2);ctx.stroke();
 }}
 if(session.solo)soloHUD(time,remain);else hud(time,remain);
}
const vector=d=>G.dragVector(d.x0-d.x1,d.y0-d.y1,d.span,room?.courseVersion??5);
function releaseDrag(){drag=null;$('meter').firstElementChild.style.transform='scaleX(0)';}
$("game").onpointerdown=e=>{
 if(!session||session.host||room?.stage!=='play'||serverTime()<room.start||serverTime()>=room.deadline||!me||me.finished||localShot||replays.has(me.id)||performance.now()<waitUntil||drag||e.button!==0)return;
 if(e.target.closest('button, a, input, select, textarea, label, [role="button"]'))return;
 const p=me.pos||course.tee;
 e.preventDefault();$('game').setPointerCapture(e.pointerId);drag={id:e.pointerId,x0:e.clientX,y0:e.clientY,x1:e.clientX,y1:e.clientY,span:G.clamp(Math.min(innerWidth,innerHeight)*.40,112,184),ball:p};
};
$("game").onpointermove=e=>{if(drag?.id!==e.pointerId)return;drag.x1=e.clientX;drag.y1=e.clientY;const v=vector(drag);$('meter').firstElementChild.style.transform='scaleX('+Math.hypot(v.dx,v.dy)+')';};
$("game").onpointercancel=e=>{if(drag?.id===e.pointerId)releaseDrag();};$("game").onlostpointercapture=$("game").onpointercancel;
$("game").onpointerup=async e=>{
 if(drag?.id!==e.pointerId)return;drag.x1=e.clientX;drag.y1=e.clientY;const {dx,dy}=vector(drag),start=drag.ball;releaseDrag();
 if(Math.hypot(dx,dy)<.035||room?.stage!=='play'||serverTime()>=room.deadline)return;
 const key=freshKey(),hole=room.hole,match=matchOf(room),s=session,shot=G.simulate(course,start,dx,dy,Math.max(0,(serverTime()-room.start)/1000));
 localShot={...shot,key,frames:shot.path,start:performance.now(),hitIndex:0};
 if(s.solo){me.strokes++;me.pos=shot.end;me.shot=shot;return;}
 waitUntil=performance.now()+850;
 try{let v;const data={hole,match,shotId:key,dx,dy};try{v=await call('shot',data);}catch(e){if(e.status&&e.status<500)throw e;v=await call('shot',data);}
  if(s===session&&matchOf(room)===match&&room.hole===hole&&syncRoom(v.room)!==false){accept(v.me);waitUntil=Math.max(waitUntil,performance.now()+90);}
 }catch(e){if(s===session&&matchOf(room)===match&&room.hole===hole){localShot=null;say(e.message);}}
};
setVoice(voiceOn);
$('voice').onclick=()=>{setVoice(!voiceOn);try{localStorage.setItem('party-golf-narrator',voiceOn?'on':'off');}catch{}};
if(soloOnly){$('make').hidden=true;$('join').hidden=true;$('games').hidden=true;}
else{
choices();
const query=clean(new URL(location.href).searchParams.get('join')||'');
let saved;try{saved=JSON.parse(sessionStorage.getItem(SESSION));}catch{}
if(saved?.token&&(!query||saved.code===query)&&!(saved.host&&query))startSession(saved);
else if(query)viewJoin(query);
}
