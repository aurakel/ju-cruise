// P10 shared dynamic instance pools. No per-actor materials or meshes.
import * as THREE from 'three';
import {ROADS, posAt, groundAt, roadNear, onOtherRoad, blocked, shoreDist, WATER} from './world.js';
import {canvasTex} from './util.js';
import {livingEnabled,planLiving,selectLiving,bikePose,orbit,LIMITS} from './living-plan.js';
const CAP=2048, PI=Math.PI, TAU=PI*2;
const WHITE=0xf2eee3, DARK=0x282c30, METAL=0xa9b4b9;
export class LivingWorld{
 constructor(scene,anchors={}){this.enabled=livingEnabled(location.search);this.actors=[];this.visible=0;this.parts=0;this.counts={};if(!this.enabled)return;
  this.actors=planLiving(ROADS,{posAt,groundAt,roadNear,onOtherRoad,blocked,shoreDist,WATER});this.actors.push(...(anchors.conveyors||[]));
  this.actors.forEach(a=>this.counts[a.kind]=(this.counts[a.kind]||0)+1);
  this.mat=new THREE.MeshLambertMaterial({color:0xffffff});
  const geos={box:new THREE.BoxGeometry(1,1,1),ball:new THREE.SphereGeometry(.5,8,6),tube:new THREE.CylinderGeometry(.5,.5,1,8),ring:new THREE.TorusGeometry(.39,.055,6,18),wing:new THREE.BufferGeometry(),wingL:new THREE.BufferGeometry()};
  geos.wing.setAttribute('position',new THREE.Float32BufferAttribute([0,0,.24,1,0,-.16,.28,0,-.38,0,0,.24,.28,0,-.38,1,0,-.16],3));geos.wing.computeVertexNormals();
  const left=Array.from(geos.wing.attributes.position.array,(v,i)=>i%3===0?-v:v);geos.wingL.setAttribute('position',new THREE.Float32BufferAttribute(left,3));geos.wingL.computeVertexNormals();
  this.meshes={};for(const [k,g] of Object.entries(geos)){const m=new THREE.InstancedMesh(g,this.mat,CAP);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.count=0;m.frustumCulled=false;m.receiveShadow=true;m.castShadow=false;m.name='P10 '+k;scene.add(m);this.meshes[k]=m;}
  this.root=new THREE.Object3D();this.part=new THREE.Object3D();this.matrix=new THREE.Matrix4();this.v1=new THREE.Vector3();this.v2=new THREE.Vector3();this.axis=new THREE.Vector3(0,1,0);this.colors=new Map();this.lastX=Infinity;this.lastZ=Infinity;this.selected=[];this.flagCount=anchors.flags?.length||0;
  if(this.flagCount)this.buildFlags(scene,anchors.flags);
 }
 buildFlags(scene,flags){
  const g=new THREE.PlaneGeometry(1.6,1.6,12,8).translate(.9,0,0),tex=canvasTex(128,128,(c)=>{c.fillStyle='#d52b1e';c.fillRect(0,0,128,128);c.fillStyle='#ffffff';c.fillRect(24,52,80,24);c.fillRect(52,24,24,80);});
  const m=new THREE.InstancedMesh(g,new THREE.MeshLambertMaterial({map:tex,side:THREE.DoubleSide}),flags.length);for(let i=0;i<flags.length;i++){const a=flags[i];this.root.position.set(a.x,a.y,a.z);this.root.rotation.set(0,a.ry,0);this.root.scale.setScalar(a.s);this.root.updateMatrix();m.setMatrixAt(i,this.root.matrix);}m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.boundingSphere.radius+=1;scene.add(m);this.flags=m;this.flagSites=flags;this.flagTick=-1;
 }
 updateFlags(t,x,z,rain){if(!this.flags)return;const tick=Math.floor(t*20);if(tick===this.flagTick||!this.flagSites.some(a=>Math.hypot(x-a.x,z-a.z)<250))return;this.flagTick=tick;const g=this.flags.geometry,p=g.attributes.position;for(let i=0;i<p.count;i++){const u=(p.getX(i)-.1)/1.6,v=p.getY(i);p.setZ(i,u*(.12+rain*.08)*Math.sin(u*8-t*5+v*1.4));}p.needsUpdate=true;g.computeVertexNormals();}
 color(c){if(!this.colors.has(c))this.colors.set(c,new THREE.Color(c));return this.colors.get(c);}
 put(k,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){const m=this.meshes[k];if(m.count>=CAP)return;const p=this.part;p.position.set(x,y,z);p.scale.set(w,h,d);p.rotation.set(rx,ry,rz);p.updateMatrix();this.emit(m,c);}
 emit(m,c){this.matrix.multiplyMatrices(this.root.matrix,this.part.matrix);const i=m.count++;m.setMatrixAt(i,this.matrix);m.setColorAt(i,this.color(c));}
 rod(c,x,y,z,X,Y,Z,w){const m=this.meshes.tube;if(m.count>=CAP)return;const p=this.part,v=this.v1.set(X-x,Y-y,Z-z),len=v.length();if(len<.0001)return;p.position.set((x+X)*.5,(y+Y)*.5,(z+Z)*.5);p.scale.set(w,len,w);p.quaternion.setFromUnitVectors(this.axis,v.multiplyScalar(1/len));p.updateMatrix();this.emit(m,c);}
 pose(x,y,z,h){this.root.position.set(x,y,z);this.root.rotation.set(0,h,0);this.root.scale.set(1,1,1);this.root.updateMatrix();}
 cow(a,t){const g=.5+.5*Math.sin(t*.67+a.phase),head=.95-g*.65;
  this.pose(a.x,groundAt(a.x,a.z),a.z,a.h);const b=(...args)=>this.put('ball',...args);
  b(WHITE,0,1.02,0,1.02,1.05,2.1);b(0x252528,-.46,1.14,-.22,.2,.7,.82);b(0x252528,.46,.96,.38,.19,.72,.72);b(0x252528,.03,1.51,-.25,.66,.08,.67);
  for(const x of [-.34,.34])for(const z of [-.73,.72]){this.rod(WHITE,x,.8,z,x,.2,z,.22);this.put('box',DARK,x,.11,z,.24,.22,.26);}
  this.rod(WHITE,0,1.1,.72,0,head,1.08,.60);b(WHITE,0,head,1.16,.67,.54,.7);b(0xd8aaa0,0,head-.12,1.45,.58,.33,.30);
  for(const side of [-1,1]){b(DARK,side*.32,head+.06,1.28,.06,.09,.1);b(0x383333,side*.42,head+.14,1.03,.33,.15,.19,0,0,side*.35);this.rod(0xd8c69d,side*.21,head+.19,1.05,side*.31,head+.43,1.02,.085);}
  const tx=Math.sin(t*1.7+a.phase)*.28;this.rod(DARK,0,1.25,-.98,tx,.55,-1.14,.08);b(DARK,tx,.5,-1.15,.15,.22,.13);
 }
 sheep(a,t){const p=orbit(a,t),g=Math.sin(t*3.5+a.phase);this.pose(p.x,groundAt(p.x,p.z)+Math.abs(g)*.025,p.z,p.h);
  for(const [x,y,z,w,h,d] of [[0,.69,0,.88,.78,1.3],[-.29,.74,-.13,.45,.56,.76],[.29,.75,.15,.45,.58,.73],[0,.86,-.45,.6,.58,.65]])this.put('ball',WHITE,x,y,z,w,h,d);
  for(const x of [-.26,.26])for(const z of [-.37,.37]){const off=g*Math.sign(x*z)*.12;this.rod(DARK,x,.48,z,x,.12,z+off,.13);}
  this.put('ball',0x48423a,0,.72,.65,.39,.52,.43);this.put('ball',WHITE,0,.93,.59,.42,.23,.43);for(const s of [-1,1]){this.put('ball',DARK,s*.24,.83,.61,.23,.11,.15);this.put('ball',0xe6ddd0,s*.17,.77,.79,.06,.07,.05);}
 }
 bird(a,t){const p=orbit(a,t),y=Math.max(groundAt(p.x,p.z),WATER)+a.alt+a.dy+Math.sin(p.w*2)*2,flap=Math.sin(t*7+a.phase)*.65;this.pose(p.x,y,p.z,p.h);this.put('ball',0xd5d9dc,0,0,0,.26,.25,.73);this.put('ball',WHITE,0,.09,.34,.19,.20,.23);this.put('ball',0xd4a04b,0,.05,.48,.09,.06,.19);this.put('wing',0xd9dce0,.09,.03,.05,.67,1,.8,0,0,flap);this.put('wingL',0xd9dce0,-.09,.03,.05,.67,1,.8,0,0,-flap);this.put('ball',0x555c63,0,0,-.39,.28,.07,.28);}
 duck(a,t){const p=orbit(a,t);this.pose(p.x,WATER+.08+Math.sin(t*2+a.phase)*.025,p.z,p.h);const male=Math.floor(a.phase*10)%2===0;this.put('ball',male?0x786f62:0x9b754a,0,.14,0,.40,.35,.66);this.put('ball',0x554c40,0,.22,-.10,.37,.20,.44);this.put('ball',male?0x1e7055:0xa38c6b,0,.36,.22,.24,.26,.27);this.put('ball',0xe7b64b,0,.32,.39,.19,.09,.20);this.put('ball',DARK,.105,.40,.27,.035,.035,.035);this.put('ball',DARK,-.105,.40,.27,.035,.035,.035);}
 butterfly(a,t){const p=orbit(a,t),f=Math.sin(t*19+a.phase)*.95;this.pose(p.x,groundAt(p.x,p.z)+.65+Math.sin(t*2+a.phase)*.22,p.z,p.h);this.put('ball',DARK,0,0,0,.025,.025,.14);this.put('wing',a.color,.012,0,0,.14,1,.30,0,0,f);this.put('wingL',a.color,-.012,0,0,.14,1,.30,0,0,-f);}
 bike(a,t){const p=bikePose(a,t),ped=p.pedal;this.pose(p.x,p.y,p.z,p.h);const r=.43,wheelY=.43,front=.63,back=-.63;
  for(const z of [front,back]){this.put('ring',DARK,0,wheelY,z,1,1,1,0,PI/2);this.put('ring',METAL,0,wheelY,z,.85,.85,.35,0,PI/2);for(let i=0;i<3;i++){const w=ped+i*PI/3,dy=Math.cos(w)*.36,dz=Math.sin(w)*.36;this.rod(METAL,0,wheelY-dy,z-dz,0,wheelY+dy,z+dz,.012);}}
  const col=a.color;for(const p of [[0,.43,back,0,.62,0],[0,.43,back,0,1,-.2],[0,.62,0,0,1,-.2],[0,.62,0,0,1,.43],[0,1,-.2,0,1,.43],[0,1,.43,0,.43,front]])this.rod(col,...p,.065);
  this.rod(METAL,0,1,.43,0,1.26,.55,.045);this.rod(METAL,-.28,1.26,.55,.28,1.26,.55,.042);this.put('box',DARK,0,1.06,-.22,.20,.07,.29);
  this.put('ball',0x333d49,0,1.15,-.2,.35,.28,.29);this.put('ball',col,0,1.46,.01,.43,.64,.31,-.47);this.put('ball',0xe9ba91,0,1.86,.17,.24,.30,.25);this.put('ball',0xf0ece4,0,1.98,.18,.29,.16,.30);
  for(const side of [-1,1]){const f=ped+(side<0?PI:0),py=.60+Math.sin(f)*.16,pz=Math.cos(f)*.16;this.rod(0x333d49,side*.14,1.15,-.2,side*.18,.88,.11,.14);this.rod(0x333d49,side*.18,.88,.11,side*.17,py,pz,.12);this.put('box',DARK,side*.17,py-.025,pz+.05,.14,.11,.25);this.rod(col,side*.18,1.62,.08,side*.25,1.41,.34,.12);this.rod(0xe9ba91,side*.25,1.41,.34,side*.28,1.26,.55,.10);}
 }
 crane(a,t){this.pose(a.x,a.y,a.z,0);const z=8*Math.sin(t*.16),top=15.2,end=8+2.2*Math.sin(t*.27);this.put('box',0x525b62,0,top,z,1.5,.6,1.1);this.rod(DARK,-.2,top-.25,z,-.2,end,z,.065);this.rod(DARK,.2,top-.25,z,.2,end,z,.065);this.put('box',0xeab83c,0,end-.18,z,.7,.45,.55);this.put('ring',DARK,0,end-.55,z,.48,.48,.55);}
 conveyor(a,t){this.pose(a.x,a.y,a.z,0);const c=Math.cos(.36),s=Math.sin(.36);for(let i=0;i<14;i++){const u=-23+((t*2.6+i*3.35)%46),v=.76;this.put('ball',[0x9b8b75,0xb6a890,0x887b6c][i%3],u*c+v*s,-u*s+v*c,Math.sin(i*7)*.48,.42,.32,.5,0,i,0);}}
 update(t,x,z,quality,night=0,rain=0){if(!this.enabled)return;this.updateFlags(t,x,z,rain);const l=LIMITS[quality]||LIMITS.hoch;if(quality!==this.quality||Math.hypot(x-this.lastX,z-this.lastZ)>5){this.lastX=x;this.lastZ=z;this.quality=quality;this.selected=selectLiving(this.actors,x,z,quality);}
  for(const m of Object.values(this.meshes))m.count=0;this.visible=0;
  for(const {a,d} of this.selected){if(a.kind==='butterfly'&&(night>.55||rain>.25))continue;if(a.kind==='bird'&&(night>.82||rain>.8))continue;const tt=d>l.near?Math.floor(t*12)/12:t;this[a.kind](a,tt);this.visible++;}
  this.parts=0;for(const m of Object.values(this.meshes)){m.visible=m.count>0;this.parts+=m.count;if(m.count){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;}}
 }
 stats(){return {enabled:this.enabled,planned:this.actors.length,visible:this.visible,instances:this.parts,counts:{...this.counts},flags:this.flagCount||0,pools:this.enabled?Object.keys(this.meshes).length:0};}
}
