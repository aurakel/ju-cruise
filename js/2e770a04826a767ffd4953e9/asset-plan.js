// P8 deterministic decoration plan. Ground props are cosmetic; no driving physics changes.
export const CELL=64, LOD_NEAR=52, LOD_FAR=112, HYST=12, MAX_CELLS=16, CACHE=28, MAX_PARTS=1800, MAX_TRIS=210000;
export function distRect(x,z,b){return Math.hypot(Math.max(b.x-x,0,x-b.x-CELL),Math.max(b.z-z,0,z-b.z-CELL));}
export function detailLOD(d,old=-1){if(d<=(old===0?LOD_NEAR+HYST:LOD_NEAR))return 0;if(d<=(old>=0?LOD_FAR+HYST:LOD_FAR))return 1;return -1;}
export function hash(x,z,s=0){let n=Math.sin(x*127.1+z*311.7+s*79.13)*43758.5453;return n-Math.floor(n);}
export const MODEL_TYPES=['fern','shrub','rock','log','bench','bin','hydrant'];
export function propPlan(roads,feet,env){
 const out=[], occupied=new Map(); const bound=env.bound??1200; const {posAt,H,blocked,roadNear,onOtherRoad,shoreDist,riverDist,surfaceAt,forestCover,WATER}=env;
 const clear=(x,z,r)=>{if(Math.abs(x)>bound||Math.abs(z)>bound||H(x,z)<WATER+.45||shoreDist(x,z)<2||riverDist(x,z)<15||blocked(x,z,r))return false;const near=roadNear(x,z);if(near&&near.e<r+1.6)return false;const ix=Math.floor(x/8),iz=Math.floor(z/8);for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(const p of occupied.get(`${ix+i}|${iz+j}`)||[])if(Math.hypot(p.x-x,p.z-z)<p.r+r+.6)return false;return true;};
 function add(type,x,z,w,h,d,ry,r=Math.hypot(w,d)*.5){if(!clear(x,z,r))return;const y=H(x,z);if(Math.max(Math.abs(H(x+r,z)-y),Math.abs(H(x-r,z)-y),Math.abs(H(x,z+r)-y),Math.abs(H(x,z-r)-y))>Math.max(.35,r*.55))return;const p={type,x,y:y+.03,z,w,h,d,ry,r};out.push(p);const k=`${Math.floor(x/8)}|${Math.floor(z/8)}`;if(!occupied.has(k))occupied.set(k,[]);occupied.get(k).push(p);}
 // Isolated objects off the carriageway and away from collision shapes.
 for(const road of roads){if(!['road','gasse','dirt'].includes(road.kind))continue;for(let s=16;s<road.len-16;s+=road.city?29:22){const p=posAt(road,s),side=hash(p.x,p.z)>.5?1:-1;
  if(road.city){const off=road.w/2+2.65,x=p.x-p.tz*off*side,z=p.z+p.tx*off*side;if(onOtherRoad(x,z,road,2))continue;const k=hash(x,z,2);if(k<.4)add('bin',x,z,.45,.9,.45,0,.32);else if(k<.7)add('hydrant',x,z,.45,.72,.45,0,.32);else add('shrub',x,z,.85,.7,.85,0,.55);}
  else {for(let i=0;i<2;i++){const off=road.w/2+7+hash(p.x,p.z,i+9)*5,x=p.x-p.tz*off*side+p.tx*i*4,z=p.z+p.tx*off*side+p.tz*i*4;const k=hash(x,z,2),surf=surfaceAt(x,z);if(surf!=='grass'&&surf!=='sand')continue;if(k<.31)add('rock',x,z,1.6+k*2,1.05+k,1.4+k,hash(x,z,4)*6.28);else if(k<.6)add('fern',x,z,1.2,.65,1.2,hash(x,z,4)*6.28);else add('shrub',x,z,1.7,1.05,1.5,hash(x,z,4)*6.28);}}
 }}
 // Additional forest-edge undergrowth and scattered scree near existing road network.
 for(let z=-1140;z<=1140;z+=19)for(let x=-1140;x<=1140;x+=19){const a=x+hash(x,z,1)*12,b=z+hash(x,z,2)*12,k=hash(x,z,3),f=forestCover.at(a,b),y=H(a,b);if(k>.29||surfaceAt(a,b)!=='grass')continue;const near=roadNear(a,b);if(!near||near.e>65||near.e<7)continue;if(f>.27){if(k<.045)add('log',a,b,2.7,.48,.64,k*100);else add('fern',a,b,1.2,.85,1.2,k*100);}else if(y>31||shoreDist(a,b)<26||riverDist(a,b)<28){const q=1.1+hash(a,b,8)*2.4;add('rock',a,b,q,q*.63,q*.83,k*100);}}
 // Residential back gardens: small additional plants and seating, avoid front entrances.
 for(const b of feet){if(!['villa','haus','dorf'].includes(b.st)||hash(b.x,b.z,7)>.55)continue;const c=Math.cos(b.ry),s=Math.sin(b.ry),u=b.w*.25,v=-b.d/2-3.1,x=b.x+c*u+s*v,z=b.z-s*u+c*v;add('shrub',x,z,1.1,.95,1.1,b.ry);if(hash(x,z,4)<.3)add('bench',x+c*2.2,z-s*2.2,1.7,1,.63,b.ry);}
 return out;
}
