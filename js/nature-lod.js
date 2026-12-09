// P2: batch complete natural objects by anchor, preserving original near geometry.
import * as THREE from 'three';
import { Builder, TPL, GFX } from './util.js';
import { addDetailedNature } from './nature-models.js';
import { mergeGeometries } from './three-extra.js';
import { NATURE_CELL, NATURE_LIMITS, distanceToBounds, selectLevel } from './lod-policy.js';
const params = new URLSearchParams(location.search);
export const natureLODEnabled = params.get('lod') !== 'off';
const detailEnabled = params.get('nature') !== 'classic';
const CACHE_TILES=24, CACHE_TRIANGLES=400000; // soft cap: never evict an active near tile
const cellKey=(x,z)=>`solid|${Math.floor(x/NATURE_CELL)}|${Math.floor(z/NATURE_CELL)}`;
const oct=new THREE.OctahedronGeometry(.5,0);
const OCT=oct.index?oct.toNonIndexed():oct; OCT.name='natureOct';
const LOW_TRUNK = new THREE.CylinderGeometry(.3,.5,1,4,1,true).translate(0,.5,0).toNonIndexed(); LOW_TRUNK.name='natureTrunk';
const fit = (g, bounds, c) => {
  if(!g.boundingBox) g.computeBoundingBox();
  const b=g.boundingBox, sx=(bounds.max.x-bounds.min.x)/(b.max.x-b.min.x), sy=(bounds.max.y-bounds.min.y)/(b.max.y-b.min.y), sz=(bounds.max.z-bounds.min.z)/(b.max.z-b.min.z);
  return {x:bounds.min.x-b.min.x*sx,y:bounds.min.y-b.min.y*sy,z:bounds.min.z-b.min.z*sz,sx,sy,sz,c};
};
const boundsOf = parts => { const b=new THREE.Box3(); for(const p of parts)b.union(p.bounds);return b; };
const crown = p => p.g.name.startsWith('crown');
const trunk = p => p.g.name.startsWith('trunk');
const fir = p => p.g.name.startsWith('fir');
export class NatureBuilder extends Builder {
  constructor(chunk=200,enabled=natureLODEnabled) {
    super(chunk); this.enabled=enabled; this.scope=null; this.tiles=new Map(); this.regions=new Map(); this.activeBatches=0; this.objectCount=0;
    this.total=[0,0,0]; this.selected=[0,0,0]; this.selectedTriangles=0; this.lastX=Infinity;this.lastZ=Infinity;
    this.layers=enabled?Array.from({length:3},()=>new Builder(NATURE_CELL)):[];
    this.detailEnabled=enabled&&detailEnabled;this.recipes=new Map();this.detailCache=new Map();this.detailTriangles=0;this.detailActive=0;this.detailBuilds=0;this.detailEvictions=0;this.detailJob=null;this.detailErrors=0;this.nearTiles=new Set();
    Builder.last=this;
  }
  nature(type,x,z,fn) {
    if(!this.enabled)return fn();
    if(this.scope)throw new Error('Nested nature scope');
    const scope={type,x,z,parts:[]};this.scope=scope;
    let result;try{result=fn();}finally{this.scope=null;}
    if(scope.parts.length){this.objectCount++;this.makeLower(scope);
      if(this.detailEnabled){const key=cellKey(x,z);let a=this.recipes.get(key);if(!a)this.recipes.set(key,a=[]);
        a.push({type,x,z,parts:scope.parts.map(p=>({name:p.g.name,o:p.o}))});}
    }
    return result;
  }
  add(mk,g,o) {
    if(!this.scope || mk!=='solid') return super.add(mk,g,o);
    const s=this.scope, geo=this.layers[0].add(mk,g,{...o,batchX:s.x,batchZ:s.z});
    geo.computeBoundingBox(); s.parts.push({g,o:{...o},bounds:geo.boundingBox});
    return geo;
  }
  makeLower(s) {
    const {parts,type,x,z}=s;
    const add=(level,g,o)=>this.layers[level].add('solid',g,{...o,batchX:x,batchZ:z});
    const proxy=(level,g,ps,c)=>{if(ps.length)add(level,g,fit(g,boundsOf(ps),c??ps[0].o.c));};
    // Mid: preserve the original composition and trunk/leaf colours, simplify each template.
    for(const p of parts) {
      const g=crown(p)?(p.g.name.endsWith('2')?TPL.crownLo2:TPL.crownLo):fir(p)?TPL.firLo:trunk(p)?LOW_TRUNK:type==='rock'?TPL.ico:p.g;
      // Preserve local transform and placement of each part.
      add(1,g,p.o);
    }
    // Far: one crown and trunk for deciduous trees, one cone and trunk for firs;
    // palm silhouette retains a few fronds. All original objects remain present.
    if(type==='rock') {proxy(2,OCT,parts);return;}
    if(type==='palme') {
      const stems=parts.filter(trunk), fronds=parts.filter(p=>p.g.name==='boxc');
      proxy(2,LOW_TRUNK,stems);
      for(const i of [0,2,4,6])if(fronds[i])add(2,fronds[i].g,fronds[i].o);
      return;
    }
    proxy(2,LOW_TRUNK,parts.filter(trunk));
    const foliage=parts.filter(type==='tanne'?fir:crown);
    if(type==='tanne')proxy(2,TPL.tcone,foliage,foliage[Math.floor(foliage.length/2)]?.o.c);
    else proxy(2,type==='busch'?OCT:TPL.crownLo,foliage);
  }
  build(parent,mats,shadowKeys=[]) {
    const out=super.build(parent,mats,shadowKeys);
    if(!this.enabled)return out;
    for(let level=0;level<3;level++) {
      // A private group is only a staging area; selected meshes alone join the scene.
      const group=new THREE.Group();
      for(const mesh of this.layers[level].build(group,mats,shadowKeys)) {
        const key=mesh.userData.batchKey;
        let tile=this.tiles.get(key);
        if(!tile)this.tiles.set(key,tile={meshes:[],triangles:[],level:-1,bounds:null});
        group.remove(mesh);mesh.name=`Nature LOD${level} ${key}`;if(level===0&&mats.natureWind)mesh.material=mats.natureWind;
        mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
        const b=mesh.geometry.boundingBox;
        if(!tile.bounds)tile.bounds={minX:b.min.x,minZ:b.min.z,maxX:b.max.x,maxZ:b.max.z};
        else {tile.bounds.minX=Math.min(tile.bounds.minX,b.min.x);tile.bounds.minZ=Math.min(tile.bounds.minZ,b.min.z);tile.bounds.maxX=Math.max(tile.bounds.maxX,b.max.x);tile.bounds.maxZ=Math.max(tile.bounds.maxZ,b.max.z);}
        tile.meshes[level]=mesh; const n=mesh.geometry.attributes.position.count/3;
        tile.triangles[level]=n;this.total[level]+=n;
        // Keep even far trees as shadow casters; actual shadow frustum culls tiles.
      }
    }
    for(const [key,tile] of this.tiles) {
      if([0,1,2].some(i=>!tile.meshes[i]))throw new Error(`Incomplete nature LOD cell: ${key}`);
    }
    // Group distant 64m cells into 192m regions, limiting additional draw calls.
    for(const [key,tile] of this.tiles) {
      const [,cx,cz]=key.split('|'), rk=`${Math.floor(Number(cx)/3)}|${Math.floor(Number(cz)/3)}`;
      let r=this.regions.get(rk);if(!r)this.regions.set(rk,r={tiles:[],attached:new Set(),far:null});
      r.tiles.push(tile);tile.region=r;tile.key=key;tile.detail=null;tile.detailTriangles=0;tile.detailFailed=false;
    }
    for(const r of this.regions.values()) {
      if(r.tiles.length<2||r.tiles.some(t=>!t.meshes[2]))continue;
      const geo=mergeGeometries(r.tiles.map(t=>t.meshes[2].geometry),false);
      if(!geo)throw new Error('Nature far region merge failed');
      geo.computeBoundingBox();geo.computeBoundingSphere();
      const m=r.far=new THREE.Mesh(geo,mats.solid);m.name='Nature LOD2 region';m.matrixAutoUpdate=false;m.updateMatrix();
      m.castShadow=shadowKeys.includes('solid');m.receiveShadow=true;
    }
    this.parent=parent;this.materials=mats;this.shadowKeys=shadowKeys;this.detailQuality=GFX.lvl;return out;
  }
  trianglesAt(tile,level) {return level===0&&tile.detail?tile.detailTriangles:tile.triangles[level];}
  syncRegion(r) {
    const desired=new Set(r.hidden?[]:r.far&&r.tiles.every(t=>t.level===2)?[r.far]:r.tiles.map(t=>t.level===0&&t.detail?t.detail:t.meshes[t.level]).filter(Boolean));
    for(const mesh of r.attached)if(!desired.has(mesh)){this.parent.remove(mesh);this.activeBatches--;}
    for(const mesh of desired)if(!r.attached.has(mesh)){this.parent.add(mesh);this.activeBatches++;}
    r.attached=desired;
  }
  touch(tile) {if(tile.detail){this.detailCache.delete(tile);this.detailCache.set(tile,true);}}
  update(x,z,force=false) {
    if(!this.enabled||!this.parent)return;
    if(force || Math.hypot(x-this.lastX,z-this.lastZ)>=2){
      this.lastX=x;this.lastZ=z;
      for(const r of this.regions.values()) {
        let dirty=false;
        if(this.visibleRange){const hidden=!r.tiles.some(t=>distanceToBounds(x,z,t.bounds)<=this.visibleRange);if(hidden!==r.hidden){r.hidden=hidden;dirty=true;}}
        for(const tile of r.tiles) {
          const d=distanceToBounds(x,z,tile.bounds);let next=this.mobile?selectLevel(d*1.7,tile.level):selectLevel(d,tile.level);
          if(!tile.meshes[next])next=tile.meshes.findIndex(Boolean);
          if(next<0||next===tile.level)continue;
          if(tile.level>=0){this.selected[tile.level]--;this.selectedTriangles-=this.trianglesAt(tile,tile.level);if(tile.level===0){this.nearTiles.delete(tile);if(tile.detail)this.detailActive--;}}
          this.selected[next]++;this.selectedTriangles+=this.trianglesAt(tile,next);tile.level=next;dirty=true;
          if(next===0){this.nearTiles.add(tile);if(tile.detail){this.detailActive++;this.touch(tile);}}
        }
        if(dirty)this.syncRegion(r);
      }
      this.trimDetailCache();
    }
    // Always continue the detail queue, including when the camera is stationary.
    // Do not build at boot (force=true); the original LOD0 is a ready fallback.
    if(this.detailEnabled&&!force&&this.allowBuild!==false)this.advanceDetail(x,z);
  }
  cancelDetail() {
    if(!this.detailJob)return;
    for(const list of this.detailJob.builder.b.values())for(const g of list)g.dispose();
    this.detailJob.builder.b.clear();this.detailJob=null;
  }
  trimDetailCache() {
    if(this.detailCache.size<=CACHE_TILES&&this.detailTriangles<=CACHE_TRIANGLES)return;
    for(const tile of this.detailCache.keys()){
      if(this.detailCache.size<=CACHE_TILES&&this.detailTriangles<=CACHE_TRIANGLES)break;
      if(tile.level===0)continue;
      this.parent.remove(tile.detail);tile.detail.geometry.dispose();this.detailTriangles-=tile.detailTriangles;
      tile.detail=null;tile.detailTriangles=0;this.detailCache.delete(tile);this.detailEvictions++;
    }
  }
  advanceDetail(x,z) {
    if(this.detailJob&&this.detailJob.tile.level!==0)this.cancelDetail();
    if(!this.detailJob){
      let tile=null,best=Infinity;
      for(const t of this.nearTiles)if(!t.detail&&!t.detailFailed&&this.recipes.has(t.key)){
        const d=Math.hypot(x-(t.bounds.minX+t.bounds.maxX)/2,z-(t.bounds.minZ+t.bounds.maxZ)/2);
        if(d<best){tile=t;best=d;}
      }
      if(!tile)return;
      const builder=new Builder(NATURE_CELL);Builder.last=this;
      this.detailJob={tile,builder,items:this.recipes.get(tile.key),index:0};
    }
    const j=this.detailJob,started=performance.now();
    try{
      // Generate a maximum of three plants per frame, with a cooperative 2ms target.
      // The final per-cell merge and WebGL upload are not preemptible.
      let n=0;
      while(j.index<j.items.length&&n<3&&(n===0||performance.now()-started<2)){
        addDetailedNature(j.builder,j.items[j.index++],this.detailQuality);n++;
      }
      if(j.index<j.items.length)return;
      const group=new THREE.Group(),meshes=j.builder.build(group,this.materials,this.shadowKeys);
      if(meshes.length!==1){for(const m of meshes)m.geometry.dispose();throw new Error('Expected one detailed nature mesh');}
      const mesh=meshes[0],tile=j.tile;group.remove(mesh);mesh.name=`Nature P3 near ${tile.key}`;if(this.materials.natureWind)mesh.material=this.materials.natureWind;
      mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
      tile.detail=mesh;tile.detailTriangles=mesh.geometry.attributes.position.count/3;
      this.detailTriangles+=tile.detailTriangles;this.detailBuilds++;this.touch(tile);
      if(tile.level===0){this.selectedTriangles+=tile.detailTriangles-tile.triangles[0];this.detailActive++;this.syncRegion(tile.region);}
      this.detailJob=null;this.trimDetailCache();
    }catch(e){j.tile.detailFailed=true;this.detailErrors++;this.cancelDetail();console.warn('P3 detail fallback:',e);}
  }
  stats() {return {enabled:this.enabled,cell:NATURE_CELL,limits:[...NATURE_LIMITS],objects:this.objectCount,tiles:this.tiles.size,regions:this.regions.size,activeBatches:this.activeBatches,totalTriangles:[...this.total],selectedTiles:[...this.selected],selectedTriangles:this.selectedTriangles,detailEnabled:this.detailEnabled,detailQuality:this.detailQuality,detailActive:this.detailActive,detailCached:this.detailCache.size,detailCachedTriangles:this.detailTriangles,detailBuilds:this.detailBuilds,detailEvictions:this.detailEvictions,detailErrors:this.detailErrors,detailPending:!!this.detailJob};}
}
