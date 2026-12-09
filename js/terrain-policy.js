// Pure material policy: four non-grass weights + snow; all weights continuous at terrain edges.
const clamp = v => Math.max(0,Math.min(1,v));
export const smooth = (a,b,v) => {const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
export const TERRAIN_KEYS = ['grass','forest','dirt','sand','rock'];
export const TERRAIN_REPEAT = [4,4,3,3,5]; // metres per original image
export function terrainWeights({surface,cover,shore,river,edge,height,ny,water}) {
  let sand = Math.max(surface==='sand'?1:0,1-smooth(30,52,shore),1-smooth(12,24,river),1-smooth(water,water+.7,height));
  let dirt = Math.max(surface==='dirt'?1:surface==='paved'?.8:0,(1-smooth(2,9,edge))*.70);
  let rock = Math.max(1-smooth(.72,.89,ny),smooth(43,67,height));
  let forest = smooth(.08,.62,cover);
  // Sequential priority yields a normalized simplex even when influences overlap.
  const rw=rock*(1-sand), dw=dirt*(1-sand-rw), fw=forest*(1-sand-rw-dw);
  return {weights:[fw,dw,sand,rw],snow:smooth(80,93,height)};
}
export function expandedWeights(w){return [Math.max(0,1-w.reduce((a,b)=>a+b,0)),...w];}
