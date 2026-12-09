import * as THREE from 'three';
import { atmosphereFlags as F } from './atmosphere.js';
const vert=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const filter=`varying vec2 vUv;uniform sampler2D tScene,tDepth;uniform vec2 pixel;uniform mat4 invProjection;uniform float ao,bloom;
vec3 pos(vec2 uv,float d){vec4 p=invProjection*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
vec3 high(vec2 uv){vec3 c=texture2D(tScene,uv).rgb;float l=max(c.r,max(c.g,c.b));return c*max(0.,l-1.25)/max(l,.001);}
void main(){float depth=texture2D(tDepth,vUv).r;vec3 p=pos(vUv,depth);float occ=0.;vec3 dx=dFdx(p),dy=dFdy(p);
 if(ao>0.&&depth<.99999&&-p.z<65.){vec3 n=normalize(cross(dx,dy)+vec3(0.,0.,1e-9));if(n.z<0.)n=-n;float radius=clamp(36./max(-p.z,2.),2.,18.);for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 uv=clamp(vUv+vec2(cos(a),sin(a))*pixel*radius,vec2(.001),vec2(.999));float d=texture2D(tDepth,uv).r;vec3 q=pos(uv,d),v=q-p;float len=length(v);if(d<.99999&&len>.025&&len<1.8){occ+=max(0.,dot(n,v)/len-.12)*(1.-smoothstep(.2,1.8,len));}}occ=clamp(occ*.24,0.,.32)*ao*(1.-smoothstep(30.,65.,-p.z));}
 vec3 b=vec3(0.);if(bloom>0.){b=high(vUv)*.2;for(int i=0;i<8;i++){float a=float(i)*.785398;b+=high(vUv+vec2(cos(a),sin(a))*pixel*7.)*.10;}b=min(b,vec3(3.))*bloom;}gl_FragColor=vec4(b,occ);}`;
const finalShader=`varying vec2 vUv;uniform sampler2D tScene,tFx,tDepth;uniform vec2 pixel;uniform float grade,night;float lum(vec3 v){return dot(v,vec3(.2126,.7152,.0722));}void main(){vec3 c=texture2D(tScene,vUv).rgb;vec3 a=texture2D(tScene,vUv+vec2(pixel.x,0.)).rgb,b=texture2D(tScene,vUv-vec2(pixel.x,0.)).rgb,e=texture2D(tScene,vUv+vec2(0.,pixel.y)).rgb,g=texture2D(tScene,vUv-vec2(0.,pixel.y)).rgb;float gx=abs(lum(a)-lum(b)),gy=abs(lum(e)-lum(g));float edgeAA=smoothstep(.06,.25,max(gx,gy)/max(.15,lum(c)));c=mix(c,(gx>gy?a+b:e+g)*.5,edgeAA*.26);vec4 f=texture2D(tFx,vUv);float d=texture2D(tDepth,vUv).r;float edge=abs(d-texture2D(tDepth,vUv+vec2(pixel.x*2.,0.)).r)+abs(d-texture2D(tDepth,vUv+vec2(0.,pixel.y*2.)).r);c=c*(1.-f.a*(1.-smoothstep(.001,.008,edge)))+f.rgb*.10;float l=dot(c,vec3(.2126,.7152,.0722));c=mix(c,mix(vec3(l),c,1.035)*vec3(1.02,1.005,.98),grade*(1.-night*.8));gl_FragColor=vec4(max(c,vec3(0.)),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export class AtmospherePost{
 constructor(renderer){this.r=renderer;this.enabled=(F.ao||F.bloom||F.grade)&&renderer.capabilities.isWebGL2&&!!renderer.getContext().getExtension('EXT_color_buffer_float');this.failed=false;this.size=new THREE.Vector2();if(!this.enabled)return;
 this.main=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true,stencilBuffer:false});this.main.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);this.fx=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
 this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);this.scene=new THREE.Scene();this.mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2));this.mesh.frustumCulled=false;this.scene.add(this.mesh);
 const pixel={value:new THREE.Vector2(1,1)},depth={value:this.main.depthTexture},color={value:this.main.texture};
 this.filter=new THREE.ShaderMaterial({uniforms:{tScene:color,tDepth:depth,pixel,invProjection:{value:new THREE.Matrix4()},ao:{value:0},bloom:{value:0}},vertexShader:vert,fragmentShader:filter,depthTest:false,depthWrite:false,toneMapped:false});
 this.out=new THREE.ShaderMaterial({uniforms:{tScene:color,tDepth:depth,tFx:{value:this.fx.texture},pixel,grade:{value:0},night:{value:0}},vertexShader:vert,fragmentShader:finalShader,depthTest:false,depthWrite:false,toneMapped:true});
 }
 render(scene,camera,quality,night){const r=this.r;if(!this.enabled||this.failed||quality==='niedrig'){r.render(scene,camera);return;}
 const previous=r.getRenderTarget(),auto=r.info.autoReset;try{r.getDrawingBufferSize(this.size);const w=this.size.x,h=this.size.y;if(this.main.width!==w||this.main.height!==h){this.main.setSize(w,h);this.fx.setSize(Math.max(1,Math.floor(w/2)),Math.max(1,Math.floor(h/2)));}this.filter.uniforms.pixel.value.set(1/w,1/h);this.filter.uniforms.invProjection.value.copy(camera.projectionMatrixInverse);this.filter.uniforms.ao.value=F.ao?(quality==='hoch'?1:.65):0;this.filter.uniforms.bloom.value=F.bloom?(.4+night*.55):0;this.out.uniforms.grade.value=F.grade?1:0;this.out.uniforms.night.value=night;
 r.info.reset();r.info.autoReset=false;r.setRenderTarget(this.main);r.render(scene,camera);this.mesh.material=this.filter;r.setRenderTarget(this.fx);r.render(this.scene,this.cam);this.mesh.material=this.out;r.setRenderTarget(previous);r.render(this.scene,this.cam);
 }catch(e){this.failed=true;console.warn('P7 postprocessing fallback:',e);r.setRenderTarget(previous);r.render(scene,camera);}finally{r.info.autoReset=auto;r.setRenderTarget(previous);}}
}
