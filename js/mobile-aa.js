import * as THREE from 'three';
// Single full-screen FXAA pass; no AO, bloom or depth texture on tablets.
const fragment=`varying vec2 vUv; uniform sampler2D tex; uniform vec2 pixel;
float luma(vec3 c){return dot(sqrt(max(c,vec3(0.))),vec3(.299,.587,.114));}
vec3 at(vec2 p){return texture2D(tex,clamp(p,vec2(0.),vec2(1.))).rgb;}
void main(){vec3 m=at(vUv),nw=at(vUv+vec2(-1.,1.)*pixel),ne=at(vUv+pixel),sw=at(vUv-pixel),se=at(vUv+vec2(1.,-1.)*pixel);
float lm=luma(m),a=luma(nw),b=luma(ne),c=luma(sw),d=luma(se);float lo=min(lm,min(min(a,b),min(c,d))),hi=max(lm,max(max(a,b),max(c,d)));
vec3 color=m; if(hi-lo>max(.035,hi*.10)){
vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float reduce=max((a+b+c+d)*(.25*.125),.0078125);dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),vec2(-8.),vec2(8.))*pixel;
vec3 ra=.5*(at(vUv+dir*(-1./6.))+at(vUv+dir*(1./6.)));vec3 rb=ra*.5+.25*(at(vUv-dir*.5)+at(vUv+dir*.5));float lb=luma(rb);color=(lb<lo||lb>hi)?ra:rb;
}gl_FragColor=vec4(color,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export class MobileAA{
 constructor(r,enabled){this.r=r;this.enabled=enabled&&r.capabilities.isWebGL2&&!!r.getContext().getExtension('EXT_color_buffer_float');this.size=new THREE.Vector2();if(!this.enabled)return;
 this.target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true,stencilBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
 this.scene=new THREE.Scene();this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);this.mat=new THREE.ShaderMaterial({uniforms:{tex:{value:this.target.texture},pixel:{value:new THREE.Vector2(1,1)}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:fragment,depthTest:false,depthWrite:false,toneMapped:true});const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.mat);mesh.frustumCulled=false;this.scene.add(mesh);
 }
 render(scene,cam){const r=this.r;if(!this.enabled){r.render(scene,cam);return;}const prev=r.getRenderTarget(),auto=r.info.autoReset;try{r.getDrawingBufferSize(this.size);const w=this.size.x,h=this.size.y;if(this.target.width!==w||this.target.height!==h){this.target.setSize(w,h);}this.mat.uniforms.pixel.value.set(1/w,1/h);r.info.reset();r.info.autoReset=false;r.setRenderTarget(this.target);r.render(scene,cam);r.setRenderTarget(prev);r.render(this.scene,this.cam);}catch(e){this.enabled=false;console.warn('FXAA fallback',e);r.setRenderTarget(prev);r.render(scene,cam);}finally{r.info.autoReset=auto;r.setRenderTarget(prev);}}
}
