import * as THREE from 'three';
import { TERRAIN_KEYS, TERRAIN_REPEAT } from './terrain-policy.js';
import {profile,photoURL,useNormals} from './mobile-policy.js';
export const terrainMode = new URLSearchParams(location.search).get('terrain')==='classic'?'classic':'photo';
export const terrainNormals = useNormals(location.search,'terrainNormals');
const names = ['Grass','Forest','Dirt','Sand','Rock'];
export const terrainInfo = {mode:terrainMode,normalMaps:false,ready:false,files:0};
function meanColor(image){
  const c=document.createElement('canvas');c.width=c.height=16;
  const ctx=c.getContext('2d');ctx.drawImage(image,0,0,16,16);
  const p=ctx.getImageData(0,0,16,16).data, avg=new THREE.Color(0,0,0), col=new THREE.Color();
  for(let i=0;i<p.length;i+=4){col.setRGB(p[i]/255,p[i+1]/255,p[i+2]/255,THREE.SRGBColorSpace);avg.add(col);}
  return avg.multiplyScalar(4/p.length);
}
export function patchTerrainShader(shader, colors, normals, means, useNormals){
  const replace=(src,needle,value)=>{if(!src.includes(needle))throw new Error('P4c shader chunk missing: '+needle);return src.replace(needle,value);};
  names.forEach((n,i)=>{shader.uniforms['twC'+n]={value:colors[i]};shader.uniforms['twM'+n]={value:means[i]};if(useNormals)shader.uniforms['twN'+n]={value:normals[i]};});
  const common='varying vec3 vTwWorld; varying vec4 vTwWeights; varying float vTwSnow;\n';
  shader.vertexShader=replace(shader.vertexShader,'#include <common>','#include <common>\n'+common+'attribute vec4 twWeights; attribute float twSnow;');
  shader.vertexShader=replace(shader.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\nvTwWorld=position; vTwWeights=twWeights; vTwSnow=twSnow;');
  let defs=common+names.map(n=>`uniform sampler2D twC${n}; uniform vec3 twM${n}; ${useNormals?`uniform sampler2D twN${n};`:''}`).join('\n');
  defs+=`\nfloat twWeightGrass(){return max(0.0,1.0-dot(vTwWeights,vec4(1.0)));}\n`;
  shader.fragmentShader=replace(shader.fragmentShader,'#include <common>','#include <common>\n'+defs);
  const weight=['twWeightGrass()','vTwWeights.x','vTwWeights.y','vTwWeights.z','vTwWeights.w'];
  // Explicit gradients computed before divergent branches: valid mip selection in WebGL2.
  const setup=`vec2 twUV=vec2(vTwWorld.x,-vTwWorld.z); vec2 twDx=dFdx(twUV),twDy=dFdy(twUV); float twDist=length(vTwWorld-cameraPosition);\n`;
  let color=setup+`float twFade=1.0-smoothstep(${profile.mobile?'45.0,105.0':'85.0,190.0'},twDist); vec3 twAlbedo=vec3(0.0);\n`;
  names.forEach((n,i)=>{const s=TERRAIN_REPEAT[i].toFixed(1);color+=`{float w=${weight[i]}; vec3 c=twM${n}; if(twFade>0.001 && w>0.008){c=mix(c,textureGrad(twC${n},twUV/${s},twDx/${s},twDy/${s}).rgb,twFade);} twAlbedo+=c*w;}\n`;});
  color+=`float twMacro=0.93+0.07*sin(vTwWorld.x*0.049+sin(vTwWorld.z*0.027)*2.0)+0.045*sin(vTwWorld.z*0.093+vTwWorld.x*0.031); diffuseColor.rgb*=mix(twAlbedo*twMacro,vec3(0.89,0.93,0.98),vTwSnow);`;
  shader.fragmentShader=replace(shader.fragmentShader,'#include <map_fragment>',color);
  if(useNormals){
    let norm='vec3 twN=vec3(0.0,0.0,1.0); float twNF=(1.0-smoothstep(22.0,65.0,twDist))*(1.0-vTwSnow);\nif(twNF>0.001){vec3 n=vec3(0.0);\n';
    names.forEach((name,i)=>{const s=TERRAIN_REPEAT[i].toFixed(1);norm+=`{float w=${weight[i]}; vec3 q=vec3(0.0,0.0,1.0); if(w>0.008)q=textureGrad(twN${name},twUV/${s},twDx/${s},twDy/${s}).xyz*2.0-1.0; n+=q*w;}\n`;});
    norm+='twN=normalize(mix(twN,normalize(n),twNF));}\n twN.xy*=normalScale; normal=normalize(tbn*twN);';
    shader.fragmentShader=replace(shader.fragmentShader,'#include <normal_fragment_maps>',norm);
  }
}
export async function makeTerrainMaterial(renderer){
  if(!renderer.capabilities.isWebGL2)throw Error('P4c benötigt WebGL2. Alternativ ?terrain=classic verwenden.');
  const loader=new THREE.TextureLoader(); const allocated=[];
  async function load(key,kind){const t=await loader.loadAsync(photoURL('terrain',key,kind)); allocated.push(t);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=kind==='color'?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=Math.min(profile.aniso,renderer.capabilities.getMaxAnisotropy());return t;}
  let colors,normals;
  try{ // allSettled ensures no late texture leaks on a partial failure
    const tasks=[...TERRAIN_KEYS.map(k=>load(k,'color')),...(terrainNormals?TERRAIN_KEYS.map(k=>load(k,'normal')):[])];
    const results=await Promise.allSettled(tasks);if(results.some(r=>r.status==='rejected'))throw Error('Assets fehlen oder sind nicht lesbar.');
    colors=results.slice(0,5).map(r=>r.value);normals=results.slice(5).map(r=>r.value);
    const means=colors.map(t=>meanColor(t.image));
    const mat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.93,metalness:0,envMapIntensity:.35,normalMap:normals[0]??null,normalScale:new THREE.Vector2(profile.mobile?.42:.8,profile.mobile?.42:.8)});
    mat.onBeforeCompile=shader=>patchTerrainShader(shader,colors,normals,means,terrainNormals);
    mat.customProgramCacheKey=()=>`tw-p4c-terrain-${terrainNormals?'normal':'color'}`;
    Object.assign(terrainInfo,{ready:true,normalMaps:terrainNormals,files:allocated.length,resolutions:colors.map(t=>[t.image.width,t.image.height])});
    return mat;
  }catch(e){allocated.forEach(t=>t.dispose());throw Error('P4c: python3 tools/fetch-terrain.py ausführen oder ?terrain=classic verwenden. '+e.message);}
}
