"use strict";
const E=DealEngine, $=id=>document.getElementById(id), root=$("screen"), W=window;
const clean=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=x=>E.money(x), joinCode=new URL(location.href).searchParams.get("room")?.toUpperCase()||"";
const web=/^https?:$/.test(location.protocol);
let mode="menu",solo=null,seat=null,code="",secret="",snap=null,lastRender="",lastPhase="",active=false,nextPoll=0,errorTimer=0,record=false,runSaved=false,track=0,archiveShown=false;
function storage(key,value){try{if(arguments.length>1)localStorage.setItem(key,JSON.stringify(value));return JSON.parse(localStorage.getItem(key));}catch{return null;}}
const prefs={music:.27,sfx:.55,speed:1,...storage("deal-prefs")};
for(const id of ["music","sfx","speed"]){$(id).value=prefs[id];$(id).oninput=()=>{prefs[id]=Number($(id).value);storage("deal-prefs",prefs);if(id==="speed"&&mode==="solo"&&solo){solo.setSpeed(prefs.speed);adopt(solo.publicState("solo"));}};}
$("settings").onclick=()=>{audio();$("solo-speed").hidden=mode==="party";$("prefs").showModal();};
let ac;
function audio(){try{ac??=new AudioContext();if(ac.state==="suspended")void ac.resume();}catch{}}
function sound(notes,vol=prefs.sfx,type="triangle",beat=.105){
 if(!ac||!vol||ac.state!=="running")return;
 const bus=ac.createDynamicsCompressor();bus.connect(ac.destination);
 notes.forEach((n,i)=>{if(!n)return;const t=ac.currentTime+i*beat,osc=ac.createOscillator(),g=ac.createGain(),duration=beat*2.4;osc.type=type;osc.frequency.value=n;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol*.14),t+.027);g.gain.exponentialRampToValueAtTime(.0001,t+duration);osc.connect(g);g.connect(bus);osc.start(t);osc.stop(t+duration+.02);});
 setTimeout(()=>bus.disconnect(),(notes.length+5)*beat*1000);
}
const motifs={initial:[196,247,294,392,330,392],spinner:[261,0,261,0,293,0,329,392],opening:[140,208],banker:[123,146,0,185,0,123,146,0,247],offer:[196,294,392,587],decisions:[220,294,330],swap:[130,196,247],finale:[62,0,0,67,0,0,73],results:[147,196,247,294,392,494,588]};
function cue(s){
 if(mode==="party"&&seat==="player")return;
 if(s.phase==="opening"){
  const duration=E.CASE_REVEAL_MS/(s.speed||1);
  const elapsed=Math.max(0,duration-(s.deadline-gameNow()));
  const notes=s.reveal.cents<100000?[330,440,587]:s.reveal.cents>=20000000?[165,115,82]:motifs.opening;
  setTimeout(()=>{if(snap?.phase==="opening"&&snap.stageVersion===s.stageVersion&&snap.reveal.case===s.reveal.case)sound(notes);},Math.max(0,(matchMedia("(prefers-reduced-motion:reduce)").matches?0:1730/(s.speed||1))-elapsed));
  return;
 }
 if(motifs[s.phase])sound(motifs[s.phase],prefs.sfx,"triangle",s.phase==="banker"?.115:.095);
}
setInterval(()=>{if(!snap||snap.phase==="results"||mode==="menu"||document.hidden||(mode==="party"&&seat==="player"))return;
 const theme=["banker","offer","swap","finale"].includes(snap.phase)?[65,0,98,0,73,0,87,0]:[98,0,147,0,110,0,165,0];
 sound(theme,prefs.music*.53,"sine",.172);},1430);
function toast(message){clearTimeout(errorTimer);$("status").textContent=message;errorTimer=setTimeout(()=>$("status").textContent="",4000);}
function menu(){
 mode="menu";snap=null;lastRender="";lastPhase="";seat=null;solo=null;runSaved=false;
 VaultStage.set("menu");
 root.innerHTML='<div class="intro"><div class="intro-text"><h1>EXTREMELY<br>GENERIC<br><strong>MONEY CASE PARTY</strong></h1><div class="actions"><button class="gold" data-do="solo">Solo</button><button data-do="host">Host Party</button><button data-do="join">Join Party</button></div></div></div>';
 if(joinCode&&web&&!track++)form("join");
}
function form(kind){
 if(!web){toast("Open Host Local.cmd for the local Party preview.");return;}
 root.innerHTML=kind==="host"?'<section class="panel form"><h1>Host Party</h1><p><strong>Goal of the game:</strong> Finish with more money than anyone else.</p><form id="room-form"><label>Animation speed <select name="speed"><option value="0.5">0.5×</option><option selected value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label><label>Progression <select name="auto"><option selected value="true">Automatic</option><option value="false">Host advances</option></select></label><button class="gold">Create lobby</button></form><button class="small" data-do="menu">Back</button></section>':
 '<section class="panel form"><h1>Join Party</h1><p><strong>Goal of the game:</strong> Finish with more money than anyone else.</p><form id="room-form"><label>Room code <input name="code" value="'+clean(joinCode)+'" autocomplete="off" minlength="6" maxlength="6" required></label><label>Display name <input name="name" autocomplete="nickname" maxlength="24" required></label><button class="gold">Join lobby</button></form><button class="small" data-do="menu">Back</button></section>';
 $("room-form").onsubmit=async ev=>{ev.preventDefault();if(active)return;audio();active=true;const f=new FormData(ev.target);try{
 const r=kind==="host"?await api("create",{speed:+f.get("speed"),auto:f.get("auto")==="true"}):await api("join",{name:f.get("name"),code:String(f.get("code")).trim()});
 startParty(kind==="host"?"host":"player",r.code,r.token);
 }catch(e){toast(e.message);}finally{active=false;}};
}
function startParty(role,c,t){
 seat=role;code=c;secret=t;mode="party";snap=null;lastRender="";lastPhase="";archiveShown=false;
 try{sessionStorage.setItem("take-risk-seat",JSON.stringify({role,c,t}));}catch{}
 void poll();
}
let partyClock=null;const gameNow=()=>mode==="party"&&partyClock?partyClock.time+performance.now()-partyClock.mid:Date.now();
async function api(a,b={},auth=false){
 const sent=performance.now();
 const r=await fetch((document.querySelector('meta[name="party-api"]')?.content??"")+"/api/"+a,{method:"POST",headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer "+secret}:{})},body:JSON.stringify(b)});
 const j=await r.json();if(Number.isFinite(j.serverTime))partyClock={time:j.serverTime,mid:(sent+performance.now())/2};if(!r.ok){const e=new Error(j.error);e.status=r.status;throw e;}return j;
}
let polling=false;
async function poll(){
 if(polling||active||mode!=="party")return;polling=true;const k=secret;
 try{const s=await api("state",{code},true);if(mode==="party"&&k===secret&&!active&&(snap?.version===undefined||s.version>=snap.version)) adopt(s);}
 catch(e){if(k!==secret||mode!=="party")return;if(e.status===404||e.status===403){forget();menu();toast(e.message);}else if(!snap)toast("Reconnecting to the local host…");}
 finally{polling=false;nextPoll=Date.now()+600;}
}
function forget(){try{sessionStorage.removeItem("take-risk-seat");}catch{}}
function startSolo(){
 mode="solo";lastRender="";lastPhase="";runSaved=false;record=false;
 solo=E.create({solo:true,players:[{id:"solo",name:"You"}],options:{speed:prefs.speed}});adopt(solo.publicState("solo"));
}
function adopt(s){
 if(mode==="solo"&&s.phase==="results"&&!runSaved){runSaved=true;const best=storage("deal-best");record=best===null||s.scores[0].score>best;if(record)storage("deal-best",s.scores[0].score);}
 if(lastPhase!==s.phase){lastPhase=s.phase;cue(s);}
 snap=s;
 const key=JSON.stringify(s);if(key!==lastRender){lastRender=key;render(s);}
}
function roster(s){return '<ul class="players">'+s.players.map(p=>'<li><span class="dot '+(p.online?'online':'')+'"></span>'+clean(p.name)+(p.ready?' <small>READY</small>':'')+'</li>').join("")+'</ul>';}
function control(label,action,value,cls=""){return '<button type="button" class="'+cls+'" data-do="'+action+'"'+(value===undefined?"":' data-value="'+clean(value)+'"')+'>'+clean(label)+'</button>';}
function lineup(s){
 if(seat==="host"){
   root.innerHTML='<section class="panel lobby"><div class="invite"><div class="eyebrow">SCAN TO JOIN</div><div id="qr"></div><div class="code">'+code+'</div><button class="small" data-do="copy">Copy invite</button></div><div><h1>Lobby</h1>'+roster(s)+'<div class="actions"><button class="gold" data-do="start" '+(s.players.filter(p=>p.online).length<2?'disabled':'')+'>Open the vaults</button>'+control("Close lobby","close",undefined,"small")+'</div></div></section>';
   if(typeof qrcode==="function"){try{const q=qrcode(0,"M");q.addData(invite());q.make();$("qr").innerHTML=q.createSvgTag({cellSize:4,margin:16,scalable:true,title:"Join Extremely Generic Money Case Party"});}catch{}}
 }else root.innerHTML='<section class="panel center"><div class="eyebrow">LOBBY '+code+'</div><h1>You’re in.</h1><p>Waiting for the host.</p>'+roster(s)+control("Leave on this device","leave",undefined,"small")+'</section>';
}
function invite(){const u=new URL(location.href);u.search="";u.searchParams.set("room",code);return u.href;}
function cashBoard(values,out,latest){return '<ol class="cashboard">'+values.map(v=>'<li class="'+(out.has(v)?v===latest?"out latest":"out":"")+'">'+fmt(v)+'</li>').join("")+'</ol>';}
function caseGrid(s,enabled,availableOnly=false){
 const out=new Map(s.opened);
 return '<div class="case-grid">'+Array.from({length:26},(_,i)=>i+1).map(n=>{
 const gone=out.has(n),saved=n===s.protectedCase,lit=s.reveal?.case===n,enabledCase=enabled&&!gone&&!saved;if(availableOnly&&!enabledCase)return "";if(saved)return '<span class="case-slot" aria-hidden="true"></span>';
 return '<button type="button" class="case '+(lit?"lit ":"")+(gone?"gone ":"")+(saved?"saved":"")+'" '+(enabledCase?'data-do="case" data-value="'+n+'"':'disabled')+' aria-label="Vault '+n+(saved?", protected":"")+(gone?", opened":"")+'"><i></i><span>'+n+'</span></button>';
 }).join("")+'</div>';
}
function header(s){
 if(s.phase==="initial")return [s.mine?.initial?"Vault "+s.mine.initial+" selected":"Claim a vault",""];
 if(s.phase==="spinner")return ["The crew’s vault",s.announcement+"’s pick: vault "+s.protectedCase];
 if(s.phase==="pick")return [s.turnName&&mode==="party"?s.turnName+" is choosing a case":"Open a vault",s.left+(s.left===1?" vault":" vaults")+" left this round"];
 if(s.phase==="opening")return ["Vault "+s.reveal.case,""];
 if(s.phase==="banker")return ["The Bank",""];
 if(s.phase==="offer")return [fmt(s.offer),"The Bank's offer"];
 if(s.phase==="decisions")return ["Decisions",""];
 if(s.phase==="swap")return ["Keep or swap?", "Vault "+s.protectedCase+" or vault "+s.lastCase];
 if(s.phase==="finale")return ["The final reveal",""];
 return ["Final results",""];
}
function result(s){
 const allTied=s.scores.length>1&&s.scores.every(p=>p.score===s.scores[0].score), single=mode==="solo";
 const confetti=(!single||record)?'<div class="confetti" aria-hidden="true">'+Array.from({length:29},(_,i)=>'<i style="--x:'+(i*37%100)+'%;--wait:'+(i%7)*.09+'s;--turn:'+(i*97%720)+'deg;--tint:'+(i%3===0?'#ccbdee':i%3===1?'#f1bc65':'#fff6cb')+'"></i>').join("")+'</div>':"";
 const prizes='<div class="last-cases">'+[[s.protectedCase,s.original,"Original vault"],[s.lastCase,s.other,"Other vault"]].filter(([,v])=>v!==null).map(([n,v,label])=>'<article><span>'+label+' · '+n+'</span><strong>'+fmt(v)+'</strong></article>').join("")+'</div>';
 return '<section class="panel results"><div class="eyebrow">'+(single?(record?"NEW PERSONAL BEST":"FINAL SCORE"):"FINAL STANDINGS")+'</div><h1>'+clean(single?fmt(s.scores[0].score):(allTied?"Everyone tied!":s.scores.filter(x=>x.rank===1).map(x=>x.name).join(" & ")+" wins!"))+'</h1>'+confetti+prizes+
 (single?'<p>Personal best <b>'+fmt(storage("deal-best")??s.scores[0].score)+'</b></p>':'')+
 '<div class="score-list">'+s.scores.map(p=>'<article><span><em>#'+p.rank+'</em> '+clean(p.name)+'</span><b>'+fmt(p.score)+'</b><small>'+clean(p.dealRound?"Cashed out · Round "+p.dealRound:p.choice??"")+' · '+(p.difference>=0?"+":"−")+fmt(Math.abs(p.difference))+' vs. original</small></article>').join("")+'</div><div class="actions">'+(single?control("Play Again","solo",undefined,"gold")+'<a class="button" href="'+("https://thundermagnet.com/gameMenu.html")+'">Return to Arcade</a>'+control("Main menu","menu"):seat==="host"?control("Close lobby","close",undefined,"gold"):control("Back to menu","leave",undefined,"gold"))+'</div></section>';
}
const payoutLabel=round=>round===null||round===undefined?"Final case":"Round "+round;
function personalPayout(s){
 const score=s.mine?.score??s.scores[0]?.score;
 const round=s.mine?.payoutRound??s.scores[0]?.payoutRound;
 const label=s.mine?.banked?"Banked":"Your result";
 return '<section class="panel controller player-paid"><div class="eyebrow">'+label+'</div><h1>'+fmt(score??0)+'</h1>'+'<p>'+payoutLabel(round)+'</p>'+(s.phase==="results"?'<div class="actions">'+control("Back to menu","leave",undefined,"small")+'</div>':'')+'</section>';
}

function recapBoard(values,reserved){
 return '<ol class="recap-grid">'+Array.from({length:26},(_,i)=>{
  const n=i+1, value=values.get(n);
  return '<li data-recap-cell="'+n+'" '+(value!==undefined?'data-recap-open="true"':'')+'><span>'+clean(n)+(n===reserved?' <small>RESERVED</small>':'')+'</span><strong>'+(value===undefined?'—':fmt(value))+'</strong></li>';
 }).join("")+'</ol>';
}
function playArchive(s){
 if(root.querySelector("[data-case-recap]"))return;
 root.innerHTML='<section class="panel case-recap" data-case-recap><div class="eyebrow">REMAINING CASES</div><div class="recap-spot" aria-live="polite"></div>'+recapBoard(new Map(s.opened),s.protectedCase)+'</section>';
 const stage=root.querySelector(".recap-spot"), time=E.ARCHIVE_CASE_MS/(s.speed||1);
 let i=0;
 const next=()=>{
  if(!stage.isConnected)return;
  if(i>=s.archive.length){archiveShown=true;if(snap?.phase==="results")render(snap);return;}
  const [num,cents]=s.archive[i++];
  const cell=root.querySelector('[data-recap-cell="'+num+'"]');
  root.querySelector(".recap-active")?.classList.remove("recap-active");
  cell?.classList.add("recap-active");
  stage.innerHTML='<div class="recap-spot-card"><small>'+((num===s.protectedCase)?"RESERVED CASE":"CASE")+'</small><b>'+num+'</b><strong aria-hidden="true"> </strong></div>';
  setTimeout(()=>{
   if(!stage.isConnected)return;
   const value=stage.querySelector("strong");
   value.textContent=fmt(cents);value.removeAttribute("aria-hidden");value.classList.add("recap-value");
   if(cell){cell.dataset.recapOpen="true";cell.querySelector("strong").textContent=fmt(cents);}
  },time*.41);
  setTimeout(next,time);
 };
 next();
}
function hostResults(s){
 const tied=s.scores.length>1&&s.scores.every(p=>p.rank===1), leaders=s.scores.filter(p=>p.rank===1), shared=leaders.length>1;
 const recap=s.archive?'<details class="case-values"><summary>Case values</summary>'+recapBoard(new Map([...s.opened,...s.archive]),s.protectedCase)+'</details>':"";
 const headline=tied?"Everyone tied!":leaders.map(p=>p.name).join(" & ")+(shared?" win!":" wins!");
 const rows=s.scores.map((p,i)=>'<article data-award-row="'+i+'" hidden><span><em>#'+p.rank+'</em> '+clean(p.name)+'</span><b>'+fmt(p.score)+'</b><small>'+payoutLabel(p.payoutRound)+'</small></article>').join("");
 return '<section class="panel results host-results" data-host-results><div class="eyebrow">FINAL STANDINGS</div><div class="rank-stage" id="rank-stage" aria-live="polite"></div><div id="rank-final" hidden><h1>'+clean(headline)+'</h1><div class="score-list">'+rows+'</div>'+recap+'<div class="actions">'+control("Close lobby","close",undefined,"gold")+'</div></div></section>';
}
function presentStandings(s){
 const stage=$("rank-stage"), final=$("rank-final"), board=s.scores;
 const reduced=matchMedia("(prefers-reduced-motion:reduce)").matches;
 const duration=reduced?550:Math.max(650,Math.min(1450,11_000/Math.max(board.length,1)));
 const ties=new Map();
 for(const p of board)ties.set(p.rank,(ties.get(p.rank)??0)+1);
 let index=board.length-1;
 const advance=()=>{
  if(!stage?.isConnected)return;
  if(index<0){stage.hidden=true;final.hidden=false;return;}
  const player=board[index], rank=(ties.get(player.rank)>1?"TIED ":"")+"#"+player.rank;
  final.querySelector('[data-award-row="'+index+'"]').hidden=false;
  stage.innerHTML='<div class="rank-capsule '+(player.rank===1?'rank-first':'')+'"><div class="rank-number">'+rank+'</div><h2>'+clean(player.name)+'</h2><strong>'+fmt(player.score)+'</strong><small>'+payoutLabel(player.payoutRound)+'</small></div>';
  index--;
  setTimeout(advance,index<0?duration*1.25:duration);
 };
 advance();
}
function actions(s){
 const allowed=s.mine?.canDecide;
 return '<div class="actions decisions">'+(allowed?(s.phase==="offer"?control("Take It","deal","TAKE IT","gold")+control("Reject It","deal","REJECT IT"):control("KEEP","deal","KEEP","gold")+control("SWAP","deal","SWAP")):"")+
 (s.mine?.score!==null&&s.mine?.score!==undefined?'<span class="banked">Banked '+fmt(s.mine.score)+'</span>':"")+
 (s.manual&&seat==="host"?control("Continue","advance",undefined,"gold"):"")+'</div>';
}
function caseReveal(s){
 const tone=s.reveal.cents>=20000000?"critical":s.reveal.cents<100000?"relief":"";
 const id=s.reveal.case;
 return '<div class="opening-card '+tone+'" aria-label="Vault '+id+', '+fmt(s.reveal.cents)+'"><div class="reveal-light left"></div><div class="reveal-light right"></div><div class="reveal-halo"></div><div class="reveal-prop"><div class="hero-handle"></div><div class="hero-back"><div class="hero-prize"><small>VAULT '+id+'</small><b>'+fmt(s.reveal.cents)+'</b></div></div><div class="hero-front"><i></i><i></i><strong>'+id+'</strong></div></div></div>';
}
function render(s){
 VaultStage.set(s.phase==="archive"?"finale":s.phase,s,seat==="player");
 const oldFocus=document.activeElement, focusValue=oldFocus?.dataset?.value, focusAction=oldFocus?.dataset?.do;
 if(s.phase==="lobby"){lineup(s);return;}
 root.className="";root.style.setProperty("--pace",String(1/(s.speed||1)));
 if(seat==="player"&&(s.mine?.banked||s.phase==="results")){root.innerHTML=personalPayout(s);return;}
 if(seat==="host"&&s.archive&&(s.phase==="archive"||!archiveShown)){playArchive(s);return;}
 if(s.phase==="results"){
  if(mode==="party"&&seat==="host"){
   if(!root.querySelector("[data-host-results]")){root.innerHTML=hostResults(s);presentStandings(s);}
  }else root.innerHTML=result(s);
  return;
 }
 const [title,subtitle]=header(s),handset=seat==="player";
 const choosing=handset&&s.mine?.canPick;
 const displayTitle=choosing?(s.phase==="initial"?"Choose your case":"Choose a case"):title;
 const opening=s.phase==="opening"&&!handset?caseReveal(s):"";
 if(opening){
  const duration=E.CASE_REVEAL_MS/(s.speed||1);
  const elapsed=Math.max(0,Math.min(duration,duration-(s.deadline-gameNow())));
  root.style.setProperty("--vault-offset",(-elapsed/1000)+"s");
 }
 const wheel=s.phase==="spinner"&&!handset?'<div class="spinner" aria-label="Selected '+clean(s.announcement)+'"><div class="spinner-track">'+[...s.players.slice(0,8).map(x=>x.name),s.announcement].map(n=>'<b>'+clean(n)+'</b>').join("")+'</div></div>':"";
 const top='<div class="stage-label">'+(s.phase==="initial"||s.phase==="spinner"?"":"<span>Round "+s.round+"</span>")+'<time id="countdown" aria-label="Seconds remaining"></time></div>';
 const play='<div class="announcer phase-'+s.phase+'"><h1>'+clean(displayTitle)+'</h1>'+(subtitle?'<p>'+clean(subtitle)+'</p>':"")+wheel+actions(s)+'</div>';
 if(handset){
  const board=choosing?caseGrid(s,true,true):"";
  root.innerHTML='<section class="panel controller'+(choosing?' selecting-case':'')+'">'+top+play+board+'</section>';
 }else{
  const out=new Set(s.opened.map(x=>x[1]));
  root.innerHTML='<section class="show" data-phase="'+s.phase+'">'+top+opening+'<div class="layout">'+cashBoard(E.VALUES.slice(0,13),out,s.reveal?.cents)+'<div class="stage">'+play+'<div class="stage-floor">'+(s.protectedCase?'<div class="pedestal"><b>'+s.protectedCase+'</b><span>RESERVED</span></div>':"")+caseGrid(s,!!s.mine?.canPick)+'</div></div>'+cashBoard(E.VALUES.slice(13),out,s.reveal?.cents)+'</div></section>';
 }

 if(focusAction){const similar=[...root.querySelectorAll("[data-do]")].find(b=>b.dataset.do===focusAction&&b.dataset.value===focusValue);if(similar)similar.focus({preventScroll:true});}
 if(s.phase==="offer"&&handset&&typeof s.offer==="number"&&!matchMedia("(prefers-reduced-motion:reduce)").matches){
  const h=root.querySelector(".phase-offer h1"), start=performance.now(), ms=430/s.speed, step=s.offer%100?1:100;
  function count(t){if(!h?.isConnected)return;const f=Math.min(1,(t-start)/ms);h.textContent=fmt(Math.round((s.offer/step)*(1-(1-f)**3))*step);if(f<1)requestAnimationFrame(count);}
  requestAnimationFrame(count);
 }
 countdown();
}
function countdown(){const t=$("countdown");if(!t||!snap)return;const live=snap.deadline!==null&&["pick","initial","offer","swap"].includes(snap.phase);t.textContent=live?Math.max(0,Math.min(30,Math.ceil((snap.deadline-gameNow())/1000)))+"s":"";}
document.addEventListener("click",async ev=>{
 const b=ev.target.closest("[data-do]");if(!b||b.disabled||active)return;audio();const doIt=b.dataset.do,value=b.dataset.value;
 if(doIt==="solo"){startSolo();return;}
 if(doIt==="menu"||doIt==="leave"){forget();menu();return;}
 if(doIt==="host"||doIt==="join"){form(doIt);return;}
 if(doIt==="copy"){try{await navigator.clipboard.writeText(invite());toast("Invite copied");}catch{toast(invite());}return;}

 const action=doIt==="case"?(snap.phase==="initial"?"choose":"open"):"decide", payload={move:action,value:doIt==="case"?Number(value):value,stage:snap?.stageVersion};
 if(mode==="solo"){if(solo.act("solo",action,payload.value,payload.stage))adopt(solo.publicState("solo"));return;}
 if(mode!=="party")return;
 active=true;b.disabled=true;
 try{const r=await api(doIt==="start"||doIt==="advance"||doIt==="close"?doIt:"move",{code,...payload},true);if(r.closed){forget();menu();}else adopt(r);}
 catch(e){toast(e.message);b.disabled=false;}finally{active=false;nextPoll=0;}
});
setInterval(()=>{if(mode==="solo"&&solo?.update())adopt(solo.publicState("solo"));if(mode==="party"&&Date.now()>=nextPoll)void poll();countdown();},120);
let saved=null;try{saved=JSON.parse(sessionStorage.getItem("take-risk-seat"));}catch{}
if(web&&saved&&(!joinCode||joinCode===saved.c))startParty(saved.role,saved.c,saved.t);else menu();