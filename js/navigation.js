// P11d: local route graph. Only drivable road types, junctions supplied by world.
export const navigable=r=>['road','gasse','dirt'].includes(r.kind);
export function snapRoad(roads,x,z){let best=null,dist=Infinity;for(const r of roads){if(!navigable(r))continue;for(let i=0;i<(r.closed?r.n:r.n-1);i++){const j=(i+1)%r.n,dx=r.X[j]-r.X[i],dz=r.Z[j]-r.Z[i],len2=dx*dx+dz*dz;if(!len2)continue;const t=Math.min(1,Math.max(0,((x-r.X[i])*dx+(z-r.Z[i])*dz)/len2)),px=r.X[i]+t*dx,pz=r.Z[i]+t*dz,d=(px-x)**2+(pz-z)**2;if(d<dist){dist=d;best={r,s:r.D[i]+t*Math.sqrt(len2),x:px,z:pz};}}}return best;}
export function findRoute(roads,junctions,posAt,start,end){
 const a=snapRoad(roads,start.x,start.z),b=snapRoad(roads,end.x,end.z);if(!a||!b)return null;
 const rows=new Map(roads.filter(navigable).map(r=>[r,[]])),edges=new Map();let n=2;
 const add=(r,s,id)=>rows.get(r)?.push({s,id});add(a.r,a.s,0);add(b.r,b.s,1);
 for(const j of junctions){if(!rows.has(j.a)||!rows.has(j.b))continue;const id=n++;add(j.a,j.sa,id);add(j.b,j.sb,id);}
 const link=(u,v,r,s0,s1)=>{if(u===v)return;const e={to:v,r,s0,s1,cost:Math.abs(s1-s0)};if(!edges.has(u))edges.set(u,[]);edges.get(u).push(e);};
 for(const [r,row] of rows){row.sort((a,b)=>a.s-b.s);for(let i=1;i<row.length;i++){const a=row[i-1],b=row[i];link(a.id,b.id,r,a.s,b.s);link(b.id,a.id,r,b.s,a.s);}if(r.closed&&row.length>1){const a=row.at(-1),b=row[0];link(a.id,b.id,r,a.s,b.s+r.len);link(b.id,a.id,r,b.s+r.len,a.s);}}
 const d=new Map([[0,0]]),prev=new Map(),done=new Set();for(;;){let u=-1,m=Infinity;for(const [k,v] of d)if(!done.has(k)&&v<m){u=k;m=v;}if(u<0)return null;if(u===1)break;done.add(u);for(const e of edges.get(u)||[]){const c=m+e.cost;if(c<(d.get(e.to)??Infinity)){d.set(e.to,c);prev.set(e.to,{u,e});}}}
 const path=[];for(let k=1;k!==0;){const p=prev.get(k);if(!p)return null;path.push(p.e);k=p.u;}path.reverse();const points=[{x:start.x,z:start.z}];for(const e of path){const count=Math.max(1,Math.ceil(e.cost/10));for(let i=0;i<=count;i++){const p=posAt(e.r,e.s0+(e.s1-e.s0)*i/count);points.push({x:p.x,z:p.z});}}points.push({x:end.x,z:end.z});return {points,distance:d.get(1)+Math.hypot(a.x-start.x,a.z-start.z)+Math.hypot(b.x-end.x,b.z-end.z)};
}
export function nextWaypoint(route,x,z,look=27){if(!route?.points?.length)return null;let best=0,d=Infinity;for(let i=0;i<route.points.length;i++){const p=route.points[i],v=(p.x-x)**2+(p.z-z)**2;if(v<d){d=v;best=i;}}let l=0;for(let i=best+1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i];l+=Math.hypot(a.x-b.x,a.z-b.z);if(l>=look)return b;}return route.points.at(-1);}
export function clampMap(center,zoom,size){const h=size/(2*zoom);return Math.min(size-h,Math.max(h,center));}
