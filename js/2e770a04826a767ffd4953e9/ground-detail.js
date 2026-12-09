import * as THREE from 'three';
import { Builder, TPL, rng, canvasTex, GFX } from './util.js';
import { H, surfaceAt, shoreDist, riverDist, roadNear, forestCover, blocked, WATER } from './world.js';

export const groundDetailEnabled = new URLSearchParams(location.search).get('ground') !== 'off';
export function groundAtlas(){
  return canvasTex(128,128,(x,w,h)=>{
    x.clearRect(0,0,w,h);
    // soft leafy clump / grass blade silhouette
    const g=x.createLinearGradient(0,h,0,0); g.addColorStop(0,'rgba(255,255,255,.0)'); g.addColorStop(.2,'rgba(255,255,255,.65)'); g.addColorStop(1,'rgba(255,255,255,1)');
    x.fillStyle=g;
    for(let i=0;i<18;i++){
      const bx=10+i*5.8+(i%2?1.5:-1.5), top=10+Math.sin(i*.8)*8;
      x.beginPath(); x.moveTo(bx,118); x.quadraticCurveTo(bx-7,70-rand(i)*14,bx-2.5,top); x.quadraticCurveTo(bx+1.5,56-rand(i+2)*8,bx+1,118); x.closePath(); x.fill();
    }
    // central flower hints
    x.fillStyle='rgba(255,255,255,.95)';
    for(const p of [[60,48],[70,58],[52,59]]) for(let i=0;i<5;i++){
      const a=i/5*Math.PI*2; x.beginPath(); x.arc(p[0]+Math.cos(a)*4,p[1]+Math.sin(a)*4,3.1,0,Math.PI*2); x.fill();
    }
    x.fillRect(58,48,4,34);
  },{repeat:false,aniso:4});
}
function rand(i){ const v=Math.sin(i*127.1+17.13)*43758.5453; return v-Math.floor(v); }

const CELL=48, ACTIVE=68, KEEP=86;
const p8Ground = new URLSearchParams(location.search).get('p8')!=='off';
const cellKey=(cx,cz)=>cx+'|'+cz;
const hash=(cx,cz)=>((cx*73856093)^(cz*19349663)^0x4d50)>>>0;
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const greens=[0x4f9a45,0x5aa548,0x66ad55,0x7ab95d,0x3f8e39];
const ferns=[0x3d7f35,0x4a8c3f,0x5a9950];
const flowers=[0xe64980,0xf783ac,0xffd43b,0x74c0fc,0xffffff,0xb197fc];

function buildPlant(builder,kind,x,y,z,scale,r){
  if(kind==='grass' || kind==='reed' || kind==='fern' || kind==='flower'){
    const h=(kind==='reed'?1.2:kind==='fern'?.75:kind==='flower'?.55:.85)*scale;
    const w=(kind==='reed'?.22:kind==='fern'?.65:kind==='flower'?.42:.45)*scale;
    const n=kind==='fern'?3:2;
    const baseCol = kind==='fern'?pick(r,ferns):kind==='reed'?0x84a85d:kind==='flower'?pick(r,flowers):pick(r,greens);
    for(let i=0;i<n;i++) builder.add('grassfx',TPL.plane,{x,y:y+h*.5,z,sx:w*(1+.18*i),sy:h,ry:r()*Math.PI*2 + i*Math.PI/n,c:baseCol});
    if(kind==='flower') builder.add('grassfx',TPL.plane,{x,y:y+h*.62,z,sx:w*.33,sy:w*.33,ry:r()*Math.PI*2,c:pick(r,flowers)});
    return;
  }
  if(kind==='stone') builder.add('solid',TPL.ico,{x,y:y+.05,z,sx:.24*scale,sy:.16*scale,sz:.22*scale,ry:r()*Math.PI*2,c:0x8b8f91});
  else if(kind==='mush'){
    builder.add('solid',TPL.trunkT,{x,y,z,sx:.08*scale,sy:.12*scale,sz:.08*scale,c:0xe8dcc7});
    builder.add('solid',TPL.cone,{x,y:y+.11*scale,z,sx:.23*scale,sy:.12*scale,sz:.23*scale,c:pick(r,[0xb5482f,0xc95a33,0x9b341e])});
  } else if(kind==='log') builder.add('solid',TPL.trunk,{x,y:y+.06,z,sx:.18*scale,sy:.18*scale,sz:.9*scale,rx:Math.PI/2,ry:r()*Math.PI*2,c:0x7a5232});
}

export class GroundDetailLayer {
  constructor(scene,mats){
    this.scene=scene; this.mats=mats; this.enabled=groundDetailEnabled; this.cells=new Map(); this.active=new Set();
    this.lastX=Infinity; this.lastZ=Infinity; this.pending=[]; this.built=0; this.visible=0; this.triangles=0;
  }
  surfaceKind(x,z){
    const s=surfaceAt(x,z), cover=forestCover.at(x,z), shore=shoreDist(x,z), river=riverDist(x,z), rn=roadNear(x,z);
    if((shore<54 || river<26) && s!=='paved' && (!rn || rn.e>8)) return 'shore';
    if(s==='grass' || s==='garden') return cover>.33?'forest':'meadow';
    if(s==='dirt') return cover>.25?'forest':'meadow';
    return null;
  }
  planCell(cx,cz){
    const key=cellKey(cx,cz); if(this.cells.has(key)) return this.cells.get(key);
    const r=rng(hash(cx,cz)), items=[]; const x0=cx*CELL, z0=cz*CELL;
    const samples=GFX.lvl>1?44:GFX.lvl?30:18;
    for(let i=0;i<samples;i++){
      const x=x0+r()*CELL, z=z0+r()*CELL, kind=this.surfaceKind(x,z); if(!kind) continue;
      const y=H(x,z)+.03; const rn=roadNear(x,z); if(rn && rn.e<2.5) continue; if(p8Ground&&(y<WATER+.15||blocked(x,z,.3)))continue;
      if(kind==='meadow'){
        if(r()<.85) buildPlan(items,'grass',x,y,z,.7+r()*.65);
        if(r()<.18) buildPlan(items,'flower',x,y,z,.75+r()*.4);
        if(r()<.10) buildPlan(items,'stone',x,y,z,.8+r()*.8);
      } else if(kind==='forest'){
        if(r()<.75) buildPlan(items,'fern',x,y,z,.7+r()*.55);
        if(r()<.35) buildPlan(items,'grass',x,y,z,.6+r()*.4);
        if(r()<.11) buildPlan(items,'mush',x,y,z,.8+r()*.35);
        if(r()<.05) buildPlan(items,'log',x,y,z,.9+r()*.6);
        if(r()<.12) buildPlan(items,'stone',x,y,z,.9+r()*.9);
      } else if(kind==='shore'){
        if(r()<.75) buildPlan(items,'reed',x,y,z,.85+r()*.45);
        if(r()<.22) buildPlan(items,'stone',x,y,z,.7+r()*.9);
      }
    }
    const cell={key,cx,cz,x0,z0,items,meshes:null,triangles:0}; this.cells.set(key,cell); return cell;
  }
  buildCell(cell){
    if(cell.meshes) return;
    const builder=new Builder(CELL);
    const r=rng(hash(cell.cx,cell.cz)^0x9e3779b9);
    for(const p of cell.items) buildPlant(builder,p.kind,p.x,p.y,p.z,p.scale,r);
    const group=new THREE.Group(), meshes=builder.build(group,this.mats,['solid']);
    cell.meshes=[]; cell.triangles=0;
    for(const m of meshes){ group.remove(m); m.name='Ground Detail '+cell.key; m.receiveShadow=true; m.castShadow=m.material===this.mats.solid; cell.meshes.push(m); cell.triangles += m.geometry.attributes.position.count/3; }
    this.built++;
  }
  sync(x,z,force=false){
    this.pending=[];
    const cx=Math.floor(x/CELL), cz=Math.floor(z/CELL), want=new Set();
    const range=Math.ceil(KEEP/CELL);
    for(let dz=-range;dz<=range;dz++) for(let dx=-range;dx<=range;dx++){
      const ccx=cx+dx, ccz=cz+dz, mx=ccx*CELL+CELL*.5, mz=ccz*CELL+CELL*.5, d=Math.hypot(mx-x,mz-z);
      if(d>KEEP) continue; const cell=this.planCell(ccx,ccz); if(!cell.items.length) continue; want.add(cell.key);
      if(d<=ACTIVE){ if(!this.active.has(cell.key))this.pending.push({cell,d}); }
      else if(this.active.has(cell.key)){ for(const m of cell.meshes) this.scene.remove(m); this.active.delete(cell.key); this.visible -= cell.meshes.length; this.triangles -= cell.triangles; }
    }
    for(const key of [...this.active]) if(!want.has(key)){ const cell=this.cells.get(key); for(const m of cell.meshes) this.scene.remove(m); this.active.delete(key); this.visible -= cell.meshes.length; this.triangles -= cell.triangles; }
    this.pending.sort((a,b)=>a.d-b.d);
  }
  update(x,z,force=false){ if(!this.enabled) return; if(force || Math.hypot(x-this.lastX,z-this.lastZ)>=4){ this.lastX=x; this.lastZ=z; this.sync(x,z,force); }
    let limit=force?Infinity:this.allowBuild===false?0:1;while(limit-->0&&this.pending.length){const {cell}=this.pending.shift();if(this.active.has(cell.key))continue;this.buildCell(cell);for(const m of cell.meshes)this.scene.add(m);this.active.add(cell.key);this.visible+=cell.meshes.length;this.triangles+=cell.triangles;}
    // Bound ground geometry + empty plan cells; dispose only cell-owned meshes.
    if(this.cells.size>96){const keep=new Set(this.pending.map(p=>p.cell.key));const cold=[...this.cells.values()].filter(c=>!this.active.has(c.key)&&!keep.has(c.key)).sort((a,b)=>Math.hypot(b.x0-x,b.z0-z)-Math.hypot(a.x0-x,a.z0-z));for(const c of cold){if(this.cells.size<=96)break;for(const m of c.meshes||[])m.geometry.dispose();this.cells.delete(c.key);}}
  }
  stats(){ return {enabled:this.enabled,cell:CELL,activeCells:this.active.size,builtCells:this.built,visibleMeshes:this.visible,selectedTriangles:this.triangles}; }
}
function buildPlan(items,kind,x,y,z,scale){ items.push({kind,x,y,z,scale}); }
