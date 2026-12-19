import { W,H,R,DIVIDER_CLEARANCE,validateModule,geometry,isPinRow,DEFAULT_SIZE,SIZE_LIMITS } from './engine-v8.js?v=8';

const NS='http://www.w3.org/2000/svg';
const svg=(name,attrs={})=>{const n=document.createElementNS(NS,name); for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v); return n;};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
export const TOOLS={
 bumper:{label:'Bumper',color:'#ff754f'},box:{label:'Rectangle',color:'#fff6e5'},
 square:{label:'Square',color:'#fff6e5'},rectangle:{label:'Rectangle',color:'#fff6e5'},
 triangle:{label:'Isosceles triangle',color:'#fff6e5'},rightTriangle:{label:'Right triangle',color:'#fff6e5'},
 rightTriangleLeft:{label:'Left-facing right triangle',color:'#fff6e5'},rightTriangleLong:{label:'Long right triangle',color:'#fff6e5'},rightTriangleLongLeft:{label:'Long left-facing right triangle',color:'#fff6e5'},pins:{label:'Peg row',color:'#fff0cd'},offsetPins:{label:'Offset peg row',color:'#fac37b'},
 spinner:{label:'Spinner',color:'#ff7861'},bonus:{label:'Bonus chute',color:'#ffe367'}
};
const SHAPES=new Set(['box','square','rectangle','triangle','rightTriangle','rightTriangleLeft','rightTriangleLong','rightTriangleLongLeft']);
const PRIMARY=['bumper','pins','offsetPins','spinner','bonus'];
const SHAPE_TOOLS=['square','rectangle','triangle','right-left','right-right','rightTriangleLong'];
const OPTIONS={
 bumper:{kind:'bumper',icon:'<circle cx="15" cy="12" r="8"/><circle cx="15" cy="12" r="5" fill="none" stroke="#4b2522" stroke-width="1.5"/>'},
 pins:{kind:'pins',icon:'<circle cx="4" cy="12" r="2.3"/><circle cx="11" cy="12" r="2.3"/><circle cx="18" cy="12" r="2.3"/><circle cx="25" cy="12" r="2.3"/>'},
 offsetPins:{kind:'offsetPins',short:'Offset pegs',icon:'<circle cx="7.5" cy="12" r="2.3"/><circle cx="14.5" cy="12" r="2.3"/><circle cx="21.5" cy="12" r="2.3"/>'},
 spinner:{kind:'spinner',icon:'<path d="M13 3h4v7h7v4h-7v7h-4v-7H6v-4h7z"/><circle cx="15" cy="12" r="2.5" fill="#fff0d7"/>'},
 bonus:{kind:'bonus',icon:'<path d="M4 3h2l4 18H8zm20 0h2l-4 18h-2zM14 6h2v5h4l-5 5-5-5h4z"/>'},
 square:{kind:'square',icon:'<rect x="7" y="4" width="16" height="16" rx=".8"/>'},
 rectangle:{kind:'rectangle',icon:'<rect x="3" y="6" width="24" height="12" rx=".8"/>'},
 triangle:{kind:'triangle',short:'Triangle',icon:'<path d="M15 3 25 21H5z"/>'},
 'right-left':{kind:'rightTriangleLeft',short:'Right L',label:'Right triangle, left',icon:'<path d="M24 3 24 21H5z"/>'},
 'right-right':{kind:'rightTriangle',short:'Right R',label:'Right triangle, right',icon:'<path d="M6 3 25 21H6z"/>'},
 rightTriangleLong:{kind:'rightTriangleLong',short:'Long ramp',icon:'<path d="M3 8 28 20H3z"/>'}
};
const shape=(parent,name,attrs)=>{const n=svg(name,attrs);parent.append(n);return n;};
const inputHTML=id=>{const o=OPTIONS[id],tool=TOOLS[o.kind];return `<button class="mg-part" type="button" data-part="${id}" aria-label="${o.label??tool.label}"><svg aria-hidden="true" viewBox="0 0 30 24" style="--part:${tool.color}">${o.icon}</svg><span>${o.short??tool.label}</span></button>`;};
export function mountBuilder(container,{count=1,onSubmit,initialModules,initialDrafts,onDraft,onModuleSubmit}={}){
 const moduleCount=count===2?2:1;
 const locked=Array.from({length:moduleCount},(_,i)=>Boolean(onModuleSubmit&&Array.isArray(initialModules?.[i])));
 const modules=Array.from({length:moduleCount},(_,i)=>{const a=initialModules?.[i]??initialDrafts?.[i];return Array.isArray(a)?a.filter(o=>o&&TOOLS[o.kind]).map(o=>({...o})):[]; });
 container.innerHTML=`<section class="mg-builder" aria-label="Build race modules">
  <header class="mg-builder-head"><div><h2>Build</h2><p>Drag parts in. Drag them out to remove.</p></div><span class="mg-ball-key" title="Actual marble size in the editor"><i></i> Marble</span></header>
  <nav class="mg-tabs" aria-label="Modules" ${moduleCount===1?'hidden':''}>${modules.map((_,i)=>`<button type="button" data-tab="${i}">Module ${i+1}<span></span></button>`).join('')}</nav>
  <div class="mg-mode" role="group" aria-label="Edit gesture"><button type="button" data-mode="move" aria-pressed="true"><span aria-hidden="true">&#10021;</span> Drag</button><button type="button" data-mode="rotate" aria-pressed="false"><span aria-hidden="true">&#8635;</span> Rotate</button></div>
  <div class="mg-board-wrap"><svg class="mg-board" viewBox="0 0 ${W} ${H}" role="group" aria-label="Module layout" tabindex="0"></svg></div>
  <div class="mg-parts mg-parts-main" aria-label="Obstacle palette">${PRIMARY.map(inputHTML).join('')}</div>
  <div class="mg-parts mg-parts-shapes" aria-label="Shape variants">${SHAPE_TOOLS.map(inputHTML).join('')}</div>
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
 for(const y of [0,H-DIVIDER_CLEARANCE])shape(marks,'rect',{x:0,y,width:W,height:DIVIDER_CLEARANCE,fill:'#ffae58','fill-opacity':.13});
 for(const y of [DIVIDER_CLEARANCE,H-DIVIDER_CLEARANCE])shape(marks,'path',{d:`M0 ${y}H${W}`,stroke:'#fba545','stroke-opacity':.5,'stroke-width':5,'stroke-dasharray':'13 10'});
 for(const x of [3,W-3])shape(marks,'path',{d:`M${x} 0V${H}`,stroke:'#fff4d6','stroke-width':7});
 const parts=shape(board,'g',{}), effect=shape(board,'g',{'pointer-events':'none'}), nodes=new WeakMap();
 const float=svg('svg',{viewBox:'-70 -70 140 140','aria-hidden':'true'});float.classList.add('mg-floating');float.hidden=true;root.append(float);
 let tab=Math.max(0,locked.findIndex(v=>!v)),selected=-1,drag=null,pending=false,err='',queued=0,live=true,mode='move',ghost=null;
 const draft=()=>onDraft?.(modules.map(a=>a.map(o=>({...o}))));
 const list=()=>modules[tab];
 function pos(x,y){
  const rect=board.getBoundingClientRect();
  return {x:(x-rect.left)*W/rect.width,y:(y-rect.top)*H/rect.height};
 }
 const inside=({x,y})=>x>=0&&y>=0&&x<=W&&y<=H;
 function addAt(tool){
  const stack=list();
  for(const row of [H*.48,H*.31,H*.66,H*.22,H*.78]){
   for(const col of [.5,.27,.73,.16,.84]){
    const o=makePart(tool,W*col,row);
    if(!validateModule([...stack,o]).length)return o;
   }
  }
  return makePart(tool,W*.5,H*.5);
 }
 function select(i){selected=i;err='';schedule();}
 function changeTab(i){
  if(i===tab||drag||pending)return;
  tab=i;select(-1);
 }
 function schedule(){if(!queued&&live)queued=requestAnimationFrame(()=>{queued=0;render();});}
 function vanish(index){
  const o=list()[index], el=o&&nodes.get(o)?.g;
  if(!el||!el.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const clone=el.cloneNode(true);clone.removeAttribute('data-index');clone.classList.remove('mg-board-part');effect.append(clone);
  clone.animate([{opacity:.85},{opacity:0,filter:'brightness(1.8)'}],{duration:190,easing:'ease-out'}).finished.then(()=>clone.remove(),()=>clone.remove());
 }
 function partNode(o,i){
  const signature=[o.kind,o.size,o.value].join(':');
  let item=nodes.get(o);
  if(!item){
   const g=svg('g',{class:'mg-board-part'}),morph=shape(g,'g',{class:'mg-piece-motion'});
   item={g,morph};nodes.set(o,item);
  }
  const {g,morph}=item;
  if(item.signature!==signature){
   const first=item.signature==null;
   item.signature=signature;item.ref={x:o.x,y:o.y,rotation:o.rotation??0};
   morph.replaceChildren(obstacleNode(o));
   if(first)morph.classList.add('mg-part-in');
  }
  const r=item.ref;g.dataset.index=i;
  const transform=`translate(${o.x} ${o.y}) rotate(${((o.rotation??0)-r.rotation)*180/Math.PI}) translate(${-r.x} ${-r.y})`;
  if(g.getAttribute('transform')!==transform)g.setAttribute('transform',transform);
  return {g,morph};
 }
 function render(){
  const current=list(), checks=modules.map(a=>validateModule(a));
  const errors=checks[tab], invalid=new Set(errors.flatMap(v=>v.indices??[]));
  ghost?.remove();ghost=null;
  const expected=new Set();
  for(const [i,o] of current.entries()){
   const {g,morph}=partNode(o,i);
   expected.add(g);
   g.hidden=drag?.origin==='board'&&drag.index===i&&!!drag.out;
   if(g.hidden)g.setAttribute('display','none');else g.removeAttribute('display');
   morph.firstElementChild.classList.toggle('mg-invalid',invalid.has(i));
   morph.firstElementChild.classList.toggle('mg-selected',i===selected);
   g.classList.toggle('mg-held',drag?.origin==='board'&&drag.index===i);
   if(g.parentNode!==parts)parts.append(g);
  }
  for(const g of [...parts.children])if(!expected.has(g))g.remove();
  if(drag?.origin==='palette'&&drag.moved&&!drag.out){
   const o=drag.o,[issue]=validateModule([...current,o]).filter(v=>v.indices?.includes(current.length));
   ghost=obstacleNode(o);ghost.classList.add('mg-ghost');if(issue)ghost.classList.add('mg-invalid');parts.append(ghost);
  }
  root.dataset.editMode=mode;
  root.querySelectorAll('[data-mode]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.mode===mode));b.disabled=locked[tab]||pending;});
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
   const [min,max,step]=sizeRange(o.kind);range.min=min;range.max=max;range.step=step;range.value=o.size;range.closest('label').hidden=isPinRow(o.kind);
   panel.querySelectorAll('[data-rotate]').forEach(b=>{b.hidden=isPinRow(o.kind);});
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
   drag={origin:'palette',tool:b.dataset.part,o:makePart(b.dataset.part,p.x,p.y),index:-1,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  }else{
   const i=Number(g.dataset.index),target=list()[i]; if(!target)return;
   drag={origin:'board',o:target,original:{x:target.x,y:target.y,rotation:target.rotation??0},rotate:mode==='rotate'&&!isPinRow(target.kind),angle:Math.atan2(p.y-target.y,p.x-target.x),centerDrag:Math.hypot(p.y-target.y,p.x-target.x)<R,index:i,id:e.pointerId,x:e.clientX,y:e.clientY,dx:target.x-p.x,dy:target.y-p.y,moved:false};
   select(i);
  }
  e.preventDefault();try{root.setPointerCapture?.(e.pointerId);}catch{}schedule();
 }
 function pointerMove(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.moved&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<5)return;
  drag.moved=true;
  const p=pos(e.clientX,e.clientY), inBoard=inside(p);
  if(drag.rotate){
   const angle=Math.atan2(p.y-drag.o.y,p.x-drag.o.x);
   drag.o.rotation=drag.original.rotation+(drag.centerDrag?(e.clientX-drag.x)*.023:angle-drag.angle);
   drag.out=false;schedule();return;
  }
  drag.out=!inBoard;
  drag.o.x=isPinRow(drag.o.kind)?W/2:p.x+(drag.dx??0);drag.o.y=p.y+(drag.dy??0);if(inBoard)snapWall(drag.o);
  if(!inBoard){
   float.replaceChildren(isPinRow(drag.o.kind)?pinGhost(drag.o.kind):obstacleNode({...drag.o,x:0,y:0}));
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
    list().push(d.moved?snapWall({...d.o,x:p.x,y:p.y}):addAt(d.tool));select(list().length-1);
   }
  }else if(d.moved&&!d.rotate){
   if(!inside(p)){vanish(d.index);list().splice(d.index,1);select(-1);}
   else {d.o.x=p.x+d.dx;d.o.y=p.y+d.dy;snapWall(d.o);}
  }
  draft();schedule();
 }
 function remove(){
  if(pending||locked[tab]||selected<0)return;
  vanish(selected);list().splice(selected,1);select(-1);draft();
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
  if(b.dataset.mode){mode=b.dataset.mode;schedule();return;}
  if(b.dataset.part!==undefined&&e.detail===0){
   list().push(addAt(b.dataset.part));select(list().length-1);draft();return;
  }
  if(b.hasAttribute('data-delete')){remove();return;}
  const o=list()[selected];
  if(o&&!isPinRow(o.kind)&&b.dataset.rotate){o.rotation=turn(o.rotation,Number(b.dataset.rotate));err='';draft();schedule();return;}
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
  const o=list()[selected];if(!o||isPinRow(o.kind)||pending||locked[tab])return;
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
   if(mode==='rotate'&&!isPinRow(o.kind))o.rotation=turn(o.rotation,x||y);else{if(!isPinRow(o.kind))o.x=clamp(o.x+x*step,0,W);o.y=clamp(o.y+y*step,0,H);snapWall(o);}e.preventDefault();draft();schedule();
  }else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();}
 });
 render();
 return ()=>{live=false;if(queued)cancelAnimationFrame(queued);root.remove();};
}


function makePart(tool,x,y){
 const {kind,rotation=0}=OPTIONS[tool]??{kind:tool};
 return {kind,x:isPinRow(kind)?W/2:x,y,size:DEFAULT_SIZE[kind],rotation,...(kind==='bonus'?{value:100}:{})};
}
function snapWall(o){
 if(isPinRow(o.kind)){o.x=W/2;o.rotation=0;return o;}
 let l=Infinity,r=-Infinity;
 if(o.kind==='spinner'){l=o.x-o.size-5;r=o.x+o.size+5;}
 else for(const s of geometry(o)){
   if(s.type==='circle'){l=Math.min(l,s.x-s.r);r=Math.max(r,s.x+s.r);}
   else{l=Math.min(l,s.ax-s.r,s.bx-s.r);r=Math.max(r,s.ax+s.r,s.bx+s.r);}
 }
 if(Math.abs(l)<7)o.x-=l;else if(Math.abs(W-r)<7)o.x+=W-r;
 return o;
}
function sizeRange(kind){return [...(SIZE_LIMITS[kind]??[1,1]),1];}
function turn(r=0,d){return (r+d*Math.PI/12+4*Math.PI)%(2*Math.PI);}
function bonusText(o){return o.value===2?'×2':'+100';}

function pinGhost(kind){
 const g=svg('g',{fill:'#fff0cd'});
 const count=kind==='offsetPins'?7:8;
 for(let i=0;i<count;i++)shape(g,'circle',{cx:(i-(count-1)/2)*17,cy:0,r:5});
 return g;
}
export function obstacleNode(o,t=0){
 const g=svg('g',{class:'mg-obstacle',style:`--part-color:${TOOLS[o.kind]?.color??'#ffa75b'}`});
 const geoms=geometry(o,t),closed=SHAPES.has(o.kind);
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
 const visual=o.kind==='spinner'?shape(g,'g',{class:'mg-spinner-blades',style:`--pivot-x:${o.x}px;--pivot-y:${o.y}px`}):g;
 if(closed&&geoms.length>2){
  shape(g,'polygon',{points:geoms.map(s=>`${s.ax},${s.ay}`).join(' '),fill:'var(--part-color)',class:'mg-piece'});
 }
 for(const s of geoms){
  if(s.type==='circle'){
   shape(visual,'circle',{cx:s.x,cy:s.y,r:s.r,fill:'var(--part-color)',stroke:'#fff1ca','stroke-width':isPinRow(o.kind)?1.4:3,class:'mg-piece'});
   if(o.kind==='bumper'){
    shape(g,'circle',{cx:s.x,cy:s.y,r:s.r*.85,fill:'none',stroke:'#fff4db','stroke-width':2.6,opacity:'.88'});
    shape(g,'circle',{cx:s.x,cy:s.y,r:s.r*.63,fill:'#45131c',stroke:'#a83932','stroke-width':3});
    shape(g,'circle',{cx:s.x,cy:s.y,r:s.r*.36,fill:'#f87f52',opacity:'.65',class:'mg-bumper-core'});
    shape(g,'circle',{cx:s.x-s.r*.22,cy:s.y-s.r*.25,r:s.r*.14,fill:'#fff5d9',opacity:'.69'});
   }
  }else{
   shape(visual,'line',{x1:s.ax,y1:s.ay,x2:s.bx,y2:s.by,stroke:closed?'#fff1ca':'var(--part-color)','stroke-width':Math.max(s.r*2,2),'stroke-linecap':'round',class:'mg-piece'});
  }
 }
 if(o.kind==='spinner')shape(g,'circle',{cx:o.x,cy:o.y,r:8,fill:'#fff4dc',stroke:'#9e3b1c','stroke-width':3});
 if(o.kind==='bonus'){
  const value=shape(g,'text',{x:o.x,y:o.y,'text-anchor':'middle','dominant-baseline':'central',fill:'#fff0af','font-size':21,'font-weight':900});value.textContent=bonusText(o);
 }
 if(!isPinRow(o.kind)&&o.kind!=='bumper')shape(g,'circle',{cx:o.x,cy:o.y,r:Math.max(25,Math.min(130,Math.hypot(bounds.r-bounds.l,bounds.b-bounds.t)*.52)),fill:'none',class:'mg-rotate-guide','pointer-events':'none'});
 shape(g,'rect',{...hitRect,class:'mg-obstacle-outline',fill:'none','pointer-events':'none'});
 return g;
}
