// P6a3: broad streetlight pools and predictive, bounded local illumination.
import * as THREE from 'three';
import { canvasTex } from './util.js';
export const NIGHT_CONFIG=Object.freeze({playerRange:70,playerIntensity:2600,trafficRange:32,trafficIntensity:950,streetRange:48,streetIntensity:70,streetDecay:1.25,streetLights:5,streetLowLights:3,streetPoolSpan:36,streetPoolOpacity:.60,streetSearch:130,streetNear:58,trafficLights:2,trafficBeams:12,beamRange:105,arrowOpacity:.38});
export function anchors(car,bus=false){
 const s=car.S||{};
 if(bus)return {front:5.61,back:5.56,width:.85,headY:.95,tailY:1.05};
 if(s.utility)return {front:s.L/2+.075,back:s.L/2+.075,width:s.W*.36,headY:s.nose+.10,tailY:s.tail-.13};
 if(s.formula)return {front:s.L/2+.07,back:s.L/2-.25,width:.24,headY:.34,tailY:.35};
 return {front:s.L/2+.12,back:s.L/2+.105,width:s.W*(s.retro ? .32 : .31),headY:s.nose+(s.ev ? .04 : .10),tailY:s.tail-.13};
}
export function nearest(items,x,z,range,count){
 const r2=range*range;
 return items.map(o=>({o,d:(o.x-x)**2+(o.z-z)**2})).filter(a=>a.d<r2).sort((a,b)=>a.d-b.d).slice(0,count).map(a=>a.o);
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Keep the immediate surroundings illuminated, then reserve slots along the
// projected driving corridor. Velocity affects the prediction distance; heading
// handles a parked car, and reversing follows the actual direction of travel.
export function streetForecast(player){
 const h=Number.isFinite(player.h)?player.h:0,vx=player.vx||0,vz=player.vz||0,speed=Math.hypot(vx,vz);
 const reverse=speed>2&&(vx*Math.sin(h)+vz*Math.cos(h))<0;
 return {fx:Math.sin(h)*(reverse?-1:1),fz:Math.cos(h)*(reverse?-1:1),ahead:clamp(32+speed*1.7,32,72)};
}
export function selectStreetLights(lamps,player,count,forecast=streetForecast(player),previous=[]){
 const {fx,fz,ahead}=forecast,prior=new Set(previous),candidates=[];
 for(const lamp of lamps){
  const dx=lamp.x-player.x,dz=lamp.z-player.z,d=Math.hypot(dx,dz);
  if(d>=NIGHT_CONFIG.streetSearch)continue;
  const along=dx*fx+dz*fz,side=Math.abs(dx*fz-dz*fx);
  if(d>NIGHT_CONFIG.streetNear&&(along<0||side>48))continue;
  const corridor=Math.hypot(side,along-clamp(along,0,ahead));
  candidates.push({lamp,d,along,side,score:corridor+.16*d-(prior.has(lamp)?3:0)});
 }
 const near=candidates.filter(p=>p.d<44).sort((a,b)=>a.d-b.d).slice(0,Math.min(2,count));
 const selected=near.map(p=>p.lamp),used=new Set(selected);
 const rest=candidates.filter(p=>!used.has(p.lamp)).sort((a,b)=>a.score-b.score);
 // Fill a forward slot first if a lamp lies further along the corridor, rather
 // than spending every slot on a dense intersection immediately around us.
 if(selected.length<count){const forward=rest.filter(p=>p.along>=Math.max(25,ahead*.55)&&p.side<40).sort((a,b)=>Math.hypot(a.side,a.along-ahead)-Math.hypot(b.side,b.along-ahead));const aheadLamp=forward[0]||rest.find(p=>p.along>25);if(aheadLamp){selected.push(aheadLamp.lamp);used.add(aheadLamp.lamp);}}
 for(const p of rest){if(selected.length>=count)break;if(!used.has(p.lamp)){selected.push(p.lamp);used.add(p.lamp);}}
 return selected;
}
export function streetPoolAlpha(r){return .68*(1-smooth(.08,1,clamp(r,0,1)));}

const glowTexture=()=>canvasTex(64,64,(x)=>{const g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.16,'rgba(255,255,255,.95)');g.addColorStop(.40,'rgba(255,255,255,.42)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);});
// Smooth, broad radial profile, without a sharp white hot spot.
const poolTexture=()=>canvasTex(128,128,(ctx,w,h)=>{const im=ctx.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const r=Math.hypot(2*x/(w-1)-1,2*y/(h-1)-1),i=(y*w+x)*4;im.data[i]=im.data[i+1]=im.data[i+2]=255;im.data[i+3]=Math.round(255*streetPoolAlpha(r));}ctx.putImageData(im,0,0);});
const beamTexture=()=>canvasTex(128,128,(ctx,w,h)=>{const im=ctx.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/(w-1)*2-1,v=1-y/(h-1),a=(1-smooth(.12,1,Math.abs(u)))*smooth(0,.09,v)*(1-smooth(.38,1,v));const i=(y*w+x)*4;im.data[i]=im.data[i+1]=im.data[i+2]=255;im.data[i+3]=Math.round(255*a);}ctx.putImageData(im,0,0);});
const glowMat=(map,color,extra={})=>new THREE.MeshBasicMaterial({map,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,...extra});
// Height-following strips instead of the former floating/underground flat plane.
const COLS=5,ROWS=9,STRIDE=COLS*ROWS;
function ribbon(scene,map,color,capacity){
 const p=new Float32Array(capacity*STRIDE*3),uv=new Float32Array(capacity*STRIDE*2),idx=[];
 for(let n=0;n<capacity;n++)for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++){
  const a=n*STRIDE+j*COLS+i;uv[a*2]=i/(COLS-1);uv[a*2+1]=j/(ROWS-1);
  if(i<COLS-1&&j<ROWS-1)idx.push(a,a+COLS,a+1,a+1,a+COLS,a+COLS+1);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(idx);g.setDrawRange(0,0);
 const m=new THREE.Mesh(g,glowMat(map,color));m.frustumCulled=false;m.visible=false;scene.add(m);return m;
}
function fillRibbon(mesh,vehicles,ground,length,nearWidth,farWidth){
 const g=mesh.geometry,p=g.attributes.position.array;
 for(let n=0;n<vehicles.length;n++){
  const {o,a}=vehicles[n],fx=Math.sin(o.h),fz=Math.cos(o.h),rx=fz,rz=-fx;
  for(let j=0;j<ROWS;j++){
   const t=j/(ROWS-1),dist=a.front+.18+length*t,w=nearWidth+(farWidth-nearWidth)*t;
   for(let i=0;i<COLS;i++){
    const side=(i/(COLS-1)-.5)*w,x=o.x+fx*dist+rx*side,z=o.z+fz*dist+rz*side,y=ground(x,z)+.065;
    const k=(n*STRIDE+j*COLS+i)*3;p[k]=x;p[k+1]=y;p[k+2]=z;
   }
  }
 }
 g.setDrawRange(0,vehicles.length*(ROWS-1)*(COLS-1)*6);g.attributes.position.needsUpdate=true;mesh.visible=vehicles.length>0;
}
function staticPools(scene,lamps,ground){
 const pos=[],uv=[],idx=[],N=9,span=NIGHT_CONFIG.streetPoolSpan;
 for(const l of lamps){const base=pos.length/3;for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const u=i/(N-1),v=j/(N-1),x=l.x+(u-.5)*span,z=l.z+(v-.5)*span;
  pos.push(x,ground(x,z)+.07,z);uv.push(u,v);const a=base+j*N+i;
  if(i<N-1&&j<N-1)idx.push(a,a+N,a+1,a+1,a+N,a+N+1);
 }}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
 const m=new THREE.Mesh(g,glowMat(poolTexture(),0xffcf82));m.frustumCulled=false;scene.add(m);return m;
}
function spot(scene,range,angle){const l=new THREE.SpotLight(0xfff3d9,0,range,angle,.72,2);l.castShadow=false;scene.add(l,l.target);return l;}
function aim(l,o,a,side,intensity){
 const fx=Math.sin(o.h),fz=Math.cos(o.h),rx=fz,rz=-fx,offset=side*a.width;
 l.position.set(o.x+fx*a.front+rx*offset,o.y+a.headY+.08,o.z+fz*a.front+rz*offset);
 // Aim slightly down; account for vehicle pitch without throwing light into the sky.
 const down=.80+clamp(o.pitch||0,-.12,.12)*12;
 l.target.position.set(l.position.x+fx*18,l.position.y-down,l.position.z+fz*18);l.intensity=intensity;
}
export class NightLighting{
 constructor(scene,lamps,ground,capacity){
  this.lamps=lamps;this.ground=ground;this.e=0;this.capacity=Math.max(8,capacity);this.lastLamps=[];this.lampX=Infinity;this.lampZ=Infinity;this.lampQuality=null;this.forecast=null;
  const gt=glowTexture(),p=new Float32Array(lamps.length*3);lamps.forEach((l,i)=>p.set([l.x,l.y-.055,l.z],i*3));
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(p,3));
  this.lampPts=new THREE.Points(lg,new THREE.PointsMaterial({map:gt,size:3.5,sizeAttenuation:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:0xffe2aa,toneMapped:false}));this.lampPts.frustumCulled=false;scene.add(this.lampPts);
  this.pools=staticPools(scene,lamps,ground);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.capacity*12),3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(this.capacity*12),3).setUsage(THREE.DynamicDrawUsage));g.setDrawRange(0,0);
  this.carPts=new THREE.Points(g,new THREE.PointsMaterial({map:gt,size:1.65,sizeAttenuation:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexColors:true,toneMapped:false}));this.carPts.frustumCulled=false;scene.add(this.carPts);
  const bt=beamTexture();this.playerBeam=ribbon(scene,bt,0xffefca,1);this.trafficBeam=ribbon(scene,bt,0xffe8b7,NIGHT_CONFIG.trafficBeams);
  this.playerLights=[spot(scene,NIGHT_CONFIG.playerRange,.48),spot(scene,NIGHT_CONFIG.playerRange,.48)];
  this.trafficLights=Array.from({length:NIGHT_CONFIG.trafficLights},()=>spot(scene,NIGHT_CONFIG.trafficRange,.55));
  this.streetLights=Array.from({length:NIGHT_CONFIG.streetLights},()=>{const l=new THREE.PointLight(0xffdca2,0,NIGHT_CONFIG.streetRange,NIGHT_CONFIG.streetDecay);scene.add(l);return l;});
  this.streetSlots=this.streetLights.map(()=>({lamp:null,gain:0}));
  this.lights=[...this.playerLights,...this.trafficLights,...this.streetLights];this.setNight(0);
 }
 setNight(e){this.e=e;const on=e>.03;for(const m of [this.lampPts,this.pools,this.carPts])m.visible=on;
  this.lampPts.material.opacity=Math.min(1,e*1.9);this.pools.material.opacity=NIGHT_CONFIG.streetPoolOpacity*e;this.carPts.material.opacity=Math.min(1,e*1.5);
  this.playerBeam.material.opacity=.44*e;this.trafficBeam.material.opacity=.38*e;
  for(const l of this.lights){l.visible=on;if(!on)l.intensity=0;}
  if(!on){for(const slot of this.streetSlots){slot.lamp=null;slot.gain=0;}this.playerBeam.visible=this.trafficBeam.visible=false;this.carPts.geometry.setDrawRange(0,0);}
 }
 update(player,car,vehicles,quality,dt=1/60){
  if(this.e<=.03||!car)return;
  const e=this.e,a=anchors(car),npc=vehicles.filter(v=>v.car?.root.visible&&Number.isFinite(v.x)&&Number.isFinite(v.z)&&Number.isFinite(v.y)&&Number.isFinite(v.h));
  // Size is based on actual traffic after construction, with spare race/thief slots.
  // Guard against future traffic expansion as well; never write outside buffers.
  const all=[{o:player,a},...npc.map(o=>({o,a:anchors(o.car,o.bus)}))].slice(0,this.capacity);
  const g=this.carPts.geometry,P=g.attributes.position.array,C=g.attributes.color.array;let n=0;
  for(const {o,a} of all){const fx=Math.sin(o.h),fz=Math.cos(o.h),rx=fz,rz=-fx;for(const f of [1,-1])for(const sd of [-1,1]){const len=f>0?a.front:-a.back,k=n++*3;P[k]=o.x+fx*len+rx*a.width*sd;P[k+1]=o.y+(f>0?a.headY:a.tailY)+.08;P[k+2]=o.z+fz*len+rz*a.width*sd;C[k]=1;C[k+1]=f>0?.94:.035;C[k+2]=f>0?.79:.025;}}
  g.setDrawRange(0,n);g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
  for(let i=0;i<2;i++)aim(this.playerLights[i],player,a,i===0?-1:1,NIGHT_CONFIG.playerIntensity*e);
  fillRibbon(this.playerBeam,[{o:player,a}],this.ground,40,2.0,17);
  const near=nearest(npc,player.x,player.z,NIGHT_CONFIG.beamRange,quality==='niedrig'?5:NIGHT_CONFIG.trafficBeams);
  fillRibbon(this.trafficBeam,near.map(o=>({o,a:anchors(o.car,o.bus)})),this.ground,23,1.7,10);
  const lit=nearest(npc,player.x,player.z,45,quality==='niedrig'?0:NIGHT_CONFIG.trafficLights);
  this.trafficLights.forEach((l,i)=>{const o=lit[i];if(!o){l.intensity=0;return;}const d=Math.hypot(o.x-player.x,o.z-player.z);aim(l,o,anchors(o.car,o.bus),0,NIGHT_CONFIG.trafficIntensity*e*(1-smooth(30,45,d)));});
  this.updateStreetLights(player,quality,dt);
 }
 updateStreetLights(player,quality,dt){
  const f=streetForecast(player),old=this.forecast;
  if(!old||Math.hypot(player.x-this.lampX,player.z-this.lampZ)>2||quality!==this.lampQuality||Math.abs(f.ahead-old.ahead)>4||f.fx*old.fx+f.fz*old.fz<.985){
   this.lampX=player.x;this.lampZ=player.z;this.lampQuality=quality;this.forecast=f;
   this.lastLamps=selectStreetLights(this.lamps,player,quality==='niedrig'?NIGHT_CONFIG.streetLowLights:NIGHT_CONFIG.streetLights,f,this.lastLamps);
  }
  const desired=new Set(this.lastLamps),used=new Set(),step=clamp(dt,0,.05);
  // Keep light identities stable across re-ranking. Fade a released slot to
  // zero before moving it to a new lamp; never move a lit point across the street.
  for(const slot of this.streetSlots){
   if(!slot.lamp)continue;
   const d=Math.hypot(slot.lamp.x-player.x,slot.lamp.z-player.z);
   if(d>=NIGHT_CONFIG.streetSearch){slot.lamp=null;slot.gain=0;continue;}
   if(desired.has(slot.lamp)){used.add(slot.lamp);slot.gain=Math.min(1,slot.gain+step/.24);}
   else{slot.gain=Math.max(0,slot.gain-step/.18);if(slot.gain===0)slot.lamp=null;}
  }
  for(const slot of this.streetSlots){if(slot.lamp)continue;const p=this.lastLamps.find(l=>!used.has(l));if(!p)break;slot.lamp=p;slot.gain=Math.min(1,step/.24);used.add(p);}
  this.streetLights.forEach((light,i)=>{const slot=this.streetSlots[i],p=slot.lamp;if(!p){light.intensity=0;return;}
   const d=Math.hypot(p.x-player.x,p.z-player.z);
   light.position.set(p.x,p.y-.18,p.z);
   light.intensity=NIGHT_CONFIG.streetIntensity*this.e*slot.gain*(1-smooth(88,NIGHT_CONFIG.streetSearch,d));
  });
 }
}
