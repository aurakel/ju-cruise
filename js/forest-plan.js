// P3a: deterministic stands, independent of the original world RNG.
// x/z in metres, rx/rz ellipse radii, spacing in metres, max added plants.
export const STANDS = Object.freeze([
  {id:'waldweg', x:-685,z:640,rx:145,rz:175,spacing:7.5,max:290,fir:.65,clear:[[-690,690,24]]},
  {id:'campingwald',x:-510,z:845,rx:150,rz:135,spacing:7.5,max:235,fir:.73,clear:[[-490,875,26]]},
  {id:'hangwald',x:-875,z:110,rx:175,rz:140,spacing:8,max:250,fir:.32,clear:[[-840,155,26]]},
  {id:'bergwald',x:235,z:800,rx:115,rz:160,spacing:8,max:175,fir:.83,clear:[[260,830,24]]},
  {id:'nordwald',x:850,z:925,rx:170,rz:150,spacing:8,max:245,fir:.68,clear:[[880,880,24],[960,960,24]]},
  {id:'seewald',x:1050,z:-490,rx:110,rz:165,spacing:8,max:170,fir:.28,clear:[[1050,-540,22]]},
  {id:'gehölz-west',x:-880,z:-420,rx:54,rz:46,spacing:7.5,max:46,fir:.22,clear:[]},
  {id:'gehölz-ost',x:925,z:390,rx:58,rz:48,spacing:7.5,max:50,fir:.24,clear:[]},
  {id:'gehölz-nord',x:-830,z:920,rx:62,rz:55,spacing:8,max:55,fir:.45,clear:[]},
  {id:'gehölz-sued',x:850,z:-1080,rx:54,rz:43,spacing:8,max:38,fir:.3,clear:[]},
]);
function random(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
const cell=8, key=(x,z)=>`${Math.floor(x/cell)}|${Math.floor(z/cell)}`;
export function planForest(existing, allowed, stands=STANDS){
  const grid=new Map(), all=[], counts={};
  const add=p=>{const k=key(p.x,p.z);let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(p);};
  for(const p of existing)add(p);
  const spaced=(x,z,min)=>{for(let i=Math.floor((x-min)/cell);i<=Math.floor((x+min)/cell);i++)for(let j=Math.floor((z-min)/cell);j<=Math.floor((z+min)/cell);j++)for(const p of grid.get(`${i}|${j}`)||[])if(Math.hypot(x-p.x,z-p.z)<min)return false;return true;};
  for(const [i,s] of stands.entries()){
    const r=random(7301+i*233), candidates=[];
    for(let z=-s.rz;z<=s.rz;z+=s.spacing)for(let x=-s.rx;x<=s.rx;x+=s.spacing){
      const dx=x+(r()-.5)*s.spacing*.85,dz=z+(r()-.5)*s.spacing*.85;
      const a=Math.atan2(dz/s.rz,dx/s.rx), d=Math.hypot(dx/s.rx,dz/s.rz);
      const edge=1+.12*Math.sin(3*a+i)+.09*Math.cos(5*a-i);
      if(d>edge||r()>.94-.25*Math.max(0,d-.5)*2)continue;
      const px=s.x+dx,pz=s.z+dz;
      if(s.clear.some(([cx,cz,rad])=>Math.hypot(px-cx,pz-cz)<rad))continue;
      const roll=r(),type=roll<.12?'busch':roll<.12+.88*s.fir?'tanne':'rund';
      const scale=type==='busch'?.75+r()*.65:1.05+r()*.72;
      // Prefer several adjoining dense patches, with looser edges and open gaps.
      const patch=Math.sin(dx*.052+i)*Math.cos(dz*.045-i*.7);
      candidates.push({x:px,z:pz,type,scale,stand:s.id,order:r()*.50+d*.36-patch*.29});
    }
    // Density-weighted selection prevents a capped stand from being cut off in grid order.
    candidates.sort((a,b)=>a.order-b.order);let n=0;
    for(const {order,...p} of candidates){if(n>=s.max)break;
      if(!spaced(p.x,p.z,p.type==='busch'?4:5.5)||!allowed(p))continue;
      add(p);all.push(p);n++;
    }counts[s.id]=n;
  }
  return {plants:all,counts};
}
// Sparse coverage field, used solely for terrain vertex colour. No extra meshes.
export class ForestCover {
  constructor(){this.grid=new Map();}
  add(x,z){const k=Math.floor(x/cell)*100003+Math.floor(z/cell);let a=this.grid.get(k);if(!a)this.grid.set(k,a=[]);a.push({x,z});}
  at(x,z){if(!this.grid.size)return 0;let v=0;const radius=18;
    for(let i=Math.floor((x-radius)/cell);i<=Math.floor((x+radius)/cell);i++)for(let j=Math.floor((z-radius)/cell);j<=Math.floor((z+radius)/cell);j++)for(const p of this.grid.get(i*100003+j)||[]){const d=Math.hypot(x-p.x,z-p.z)/radius;if(d<1)v+=(1-d*d)**2;}
    return Math.min(1,v/3.5);
  }
}
