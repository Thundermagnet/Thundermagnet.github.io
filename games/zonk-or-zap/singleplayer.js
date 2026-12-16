import {pile,sound,soloTones} from './feedback.js';
import {makeSolo} from './solo.js?v=table-pace-20261215';
import {score} from './original-rules.js?v=table-pace-20261215';
const $=s=>document.querySelector(s), table=$('#solo-scores'), live=$('#message'), phase=$('#phase');
const format=new Intl.NumberFormat(), pretty=n=>format.format(n);
const seats=new Map(), dice=[], picked=new Set();
const fallbackPos={you:[.5,.83],cpu1:[.21,.24],cpu2:[.79,.24]};
const glyph=['','⚀','⚁','⚂','⚃','⚄','⚅'];
let zapEnd=0,zapTimer,scoreSignature='';
let game,state,rig=null,seen=0,round=0,rollKey='',showAt=0,timer,firstRoll=false;
function btn(label,fn,props={}){
 const el=document.createElement('button');el.type='button';el.textContent=label;
 Object.assign(el,props);el.onclick=fn;return el;
}
function makeSeat(id,name){
 const el=document.createElement('section');
 el.className='table-seat';el.dataset.id=id;
 el.innerHTML='<div class="seat-plaque"><strong></strong></div><div class="seat-score" hidden></div><div class="seat-pile"></div><div class="seat-actions"></div><span class="fallback-held" aria-hidden="true"></span><span class="rival-dice" aria-hidden="true"></span>';
 el.querySelector('strong').textContent=name;
 const caption=document.createElement('div');caption.className='dice-caption table-zonk';caption.setAttribute('role','status');caption.hidden=true;el.append(caption);
 table.append(el);
 seats.set(id,{el,actions:el.querySelector('.seat-actions'),zAt:0,values:[],controls:'',caption,banked:0,held:[],hot:false});
}
for(const [i,id] of ['you','cpu1','cpu2'].entries())makeSeat(id,i?'CPU '+i:'You');
for(let i=0;i<6;i++){
 const b=btn('',event=>toggle(event.detail?pickScene(event,i):i));b.className='table-die';b.dataset.die=i;b.hidden=true;
 b.setAttribute('aria-pressed','false');table.append(b);dice.push(b);
}
function pickScene(event,fallback=-1){
 if(!rig)return fallback;
 const bounds=table.getBoundingClientRect();
 const hit=rig.pick(event.clientX-bounds.left,event.clientY-bounds.top);
 return hit>=0?hit:fallback;
}
table.addEventListener('click',event=>{if(event.target===table&&canSelect())toggle(pickScene(event));});
function placeSeat(id,p){
 const s=seats.get(id), pad=id==='you'?115:52;
 const x=Math.max(pad,Math.min(table.clientWidth-pad,p.x));
 s.el.style.left=x+'px';
 const room=Math.min(table.clientWidth*.25,205);
 s.el.style.setProperty('--zonk-shift',(Math.max(room,Math.min(table.clientWidth-room,x))-x)+'px');
 s.el.style.top=Math.max(55,Math.min(table.clientHeight-(id==='you'?99:60),p.y))+'px';
}
function placeCaption(id,pos){
 const s=seats.get(id);if(!s)return;
 const rect=table.getBoundingClientRect();
 const origin=s.el.getBoundingClientRect();
 const x=Math.max(75,Math.min(table.clientWidth-75,pos.x));
 s.caption.style.setProperty('--caption-x',(x-(origin.left-rect.left+origin.width*.5))+'px');
 s.caption.style.setProperty('--caption-y',(pos.y-(origin.top-rect.top))+'px');
}
function placeDie(i,p,diameter){
 const b=dice[i];b.style.left=p.x+'px';b.style.top=p.y+'px';
 b.style.setProperty('--die-hit',diameter+'px');
}
function layoutFallback(){
 if(rig)return;
 for(const [id,[x,y]] of Object.entries(fallbackPos))placeSeat(id,{x:x*table.clientWidth,y:y*table.clientHeight});
 const n=state?.me.dice.length??0,w=Math.min(63,table.clientWidth/5.4);
 for(let i=0;i<n;i++){
  const row=i<3?0:1,col=i%3;
  placeDie(i,{x:table.clientWidth*.5+(col-1)*w,y:table.clientHeight*.52+(row-.5)*w},w*.81);
 }
}
new ResizeObserver(layoutFallback).observe(table);
import('./solo-tabletop.js?v=table-pace-20261215').then(({tabletop})=>{
 rig=tabletop(table,{seat:placeSeat,die:placeDie,caption:placeCaption});
 if(!rig)return;
 table.classList.add('is-3d');
 for(const [id,s] of seats)if(s.values.length)rig.toss(id,s.values);
 rig.selected(picked);
 render();
}).catch(error=>console.warn('Using tabletop dice fallback:',error));

function reset(){
 game=makeSolo(2);seen=0;round=0;zapEnd=0;clearTimeout(zapTimer);$('#zap-banner').hidden=true;rollKey='';showAt=0;firstRoll=false;picked.clear();clearTimeout(timer);state=game.snapshot();
 live.textContent='';render();
}
function act(type,args={}){
 try{
  if(type==='roll')firstRoll=true;
  game.action({type,...args});state=game.snapshot();live.textContent='';render();
 }catch(e){live.textContent=e.message}
}
function toggle(i){
 if(!dice[i]||dice[i].hidden||!canSelect())return;
 if(picked.has(i))picked.delete(i);else picked.add(i);
 live.textContent='';rig?.selected(picked);render();
}
function flight(from,to){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const a=from?seats.get(from).el:$('.center-token'),b=seats.get(to).el;
 const chip=document.createElement('img');chip.className='table-zap-chip';chip.alt='';chip.src='./ZapTokenFront.png';
 chip.style.left=(a.offsetLeft)+'px';chip.style.top=(a.offsetTop)+'px';table.append(chip);
 const dx=b.offsetLeft-a.offsetLeft,dy=b.offsetTop-a.offsetTop;
 const motion=chip.animate([{transform:'translate(-50%,-50%) rotate(0)'},{transform:'translate('+dx*.5+'px,'+(dy*.5-80)+'px) rotate(170deg)'},{transform:'translate('+dx+'px,'+dy+'px) rotate(350deg)',opacity:0}],{duration:650,easing:'ease-out'});
 motion.onfinish=motion.oncancel=()=>chip.remove();
}
const active=()=>['roll','forced'].includes(state.phase);
const canSelect=()=>active()&&state.me.status==='select'&&performance.now()>=showAt;
function rerenderSoon(delay){
 clearTimeout(timer);timer=setTimeout(render,delay+28);
}
function render(){
 const me=state.me,human=state.players[0],winner=state.players.find(p=>p.id===state.winner),now=performance.now();
 if(round!==state.round){
  round=state.round;showAt=0;firstRoll=false;rig?.clear();
  for(const s of seats.values()){s.values=[];s.zAt=0;s.banked=0;s.held=[];s.hot=false;}
 }
 const events=state.events.filter(e=>e.id>seen);
 const key=JSON.stringify([round,me.status,me.dice,human.pending,me.remaining]);
 if(key!==rollKey||events.some(e=>e.kind==='roll'&&e.player==='you')){rollKey=key;picked.clear();rig?.selected(picked)}
 let delayed=0;
 for(const e of events){
  if(e.kind!=='zonk')sound(e.kind);
  if(e.kind==='zap'||e.kind==='extra'){flight(e.from,e.to);if(e.kind==='zap'){const banner=$('#zap-banner');banner.textContent=e.to==='you'?'YOU GOT ZAPPED!':state.players.find(p=>p.id===e.to).name+' GOT ZAPPED!';banner.hidden=false;zapEnd=now+2900;clearTimeout(zapTimer);zapTimer=setTimeout(()=>{banner.hidden=true},2900);if(e.to==='you')live.textContent='You were zapped. Roll again.';}}
  if(e.kind==='zonk'){const s=seats.get(e.player);setTimeout(()=>sound('zonk'),Math.max(0,(s?.zAt||0)-performance.now()));}
  if(e.kind==='keep'){
   const seat=seats.get(e.player);rig?.keep(e.player,e.indices,e.hot);
   seat.held.push(...e.dice);seat.hot=e.hot;continue;
  }
  if(e.kind==='stop'){seats.get(e.player).banked=e.pending;continue;}
  if(e.kind!=='roll')continue;
  const s=seats.get(e.player);s.values=e.dice;s.banked=0;if(s.hot){s.held=[];s.hot=false;}
  const ms=rig?.toss(e.player,e.dice)||0;
  s.zAt=performance.now()+ms;
  delayed=Math.max(delayed,ms);
  if(e.player==='you'){firstRoll=true;showAt=s.zAt}
 }
 if(events.length)seen=events.at(-1).id;
 if(delayed)rerenderSoon(delayed);
 $('.center-token').hidden=!state.extraAvailable;
 rig?.chips(state.players,state.extraAvailable);
 const signature=JSON.stringify(state.players.map(p=>[p.id,p.name,p.total,p.pending,p.status]));
 if(scoreSignature!==signature){scoreSignature=signature;$('#top-scores').innerHTML=state.players.map(p=>'<div class="score-seat" style="--player-tint:'+soloTones[p.id]+'"><strong>'+p.name+'</strong><output class="total">'+pretty(p.total)+'</output></div>').join('');}
 const select=canSelect(), rolling=now<showAt;
 const amount=score([...picked].map(i=>me.dice[i]));
 rig?.focus(firstRoll&&((active()&&['ready','select'].includes(me.status))||rolling));
 table.classList.toggle('your-throw',firstRoll&&active()&&['ready','select'].includes(me.status));
 phase.textContent=winner?winner.name+' wins '+pretty(winner.total):'Round '+round+' · '+({roll:'Roll',zap:'Zap',forced:'Roll again',result:'Scores'})[state.phase];
 for(const p of state.players){
  const s=seats.get(p.id);
  const holdings=s.el.querySelector('.seat-pile'), chipState=p.chips+'-'+p.readyChips; if(holdings.dataset.chips!==chipState){holdings.dataset.chips=chipState;holdings.innerHTML=pile(p.chips,p.readyChips);}
  s.el.querySelector('.seat-score').textContent='Round '+pretty(p.pending)+' · '+p.readyChips+' Zap'+(p.readyChips===1?'':'s');
  const zonked=p.status==='zonked',banked=p.status==='stopped'?(s.banked||p.pending):0;
  s.caption.textContent=zonked?'ZONK!':banked?'BANK '+pretty(banked):'';
  s.caption.classList.toggle('table-zonk',zonked);
  s.caption.classList.toggle('bank-caption',!!banked);
  s.caption.hidden=(!zonked&&!banked)||now<s.zAt;
  if(!rig){const kept=s.el.querySelector('.fallback-held');if(kept&&kept.dataset.count!==String(s.held.length)){kept.dataset.count=String(s.held.length);kept.textContent=s.held.join(' ');}}

  s.el.querySelector('.rival-dice').textContent=p.id==='you'?'':s.values.map(n=>glyph[n]).join(' ');
  const target=state.phase==='zap'&&me.targets.includes(p.id);
  let controls=p.id==='you'?(winner?'again':state.phase==='zap'&&me.targets.length&&!me.mustZap?'pass':select?'keep':active()&&me.status==='ready'?'roll'+(me.mayStop?'bank':''):''):target?'zap':'';
  if(s.controls!==controls){
   s.controls=controls;s.actions.replaceChildren();
   if(controls==='again')s.actions.append(btn('Play again',reset,{id:'again'}));
   if(controls==='zap'){const b=btn('Zap',()=>act('zap',{target:p.id}));b.dataset.target=p.id;s.actions.append(b)}
   if(controls==='pass'){const b=btn('Pass Zap',()=>act('zap',{target:'pass'}));b.dataset.target='pass';s.actions.append(b)}
   if(controls==='keep'){
    const keep=btn('',()=>act('keep',{indices:[...picked]}),{id:'keep'});
    s.actions.append(keep);
   }
   if(controls.startsWith('roll'))s.actions.append(btn('Roll',()=>act('roll'),{id:'roll'}));
   if(controls==='rollbank')s.actions.append(btn('Bank',()=>act('stop'),{id:'bank'}));
  }
  if(p.id==='you'){
   const keep=s.actions.querySelector('#keep'),roll=s.actions.querySelector('#roll'),bank=s.actions.querySelector('#bank');
   if(keep){keep.disabled=!amount;keep.textContent=amount?'Keep +'+pretty(amount):picked.size?'No score':'Keep +0';keep.setAttribute('aria-label',keep.textContent);}
   if(roll)roll.textContent='Roll '+me.remaining+(me.remaining===1?' die':' dice');
   if(bank)bank.textContent='Bank '+pretty(p.pending);
  }
 }
 for(let i=0;i<dice.length;i++){
  const b=dice[i],n=me.dice[i];b.hidden=!select||!n;
  if(n){b.textContent=glyph[n];b.setAttribute('aria-label','Die '+(i+1)+': '+n);b.setAttribute('aria-pressed',String(picked.has(i)));}
 }
 const next=Math.max(showAt,...[...seats.values()].map(s=>s.zAt))-performance.now();
 if(next>0&&!delayed)rerenderSoon(next);
 layoutFallback();
}

const full=$('#fullscreen');
full.hidden=!document.fullscreenEnabled;
full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{live.textContent='Fullscreen is unavailable on this device.'}}
document.addEventListener('fullscreenchange',()=>full.textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen');
reset();
setInterval(()=>{if(game.step()){state=game.snapshot();render()}},125);
