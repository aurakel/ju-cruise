// P15h: pure tuning, care and collection rules.
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const dirtValue=v=>Number.isFinite(v)?clamp(v,0,1):0;
export function tunedDimensions(spec,wheel,susp){
 const scale=wheel.scale||1, radius=spec.rw*scale;
 const rideLift=clamp(radius-spec.rw+(susp.lift||0)+(wheel.lift||0),-(spec.cl||.1)*.45,.24);
 return {...spec,rw:radius,tw:spec.tw*scale,wheelScale:scale,rideLift,clearance:(spec.cl||.1)+rideLift};
}
export function tunedProfile(p,id){const q={tief:[.72,1.17,.92],sport:[.85,1.23,.95],rallye:[1.28,.86,1.06],offroad:[1.4,.77,1.13]}[id];return q?{...p,travel:p.travel*q[0],hz:p.hz*q[1],cg:p.cg*q[2]}:p;}
export function careTick(d,{dt,speed,surface,rain,inside}){d=dirtValue(d);dt=clamp(dt,0,.1);const v=Math.abs(speed||0);if(inside&&v<=5)return Math.max(0,d-dt*.34);if(v<.3)return d;const loose=['grass','dirt','sand'].includes(surface);return clamp(d+dt*(loose?.014:.0015)*(1+clamp(rain||0,0,1)*1.8)*clamp(v/16,.05,1.7),0,1);}
export function inWashBay(x,z,y,ground,bay){return !!bay&&Math.abs(x-bay.x)<10&&Math.abs(z-bay.z)<3.4&&Math.abs(y-ground)<1;}
export function cleanName(v){return (typeof v==='string'?v.trim().slice(0,12):'')||'Blitzi';}
export const htmlText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function ownedSnapshot(cur,name,owned,keys){if(!owned('car',cur.car)||![...keys,'engine','nitro','tire','horn'].every(k=>owned(k,cur[k])))return null;return {car:cur.car,look:{...Object.fromEntries(keys.map(k=>[k,cur[k]])),number:clamp(Math.round(Number(cur.number)||7),1,99)},engine:cur.engine,nitro:cur.nitro,tire:cur.tire,horn:cur.horn,name:cleanName(name)};}
export function readSlot(slot,owned,keys){if(!slot||typeof slot!=='object'||!slot.look)return null;return ownedSnapshot({...slot.look,car:slot.car,engine:slot.engine,nitro:slot.nitro,tire:slot.tire,horn:slot.horn},slot.name,owned,keys);}
// Repeatable flat/dry arcade simulation, isolated from the live player/save.
export function simulateTest(Driver,stats,mounts,kmh=5.5){const d=new Driver(),W={groundAt:()=>0,surfaceAt:()=> 'road',collide:()=>null,onPlatform:()=>false,WATER:-10},dt=1/100,target=50/kmh,conditions={wet:0,cargo:0,attached:false,mounts};let t=0;while(t<40&&d.speed<target){d.update(dt,{thr:1,steer:0,nitro:0},stats,W,4.2,1.9,conditions);t+=dt;}if(d.speed<target)return {accel:null,brake:null};const start=d.z;let b=0;while(b<20&&d.speed>.05){d.update(dt,{thr:-1,steer:0,nitro:0},stats,W,4.2,1.9,conditions);b+=dt;}return {accel:t,brake:b<20?Math.max(0,d.z-start):null};}
