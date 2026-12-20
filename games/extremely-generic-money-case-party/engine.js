"use strict";
globalThis.DealEngine = (() => {
const VALUES=[1,100,500,1000,2500,5000,7500,10000,20000,30000,40000,50000,75000,100000,500000,1000000,2500000,5000000,7500000,10000000,20000000,30000000,40000000,50000000,75000000,100000000];
const COUNTS=[6,5,4,3,2,1,1,1,1], RATES=[15,30,45,60,75,85,90,90,90], CASE_REVEAL_MS=3600, ARCHIVE_CASE_MS=740;
const money=c=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:c%100?2:0,maximumFractionDigits:2}).format(c/100);
function shuffle(a,rand){a=[...a]; for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const nextOffer=(remaining,round)=>{
 const sum=remaining.reduce((a,b)=>a+b,0), n=remaining.length, unit=sum<100*n?1:100;
 return Math.round((sum*RATES[round-1])/(100*n*unit))*unit;
};
function create({players,solo=false,rand=Math.random,clock=Date.now,options={}}){
 const cfg={speed:1,auto:true,...options};
 const decisionTime=solo?null:30_000;
 const p=new Map(players.map(({id,name})=>[id,{id,name,online:true,initial:null,decision:null,score:null,dealRound:null,final:null}]));
 const cases=[null,...shuffle(VALUES,rand)], opened=new Map(), roster=[...p.values()];
 let phase="initial",round=1,protectedCase=null,lastCase=null,left=COUNTS[0],turn=null,lastTurn=null,queue=[],offer=null,deadline=null,reveal=null,announcement=null,pending=null,cashoutArchive=null,version=0,stageVersion=0;
 const bump=()=>{version++;};
 function stage(name,ms=null){phase=name;stageVersion++;deadline=ms===null?null:clock()+ms;bump();}
 const brief=ms=>Math.round(ms/cfg.speed);
 function available(){return cases.flatMap((c,i)=>i&&i!==protectedCase&&!opened.has(i)?[i]:[]);}
 function waiting(){return roster.filter(x=>x.score===null);}
 function animate(kind,ms,go){pending=go;stage(kind,brief(ms));}
 function nextTurn(){
   if(!solo){
     queue=queue.filter(id=>p.get(id).online&&p.get(id).score===null);
     const online=waiting().filter(x=>x.online).map(x=>x.id);
     if(!queue.length){queue=shuffle(online,rand);if(queue.length>1&&queue[0]===lastTurn)queue.push(queue.shift());}
     turn=queue.shift()??null;if(turn)lastTurn=turn;
     announcement=turn?p.get(turn).name:null;
   }else turn=roster[0].id;
   stage("pick",decisionTime);
 }
 function lockCase(){
   const chosen=roster[Math.floor(rand()*roster.length)];
   protectedCase=chosen.initial??Math.floor(rand()*26)+1;
   announcement=solo?null:chosen.name;
   if(solo)nextTurn();else animate("spinner",2400,nextTurn);
 }
 function beginChoice(isFinal){
   for(const x of waiting()) x.decision=null;
   stage(isFinal?"swap":"offer",decisionTime);
 }
 function finalize(){
   for(const x of waiting())x.score=cases[x.final==="SWAP"?lastCase:protectedCase];
   reveal=null; stage("results");
 }
 function beginCashoutArchive(){
   cashoutArchive=cases.flatMap((c,i)=>i&&!opened.has(i)?[[i,c]]:[]);
   animate("archive",cashoutArchive.length*ARCHIVE_CASE_MS+800,finalize);
 }
 function resolveChoices(){
   const final=phase==="swap";
   for(const x of waiting()){
     const d=x.decision??(final?"KEEP":"REJECT IT");
     if(final)x.final=d;
     else if(d==="TAKE IT"){x.score=offer;x.dealRound=round;}
   }
   reveal=null;
   if(!solo&&!final&&!waiting().length){beginCashoutArchive();return;}
   const go=()=>{
      reveal=null;
      if(final||!waiting().length){animate("finale",2000,finalize);return;}
      ++round;
      if(round===10){lastCase=available()[0];beginChoice(true);return;}
      left=COUNTS[round-1];offer=null;nextTurn();
   };
   if(solo)go();else animate("decisions",1900,go);
 }
 function openCase(i){
   opened.set(i,cases[i]); --left; reveal={case:i,cents:cases[i]};
   animate("opening",CASE_REVEAL_MS,()=>{
      reveal=null;
      if(left)nextTurn();
      else{
         offer=nextOffer([cases[protectedCase],...available().map(i=>cases[i])],round);
         animate("banker",1250,()=>beginChoice(false));
      }
   });
 }
 function update(force=false){
   if(deadline===null||(!force&&clock()<deadline))return false;
   if(pending){
      if(phase==="archive"?force:!force&&!cfg.auto)return false;
      const fn=pending;pending=null;fn();return true;
   }
   if(force)return false;
   if(phase==="initial"){lockCase();return true;}
   if(phase==="pick"){const a=available();openCase(a[Math.floor(rand()*a.length)]);return true;}
   if(phase==="offer"||phase==="swap"){resolveChoices();return true;}
   return false;
 }
 function act(id,type,value,expected){
   update();const x=p.get(id);if(expected!==stageVersion||!x||x.score!==null)return false;
   if(type==="choose"&&phase==="initial"&&x.initial===null&&Number.isInteger(value)&&value>=1&&value<=26){
     x.initial=value;bump();if(roster.every(y=>y.initial!==null))lockCase();return true;
   }
   if(type==="open"&&phase==="pick"&&turn===id&&available().includes(value)){openCase(value);return true;}
   if(type==="decide"&&x.score===null&&x.decision===null&&
     ((phase==="offer"&&["TAKE IT","REJECT IT"].includes(value))||(phase==="swap"&&["KEEP","SWAP"].includes(value)))){
     x.decision=value;bump();if(waiting().every(y=>y.decision!==null))resolveChoices();return true;
   }
   return false;
 }
 function publicState(id){
   const x=p.get(id);
   const final=phase==="results";
   const scores=roster.map(({name,score,dealRound,final:choice})=>({name,score:final?score:null,dealRound:final?dealRound:null,choice:final?choice:null,...(final?{payoutRound:dealRound,difference:score-cases[protectedCase]}:{})}));
   const ownScore=x?scores[roster.indexOf(x)]:null;
   const taking=!!x&&x.score===null&&phase==="offer"&&x.decision==="TAKE IT";
   const banked=!!x&&(x.dealRound!==null||taking);
   if(final){scores.sort((a,b)=>b.score-a.score); scores.forEach((s,i)=>s.rank=i&&s.score===scores[i-1].score?scores[i-1].rank:i+1);}
   return {phase,round,left,turnName:phase==="pick"?p.get(turn)?.name??null:null,announcement,
     offer:["banker","offer","decisions"].includes(phase)?offer:null,protectedCase,lastCase,version,stageVersion,deadline,
     manual:!!pending&&!cfg.auto&&phase!=="archive",speed:cfg.speed,reveal,opened:[...opened],scores:final&&x&&!solo?[ownScore]:scores,
     ...(cashoutArchive&&!x?{archive:cashoutArchive}:{}),
     players:roster.map(y=>({name:y.name,online:y.online,ready:phase==="initial"?y.initial!==null:undefined})),
     mine:x?{canPick:x.score===null&&(phase==="initial"?x.initial===null:phase==="pick"&&turn===id),canDecide:x.score===null&&x.decision===null&&(phase==="offer"||phase==="swap"),score:taking?offer:x.score,banked,payoutRound:taking?round:x.dealRound,initial:x.initial,decision:x.decision}:null,
     ...(final?{original:cases[protectedCase],other:lastCase===null?null:cases[lastCase]}:{})};
 }
 function online(id,value){const x=p.get(id);if(x&&x.online!==value){x.online=value;bump();}}

 stage("initial",decisionTime);
 function setSpeed(speed){if(!solo||!Number.isFinite(speed)||speed<.5||speed>2)return;if(pending&&deadline!==null){const t=clock();deadline=t+Math.max(0,deadline-t)*cfg.speed/speed;}cfg.speed=speed;bump();} return {publicState,act,update,online,setSpeed};
}
return {VALUES,COUNTS,RATES,CASE_REVEAL_MS,ARCHIVE_CASE_MS,money,create,nextOffer};
})();