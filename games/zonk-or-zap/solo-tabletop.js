import {soloTones as tones} from './feedback.js';
import * as T from './vendor/three.module.js';
import {World,Body,Box,Vec3,Material,ContactMaterial} from './vendor/cannon-es.js';

export const SEATS={you:[0,4.15],cpu1:[-7.35,-3.2],cpu2:[7.35,-3.2]};
const PIPS=[[],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[-1,1],[1,-1],[1,1]],[[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]];
const normals=[new Vec3(1,0,0),new Vec3(-1,0,0),new Vec3(0,1,0),new Vec3(0,-1,0),new Vec3(0,0,1),new Vec3(0,0,-1)];
const step=1/90, duration=1350;
const ease=x=>x*x*(3-2*x);
function faces(color){
 return Array.from({length:6},(_,i)=>{
  const c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,96,96);g.addColorStop(0,color);g.addColorStop(1,color);x.fillStyle=g;x.fillRect(0,0,96,96);
  x.strokeStyle='rgba(58,26,44,.13)';x.lineWidth=3;x.strokeRect(5,5,86,86);
  for(const [a,b] of PIPS[i+1]){x.beginPath();x.arc(48+a*23,48+b*23,7,0,Math.PI*2);x.fillStyle=i===0?'#ad203c':'#1b1b2a';x.fill()}
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,roughness:.48});
 });
}
function materialOrder(b,value,mats){
 const heights=normals.map(n=>b.quaternion.vmult(n).y), top=heights.indexOf(Math.max(...heights)), pair=top^1;
 const result=[], rest=[1,2,3,4,5,6].filter(n=>n!==value&&n!==7-value);
 for(let i=0;i<6;i+=2){
  if(i===Math.min(top,pair)){result[top]=mats[value-1];result[pair]=mats[6-value]}
  else{const v=rest.shift();result[i]=mats[v-1];result[i+1]=mats[6-v];rest.splice(rest.indexOf(7-v),1)}
 }
 return result;
}
function throwDice(id,values,materials){
 const w=new World({gravity:new Vec3(0,-19,0)});w.solver.iterations=8;
 const felt=new Material('felt'), dice=new Material('dice');w.addContactMaterial(new ContactMaterial(dice,felt,{friction:.48,restitution:.32}));w.addContactMaterial(new ContactMaterial(dice,dice,{friction:.18,restitution:.30}));
 const fixed=(x,y,z,a,b,c)=>w.addBody(new Body({mass:0,material:felt,shape:new Box(new Vec3(a,b,c)),position:new Vec3(x,y,z)}));
 fixed(0,-.25,0,9.1,.25,5.2);fixed(-9.12,.46,0,.15,.65,5.3);fixed(9.12,.46,0,.15,.65,5.3);fixed(0,.46,-5.2,9.3,.65,.15);fixed(0,.46,5.2,9.3,.65,.15);
 const [sx,sz]=SEATS[id], home=id==='you', vx=home?0:(id==='cpu1'?1:-1), vz=home?-1:.52;
 const bodies=values.map((_,i)=>{
  const spread=(i-(values.length-1)/2)*(home?.86:.73);
  const b=new Body({mass:1,material:dice,shape:new Box(new Vec3(.34,.34,.34)),position:new Vec3(sx+(home?spread:0),1.45+(i%2)*.44,sz+(home?0:spread)),linearDamping:.39,angularDamping:.45});
  b.quaternion.setFromEuler(.3+Math.random()*3,.3+Math.random()*3,.3+Math.random()*3);
  b.velocity.set(vx*3.5+(Math.random()-.5)*.49,.8-Math.random()*1.4,vz*3.7+(Math.random()-.5)*.6);
  b.angularVelocity.set(Math.random()*13-6,Math.random()*13-6,Math.random()*13-6);
  w.addBody(b);return b;
 });
 const samples=[];
 for(let n=0;n<240;n++){
  w.step(step);
  if(n%2===0||n===239)samples.push(bodies.map(b=>[b.position.x,b.position.y,b.position.z,b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w]));
 }
 // Settle human dice into non-overlapping positions along the near edge.
 // Keep the physical tumble, then ease into the resting spots so every die
 // can be read and clicked even when the physics landed them in a cluster.
 if(home){
  const last=samples.at(-1);
  const sorted=last.map((p,i)=>({i,x:p[0]})).sort((a,b)=>a.x-b.x);
  const gap=1.16, edge=3.45, z=2.25;
  const xs=sorted.map((o,i)=>Math.min(edge-(sorted.length-1-i)*gap,Math.max(-edge+i*gap,o.x)));
  for(let i=1;i<xs.length;i++)xs[i]=Math.max(xs[i],xs[i-1]+gap);
  for(let n=0;n<=15;n++){
   const t=ease(n/15);
   const next=last.map(p=>p.slice());
   for(let j=0;j<sorted.length;j++){
    const p=next[sorted[j].i];
    p[0]+=t*(xs[j]-p[0]);
    p[2]+=t*(T.MathUtils.clamp(p[2],z-.35,z+.35)-p[2]);
   }
   samples.push(next);
  }
 }
 return {samples,faces:bodies.map((b,i)=>materialOrder(b,values[i],materials))};
}
export function tabletop(el,overlays){
 let renderer;try{renderer=new T.WebGLRenderer({antialias:true,alpha:true})}catch{return null}
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.domElement.className='solo-canvas';el.prepend(renderer.domElement);
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.1,90);
 scene.add(new T.HemisphereLight(0xffecd9,0x45586b,2));
 for(const [x,y,z,color,power] of [[-4,10,4,0xffe3c0,2.5],[7,5,-7,0xb2caff,1.2]]){
  const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);
 }
 const wood=new T.MeshStandardMaterial({color:0x3a1916,roughness:.48,metalness:.05});
 const brass=new T.MeshStandardMaterial({color:0xa8753b,roughness:.31,metalness:.48});
 const felt=document.createElement('canvas');felt.width=felt.height=128;
 const tex=felt.getContext('2d'), im=tex.createImageData(128,128);let seed=112;
 for(let i=0;i<im.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;let t=seed%17;im.data.set([11+t,47+t,40+t,255],i);}
 tex.putImageData(im,0,0);const map=new T.CanvasTexture(felt);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(10,6);
 const surface=new T.MeshStandardMaterial({map,roughness:.96});
 function block(w,h,d,x,y,z,mat){const o=new T.Mesh(new T.BoxGeometry(w,h,d),mat);o.position.set(x,y,z);scene.add(o)}
 block(19,.62,11.2,0,-.34,0,wood);block(18.12,.15,10.3,0,-.08,0,surface);
 for(const sign of [-1,1]){
  block(19,.32,.32,0,.03,sign*5.29,wood);block(.32,.32,10.45,sign*9.19,.03,0,wood);
  block(18.41,.022,.049,0,.1,sign*5.11,brass);block(.049,.022,10.29,sign*9.08,.1,0,brass);
 }
 const geo=new T.BoxGeometry(.68,.68,.68);
 const disk=new T.CircleGeometry(.46,24), shade=new T.MeshBasicMaterial({color:0x071713,transparent:true,opacity:.36,depthWrite:false});
 const aura=new T.RingGeometry(.40,.47,28), glow=new T.MeshBasicMaterial({color:0xffca71,transparent:true,opacity:.92,depthWrite:false,side:T.DoubleSide});
 const seats=new Map(Object.entries(SEATS).map(([id])=>[id,{mats:faces(tones[id]),track:null,selected:new Set(),held:[],spent:new Set(),clearOnRoll:false,objects:Array.from({length:6},()=>{
  const m=new T.Mesh(geo),s=new T.Mesh(disk,shade),g=new T.Mesh(aura,glow);s.rotation.x=g.rotation.x=-Math.PI/2;scene.add(m,s,g);m.visible=s.visible=g.visible=false;return {m,s,g};
 })}]));
 // Stacks are actual table objects. Shared chip geometry and artwork keep updates cheap.
 const tokenImg=new T.TextureLoader().load('./ZapTokenFront.png',()=>schedule());
 tokenImg.colorSpace=T.SRGBColorSpace;
 const tokenGeo=new T.CylinderGeometry(.268,.268,.072,28),tokenEdge=new T.MeshStandardMaterial({color:0x8a5a21,metalness:.48,roughness:.4});
 const tokenTop=new T.MeshStandardMaterial({map:tokenImg,color:0xffffff,transparent:true,roughness:.57});
 const tokenUsed=new T.MeshStandardMaterial({map:tokenImg,color:0x777183,transparent:true,roughness:.68});
 const createToken=()=>{const m=new T.Mesh(tokenGeo,[tokenEdge,tokenTop,tokenEdge]);scene.add(m);return m};
 const chipPiles=new Map(),middle=createToken();middle.position.set(0,.05,-.32);
 const chipSpots={you:[2.55,4.35],cpu1:[-7.40,-4.17],cpu2:[7.40,-4.17]};
 const target=new T.Vector3(),center=new T.Vector3(), pos=new T.Vector3(),q=new T.Quaternion();const pointer=new T.Vector2(), ray=new T.Raycaster();let wide=1,focus=false,raf=0,last=0;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function project(v){v.project(camera);return {x:(v.x+1)*.5*el.clientWidth,y:(1-v.y)*.5*el.clientHeight};}
 function paint(now){
  raf=0;const dt=Math.min(50,Math.max(1,now-(last||now-16)));last=now;
  const aim=focus?0:1;wide=reduced?aim:wide+(aim-wide)*(1-Math.exp(-dt/130));
  if(Math.abs(wide-aim)<.004)wide=aim;
  const fullFit=Math.max(1,1.36/camera.aspect),closeFit=Math.max(1,.78/camera.aspect),t=ease(wide);
  const y=T.MathUtils.lerp(8.1*closeFit,19.5*fullFit,t), z=T.MathUtils.lerp(7.7*closeFit,10.3*fullFit,t);
  target.set(0,0,T.MathUtils.lerp(1.65,0,t));camera.position.set(0,y,target.z+z);camera.lookAt(target);camera.updateMatrixWorld();
  let moving=wide!==aim;
  for(const [id,seat] of seats){
   const {track,objects,selected,held}=seat, point=SEATS[id];
   for(const card of held){const t=reduced?1:Math.min(1,(now-card.start)/370);card.mesh.position.lerpVectors(card.from,card.to,ease(t));card.mesh.position.y+=Math.sin(t*Math.PI)*.23;card.mesh.quaternion.slerpQuaternions(card.rotation,card.target,ease(t));moving||=t<1;}
   const xy=project(pos.set(point[0],.22,point[1]));
   overlays.seat(id,xy);
   if(!track)continue;
   const p=reduced?1:Math.min(1,(now-track.start)/duration);
   moving||=p<1;
   const at=Math.max(0,p)*(track.samples.length-1), i=Math.floor(at), b=at-i, low=track.samples[i],high=track.samples[Math.min(i+1,track.samples.length-1)];
   for(let k=0;k<track.length;k++){
    const {m,s,g}=objects[k];if(seat.spent.has(k)){m.visible=s.visible=g.visible=false;continue;}
    const l=low[k],r=high[k],raised=selected.has(k)?0.18:0;
    m.position.set(T.MathUtils.lerp(l[0],r[0],b),T.MathUtils.lerp(l[1],r[1],b)+raised,T.MathUtils.lerp(l[2],r[2],b));
    m.quaternion.set(l[3],l[4],l[5],l[6]).slerp(q.set(r[3],r[4],r[5],r[6]),b);
    s.position.set(m.position.x,.009,m.position.z);g.position.set(m.position.x,.013,m.position.z);g.visible=selected.has(k);
    if(id==='you'){
     center.copy(m.position);const a=project(center), b=project(pos.copy(m.position).addScalar(.36));
     overlays.die(k,a,Math.max(38,Math.min(100,Math.abs(b.x-a.x)*2.3)));
    }
   }
   const visible=objects.slice(0,track.length).filter((o,k)=>!seat.spent.has(k));
   center.set(0,0,0);for(const o of visible)center.add(o.m.position);
   if(visible.length){center.multiplyScalar(1/visible.length);center.y+=.28;overlays.caption?.(id,project(center));}
  }
  renderer.render(scene,camera);if(moving)schedule();
 }
 function schedule(){if(!raf)raf=requestAnimationFrame(paint)}
 function fit(){const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();schedule()}
 new ResizeObserver(fit).observe(el);fit();
 return {
  chips(players,extra){
   let change=middle.visible!==extra;middle.visible=extra;
   for(const p of players){
    let tokens=chipPiles.get(p.id);
    if(!tokens){tokens=[];chipPiles.set(p.id,tokens);}
    while(tokens.length<p.chips){tokens.push(createToken());change=true;}
    let j=0;
    for(const token of tokens){
     const [x,z]=chipSpots[p.id],visible=j<p.chips,material=j<p.readyChips?tokenTop:tokenUsed;
     change||=token.visible!==visible||token.material[1]!==material;
     token.visible=visible;token.material[1]=material;token.position.set(x+(j%5)*.38,.049+Math.floor(j/5)*.076,z+(j%2)*.10);j++;
    }
   }
   if(change)schedule();
  },
  focus(value){if(focus!==value){focus=value;schedule()}},
  toss(id,values){const s=seats.get(id);if(!s)return 0;if(s.clearOnRoll){for(const h of s.held)scene.remove(h.mesh);s.held.length=0;s.clearOnRoll=false;}s.spent.clear();const t=throwDice(id,values,s.mats);s.selected.clear();s.track={samples:t.samples,length:values.length,start:performance.now()};s.objects.forEach((o,i)=>{o.m.visible=o.s.visible=i<values.length;o.g.visible=false;if(i<values.length)o.m.material=t.faces[i]});schedule();return reduced?0:duration},
  pick(x,y){
   const seat=seats.get('you');if(!seat.track)return -1;
   pointer.set(x/el.clientWidth*2-1,1-y/el.clientHeight*2);
   ray.setFromCamera(pointer,camera);
   const hit=ray.intersectObjects(seat.objects.slice(0,seat.track.length).map(o=>o.m),false)[0];
   return hit?seat.objects.findIndex(o=>o.m===hit.object):-1;
  },
  keep(id,indices,hot){
   const seat=seats.get(id);if(!seat?.track)return;
   seat.clearOnRoll=hot;
   for(const index of indices){
    const a=seat.objects[index];if(!a||seat.spent.has(index))continue;
    seat.spent.add(index);a.s.visible=a.g.visible=a.m.visible=false;
    const mesh=new T.Mesh(geo,a.m.material),from=a.m.position.clone(),j=seat.held.length;
    const to=id==='you'?new T.Vector3(-4.6+j*.65,.36,4.02):new T.Vector3(id==='cpu1'?-5.9:5.9,.36,-4.8+j*.67);
    const target=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),id==='you'?0:Math.PI/2);
    mesh.scale.setScalar(.82);mesh.position.copy(from);mesh.quaternion.copy(a.m.quaternion);
    scene.add(mesh);seat.held.push({mesh,from,to,target,rotation:a.m.quaternion.clone(),start:performance.now()});
   }
   schedule();
  },
  selected(set){seats.get('you').selected=new Set(set);schedule()},
  clear(){for(const s of seats.values()){s.track=null;s.selected.clear();s.spent.clear();s.clearOnRoll=false;for(const h of s.held)scene.remove(h.mesh);s.held.length=0;for(const o of s.objects)o.m.visible=o.s.visible=o.g.visible=false;}schedule()}
 };
}
