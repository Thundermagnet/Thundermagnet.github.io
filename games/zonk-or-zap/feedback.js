export const seatColor=i=>'hsl('+((Math.max(i,0)*137.5+18)%360)+' 76% 64%)';
export const soloTones={you:'#efb45e',cpu1:'#54cfd4',cpu2:'#bd88ec'};
export function pile(count,ready=count){
 return '<span class="zap-pile" role="img" aria-label="'+count+' Zap tokens, '+ready+' available">'+Array.from({length:count},(_,i)=>'<img src="./ZapTokenFront.png" alt="" '+(i>=ready?'class="spent"':'')+'>').join('')+'</span>';
}
let audio;
function unlock(){try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch{}}
window.addEventListener('pointerdown',unlock,{passive:true});
window.addEventListener('keydown',unlock);
const sounds={
 roll:[[120,.05,0,'triangle'],[250,.036,.05,'triangle'],[180,.04,.12,'triangle'],[105,.09,.19,'triangle']],
 zonk:[[265,.3,0,'sawtooth',51],[90,.26,.02,'triangle',49]],
 zap:[[750,.15,0,'sawtooth',85],[490,.19,.075,'square',130],[880,.18,.20,'triangle',141]],
 bank:[[392,.20,0,'sine'],[494,.20,.068,'sine'],[660,.32,.138,'triangle']],
 extra:[[440,.20,0,'sine'],[554,.22,.10,'sine'],[880,.30,.20,'triangle']]
};
export function sound(kind){
 if(audio?.state!=='running')return;
 for(const [hz,d,offset,type,end] of sounds[kind]??[]){
  const o=audio.createOscillator(),g=audio.createGain(),start=audio.currentTime+offset;
  o.type=type;o.frequency.setValueAtTime(hz,start);if(end)o.frequency.exponentialRampToValueAtTime(end,start+d);
  g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(kind==='zap'?.047:.065,start+.009);g.gain.exponentialRampToValueAtTime(.0001,start+d);
  o.connect(g);g.connect(audio.destination);o.start(start);o.stop(start+d+.01);
 }
}
