import { apiRoot, OnlineFeed } from './transport.js?v=private-aim-1';
import { Catalog, RADIUS, aimInside } from './catalog.js?v=private-aim-1';
import { buildWheel, spinAngleAt, tierLabel } from './spinner.js?v=private-aim-1';
const $=id=>document.getElementById(id);
const show=(id,on)=>{$(id).hidden=!on;};
let stage,stream,session,state,renderKey='',resultKey='',serverOffset=0,clockLoop=0,localPose=[0,0,0],poseTurn=-1,aimFrame=0,sending=false,aimKey='',deadlineSaved=false,audio,errorTimer;
const codeParam=new URL(location.href).searchParams.get('join')?.toUpperCase();
const storage='stack-attack.session';
const plane=$('pad');
const showForm=key=>{
 show('menu',key==='menu');show('join-form',key==='join');show('local-form',key==='local');
 $('welcome-error').textContent='';
 if(key==='join')(codeParam?document.querySelector('#join-form [name=name]'):document.querySelector('#code')).focus();
};
const namesById=id=>state?.players.find(p=>p.id===id)?.name??'';
const flex=(id,fn)=>$(id).addEventListener('click',fn);

async function request(path,body,secret){
 const started=Date.now();
 const r=await fetch(apiRoot+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(secret?{Authorization:'Bearer '+secret}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();
 if(Number.isFinite(data.state?.serverNow))data.state.clockOffset=data.state.serverNow-(started+Date.now())/2;
 if(!r.ok)throw Error(data.error||'Could not connect');
 return data;
}
function fail(message){
 const target=session?'match-error':'welcome-error';
 $(target).textContent=message;
 clearTimeout(errorTimer);errorTimer=setTimeout(()=>{$(target).textContent='';},4300);
}
function tone(kind){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches&&kind==='tick')return;
 try{
  audio??=new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
  const seq={tick:[415,550],drop:[260,349,440],placed:[523,659,784],spill:[215,170,101]}[kind]||[];
  seq.forEach((hz,i)=>{
   const osc=audio.createOscillator(),vol=audio.createGain(),when=audio.currentTime+i*.065;
   osc.type=kind==='spill'?'triangle':'sine';osc.frequency.setValueAtTime(hz,when);
   vol.gain.setValueAtTime(.0001,when);vol.gain.exponentialRampToValueAtTime(.081,when+.015);vol.gain.exponentialRampToValueAtTime(.0001,when+.20);
   osc.connect(vol);vol.connect(audio.destination);osc.start(when);osc.stop(when+.21);
  });
 }catch{}
}
function remember(){try{sessionStorage.setItem(storage,JSON.stringify(session));}catch{}}
async function enter(info,local=false){
 session={...info,local};delete session.state;
 show('welcome',false);show('match',true);
 $('match').className='match '+(session.role==='host'?'host':'controller');
 $('leave').textContent=session.role==='host'?'Close lobby':'Leave';
 const host=session.role==='host', entered=session;
 const startStage=async()=>{
  try{
   const {Stage}=await import('./stage.js?v=private-aim-1');
   if(session!==entered)return;
   stage=new Stage($('arena'),{controller:!host});
   if(state)updateStage(state);
  }catch{
   if(session===entered&&host)fail('The shared screen needs a browser with WebGL.');
  }
 };
 if(host){
  $('qr').src=apiRoot+'/'+session.code+'/qr?brand=1';
  $('lobby-code').textContent=session.code;
 }
 remember();state=info.state;setState(state);void startStage();
 stream=new OnlineFeed(session,state);
 stream.onmessage=e=>{const current=JSON.parse(e.data);setState(current);};
 stream.addEventListener('closed',()=>goHome('The host closed this lobby.'));
 stream.onerror=()=>{if(session)fail('Trying to reconnect…');};
}
function goHome(message){
 stream?.close();stage?.close();stage=null;stream=null;session=null;state=null;renderKey='';resultKey='';clearTimeout(aimFrame);aimFrame=0;aimKey='';poseTurn=-1;syncClock();syncSpinner();
 try{sessionStorage.removeItem(storage);}catch{}
 show('match',false);show('welcome',true);showForm(codeParam?'join':'menu');
 if(message)fail(message);
}
function myTurn(s){
 return session?.role==='player'?session.player===s.active:session?.local;
}
function updateStage(s){
 const controller=session?.role==='player';
 const visible=!controller||['aim','dropping','result'].includes(s.phase);
 $('match').classList.toggle('pile-visible',controller&&visible&&!!stage);
 if(!stage)return;
 stage.setActive(visible);
 if(!visible)return;
 stage.update(s,{showGhost:myTurn(s),pose:localPose});
}
function setState(s){
 if(!s||!session)return;
 state=s;
 if(Number.isFinite(s.clockOffset))serverOffset=s.clockOffset;
 else if(Number.isFinite(s.serverNow))serverOffset=s.serverNow-Date.now();
 syncClock();syncSpinner();
 if(s.turnId!==poseTurn){poseTurn=s.turnId;aimKey='';deadlineSaved=false;clearTimeout(aimFrame);aimFrame=0;localPose=[0,0,0];$('rotation').value='0';updateCross();}
 updateStage(s);
 const k=s.turnId+':'+s.phase+':'+JSON.stringify(s.players)+':'+s.last?.spill;
 if(k===renderKey)return;renderKey=k;
 const host=session.role==='host',me=myTurn(s),ready=s.phase==='lobby',p=namesById(s.active);
 $('room-code').textContent=ready?session.code:'';
 const roster=$('roster');
 roster.replaceChildren();
 for(const player of s.players){
  const line=document.createElement('div');
  line.className='score'+(player.out?' out':'')+(!ready&&player.id===s.active?' active':'');
  const title=document.createElement('span'),dot=document.createElement('i'),count=document.createElement('b');
  dot.style.setProperty('--player-color',player.color);
  title.append(dot,document.createTextNode(player.name));
  count.textContent='Out';
  line.append(title);if(player.out)line.append(count);roster.append(line);
 }
 show('lobby',ready&&host);
 show('join-ticket',ready&&host&&!session.local);
 $('start').disabled=s.players.length<2;
 const aiming=s.phase==='aim'&&me;
 const skip=host&&['spin','aim'].includes(s.phase)&&!session.local;
 show('controls',aiming||skip);
 show('aim',aiming);show('skip',skip);
 $('drop').disabled=false;
 const title=$('turn-title'),sub=$('turn-subtitle'),display=$('turn-display');display.className='turn-display';
 if(ready){
  title.textContent=host?(s.players.length>=2?'Ready to stack':'Waiting for players'):'You’re in';
  sub.textContent=host?s.players.length+(s.players.length===1?' player':' players'):'Watch the shared screen.';
 }else if(s.phase==='spin'){
  title.textContent=!host&&!me?p+'\u2019s turn':'';
  sub.textContent='';
 }else if(s.phase==='aim'||s.phase==='dropping'){
  title.textContent=Catalog[s.pick.key].name;
  sub.textContent=s.phase==='dropping'?'Hands off…':me?'Aim and rotate. Drops automatically at zero.':p+' is lining up the drop.';
 }else if(s.phase==='result'){
  const last=s.last||{};const who=namesById(last.player);
  title.textContent=last.skip?'Skipped':last.spill?'Out of bounds!':'Safe';
  sub.textContent=last.skip?who+'\u2019s turn was skipped.':last.spill?who+' is out.':'';
  if(resultKey!==String(s.turnId)){
   resultKey=String(s.turnId);display.classList.add('result-pop',last.spill?'spill':'placed');
   if(!last.skip){stage?.burst(last.spill);if(audio)tone(last.spill?'spill':'placed');}
  }
 }else if(s.phase==='finished'){
  const words=s.winners.map(namesById);
  title.textContent=words.length?words[0]+' wins':'Tower wins';
  sub.textContent='';
 }
}
async function action(type,props={}){
 if(!session)return;
 try{const result=await request('/'+session.code+'/action',{type,turnId:state?.turnId,...props},session.token);stream?.accept(result);return result;}
 catch(e){if(type!=='aim')fail(e.message);if(type==='drop')$('drop').disabled=false;}
}
let spinFrame=0;
const reduceSpin=matchMedia('(prefers-reduced-motion: reduce)');
const wheel=$('spinner-wheel'), spinResult=$('spinner-result');
buildWheel(wheel);
function syncSpinner(){
 if(spinFrame)cancelAnimationFrame(spinFrame);
 spinFrame=0;
 const spin=state?.spin;
 const eligible=spin&&spin.turnId===state.turnId&&(session?.role==='host'||myTurn(state))&&['spin','aim'].includes(state.phase);
 if(!eligible){show('spinner',false);return;}
 $('spinner-name').textContent=namesById(state.active);
 function paint(){
  spinFrame=0;
  const now=Date.now()+serverOffset;
  if(now>spin.ends+700&&state.phase==='aim'){show('spinner',false);return;}
  show('spinner',now>=spin.starts);
  if(now>=spin.starts){
   const done=now>=spin.ends;
   const label=done?tierLabel(spin.tier):'';
   if(spinResult.textContent!==label)spinResult.textContent=label;
   const angle=reduceSpin.matches?(done?spin.rotation:0):spinAngleAt(spin,now);
   wheel.style.transform='rotate('+angle+'deg)';
   $('spinner').dataset.turn=String(spin.turnId);
   $('spinner').dataset.stop=String(spin.rotation);
   $('spinner').dataset.tier=done?spin.tier:'';
  }
  spinFrame=requestAnimationFrame(paint);
 }
 paint();
}
function syncClock(){
 const timed=Boolean(session&&state?.deadline&&state.phase==='aim');
 if($('clock').hidden===timed)show('clock',timed);
 if(timed&&!clockLoop){showClock();clockLoop=setInterval(showClock,80);}
 else if(!timed&&clockLoop){clearInterval(clockLoop);clockLoop=0;}
}
function showClock(){
 if(!state?.deadline)return;
 const remaining=Math.max(0,state.deadline-Date.now()-serverOffset);
 const length=10000;
 if(myTurn(state)&&remaining<=625&&!deadlineSaved){deadlineSaved=true;queueAim(0);}
 const count=String(Math.ceil(remaining/1000));
 if($('clock-number').textContent!==count)$('clock-number').textContent=count;
 $('clock-bar').value=Math.min(1,remaining/length);
 $('clock').classList.toggle('urgent',remaining<=2000);
}
function updateCross(){
 const r=RADIUS-.12;
 $('cross').style.left=(50+localPose[0]/r*50)+'%';
 $('cross').style.top=(50+localPose[1]/r*50)+'%';
 stage?.aim(localPose,state?.spawnY);
}
function desiredPosition(x,z){
 const [a,b]=aimInside(x,z);localPose[0]=a;localPose[1]=b;updateCross();
}
function queueAim(delay=160){
 if(!state||state.phase!=='aim'||!myTurn(state))return;
 clearTimeout(aimFrame);
 const turn=state.turnId,targetSession=session;
 aimFrame=setTimeout(async()=>{
  aimFrame=0;
  if(session!==targetSession||state?.phase!=='aim'||state.turnId!==turn)return;
  if(sending){queueAim(40);return;}
  const [x,z,yaw]=localPose;
  const saveKey=[x,z,yaw].map(v=>v.toFixed(4)).join(':');
  if(saveKey===aimKey||(!aimKey&&x===0&&z===0&&yaw===0))return;
  sending=true;
  try{
   if(await action('aim',{x,z,yaw})&&session===targetSession&&state?.turnId===turn)aimKey=saveKey;
  }finally{sending=false;}
 },delay);
}
function aimPointer(e){
 const a=plane.getBoundingClientRect(),r=RADIUS-.12;
 desiredPosition(((e.clientX-a.left)/a.width*2-1)*r,((e.clientY-a.top)/a.height*2-1)*r);
}
plane.addEventListener('pointerdown',e=>{plane.setPointerCapture(e.pointerId);aimPointer(e);});
plane.addEventListener('pointermove',e=>{if(plane.hasPointerCapture(e.pointerId))aimPointer(e);});
plane.addEventListener('pointerup',e=>{aimPointer(e);queueAim();});
plane.addEventListener('pointercancel',()=>queueAim());
plane.addEventListener('keydown',e=>{
 const directions={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,-.2],ArrowDown:[0,.2]};
 if(!directions[e.key])return;e.preventDefault();
 desiredPosition(localPose[0]+directions[e.key][0],localPose[1]+directions[e.key][1]);queueAim();
});
$('rotation').addEventListener('input',e=>{localPose[2]=Number(e.target.value)*Math.PI/180;updateCross();});
$('rotation').addEventListener('change',()=>queueAim());
flex('drop',()=>{clearTimeout(aimFrame);aimFrame=0;$('drop').disabled=true;tone('drop');action('drop',{x:localPose[0],z:localPose[1],yaw:localPose[2]});});
flex('skip',()=>action('skip'));
flex('make',async()=>{tone('tick');try{await enter(await request('',{}));}catch(e){fail(e.message)}});
flex('join-open',()=>showForm('join'));
flex('local-open',()=>showForm('local'));
for(const b of document.querySelectorAll('.back'))b.addEventListener('click',()=>showForm('menu'));
$('local-form').addEventListener('submit',async e=>{
 e.preventDefault();const local=new FormData(e.target).get('names').split(',').map(v=>v.trim()).filter(Boolean);
 if(local.length<2){fail('Enter at least two names.');return;}
 tone('tick');try{await enter(await request('',{local}),true);}catch(e){fail(e.message)}
});
$('join-form').addEventListener('submit',async e=>{
 e.preventDefault();const form=new FormData(e.target),code=form.get('code').toUpperCase().trim();
 if(!/^[A-Z]{4}$/.test(code)){fail('Enter a four-letter code.');return;}
 tone('tick');try{await enter(await request('/'+code+'/join',{name:form.get('name')}));}catch(e){fail(e.message)}
});
$('start-form').addEventListener('submit',e=>{e.preventDefault();tone('tick');action('start');});
flex('copy-link',async()=>{
 try{await navigator.clipboard.writeText(session.join);$('copy-link').textContent='Copied';}
 catch{prompt('Copy the join link:',session.join);}
});
flex('leave',async()=>{
 if(!session)return;
 if(session.role==='host'){if(!confirm('Close this lobby for everyone?'))return;await action('exit');}
 goHome();
});
if(codeParam&&/^[A-Z]{4}$/.test(codeParam)){$('code').value=codeParam;showForm('join');}
try{
 const resume=JSON.parse(sessionStorage.getItem(storage));
 if(resume&&(!codeParam||resume.code===codeParam)){
  request('/'+resume.code,undefined,resume.token).then(data=>enter({...resume,...data},resume.local)).catch(()=>goHome());
 }
}catch{}