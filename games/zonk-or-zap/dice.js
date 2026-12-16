import * as T from './vendor/three.module.js';
import {World,Body,Box,Vec3,Quaternion,SAPBroadphase,Material,ContactMaterial} from './vendor/cannon-es.js';
const axes=[new Vec3(1,0,0),new Vec3(-1,0,0),new Vec3(0,1,0),new Vec3(0,-1,0),new Vec3(0,0,1),new Vec3(0,0,-1)];
const pips=[[],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[-1,1],[1,-1],[1,1]],[[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]];
function material(d,color){
 const c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d');
 x.fillStyle=color;x.fillRect(0,0,96,96);x.strokeStyle='#fcf3de';x.lineWidth=6;x.strokeRect(3,3,90,90);
 for(const [a,b] of pips[d]){x.beginPath();x.arc(48+23*a,48+23*b,6.5,0,Math.PI*2);x.fillStyle=d===1?'#9b2944':'#241732';x.fill()}
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshStandardMaterial({map,roughness:.36});
}
export function stage(el){
 let renderer;try{renderer=new T.WebGLRenderer({antialias:true,alpha:true})}catch{return null}
 const scene=new T.Scene();const camera=new T.PerspectiveCamera(38,1,.1,100);camera.position.set(0,10,10.8);camera.lookAt(0,0,0);
 scene.add(new T.HemisphereLight(0xffefde,0x6a54a4,2.25));
 const key=new T.DirectionalLight(0xffdfb6,2.4);key.position.set(-4,9,5);scene.add(key);
 const rim=new T.DirectionalLight(0xa77aff,1.2);rim.position.set(5,4,-7);scene.add(rim);
 const floor=new T.Mesh(new T.BoxGeometry(10,.25,6.3),new T.MeshStandardMaterial({color:0x163b37,roughness:.91}));floor.position.y=-.16;scene.add(floor);
 const railMat=new T.MeshStandardMaterial({color:0x513366,metalness:.54,roughness:.4});
 for(const [x,z,w,h] of [[-5.1,0,.25,6.55],[5.1,0,.25,6.55],[0,-3.28,10.45,.25],[0,3.28,10.45,.25]]){
  const rail=new T.Mesh(new T.BoxGeometry(w,.45,h),railMat);rail.position.set(x,.12,z);scene.add(rail);
 }
 const geo=new T.BoxGeometry(.94,.94,.94);const colors=new Map(), getFaces=color=>{if(!colors.has(color))colors.set(color,Array.from({length:6},(_,i)=>material(i+1,color)));return colors.get(color)};const faces=getFaces('#eee4cb');
 const meshes=Array.from({length:6},()=>{const m=new T.Mesh(geo,faces);scene.add(m);m.visible=false;return m});
 const shadows=meshes.map(()=>{const m=new T.Mesh(new T.CircleGeometry(.6,24),new T.MeshBasicMaterial({color:0x061819,transparent:true,opacity:.37,depthWrite:false}));m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);return m});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));el.append(renderer.domElement);
 function frame(){renderer.render(scene,camera)}
 function fit(){
  const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.zoom=Math.min(1.16,Math.max(.52,camera.aspect*.77));camera.updateProjectionMatrix();frame();
 }
 const ro=new ResizeObserver(fit);ro.observe(el);fit();
 let animation=0;
 function toss(values,color){
  const faces=getFaces(color||'#eee4cb');
  cancelAnimationFrame(animation);
  const world=new World({gravity:new Vec3(0,-17,0)});world.broadphase=new SAPBroadphase(world);world.solver.iterations=8;
  const diceMat=new Material('dice'),table=new Material('felt');
  world.addContactMaterial(new ContactMaterial(diceMat,table,{friction:.41,restitution:.35}));
  world.addContactMaterial(new ContactMaterial(diceMat,diceMat,{friction:.18,restitution:.31}));
  function wall(x,y,z,bx,by,bz){const b=new Body({mass:0,material:table,shape:new Box(new Vec3(bx,by,bz)),position:new Vec3(x,y,z)});world.addBody(b)}
  wall(0,-.28,0,5,.28,3.2);wall(-5.1,.6,0,.2,.7,3.3);wall(5.1,.6,0,.2,.7,3.3);wall(0,.6,3.25,5.25,.7,.2);wall(0,.6,-3.25,5.25,.7,.2);
  const r=(a,b)=>a+(b-a)*Math.random();
  const dice=values.map((_,i)=>{
   const b=new Body({mass:1,material:diceMat,shape:new Box(new Vec3(.47,.47,.47)),position:new Vec3((i-(values.length-1)/2)*1.25,r(2.6,4),r(-2.2,-.8)),linearDamping:.22,angularDamping:.37,allowSleep:true,sleepSpeedLimit:.22,sleepTimeLimit:.22});
   b.quaternion.setFromEuler(r(0,3),r(0,3),r(0,3));b.velocity.set(r(-1.8,1.8),r(-1,1),r(1.5,3.6));b.angularVelocity.set(r(-13,13),r(-11,11),r(-13,13));world.addBody(b);return b;
  });
  const frames=[];for(let n=0;n<214;n++){world.step(1/90);if(n%2===0||n===213)frames.push(dice.map(b=>[b.position.x,b.position.y,b.position.z,b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w]))}
  // Choose the printed sides before playback from the physically simulated landing.
  // The server owns the random result, while every bounce and rotation comes from the rigid-body solver.
  dice.forEach((b,i)=>{
   const order=axes.map(a=>b.quaternion.vmult(a).y);
   const top=order.indexOf(Math.max(...order)),opposite=top^1;
   const v=values[i],rest=[1,2,3,4,5,6].filter(x=>x!==v&&x!==7-v);const mats=[];
   for(let k=0;k<6;k+=2){if(k===Math.min(top,opposite)){mats[top]=faces[v-1];mats[opposite]=faces[6-v];continue}
    const a=rest.shift();mats[k]=faces[a-1];mats[k+1]=faces[6-a];rest.splice(rest.indexOf(7-a),1)}
   meshes[i].material=mats;
  });
  meshes.forEach((m,i)=>{m.visible=i<dice.length;shadows[i].visible=m.visible});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const from=performance.now();
  const q=new T.Quaternion();
  function draw(t){
   const at=reduced?frames.length-1:Math.min(frames.length-1,Math.max(0,(t-from)*.060));
   const ix=Math.floor(at),blend=at-ix,lo=frames[ix],hi=frames[Math.min(ix+1,frames.length-1)];
   dice.forEach((_,i)=>{const a=lo[i],b=hi[i],m=meshes[i];m.position.set(a[0]+(b[0]-a[0])*blend,a[1]+(b[1]-a[1])*blend,a[2]+(b[2]-a[2])*blend);m.quaternion.set(...a.slice(3)).slerp(q.set(...b.slice(3)),blend);shadows[i].position.set(m.position.x,.005,m.position.z)});
   frame();if(at<frames.length-1)animation=requestAnimationFrame(draw);
  }
  draw(from);return reduced?0:1800;
 }
 return {toss,clear(){cancelAnimationFrame(animation);meshes.forEach(m=>m.visible=false);shadows.forEach(m=>m.visible=false);frame()},dispose(){cancelAnimationFrame(animation);ro.disconnect();renderer.dispose()}};
}
