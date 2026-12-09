// P10a1: subtract actual road footprints from planar ground overlays in X/Z.
// Vertex arrays: [x,z,y,...interpolated attributes]. No camera-dependent masking.
const EPS=1e-8, AREA=1e-8;
export function signedArea(p){let a=0;for(let i=1;i+1<p.length;i++)a+=(p[i][0]-p[0][0])*(p[i+1][1]-p[0][1])-(p[i][1]-p[0][1])*(p[i+1][0]-p[0][0]);return a*.5;}
const valid=p=>p.length>=3&&Math.abs(signedArea(p))>AREA;
function bounds(p){let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;for(const v of p){x0=Math.min(x0,v[0]);x1=Math.max(x1,v[0]);z0=Math.min(z0,v[1]);z1=Math.max(z1,v[1]);}return {x0,z0,x1,z1};}
const overlap=(a,b)=>a.x0<b.x1+EPS&&a.x1>b.x0-EPS&&a.z0<b.z1+EPS&&a.z1>b.z0-EPS;
function split(p,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l<EPS)return [p,[]];const inside=[],outside=[];const value=v=>{const d=(dx*(v[1]-a[1])-dz*(v[0]-a[0]))/l;return Math.abs(d)<EPS?0:d;};let prev=p[p.length-1],d0=value(prev);for(const cur of p){const d1=value(cur);if((d0<0&&d1>0)||(d0>0&&d1<0)){const t=d0/(d0-d1),v=prev.map((n,i)=>n+(cur[i]-n)*t);inside.push(v);outside.push(v);}if(d1>=0)inside.push(cur);if(d1<=0)outside.push(cur);prev=cur;d0=d1;}return [inside,outside];}
export function subtractConvex(subject,mask){if(!valid(subject)||!valid(mask))return valid(subject)?[subject]:[];if(!overlap(bounds(subject),bounds(mask)))return [subject];const m=signedArea(mask)>0?mask:[...mask].reverse();let remaining=subject;const result=[];for(let i=0;i<m.length;i++){const [inside,outside]=split(remaining,m[i],m[(i+1)%m.length]);if(!valid(inside))return [subject];if(valid(outside))result.push(outside);remaining=inside;}return result;}
export class RoadFootprints{
 constructor(cell=32){this.cell=cell;this.grid=new Map();this.count=0;}
 *keys(b){for(let x=Math.floor(b.x0/this.cell);x<=Math.floor(b.x1/this.cell);x++)for(let z=Math.floor(b.z0/this.cell);z<=Math.floor(b.z1/this.cell);z++)yield `${x}|${z}`;}
 add(p){if(!valid(p))return;const b=bounds(p),m={p,b};for(const k of this.keys(b)){let a=this.grid.get(k);if(!a)this.grid.set(k,a=[]);a.push(m);}this.count++;}
 clip(subject){if(!valid(subject))return [];const b=bounds(subject),masks=new Set();for(const k of this.keys(b))for(const m of this.grid.get(k)||[])if(overlap(b,m.b))masks.add(m);let pieces=[subject];for(const m of masks){pieces=pieces.flatMap(p=>subtractConvex(p,m.p));if(!pieces.length)break;}return pieces;}
}
// Identical horizontal cross section to the road mesh (float32 coordinates).
export function roadSection(r,k){const rx=-r.TZ[k]*r.w/2,rz=r.TX[k]*r.w/2;return [[Math.fround(r.X[k]-rx),Math.fround(r.Z[k]-rz)],[Math.fround(r.X[k]+rx),Math.fround(r.Z[k]+rz)]];}
export function roadMasks(roads,patches){const masks=new RoadFootprints();for(const r of roads){const segs=r.closed?r.n:r.n-1;for(let i=0;i<segs;i++){const [a,b]=roadSection(r,i),[c,d]=roadSection(r,(i+1)%r.n);masks.add([a,b,c]);masks.add([b,d,c]);}}for(const p of patches){if(p.w>20)continue;const ring=Array.from({length:20},(_,i)=>{const a=i*Math.PI*2/20;return [Math.fround(p.x+Math.cos(a)*p.w),Math.fround(p.z-Math.sin(a)*p.w)];});masks.add(ring);}return masks;}
// Fan triangulation of convex pieces; original winding and interpolants survive.
export function clippedTriangles(vertices,indices,masks){const out=[];for(let k=0;k<indices.length;k+=3){const subject=[vertices[indices[k]],vertices[indices[k+1]],vertices[indices[k+2]]];for(const p of masks.clip(subject))for(let i=1;i+1<p.length;i++){const tri=[p[0],p[i],p[i+1]];if(valid(tri))out.push(...tri);}}return out;}
