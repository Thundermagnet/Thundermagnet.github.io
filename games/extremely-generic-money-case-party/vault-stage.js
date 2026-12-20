
"use strict";
globalThis.VaultStage=(()=>{
const canvas=document.getElementById("vault-stage");
let gl;try{gl=canvas.getContext("webgl",{alpha:false,antialias:true,powerPreference:"low-power",preserveDrawingBuffer:false});}catch{}
if(!gl)return {set(){}};
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const vert="attribute vec3 p,n,c;attribute float e;uniform mat4 vp;uniform vec3 move;uniform float angle;varying vec3 w,N,C;varying float E;void main(){float s=sin(angle),q=cos(angle);vec3 a=vec3(q*p.x+s*p.z,p.y,-s*p.x+q*p.z);w=a+move;N=vec3(q*n.x+s*n.z,n.y,-s*n.x+q*n.z);C=c;E=e;gl_Position=vp*vec4(w,1.);}";
const frag="precision mediump float;varying vec3 w,N,C;varying float E;uniform vec3 eye,l1,l2,a1,a2,key;uniform float heat,mode;float cone(vec3 l,vec3 a){return smoothstep(.877,.985,dot(normalize(w-l),normalize(a-l)));}vec3 lamp(vec3 l,vec3 a,vec3 tint,vec3 no,vec3 v){vec3 d=normalize(l-w);float f=cone(l,a)*max(.0,dot(no,d));float spec=pow(max(.0,dot(normalize(d+v),no)),24.);float atten=1./(1.+dot(l-w,l-w)*.019);return tint*(f*2.5+spec*.85*cone(l,a))*atten;}void main(){vec3 no=normalize(N),v=normalize(eye-w);if(mode>0.5){float edge=pow(1.-abs(dot(no,v)),1.7);gl_FragColor=vec4(C,(.014+edge*.058)*heat);return;}vec3 L=vec3(.19,.20,.25)+max(.0,dot(no,normalize(vec3(-.3,.8,.7))))*vec3(.21,.21,.24)+lamp(l1,a1,vec3(1.,.62,.32),no,v)+lamp(l2,a2,key,no,v);vec3 rgb=C*(L+E*(.65+.33*heat));float floorMask=step(abs(w.y),.06)*step(.6,no.y);float floorGrid=pow(.5+.5*cos(w.x*6.283),31.)*.065+pow(.5+.5*cos(w.z*6.283),31.)*.05;rgb+=floorMask*(vec3(.35,.39,.43)*floorGrid+vec3(.35,.20,.08)*exp(-abs(w.x)*2.)*max(.0,1.-abs(w.z+3.)*.15));rgb=mix(vec3(.016,.019,.025),rgb,exp(-length(eye-w)*.031));gl_FragColor=vec4(pow(max(rgb,0.),vec3(.82)),1.);}";
function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vert));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(prog);
if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return {set(){}};
gl.useProgram(prog);
const un={};for(const k of ["vp","move","angle","eye","l1","l2","a1","a2","key","heat","mode"])un[k]=gl.getUniformLocation(prog,k);
const ats=["p","n","c","e"].map(k=>gl.getAttribLocation(prog,k));
const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mul=(a,s)=>a.map(x=>x*s), unit=a=>mul(a,1/(Math.hypot(...a)||1)), mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
function view(e,a){const z=unit(sub(e,a)),x=unit(cross([0,1,0],z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1];}
function perspective(f,aspect){const k=1/Math.tan(f/2);return [k/aspect,0,0,0,0,k,0,0,0,0,-1.005,-1,0,0,-.201,0];}
function product(a,b){const m=[];for(let i=0;i<4;i++)for(let j=0;j<4;j++){let r=0;for(let k=0;k<4;k++)r+=a[k*4+j]*b[i*4+k];m[i*4+j]=r;}return m;}
const gold=[.64,.43,.23],brass=[.47,.30,.14],black=[.063,.074,.082],dark=[.11,.12,.14],slate=[.16,.18,.23],silver=[.29,.33,.37],jade=[.09,.24,.23],white=[.92,.77,.51],ice=[.32,.69,.62],red=[.96,.24,.12];
function tri(out,a,b,c,col,e=0){const n=unit(cross(sub(b,a),sub(c,a)));for(const v of [a,b,c])out.push(...v,...n,...col,e);}
function quad(o,a,b,c,d,col,e){tri(o,a,b,c,col,e);tri(o,a,c,d,col,e);}
function box(o,x,y,z,w,h,d,col,e=0){
 const x0=x-w/2,x1=x+w/2,y0=y-h/2,y1=y+h/2,z0=z-d/2,z1=z+d/2;
 const a=[x0,y0,z0],b=[x1,y0,z0],c=[x1,y1,z0],d0=[x0,y1,z0],A=[x0,y0,z1],B=[x1,y0,z1],C=[x1,y1,z1],D=[x0,y1,z1];
 quad(o,A,B,C,D,col,e);quad(o,b,a,d0,c,col,e);quad(o,a,A,D,d0,col,e);quad(o,B,b,c,C,col,e);
 quad(o,D,C,c,d0,col,e);quad(o,a,b,B,A,col,e);
}
function round(o,x,y,z,r,inner,d,col,e=0,seg=64){
 for(let j=0;j<seg;j++){
  const a=j*2*Math.PI/seg,b=(j+1)*2*Math.PI/seg;
  const pt=(rr,t,k)=>[x+rr*Math.cos(t),y+rr*Math.sin(t),z+k];
  const A=pt(r,a,d/2),B=pt(r,b,d/2),C=pt(r,b,-d/2),D=pt(r,a,-d/2);
  if(inner){quad(o,pt(inner,a,d/2),A,B,pt(inner,b,d/2),col,e);quad(o,pt(inner,b,d/2),pt(inner,b,-d/2),pt(inner,a,-d/2),pt(inner,a,d/2),col,e);}
  else tri(o,[x,y,z+d/2],A,B,col,e);
  quad(o,A,D,C,B,col,e);
 }
}
function stick(o,x,y,z,len,width,theta,col,e=0){const start=o.length;box(o,0,0,0,len,width,width,col,e);for(let i=start;i<o.length;i+=10){const c=Math.cos(theta),s=Math.sin(theta);const a=o[i],b=o[i+1];o[i]=x+a*c-b*s;o[i+1]=y+a*s+b*c;o[i+2]+=z;const m=o[i+3],n=o[i+4];o[i+3]=m*c-n*s;o[i+4]=m*s+n*c;}}
function beam(o,src,target,r,col){
 const a=unit(sub(target,src)),u=unit(cross(a,[1,0,0])),v=cross(a,u);
 for(let i=0;i<24;i++){const at=t=>add(target,add(mul(u,r*Math.cos(t)),mul(v,r*Math.sin(t))));tri(o,src,at(i*Math.PI/12),at((i+1)*Math.PI/12),col,0);}
}
function mesh(d){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);return {b,n:d.length/10};}
const staticGeo=[], wheel=[], bankA=[], bankB=[], inner=[];
box(staticGeo,0,-.18,-1,32,.36,35,[.13,.15,.18]);
box(staticGeo,0,4.4,-10.8,30,9,.4,black);
for(let j=-6;j<=6;j++){
 const x=j*1.7;box(staticGeo,x,4.3,-10.5,1.63,8,.48,j%2===0?dark:black);
 if(Math.abs(j)>2){box(staticGeo,x-.75,4.6,-9.92,.05,6.4,.06,brass);box(staticGeo,x+.75,4.6,-9.92,.05,6.4,.06,brass);}
}
for(const k of [-1,1]){
 box(staticGeo,k*12,4.5,-3,.5,9,16,black);
 for(let j=0;j<6;j++){
  const x=k*(5.9+j*1.35),z=-8.6+j*.77;
  box(staticGeo,x,4.05,z,.61,8.1,.67,dark);
  box(staticGeo,x,4.05,z+.36,.24,7.4,.09,j%2?gold:slate);
  box(staticGeo,x,4.5,z+.42,.095,5.45,.04,j%2?white:ice,.65);
  box(staticGeo,x,.24,z,.9,.45,.98,slate);box(staticGeo,x,7.85,z,.95,.22,1.12,gold);
 }
 for(let j=0;j<10;j++){
  const x=k*(3.2+j*.91),z=-6.9+j*.66;
  box(staticGeo,x,.07,z,.21,.12,.43,j%2?white:gold,j%2?1.25:.7);
 }
 for(let j=0;j<4;j++){
  const x=k*(5.25+j*1.1);
  box(staticGeo,x,2.3,-8.4,.87,2.82,1.05,slate);
  for(let i=0;i<4;i++){
   const y=1.35+i*.62;box(staticGeo,x,y,-7.81,.76,.51,.19,j%2?jade:dark);
   box(staticGeo,x,y,-7.69,.27,.037,.06,gold);
   box(staticGeo,x+.29,y+.14,-7.68,.034,.034,.04,ice,.95);
  }
 }
}
for(let i=0;i<5;i++){
 const y=.09+i*.15;
 box(staticGeo,0,y,-5.87,10.8-i*.85,.18,4.8-i*.73,i%2?dark:slate);
 box(staticGeo,0,y+.04,-3.45-i*.365,10.6-i*.85,.022,.037,gold,.64);
}
box(staticGeo,0,3.91,-8.49,7.6,6.62,1.02,slate);
for(const a of [-1,1]){
 box(staticGeo,a*3.93,3.9,-8.12,.35,6.65,1.12,brass);
 box(staticGeo,a*4.17,3.9,-7.57,.09,5.66,.03,white,.76);
}
for(let i=0;i<5;i++){box(staticGeo,0,7.15+i*.17,-8.21,8.37+i*.42,.08,.5,i%2?gold:dark,i%2?.7:0);}
round(staticGeo,0,3.8,-7.82,3.05,2.51,.25,brass);
round(staticGeo,0,3.8,-7.63,2.95,2.81,.16,white,.61);
round(staticGeo,0,3.8,-7.65,2.77,2.59,.12,silver);
for(let i=0;i<24;i++){const a=i*Math.PI/12;round(staticGeo,2.677*Math.cos(a),3.8+2.677*Math.sin(a),-7.48,.065,0,.12,i%3===0?white:gold,i%3===0?1.3:0,8);}
round(inner,0,3.8,-7.73,2.57,0,.02,black);
for(let i=0;i<7;i++)box(inner,0,2.66+i*.37,-7.59,2.9,.068,.07,i%2?gold:white,.95);
function door(o){
 round(o,0,0,.06,2.53,0,.34,dark);
 round(o,0,0,.23,2.44,2.32,.09,silver);
 round(o,0,0,.23,2.16,2.07,.07,brass);
 round(o,0,0,.235,1.92,0,.06,jade);
 for(let i=0;i<12;i++){const a=i*Math.PI/6;stick(o,2.208*Math.cos(a),2.208*Math.sin(a),.3,.3,.118,a,gold);}
 round(o,0,0,.38,.83,.68,.105,gold);
 round(o,0,0,.38,.58,0,.07,dark);
 for(let i=0;i<6;i++)stick(o,0,0,.45,1.51,.105,i*Math.PI/3,gold);
 round(o,0,0,.49,.25,0,.12,white,.75);
}
door(wheel);
function caseMesh(o,c){
 box(o,0,0,0,2,.97,.82,black);
 box(o,0,0,.43,1.97,.93,.12,c);
 box(o,0,.45,.5,1.96,.055,.12,gold);box(o,0,-.45,.5,1.96,.055,.12,gold);
 for(let i=0;i<4;i++)box(o,0,-.29+i*.16,.51,1.62,.035,.02,brass,.35);
 round(o,.61,.13,.54,.11,0,.08,white,1,20);
}
caseMesh(bankA,jade);caseMesh(bankB,[.55,.18,.11]);
const hall=mesh(staticGeo), vaultDoor=mesh(wheel), chassis=mesh(inner), caseGold=mesh(bankA),caseRed=mesh(bankB);
const l1=[-6.8,7.35,-3.9], l2=[6.2,7.4,-4.9], a1=[-.9,.1,-5.2], a2=[.7,.2,-6.3];
for(const p of [l1,l2]){const lamp=[];box(lamp,...p,.49,.27,.42,gold,.8);box(lamp,p[0],p[1]-.16,p[2],.38,.046,.36,white,1.9);p.mesh=mesh(lamp);}
const fog=gl.createBuffer();
function draw(m,t=[0,0,0],yaw=0){
 gl.bindBuffer(gl.ARRAY_BUFFER,m.b);
 for(let j=0;j<ats.length;j++){gl.enableVertexAttribArray(ats[j]);gl.vertexAttribPointer(ats[j],j===3?1:3,gl.FLOAT,false,40,j*12);}
 gl.uniform3fv(un.move,t);gl.uniform1f(un.angle,yaw);gl.drawArrays(gl.TRIANGLES,0,m.n);
}
const shots={
 menu:[[10,4.3,8],[0,3,-7],.72],lobby:[[6.4,4,11],[0,3,-7],.72],initial:[[0,4.4,13],[0,3.4,-7.5],.73],
 spinner:[[-3.2,4,10],[0,3.1,-7],.67],pick:[[0,4.15,12.3],[0,3.6,-7.6],.7],opening:[[0,4.15,12.3],[0,3.6,-7.6],.7],
 banker:[[-3.5,3.65,8.15],[0,3.65,-7.2],.65],offer:[[.1,3.45,8.7],[0,3.5,-7],.61],
 decisions:[[0,4,11],[0,3.1,-7],.68],swap:[[0,3.5,9],[0,3.65,-7],.68],
 finale:[[-5,3.3,7.2],[0,3.63,-7],.65],results:[[2.35,3.4,8.8],[0,3.42,-7],.65]
};
let phase="menu",state={},stageKey="",payoffStart=0,t0=performance.now(),last=t0,cam=shots.menu[0],aim=shots.menu[1],lens=.72,display=true,request=0;
const particles=Array.from({length:42},(_,i)=>[Math.sin(i*6.18)*(2.5+i%7),Math.cos(i*2.38)*(2+i%7*.65),Math.sin(i*12.2)*5,i*.27]);
const dust=[];box(dust,0,0,0,.043,.069,.038,white,1.75);const fleck=mesh(dust);
function set(p,s={},hands=false){
 const key=p+":"+String(s.stageVersion??"");
 if(stageKey!==key){stageKey=key;t0=performance.now();}
 if((p==="finale"&&phase!=="finale")||(p==="results"&&phase!=="finale"&&phase!=="results"))payoffStart=performance.now(); phase=p;state=s;display=!hands;canvas.hidden=!display;
 document.getElementById("hall").classList.toggle("controller-view",hands);
 if(display&&!request)requestAnimationFrame(frame),request=1;
}
function frame(now){
 request=0;if(!display||document.hidden)return;
 const dt=Math.min(.08,(now-last)/1000);last=now;const elapsed=(now-t0)*.001, time=now*.001;
 const shot=shots[phase]||shots.menu, jump=reduced.matches?1:1-Math.exp(-dt*3.4);
 cam=mix(cam,shot[0],jump);aim=mix(aim,shot[1],jump);lens=lens+(shot[2]-lens)*jump;
 const scale=Math.min(1.35,devicePixelRatio||1), cw=Math.floor(canvas.clientWidth*scale),ch=Math.floor(canvas.clientHeight*scale);
 if(cw<1||ch<1)return;
 if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
 const aspect=cw/ch, phone=aspect<.9, wiggle=reduced.matches?0:Math.sin(time*.62)*.24;
 const eye=add(cam,[wiggle,phone?.45:0,phone?4:0]);
 const focus=add(aim,[phase==="menu"&&!phone?-3.45:0,phone?.24:0,0]);
 const vp=product(perspective(lens+(phone?.16:0),aspect),view(eye,focus));
 const sweep=reduced.matches?0:Math.sin(time*.76), s2=reduced.matches?0:Math.cos(time*.83+.6);
 const v1=add(a1,[sweep*1.9,.1,s2*.55]),v2=add(a2,[s2*2,.0,sweep*.7]);
 const payoff=phase==="results"||phase==="finale", offer=phase==="offer"||phase==="banker", opening=phase==="opening";
 const bad=opening&&state.reveal?.cents>=20000000;
 const tint=bad?[1,.27,.15]:offer?[.35,1,.73]:payoff?[1,.71,.29]:[.48,.68,.92];
 const heat=(offer?1.48:payoff?1.75:opening?1.38:1)+(!reduced.matches&&elapsed<.55?.6*Math.exp(-elapsed*6):0);
 gl.viewport(0,0,cw,ch);gl.clearColor(.015,.019,.025,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.uniformMatrix4fv(un.vp,false,new Float32Array(vp));gl.uniform3fv(un.eye,eye);gl.uniform3fv(un.l1,l1);gl.uniform3fv(un.l2,l2);gl.uniform3fv(un.a1,v1);gl.uniform3fv(un.a2,v2);gl.uniform3fv(un.key,tint);gl.uniform1f(un.heat,heat);gl.uniform1f(un.mode,0);
 draw(hall);draw(chassis);
 const open=payoff?(reduced.matches?1:Math.min(1,(now-payoffStart)*.0013)):0;
 const eased=1-(1-open)**3;draw(vaultDoor,[-eased*1.7,3.8,-7.45+eased*1.31],-eased*1.27);
 for(const p of [l1,l2])draw(p.mesh);
 if(phase==="spinner"||payoff){
  const n=state.protectedCase||13, sign=n%2?1:-1;
  const k=reduced.matches?1:1-Math.exp(-elapsed*6);
  draw(caseGold,[sign*(1-k)*2.8,.95+k*.48+Math.sin(Math.min(1,elapsed)*Math.PI)*.62,-5.24+k*.8],(1-k)*sign*1.65);
 }
 if(!reduced.matches){
  const count=payoff?42:opening?18:0;
  for(let i=0;i<count;i++){const [x,y,z,f]=particles[i],k=(elapsed*.7+f)%2;if(k>1)continue;draw(fleck,[x*k+Math.sin(time+i)*.2,Math.max(.04,1.1+k*(2.8+y*.28)-k*k*2.7),-4.8+z*k],time+i);}
 }
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);gl.uniform1f(un.mode,1);
 const f=[];beam(f,l1,v1,2.2,[1,.67,.39]);beam(f,l2,v2,2.3,tint);
 gl.bindBuffer(gl.ARRAY_BUFFER,fog);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(f),gl.DYNAMIC_DRAW);draw({b:fog,n:f.length/10});gl.depthMask(true);
 canvas.dataset.frames=String((+canvas.dataset.frames||0)+1);
 if(!reduced.matches||elapsed<1.6){request=1;requestAnimationFrame(frame);}
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&display&&!request){request=1;requestAnimationFrame(frame);}});
reduced.addEventListener("change",()=>set(phase,state,!display));
canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();display=false;canvas.hidden=true;});
set("menu");return {set};
})();
