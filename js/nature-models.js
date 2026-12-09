// Detailed near templates. All are non-indexed, with position/normal/uv and optional shade.
import * as THREE from 'three';
import { TPL } from './util.js';
import { planNature } from './nature-model-plan.js';
const ni=g=>{if(!g.index)return g;const n=g.toNonIndexed();g.dispose();return n;};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function foliage(seed){
  const g=ni(new THREE.IcosahedronGeometry(.5,1)),p=g.attributes.position, shade=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+.13*Math.sin(a*5+seed)*Math.cos(y*9+seed)+.08*Math.cos(x*19+z*13+seed);
    p.setXYZ(i,x*k,y*k,z*k);shade[i]=clamp(.85+y*.38+.10*Math.sin(x*17+z*13+seed),.53,1.15);
  }
  // Original radial normals deliberately kept for softly shaded organic clusters.
  g.setAttribute('shade',new THREE.BufferAttribute(shade,1));return g;
}
function bark(kind){
  const g=ni(new THREE.CylinderGeometry(kind==='palm'?.46:.29,.5,1,8,kind==='birch'?8:4,true).translate(0,.5,0)),p=g.attributes.position,s=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+.10*Math.cos(a*3)+.04*Math.sin(a*5+y*9);
    p.setXYZ(i,x*k,y,z*k);
    s[i]=kind==='birch'?((Math.cos(a*3+y*43)+Math.sin(a*6-y*31)>1.18)?.30:.95):kind==='palm'?.76+.20*Math.cos(y*25):.84+.14*Math.cos(a*4)+.06*Math.sin(y*13+a*2);
  }
  g.setAttribute('shade',new THREE.BufferAttribute(s,1));return g;
}
function spruce(){
  const g=ni(new THREE.ConeGeometry(.5,1,16,3,true).translate(0,.5,0)),p=g.attributes.position,s=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+.12*Math.cos(a*8)*(1-y);
    p.setXYZ(i,x*k,y+.045*Math.cos(a*8)*(1-y),z*k);s[i]=.69+.32*y+.08*Math.cos(a*8);
  }
  g.setAttribute('shade',new THREE.BufferAttribute(s,1));return g;
}
// A faceted curved palm frond, double-sided via opposite winding, no new material.
function palmLeaf(){
  const p=[],uv=[]; const n=6;
  const v=(i,side)=>{const t=i/n,w=(.06+.44*Math.sin(Math.PI*t))*(side===0?0:side);return [w, 1.8*Math.sin(Math.PI*t)-2.2*t*t-(side===0?0:.45*Math.sin(Math.PI*t)),t-.5];};
  const tri=(a,b,c)=>{for(const q of [a,b,c,c,b,a]){p.push(...q);uv.push(q[0]+.5,q[2]+.5);}};
  for(let i=0;i<n;i++)for(const side of [-1,1]){const a=v(i,0),b=v(i,side),c=v(i+1,0),d=v(i+1,side);tri(a,b,c);tri(b,d,c);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
}
function crag(){
  const g=ni(new THREE.IcosahedronGeometry(.5,2)),p=g.attributes.position,s=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.14*Math.sin(x*19+z*7)+.10*Math.cos(y*17-z*12);
    p.setXYZ(i,x*k,y*k,z*k);s[i]=clamp(.88+y*.25+.13*Math.sin(x*11+z*17),.58,1.12);
  }
  g.computeVertexNormals();g.setAttribute('shade',new THREE.BufferAttribute(s,1));return g;
}
let templates;
export function detailedTemplates(){
  if(!templates){templates={foliageA:foliage(2),foliageB:foliage(7),bark:bark('wood'),birch:bark('birch'),palmBark:bark('palm'),spruce:spruce(),spray:foliage(11),palmLeaf:palmLeaf(),crag:crag()};for(const [k,g] of Object.entries(templates))g.name=k;}
  return templates;
}
const axis=new THREE.Vector3(0,1,0),dir=new THREE.Vector3(),q=new THREE.Quaternion(),e=new THREE.Euler(0,0,0,'YXZ');
export function addDetailedNature(builder,scope,quality){
  const models=detailedTemplates();
  for(const {shape,o:source} of planNature(scope,quality)){
    const o={...source,batchX:scope.x,batchZ:scope.z};
    if(o.end){dir.set(o.end[0]-o.x,o.end[1]-o.y,o.end[2]-o.z);o.sy=dir.length();if(o.sy<1e-5)continue;q.setFromUnitVectors(axis,dir.normalize());e.setFromQuaternion(q,'YXZ');o.rx=e.x;o.ry=e.y;o.rz=e.z;delete o.end;}
    const g=models[shape]||TPL[shape];if(!g)throw new Error('Missing P3 nature template '+shape);
    builder.add('solid',g,o);
  }
}
