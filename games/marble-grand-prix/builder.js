import { W,H,R,validateModule,geometry,DEFAULT_SIZE } from './engine.js?v=1';

const NS='http://www.w3.org/2000/svg';
const svg=(name,attrs={})=>{const n=document.createElementNS(NS,name); for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v); return n;};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
export const TOOLS={
 bumper:{label:'Bumper',color:'#ff5d45',icon:'●'},
 box:{label:'Block',color:'#f79b43',icon:'■'},
 triangle:{label:'Ramp',color:'#ffc355',icon:'◢'},
 pins:{label:'Pin row',color:'#ffdd74',icon:'•••'},
 spinner:{label:'Spinner',color:'#ff7861',icon:'✣'},
 bonus:{label:'Bonus chute',color:'#ffe367',icon:'⇩'}
};
const shape=(parent,name,attrs)=>{const n=svg(name,attrs);parent.append(n);return n;};
const inputHTML=(tool,k)=>`<button class="mg-part" type="button" data-part="${k}"><span aria-hidden="true" style="--part:${tool.color}">${tool.icon}</span>${tool.label}</button>`;
export function mountBuilder(container,{count=1,onSubmit,initialModules,initialDrafts,onDraft,onModuleSubmit}={}){
 const moduleCount=count===2?2:1;
 const locked=Array.from({length:moduleCount},(_,i)=>Boolean(onModuleSubmit&&Array.isArray(initialModules?.[i])));
 const modules=Array.from({length:moduleCount},(_,i)=>{const a=initialModules?.[i]??initialDrafts?.[i];return Array.isArray(a)?a.filter(o=>o&&TOOLS[o.kind]).map(o=>({...o})):[]; });
 container.innerHTML=`<section class="mg-builder" aria-label="Build race modules">
  <header class="mg-builder-head"><div><h2>Build</h2><p>Drag parts in. Drag them out to remove.</p></div><span class="mg-ball-key" title="Actual marble size in the editor"><i></i> Marble</span></header>
  <nav class="mg-tabs" aria-label="Modules" ${moduleCount===1?'hidden':''}>${modules.map((_,i)=>`<button type="button" data-tab="${i}">Module ${i+1}<span></span></button>`).join('')}</nav>
  <div class="mg-board-wrap"><svg class="mg-board" viewBox="0 0 ${W} ${H}" role="group" aria-label="Module layout" tabindex="0"></svg></div>
  <div class="mg-parts" aria-label="Obstacle palette">${Object.entries(TOOLS).map(([k,v])=>inputHTML(v,k)).join('')}</div>
  <section class="mg-edit" aria-label="Obstacle settings" hidden><strong class="mg-edit-name"></strong>
   <div class="mg-edit-controls"><label>Size <input data-size type="range" aria-label="Obstacle size"></label>
   <button type="button" data-rotate="-1" aria-label="Rotate counterclockwise">↶</button>
   <button type="button" data-rotate="1" aria-label="Rotate clockwise">↷</button>
   <button type="button" data-bonus class="mg-bonus" aria-label="Change bonus" hidden></button>
   <button type="button" data-delete aria-label="Remove obstacle">×</button></div>
  </section>
  <footer class="mg-builder-foot"><p class="mg-validation" role="status"></p><button type="button" class="mg-submit">Lock in ${moduleCount===2?'modules':'module'}</button></footer>
 </section>`;
 const root=container.firstElementChild, board=root.querySelector('.mg-board'), wrap=root.querySelector('.mg-board-wrap'), panel=root.querySelector('.mg-edit'), submit=root.querySelector('.mg-submit');
 const defs=shape(board,'defs',{}),id='mgGrid'+Math.random().toString(36).slice(2);
 const pattern=shape(defs,'pattern',{id,width:48,height:48,patternUnits:'userSpaceOnUse'});
 shape(pattern,'path',{d:'M48 0H0V48',fill:'none',stroke:'#ffb982','stroke-opacity':.12,'stroke-width':1});
 shape(board,'rect',{x:0,y:0,width:W,height:H,fill:`url(#${id})`});
 const marks=shape(board,'g',{'pointer-events':'none'});
 for(const y of [3,H-3])shape(marks,'path',{d:`M0 ${y}H${W}`,stroke:'#fba545','stroke-opacity':.5,'stroke-width':5,'stroke-dasharray':'13 10'});
 for(const x of [3,W-3])shape(marks,'path',{d:`M${x} 0V${H}`,stroke:'#fff4d6','stroke-width':7});
 const parts=shape(board,'g',{});
 const float=svg('svg',{viewBox:'-70 -70 140 140','aria-hidden':'true'});float.classList.add('mg-floating');float.hidden=true;root.append(float);
 let tab=Math.max(0,locked.findIndex(v=>!v)),selected=-1,drag=null,pending=false,err='',queued=0,live=true;
 const draft=()=>onDraft?.(modules.map(a=>a.map(o=>({...o}))));
 const list=()=>modules[tab];
 function pos(x,y){
  const rect=board.getBoundingClientRect();
  return {x:(x-rect.left)*W/rect.width,y:(y-rect.top)*H/rect.height};
 }
 const inside=({x,y})=>x>=0&&y>=0&&x<=W&&y<=H;
 function addAt(kind){
  const stack=list();
  for(const row of [H*.48,H*.31,H*.66,H*.22,H*.78]){
   for(const col of [.5,.27,.73,.16,.84]){
    const o=makePart(kind,W*col,row);
    if(!validateModule([...stack,o]).length)return o;
   }
  }
  return makePart(kind,W*.5,H*.5);
 }
 function select(i){selected=i;err='';schedule();}
 function changeTab(i){
  if(i===tab||drag||pending)return;
  tab=i;select(-1);
 }
 function schedule(){if(!queued&&live)queued=requestAnimationFrame(()=>{queued=0;render();});}
 function render(){
  const current=list(), checks=modules.map(a=>validateModule(a));
  const errors=checks[tab], invalid=new Set(errors.flatMap(v=>v.indices??[]));
  parts.replaceChildren();
  for(const [i,o] of current.entries()){
   if(drag?.origin==='board'&&drag.index===i&&!inside(o))continue;
   const g=obstacleNode(o);g.dataset.index=i;
   g.classList.add('mg-board-part');
   if(invalid.has(i))g.classList.add('mg-invalid');
   if(i===selected)g.classList.add('mg-selected');
   parts.append(g);
  }
  if(drag?.origin==='palette'&&drag.moved&&inside(drag.o)){
   const o=drag.o,[issue]=validateModule([...current,o]).filter(v=>v.indices?.includes(current.length));
   const g=obstacleNode(o);g.classList.add('mg-ghost');if(issue)g.classList.add('mg-invalid');parts.append(g);
  }
  root.querySelectorAll('[data-tab]').forEach((b,i)=>{
   b.setAttribute('aria-current',i===tab?'true':'false');
   b.classList.toggle('mg-tab-bad',!locked[i]&&checks[i].length>0);
   b.querySelector('span').textContent=locked[i]?' ✓':checks[i].length?' !':'';
  });
  const o=current[selected];
  panel.hidden=!o||locked[tab];
  root.querySelectorAll('[data-part]').forEach(b=>{b.disabled=locked[tab]||pending;});
  if(o){
   panel.querySelector('.mg-edit-name').textContent=TOOLS[o.kind].label;
   const range=panel.querySelector('[data-size]');
   const [min,max,step]=sizeRange(o.kind);range.min=min;range.max=max;range.step=step;range.value=o.size;
   const bonus=panel.querySelector('[data-bonus]');bonus.hidden=o.kind!=='bonus';bonus.textContent=bonusText(o);
  }
  const bad=checks.findIndex(a=>a.length), msg=root.querySelector('.mg-validation');
  const copy=err||(errors.length?errors[0].message:bad>=0?`Check Module ${bad+1}.`:'');
  if(msg.textContent!==copy)msg.textContent=copy;
  msg.classList.toggle('mg-warning',!!copy);
  submit.disabled=locked[tab]||(onModuleSubmit?errors.length>0:bad>=0)||pending||!!drag;
  submit.textContent=locked[tab]?'Locked in':pending?'Locking in…':onModuleSubmit&&moduleCount===2?'Lock module '+(tab+1):`Lock in ${moduleCount===2?'modules':'module'}`;
 }
 function start(e){
  if(pending||locked[tab]||drag||e.button!==0)return;
  const b=e.target.closest('[data-part]'), g=e.target.closest('[data-index]');
  if(!b&&!g)return;
  const p=pos(e.clientX,e.clientY);
  if(b){
   drag={origin:'palette',o:makePart(b.dataset.part,p.x,p.y),index:-1,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  }else{
   const i=Number(g.dataset.index),target=list()[i]; if(!target)return;
   drag={origin:'board',o:target,original:{x:target.x,y:target.y},index:i,id:e.pointerId,x:e.clientX,y:e.clientY,dx:target.x-p.x,dy:target.y-p.y,moved:false};
   select(i);
  }
  e.preventDefault();try{root.setPointerCapture?.(e.pointerId);}catch{}schedule();
 }
 function pointerMove(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.moved&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<5)return;
  drag.moved=true;
  const p=pos(e.clientX,e.clientY), inBoard=inside(p);
  drag.o.x=p.x+(drag.dx??0);drag.o.y=p.y+(drag.dy??0);if(inBoard)snapWall(drag.o);
  if(!inBoard){
   float.replaceChildren(obstacleNode({...drag.o,x:0,y:0}));
   float.style.left=e.clientX+'px';float.style.top=e.clientY+'px';
  }
  float.hidden=inBoard;wrap.classList.toggle('mg-drag-out',!inBoard);schedule();
 }
 function end(e,cancel=false){
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;float.hidden=true;wrap.classList.remove('mg-drag-out');
  const p=pos(e.clientX,e.clientY);
  if(cancel){if(d.original)Object.assign(d.o,d.original);schedule();return;}
  if(d.origin==='palette'){
   if(!d.moved||inside(p)){
    list().push(d.moved?snapWall({...d.o,x:p.x,y:p.y}):addAt(d.o.kind));select(list().length-1);
   }
  }else if(d.moved){
   if(!inside(p)){list().splice(d.index,1);select(-1);}
   else {d.o.x=p.x+d.dx;d.o.y=p.y+d.dy;snapWall(d.o);}
  }
  draft();schedule();
 }
 function remove(){
  if(pending||locked[tab]||selected<0)return;
  list().splice(selected,1);select(-1);draft();
 }
 // Touch drags use pointer capture; some browsers suppress the next compatibility
 // click. Handle a stationary finger release directly and ignore a duplicate click.
 let touchButton,lastTouchButton;
 root.addEventListener('pointerdown',e=>{
  const button=e.target.closest('button:not([data-part])');
  if(e.pointerType==='touch'&&e.isPrimary&&button&&!button.disabled)touchButton={button,id:e.pointerId,x:e.clientX,y:e.clientY};
  start(e);
 });
 root.addEventListener('pointerup',e=>{
  const t=touchButton;if(t?.id!==e.pointerId)return;
  touchButton=null;
  if(e.target.closest('button')!==t.button||Math.hypot(e.clientX-t.x,e.clientY-t.y)>12)return;
  lastTouchButton={button:t.button,time:performance.now()};
  t.button.click();
 });
 root.addEventListener('pointercancel',e=>{if(touchButton?.id===e.pointerId)touchButton=null;});
 root.addEventListener('pointermove',pointerMove);
 root.addEventListener('pointerup',e=>end(e));
 root.addEventListener('pointercancel',e=>end(e,true));
 root.addEventListener('lostpointercapture',e=>end(e,true));
 root.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b||pending)return;
  if((e.pointerType==='touch'||e.detail>0)&&b===lastTouchButton?.button&&performance.now()-lastTouchButton.time<500)return;
  if(b.dataset.tab!==undefined){changeTab(Number(b.dataset.tab));return;}
  if(locked[tab])return;
  if(b.dataset.part!==undefined&&e.detail===0){
   list().push(addAt(b.dataset.part));select(list().length-1);draft();return;
  }
  if(b.hasAttribute('data-delete')){remove();return;}
  const o=list()[selected];
  if(o&&b.dataset.rotate){o.rotation=turn(o.rotation,Number(b.dataset.rotate));err='';draft();schedule();return;}
  if(o&&b.hasAttribute('data-bonus')){o.value=o.value===2?100:2;err='';draft();schedule();return;}
  if(b!==submit)return;
  if(drag||(onModuleSubmit?validateModule(list()).length:modules.some(a=>validateModule(a).length)))return;
  pending=true;err='';render();
  const slot=tab;
  try{
   if(onModuleSubmit){
    await onModuleSubmit(slot,modules[slot].map(o=>({...o})));
    if(!live)return;
    locked[slot]=true;const next=locked.findIndex(v=>!v);
    if(next>=0){tab=next;selected=-1;}else selected=-1;
   }else{
    await onSubmit?.(modules.map(a=>a.map(o=>({...o}))));
    if(!live)return;locked.fill(true);selected=-1;
   }
  }catch(e){err=e?.message||'Couldn’t lock in this module. Try again.';}
  finally{pending=false;schedule();}
 });
 root.querySelector('[data-size]').addEventListener('input',e=>{
  const o=list()[selected];if(!o||pending||locked[tab])return;
  o.size=Number(e.target.value);err='';draft();schedule();
 });
 board.addEventListener('keydown',e=>{
  if(pending||locked[tab])return;
  const current=list();
  if(e.key==='Tab')return;
  if(e.key===' '&&current.length){e.preventDefault();select((selected+1)%current.length);return;}
  if(selected<0)return;
  const o=current[selected], dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  if(dirs[e.key]){
   const [x,y]=dirs[e.key],step=e.shiftKey?16:5;
   o.x=clamp(o.x+x*step,0,W);o.y=clamp(o.y+y*step,0,H);e.preventDefault();draft();schedule();
  }else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();}
 });
 render();
 return ()=>{live=false;if(queued)cancelAnimationFrame(queued);root.remove();};
}

const RANGES={bumper:[22,60],box:[20,58],triangle:[25,68],pins:[22,44],spinner:[26,60],bonus:[38,64]};
function makePart(kind,x,y){return {kind,x,y,size:DEFAULT_SIZE[kind],rotation:0,...(kind==='bonus'?{value:100}:{})};}
function snapWall(o){
 let l=Infinity,r=-Infinity;
 if(o.kind==='spinner'){l=o.x-o.size-5;r=o.x+o.size+5;}
 else for(const s of geometry(o)){
   if(s.type==='circle'){l=Math.min(l,s.x-s.r);r=Math.max(r,s.x+s.r);}
   else{l=Math.min(l,s.ax-s.r,s.bx-s.r);r=Math.max(r,s.ax+s.r,s.bx+s.r);}
 }
 if(Math.abs(l)<7)o.x-=l;else if(Math.abs(W-r)<7)o.x+=W-r;
 return o;
}
function sizeRange(kind){return [...RANGES[kind],1];}
function turn(r=0,d){return (r+d*Math.PI/12+4*Math.PI)%(2*Math.PI);}
function bonusText(o){return o.value===2?'×2':'+100';}

export function obstacleNode(o,t=0){
 const g=svg('g',{class:'mg-obstacle',style:`--part-color:${TOOLS[o.kind]?.color??'#ffa75b'}`});
 const geoms=geometry(o,t),closed=['box','triangle'].includes(o.kind);
 let bounds={l:o.x,r:o.x,t:o.y,b:o.y};
 const extend=(x,y,r)=>{
  bounds.l=Math.min(bounds.l,x-r);bounds.r=Math.max(bounds.r,x+r);
  bounds.t=Math.min(bounds.t,y-r);bounds.b=Math.max(bounds.b,y+r);
 };
 for(const s of geoms){
  if(s.type==='circle')extend(s.x,s.y,s.r);
  else {extend(s.ax,s.ay,s.r);extend(s.bx,s.by,s.r);}
 }
 const hitRect={x:bounds.l-10,y:bounds.t-10,width:bounds.r-bounds.l+20,height:bounds.b-bounds.t+20,rx:8};
 shape(g,'rect',{...hitRect,fill:'transparent',class:'mg-obstacle-hit'});
 if(o.kind==='bonus'){
  shape(g,'rect',{x:bounds.l+1,y:bounds.t,width:bounds.r-bounds.l-2,height:bounds.b-bounds.t,rx:8,fill:'var(--part-color)',opacity:'.19'});
 }
 if(closed&&geoms.length>2){
  shape(g,'polygon',{points:geoms.map(s=>`${s.ax},${s.ay}`).join(' '),fill:'var(--part-color)',class:'mg-piece'});
 }
 for(const s of geoms){
  if(s.type==='circle'){
   shape(g,'circle',{cx:s.x,cy:s.y,r:s.r,fill:'var(--part-color)',stroke:'#fff1ca','stroke-width':o.kind==='pins'?1.4:3,class:'mg-piece'});
   if(o.kind==='bumper'){
    shape(g,'circle',{cx:s.x,cy:s.y,r:s.r*.64,fill:'none',stroke:'#74271b','stroke-width':4,opacity:'.62'});
    shape(g,'circle',{cx:s.x-s.r*.22,cy:s.y-s.r*.25,r:s.r*.26,fill:'#fff5d9',opacity:'.55'});
   }
  }else{
   shape(g,'line',{x1:s.ax,y1:s.ay,x2:s.bx,y2:s.by,stroke:closed?'#fff1ca':'var(--part-color)','stroke-width':Math.max(s.r*2,2),'stroke-linecap':'round',class:'mg-piece'});
  }
 }
 if(o.kind==='spinner')shape(g,'circle',{cx:o.x,cy:o.y,r:8,fill:'#fff4dc',stroke:'#9e3b1c','stroke-width':3});
 if(o.kind==='bonus'){
  const value=shape(g,'text',{x:o.x,y:o.y,'text-anchor':'middle','dominant-baseline':'central',fill:'#fff0af','font-size':21,'font-weight':900});value.textContent=bonusText(o);
 }
 shape(g,'rect',{...hitRect,class:'mg-obstacle-outline',fill:'none','pointer-events':'none'});
 return g;
}
