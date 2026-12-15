
'use strict';
const $=id=>document.getElementById(id), now=()=>Date.now(), fmt=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money=c=>fmt.format(c/100), params=new URL(location.href).searchParams;
const safeCode=s=>s.toUpperCase().replace(/[^A-Z2-9]+/g,'').slice(0,6);
let code=safeCode(params.get('party')||''),role=params.get('view')==='host'?'host':'player',token='',state=null,pollTimer,inFlight=false,loading=false,clockOffset=0,itemsDirty=true;
let photo='',editId=null,photoTask=0,lastRound='',lastItemMarkup='',listKeys={},images=new Map(),pictureTargets=new Map();
const set=(id,v)=>{const el=$(id);if(el.textContent!==v)el.textContent=v;};
const show=(id,flag)=>{$(id).hidden=!flag;};
const notice=s=>set('status',s);
const inviteEntry=role==='player'&&code.length===6;
if(inviteEntry){$('lobby').dataset.invite='true';show('hostOption',false);set('joinTitle','You’re invited!');}
const storageKey=(c,r)=>'tpir-weird:'+c+':'+r;
const lastHostKey='tpir-weird:lastHost'; // Read only to migrate parties made before PINs.
const importedHost=new URLSearchParams(location.hash.slice(1)).get('host')||'';
let cleanupPending=false;
const hostName=name=>name.trim().normalize('NFKC').toLowerCase()==='host';
function forgetHost(c){try{if(localStorage.getItem(lastHostKey)===c)localStorage.removeItem(lastHostKey);}catch{}}
function resumeHostCard(){
 let last='';
 try{
  last=localStorage.getItem(lastHostKey)||'';
  if(!last||!readKey(last,'host')){
   for(let i=0;i<localStorage.length;i++){
    const match=localStorage.key(i)?.match(/^tpir-weird:([A-HJ-NP-Z2-9]{6}):host$/);
    if(match&&readKey(match[1],'host'))last=match[1];
   }
  }
 }catch{}
 const hostCode=code&&readKey(code,'host')?code:last;
 if(hostCode&&readKey(hostCode,'host')){$('resumeHost').href=urlFor(hostCode,'host').href;show('resumeHost',true);}
 else show('resumeHost',false);
}
function readKey(c,r){try{return localStorage.getItem(storageKey(c,r))||'';}catch{return '';}}
function clearLegacyKey(c,r){try{localStorage.removeItem(storageKey(c,r));}catch{}}
function urlFor(c,r='player'){
 const u=new URL(location.pathname,location.origin);u.searchParams.set('party',c);if(r==='host')u.searchParams.set('view','host');return u;
}
async function req(op,extra={}){
 const res=await fetch('https://us-central1-thundermagnet-backend.cloudfunctions.net/weirdItemsParty',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,code,token,...extra}),signal:AbortSignal.timeout(9000)});
 const r=await res.json();if(!res.ok)throw Object.assign(new Error(r.error||'Try again.'),{status:res.status});return r;
}
function setLobbyPane(pane){
 $('lobby').dataset.lobbyPane=pane;
 $('joinTab').setAttribute('aria-pressed',String(pane==='join'));
 $('hostTab').setAttribute('aria-pressed',String(pane==='host'));
}
$('joinTab').onclick=()=>setLobbyPane('join');
$('hostTab').onclick=()=>setLobbyPane('host');
function setFieldPane(view,button,pane){
 $(view).dataset.pane=pane;
 set(button,pane==='scores'?'Back':'Scores');
 $(button).setAttribute('aria-pressed',String(pane==='scores'));
}
for(const [view,button] of [['tv','tvScoreSwitch'],['player','phoneScoreSwitch']]){
 $(button).onclick=()=>setFieldPane(view,button,$(view).dataset.pane==='scores'?'field':'scores');
}
const fullscreenButton=$('fullScreen');
function syncFullscreen(){
 const title=document.fullscreenElement?'Exit fullscreen':'Enter fullscreen';
 fullscreenButton.title=title;fullscreenButton.setAttribute('aria-label',title);
}
if(document.fullscreenEnabled){
 show('fullScreen',true);
 fullscreenButton.onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{notice('Fullscreen is unavailable here.');}
 };
 document.addEventListener('fullscreenchange',syncFullscreen);
}
function fitField(){
 const v=window.visualViewport,keyboard=v?.scale===1&&window.innerHeight-v.height>115;
 document.body.dataset.keyboard=String(!!keyboard);
 if(keyboard)document.body.style.setProperty('--viewport',Math.round(v.height)+'px');
 else document.body.style.removeProperty('--viewport');
}
window.visualViewport?.addEventListener('resize',fitField);
window.addEventListener('resize',fitField);
fitField();
function drawJoinQr(c){
 const link=$('joinQrLink'),canvas=$('joinQr');
 if(typeof qrcode!=='function')return;
 const url=urlFor(c).href;
 if(!link.hidden&&link.href===url)return;
 try{
  const qr=qrcode(0,'M');qr.addData(url);qr.make();
  const count=qr.getModuleCount(),scale=6,quiet=4;
  canvas.width=canvas.height=(count+quiet*2)*scale;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
  for(let row=0;row<count;row++)for(let col=0;col<count;col++){
   if(qr.isDark(row,col))ctx.fillRect((col+quiet)*scale,(row+quiet)*scale,scale,scale);
  }
  link.href=url;link.hidden=false;
 }catch{link.hidden=true;}
}
let tvCue='',tvReady=0,tvBids=0;
function activate(c,r,t){
 stageFx.stop();tvCue='';tvReady=0;tvBids=0;
 setFieldPane('tv','tvScoreSwitch','field');setFieldPane('player','phoneScoreSwitch','field');
 code=c;role=r;token=t;state=null;itemsDirty=true;history.replaceState(null,'',urlFor(c,r));
 show('lobby',false);show('tv',r==='host');show('player',r==='player');show('hostNav',false);notice('');
 if(r==='host'){set('tvCode',c);drawJoinQr(c);}else set('playerCode','Party '+c);
 refresh();
}
function exitView(message){
 clearTimeout(pollTimer);
 if(readKey(code,'host')===token){clearLegacyKey(code,'host');forgetHost(code);}
 if(readKey(code,'player')===token)clearLegacyKey(code,'player');
 stageFx.stop();token='';state=null;cleanupPending=false;delete document.body.dataset.showPhase;delete document.body.dataset.showOutcome;show('hostNav',false);resumeHostCard();show('tv',false);show('player',false);show('lobby',true);show('hostOption',true);delete $('lobby').dataset.invite;setLobbyPane('join');set('joinTitle','Join a party');notice(message);
}
async function refresh(){
 if(!token||inFlight||cleanupPending)return;
 clearTimeout(pollTimer);inFlight=true;const identity=token,view=role;
 try{
  const started=now(),wantItems=role==='player'&&itemsDirty;
  const v=await req('state',{view:role,...(wantItems?{items:true}:{})});
  if(token!==identity||role!==view||cleanupPending)return;
  clockOffset=v.now-(started+now())/2;
  if(v.items){itemsDirty=false;renderItems(v.items);}
  state=v;render();
 }catch(e){if(token===identity&&role===view&&!cleanupPending){if(e.status===403||e.status===404)exitView(e.message);else notice('Connection interrupted. Retrying.');}}
 finally{inFlight=false;if(token)pollTimer=setTimeout(refresh,document.hidden?4500:state?.phase==='bidReveal'?400:state?.phase==='bid'?700:1300);}
}
async function action(op,extra={},success=''){
 if(loading)return false;
 loading=true;notice('');
 try{await req(op,extra);notice(success);return true;}
 catch(e){notice(e.message);return false;}
 finally{loading=false;if(token){clearTimeout(pollTimer);pollTimer=setTimeout(refresh,50);}}
}
function renderRows(id,players,prep,self){
 const ordered=prep?[...players]:[...players].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
 const summary=ordered.map(x=>[x.id,x.name,prep?[x.present,x.away,x.count]:x.score]);
 const version=JSON.stringify(summary);
 if(listKeys[id]===version)return;
 listKeys[id]=version;
 $(id).replaceChildren(...ordered.map((p,i)=>{
  const li=document.createElement('li'),text=document.createElement('span'),value=document.createElement(prep?'small':'b');
  if(!prep&&p.score>0&&p.score===ordered[0].score)li.classList.add('leader');
  if(p.id===self)li.classList.add('self');text.textContent=(prep?'':(i+1)+' · ')+p.name+(p.id===self?' (you)':'');
  value.textContent=prep?(p.present?'Here · ':p.away?'Away · ':'')+p.count+(p.count===1?' item':' items'):String(p.score);
  li.append(text,value);return li;
 }));
}
function picture(id,item){
 const img=$(id),target=item?.id;
 pictureTargets.set(id,target);
 if(!target){img.hidden=true;img.removeAttribute('src');return;}
 if(images.has(target)){if(img.src!==images.get(target)){img.src=images.get(target);img.alt=item.title;}img.hidden=false;return;}
 const marker=id+':'+target;
 if(pictureTargets.get(marker))return;
 pictureTargets.set(marker,true);img.hidden=true;
 req('photo',{id:target}).then(r=>{
  if(images.size>=12)images.delete(images.keys().next().value);
  images.set(target,r.photo);
  if(pictureTargets.get(id)===target){img.src=r.photo;img.alt=item.title;img.hidden=false;}
 }).catch(()=>{}).finally(()=>pictureTargets.delete(marker));
}
function winners(r){
 if(!r||r.reason==='none')return 'No bids';
 if(r.reason==='over')return 'Everyone went too high!';
 return ((r.points??1)===5?'Exact price! ':'')+r.winners.join(' & ')+' · '+money(r.best);
}
function showRoundPoints(round,visible,self){
 const host=role==='host',id=host?'tvAwards':'phoneAwards';
 show(host?'tvRoundPoints':'phoneRoundPoints',visible);
 if(!visible)return;
 const holder=$(id),awards=round.result?.awards??[];
 if(holder.dataset.round===round.id)return;
 holder.dataset.round=round.id;
 const cards=awards.map(a=>{
  const li=document.createElement('li'),name=document.createElement('span'),points=document.createElement('strong');
  name.textContent=a.name+(a.id===self?' (you)':'');
  points.textContent='+'+a.points+(a.points===1?' point':' points');
  if(a.points===5)li.classList.add('exact');
  if(a.id===self)li.classList.add('self');
  li.append(name,points);return li;
 });
 if(!cards.length){const item=document.createElement('li');item.className='no-award';item.textContent='No points awarded';cards.push(item);}
 holder.replaceChildren(...cards);
}
const bidRevealViews=new Map();let changingExtra=false,pendingRating=null;
function paintBidReveal(){
 const r=state?.round,s=state?.phase, host=role==='host';
 const panel=host?'tvBidReveal':'phoneBidReveal',list=host?'tvRevealedBids':'phoneRevealedBids';
 const reveal=r?.reveal,bids=reveal?.bids??[];
 show(panel,(s==='bidReveal'||s==='result')&&bids.length>0);
 const holder=$(list),key=r?.id;
 if(bidRevealViews.get(list)!==key){holder.replaceChildren();bidRevealViews.set(list,key);}
 if(!reveal||s!=='bidReveal'&&s!=='result')return;
 const shown=s==='result'?bids.length:Math.min(bids.length,Math.max(0,1+Math.floor((now()+clockOffset-reveal.starts)/reveal.step)));
 const won=s==='result'?new Set(r.result.winners):null;
 for(let i=holder.children.length;i<shown;i++){
  const bid=bids[i],row=document.createElement('li'),name=document.createElement('span'),value=document.createElement('strong');
  name.textContent=bid.name;value.textContent=money(bid.amount);row.append(name,value);holder.append(row);
  if(host&&s==='bidReveal'&&i===shown-1)stageFx.fire('bid',row);
 }
 if(s==='bidReveal'&&shown>4&&holder.dataset.shown!==String(shown))holder.scrollTop=holder.scrollHeight;
 if(won&&holder.dataset.result!==key){
  for(let i=0;i<holder.children.length;i++)holder.children[i].classList.toggle('bid-winner',won.has(bids[i].name));
  const winner=holder.querySelector('.bid-winner');
  if(winner)holder.scrollTop=winner.offsetTop-holder.offsetTop;
  holder.dataset.result=key;
 }
 if(holder.dataset.shown!==String(shown))holder.dataset.shown=String(shown);
}
const roundNumber=r=>'Item '+r.number+(r.total===null?'':' of '+r.total);
function render(){
 const s=state;if(!s)return;
 if(document.body.dataset.showPhase!==s.phase){
  document.body.dataset.showPhase=s.phase;
  if(s.phase!=='prep')setFieldPane('player','phoneScoreSwitch','field');
 }
 if(s.host){
  set('hostIdentity',s.me?.name||'Host');
  $('switchView').href=urlFor(code,role==='host'?'player':'host').href;
  set('switchView',role==='host'?'Player View':'Host View');
 }
 show('hostNav',s.host);show('legacyPinForm',!!s.needsHostPin);
 const skip=s.skipped===1?'Skipped one find from a disconnected presenter.':s.skipped?'Skipped '+s.skipped+' finds from disconnected presenters.':'';
 const skipId=role==='host'?'tvSkipNote':'phoneSkipNote';set(skipId,skip);show(skipId,!!skip);
 const r=s.round,prep=s.phase==='prep',pitch=s.phase==='pitch',bid=s.phase==='bid',bidReveal=s.phase==='bidReveal',result=s.phase==='result',ended=s.phase==='ended';
 const outcome=result?(r.result.reason==='winner'&&r.result.points===5?'exact':r.result.reason):'';
 if(document.body.dataset.showOutcome!==outcome)document.body.dataset.showOutcome=outcome;
 if(role==='host'){
  if($('stage').dataset.phase!==s.phase)$('stage').dataset.phase=s.phase;
  if($('stage').dataset.outcome!==outcome)$('stage').dataset.outcome=outcome;
  const inviteSlot=$(prep?'prepInvite':'compactInvite');if($('roomInvite').parentElement!==inviteSlot)inviteSlot.append($('roomInvite'));
  show('prepInvite',prep);
  set('roundLabel',r?roundNumber(r):prep?'Before the show':'Final scoreboard');
  set('showTitle',prep?'':pitch?(r.extra?'Extra item':r.presenter+' has the floor'):ended?finalTitle(s.players):r?.item?.title||'Mystery item');
  set('showCaption',prep?'':pitch?(r.reconnecting?'Waiting for the presenter to reconnect…':''):bid?'Bid on your phone. Closest without going over wins.':'');
  picture('showPhoto',bid||bidReveal||result?r?.item:null);
  show('roundLabel',!prep);show('showTitle',!prep);
  show('priceMoment',result);show('price',result);set('price',result?money(r.result.price):'');set('showResult',result?winners(r.result):'');
  show('start',prep);show('extraSetting',prep);show('revealExtra',pitch&&!!r.extra);show('next',result);show('skip',pitch);
  if(!changingExtra)$('useExtra').checked=s.useExtra;show('end',!prep&&!ended);
  show('timerBar',bid);show('timer',bid);set('tvListTitle',prep?'Players':'Scoreboard');
  renderRows('tvScores',s.players,prep,null);
  const there=s.players.filter(p=>p.present);
  const cueKey=(r?.id??'')+':'+s.phase;
  if(cueKey!==tvCue){
   tvCue=cueKey;
   const cue=({pitch:'pitch',bid:'open',bidReveal:'lock',result:outcome==='exact'?'exact':outcome==='over'?'over':'hit',ended:'final'})[s.phase];
   if(cue)stageFx.fire(cue,$(result?'priceMoment':pitch||ended?'showTitle':bid?'timerBar':'tvBidReveal'));
  }else if(prep&&there.length>tvReady)stageFx.fire('ready',$('tvScores'));else if(bid&&r.bidCount>tvBids)stageFx.fire('ready',$('timer'));
  tvBids=bid?r.bidCount:0;
  tvReady=there.length;
  set('waiting',prep?there.length+' ready · '+s.players.reduce((n,p)=>n+p.count,0)+' items submitted':'');
  set('startHint',!prep?'':there.length<2?'At least two players need to tap “I’m Here to Play.”':!s.useExtra&&!there.some(p=>p.count>0)?'At least one ready player needs to submit a find.':'Starting closes submissions.');
  $('start').disabled=there.length<2||(!s.useExtra&&!there.some(p=>p.count>0));
 }else{
  if($('player').dataset.phase!==s.phase)$('player').dataset.phase=s.phase;
  set('playerName',s.me?.name||'');
  show('readyPanel',prep);show('readyHint',prep&&!s.me?.present);show('arrive',prep&&!s.me?.present);show('arrived',prep&&!!s.me?.present);
  show('prep',prep);show('play',!prep);show('phoneStandings',!prep);
  if(!prep){
   set('phoneRound',r?roundNumber(r):'Final scoreboard');
   set('phoneTitle',ended?finalTitle(s.players):pitch?(r.mine?(r.item?.title||'Your item'):(r.extra?'Extra item coming up':r.presenter+' is pitching')):(r.item?.title||'Mystery item'));
   set('phoneHint',pitch&&r.mine?'Pitch first, then reveal.':pitch&&r.reconnecting?'Waiting for the presenter to reconnect…':bid&&!r.canBid?(r.mine?'You sit this one out.':'You can bid on the next item.'):result?money(r.result.price)+' · '+winners(r.result):bidReveal?'':bid&&r.canBid?'Closest without going over wins. Exact price is worth 5 points.':'');
   picture('myRevealPhoto',pitch&&r.mine?r.item:null);show('reveal',pitch&&r.mine);show('bidForm',bid&&r.canBid);show('phoneTimer',bid);
   if(lastRound!==r?.id){$('bid').value='';lastRound=r?.id;if(r?.bid!==null&&r?.bid!==undefined)$('bid').value=(r.bid/100).toFixed(2);}
   set('bidStatus',bid&&r.bid!==null?'Bid locked: '+money(r.bid):'');set('bidButton',r?.bid!=null?'Update Bid':'Lock In Bid');
   show('itemRating',!!r?.canRate);
   const currentRating=pendingRating?.round===r?.id&&pendingRating?pendingRating.value:r?.rating;
   for(const face of $('ratingFaces').querySelectorAll('button')){
    const selected=String(Number(face.dataset.rating)===currentRating);
    if(face.getAttribute('aria-pressed')!==selected)face.setAttribute('aria-pressed',selected);
   }
   set('ratingStatus',currentRating?'Your rating: '+currentRating+'/5':'');
   renderRows('phoneScores',s.players,false,s.me?.id);
  }
 }
 showRoundPoints(r,result,role==='host'?null:s.me?.id);paintTimer();paintBidReveal();
}
function finalTitle(players){
 const best=Math.max(0,...players.map(p=>p.score));
 if(!best)return 'That’s the show!';
 const names=players.filter(p=>p.score===best).map(p=>p.name);
 return names.join(' & ')+(names.length>1?' win!':' wins!');
}
function paintTimer(){
 if(state?.phase!=='bid')return;
 const remaining=Math.max(0,Math.min(20,(state.round.deadline-now()-clockOffset)/1000));
 $('timerBar').value=remaining;
 set(role==='host'?'timer':'phoneTimer',Math.ceil(remaining)+'s');
 const urgencyNode=role==='host'?$('stage'):$('phoneTimer');
 const urgent=String(remaining<=5);if(urgencyNode.dataset.urgent!==urgent)urgencyNode.dataset.urgent=urgent;
 if(role==='player'){$('bidButton').disabled=remaining<=0;}
}
function cents(v){
 const m=v.trim().match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
 return m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):null;
}
async function jpeg(file){
 if(!file||file.size>25000000)throw Error('Choose a photo under 25 MB.');
 let obj=URL.createObjectURL(file),img=new Image();img.src=obj;
 try{
  await img.decode();const c=document.createElement('canvas'), ctx=c.getContext('2d');
  for(const max of [850,700,560,400]){
   const f=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
   c.width=Math.max(1,Math.round(img.naturalWidth*f));c.height=Math.max(1,Math.round(img.naturalHeight*f));
   ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
   for(const quality of [.83,.7,.58]){
    const data=c.toDataURL('image/jpeg',quality);if(data.length<=125000)return data;
   }
  }
  throw Error('Could not resize that photo.');
 }finally{URL.revokeObjectURL(obj);}
}
function resetEditor(){
 editId=null;photo='';photoTask++;$('itemForm').reset();picture('itemPreview',null);$('saveItem').disabled=false;set('saveItem','Save Find');set('editorLabel','Add a Weird Find');set('photoAction','Upload Photo');show('pasteBox',false);$('pasteTarget').value='';show('cancelEdit',false);
}
function edit(item){
 resetEditor();$('itemEditor').open=true;set('editorLabel','Edit Your Find');set('photoAction','Replace Photo');editId=item.id;$('itemTitle').value=item.title;$('itemPrice').value=(item.cents/100).toFixed(2);
 picture('itemPreview',item);set('saveItem','Save changes');show('cancelEdit',true);$('itemTitle').focus();
}
function renderItems(items){
 const key=JSON.stringify(items);
 set('savedCount',items.length+' saved');show('myItems',items.length>0);if(key===lastItemMarkup)return;lastItemMarkup=key;
 $('myItems').replaceChildren(...items.map(i=>{
  const li=document.createElement('li'),x=document.createElement('span'),value=document.createElement('strong'),e=document.createElement('button'),d=document.createElement('button');
  x.textContent=i.title;value.textContent=money(i.cents);e.textContent='Edit';d.textContent='Remove';
  e.onclick=()=>edit(i);
  d.onclick=async()=>{if(!confirm('Remove '+i.title+'?'))return;if(await action('removeItem',{id:i.id})){itemsDirty=true;if(editId===i.id)resetEditor();}};
  li.append(x,value,e,d);return li;
 }));
}
$('createForm').onsubmit=async e=>{
 e.preventDefault();if(loading)return;loading=true;notice('Creating party.');$('create').disabled=true;
 try{const r=await req('create',{pin:$('createPin').value,hostName:$('createName').value});$('createPin').value='';activate(r.code,'host',r.token);}
 catch(e){notice(e.message);}finally{loading=false;$('create').disabled=false;}
};
$('code').value=code;
function showJoinPin(){
 const host=hostName($('username').value);
 show('joinPinField',host);$('joinPin').required=host;
 if(!host)$('joinPin').value='';
 set('joinParty',host?'Open Host View':'Join Party');
}
$('username').addEventListener('input',showJoinPin);
$('joinForm').onsubmit=async e=>{
 e.preventDefault();if(loading)return;
 const c=safeCode($('code').value),name=$('username').value;
 loading=true;$('joinParty').disabled=true;notice('');
 try{
  const r=await req('join',{code:c,name,...(hostName(name)?{pin:$('joinPin').value}:{})});
  $('joinPin').value='';activate(r.code,r.host?'host':'player',r.token);
 }catch(e){notice(e.message);}finally{loading=false;$('joinParty').disabled=false;}
};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(urlFor(code).href);notice('Player link copied.');}catch{notice('Share party code '+code+'.');}};
$('switchView').onclick=e=>{e.preventDefault();if(state?.host)activate(code,role==='host'?'player':'host',token);};
$('legacyPinForm').onsubmit=async e=>{
 e.preventDefault();if(await action('setHostPin',{pin:$('legacyPin').value},'Host PIN set.'))$('legacyPin').value='';
};
$('disband').onclick=async()=>{
 if(!state?.host||loading)return;
 if(!cleanupPending&&!confirm('Disband this party? This removes the party and disconnects everyone.'))return;
 cleanupPending=true;loading=true;clearTimeout(pollTimer);notice('Disbanding the party…');$('disband').disabled=true;
 try{await req('disband',{confirm:code});exitView('Party disbanded.');}
 catch(e){notice(e.message+' Tap Disband Party again to retry.');}
 finally{loading=false;$('disband').disabled=false;}
};
$('arrive').onclick=()=>action('arrive');
$('useExtra').onchange=async()=>{
 changingExtra=true;$('useExtra').disabled=true;
 try{await action('settings',{useExtra:$('useExtra').checked});}
 finally{changingExtra=false;$('useExtra').disabled=false;}
};
$('ratingFaces').onclick=async e=>{
 const button=e.target.closest('button[data-rating]'),round=state?.round;
 if(!button||!round?.canRate||loading)return;
 const value=Number(button.dataset.rating);
 pendingRating={round:round.id,value};render();
 const accepted=await action('rate',{round:round.id,rating:value});
 if(accepted&&state?.round?.id===round.id)state.round.rating=value;
 pendingRating=null;render();
};
$('start').onclick=()=>action('start');
$('revealExtra').onclick=()=>action('reveal',{round:state.round?.id});
$('reveal').onclick=()=>action('reveal',{round:state.round?.id});
$('next').onclick=()=>action('next',{round:state.round?.id});
$('skip').onclick=()=>{if(confirm('Skip this item?'))action('skip',{round:state.round?.id});};
$('end').onclick=()=>{if(confirm('End the game and show final scores?'))action('end');};
$('cancelEdit').onclick=resetEditor;
async function acceptPhoto(file){
 if(!file)return;
 const job=++photoTask;$('saveItem').disabled=true;notice('');
 try{
  const data=await jpeg(file);if(job!==photoTask)return;
  photo=data;pictureTargets.set('itemPreview',null);$('itemPreview').src=photo;show('itemPreview',true);
  set('photoAction','Replace Photo');show('pasteBox',false);
 }catch(e){if(job===photoTask)notice('Couldn’t open that image. Try a JPG, PNG, or screenshot.');}
 finally{if(job===photoTask)$('saveItem').disabled=false;}
}
$('itemPhoto').onchange=()=>acceptPhoto($('itemPhoto').files[0]);
function pasteHelp(){$('pasteTarget').value='';show('pasteBox',true);$('pasteTarget').focus();}
$('pastePhoto').onclick=async()=>{
 if(!navigator.clipboard?.read){pasteHelp();return;}
 try{
  const list=await navigator.clipboard.read();
  for(const entry of list){const type=entry.types.find(t=>t.startsWith('image/'));if(type){await acceptPhoto(await entry.getType(type));return;}}
  pasteHelp();notice('Copy the image itself, then paste it here.');
 }catch{pasteHelp();}
};
document.addEventListener('paste',e=>{
 if($('prep').hidden||!$('itemEditor').open)return;
 const item=[...(e.clipboardData?.items??[])].find(x=>x.kind==='file'&&x.type.startsWith('image/'));
 const image=item?.getAsFile()||[...(e.clipboardData?.files??[])].find(x=>x.type.startsWith('image/'));
 if(image){e.preventDefault();acceptPhoto(image);}
 else if(e.target===$('pasteTarget')){e.preventDefault();notice('Copy an image rather than its link or the item description.');}
});
$('itemForm').onsubmit=async e=>{
 e.preventDefault();const amount=cents($('itemPrice').value);
 if(amount===null){notice('Enter a price such as 29.99.');return;}
 if(!editId&&!photo){notice('Add a photo first.');return;}
 if(await action('saveItem',{id:editId??undefined,title:$('itemTitle').value,cents:amount,photo:photo||undefined},'Item saved.')){
  if(editId&&photo)images.delete(editId);resetEditor();$('itemEditor').open=false;itemsDirty=true;
 }
};
$('bidForm').onsubmit=async e=>{
 e.preventDefault();const amount=cents($('bid').value);
 if(amount===null){notice('Enter a bid such as 29.99.');return;}
 await action('bid',{round:state.round?.id,cents:amount},'Bid locked.');
};
setInterval(()=>{paintTimer();if(state?.phase==='bidReveal')paintBidReveal();},60);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token)refresh();});
resumeHostCard();showJoinPin();
if(code){
 if(/^[0-9a-f]{48}$/.test(importedHost)){
  activate(code,role,importedHost);
 }else{
  if(location.hash)history.replaceState(null,'',urlFor(code,role));
  const saved=role==='host'?readKey(code,'host'):'';
  if(saved)activate(code,role,saved);
 }
}
