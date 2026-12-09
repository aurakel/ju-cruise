// Pure deterministic geometry plan. Coordinates in metres; centres, not bottoms.
export const URBAN_CELL=64, URBAN_ENTER=48, URBAN_EXIT=62;
export function distanceToRect(x,z,b){return Math.hypot(Math.max(b.minX-x,0,x-b.maxX),Math.max(b.minZ-z,0,z-b.maxZ));}
export function wantsUrban(d,active){return d<=(active?URBAN_EXIT:URBAN_ENTER);}
export function facadeDetails(p){
 const parts=[],a=p.ry+p.a,si=Math.sin(a),co=Math.cos(a),step=p.len/p.bays;
 const add=(u,y,depth,w,h,d,c)=>parts.push({shape:'box',x:p.x+co*u+si*depth,y,z:p.z-si*u+co*depth,sx:w,sy:h,sz:d,ry:a,c});
 const frames=p.fac==='fs'?0xeee5ce:0xe1ded4, trim=p.fac==='fs'?0xd5c7b5:0xcbc6bb, dark=0x454b4c;
 if(p.fac==='fb'){
  add(0,p.bottom+.23,.12,p.len,.17,.22,trim);
  add(0,p.bottom+3.05,.12,p.len,.12,.2,dark);
  return parts;
 }
 if(p.fac==='fc'){
  for(let i=0;i<p.bays;i++){
   const u=(i+.5)*step-p.len/2;
   add(u,p.bottom+.19,.13,step*.88,.19,.28,0x55514b);
   add(u-step*.44,p.bottom+1.58,.12,.10,2.78,.22,dark);
   add(u+step*.44,p.bottom+1.58,.12,.10,2.78,.22,dark);
   add(u,p.bottom+2.97,.12,step*.9,.13,.24,dark);
  }
  return parts;
 }
 for(let f=0;f<Math.min(p.nf,6);f++)for(let i=0;i<p.bays;i++){
  const u=(i+.5)*step-p.len/2;if(p.door&&Math.abs(u)<1.5)continue;
  const y=p.bottom+3.3*f,ww=step*(p.fac==='fs'?58:78)/128;
  add(u,y+.64,.14,ww+.18,.14,.34,frames);
  add(u,y+2.83,.10,ww+.08,.13,.21,frames);
  add(u-ww*.5,y+1.73,.09,.085,2.1,.18,frames);
  add(u+ww*.5,y+1.73,.09,.085,2.1,.18,frames);
  if(p.fac==='fs'){
   add(u,y+.58,.21,ww*.92,.08,.38,trim);
   if(f>0&&i%2===0){ add(u,y+1.6,.32,ww*.78,1.7,.33,0xe9dfcf); add(u,y+2.54,.32,ww*.86,.08,.42,trim); }
   if((i+f)%2===0){ add(u,y+.78,.26,ww*.67,.20,.27,0x925d3d); for(let k=-1;k<=1;k++)add(u+k*ww*.19,y+.94,.26,ww*.18,.17,.22,0x488b47); }
  }
 }
 return parts;
}
