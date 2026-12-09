// P10: deterministic, cosmetic actors; no changes to traffic, missions or collision solver.
export const livingEnabled = search => new URLSearchParams(search).get('p10') !== 'off';
export const COWS = Array.from({length:5},(_,i)=>({kind:'cow',x:-760+i*7,z:-166+(i%2)*6,h:i,phase:i*1.7,r:0}));
export const LIMITS={hoch:{range:230,max:70,near:105},mittel:{range:165,max:45,near:75},niedrig:{range:110,max:24,near:45}};
const TAU=Math.PI*2;
const hash=(x,z,s=0)=>{const n=Math.sin(x*127.1+z*311.7+s*71.3)*43758.5453;return n-Math.floor(n);};
const mix=(a,b,t)=>a+(b-a)*t;
export function bicycleRoutes(roads,e){
 const out=[];
 for(const road of roads){if(!['road','dirt','gasse'].includes(road.kind)||road.len<65)continue;
  let runs=[];
  for(const side of [-1,1]){
   let points=[];
   const finish=()=>{if(points.length>=16)runs.push(points);points=[];};
   for(let s=12;s<road.len-12;s+=2){const p=e.posAt(road,s),off=road.w*.5+(road.city?1.05:1.8),x=p.x-p.tz*off*side,z=p.z+p.tx*off*side,y=e.groundAt(x,z);
    const n=e.roadNear(x,z);
    if(!n||n.r!==road||n.e<.65||e.onOtherRoad(x,z,road,2)||e.blocked(x,z,.8)||y<e.WATER+.4||road.junc?.some(j=>Math.abs(j.s-s)<j.r.w*.5+8)||(points.length&&Math.abs(y-points.at(-1).y)>.65)){finish();continue;}
    points.push({x,y:y+(road.city?.15:.10),z});
   }finish();
  }
  runs.sort((a,b)=>b.length-a.length);
  if(runs.length){let p=runs[0],start=Math.floor(Math.max(0,p.length-80)*hash(p[0].x,p[0].z));p=p.slice(start,start+80);const mid=p[Math.floor(p.length/2)];out.push({kind:'bike',x:mid.x,z:mid.z,r:Math.max(...p.map(q=>Math.hypot(q.x-mid.x,q.z-mid.z))),points:p,phase:hash(mid.x,mid.z,3)*120,speed:road.city?3.2:4.7,color:[0xd64b36,0x3a7cc6,0xe6b33e,0x278a72][Math.floor(hash(mid.x,mid.z,6)*4)]});}
 }
 return out;
}
export function orbit(a,t){const w=a.rate*t+a.phase;return {x:a.x+Math.cos(w)*a.rx,z:a.z+Math.sin(w)*a.rz,h:Math.atan2(-Math.sin(w)*a.rx,Math.cos(w)*a.rz),w};}
export function bikePose(a,t){const p=a.points,n=p.length-1,leg=n*2/a.speed,turn=1.5,cycle=2*(leg+turn),u=((t+a.phase)%cycle+cycle)%cycle;
 let f,dir,spin=0;if(u<leg){f=u/leg;dir=1;}else if(u<leg+turn){f=1;dir=1;spin=Math.PI*(u-leg)/turn;}else if(u<2*leg+turn){f=1-(u-leg-turn)/leg;dir=-1;}else{f=0;dir=-1;spin=Math.PI*(u-2*leg-turn)/turn;}
 const j=Math.min(n-1,Math.floor(f*n)),v=f*n-j,q=p[j],r=p[j+1];return {x:mix(q.x,r.x,v),y:mix(q.y,r.y,v),z:mix(q.z,r.z,v),h:Math.atan2(r.x-q.x,r.z-q.z)+(dir<0?Math.PI:0)+spin,pedal:(Math.floor((t+a.phase)/cycle)*2*leg+Math.min(u,leg)+Math.max(0,Math.min(leg,u-leg-turn)))*a.speed*2};}
export function planLiving(roads,e){const a=COWS.map(o=>({...o}));a.push(...bicycleRoutes(roads,e));
 const safe=(x,z,r)=>!e.blocked(x,z,r)&&e.groundAt(x,z)>e.WATER+.5&&(!e.roadNear(x,z)||e.roadNear(x,z).e>r+2);
 // Sheep stay within small checked loops around the farm, away from existing cow paddock and field paths.
 for(let i=0;i<24&&a.filter(o=>o.kind==='sheep').length<7;i++){const x=-765+hash(i,8)*36,z=-233+hash(i,2)*15,rx=2.1,rz=1.4;if(!Array.from({length:24},(_,j)=>safe(x+Math.cos(j*TAU/24)*rx,z+Math.sin(j*TAU/24)*rz,1.3)).every(Boolean))continue;if(a.some(o=>o.kind==='sheep'&&Math.hypot(o.x-x,o.z-z)<6))continue;a.push({kind:'sheep',x,z,rx,rz,r:3,rate:.22,phase:i*1.9});}
 // Five small flocks, outside dense high-rise areas.
 for(const [x,z,alt] of [[-340,-760,16],[-630,-220,18],[-475,545,20],[640,670,28],[0,770,28]])for(let i=0;i<5;i++){const rx=48+i*3,rz=28+i*2;a.push({kind:'bird',x,z,rx,rz,r:rx,alt,phase:i*.22+x*.01,rate:.14,dy:i*.65});}
 // Swim only on verified open water. Keep away from the pier, shallows and existing boat routes.
 for(const [x,z] of [[-160,-740],[-365,-730],[95,-755],[395,-780]])for(let i=0;i<3;i++){const o={kind:'duck',x:x+i*3,z:z+i*2,rx:5+i,rz:3+i*.4,r:8,rate:.20,phase:i*.7};if(Array.from({length:32},(_,j)=>{const p=orbit(o,(j*TAU/32-o.phase)/o.rate);return e.shoreDist(p.x,p.z)<-8&&e.groundAt(p.x,p.z)<e.WATER-.3&&!e.blocked(p.x,p.z,1);}).every(Boolean))a.push(o);}
 for(const [x,z] of [[-285,-492],[-700,-255],[-475,545],[660,650]])for(let i=0;i<7;i++){const xx=x+(hash(x,i,1)-.5)*38,zz=z+(hash(z,i,2)-.5)*30;if(!safe(xx,zz,3))continue;a.push({kind:'butterfly',x:xx,z:zz,rx:1.3,rz:.9,r:2,rate:.65,phase:i*1.4,color:[0xe5a73e,0xe9e2b4,0x66a3df][i%3]});}
 a.push({kind:'crane',x:-222,z:-625,r:17,y:1.6,phase:0});
 return a;
}
export function selectLiving(actors,x,z,quality){const l=LIMITS[quality]||LIMITS.hoch;return actors.map(a=>({a,d:Math.max(0,Math.hypot(a.x-x,a.z-z)-a.r)})).filter(o=>o.d<Math.min(l.range,o.a.kind==='butterfly'?35:o.a.kind==='duck'?110:l.range)).sort((a,b)=>a.d-b.d).slice(0,l.max);}
