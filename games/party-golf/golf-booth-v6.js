/* The host and scoring server agree on the recap order, captions and timing. */
(function(root,build){const api=build();if(typeof module==='object')module.exports=api;else root.GolfBooth=api;})(globalThis,()=>{
'use strict';
const GOOD=[
 "<username> is making this look considerably easier than it is.",
 "Someone ought to tell <username> this is supposed to be difficult.",
 "<username> appears to have a private arrangement with the laws of physics.",
 "That was rather rude of <username> to the rest of the competition.",
 "<username> has apparently decided that putting is optional.",
 "I'm not entirely convinced <username> meant to do that, but we'll give it to them.",
 "<username> could land a golf ball on a postage stamp.",
 "The hole was merely a formality for <username>.",
 "<username> has absolutely no regard for the confidence of the other players.",
 "I suspect <username> will be talking about that one for some time.",
 "<username> appears to be playing an entirely different caliber of golf.",
 "Someone should check whether <username> has read the course designer's notes.",
 "That was almost offensively good from <username>.",
 "<username> has made a rather compelling argument for early retirement among the competition.",
 "There wasn't much room for error, and <username> didn't seem particularly interested in making one.",
 "<username> has turned a difficult hole into a brief administrative task.",
 "I'm running out of complimentary adjectives for <username>.",
 "<username> has no business making that shot look so ordinary.",
 "The rest of the field would appreciate it if <username> stopped doing that.",
 "<username> appears to have brought a calculator to a golf tournament.",
 "That's the sort of shot <username> could describe at dinner and nobody would believe.",
 "<username> has taken all the suspense out of that one.",
 "We were preparing for a disaster, but <username> has rather spoiled our fun.",
 "<username> has given the competition something unpleasant to think about.",
 "If <username> gets any better, we may have to find something else to commentate on."
];
const BAD=[
 "<username> is watching a movie only <username> can see.",
 "We're not entirely sure what <username> was attempting, but neither is <username>.",
 "<username> seems to be playing a course that doesn't exist.",
 "That would have been a magnificent shot from <username> had the hole been somewhere else.",
 "<username> has confused the element of surprise with the element of skill.",
 "I don't think the course architect anticipated someone like <username>.",
 "<username> is exploring parts of the course previously unknown to mankind.",
 "There's a fine line between bravery and stupidity, and <username> has just hit a ball over it.",
 "<username> appears to have a fundamental disagreement with the location of the hole.",
 "I've seen <username> make better decisions, although I can't immediately recall when.",
 "<username> has managed to turn a straightforward situation into a rather interesting documentary.",
 "One wonders what <username> saw that the rest of us didn't.",
 "<username> is playing some lovely golf, geographically speaking.",
 "That was a very confident demonstration of something <username> clearly doesn't understand.",
 "<username> has all the ingredients of a good golfer, just not necessarily in the correct proportions.",
 "I think <username> may have misunderstood the purpose of the exercise.",
 "<username> is making a rather generous contribution to everyone else's chances.",
 "If there was a thought process behind that shot, <username> is keeping it remarkably private.",
 "<username> has somehow made the next shot more difficult than the previous one.",
 "There's nothing wrong with <username>'s ambition. It's the execution that concerns us.",
 "<username> seems determined to get the full financial value out of every hole.",
 "I wouldn't necessarily call that golf, but <username> certainly seems committed to it.",
 "<username> has demonstrated why we don't televise the practice rounds.",
 "We'd explain what <username> was thinking, but we're commentators, not psychiatrists.",
 "The remarkable thing about <username> is the ability to surprise us even after we've considerably lowered our expectations."
];
const GROUP_GOOD=new Set([1,3,5,6,7,9,11,12,14,16,18,20]);
const fill=(template,name)=>template.replace(/<username>/g,()=>name);
function order(seed,salt){
 let state=(seed^salt)>>>0;const arr=Array.from({length:25},(_,i)=>i);
 for(let i=arr.length-1;i>0;i--){state=(Math.imul(state,1664525)+1013904223)>>>0;const j=state%(i+1);[arr[i],arr[j]]=[arr[j],arr[i]];}
 return arr;
}
function score(p,hole){
 return p.lastHole===hole&&p.finished?(p.holes[hole]??p.strokes??9):9;
}
function gallery(players,hole,seed,now){
 const sorted=[...players].sort((a,b)=>score(a,hole)-score(b,hole)||a.joined-b.joined||(a.id<b.id?-1:1));
 if(!sorted.length)return {start:now,until:now,entries:[]};
 const first=sorted[0],last=sorted.at(-1), tied=score(first,hole)===score(last,hole);
 const start=now+450;
 function card(p,kind){
  const i=order(seed,kind==='best'?0x519bc72:0x6db12d4)[hole];
  const shots=p.lastHole===hole?(p.roundShots||[]).slice(0,8):[];
  const line=fill((kind==='best'?GOOD:BAD)[i],p.name);
  return {id:p.id,name:p.name,avatar:p.avatar||0,hasPhoto:!!p.hasPhoto,trail:p.trail,score:score(p,hole),kind,tied,shots,line,
          ms:Math.max(5800,Math.min(8500,2000+line.split(/\s+/).length*235))};
 }
 const entries=[card(first,'best')];
 if(last!==first)entries.push(card(last,'worst'));
 const count=Math.max(...entries.map(p=>p.shots.length));
 const captions=entries.reduce((ms,p)=>ms+p.line.split(/\s+/).length*245,0)+800;
 const duration=Math.max(6600,captions,Math.min(16500,4600+count*1400));
 return {start,until:start+duration,entries};
}
function winner(players,hole,seed){
 if(!players.length)return null;
 const totals=players.map(p=>({name:p.name,total:p.total+(p.lastHole===hole&&p.finished?0:9)}));
 const total=Math.min(...totals.map(p=>p.total)),winners=totals.filter(p=>p.total===total).map(p=>p.name);
 const names=winners.slice(0,3),group=winners.length>1,deck=order(seed,0x519bc72).slice(hole+1);
 const i=group?deck.find(n=>GROUP_GOOD.has(n)):deck[0];
 const name=names.length===winners.length?names.join(' and '):'the tied winners';
 return {total,names,count:winners.length,line:fill(GOOD[i],name)};
}

// Stable random picks for this room/hole; reloads cannot reroll the booth.
function features(players,hole,seed,final=false){
 const values=players.map(p=>({p,value:final?p.total+(p.lastHole===hole&&p.finished?0:9):score(p,hole)}));
 if(!values.length)return [];
 let low=Infinity,high=-Infinity;
 for(const {value} of values){low=Math.min(low,value);high=Math.max(high,value);}
 if(values.length>1&&low===high)return [{kind:'tie',score:low,line:'Everyone tied!'}];
 let state=(seed^Math.imul(hole+1,0x9e3779b9)^(final?0x21a476c1:0x4fe3b6a5))|0;
 const choose=a=>{state=(state+0x6D2B79F5)|0;let x=Math.imul(state^(state>>>15),state|1);x^=x+Math.imul(x^(x>>>7),x|61);return a[Math.floor(((x^(x>>>14))>>>0)/4294967296*a.length)];};
 const best=choose(values.filter(x=>x.value===low));
 const worstPool=values.filter(x=>x.value===high&&x!==best);
 const card=(v,good)=>{
  const template=(good?GOOD:BAD)[order(seed,good?0x519bc72:0x6db12d4)[final?hole+1:hole]];
  return {id:v.p.id,name:v.p.name,score:v.value,...(!final?{holed:v.p.lastHole===hole&&v.p.shot?.sunk===true}:{}),kind:final?(good?'winner':'loser'):(good?'best':'worst'),
   line:fill(template,v.p.name),lineParts:template.split('<username>')};
 };
 return [card(best,true),...(worstPool.length?[card(choose(worstPool),false)]:[])];
}
const SPOTLIGHT_HOLD=2000;
function spotlightClock(cards){
 let index=-1,holdUntil=Infinity;
 return {
  get index(){return index;},
  get done(){return index>=cards.length;},
  finish(expected,time){if(expected===index&&holdUntil===Infinity)holdUntil=time+SPOTLIGHT_HOLD;},
  next(time){
   if(index>=cards.length||index>=0&&time<holdUntil)return null;
   index++;
   holdUntil=Infinity;
   return cards[index]??null;
  }
 };
}
function fieldReplay(players,hole,seed,now,final,spotlight=false){
 let count=0;
 for(const p of players)if(p.lastHole===hole)count=Math.max(count,(p.roundShots||[]).length);
 const cards=features(players,hole,seed,final),start=now+14000;
 const end=start+Math.min(15000,Math.max(2100,1200+count*1550));
 const commentary=spotlight?120000:Math.max(6000,cards.reduce((ms,c)=>ms+c.line.split(/\s+/).length*235,750));
 return {field:true,ready:false,start,end,until:end+(final?0:commentary),cards:final?[]:cards,finalCards:final?cards:[],...(spotlight&&!final?{commentaryEarliest:end+SPOTLIGHT_HOLD*cards.length}:{})};
}
function armReplay(recap,now){
 if(recap.ready!==false||now+650>=recap.start)return recap;
 const start=now+650,delta=start-recap.start;
 return {...recap,ready:true,start,end:recap.end+delta,until:recap.until+delta,...(Number.isFinite(recap.commentaryEarliest)?{commentaryEarliest:recap.commentaryEarliest+delta}:{})};
}
function track(p,hole){
 return {id:p.id,name:p.name,avatar:p.avatar||0,hasPhoto:!!p.hasPhoto,trail:p.trail,shots:p.lastHole===hole?(p.roundShots||[]).slice(0,8):[]};
}
function buildTrack(G,course,entry){
 return {entry,clips:entry.shots.map(s=>{
  const result=G.simulate(course,[s.x,s.y],s.dx,s.dy,s.phase);
  return {duration:Math.max(1,result.ms),phase:s.phase,frames:result.path,sunk:result.sunk};
 })};
}
function assembleTape(G,course,tracks){
 const durations=[];
 for(const track of tracks)for(let i=0;i<track.clips.length;i++)durations[i]=Math.max(durations[i]||200,track.clips[i].duration);
 const rounds=durations.map(duration=>({duration,weight:G.clamp(duration,700,4400)}));
 return {tracks,rounds,count:rounds.length,tee:course.tee};
}
function parallelTimeline(G,course,entries){
 return assembleTape(G,course,entries.map(entry=>buildTrack(G,course,entry)));
}
async function parallelTimelineAsync(G,course,entries,stillCurrent){
 const tracks=[];let last=performance.now();
 for(const entry of entries){
  tracks.push(buildTrack(G,course,entry));
  if(performance.now()-last>7){
   await new Promise(resolve=>setTimeout(resolve,0));
   if(!stillCurrent())return null;
   last=performance.now();
  }
 }
 return assembleTape(G,course,tracks);
}
function clipFrame(G,clip,ms,playing){
 const f=clip.frames,end=f.at(-1)[2],tick=end*G.clamp(ms/clip.duration,0,1);
 let j=0,hi=f.length-1;while(j<hi){const mid=(j+hi+1)>>>1;if(f[mid][2]<=tick)j=mid;else hi=mid-1;}
 const n=f[Math.min(j+1,f.length-1)],v=f[j],t=G.clamp((tick-v[2])/Math.max(1,n[2]-v[2]),0,1);
 return {xy:[v[0]+(n[0]-v[0])*t,v[1]+(n[1]-v[1])*t],playing,sunk:clip.sunk&&tick>=end,
  phase:clip.phase+tick*G.DT,f,j};
}
function parallelFrame(G,tape,elapsed,window){
 if(!tape.count)return {stroke:0,total:0,balls:(tape.tee?tape.tracks:[]).map(({entry})=>({p:entry,a:{xy:tape.tee,playing:false}}))};
 // Shorter shots wait on the same stroke while the longer shot finishes.
 const body=Math.max(1,window-1200),gap=Math.min(185,body/(tape.count*4));
 const weight=tape.rounds.reduce((n,r)=>n+r.weight,0);
 let remaining=G.clamp(elapsed-350,0,body),j=0,motion=0;
 for(;j<tape.count;j++){
  motion=(body-gap*tape.count)*tape.rounds[j].weight/weight;
  if(remaining<motion+gap||j===tape.count-1)break;
  remaining-=motion+gap;
 }
 const real=tape.rounds[j].duration*G.clamp(remaining/Math.max(1,motion),0,1),balls=[];
 for(const {entry,clips} of tape.tracks){
  if(!clips.length){if(tape.tee)balls.push({p:entry,a:{xy:tape.tee,playing:false}});continue;}
  const clip=clips[j]||clips.at(-1),inStroke=j<clips.length;
  balls.push({p:entry,a:clipFrame(G,clip,inStroke?real:clip.duration,inStroke)});
 }
 return {stroke:j+1,total:tape.count,balls};
}

return {GOOD,BAD,fill,gallery,winner,features,fieldReplay,armReplay,track,parallelTimeline,parallelTimelineAsync,parallelFrame,SPOTLIGHT_HOLD,spotlightClock};
});
