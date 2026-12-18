import * as T from './vendor/three.module.js';
import {Catalog,RADIUS} from './catalog.js?v=private-aim-1';

const pitch=new T.Quaternion(), up=new T.Vector3(0,1,0);
const mat=(color,roughness=.48,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const plane=(w,h,material)=>new T.Mesh(new T.PlaneGeometry(w,h),material);
const block=(w,h,d,m)=>new T.Mesh(new T.BoxGeometry(w,h,d),m);
const tube=(top,bottom,h,m)=>new T.Mesh(new T.CylinderGeometry(top,bottom,h,48),m);
function child(group,mesh,x=0,y=0,z=0){mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh}
function meshFor(part,material){
 if(part.shape==='box')return block(...part.size,material);
 if(part.shape==='sphere')return new T.Mesh(new T.SphereGeometry(part.size[0],32,22),material);
 return tube(...part.size,material);
}
function item(key,ghost){
 const c=Catalog[key],g=new T.Group(),dark=mat('#1d2d3e'),light=mat('#e5e5c6'),base=mat(c.base);
 const shades={base,dark,light};
 for(const p of c.parts)child(g,meshFor(p,shades[p.paint]||base),...p.offset);
 if(key==='parcel'){
  const tape=mat('#ffcf85');
  child(g,block(.25,.011,1.09,tape),0,.33);
  child(g,block(.25,.65,.012,tape),0,0,.549);
  child(g,block(.35,.011,.24,light),.38,.33,.22);
 }
 if(key==='pizza'){
  const red=mat('#b93a3b'),green=mat('#438052');
  const logo=tube(.32,.32,.018,red);
  child(g,logo,0,.144);
  for(let i=0;i<6;i++){
   const pepper=tube(.048,.048,.009,green),a=i*Math.PI/3;
   child(g,pepper,Math.sin(a)*.21,.157,Math.cos(a)*.21);
  }
 }
 if(key==='book'){
  child(g,block(1.19,.08,1.53,light),.016,0,0);
  child(g,block(.08,.012,1.32,mat('#ffc676')),-.4,.167,0);
  child(g,block(.56,.009,.24,mat('#ffc676')),0,.17,-.26);
 }
 if(key==='crate'){
  let plank=mat('#ac6944');
  for(let i=0;i<3;i++)child(g,block(1.19,.09,.012,plank),0,-.24+i*.23,.559);
  child(g,block(.18,.75,.015,light),-.46,0,.565).rotation.z=-.06;
  child(g,block(.18,.75,.015,light),.46,0,.565).rotation.z=.06;
 }
 if(key==='paint'){
  child(g,tube(.557,.557,.061,light),0,.48);
  child(g,tube(.565,.565,.25,light),0,-.04);
 }
 if(key==='pot')child(g,tube(.716,.706,.07,mat('#40332f')),0,.386);
 if(key==='microwave'){
  child(g,block(1.13,.66,.041,dark),-.18,.02,.495);
  child(g,block(.96,.51,.011,mat('#4f7182',.22,.25)),-.18,.026,.523);
  child(g,block(.18,.28,.014,mat('#57dbce')),.63,.15,.506);
  for(const y of [-.19,-.27])child(g,block(.19,.055,.012,dark),.63,y,.509);
 }
 if(key==='spool'){
  for(let i=-4;i<=4;i++)child(g,tube(.325,.325,.061,mat('#202b3b')),0,i*.076);
 }
 if(key==='bowling'){
  for(const [x,y,z] of [[.10,.426,.42],[-.085,.47,.36],[.13,.545,.244]])child(g,new T.Mesh(new T.SphereGeometry(.083,14,10),dark),x,y,z);
 }
 if(key==='cone'){
  child(g,tube(.202,.264,.14,light),0,.236);
  child(g,tube(.32,.374,.13,light),0,-.083);
 }
 if(key==='chair'){
  const holes=mat('#3f752b');
  for(let i=-2;i<=2;i++)child(g,block(.085,.72,.008,holes),i*.17,.42,.422);
 }
 if(ghost){
  g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;o.material=new T.MeshStandardMaterial({color:c.base,emissive:c.base,emissiveIntensity:.18,transparent:true,opacity:.43,depthWrite:false,roughness:.6});}});
 }
 return g;
}

export class Stage{
 constructor(canvas,{controller=false}={}){
  this.controller=controller; this.active=!controller;
  this.scene=new T.Scene();
  this.scene.fog=new T.FogExp2('#101825',.036);
  this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:controller?'low-power':'high-performance'});
  this.renderer.shadowMap.enabled=!controller;
  this.renderer.shadowMap.type=T.PCFSoftShadowMap;
  this.renderer.toneMapping=T.ACESFilmicToneMapping;
  this.renderer.toneMappingExposure=1.53;
  this.camera=new T.PerspectiveCamera(42,1,.3,80);
  this.scene.add(new T.HemisphereLight('#d7f5ff','#594270',1.75));
  const key=new T.DirectionalLight('#ffe7c3',2.5);
  key.position.set(-4,11,5);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-7,right:7,top:8,bottom:-8,near:.3,far:30});
  key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.00025;this.scene.add(key);
  const rim=new T.DirectionalLight('#73f1e1',2.5);rim.position.set(4,3,-5);this.scene.add(rim);
  const ground=plane(100,100,mat('#152132'));ground.rotation.x=-Math.PI/2;
  child(this.scene,ground,0,-2.2);
  child(this.scene,tube(RADIUS-.02,RADIUS-.15,.42,mat('#232f49',.37,.25)),0,-.223);
  child(this.scene,tube(RADIUS,RADIUS,.04,mat('#213546',.65)),0,-.022);
  child(this.scene,tube(2.86,3.23,.64,mat('#24334d',.42,.22)),0,-.70);
  child(this.scene,tube(2.05,2.40,.36,mat('#182641',.7)),0,-1.12);
  this.glow=new T.MeshBasicMaterial({color:'#53f2d7',transparent:true,opacity:.94});
  let outline=new T.Mesh(new T.TorusGeometry(RADIUS-.035,.051,16,120),this.glow);outline.rotation.x=-Math.PI/2;
  child(this.scene,outline,0,.024);
  for(let j=0;j<40;j++){
   const a=j/40*Math.PI*2;
   const dash=block(j%5===0?.045:.025,.008,j%5===0?.17:.09,new T.MeshBasicMaterial({color:j%5===0?'#84acb2':'#3c6372'}));
   dash.rotation.y=a;
   child(this.scene,dash,3.46*Math.sin(a),.009,3.46*Math.cos(a));
  }
  for(const x of [-1,1])for(const z of [-1,1]){
   const pill=boxLine(.027,.03,.22,'#426d79');child(this.scene,pill,x*.21,.008,z*.13);
  }
  this.cursor=new T.Mesh(new T.TorusGeometry(.29,.022,12,40),new T.MeshBasicMaterial({color:'#ffd479'}));this.cursor.rotation.x=-Math.PI/2;
  this.scene.add(this.cursor);
  this.cursor.visible=false;
  this.stars=[];
  for(let i=0;i<38;i++){
   const angle=i*2.39996,r=6+(i%9)*.81,h=-1.9+(i%10)*.68;
   const star=new T.Mesh(new T.SphereGeometry(.028+(i%3)*.009,7,5),new T.MeshBasicMaterial({color:i%4===0?'#ffac74':'#538b9e',transparent:true,opacity:.36}));
   star.position.set(Math.sin(angle)*r,h,Math.cos(angle)*r);this.scene.add(star);this.stars.push(star);
  }
  this.particles=[];this.nodes=new Map();this.focusY=.75;this.last=performance.now();this.ghost=null;this.contrast=0;
  this.reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.resize=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;this.renderer.setPixelRatio(Math.min(devicePixelRatio,this.controller?1.35:1.75));this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();};
  this.observer=new ResizeObserver(this.resize);this.observer.observe(canvas);this.resize();
  this.render=this.render.bind(this);if(this.active)this.frame=requestAnimationFrame(this.render);
 }
 setActive(active){
  if(active===this.active)return;
  this.active=active;
  if(active){
   this.resize();this.last=performance.now();this.frame=requestAnimationFrame(this.render);
  }else cancelAnimationFrame(this.frame);
 }
 close(){
  cancelAnimationFrame(this.frame);this.observer.disconnect();
  this.scene.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose()});this.renderer.dispose();
 }
 update(state,{showGhost=false,pose}={}){
  const present=new Set();
  for(const o of state.objects){
   present.add(o.id);let node=this.nodes.get(o.id);
   if(!node){
    const g=item(o.key,false);g.position.fromArray(o.p);g.quaternion.fromArray(o.q);this.scene.add(g);
    node={g,p:new T.Vector3(),q:new T.Quaternion()};this.nodes.set(o.id,node);
   }
   node.p.fromArray(o.p);node.q.fromArray(o.q);
  }
  for(const [id,n] of this.nodes)if(!present.has(id)){this.scene.remove(n.g);disposeGroup(n.g);this.nodes.delete(id);}
  this.top=Math.max(.5,...state.objects.map(o=>o.p[1]),this.controller&&state.phase==='aim'?(state.spawnY??0):0);
  this.renderer.domElement.dataset.ghost=showGhost&&state.phase==='aim'&&state.pick?'owner':'none';
  if(showGhost&&state.phase==='aim'&&state.pick){
   if(this.ghostKey!==state.pick.key){
    if(this.ghost){this.scene.remove(this.ghost);disposeGroup(this.ghost);}
    this.ghost=item(state.pick.key,true);this.ghostKey=state.pick.key;this.scene.add(this.ghost);
   }
   this.ghost.visible=this.cursor.visible=true;
   this.aim(pose,state.spawnY);
  }else{
   this.cursor.visible=false;
   if(this.ghost){this.scene.remove(this.ghost);disposeGroup(this.ghost);this.ghost=null;this.ghostKey=null;}
  }
 }
 aim(p,y){
  if(!this.ghost)return;
  this.cursor.position.set(p[0],.045,p[1]);
  this.ghost.position.set(p[0],y??this.ghost.position.y,p[1]);
  this.ghost.quaternion.copy(pitch.setFromAxisAngle(up,p[2]));
 }
 burst(spill){
  this.flash=spill?'#ff5c62':'#54ffd0';this.contrast=1;
  if(this.reduce)return;
  for(let i=0;i<30;i++){
   let a=i*2.39996,r=3.58+(i%4)*.035;
   let p=new T.Mesh(new T.SphereGeometry(i%5?.042:.075,7,5),new T.MeshBasicMaterial({color:i%3?this.flash:'#ffeece',transparent:true}));
   p.position.set(Math.sin(a)*r,.05,Math.cos(a)*r);
   const vel=new T.Vector3(Math.sin(a)*(1+(i%6)*.24),1.2+(i%9)*.26,Math.cos(a)*(1+(i%6)*.24));
   this.scene.add(p);this.particles.push({p,vel,t:1.1+(i%4)*.18});
  }
 }
 render(now){
  if(this.controller&&now-this.last<30){this.frame=requestAnimationFrame(this.render);return;}
  const dt=Math.min(.055,(now-this.last)/1000);this.last=now;
  const t=1-Math.exp(-dt*22);
  for(const n of this.nodes.values()){n.g.position.lerp(n.p,t);n.g.quaternion.slerp(n.q,t);}
  this.contrast=Math.max(0,this.contrast-dt*1.4);
  this.glow.color.set('#53f2d7').lerp(new T.Color(this.flash||'#53f2d7'),this.contrast);
  if(this.contrast)this.glow.opacity=.62+this.contrast*.35;
  this.particles=this.particles.filter(o=>{
   o.t-=dt;if(o.t<=0){this.scene.remove(o.p);disposeGroup(o.p);return false;}
   o.p.position.addScaledVector(o.vel,dt);o.vel.y-=dt*4.2;o.p.material.opacity=Math.min(1,o.t*1.7);return true;
  });
  const f=Math.max(.4,(this.top||.5)*(this.controller ? .48 : .42));
  this.focusY+= (f-this.focusY)*Math.min(1,dt*3.8);
  const base=this.controller?10.5:13.8;
  const distance=(base+(this.top||0)*.64)/Math.min(1,this.camera.aspect*.98);
  if(distance*2>this.camera.far){this.camera.far=Math.ceil(distance*3/20)*20;this.camera.updateProjectionMatrix();}
  this.camera.position.set(0,this.focusY+distance*.67,distance*.74);
  this.camera.lookAt(0,this.focusY,0);
  this.renderer.render(this.scene,this.camera);this.frame=requestAnimationFrame(this.render);
 }
}
function boxLine(w,h,d,color){return block(w,h,d,new T.MeshBasicMaterial({color}));}
function disposeGroup(g){const materials=new Set();g.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material)});for(const m of materials)m.dispose();}
