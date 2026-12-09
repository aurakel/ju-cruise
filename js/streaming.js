// P11b: shared streaming policy, measured in metres. No new dependencies.
export const streamingEnabled=()=>typeof location==='undefined'||new URLSearchParams(location.search).get('stream')!=='classic';
export const rectDistance=(x,z,b)=>Math.hypot(Math.max(b.minX-x,0,x-b.maxX),Math.max(b.minZ-z,0,z-b.maxZ));
export function forecast(x,z,h,speed){const d=Math.min(120,Math.abs(speed)*1.6)*Math.sign(speed);return {x:x+Math.sin(h)*d,z:z+Math.cos(h)*d};}
// One optional detail builder per frame, all managers still update visibility.
export class DetailBudget{
 constructor(){this.frame=0;this.enabled=streamingEnabled();}
 begin(layers){const selected=this.frame++%layers.length;layers.forEach((layer,i)=>{if(layer)layer.allowBuild=!this.enabled||i===selected;});}
}
export class TerrainStream{
 constructor(scene,half,tile,make){this.scene=scene;this.half=half;this.tile=tile;this.make=make;this.cache=new Map();this.active=new Set();this.cells=[];this.queue=[];this.x=Infinity;this.z=Infinity;this.built=0;this.evicted=0;for(let z=0;z<2*half/tile;z++)for(let x=0;x<2*half/tile;x++){const minX=-half+x*tile,minZ=-half+z*tile;this.cells.push({x,z,minX,minZ,maxX:minX+tile,maxZ:minZ+tile});}}
 get(c){let m=this.cache.get(c);if(!m){m=this.make(c.x,c.z);this.built++;}else this.cache.delete(c);this.cache.set(c,m);return m;}
 attach(c){if(!this.active.has(c)){this.scene.add(this.get(c));this.active.add(c);}}
 update(x,z,h=0,speed=0,far=940,force=false){const p=forecast(x,z,h,speed);if(force||far!==this.far||Math.hypot(x-this.x,z-this.z)>24||Math.hypot(p.x-(this.px??Infinity),p.z-(this.pz??Infinity))>35){this.x=x;this.z=z;this.px=p.x;this.pz=p.z;this.far=far;const visible=far+48,keep=far+200;
  for(const c of this.active)if(rectDistance(x,z,c)>keep){this.scene.remove(this.cache.get(c));this.active.delete(c);}
  // Never defer geometry inside camera range, including after teleports.
  for(const c of this.cells)if(rectDistance(x,z,c)<=visible)this.attach(c);
  this.queue=this.cells.filter(c=>!this.active.has(c)&&rectDistance(p.x,p.z,c)<=visible+120).sort((a,b)=>rectDistance(p.x,p.z,a)-rectDistance(p.x,p.z,b));
 }
 for(let i=0;i<2&&this.queue.length;i++)this.attach(this.queue.shift());
 for(const [c,m] of this.cache){if(this.cache.size<=96)break;if(this.active.has(c))continue;m.geometry.dispose();this.cache.delete(c);this.evicted++;}
 }
 stats(){return {cells:this.cells.length,active:this.active.size,cached:this.cache.size,built:this.built,evicted:this.evicted,pending:this.queue.length};}
}
// Remove distant static batches from traversal, using their real geometry bounds.
// Geometry remains resident; this is not a disk-backed building streaming system.
export class StaticCull{
 constructor(scene,meshes){this.scene=scene;this.cells=meshes.map(mesh=>{mesh.geometry.computeBoundingBox();const {min,max}=mesh.geometry.boundingBox;return {mesh,b:{minX:min.x,maxX:max.x,minZ:min.z,maxZ:max.z},active:true};});this.x=Infinity;this.z=Infinity;this.range=0;}
 update(x,z,range){if(this.range===range&&Math.hypot(x-this.x,z-this.z)<24)return;this.x=x;this.z=z;this.range=range;for(const c of this.cells){const d=rectDistance(x,z,c.b),wanted=d<=range+(c.active?80:0);if(wanted===c.active)continue;c.active=wanted;if(wanted)this.scene.add(c.mesh);else this.scene.remove(c.mesh);}}
 stats(){return {total:this.cells.length,active:this.cells.filter(c=>c.active).length};}
}
