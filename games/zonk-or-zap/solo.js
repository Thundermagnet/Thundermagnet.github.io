import {fresh,join,play,advance,view} from './original-rules.js';

export function makeSolo(opponents=2, now=Date.now(), die){
 const match=fresh(now);
 join(match,'you','You');
 for(let i=1;i<=opponents;i++){join(match,'cpu'+i,'CPU '+i);match.players.at(-1).cpu=true;}
 play(match,'host',{type:'start'},now,die);
 const pace=new Map();
 function chooseCpu(id){
  const snapshot=view(match,id),me=snapshot.me;
  if(['roll','forced'].includes(snapshot.phase)){
   if(me.status==='select')return {type:'keep',indices:me.best};
   if(me.status!=='ready')return null;
   const self=snapshot.players.find(p=>p.id===id);
   const high=Math.max(...snapshot.players.filter(p=>p.id!==id).map(p=>p.total+p.pending));
   const floor=450+(Number(id.slice(3))%3)*125;
   const riskStop=me.remaining<=2&&self.pending>=200;
   return me.mayStop&&(self.pending>=floor||riskStop||self.total+self.pending>=10000||self.pending>=400&&self.total+self.pending>high)
    ?{type:'stop'}:{type:'roll'};
  }
  if(snapshot.phase==='zap'&&me.targets.length){
   const ranked=snapshot.players.filter(p=>me.targets.includes(p.id)).sort((a,b)=>b.total+b.pending-a.total-a.pending);
   const t=ranked[0];
   return {type:'zap',target:me.mustZap||t.pending>=500?t.id:'pass'};
  }
  return null;
 }
 return {
  snapshot(){return {...view(match,'you'),events:match.events.slice(),deadline:0}},
  action(command,time=Date.now()){const seq=match.seq;play(match,'you',command,time,die);for(const e of match.events)if(e.id>seq&&e.kind==='roll'&&e.player!=='you')pace.set(e.player,time+1875)},
  step(time=Date.now()){
   if(match.phase==='result'){
    if(time>=match.deadline){advance(match,time,die);return true}
    return false;
   }
   let changed=false;
   for(const [i,p] of match.players.filter(p=>p.id!=='you').entries()){
    if(time<(pace.get(p.id)??(now+330+i*220)))continue;
    const a=chooseCpu(p.id);
    if(a){
     const seq=match.seq;
     play(match,p.id,a,time,die);changed=true;
     pace.set(p.id,time+(a.type==='roll'?1875:425)+i*170);
     for(const e of match.events)if(e.id>seq&&e.kind==='roll'&&e.player!=='you')pace.set(e.player,time+1875);
    }
   }
   return changed;
  }
 };
}
