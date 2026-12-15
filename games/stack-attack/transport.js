export const apiRoot='https://us-central1-thundermagnet-backend.cloudfunctions.net/stackAttackRooms/stack-attack/api/rooms';
const delay=(fn,ms)=>setTimeout(fn,ms);
export class OnlineFeed extends EventTarget{
 constructor({code,token,role},seed){
  super();this.code=code;this.token=token;this.stage=role==='host';
  this.current=seed;this.version=undefined;this.frame=null;this.timer=null;this.pending=null;this.failures=0;
  this.onVisible=()=>{if(document.hidden||this.closed)return;clearTimeout(this.timer);if(!this.pending)this.poll();};
  document.addEventListener('visibilitychange',this.onVisible);
  this.timer=delay(()=>this.poll(),25);
 }
 close(){this.closed=true;document.removeEventListener('visibilitychange',this.onVisible);clearTimeout(this.timer);clearTimeout(this.frame);this.pending?.abort();}
 emit(state){this.onmessage?.({data:JSON.stringify(state)});}
 accept(data){
  const next=data?.state;
  if(!next||this.closed||next.revision<this.version)return;
  if(next.revision===this.version)return;
  this.version=next.revision;
  clearTimeout(this.frame);
  const prev=this.current;
  this.current=next;
  const a=data.animation;
  const timeOffset=next.clockOffset??(Number(next.serverNow)-Date.now());
  if(!a||a.turnId!==next.turnId||Date.now()+timeOffset>=a.started+a.duration){this.emit(next);return;}
  const paint=()=>{
   if(this.closed||this.current!==next)return;
   const ms=Math.max(0,Date.now()+timeOffset-a.started);
   if(ms>=a.duration){this.emit(next);return;}
   const records=a.frames[Math.min(a.frames.length-1,Math.floor(ms/a.step))];
   const objects=this.stage?records.map(([id,key,x,y,z,qx,qy,qz,qw,out])=>({id,key,p:[x,y,z],q:[qx,qy,qz,qw],out:!!out})):[];
   this.emit({...next,players:prev?.turnId===next.turnId?prev.players:next.players,phase:'dropping',pick:a.pick,objects,last:null});
   this.frame=delay(paint,this.stage?Math.max(25,a.step-ms%a.step):Math.max(100,a.duration-ms));
  };
  paint();
 }
 async poll(){
  if(this.closed||this.pending)return;
  const ctl=new AbortController();this.pending=ctl;
  const stop=delay(()=>ctl.abort(),6000);
  try{
   const started=Date.now();
   const r=await fetch(apiRoot+'/'+this.code+(this.version===undefined?'':'?rev='+this.version),{headers:{Authorization:'Bearer '+this.token},cache:'no-store',signal:ctl.signal});
   if(r.status===404||r.status===403){this.dispatchEvent(new Event('closed'));this.close();return;}
   if(!r.ok)throw Error('Could not reconnect');
   this.failures=0;
   const data=await r.json();
   if(Number.isFinite(data.state?.serverNow))data.state.clockOffset=data.state.serverNow-(started+Date.now())/2;
   this.accept(data);
  }catch{
   if(!this.closed&&++this.failures===2)this.onerror?.();
  }finally{
   clearTimeout(stop);this.pending=null;
   if(!this.closed){
    const p=this.current?.phase;
    const base=p==='finished'?6000:p==='lobby'?1500:p==='aim'&&this.stage?440:760;
    const backoff=Math.min(8000,base*Math.max(1,this.failures));
    this.timer=delay(()=>this.poll(),document.hidden&&!this.stage?Math.max(backoff,4000):backoff);
   }
  }
 }
}
