// Turbo-Werkstatt P3: pure deterministic near-model recipe; never uses world RNG.
const TAU=2*Math.PI;
export function localRandom(x,z,type){
  let s=(Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663)^type.split('').reduce((a,c)=>Math.imul(a,31)+c.charCodeAt(0),17))>>>0;
  return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
}
const mix=(a,b,t)=>a+(b-a)*t;
export function tint(c,k){return [16,8,0].reduce((a,i)=>a|(Math.min(255,Math.max(0,Math.round(((c>>i)&255)*k)))<<i),0);}
const crown=p=>p.name.startsWith('crown');
const trunk=p=>p.name.startsWith('trunk');
export function planNature({type,x,z,parts},quality=2){
  const r=localRandom(x,z,type), out=[];
  const put=(shape,o)=>out.push({shape,o});
  const copy=(p,shape=p.name)=>put(shape,{...p.o});
  const branch=(a,b,width,c,birch=false)=>put(birch?'birch':'bark',{x:a[0],y:a[1],z:a[2],sx:width,sz:width,c,end:b});
  const leaf=(x,y,z,sx,sy,sz,c)=>put(r()<.5?'foliageA':'foliageB',{x,y,z,sx,sy,sz,c,ry:r()*TAU});
  if(type==='rock'){
    for(const p of parts)copy(p,'crag');return out;
  }
  if(type==='palme'){
    for(const p of parts)copy(p,trunk(p)?'palmBark':p.name==='boxc'?'palmLeaf':p.name);
    return out;
  }
  if(type==='tanne'){
    for(const p of parts){
      if(trunk(p)){copy(p,'bark');continue;}
      if(!p.name.startsWith('fir')){copy(p);continue;}
      copy(p,'spruce');
      const o=p.o,n=quality===2?8:5, phase=r()*TAU;
      for(let i=0;i<n;i++){
        const a=phase+i*TAU/n, f=mix(.23,.32,r()), dx=Math.cos(a),dz=Math.sin(a),w=o.sx;
        // Sprays point outward and sit within the original tier envelope.
        put('spray',{x:o.x+dx*w*f,y:o.y+o.sy*mix(.06,.18,r()),z:o.z+dz*w*f,sx:w*.23,sy:o.sy*mix(.28,.46,r()),sz:w*.35,ry:Math.atan2(dx,dz),c:tint(o.c,mix(.84,1.16,r()))});
      }
    }
    return out;
  }
  const crowns=parts.filter(crown), stems=parts.filter(trunk);
  if(type==='busch'){
    for(const p of crowns){
      const o=p.o;leaf(o.x,o.y+o.sy*.04,o.z,o.sx*.78,o.sy*.82,o.sz*.78,tint(o.c,.93));
      const n=quality===2?7:4;
      for(let i=0;i<n;i++){
        const a=i*TAU/n+r()*.4, f=mix(.22,.30,r());
        leaf(o.x+Math.cos(a)*o.sx*f,o.y+o.sy*mix(-.06,.14,r()),o.z+Math.sin(a)*o.sz*f,o.sx*mix(.36,.51,r()),o.sy*mix(.55,.81,r()),o.sz*mix(.36,.51,r()),tint(o.c,mix(.83,1.16,r())));
      }
    }
    return out;
  }
  if(!stems.length||!crowns.length)return parts.map(p=>({shape:p.name,o:{...p.o}}));
  const stem=stems[0].o, birch=stem.c===0xe9ecef;
  for(const p of stems)copy(p,birch?'birch':'bark');
  for(const p of crowns){
    const o=p.o;
    leaf(o.x,o.y,o.z,o.sx*.85,o.sy*.85,o.sz*.85,tint(o.c,.94));
    const n=quality===2?5:3;
    const phase=r()*TAU;
    for(let i=0;i<n;i++){
      const a=phase+i*TAU/n, f=mix(.22,.30,r()), dx=Math.cos(a),dz=Math.sin(a);
      const lx=o.x+dx*o.sx*f,ly=o.y+o.sy*mix(-.10,.25,r()),lz=o.z+dz*o.sz*f;
      const w=mix(.37,.51,r());
      leaf(lx,ly,lz,o.sx*w,o.sy*mix(.48,.67,r()),o.sz*w,tint(o.c,mix(.80,1.22,r())));
      if(p===crowns[0] && i<(birch?3:5)){
        const a0=[stem.x,stem.y+stem.sy*mix(.47,.75,r()),stem.z];
        const elbow=[mix(stem.x,lx,.63),mix(a0[1],ly,.65),mix(stem.z,lz,.63)];
        branch(a0,elbow,stem.sx*(birch?.35:.48),stem.c,birch);
        branch(elbow,[lx,ly,lz],stem.sx*.22,stem.c,birch);
      }
    }
  }
  return out;
}
