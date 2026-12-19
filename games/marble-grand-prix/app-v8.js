const API_ROOT='https://us-central1-thundermagnet-backend.cloudfunctions.net/marbleGrandPrix/v7/api/rooms';
import {mountBuilder} from './builder-v8.js?v=8';
import {createTowerView,projectedStandings} from './tower-v8.js?v=8';
import {COUNTDOWN_MS,settleHeat} from './engine-v8.js?v=8';
const $=id=>document.getElementById(id), show=(id,on)=>{$(id).hidden=!on;};
const avatarNames=['Smiley','Serious portrait','Surprised face','Access denied','Rotisserie chicken','Rubber chicken','Shark','Startled Possum','Grumpy Fish','Laser Lightshow'];
const presetURL=i=>'./avatars/ball-'+i+([8,9].includes(i)?'.svg':'.jpg');
let session=null,state=null,mode,selected,photo,joinCode='',loop,clockOffset=0,builder,tower,submitting=false, draft=[], builderKey='', pageEpoch=0;
const avatarCache=new Map();
let draftFlush,buildClock=0,dirtyDraft=false,pushingDraft=false,revealTimer=0,resultsKey='',countdownKey='';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
for(const id of ['heat-count','lobby-heat-count'])for(let n=1;n<=9;n++){const o=new Option(String(n),String(n),n===3,n===3);$(id).add(o);}
const invited=new URL(location.href).searchParams.get('join')?.toUpperCase();
function fail(err){$(session?'game-error':'welcome-error').textContent=typeof err==='string'?err:err.message;}
function form(id){
 for(const k of ['menu','host-form','join-code','join-form'])show(k,k===id);
 fail('');
}
async function request(path,body,token=session?.token){
 const start=Date.now();
 const res=await fetch(API_ROOT+path,{cache:'no-store',method:body===undefined?'GET':'POST',
  headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},
  body:body===undefined?undefined:JSON.stringify(body)});
 const data=await res.json();
 if(!res.ok)throw Object.assign(Error(data.error||'Could not connect.'),{status:res.status});
 if(Number.isFinite(data.serverNow))clockOffset=data.serverNow-(start+Date.now())/2;
 return data;
}
function memory(){try{sessionStorage.setItem('marble.v7.session',JSON.stringify(session));}catch{}}
function draftKey(match=state?.match??0){return 'marble.v7.draft.'+session?.code+'.'+session?.player+(match?'.'+match:'');}
function saveDraft(modules){
 draft=modules;dirtyDraft=true;
 try{sessionStorage.setItem(draftKey(),JSON.stringify(modules));}catch{}
 clearTimeout(draftFlush);
 draftFlush=setTimeout(flushDraft,Math.max(0,Math.min(110,(state?.buildEndsAt??0)-gameNow()-900)));
}
async function flushDraft(){
 if(!session||state?.phase!=='build'||gameNow()>=state.buildEndsAt||pushingDraft||!dirtyDraft)return;
 const epoch=pageEpoch;
 pushingDraft=true;dirtyDraft=false;
 try{await request('/'+session.code+'/draft',{modules:draft,match:state.match??0});}
 catch(e){if(epoch===pageEpoch&&e.status!==409)dirtyDraft=true;}
 finally{
  pushingDraft=false;
  if(epoch===pageEpoch&&dirtyDraft&&state?.phase==='build'&&gameNow()<state.buildEndsAt){
   clearTimeout(draftFlush);draftFlush=setTimeout(flushDraft,200);
  }
 }
}
function paintBuildClock(){
 paintHeatClock();
 const active=state?.phase==='build'&&Number.isFinite(state.buildEndsAt);
 show('build-clock',Boolean(active));
 if(!active)return;
 const remaining=Math.max(0,Math.ceil((state.buildEndsAt-gameNow())/1000));
 const time=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
 if($('build-clock').textContent!==time)$('build-clock').textContent=time;
 $('build-clock').classList.toggle('urgent',remaining<=15);
}
function paintHeatClock(){
 const starts=state?.phase==='heat'&&state.current?.startsAt;
 const time=starts?gameNow()-starts:Infinity;
 const count=time<COUNTDOWN_MS?String(Math.min(3,Math.max(1,Math.ceil((COUNTDOWN_MS-time)/1000)))):time<COUNTDOWN_MS+720?'GO!':'';
 show('heat-countdown',!!count);
 const k=state?.heat+':'+count;
 if(count&&k!==countdownKey){
  countdownKey=k;
  const el=$('countdown-value');el.textContent=count;el.dataset.go=count==='GO!';
  if(!reduced.matches)el.animate([{transform:'scale(1.38)',opacity:.05},{transform:'scale(1)',opacity:1,offset:.23},{transform:'scale(.94)',opacity:1}],{duration:570,easing:'cubic-bezier(.2,.8,.24,1)'});
 }
}
function gameNow(){return Date.now()+clockOffset;}
async function getOptions(code){
 const r=await request('/'+code,undefined,null);
 if(!r.open)throw Error('This lobby is closed to new players.');
 joinCode=code;mode=r.imageMode;selected=null;photo=null;
 $('photo').value='';show('photo-preview',false);
 show('camera',mode==='selfie');show('preset-picker',mode==='preset');form('join-form');
 for(const b of $('preset-picker').children)b.setAttribute('aria-pressed','false');
}
for(const [n,name] of avatarNames.entries()){
 const b=document.createElement('button'),im=document.createElement('img');
 b.type='button';b.setAttribute('aria-label',name);b.setAttribute('aria-pressed','false');
 im.src=presetURL(n+1);im.alt='';b.append(im);$('preset-picker').append(b);
 b.onclick=()=>{selected=n+1;for(const x of $('preset-picker').children)x.setAttribute('aria-pressed',String(x===b));};
}
$('photo').onchange=async()=>{
 const file=$('photo').files[0];if(!file)return;
 photo=null;const rev=$('photo').value;
 const url=URL.createObjectURL(file);
 try{
  const im=new Image();im.src=url;await im.decode();
  if(rev!==$('photo').value)return;
  const side=Math.min(im.naturalWidth,im.naturalHeight),c=document.createElement('canvas');
  c.width=c.height=256;c.getContext('2d').drawImage(im,(im.naturalWidth-side)/2,(im.naturalHeight-side)/2,side,side,0,0,256,256);
  photo=c.toDataURL('image/jpeg',.82);$('photo-preview').src=photo;show('photo-preview',true);fail('');
 }catch{fail('Could not open that picture.');}finally{URL.revokeObjectURL(url);}
};
function bindForm(id,fn){
 $(id).onsubmit=async e=>{
  e.preventDefault();if(submitting)return;submitting=true;
  const b=e.submitter;if(b)b.disabled=true;fail('');
  try{await fn(new FormData(e.currentTarget));}catch(e){fail(e);}finally{submitting=false;if(b)b.disabled=false;}
 };
}
bindForm('host-form',async fd=>enter(await request('',{imageMode:fd.get('mode'),heatLimit:Number(fd.get('heats'))},null)));
bindForm('join-code',async fd=>getOptions(fd.get('code').toUpperCase().trim()));
bindForm('join-form',async fd=>{
 if(mode==='preset'&&!selected)throw Error('Pick a marble image.');
 if(mode==='selfie'&&!photo)throw Error('Take a picture first.');
 enter(await request('/'+joinCode+'/join',{name:fd.get('name'),preset:selected,photo},null));
});
$('open-host').onclick=()=>form('host-form');$('open-join').onclick=()=>form('join-code');
for(const b of document.querySelectorAll('.back'))b.onclick=()=>form('menu');
function qr(url){
 if(!url||typeof globalThis.qrcode!=='function')return;
 const c=$('qr'),q=globalThis.qrcode(0,'M');q.addData(url);q.make();
 const n=q.getModuleCount(),s=5;c.width=c.height=(n+8)*s;const x=c.getContext('2d');
 x.fillStyle='#fff5e7';x.fillRect(0,0,c.width,c.height);x.fillStyle='#240e19';
 for(let y=0;y<n;y++)for(let i=0;i<n;i++)if(q.isDark(y,i))x.fillRect((i+4)*s,(y+4)*s,s,s);
}
function enter(data){
 session={role:data.role,code:data.code,token:data.token,player:data.player,join:data.join&&new URL(data.join).href.replace('?join=','?release=8&join=')};
 try{draft=JSON.parse(sessionStorage.getItem(draftKey(data.state.match??0))||'[]');}catch{draft=[];}
 memory();pageEpoch++;dirtyDraft=false;show('welcome',false);show('game',true);
 const host=session.role==='host';
 $('game').className=host?'host':'controller';$('leave').textContent=host?'Close lobby':'Leave';
 if(host){$('lobby-heat-count').value=String(data.state.heatLimit??3);$('lobby-code').textContent=session.code;qr(session.join);show('tower',true);tower=createTowerView($('tower'),{gameNow,avatar,live:renderLive});}
 setState(data.state,true);clearInterval(buildClock);buildClock=setInterval(paintBuildClock,150);poll(pageEpoch);
 if(draft.length&&session.role==='player'&&state.phase==='build')saveDraft(draft);
}
function getImage(url){
 const img=new Image();img.src=url;return img;
}
function avatar(p){
 if(!p)return undefined;
 if(!avatarCache.has(p.id)){
  const item={img:p.preset?getImage(presetURL(p.preset)):new Image(),url:p.preset?presetURL(p.preset):''};
  avatarCache.set(p.id,item);
  if(p.photo){
   const joined=session;
   fetch(API_ROOT+'/'+joined.code+'/photo/'+p.id,{headers:{Authorization:'Bearer '+joined.token}}).then(r=>r.ok?r.blob():null).then(blob=>{
    if(!blob||session!==joined)return;item.url=URL.createObjectURL(blob);item.img.src=item.url;if(state)renderRoster(state);
   }).catch(()=>{});
  }
 }
 return avatarCache.get(p.id);
}
function playerRow(p,value){
 const item=document.createElement('div');item.className='player';item.style.setProperty('--accent',p.color);
 const im=document.createElement('img'), name=document.createElement('span'), mark=document.createElement('b');
 const cached=avatar(p);if(cached.url)im.src=cached.url;else im.src='./badge.svg';
 im.alt='';name.textContent=p.name;mark.textContent=value;item.dataset.player=p.id;item.append(im,name,mark);return item;
}
function totalFor(s,id){return s.heats.at(-1)?.find(p=>p.id===id)?.total??0;}
const rosterRows=new Map();
let rankingOrder=[],rankingKey='',banked=new Map(),liveAt=-Infinity;
const scoreText=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
function renderRoster(s){
 const r=$('roster'),isRacing=session?.role==='host'&&s.phase==='heat';
 r.setAttribute('aria-label',isRacing?'Live scoreboard, current match totals before finish bonuses':'Players');
 if(isRacing){
  const key=s.code+':'+(s.match??0)+':'+s.heat, fresh=rankingKey!==key;
  if(fresh){rankingKey=key;rankedReset();liveAt=-Infinity;}
  banked=new Map(s.players.map(p=>[p.id,totalFor(s,p.id)]));
  for(const p of s.players){
   if(!rosterRows.has(p.id)){
    const row=playerRow(p,'0'),rank=document.createElement('strong');
    rank.className='live-place';row.prepend(rank);
    rosterRows.set(p.id,{row,rank,score:row.querySelector('b'),shift:null});
   }
   const url=avatar(p).url;if(url)rosterRows.get(p.id).row.querySelector('img').src=url;
  }
  if(fresh)paintRanking(projectedStandings(s.players.map(p=>p.id),banked),false);
  return;
 }
 rankingKey='';rankedReset();
 r.replaceChildren(...s.players.map(p=>playerRow(p,s.phase==='build'?p.done+'/'+p.needed+(p.done===p.needed?' ✓':''):s.phase==='heat'?scoreText.format(totalFor(s,p.id)):'')));
}
function rankedReset(){
 for(const entry of rosterRows.values())entry.shift?.cancel();
 rosterRows.clear();rankingOrder=[];$('roster').replaceChildren();
}
export function paintRanking(rows,animate){
 const holder=$('roster'),order=rows.map(p=>p.id);
 const moves=order.some((id,i)=>id!==rankingOrder[i]);
 if(moves){
  const before=new Map();
  if(animate&&!reduced.matches)for(const [id,e] of rosterRows)if(e.row.isConnected)before.set(id,e.row.getBoundingClientRect().top);
  for(const [i,id] of order.entries()){
   const e=rosterRows.get(id);e.shift?.cancel();
   if(holder.children[i]!==e.row)holder.insertBefore(e.row,holder.children[i]??null);
  }
  const offsets=order.map(id=>before.has(id)?before.get(id)-rosterRows.get(id).row.getBoundingClientRect().top:0);
  for(const [i,id] of order.entries()){
   const e=rosterRows.get(id),dy=offsets[i];
   if(Math.abs(dy)>1)e.shift=e.row.animate([{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],{duration:460,easing:'cubic-bezier(.2,.8,.22,1)'});
  }
  rankingOrder=order;
 }
 for(const [i,p] of rows.entries()){
  const e=rosterRows.get(p.id),value=scoreText.format(p.total),rank=String(i+1);
  if(e.rank.textContent!==rank)e.rank.textContent=rank;
  if(e.score.textContent!==value){e.score.textContent=value;e.score.title=value;e.row.dataset.total=String(p.total);}
  else if(!e.row.hasAttribute('data-total'))e.row.dataset.total=String(p.total);
  e.row.classList.toggle('live-leader',i===0&&p.total>0);
 }
}
let heatBankKey='',heatBankRows=[];
const finishLabels=['','1st complete','2nd complete','3rd complete'];
function resetHeatBank(){
 heatBankKey='';heatBankRows=[];show('heat-bank',false);
 $('game').classList.remove('heat-banking');
 $('bank-rows').replaceChildren();
}
function heatBank(info){
 const ms=Math.max(0,info.settlementMs??0);
 const key=rankingKey;
 const panel=$('heat-bank');
 if(key!==heatBankKey){
  heatBankKey=key;show('heat-bank',true);
  $('game').classList.add('heat-banking');
  $('bank-kicker').textContent='Heat '+state.heat+' / '+(state.heatLimit??3);
  const people=new Map(state.players.map(p=>[p.id,p]));
  const rows=settleHeat(info.heatScores,banked).sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity)||b.banked-a.banked);
  heatBankRows=rows.map((s,i)=>{
   const row=playerRow(people.get(s.id),scoreText.format(banked.get(s.id)??0));
   row.classList.add('bank-racer');row.style.setProperty('--row-delay',Math.min(560,i*45)+'ms');
   row.dataset.raw=s.raw;row.dataset.banked=s.banked;row.dataset.total=s.total;
   const tally=row.querySelector('b');tally.className='bank-total';
   const detail=document.createElement('small');detail.className='bank-detail';detail.textContent='+'+scoreText.format(s.raw)+' heat points';
   const identity=document.createElement('div');identity.className='bank-identity';
   const name=row.querySelector('span');name.replaceWith(identity);identity.append(name,detail);
   const badge=document.createElement('strong');badge.className='bank-badge';badge.hidden=true;
   if(s.multiplier>1){
    const tag=document.createElement('span');tag.textContent=finishLabels[s.rank]+':';
    const factor=document.createElement('b');factor.textContent='\u00d7'+s.multiplier;
    badge.append(tag,factor);row.dataset.podium=s.rank;
   }
   row.insertBefore(badge,tally);
   return {row,tally,badge,s,initial:banked.get(s.id)??0};
  });
  $('bank-rows').replaceChildren(...heatBankRows.map(r=>r.row));$('bank-rows').scrollTop=0;
 }
 const stage=ms<900?'earned':ms<2000?'banked':'bonus';
 if(panel.dataset.stage!==stage){
  panel.dataset.stage=stage;
  $('bank-title').textContent={earned:'Heat scores',banked:'Scores banked',bonus:'Finish bonuses'}[stage];
 }
 for(const {row,tally,badge,s,initial} of heatBankRows){
  const slamAt=2000+(Math.max(1,s.rank??1)-1)*190;
  const showBadge=s.multiplier>1&&ms>=slamAt;
  if(badge.hidden===showBadge)badge.hidden=!showBadge;
  const rollAt=3020+(Math.max(1,s.rank??1)-1)*150;
  const progress=Math.max(0,Math.min(1,(ms-rollAt)/1240));
  const rolling=s.multiplier>1&&progress>0&&progress<1&&!reduced.matches;
  const v=ms<900?initial:s.banked+(s.total-s.banked)*(reduced.matches?Number(ms>=rollAt):1-(1-progress)**3);
  const display=scoreText.format(rolling?Math.floor(v*2)/2:v);
  if(tally.textContent!==display)tally.textContent=display;
  row.classList.toggle('rolling',rolling);
  row.dataset.shown=String(rolling?Math.floor(v*2)/2:v);
 }
}
function renderLive(info){
 if(!state||state.phase!=='heat')return;
 if(info.complete){heatBank(info);return;}
 if(performance.now()-liveAt<120)return;
 liveAt=performance.now();
 paintRanking(projectedStandings(state.players.map(p=>p.id),banked,info.frame,rankingOrder),true);
}
function renderResults(s){
 const sums=s.players.map(p=>({p,total:totalFor(s,p.id),wins:s.heats.filter(h=>h.some(v=>v.id===p.id&&v.rank===1)).length}));
 sums.sort((a,b)=>b.total-a.total||b.wins-a.wins);
 const results=$('results');
 const k=session.code+':'+(s.match??0)+':'+s.heats.length;
 if(resultsKey===k)return;
 resultsKey=k;clearTimeout(revealTimer);results.replaceChildren();
 results.classList.remove('winner-revealed');results.setAttribute('aria-busy','true');
 let rank=sums.length-1;
 const reveal=()=>{
  if(state?.phase!=='results'||resultsKey!==k)return;
  const {p,total}=sums[rank],place=rank+1;
  const row=playerRow(p,total.toLocaleString());
  const n=document.createElement('strong');n.className='result-place';n.textContent=String(place).padStart(2,'0');
  row.prepend(n);row.dataset.place=String(place);
  results.prepend(row);
  results.scrollTop=0;
  if(!reduced.matches)row.animate([{opacity:0,transform:'translateY(-18px) scale(.94)',filter:'brightness(1.7)'},{opacity:1,transform:'none',filter:'brightness(1)'}],{duration:place===1?680:365,easing:'cubic-bezier(.19,.88,.23,1)'});
  if(rank-- >0)revealTimer=setTimeout(reveal,reduced.matches?160:(rank===0?650:Math.max(170,Math.min(410,6300/sums.length))));
  else{
   results.classList.add('winner-revealed');results.setAttribute('aria-busy','false');
   $('cue').textContent=p.name+' wins';
  }
 };
 if(sums.length)revealTimer=setTimeout(reveal,reduced.matches?0:320);
}
function updateEditor(s){
 const me=s.players.find(p=>p.id===session.player);
 const needed=me?.needed||0,open=s.phase==='build'&&me&&me.done<needed;
 show('builder',Boolean(open));
 if(!open){if(builder){builder();builder=null;builderKey='';}return;}
 const k=session.code+':'+session.player+':'+(s.match??0);
 if(builderKey===k)return;
 const mine=s.modules.filter(m=>m.owner===me.id);
 builder=mountBuilder($('builder'),{count:needed,initialModules:mine.map(m=>m.obstacles),
  initialDrafts:draft,onDraft:saveDraft,
  onModuleSubmit:async(index,obstacles)=>{const r=await request('/'+session.code+'/module',{index,obstacles,match:s.match??0});
   // Give the editor time to lock the submitted tab before a phase change disposes it.
   setTimeout(()=>{if(session?.code===r.state?.code)setState(r.state);},0);
  }});
 builderKey=k;
}
function setState(s,force=false){
 if(!session||!s||s.code!==session.code||(!force&&state&&s.revision<=state.revision))return;
 if(state&&(s.match??0)!==(state.match??0)){
  try{sessionStorage.removeItem(draftKey());}catch{}
  clearTimeout(draftFlush);clearTimeout(revealTimer);
  builder?.();builder=null;builderKey='';draft=[];dirtyDraft=false;resultsKey='';countdownKey='';
 }
 if(state?.heat!==s.heat||s.phase!=='heat'||(state?.match??0)!==(s.match??0))resetHeatBank();
 state=s;$('game').dataset.phase=s.phase;paintBuildClock();const host=session.role==='host';
 show('play-again',host&&s.phase==='results');
 show('overview',host&&s.phase==='heat');show('invite',host&&s.phase==='lobby');$('start').disabled=s.players.length<2;
 show('results',s.phase==='results');show('roster',s.phase!=='results');
 const labels={lobby:'Lobby',build:'Build',heat:'Heat '+s.heat+'/'+(s.heatLimit??3),results:'Results'};
 $('phase').textContent=labels[s.phase];$('cue').textContent='';
 if(s.phase==='lobby')$('cue').textContent=host?'':'Waiting for the host.';
 if(s.phase==='build'&&!host&&s.players.find(p=>p.id===session.player)?.done===s.players.find(p=>p.id===session.player)?.needed)$('cue').textContent='Your modules are in.';
 if(s.phase==='heat'&&!host)$('cue').textContent='';
 if(s.phase==='results')renderResults(s);else renderRoster(s);
 if(host){tower?.update(s);if(s.heat!==Number(document.getElementById("overview").dataset.heat)){document.getElementById("overview").dataset.heat=s.heat;document.getElementById("overview").textContent='Tower view';}}
 else updateEditor(s);
}
async function poll(epoch){
 if(!session||epoch!==pageEpoch)return;
 try{
  const r=await request('/'+session.code+'?rev='+(state?.revision||0));
  if(epoch!==pageEpoch)return;
  const recovering=$('game-error').textContent==='Reconnecting…';
  if(recovering)fail('');
  if(r.state)setState(r.state);
 }catch(e){
  if(epoch!==pageEpoch)return;
  if([403,404].includes(e.status)){goHome(e.message);return;}
  fail('Reconnecting…');
 }
 if(session&&epoch===pageEpoch)loop=setTimeout(()=>poll(epoch),state?.phase==='results'?2400:state?.phase==='build'?420:750);
}
function goHome(message=''){
 clearTimeout(loop);clearTimeout(draftFlush);clearTimeout(revealTimer);resultsKey='';countdownKey='';show('heat-countdown',false);clearInterval(buildClock);dirtyDraft=false;pageEpoch++;
 builder?.();builder=null;builderKey='';tower?.close();tower=null;
 for(const p of avatarCache.values())if(p.url.startsWith('blob:'))URL.revokeObjectURL(p.url);
 avatarCache.clear();rankingKey='';rankedReset();resetHeatBank();
 try{sessionStorage.removeItem('marble.v7.session');}catch{}
 session=null;state=null;show('game',false);show('tower',false);show('welcome',true);form('menu');if(message)fail(message);
}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(session.join);$('copy').textContent='Copied';}catch{prompt('Copy join link:',session.join);}};
$('start').onclick=async()=>{try{$('start').disabled=true;setState((await request('/'+session.code+'/start',{heatLimit:Number($('lobby-heat-count').value),match:state.match??0})).state);}catch(e){$('start').disabled=false;fail(e);}};
$('play-again').onclick=async()=>{
 if(session?.role!=='host'||state?.phase!=='results')return;
 const b=$('play-again');b.disabled=true;fail('');
 try{
  const r=await request('/'+session.code+'/rematch',{match:state.match??0});
  setState(r.state);$('copy').textContent='Copy join link';$('start').focus();
 }catch(e){fail(e);}finally{b.disabled=false;}
};
$('leave').onclick=async()=>{
 if(session?.role==='host'){if(!confirm('Close this lobby for everyone?'))return;try{await request('/'+session.code+'/close',{});}catch(e){fail(e);return;}}
 goHome();
};
(async()=>{
 let previous;
 try{previous=JSON.parse(sessionStorage.getItem('marble.v7.session')||'null');}catch{}
 if(previous&&(!invited||invited===previous.code)){
  try{const r=await request('/'+previous.code,undefined,previous.token);enter({...previous,...r});return;}catch{}
 }
 if(invited&&/^[A-Z]{4}$/.test(invited)){
  $('code-input').value=invited;
  form('join-code');try{await getOptions(invited);}catch(e){fail(e);}
 }
})();

document.getElementById('overview').onclick=()=>{
 document.getElementById('overview').textContent=tower?.toggleOverview()?'Follow race':'Tower view';
};