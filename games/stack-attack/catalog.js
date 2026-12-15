export const RADIUS=3.65;
export const SPINNER_TIERS = Object.freeze([
 {tier:'easy',from:0,to:.50,color:'#65f2d3'},
 {tier:'medium',from:.50,to:.80,color:'#ffd079'},
 {tier:'hard',from:.80,to:1,color:'#ff8b96'},
].map(Object.freeze));
export const PALETTE=['#74ead9','#ffc46a','#af9bff','#ff8079','#ace677','#7cb9ff','#ffdca2','#ffa1db'];
const box=(x,y,z,offset=[0,0,0],paint='base')=>({shape:'box',size:[x,y,z],offset,paint});
const ball=(r,offset=[0,0,0],paint='base')=>({shape:'sphere',size:[r],offset,paint});
const round=(top,bottom,h,offset=[0,0,0],paint='base')=>({shape:'cylinder',size:[top,bottom,h],offset,paint});
export const Catalog={
  parcel:{name:'Parcel',tier:'easy',base:'#df9650',mass:1,parts:[box(1.35,.65,1.09)]},
  pizza:{name:'Pizza box',tier:'easy',base:'#f0c489',mass:1,parts:[box(1.52,.26,1.52)]},
  book:{name:'Big book',tier:'easy',base:'#d55872',mass:1.2,parts:[box(1.22,.32,1.58)]},
  crate:{name:'Fruit crate',tier:'easy',base:'#c68859',mass:1.5,parts:[box(1.25,.79,1.11)]},
  paint:{name:'Paint tin',tier:'medium',base:'#3c91ca',mass:1.5,parts:[round(.56,.54,1.02)]},
  pot:{name:'Plant pot',tier:'medium',base:'#ce6950',mass:1.2,parts:[round(.72,.42,.84)]},
  microwave:{name:'Microwave',tier:'medium',base:'#8b9ab4',mass:2.5,parts:[box(1.65,.91,.97)]},
  spool:{name:'Cable spool',tier:'medium',base:'#8f6ecd',mass:1.55,parts:[round(.58,.58,.15,[0,.47,0]),round(.31,.31,.79,[0,0,0],'dark'),round(.58,.58,.15,[0,-.47,0])]},
  bowling:{name:'Bowling ball',tier:'hard',base:'#813ebf',mass:3.25,parts:[ball(.61)]},
  cone:{name:'Traffic cone',tier:'hard',base:'#f37b27',mass:1.15,parts:[box(1.25,.16,1.25,[0,-.55,0],'dark'),round(.08,.52,1.15,[0,.04,0])]},
  chair:{name:'Lawn chair',tier:'hard',base:'#69d42e',mass:1.7,parts:[box(1.1,.16,1.02,[0,-.06,0]),box(1.08,.89,.13,[0,.39,.49]),...[-.43,.43].flatMap(x=>[-.37,.37].map(z=>box(.135,.70,.135,[x,-.48,z],'dark')))]},
  dumbbell:{name:'Dumbbell',tier:'hard',base:'#385c78',mass:4.0,parts:[ball(.48,[-.61,0,0]),box(1.21,.18,.18,[0,0,0],'light'),ball(.48,[.61,0,0])]},
};
export function available(tier){return Object.keys(Catalog).filter(key=>Catalog[key].tier===tier);}
export function clamp(n,min,max){return Math.max(min,Math.min(n,max));}
export function aimInside(x,z){const r=Math.hypot(x,z),limit=RADIUS-.12;return r>limit?[x*limit/r,z*limit/r]:[x,z];}
