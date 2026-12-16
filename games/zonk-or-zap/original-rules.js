const pipBuffer=new Uint8Array(1);
function randomInt(min,max){
 const span=max-min,limit=256-(256%span);
 do{globalThis.crypto.getRandomValues(pipBuffer)}while(pipBuffer[0]>=limit);
 return min+pipBuffer[0]%span;
}
export const WIN=10000, MAX=32, EXTRA_THRESHOLD=5000;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
export function score(dice) {
 const counts=[0,0,0,0,0,0,0]; for(const d of dice) counts[d]++;
 const key=[...dice].sort().join('');
 if(key==='123456')return 1500;
 if(key==='12345')return 500;
 if(key==='23456')return 750;
 let total=0;
 for(let d=1;d<=6;d++){
  const c=counts[d]; if(!c)continue;
  if(c>=3)total+=(d===1?1000:d*100)*2**(c-3);
  else if(d===1||d===5)total+=c*(d===1?100:50);
  else return 0;
 }
 return total;
}
export function best(dice){
 let high=0,indices=[];
 for(let mask=1;mask<1<<dice.length;mask++){
  const ids=dice.map((_,i)=>i).filter(i=>mask&(1<<i)); const n=score(ids.map(i=>dice[i]));
  if(n>high){high=n;indices=ids}
 }
 return indices;
}
export function fresh(now){return {phase:'lobby',round:0,players:[],chips:[],extraAwarded:false,events:[],seq:0,rev:0,deadline:0,winner:null,expiresAt:new Date(now+7200000)}}
const windowMs={roll:60000,zap:20000,forced:40000,result:4500};
const phase=(s,name,now)=>{s.phase=name;s.deadline=now+(windowMs[name]||0)};
function event(s,e){s.events.push({...e,id:++s.seq});if(s.events.length>24)s.events.shift()}
function leader(s){
 return s.players.filter(p=>p.total+p.pending>=WIN).sort((a,b)=>(b.total+b.pending)-(a.total+a.pending)||a.id.localeCompare(b.id))[0];
}
function round(s,now){
 s.round++;s.chips.forEach(c=>c.used=false);
 for(const p of s.players)Object.assign(p,{pending:0,remaining:6,dice:[],kept:[],status:'ready',intent:null,forced:0,decisionAt:0});
 phase(s,'roll',now);
}
function eligible(s,p){
 const top=leader(s);
 return s.players.filter(t=>t.id!==p.id&&t.status==='stopped'&&(!top||t.id===top.id));
}
const spare=(s,p)=>s.chips.filter(c=>c.owner===p.id&&!c.used);
function roll(s,p,die){
 p.dice=Array.from({length:p.remaining},die);p.status='select';
 event(s,{kind:'roll',player:p.id,dice:p.dice});
 if(!best(p.dice).length){p.pending=0;p.status='zonked';p.forced=0;event(s,{kind:'zonk',player:p.id});}
}
function keep(s,p,ids){
 if(!Array.isArray(ids)||ids.length>6||new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||i<0||i>=p.dice.length))fail(400,'Select dice from this roll.');
 const faces=ids.map(i=>p.dice[i]);const value=score(faces);
 if(!value)fail(400,'Keep a scoring combination.');
 if(p.kept.length+faces.length===6)p.kept=[];else p.kept.push(...faces);
 p.pending+=value;p.remaining-=ids.length;if(!p.remaining)p.remaining=6;
 event(s,{kind:'keep',player:p.id,indices:ids,dice:faces,hot:p.kept.length===0});
 p.dice=[];p.status='ready';
}
function bank(s,now){
 const scored=s.players.filter(p=>p.pending>0).map(p=>p.id);
 const ranked=s.players.map(p=>{p.total+=p.pending;return p}).sort((a,b)=>b.total-a.total);
 if(scored.length)event(s,{kind:'bank',players:scored});
 if(!s.extraAwarded&&ranked[0].total>EXTRA_THRESHOLD){
  const last=s.players.reduce((low,p)=>p.total<low.total?p:low);
  s.extraAwarded=true;s.chips.push({id:'center-extra',owner:last.id,used:false});
  event(s,{kind:'extra',to:last.id,chip:'center-extra'});
 }
 if(ranked[0].total>=WIN && ranked[0].total>ranked[1].total){s.winner=ranked[0].id;phase(s,'finished',now)}
 else phase(s,'result',now);
}
function active(p){return p.status==='ready'||p.status==='select'}
function settle(s,now,die){
 for(let n=0;n<80;n++){
  if(s.phase==='roll'||s.phase==='forced'){
   if(s.players.some(active))return;
   const rerolls=s.players.filter(p=>p.status==='stopped'&&p.forced>0);
   if(rerolls.length){phase(s,'forced',now);for(const p of rerolls){p.forced--;p.decisionAt=0;roll(s,p,die)}continue}
   const top=leader(s);
   const waiting=s.players.filter(p=>p.status==='stopped'&&top&&p.id!==top.id&&p.total+p.pending<=top.total+top.pending);
   // When someone could win, opponents still holding a live hand must chase the lead.
   if(waiting.length){phase(s,'forced',now);for(const p of waiting)roll(s,p,die);continue}
   for(const p of s.players)p.intent=null;
   if(!s.players.some(p=>spare(s,p).length&&eligible(s,p).length)){bank(s,now);return}
   phase(s,'zap',now);return;
  }
  if(s.phase==='zap'){
   const voters=s.players.filter(p=>spare(s,p).length&&eligible(s,p).length);
   if(voters.some(p=>p.intent===null))return;
   let any=false;
   const cpuTargets=new Set();
   for(const p of voters){
    const target=eligible(s,p).find(t=>t.id===p.intent);if(!target)continue;
    if(p.cpu){if(cpuTargets.has(target.id))continue;cpuTargets.add(target.id);}
    const chip=spare(s,p)[0];chip.owner=target.id;chip.used=true;target.forced++;
    event(s,{kind:'zap',from:p.id,to:target.id,chip:chip.id});any=true;
   }
   if(!any){bank(s,now);return}
   phase(s,'forced',now);
   for(const p of s.players)if(p.forced&&p.status==='stopped'){p.forced--;p.decisionAt=0;roll(s,p,die)}
   continue;
  }
  return;
 }
}
function mayStop(s,p){
 const l=leader(s);
 return p.pending>0&&p.forced===0&&(!l||l.id===p.id||p.total+p.pending>l.total+l.pending);
}
function timeout(s,now,die){
 if(now<s.deadline)return;
 if(s.phase==='result'){round(s,now);return}
 if(s.phase==='zap'){
  for(const p of s.players)if(p.intent===null)p.intent=leader(s)?eligible(s,p)[0]?.id||'pass':'pass';
  settle(s,now,die);return;
 }
 if(s.phase!=='roll'&&s.phase!=='forced')return;
 for(const p of s.players){
  if(!active(p))continue;
  if(!p.pending&&p.status==='ready'&&s.phase==='roll'){p.status='zonked';event(s,{kind:'zonk',player:p.id});continue}
  let i=0;
  for(;active(p)&&i<96;i++){
   if(p.status==='select') keep(s,p,best(p.dice));
   else if(mayStop(s,p)){p.status='stopped';p.decisionAt=p.total+p.pending+1;event(s,{kind:'stop',player:p.id,pending:p.pending});}
   else {if(p.forced)p.forced--;roll(s,p,die)}
  }
  if(active(p)){p.pending=0;p.forced=0;p.status='zonked';event(s,{kind:'zonk',player:p.id})}
 }
 settle(s,now,die);
}
export function advance(s,now=Date.now(),die=()=>randomInt(1,7)){
 if(!s.deadline||s.deadline>now||s.phase==='finished'||s.phase==='lobby')return false;
 timeout(s,now,die);s.rev++;return true;
}
export function join(s,id,name){
 if(s.phase!=='lobby')fail(409,'This game has already started.');
 if(s.players.length>=MAX)fail(409,'This room is full (32 players).');
 if(s.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))fail(409,'That name is already taken.');
 s.players.push({id,name,total:0,pending:0,status:'lobby',dice:[],kept:[],remaining:6,forced:0,intent:null,decisionAt:0});
 s.chips.push({id,owner:id,used:false});s.rev++;
}
export function play(s,id,action,now=Date.now(),die=()=>randomInt(1,7)){
 if(action.type==='start'){
  if(id!=='host'||s.phase!=='lobby'||s.players.length<2)fail(409,'Start with at least two players.');
  round(s,now);s.rev++;return;
 }
 const p=s.players.find(p=>p.id===id);if(!p)fail(403,'Join to play.');
 if(s.phase==='zap'&&action.type==='zap'){
  const targets=eligible(s,p);
  if(p.intent!==null||!spare(s,p).length||!targets.length)fail(409,'No Zap decision is open.');
  if(action.target==='pass'?!!leader(s):!targets.some(x=>x.id===action.target))fail(400,'Choose an eligible target.');
  p.intent=action.target;
 }else if((s.phase==='roll'||s.phase==='forced')&&active(p)){
  if(action.type==='roll'&&p.status==='ready'){if(p.forced)p.forced--;roll(s,p,die)}
  else if(action.type==='keep'&&p.status==='select')keep(s,p,action.indices);
  else if(action.type==='stop'&&p.status==='ready'&&mayStop(s,p)){p.status='stopped';p.decisionAt=p.total+p.pending+1;event(s,{kind:'stop',player:p.id,pending:p.pending})}
  else fail(409,'That action is not available.');
 }else fail(409,'Wait for the next phase.');
 settle(s,now,die);s.rev++;
}
export function view(s,id){
 const me=s.players.find(p=>p.id===id);
 return {phase:s.phase,round:s.round,deadline:s.deadline,winner:s.winner,rev:s.rev,extraAvailable:!s.extraAwarded,events:id==='host'?s.events:s.events.filter(e=>e.to===id||e.from===id||e.player===id||e.players?.includes(id)),
  players:s.players.map(p=>({id:p.id,name:p.name,total:p.total,pending:p.pending,status:p.status,chips:s.chips.filter(c=>c.owner===p.id).length,readyChips:spare(s,p).length,decided:p.intent!==null})),
  me:me?{id:me.id,dice:me.dice,kept:me.kept,remaining:me.remaining,status:me.status,mayStop:mayStop(s,me),mustZap:!!leader(s),targets:s.phase==='zap'&&me.intent===null&&spare(s,me).length?eligible(s,me).map(p=>p.id):[],best:me.status==='select'?best(me.dice):[]}:null};
}
