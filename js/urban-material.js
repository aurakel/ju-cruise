// P5: shared photo surfaces, world-space repetition, existing markings/windows retained.
import * as THREE from 'three';
import {profile,photoURL,useNormals} from './mobile-policy.js';
const params=new URLSearchParams(location.search);
export const urbanEnabled=params.get('urban')!=='classic';
const normalsEnabled=useNormals(location.search,'urbanNormals');
export const urbanInfo={enabled:urbanEnabled,ready:false,loaded:[],missing:[],normals:normalsEnabled};
const repeat={plaster:2,brick:2,concrete:3,roof:2,asphalt:2,paving:3.5};
const photos=new Map();
function mean(image){const c=document.createElement('canvas');c.width=c.height=16;const x=c.getContext('2d');x.drawImage(image,0,0,16,16);const d=x.getImageData(0,0,16,16).data;const sum=new THREE.Color(0,0,0),p=new THREE.Color();for(let i=0;i<d.length;i+=4){p.setRGB(d[i]/255,d[i+1]/255,d[i+2]/255,THREE.SRGBColorSpace);sum.add(p);}return sum.multiplyScalar(4/d.length);}
export async function loadUrban(renderer){
 if(!urbanEnabled||!renderer.capabilities.isWebGL2)return;
 const loader=new THREE.TextureLoader();
 const load=async(key,kind)=>{const t=await loader.loadAsync(photoURL('urban',key,kind));t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=kind==='color'?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=Math.min(profile.aniso,renderer.capabilities.getMaxAnisotropy());return t;};
 await Promise.all(Object.keys(repeat).map(async key=>{const results=await Promise.allSettled([load(key,'color'),...(normalsEnabled?[load(key,'normal')]:[])]);if(results[0].status!=='fulfilled'){results.forEach(r=>{if(r.status==='fulfilled')r.value.dispose();});urbanInfo.missing.push(key+'-color');return;}const color=results[0].value,normal=results[1]?.status==='fulfilled'?results[1].value:null;if(normalsEnabled&&!normal)urbanInfo.missing.push(key+'-normal');photos.set(key,{color,normal,mean:mean(color.image)});urbanInfo.loaded.push(key); }));
 urbanInfo.ready=true;if(urbanInfo.missing.length)console.warn('P5: fehlende Stadtmaterialien – Ersatz durch bisherige Materialien:',urbanInfo.missing,'python3 tools/fetch-urban.py');
}
export function patchUrbanShader(shader,photo,meters,mode){
 const replace=(s,k,v)=>{if(!s.includes(k))throw Error('P5 shader chunk missing: '+k);return s.replace(k,v);};
 const common='varying vec3 vUrbanP; varying vec3 vUrbanN;\n';
 shader.uniforms.uUrbanPhoto={value:photo.color};shader.uniforms.uUrbanMean={value:photo.mean};
 shader.vertexShader=replace(shader.vertexShader,'#include <common>','#include <common>\n'+common);
 shader.vertexShader=replace(shader.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\nvUrbanP=position; vUrbanN=normal;');
 shader.fragmentShader=replace(shader.fragmentShader,'#include <common>','#include <common>\n'+common+'uniform sampler2D uUrbanPhoto; uniform vec3 uUrbanMean;\n');
 // Dominant-axis projection. Inputs are baked world coordinates, not model-local UVs.
 // Derivatives evaluated before any branch for correct mip selection.
 const mask=mode==='facade'?'smoothstep(0.58,0.88,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))':mode==='road'?'1.0-smoothstep(0.42,0.78,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))':'1.0';
 const blend=mode==='direct'?'diffuseColor.rgb=mix(uUrbanMean, uSample, uFade);':'diffuseColor.rgb*=mix(vec3(1.0),uRatio,uFade*'+(mode==='facade'?'0.86':'0.96')+');';
 const setup=`#include <map_fragment>
 vec3 un=abs(normalize(vUrbanN)); vec2 uvU=un.y>=max(un.x,un.z)?vec2(vUrbanP.x,-vUrbanP.z):(un.x>un.z?vec2(vUrbanP.z,vUrbanP.y):vec2(vUrbanP.x,vUrbanP.y));
 uvU/=${meters.toFixed(2)}; vec2 udx=dFdx(uvU),udy=dFdy(uvU); float uDist=length(vUrbanP-cameraPosition); float uMask=${mask};
 float uFade=(1.0-smoothstep(${profile.mobile?'65.0,135.0':'100.0,230.0'},uDist))*uMask;
 ${mode==='direct'?'diffuseColor.rgb=uUrbanMean;':''}
 if(uFade>0.001){vec3 uSample=textureGrad(uUrbanPhoto,uvU,udx,udy).rgb; vec3 uRatio=clamp(uSample/max(uUrbanMean,vec3(0.025)),vec3(0.25),vec3(2.0)); ${blend}}
 `;
 shader.fragmentShader=replace(shader.fragmentShader,'#include <map_fragment>',setup);
 if(photo.normal){
  // normalMap on the material enables Three's normal-map shader helpers.
  shader.fragmentShader=replace(shader.fragmentShader,'#include <normal_fragment_maps>',`mat3 uTBN=getTangentFrame(-vViewPosition,normal,uvU); float uNF=(1.0-smoothstep(22.0,75.0,uDist))*uMask;
  if(uNF>0.001){vec3 uN=textureGrad(normalMap,uvU,udx,udy).xyz*2.0-1.0;uN.xy*=normalScale*uNF;uN.z=mix(1.0,uN.z,uNF);normal=normalize(uTBN*normalize(uN));}`);
 }
}
export function urbanSurface(base,key,mode='solid'){
 const photo=photos.get(key);if(!photo)return base;
 const mat=new THREE.MeshStandardMaterial({color:base.color,vertexColors:base.vertexColors,map:base.map,emissive:base.emissive,emissiveMap:base.emissiveMap,emissiveIntensity:base.emissiveIntensity,side:base.side,polygonOffset:base.polygonOffset,polygonOffsetFactor:base.polygonOffsetFactor,polygonOffsetUnits:base.polygonOffsetUnits,roughness:.9,metalness:0,envMapIntensity:.18,normalMap:photo.normal,normalScale:new THREE.Vector2(profile.mobile?.4:.75,profile.mobile?.4:.75)});
 mat.onBeforeCompile=s=>patchUrbanShader(s,photo,repeat[key],mode);mat.customProgramCacheKey=()=>`tw-p5-${key}-${mode}-${!!photo.normal}`;base.dispose();return mat;
}
