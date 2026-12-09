import * as THREE from 'three';
import { URBAN_CELL, distanceToRect, wantsUrban, facadeDetails } from './urban-plan.js';
import { urbanEnabled } from './urban-material.js';
import { ROADS,posAt,roadY,roadNear,onOtherRoad,blocked,H,WATER,walkW } from './world.js';
const CACHE=36, PARTS=2600, ACTIVE_LIMIT=24000;
export const urbanPanels=[];
const key=(x,z)=>`${Math.floor(x/URBAN_CELL)}|${Math.floor(z/URBAN_CELL)}`;
const hash=(x,z,s=0)=>{const v=Math.sin(x*12.9898+z*78.233+s*17.719)*43758.5453123;return v-Math.floor(v);};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const maybeClear=(x,z,r=1.1)=>!blocked(x,z,r)&&(!(roadNear(x,z)?.e<1.15));
const maybeGround=(x,z)=>H(x,z)+.06;
export class UrbanDetails{
 constructor(scene,foot){
  this.scene=scene;this.cells=new Map();this.active=new Set();this.cache=new Map();this.queue=[];this.x=Infinity;this.z=Infinity;this.built=0;this.evicted=0;this.instances=0;this.enabled=urbanEnabled&&new URLSearchParams(location.search).get('urbanDetails')!=='off';if(!this.enabled)return;
  const cell=(x,z)=>{const k=key(x,z);let t=this.cells.get(k);if(!t){t={key:k,panels:[],extra:[],bounds:{minX:x,minZ:z,maxX:x,maxZ:z},meshes:null,count:0};this.cells.set(k,t);}return t;};
  const extend=(t,x,z,r=1)=>{t.bounds.minX=Math.min(t.bounds.minX,x-r);t.bounds.maxX=Math.max(t.bounds.maxX,x+r);t.bounds.minZ=Math.min(t.bounds.minZ,z-r);t.bounds.maxZ=Math.max(t.bounds.maxZ,z+r);};
  const push=(p,r=1.2)=>{const t=cell(p.x,p.z);t.extra.push(p);extend(t,p.x,p.z,r);};
  const addRect=(x,z,sx,sz,ry,c,y)=>push({shape:'box',x,y,z,sx,sy:y?.sy||0,sz,ry,c});
  for(const p of urbanPanels){const t=cell(p.x,p.z);t.panels.push(p);extend(t,p.x,p.z,p.len*.5+1);} 
  const Fof=b=>{const s=Math.sin(b.ry),c=Math.cos(b.ry);return (u,v)=>[b.x+c*u+s*v,b.z-s*u+c*v];};
  // Pipes / facade fallpipes at buildings.
  for(const b of foot){if(b.h<5||b.h>50||b.roof==='none')continue;const F=Fof(b);for(const u of [-b.w/2+.25,b.w/2-.25]){const [x,z]=F(u,b.d/2+.15);push({shape:'box',x,y:b.gy+b.h*.5,z,sx:.12,sy:b.h,sz:.14,ry:b.ry,c:0x616768},Math.max(1,b.h*.5));}}
  // Street details, drains, bins and planters along roads.
  for(const r of ROADS){if(!r.city||r.kind!=='road')continue;for(let s=22;s<r.len-15;s+=38){const p=posAt(r,s);if(p.y<WATER+1||onOtherRoad(p.x,p.z,r,3)||Math.abs(posAt(r,s+1).y-posAt(r,s-1).y)>.2)continue;const side=(Math.floor(s/38)%2?1:-1),off=r.w*.21*side,x=p.x-p.tz*off,z=p.z+p.tx*off;
   push({shape:'disc',x,y:p.y+roadY(r)+.026,z,sx:.76,sy:.035,sz:.76,ry:0,c:0x55595d},1.3);
   for(let i=-2;i<=2;i++)push({shape:'box',x:x+i*.105,y:p.y+roadY(r)+.046,z,sx:.025,sy:.012,sz:.5-Math.abs(i)*.07,ry:0,c:0x34393d},.8);
   const dx=p.x-p.tz*(r.w*.5-.38)*side,dz=p.z+p.tx*(r.w*.5-.38)*side,ry=Math.atan2(p.tx,p.tz);push({shape:'box',x:dx,y:p.y+roadY(r)+.025,z:dz,sx:.38,sy:.028,sz:.62,ry,c:0x45484b},1);for(let i=-2;i<=2;i++)push({shape:'box',x:dx+p.tx*i*.105,y:p.y+roadY(r)+.042,z:dz+p.tz*i*.105,sx:.32,sy:.012,sz:.025,ry,c:0x22282b},.8);
   if(s%3===1){const bx=p.x-p.tz*(r.w/2+walkW(r)-.65)*side,bz=p.z+p.tx*(r.w/2+walkW(r)-.65)*side;const rn=roadNear(bx,bz);if(rn?.r===r&&rn.e>1.8&&maybeClear(bx,bz,.65)&&!onOtherRoad(bx,bz,r,2)){const y=H(bx,bz);if(Math.floor(s/38)%2===0){push({shape:'box',x:bx,y:y+.40,z:bz,sx:.38,sy:.8,sz:.38,ry,c:0x454e49},1);push({shape:'box',x:bx,y:y+.83,z:bz,sx:.44,sy:.09,sz:.44,ry,c:0x777e76},1);}else{push({shape:'disc',x:bx,y:y+.2,z:bz,sx:.66,sy:.4,sz:.66,ry,c:0x9b7960},1);push({shape:'disc',x:bx,y:y+.42,z:bz,sx:.57,sy:.07,sz:.57,ry,c:0x5a4836},1);for(let k=0;k<5;k++){const a=k*Math.PI*2/5,fx=bx+.19*Math.cos(a),fz=bz+.19*Math.sin(a);push({shape:'box',x:fx,y:y+.59,z:fz,sx:.12,sy:.29,sz:.12,ry:a,c:0x448443},.6);push({shape:'disc',x:fx,y:y+.76,z:fz,sx:.16,sy:.07,sz:.16,ry:a,c:k%2?0xe97e96:0xffd765},.4);}}}}
  }}
  // Helper clusters
  const table=(x,z,y,r=0,parasol=true)=>{push({shape:'disc',x,y:y+.37,z,sx:.75,sy:.07,sz:.75,ry:r,c:0x8d6b52},.8);push({shape:'box',x,y:y+.37,z,sx:.08,sy:.72,sz:.08,ry:r,c:0x5c4033},.8);for(const a of [0,Math.PI/2,Math.PI,3*Math.PI/2]){const cx=x+Math.cos(a+.3)*.58,cz=z+Math.sin(a+.3)*.58;push({shape:'box',x:cx,y:y+.25,z:cz,sx:.16,sy:.46,sz:.16,ry:a,c:0x495057},.5);push({shape:'box',x:cx,y:y+.46,z:cz,sx:.30,sy:.05,sz:.24,ry:a,c:0x8d6b52},.5);}if(parasol){push({shape:'box',x,y:y+1.25,z,sx:.06,sy:1.6,sz:.06,ry:r,c:0xadb5bd},.9);push({shape:'disc',x,y:y+2.07,z,sx:2.15,sy:.12,sz:2.15,ry:r,c:(hash(x,z)>.5?0xf783ac:0xffd43b)},1.4);}};
  const bench=(x,z,y,ry=0)=>{push({shape:'box',x,y:y+.45,z,sx:1.7,sy:.08,sz:.46,ry,c:0x8d5a3b},1);push({shape:'box',x,y:y+.78,z,sx:1.7,sy:.54,sz:.08,ry,c:0x8d5a3b},1);for(const u of[-.68,.68])push({shape:'box',x:x+Math.sin(ry)*u,y:y+.22,z:z+Math.cos(ry)*u,sx:.08,sy:.44,sz:.44,ry,c:0x343a40},.7);};
  const planter=(x,z,y,r=.75)=>{push({shape:'disc',x,y:y+.22,z,sx:r,sy:.44,sz:r,ry:0,c:0x9b7960},r);push({shape:'disc',x,y:y+.42,z,sx:r*.86,sy:.08,sz:r*.86,ry:0,c:0x5a4836},r);for(let i=0;i<6;i++){const a=i*Math.PI*2/6,fx=x+Math.cos(a)*r*.27,fz=z+Math.sin(a)*r*.27;push({shape:'box',x:fx,y:y+.70,z:fz,sx:.13,sy:.33,sz:.13,ry:a,c:i%2?0x448443:0x5c9a49},.5);if(i<4)push({shape:'disc',x:fx,y:y+.9,z:fz,sx:.18,sy:.08,sz:.18,ry:0,c:[0xffd765,0xe97e96,0x74c0fc,0xffffff][i]},.4);} };
  const container=(x,z,y,ry=0,c=0x1f6feb)=>{push({shape:'box',x,y:y+1.1,z,sx:4.6,sy:2.2,sz:2.1,ry,c},2.8);for(const u of[-1.95,1.95])for(const v of[-.72,.72])push({shape:'box',x:x+Math.cos(ry)*u+Math.sin(ry)*v,y:y+1.1,z:z-Math.sin(ry)*u+Math.cos(ry)*v,sx:.07,sy:2.0,sz:.06,ry,c:0xffffff},.4);};
  const hedge=(x,z,y,w,d,ry=0)=>push({shape:'box',x,y:y+.45,z,sx:w,sy:.9,sz:d,ry,c:0x4a8c3f},Math.max(w,d));
  const swing=(x,z,y,ry=0)=>{for(const u of[-.85,.85])push({shape:'box',x:x+Math.cos(ry)*u,y:y+1.1,z:z-Math.sin(ry)*u,sx:.08,sy:2.2,sz:.08,ry,c:0x6c757d},.8);push({shape:'box',x,y:y+2.15,z,sx:1.95,sy:.08,sz:.08,ry,c:0x6c757d},1);for(const u of[-.35,.35])push({shape:'box',x:x+Math.cos(ry)*u,y:y+1.1,z:z-Math.sin(ry)*u,sx:.03,sy:1.0,sz:.03,ry,c:0xe9ecef},.4);push({shape:'box',x,y:y+.63,z,sx:.72,sy:.08,sz:.22,ry,c:0xf08c00},.6);};
  const sandbox=(x,z,y,ry=0)=>{push({shape:'box',x,y:y+.12,z,sx:2.8,sy:.22,sz:2.8,ry,c:0xd7c49a},1.8);for(const u of[-1.38,1.38])for(const v of[-1.38,1.38])push({shape:'box',x:x+Math.cos(ry)*u+Math.sin(ry)*v,y:y+.18,z:z-Math.sin(ry)*u+Math.cos(ry)*v,sx:.24,sy:.26,sz:.24,ry,c:0x8d5a3b},.4);};
  const stall=(x,z,y,ry=0,c=0xf76707)=>{push({shape:'box',x,y:y+.95,z,sx:2.8,sy:.12,sz:1.5,ry,c:0xe9ecef},1.7);for(const u of[-1.2,1.2])for(const v of[-.55,.55])push({shape:'box',x:x+Math.cos(ry)*u+Math.sin(ry)*v,y:y+.52,z:z-Math.sin(ry)*u+Math.cos(ry)*v,sx:.08,sy:1.04,sz:.08,ry,c:0x6c757d},.4);push({shape:'box',x,y:y+1.63,z,sx:2.95,sy:.08,sz:1.72,ry,c},1.8);};
  const fountain=(x,z,y)=>{push({shape:'disc',x,y:y+.22,z,sx:4.6,sy:.44,sz:4.6,ry:0,c:0xbfc5cc},2.6);push({shape:'disc',x,y:y+.48,z,sx:3.7,sy:.12,sz:3.7,ry:0,c:0x74c0fc},2.1);push({shape:'box',x,y:y+1.08,z,sx:.34,sy:1.2,sz:.34,ry:0,c:0xdfe6eb},.5);push({shape:'disc',x,y:y+1.82,z,sx:1.15,sy:.1,sz:1.15,ry:0,c:0x74c0fc},.8);};
  // Building-driven life / districts.
  for(const b of foot){
   const F=Fof(b), rr=hash(b.x,b.z), front=b.d/2+2.6, side=b.w/2+2.4;
   if(b.shop && (b.st==='alt'||b.st==='city'||b.st==='block'||b.st==='neu')){
    const n=Math.max(1,Math.min(3,Math.round(b.w/9)));
    for(let i=0;i<n;i++){
      const u=-b.w/2+(i+0.5)*(b.w/n), [x,z]=F(u,front); if(!maybeClear(x,z,1.1)) continue; const y=maybeGround(x,z);
      if((i+n)%2===0) table(x,z,y,b.ry+.2,true); else stall(x,z,y,b.ry, [0xe64980,0x15aabf,0x2f9e44,0xf76707][i%4]);
    }
   }
   if((b.st==='alt'||b.st==='city'||b.st==='block'||b.st==='neu') && rr>.42){
    const [x1,z1]=F(-Math.min(4,b.w*.25),front-.9), [x2,z2]=F(Math.min(4,b.w*.25),front-.9);
    if(maybeClear(x1,z1,.8)) planter(x1,z1,maybeGround(x1,z1),.64);
    if(maybeClear(x2,z2,.8)) planter(x2,z2,maybeGround(x2,z2),.64);
    const [bx,bz]=F(0,front+.2); if(maybeClear(bx,bz,.9)) bench(bx,bz,maybeGround(bx,bz),b.ry+Math.PI);
   }
   if((b.st==='villa'||b.st==='haus'||b.st==='dorf')){
    const [gx,gz]=F(0,-b.d/2-4.8); const y=maybeGround(gx,gz); if(rr>.18&&maybeClear(gx,gz,2.4)){ if(rr>.55){swing(gx,gz,y,b.ry); const [sx,sz]=F(0,-b.d/2-9.2); if(maybeClear(sx,sz,1.6)) sandbox(sx,sz,maybeGround(sx,sz),b.ry);} else {table(gx,gz,y,b.ry,false);} }
    for(const u of[-b.w/2-1.2,b.w/2+1.2]){const [hx,hz]=F(u,-b.d/2-2.2); if(maybeClear(hx,hz,.9)) hedge(hx,hz,maybeGround(hx,hz),.8,Math.max(3,b.d*.45),b.ry);}
   }
   if(b.st==='ind'){
    const [ix,iz]=F(0,-b.d/2-4.6); if(maybeClear(ix,iz,2.8)) container(ix,iz,maybeGround(ix,iz),b.ry, rr>.5?0x1f6feb:0xe8590c);
    const [jx,jz]=F(-6,-b.d/2-4.2); if(maybeClear(jx,jz,1.4)) for(let k=0;k<3;k++) push({shape:'box',x:jx+k*1.1*Math.cos(b.ry),y:maybeGround(jx,jz)+.15,z:jz-k*1.1*Math.sin(b.ry),sx:.9,sy:.3,sz:.9,ry:b.ry,c:0xb08968},.7);
    const [px,pz]=F(6,-b.d/2-4.2); if(maybeClear(px,pz,1.5)) for(let k=0;k<4;k++) push({shape:'disc',x:px+k*.75*Math.cos(b.ry),y:maybeGround(px,pz)+.45,z:pz-k*.75*Math.sin(b.ry),sx:.72,sy:.9,sz:.72,ry:0,c:0x868e96},.6);
   }
  }
  // Public-space anchors: Rathausplatz, Hochschulhof, Stadtpark, Schule, Seeufer.
  for(const sp of [
    {kind:'square',x:66,z:-262},{kind:'square',x:-55,z:-135},{kind:'park',x:-230,z:138},{kind:'park',x:-285,z:-492},{kind:'square',x:20,z:-455}
  ]){
   const y=H(sp.x,sp.z)+.08;
   if(sp.kind==='square'){
    fountain(sp.x,sp.z,y);
    for(let i=0;i<4;i++){const a=i*Math.PI/2, x=sp.x+Math.cos(a)*7.2, z=sp.z+Math.sin(a)*7.2; bench(x,z,H(x,z)+.06,-a+Math.PI/2); planter(sp.x+Math.cos(a+.45)*5.2,sp.z+Math.sin(a+.45)*5.2,H(sp.x+Math.cos(a+.45)*5.2,sp.z+Math.sin(a+.45)*5.2)+.06,.85);} 
   } else {
    bench(sp.x-3,sp.z+1,H(sp.x-3,sp.z+1)+.06,.3); bench(sp.x+3,sp.z-1,H(sp.x+3,sp.z-1)+.06,-2.6); planter(sp.x,sp.z+4,H(sp.x,sp.z+4)+.06,.9); swing(sp.x+7,sp.z+3,H(sp.x+7,sp.z+3)+.06,.2);
   }
  }
  this.geos={box:new THREE.BoxGeometry(1,1,1),disc:new THREE.CylinderGeometry(.5,.5,1,12)};this.mat=new THREE.MeshLambertMaterial({color:0xffffff});this.dummy=new THREE.Object3D();this.color=new THREE.Color();
 }
 build(t){if(t.meshes)return;const parts=[];for(const p of t.panels){const a=facadeDetails(p);for(const o of a){if(parts.length>=PARTS)break;parts.push(o);}if(parts.length>=PARTS)break;}parts.push(...t.extra.slice(0,Math.max(0,PARTS-parts.length)));t.meshes=[];t.count=parts.length;for(const shape of Object.keys(this.geos)){const a=parts.filter(p=>p.shape===shape);if(!a.length)continue;const m=new THREE.InstancedMesh(this.geos[shape],this.mat,a.length);a.forEach((p,i)=>{const d=this.dummy;d.position.set(p.x,p.y,p.z);d.rotation.set(0,p.ry,0);d.scale.set(p.sx,p.sy,p.sz);d.updateMatrix();m.setMatrixAt(i,d.matrix);m.setColorAt(i,this.color.setHex(p.c));});m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;m.computeBoundingSphere();m.receiveShadow=true;m.castShadow=false;m.name='P6 urban details '+t.key;t.meshes.push(m);}this.built++;}
 attach(t){if(!t.meshes)this.build(t);for(const m of t.meshes)this.scene.add(m);this.active.add(t);this.instances+=t.count;this.cache.delete(t);this.cache.set(t,true);} 
 detach(t){for(const m of t.meshes)this.scene.remove(m);this.active.delete(t);this.instances-=t.count;}
 update(x,z){if(!this.enabled)return;if(Math.hypot(x-this.x,z-this.z)>=4){this.x=x;this.z=z;for(const t of this.active)if(!wantsUrban(distanceToRect(x,z,t.bounds),true))this.detach(t);this.queue=[...this.cells.values()].filter(t=>!this.active.has(t)&&wantsUrban(distanceToRect(x,z,t.bounds),false)).sort((a,b)=>distanceToRect(x,z,a.bounds)-distanceToRect(x,z,b.bounds));}
  const t=this.allowBuild===false?null:this.queue.shift();if(t){this.build(t);this.cache.delete(t);this.cache.set(t,true);if(this.instances+t.count<=ACTIVE_LIMIT)this.attach(t);}for(const q of this.cache.keys()){if(this.cache.size<=CACHE)break;if(this.active.has(q))continue;for(const m of q.meshes)m.dispose?.();q.meshes=null;this.cache.delete(q);this.evicted++;}}
 stats(){return {enabled:this.enabled,cells:this.cells.size,active:this.active.size,cached:this.cache.size,instances:this.instances,built:this.built,evicted:this.evicted,pending:this.queue.length};}
}
