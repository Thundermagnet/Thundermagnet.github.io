
import {GAMES,createChallenge,evaluate,mountChallenge} from './games-v5.js';
import {mountSpectacle,STAGES} from './spectacle-v4.js';
import {JOB_ORDER,makeSequence,metrics,powerLabel,TIMES,RECAP,workQuality,pointFlight,trialDuration} from './match-v4.js';

const $=id=>document.getElementById(id),visible=(id,on)=>{$(id).hidden=!on;};
const set=(id,v)=>{const s=String(v??''),el=$(id);if(el.textContent!==s)el.textContent=s;};
const fmt=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
const pct=(n,total)=>Math.min(1,Math.max(0,n/(total||1)));
const meta=id=>GAMES.find(g=>g.id===id);
const job=id=>JOB_ORDER.find(g=>g.id===id);
const installation=i=>JOB_ORDER[i]?.install??STAGES[i];
const stageName=i=>installation(i)??'Rig on the stand';
const rand=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const get=(k,def)=>{try{return localStorage.getItem(k)??def;}catch{return def;}};
const put=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
const save=s=>{try{s?sessionStorage.setItem('ntsp.party',JSON.stringify(s)):sessionStorage.removeItem('ntsp.party');}catch{}};
const load=()=>{try{return JSON.parse(sessionStorage.getItem('ntsp.party'));}catch{return null;}};
const offline=globalThis.NT_OFFLINE===true;
const escapeCode=v=>String(v??'').toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,4);
const apiBase=offline?null:'https://nuclear-test-site-party-539216560487.us-central1.run.app/games/nuclear-test-site-party/api/rooms';
let mode='',session=null,state=null,run=null,epoch=0,pollTimer=0,offset=0,lastServer=-Infinity;
let activeRound='',dispose=null,spectacle=null,cues=null,inviteKey='',teamKey='',crewKey='',mounted=false;
let audio=null,sound=get('ntsp.sound','on')==='on',cueKey='';
let receipt=null,sending=0;
const now=()=>Date.now()+offset;

const FINALE_AUDIO=['00-dud.wav','01-thump.wav','02-boom.wav','03-roll.wav','04-thunder.wav','05-grand.wav','grand-exit.wav'];
const cueBuffers=new Map(),playingCues=new Set();let takeAudioKey='',startedTakeCue=false,startedExitCue=false;
function finaleTier(quality){return quality<=0?0:1+[.18,.36,.60,.83].filter(x=>quality>=x).length;}
function prepareFinaleClip(i){
 if(!sound||!audio)return null;
 if(!cueBuffers.has(i)){
  const bytes=globalThis.NT_AUDIO_LOADER?Promise.resolve().then(()=>globalThis.NT_AUDIO_LOADER(FINALE_AUDIO[i])):fetch(new URL('./solo_audio/'+FINALE_AUDIO[i],import.meta.url)).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();});
  const pending=bytes.then(b=>audio.decodeAudioData(b)).catch(()=>{cueBuffers.delete(i);return null;});
  cueBuffers.set(i,pending);
 }return cueBuffers.get(i);
}
function silenceTake(){for(const n of playingCues){try{n.stop();}catch{}}playingCues.clear();}
function playFinaleClip(i){
 const runEpoch=epoch;prepareFinaleClip(i)?.then(buffer=>{
  if(!buffer||!sound||audio.state!=='running'||runEpoch!==epoch||!['detonation','results'].includes(state?.phase))return;
  const node=audio.createBufferSource(),gain=audio.createGain();node.buffer=buffer;gain.gain.value=i===6?.64:.82;
  node.connect(gain).connect(audio.destination);playingCues.add(node);node.onended=()=>playingCues.delete(node);node.start();
  document.body.dataset.finaleCue=FINALE_AUDIO[i];
 });
}
function finaleSignals(s){
 if(mode==='player'||!sound||!audio||!['countdown','detonation'].includes(s.phase))return;
 const key=[epoch,s.attempt,s.finaleEndsAt].join(':');
 if(key!==takeAudioKey){takeAudioKey=key;startedTakeCue=startedExitCue=false;}
 const quality=pct(s.points??0,Math.max(1,s.possible??1)),tier=finaleTier(quality);
 if(!startedTakeCue)prepareFinaleClip(tier);
 if(tier===5&&!startedExitCue)prepareFinaleClip(6);
 if(s.phase!=='detonation')return;
 const t=pct(cues-s.finaleEndsAt,Math.max(1,s.revealAt-s.finaleEndsAt));
 if(!startedTakeCue&&t>=(tier===0?.105:.205)){startedTakeCue=true;playFinaleClip(tier);}
 if(!startedExitCue&&tier===5&&t>=.88){startedExitCue=true;playFinaleClip(6);}
}
function soundUI(){const b=$('sound');b.title=sound?'Sound on':'Sound off';b.setAttribute('aria-pressed',String(sound));}
function armAudio(){if(!sound)return;try{audio??=new AudioContext();if(audio.state==='suspended')void audio.resume();}catch{}}
function tone(notes,character='sine',spacing=.085){
 if(!sound||!audio||audio.state!=='running')return;
 for(const [i,freq] of notes.entries()){
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*spacing;
  o.type=character;o.frequency.value=freq;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.047,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+.3);
  o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.31);
 }
}
function signal(s,seconds){
 if(mode==='player')return;
 const key=[s.phase,s.round,s.stage,s.phase==='countdown'?seconds:''].join(':');
 if(key===cueKey)return;
 const previous=cueKey;cueKey=key;
 if(!previous)return;
 const [oldPhase,oldRound,oldStage]=previous.split(':');
 if(s.phase==='countdown'&&seconds>=1)tone([seconds===1?530:400],'triangle');

 else if(s.phase==='research'&&s.stage>Number(oldStage))tone([523,698,880]);
 else if(s.phase==='research'&&s.round!==Number(oldRound))tone([330,440],'triangle');
}
soundUI();
$('sound').onclick=()=>{sound=!sound;put('ntsp.sound',sound?'on':'off');soundUI();if(sound){armAudio();tone([160]);}else silenceTake();};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}};

function message(s,id='room-error'){set(id,s);visible(id,!!s);}
function busy(form,on){for(const e of form.querySelectorAll('button,input,select'))e.disabled=on;}
async function request(path='',body,auth=session?.token){
 if(offline)throw new Error('Party is unavailable offline.');
 const start=Date.now();
 const r=await fetch(apiBase+path,{cache:'no-store',method:body===undefined?'GET':'POST',signal:AbortSignal.timeout(path.endsWith('/submit')?1300:6500),
  headers:{...(auth?{Authorization:'Bearer '+auth}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},
  body:body===undefined?undefined:JSON.stringify(body)});
 const d=await r.json();
 if(!r.ok)throw Object.assign(new Error(d.error||'Could not reach test control.'),{status:r.status});
 if(Number.isFinite(d.now)&&d.now>=lastServer){
  const raw=d.now-(Date.now()+start)/2;
  offset=lastServer===-Infinity||Math.abs(offset-raw)>1250?raw:offset*.7+raw*.3;
 }
 return d;
}
function apply(data){
 if(!session||!data?.state||data.state.code!==session.code)return;
 const stamp=data.now??-Infinity;
 if(stamp<lastServer)return;
 const attempt=data.state.attempt??1,previous=state?.attempt??1;
 if(state&&(attempt<previous||attempt===previous&&(data.state.round<state.round||state.phase==='results'&&data.state.phase!=='results')))return;
 if(attempt!==previous){
  clearTrial();receipt=null;sending=0;cueKey='';teamKey=crewKey=inviteKey='';
  contributionFeed=createContributionFeed();
 }
 lastServer=stamp;state=data.state;render();
}
const roomPath=()=>'/'+encodeURIComponent(session.code);
async function poll(current){
 if(offline||current!==epoch||!session)return;
 try{
  const data=await request(roomPath());
  if(current!==epoch)return;
  apply(data);
  if($('room-error').textContent==='Reconnecting to test control…')message('');
 }catch(e){
  if(current!==epoch)return;
  if([403,404,410].includes(e.status)){goHome(e.message);return;}
  message('Reconnecting to test control…');
 }finally{if(current===epoch&&session)pollTimer=setTimeout(()=>poll(current),state?.phase==='results'?1750:550);}
}
function startMode(name){
 if(offline&&(name==='host'||name==='player'))return;
 epoch++;clearTimeout(pollTimer);clearTrial();receipt=null;sending=0;cueKey='';crewKey=teamKey=inviteKey='';
 silenceTake();delete document.body.dataset.finaleCue;
 mode=name;state=null;run=null;session=null;offset=0;lastServer=-Infinity;
 document.body.dataset.mode=name;delete document.body.dataset.phase;delete document.body.dataset.trialActive;
 visible('welcome',false);visible('game',true);visible('leave',true);$('home').disabled=false;
 visible('fullscreen',name!=='player'&&!!document.documentElement.requestFullscreen);
 visible('rig',name!=='player');visible('graphics-note',false);visible('crew-panel',false);visible('team-panel',false);
 visible('work',false);visible('holding',false);visible('challenge',false);visible('final-score-panel',false);visible('invite',false);visible('start-cue',false);
 $('leave').title=name==='host'?'Close room':'Exit';$('leave').setAttribute('aria-label',$('leave').title);
 spectacle?.destroy();spectacle=null;message('');
 if(name!=='player'){
  try{
   spectacle=mountSpectacle($('spectacle'),{loadAsset:globalThis.NT_ASSET_LOADER});
   const own=epoch;Promise.resolve(spectacle.ready).then(v=>{if(own===epoch&&v===false)visible('graphics-note',true);}).catch(()=>{if(own===epoch)visible('graphics-note',true);});
  }catch{visible('graphics-note',true);}
 }
}
function goHome(error=''){
 silenceTake();delete document.body.dataset.finaleCue;
 delete document.body.dataset.invited;
 epoch++;clearTimeout(pollTimer);clearTrial();spectacle?.destroy();spectacle=null;
 mode='';state=session=run=null;if(!offline)save(null);
 receipt=null;offset=0;lastServer=-Infinity;cues=null;activeRound='';mounted=false;cueKey='';
 document.body.classList.remove('quality-transferring');
 delete document.body.dataset.mode;delete document.body.dataset.phase;delete document.body.dataset.trialActive;
 visible('welcome',true);visible('game',false);visible('leave',false);visible('fullscreen',false);$('home').disabled=true;
 message(error,'welcome-error');
}
async function leave(){
 if(session?.role==='host'&&state?.phase!=='results'&&!confirm('Close this party room for everyone?'))return;
 if(session?.role==='host'){try{await request(roomPath()+'/close',{});}catch(e){if(![403,404,410].includes(e.status)){message(e.message);return;}}}
 goHome();
}
$('home').onclick=$('leave').onclick=leave;
$('party-open').onclick=()=>{const show=$('party-entry').hidden;visible('party-entry',show);$('party-open').setAttribute('aria-expanded',String(show));if(show&&!matchMedia('(pointer: coarse)').matches)$('join-code').focus();};
$('join-code').oninput=()=>{$('join-code').value=escapeCode($('join-code').value);};
function connect(s,data){
 if(offline)return;
 const oldOffset=offset;
 startMode(s.role);offset=oldOffset;session=s;save(session);
 if(data)apply(data);
 void poll(epoch);
}
$('host-form').onsubmit=async e=>{
 e.preventDefault();armAudio();busy(e.currentTarget,true);message('','welcome-error');
 try{const d=await request('',{},null);connect({role:'host',code:d.code,token:d.token,joinUrl:d.joinUrl},d);}
 catch(error){message(error.message,'welcome-error');}finally{busy($('host-form'),false);}
};
$('join-form').onsubmit=async e=>{
 e.preventDefault();armAudio();const code=escapeCode($('join-code').value),name=$('join-name').value.trim();
 if(code.length!==4||!name){message('Enter a room code and your name.','welcome-error');return;}
 busy(e.currentTarget,true);message('','welcome-error');
 try{const d=await request('/'+code+'/join',{name},null);connect({role:'player',code:d.code,token:d.token,playerId:d.playerId},d);}
 catch(error){message(error.message,'welcome-error');}finally{busy($('join-form'),false);}
};
$('host-start').onclick=async()=>{
 if(state?.phase!=='lobby')return;armAudio();const current=epoch;
 $('host-start').disabled=true;
 try{const d=await request(roomPath()+'/start',{attempt:state.attempt});if(current===epoch){message('');apply(d);}}
 catch(e){if(current===epoch){message(e.message);render();}}
};
function invitation(s){
 let url=session.joinUrl;
 if(!url){const next=new URL(location.href);next.search='';next.hash='';next.searchParams.set('join',s.code);url=next.href;}
 if(inviteKey===url)return;inviteKey=url;
 set('room-code',s.code);$('join-link').href=url;
 try{const qr=window.qrcode(0,'M');qr.addData(url);qr.make();$('join-qr').src=qr.createDataURL(6,12);visible('join-qr',true);}
 catch{visible('join-qr',false);}
}
$('copy').onclick=async()=>{const url=$('join-link').href;if(!url)return;try{await navigator.clipboard.writeText(url);set('copy','Copied');setTimeout(()=>set('copy','Copy link'),1200);}catch{prompt('Copy this player link:',url);}};
function crew(s){
 const ordered=s.phase==='lobby'?s.players:[...s.players].sort((a,b)=>b.points-a.points);
 const key=JSON.stringify([s.phase,ordered.map(a=>[a.id,a.name,a.points,a.submitted])]);
 if(key===crewKey)return;crewKey=key;
 set('crew-count','♟ '+ordered.length);
 if(!ordered.length){const row=document.createElement('li');row.textContent='No players yet';row.style.display='block';$('crew').replaceChildren(row);return;}
 $('crew').replaceChildren(...ordered.map((p,i)=>{
  const row=document.createElement('li'),place=document.createElement('span'),name=document.createElement('span'),value=document.createElement('b');
  place.className='p';place.textContent=String(i+1).padStart(2,'0');name.className='n';name.textContent=p.name;name.title=p.name;value.textContent=s.phase==='lobby'?'✓':fmt.format(p.points);if(p.submitted)value.style.color='var(--amber)';
  row.append(place,name,value);return row;
 }));
}
function team(s){
 const points=s.livePoints??s.points??0,total=s.possible??0,progress=pct(points,total);
 set('team-score','Build progress');
 $('meter').setAttribute('aria-valuenow',String(Math.round(progress*100)));$('meter').firstElementChild.style.width=(progress*100)+'%';
 const key=[s.stage,s.phase,s.round].join(':');
 if(key!==teamKey){teamKey=key;$('stages').replaceChildren(...STAGES.map((name,i)=>{
  const item=document.createElement('li');
  item.dataset.done=String(i<s.stage);item.dataset.next=String(i===s.stage&&s.phase==='research');
  item.title=(i+1)+'. '+(installation(i)??name);item.setAttribute('aria-label',item.title+(i<s.stage?', complete':', pending'));return item;
 }));}
}
function clearTrial(){
 if(dispose){dispose();dispose=null;}
 $('challenge').replaceChildren();activeRound='';mounted=false;delete document.body.dataset.trialActive;
}
function holding(title,copy,lines=[]){
 visible('challenge',false);visible('holding',true);set('holding-title',title);set('holding-copy',copy);visible('holding-copy',!!copy);
 $('breakdown').replaceChildren();visible('breakdown',false);
}
function mount(key,c,{startAt,endAt,clock,untimed=false,onResult}){
 if(activeRound===key)return;
 clearTrial();activeRound=key;mounted=true;
 visible('holding',false);visible('challenge',true);
 try{
  dispose=mountChallenge($('challenge'),c,{startAt,endAt,now:clock,onResult:res=>{
   if(activeRound===key)onResult(res);
  },untimed});
 }catch(e){clearTrial();holding('Trial unavailable','');message(e.message);}
}
function player(s){
 const me=s.players.find(p=>p.id===session.playerId);
 visible('work',true);visible('team-panel',s.phase!=='detonation');
 if(s.recap){if(mounted)clearTrial();holding('Work logged','Watch the main screen.');return;}
 if(s.phase!=='research'){
  if(mounted)clearTrial();
  if(s.phase==='lobby')holding('Waiting for host','Room '+s.code);
  else if(s.phase==='countdown')holding('Stand clear','');
  else if(s.phase==='detonation')holding('Watch the range','');
  else holding(powerLabel((s.points??0)/Math.max(1,s.possible??0)),'');
  return;
 }
 if(me?.submitted||receipt?.round===s.round||sending===s.round){
  if(mounted)clearTrial();
  if(receipt?.round===s.round)holding('Work logged',s.bankedRound>=s.round?stageName(s.round-1):'',receipt.breakdown??[]);
  else holding(sending===s.round?'Sending…':'Done','');
  return;
 }
 if(!s.challenge){if(mounted)clearTrial();holding('Loading…','');return;}
 if(now()>=s.endsAt&&!mounted){holding('Time’s up','');return;}
 const current=epoch,n=s.round,frozen=offset,attempt=s.attempt??1;
 mount('party:'+attempt+':'+n,s.challenge,{startAt:s.startsAt,endAt:s.endsAt,clock:()=>Date.now()+frozen,
  onResult:result=>void sendResult(n,result,current,attempt)});
}
async function sendResult(n,result,current,attempt,retry=0){
 if(epoch!==current||state?.phase!=='research'||state.round!==n||(state.attempt??1)!==attempt)return;
 if(!retry){if(sending===n||receipt?.round===n)return;sending=n;render();}
 try{
  const d=await request(roomPath()+'/submit',{round:n,result,attempt});
  if(epoch!==current||(state?.attempt??1)!==attempt)return;
  if(state?.round===n)receipt={round:n,points:d.earned,breakdown:d.breakdown};
  if(sending===n)sending=0;apply(d);render();message('');
 }catch(e){
  if(epoch!==current||(state?.attempt??1)!==attempt)return;
  if(!e.status&&retry===0&&now()<state.endsAt+520){setTimeout(()=>void sendResult(n,result,current,attempt,1),150);return;}
  if(sending===n)sending=0;
  if(state?.round===n){receipt={round:n,points:0,breakdown:['Score not received. The next trial starts automatically.']};render();message(e.message);}
 }
}
const qualityColors=['#ffd286','#9de5c2','#babbff','#f6be97','#c8f28a','#f0b3cb','#aacaef','#e3edaa'];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let qualityStamp=null,qualityRows=[];
function paintQuality(s){
 const recap=(mode==='host'||mode==='solo')?s.recap:null;
 const panel=$('quality-recap');
 const show=recap&&(!recap.applied||cues-(recap.transferAt??recap.startsAt+RECAP.apply)<450);
 panel.dataset.transfer=String(!!recap?.applied);
 if(!show){visible('quality-recap',false);qualityStamp=null;return;}
 if(qualityStamp!==recap.startsAt){
  qualityStamp=recap.startsAt;
  const rail=$('quality-bars');
  rail.style.setProperty('--quality-columns',String(recap.rows.length>24?4:recap.rows.length>14?3:recap.rows.length>5?2:1));
  rail.style.setProperty('--quality-compact-columns',recap.rows.length>5?'2':'1');
  qualityRows=recap.rows.map((p,i)=>{
   const row=document.createElement('li'),label=document.createElement('span'),value=document.createElement('span'),track=document.createElement('span'),fill=document.createElement('i');
   const index=document.createElement('small');index.className='quality-index';index.textContent=String(i+1).padStart(2,'0');index.setAttribute('aria-hidden','true');label.className='quality-name';
   label.textContent=p.name;label.title=p.name;value.className='quality-value';track.className='quality-rail';track.setAttribute('aria-hidden','true');
   row.style.setProperty('--row-ink',qualityColors[i%qualityColors.length]);
   track.append(fill);row.append(index,label,value,track);return {row,value,fill,p};
  });
  rail.replaceChildren(...qualityRows.map(r=>r.row));rail.scrollTop=0;
  set('quality-station',s.game?.title??'Station complete');
 }
 visible('quality-recap',true);
 const age=Math.max(0,cues-recap.startsAt),ease=x=>1-(1-pct(x,1))**3;
 for(const [i,r] of qualityRows.entries()){
  const width=r.p.points*(reducedMotion.matches?1:ease((age-Math.min(i*26,300))/730));
  r.fill.style.width=width+'%';r.value.textContent=fmt.format(Math.round(width))+' pts';
 }
 const progress=age<RECAP.bars?0:reducedMotion.matches?1:ease((age-RECAP.bars)/RECAP.dial);
 panel.dataset.dial=String(age>=RECAP.bars);
 const stable=age>=RECAP.bars+RECAP.dial;
 panel.dataset.recorded=String(stable);
 set('quality-state',stable?'RECORDED':age>=RECAP.bars?'TOTALING':'READING');
 $('quality-arc').style.strokeDashoffset=String(100*(1-progress*recap.ratio));
 $('quality-arc').style.opacity=recap.earned&&progress?'1':'0';
 set('quality-percent',fmt.format(Math.round(1000*progress*recap.ratio)/10)+'%');
 set('quality-points',fmt.format(Math.round(recap.earned*progress))+' / '+fmt.format(recap.possible)+' pts');
}
let flightKey=null,flightNodes=[],launch=null;
function pointTransfer(s){
 const overlay=$('point-stream'),recap=mode==='host'||mode==='solo'?s.recap:null;
 const age=recap?.applied?cues-(recap.transferAt??recap.startsAt+RECAP.apply):Infinity;
 const live=s.livePoints??s.points;
 const move=recap?.applied&&age<1400&&recap.earned>0;
 visible('point-stream',!!move);document.body.classList.toggle('quality-transferring',!!move);
 if(!move){flightKey=null;return live;}
 if(flightKey!==recap.startsAt){
  flightKey=recap.startsAt;
  const screen=$('rig').getBoundingClientRect(),from=$('quality-points').getBoundingClientRect();
  launch={x:from.width?from.left+from.width*.5-screen.left:screen.width*.76,y:from.height?from.top-screen.top:screen.height*.65};
  flightNodes=pointFlight(recap.earned,0).packets.map(({value})=>{
   const node=document.createElement('span');node.className='point-packet';node.textContent='+'+fmt.format(value);
   node.hidden=true;return node;
  });
  overlay.replaceChildren(...flightNodes);
 }
 const progress=pointFlight(recap.earned,reducedMotion.matches?1400:age);
 const canvas=$('spectacle'),w=overlay.clientWidth,h=overlay.clientHeight;
 const targetX=(Number(canvas.dataset.intakeX)||.5)*w,targetY=(Number(canvas.dataset.intakeY)||.5)*h;
 for(const [i,{t}] of progress.packets.entries()){
  const node=flightNodes[i];node.hidden=t<0||t>=1;
  if(node.hidden)continue;
  const k=t*t,spread=(i%5-2)*17;
  const x=launch.x+(targetX-launch.x)*k+Math.sin(Math.PI*t)*spread;
  const y=launch.y+(targetY-launch.y)*k-Math.sin(Math.PI*t)*(28+i%4*13);
  node.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%) scale('+(1-.6*k)+')';
  node.style.opacity=String(Math.min(1,t*9+.2,4*(1-t)));
 }
 return live-recap.earned+progress.landed;
}
function measuring(s){
 const arriving=pointTransfer(s);
 paintQuality(s);
 const seconds=s.phase==='research'?Math.max(0,Math.ceil(((cues<s.startsAt?s.startsAt:s.endsAt)-cues)/1000)):s.phase==='countdown'?Math.max(0,Math.ceil((s.finaleEndsAt-cues)/1000)):null;
 visible('clock',seconds!==null);set('clock',seconds===null?'':String(seconds).padStart(2,'0'));$('clock').classList.toggle('urgent',seconds!==null&&seconds<=5);
 visible('start-cue',s.phase==='countdown');set('start-cue',seconds===null?'':String(seconds));
 if(spectacle){
  const span=Math.max(1,(s.revealAt??0)-(s.finaleEndsAt??0));
  const finaleProgress=s.phase==='detonation'?pct(cues-s.finaleEndsAt,span):s.phase==='results'?1:0;
  const live=arriving; spectacle.update({upgrade:pct(live,s.possible),stage:metrics(live,s.players?.length||1).stage,quality:s.quality??[],phase:s.phase,countdown:seconds??0,finaleProgress,finaleSpanMs:span,intensity:pct(live,s.possible),placements:s.placements??[],points:live});
 }
 finaleSignals(s);signal(s,seconds);
}
let soloHistory=[];
try{const saved=JSON.parse(sessionStorage.getItem('ntsp.solo-history')??'[]');if(Array.isArray(saved))soloHistory=saved;}catch{}
function showHistory(id,history){
 const list=$(id),key=JSON.stringify(history);
 visible(id,history.length>0);if(list.dataset.key===key)return;
 list.dataset.key=key;
 list.replaceChildren(...history.map(item=>{
  const row=document.createElement('li'),name=document.createElement('span'),power=document.createElement('strong'),score=document.createElement('small');
  name.textContent='Run '+item.attempt;power.textContent=powerLabel(item.points/item.possible);
  score.textContent=fmt.format(item.points)+' / '+fmt.format(item.possible)+' pts';
  row.append(name,power,score);return row;
 }));
 list.scrollTop=list.scrollHeight;
}
function showResultContributions(s){
 const rows=mode==='solo'?[{name:'You',points:s.points??0}]:(s.players??[]);
 const list=$('result-contributions');
 const key=JSON.stringify(rows.map(({name,points})=>[name,points]));
 if(list.dataset.key===key)return;
 list.dataset.key=key;
 list.replaceChildren(...rows.map(({name,points},i)=>{
  const row=document.createElement('li'),label=document.createElement('span'),value=document.createElement('strong');
  label.textContent=name;value.textContent=fmt.format(points??0)+' work pts';
  row.style.setProperty('--arrival',Math.min(72,780/Math.max(1,rows.length-1))*i+'ms');
  row.append(label,value);return row;
 }));
}
function render(){
 if(!state||!mode)return;
 const s=state;cues=mode==='host'||mode==='player'?now():Date.now();
 document.body.dataset.phase=s.phase;
 visible('job-index',s.phase==='research');set('job-index',s.round+'/'+s.rounds);
 set('phase-label',mode==='host'&&s.phase==='research'?(job(s.game?.id)?.label??s.game?.title??''):'');
 if(mode==='player'){const waiting=s.phase==='lobby';visible('crew-panel',waiting);if(waiting)crew(s);player(s);team(s);measuring(s);return;}
 visible('rig',true);
 visible('final-score-panel',s.phase==='results');visible('again',s.phase==='results');
 $('again').textContent='Try Again';
 if(s.phase==='results'){
  const fraction=(s.points??0)/Math.max(1,s.possible??0);
  set('final-score',powerLabel(fraction));
  const take=Number($('spectacle').dataset.takeScore)||0;
  set('destruction-score',fmt.format(take)+' destruction points');
  showResultContributions(s);
  if(mode==='solo'){
   const prior=Number(get('ntsp.solo-best','0'));
   const percent=fraction*100;
   if(percent>prior)put('ntsp.solo-best',String(percent));
   set('final-detail','Best: '+powerLabel(Math.max(prior,percent)/100));
  }else set('final-detail','');
  showHistory('result-history',mode==='solo'?soloHistory:mode==='host'?s.history??[]:[]);
 }
 visible('rig-status',s.phase==='research'&&(s.stage??0)>0);set('rig-label',stageName((s.stage??0)-1));
 visible('crew-panel',mode==='host'&&!['detonation','results'].includes(s.phase));
 visible('team-panel',!['detonation','results'].includes(s.phase));
 visible('invite',mode==='host'&&s.phase==='lobby');visible('team-sheet',s.phase!=='lobby');
 if(mode==='host'){
  crew(s);
  if(s.phase==='lobby'){invitation(s);showHistory('lobby-history',s.history??[]);$('host-start').disabled=!(s.players?.length);}
 }else if(mode==='solo'){
  visible('work',s.phase==='research');

 }
 team(s);measuring(s);
}
function finishLocal(points,stage,placements,time=Date.now()){
 const s=state,r=metrics(points,1,s.stage);
 if(Number.isFinite(stage))r.stage=stage;
 const at=time+TIMES.countdown;
 state={...s,...r,phase:'countdown',recap:null,placements,finaleEndsAt:at,revealAt:at+TIMES.detonation,game:null};
 clearTrial();render();
}
function localClock(){
 const s=state,at=Date.now();
 if(s.phase==='countdown'&&at>=s.finaleEndsAt){state={...s,phase:'detonation'};render();return;}
 if(s.phase==='detonation'&&at>=s.revealAt){
  if(mode==='solo'){
   soloHistory.push({attempt:soloHistory.length+1,points:s.points,possible:s.possible});
   try{sessionStorage.setItem('ntsp.solo-history',JSON.stringify(soloHistory));}catch{}
  }
  state={...s,phase:'results'};render();return;
 }
 if(mode==='solo'){
  if(s.phase==='research'&&at>s.endsAt+250){soloSubmit(null);return;}
  if(s.phase==='recap'){
   if(!s.recap.applied&&at>=s.recap.startsAt+RECAP.apply){
    const judged=s.completed;
    run.points+=judged.points;run.quality.push(s.recap.ratio);
    if(judged.placements)run.placements.push(...judged.placements);
    state={...s,...metrics(run.points,1),stage:s.round,bankedRound:s.round,quality:run.quality.slice(),placements:run.placements,recap:{...s.recap,applied:true}};
    render();return;
   }
   if(at>=s.nextAt){
    if(s.round>=s.rounds){finishLocal(s.points,s.stage,s.placements,at);return;}
    soloRound(s.round+1,at,0);
   }
  }
 }
}
function soloBegin(){
 armAudio();startMode('solo');const seed=rand();run={seed,sequence:makeSequence(),points:0,quality:[],placements:[]};
 soloRound(1,Date.now());
}
function soloRound(n,at,brief=TIMES.brief){
 const item=run.sequence[n-1],id=typeof item==='string'?item:item.id,g=meta(id);
 const startsAt=at+brief,endsAt=startsAt+trialDuration(g.id);
 state={...metrics(run.points,1),stage:run.quality.length,bankedRound:run.quality.length,quality:run.quality.slice(),phase:'research',round:n,rounds:run.sequence.length,startsAt,endsAt,game:g,placements:run.placements};
 render();
 const c=createChallenge(id,(run.seed+Math.imul(n,2654435761))>>>0);
 mount('solo:'+n,c,{startAt:startsAt,endAt:endsAt,clock:Date.now,onResult:soloSubmit});
}
function soloSubmit(raw){
 const s=state;if(mode!=='solo'||s?.phase!=='research'||s.completed)return;
 let judged;
 try{judged=raw===null?null:evaluate(createChallenge(s.game.id,(run.seed+Math.imul(s.round,2654435761))>>>0),raw);}
 catch{}
 judged??={points:0,breakdown:['No work recorded.']};
 const at=Date.now();
 state={...s,phase:'recap',completed:{...judged,round:s.round},nextAt:at+RECAP.total,
  recap:{...workQuality([{id:'solo',name:'You',points:judged.points}]),startsAt:at,transferAt:at+RECAP.apply,applied:false}};
 clearTrial();render();
}
$('solo-start').onclick=soloBegin;
$('again').onclick=async()=>{
 if(mode==='solo'){soloBegin();return;}
 if(mode!=='host'||state?.phase!=='results')return;
 const current=epoch;
 $('again').disabled=true;
 try{const d=await request(roomPath()+'/retry',{attempt:state.attempt});if(current===epoch){message('');apply(d);}}
 catch(e){if(current===epoch)message(e.message);}
 finally{$('again').disabled=false;}
};

setInterval(()=>{
 if(!state)return;
 if(mode==='solo')localClock();
 if(!state)return;
 cues=mode==='host'||mode==='player'?now():Date.now();
 if(mode==='solo')document.body.dataset.trialActive=String(state.phase==='research'&&!state.completed&&cues>=state.startsAt&&cues<state.endsAt);
 measuring(state);
},90);

if(offline){
 visible('party-open',false);visible('party-entry',false);
 for(const id of ['host-form','join-form'])busy(document.getElementById(id),true);
}else{
const join=escapeCode(new URL(location.href).searchParams.get('join')),prior=load();
if(prior?.code&&prior?.token&&['host','player'].includes(prior.role)&&(!join||prior.role==='player'&&prior.code===join))connect(prior);
else if(join){document.body.dataset.invited='true';visible('party-entry',true);$('party-open').setAttribute('aria-expanded','true');$('join-code').value=join;if(!matchMedia('(pointer: coarse)').matches)$('join-name').focus();}
}
