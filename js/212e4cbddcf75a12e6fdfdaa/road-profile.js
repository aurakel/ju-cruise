// P11: solve road grades AND junction plateaus together, rather than fixing one
// constraint after the other and introducing a step at the intersection.
class Heap{
 constructor(){this.a=[];}
 push(i,v){const a=this.a;let p=a.length;a.push([i,v]);while(p){const q=(p-1)>>1;if(a[q][1]<=v)break;a[p]=a[q];p=q;}a[p]=[i,v];}
 pop(){const a=this.a,top=a[0],end=a.pop();if(a.length){let p=0;while(p*2+1<a.length){let q=p*2+1;if(q+1<a.length&&a[q+1][1]<a[q][1])q++;if(a[q][1]>=end[1])break;a[p]=a[q];p=q;}a[p]=end;}return top;}
}
function envelope(adj,seed){const a=Float64Array.from(seed),h=new Heap();for(let i=0;i<a.length;i++)if(Number.isFinite(a[i]))h.push(i,a[i]);while(h.a.length){const [i,v]=h.pop();if(v!==a[i])continue;for(const [j,w] of adj[i])if(v+w<a[j]){a[j]=v+w;h.push(j,a[j]);}}return a;}
export function solveProfiles(roads,junctions,water=-.6){
 const offsets=new Map(),adj=[],base=[],floor=[],pins=[];let count=0;
 const node=(h,min=-Infinity)=>{adj.push([]);base.push(h);floor.push(min);pins.push(Infinity);return count++;};
 const link=(a,b,w)=>{if(a===b)return;adj[a].push([b,w]);adj[b].push([a,w]);};
 for(const r of roads){const off=count;offsets.set(r,off);for(let i=0;i<r.n;i++)node(r.H[i],r.wet[i]?water+2.6:water+.6);const grade=r.kind==='track'?.06:.14,last=r.closed?r.n:r.n-1;for(let i=0;i<last;i++){const j=(i+1)%r.n,ds=(j===0?r.len:r.D[j])-r.D[i];link(off+i,off+j,grade*Math.max(0,ds));}if(r.endH!==undefined)pins[off+r.n-1]=r.endH;}
 const distance=(r,s,i)=>{const d=Math.abs(r.D[i]-s);return r.closed?Math.min(d,r.len-d):d;};
 for(const j of junctions){const a=j.a,b=j.b,plateau=node(0);let h=0,n=0;for(const [r,s,other] of [[a,j.sa,b],[b,j.sb,a]]){const off=offsets.get(r),rad=other.w/2+4;let nearest=0,best=Infinity;for(let i=0;i<r.n;i++){const d=distance(r,s,i);if(d<best){best=d;nearest=i;}if(d<=rad){link(plateau,off+i,0);h+=r.H[i];n++;}}if(best>rad){link(plateau,off+nearest,0);h+=r.H[nearest];n++;}}base[plateau]=h/Math.max(1,n);}
 const low=envelope(adj,base),high=envelope(adj,base.map(x=>-x)),minClear=envelope(adj,floor.map(x=>-x)),pinHi=envelope(adj,pins),pinLo=envelope(adj,pins.map(x=>Number.isFinite(x)?-x:Infinity));
 for(const r of roads){const off=offsets.get(r);for(let i=0;i<r.n;i++){const k=off+i;let h=Math.max((low[k]-high[k])*.5,-minClear[k],-pinLo[k]);h=Math.min(h,pinHi[k]);r.H[i]=h;}}
}
