
// Blender's world coordinates and normals are Z-up. The renderer never models physical blast behavior.
export const STAGES=Object.freeze(['Supplies Logged','Enamel Blanks','Shell Plated','Trim Routed','Inspection Complete','Finish Calibrated','Packing Complete','Range Ready']);
const CONTRIBUTION_MARKS=Object.freeze({
 shell:{title:'Shell check-in',glyph:'◇'},
 pack:{title:'Loading check-in',glyph:'▰'},
 route:{title:'Routing check-in',glyph:'⊞'},
 memory:{title:'Sequence check-in',glyph:'●'}
});
const CREW_COLORS=Object.freeze(['#ffad71','#77e6dc','#caa6ff','#ffe070','#92e699','#ff9bb1','#9abfff','#f3cba9']);
export function createContributionFeed(){
 const seen=new Set(),palette=new Map();
 return (mode,state)=>{
  const mark=CONTRIBUTION_MARKS[state?.game?.id];
  if(!mark||state.phase!=='research'||state.round<1)return [];
  const actors=(mode==='solo'||mode==='lab')&&state.completed?[{id:mode,name:'You',submitted:true,contribution:state.completed.points}]:mode==='host'?(state.players??[]):[];
  for(const actor of actors)if(actor.id&&!palette.has(actor.id))palette.set(actor.id,CREW_COLORS[palette.size%CREW_COLORS.length]);
  const events=[];
  for(const actor of actors){
   if(!actor.id||!actor.submitted)continue;
   const id=(state.contributionRound??state.round)+':'+actor.id;
   if(seen.has(id))continue;
   seen.add(id);
   const strength=clamp((Number(actor.contribution)||0)/100);
   events.push({id,name:actor.name,color:palette.get(actor.id),strength,parts:Math.ceil(strength*5),...mark});
  }
  return events;
 };
}
const PI=Math.PI, TAU=2*PI, U=[0,0,1], Z=[0,0,0], WHITE=[1,1,1];
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const cubic=t=>1-(1-clamp(t))**3;
const mix=(a,b,t)=>a+(b-a)*t;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n);};
const hash=(n,s=1)=>{const v=Math.sin(n*37.718+s*19.913)*43758.5453123;return v-Math.floor(v);};

function multiply(a,b){
 const o=new Float32Array(16);
 for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];
 return o;
}
function view(eye,center){
 const z=unit(sub(eye,center)),x=unit(cross(U,z)),y=cross(z,x);
 return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
}
function project(aspect){
 const f=1/Math.tan(PI*36/360),near=.16,far=2100,q=1/(near-far);
 return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*q,-1,0,0,2*far*near*q,0];
}
export function cameraTrack(p,aspect=1.7,reduced=false){
 const t=clamp(p),u=reduced?1:ease(t*.92+.08*t**2),rise=reduced?1:ease((t-.06)/.57);
 const narrow=clamp((1.35-aspect)*.78,0,.56);
 // One continuous lens pullback from the rig to a wide storybook sky.
 const headroom=reduced?0:6.4*Math.sin(PI*t)**2;
 const d=(mix(15,117,u)+headroom)*(1+narrow*mix(.50,1,u)),az=mix(-2.16,-2.08,u);
 return {eye:[d*Math.cos(az),d*Math.sin(az),mix(5.8,36,u)*(1+narrow*.34)],
  focus:[0,0,mix(2.35,16.15,rise)]};
}
export function sampleFinale(now,start,span,fallback=0){return start===null?clamp(fallback):clamp((now-start)/span);}
export function cloudEnvelope(p,intensity=.65){
 const age=clamp((p-.095)/.905),strength=clamp(intensity);
 const rise=cubic(age*.94),spread=ease((age-.075)/.62),bloom=ease((age-.03)/.53);
 // These are exaggerated composition controls, not a physical process model.
 return {age,stem:mix(.5,26+3*strength,rise),cap:mix(.35,13.7+3.2*strength,spread),
  crown:mix(.35,4.2+strength,bloom),opacity:ease(age*13)};
}
export function propMotion(p,id,center,intensity=0,reduced=false){
 const t=clamp(p),[x,y,z]=center,r=Math.hypot(x,y),a=r>.1?Math.atan2(y,x):TAU*hash(id);
 const start=.13+clamp(r*.014,0,.36)+hash(id,3)*.041;
 const age=clamp((t-start)/(1-start)),carry=cubic(age),height=Math.sin(PI*ease(age));
 if(age<=0)return {shift:Z,alpha:1,spin:0,axis:U};
 const strength=(2.5+hash(id,17)*5.4)*(1+.75*clamp(intensity))*(reduced?.27:1);
 const drift=carry*strength, sway=Math.sin(age*PI*1.7)*strength*.12;
 return {shift:[Math.cos(a)*drift-Math.sin(a)*sway,Math.sin(a)*drift+Math.cos(a)*sway,Math.max(0,height*(2.3+strength*.75)*(reduced?.25:1))],
  alpha:1,spin:reduced?0:carry*(1.4+hash(id,9)*5)*(hash(id,5)>.5?1:-1),axis:unit([.35+hash(id,4),.6-hash(id,7),.4+z*.18])};
}
// Restore the earlier miniature-set finale: animated scenery, not a physical model.
export function stageFinish(p,intensity){
 const strength=clamp(intensity),t=clamp(p),form=ease((t-.16)/.22),gloss=ease((t-.27)/.28);
 return {strength,t,depth:strength===0?0:form*(.65+6.1*strength),radius:5+18*strength,glaze:ease((strength-.22)/.78)*gloss};
}
export function townReveal(cue,strength){return strength>0&&cue<=.37+.32*strength;}
const VS=`
attribute vec3 aPosition,aNormal,aColor;
attribute vec4 aActor;
uniform mat4 uVP;
uniform vec3 uCenter,uShift,uScale,uAxis;
uniform float uAngle;
uniform mediump float uSmoke,uTerrain;
uniform float uQuiet;
uniform mediump vec4 uScenery;
varying vec3 vNormal,vColor,vWorld;
varying mediump vec3 vShape;
vec3 rot(vec3 p){float s=sin(uAngle),c=cos(uAngle);return p*c+cross(uAxis,p)*s+uAxis*dot(uAxis,p)*(1.0-c);}
float setShape(vec2 p){
 float r=length(p)/max(1.0,uScenery.z),a=atan(p.y+.0001,p.x+.0001);
 r/=1.0+.060*sin(a*3.0)+.035*cos(a*7.0);
 return uScenery.y*(-(1.0-smoothstep(.07,.94,r))+.16*smoothstep(.72,.98,r)*(1.0-smoothstep(.98,1.20,r)));
}
void main(){
 vShape=aPosition;
 float curl=sin(aPosition.z*5.3+aPosition.x*3.1)*sin(aPosition.x*8.0-aPosition.y*3.2)*sin(aPosition.y*6.3+aPosition.z*4.1);
 vec3 p=uCenter+uShift+rot((aPosition-uCenter+aNormal*curl*.13*uSmoke)*uScale);vNormal=rot(aNormal/max(uScale,vec3(.01)));vColor=aColor;
 if(uTerrain>.5){
  float dz=setShape(p.xy);
  if(abs(vNormal.z)>.75&&uScenery.y>.0){float dx=(setShape(p.xy+vec2(.34,0))-setShape(p.xy-vec2(.34,0)))/.68;float dy=(setShape(p.xy+vec2(0,.34))-setShape(p.xy-vec2(0,.34)))/.68;vNormal=normalize(vec3(-dx,-dy,1));}
  p.z+=dz;
 }
 if(aActor.z>.01&&aActor.z<=.37+.32*uScenery.w&&uScenery.w>.0){
  float q=clamp((uScenery.x-aActor.z)/.25,0.0,1.0);
  if(q>0.0){
   vec3 pivot=vec3(aActor.xy,aActor.w);
   float seed=fract(sin(dot(pivot,vec3(37.72,18.31,53.93)))*4375.63);
   vec2 dir=normalize(aActor.xy+vec2(.01)),side=vec2(-dir.y,dir.x);
   float move=q*(2.0-q), tumble=mix(.58,1.0,uScenery.w)*(1.0-uQuiet);
   float lift=4.0*q*(1.0-q)*(1.15+2.7*seed);
   vec3 axis=normalize(vec3(.42+seed,.42-seed,.28+abs(seed-.5)));
   float spin=move*(seed-.44)*10.0*tumble, c=cos(spin),sn=sin(spin);
   vec3 offset=p-pivot;
   p=pivot+offset*c+cross(axis,offset)*sn+axis*dot(axis,offset)*(1.0-c);
   vNormal=vNormal*c+cross(axis,vNormal)*sn+axis*dot(axis,vNormal)*(1.0-c);
   p.xy+=(dir*(1.6+4.4*seed)+side*(seed-.5)*7.0)*move*tumble;
   p.z+=lift*tumble-move*(aActor.w+.045)*uQuiet;
   if(q>.55)p.z=mix(p.z,max(.015,p.z),smoothstep(.55,1.0,q));
  }
 }
 vWorld=p;gl_Position=uVP*vec4(p,1.0);
}
`;
const FS=`
precision mediump float;
varying vec3 vNormal,vColor,vWorld;
varying mediump vec3 vShape;
uniform vec3 uEye,uTint,uSky;
uniform float uAlpha,uGlow,uFade,uGlaze;
uniform mediump float uSmoke;
uniform mediump float uTerrain;
uniform mediump vec4 uScenery;
void main(){
 vec3 n=normalize(vNormal),v=normalize(uEye-vWorld);
 vec3 l=normalize(vec3(-0.48,-0.60,0.82));
 float key=max(dot(n,l),0.0),fill=max(dot(n,normalize(vec3(0.8,0.48,0.67))),0.0);
 float rim=pow(1.0-max(dot(n,v),0.0),2.3);
 vec3 base=vColor*uTint;
 vec3 col=base*(0.48+key*0.56+fill*0.22)+vec3(0.045,0.10,0.095)*rim;
 col+=vec3(1.0,0.86,0.61)*pow(max(dot(n,normalize(v+l)),0.0),34.0)*0.16;
 col=mix(col,base,uGlow);
 if(uTerrain>.5&&uGlaze>.001){
  float r=length(vWorld.xy),flow=sin(vWorld.x*.82+sin(vWorld.y*.4)*2.2)*sin(vWorld.y*.72-vWorld.x*.23);
  float edge=1.0-smoothstep(uScenery.z*1.25,uScenery.z*2.1,r+flow*1.8);
  float pass=smoothstep(-.5,2.4,(uScenery.x-.22)*115.0-r);
  float glass=uGlaze*edge*pass;
  float seam=smoothstep(.01,.22,abs(sin(vWorld.x*1.35+sin(vWorld.y*.59))*sin(vWorld.y*1.52)));
  vec3 dark=mix(vec3(.013,.024,.029),vec3(.072,.128,.144),flow*.5+.5);
  float glint=pow(1.0-clamp(dot(n,v),0.0,1.0),3.0)*(.48+.52*flow);
  col=mix(col,dark*(.64+.36*seam)+vec3(.27,.51,.58)*glint,glass);
 }
 if(uSmoke>.01){
  vec3 p=vShape;
  float a=sin(p.x*14.0+sin(p.z*7.0)*2.0)*sin(p.y*13.0+sin(p.x*8.2)*2.0)*sin(p.z*10.0+p.y*3.0);
  float b=sin(p.x*32.0+p.z*19.0)*sin(p.y*23.0-p.z*12.0);
  float detail=a*.19+b*.065;
  float front=clamp(dot(n,v),0.0,1.0),height=smoothstep(-.9,.78,p.z),side=smoothstep(-.8,.8,-p.x+p.z*.2);
  float scatter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(uSmoke>.5&&front<.28&&scatter>smoothstep(.01,.28,front+detail*.12))discard;
  vec3 shade=base*(.40+height*.43+side*.24+detail)+vec3(.033,.017,.008)*key;
  col=mix(col,shade,uSmoke);
 }
 float fog=smoothstep(72.0,760.0,length(vWorld-uEye));
 col=mix(col,uSky,fog*(1.0-uGlow*0.58));
 col=pow(max(col,vec3(0.0)),vec3(0.4545))*uFade;
 gl_FragColor=vec4(col,uAlpha);
}
`;

function compile(gl,type,src){
 const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e);}
 return s;
}
function shader(gl){
 const vs=compile(gl,gl.VERTEX_SHADER,VS),fs=compile(gl,gl.FRAGMENT_SHADER,FS);
 const p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
 gl.deleteShader(vs);gl.deleteShader(fs);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const e=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error(e);}
 gl.useProgram(p);return p;
}
function writeVertex(o,p,n,c){o.positions.push(...p);o.normals.push(...n);o.colors.push(...c);}
function triangles(name){return {name,stage:0,positions:[],normals:[],colors:[]};}

export function buildBackdropTown(){
 const mesh=triangles('town_backdrop');mesh.actors=[];
 const cast=[];let actor=[0,0,0,0];
 const townCue=(x,y)=>.19+Math.min(.49,Math.hypot(x,y)*.00365);
 const part=(x,y,z,cue)=>{actor=[x,y,cue,z];};
 const fixed=()=>{actor=[0,0,0,0];};
 const score=(x,y,z,weight,kind)=>{const cue=townCue(x,y);cast.push({at:[x,y,z],cue,weight,kind});return cue;};
 const paint=[[.41,.54,.48],[.61,.41,.30],[.55,.50,.38],[.32,.44,.53],[.58,.51,.40]];
 const asphalt=[.13,.128,.121],roof=[.24,.18,.15],glass=[.13,.20,.23];
 const ground=triangles('desert_backdrop');
 const tri=(o,a,b,c,color)=>{
  const n=unit(cross(sub(b,a),sub(c,a)));
  for(const p of [a,b,c]){writeVertex(o,p,n,color);if(o===mesh)mesh.actors.push(...actor);}
 };
 const quad=(o,a,b,c,d,color)=>{tri(o,a,b,c,color);tri(o,a,c,d,color);};
 const floor=(x,y,w,d,z,color,o=mesh)=>quad(o,[x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z],color);
 const box=(x,y,z,w,d,h,color)=>{
  const a=[x-w/2,y-d/2,z],b=[x+w/2,y-d/2,z],c=[x+w/2,y+d/2,z],e=[x-w/2,y+d/2,z];
  const up=p=>[p[0],p[1],p[2]+h];
  for(const [l,r] of [[a,b],[b,c],[c,e],[e,a]])quad(mesh,l,r,up(r),up(l),color);
  quad(mesh,up(a),up(b),up(c),up(e),color);
 };
 const districts=[[-26,-20],[24,-18],[-38,15],[28,17],[-55,-49],[-15,-52],[27,-51],[60,-42],[-67,-10],[66,1],[-57,48],[-22,48],[15,52],[54,42],[-83,27],[87,28],[-42,78],[1,83],[39,77],[-47,-81],[1,-85],[46,-76]];
 let homes=0,roads=0;
 const sand=[.43,.34,.23], edge=72, span=1880, cell=2.4;
 for(let x=-edge;x<edge-.001;x+=cell)for(let y=-edge;y<edge-.001;y+=cell)floor(x+cell*.5,y+cell*.5,cell,cell,-.13,sand,ground);
 for(const side of [-1,1]){floor(side*(span+edge)*.5,0,span-edge,span*2,-.13,sand,ground);floor(0,side*(span+edge)*.5,edge*2,span-edge,-.13,sand,ground);}
 for(const [idx,[x,y]] of districts.entries()){
  for(const offset of [-8,8]){
   const row=y+offset;
   floor(x,row,29,2.25,.007,asphalt);roads++;
   floor(x,row-1.38,30,.36,.013,[.48,.43,.34]);floor(x,row+1.38,30,.36,.013,[.48,.43,.34]);
   for(let col=0;col<5;col++){
    floor(x+(col-2)*5.6,row,1.7,.038,.017,[.59,.48,.25]);
    for(const side of [-1,1]){
     const i=homes++,hx=x+(col-2)*5.1+(hash(i,95)-.5)*.5,hy=row+side*(3.7+hash(i,8)*.3);
     const w=2.18+hash(i,15)*.69,d=1.77+hash(i,7)*.52,h=.91+hash(i,14)*.25;
     const cream=paint[(i+idx)%paint.length];
     floor(hx,hy,3.3,3,.011,[.32,.32,.20]);
     const cue=score(hx,hy,.95,100,"house"),z=h+.025,wall=.10;
     for(const k of [-1,1]){
      part(hx,hy+k*d*.5,h*.5,cue);box(hx,hy+k*d*.5,.015,w+.04,wall,h,cream);
      if(k===-side){
       for(const xx of [-.58,.62])box(hx+xx,hy+k*(d*.5+.07),.48,.33,.06,.29,glass);
       box(hx+.16,hy+k*(d*.5+.07),.04,.28,.06,.57,[.27,.17,.12]);
      }
      part(hx+k*w*.5,hy,h*.58,cue);box(hx+k*w*.5,hy,.015,wall,d-.10,h,cream);
      tri(mesh,[hx+k*w*.5,hy-d*.57,z],[hx+k*w*.5,hy,z+.44],[hx+k*w*.5,hy+d*.57,z],cream);
      const a=[hx-w*.55,hy+k*d*.57,z],b=[hx+w*.55,hy+k*d*.57,z],c=[hx+w*.55,hy,z+.44],e=[hx-w*.55,hy,z+.44];
      part(hx,hy+k*d*.29,z+.22,cue);
      const lo=p=>[p[0],p[1],p[2]-.075];
      if(k<0){quad(mesh,a,b,c,e,roof);quad(mesh,lo(e),lo(c),lo(b),lo(a),roof);}else{quad(mesh,e,c,b,a,roof);quad(mesh,lo(a),lo(b),lo(c),lo(e),roof);}
      for(const [l,r] of [[a,b],[b,c],[c,e],[e,a]])quad(mesh,l,r,lo(r),lo(l),roof);
     }
     const px=hx+.16,py=hy-side*(d*.5+.33);
     part(px,py,.19,cue);box(px,py,.025,.66,.51,.12,[.42,.32,.23]);box(px-.27,py,.14,.064,.07,.36,[.66,.54,.37]);box(px+.27,py,.14,.064,.07,.36,[.66,.54,.37]);
     fixed();floor(hx+.16,row+side*1.9,.58,1.1,.017,[.52,.47,.38]);
     if((i+idx)%3===0){
      const car=paint[(i+2)%paint.length],py=row+side*.81,cx=hx+.75,cc=score(cx,py,.32,35,"car");
      part(cx,py,.20,cc);box(cx,py,.045,1.05,.44,.22,car);box(cx-.03,py,.26,.5,.35,.13,glass);fixed();
     }
     if(side===1&&col%2===0){
      const lx=hx-1.26,ly=row+1.57,lc=score(lx,ly,.64,15,"lamp");
      part(lx,ly,.56,lc);box(lx,ly,.016,.053,.055,1.1,[.34,.31,.26]);
      part(lx,ly-.13,1.13,lc);box(lx,ly-.13,1.115,.18,.36,.06,[.62,.53,.33]);fixed();
     }
     const mx=hx+1.56,my=row+side*2.78,mc=score(mx,my,.35,10,"mailbox");
     part(mx,my,.31,mc);box(mx,my,.02,.065,.065,.48,[.43,.35,.26]);box(mx,my,.47,.29,.22,.15,[.28,.42,.50]);fixed();
    }
   }
  }
  for(const side of [-1,1]){floor(x+side*14.5,y,2.25,16,.009,asphalt);roads++;}
 }
 return {mesh,ground,homes,roads,cast};
}
function roundMesh(){
 const o=triangles('effect_puff'),v=(i,j)=>{
  const theta=i*TAU/14,phi=j*PI/10,rad=1+.12*(Math.cos(3*theta+phi)*Math.sin(phi)+.48*Math.sin(5*phi+2*theta));
  const n=[Math.cos(theta)*Math.sin(phi),Math.sin(theta)*Math.sin(phi),Math.cos(phi)];return [n.map(v=>v*rad),n];
 };
 for(let i=0;i<14;i++)for(let j=0;j<10;j++)for(const [a,b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]){
  const [p,n]=v(a,b);writeVertex(o,p,n,WHITE);
 }
 return o;
}
function columnMesh(){
 const o=triangles('storybook_column'),sides=26,rows=24;
 const profile=y=>{const waist=.29+.43*Math.exp(-y*6.6)+.21*Math.pow(y,3);return waist*(y<.04?.55+.45*y/.04:1);};
 const v=(i,j)=>{
  const az=i*TAU/sides,y=j/rows;
  const c=Math.cos(az),s=Math.sin(az);
  const r=profile(y)*(1+.19*Math.cos(az*3+7*y)+.11*Math.sin(az*5-15*y));
  return [[c*r+.11*Math.sin(y*7),s*r+.11*Math.cos(y*8),y],[c,s,.1*Math.cos(az*3)]];
 };
 for(let i=0;i<sides;i++)for(let j=0;j<rows;j++)for(const [a,b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]){
  const [pt,n]=v(a,b);writeVertex(o,pt,n,WHITE);
 }
 return o;
}
function haloMesh(){
 const o=triangles('effect_ring');
 for(let i=0;i<72;i++){
  const p=(i,r)=>{const a=i*TAU/72;return [Math.cos(a)*r,Math.sin(a)*r,0];};
  for(const [k,r] of [[i,.95],[i+1,.95],[i+1,1],[i,.95],[i+1,1],[i,1]])writeVertex(o,p(k,r),U,WHITE);
 }
 return o;
}
function catMesh(name,boxes){
 const m=triangles(name);
 for(const [x,y,z,w,d,h,col] of boxes){
  const v=(a,b,c)=>[x+a*w/2,y+b*d/2,z+c*h/2];
  for(const [axis,sign] of [[0,-1],[0,1],[1,-1],[1,1],[2,-1],[2,1]]){
   const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const q=[0,0,0];q[axis]=sign;q[(axis+1)%3]=a;q[(axis+2)%3]=b;return v(...q);});
   const n=[0,0,0];n[axis]=sign;
   for(const i of (sign>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]))writeVertex(m,pts[i],n,col);
  }
 }
 return m;
}
function paperMesh(){
 const o=triangles('effect_paper');
 for(const p of [[-.7,-.45,0],[.7,-.45,0],[.55,.45,0],[-.7,-.45,0],[.55,.45,0],[-.6,.45,0]])writeVertex(o,p,U,WHITE);
 return o;
}
const confetti=[[1,.29,.11],[.99,.66,.09],[1,.22,.45],[.29,.91,.66],[.2,.7,.96],[.77,.48,1]];
const skyLinear=[.12,.19,.225], skyRGB=skyLinear.map(v=>v**(1/2.2));
const places=Object.freeze({
 duck:[1,.79,.06],crate:[.85,.39,.17],cone:[1,.43,.09],shed:[.35,.92,.8],barrel:[.43,.61,.9],sign:[.95,.52,.17]
});

export function mountSpectacle(canvas,{loadAsset}={}){
 let townRender=[],townCast=[];
 let destroyed=false,raf=null,bodies=[],armor=[],display=[],range=[],assetsReady=false,renderIssue=null;
 const abort=new AbortController(),reveals=Array(9).fill(0),hasWindow=typeof window!=='undefined';
 const reduced=!!(hasWindow&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
 let state={stage:0,phase:'lobby',countdown:null,finaleProgress:0,intensity:.65,placements:[],quality:[]};
 let start=performance.now(), finaleAt=null, finaleSpan=1;
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:false});
 if(!gl){
  canvas.dataset.scene='unavailable';
  const ctx=canvas.getContext('2d');
  if(ctx){canvas.width=680;canvas.height=400;ctx.fillStyle='#142024';ctx.fillRect(0,0,680,400);ctx.fillStyle='#f4e8c7';ctx.font='20px system-ui';ctx.textAlign='center';ctx.fillText('Enable WebGL to see the test range.',340,210);}
  const ready=Promise.reject(Error('WebGL is unavailable.'));ready.catch(()=>{});
  return {ready,update(){},destroy(){}};
 }
 function error(e){
  renderIssue=e;canvas.dataset.scene='error';canvas.setAttribute('aria-label','3D scene could not load');return e;
 }
 let program;
 try{program=shader(gl);}catch(e){error(e);const ready=Promise.reject(e);ready.catch(()=>{});return {ready,update(){},destroy(){}};}
 const attr=['aPosition','aNormal','aColor'].map(n=>gl.getAttribLocation(program,n));
 const actorAttr=gl.getAttribLocation(program,'aActor');
 const uni={};for(const n of ['VP','Center','Shift','Scale','Axis','Angle','Alpha','Glow','Fade','Eye','Tint','Sky','Smoke','Terrain','Scenery','Glaze','Quiet'])uni[n]=gl.getUniformLocation(program,'u'+n);
 const all=[],miniatures=new Map();
 function upload(o,parts=[o]){
  let length=0;const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const v of parts){
   const p=v.positions,n=v.normals,c=v.colors;
   if(!Array.isArray(p)||!Array.isArray(n)||!Array.isArray(c)||!p.length||p.length%9||n.length!==p.length||c.length!==p.length)throw Error('Invalid Blender mesh: '+v.name);
   length+=p.length;
   for(let i=0;i<p.length;i++){const j=i%3,x=p[i];if(x<lo[j])lo[j]=x;if(x>hi[j])hi[j]=x;}
  }
  const data=new Float32Array(length*3);
  let dst=0;
  for(const v of parts){
   const p=v.positions,n=v.normals,c=v.colors;
   for(let i=0;i<p.length;i+=3){
    data[dst++]=p[i];data[dst++]=p[i+1];data[dst++]=p[i+2];
    data[dst++]=n[i];data[dst++]=n[i+1];data[dst++]=n[i+2];
    data[dst++]=c[i];data[dst++]=c[i+1];data[dst++]=c[i+2];
   }
  }
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  const m={name:String(o.name),stage:Math.round(clamp(Number(o.stage)||0,0,8)),count:length/3,center:lo.map((v,i)=>(v+hi[i])*.5),size:lo.map((v,i)=>hi[i]-v),b};
  if(o.actors?.length===length/3*4){m.actors=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,m.actors);gl.bufferData(gl.ARRAY_BUFFER,Float32Array.from(o.actors),gl.STATIC_DRAW);}
  all.push(m);return m;
 }
 const puff=upload(roundMesh()),column=upload(columnMesh()),ring=upload(haloMesh()),paper=upload(paperMesh());
 const catCream=[.87,.69,.48],catEyes=[.08,.065,.045],catColors=[[.91,.61,.28],[.50,.62,.70]];
 const cats=catColors.map((fur,i)=>({
  body:upload(catMesh("windup_cat_"+i,[[0,0,.27,.32,.19,.20,fur],[.21,0,.335,.175,.185,.18,fur],
   [.205,-.064,.465,.068,.050,.095,fur],[.205,.064,.465,.068,.050,.095,fur],[.293,0,.31,.04,.088,.056,catCream],
   [.292,-.057,.368,.014,.031,.025,catEyes],[.292,.057,.368,.014,.031,.025,catEyes],
   [-.20,0,.31,.17,.043,.06,fur],[-.275,0,.38,.052,.052,.16,fur]])),
  leg:upload(catMesh("windup_cat_leg_"+i,[[0,0,-.07,.064,.065,.145,fur]]))
 }));
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 for(const n of attr)gl.enableVertexAttribArray(n);
 function draw(m,{shift=Z,axis=U,spin=0,scale=WHITE,tint=WHITE,alpha=1,glow=0,smoke=0,surface=0,center=m.center}={}){
  if(alpha<.004)return;
  gl.bindBuffer(gl.ARRAY_BUFFER,m.b);
  for(let i=0;i<3;i++)gl.vertexAttribPointer(attr[i],3,gl.FLOAT,false,36,i*12);
  if(m.actors){gl.enableVertexAttribArray(actorAttr);gl.bindBuffer(gl.ARRAY_BUFFER,m.actors);gl.vertexAttribPointer(actorAttr,4,gl.FLOAT,false,16,0);}
  else{gl.disableVertexAttribArray(actorAttr);gl.vertexAttrib4f(actorAttr,0,0,0,0);}
  gl.uniform1f(uni.Terrain,surface);
  gl.uniform3fv(uni.Center,center);gl.uniform3fv(uni.Shift,shift);gl.uniform3fv(uni.Scale,scale);
  gl.uniform3fv(uni.Axis,axis);gl.uniform1f(uni.Angle,spin);gl.uniform3fv(uni.Tint,tint);
  gl.uniform1f(uni.Alpha,alpha);gl.uniform1f(uni.Glow,glow);gl.uniform1f(uni.Smoke,smoke);gl.drawArrays(gl.TRIANGLES,0,m.count);
 }
 function fit(){
  const density=state.phase==='detonation'?1.25:1.65;
  const pixel=Math.min(density,hasWindow?window.devicePixelRatio||1:1,1600/Math.max(1,canvas.clientWidth));
  const w=Math.max(2,Math.round((canvas.clientWidth||640)*pixel)),h=Math.max(2,Math.round((canvas.clientHeight||400)*pixel));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  gl.viewport(0,0,w,h);return w/h;
 }
 function groupRange(items){
  const by=new Map(),back=[];
  for(const o of items){
   // The coarse imported plain covers the restored crater; use the continuous, subdivided ground instead.
   if(o.name==='static_parched_plain'||o.name.startsWith('static_arc_')||o.name.startsWith('static_set_flat_'))continue;
   if(/^tile_/i.test(o.name)){miniatures.set(o.name.slice(5).toLowerCase(),upload(o));continue;}
   if(!/^prop_/i.test(o.name)){back.push(o);continue;}
   const id=o.name.match(/^prop_(?:(?:crate|cone|duck|car|mailbox|fence|house|post|tower)_\d+|shack|tower|dish)(?=_|$)/i)?.[0]??o.name;
   if(!by.has(id))by.set(id,[]);
   by.get(id).push(o);
  }
  const tiles=[];
  if(back.length)tiles.push(upload({name:'static_range',stage:0},back));
  for(const [name,group] of by){
   const rigid=upload({name,stage:0},group);
   // Only three big cardboard props tear into clusters; the smaller toys tumble as one.
   if(/^prop_(?:shack|tower|dish|house)(?:_\d+)?$/.test(name)&&group.length>=6){
    rigid.pieces=[];
    // Name order exported by Blender keeps related boards, beams and fittings together.
    const stride=Math.ceil(group.length/4);
    for(let i=0;i<group.length;i+=stride)rigid.pieces.push(upload({name:name+'_part_'+i,stage:0},group.slice(i,i+stride)));
   }
   tiles.push(rigid);
  }
  return tiles;
 }
 function flightPlacement(place,index){
  const x=mix(-14,14,clamp(Number(place.x)||0)),y=mix(0,13,clamp(Number(place.y)||0));
  const kind=String(place.kind??'').toLowerCase(),props=range.filter(m=>m.name.startsWith('prop_'));
    let family=['mailbox','fence','house','post','car','duck','crate','cone','shack','tower','dish'].find(k=>kind.includes(k))??(kind.includes('shed')?'shack':kind.includes('antenna')?'dish':'');
  if(family==='shack'&&miniatures.has('house'))family='house';
  if(family==='duck'&&!miniatures.has('duck')&&miniatures.has('car'))family='car';
  const tiny=miniatures.get(family)??miniatures.get('crate')??miniatures.values().next().value;
  if(tiny)return {m:tiny,center:[x,y,tiny.center[2]],shift:[x-tiny.center[0],y-tiny.center[1],0],color:WHITE,size:WHITE};
  const m=props.find(m=>family&&m.name.startsWith('prop_'+family))??props[index%Math.max(1,props.length)];
  if(!m)return {m:puff,center:[x,y,.36],shift:[x,y,.36],color:places[kind]??confetti[index%6],size:[.38,.38,.45]};
  const scale=family==='shack'||family==='tower'?.52:.84;
  return {m,center:[x,y,m.center[2]*scale],shift:[x-m.center[0],y-m.center[1],m.center[2]*(scale-1)],color:WHITE,size:[scale,scale,scale]};
 }
 let placements=[],placementCount=0;
 function bindPlacements(items){
  placementCount=Array.isArray(items)?items.length:0;
  if(!placementCount)return [];
  // Render all valid placements with the Blender miniatures. For older exports,
  // distribute the heavier fallback meshes evenly rather than favoring early players.
  const count=Math.min(items.length,miniatures.size?160:48);
  return Array.from({length:count},(_,i)=>flightPlacement(items[Math.floor(i*items.length/count)],i));
 }
  function backdropFade(t){return 1-ease((t-.83)/.16);}
 let focusStage=0, liveScale=1;
 const doc=canvas.ownerDocument;
 const flashLayer=doc?.createElement('div');
 if(flashLayer){flashLayer.className='take-source-flash';flashLayer.hidden=true;flashLayer.setAttribute('aria-hidden','true');canvas.parentElement?.append(flashLayer);}
 const tokenRoot=doc?.createElement('div');
 if(tokenRoot){tokenRoot.className='rig-contribution-layer';tokenRoot.setAttribute('aria-hidden','true');canvas.parentElement?.append(tokenRoot);}
 let tokens=[],installed=[],lastTokenAt=-Infinity;
 const cueAge=1450,cueGap=170;
 function addTokens(events,at){
  if(!tokenRoot)return;
  for(const data of events??[]){
   const node=doc.createElement('div'),mark=doc.createElement('span'),text=doc.createElement('span');
   node.dataset.parts=data.parts;
   node.className='rig-contribution';node.style.setProperty('--crew-ink',data.color);
   mark.className='rig-contribution-mark';mark.textContent=data.glyph;
   text.textContent=data.name+' · '+data.title;
   node.append(mark,text);tokenRoot.append(node);
   const born=Math.max(at,lastTokenAt+cueGap);
   tokens.push({node,born,lane:tokens.length%4,tint:data.color.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16)/255),parts:data.parts,strength:data.strength,banked:false});
   lastTokenAt=born;
  }
 }
 function clearTokens(){
  for(const token of tokens)token.node.remove();
  tokens=[];installed=[];lastTokenAt=-Infinity;
 }
 function paintTokens(at,vp){
  const bodyMesh=bodies[state.stage];
  const tintHeight=bodyMesh?bodyMesh.center[2]*liveScale:.9;
  const width=bodyMesh?bodyMesh.size[0]*liveScale:1.2;
  for(const [i,plate] of installed.entries()){
   const row=Math.floor(i/12);
   const az=(i%12)/12*TAU+row*.14;
   const radius=width*(.47-row*.021);
   const h=tintHeight+(row-1)*.16;
   draw(paper,{center:Z,shift:[Math.cos(az)*radius,Math.sin(az)*radius,h],scale:[.105,.095,.09],axis:U,spin:az,tint:plate.tint,glow:.42,alpha:.88});
  }
  tokens=tokens.filter(token=>{
   const age=at-token.born;
   if(age>cueAge){token.node.remove();return false;}
   if(age<0)return true;
   const move=reduced?1:cubic(age/475),glow=ease(age/120)*(1-ease((age-610)/800));
   const side=token.lane%2?1:-1,lane=token.lane>>1,shift=reduced?0:(1-move);
   const anchor=[side*(width*.48+.17),-.3,tintHeight+lane*.43+.25];
   const point=[anchor[0]+side*shift*1.9,anchor[1]-shift*.15,anchor[2]+shift*.56];
   const tint=token.tint;
   if(token.parts){
    const pulse=.08+token.strength*.085+.06*(1-move);
    for(let i=0;i<token.parts;i++){
     const lag=reduced?0:(1-cubic((age-i*42)/480));
     const spread=lag*(i-(token.parts-1)*.5)*.25;
     const atPiece=[anchor[0]+side*lag*1.9,anchor[1]-lag*.15,anchor[2]+lag*.56+spread];
     draw(paper,{center:Z,shift:atPiece,scale:[pulse,pulse*.65,pulse],axis:[0,1,0],spin:lag*side,glow:.58+token.strength*.33,tint,alpha:glow*.9});
    }
    if(!token.banked&&age>=720){
     token.banked=true;
     for(let i=0;i<token.parts;i++)installed.push({tint});
     if(installed.length>48)installed.splice(0,installed.length-48);
    }
   }
   const [x,y,z]=point;
   const w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];
   if(w<=0)return true;
   const u=(vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/w*.5+.5;
   const v=-(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/w*.5+.5;
   token.node.style.left=clamp(u+side*.13,.20,.80)*100+'%';
   token.node.style.top=clamp(v-.07+lane*.10,.10,.84)*100+'%';
   token.node.style.opacity=(glow*(token.parts?1:.65)).toFixed(3);
   return true;
  });
 }

 function body(at,dissolve,detonation){
  for(const m of display)draw(m,{alpha:dissolve});
  const m=bodies[state.stage];if(!m)return;
  if(canvas.dataset.body!==m.name)canvas.dataset.body=m.name;
  const q=clamp(Number(state.quality?.[state.stage-1])||0);
  const pos=reduced||detonation||state.stage===0?1:cubic((at-reveals[state.stage])/600);
  const previous=bodies[Math.max(0,state.stage-1)]??m;
  const scale=[0,1,2].map(k=>mix(clamp(previous.size[k]/Math.max(.01,m.size[k]),.27,1.05),1,pos));
  // Only the current modeled shell is drawn: it grows from the previous footprint rather than stacking shells.
  const lift=reduced||detonation?0:Math.sin(PI*pos)*.10;
  const progress=clamp(Number(state.upgrade??state.stage/8)||0);
  const goal=1+.24*progress;
  liveScale=reduced?goal:mix(liveScale,goal,.075);
  for(let k=0;k<3;k++)scale[k]*=liveScale;
  const light=mix(.80,1.07,q);
  draw(m,{center:[0,0,.4],scale,shift:[0,0,lift],axis:[0,1,0],spin:(1-pos)*.028,
   alpha:dissolve,tint:[light,mix(.82,1.065,q),mix(.85,1.06,q)],glow:.025+q*.085});
  const count=Math.min(48,Math.floor(progress*50));
  for(let i=0;i<count;i++){
   const row=Math.floor(i/12), angle=(i%12)/12*TAU+row*.20, radius=m.size[0]*(.49-row*.035)*liveScale;
   const h=(m.center[2]-m.size[2]*.17+row*m.size[2]*.078)*liveScale;
   draw(paper,{center:Z,shift:[Math.cos(angle)*radius,Math.sin(angle)*radius,h],axis:U,spin:angle+PI/2,
      scale:[.135,.1,.125],glow:i%3===0?.84:.24,tint:i%3===0?[.70,1,.26]:[.71,.75,.54],alpha:dissolve});
  }
  for(const [i,plate] of (armor[state.stage]??[]).entries()){
   const f=reduced||detonation?1:cubic((at-reveals[state.stage]-140-i*72)/650),r=1-f;
   // Shift the visible outer plate toward its carved place on the decorative shell.
   const slide=plate.center.map((v,k)=>k===2?.69*r:v*.26*r);
   draw(plate,{center:[0,0,.4],scale:[liveScale,liveScale,liveScale],shift:slide,axis:[0,1,0],spin:(i%2?1:-1)*r*.20,
    alpha:dissolve*(.26+.74*f),tint:[light,mix(.82,1.065,q),mix(.85,1.06,q)],glow:.04+q*.10+r*.18});
  }
 }
 const speech=doc?.createElement("div");
 if(speech){speech.className="cat-speech";speech.textContent="I’ve had worse.";speech.hidden=true;canvas.parentElement?.append(speech);}
 function paintCats(t,at,detonation,vp){
  let speaking=false;
  for(let i=0;i<cats.length;i++){
   const c=cats[i],cue=i===0?.226:.258,travel=.16, hit=detonation&&state.intensity>0&&t>=cue;
   const freely=detonation?t*11:at/1000,flight=hit?clamp((t-cue)/travel):0,landed=hit&&flight>=1,after=landed?Math.max(0,t-cue-travel):0;
   const walk=hit?cue*11:freely, shift=reduced?0:Math.sin(walk*.85+i)*.78;
   const easeFlight=flight*(2-flight),yaw=hit?0:(reduced||Math.cos(walk*.85+i)>0?0:PI);
   const pos=[3+i*.42+shift+easeFlight*(1.8+i*.4)+after*4,-2.1-i*2.15-easeFlight*(.8+i*.38),reduced?0:Math.sin(flight*PI)*1.45];
   const airborne=hit&&!landed&&!reduced,angle=airborne?flight*TAU*2:yaw,axis=airborne?unit([.1,.86,.51]):U;
   const pivot=[0,0,.235],basis=(v)=>{const co=Math.cos(angle),si=Math.sin(angle),ax=cross(axis,v);return v.map((x,k)=>x*co+ax[k]*si+axis[k]*dot(axis,v)*(1-co));};
   draw(c.body,{center:pivot,shift:pos,axis,spin:angle});
   for(const [j,[dx,dy]] of [[-.10,-.075],[-.10,.075],[.105,-.075],[.105,.075]].entries()){
    const stride=reduced?0:Math.sin((landed?after*28:walk)*12+j*PI*.5)*.042,hinge=airborne?Math.sin(flight*26+j*1.5)*1.1:stride*13;
    const legAt=basis([dx+(airborne?0:stride),dy,.145-.235+(airborne?0:Math.max(0,stride))]);
    draw(c.leg,{center:Z,shift:pos.map((v,k)=>v+pivot[k]+legAt[k]),axis:airborne?axis:[0,1,0],spin:airborne?angle+hinge:hinge});
   }
   if(i===0&&landed&&after<.19&&speech){
    const [x,y,z]=[pos[0]+.32,pos[1],pos[2]+.59],w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];
    if(w>0){const u=.5+(vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/(2*w),v=.5-(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/(2*w);
     speech.style.left=clamp(u,.15,.87)*100+"%";speech.style.top=clamp(v,.20,.83)*100+"%";speech.style.opacity=String(1-ease((after-.14)/.05));speaking=true;}
   }
  }
  if(speech)speech.hidden=!speaking;
  canvas.dataset.catBeat=detonation&&state.intensity>0?(t>=.386?"landed":t>=.226?"airborne":"walking"):"walking";
 }
 function effects(t,intensity){
  const e=cloudEnvelope(t,intensity),{age,stem,cap,crown,opacity:a}=e;
  if(age<=0)return;
  gl.depthMask(false);
  for(let i=0;i<3;i++){
   const p=clamp((age-i*.055)/.85),s=.6+cubic(p)*(30+10*intensity+i*3.8);
   if(p>0)draw(ring,{shift:[0,0,.09+i*.020],scale:[s,s,1],tint:i===0?[1,.91,.52]:[1,.47,.17],glow:.95,alpha:a*.72*(1-p)});
  }
  gl.depthMask(true);
  const rolls=[],hot=[.93,.39,.16],amber=[.47,.36,.27],rose=[.27,.228,.21],cream=[.66,.59,.49],dusk=[.095,.092,.087];
  const cooled=ease((age-.09)/.31);
  const fireAge=clamp((t-.086)/.145),fire=ease(fireAge*4)*(1-ease((fireAge-.30)/.70));
  if(fire>.01&&intensity>.0){
   const spread=(.50+7.5*intensity)*ease(fireAge*2.5),count=2+Math.round(8*intensity);
   for(let i=0;i<count;i++){
    const angle=i*2.40,offset=i===0?0:spread*(.12+hash(i,97)*.49),size=spread*(i===0?.88:.38+hash(i,2)*.44);
    draw(puff,{shift:[Math.cos(angle)*offset,Math.sin(angle)*offset,.88+size*.48+spread*fireAge*.64],scale:[size,size*.91,size*.84],tint:i%4===0?[1,.90,.51]:[1,.37,.09],alpha:fire,glow:1});
   }
  }
  if(intensity<.23){
   const size=(.27+intensity*16)*cubic(age*3.6);
   for(let i=0;i<(intensity===0?2:7);i++){
    const angle=i*2.4+age*.3, r=size*(.12+hash(i)*.38);
    draw(puff,{shift:[Math.cos(angle)*r,Math.sin(angle)*r,.6+size*(.33+hash(i,9)*.54)*age],scale:[size*.65,size*.61,size*.56],tint:[.39,.35,.29],alpha:a,glow:.15,smoke:.9});
   }
   return;
  }
  const core=[.31,.27,.24],rootColor=core.map((v,k)=>mix(hot[k],v,ease((age-.07)/.53)));
  draw(column,{center:Z,shift:[0,0,.14],scale:[Math.max(.55,cap*.57),Math.max(.55,cap*.57),stem+1],tint:rootColor,alpha:a,glow:.28,smoke:.67});
  draw(puff,{shift:[cap*.07,0,stem+1.4],scale:[Math.max(.55,cap*.88),Math.max(.55,cap*.78),Math.max(.5,crown*.95)],tint:cream.map((v,k)=>mix(v,core[k],cooled*.72)),alpha:a,glow:.26,smoke:.58});
  function billow(pos,sizes,col,opaque=1){
   rolls.push({pos,sizes,tint:col.map((v,i)=>mix(v,dusk[i],cooled*.62)),alpha:a*mix(opaque,1,ease((age-.08)/.28))});
  }
  // A low rolling skirt gives the eye a ground reference; the tall column is continuous.
  const base=2.0+cap*.59;
  for(let i=0;i<9;i++){
   const az=i*TAU/9+age*.30,offset=(.70+hash(i,18)*.3)*base;
   const p=.73+Math.sin(PI*age*.85)*1.36+hash(i,5)*.48;
   billow([Math.cos(az)*offset,Math.sin(az)*offset,p*.35],[p*1.65,p*1.34,p*.61],i%4===0?cream:rose,.69);
  }
  for(let j=0;j<12;j++){
   const h=j/12,tw=TAU*(j*.405-age*.26),flare=.48+.9*(1-h)+.31*Math.cos(j*.95);
   const width=(.52+cap*.155)*(1.06+.73*(1-h)),z=1.0+h*stem;
   billow([Math.cos(tw)*width*.29+cap*.042*h,Math.sin(tw)*width*.26,z],
    [width*flare*1.12,width*flare*1.08,Math.max(.78,stem*.143)],j%4===0?amber:rose,.97);
  }
  const shelf=stem+1,roll=age*.85,spread=ease(age*4.3);
  // Three overlapping layers: undershelf, rolling perimeter, and peaked lid. All puff volumes are stylized.
  for(let k=0;k<3;k++)for(let j=0;j<(k===2?6:10);j++){
   const total=k===2?6:10,az=2*PI*(j+.43*k)/total+(k%2?-1:1)*roll;
   const ringRadius=cap*[.61,.74,.42][k]*(.77+.28*hash(j,k+7)+.12*Math.cos(az-age*2.0));
   const round=.51+cap*[.25,.28,.29][k]*(.68+.42*hash(j,21+k));
   const curl=Math.cos(az*3.0+age*8+k*.81);
   const z=shelf+[-.60,.15,.83][k]*crown+curl*crown*.14;
   const color=k===0?(j%4===0?hot:rose):k===1?(j%3===0?rose:amber):(j%4===0?amber:cream);
   billow([Math.cos(az)*ringRadius,Math.sin(az)*ringRadius,z],
    [round*1.26,round*1.19,Math.max(.4,round*(k===1?.88:1.0)*spread)],color,k===0?.87:.96);
  }
  rolls.sort((a,b)=>Math.hypot(...sub(b.pos,currentEye))-Math.hypot(...sub(a.pos,currentEye)));
  for(const p of rolls)draw(puff,{shift:p.pos,scale:p.sizes,tint:p.tint,alpha:p.alpha,glow:.32,smoke:.86});
  gl.depthMask(false);
  const max=reduced?0:24+Math.round(24*intensity);
  for(let i=0;i<max;i++){
   const p=clamp((age-hash(i,10)*.2)/.8);if(p<=0)continue;
   const az=TAU*hash(i,11),out=cubic(p)*(6+hash(i,13)*(25+7*intensity)),up=Math.sin(PI*p)*(1.7+hash(i,14)*13);
   const k=.13+hash(i,16)*.20;
   draw(paper,{shift:[Math.cos(az)*out,Math.sin(az)*out,.13+up],scale:[k,k,.1],axis:unit([.45,.85,.37]),
    spin:reduced?.5:p*(7+i%5),tint:confetti[i%6],glow:1,alpha:a*(1-p*.65)});
  }
  gl.depthMask(true);
 }
 let currentEye=Z;
 const scoreLayer=doc?.createElement('div'),scoreHud=doc?.createElement('strong'),scoreBits=doc?.createElement('div');
 if(scoreLayer){scoreLayer.className='take-score-layer';scoreLayer.hidden=true;scoreLayer.setAttribute('aria-hidden','true');scoreHud.className='take-score-hud';scoreBits.className='take-score-bits';scoreLayer.append(scoreBits,scoreHud);canvas.parentElement?.append(scoreLayer);}
 let takeQueue=[],takeCursor=0,bank=0,flights=[];
 function makeTake(){
  flights.forEach(f=>f.node.remove());flights=[];bank=0;takeCursor=0;
  const strength=clamp(state.intensity),cue=.34+.44*strength;
  const nearby=range.map((m,i)=>({m,i})).filter(({m})=>m.name.startsWith('prop_')).map(({m,i})=>({at:m.center,cue:.13+clamp(Math.hypot(m.center[0],m.center[1])*.014,0,.36)+hash(i,3)*.041,weight:85+(i%6)*32}));
  const carries=placements.map((m,i)=>({at:m.center,cue:.13+clamp(Math.hypot(m.center[0],m.center[1])*.014,0,.36)+hash(i+146,3)*.041,weight:35+(i%3)*15}));
  takeQueue=strength<=0?[]:[...nearby,...carries].filter(e=>e.cue<=cue).concat(townCast.filter(e=>townReveal(e.cue,strength))).sort((a,b)=>a.cue-b.cue);
  canvas.dataset.takeScore=String(takeQueue.reduce((n,e)=>n+e.weight,0));
 }
 function paintTakeScore(t,vp){
  if(!scoreLayer)return;
  scoreLayer.hidden=t<.14||t>.94;
  scoreLayer.style.opacity=(1-ease((t-.84)/.10)).toFixed(3);
  const groups=new Map();
  while(takeCursor<takeQueue.length&&t>=takeQueue[takeCursor].cue){
   const e=takeQueue[takeCursor++],[x,y,z]=e.at,w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];
   const sx=w>0?clamp(.5+(vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/(2*w),.06,.91):.5;
   const sy=w>0?clamp(.5-(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/(2*w),.24,.87):.72;
   const id=Math.floor(sx*6)+':'+Math.floor(sy*4),g=groups.get(id)??{x:0,y:0,score:0};
   g.x+=sx*e.weight;g.y+=sy*e.weight;g.score+=e.weight;groups.set(id,g);
  }
  for(const [i,g] of [...groups.values()].sort((a,b)=>b.score-a.score).entries()){
   if(reduced){bank+=g.score;continue;}
   if(flights.length>=22){const f=flights.shift();bank+=f.score;f.node.remove();}
   const node=doc.createElement('span');node.textContent='+'+g.score.toLocaleString();scoreBits.append(node);
   flights.push({node,t:t+Math.min(i,8)*.0036,x:g.x/g.score,y:g.y/g.score,score:g.score,lane:i%5});
  }
  flights=flights.filter(f=>{
   const q=clamp((t-f.t)/.080),b=ease(q),fan=(f.lane-2)*.018*Math.sin(PI*b);
   if(q>=1){bank+=f.score;f.node.remove();return false;}
   f.node.style.left=(100*(mix(f.x,.93,b)+fan)).toFixed(2)+'%';
   f.node.style.top=(100*(mix(f.y,.062,b)-.065*Math.sin(PI*b)-fan*.45)).toFixed(2)+'%';
   f.node.style.opacity=((t<f.t?0:1-ease((q-.69)/.31))).toFixed(2);return true;
  });
  canvas.dataset.takeBank=String(bank);
  const next=bank.toLocaleString()+' pts';if(scoreHud.textContent!==next)scoreHud.textContent=next;
 }
 function paint(at){
  if(destroyed)return;
  raf=requestAnimationFrame(paint);
  const aspect=fit(),now=(at-start)/1000;
  const detonation=state.phase==='detonation',results=state.phase==='results',t=detonation?sampleFinale(at,finaleAt,finaleSpan,state.finaleProgress):clamp(state.finaleProgress),shade=results?0:detonation?backdropFade(t):1;
  const singleFlash=detonation&&!reduced?.46*Math.max(0,1-Math.abs((t-.112)/.026))*clamp(state.intensity*2.2+.08):0;
  gl.clearColor(...skyRGB.map((v,i)=>mix(v*shade,[1,.89,.57][i],singleFlash)),1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  if((results||detonation&&t>=.25)&&canvas.dataset.body)delete canvas.dataset.body;
  if(!detonation){if(scoreLayer)scoreLayer.hidden=true;if(flashLayer)flashLayer.hidden=true;}
  if(renderIssue||(!assetsReady&&detonation)||shade<.006)return;
  focusStage=reduced?state.stage:mix(focusStage,state.stage,.055);
  const orbit=reduced?0:Math.sin(now*.32)*.075;
  let cam;
  if(detonation||results)cam=cameraTrack(results?1:t,aspect,reduced);
  else{
   const d=mix(10.35,14.3,focusStage/8)*(1+clamp((1.23-aspect)*.50,0,.41)),a=-2.16+orbit;
   cam={eye:[Math.cos(a)*d,Math.sin(a)*d,d*.38],focus:[0,0,mix(1.29,2.36,focusStage/8)]};
   if(state.phase==='countdown'){const e=ease((4-(Number(state.countdown)||0))/4);const goal=cameraTrack(0,aspect,reduced);cam={eye:cam.eye.map((x,i)=>mix(x,goal.eye[i],e)),focus:cam.focus.map((x,i)=>mix(x,goal.focus[i],e))};}
  }
  currentEye=cam.eye;
  const vp=multiply(project(aspect),view(cam.eye,cam.focus));
  const shell=bodies[state.stage], posZ=(shell?.center[2]??1.35)*liveScale;
  const screenW=vp[11]*posZ+vp[15];
  if(screenW>0){
   canvas.dataset.intakeX=String(.5+.5*(vp[8]*posZ+vp[12])/screenW);
   canvas.dataset.intakeY=String(.5-.5*(vp[9]*posZ+vp[13])/screenW);
  }
  if(flashLayer){
   const power=clamp(state.intensity),whiten=detonation&&!reduced&&power>0?ease((t-.089)/.026)*(1-ease((t-.117)/.080))*clamp(power*2.3+.06):0;
   flashLayer.hidden=whiten<.005;
   if(whiten>=.005){flashLayer.style.setProperty('--fx-x',100*clamp(Number(canvas.dataset.intakeX)||.5)+'%');flashLayer.style.setProperty('--fx-y',100*clamp(Number(canvas.dataset.intakeY)||.56)+'%');flashLayer.style.opacity=String(whiten);}
  }
  gl.uniformMatrix4fv(uni.VP,false,vp);
  gl.uniform3fv(uni.Eye,cam.eye);gl.uniform3fv(uni.Sky,skyLinear);gl.uniform1f(uni.Fade,shade+singleFlash*.75);
  const finish=stageFinish(detonation?t:0,detonation?state.intensity:0);
  gl.uniform4f(uni.Scenery,finish.t,finish.depth,finish.radius,finish.strength);gl.uniform1f(uni.Glaze,finish.glaze);gl.uniform1f(uni.Quiet,Number(reduced));
  if(detonation){canvas.dataset.glaze=finish.glaze.toFixed(3);canvas.dataset.crater=finish.depth.toFixed(3);}
  for(const mesh of townRender)draw(mesh,{surface:1});
  for(const [i,m] of range.entries()){
   const cue=.13+clamp(Math.hypot(m.center[0],m.center[1])*.014,0,.36)+hash(i,3)*.041;
   const moving=detonation&&state.intensity>0&&cue<=.34+.44*state.intensity&&m.name.startsWith('prop_');
   if(moving&&m.pieces&&!reduced&&t>.34+Math.hypot(...m.center)*.013){
    const motion=propMotion(t,i,m.center,state.intensity,false),split=ease((t-.36-Math.hypot(...m.center)*.013)/.34);
    for(const [j,p] of m.pieces.entries()){
     const dir=unit(sub(p.center,m.center)),shift=motion.shift.map((v,k)=>v+dir[k]*split*(.72+hash(j,i)));
     draw(p,{...motion,shift,spin:motion.spin+split*j*.51,center:m.center});
    }
   }else draw(m,moving?propMotion(t,i,m.center,state.intensity,reduced):{surface:Number(m.name==='static_range')});
  }
  for(const [i,p] of placements.entries()){
   const cue=.13+clamp(Math.hypot(p.center[0],p.center[1])*.014,0,.36)+hash(i+146,3)*.041;
   const q=detonation&&state.intensity>0&&cue<=.34+.44*state.intensity?propMotion(t,i+146,p.center,state.intensity,reduced):{shift:Z,axis:U,spin:0};
   draw(p.m,{...q,shift:p.shift.map((x,j)=>x+q.shift[j]),scale:p.size,tint:p.color});
  }
  if(!results)paintCats(t,at,detonation,vp);else if(speech)speech.hidden=true;
  if(!results&&(!detonation||t<.25)){
   const dissolve=detonation?1-ease((t-.12)/.11):1;
   body(at,dissolve,detonation);
   if(state.phase==='research')paintTokens(at,vp);
  }
  if(detonation){
   const strength=clamp(state.intensity);
   canvas.dataset.cloud=t>.16?(strength>=.23?'plume':'puff'):'waiting';
   effects(t,strength);paintTakeScore(t,vp);
  }
 }
 const fetchAsset=(name)=>fetch(new URL('./assets/'+name+'.mesh.json?v=4',import.meta.url),{signal:abort.signal}).then(r=>{
  if(!r.ok)throw Error('Missing Blender asset '+name);return r.json();
 });
 const loaded=name=>Promise.resolve().then(()=>loadAsset?loadAsset(name):fetchAsset(name)).then(j=>{if(!Array.isArray(j.meshes)||!j.meshes.length)throw Error('Empty Blender asset '+name);return j.meshes;});
 const ready=Promise.all([loaded('rig'),loaded('range')]).then(([rig,land])=>{
  if(destroyed)return;
  for(const o of rig){
   const indexed=String(o.name).match(/^body_([0-8])$/);
   const shellPlate=String(o.name).match(/^armor_([1-8])(?:_|$)/);
   if(indexed)bodies[Number(indexed[1])]=upload(o);
   else if(shellPlate&&o.positions?.length){const n=Number(shellPlate[1]);(armor[n]??=[]).push(upload(o));}
   else if(/^base_/.test(o.name)&&o.positions?.length)display.push(upload(o));
  }
  if(!bodies[0]||!bodies[8]||Array.from({length:9},(_,n)=>!bodies[n]).some(Boolean))throw Error('Missing a progressive Blender body');
  range=groupRange(land);
  const backdrop=buildBackdropTown(); townRender=[upload(backdrop.ground),upload(backdrop.mesh)];townCast=backdrop.cast;
  if(state.phase==='detonation')makeTake();
  canvas.dataset.townHomes=String(backdrop.homes);
  placements=bindPlacements(state.placements);assetsReady=true;
  canvas.dataset.scene='ready';canvas.setAttribute('aria-label','Animated miniature test range');
 }).catch(e=>{if(!destroyed)error(e);throw e;});
 ready.catch(()=>{});canvas.dataset.scene='loading';raf=requestAnimationFrame(paint);
 return {ready,update(data={}){
  const stage=Math.round(clamp(Number(data.stage??state.stage)||0,0,8)),at=performance.now();
  if(stage>state.stage)for(let n=state.stage+1;n<=stage;n++)reveals[n]=at+Math.min(310,(n-state.stage-1)*96);
  if(data.placements&&(data.placements!==state.placements||data.placements.length!==placementCount))placements=bindPlacements(data.placements);
  if((data.phase??state.phase)==='research')addTokens(data.contributions,at);else if(tokens.length)clearTokens();
  if(data.phase==='detonation' && Number.isFinite(data.finaleProgress)){
   const span=data.finaleSpanMs;
   if(Number.isFinite(span)&&span>1){
    if(finaleAt===null||Math.abs(sampleFinale(at,finaleAt,finaleSpan,0)-data.finaleProgress)>.045){finaleSpan=span;finaleAt=at-data.finaleProgress*span;}
   }
  }else if(data.phase&&data.phase!=='detonation')finaleAt=null;
  const started=data.phase==='detonation'&&state.phase!=='detonation';
  state={...state,...data,stage};
  if(started)makeTake();
 },destroy(){
  if(destroyed)return;destroyed=true;abort.abort();cancelAnimationFrame(raf);tokenRoot?.remove();scoreLayer?.remove();flashLayer?.remove();
  for(const m of all){gl.deleteBuffer(m.b);if(m.actors)gl.deleteBuffer(m.actors);}gl.deleteProgram(program);speech?.remove();
 }};
}