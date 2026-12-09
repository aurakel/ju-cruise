import * as THREE from 'three';
import { ROADS, posAt, H, roadNear, blocked, shoreDist, riverDist, surfaceAt, forestCover, WATER, SUMMIT_H, BOUND } from './world.js';
import { mergeGeometries } from './three-extra.js';
const CELL=96, LOD_NEAR=96, LOD_FAR=196, HYST=16, MAX_CELLS=18, CACHE=30, MAX_TRIS=260000, MAX_INST=3600;
const hash=(x,z,s=0)=>{const v=Math.sin(x*127.1+z*311.7+s*77.7)*43758.5453;return v-Math.floor(v);};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const distRect=(x,z,c)=>Math.hypot(Math.max(c.x-x,0,x-(c.x+CELL)),Math.max(c.z-z,0,z-(c.z+CELL)));
const detailLOD=(d,old=-1)=>d<=(old===0?LOD_NEAR+HYST:LOD_NEAR)?0:d<=(old>=0?LOD_FAR+HYST:LOD_FAR)?1:-1;
const keyOf=(x,z)=>`${Math.floor(x/CELL)}|${Math.floor(z/CELL)}`;
const slope=(x,z,s=6)=>{const y=H(x,z);return Math.max(Math.abs(H(x+s,z)-y),Math.abs(H(x-s,z)-y),Math.abs(H(x,z+s)-y),Math.abs(H(x,z-s)-y));};
function buildNative(type,detail){
  const gs=[];const add=(g,c,x,y,z,rx=0,ry=0,rz=0)=>{g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);const n=g.index?g.toNonIndexed():g;if(n!==g)g.dispose();const col=new THREE.Color(c),v=new Float32Array(n.attributes.position.count*3);for(let i=0;i<v.length;i+=3){v[i]=col.r;v[i+1]=col.g;v[i+2]=col.b;}n.setAttribute('color',new THREE.BufferAttribute(v,3));gs.push(n);};
  const box=(w,h,d,c,x,y,z,rx=0,ry=0,rz=0)=>add(new THREE.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
  const cyl=(r1,r2,h,c,x,y,z,rx=0,ry=0,rz=0,seg=detail?10:6)=>add(new THREE.CylinderGeometry(r1,r2,h,seg),c,x,y,z,rx,ry,rz);
  const cone=(r,h,c,x,y,z,rx=0,ry=0,rz=0,seg=detail?10:6)=>add(new THREE.ConeGeometry(r,h,seg),c,x,y,z,rx,ry,rz);
  const ico=(r,c,x,y,z,sx=1,sy=1,sz=1)=>{const g=new THREE.IcosahedronGeometry(r,detail?1:0);g.scale(sx,sy,sz);const p=g.attributes.position;for(let i=0;i<p.count;i++){const ax=p.getX(i),ay=p.getY(i),az=p.getZ(i),m=1+.12*Math.sin(ax*11+az*7+ay*5);p.setXYZ(i,ax*m,ay*m,az*m);}g.computeVertexNormals();add(g,c,x,y,z);};
  if(type==='cliff'){ico(.55,0x7b7a74,0,.55,0,1.8,1.7,1.2); ico(.45,0x8d8b85,.52,.42,.2,1.1,1.0,.9); if(detail) ico(.28,0x6d6c66,-.48,.34,-.18,.8,.75,.7);}
  else if(type==='scree'){for(let i=0;i<(detail?4:2);i++)ico(.18+.04*i,[0x86847e,0x77756f,0x96948e,0x6f6e68][i],(i-.8)*.22,.12+.03*i,(i%2?.15:-.12));}
  else if(type==='hay'){cyl(.38,.38,.58,0xcaa04f,0,.29,0,0,0,Math.PI/2);if(detail)cyl(.12,.12,.62,0xe6ca82,0,.29,0,0,0,Math.PI/2);}
  else if(type==='orchard'){cyl(.08,.1,.9,0x6e5137,0,.45,0); ico(.42,0x5e9d49,0,.98,0,1.4,1.2,1.4); if(detail){ico(.22,0x74b85f,.26,1.08,.1,.9,1,.9); ico(.18,0x4d8a3a,-.22,.9,-.16,.85,.9,.85);} }
  else if(type==='vine'){for(let i=0;i<(detail?4:3);i++){const z=i*.3-.45; box(1.5,.05,.06,0x7d5a39,0,.4,z); for(const x of [-.65,0,.65]){cyl(.035,.035,.82,0x6e5137,x,.41,z); box(.22,.18,.14,0x5b963f,x,.78,z); if(detail) box(.18,.15,.14,0x74ac58,x,.98,z+.04);} } }
  else if(type==='reed'){for(let i=0;i<(detail?10:6);i++){const a=i*2.2,r=(i%3)*.07; box(.05,.75+.05*(i%3),.05,0x94b85e,Math.cos(a)*r,.38+(.03*i),Math.sin(a)*r,0,0,a*.2); if(detail&&i<5) box(.09,.16,.03,0xd6bf78,Math.cos(a)*r,.86+(.03*i),Math.sin(a)*r+.02,0,0,a);} }
  else if(type==='dock'){box(1.8,.12,.9,0x9b7249,0,.16,0); for(const x of [-.72,0,.72]) box(.08,.44,.08,0x6e5137,x,-.04,-.3); }
  else if(type==='boat'){box(1.3,.22,.54,0x8d5b3a,0,.18,0); box(1.05,.18,.36,0xe9ecef,0,.34,0); if(detail){cyl(.03,.03,.76,0x6e5137,0,.74,0); box(.42,.24,.02,0xffffff,.13,.84,0);} }
  else if(type==='rail'){box(1.8,.08,.1,0xc7ccd1,0,.6,0); box(1.8,.07,.08,0xc7ccd1,0,.86,0); for(const x of [-.72,0,.72]) box(.08,.9,.08,0x8f969c,x,.45,0); }
  else if(type==='post'){box(.1,.72,.1,0xf8f9fa,0,.36,0); box(.12,.16,.12,0x1d2340,0,.62,0); box(.12,.08,.12,0xff6b6b,0,.3,0); }
  else if(type==='portal'){box(2.4,1.9,.42,0x8a8f93,0,.95,0); box(1.4,1.5,.5,0x29333d,0,.95,.05); }
  else if(type==='hut'){box(1.6,1.0,1.2,0xd8c2a4,0,.5,0); cone(1.1,.9,0x8d5a3b,0,1.42,0,0,Math.PI/4); box(.34,.52,.08,0x6e5137,0,.34,.64); }
  else if(type==='silo'){cyl(.32,.36,1.3,0xb6bec5,0,.65,0); cone(.34,.28,0x8f969c,0,1.45,0); }
  else if(type==='ferris'){for(const sx of [-.58,.58]) box(.12,1.6,.12,0x9099a2,sx,.82,0,0,0,sx<0?.2:-.2); cyl(.92,.92,.1,0xa3abb4,0,1.46,0,0,0,Math.PI/2,detail?20:12); for(let i=0;i<8;i++){const a=i*Math.PI*2/8,x=Math.cos(a)*.9,y=1.46+Math.sin(a)*.9; box(.12,.12,.12,0xffd43b,x,y,0); box(Math.max(.08,Math.abs(x)),.04,.04,0xc7ccd1,x*.5,(y+1.46)/2,0); box(.04,Math.max(.08,Math.abs(y-1.46)),.04,0xc7ccd1,x/2,1.46+(y-1.46)/2,0);} }
  else if(type==='crane'){box(.18,2.4,.18,0xffd43b,0,1.2,0); box(2.2,.12,.12,0xffd43b,1.08,2.28,0); box(.09,.9,.09,0x6c757d,1.98,1.8,0); }
  else if(type==='plane'){box(1.8,.18,.42,0xe9ecef,0,.28,0); box(.48,.18,.2,0x4dabf7,.76,.35,0); box(2.1,.06,.42,0xe9ecef,0,.32,0,0,0,Math.PI/2); box(.7,.05,.25,0xe9ecef,-.65,.52,0,0,0,Math.PI/2); }
  else if(type==='grandstand'){for(let i=0;i<(detail?4:3);i++) box(1.8-i*.28,.26,1.1,0xc8ced4,0,.13+i*.26,-.18-i*.22); box(2,.1,.35,0x5f6b75,0,1.1,.5); }
  else if(type==='bridge'){box(2.2,.16,.9,0x9099a3,0,.4,0); for(const x of [-.95,.95]) box(.08,.8,.08,0x767d84,x,0,.0); }
  const g=mergeGeometries(gs); gs.forEach(gg=>gg.dispose()); g.computeBoundingBox(); const bb=g.boundingBox, size=bb.getSize(new THREE.Vector3()), ctr=bb.getCenter(new THREE.Vector3()); g.translate(-ctr.x,-bb.min.y,-ctr.z); g.scale(1/Math.max(.001,size.x),1/Math.max(.001,size.y),1/Math.max(.001,size.z)); g.computeBoundingSphere();
  return [{g,mat:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,metalness:['rail','post','crane','silo'].includes(type)?.15:.04})}];
}
const TYPES=['cliff','scree','hay','orchard','vine','reed','dock','boat','rail','post','portal','hut','silo','ferris','crane','plane','grandstand','bridge'];
function makeModels(){const out=new Map(); for(const t of TYPES){ out.set(t+':0',buildNative(t,true)); out.set(t+':1',buildNative(t,false)); } return out; }
function nearOccupied(occ,x,z,r){const ix=Math.floor(x/10),iz=Math.floor(z/10);for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(const p of occ.get(`${ix+i}|${iz+j}`)||[])if(Math.hypot(p.x-x,p.z-z)<p.r+r+.9)return true;return false;}
function addOcc(occ,p){const k=`${Math.floor(p.x/10)}|${Math.floor(p.z/10)}`; if(!occ.has(k))occ.set(k,[]); occ.get(k).push(p);} 
function makePlan(places){
  const props=[], occ=new Map();
  const tryAdd=(type,x,z,w,h,d,ry=0,r=Math.max(w,d)*.55)=>{ if(Math.abs(x)>(typeof BOUND==='undefined'?1185:BOUND-45)||Math.abs(z)>(typeof BOUND==='undefined'?1185:BOUND-45)||nearOccupied(occ,x,z,r)||blocked(x,z,r*.7)) return; const y=H(x,z); if(y<WATER+.1) return; const p={type,x,y:y+.02,z,w,h,d,ry,r}; props.push(p); addOcc(occ,p); };
  // Roadside infrastructure and mountain roads.
  for(const rd of ROADS){
    if(!['road','dirt','gasse'].includes(rd.kind)) continue;
    for(let s=12;s<rd.len-12;s+=rd.city?24:14){
      const p=posAt(rd,s), alt=p.y, side=hash(p.x,p.z)>.5?1:-1, edge=rd.w/2+1.6;
      if(!rd.city){
        const ox=p.x-p.tz*(edge+.45)*side, oz=p.z+p.tx*(edge+.45)*side, drop=H(ox-p.tz*4*side,oz+p.tx*4*side)-alt;
        if(Math.abs(drop)>1.6 && hash(ox,oz,2)>.22) tryAdd('rail',ox,oz,1.8,.9,.12,Math.atan2(p.tx,p.tz));
        const px=p.x-p.tz*(edge+2.5)*side, pz=p.z+p.tx*(edge+2.5)*side; if(hash(px,pz,3)>.45) tryAdd('post',px,pz,.14,.72,.14,0,.3);
        if((alt>42||slope(p.x,p.z,8)>2.1) && hash(p.x,p.z,5)>.74) { const rx=p.x-p.tz*(rd.w/2+6.5)*side, rz=p.z+p.tx*(rd.w/2+6.5)*side; tryAdd(hash(rx,rz,6)>.45?'cliff':'scree',rx,rz,2.6,2.0,2.2,hash(rx,rz,7)*6.28,1.7); }
      }
      if(rd.kind==='road' && !rd.city && riverDist(p.x,p.z)<32 && hash(p.x,p.z,14)>.88) tryAdd('bridge',p.x,p.z,2.2,.8,.9,Math.atan2(p.tx,p.tz),1.4);
    }
  }
  // Alpine terrain, huts, scree and viewpoints.
  for(let z=-1100;z<=1100;z+=28) for(let x=-1100;x<=1100;x+=28){
    const xx=x+hash(x,z,1)*14, zz=z+hash(x,z,2)*14, y=H(xx,zz), sl=slope(xx,zz,7), nr=roadNear(xx,zz), fc=forestCover.at(xx,zz), surf=surfaceAt(xx,zz), k=hash(xx,zz,3);
    if(y>42 && sl>1.35 && surf!=='water') { if(k>.72) tryAdd(k>.9?'cliff':'scree',xx,zz,2.8,2.2,2.3,hash(xx,zz,4)*6.28,1.8); }
    if(y>51 && y<SUMMIT_H+4 && nr && nr.e>9 && nr.e<26 && k>.94) { tryAdd('hut',xx,zz,1.9,2.1,1.7,hash(xx,zz,5)*6.28,1.3); if(hash(xx,zz,8)>.55) tryAdd('post',xx+2.4,zz,.14,.72,.14,0,.3); }
    if(y>46 && nr && nr.e>7 && nr.e<22 && k<.028) tryAdd('bench',xx,zz,1.5,.8,.5,0,1); // ignored if no model
  }
  // Farmland: hay bales, orchards, vineyards, barns/silos.
  for(let z=-1050;z<=1050;z+=34) for(let x=-1050;x<=1050;x+=34){
    const xx=x+hash(x,z,11)*18, zz=z+hash(x,z,12)*18, y=H(xx,zz), nr=roadNear(xx,zz), fc=forestCover.at(xx,zz), surf=surfaceAt(xx,zz), k=hash(xx,zz,13);
    if(y<7||y>31||surf!=='grass'||fc>.18||shoreDist(xx,zz)<22||riverDist(xx,zz)<24||!nr||nr.e<10||nr.e>70) continue;
    if(k>.9) { tryAdd('silo',xx,zz,.8,1.7,.8,0,1); if(hash(xx,zz,15)>.45) tryAdd('hut',xx+2.6,zz+1.4,1.9,2.1,1.7,hash(xx,zz,16)*6.28,1.4); }
    else if(k>.66) tryAdd('orchard',xx,zz,1.4,1.7,1.4,0,1.1);
    else if(k>.4) tryAdd('hay',xx,zz,.8,.65,.8,hash(xx,zz,14)*6.28,.55);
    else if(k>.22) tryAdd('vine',xx,zz,1.8,1.2,1.2,hash(xx,zz,17)*Math.PI,.9);
  }
  // Waterfront and rivers.
  for(let z=-1120;z<=1120;z+=22) for(let x=-1120;x<=1120;x+=22){
    const xx=x+hash(x,z,21)*10, zz=z+hash(x,z,22)*10, y=H(xx,zz), sh=shoreDist(xx,zz), rv=riverDist(xx,zz), k=hash(xx,zz,23);
    if(y<WATER+.2 || blocked(xx,zz,.7)) continue;
    if(sh>0 && sh<16 && k>.42) { if(k>.86) tryAdd('dock',xx,zz,1.8,.3,.9,hash(xx,zz,24)*6.28,1.1); else if(k>.78) tryAdd('boat',xx,zz,1.4,.95,.7,hash(xx,zz,25)*6.28,.95); else tryAdd('reed',xx,zz,.7,1.1,.7,0,.45); }
    else if(rv>0 && rv<18 && k>.58) tryAdd('reed',xx,zz,.7,1.1,.7,0,.45);
  }
  // Named excursion places from existing place data.
  const placeVals=Object.values(places||{});
  const pick=(name)=>placeVals.filter(p=>String(p.name||'').toLowerCase().includes(name));
  for(const p of pick('freizeitpark')) tryAdd('ferris',p.x+6,p.z+4,3.4,3.2,1.3,0,2.4);
  for(const p of pick('hafen')) tryAdd('crane',p.x+8,p.z-6,2.3,2.6,1.2,.2,1.8);
  for(const p of pick('flugplatz')) tryAdd('plane',p.x+10,p.z,2.2,1.2,2.3,Math.PI/2,1.5);
  for(const p of pick('rennstrecke')) tryAdd('grandstand',p.x+8,p.z-4,2.2,1.3,1.4,.2,1.6);
  return props.filter(p=>TYPES.includes(p.type));
}
export class WorldDetailLayer{
  constructor(scene, places={}){this.scene=scene;this.enabled=new URLSearchParams(location.search).get('p9')!=='off';this.models=null;this.cells=new Map();this.active=new Map();this.cache=new Map();this.queue=[];this.x=Infinity;this.z=Infinity;this.tris=0;this.instances=0;this.built=0;this.evicted=0;if(!this.enabled)return;this.models=makeModels();for(const p of makePlan(places)){const k=keyOf(p.x,p.z);let c=this.cells.get(k);if(!c){const [ix,iz]=k.split('|').map(Number);c={key:k,x:ix*CELL,z:iz*CELL,props:[]};this.cells.set(k,c);}c.props.push(p);} }
  build(cell,lod){const ck=`${cell.key}:${lod}`;let cached=this.cache.get(ck);if(cached){this.cache.delete(ck);this.cache.set(ck,cached);return cached;}const group=new THREE.Group();const dummy=new THREE.Object3D();let tris=0,inst=0;for(const type of new Set(cell.props.map(p=>p.type))){if(lod===1&&['dock','boat','ferris','crane','plane','grandstand'].includes(type)) continue;const props=cell.props.filter(p=>p.type===type);const variants=this.models.get(`${type}:${lod}`)||[];for(const t of variants){const n=((t.g.index?.count??t.g.attributes.position.count)/3)*props.length; if(tris+n>MAX_TRIS||inst+props.length>MAX_INST) continue; const mesh=new THREE.InstancedMesh(t.g,t.mat,props.length); props.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z); dummy.rotation.set(0,p.ry,0); dummy.scale.set(p.w,p.h,p.d); dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix);}); mesh.instanceMatrix.needsUpdate=true; mesh.computeBoundingSphere(); mesh.receiveShadow=true; mesh.castShadow=false; group.add(mesh); tris+=n; inst+=props.length; }}
    const out={key:ck,group,tris,inst,lod}; this.cache.set(ck,out); this.built++; return out;
  }
  detach(cell){const a=this.active.get(cell); if(!a) return; this.scene.remove(a.group); this.active.delete(cell); this.tris-=a.tris; this.instances-=a.inst; }
  update(x,z,h=0,speed=0,quality='hoch'){ if(!this.enabled) return; const low=quality==='niedrig', medium=quality==='mittel'; const limit=low?8:medium?12:MAX_CELLS; const ahead=clamp(Math.abs(speed)*.9,24,88)*(speed<0?-1:1); const px=x+Math.sin(h)*ahead, pz=z+Math.cos(h)*ahead; if(quality!==this.quality||Math.hypot(x-this.x,z-this.z)>6||Math.hypot(px-(this.px??Infinity),pz-(this.pz??Infinity))>10){ this.quality=quality; this.x=x; this.z=z; this.px=px; this.pz=pz; const want=[...this.cells.values()].map(c=>{const old=this.active.get(c)?.lod??-1; const d=distRect(x,z,c), fut=distRect(px,pz,c), lod=low&&d<=LOD_FAR?1:low?-1:detailLOD(d,old); return {c,lod,rank:Math.min(d,fut+12)};}).filter(o=>o.lod>=0).sort((a,b)=>a.rank-b.rank).slice(0,limit); const keep=new Set(want.map(o=>o.c)); for(const c of [...this.active.keys()]) if(!keep.has(c)) this.detach(c); this.queue=want.filter(o=>this.active.get(o.c)?.lod!==o.lod); }
    const next=this.allowBuild===false?null:this.queue.shift(); if(next){ const b=this.build(next.c,next.lod), old=this.active.get(next.c); if(this.tris-(old?.tris??0)+b.tris<=MAX_TRIS && this.instances-(old?.inst??0)+b.inst<=MAX_INST){ this.detach(next.c); this.scene.add(b.group); this.active.set(next.c,b); this.tris+=b.tris; this.instances+=b.inst; }}
    for(const [k,b] of this.cache){ if(this.cache.size<=CACHE) break; if([...this.active.values()].includes(b)) continue; for(const m of b.group.children){ m.dispose(); } this.cache.delete(k); this.evicted++; }
  }
  stats(){return {enabled:this.enabled,cells:this.cells.size,active:this.active.size,cached:this.cache.size,triangles:this.tris,instances:this.instances,built:this.built,evicted:this.evicted,pending:this.queue.length};}
}
