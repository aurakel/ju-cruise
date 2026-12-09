// Gelände, Strassen, Kollision, Untergrund
import * as THREE from 'three';
import { clamp, lerp, sstep, rng, canvasTex, noise, Builder, TPL } from './util.js';
import { terrainMode, makeTerrainMaterial, terrainInfo } from './terrain-material.js';
import { terrainWeights } from './terrain-policy.js';
import { urbanSurface } from './urban-material.js';
import { patchWet } from './atmosphere.js';
import { ForestCover } from './forest-plan.js';
import { mergeGeometries } from './three-extra.js';
import { roadMasks, clippedTriangles } from './road-clearance.js';

import {TerrainStream,streamingEnabled} from './streaming.js';
import {solveProfiles} from './road-profile.js';
import {enabled as expansionEnabled,WORLD_EXT,DRIVE_BOUND,TILE,outerHeight,lakeExtension,riverTail,SIHL,NEW_ROADS} from './greater-zurich.js';
export const expanded=expansionEnabled(), WORLD_HALF=expanded?WORLD_EXT:1300;
export const forestCover = new ForestCover();
export const WATER = -0.6, BASE = 2.5, BOUND = expanded?DRIVE_BOUND:1230, CITY = [];
// Nordufer des Sees (wie bisher), Südufer und Westspitze: der See reicht nach Osten aus der Karte
export const shoreZ = x => -650 + 25 * Math.sin(x / 140) + 12 * Math.sin(x / 57 + 1) - 70 * Math.exp(-(((x - 330) / 45) ** 2)) + 40 * Math.exp(-(((x + 250) / 70) ** 2));
export const shoreS = x => -1065 + 30 * Math.sin(x / 170 + 2) + 18 * Math.sin(x / 63);
const lakeW = z => 790 + 40 * Math.sin(z / 80);
export const shoreDist = (x, z) => {const old=Math.max(z - shoreZ(x), shoreS(x) - z, x - lakeW(z));return expanded?lakeExtension(x,z,old):old;}; // >0: Land
// Die Limmat fliesst aus dem See nach Norden durch die Stadt
export const RIVER = [[40, -700], [42, -600], [55, -520], [70, -430], [95, -320], [125, -200], [140, -60], [150, 60], [175, 180], [230, 300], [300, 400], [360, 470], [410, 600], [445, 800], [468, 1000], [480, 1280]];
if(expanded) RIVER.push(...riverTail.slice(1));
export function riverDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1]; if (z < Math.min(az, bz) - 110 || z > Math.max(az, bz) + 110) continue;
    const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d;
  }
  if(expanded&&Math.max(Math.abs(x),Math.abs(z))>1280)for(let i=0;i<SIHL.length-1;i++){const [ax,az]=SIHL[i],[bx,bz]=SIHL[i+1];if(x<Math.min(ax,bx)-110||x>Math.max(ax,bx)+110||z<Math.min(az,bz)-110||z>Math.max(az,bz)+110)continue;const dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);best=Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t)+3);}
  return best;
}

/* ---------- Grundhöhe ---------- */
const FLAT = [];
// soft: der Rand wird breiter, je grösser der Höhenunterschied (keine Steilwände)
export function addFlat(x0, x1, z0, z1, h, e, after = false, soft = true) {
  const f = { x0, x1, z0, z1, h, e, after, soft, em: soft ? e + 25 : e }; FLAT.push(f);
  hmDirty(x0 - f.em, x1 + f.em, z0 - f.em, z1 + f.em);
}
function applyFlat(h, x, z, after) {
  for (const f of FLAT) {
    if (f.after !== after) continue;
    const ex = Math.max(f.x0 - x, 0, x - f.x1), ez = Math.max(f.z0 - z, 0, z - f.z1);
    if (ex > f.em || ez > f.em) continue;
    const e = f.soft ? Math.min(f.em, Math.max(f.e, Math.abs(h - f.h) * 2.5)) : f.e;
    const d = Math.hypot(ex, ez); if (d < e) h = lerp(h, f.h, 1 - sstep(0, e, d));
  }
  return h;
}
/* Höhengitter: genau diese Punkte zeichnet das Gelände, und genau darauf fährt das Auto */
const HM_C = 325 / 34, HM_TILES = WORLD_HALF*2/TILE, HM_N = HM_TILES * 34 + 1, HM_0 = -WORLD_HALF, HM = new Float32Array(HM_N * HM_N).fill(NaN);
function hmDirty(x0, x1, z0, z1) {
  const i0 = Math.max(0, Math.floor((x0 - HM_0) / HM_C)), i1 = Math.min(HM_N - 1, Math.ceil((x1 - HM_0) / HM_C)), k0 = Math.max(0, Math.floor((z0 - HM_0) / HM_C)), k1 = Math.min(HM_N - 1, Math.ceil((z1 - HM_0) / HM_C));
  for (let k = k0; k <= k1; k++) HM.fill(NaN, k * HM_N + i0, k * HM_N + i1 + 1);
}
export function Hb(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z)), rc = Math.hypot(x, z * 1.1);
  let h = sstep(480, 650, rc) * .6 * (9.5 + 5 * Math.sin(x * .011 + 1) * Math.sin(z * .013) + 3 * Math.sin(x * .023 + z * .017) + 1.5 * Math.sin(x * .047 - z * .031));
  const dz = z - 800; h += 88 * Math.exp(-(x * x + dz * dz) / 45000);
  h *= sstep(330, 470, m);
  // Zürichberg im Osten der Stadt, Hügel rundherum, Bergkette am Kartenrand
  h += 10 * sstep(-140, -440, x) * (1 - sstep(-430, -560, z)) * (1 - sstep(440, 560, z));
  h += 3 * Math.exp(-((x - 195) ** 2 + (z + 215) ** 2) / 900);
  h += 42 * Math.exp(-((x + 1000) ** 2) / 60000 - ((z - 130) ** 2) / 90000);
  h += 30 * sstep(880, 1120, m) * (.65 + .35 * Math.sin(x * .009 + z * .006));
  h += 75 * sstep(1150, 1250, m);
  h += 45 * sstep(-1120, -1230, z);
  if(expanded) h=outerHeight(x,z,h);
  h = applyFlat(h, x, z, false) + BASE;
  const lx = x + 475, lz = z - 545, ld = Math.sqrt(lx * lx + lz * lz);
  if (ld < 80) h = lerp(h, -5, 1 - sstep(30, 75, ld));
  const rd = riverDist(x, z), ro = 26 + clamp((h - 3) * 2.2, 0, 70); if (rd < ro) h = lerp(h, -3.4, 1 - sstep(12.5, ro, rd));
  const s = shoreDist(x, z);
  if (s < 120) { const b = s < 0 ? Math.max(-9, s * .12) : Math.min(1, s * .04); h = lerp(b, h, sstep(40, 120, s)); }
  return applyFlat(h, x, z, true);
}

/* ---------- Strassen ---------- */
export const ROADS = [];
const RG = 40, RGRID = new Map(), EMPTY = [];
const rk = (i, j) => i * 100003 + j;
export function addRoad(id, pts, o = {}) { const r = { id, pts, w: o.w || 14, kind: o.kind || 'road', closed: !!o.closed, smooth: o.smooth !== false, city: !!o.city, posts: o.posts !== false, junc: [], endH: o.endH }; ROADS.push(r); return r; }
function ringPts(b, r, k) {
  const s = b - r, C = [[s, s], [-s, s], [-s, -s], [s, -s]], p = [];
  for (let q = 0; q < 4; q++) {
    const [cx, cz] = C[q];
    for (let j = 0; j < k; j++) { const a = (q + j / k) * Math.PI / 2; p.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
    const a = (q + 1) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), [nx, nz] = C[(q + 1) % 4];
    const L = Math.hypot(nx - cx, nz - cz), n = Math.round(L / 30);
    for (let j = 0; j < n; j++) { const t = j / n; p.push([cx + r * ca + (nx - cx) * t, cz + r * sa + (nz - cz) * t]); }
  }
  return p;
}
// Das Strassennetz. Achtung: +x ist Westen, +z ist Norden.
addRoad('ring', ringPts(430, 130, 12), { closed: true, smooth: false, w: 13 });
const C = { city: 1 }, G = { city: 1, w: 7.5, kind: 'gasse', posts: false };
// Altstadt und Kreis 1
addRoad('quai_o', [[30, -430], [48, -360], [62, -300], [85, -200], [100, -120], [105, -60], [112, 40], [130, 140], [170, 240], [228, 330], [268, 400], [285, 430]], { ...C, w: 11 });
addRoad('quai_w', [[112, -430], [128, -360], [140, -300], [160, -200], [178, -120], [190, -82]], { ...C, w: 10 });
addRoad('bahnhofstr', [[235, -430], [236, -300], [238, -180], [240, -86]], { ...C, w: 11 });
addRoad('mbr', [[-430, -300], [-300, -305], [-150, -300], [-60, -302], [62, -300], [140, -300], [236, -300], [330, -298], [430, -300]], { ...C, w: 11 });
addRoad('rbr', [[-130, -220], [-40, -212], [85, -200], [160, -200], [238, -195], [330, -200], [430, -205]], { ...C, w: 10 });
addRoad('bhbr', [[-430, 0], [-300, -20], [-150, -45], [-40, -60], [105, -62], [190, -80], [240, -86]], { ...C, w: 12 });
addRoad('niederdorf', [[-10, -430], [-8, -360], [10, -300], [30, -240], [45, -160], [60, -100], [70, -62]], G);
addRoad('oberdorf', [[-80, -430], [-75, -330], [-60, -250], [-40, -212]], G);
addRoad('augustiner', [[178, -430], [185, -360], [192, -300], [200, -230], [206, -160], [212, -90]], G);
addRoad('talstr', [[330, -430], [332, -300], [330, -200], [326, -60], [330, 40]], { ...C, w: 11 });
// Kreis 5 (Industrie)
addRoad('pfingst', [[330, 40], [345, 140], [368, 250], [410, 370]], { ...C, w: 11 });
addRoad('hardturm', [[430, 150], [345, 140]], { ...C, w: 11 });
addRoad('escher', [[430, 252], [368, 250]], { ...C, w: 10 });
// Kreis 6 und Oerlikon
addRoad('n_a', [[-20, -60], [-25, 60], [-30, 180], [-20, 300], [0, 430]], { ...C, w: 12 });
addRoad('n_b', [[-150, -45], [-160, 80], [-170, 200], [-165, 320], [-150, 430]], { ...C, w: 10 });
addRoad('n_c', [[-300, -20], [-310, 100], [-300, 250], [-270, 430]], { ...C, w: 10 });
addRoad('e1', [[-430, 120], [-305, 110], [-165, 100], [-27, 95], [122, 95]], { ...C, w: 10 });
addRoad('e2', [[-430, 240], [-300, 245], [-170, 230], [-30, 215], [160, 215]], { ...C, w: 10 });
addRoad('e3', [[-288, 350], [-168, 345], [-25, 340], [228, 330]], { ...C, w: 10 });
// Seefeld und Zürichberg
addRoad('seefeld', [[-200, -430], [-210, -300], [-205, -170], [-150, -45]], { ...C, w: 10 });
addRoad('hottingen', [[-300, -305], [-330, -200], [-310, -100], [-300, -20]], { ...C, w: 10 });
addRoad('dolder', [[-430, -120], [-380, -160], [-330, -200]], { ...C, w: 9 });
// Seeufer
addRoad('bellevue', [[0, -430], [0, -562]], { ...C, w: 12, smooth: false });
addRoad('buerkli', [[235, -430], [240, -566]], { ...C, w: 11, smooth: false });
// Ausfallstrassen
addRoad('ow_e', [[-562, 0], [-430, 0]], { smooth: false });
addRoad('ow_w', [[328, 0], [562, 0]], { smooth: false });
addRoad('berg', [[0, 437], [0, 480], [30, 520], [140, 555], [165, 585], [125, 612], [-110, 632], [-150, 658], [-110, 684], [80, 702], [110, 728], [60, 752], [0, 768]], { w: 12 });
addRoad('kueste', [[-1222, -668], [-1150, -650], [-980, -612], [-800, -575], [-620, -545], [-430, -560], [-250, -575], [0, -562], [200, -578], [400, -565], [600, -540]], { w: 13 });
addRoad('leucht', [[330, -569], [330, -610], [334, -645], [330, -668]], { w: 9 });
addRoad('stunt', [[437, -260], [500, -300], [560, -360], [600, -400]], { w: 12 });
addRoad('track', [[570, -40], [570, 120], [605, 195], [700, 215], [780, 180], [800, 105], [745, 60], [725, 0], [780, -60], [835, -120], [815, -200], [715, -220], [640, -185], [600, -120]], { w: 16, kind: 'track', closed: true, posts: false });
addRoad('hof', [[-562, 0], [-590, -60], [-620, -120], [-640, -160]], { w: 9, kind: 'dirt', posts: false });
addRoad('flug', [[-562, 0], [-575, 90], [-600, 180], [-630, 240]], { w: 12, endH: BASE });
addRoad('runway', [[-840, 330], [-470, 330]], { w: 32, kind: 'runway', smooth: false, posts: false });
addRoad('wald', [[-300, 437], [-330, 520], [-400, 600], [-500, 640], [-585, 595], [-600, 505], [-530, 450], [-430, 468], [-345, 515]], { w: 9, kind: 'dirt', posts: false });
addRoad('park', [[300, 437], [360, 500], [450, 560], [560, 610]], { w: 12 });
// Kanton: neue Landstrassen
addRoad('nordtal', [[450, 560], [472, 700], [490, 840], [505, 950], [420, 1060], [250, 1075], [60, 1085], [-150, 1050], [-320, 980], [-430, 860], [-390, 740], [-400, 602]], { w: 11 });
addRoad('weststr', [[500, -300], [650, -288], [850, -285], [980, -240], [1080, -120], [1100, 60], [1060, 250], [1000, 420]], { w: 11 });
addRoad('seeweg', [[850, -285], [930, -420], [960, -600], [940, -800], [860, -980], [700, -1120], [480, -1160], [250, -1172], [0, -1165], [-250, -1150]], { w: 11 });
addRoad('oststr', [[-562, 0], [-700, 15], [-850, 40], [-960, 120], [-1010, 260], [-1000, 420], [-950, 560]], { w: 11 });
// Bahnlinie vom Hauptbahnhof Richtung Norden
addRoad('bahn', [[270, -62], [270, 40], [280, 180], [320, 300], [390, 420], [470, 560], [520, 700], [535, 850], [560, 1050], [573, 1222]], { w: 7, kind: 'rail', posts: false });

if(expanded) for(const [id,pts,opts] of NEW_ROADS){if(id==='p11_bahn')ROADS.find(r=>r.id==='bahn').pts.push(...pts.slice(1));else addRoad(id,pts,opts);}
if(expanded)addFlat(-1560,-620,2180,2380,2,36);
// Ebene Zonen (müssen vor dem Abtasten der Strassen stehen)
addFlat(550, 870, -260, 250, 0, 40); addFlat(520, 790, -590, -340, 0, 30); addFlat(-780, -540, -320, -60, 0, 40);
addFlat(-870, -450, 200, 380, 0, 40); addFlat(550, 780, 550, 780, 0, 40); addFlat(-610, -350, 430, 680, 0, 30);
export const SUMMIT_H = Hb(0, 778); addFlat(-28, 28, 760, 800, SUMMIT_H, 30);
addFlat(-330, -170, -628, -580, 1.5, 4, true);
addFlat(200, 335, -90, 50, BASE + .3, 20, true); // Hauptbahnhof

function sampleRoad(r) {
  let P = [];
  if (r.smooth) {
    const c = new THREE.CatmullRomCurve3(r.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), r.closed, 'centripetal');
    const n = Math.max(2, Math.round(c.getLength() / 4)); P = c.getSpacedPoints(n).map(v => [v.x, v.z]); if (r.closed) P.pop();
  } else {
    const pts = r.closed ? [...r.pts, r.pts[0]] : r.pts;
    for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4)); for (let j = 0; j < n; j++) P.push([lerp(ax, bx, j / n), lerp(az, bz, j / n)]); }
    if (!r.closed) P.push(pts[pts.length - 1]);
  }
  const n = P.length; r.n = n; r.X = new Float32Array(n); r.Z = new Float32Array(n); r.H = new Float32Array(n); r.TX = new Float32Array(n); r.TZ = new Float32Array(n); r.D = new Float32Array(n);
  const wet = r.wet = new Uint8Array(n);
  P.forEach(([x, z], i) => { r.X[i] = x; r.Z[i] = z; r.H[i] = Hb(x, z); if (r.H[i] < WATER + .3) { wet[i] = 1; r.H[i] = WATER + 3.2; } });
  const idx = i => r.closed ? (i + n) % n : clamp(i, 0, n - 1);
  for (let pass = 0; pass < 3; pass++) { const h2 = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = -6; k <= 6; k++) s += r.H[idx(i + k)]; h2[i] = s / 13; } r.H = h2; }
  for (let i = 0; i < n; i++) {
    r.H[i] = Math.max(r.H[i], wet[i] ? WATER + 2.6 : WATER + .6);
    const a = idx(i - 1), b = idx(i + 1); let tx = r.X[b] - r.X[a], tz = r.Z[b] - r.Z[a]; const l = Math.hypot(tx, tz) || 1; r.TX[i] = tx / l; r.TZ[i] = tz / l;
    r.D[i] = i ? r.D[i - 1] + Math.hypot(r.X[i] - r.X[i - 1], r.Z[i] - r.Z[i - 1]) : 0;
  }
  r.len = r.D[n - 1] + (r.closed ? Math.hypot(r.X[0] - r.X[n - 1], r.Z[0] - r.Z[n - 1]) : 0);
  const segs = r.closed ? n : n - 1, pad = r.w / 2 + 40;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n, x0 = Math.min(r.X[i], r.X[j]) - pad, x1 = Math.max(r.X[i], r.X[j]) + pad, z0 = Math.min(r.Z[i], r.Z[j]) - pad, z1 = Math.max(r.Z[i], r.Z[j]) + pad;
    for (let cx = Math.floor(x0 / RG); cx <= Math.floor(x1 / RG); cx++) for (let cz = Math.floor(z0 / RG); cz <= Math.floor(z1 / RG); cz++) { const k = rk(cx, cz); let a = RGRID.get(k); if (!a) RGRID.set(k, a = []); a.push({ r, i, j }); }
  }
}
ROADS.forEach(sampleRoad);
export const road = id => ROADS.find(r => r.id === id);
export const JUNC = []; // Kreuzungen {a, sa, b, sb, x, z}
function findJunctions() {
  const segOf = r => r.closed ? r.n : r.n - 1;
  for (let a = 0; a < ROADS.length; a++) {
    const A=ROADS[a], candidateRows=[];
    for(let i=0;i<segOf(A);i++){const i2=(i+1)%A.n,ax=A.X[i],az=A.Z[i],bx=A.X[i2],bz=A.Z[i2],byRoad=new Map();for(let gx=Math.floor((Math.min(ax,bx)-24)/RG);gx<=Math.floor((Math.max(ax,bx)+24)/RG);gx++)for(let gz=Math.floor((Math.min(az,bz)-24)/RG);gz<=Math.floor((Math.max(az,bz)+24)/RG);gz++)for(const seg of RGRID.get(rk(gx,gz))||EMPTY){if(seg.r===A)continue;let list=byRoad.get(seg.r);if(!list)byRoad.set(seg.r,list=new Set());list.add(seg.i);}candidateRows.push(byRoad);}
    for (let b = a + 1; b < ROADS.length; b++) {
    const Bq = ROADS[b];
    for (let i = 0; i < segOf(A); i++) {
      const i2 = (i + 1) % A.n, ax = A.X[i], az = A.Z[i], bx = A.X[i2], bz = A.Z[i2];
      // Spatial candidates from the same road-segment grid; keep original order.
      const candidates=candidateRows[i].get(Bq);if(!candidates)continue;
      for (const j of [...candidates].sort((a,b)=>a-b)) {
        const j2 = (j + 1) % Bq.n, cx = Bq.X[j], cz = Bq.Z[j], dx = Bq.X[j2], dz = Bq.Z[j2];
        const mg = Math.max(A.w, Bq.w) / 2 + 6;
        if (Math.max(ax, bx) < Math.min(cx, dx) - mg || Math.min(ax, bx) > Math.max(cx, dx) + mg || Math.max(az, bz) < Math.min(cz, dz) - mg || Math.min(az, bz) > Math.max(cz, dz) + mg) continue;
        const den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(den) < 1e-6) continue;
        const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
        const ex = (Bq.w / 2 + 6) / Math.hypot(bx - ax, bz - az), ey = (A.w / 2 + 6) / Math.hypot(dx - cx, dz - cz);
        if (t > -ex && t < 1 + ex && u > -ey && u < 1 + ey) {
          const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
          const sa = clamp(A.D[i] + t * Math.hypot(bx - ax, bz - az), 0, A.len), sb = clamp(Bq.D[j] + u * Math.hypot(dx - cx, dz - cz), 0, Bq.len);
          if (!A.junc.some(q => q.r === Bq && Math.abs(q.s - sa) < 10)) { JUNC.push({ a: A, sa, b: Bq, sb, x: px, z: pz }); A.junc.push({ s: sa, r: Bq, s2: sb }); Bq.junc.push({ s: sb, r: A, s2: sa }); }
        }
      }
    }
  }
  }
  for (const r of ROADS) r.junc.sort((p, q) => p.s - q.s);
}
// beide Strassen bekommen an der Kreuzung dieselbe Höhe: flaches Plateau, weicher Übergang über 40 m.
// Jede Runde rechnet vom ursprünglichen Profil aus (nichts schaukelt sich auf).
function levelJunctions() {
  const L = 40, at = (r, s) => posAt(r, s).y;
  for (const r of ROADS) r.H0 = r.H.slice();
  const tg = JUNC.map(j => (at(j.a, j.sa) + at(j.b, j.sb)) / 2);
  for (let it = 0; it < 12; it++) {
    for (const r of ROADS) r.cs = [];
    JUNC.forEach((j, k) => { j.a.cs.push([j.sa, tg[k], j.b.w / 2 + 4]); j.b.cs.push([j.sb, tg[k], j.a.w / 2 + 4]); });
    for (const r of ROADS) {
      if (!r.cs.length) continue;
      for (let i = 0; i < r.n; i++) {
        let sw = 0, swt = 0, wm = 0;
        for (const [s0, t, P] of r.cs) { let d = Math.abs(r.D[i] - s0); if (r.closed) d = Math.min(d, r.len - d); if (d >= P + L) continue; const w = 1 - sstep(P, P + L, d); sw += w; swt += w * t; if (w > wm) wm = w; }
        r.H[i] = sw > 0 ? lerp(r.H0[i], swt / sw, wm) : r.H0[i];
      }
    }
    JUNC.forEach((j, k) => { tg[k] = (at(j.a, j.sa) + at(j.b, j.sb)) / 2; });
  }
  for (const r of ROADS) { for (let i = 0; i < r.n; i++) r.H[i] = Math.max(r.H[i], r.wet[i] ? WATER + 2.6 : WATER + .6); delete r.H0; delete r.cs; }
}
// höchstens 12 % Steigung (Rennstrecke flach): Kuppen werden abgetragen, Mulden aufgefüllt
function gradeLimit(r, g) {
  if (r.endH !== undefined) { r.H[r.n - 1] = r.endH; r.pin = new Set([r.n - 1]); }
  const n = r.n, last = r.closed ? n : n - 1;
  for (let it = 0; it < 600; it++) {
    let worst = 0;
    for (let q = 0; q < last; q++) {
      const i = it % 2 ? last - 1 - q : q, j = (i + 1) % n, ds = (j === 0 ? r.len : r.D[j]) - r.D[i], lim = g * Math.max(ds, .5), dh = r.H[j] - r.H[i], ex = Math.abs(dh) - lim;
      if (ex > 0) { const pi = r.pin && r.pin.has(i), pj = r.pin && r.pin.has(j); if (pi && pj) continue; const c = Math.sign(dh) * ex / (pi || pj ? 1 : 2); if (!pi) r.H[i] += c; if (!pj) r.H[j] -= c; if (ex > worst) worst = ex; }
    }
    if (worst < .01) break;
  }
}
for (const r of ROADS) gradeLimit(r, r.kind === 'track' ? .06 : .12);
findJunctions(); levelJunctions();
for (const r of ROADS) gradeLimit(r, r.kind === 'track' ? .06 : .14);
// Joint grade and plateau constraints on the enlarged network.
if(expanded)solveProfiles(ROADS,JUNC,WATER);
export function posAt(r, d) { // Punkt im Abstand d entlang der Strasse
  const n = r.n, L = r.len; d = r.closed ? ((d % L) + L) % L : clamp(d, 0, r.D[n - 1]);
  let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (r.D[m] <= d) lo = m; else hi = m - 1; }
  const i = lo, j = r.closed ? (i + 1) % n : Math.min(i + 1, n - 1), seg = ((j === 0 && r.closed) ? L : r.D[j]) - r.D[i], t = seg > 0 ? clamp((d - r.D[i]) / seg, 0, 1) : 0;
  let tx = lerp(r.TX[i], r.TX[j], t), tz = lerp(r.TZ[i], r.TZ[j], t); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
  return { x: lerp(r.X[i], r.X[j], t), z: lerp(r.Z[i], r.Z[j], t), y: lerp(r.H[i], r.H[j], t), tx, tz, i };
}
// liegt (x,z) auf einer anderen Strasse als r (mit Rand m)?
export function onOtherRoad(x, z, r, m = 0) {
  const a = RGRID.get(rk(Math.floor(x / RG), Math.floor(z / RG))) || EMPTY;
  for (const s of a) if (s.r !== r && segQuery(s, x, z).d < s.r.w / 2 + m) return true;
  return false;
}

function segQuery(s, x, z) {
  const r = s.r, ax = r.X[s.i], az = r.Z[s.i], bx = r.X[s.j], bz = r.Z[s.j], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1) : 0, px = ax + dx * t, pz = az + dz * t;
  return { d: Math.hypot(x - px, z - pz), t, px, pz };
}
// liegt ein gedrehtes Rechteck näher als m an einer Strasse? (own: eigene Strasse mit Abstand mOwn)
let rq = 1;
export function rectNearRoad(cx, cz, w, d, ry, own, mOwn, mOther) {
  rq++; const c = Math.cos(ry), sn = Math.sin(ry), R = Math.hypot(w, d) / 2;
  for (let i = Math.floor((cx - R) / RG); i <= Math.floor((cx + R) / RG); i++) for (let k = Math.floor((cz - R) / RG); k <= Math.floor((cz + R) / RG); k++) {
    for (const sg of RGRID.get(rk(i, k)) || EMPTY) {
      if (sg.rq === rq) continue; sg.rq = rq;
      const r = sg.r, lim = r.w / 2 + (r === own ? mOwn : mOther);
      for (const t of [0, .5, 1]) {
        const px = lerp(r.X[sg.i], r.X[sg.j], t) - cx, pz = lerp(r.Z[sg.i], r.Z[sg.j], t) - cz, lx = px * c - pz * sn, lz = px * sn + pz * c;
        if (Math.hypot(Math.max(Math.abs(lx) - w / 2, 0), Math.max(Math.abs(lz) - d / 2, 0)) < lim) return true;
      }
    }
  }
  return false;
}
export function roadNear(x, z) {
  const a = RGRID.get(rk(Math.floor(x / RG), Math.floor(z / RG))) || EMPTY; let best = null, be = 1e9;
  for (const s of a) { const q = segQuery(s, x, z), e = q.d - s.r.w / 2; if (e < be) { be = e; best = { r: s.r, i: s.i, j: s.j, t: q.t, d: q.d, e }; } }
  return best;
}
// Höhe der Beläge über der Mittellinie: feste Rangfolge, damit nichts flackert
const YO = { road: .1, track: .1, runway: .1, gasse: .09, dirt: .07, rail: .05 };
export const roadY = r => YO[r.kind] ?? .1;
// Gelände-Formel mit Böschungen zu den Strassen (nur für die Gitterpunkte)
function Hblend(x, z) {
  const hb = Hb(x, z); if (hb < WATER + .3) return hb;
  const a = RGRID.get(rk(Math.floor(x / RG), Math.floor(z / RG))) || EMPTY;
  let wb = 0, hr = hb;
  for (const s of a) {
    const q = segQuery(s, x, z), r = s.r, inner = r.w / 2 + 1.5; if (q.d > inner + 34) continue;
    const hs = lerp(r.H[s.i], r.H[s.j], q.t), outer = inner + clamp(Math.abs(hb - hs) * 2, 14.5, 34);
    if (q.d < outer) { const w = 1 - sstep(inner, outer, q.d); if (w > wb) { wb = w; hr = hs; } }
  }
  return lerp(hb, hr, wb);
}
function vertH(i, k) {
  const id = k * HM_N + i; let h = HM[id]; if (h === h) return h;
  const x = HM_0 + i * HM_C, z = HM_0 + k * HM_C; h = Hblend(x, z);
  // Gitterpunkte, deren Dreiecke eine Strasse berühren, liegen sicher unter dem Belag
  const a = RGRID.get(rk(Math.floor(x / RG), Math.floor(z / RG))) || EMPTY; let en = 1e9;
  for (const s of a) { const e = segQuery(s, x, z).d - s.r.w / 2 - (s.r.city ? 3.4 : 0); if (e < en) en = e; }
  for (const s of a) {
    const r = s.r, q = segQuery(s, x, z), e = q.d - r.w / 2 - (r.city ? 3.4 : 0);
    if (e < .2 + HM_C * 1.45 && e < en + 5) { const lim = Math.min(r.H[s.i], r.H[s.j]) + roadY(r) - .14; if (h > lim) h = lim; }
  }
  return HM[id] = h;
}
export function terrainAt(x, z) {
  const gx = clamp((x - HM_0) / HM_C, 0, HM_N - 1.0001), gz = clamp((z - HM_0) / HM_C, 0, HM_N - 1.0001), i = Math.floor(gx), k = Math.floor(gz), fx = gx - i, fz = gz - k;
  if (fx + fz <= 1) { const h00 = vertH(i, k); return h00 + (vertH(i + 1, k) - h00) * fx + (vertH(i, k + 1) - h00) * fz; }
  const h11 = vertH(i + 1, k + 1); return h11 + (vertH(i, k + 1) - h11) * (1 - fx) + (vertH(i + 1, k) - h11) * (1 - fz);
}
// Rand neben dem Belag: Trottoir (Stadt), Randstein (Rennstrecke), dann 2 m Bankett hinunter zum Gelände
export const walkW = r => r.city ? 3.2 : r.kind === 'track' ? 1.6 : 0;
const walkY = r => r.city ? .13 : r.kind === 'track' ? .12 : roadY(r);
export const SHOULDER = 2;
export function shoulderOuterY(r, top, ox, oz) { return Math.min(terrainAt(ox, oz) + .03, top); }
// Boden, wie man ihn sieht: Belag (der oberste), sonst Trottoir/Bankett, sonst Gelände
const _near = new Map();
export function H(x, z) {
  const a = RGRID.get(rk(Math.floor(x / RG), Math.floor(z / RG))) || EMPTY; _near.clear();
  let best = -1e9, side = -1e9;
  const consider = (r, s, q) => {
    const hw = r.w / 2, y = lerp(r.H[s.i], r.H[s.j], q.t);
    if (q.d < hw) { if (y + roadY(r) > best) best = y + roadY(r); return; }
    if (r.wet[s.i] || r.wet[s.j]) return;
    const e = q.d - hw, ww = walkW(r), top = y + walkY(r); let v;
    if (e < ww) v = top;
    else if (e < ww + SHOULDER) { const k = (hw + ww + SHOULDER) / q.d, ox = q.px + (x - q.px) * k, oz = q.pz + (z - q.pz) * k; v = lerp(top, shoulderOuterY(r, top, ox, oz), (e - ww) / SHOULDER); }
    else return;
    if (v > side) side = v;
  };
  for (const s of a) {
    const r = s.r, q = segQuery(s, x, z); if (q.d > r.w / 2 + 5.4) continue;
    if (!r.closed && ((s.i === 0 && q.t <= 0) || (s.j === r.n - 1 && q.t >= 1))) continue; // Strassenende
    if (q.t > 0 && q.t < 1) consider(r, s, q); // echte Projektion: zählt immer (Haarnadeln, Kreuzungen)
    const o = _near.get(r); if (!o || q.d < o.q.d) _near.set(r, { q, s });
  }
  for (const [r, { q, s }] of _near) consider(r, s, q); // Ecken: nur das nächste Stück derselben Strasse
  return best > -1e9 ? best : side > -1e9 ? side : terrainAt(x, z);
}

/* ---------- Zonen, Rampen, Plattformen ---------- */
export const ZONES = [], RAMPS = [], PLATFORMS = [];
export function addZone(x0, x1, z0, z1, kind) { ZONES.push({ x0, x1, z0, z1, kind }); }
export function surfaceAt(x, z) {
  const r = roadNear(x, z); if (r && r.e < .6) return r.r.kind === 'rail' ? 'dirt' : r.r.kind === 'gasse' ? 'paved' : r.r.kind;
  if (r && r.r.city && r.e < 3.4) return 'paved';
  for (let i = ZONES.length - 1; i >= 0; i--) { const q = ZONES[i]; if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return q.kind; }
  if (shoreDist(x, z) < 42) return 'sand';
  return 'grass';
}
export function addRamp(x, z, a, L, W, Ht) { const y = H(x, z); RAMPS.push({ x, z, y, L, W, H: Ht, s: Math.sin(a), c: Math.cos(a), a }); return y; }
export function addPlatform(x0, x1, z0, z1, y) { PLATFORMS.push({ x0, x1, z0, z1, y }); }
export function groundAt(x, z) {
  let h = H(x, z);
  for (const r of RAMPS) { const dx = x - r.x, dz = z - r.z, lz = dx * r.s + dz * r.c, lx = dx * r.c - dz * r.s; if (lz > 0 && lz < r.L && Math.abs(lx) < r.W / 2) { const v = r.y + lz / r.L * r.H; if (v > h) h = v; } }
  for (const p of PLATFORMS) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1 && p.y > h) h = p.y;
  return h;
}
export const onPlatform = (x, z) => PLATFORMS.some(p => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1);

/* ---------- Kollision ---------- */
const CG = 32, CGRID = new Map(); let qid = 1;
export const collidersAt = (x, z) => CGRID.get(rk(Math.floor(x / CG), Math.floor(z / CG))) || EMPTY;
export function addBox(cx, cz, w, d, rot = 0, h = 50) {
  const c = { t: 0, cx, cz, hx: w / 2, hz: d / 2, c: Math.cos(rot), s: Math.sin(rot), h, q: 0 };
  const R = Math.hypot(w, d) / 2; insertC(c, cx - R, cx + R, cz - R, cz + R); return c;
}
export function addCircle(x, z, r, h = 50) { const c = { t: 1, x, z, r, h, q: 0 }; insertC(c, x - r, x + r, z - r, z + r); return c; }
function insertC(c, x0, x1, z0, z1) { for (let i = Math.floor(x0 / CG); i <= Math.floor(x1 / CG); i++) for (let j = Math.floor(z0 / CG); j <= Math.floor(z1 / CG); j++) { const k = rk(i, j); let a = CGRID.get(k); if (!a) CGRID.set(k, a = []); a.push(c); } }
export function blocked(x, z, m = 0) { // für Platzierung: steht hier schon etwas?
  const a = CGRID.get(rk(Math.floor(x / CG), Math.floor(z / CG))) || EMPTY;
  for (const c of a) { if (c.t === 1) { if (Math.hypot(x - c.x, z - c.z) < c.r + m) return true; } else { const dx = x - c.cx, dz = z - c.cz, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) < c.hx + m && Math.abs(lz) < c.hz + m) return true; } }
  return false;
}
// schiebt o={x,z,y} aus Hindernissen; gibt Normale des Treffers zurück oder null
export function collide(o, r) {
  qid++; let hit = null;
  for (let i = Math.floor((o.x - r) / CG); i <= Math.floor((o.x + r) / CG); i++) for (let j = Math.floor((o.z - r) / CG); j <= Math.floor((o.z + r) / CG); j++) {
    const a = CGRID.get(rk(i, j)); if (!a) continue;
    for (const c of a) {
      if (c.q === qid) continue; c.q = qid;
      if ((o.y || 0) > c.h + (c.base || 0)) continue;
      if (c.t === 1) {
        const dx = o.x - c.x, dz = o.z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-8) { const d = Math.sqrt(d2); o.x = c.x + dx / d * rr; o.z = c.z + dz / d * rr; hit = { nx: dx / d, nz: dz / d }; }
      } else {
        const dx = o.x - c.cx, dz = o.z - c.cz, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
        const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz); let ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
        if (d2 >= r * r) continue;
        let nlx, nlz, px, pz;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); nlx = ex / d; nlz = ez / d; px = qx + nlx * r; pz = qz + nlz * r; }
        else { const pen = [c.hx + lx, c.hx - lx, c.hz + lz, c.hz - lz], m = Math.min(...pen), k = pen.indexOf(m); nlx = k === 0 ? -1 : k === 1 ? 1 : 0; nlz = k === 2 ? -1 : k === 3 ? 1 : 0; px = nlx ? nlx * (c.hx + r) : lx; pz = nlz ? nlz * (c.hz + r) : lz; }
        o.x = c.cx + px * c.c + pz * c.s; o.z = c.cz - px * c.s + pz * c.c;
        hit = { nx: nlx * c.c + nlz * c.s, nz: -nlx * c.s + nlz * c.c };
      }
    }
  }
  if (Math.abs(o.x) > BOUND || Math.abs(o.z) > BOUND) { o.x = clamp(o.x, -BOUND, BOUND); o.z = clamp(o.z, -BOUND, BOUND); hit = hit || { nx: -Math.sign(o.x) || 0, nz: 0 }; }
  return hit;
}
// Strahl von a nach b gegen hohe Kästen (für die Kamera). Gibt Anteil 0..1 zurück.
export function rayBlock(ax, az, bx, bz, y) {
  qid++; let tmin = 1; const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
  for (let i = Math.floor(x0 / CG); i <= Math.floor(x1 / CG); i++) for (let j = Math.floor(z0 / CG); j <= Math.floor(z1 / CG); j++) {
    const a = CGRID.get(rk(i, j)); if (!a) continue;
    for (const c of a) {
      if (c.q === qid || c.t !== 0 || c.h + (c.base || 0) < y) continue; c.q = qid;
      const ox = ax - c.cx, oz = az - c.cz, lx = ox * c.c - oz * c.s, lz = ox * c.s + oz * c.c, dx = bx - ax, dz = bz - az, ldx = dx * c.c - dz * c.s, ldz = dx * c.s + dz * c.c;
      let t0 = 0, t1 = 1;
      for (const [p, d, e] of [[lx, ldx, c.hx + .3], [lz, ldz, c.hz + .3]]) {
        if (Math.abs(d) < 1e-9) { if (Math.abs(p) > e) { t0 = 2; break; } continue; }
        let u = (-e - p) / d, v = (e - p) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      }
      if (t0 <= t1 && t0 < tmin) tmin = t0;
    }
  }
  return tmin;
}

/* ---------- Meshes: Gelände, Wasser, Strassen ---------- */
function terrainColor(x, z, h, ny, out) {
  const n = Math.sin(x * .05) * Math.sin(z * .043) + Math.sin(x * .013 + z * .021) * .6;
  const m2 = Math.sin(x * .0071 + 1.3) * Math.sin(z * .0083 - .4), m3 = Math.sin(x * .11 + z * .07) * Math.sin(z * .13 - x * .05);
  let r = .41 + n * .03 + m2 * .05 + m3 * .015, g = .63 + n * .05 + m2 * .03 + m3 * .02, b = .28 - m2 * .02;
  const cover = forestCover.at(x, z);
  const surf = surfaceAt(x, z);
  const edge = roadNear(x, z)?.e ?? 99;
  const meadow = Math.sin(x * .017 + z * .006) * .5 + Math.sin(z * .021 - x * .011) * .3 + Math.sin((x + z) * .043) * .2;
  if (surf === "grass") {
    r += meadow * .035; g += meadow * .055; b += meadow * .012;
  }
  if (surf === "garden") {
    r = lerp(r, .36, .28); g = lerp(g, .68, .28); b = lerp(b, .24, .28);
  }
  if (edge < 14 && surf !== "paved") {
    const dust = 1 - sstep(3, 14, edge);
    r = lerp(r, .60 + m3 * .02, dust * .46); g = lerp(g, .58 + m2 * .02, dust * .34); b = lerp(b, .34, dust * .28);
  }
  if (cover > 0) {
    const f = Math.min(.86, cover * .82);
    r = lerp(r, .29 + n * .024 + m2 * .018, f);
    g = lerp(g, .42 + n * .03 + m3 * .012, f);
    b = lerp(b, .19 + m2 * .01, f);
    if (cover > .45) {
      const litter = .5 + .5 * Math.sin(x * .12) * Math.sin(z * .09);
      r = lerp(r, .38 + litter * .05, (cover - .45) * .55);
      g = lerp(g, .34 + litter * .04, (cover - .45) * .55);
      b = lerp(b, .16, (cover - .45) * .45);
    }
  }
  const s = shoreDist(x, z);
  const sand = (k, cr = .91, cg = .82, cb = .6) => { r = lerp(r, cr, k); g = lerp(g, cg, k); b = lerp(b, cb, k); };
  if (s < 55) sand(1 - sstep(38, 55, s));
  if (h < WATER + .3) sand(1, .72, .68, .5);
  for (const q of ZONES) if (x > q.x0 - 3 && x < q.x1 + 3 && z > q.z0 - 3 && z < q.z1 + 3) {
    if (q.kind === "sand") sand(1); else if (q.kind === "dirt") sand(1, .6, .47, .3); else if (q.kind === "paved") sand(1, .62, .62, .6); else if (q.kind === "garden") sand(.5, .3, .62, .25);
  }
  const rock = Math.max(1 - sstep(.72, .86, ny), sstep(42, 60, h));
  if (rock > 0) { r = lerp(r, .52 + n * .03, rock); g = lerp(g, .52, rock); b = lerp(b, .5, rock); }
  const snow = sstep(80, 92, h) * (.6 + n * .4); if (snow > 0) { r = lerp(r, .96, snow); g = lerp(g, .97, snow); b = lerp(b, 1, snow); }
  out.setRGB(r, g, b, THREE.SRGBColorSpace);
}
function terrainDetailTex() {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = "#f1efe5"; x.fillRect(0, 0, w, h);
    noise(x, w, h, "#f1efe5", .14, 6500, 17);
    const r = rng(47);
    for (let i = 0; i < 1400; i++) {
      const px = r() * w, py = r() * h, len = 2 + r() * 8, a = r() * Math.PI * 2;
      x.strokeStyle = r() < .55 ? "rgba(64,112,48,.14)" : r() < .82 ? "rgba(139,111,74,.10)" : "rgba(255,255,255,.06)";
      x.lineWidth = .6 + r() * 1.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
    }
    for (let i = 0; i < 280; i++) {
      x.fillStyle = r() < .5 ? "rgba(82,66,48,.09)" : "rgba(58,92,42,.08)";
      const sx = r() * w, sy = r() * h, sw = 1 + r() * 2.5, sh = 1 + r() * 2.5; x.fillRect(sx, sy, sw, sh);
    }
    for (let i = 0; i < 90; i++) {
      const px = r() * w, py = r() * h, rad = 4 + r() * 10, g = x.createRadialGradient(px, py, 1, px, py, rad);
      g.addColorStop(0, r() < .5 ? "rgba(80,120,60,.08)" : "rgba(130,105,70,.08)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
  }, { repeat: true, aniso: 8 });
}
export async function buildTerrain(scene, renderer, prepared) {
  let photo = terrainMode === 'photo';
  let mat; if(photo){try{mat=prepared===undefined?await makeTerrainMaterial(renderer):await prepared;if(!mat)throw Error("Material nicht verfügbar");}catch(e){console.warn("Terrain-Fallback:",e);photo=false;terrainInfo.mode="classic-fallback";}} if(!photo)mat=new THREE.MeshLambertMaterial({vertexColors:true,map:terrainDetailTex()});
  if(!photo)terrainInfo.ready=true;
  const SEG = 34, V = SEG + 1, col = new THREE.Color(), meshes = [], idx = [];
  for (let k = 0; k < SEG; k++) for (let i = 0; i < SEG; i++) { const a = k * V + i, b = a + 1, c = a + V, d = c + 1; idx.push(a, c, b, c, d, b); }
  const makeTile=(ci,ck)=>{
    const pos = new Float32Array(V * V * 3), nrm = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2), cols = new Float32Array(V * V * 3);
    const weights = photo ? new Float32Array(V*V*4) : null, snow = photo ? new Float32Array(V*V) : null;
    for (let k = 0; k < V; k++) for (let i = 0; i < V; i++) {
      const gi = ci * SEG + i, gk = ck * SEG + k, n = k * V + i, x = HM_0 + gi * HM_C, z = HM_0 + gk * HM_C, y = vertH(gi, gk);
      const hx0 = vertH(Math.max(gi - 1, 0), gk), hx1 = vertH(Math.min(gi + 1, HM_N - 1), gk), hz0 = vertH(gi, Math.max(gk - 1, 0)), hz1 = vertH(gi, Math.min(gk + 1, HM_N - 1));
      let nx = -(hx1 - hx0) / (2 * HM_C), nz = -(hz1 - hz0) / (2 * HM_C); const l = Math.hypot(nx, 1, nz); nx /= l; nz /= l;
      pos.set([x, y, z], n * 3); nrm.set([nx, 1 / l, nz], n * 3); uv.set(photo ? [x/4,-z/4] : [x/5.5,z/5.5], n*2);
      if(photo){const w=terrainWeights({surface:surfaceAt(x,z),cover:forestCover.at(x,z),shore:shoreDist(x,z),river:riverDist(x,z),edge:roadNear(x,z)?.e??99,height:y,ny:1/l,water:WATER});weights.set(w.weights,n*4);snow[n]=w.snow;}
      else {terrainColor(x,z,y,1/l,col);cols.set([col.r,col.g,col.b],n*3);}
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if(photo){g.setAttribute('twWeights',new THREE.BufferAttribute(weights,4));g.setAttribute('twSnow',new THREE.BufferAttribute(snow,1));}else g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  };
  if(expanded&&streamingEnabled())return new TerrainStream(scene,WORLD_HALF,TILE,makeTile);
  for(let ck=0;ck<HM_TILES;ck++)for(let ci=0;ci<HM_TILES;ci++){const m=makeTile(ci,ck);scene.add(m);meshes.push(m);}
  return null;
}
export function waterNormal() {
  const t = canvasTex(128, 128, (x) => {
    const d = x.createImageData(128, 128), hgt = (i, j) => Math.sin(i / 128 * Math.PI * 6 + Math.sin(j / 128 * Math.PI * 4) * 1.5) + Math.sin(j / 128 * Math.PI * 10 + i / 128 * Math.PI * 2) * .6 + Math.sin((i + j) / 128 * Math.PI * 14) * .25;
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const dx = hgt(i + 1, j) - hgt(i - 1, j), dy = hgt(i, j + 1) - hgt(i, j - 1), k = (j * 128 + i) * 4; d.data[k] = 128 - dx * 40; d.data[k + 1] = 128 - dy * 40; d.data[k + 2] = 255; d.data[k + 3] = 255; }
    x.putImageData(d, 0, 0);
  }, { repeat: true, srgb: false });
  return t;
}
export function buildWater(scene) {
  const nm = waterNormal(); nm.repeat.set(90, 90);
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a86c4, roughness: .12, metalness: .15, transparent: true, opacity: .9, normalMap: nm, normalScale: new THREE.Vector2(.35, .35) });
  // eine grosse Wasserfläche: See, Limmat und Weiher schauen dort heraus, wo das Gelände tiefer liegt
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(expanded?5600:4000, expanded?5600:4000).rotateX(-Math.PI / 2), mat); sea.position.set(0, WATER, 0); scene.add(sea);
  return { mats: [mat], extra: mat, sea };
}
// Strassentexturen
function roadTex(kind) {
  return canvasTex(128, 256, (x, w, h) => {
    const base = { road: '#55585f', track: '#45484f', runway: '#8b8e93', dirt: '#9b7a50', plain: '#55585f', plaindirt: '#9b7a50', gasse: '#8a8580', rail: '#8d8478' }[kind];
    noise(x, w, h, base, kind.includes('dirt') ? .35 : .22, 7000, kind.length);
    if (kind === 'road' || kind === 'plain' || kind === 'track') { // Flicken, Risse und Fahrspuren
      const r = rng(kind.length * 13 + 5);
      x.fillStyle = 'rgba(0,0,0,.07)'; x.fillRect(20, 0, 26, h); x.fillRect(w - 46, 0, 26, h);
      for (let i = 0; i < 3; i++) { x.fillStyle = r() < .5 ? 'rgba(20,20,24,.16)' : 'rgba(255,255,255,.05)'; x.fillRect(12 + r() * 80, r() * h, 18 + r() * 30, 14 + r() * 40); }
      x.strokeStyle = 'rgba(25,25,28,.45)'; x.lineWidth = 1;
      for (let i = 0; i < 4; i++) { let px = 10 + r() * 108, py = r() * h; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - .5) * 14; py += 4 + r() * 8; x.lineTo(px, py); } x.stroke(); }
    }
    x.fillStyle = kind === 'road' ? 'rgba(244,244,244,.92)' : '#f4f4f4';
    if (kind === 'road') { x.fillRect(6, 0, 3, h); x.fillRect(w - 9, 0, 3, h); x.fillRect(62, 0, 4, h / 2); }
    if (kind === 'track') { x.fillRect(4, 0, 4, h); x.fillRect(w - 8, 0, 4, h); }
    if (kind === 'runway') { x.fillRect(3, 0, 3, h); x.fillRect(w - 6, 0, 3, h); x.fillRect(60, 0, 8, h * .4); }
    if (kind === 'dirt') { x.fillStyle = 'rgba(70,45,20,.25)'; x.fillRect(28, 0, 14, h); x.fillRect(86, 0, 14, h); }
    if (kind === 'gasse') { x.strokeStyle = 'rgba(40,35,30,.35)'; x.lineWidth = 2; for (let j = 0; j < h; j += 10) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); for (let i = (j / 10 % 2) * 6; i < w; i += 12) { x.beginPath(); x.moveTo(i, j); x.lineTo(i, j + 10); x.stroke(); } } }
    if (kind === 'rail') { x.fillStyle = '#5c4a3a'; for (let j = 4; j < h; j += 16) x.fillRect(14, j, 100, 7); x.fillStyle = '#9aa0a8'; x.fillRect(36, 0, 6, h); x.fillRect(86, 0, 6, h); x.fillStyle = '#5f646b'; x.fillRect(41, 0, 1, h); x.fillRect(91, 0, 1, h); }
  }, { repeat: true, aniso: 8 });
}
// Same intersection disks for asphalt and ground-overlay clearance.
const junctionPatches = () => {
  const pts=[];
  for(const j of JUNC){const A=j.a,Bq=j.b,px=j.x,pz=j.z;if(pts.some(p=>Math.hypot(p.x-px,p.z-pz)<8))continue;
    const pa=posAt(A,j.sa),pb=posAt(Bq,j.sb),rail=A.kind==='rail'||Bq.kind==='rail';
    pts.push({j,x:px,z:pz,w:Math.hypot(A.w,Bq.w)/2+1,dirt:A.kind==='dirt'&&Bq.kind==='dirt',rail,y:Math.max(pa.y+roadY(A),pb.y+roadY(Bq))-.015});
  }return pts;
};
let clearanceMasks;
const groundClearance=()=>clearanceMasks??=(roadMasks(ROADS,junctionPatches()));
// Builder geometry is already in world coordinates, non-indexed, with UV and colour.
export function clipPavedGround(geo){
  const attrs=Object.entries(geo.attributes),pos=geo.attributes.position;
  const rest=attrs.filter(([k])=>k!=='position');
  const vertices=Array.from({length:pos.count},(_,i)=>[pos.getX(i),pos.getZ(i),pos.getY(i),...rest.flatMap(([,a])=>Array.from(a.array.subarray(i*a.itemSize,(i+1)*a.itemSize)))]);
  const indices=geo.index?.array??Array.from({length:pos.count},(_,i)=>i);
  const out=clippedTriangles(vertices,indices,groundClearance());
  geo.setAttribute('position',new THREE.Float32BufferAttribute(out.flatMap(v=>[v[0],v[2],v[1]]),3));
  let off=3;for(const [k,a] of rest){const n=a.itemSize;geo.setAttribute(k,new THREE.BufferAttribute(new a.array.constructor(out.flatMap(v=>v.slice(off,off+n))),n,a.normalized));off+=n;}
  geo.setIndex(null);geo.boundingBox=null;geo.boundingSphere=null;
  return out.length>0;
}
function trimRoadOverlay(o,attribute,size){
  const vertices=Array.from({length:o.p.length/3},(_,i)=>[o.p[i*3],o.p[i*3+2],o.p[i*3+1],...o[attribute].slice(i*size,(i+1)*size)]);
  const out=clippedTriangles(vertices,o.i,groundClearance());
  o.p=out.flatMap(v=>[v[0],v[2],v[1]]);o[attribute]=out.flatMap(v=>v.slice(3));o.i=out.map((_,i)=>i);
}
const _sc = new THREE.Color(), _grav = new THREE.Color(0x8d8478);
export function buildRoads(scene, B) {
  const mats = {}, byKind = {}, side = { p: [], u: [], i: [] }, skirt = { p: [], i: [], c: [] };
  const mk = k => { if(mats[k])return mats[k]; const base=new THREE.MeshLambertMaterial({ map: roadTex(k), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); return mats[k]=k==='gasse'?patchWet(urbanSurface(base,'paving','direct'),'paving','direct'):['road','track','runway','plain'].includes(k)?patchWet(urbanSurface(base,'asphalt','road'),'asphalt','road'):base; };
  ROADS.forEach((r, ri) => {
    const n = r.n, segs = r.closed ? n : n - 1, pos = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const k = i % n, rx = -r.TZ[k], rz = r.TX[k], hw = r.w / 2, y = r.H[k] + roadY(r), v = (i < n ? r.D[k] : r.len) / (r.w * 2);
      pos.push(r.X[k] - rx * hw, y, r.Z[k] - rz * hw, r.X[k] + rx * hw, y, r.Z[k] + rz * hw); uv.push(0, v, 1, v);
      if (i < segs) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if(expanded&&streamingEnabled()){const mesh=new THREE.Mesh(g,mk(r.kind));mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;g.computeBoundingSphere();scene.add(mesh);}else (byKind[r.kind] = byKind[r.kind] || []).push(g);
    // Bankett: schräger Streifen vom Rand (Belag/Trottoir/Randstein) hinunter zum Gelände
    for (const sd of [-1, 1]) for (let i = 0; i < segs; i++) {
      const k = i, k2 = (i + 1) % n; if (r.wet[k] || r.wet[k2]) continue;
      const ww = walkW(r), o1 = (r.w / 2 + ww) * sd, o2 = (r.w / 2 + ww + SHOULDER) * sd;
      const P = (kk, o) => [r.X[kk] - r.TZ[kk] * o, r.Z[kk] + r.TX[kk] * o];
      const a1 = P(k, o1), b1 = P(k2, o1), a2 = P(k, o2), b2 = P(k2, o2);
      if (onOtherRoad(a1[0], a1[1], r, .3) || onOtherRoad(b1[0], b1[1], r, .3) || onOtherRoad(a2[0], a2[1], r, .3) || onOtherRoad(b2[0], b2[1], r, .3)) continue;
      const ta = r.H[k] + walkY(r), tb = r.H[k2] + walkY(r), base = skirt.p.length / 3;
      skirt.p.push(a1[0], ta, a1[1], b1[0], tb, b1[1], a2[0], shoulderOuterY(r, ta, a2[0], a2[1]), a2[1], b2[0], shoulderOuterY(r, tb, b2[0], b2[1]), b2[1]);
      for (const [px, pz, py, inner] of [[a1[0], a1[1], ta, 1], [b1[0], b1[1], tb, 1], [a2[0], a2[1], ta, 0], [b2[0], b2[1], tb, 0]]) { terrainColor(px, pz, py, 1, _sc); if (inner) _sc.lerp(_grav, r.city ? 0 : .45); skirt.c.push(_sc.r, _sc.g, _sc.b); }
      skirt.i.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    // Trottoirs in der Stadt
    if (r.city) for (const sd of [-1, 1]) {
      const yo = .13 + (ri % 4) * .006;
      for (let i = 0; i < segs; i++) {
        const k = i, k2 = (i + 1) % n; if (r.wet[k] || r.wet[k2]) continue;
        const o1 = r.w / 2, o2 = r.w / 2 + 3.2, pt = (kk, o) => [r.X[kk] - r.TZ[kk] * o * sd, r.Z[kk] + r.TX[kk] * o * sd];
        const a1 = pt(k, o1), a2 = pt(k, o2), b1 = pt(k2, o1), b2 = pt(k2, o2);
        if (onOtherRoad(a2[0], a2[1], r, .3) || onOtherRoad(b2[0], b2[1], r, .3) || onOtherRoad(a1[0], a1[1], r, .3) || onOtherRoad(b1[0], b1[1], r, .3)) continue;
        const base = side.p.length / 3, ya = r.H[k] + yo, yb = r.H[k2] + yo;
        side.p.push(a1[0], ya, a1[1], a2[0], ya, a2[1], b1[0], yb, b1[1], b2[0], yb, b2[1]);
        side.u.push(a1[0] / 3, a1[1] / 3, a2[0] / 3, a2[1] / 3, b1[0] / 3, b1[1] / 3, b2[0] / 3, b2[1] / 3);
        sd > 0 ? side.i.push(base, base + 1, base + 2, base + 1, base + 3, base + 2) : side.i.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
    // Brücken über Limmat und See
    if (r.kind !== 'track') for (let i = 0; i < n; i++) {
      if (!r.wet[i]) continue;
      const x = r.X[i], z = r.Z[i], y = r.H[i], ry = Math.atan2(r.TX[i], r.TZ[i]), rail = r.kind === 'rail';
      B.box('solid', x, y - 1.3, z, r.w + 1.6, 1.3, 4.3, rail ? 0x6b6f76 : 0xb9b2a5, ry);
      for (const sd of [-1, 1]) {
        const px = x - r.TZ[i] * (r.w / 2 + .5) * sd, pz = z + r.TX[i] * (r.w / 2 + .5) * sd;
        if (onOtherRoad(px, pz, r, 2)) continue; // kein Geländer quer über eine einmündende Strasse
        B.box('solid', px, y - .1, pz, .5, rail ? .6 : 1.1, 4.3, rail ? 0x495057 : 0xd8d2c4, ry);
        const c = addBox(px, pz, .6, 4.3, ry, 1.3); c.base = y - .2;
      }
      if (i % 4 === 0) for (const sd of [-1, 1]) { const px = x - r.TZ[i] * r.w / 3 * sd, pz = z + r.TX[i] * r.w / 3 * sd; B.box('solid', px, -4, pz, 1.4, y + 2.7, 1.4, 0xa8a196, ry); }
    }
    // Rennstrecken-Randsteine
    if (r.kind === 'track') {
      const p2 = [], u2 = [], i2 = [];
      for (const sd of [-1, 1]) {
        const base = p2.length / 3;
        for (let i = 0; i <= segs; i++) {
          const k = i % n, rx = -r.TZ[k], rz = r.TX[k], o1 = r.w / 2 - .1, o2 = r.w / 2 + 1.6, y = r.H[k] + .12, v = (i < n ? r.D[k] : r.len) / 4;
          p2.push(r.X[k] + rx * o1 * sd, y, r.Z[k] + rz * o1 * sd, r.X[k] + rx * o2 * sd, y, r.Z[k] + rz * o2 * sd); u2.push(0, v, 1, v);
          if (i < segs) { const a = base + i * 2; sd > 0 ? i2.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : i2.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        }
      }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); g2.setIndex(i2); g2.computeVertexNormals();
      const curbM = new THREE.MeshLambertMaterial({ map: canvasTex(16, 64, (x) => { x.fillStyle = '#e03131'; x.fillRect(0, 0, 16, 32); x.fillStyle = '#fff'; x.fillRect(0, 32, 16, 32); }, { repeat: true }), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
      const cm = new THREE.Mesh(g2, curbM); cm.receiveShadow = true; scene.add(cm);
    }
    // P8: roadside guardrails at mountain-road drop-offs; visual only, outside carriageway.
    if(new URLSearchParams(location.search).get('p8')!=='off'&&!r.city&&r.kind==='road'&&r.id==='berg')for(let s=14;s<r.len-12;s+=4){
      const a=posAt(r,s),b=posAt(r,s+4);
      for(const sd of [-1,1]){
        const off=r.w/2+2.15,ax=a.x-a.tz*off*sd,az=a.z+a.tx*off*sd,bx=b.x-b.tz*off*sd,bz=b.z+b.tx*off*sd;
        const ay=H(ax,az),by=H(bx,bz),x=(ax+bx)/2,z=(az+bz)/2,y=(ay+by)/2;
        if(y<WATER+1||Math.abs(ay-by)>1.6||onOtherRoad(x,z,r,2)||blocked(x,z,.65)||blocked(ax,az,.45)||blocked(bx,bz,.45))continue;
        const outside=H(x-a.tz*sd*4,z+a.tx*sd*4);if(y-outside<.65)continue;
        const len=Math.hypot(bx-ax,bz-az),ry=Math.atan2(bx-ax,bz-az);if(len<.2)continue;
        B.add('solid',TPL.boxc,{x,y:y+.66,z,sx:.15,sy:.30,sz:len+.06,ry,rx:-Math.atan2(by-ay,len),c:0xb5b9b9});
        B.box('solid',ax,ay,az,.12,.83,.16,0x727a7c,ry);
      }
    }
    // Leitpfosten auf dem Land
    if (r.posts && r.kind === 'road' && !r.city) for (let i = 0; i < n; i += 10) {
      const x = r.X[i], z = r.Z[i]; if (r.wet[i] || (Math.abs(x) < 440 && Math.abs(z) < 440)) continue;
      for (const sd of [-1, 1]) { const px = x - r.TZ[i] * (r.w / 2 + 1.3) * sd, pz = z + r.TX[i] * (r.w / 2 + 1.3) * sd; if (onOtherRoad(px, pz, r, 1)) continue; const y = H(px, pz); B.box('solid', px, y, pz, .18, 1, .18, 0xf4f4f4); B.box('solid', px, y + .7, pz, .19, .12, .19, 0x222222); }
    }
  });
  trimRoadOverlay(side,'u',2); trimRoadOverlay(skirt,'c',3);
  for (const k in byKind) { const m = new THREE.Mesh(mergeGeometries(byKind[k]), mk(k)); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(skirt.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(skirt.c, 3)); g.setIndex(skirt.i); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); }
  if (side.p.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(side.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(side.u, 2)); g.setIndex(side.i); g.computeVertexNormals();
    const t = canvasTex(128, 128, (x, w, h) => { noise(x, w, h, '#cfcac0', .16, 1600, 5); x.strokeStyle = 'rgba(70,70,70,.25)'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 32); x.lineTo(w, i * 32); x.stroke(); x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, h); x.stroke(); } }, { repeat: true });
    const m = new THREE.Mesh(g, urbanSurface(new THREE.MeshLambertMaterial({ map: t }),'paving','direct')); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  }
  // Kreuzungen: Asphalt darüber, Zebrastreifen in der Stadt, Schienen über Bahnübergängen
  const pts = junctionPatches(), zg = [];
  for (const p of pts) {
    const j=p.j, A=j.a, Bq=j.b, px=p.x, pz=p.z, pa=posAt(A,j.sa), pb=posAt(Bq,j.sb), y=p.y;
    const rail = A.kind === 'rail' ? A : Bq.kind === 'rail' ? Bq : null, other = rail === A ? Bq : A;
    if (rail && other.kind !== 'rail') { // Schienen liegen sichtbar im Asphalt
      const pr = rail === A ? pa : pb, L = other.w + 4, ry = Math.atan2(pr.tx, pr.tz);
      for (const o of [-1.37, 1.37]) B.box('solid', px - pr.tz * o, y + .02, pz + pr.tx * o, .14, .04, L, 0x9aa0a8, ry);
    }
    if (A.city && Bq.city && A.kind === 'road' && Bq.kind === 'road') for (const [R1, s1, R2] of [[A, j.sa, Bq], [Bq, j.sb, A]]) for (const dir of [-1, 1]) {
      const p = posAt(R1, s1 + dir * (R2.w / 2 + 2.6)); if (!R1.closed && (s1 + dir * (R2.w / 2 + 2.6) < 0 || s1 + dir * (R2.w / 2 + 2.6) > R1.len)) continue;
      if (onOtherRoad(p.x, p.z, R1, -1.5) && Math.hypot(p.x - px, p.z - pz) > R2.w) continue;
      const gq = new THREE.PlaneGeometry(R1.w - 1, 3).rotateX(-Math.PI / 2).rotateY(Math.atan2(p.tx, p.tz)); gq.translate(p.x, p.y + roadY(R1) + .06, p.z); zg.push(gq);
    }
  }
  const pg = { a: [], d: [] };
  for (const p of pts) { if (p.w > 20) continue; const g = new THREE.CircleGeometry(p.w, 20).rotateX(-Math.PI / 2).translate(p.x, p.y + .02, p.z); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .9, uv.getY(i) * 1.7); (p.dirt ? pg.d : pg.a).push(g); }
  const pm = patchWet(urbanSurface(new THREE.MeshLambertMaterial({ map: roadTex('plain'), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -5 }),'asphalt','road'),'asphalt','road');
  if (pg.a.length) { const m = new THREE.Mesh(mergeGeometries(pg.a), pm); m.receiveShadow = true; scene.add(m); }
  if (pg.d.length) { const m = new THREE.Mesh(mergeGeometries(pg.d), new THREE.MeshLambertMaterial({map:roadTex('plaindirt'),polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-5})); scene.add(m); }
  const zt = canvasTex(64, 16, (x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,0)' : '#f2f2f2'; x.fillRect(i * 8, 0, 8, 16); } });
  if (zg.length) { const zm = new THREE.Mesh(mergeGeometries(zg), new THREE.MeshLambertMaterial({ map: zt, transparent: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 })); scene.add(zm); }
  return pts;
}
