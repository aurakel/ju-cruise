// P14a: explicit overrides, no UA-only assumptions. Quality profile is fixed per page load.
export function deviceProfile(search='',device={}){
 const p=new URLSearchParams(search), disabled=p.get('p14a')==='off';
 const mobile=!disabled&&(p.get('device')==='tablet'||(p.get('device')!=='desktop'&&(device.coarse||device.touch>1&&/Mobile|Android|iPad/i.test(device.ua||''))));
 const asked=p.get('textures'),size=['512','1024','2048'].includes(asked)?Number(asked):mobile?512:2048;
 return {mobile,disabled,size,aniso:mobile?4:8,normals:!mobile,models:!mobile||p.get('models')==='on',aa:mobile&&p.get('aa')!=='off'};
}
export const profile=deviceProfile(typeof location==='undefined'?'':location.search,typeof navigator==='undefined'?{}:{coarse:typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches,touch:navigator.maxTouchPoints,ua:navigator.userAgent});
export function photoURL(group,key,kind,p=profile){return `assets/${group}/${p.size===2048?'':`p14a/${p.size}/`}${key}-${kind}.jpg`;}
export function useNormals(search,key,p=profile){const v=new URLSearchParams(search).get(key);return v==='on'||(v!=='off'&&p.normals);}
export function pixelRatio(w,h,dpr,cap,scale,mobile){return Math.min(dpr||1,cap,mobile?Math.sqrt(1250000/Math.max(1,w*h)):Infinity)*scale;}
