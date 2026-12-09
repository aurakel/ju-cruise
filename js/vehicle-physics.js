// P14: bounded arcade dynamics. No renderer, DOM, persistence or random state.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,dt,k)=>b+(a-b)*Math.exp(-dt*k);
const profile=(mass,travel,hz,cg,brake,response,gears,kind)=>Object.freeze({mass,travel,hz,cg,brake,response,gears,kind});
const profiles=Object.freeze({
 flitzer:profile(1080,.15,3.4,.52,1,13,5,'petrol'),roadster:profile(1230,.12,3.8,.47,1.05,14,6,'petrol'),
 rallye:profile(1380,.25,2.9,.67,1,12,6,'petrol'),gt:profile(1540,.11,4.1,.46,1.1,13,6,'petrol'),
 retro:profile(1200,.16,3,.53,.94,11,4,'petrol'),muscle:profile(1810,.17,2.8,.62,.96,9,5,'muscle'),
 elektro:profile(2080,.15,3.2,.45,1.08,12,1,'electric'),polizei:profile(1720,.15,3.5,.55,1.04,12,6,'petrol'),
 hyper:profile(1490,.095,4.5,.40,1.15,15,7,'petrol'),formel:profile(800,.065,5,.30,1.18,17,7,'race'),
 lastwagen:profile(7900,.24,2.1,1.18,.88,6,8,'diesel'),stadtbus:profile(11400,.22,1.9,1.25,.87,5.5,6,'diesel'),
 traktor:profile(4200,.26,2.2,1.02,.86,7,6,'diesel'),abschlepper:profile(5200,.22,2.4,.92,.92,7,6,'diesel'),
 feuerwehr:profile(12500,.23,2.2,1.27,.9,6,6,'diesel'),rettung:profile(3500,.19,2.6,.85,.96,9,6,'diesel'),
 muldenkipper:profile(11600,.26,2,1.28,.86,6,8,'diesel'),radlader:profile(9300,.22,2.3,1.05,.86,7,3,'diesel'),bagger:profile(12800,.20,2.2,1.15,.85,6,3,'diesel')
});
export const physicsProfile=id=>profiles[id]||profiles.flitzer;
export function payloadMass(job,count){const n=clamp(Number.isFinite(count)?count:0,0,20);return n*({freight:9000,bus:75,taxi:75,tow:1400,medical:95,farm:2400,tipper:7000,loader:900,post:25,story:35}[job]||0);}
export function loadState(id,job,count,attached=false){const p=physicsProfile(id),trailer=attached?(id==='traktor'?1300:id==='lastwagen'?5200:0):0,cargo=payloadMass(job,count);return {mass:p.mass+trailer+cargo,ratio:(p.mass+trailer+cargo)/p.mass,cargo,trailer,bodyLoad:(cargo*(attached?.18:1)+trailer*.18)/p.mass};}
export function wetGrip(surface,wet,speed){const w=clamp(wet||0,0,1),v=clamp(Math.abs(speed)/35,0,1);const loose=['grass','dirt','sand'].includes(surface);return clamp(1-w*(loose?.20:.14+.12*v),.70,1);}
export function driveFactors(p,load,wet,surface,speed){const r=clamp(load.ratio,1,4),g=wetGrip(surface,wet,speed);return {acc:Math.sqrt(g)/Math.pow(r,.72),brake:p.brake*g/Math.sqrt(r),grip:g/Math.pow(r,.15),turn:1/Math.pow(r,.22),coast:1/Math.sqrt(r),max:1/Math.pow(r,.17)};}
export function newDynamics(){return {gear:1,rpm:.22,shift:0,direction:0,yawRate:0,bodyPitch:0,bodyRoll:0,heave:0,heaveV:0,lastSpeed:0,offsets:[],velocities:[],mass:0,cargo:0,traction:1};}
export function transmission(s,p,speed,max,throttle,dt){const ratio=clamp(Math.abs(speed)/Math.max(1,max),0,1.4);const n=p.gears;s.shift=Math.max(0,s.shift-dt);s.direction=speed<-.15?-1:speed>.15?1:throttle<0?-1:throttle>0?1:0;
 if(n===1||s.direction<0){s.gear=1;s.shift=0;}else if(!s.shift){const up=s.gear/n,down=(s.gear-1)/n-.055;if(s.gear<n&&ratio>up+.018){s.gear++;s.shift=.13;}else if(s.gear>1&&ratio<down){s.gear--;s.shift=.10;}}
 const r=s.direction<0?clamp(Math.abs(speed)/10,0,1):clamp(ratio*n-(s.gear-1),0,1);s.rpm=smooth(s.rpm,.22+.78*(n===1||s.direction<0?r:.24+.76*r),dt,12);return (p.kind==='diesel'?1.06-.20*r:.96+.08*r)*(s.shift>0?.62:1);
}
export function yawResponse(s,target,dt,p,load){s.yawRate=smooth(s.yawRate,target,dt,p.response/Math.sqrt(load.ratio));return s.yawRate;}
// Critically damped analytic spring, stable over a long frame; no Euler overshoot.
export function spring(x,v,target,hz,dt){const w=2*Math.PI*hz,d=x-target,k=v+w*d,e=Math.exp(-w*dt);return [target+(d+k*dt)*e,(v-w*k*dt)*e];}
// Wheel coordinates are relative to the root, whose terrain pitch/roll are retained.
export function suspensionStep(s,p,load,o,mounts,ground,dt,landed=false){
 const c=Math.cos(o.h),f=Math.sin(o.h),sp=Math.sin(o.pitch||0),cp=Math.cos(o.pitch||0),sr=Math.sin(o.roll||0),cr=Math.cos(o.roll||0),den=Math.max(.65,cp*cr);
 const acc=clamp((o.speed-s.lastSpeed)/Math.max(dt,.001),-32,32);s.lastSpeed=o.speed;
 const lateral=clamp(s.yawRate*o.speed,-24,24),travel=p.travel;
 let maxX=.5,maxZ=.5;for(const m of mounts){maxX=Math.max(maxX,Math.abs(m.x));maxZ=Math.max(maxZ,Math.abs(m.z));}
 const pitchLimit=Math.min(.12,travel*.70/maxZ),rollLimit=Math.min(.14,travel*.70/maxX);
 s.bodyPitch=smooth(s.bodyPitch,o.air?0:clamp(-acc*p.cg*.009,-pitchLimit,pitchLimit),dt,9);
 s.bodyRoll=smooth(s.bodyRoll,o.air?0:clamp(lateral*p.cg*.009,-rollLimit,rollLimit),dt,8);
 let mean=0;
 for(let i=0;i<mounts.length;i++){const m=mounts[i];const y=ground(o.x+c*m.x+f*m.z,o.z-f*m.x+c*m.z);const target=o.air?-travel*.60:clamp((y-o.y+sp*m.z-cp*sr*m.x)/den,-travel,travel);const [x,v]=spring(s.offsets[i]||0,s.velocities[i]||0,target,p.hz*1.65,dt);s.offsets[i]=clamp(x,-travel,travel);s.velocities[i]=v;mean+=s.offsets[i];}
 if(landed)s.heaveV-=Math.min(2.6,.8+Math.max(0,o.airT||0)*1.4);
 const target=o.air?0:clamp(mean/Math.max(1,mounts.length)*.55-load.bodyLoad*travel*.38,-travel*.6,travel*.5);
 [s.heave,s.heaveV]=spring(s.heave,s.heaveV,target,p.hz,dt);s.heave=clamp(s.heave,-travel*.9,travel*.65);
}
// Trailer axle follows hitch without sideways slip. Angle is relative to the tractor.
export function articulate(angle,forward,yawRate,hitch,axle,dt){let a=angle||0;const n=Math.max(1,Math.ceil(dt/.0125)),h=dt/n;for(let i=0;i<n;i++){const rate=(yawRate*hitch*Math.cos(a)-forward*Math.sin(a))/Math.max(.5,axle)-yawRate;a=clamp(a+rate*h,-.95,.95);}return a;}
export function trailerGroundPose(spec,angle,o,ground){const h=o.h+angle,x=o.x+Math.sin(o.h)*spec.hitch,z=o.z+Math.cos(o.h)*spec.hitch;const c=Math.cos(h),s=Math.sin(h),a=spec.axle,w=spec.width*.43,gy=ground(x,z),left=ground(x-s*a-c*w,z-c*a+s*w),right=ground(x-s*a+c*w,z-c*a-s*w);return {pitch:clamp(Math.atan2((left+right)/2-gy,a),-.45,.45),roll:clamp(Math.atan2(right-left,2*w),-.32,.32)};}
