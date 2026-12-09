import * as THREE from 'three';
import {profile} from './mobile-policy.js';
import { WEATHER,weatherTarget,advanceWeather,featureFlags } from './atmosphere-policy.js';
export const atmosphereFlags=featureFlags(location.search);
if(profile.mobile){const p=new URLSearchParams(location.search);for(const k of ['ao','bloom','grade','env','clouds','water'])if(p.get(k)!=='on')atmosphereFlags[k]=false;}
export const atmosphereUniforms={time:{value:0},cloud:{value:.12},rain:{value:0},wet:{value:0},wind:{value:.65},night:{value:0}};
const U=atmosphereUniforms,F=atmosphereFlags;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const noiseGLSL=`float p7hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float p7noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(p7hash(i),p7hash(i+vec2(1,0)),f.x),mix(p7hash(i+vec2(0,1)),p7hash(i+vec2(1,1)),f.x),f.y);} float p7fbm(vec2 p){return .53*p7noise(p)+.27*p7noise(p*2.07+13.2)+.13*p7noise(p*4.13-8.7)+.07*p7noise(p*8.1);}`;
export function enhanceSky(mat){if(!F.clouds)return;Object.assign(mat.uniforms,{p7time:U.time,p7cloud:U.cloud});mat.fragmentShader=mat.fragmentShader.replace('void main(){',`uniform float p7time,p7cloud; ${noiseGLSL} void main(){`).replace('gl_FragColor = vec4(c,1.0);',`if(h>0.015){vec2 q=vD.xz/max(.12,h+.22)*2.8+vec2(p7time*.013,p7time*.006);float n=p7fbm(q);float a=smoothstep(.70-p7cloud*.31,.85-p7cloud*.29,n)*smoothstep(.015,.14,h);float shade=p7fbm(q+sun.xz*.12);vec3 cloudC=mix(vec3(.38,.43,.5),vec3(1.15,1.12,1.06),smoothstep(.32,.72,shade));cloudC*=mix(1.0,.045,night);cloudC=mix(cloudC,hor*.65,p7cloud*.25);c=mix(c,cloudC,a*.93);} gl_FragColor=vec4(c,1.0);`);mat.needsUpdate=true;}
// Analytic HDR sky probe; not a downloaded panorama or a live scene reflection.
export function makeSkyProbe(pmrem,night=false){
 const w=256,h=128,d=new Uint16Array(w*h*4);for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const phi=(i+.5)/w*2*Math.PI,theta=(j+.5)/h*Math.PI,y=-Math.cos(theta),x=Math.sin(theta)*Math.cos(phi),z=Math.sin(theta)*Math.sin(phi),k=(j*w+i)*4;
  const top=Math.max(0,y),sky=night?[.014,.024,.055]:[.34+.25*(1-top),.56+.19*(1-top),.95];const ground=night?[.012,.014,.02]:[.14,.19,.12];const a=clamp((y+.045)/.09,0,1),sun=Math.pow(Math.max(0,x*.38+y*.78-z*.5),180)*(night?0:18);
  for(let c=0;c<3;c++)d[k+c]=THREE.DataUtils.toHalfFloat(ground[c]*(1-a)+sky[c]*a+sun*[1,.88,.68][c]);d[k+3]=THREE.DataUtils.toHalfFloat(1);
 }const t=new THREE.DataTexture(d,w,h,THREE.RGBAFormat,THREE.HalfFloatType);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.LinearSRGBColorSpace;t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;try{return pmrem.fromEquirectangular(t).texture;}finally{t.dispose();}
}
export function patchWind(mat){if(!F.wind)return mat;mat.onBeforeCompile=s=>{s.uniforms.p7time=U.time;s.uniforms.p7wind=U.wind;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float p7time,p7wind;').replace('#include <begin_vertex>',`#include <begin_vertex>
 float p7sway=pow(clamp(uv.y,0.0,1.0),2.0)*p7wind;
 transformed.x+=sin(p7time*2.0+position.x*.29+position.z*.22)*p7sway*.13;
 transformed.z+=cos(p7time*1.4+position.z*.31)*p7sway*.08;`);};mat.customProgramCacheKey=()=> 'p7-grass-wind';return mat;}
export function patchTreeWind(mat){if(!F.wind)return mat;mat.onBeforeCompile=s=>{s.uniforms.p7time=U.time;s.uniforms.p7wind=U.wind;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float p7time,p7wind;').replace('#include <begin_vertex>',`#include <begin_vertex>
 #ifdef USE_COLOR
 float leaf=smoothstep(.01,.065,color.g-max(color.r,color.b));
 float nearFade=1.0-smoothstep(25.0,65.0,length(position-cameraPosition));
 float sway=leaf*nearFade*p7wind;
 transformed.x+=sin(p7time*1.5+position.x*.43+position.z*.17)*sway*.12;
 transformed.z+=cos(p7time*1.1+position.x*.16+position.z*.38)*sway*.09;
 #endif`);};mat.customProgramCacheKey=()=> 'p7-tree-wind';return mat;}
export function patchWet(mat,key,mode){if(!F.wet||!mat.isMeshStandardMaterial||!['asphalt','paving'].includes(key))return mat;
 const prior=mat.onBeforeCompile,cache=mat.customProgramCacheKey.bind(mat),old=cache();mat.onBeforeCompile=function(s,r){prior.call(this,s,r);s.uniforms.p7wet=U.wet;s.uniforms.p7time=U.time;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 p7road;').replace('#include <begin_vertex>','#include <begin_vertex>\np7road=position;');s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 p7road; uniform float p7wet,p7time; ${noiseGLSL}`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 float p7puddle=smoothstep(.59,.76,p7fbm(p7road.xz*.17))*p7wet;
 float p7damp=p7wet*(.65+.35*p7puddle);
 diffuseColor.rgb*=mix(1.0,.59,p7damp);
 roughnessFactor=mix(roughnessFactor,.23,p7damp); roughnessFactor=mix(roughnessFactor,.065,p7puddle);`).replace('#include <lights_physical_fragment>',`if(p7puddle>.1){normal=normalize(normal+vec3(sin(p7road.x*10.0+p7time*3.0),cos(p7road.z*11.0-p7time*2.7),0.0)*p7puddle*.025);}
 #include <lights_physical_fragment>`);};mat.customProgramCacheKey=()=>old+'-p7wet';return mat;}
export function enhanceWater(mat,terrainAt,waterLevel,sea,half=1300){if(!F.water)return;
 // Separate main water material: local ponds continue using original material.
 const m=mat.clone(),n=half>1300?512:256,d=new Uint8Array(n*n*4);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j*n+i)*4;d[k]=Math.round(clamp((waterLevel-terrainAt(-half+i*2*half/(n-1),-half+j*2*half/(n-1)))/9,0,1)*255);d[k+3]=255;}
 const depth=new THREE.DataTexture(d,n,n,THREE.RGBAFormat);depth.minFilter=depth.magFilter=THREE.LinearFilter;depth.needsUpdate=true;
 m.color.set(0x4c9bb0);m.roughness=.16;m.metalness=.12;m.opacity=.94;m.normalScale.set(.55,.55);m.envMapIntensity=.75;
 m.onBeforeCompile=s=>{s.uniforms.p7time=U.time;s.uniforms.p7rain=U.rain;s.uniforms.p7depth={value:depth};s.uniforms.p7half={value:half};s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 p7water;').replace('#include <begin_vertex>','#include <begin_vertex>\np7water=(modelMatrix*vec4(position,1.0)).xyz;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 p7water; uniform float p7time,p7rain; uniform sampler2D p7depth; uniform float p7half;').replace('#include <map_fragment>',`#include <map_fragment>
 vec2 p7uv=clamp((p7water.xz+p7half)/(2.0*p7half),0.0,1.0);float p7deep=texture2D(p7depth,p7uv).r;diffuseColor.rgb=mix(vec3(.16,.36,.32),vec3(.025,.16,.26),smoothstep(.015,.48,p7deep));float p7foam=(1.0-smoothstep(.012,.07,p7deep))*smoothstep(.001,.012,p7deep)*(.5+.5*sin(p7water.x*.32+p7water.z*.24+p7time*.9));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.68,.65),p7foam*.20);`).replace('#include <normal_fragment_maps>',`vec2 p7wuv=p7water.xz*.045;vec3 p7n1=texture2D(normalMap,p7wuv+vec2(p7time*.012,p7time*.008)).xyz*2.0-1.0;vec3 p7n2=texture2D(normalMap,p7wuv*2.31+vec2(-p7time*.019,p7time*.011)).xyz*2.0-1.0;vec3 p7n=normalize(vec3((p7n1.xy+p7n2.xy*.45)*(.55+p7rain*.5),1.0));normal=normalize(getTangentFrame(-vViewPosition,normal,p7wuv)*p7n);`);};m.customProgramCacheKey=()=> 'p7-water';sea.material=m;return m;
}
export class Atmosphere{
 constructor(scene){const p=new URLSearchParams(location.search);this.mode=WEATHER.includes(p.get('weather'))?p.get('weather'):'auto';this.state={cloud:.12,rain:0,fog:0,wet:0};this.time=0;this.enabled=F.weather;this.rng=123456;this.n=1200;this.pos=new Float32Array(this.n*6);this.drops=new Float32Array(this.n*3);for(let i=0;i<this.n;i++)this.reset(i,true);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(this.pos,3).setUsage(THREE.DynamicDrawUsage));g.setDrawRange(0,0);this.rainMesh=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xb5d1e6,transparent:true,opacity:.22,depthWrite:false}));this.rainMesh.frustumCulled=false;this.rainMesh.visible=false;scene.add(this.rainMesh);}
 rand(){this.rng=(Math.imul(1664525,this.rng)+1013904223)>>>0;return this.rng/4294967296;}
 reset(i,initial=false){const k=i*3;this.drops[k]=(this.rand()-.5)*54;this.drops[k+1]=initial?this.rand()*24:24;this.drops[k+2]=(this.rand()-.5)*54;}
 cycle(){if(!this.enabled)return 'Aus';this.mode=WEATHER[(WEATHER.indexOf(this.mode)+1)%WEATHER.length];return {auto:'Automatik',clear:'Sonnig',cloudy:'Bewölkt',rain:'Regen',fog:'Nebel'}[this.mode];}
 update(dt,cam,quality,night){this.time+=dt;const target=this.enabled?weatherTarget(this.mode,this.time):weatherTarget('clear',0);this.state=advanceWeather(this.state,target,dt);const s=this.state;U.time.value=this.time;U.cloud.value=s.cloud;U.rain.value=s.rain;U.wet.value=F.wet?s.wet:0;U.wind.value=.6+s.cloud*.65+s.rain*.45;U.night.value=night;
 const count=Math.floor((quality==='hoch'?this.n:quality==='mittel'?650:300)*s.rain);this.rainMesh.visible=count>0;if(!count)return;const dx=cam.position.x,dz=cam.position.z,dy=cam.position.y-4;
 for(let i=0;i<count;i++){const k=i*3,j=i*6;this.drops[k+1]-=dt*19;this.drops[k]+=.9*dt;if(this.drops[k+1]<0)this.reset(i);if(this.drops[k]>27)this.drops[k]-=54;const x=dx+this.drops[k],y=dy+this.drops[k+1],z=dz+this.drops[k+2];this.pos.set([x,y,z,x+.035,y+.62,z-.08],j);}this.rainMesh.geometry.setDrawRange(0,count*2);this.rainMesh.geometry.attributes.position.needsUpdate=true;this.rainMesh.material.opacity=.24+s.rain*.16;
 }
}
