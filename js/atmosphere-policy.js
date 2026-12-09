// P7: purely visual weather; no gameplay state or global random stream changes.
export const WEATHER=['auto','clear','cloudy','rain','fog'];
export const targets={clear:[.12,0,0],cloudy:[.72,0,.12],rain:[.93,1,.27],fog:[.55,0,.8]};
export function weatherTarget(mode,t){
 if(mode!=='auto')return targets[mode]||targets.clear;
 const cycle=['clear','cloudy','rain','cloudy','clear','fog','clear'];
 return targets[cycle[Math.floor(Math.max(0,t)/100)%cycle.length]];
}
export function advanceWeather(s,target,dt){
 const k=1-Math.exp(-Math.max(0,dt)/5),kw=1-Math.exp(-Math.max(0,dt)/(target[1]>.1?12:42));
 return {cloud:s.cloud+(target[0]-s.cloud)*k,rain:s.rain+(target[1]-s.rain)*k,fog:s.fog+(target[2]-s.fog)*k,wet:s.wet+(target[1]-s.wet)*kw};
}
export function featureFlags(search){const p=new URLSearchParams(search),all=p.get('p7')!=='off';return Object.fromEntries(['ao','sun','clouds','env','water','wind','bloom','weather','wet','grade'].map(k=>[k,all&&p.get(k)!=='off']));}
