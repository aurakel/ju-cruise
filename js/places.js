// Stadt und Ausflugsziele
import * as THREE from 'three';
import { TPL, GFX, rng, lerp, signAtlas, canvasTex, noise, nextFrame } from './util.js';
import { BASE, clipPavedGround, rectNearRoad, road, ROADS, posAt, onOtherRoad, H, Hb, addBox, addCircle, addZone, addRamp, addPlatform, addFlat, roadNear, blocked, shoreZ, shoreDist, riverDist, RIVER, WATER, SUMMIT_H, collidersAt, surfaceAt, forestCover } from './world.js';
import { DISTRICTS,districtStyle } from './greater-zurich.js';
import { expanded } from './world.js';
import { urbanEnabled, urbanSurface } from './urban-material.js';
import { urbanPanels } from './urban-detail.js';
import { planForest } from './forest-plan.js';
import { carIntoBuilder } from './car.js';
import { livingEnabled } from './living-plan.js';

export const PLACES = {}, AREAS = {}, ANIM = [], SLALOM = {}, PEOPLE_SPOTS = {}, LAMPS = [];
export const LIVING_ANCHORS={flags:[],conveyors:[]};
const P = (id, name, von, zu, x, z, col, extra = {}) => (PLACES[id] = { id, name, von, zu, x, z, col, ...extra });
const SHOPS = [['BLUMEN', '#f783ac', '#fff'], ['SPIELZEUG', '#ffd43b', '#1d2340'], ['BÜCHER', '#5c7cfa', '#fff'], ['CAFÉ', '#8d5a3b', '#fff'], ['SCHUHE', '#20c997', '#fff'], ['OBST', '#51cf66', '#fff'], ['FRISEUR', '#cc5de8', '#fff'], ['APOTHEKE', '#2f9e44', '#fff'], ['MUSIK', '#1d2340', '#ffd43b'], ['SPORT', '#f03e3e', '#fff'], ['KIOSK', '#fd7e14', '#fff'], ['FAHRRAD', '#15aabf', '#fff'], ['POST', '#ffd43b', '#1d2340'], ['BANK', '#495057', '#fff'], ['MODE', '#e64980', '#fff'], ['TIERE', '#94d82d', '#1d2340']];
const PSIGNS = [['WERKSTATT', '#ffc928', '#1d2340'], ['TANKSTELLE', '#fff', '#1f6feb'], ['WASCHANLAGE', '#e3fafc', '#0b7285'], ['BÄCKEREI', '#fff3bf', '#c92a2a'], ['EISDIELE', '#fff', '#e64980'], ['RATHAUS', '#f8f0e3', '#5c3b1e'], ['POLIZEI', '#1c3faa', '#fff'], ['FEUERWEHR', '#e03131', '#fff'], ['SCHULE', '#ffd43b', '#1d2340'], ['KINO', '#1d2340', '#ffd43b'], ['PIZZERIA', '#2b8a3e', '#fff'], ['SUPERMARKT', '#f03e3e', '#fff'], ['STADTPARK', '#d3f9d8', '#2b8a3e'], ['AUSSICHTSPUNKT', '#fff', '#2b8a3e'], ['HAFEN', '#1d2340', '#fff'], ['LEUCHTTURM', '#fff', '#c92a2a'], ['STRANDBAR', '#ffe066', '#e8590c'], ['RENNSTRECKE', '#111', '#fff'], ['STUNT-PARK', '#f08c00', '#fff'], ['BAUERNHOF', '#8d5a3b', '#fff'], ['FLUGPLATZ', '#e7f5ff', '#1864ab'], ['CAMPINGPLATZ', '#2b8a3e', '#fff'], ['FREIZEITPARK', '#cc5de8', '#fff'], ['START · ZIEL', '#ffc928', '#1d2340'], ['ZIEL', '#111', '#fff'], ['HAUPTBAHNHOF', '#1d2340', '#fff'], ['HOCHSCHULE', '#f1eadb', '#3a4a5a'], ['OPERNHAUS', '#f8f0e3', '#7a1f2b'], ['ZOO', '#2f9e44', '#fff'], ['KIESWERK', '#f08c00', '#1d2340'], ['SCHOGGIFABRIK', '#5c3b1e', '#ffe8cc'], ['GASTHOF', '#fff3bf', '#5c3b1e'], ['STADION', '#1f6feb', '#fff']];
export let shopAtlas, placeAtlas;
let B, R;
const treeAnchors = [];
export let forestStats = {enabled:false,added:0,counts:{}};
const PS = Object.fromEntries(PSIGNS.map((s, i) => [s[0], i]));

/* ---------- kleine Helfer ---------- */
const S = 'solid';
const box = (x, y, z, w, h, d, c, ry = 0, k = S, ex) => B.box(k, x, y, z, w, h, d, c, ry, ex);
const cyl = (x, y, z, r, h, c, k = S, t = 'cyl') => B.add(k, TPL[t], { x, y, z, sx: r * 2, sy: h, sz: r * 2, c });
const cone = (x, y, z, r, h, c, k = S) => B.add(k, TPL.cone, { x, y, z, sx: r * 2, sy: h, sz: r * 2, c });
const ball = (x, y, z, r, c, k = S, sy = 1) => B.add(k, TPL.sphere, { x, y, z, sx: r * 2, sy: r * 2 * sy, sz: r * 2, c });
const rock = (x, y, z, r, c, sy = 1) => B.nature('rock', x, z, () => B.add(S, TPL.ico1, { x, y, z, sx: r * 2, sy: r * 2 * sy, sz: r * 2, c, ry: R()() * 6 }));
// Laubkrone: gross = fein unterteilt (bei guter Grafik), klein = einfache, aber weich schattierte Kugel
const near = (x, z) => Math.abs(x) < 640 && Math.abs(z) < 640;
const leaf = (x, y, z, r, c, sy = 1, big = false) => B.add(S, big && (GFX.lvl > 1 || GFX.lvl && near(x, z)) ? (GFX.lvl > 1 && Math.abs(x) < 470 && Math.abs(z) < 470 ? TPL.crownHi : R()() < .5 ? TPL.crown : TPL.crown2) : (R()() < .5 ? TPL.crownLo : TPL.crownLo2), { x, y, z, sx: r * 2, sy: r * 2 * sy, sz: r * 2, c, ry: R()() * 6.28 });
const quad = (k, x, y, z, w, h, ry, c = 0xffffff, uv) => B.add(k, TPL.plane, { x, y, z, sx: w, sy: h, ry, c, uv });
const flatq = (k, x, y, z, w, d, c, ry = 0, uvs) => B.add(k, TPL.ground, { x, y, z, sx: w, sz: d, ry, c, uvs, ...(k==='tiles'?{clipGround:clipPavedGround}:{}) });
const frame = (x, z, ry) => { const s = Math.sin(ry), c = Math.cos(ry); return (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c]; };
const solid = (x, z, w, d, ry, h, gy = H(x, z)) => { const c = addBox(x, z, w, d, ry, h); c.base = gy; return c; };
function psign(name, x, y, z, w, ry, board = 0x1d2340) {
  const uv = placeAtlas.uv(PS[name]), F = frame(x, z, ry), [bx, bz] = F(0, -.13);
  box(bx, y - w / 8 - .2, bz, w + .4, w / 4 + .4, .22, board, ry);
  quad('psigns', x, y, z, w, w / 4, ry, 0xffffff, uv);
}
function shopSign(i, x, y, z, w, ry) { quad('signs', x, y, z, w, w / 4, ry, 0xffffff, shopAtlas.uv(i % SHOPS.length)); }
export function tree(x, z, type = 'rund', s = 1, col = true) {
  treeAnchors.push({x,z});
  return B.nature(type, x, z, () => treeParts(x, z, type, s, col));
}
function treeParts(x, z, type, s, col) {
  const y = H(x, z), r = R();
  if (type === 'palme') {
    let px = x, py = y, pz = z; const lean = r() * 6.28, n = 6;
    for (let i = 0; i < n; i++) { cyl(px, py, pz, .22 - i * .015, 1.3 * s, 0x8d6e4a, S, 'trunk'); py += 1.25 * s; px += Math.cos(lean) * .25 * i * .2; pz += Math.sin(lean) * .25 * i * .2; }
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; B.add(S, TPL.boxc, { x: px + Math.cos(a) * 1.4 * s, y: py - .3 * s, z: pz + Math.sin(a) * 1.4 * s, sx: .7 * s, sy: .08, sz: 3.2 * s, ry: Math.PI / 2 - a, rx: .45, c: i % 2 ? 0x2f9e44 : 0x37b24d }); }
    leaf(px, py, pz, .4 * s, 0x6b4f2a);
  } else if (type === 'tanne') {
    cyl(x, y, z, .25 * s, 1.6 * s, 0x5c3a22, S, 'trunkT'); const nt = GFX.lvl > 1 ? 4 : 3, ft = GFX.lvl > 1 || GFX.lvl && near(x, z) ? TPL.fir : TPL.firLo, tc = [0x1b6136, 0x1e6b3a, 0x237a43, 0x2b8a4e];
    for (let i = 0; i < nt; i++) { const f = i / (nt - 1), w = (2.25 - f * 1.55) * s * 2; B.add(S, ft, { x, y: y + (1.1 + f * 4.3) * s, z, sx: w, sy: (2.7 - f * .6) * s, sz: w, ry: i * 1.3 + r(), c: tc[i + 4 - nt] }); }
  } else if (type === 'busch') { leaf(x, y + .5 * s, z, 1.1 * s, [0x3c9a4a, 0x4cab52, 0x2f8f3f][Math.floor(r() * 3)], .7); return; }
  else {
    if (r() < .18) { // Birke: weisser Stamm, hellgrüne schmale Krone
      const t = s * (.9 + r() * .3); cyl(x, y, z, .17 * t, 3.4 * t, 0xe9ecef, S, 'trunkT');
      const g = [0x8cc152, 0x9ccc65, 0x7cb342][Math.floor(r() * 3)]; leaf(x, y + 4 * t, z, 1.25 * t, g, 1.6, true); leaf(x + .4 * t, y + 3.2 * t, z - .3 * t, .9 * t, g, 1.3);
    } else {
      const t = s * (.85 + r() * .35); cyl(x, y, z, .24 * t, 2.6 * t, [0x7a5232, 0x6b4a2e, 0x5c4033][Math.floor(r() * 3)], S, 'trunkT');
      const g = [0x3fa34d, 0x4cb35a, 0x2f9e44, 0x5cb85c, 0x3d8b3d, 0x6aa84f, 0x4e9a3a, 0x2e7d32][Math.floor(r() * 8)], g2 = new THREE.Color(g).offsetHSL((r() - .5) * .03, 0, (r() - .5) * .08).getHex();
      leaf(x, y + 3.5 * t, z, 1.95 * t, g, 1, true); leaf(x + .75 * t, y + 2.9 * t, z + .4 * t, 1.3 * t, g2); leaf(x - .65 * t, y + 3.05 * t, z - .5 * t, 1.4 * t, g2); if (GFX.lvl > 1) leaf(x + .1 * t, y + 4.4 * t, z - .2 * t, 1.1 * t, g2);
    }
  }
  if (col) addCircle(x, z, .45 * s, 6 * s).base = y;
}
// Nachtfenster: 4 x 4 Fenster pro Textur, etwa die Hälfte ist beleuchtet
function facadeNight(kind) {
  return canvasTex(256, 256, (x) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); const r = rng(kind.length * 31 + 7), cols = ['#ffcf6e', '#ffe2a3', '#fff1d0', '#ffd88f', '#bcd6ff'];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const ox = i * 64, oy = j * 64, k = 64 / 128;
      if (kind === 'fc') { x.fillStyle = '#fff0c8'; x.fillRect(ox + 14 * k, oy + 20 * k, 100 * k, 104 * k); continue; }
      if (kind === 'fb') { for (let c = 0; c < 4; c++) if (r() < .3) { x.fillStyle = r() < .7 ? '#e8f1ff' : '#fff1d0'; x.fillRect(ox + (c * 32 + 2) * k, oy + 22 * k, 28 * k, 96 * k); } continue; }
      if (r() > .5) continue;
      const shut = kind === 'fs', wx = shut ? 40 : 30, ww = shut ? 48 : 68;
      x.fillStyle = cols[Math.floor(r() * cols.length)]; x.fillRect(ox + wx * k, oy + 23 * k, ww * k, 76 * k);
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(ox + (wx + ww / 2 - 2) * k, oy + 23 * k, 4 * k, 76 * k); x.fillRect(ox + wx * k, oy + 50 * k, ww * k, 4 * k);
      if (r() < .4) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(ox + wx * k, oy + 23 * k, ww * k * .3, 76 * k); }
    }
  }, { repeat: true });
}
// Fassaden-Texturen: eine Kachel = ein Fenster und ein Stockwerk (3,4 m x 3,3 m)
function facadeTex(kind) {
  return canvasTex(128, 128, (x, w, h) => {
    noise(x, w, h, '#ffffff', .1, 900, kind.length + 3);
    if (kind === 'fb') { // Büro: Glasbänder
      const g = x.createLinearGradient(0, 18, 0, 118); g.addColorStop(0, '#4e6f8f'); g.addColorStop(1, '#8fb3d1'); x.fillStyle = g; x.fillRect(0, 22, w, 96);
      x.fillStyle = '#2b3440'; for (let i = 0; i <= 4; i++) x.fillRect(i * 32 - 2, 22, 4, 96); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(6, 26, 20, 40);
      return;
    }
    if (kind === 'fc') { // Laden: grosses Schaufenster
      x.fillStyle = '#3d4a56'; x.fillRect(8, 14, 112, 110); const g = x.createLinearGradient(0, 18, 0, 124); g.addColorStop(0, '#9cc3e0'); g.addColorStop(1, '#5d7d99'); x.fillStyle = g; x.fillRect(14, 20, 100, 104);
      const r = rng(kind.length); for (let i = 0; i < 5; i++) { x.fillStyle = ['#e03131', '#ffd43b', '#4dabf7', '#51cf66', '#f783ac'][i]; x.fillRect(20 + i * 19, 92 - r() * 20, 14, 32); }
      x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(20, 24, 26, 50); return;
    }
    // Fenster mit Rahmen und Sims, bei 'fs' mit grünen Fensterläden (Altstadt)
    const shut = kind === 'fs', wx = shut ? 40 : 30, ww = shut ? 48 : 68;
    x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(wx - 3, 101, ww + 6, 6);
    x.fillStyle = '#f4f1ea'; x.fillRect(wx - 5, 18, ww + 10, 86);
    const g = x.createLinearGradient(0, 22, 0, 100); g.addColorStop(0, '#2c3e50'); g.addColorStop(1, '#52708c'); x.fillStyle = g; x.fillRect(wx, 23, ww, 76);
    x.fillStyle = '#f4f1ea'; x.fillRect(wx + ww / 2 - 2, 23, 4, 76); x.fillRect(wx, 50, ww, 4);
    x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(wx + 4, 27, ww / 2 - 9, 20);
    if (shut) { x.fillStyle = '#2f7d4f'; x.fillRect(wx - 22, 20, 18, 82); x.fillRect(wx + ww + 4, 20, 18, 82); x.fillStyle = 'rgba(0,0,0,.25)'; for (let j = 26; j < 100; j += 7) { x.fillRect(wx - 20, j, 14, 2); x.fillRect(wx + ww + 6, j, 14, 2); } }
  }, { repeat: true, aniso: 4 });
}
export function facadeMats() {
  const m = {}; for (const k of ['fa', 'fs', 'fb', 'fc','faBrick','fbBrick']) { const kind=k.slice(0,2), em = facadeNight(kind); em.repeat.set(.25, .25); m[k] = urbanSurface(new THREE.MeshLambertMaterial({ vertexColors: true, map: facadeTex(kind), emissive: 0xffffff, emissiveMap: em, emissiveIntensity: 0 }),k.endsWith('Brick')?'brick':kind==='fb'?'concrete':'plaster','facade'); }
  return m;
}
export const FOOT = []; // Grundrisse für die Karte
// Gebäude mit Fassaden; Vorderseite zeigt in lokale +z-Richtung
function building(x, z, w, d, h, ry, o = {}) {
  const gy = o.gy ?? H(x, z) + .1, c = o.c ?? 0xe9e1d0, F = frame(x, z, ry), r = R();
  const base = gy - 1.5, wallKey=urbanEnabled?(o.st==='ind'?'urbanBrick':'urbanWall'):S; box(x, base, z, w, h + 1.5, d, c, ry,wallKey); solid(x, z, w, d, ry, h, gy);
  const fac = o.fac || (o.style === 'office' ? 'fb' : 'fa'), fl = Math.max(1, Math.floor((h - .5) / 3.3)), shop = o.shop !== undefined && o.shop !== false;
  for (const [sx, sz, len, a] of [[0, d / 2, w, 0], [0, -d / 2, w, Math.PI], [w / 2, 0, d, Math.PI / 2], [-w / 2, 0, d, -Math.PI / 2]]) {
    const nx = Math.sin(a), nz = Math.cos(a), bays = Math.max(1, Math.round(len / 3.4)), front = a === 0;
    const f0 = front && (shop || !o.noDoor) ? 1 : 0, nf = fl - f0; if (len < 3) continue;
    const [px, pz] = F(sx + nx * .05, sz + nz * .05);
    const fk=urbanEnabled&&o.st==='ind'&&(fac==='fa'||fac==='fb')?fac+'Brick':fac;
    const panel=(kind,bottom,span,count,rows,door=false)=>{if(urbanEnabled&&rows>0)urbanPanels.push({x:px,z:pz,ry,a,fac:kind,bottom,len:span,bays:count,nf:rows,door});};
    if(nf>0)panel(fac,gy+.2+f0*3.3,len-.3,bays,nf);
    if (nf > 0) B.add(fk, TPL.plane, { x: px, y: gy + .2 + (f0 + nf / 2) * 3.3, z: pz, sx: len - .3, sy: nf * 3.3, ry: ry + a, c, uvs: [fac === 'fb' ? len / 6.8 : bays, nf] });
    if(front&&shop)panel('fc',gy+.2,len-.6,Math.max(1,Math.round(len/4.5)),1);
    if (front && shop) B.add('fc', TPL.plane, { x: px, y: gy + .2 + 1.65, z: pz, sx: len - .6, sy: 3.3, ry: ry + a, c: 0xffffff, uvs: [Math.max(1, Math.round(len / 4.5)), 1] });
    else if (front && f0) { // Erdgeschoss mit Tür
      if(bays>1)panel(fac,gy+.2,len-.3,bays,1,true);
      if (bays > 1) B.add(fk, TPL.plane, { x: px, y: gy + .2 + 1.65, z: pz, sx: len - .3, sy: 3.3, ry: ry + a, c, uvs: [bays, 1] });
      const [dx, dz] = F(0, d / 2 + .07), [ex, ez] = F(0, d / 2 + .1), [hx2, hz2] = F(.5, d / 2 + .22), [tx, tz] = F(0, d / 2 + .45);
      box(dx, gy, dz, 2, 2.85, .2, 0xe9e4da, ry); box(ex, gy + .12, ez, 1.45, 2.42, .18, o.dc ?? 0x5c3b1e, ry); // Rahmen, Tür, Griff
      box(tx, gy - .1, tz, 2.3, .22, .7, 0xbfbab0, ry);
    }
  }
  box(x, gy - .4, z, w + .2, .95, d + .2, 0x9a948a, ry); // Sockel
  if (fl > 1 && o.roof !== 'none') box(x, gy + 3.45, z, w + .22, .2, d + .22, 0xf1ede6, ry); // Gesims über dem Erdgeschoss
  if (o.balc && fl > 2 && !shop && GFX.lvl) { // Balkone an der Strassenseite
    const nb = Math.max(1, Math.floor(w / 5.5)), sp = w / nb;
    for (let f = 1; f < fl; f++) for (let i = 0; i < nb; i++) {
      const lx = -w / 2 + sp * (i + .5), [bx, bz] = F(lx, d / 2 + .6), [gx, gz] = F(lx, d / 2 + 1.17), yy = gy + .2 + f * 3.3;
      B.add(S, TPL.rbox, { x: bx, y: yy - .14, z: bz, sx: Math.min(3.4, sp - .6), sy: .16, sz: 1.25, ry, c: 0xe9ecef });
      box(gx, yy + .02, gz, Math.min(3.4, sp - .6), .95, .05, o.balc, ry, 'glass');
    }
  }
  if (shop) {
    const [ax, az] = F(0, d / 2 + .9); B.add(S, TPL.boxc, { x: ax, y: gy + 3.35, z: az, sx: w - 1.2, sy: .12, sz: 1.9, ry, rx: .32, c: o.aw ?? [0xe03131, 0x1f6feb, 0x2f9e44, 0xf08c00, 0xcc5de8, 0x1d2340][Math.floor(r() * 6)] });
    if (typeof o.shop === 'number') { const [sx2, sz2] = F(0, d / 2 + .1); shopSign(o.shop, sx2, gy + 4.35, sz2, Math.min(w - 2, 6), ry); }
  }
  if (o.roof === 'gable') {
    const rh = o.rh ?? Math.min(w, d) * .42; B.add(urbanEnabled?'urbanRoof':S, TPL.prism, { x, y: gy + h, z, sx: d + 1, sy: rh, sz: w + .6, ry: ry + Math.PI / 2, c: o.rc ?? 0xb5482f });
    if (r() < .7) { const [cx, cz] = F(w * .25, -d * .15); box(cx, gy + h, cz, .8, rh * .9, .8, 0x8d5a3b, ry); }
  } else if (o.roof === 'hip') {
    B.add(urbanEnabled?'urbanRoof':S, TPL.cone4, { x, y: gy + h, z, sx: w + 1, sy: o.rh ?? Math.min(w, d) * .4, sz: d + 1, ry, c: o.rc ?? 0x7a3b2a });
  } else if (o.roof !== 'none') {
    box(x, gy + h, z, w + .3, .45, d + .3, o.pc ?? 0xbfc4c9, ry); box(x, gy + h + .45, z, w - .8, .05, d - .8, 0x8a8f96, ry,urbanEnabled?'urbanConcrete':S);
    if (h > 8 && r() < .7) { const [px, pz] = F((r() - .5) * w * .5, (r() - .5) * d * .5); box(px, gy + h + .45, pz, 2.2, 1.3, 1.6, 0xadb5bd, ry); }
    if (o.sun && r() < .5) for (let i = 0; i < 3; i++) { const [px, pz] = F(-w / 4 + i * w / 4, 0); B.add(S, TPL.boxc, { x: px, y: gy + h + 1, z: pz, sx: w / 4 - .6, sy: .08, sz: d * .6, ry, rx: .35, c: 0x22325a }); }
  }
  // P8: vary roof silhouette, without altering building footprint or seeded world RNG.
  if(new URLSearchParams(location.search).get('p8')!=='off'&&o.st&&urbanEnabled){
    const variant=Math.abs(Math.sin(x*1.29+z*.87));
    if(o.roof==='gable'&&w>=9&&variant>.24){
      const rh=o.rh??Math.min(w,d)*.42, n=Math.min(3,Math.max(1,Math.floor(w/5.5))), dw=Math.min(2.05,w/n*.55), v=d*.27;
      for(let i=0;i<n;i++){
        const u=(i+.5)*w/n-w*.5,[dx,dz]=F(u,v),baseY=gy+h+rh*(1-2*v/(d+1))-.48;
        box(dx,baseY,dz,dw,1.48,1.92,c,ry,wallKey);
        B.add('urbanRoof',TPL.prism,{x:dx,y:baseY+1.48,z:dz,sx:dw+.22,sy:.72,sz:2.12,ry,c:o.rc??0x9c4a2f});
        const [wx,wz]=F(u,v+.97);box(wx,baseY+.3,wz,dw*.62,.95,.07,0xebe2d3,ry);box(wx,baseY+.39,wz+0,dw*.49,.72,.10,0x405263,ry);
      }
    }else if(o.roof==='flat'&&h>9&&w>13&&d>10){
      const yy=gy+h+.45;
      for(const sd of [-1,1]){const [px,pz]=F(0,sd*(d/2-.24));box(px,yy,pz,w-.2,.55,.32,0xb4b3ad,ry,wallKey);const [qx,qz]=F(sd*(w/2-.24),0);box(qx,yy,qz,.32,.55,d-.6,0xb4b3ad,ry,wallKey);}
      if(variant>.52&&o.st!=='ind'){const [px,pz]=F(0,-d*.13);box(px,yy,pz,w*.46,2.7,d*.42,c,ry,wallKey);box(px,yy+2.7,pz,w*.46+.35,.25,d*.42+.35,0x8c9195,ry,'urbanConcrete');for(const u of [-w*.12,w*.12]){const [wx,wz]=F(u,d*.08+.035);box(wx,yy+.7,wz,w*.13,1.45,.08,0x4c6977,ry);}}
      if(o.st==='ind')for(const u of [-w*.23,w*.23]){const [px,pz]=F(u,d*.17);box(px,yy,pz,2.1,.75,1.55,0x8b9397,ry);for(let j=0;j<3;j++){const [qx,qz]=F(u,d*.17-.46+j*.45);box(qx,yy+.76,qz,1.82,.09,.12,0x555d62,ry);}}
    }
  }
  FOOT.push({ x, z, w, d, ry, gy, h, c, shop: o.shop, st: o.st, roof:o.roof, fac });
  return gy;
}
function lamp(x, z, ry) {
  const y = H(x, z) + .1, F = frame(x, z, ry);
  cyl(x, y, z, .11, 6.45, 0x495057, S, 'trunkT');
  cyl(x, y, z, .17, .5, 0x3d4247, S, 'pole');
  const [armx, armz] = F(0, .56);
  B.add(S, TPL.pole, { x: armx, y: y + 6.18, z: armz, sx: .09, sy: 1.12, sz: .09, rx: Math.PI / 2, ry, c: 0x5c636a });
  const [brx, brz] = F(0, .3);
  B.add(S, TPL.pole, { x: brx, y: y + 5.95, z: brz, sx: .06, sy: .56, sz: .06, rx: Math.PI / 2 - .86, ry, c: 0x646b72 });
  const [hx, hz] = F(0, 1.1);
  B.add(S, TPL.rbox, { x: hx, y: y + 5.88, z: hz, sx: .42, sy: .16, sz: .62, ry, c: 0x343a40 });
  B.add(S, TPL.rbox, { x: hx, y: y + 5.63, z: hz, sx: .28, sy: .22, sz: .42, ry, c: 0x2f3439 });
  box(hx, y + 5.54, hz, .36, .05, .54, 0xfff3bf, ry, 'emis');
  LAMPS.push({ x: hx, y: y + 5.55, z: hz, g: H(hx, hz) });
  addCircle(x, z, .25, 7).base = y;
}
function bench(x, z, ry) { const y = H(x, z) + .1, F = frame(x, z, ry); box(x, y + .45, z, 1.8, .08, .5, 0x8d5a3b, ry); const [bx2, bz2] = F(0, -.22); box(bx2, y + .5, bz2, 1.8, .5, .08, 0x8d5a3b, ry); for (const s of [-.75, .75]) { const [lx, lz] = F(s, 0); box(lx, y, lz, .08, .45, .45, 0x343a40, ry); } }
function fence(x0, z0, x1, z1, c = 0xffffff, h = 1) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.5)), ry = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); box(x, H(x, z), z, .14, h, .14, c); }
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, y = H(mx, mz); box(mx, y + h * .75, mz, .08, .1, L, c, ry); box(mx, y + h * .35, mz, .08, .1, L, c, ry);
}
const looks = [{ paint: 'blau' }, { paint: 'weiss' }, { paint: 'silber' }, { paint: 'schwarz' }, { paint: 'rot' }, { paint: 'gruenmet' }, { paint: 'gelb' }, { paint: 'mint' }, { paint: 'blaumet' }, { paint: 'orange' }];
const models = ['flitzer', 'flitzer', 'gt', 'rallye', 'elektro', 'retro', 'muscle'];
function parked(x, z, ry, id, lk) { const r = R(); carIntoBuilder(B, id || models[Math.floor(r() * models.length)], { rimstyle: 'sport', rimcolor: 'silber', ...(lk || looks[Math.floor(r() * looks.length)]) }, x, H(x, z) + .1, z, ry); solid(x, z, 2, 4.5, ry, 1.6, H(x, z)); }
function person(x, z, ry, shirt = 0x1f6feb) { const y = H(x, z) + .1; B.add(S, TPL.rbox, { x, y, z, sx: .36, sy: .9, sz: .26, ry, c: 0x343a40 }); B.add(S, TPL.rbox, { x, y: y + .88, z, sx: .5, sy: .72, sz: .3, ry, c: shirt }); ball(x, y + 1.82, z, .24, 0xf2c29b); }

/* ---------- Stadt: Quartiere nach Zürcher Vorbild ---------- */
const RES = []; // reservierte Flächen für besondere Gebäude
const reserve = (x0, x1, z0, z1) => RES.push([x0, x1, z0, z1]);
const inRes = (x, z) => RES.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);
const STY = {
  alt: { gap: [0, 1], w: [7, 11], d: [11, 14], fl: [3, 5], roof: 'gable', cols: [0xf3e2c0, 0xe9d3a8, 0xf0c9a8, 0xd9e4c8, 0xf6e7d0, 0xe8c4b8, 0xdfe7ee, 0xf1dca7, 0xcfe0d8], rcs: [0x9c4a2f, 0x8a3f2a, 0xa85a3a, 0x6b3e26], fac: 'fs', shop: .6, set: 0 },
  city: { gap: [0, 2], w: [16, 26], d: [16, 20], fl: [5, 8], roof: 'flat', cols: [0xe8e2d6, 0xd8d2c4, 0xc9c3b6, 0xf0ece4, 0xb8c0c8, 0xd6cbb8], fac: 'fa', office: .4, shop: .7, set: 0 },
  block: { gap: [0, 1], w: [14, 22], d: [13, 15], fl: [4, 6], roof: 'flat', cols: [0xe9dcc9, 0xd7c4a8, 0xf0e6d8, 0xc9d6df, 0xe6cfc1, 0xd3d9c5, 0xf2d7b6, 0xe3b9a3], fac: 'fa', shop: .35, set: 0, sun: 1 },
  neu: { gap: [6, 12], w: [18, 30], d: [12, 16], fl: [4, 9], roof: 'flat', cols: [0xf4f4f2, 0xdfe3e6, 0xcfd8dc, 0xe8e0d5, 0xb7c3cc, 0xd9c7b0], fac: 'fa', office: .35, shop: .25, set: 3, sun: 1 },
  villa: { gap: [10, 18], w: [10, 14], d: [10, 12], fl: [2, 3], roof: 'hip', cols: [0xfaf7f0, 0xf3ead8, 0xe6efe9, 0xf6e3d3, 0xe9eef5], rcs: [0x7a3b2a, 0x5e5e5e, 0x8a4a32], fac: 'fa', set: 6, garden: 1 },
  haus: { gap: [8, 14], w: [9, 12], d: [9, 11], fl: [2, 2], roof: 'gable', cols: [0xfaf7f0, 0xf3ead8, 0xffe8cc, 0xe6efe9, 0xf6e3d3], rcs: [0x9c4a2f, 0x7a3b2a, 0x5e5e5e], fac: 'fa', set: 5, garden: 1 },
  ind: { gap: [5, 10], w: [24, 40], d: [18, 26], fl: [2, 4], roof: 'flat', cols: [0xb9bcc0, 0xa8b4c0, 0x9c6b55, 0xc9c2b2, 0x8fa3b3], fac: 'fb', set: 4, ind: 1 },
  dorf: { gap: [6, 12], w: [9, 13], d: [9, 12], fl: [2, 3], roof: 'gable', cols: [0xffffff, 0xf7f1e3, 0xf3e2c0, 0xe9d3a8], rcs: [0x8a3f2a, 0x9c4a2f], fac: 'fs', set: 3, garden: 1 },
};
function quarter(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  if (z < -432) return null;
  if (m > 433) return m < 620 && z > -380 ? 'haus' : null;
  if (z < -150 && x > -110 && x < 232) return 'alt';
  if (x >= 232 && z < -60) return 'city';
  if (x > 300 && z >= -60) return 'ind';
  if (x > 150 && z > -90) return 'block';
  if (x < -250 && z < 0) return 'villa';
  if (z < -150) return 'block';
  if (z > 275) return 'neu';
  return 'block';
}
const rr = (q, [a, b]) => a + q() * (b - a), pick = (q, l) => l[Math.floor(q() * l.length)];
const PENDING_SIGNS = [];
function fits(x, z, w, d, ry, r) {
  const F = frame(x, z, ry), h0 = H(x, z);
  for (const [lx, lz] of [[0, 0], [-w / 2 + .5, -d / 2 + .5], [w / 2 - .5, -d / 2 + .5], [-w / 2 + .5, d / 2 - .5], [w / 2 - .5, d / 2 - .5], [0, d / 2 - .5], [0, -d / 2 + .5], [w / 2 - .5, 0], [-w / 2 + .5, 0]]) {
    const [px, pz] = F(lx, lz);
    if (inRes(px, pz) || blocked(px, pz, .1) || Hb(px, pz) < WATER + .8 || riverDist(px, pz) < 17 || shoreDist(px, pz) < 6) return false;
    if (Math.abs(H(px, pz) - h0) > 3.5) return false;
  }
  return !rectNearRoad(x, z, w, d, ry, r, 2.3, 3.1);
}
function frontage(r, styleOf, s0 = 0, s1 = r.len, sides = [-1, 1]) {
  const q = rng(r.id.length * 131 + Math.round(s0));
  for (const sd of sides) {
    let s = s0 + 6;
    while (s < s1 - 6) {
      const p = posAt(r, s), nx = -p.tz * sd, nz = p.tx * sd, k = styleOf(p.x + nx * 18, p.z + nz * 18), st = STY[k];
      if (!st) { s += 6; continue; }
      const w = rr(q, st.w), d = rr(q, st.d), off = r.w / 2 + 3.4 + st.set + d / 2, cx = p.x + nx * off, cz = p.z + nz * off, ry = Math.atan2(-nx, -nz);
      if (!fits(cx, cz, w, d, ry, r)) { s += 3; continue; }
      const fl = Math.round(rr(q, [st.fl[0], st.fl[1] + .99]) - .49), h = fl * 3.3 + .4, office = q() < (st.office || 0), shop = q() < (st.shop || 0);
      const gy = Math.min(H(cx, cz), H(p.x + nx * (r.w / 2 + 3.4), p.z + nz * (r.w / 2 + 3.4))) + .1;
      building(cx, cz, w, d, h, ry, { gy, c: pick(q, st.cols), fac: office ? 'fb' : st.fac, roof: st.roof, rc: st.rcs && pick(q, st.rcs), shop: shop ? true : undefined, sun: st.sun, st: k, rh: st.roof === 'gable' && k === 'alt' ? Math.min(w, d) * .6 : undefined, balc: (k === 'block' || k === 'neu') && q() < .45 ? pick(q, [0x9fc6e0, 0xb8d4e8, 0x8fb3c9]) : 0 });
      if (shop) PENDING_SIGNS.push(FOOT[FOOT.length - 1]);
      const F = frame(cx, cz, ry);
      if (st.garden) { // Gartenzaun und Bäume
        const [f0x, f0z] = F(-w / 2 - 1, d / 2 + st.set - 1), [f1x, f1z] = F(w / 2 + 1, d / 2 + st.set - 1);
        if (q() < .7) fence(f0x, f0z, f1x, f1z, q() < .5 ? 0xffffff : 0x8d5a3b, .8); else { const [hx, hz] = F(0, d / 2 + st.set - 1.2); box(hx, H(hx, hz), hz, w + 2, 1.2, 1, 0x3c8a40, ry); }
        const [tx, tz] = F((q() < .5 ? -1 : 1) * (w / 2 + 2.5), d / 2 + 2); if (!blocked(tx, tz, 1) && !(roadNear(tx, tz)?.e < 2)) tree(tx, tz, q() < .3 ? 'tanne' : 'rund', .8 + q() * .3);
      }
      if (st.ind && q() < .25) { const [cx2, cz2] = F(w / 2 - 3, -d / 2 + 3); cyl(cx2, gy, cz2, 1.4, h + 14, 0x9c4a3a, S, 'cyl'); }
      if (st.ind && q() < .4) { const [lx, lz] = F(0, d / 2 + 2.5); box(lx, gy, lz, 2.6, 2.6, 6, pick(q, [0xe03131, 0x1f6feb, 0xf08c00, 0x2f9e44]), ry + Math.PI / 2); }
      s += w + rr(q, st.gap);
    }
  }
}
function claim(id, name, von, zu, tx, tz, sign, col, who, styles) {
  let best = null, bd = 1e9;
  for (const f of FOOT) { if (f.claimed || !styles.includes(f.st) || f.w < 9) continue; const d = Math.hypot(f.x - tx, f.z - tz); if (d < bd) { bd = d; best = f; } }
  if (!best) return null; best.claimed = 1;
  const F = frame(best.x, best.z, best.ry), [sx, sz] = F(0, best.d / 2 + .25);
  psign(sign, sx, best.gy + 4.9, sz, Math.min(best.w - 1.5, 9), best.ry);
  const [px, pz] = F(0, best.d / 2 + 4.5);
  return P(id, name, von, zu, px, pz, col, { who, ry: best.ry });
}
function streetLife(r, every = 30) { // Laternen und Alleebäume
  const tree2 = ['bahnhofstr', 'quai_o', 'mbr', 'bhbr', 'kueste', 'n_a'].includes(r.id);
  const footNear = (x, z, rad = 78) => { let n = 0, r2 = rad * rad; for (const f of FOOT) { const dx = f.x - x, dz = f.z - z; if (dx * dx + dz * dz < r2 && ++n >= 7) break; } return n; };
  for (let s = 10, k = 0; s < r.len - 10; ) {
    const p = posAt(r, s), dense = footNear(p.x, p.z, 82) >= 5 || ['bahnhofstr', 'ring', 'mbr', 'bhbr'].includes(r.id), veryDense = footNear(p.x, p.z, 62) >= 8;
    const step = every * (tree2 ? .6 : 1) * (veryDense ? .52 : dense ? .68 : 1);
    const addSide = sd => {
      const o = r.w / 2 + 2.4, x = p.x - p.tz * o * sd, z = p.z + p.tx * o * sd;
      if (onOtherRoad(x, z, r, 2) || blocked(x, z, 1) || Hb(x, z) < WATER + .5 || riverDist(x, z) < 15) return;
      const dir = Math.atan2(p.tz * sd, -p.tx * sd);
      if (tree2 && !dense && sd > 0 && k % 2) tree(x, z, 'rund', .85); else lamp(x, z, dir);
    };
    addSide(k % 2 ? 1 : -1);
    if (dense && (k % 2 === 0 || veryDense)) addSide(k % 2 ? -1 : 1);
    s += Math.max(8, step); k++;
  }
}
function swissFlag(x, y, z, ry, s = 1) {
  cyl(x, y, z, .08, 7 * s, 0xdee2e6); const F = frame(x, z, ry), [fx, fz] = F(.9 * s, 0);
  if(livingEnabled(location.search)){LIVING_ANCHORS.flags.push({x,y:y+6.2*s,z,ry,s});return;}
  box(fx, y + 5.4 * s, fz, 1.6 * s, 1.6 * s, .06, 0xd52b1e, ry); box(fx, y + 5.95 * s, fz, 1 * s, .3 * s, .1, 0xffffff, ry); box(fx, y + 5.75 * s, fz, .3 * s, .7 * s, .1, 0xffffff, ry);
}
function church(x, z, ry, o = {}) { // Kirche mit Turm; Turm vorne
  const gy = o.gy ?? H(x, z) + .1, F = frame(x, z, ry), L = o.L ?? 26, W = o.W ?? 13, c = o.c ?? 0xf1eadb;
  building(x, z, W, L, o.h ?? 10, ry, { gy, c, roof: 'gable', rc: o.rc ?? 0x7a3b2a, noDoor: 1, rh: W * .55 });
  const [tx, tz] = F(0, L / 2 + 3.4), th = o.th ?? 26, tw = o.tw ?? 6;
  for (const k of o.twin ? [-1, 1] : [0]) {
    const [ux, uz] = F(k * (W / 2 - tw / 2), L / 2 + (o.twin ? -tw / 2 : 3.4));
    box(ux, gy, uz, tw, th, tw, c, ry); solid(ux, uz, tw, tw, ry, th, gy);
    if (o.dome) { B.add(S, TPL.cyl16, { x: ux, y: gy + th, z: uz, sx: tw * .9, sy: 3, sz: tw * .9, c: 0xf1eadb }); ball(ux, gy + th + 3, uz, tw * .42, o.sc ?? 0x5a5f66, S, 1.2); }
    else B.add(S, TPL.cone4, { x: ux, y: gy + th, z: uz, sx: tw + .6, sy: o.sh ?? 14, sz: tw + .6, ry, c: o.sc ?? 0x3f8f6f });
    if (o.clock) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const [cx, cz] = frame(ux, uz, ry + a)(0, tw / 2 + .06); B.add(S, TPL.cyl16, { x: cx, y: gy + th - 4, z: cz, sx: o.clock, sy: .1, sz: o.clock, rx: Math.PI / 2, ry: ry + a, c: 0x1d2340 }); const [dx, dz] = frame(ux, uz, ry + a)(0, tw / 2 + .1); B.add(S, TPL.cyl16, { x: dx, y: gy + th - 4, z: dz, sx: o.clock * .85, sy: .1, sz: o.clock * .85, rx: Math.PI / 2, ry: ry + a, c: 0xfff3bf }); const [hx, hz] = frame(ux, uz, ry + a)(0, tw / 2 + .16); B.add(S, TPL.boxc, { x: hx, y: gy + th - 4 + o.clock * .18, z: hz, sx: .2, sy: o.clock * .38, sz: .05, ry: ry + a, c: 0x1d2340 }); B.add(S, TPL.boxc, { x: hx, y: gy + th - 4, z: hz, sx: o.clock * .3, sy: .2, sz: .05, ry: ry + a, rz: .4, c: 0x1d2340 }); }
  }
  if (!o.twin) { const [dx, dz] = F(0, L / 2 + 6.45); box(dx, gy, dz, 2, 3.4, .3, 0x5c3b1e, ry); }
  return gy;
}
function hauptbahnhof() {
  reserve(200, 336, -95, 52);
  const gy = Hb(264, -30), c = 0xe7dcc6;
  // Kopfbau mit Uhr und Schild
  building(264, -69, 110, 12, 16, Math.PI, { gy, c, roof: 'flat', noDoor: 1, pc: 0x8a8f96 });
  for (const lx of [-30, 0, 30]) { box(264 + lx, gy, -75.2, 12, 9, .4, 0x5c4a3a); }
  psign('HAUPTBAHNHOF', 264, gy + 12.4, -75.35, 22, Math.PI); B.add(S, TPL.cyl16, { x: 229, y: gy + 12, z: -75.3, sx: 4, sy: .2, sz: 4, rx: Math.PI / 2, c: 0xffffff });
  box(264, gy + 16, -69, 30, 6, 10, c, Math.PI); B.add(S, TPL.prism, { x: 264, y: gy + 22, z: -69, sx: 10.6, sy: 4, sz: 30.6, ry: Math.PI / 2, c: 0x5a6e8c });
  // Hallendach über den Gleisen
  for (let z = -58; z <= 44; z += 17) for (const x of [214, 238, 302, 318]) { cyl(x, gy, z, .45, 13, 0x5f6670); addCircle(x, z, .6, 13).base = gy; }
  B.add(S, TPL.cyl16, { x: 266, y: gy + 9, z: -7, sx: 112, sy: 104, sz: 16, rx: Math.PI / 2, c: 0x8c939b });
  for (const x of [250, 290]) { box(x, gy, -7, 4, .9, 100, 0xc9c2b2); }
  P('bahnhof', 'Hauptbahnhof', 'vom Hauptbahnhof', 'zum Hauptbahnhof', 250, -98, '#5f6670', { who: 'lars' });
}
function altstadt() {
  // Grossmünster mit Doppelturm (Ostufer)
  reserve(4, 34, -376, -324); church(19, -352, 0, { L: 30, W: 15, h: 12, twin: 1, th: 34, tw: 6, dome: 1, c: 0xe9dcc2 });
  // Fraumünster mit schlankem grünem Turm (Westufer)
  reserve(138, 164, -408, -364); church(151, -392, 0, { L: 22, W: 11, h: 11, th: 26, tw: 5, sh: 15, sc: 0x3f8f6f, c: 0xe6dccb });
  // St. Peter mit der grossen Uhr
  reserve(203, 229, -272, -236); church(216, -262, 0, { L: 14, W: 10, h: 10, th: 30, tw: 8, clock: 6.5, sh: 9, sc: 0x3f8f6f, c: 0xf0e6d2 });
  // Rathaus am Fluss
  reserve(76, 100, -276, -248);
  const gy = building(88, -262, 24, 16, 11, -Math.PI / 2, { c: 0xe8d8b8, roof: 'hip', rc: 0x8a3f2a, noDoor: 1, gy: H(70, -262) + .1 });
  psign('RATHAUS', 75.7, gy + 7.6, -262, 10, -Math.PI / 2); for (const s of [-1, 1]) cyl(75, gy, -262 + s * 6, .4, 5, 0xf1eadb);
  P('rathaus', 'Rathaus', 'vom Rathaus', 'zum Rathaus', 66, -262, '#8d5a3b', { who: 'mona' });
  // Hochschule mit Kuppel
  reserve(-100, -10, -165, -105);
  const hg = building(-55, -135, 76, 36, 17, Math.PI, { c: 0xe9e0cc, roof: 'flat', pc: 0x7f8a93, noDoor: 1 });
  B.add(S, TPL.cyl16, { x: -55, y: hg + 17, z: -135, sx: 18, sy: 6, sz: 18, c: 0xe9e0cc }); ball(-55, hg + 23, -135, 17, 0x55707f, S, .8);
  psign('HOCHSCHULE', -55, hg + 13, -153.4, 14, Math.PI); for (let i = -3; i <= 3; i++) cyl(-55 + i * 5, hg, -154.5, .5, 9, 0xf1eadb);
  // Opernhaus am Bellevue
  reserve(-140, -78, -500, -458);
  const og = building(-110, -478, 56, 34, 16, Math.PI, { c: 0xf1e9da, roof: 'flat', pc: 0x7f8a93, noDoor: 1 });
  for (let i = -4; i <= 4; i++) cyl(-110 + i * 5, og, -496, .55, 11, 0xffffff); box(-110, og + 11, -496, 46, 1.2, 2, 0xf1e9da); B.add(S, TPL.prism, { x: -110, y: og + 12.2, z: -496, sx: 2.4, sy: 3.5, sz: 46, ry: Math.PI / 2, c: 0xf1e9da });
  psign('OPERNHAUS', -110, og + 14, -495.4, 12, Math.PI);
  // Hochhaus in Oerlikon
  reserve(100, 142, 362, 408);
  building(121, 385, 26, 26, 98, 0, { c: 0x9fb8cc, fac: 'fb', roof: 'flat', noDoor: 1 });
  // Quaimauern mit Geländer entlang der Limmat
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1]; if (Math.max(az, bz) < -560 || Math.min(az, bz) > 470) continue;
    const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, ry = Math.atan2(tx, tz);
    for (let d = 2; d < L; d += 4.5) for (const sd of [-1, 1]) {
      const x = ax + tx * d - tz * 15.5 * sd, z = az + tz * d + tx * 15.5 * sd; if (z < -560 || z > 470) continue;
      const rn = roadNear(x, z); if (rn && rn.e < 2.5) continue;
      const y = H(x, z); if (y < WATER + .5) continue;
      box(x, y - 2, z, .45, 2.9, 4.6, 0xb9b2a5, ry); box(x, y + .9, z, .12, .12, 4.6, 0x343a40, ry); box(x, y, z, .1, .9, .1, 0x343a40);
      addBox(x, z, .5, 4.6, ry, 1.2).base = y;
    }
  }
}
function werkstatt() {
  const x = 394, z = 196; reserve(345, 429, 152, 245); // Halle hinter dem Vorplatz, Front nach Süden zur Hardturmstrasse
  flatq('tiles', x - 3, H(x, 168) + .04, 168, 62, 26, 0x9aa0a8, 0, [16, 5]); addZone(360, 422, 155, 182, 'paved');
  const gy = building(x, z, 54, 30, 11, Math.PI, { c: 0xf76707, fac: 'fb', noDoor: 1, pc: 0x343a40 });
  const F = frame(x, z, Math.PI);
  for (const lx of [-20, 0, 20]) { const [dx, dz] = F(lx, 15.1); quad(S, dx, gy + 3.6, dz, 12, 7.2, Math.PI, 0x2b2d33); const [sx, sz] = F(lx, 15.15); for (let i = 0; i < 6; i++) quad(S, sx - 6.2 + i * 2.48, gy + 7.6, sz, 1.24, .4, Math.PI, 0xffc928); }
  const [sx, sz] = F(0, 15.3); psign('WERKSTATT', sx, gy + 9.8, sz, 16, Math.PI);
  const gear = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, .8, 10).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffc928 }));
  gear.position.set(x, gy + 14.5, z - 13); ANIM.push({ obj: gear, f: (t, dt) => gear.rotation.z += dt * .8 }); R.scene.add(gear);
  const y0 = H(x, 168) + .15;
  for (let i = 0; i < 4; i++) cyl(x - 29 + i * 1.1, y0, 160, .45, 1.2, 0x1d1d1d);
  for (let i = 0; i < 3; i++) cyl(x + 25, y0, 158 + i * 1.3, .4, 1.2, [0xe03131, 0x1f6feb, 0xffc928][i]);
  parked(x + 21, 170, Math.PI); parked(x + 15, 170, Math.PI, 'muscle', { paint: 'gelb', decal: 'streifen' }); parked(x - 24, 170, Math.PI, 'gt', { paint: 'blaumet' });
  swissFlag(x - 30, y0, 180, Math.PI);
  P('werkstatt', 'Werkstatt', 'von der Werkstatt', 'zur Werkstatt', x, 166, '#f76707', { spawn: { x, z: 162, h: Math.PI } });
}
function tanke() {
  const cx = 385, y = H(385, 90) + .12; reserve(338, 429, 6, 136); addZone(338, 428, 8, 134, 'paved');
  flatq('tiles', 383, y + .02, 70, 90, 124, 0xa7a9ad, 0, [25, 30]);
  const x = cx, z = 100; // Dach über den Zapfsäulen
  box(x, y + 5.6, z, 28, 1, 16, 0x1f6feb); box(x, y + 5.5, z, 27, .1, 15, 0xfff3bf, 0, 'emis');
  for (const [lx, lz] of [[-12, -6], [12, -6], [-12, 6], [12, 6]]) { cyl(x + lx, y, z + lz, .35, 5.6, 0xf1f3f5); addCircle(x + lx, z + lz, .4, 5); }
  for (const lx of [-6, 6]) { box(x + lx, y, z, 2.6, .3, 6, 0xdee2e6); for (const lz of [-1.5, 1.5]) { box(x + lx, y + .3, z + lz, .9, 1.8, .7, 0xe03131); box(x + lx, y + 2.1, z + lz, .9, .3, .7, 0xffffff); } solid(x + lx, z, 2.6, 6, 0, 2.4); }
  psign('TANKSTELLE', x, y + 6.1, z + 8.15, 12, 0); psign('TANKSTELLE', x, y + 6.1, z - 8.15, 12, Math.PI);
  building(x + 8, 68, 30, 14, 5, 0, { c: 0xf8f9fa, shop: true, aw: 0x1f6feb, pc: 0x1f6feb, gy: y });
  box(352, y, 128, .5, 9, .5, 0x495057); box(352, y + 7, 128, 3, 3, .4, 0x1f6feb); solid(352, 128, .6, .6, 0, 9);
  P('tanke', 'Tankstelle', 'von der Tankstelle', 'zur Tankstelle', x, z, '#1f6feb', { who: 'mia' });
  // Waschanlage: Tunnel entlang x, Einfahrt von Osten
  const wx = 372, wz = 30;
  for (const lz of [-5.5, 5.5]) { box(wx, y, wz + lz, 24, 5.4, 1, 0x15aabf); solid(wx, wz + lz, 24, 1, 0, 5.4); }
  box(wx, y + 5.4, wz, 24, .6, 12, 0xe9ecef);
  for (let i = 0; i < 8; i++) box(wx - 11 + i * 3.1, y + 5.1, wz, .4, .3, 10, i % 2 ? 0x15aabf : 0xffffff);
  psign('WASCHANLAGE', wx - 12.15, y + 6.7, wz, 9, -Math.PI / 2, 0x0b7285);
  const bm = new THREE.MeshLambertMaterial({ color: 0x4dabf7 }), bm2 = new THREE.MeshLambertMaterial({ color: 0xf783ac });
  for (const [lx, lz, m] of [[-5, -3.6, bm], [3, -3.6, bm2], [-5, 3.6, bm2], [3, 3.6, bm]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 4.6, 7), m); b.position.set(wx + lx, y + 2.4, wz + lz); R.scene.add(b); ANIM.push({ obj: b, f: (t, dt) => b.rotation.y += dt * 7 }); }
  P('waschanlage', 'Waschanlage', 'von der Waschanlage', 'zur Waschanlage', wx, wz, '#15aabf', { who: 'mia' });
}
function feuerwehr() {
  const cx = -60, cz = 395; reserve(-96, -24, 348, 418);
  const gy = building(cx, cz, 48, 24, 10, Math.PI, { c: 0xe03131, noDoor: 1 }), F = frame(cx, cz, Math.PI);
  for (const lx of [-15, 0, 15]) { const [dx, dz] = F(lx, 12.1); quad(S, dx, gy + 3, dz, 10, 6, Math.PI, 0xf1f3f5); for (let i = 0; i < 5; i++) quad(S, dx, gy + .8 + i * 1.2, dz - .02, 10, .1, Math.PI, 0xadb5bd); }
  box(cx - 30, gy, cz, 7, 22, 7, 0xe03131); solid(cx - 30, cz, 7, 7, 0, 22); box(cx - 30, gy + 22, cz, 7.6, .5, 7.6, 0x343a40);
  psign('FEUERWEHR', cx, gy + 8.2, cz - 12.3, 11, Math.PI);
  flatq('tiles', cx, gy + .05, 368, 60, 30, 0xb0aaa0, 0, [15, 8]);
  const tx = cx + 15, tz = 372, ty = gy;
  box(tx, ty + .7, tz, 2.5, 2.6, 7, 0xe03131); box(tx, ty + .7, tz - 4.2, 2.5, 2.2, 1.8, 0xe03131); box(tx, ty + 1.9, tz - 5.12, 2.2, .9, .05, 0x1b2330);
  box(tx, ty + 3.3, tz + .5, .9, .25, 7.5, 0xdee2e6); box(tx, ty + 3.3, tz + .5, 1.4, .1, 7.5, 0xadb5bd); box(tx, ty + 2.9, tz - 4, 1.2, .25, .4, 0x1c7ed6, 0, 'emis');
  for (const [wx, wz] of [[-1.2, -3.8], [1.2, -3.8], [-1.2, 2], [1.2, 2], [-1.2, 3.2], [1.2, 3.2]]) B.add(S, TPL.cyl, { x: tx + wx, y: ty + .5, z: tz + wz, sx: 1, sy: .4, sz: 1, rz: Math.PI / 2, c: 0x1e1e1e });
  solid(tx, tz - 1, 2.6, 9, 0, 3.4);
  P('feuerwehr', 'Feuerwehr', 'von der Feuerwehr', 'zur Feuerwehr', cx - 5, 362, '#e03131', { who: 'fred' });
}
function schule() {
  const cx = -235; reserve(-292, -178, 116, 228); addZone(-292, -178, 155, 200, 'paved');
  const gy = building(cx, 208, 64, 16, 9.9, Math.PI, { c: 0xffd8a8, roof: 'gable', rc: 0xc0504d });
  psign('SCHULE', cx, gy + 7.6, 199.7, 9, Math.PI);
  flatq('tiles', cx, H(cx, 178) + .12, 178, 110, 44, 0xc8c3b8, 0, [25, 10]);
  const py = H(cx, 138) + .13; flatq(S, cx, py, 138, 50, 26, 0x51cf66);
  for (const [x, z, w, d] of [[cx, 125.2, 50, .3], [cx, 150.8, 50, .3], [cx - 24.8, 138, .3, 26], [cx + 24.8, 138, .3, 26], [cx, 138, .3, 26]]) flatq(S, x, py + .02, z, w, d, 0xffffff);
  for (const s of [-1, 1]) { const gx = cx + s * 24; box(gx, py, 135.5, .15, 2.4, .15, 0xffffff); box(gx, py, 140.5, .15, 2.4, .15, 0xffffff); box(gx, py + 2.4, 138, .15, .15, 5, 0xffffff); }
  const sy = H(cx + 40, 180) + .1; box(cx + 40, sy, 180, 1, 3, 1, 0x1f6feb); B.add(S, TPL.boxc, { x: cx + 40, y: sy + 1.6, z: 183, sx: 1.2, sy: .1, sz: 5, rx: .55, c: 0xffd43b }); solid(cx + 40, 182, 1.5, 6, 0, 3, sy);
  for (const s of [-1.5, 1.5]) box(cx - 42 + s, sy, 180, .15, 3, .15, 0xe03131); box(cx - 42, sy + 3, 180, 3.3, .15, .15, 0xe03131); box(cx - 42, sy + 1, 180, .8, .1, .5, 0x8d5a3b);
  P('schule', 'Schule', 'von der Schule', 'zur Schule', cx, 117, '#f59f00', { who: 'lars' });
  PEOPLE_SPOTS.schule = [cx + 4, 172];
}
function seeufer() {
  // Stadtpark mit Teich und Pavillon am See
  const cx = -285, cz = -492; reserve(-400, -170, -548, -440); addZone(-400, -170, -548, -440, 'grass');
  const py = Math.max(WATER + .3, H(cx - 15, cz));
  B.add('glass', TPL.cyl16, { x: cx - 15, y: py - .05, z: cz, sx: 30, sy: .12, sz: 20, c: 0x4dabf7 });
  for (let a = 0; a < 6.28; a += .45) rock(cx - 15 + Math.cos(a) * 15, py + .2, cz + Math.sin(a) * 10, .9, 0x9e9e9e, .5);
  const vx = cx + 55, vz = cz + 5, vy = H(vx, vz) + .1;
  B.add(S, TPL.cyl16, { x: vx, y: vy, z: vz, sx: 14, sy: .6, sz: 14, c: 0xdee2e6 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; cyl(vx + Math.cos(a) * 6, vy + .6, vz + Math.sin(a) * 6, .2, 3.6, 0xc92a2a); }
  B.add(S, TPL.cone4, { x: vx, y: vy + 4.2, z: vz, sx: 16, sy: 3.5, sz: 16, ry: .4, c: 0x2f6f5e }); addCircle(vx, vz, 7, 6).base = vy;
  const q = R(); for (let i = 0; i < 40; i++) { const x = cx + (q() - .5) * 220, z = cz + (q() - .5) * 96; if (Math.hypot(x - cx + 15, (z - cz) * 1.5) < 22 || Math.hypot(x - vx, z - vz) < 11 || roadNear(x, z)?.e < 4) continue; tree(x, z, q() < .2 ? 'tanne' : 'rund', .8 + q() * .5); }
  for (const [x, z, a] of [[cx - 15, cz - 14, 0], [cx + 10, cz + 14, Math.PI], [cx - 40, cz, Math.PI / 2]]) bench(x, z, a);
  P('stadtpark', 'Stadtpark', 'vom Stadtpark', 'zum Stadtpark', cx, -556, '#2f9e44', { who: 'ilse' });
  AREAS.stadtpark = { x: cx, z: cz, r: 42, avoid: [[cx - 15, cz, 20], [vx, vz, 9]] };
  // Seepromenade: Bäume, Bänke, Fahnen
  const k = road('kueste');
  for (let s = 0, i = 0; s < k.len; s += 15, i++) {
    const p = posAt(k, s); if (Math.abs(p.x) > 440) continue;
    const nx = -p.tz, nz = p.tx, sd = nz > 0 ? 1 : -1, x = p.x + nx * sd * (k.w / 2 + 5), z = p.z + nz * sd * (k.w / 2 + 5);
    if (blocked(x, z, 1.5) || inRes(x, z) || onOtherRoad(x, z, k, 2) || riverDist(x, z) < 16) continue;
    if (i % 5 === 2) swissFlag(x, H(x, z), z, 0, .8); else if (i % 2) tree(x, z, 'rund', .95); else bench(x, z, Math.atan2(-nx * sd, -nz * sd) + Math.PI);
  }
  const bx = 20, bz = -455, by = H(bx, bz) + .1; // Tramhaltestelle am Bellevue
  box(bx, by, bz, 14, .2, 3.4, 0xadb5bd); box(bx, by + 3, bz, 15, .25, 4, 0x1f4e8c); for (const s of [-6.5, 6.5]) box(bx + s, by, bz - 1.3, .2, 3, .2, 0x343a40); quad('glass', bx, by + 1.6, bz - 1.5, 13, 2.4, 0, 0xbfd8ee);
}
function cityPlaces() {
  const shopsOf = f => { const F = frame(f.x, f.z, f.ry), [sx, sz] = F(0, f.d / 2 + .1); shopSign(Math.floor(Math.abs(Math.sin(f.x * 12.9 + f.z * 78.2)) * 1e4), sx, f.gy + 4.35, sz, Math.min(f.w - 2, 6), f.ry); };
  claim('baeckerei', 'Bäckerei', 'von der Bäckerei', 'zur Bäckerei', 5, -270, 'BÄCKEREI', '#c92a2a', 'bruno', ['alt']);
  claim('eisdiele', 'Eisdiele', 'von der Eisdiele', 'zur Eisdiele', -30, -405, 'EISDIELE', '#e64980', 'bruno', ['alt']);
  claim('kino', 'Kino', 'vom Kino', 'zum Kino', 290, -130, 'KINO', '#5f3dc4', 'luna', ['city']);
  claim('pizzeria', 'Pizzeria', 'von der Pizzeria', 'zur Pizzeria', -90, 170, 'PIZZERIA', '#2b8a3e', 'bruno', ['block']);
  claim('supermarkt', 'Supermarkt', 'vom Supermarkt', 'zum Supermarkt', -220, 385, 'SUPERMARKT', '#f03e3e', 'ilse', ['neu', 'block']);
  const po = claim('polizei', 'Polizei', 'von der Polizei', 'zur Polizei', -80, 30, 'POLIZEI', '#1c3faa', 'kim', ['block']);
  if (po) { const F = frame(po.x, po.z, po.ry); for (const s of [-6, 6]) { const [x, z] = F(s, 1.5); if (!blocked(x, z, 1) && !(roadNear(x, z)?.e < 1.5)) parked(x, z, po.ry + Math.PI / 2, 'polizei', { paint: 'weiss', accent: 'blau' }); } }
  for (const f of PENDING_SIGNS) if (!f.claimed) shopsOf(f);
}
function suburbs() { // Häuser an den Strassen rund um die Stadt und in den Dörfern
  for (const r of ROADS) if (!r.id.startsWith('p11_') && (r.kind === 'road' || r.kind === 'gasse')) frontage(r, quarter);
  const dorf = (id, x0, x1, z0, z1) => { const r = road(id); let a = -1, b = 0; for (let i = 0; i < r.n; i++) if (r.X[i] > x0 && r.X[i] < x1 && r.Z[i] > z0 && r.Z[i] < z1) { if (a < 0) a = r.D[i]; b = r.D[i]; } if (a >= 0) frontage(r, () => 'dorf', a, b); };
  dorf('nordtal', 110, 420, 1000, 1120); dorf('kueste', -1100, -760, -700, -500); dorf('seeweg', 60, 520, -1250, -1100); dorf('weststr', 1020, 1130, -180, 200); dorf('oststr', -1050, -900, 380, 600);
}
/* ---------- Ausflugsziele ---------- */
function berg() {
  const y = SUMMIT_H + .1, x = 0, z = 782;
  B.add('tiles', TPL.cyl16, { x, y: y - .3, z, sx: 50, sy: .4, sz: 50, c: 0xc8c3b8, uvs: [8, 8] });
  const tx = 14, tz = 795;
  for (const [lx, lz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) box(tx + lx, y, tz + lz, .4, 12, .4, 0x8d5a3b);
  box(tx, y + 12, tz, 6, .4, 6, 0x8d5a3b); for (const [a, b, w, d] of [[0, 3, 6, .15], [0, -3, 6, .15], [3, 0, .15, 6], [-3, 0, .15, 6]]) box(tx + a, y + 12.4, tz + b, w, 1.1, d, 0x5c3b1e);
  B.add(S, TPL.cone4, { x: tx, y: y + 13.6, z: tz, sx: 7, sy: 3, sz: 7, c: 0xc0504d }); solid(tx, tz, 5, 5, 0, 15, y);
  cyl(-18, y, 774, .12, 9, 0xdee2e6); const flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 2).translate(1.5, 0, 0), new THREE.MeshLambertMaterial({ color: 0xe03131, side: THREE.DoubleSide })); flag.position.set(-18, y + 8, 774); R.scene.add(flag); ANIM.push({ obj: flag, f: t => flag.rotation.y = Math.sin(t * 1.7) * .3 + .5 });
  box(-20, y, 786, .2, 1.3, .2, 0x343a40); B.add(S, TPL.cyl, { x: -20, y: y + 1.3, z: 785.8, sx: .3, sy: 1.2, sz: .3, rx: -Math.PI / 2 + .2, c: 0x1d2340 });
  building(-17, 798, 8, 6, 3.4, Math.PI / 2, { c: 0x8d5a3b, shop: 10, gy: y, roof: 'gable', rc: 0x6b3e26 });
  for (const bx of [-6, 0, 6]) bench(bx, 803, Math.PI);
  psign('AUSSICHTSPUNKT', 0, y + 4, 806.2, 10, Math.PI, 0x2b8a3e); cyl(-4.5, y, 806.4, .12, 4, 0x495057); cyl(4.5, y, 806.4, .12, 4, 0x495057);
  P('berg', 'Uetliberg', 'vom Uetliberg', 'auf den Uetliberg', 0, 780, '#2b8a3e', { who: 'mona' });
}
function hafen() {
  const y = 1.6;
  flatq('tiles', -250, y + .02, -604, 160, 48, 0xb0aaa0, 0, [40, 12]); addZone(-330, -170, -628, -580, 'paved');
  box(-250, -3, -628.5, 160, y + 3, 1.2, 0x868e96); // Kaimauer
  for (const [x, c] of [[-305, 0x8d6e63], [-195, 0x5c7cfa]]) { building(x, -598, 30, 16, 9, Math.PI, { c, roof: 'gable', rc: 0x495057, gy: y, noDoor: 1 }); }
  psign('HAFEN', -305, y + 7, -606.3, 9, Math.PI);
  const cc = [0xe03131, 0x1f6feb, 0xf08c00, 0x2f9e44, 0xfab005, 0x7048e8];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2 - (i % 2) * j; k++) { const x = -282 + i * 7.5, z = -616 + j * 2.7; box(x, y + k * 2.6, z, 6.1, 2.55, 2.5, cc[(i + j * 3 + k) % 6]); }
  solid(-270.75, -614.65, 30, 5.6, 0, 5.2, y);
  // Kran
  for (const lx of [-4, 4]) for (const lz of [-4, 4]) box(-222 + lx, y, -620 + lz, .6, 14, .6, 0xfab005);
  box(-222, y + 14, -620, 10, 1.4, 10, 0xfab005); box(-222, y + 15.4, -625, 2, 1.4, 34, 0xfab005); solid(-222, -620, 9, 9, 0, 16, y);
  // Steg ins Wasser
  addPlatform(-258, -242, -720, -627, y);
  box(-250, y - .3, -674, 16, .3, 94, 0x9c6b3f);
  for (let z = -630; z > -720; z -= 8) for (const x of [-257, -243]) box(x, -6, z, .5, 7, .5, 0x6b4226);
  for (const x of [-258, -242]) box(x, y, -674, .15, 1, 94, 0x6b4226);
  addBox(-258.3, -674, .4, 94, 0, 3).base = y; addBox(-241.7, -674, .4, 94, 0, 3).base = y; addBox(-250, -720.3, 16, .4, 0, 3).base = y;
  // Boote
  const boat = (x, z, c, s = 1) => {
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: c }), w = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.2 * s, 1.4 * s, 1.6 * s, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 2.6), m); hull.position.y = .3; g.add(hull);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2 * s, 1.4 * s, 2.6 * s), w); cab.position.set(0, 1.6 * s, -.8 * s); g.add(cab);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 5 * s), w); mast.position.set(0, 3.5 * s, .8 * s); g.add(mast);
    g.position.set(x, WATER, z); R.scene.add(g); const ph = x * .1; ANIM.push({ obj: g, f: t => { g.position.y = WATER + Math.sin(t * 1.3 + ph) * .15; g.rotation.z = Math.sin(t * 1.1 + ph) * .05; } });
  };
  boat(-270, -660, 0xe03131); boat(-230, -690, 0x1f6feb, 1.2); boat(-200, -650, 0xffd43b, .8);
  const ship = new THREE.Group(); { const m = new THREE.MeshLambertMaterial({ color: 0x1d2340 }), w = new THREE.MeshLambertMaterial({ color: 0xffffff }), r2 = new THREE.MeshLambertMaterial({ color: 0xe03131 }); const h = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 60), m); h.position.y = 1; ship.add(h); const b = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 14), w); b.position.set(0, 7, -18); ship.add(b); const ch = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 6), r2); ch.position.set(0, 13, -20); ship.add(ch); for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(10, 3, 6), new THREE.MeshLambertMaterial({ color: cc[i] })); c.position.set(0, 5, 2 + i * 8); ship.add(c); } }
  ship.rotation.y = Math.PI / 2; R.scene.add(ship); ANIM.push({ obj: ship, f: t => { const a = t * .012; ship.position.set(Math.sin(a) * 500, WATER - 1, -860 + Math.cos(a * 2) * 60); ship.rotation.y = Math.PI / 2 + Math.cos(a) * .3; } });
  P('hafen', 'Hafen', 'vom Hafen', 'zum Hafen', -250, -610, '#1d2340', { who: 'hein' });
}
function leuchtturm() {
  const x = 330, z = -684, y = H(x, z);
  for (let i = 0; i < 6; i++) B.add(S, TPL.cyl16, { x, y: y + i * 3, z, sx: 6 - i * .35, sy: 3, sz: 6 - i * .35, c: i % 2 ? 0xffffff : 0xe03131 });
  B.add(S, TPL.cyl16, { x, y: y + 18, z, sx: 5.4, sy: .4, sz: 5.4, c: 0x343a40 }); B.add('glass', TPL.cyl16, { x, y: y + 18.4, z, sx: 3, sy: 2.4, sz: 3, c: 0xfff3bf });
  B.add(S, TPL.cone, { x, y: y + 20.8, z, sx: 3.6, sy: 2.2, sz: 3.6, c: 0xe03131 }); addCircle(x, z, 3.2, 21).base = y;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(3, 40, 16, 1, true).rotateZ(Math.PI / 2).translate(20, 0, 0), new THREE.MeshBasicMaterial({ color: 0xfff3bf, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(x, y + 19.6, z); R.scene.add(beam); ANIM.push({ obj: beam, f: t => beam.rotation.y = t * .9 });
  building(x + 12, z + 6, 7, 6, 3.4, -Math.PI / 2, { c: 0xffffff, roof: 'gable', rc: 0xe03131, gy: y });
  psign('LEUCHTTURM', x - 8, y + 3.6, z + 14, 8, 0, 0xc92a2a); cyl(x - 11.5, y, z + 14.1, .1, 3.6, 0x495057); cyl(x - 4.5, y, z + 14.1, .1, 3.6, 0x495057);
  P('leuchtturm', 'Leuchtturm', 'vom Leuchtturm', 'zum Leuchtturm', x, z + 16, '#c92a2a', { who: 'hein' });
}
function strandbar() {
  const x = 130, z = -606, y = H(x, z) + .05;
  box(x, y, z, 10, .3, 7, 0x9c6b3f); for (const [a, b] of [[-4.5, -3], [4.5, -3], [-4.5, 3], [4.5, 3]]) box(x + a, y, z + b, .3, 3.2, .3, 0x8d5a3b);
  B.add(S, TPL.cone4, { x, y: y + 3.2, z, sx: 11, sy: 2.4, sz: 8.5, c: 0xe9c46a }); box(x, y + .3, z - 2.4, 8, 1.2, .8, 0x8d5a3b); solid(x, z, 10, 7, 0, 5.6, y);
  psign('STRANDBAR', x, y + 4.4, z + 3.9, 7, 0, 0xe8590c);
  for (let i = 0; i < 6; i++) { const ux = x - 25 + i * 10, uz = z - 12 - (i % 2) * 6, uy = H(ux, uz); cyl(ux, uy, uz, .05, 2.6, 0xffffff); cone(ux, uy + 2.2, uz, 1.8, .8, [0xe03131, 0x1f6feb, 0xffd43b, 0x2f9e44][i % 4]); box(ux + 1.5, uy, uz, .8, .25, 1.9, 0xffffff); }
  for (let i = 0; i < 16; i++) { const px = -500 + i * 66 + (i % 3) * 9, pz = shoreZ(px) + 24 + (i % 2) * 8; if (Math.abs(px - 130) < 14 || Math.abs(px + 250) < 90 || Math.abs(px - 330) < 20) continue; tree(px, pz, 'palme', 1.1); }
  P('strandbar', 'Strandbar', 'von der Strandbar', 'zur Strandbar', x, z + 10, '#e8590c', { who: 'luna' });
  AREAS.strand = { x: 30, z: -615, r: 60 };
}
function rennstrecke() {
  const y = BASE + .1;
  for (let i = 0; i < 6; i++) box(546 - i * 1.6, y + i * .9, 90, 1.6, 1, 70, [0xe03131, 0x1f6feb, 0xffd43b, 0x2f9e44, 0xffffff, 0xf08c00][i]);
  box(538.5, y, 90, 1, 8, 70, 0xadb5bd); box(542, y + 8, 90, 10, .3, 72, 0xdee2e6); solid(543, 90, 12, 70, 0, 8);
  for (let i = 0; i < 14; i++) for (let j = 0; j < 4; j++) if ((i * 7 + j * 3) % 5) ball(546 - j * 1.6, y + j * .9 + 1.4, 58 + i * 4.6, .3, [0xff8787, 0x74c0fc, 0xffe066, 0x8ce99a][(i + j) % 4]);
  building(598, 90, 70, 18, 6, -Math.PI / 2, { style: 'office', c: 0xf1f3f5, noDoor: 1, gy: y });
  psign('RENNSTRECKE', 588.6, y + 8, 90, 14, -Math.PI / 2, 0x111111);
  for (let i = 0; i < 8; i++) { const z = 62 + i * 8; quad(S, 588.95, y + 2.3, z, 5, 3.6, -Math.PI / 2, 0x343a40); }
  const tr = road('track');
  for (const f of [.1, .22, .36, .5, .63, .78, .9]) {
    const i = Math.floor(f * tr.n), px = tr.X[i], pz = tr.Z[i], rx = -tr.TZ[i], rz = tr.TX[i], side = Math.sign((px - 700) * rx + pz * rz) || 1;
    const cx = px + rx * side * (tr.w / 2 + 6), cz = pz + rz * side * (tr.w / 2 + 6);
    for (let k = 0; k < 5; k++) for (let j = 0; j < 2; j++) cyl(cx + tr.TX[i] * (k - 2) * 1.1, H(cx, cz) + .1 + j * .45, cz + tr.TZ[i] * (k - 2) * 1.1, .5, .45, j ? 0xffffff : 0x1d1d1d);
    addBox(cx, cz, 1.2, 5.8, Math.atan2(tr.TX[i], tr.TZ[i]), 1).base = H(cx, cz);
  }
  P('rennstrecke', 'Rennstrecke', 'von der Rennstrecke', 'zur Rennstrecke', 556, 0, '#111111', { who: 'kalle' });
}
function stuntpark() {
  addZone(520, 790, -590, -340, 'sand');
  // Mega-Rampe
  rampMesh(650, -585, 0, 24, 10, 7.5, 0xf08c00); rampMesh(650, -470, Math.PI, 16, 10, 4, 0xf08c00);
  // Bus-Sprung
  rampMesh(730, -585, 0, 14, 8, 4.5, 0xe03131);
  for (let i = 0; i < 4; i++) { const bz = -552 + i * 3.4, by = H(730, bz); box(730, by + .3, bz, 12, 2.9, 3, [0xffd43b, 0x1f6feb, 0xe03131, 0x2f9e44][i]); box(730, by + 1.8, bz, 12.05, .9, 3.05, 0x1b2330); for (const wx of [-4, 4]) B.add(S, TPL.cyl, { x: 730 + wx, y: by + .5, z: bz, sx: 1, sy: 3.1, sz: 1, rx: Math.PI / 2, c: 0x1e1e1e }); }
  const bc = addBox(730, -546.9, 12, 13.6, 0, 3.2); bc.base = H(730, -547);
  rampMesh(730, -506, Math.PI, 14, 8, 3.5, 0xe03131);
  // Kanal
  addFlat(600, 790, -437, -423, -3.5, 2, true, false);
  const cw = new THREE.Mesh(new THREE.PlaneGeometry(190, 15).rotateX(-Math.PI / 2), R.waterMat); cw.position.set(695, WATER, -430); R.scene.add(cw);
  rampMesh(700, -462, 0, 12, 8, 3.6, 0x1f6feb); rampMesh(620, -462, 0, 12, 8, 3.6, 0x1f6feb);
  rampMesh(560, -500, Math.PI / 2, 8, 6, 2, 0x2f9e44); rampMesh(600, -380, -Math.PI / 2, 7, 6, 1.6, 0xcc5de8); rampMesh(760, -380, Math.PI / 2, 9, 7, 2.6, 0xf08c00);
  for (let i = 0; i < 8; i++) cone(560 + i * 9, H(560 + i * 9, -560), -560, .4, .9, 0xff6b00);
  for (const x of [607, 627]) box(x, H(x, -398), -398, .3, 6, .3, 0x6b4226);
  psign('STUNT-PARK', 617, H(617, -398) + 6.2, -397.6, 18, 0, 0xf08c00);
  { const ty = H(780, -470); box(780, ty, -470, 6, 8, 6, 0xadb5bd); box(780, ty + 8, -470, 7, .4, 7, 0xf08c00); } solid(780, -470, 6, 6, 0, 8);
  P('stuntpark', 'Stunt-Park', 'vom Stunt-Park', 'zum Stunt-Park', 612, -412, '#f08c00', { who: 'ronja' });
  AREAS.stuntpark = { x: 690, z: -500, r: 60 };
  SLALOM.stuntpark = [[560, -380], [575, -400], [560, -420], [575, -445], [560, -470], [575, -500], [560, -530], [580, -560]];
}
function rampMesh(x, z, a, L, W, Hh, c) {
  const y = addRamp(x, z, a, L, W, Hh), s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, Hh);
  const g = new THREE.ExtrudeGeometry(s, { depth: W, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(W / 2, 0, 0);
  const m = new THREE.Mesh(g, R.rampMat(c)); m.position.set(x, y, z); m.rotation.y = a; m.castShadow = m.receiveShadow = true; R.scene.add(m);
  for (let i = 1; i < 4; i++) { const lz = L * i / 4, F = frame(x, z, a), [px, pz] = F(0, lz); B.add(S, TPL.boxc, { x: px, y: y + Hh * i / 4 + .06, z: pz, sx: W * .9, sy: .05, sz: .5, ry: a, rx: -Math.atan2(Hh, L), c: 0xffffff }); }
}
function bauernhof() {
  addZone(-700, -610, -240, -150, 'dirt');
  const gy = building(-672, -214, 26, 16, 8, 0, { c: 0xb03a2e, roof: 'gable', rc: 0x5c3b1e, noDoor: 1, frame: 0xffffff });
  quad(S, -672, gy + 3, -205.9, 7, 6, 0, 0x6b2a1f); for (const s of [-1, 1]) B.add(S, TPL.boxc, { x: -672, y: gy + 3, z: -205.85, sx: 9.2, sy: .25, sz: .05, rz: s * .7, c: 0xffffff });
  psign('BAUERNHOF', -672, gy + 7, -205.7, 9, 0, 0x5c3b1e);
  { const sy0 = H(-646, -228) - .2; B.add(S, TPL.cyl16, { x: -646, y: sy0, z: -228, sx: 8, sy: 17, sz: 8, c: 0xdee2e6 }); B.add(S, TPL.cone, { x: -646, y: sy0 + 17, z: -228, sx: 8.4, sy: 3, sz: 8.4, c: 0x868e96 }); addCircle(-646, -228, 4, 20).base = sy0; }
  building(-622, -168, 14, 10, 6.4, Math.PI / 2, { c: 0xfff3e0, roof: 'gable', rc: 0xb5482f });
  // Windmühle
  const mx = -712, mz = -150, my = H(mx, mz);
  B.add(S, TPL.cyl16, { x: mx, y: my, z: mz, sx: 7, sy: 11, sz: 7, c: 0xf1e3c6 }); B.add(S, TPL.cone, { x: mx, y: my + 11, z: mz, sx: 7.5, sy: 4, sz: 7.5, c: 0x8d5a3b }); addCircle(mx, mz, 3.6, 15);
  const sails = new THREE.Group(); const sm = new THREE.MeshLambertMaterial({ color: 0xffffff }), wm = new THREE.MeshLambertMaterial({ color: 0x8d5a3b });
  for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; const b = new THREE.Mesh(new THREE.BoxGeometry(.3, 9, .2), wm); b.position.y = 4.5; arm.add(b); const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.5, .1), sm); s.position.set(1, 5.2, 0); arm.add(s); sails.add(arm); }
  sails.position.set(mx, my + 11.5, mz + 4); R.scene.add(sails); ANIM.push({ obj: sails, f: (t, dt) => sails.rotation.z -= dt * .7 });
  // Felder, Kühe, Heu
  for (const [fx, fz, c1, c2] of [[-740, -280, 0x8c6d3f, 0x7a5c32], [-660, -285, 0xe0c35a, 0xd1b04a], [-745, -205, 0x6abf4b, 0x58a83d]]) { for (let i = 0; i < 12; i++) flatq(S, fx - 27.5 + i * 5, H(fx, fz) + .08, fz, 5, 50, i % 2 ? c1 : c2); fence(fx - 30, fz + 26, fx + 30, fz + 26, 0x8d5a3b); }
  for (let i = 0; i < 5; i++) { const x = -760 + i * 7, z = -166 + (i % 2) * 6, y = H(x, z); if (!livingEnabled(location.search)) { box(x, y + .6, z, 1, 1.1, 2.2, 0xffffff, i); box(x + Math.sin(i) * 1.3, y + 1.1, z + Math.cos(i) * 1.3, .7, .7, .8, 0xffffff, i); for (const [a, b] of [[-.35, -.8], [.35, -.8], [-.35, .8], [.35, .8]]) box(x + a, y, z + b, .2, .6, .2, 0x343a40); ball(x - .2, y + 1.4, z, .45, 0x1d1d1d, S, .5); } solid(x, z, 1.4, 2.6, i, 1.8, y); }
  fence(-775, -175, -735, -175, 0x8d5a3b); fence(-775, -148, -735, -148, 0x8d5a3b); fence(-775, -175, -775, -148, 0x8d5a3b);
  for (let i = 0; i < 6; i++) { const x = -640 + (i % 3) * 3.2, z = -250 + Math.floor(i / 3) * 3.2; B.add(S, TPL.cyl, { x, y: H(x, z) + .9, z, sx: 1.8, sy: 1.6, sz: 1.8, rz: Math.PI / 2, c: 0xe9c46a }); }
  solid(-636.8, -248.4, 9.6, 6.4, 0, 1.8);
  // Traktor
  const tx = -690, tz = -186, ty = H(tx, tz); box(tx, ty + .6, tz, 1.6, 1.2, 2.6, 0x2f9e44); box(tx, ty + 1.8, tz - .4, 1.4, 1.4, 1.4, 0x2f9e44); box(tx, ty + 1.9, tz - .4, 1.42, .9, 1.2, 0x1b2330);
  for (const [a, b, r2] of [[-1, -.6, .8], [1, -.6, .8], [-.9, 1, .5], [.9, 1, .5]]) B.add(S, TPL.cyl, { x: tx + a, y: ty + r2, z: tz + b, sx: r2 * 2, sy: .5, sz: r2 * 2, rz: Math.PI / 2, c: 0x1e1e1e }); solid(tx, tz, 2.4, 3, 0, 3, ty);
  psign('BAUERNHOF', -596, H(-596, -100) + 4, -100, 8, -Math.PI / 4, 0x5c3b1e);
  P('bauernhof', 'Bauernhof', 'vom Bauernhof', 'zum Bauernhof', -648, -180, '#8d5a3b', { who: 'berta' });
  AREAS.bauernhof = { x: -700, z: -255, r: 50 };
}
function flugplatz() {
  const y0 = BASE; addFlat(-722, -558, 248, 314, y0, 12, true);
  addZone(-720, -560, 250, 312, 'paved'); flatq('tiles', -640, y0 + .12, 281, 160, 62, 0xa7a9ad, 0, [40, 15]);
  for (const x of [-835, -475]) for (let i = 0; i < 8; i++) flatq(S, x + (x < 0 && x < -600 ? 4 : -4), y0 + .15, 316 + i * 4, 6, 1.6, 0xffffff, Math.PI / 2);
  // Turm
  B.add(S, TPL.cyl16, { x: -588, y: y0, z: 292, sx: 4, sy: 14, sz: 4, c: 0xf1f3f5 }); B.add('glass', TPL.cyl16, { x: -588, y: y0 + 14, z: 292, sx: 7, sy: 3, sz: 7, c: 0x7fb2e5 }); B.add(S, TPL.cyl16, { x: -588, y: y0 + 17, z: 292, sx: 7.6, sy: .6, sz: 7.6, c: 0x343a40 }); addCircle(-588, 292, 3, 18).base = y0;
  // Hangar
  const hx = -680, hz = 270; B.add(S, TPL.cyl16, { x: hx + 18, y: y0, z: hz, sx: 30, sy: 36, sz: 22, rz: Math.PI / 2, c: 0xadb5bd }); solid(hx, hz, 36, 22, 0, 11);
  quad(S, hx + 18.05, y0 + 5, hz, 16, 9, Math.PI / 2, 0x343a40);
  psign('FLUGPLATZ', -652, y0 + 7, 252.2, 12, Math.PI, 0x1864ab); cyl(-657.5, y0, 252.4, .15, 6, 0x495057); cyl(-646.5, y0, 252.4, .15, 6, 0x495057);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(.6, 3, 8, 1, true).rotateZ(Math.PI / 2).translate(1.5, 0, 0), new THREE.MeshLambertMaterial({ color: 0xff6b00, side: THREE.DoubleSide })); sock.position.set(-560, y0 + 6, 310); R.scene.add(sock); cyl(-560, y0, 310, .1, 6, 0xdee2e6); ANIM.push({ obj: sock, f: t => sock.rotation.y = .6 + Math.sin(t * .7) * .3 });
  const plane = (c) => { const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: c }), w = new THREE.MeshLambertMaterial({ color: 0xffffff }); const f = new THREE.Mesh(new THREE.CylinderGeometry(.8, .5, 8, 10).rotateX(Math.PI / 2), w); f.position.y = 1.6; g.add(f); const wi = new THREE.Mesh(new THREE.BoxGeometry(11, .15, 1.6), m); wi.position.set(0, 2.2, .6); g.add(wi); const tl = new THREE.Mesh(new THREE.BoxGeometry(3.6, .12, 1), m); tl.position.set(0, 1.8, -3.6); g.add(tl); const fin = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.6, 1.2), m); fin.position.set(0, 2.6, -3.6); g.add(fin); const pr = new THREE.Mesh(new THREE.BoxGeometry(2.4, .2, .06), new THREE.MeshLambertMaterial({ color: 0x343a40 })); pr.position.set(0, 1.6, 4.05); g.add(pr); g.userData.prop = pr; for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .2, 8).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1d1d1d })); wh.position.set(s * 1.2, .35, .8); g.add(wh); } g.traverse(o => o.castShadow = true); return g; };
  const p1 = plane(0xe03131); p1.position.set(-700, y0 + .1, 298); p1.rotation.y = 2.5; R.scene.add(p1); solid(-700, 298, 7, 7, 0, 3);
  const p2 = plane(0x1f6feb); p2.position.set(-612, y0 + .1, 302); p2.rotation.y = -2.2; R.scene.add(p2); solid(-612, 302, 7, 7, 0, 3);
  const p3 = plane(0xffd43b); R.scene.add(p3); p3.rotation.order = 'YXZ';
  ANIM.push({ obj: p3, f: (t, dt) => { const c = t % 70; let x, y, pitch = 0; if (c < 8) { x = -830; y = .1; } else if (c < 26) { const u = (c - 8) / 18; x = -830 + u * u * 330; y = .1 + Math.max(0, (u - .55)) * 40; pitch = -Math.min(.25, Math.max(0, u - .55)); } else { const u = c - 26; x = -500 + u * 40; y = 8 + u * 6; pitch = -.25; } p3.position.set(x, y + y0 + .15, 330); p3.rotation.set(pitch, Math.PI / 2, 0); p3.userData.prop.rotation.z += dt * 30; p3.visible = c < 50; } });
  P('flugplatz', 'Flugplatz', 'vom Flugplatz', 'zum Flugplatz', -630, 262, '#1864ab', { who: 'paula' });
  SLALOM.flugplatz = [[-520, 322], [-550, 338], [-580, 322], [-610, 338], [-640, 322], [-670, 338], [-700, 322], [-730, 338], [-760, 330]];
}
function camping() {
  const cx = -470, cz = 670; // nördlich vom Waldweg
  addZone(cx - 32, cx + 32, cz - 12, cz + 14, 'grass');
  const tc = [0xe03131, 0x1f6feb, 0xffd43b, 0x2f9e44, 0xf08c00];
  for (let i = 0; i < 5; i++) { const x = cx - 24 + i * 12, z = cz + 4 + (i % 2) * 5, y = H(x, z); B.add(S, TPL.prism, { x, y, z, sx: 3.4, sy: 2.4, sz: 4, ry: .3 * i, c: tc[i] }); solid(x, z, 3.4, 4, .3 * i, 2.4, y); }
  const fy = H(cx, cz - 4); for (let i = 0; i < 4; i++) B.add(S, TPL.cyl6, { x: cx, y: fy + .2, z: cz - 4, sx: .3, sy: 1.6, sz: .3, rz: Math.PI / 2, ry: i * .8, c: 0x6b4226 });
  const fire = new THREE.Mesh(new THREE.ConeGeometry(.6, 1.5, 7), new THREE.MeshBasicMaterial({ color: 0xff8c1a, transparent: true, opacity: .9 })); fire.position.set(cx, fy + 1, cz - 4); R.scene.add(fire); ANIM.push({ obj: fire, f: t => { const s = 1 + Math.sin(t * 13) * .12; fire.scale.set(s, 1 + Math.sin(t * 9) * .2, s); } });
  addCircle(cx, cz - 4, 1.2, 2).base = fy;
  building(cx + 34, cz + 2, 6, 3, 2.6, -Math.PI / 2, { c: 0xf8f9fa, noDoor: 1, roof: 'none' });
  for (let i = 0; i < 3; i++) parked(cx - 40 + i * 6, cz + 2, 0, 'rallye');
  psign('CAMPINGPLATZ', cx + 20, H(cx + 20, cz - 12) + 4.2, cz - 12, 10, Math.PI, 0x2b8a3e); cyl(cx + 14.8, H(cx, cz - 12), cz - 11.8, .12, 4.2, 0x6b4226); cyl(cx + 25.2, H(cx, cz - 12), cz - 11.8, .12, 4.2, 0x6b4226);
  const canoe = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 4, 8).rotateX(Math.PI / 2).scale(1, .5, 1), new THREE.MeshLambertMaterial({ color: 0xf08c00 })); canoe.position.set(-462, WATER + .1, 585); R.scene.add(canoe); ANIM.push({ obj: canoe, f: t => canoe.position.y = WATER + .1 + Math.sin(t * 1.4) * .08 });
  P('camping', 'Campingplatz', 'vom Campingplatz', 'zum Campingplatz', cx, cz - 14, '#2b8a3e', { who: 'luna' });
}
function freizeitpark() {
  const y = BASE + .12; flatq('tiles', 665, y, 665, 190, 190, 0xe9d8c4, 0, [40, 40]); addZone(570, 760, 570, 760, 'paved');
  // Tor
  for (const s of [-1, 1]) { box(575, y, 612 + s * 9.5, 1.6, 9, 1.6, 0xcc5de8); solid(575, 612 + s * 9.5, 1.6, 1.6, 0, 9); }
  box(575, y + 8.6, 612, 1.2, .6, 20.6, 0xcc5de8); psign('FREIZEITPARK', 574.2, y + 11.2, 612, 16, -Math.PI / 2, 0xcc5de8);
  // Riesenrad
  const wx = 690, wz = 705, wy = 22, wheel = new THREE.Group(), gm = [];
  for (const s of [-1, 1]) for (const k of [-1, 1]) B.add(S, TPL.boxc, { x: wx + s * 2.5, y: y + wy / 2, z: wz + k * 7, sx: .8, sy: wy * 1.15, sz: .8, rx: k * .32, c: 0xadb5bd });
  solid(wx, wz, 6, 16, 0, wy, y);
  const rm = new THREE.MeshLambertMaterial({ color: 0xffffff });
  for (const s of [-2, 2]) { const r = new THREE.Mesh(new THREE.TorusGeometry(18, .3, 6, 40).rotateY(Math.PI / 2), rm); r.position.x = s; wheel.add(r); }
  for (let i = 0; i < 12; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 18, .2), rm); sp.position.set(0, 0, 0); sp.rotation.x = i / 12 * Math.PI; sp.geometry.translate(0, 0, 0); wheel.add(sp); }
  const cols = [0xe03131, 0x1f6feb, 0xffd43b, 0x2f9e44, 0xcc5de8, 0xf08c00];
  for (let i = 0; i < 12; i++) { const g = new THREE.Mesh(new THREE.BoxGeometry(3, 2.2, 2.2), new THREE.MeshLambertMaterial({ color: cols[i % 6] })); const a = i / 12 * Math.PI * 2; g.userData.a = a; g.position.set(0, Math.sin(a) * 18, Math.cos(a) * 18); wheel.add(g); gm.push(g); }
  wheel.position.set(wx, y + wy, wz); wheel.traverse(o => o.castShadow = true); R.scene.add(wheel);
  ANIM.push({ obj: wheel, f: (t, dt) => { wheel.rotation.x += dt * .12; for (const g of gm) g.rotation.x = -wheel.rotation.x; } });
  // Karussell
  const car2 = new THREE.Group(); const base = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, .6, 24), new THREE.MeshLambertMaterial({ color: 0xffd43b })); car2.add(base);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 3, 24), new THREE.MeshLambertMaterial({ color: 0xe03131 })); roof.position.y = 6; car2.add(roof);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28, p = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 4.5), rm); p.position.set(Math.cos(a) * 5, 2.5, Math.sin(a) * 5); car2.add(p); const h2 = new THREE.Mesh(new THREE.BoxGeometry(.6, 1, 1.6), new THREE.MeshLambertMaterial({ color: cols[i % 6] })); h2.position.set(Math.cos(a) * 5, 1.6, Math.sin(a) * 5); h2.rotation.y = -a; h2.userData.a = a; car2.add(h2); }
  car2.position.set(625, y + .3, 690); R.scene.add(car2); addCircle(625, 690, 7.3, 7).base = y; ANIM.push({ obj: car2, f: (t, dt) => { car2.rotation.y += dt * .6; car2.children.forEach(c => { if (c.userData.a !== undefined) c.position.y = 1.6 + Math.sin(t * 3 + c.userData.a * 2) * .4; }); } });
  for (let i = 0; i < 5; i++) { const x = 600 + i * 14, z = 740; building(x, z, 8, 6, 3.4, Math.PI, { c: 0xffffff, shop: [10, 3, 15, 1, 0][i], gy: y }); }
  for (let i = 0; i < 10; i++) tree(580 + (i % 5) * 40, 600 + Math.floor(i / 5) * 150, 'rund', 1);
  P('freizeitpark', 'Freizeitpark', 'vom Freizeitpark', 'zum Freizeitpark', 604, 616, '#cc5de8', { who: 'luna' });
  AREAS.freizeitpark = { x: 665, z: 650, r: 55 };
}

/* ---------- Kanton: Dörfer und Betriebe ---------- */
function doerfer() {
  for (const [x, z, ry] of [[250, 1106, Math.PI], [-900, -556, Math.PI], [250, -1206, 0], [1062, 20, Math.PI / 2]]) {
    reserve(x - 16, x + 16, z - 22, z + 22); church(x, z, ry, { L: 20, W: 10, h: 8, th: 22, tw: 5, sh: 11, clock: 2.6, c: 0xffffff, sc: 0x5a6e8c });
    const F = frame(x, z, ry), [fx, fz] = F(20, 14); if (!blocked(fx, fz, 3)) { const fy = H(fx, fz); cyl(fx, fy, fz, 2.4, .8, 0x9aa0a8, S, 'cyl16'); B.add('glass', TPL.cyl16, { x: fx, y: fy + .1, z: fz, sx: 4.2, sy: .8, sz: 4.2, c: 0x4dabf7 }); cyl(fx, fy, fz, .3, 2.4, 0x9aa0a8); addCircle(fx, fz, 2.5, 1).base = fy; }
    const [gx, gz] = F(-22, 10); swissFlag(gx, H(gx, gz), gz, ry);
  }
}
function zoo() {
  const x0 = -1170, x1 = -1035, z0 = 300, z1 = 470, h0 = Hb(-1100, 385); addFlat(x0, x1, z0, z1, h0, 18, true); reserve(x0, x1 + 4, z0, z1); reserve(x1, x1 + 24, 360, 410); addZone(x0, x1, z0, z1, 'grass');
  const y = h0 + .05;
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, 368], [x1, 402, x1, z1]]) fence(ax, az, bx, bz, 0x6b4226, 1.6);
  for (const s of [-1, 1]) { box(x1, y, 385 + s * 17, 2, 8, 2, 0x2f9e44); solid(x1, 385 + s * 17, 2, 2, 0, 8, y); }
  box(x1, y + 7.4, 385, 1.6, .8, 36, 0x2f9e44); psign('ZOO', x1 + .9, y + 9.6, 385, 10, Math.PI / 2, 0x2f9e44);
  flatq('tiles', -1090, y + .08, 385, 110, 8, 0xd9c9a3, 0, [25, 2]); flatq('tiles', -1100, y + .08, 385, 8, 160, 0xd9c9a3, 0, [2, 35]);
  // Gehege
  const elephant = (x, z, a) => { const F = frame(x, z, a); box(x, y + 1.2, z, 2.4, 2.4, 4, 0x9aa0a8, a); const [hx, hz] = F(0, 2.6); box(hx, y + 2.2, hz, 1.8, 1.8, 1.6, 0x9aa0a8, a); const [tx, tz] = F(0, 3.5); box(tx, y + .4, tz, .5, 2.2, .5, 0x9aa0a8, a); for (const s of [-1, 1]) { const [ex, ez] = F(s * 1.1, 2.4); box(ex, y + 2, ez, .2, 1.4, 1.2, 0x868e96, a); } for (const [lx, lz] of [[-.8, -1.3], [.8, -1.3], [-.8, 1.3], [.8, 1.3]]) { const [px, pz] = F(lx, lz); box(px, y, pz, .7, 1.3, .7, 0x868e96, a); } solid(x, z, 3, 5.5, a, 4, y); };
  const giraffe = (x, z, a) => { const F = frame(x, z, a); box(x, y + 2.6, z, 1.2, 1.4, 2.6, 0xf2c14e, a); for (const [lx, lz] of [[-.4, -1], [.4, -1], [-.4, 1], [.4, 1]]) { const [px, pz] = F(lx, lz); box(px, y, pz, .3, 2.6, .3, 0xe0a83a, a); } const neck = new THREE.Group(); const nm = new THREE.Mesh(new THREE.BoxGeometry(.5, 3.4, .5).translate(0, 1.7, 0), new THREE.MeshLambertMaterial({ color: 0xf2c14e })); neck.add(nm); const hd = new THREE.Mesh(new THREE.BoxGeometry(.6, .6, 1.2), new THREE.MeshLambertMaterial({ color: 0xe0a83a })); hd.position.set(0, 3.5, .35); neck.add(hd); const [nx, nz] = F(0, 1.1); neck.position.set(nx, y + 3.2, nz); neck.rotation.y = a; R.scene.add(neck); const ph = x; ANIM.push({ obj: neck, f: t => neck.rotation.x = .25 + Math.sin(t * .8 + ph) * .15 }); solid(x, z, 1.6, 3, a, 6, y); };
  const zebra = (x, z, a) => { const F = frame(x, z, a); box(x, y + 1, z, .9, 1, 2, 0xffffff, a); for (let i = -2; i <= 2; i++) { const [sx, sz] = F(0, i * .38); box(sx, y + .98, sz, .94, 1.04, .14, 0x1d1d1d, a); } const [hx, hz] = F(0, 1.3); box(hx, y + 1.6, hz, .45, .9, .7, 0xffffff, a); for (const [lx, lz] of [[-.3, -.7], [.3, -.7], [-.3, .7], [.3, .7]]) { const [px, pz] = F(lx, lz); box(px, y, pz, .2, 1, .2, 0x343a40, a); } solid(x, z, 1.2, 2.6, a, 2, y); };
  fence(-1160, 395, -1110, 395, 0x8d5a3b, 1.4); fence(-1160, 465, -1110, 465, 0x8d5a3b, 1.4);
  elephant(-1140, 430, .6); elephant(-1125, 445, 2.4); elephant(-1150, 410, -1);
  fence(-1090, 395, -1045, 395, 0x8d5a3b, 1.4); giraffe(-1070, 430, 1); giraffe(-1060, 450, 2.5); giraffe(-1080, 415, -.5);
  fence(-1160, 375, -1110, 375, 0x8d5a3b, 1.4); zebra(-1140, 340, .3); zebra(-1130, 325, 1.4); zebra(-1150, 355, 2); zebra(-1122, 350, -1);
  B.add('glass', TPL.cyl16, { x: -1068, y: y - .1, z: 335, sx: 30, sy: .3, sz: 20, c: 0x4dabf7 }); for (let i = 0; i < 6; i++) { const px = -1078 + i * 4, pz = 348 + (i % 2) * 2; box(px, y, pz, .6, 1, .5, 0x1d1d1d); box(px, y + .1, pz + .26, .45, .75, .05, 0xffffff); ball(px, y + 1.15, pz, .3, 0x1d1d1d); }
  for (let i = 0; i < 16; i++) { const tx = x0 + 8 + (i * 37) % (x1 - x0 - 16), tz = z0 + 8 + (i * 53) % (z1 - z0 - 16); if (!blocked(tx, tz, 4)) tree(tx, tz, i % 3 ? 'rund' : 'palme', 1); }
  P('zoo', 'Zoo', 'vom Zoo', 'zum Zoo', -1024, 385, '#2f9e44', { who: 'luna' });
  AREAS.zoo = { x: -1100, z: 385, r: 50 };
}
function kieswerk() {
  const cx = -170, cz = 1120, h0 = Hb(-170, 1085) + 1; addFlat(-260, -80, 1080, 1180, h0, 25, true); reserve(-262, -78, 1078, 1182); addZone(-260, -80, 1080, 1180, 'dirt');
  const y = h0;
  for (const [x, z, r, c] of [[-230, 1150, 11, 0xcbb896], [-205, 1160, 8, 0xa89a80], [-120, 1160, 10, 0xd8c9a8], [-100, 1140, 6, 0xbfae8c]]) { B.add(S, TPL.cone, { x, y, z, sx: r * 2, sy: r * .8, sz: r * 2, c }); addCircle(x, z, r * .8, r * .8).base = y; }
  B.add(S, TPL.cyl16, { x: cx, y, z: cz + 30, sx: 9, sy: 20, sz: 9, c: 0xdee2e6 }); B.add(S, TPL.cone, { x: cx, y: y + 20, z: cz + 30, sx: 9.4, sy: 3, sz: 9.4, c: 0x868e96 }); addCircle(cx, cz + 30, 4.6, 23).base = y;
  B.add(S, TPL.boxc, { x: cx - 30, y: y + 9, z: cz + 30, sx: 50, sy: 1.2, sz: 2, rz: -.36, c: 0x495057 }); if(livingEnabled(location.search)) LIVING_ANCHORS.conveyors.push({kind:'conveyor',x:cx-30,y:y+9,z:cz+30,r:26,phase:0}); for (let i = 0; i < 4; i++) box(cx - 48 + i * 12, y, cz + 30, .5, 3 + i * 4.3, .5, 0x343a40);
  building(cx + 30, cz + 20, 24, 14, 9, Math.PI, { c: 0xadb5bd, fac: 'fb', roof: 'flat', gy: y, noDoor: 1 });
  psign('KIESWERK', cx + 30, y + 7, cz + 12.6, 11, Math.PI, 0xf08c00);
  const truck = (x, z, a) => { const F = frame(x, z, a); box(x, y + .8, z, 2.6, 1.6, 6.5, 0xf5c400, a); const [kx, kz] = F(0, 4.1); box(kx, y + .8, kz, 2.5, 2.6, 2, 0xf5c400, a); const [wx, wz] = F(0, 5.12); box(wx, y + 2.1, wz, 2.2, .9, .05, 0x1b2330, a); B.add(S, TPL.boxc, { x, y: y + 3.1, z, sx: 2.7, sy: 1.6, sz: 6.4, ry: a, rx: -.08, c: 0xd9a400 }); for (const [lx, lz] of [[-1.2, -2.4], [1.2, -2.4], [-1.2, 3.8], [1.2, 3.8]]) { const [px, pz] = F(lx, lz); B.add(S, TPL.cyl, { x: px, y: y + .6, z: pz, sx: 1.2, sy: .5, sz: 1.2, rz: Math.PI / 2, ry: a, c: 0x1e1e1e }); } solid(x, z + 1, 2.8, 9, a, 3.6, y); };
  truck(cx + 5, cz - 10, .4); truck(cx - 45, cz - 15, 2);
  const ex = cx - 15, ez = cz + 2; box(ex, y, ez, 3.2, 1.6, 4, 0xf08c00); box(ex, y + 1.6, ez - .5, 3, 2.2, 2.6, 0xf08c00); box(ex, y + 2, ez - 1.8, 2.6, 1.4, .05, 0x1b2330);
  const arm = new THREE.Group(), am = new THREE.MeshLambertMaterial({ color: 0xf08c00 }); const a1 = new THREE.Mesh(new THREE.BoxGeometry(.6, .6, 6).translate(0, 0, 3), am); a1.rotation.x = -.5; arm.add(a1); const bk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1), new THREE.MeshLambertMaterial({ color: 0x495057 })); bk.position.set(0, 2.2, 5.6); arm.add(bk);
  arm.position.set(ex, y + 2.8, ez + 1); R.scene.add(arm); ANIM.push({ obj: arm, f: t => { arm.rotation.y = Math.sin(t * .5) * .8; arm.rotation.x = Math.sin(t * 1.1) * .15; } }); solid(ex, ez, 3.4, 4.2, 0, 4, y);
  P('kieswerk', 'Kieswerk', 'vom Kieswerk', 'zum Kieswerk', cx + 30, cz - 2, '#f08c00', { who: 'fred' });
  AREAS.kieswerk = { x: cx - 20, z: cz + 10, r: 45, avoid: [[cx, cz + 30, 8]] };
}
function schoggi() { // zwischen Seeweg und Seeufer, Front zur Strasse (Süden)
  const r = road('seeweg'); let bi = 0; for (let i = 0; i < r.n; i++) if (Math.abs(r.X[i] - 470) < Math.abs(r.X[bi] - 470)) bi = i;
  const cx = 470, rz = r.Z[bi], cz = rz + 36, h0 = Math.max(H(cx, rz + 12), WATER + 1.6);
  addFlat(cx - 50, cx + 50, cz - 20, cz + 16, h0, 16, true); reserve(cx - 52, cx + 52, cz - 22, cz + 18);
  const ry = Math.PI, F = frame(cx, cz, ry);
  const gy = building(cx, cz, 60, 26, 12, ry, { c: 0xe8d5b5, fac: 'fb', roof: 'flat', gy: h0, noDoor: 1 });
  { const [x, z] = F(22, -6); cyl(x, gy, z, 1.6, 26, 0x8a4a32); }
  { const [x, z] = F(0, 13.3); psign('SCHOGGIFABRIK', x, gy + 9, z, 16, ry, 0x5c3b1e); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const [x, z] = F(-12.5 + i * 5, -2.5 + j * 5); box(x, gy + 12, z, 4.6, 1.6, 4.6, 0x5c3b1e, ry); }
  box(cx, gy + 12.6, cz, 32, .4, 12, 0x4a2e18, ry);
  const [px, pz] = F(0, 22);
  P('schoggi', 'Schoggifabrik', 'von der Schoggifabrik', 'zur Schoggifabrik', px, pz, '#5c3b1e', { who: 'bruno' });
}
function stadion() { // Fussballstadion zwischen Limmat und Bahn
  const cx = 224, cz = 130, h0 = Hb(cx, cz) + .2; addFlat(cx - 34, cx + 34, cz - 45, cz + 45, h0, 12, true); reserve(cx - 34, cx + 34, cz - 45, cz + 45);
  const y = h0 + .04, PW = 36, PL = 60;
  for (let i = 0; i < 10; i++) flatq(S, cx, y, cz - PL / 2 + PL / 20 + i * PL / 10, PW + 6, PL / 10, i % 2 ? 0x3f9b46 : 0x4caf50);
  const line = (x, z, w, d) => flatq(S, x, y + .03, z, w, d, 0xffffff);
  line(cx - PW / 2, cz, .3, PL); line(cx + PW / 2, cz, .3, PL); line(cx, cz - PL / 2, PW, .3); line(cx, cz + PL / 2, PW, .3); line(cx, cz, PW, .3);
  for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * 6.2832; B.add(S, TPL.ground, { x: cx + Math.sin(a) * 8, y: y + .03, z: cz + Math.cos(a) * 8, sx: .3, sz: 2.2, ry: a + Math.PI / 2, c: 0xffffff }); }
  for (const e of [-1, 1]) { line(cx, cz + e * (PL / 2 - 7), 20, .3); line(cx - 10, cz + e * (PL / 2 - 3.5), .3, 7); line(cx + 10, cz + e * (PL / 2 - 3.5), .3, 7);
    const gz = cz + e * (PL / 2 + .8); box(cx - 3.6, y, gz, .2, 2.4, .2, 0xffffff); box(cx + 3.6, y, gz, .2, 2.4, .2, 0xffffff); box(cx, y + 2.3, gz, 7.4, .2, .2, 0xffffff); box(cx, y, gz + e * 1.2, 7.4, 2.4, .05, 0xdee2e6); solid(cx - 3.6, gz, .4, .4, 0, 2.4, y); solid(cx + 3.6, gz, .4, .4, 0, 2.4, y); }
  const cols = [0x1f6feb, 0xffffff, 0x1f6feb];
  for (const sd of [-1, 1]) { // Längstribünen mit Dach
    for (let t = 0; t < 3; t++) { const x = cx + sd * (PW / 2 + 5 + t * 3); box(x, y, cz, 3, 1.6 + t * 1.6, PL + 4, cols[t]); }
    const xo = cx + sd * (PW / 2 + 12.5); box(xo, y, cz, 1, 9, PL + 4, 0xadb5bd); box(cx + sd * (PW / 2 + 8), y + 9, cz, 10, .4, PL + 6, 0xdee2e6);
    solid(cx + sd * (PW / 2 + 8.5), cz, 10, PL + 4, 0, 9, y);
  }
  for (const e of [-1, 1]) for (const sx of [-1, 1]) { // Kurven mit Einfahrt in der Mitte
    const x = cx + sx * 12, zz = cz + e * (PL / 2 + 5);
    for (let t = 0; t < 3; t++) box(x, y, zz + e * t * 2.4, 14, 1.4 + t * 1.4, 2.4, cols[t]);
    solid(x, zz + e * 2.4, 14, 7.2, 0, 4.2, y);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { // Flutlichtmasten
    const x = cx + sx * (PW / 2 + 14), z = cz + sz * (PL / 2 + 8); cyl(x, y, z, .45, 24, 0x868e96, S, 'cyl6'); box(x, y + 23, z, 4, 2.4, .6, 0x495057, sx > 0 ? Math.PI / 4 * sz : -Math.PI / 4 * sz); box(x, y + 23.2, z, 3.6, 2, .7, 0xfff9db, sx > 0 ? Math.PI / 4 * sz : -Math.PI / 4 * sz, 'emis'); solid(x, z, 1.2, 1.2, 0, 24, y);
  }
  psign('STADION', cx, y + 10.5, cz - PL / 2 - 13, 12, Math.PI, 0x1f6feb); for (const sx of [-1, 1]) { box(cx + sx * 6.6, y, cz - PL / 2 - 12.8, .5, 12, .5, 0x495057); solid(cx + sx * 6.6, cz - PL / 2 - 12.8, .6, .6, 0, 12, y); }
  P('stadion', 'Stadion', 'vom Stadion', 'zum Stadion', cx, cz - PL / 2 - 16, '#1f6feb');
  AREAS.stadion = { x: cx, z: cz, r: 24 };
}
function windpark() {
  for (const [x, z] of [[880, 880], [960, 960], [1040, 860], [-880, 1000]]) {
    const y = H(x, z); B.add(S, TPL.cyl16, { x, y, z, sx: 2.2, sy: 44, sz: 2.2, c: 0xf8f9fa }); addCircle(x, z, 1.2, 44).base = y;
    box(x, y + 43.5, z - .5, 2.4, 2.4, 5, 0xf1f3f5);
    const rot = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0xffffff });
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 18, .3).translate(0, 9, 0), m); b.rotation.z = i * Math.PI * 2 / 3; rot.add(b); }
    rot.position.set(x, y + 44.7, z + 2.2); R.scene.add(rot); const ph = x * .01; ANIM.push({ obj: rot, f: (t, dt) => rot.rotation.z += dt * (.9 + ph * .05) });
  }
}

/* ---------- Wälder, Bäume, Felsen ---------- */
function nature() {
  const r = rng(99); let n = 0;
  for (let i = 0; i < 16000 && n < 3400; i++) {
    const x = (r() - .5) * 2440, z = (r() - .5) * 2440;
    const m = Math.max(Math.abs(x), Math.abs(z)); if (m < 440) continue;
    const forest = (x < -280 && z > 380 && z < 900 && x > -700) || (x < -620 && z > -80 && z < 280) || (x > 880 && z < -500) ? 1 : 0, mountain = Math.hypot(x, z - 800) < 330 ? 1 : 0;
    const dens = forest ? .9 : mountain ? .45 : m > 1080 ? .7 : .2;
    if (r() > dens) continue;
    if (shoreDist(x, z) < 45 || riverDist(x, z) < 22) continue;
    const y = H(x, z); if (y < WATER + .5 || y > 95) continue;
    const rn = roadNear(x, z); if (rn && rn.e < 6) continue;
    if (inRes(x, z) || blocked(x, z, 3)) continue;
    const type = mountain || (forest && r() < .55) || m > 1000 ? 'tanne' : r() < .15 ? 'busch' : 'rund';
    tree(x, z, type, .8 + r() * .7); n++;
    if (mountain && r() < .12) { const rx = x + 6, rz = z + 4; rock(rx, H(rx, rz), rz, 1.5 + r() * 2, 0x868e96, .7); }
  }
  // Höfe und Plätze in der Stadt: einzelne Bäume
  for (let i = 0; i < 2600 && n < 4100; i++) {
    const x = (r() - .5) * 880, z = -430 + r() * 860, k = quarter(x, z);
    if (!k || k === 'alt' || k === 'city' || k === 'ind' || r() < .45) continue;
    if (riverDist(x, z) < 20 || inRes(x, z) || blocked(x, z, 4) || roadNear(x, z)?.e < 5) continue;
    tree(x, z, r() < .2 ? 'tanne' : 'rund', .7 + r() * .4); n++;
  }
}
// Check the entire clearance disc across collision-grid boundaries, not just the anchor cell.
function forestBlocked(x,z,m) {
  const seen=new Set();
  for(const dx of [-m,0,m])for(const dz of [-m,0,m])for(const c of collidersAt(x+dx,z+dz)){
    if(seen.has(c))continue;seen.add(c);
    if(c.t===1){if(Math.hypot(x-c.x,z-c.z)<c.r+m)return true;}
    else {const dx=x-c.cx,dz=z-c.cz,lx=dx*c.c-dz*c.s,lz=dx*c.s+dz*c.c;
      if(Math.hypot(Math.max(0,Math.abs(lx)-c.hx),Math.max(0,Math.abs(lz)-c.hz))<m)return true;}
  }return false;
}
function addForests() {
  if(new URLSearchParams(location.search).get('forest')==='off')return;
  const {plants,counts}=planForest(treeAnchors,({x,z,scale})=>{
    if(Math.max(Math.abs(x),Math.abs(z))>1200 || shoreDist(x,z)<48 || riverDist(x,z)<28)return false;
    const rn=roadNear(x,z);if(rn&&rn.e<9)return false;
    if(RES.some(([a,b,c,d])=>x>a-8&&x<b+8&&z>c-8&&z<d+8))return false;
    if(Object.values(AREAS).some(a=>Math.hypot(x-a.x,z-a.z)<a.r+12))return false;
    if(Object.values(PLACES).some(a=>Math.hypot(x-a.x,z-a.z)<22))return false;
    if(surfaceAt(x,z)!=='grass'||forestBlocked(x,z,Math.max(3.5,scale*2.4)))return false;
    const y=H(x,z);if(y< WATER+.8||y>79)return false;
    const slope=Math.hypot(H(x+3,z)-H(x-3,z),H(x,z+3)-H(x,z-3))/6;
    return slope<.65;
  });
  // Keep the original world random stream untouched, including later consumers.
  const original=R, local=rng(89117);R=Object.assign(()=>local,{scene:original.scene,waterMat:original.waterMat,rampMat:original.rampMat});
  try{for(const p of plants){tree(p.x,p.z,p.type,p.scale);if(p.type!=='busch')forestCover.add(p.x,p.z);}}
  finally{R=original;}
  forestStats={enabled:true,added:plants.length,counts};
}
const NOGO = [[550, 870, -260, 250], [520, 790, -590, -340], [-780, -540, -320, -60], [-870, -450, 200, 380], [550, 780, 550, 780], [-560, -380, 470, 640], [-520, -420, 645, 695], [-30, 30, 750, 815], [-340, -160, -640, -570]];

export async function buildPlaces(builder, ctx, staged=false) {
  B = builder; const seeded = rng(7);
  R = Object.assign(() => seeded, { scene: ctx.scene, waterMat: ctx.waterMat, rampMat: ctx.rampMat });
  shopAtlas = signAtlas(SHOPS, 256, 64, 4); placeAtlas = signAtlas(PSIGNS, 512, 128, 3);
  for (const q of NOGO) reserve(...q);
  hauptbahnhof(); altstadt(); werkstatt(); tanke(); feuerwehr(); schule(); seeufer(); doerfer(); if(staged)await nextFrame();
  berg(); hafen(); leuchtturm(); strandbar(); rennstrecke(); stuntpark(); bauernhof(); flugplatz(); camping(); freizeitpark(); zoo(); kieswerk(); schoggi(); stadion(); windpark();
  if(staged)await nextFrame(); suburbs(); cityPlaces(); if(staged)await nextFrame();
  for (const r of ROADS) if (!r.id.startsWith('p11_') && (r.city || r.id === 'ring')) streetLife(r);
  if(staged)await nextFrame(); nature();
  if(staged)await nextFrame(); addForests();
  if(staged)await nextFrame();
  if(expanded) greaterZurichPlaces();
  return {};
}

// Separate deterministic stream: do not perturb old place generation.
function greaterZurichPlaces(){
 const original=R,local=rng(110311);R=Object.assign(()=>local,{scene:original.scene,waterMat:original.waterMat,rampMat:original.rampMat});
 try{
  const start=FOOT.length;
  for(const r of ROADS)if(r.id.startsWith('p11_')&&r.city)frontage(r,districtStyle);
  for(const f of FOOT.slice(start))if(f.shop){const [x,z]=frame(f.x,f.z,f.ry)(0,f.d/2+.12);shopSign(Math.floor(local()*SHOPS.length),x,f.gy+4.35,z,Math.min(f.w-2,6),f.ry);}
  // Put markers on reachable roadside spaces, not inside buildings or water.
  const destination=(id,name,roadId,col,ratio=.5)=>{const r=road(roadId);if(!r)return;for(const delta of [0,18,-18,36,-36,60,-60,90,-90]){const p=posAt(r,Math.max(12,Math.min(r.len-12,r.len*ratio+delta)));for(const sd of [1,-1]){const off=r.w/2+1.6,x=p.x-p.tz*off*sd,z=p.z+p.tx*off*sd;if(H(x,z)<WATER+.4||blocked(x,z,1.5)||onOtherRoad(x,z,r,.5))continue;P(id,name,'von '+name,'nach '+name,x,z,col);return;}}};
  for(const d of DISTRICTS)destination('p11_'+d.id,d.name,d.road,'#2474b5');
  destination('p11_pass','Albis-Aussicht','p11_albis','#2f855a',.52);
  destination('p11_berg','Uetliberg-Höhenstrasse','p11_uetliberg','#2f855a',.42);
  destination('p11_airport','Flughafen Nord','p11_airport_access','#1864ab',.38);
  // Terminal and hangars along the northern airfield; flat terrain is set before road sampling.
  for(const [x,z,w,d,h,c] of [[-1180,2245,94,32,11,0xe2e8ee],[-1000,2245,62,28,10,0xc8d1d9],[-1350,2250,48,30,9,0xb8c0c8]])if(fits(x,z,w,d,0,road('p11_airport_access'))){building(x,z,w,d,h,0,{c,roof:'flat',fac:'fb',noDoor:1,st:'ind'});psign('FLUGPLATZ',x,H(x,z)+h*.65,z+d/2+.2,Math.min(w-2,18),0,0x1864ab);}
  for(const [x,z] of [[-1080,2220],[-1100,2200]])if(!blocked(x,z,1.5)&&!(roadNear(x,z)?.e<1.5))lamp(x,z,0);
  destination('p11_rast','Nordring-Rastplatz','p11_nordring','#f08c00',.65);
  // Actual small rest building at a clear roadside location.
  const rest=PLACES.p11_rast;if(rest){const r=road('p11_nordring'),p=posAt(r,r.len*.65);for(const sd of [1,-1]){const off=r.w/2+22,x=p.x-p.tz*off*sd,z=p.z+p.tx*off*sd,ry=Math.atan2(p.tz*sd,-p.tx*sd);if(fits(x,z,15,9,ry,r)){building(x,z,15,9,5,ry,{c:0xe9dec8,roof:'gable',st:'dorf'});break;}}}
  for(const r of ROADS)if(r.id.startsWith('p11_')&&r.city)streetLife(r,28);
  // Natural clusters beyond the old map. Reject roads, houses, shore and steep slopes.
  let added=0;for(let i=0;i<12000&&added<2300;i++){const x=(local()-.5)*4860,z=(local()-.5)*4860;if(Math.max(Math.abs(x),Math.abs(z))<1280||districtStyle(x,z)||shoreDist(x,z)<28||riverDist(x,z)<23)continue;const y=H(x,z),rn=roadNear(x,z);if(y<WATER+.8||y>115||rn&&rn.e<7||blocked(x,z,3)||surfaceAt(x,z)!=='grass')continue;const sl=Math.hypot(H(x+3,z)-H(x-3,z),H(x,z+3)-H(x,z-3))/6;if(sl>.6)continue;const grove=.5+.5*Math.sin(x*.009+z*.006)*Math.cos(z*.012);if(local()> .10+.52*grove*(y>18?1:.5))continue;tree(x,z,y>40||local()<.35?'tanne':'rund',.85+local()*.65);forestCover.add(x,z);added++;}
 }finally{R=original;}
}
