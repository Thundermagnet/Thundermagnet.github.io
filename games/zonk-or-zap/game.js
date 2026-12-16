import {pile,sound,seatColor} from './feedback.js';
import {stage} from './dice.js';
const root=document.getElementById('app'), msg=document.getElementById('message');
const $=s=>root.querySelector(s), fmt=new Intl.NumberFormat();
const pip=' ⚀⚁⚂⚃⚄⚅';
const query=new URLSearchParams(location.search);
const joinCode=(query.get('join')||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);
const stored=(()=>{try{return JSON.parse(sessionStorage.getItem('zonk-session'))}catch{return null}})();
let session=null,state=null,visual=null,pick=new Set(),shownDice='',knownEvent=0,poll=0,busy=false,diceLocked=false,revealTimer=0,toast=0;
let sequence=[],playing=false,rollTimer=0,previousRev=-1,requestGen=0;
const html=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
const button=(id,text,primary=false)=>'<button id="'+id+'"'+(primary?' class="primary"':'')+'>'+text+'</button>';
const cover='<img class="cover" src="./original-box-cover.jpg" alt="Zonk or Zap">';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function alert(text){msg.textContent=text;clearTimeout(toast);if(text)toast=setTimeout(()=>msg.textContent='',4500)}
async function api(path='',body=undefined,key=session?.key){
 const response=await fetch('https://us-central1-thundermagnet-backend.cloudfunctions.net/zonkOrZapRooms/zonk-or-zap/api/rooms'+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(key?{Authorization:'Bearer '+key}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 const payload=await response.json();
 if(!response.ok)throw Object.assign(Error(payload.error||'Connection failed.'),{status:response.status});
 return payload;
}
function stop(){
 requestGen++;clearTimeout(poll);clearTimeout(rollTimer);clearTimeout(revealTimer);visual?.dispose();visual=null;
 session=null;state=null;previousRev=-1;sequence=[];playing=false;knownEvent=0;diceLocked=false;shownDice='';pick.clear();
}
function landing(mode='select'){
 stop();
 root.innerHTML='<section class="landing"><a class="games" href="https://thundermagnet.com/gameMenu.html">‹ Games</a>'+cover+
 (mode==='select'?'<div class="actions">'+button('original','Original',true)+button('prototype','Prototype')+'</div>':
 mode==='original'||mode==='prototype'?'<h1>'+(mode==='original'?'Original':'Prototype')+'</h1><div class="actions">'+button('back','Back')+button('mode-solo','Singleplayer',true)+button('mode-party','Party')+'</div>':
 mode==='prototype-solo'||mode==='prototype-party'?'<h1>Prototype · '+(mode==='prototype-solo'?'Singleplayer':'Party')+'</h1><p class="subdued">Not available yet.</p>'+button('back','Back'):
 mode==='join'?'<form id="join"><label for="code">Room code</label><input maxlength="4" required pattern="[A-Za-z]{4}" value="'+joinCode+'" id="code" autocomplete="off" autocapitalize="characters"><label for="name">Your name</label><input maxlength="22" required id="name" autocomplete="nickname"><div class="actions">'+button('back','Back')+'<button class="primary">Join</button></div></form>':
 '<div class="actions">'+button('back','Back')+button('host','Host Original',true)+button('joinbtn','Join Original')+'</div>')+'</section>';
 $('#mode-solo')?.addEventListener('click',()=>{if(mode==='original')location.assign('./singleplayer.html');else landing('prototype-solo')});
 $('#mode-party')?.addEventListener('click',()=>landing(mode==='original'?'party':'prototype-party'));
 if(mode==='select'&&stored?.code&&(!joinCode||stored.code===joinCode))$('.landing').insertAdjacentHTML('beforeend',button('resume','Resume '+html(stored.code)));
 $('#resume')?.addEventListener('click',goResume);
 $('#original')?.addEventListener('click',()=>landing('original'));
 $('#prototype')?.addEventListener('click',()=>landing('prototype'));
 $('#back')?.addEventListener('click',e=>{e.preventDefault();landing(mode==='join'?'party':mode==='party'?'original':mode.startsWith('prototype-')?'prototype':'select')});
 $('#joinbtn')?.addEventListener('click',()=>landing('join'));
 $('#host')?.addEventListener('click',async e=>{
  const b=e.currentTarget;b.disabled=true;
  try{start(await api('',{}))}catch(err){alert(err.message);b.disabled=false}
 });
 $('#join')?.addEventListener('submit',async e=>{
  e.preventDefault();const submit=e.target.querySelector('button.primary');submit.disabled=true;
  const code=$('#code').value.toUpperCase();
  try{start(await api('/'+code+'/join',{name:$('#name').value}))}catch(err){alert(err.message);submit.disabled=false}
 });
}
async function goResume(){
 try{const r=await api('/'+stored.code,undefined,stored.key);start({...stored,state:r.state})}
 catch(err){sessionStorage.removeItem('zonk-session');alert(err.message);$('#resume')?.remove()}
}
function start(value){
 stop();session={code:value.code,key:value.key,id:value.id};
 try{sessionStorage.setItem('zonk-session',JSON.stringify(session))}catch{}
 const host=session.id==='host';
 root.innerHTML=host?'<section class="board"><header><div><h1>Zonk or Zap</h1><p id="phase"></p></div><div class="actions"><span id="timer"></span>'+button('full','Fullscreen')+button('start','Start',true)+button('close','Close room')+'</div></header><div class="tray"><span class="tray-label" id="roll-name"></span><output class="party-dice-caption" id="dice-caption" hidden></output><div class="party-hold-overlay" id="hold-tray" aria-label="Kept dice"></div><div class="party-center-token" id="center-chip" title="Last place gets this after someone passes 5,000" hidden><img src="./ZapTokenFront.png" alt="Extra Zap token"></div><div id="zap-banner" class="party-zap-alert" role="alert" hidden></div><div class="invite" id="invite"><img alt="Scan to join" src="https://us-central1-thundermagnet-backend.cloudfunctions.net/zonkOrZapRooms/zonk-or-zap/api/rooms/'+session.code+'/qr?brand=1"><div><div class="code">'+session.code+'</div><span id="seats"></span><button id="copy-invite" class="primary">Copy invite link</button><input id="invite-url" aria-label="Invite link" readonly hidden></div></div></div><div class="scoreboard" id="players"></div></section>':
 '<section class="controller"><header><div><h1 id="identity"></h1><p id="phase"></p></div><div class="metrics"><span>Bank <strong id="bank"></strong></span><span id="timer"></span></div></header><div class="tray"><span class="tray-label" id="roll-name"></span><output class="party-dice-caption" id="dice-caption" hidden></output><div class="party-hold-overlay" id="hold-tray" aria-label="Kept dice"></div><div id="zap-banner" class="party-zap-alert" role="alert" hidden></div></div><div class="control-panel" id="actions"></div></section>';
 visual=stage($('.tray'));
 $('#start')?.addEventListener('click',()=>act('start'));
 $('#full')?.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{alert('Fullscreen is unavailable here.')}});
 $('#close')?.addEventListener('click',async()=>{if(!confirm('Close this room for everyone?'))return;try{await api('/'+session.code+'/action',{type:'close'});sessionStorage.removeItem('zonk-session');location.assign(location.pathname)}catch(e){alert(e.message)}});
 $('#copy-invite')?.addEventListener('click',async()=>{
  const link=new URL('./',location.href);
  link.searchParams.set('join',session.code);
  const input=$('#invite-url'),button=$('#copy-invite');
  try{
   await navigator.clipboard.writeText(link.href);
   input.hidden=true;
   button.textContent='Copied!';
   setTimeout(()=>{if(button.isConnected)button.textContent='Copy invite link'},1600);
  }catch{
   input.value=link.href;input.hidden=false;input.focus();input.select();
  }
 });
 knownEvent=value.state.events.at(-1)?.id||0;
 receive(value.state);schedule();
}
function clock(){const t=$('#timer');if(t)t.textContent=state?.deadline&&state.phase!=='finished'?Math.max(0,Math.ceil((state.deadline-Date.now())/1000))+'s':''}
setInterval(clock,250);
function schedule(){
 clearTimeout(poll);if(!session)return;
 const delay=state?.phase==='lobby'?2200:state?.phase==='finished'?7000:session.id==='host'?1050:2050;
 const generation=requestGen;
 poll=setTimeout(async()=>{
  if(!session||generation!==requestGen)return;
  try{
   const r=await api('/'+session.code+'?rev='+previousRev);
   if(generation!==requestGen)return;
   if(r.state)receive(r.state);
  }catch(e){
   if(generation!==requestGen)return;
   if(e.status===403||e.status===404){sessionStorage.removeItem('zonk-session');landing();alert(e.message);return}
   alert('Reconnecting…');
  }
  schedule();
 },delay+Math.random()*350);
}
function turn(){
 const m=state.me;
 const row=state.players.find(p=>p.id===session.id);
 return JSON.stringify([state.round,state.phase,state.deadline,m?.status??null,m?.dice??null,row?.pending??null,!!row?.decided]);
}
async function act(type,extra={}){
 if(busy||!state)return;busy=true;
 try{
  const r=await api('/'+session.code+'/action',{type,rev:state.rev,turn:turn(),...extra});
  if(r.state)receive(r.state);
  if(r.expired||r.stale)alert('That turn moved on.');
 }catch(e){alert(e.message)}
 finally{busy=false;refresh()}
}
function summary(){
 const w=state.players.find(p=>p.id===state.winner);
 if(w)return w.name+' wins · '+fmt.format(w.total);
 if(state.phase==='lobby')return 'Lobby';
 return 'Round '+state.round+' · '+({roll:'Roll',zap:'Zap',forced:'Roll again',result:'Scores'})[state.phase];
}
function receive(next){
 if(next.rev<previousRev)return;
 state=next;previousRev=state.rev;refresh();
}
function showRoll(){
 if(playing||!sequence.length||!state)return;
 const e=sequence.shift();const label=$('#roll-name');displayPartyCaption('');displayPartyHeld([],seatColor(state.players.findIndex(p=>p.id===e.player)));
 label.textContent=state.players.find(p=>p.id===e.player)?.name||'';
 if(!visual)label.textContent+='  '+e.dice.map(n=>pip[n]).join(' ');
 sound('roll');const duration=visual?.toss(e.dice,seatColor(state.players.findIndex(p=>p.id===e.player)))||300;playing=true;
 rollTimer=setTimeout(()=>{
  playing=false;const row=state.players.find(p=>p.id===e.player);
  const bank=state.events.filter(x=>x.kind==='stop'&&x.player===e.player&&x.id>e.id).at(-1);
  const kept=state.events.filter(x=>x.kind==='keep'&&x.player===e.player&&x.id>e.id).at(-1);
  if(kept)displayPartyHeld(kept.dice,seatColor(state.players.indexOf(row)));
  if(row?.status==='zonked')displayPartyCaption('ZONK!');
  else if(row?.status==='stopped'&&bank)displayPartyCaption('BANK '+fmt.format(bank.pending));
  showRoll();
 },duration+85);
}
function slideChip(e){
 const a=e.kind==='extra'?$('#center-chip'):$('#players').querySelector('[data-id="'+e.from+'"]');
 const b=$('#players').querySelector('[data-id="'+e.to+'"]');
 if(!a||!b||reduce)return;
 const start=a.getBoundingClientRect(),end=b.getBoundingClientRect();
 const chip=document.createElement('img');chip.src='./ZapTokenFront.png';chip.className='chipflight';
 chip.style.left=(start.x+start.width/2-20)+'px';chip.style.top=(start.y-13)+'px';document.body.append(chip);
 const dx=end.x+end.width/2-start.x-start.width/2,dy=end.y-start.y;
 const m=chip.animate([{transform:'translate(0,0) rotate(0deg) scale(.63)',opacity:.25},{transform:'translate('+dx*.52+'px,'+(dy*.52-60)+'px) rotate(190deg) scale(1.12)',opacity:1},{transform:'translate('+dx+'px,'+dy+'px) rotate(390deg) scale(.7)',opacity:.1}],{duration:650,easing:'cubic-bezier(.22,.8,.25,1)'});
 m.onfinish=m.oncancel=()=>chip.remove();
}
let clearZapBanner;
function displayPartyCaption(text){
 const el=$('#dice-caption');if(!el)return;
 el.hidden=!text;el.textContent=text;el.classList.toggle('bust',text==='ZONK!');
}
function displayPartyHeld(dice,color){
 const el=$('#hold-tray');if(!el)return;
 const fingerprint=dice.join('');
 if(el.dataset.hand===fingerprint)return;
 el.dataset.hand=fingerprint;el.style.setProperty('--die-color',color);
 el.replaceChildren(...dice.map(n=>{const span=document.createElement('span');span.className='held-mini';span.textContent=pip[n];span.setAttribute('aria-label','Kept '+n);return span}));
}
function zapBanner(message){
 const el=$('#zap-banner');if(!el)return;
 el.textContent=message;el.hidden=false;clearTimeout(clearZapBanner);
 clearZapBanner=setTimeout(()=>el.hidden=true,3200);
}
function refreshHost(){
 const rows=$('#players');const n=state.players.length;
 rows.style.setProperty('--cols',n>24?8:n>12?6:n>6?4:3);rows.style.setProperty('--phone-cols',n>18?4:n>8?3:2);
 rows.innerHTML=state.players.map((p,i)=>'<div class="seat '+(p.status==='zonked'?'zonk ':'')+(p.id===state.winner?'win':'')+'" data-id="'+p.id+'" style="--seat:hsl('+((i*137.5+18)%360)+' 76% 64%)"><span class="name" title="'+html(p.name)+'">'+html(p.name)+(p.status==='stopped'?' ✓':'')+'</span><b class="total">'+fmt.format(p.total)+'</b><span class="chips">'+pile(p.chips,p.readyChips)+'</span></div>').join('');
 $('#invite').hidden=state.phase!=='lobby';$('#seats').textContent=n+' / 32';
 $('#start').hidden=state.phase!=='lobby';$('#start').disabled=n<2||busy;
 const fresh=state.events.filter(e=>e.id>knownEvent);
 if(fresh.length){
  for(const e of fresh){
   if(e.kind==='zap'||e.kind==='extra'){slideChip(e);sound(e.kind);const name=state.players.find(p=>p.id===e.to)?.name;if(name)zapBanner(name+(e.kind==='zap'?' GOT ZAPPED!':' GETS THE EXTRA ZAP!'));}
   else if(e.kind!=='roll')sound(e.kind);
  }
  // Keep the big-screen roll showcase recent with 32 simultaneous players.
  sequence.push(...fresh.filter(e=>e.kind==='roll').slice(-3));sequence=sequence.slice(-3);showRoll();
  knownEvent=fresh.at(-1).id;
 }
 $('#center-chip').hidden=state.phase==='lobby'||state.extraAvailable===false;
}
function refreshPhone(){
 const m=state.me,p=state.players.find(p=>p.id===session.id),box=$('#actions');
 if(!m||!p)return;
 const color=seatColor(state.players.findIndex(player=>player.id===p.id));
 box.style.setProperty('--die-color',color);
 const fresh=state.events.filter(e=>e.id>knownEvent);
 for(const e of fresh){
  if(e.kind==='zap'&&e.to===p.id)zapBanner('YOU GOT ZAPPED!');
  if(e.kind==='extra'&&e.to===p.id)zapBanner('YOU GOT THE EXTRA ZAP!');
  sound(e.kind);
 }
 if(fresh.length)knownEvent=fresh.at(-1).id;
 $('#identity').textContent=p.name;$('#bank').textContent=fmt.format(p.total);
 const key=JSON.stringify([state.round,state.phase,m.status,m.dice,p.pending]);
 if(m.dice.length&&key!==shownDice){
  const keepKey=JSON.stringify([state.round,m.dice,p.pending,m.remaining]);
  if(keepKey!==shownDice){
   shownDice=keepKey;pick.clear();clearTimeout(revealTimer);
   const duration=visual?.toss(m.dice,color)||0;
   $('#roll-name').textContent=visual?'':m.dice.map(n=>pip[n]).join(' ');
   diceLocked=duration>0;
   if(diceLocked)revealTimer=setTimeout(()=>{diceLocked=false;refresh()},Math.min(duration,1250));
  }
 }
 displayPartyCaption(p.status==='zonked'&&!diceLocked?'ZONK!':p.status==='stopped'&&p.pending?'BANK '+fmt.format(p.pending):'');
 displayPartyHeld(m.kept,color);
 let content='';
 if(state.phase==='lobby')content='<h2>Waiting for the host</h2><p class="subdued">'+session.code+' · '+state.players.length+' / 32</p>';
 else if(state.phase==='finished')content='<h2>'+html(summary())+'</h2>';
 else if(state.phase==='zap'){
  const targets=state.players.filter(t=>m.targets.includes(t.id));
  content=targets.length?'<h2>Zap a player</h2><div class="targets">'+targets.map(t=>'<button data-target="'+t.id+'">'+html(t.name)+' · '+fmt.format(t.pending)+'</button>').join('')+(!m.mustZap?'<button data-target="pass">Pass</button>':'')+'</div>':'<h2>Waiting for Zap decisions</h2>';
 }else if(state.phase==='result')content='<h2>Round scored</h2>';
 else if(p.status==='zonked')content='';
 else if(p.status==='stopped')content='<h2>Score submitted</h2>';
 else if(p.status==='ready')content='<div class="actions">'+button('roll','Roll '+m.remaining+(m.remaining===1?' die':' dice'),true)+(m.mayStop?button('stop','Submit '+fmt.format(p.pending)):'')+'</div>';
 else content=diceLocked?'<h2>Rolling…</h2>':'<h2>Keep scoring dice</h2><div class="dice">'+m.dice.map((d,i)=>'<button class="die '+(pick.has(i)?'picked':'')+'" aria-label="Die '+(i+1)+': '+d+'" aria-pressed="'+pick.has(i)+'" data-die="'+i+'">'+pip[d]+'</button>').join('')+'</div><div class="actions">'+button('keep','Keep selected',true)+button('suggest','Select best')+'</div>';

 content+='<div class="phone-pile">'+pile(p.chips,p.readyChips)+'</div>';
 if(box.dataset.html===content)return;
 box.dataset.html=content;box.innerHTML=content;
 const keep=$('#keep');if(keep)keep.disabled=!pick.size;
 box.querySelectorAll('[data-die]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.die);if(pick.has(i))pick.delete(i);else pick.add(i);refreshPhone();box.querySelector('[data-die="'+i+'"]')?.focus()});
 $('#suggest')?.addEventListener('click',()=>{pick=new Set(m.best);refreshPhone();$('#keep')?.focus()});
 $('#keep')?.addEventListener('click',()=>act('keep',{indices:[...pick]}));
 $('#roll')?.addEventListener('click',()=>act('roll'));
 $('#stop')?.addEventListener('click',()=>act('stop'));
 box.querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>act('zap',{target:b.dataset.target}));
}
function refresh(){if(!session||!state)return;$('#phase').textContent=summary();clock();if(session.id==='host')refreshHost();else refreshPhone()}
if(joinCode&&stored?.code!==joinCode)landing('join');else landing(query.get('mode')==='original'?'original':'select');
