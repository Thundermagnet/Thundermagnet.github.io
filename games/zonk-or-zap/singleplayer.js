import {makeSolo} from './solo.js?v=solo-table-20261215';
const $=sel=>document.querySelector(sel);
const pad=$('#controls'),rows=$('#solo-scores'),message=$('#message');
const seats=new Map();
let makeTray;
function enableTray(seat){
 try{seat.tray=makeTray?.(seat.el.querySelector('.tray'))??null}catch(error){console.warn('3D dice unavailable:',error)}
}
import('./dice.js?v=solo-table-20261215').then(({stage})=>{makeTray=stage;seats.forEach(enableTray)}).catch(error=>console.warn('3D dice unavailable:',error));
const glyph=['','⚀','⚁','⚂','⚃','⚄','⚅'];
const number=new Intl.NumberFormat();
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let game,state,shownRound=0,seen=0,picked=new Set(),turn='',showAt=0,animationId=0,toast=0;
function begin(){game=makeSolo(2);seen=0;shownRound=0;picked.clear();showAt=0;turn='';clearTimeout(animationId);seats.forEach(({el})=>el.remove());seats.forEach(({tray})=>tray?.dispose());seats.clear();state=game.snapshot();render()}
function say(text){message.textContent=text;clearTimeout(toast);toast=setTimeout(()=>message.textContent='',2700)}
function action(type,props={}){
 try{game.action({type,...props});state=game.snapshot();render()}catch(e){say(e.message)}
}
function flight(from,to){
 const a=rows.querySelector('[data-id="'+from+'"]'),b=rows.querySelector('[data-id="'+to+'"]');if(!a||!b||reduced)return;
 const x=a.getBoundingClientRect(),y=b.getBoundingClientRect(),chip=document.createElement('img');
 chip.src='./ZapTokenFront.png';chip.className='chipflight';chip.style.left=(x.x+x.width/2-20)+'px';chip.style.top=(x.y-10)+'px';document.body.append(chip);
 const dx=y.x+y.width/2-x.x-x.width/2,dy=y.y-x.y;
 const motion=chip.animate([{transform:'translate(0,0) rotate(0deg)'},{transform:'translate('+dx/2+'px,'+(dy/2-60)+'px) rotate(190deg)'},{transform:'translate('+dx+'px,'+dy+'px) rotate(360deg)',opacity:0}],{duration:650,easing:'ease-out'});
 motion.onfinish=motion.oncancel=()=>chip.remove();
}
function render(){
 const m=state.me,player=state.players.find(p=>p.id==='you'),winner=state.players.find(p=>p.id===state.winner);
 $('#phase').textContent=winner?winner.name+' wins · '+number.format(winner.total):'Round '+state.round+' · '+({roll:'Roll',zap:'Zap',forced:'Roll again',result:'Scores'})[state.phase];
 for(const [i,p] of state.players.entries()){
  let seat=seats.get(p.id);
  if(!seat){
   const el=document.createElement('article');el.className='seat solo-seat';el.dataset.id=p.id;
   el.style.setProperty('--seat','hsl('+[42,193,278][i]+' 78% 67%)');
   el.innerHTML='<div class="seat-top"><strong class="name"></strong><b class="total"></b></div><div class="tray"><span class="fallback-dice"></span></div><div class="seat-bottom"><span class="now"></span><span class="chips"></span></div>';
   rows.append(el);
   seat={el,tray:null,label:el.querySelector('.fallback-dice')};seats.set(p.id,seat);enableTray(seat);
   el.querySelector('.name').textContent=p.name;
  }
  seat.el.classList.toggle('win',p.id===state.winner);
  seat.el.classList.toggle('zonk',p.status==='zonked');
  seat.el.querySelector('.total').textContent=number.format(p.total);
  const note=p.status==='zonked'?'Zonk':p.status==='stopped'?'Submitted':p.status==='select'?'Rolled':'Ready';
  seat.el.querySelector('.now').textContent=note+' · +'+number.format(p.pending);
  seat.el.querySelector('.chips').textContent='Zap '+p.readyChips+'/'+p.chips;
 }
 if(shownRound!==state.round){
  shownRound=state.round;showAt=0;seats.forEach(({tray,label})=>{tray?.clear();label.textContent=''});
 }
 const active=['roll','forced'].includes(state.phase);
 const key=JSON.stringify([state.round,m.status,m.dice,player.pending,m.remaining]);
 if(key!==turn){turn=key;picked.clear()}
 const events=state.events.filter(e=>e.id>seen);
 if(events.length){
  for(const e of events.filter(e=>e.kind==='zap')){
   flight(e.from,e.to);
   if(e.to==='you')say(state.players.find(p=>p.id===e.from).name+' zapped you. You must roll again.');
  }
  for(const e of events.filter(e=>e.kind==='roll')){
   const seat=seats.get(e.player);
   if(!seat)continue;
   let duration=0;
   try{duration=seat.tray?.toss(e.dice)||0}catch(error){console.warn('Dice playback unavailable:',error);seat.tray=null}
   seat.label.textContent=seat.tray?'':e.dice.map(x=>glyph[x]).join(' ');
   if(e.player==='you'&&active&&m.status==='select'){
    showAt=performance.now()+duration;clearTimeout(animationId);animationId=setTimeout(render,duration+30);
   }
  }
  seen=events.at(-1).id;
 }
 const btn=(text,attr,main=false)=>'<button '+attr+(main?' class="primary"':'')+'>'+text+'</button>';
 let html='';
 if(winner)html=btn('Play again','id="again"',true);
 else if(state.phase==='result')html='<h2>Round scored</h2>';
 else if(state.phase==='zap'){
  const targets=state.players.filter(p=>m.targets.includes(p.id));
  html=targets.length?'<h2>Zap a player</h2><div class="actions">'+targets.map(p=>btn(p.name+' · '+number.format(p.pending),'data-target="'+p.id+'"',true)).join('')+(m.mustZap?'':btn('Pass','data-target="pass"'))+'</div>':'<h2>Waiting for Zap decisions</h2>';
 }else if(player.status==='zonked')html='<h2>Zonk</h2>';
 else if(m.status==='stopped')html='<h2>Score submitted</h2>';
 else if(m.status==='ready')html='<div class="actions">'+btn('Roll '+m.remaining+(m.remaining===1?' die':' dice'),'id="roll"',true)+(m.mayStop?btn('Submit '+number.format(player.pending),'id="bank"'):'')+'</div>';
 else if(m.status==='select'){
  html=performance.now()<showAt?'<h2>Rolling…</h2>':'<h2>Keep scoring dice</h2><div class="dice">'+m.dice.map((n,i)=>'<button class="die'+(picked.has(i)?' picked':'')+'" aria-label="Die '+(i+1)+': '+n+'" aria-pressed="'+picked.has(i)+'" data-die="'+i+'">'+glyph[n]+'</button>').join('')+'</div><div class="actions">'+btn('Keep selected','id="keep" '+(picked.size?'':'disabled'),true)+btn('Select best','id="suggest"')+'</div>';
 }
 if(active&&m.kept.length)html+='<p class="subdued">Kept: '+m.kept.map(i=>glyph[i]).join(' ')+'</p>';
 if(pad.dataset.markup!==html){
  pad.dataset.markup=html;pad.innerHTML=html;
  $('#roll')?.addEventListener('click',()=>action('roll'));
  $('#keep')?.addEventListener('click',()=>action('keep',{indices:[...picked]}));
  $('#bank')?.addEventListener('click',()=>action('stop'));
  $('#again')?.addEventListener('click',begin);
  $('#suggest')?.addEventListener('click',()=>{picked=new Set(m.best);render();$('#keep')?.focus()});
  pad.querySelectorAll('[data-die]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.die);if(picked.has(i))picked.delete(i);else picked.add(i);render();pad.querySelector('[data-die="'+i+'"]')?.focus()});
  pad.querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>action('zap',{target:b.dataset.target}));
 }
}
const full=$('#fullscreen');
full.hidden=!document.fullscreenEnabled;
full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{say('Fullscreen is unavailable on this device.')}};
document.addEventListener('fullscreenchange',()=>full.textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen');
begin();
setInterval(()=>{const now=Date.now();if(game.step(now)){state=game.snapshot();render()}},130);
