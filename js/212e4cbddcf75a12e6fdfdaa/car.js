// Automodelle (aus Profilen erzeugt) und Fahrphysik
import * as THREE from 'three';
import { toCreasedNormals, mergeGeometries } from './three-extra.js';
import { CARS, PAINTS, ACCENTS, RIMSTYLES, RIMCOLORS, WHEELSIZES, SUSPENSIONS, SPOILERS, NEONS, NITROS, ENGINES, TIRES } from './data.js';
import { clamp, lerp, sstep, canvasTex, textFit, wrapA } from './util.js';

import {utilityOf,utilitySpec,trailerSpec,stepEquipment} from './utility-vehicles.js';

import {physicsProfile} from './vehicle-physics.js';
import {tunedDimensions,tunedProfile} from './workshop-policy.js';
export const p14Enabled=new URLSearchParams(location.search).get('p14')!=='off';
const p8Cars=new URLSearchParams(location.search).get('p8')!=='off'&&new URLSearchParams(location.search).get('carDetail')!=='off';
const find = (l, id) => l.find(x => x.id === id) || l[0];
// Profile: L Länge, W Breite, rw Radradius, tw Reifenbreite, wb Radstand, ax Achsversatz, cl Bodenfreiheit,
// tb Heck unten, tail Heck oben, deck Kofferraum, belt Gürtellinie, rb Heckscheibe unten, rt Dach hinten, H Dachhöhe,
// wt Dach vorne, ws Frontscheibe unten, hood Motorhaube, nose Nase, cw Kabinenbreite, tu Einzug oben
const SPEC = {
  flitzer: { L: 3.9, W: 1.78, rw: .33, tw: .24, wb: 2.45, ax: 0, cl: .2, tb: .36, tail: .92, deck: .98, belt: 1.0, rb: -1.78, rt: -1.6, H: 1.5, wt: -.05, ws: .6, hood: .88, nose: .62, cw: .86, tu: .16 },
  roadster: { L: 4.1, W: 1.8, rw: .34, tw: .26, wb: 2.4, ax: -.05, cl: .17, tb: .32, tail: .76, deck: .8, belt: .82, rb: -.75, ws: .45, hood: .8, nose: .55, open: 1 },
  rallye: { L: 4.0, W: 1.84, rw: .37, tw: .27, wb: 2.5, ax: 0, cl: .32, tb: .48, tail: 1.02, deck: 1.06, belt: 1.1, rb: -1.82, rt: -1.66, H: 1.62, wt: 0, ws: .62, hood: 1.0, nose: .78, cw: .86, tu: .16 },
  gt: { L: 4.5, W: 1.9, rw: .35, tw: .28, wb: 2.7, ax: .05, cl: .16, tb: .3, tail: .8, deck: .84, belt: .86, rb: -1.05, rt: -.55, H: 1.26, wt: .08, ws: .58, hood: .8, nose: .5, cw: .8, tu: .2 },
  retro: { L: 4.3, W: 1.76, rw: .34, tw: .25, wb: 2.5, ax: 0, cl: .2, tb: .42, tail: .72, deck: .78, belt: .84, rb: -1.0, rt: -.5, H: 1.3, wt: .02, ws: .42, hood: .84, nose: .64, cw: .8, tu: .22, retro: 1 },
  muscle: { L: 4.8, W: 2.0, rw: .37, tw: .32, wb: 2.85, ax: .05, cl: .2, tb: .38, tail: .9, deck: .93, belt: .96, rb: -1.25, rt: -.72, H: 1.34, wt: 0, ws: .5, hood: .94, nose: .8, cw: .82, tu: .15, scoop: 1 },
  elektro: { L: 4.6, W: 1.95, rw: .36, tw: .28, wb: 2.85, ax: 0, cl: .18, tb: .36, tail: .84, deck: .86, belt: .88, rb: -1.55, rt: -1.05, H: 1.4, wt: .3, ws: .95, hood: .8, nose: .6, cw: .82, tu: .2, ev: 1 },
  polizei: { L: 4.6, W: 1.9, rw: .35, tw: .28, wb: 2.75, ax: .05, cl: .18, tb: .32, tail: .84, deck: .88, belt: .9, rb: -1.1, rt: -.62, H: 1.36, wt: .05, ws: .6, hood: .82, nose: .56, cw: .82, tu: .18, police: 1 },
  hyper: { L: 4.7, W: 2.06, rw: .35, tw: .32, wb: 2.75, ax: -.05, cl: .12, tb: .28, tail: .74, deck: .76, belt: .74, rb: -1.35, rt: -.85, H: 1.12, wt: .3, ws: .8, hood: .62, nose: .38, cw: .74, tu: .26, hyper: 1 },
  formel: { L: 4.6, W: 1.9, rw: .36, tw: .42, wb: 3.0, ax: 0, cl: .1, formula: 1 },
};
export const specOf = id => SPEC[id] || utilitySpec(id) || SPEC.flitzer;

/* ---------- Materialien ---------- */
function paintMat(p, extra = {}) {
  const f = p.fin || 'gloss', o = { color: p.hex, ...extra };
  if (f === 'metal') Object.assign(o, { metalness: .55, roughness: .28 });
  else if (f === 'matte') Object.assign(o, { metalness: .05, roughness: .75 });
  else if (f === 'chrome') Object.assign(o, { metalness: 1, roughness: .06 });
  else if (f === 'pearl') Object.assign(o, { metalness: .35, roughness: .18, emissive: 0x1a1420 });
  else Object.assign(o, { metalness: .15, roughness: .22 });
  return p8Cars ? new THREE.MeshPhysicalMaterial({...o,clearcoat:f==='matte'?.04:.72,clearcoatRoughness:f==='matte'?.8:.16}) : new THREE.MeshStandardMaterial(o);
}
const SHARED = {};
const shared = (k, f) => SHARED[k] || (SHARED[k] = f());
const M = {
  glass: () => shared('glass', () => new THREE.MeshStandardMaterial({ color: 0x1b2330, metalness: .55, roughness: .06 })),
  chrome: () => shared('chrome', () => new THREE.MeshStandardMaterial({ color: 0xe8edf2, metalness: 1, roughness: .1 })),
  dark: () => shared('dark', () => new THREE.MeshStandardMaterial({ color: 0x1c1d22, metalness: .1, roughness: .7 })),
  rubber: () => shared('rubber', () => new THREE.MeshStandardMaterial({ color: 0x18181a, metalness: 0, roughness: .92 })),
  light: () => shared('light', () => new THREE.MeshStandardMaterial({ color: 0xfffbe8, emissive: 0xfff3c4, emissiveIntensity: .9, metalness: .2, roughness: .2 })),
  tail: () => shared('tail', () => new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xc00000, emissiveIntensity: .7, roughness: .3 })),
  caliper: () => shared('caliper', () => new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: .4 })),
  seat: () => shared('seat', () => new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: .85 })),
  white: () => shared('white', () => new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: .5 })),
};
const VCOL = { glass: 0x1b2330, chrome: 0xd7dde3, dark: 0x1c1d22, rubber: 0x18181a, light: 0xfff4d0, tail: 0xe02020, caliper: 0xd02020, seat: 0x2b2d33, white: 0xf0f0f0 };

/* ---------- Geometrie-Helfer ---------- */
const bx = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
const cyl = (r1, r2, h, seg, x, y, z, axis = 'y') => { const g = new THREE.CylinderGeometry(r1, r2, h, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; };
function extrudeProfile(pathFn, depth, bevel, seg = 8) {
  const s = new THREE.Shape(); pathFn(s);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.01, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: seg });
  g.rotateY(-Math.PI / 2); g.translate((depth - 2 * bevel) / 2, 0, 0);
  return g;
}
function topProfile(S) {
  const L2 = S.L / 2, zf = S.wb / 2 + S.ax, zr = -S.wb / 2 + S.ax, at = S.rw + .07 + S.rw + .08;
  let t = [[-L2 + .03, S.tail], [-L2 + .35, S.deck], [S.rb, S.belt], [S.ws, S.belt + .02], [S.ws + (L2 - S.ws) * .45, S.hood], [L2 - .1, S.nose + .07]];
  t.sort((a, b) => a[0] - b[0]);
  const yAt = z => { for (let i = 0; i < t.length - 1; i++) if (z >= t[i][0] && z <= t[i + 1][0]) return lerp(t[i][1], t[i + 1][1], (z - t[i][0]) / (t[i + 1][0] - t[i][0])); return t[t.length - 1][1]; };
  for (const z of [zf, zr]) if (yAt(z) < at) { t = t.filter(p => Math.abs(p[0] - z) > .35); t.push([z - .3, at - .02], [z + .3, at - .02]); t.sort((a, b) => a[0] - b[0]); }
  return t;
}

/* ---------- Teile eines Autos ---------- */
// liefert {pieces:[{k,g}], wheels:[{x,z,r,side,front}], spec, ...Ankerpunkte}
function bodyPieces(id, look, opts = {}) {
  const S = specOf(id), P = [], add = (k, g) => P.push({ k, g });
  const L2 = S.L / 2, zf = S.wb / 2 + S.ax, zr = -S.wb / 2 + S.ax, ra = S.rw + .07;
  const info = { exh: [], roofY: S.H || S.belt + .3, deckY: S.deck || .8, deckZ: -L2 + .45 };
  if (S.utility) return utilityPieces(S,look,P,add,info,zf,zr);
  if (S.formula) return formulaPieces(S, look, P, add, info, zf, zr);
  const bev = .07, top = topProfile(S);
  // Karosserie unten
  let g = extrudeProfile(s => {
    s.moveTo(L2, S.nose - .12); s.lineTo(L2 - .2, S.cl);
    s.lineTo(zf + ra, S.cl); s.lineTo(zf + ra, S.rw); s.absarc(zf, S.rw, ra, 0, Math.PI, false); s.lineTo(zf - ra, S.cl);
    s.lineTo(zr + ra, S.cl); s.lineTo(zr + ra, S.rw); s.absarc(zr, S.rw, ra, 0, Math.PI, false); s.lineTo(zr - ra, S.cl);
    s.lineTo(-L2 + .15, S.cl); s.lineTo(-L2, S.tb);
    s.lineTo(top[0][0], top[0][1]); s.splineThru(top.slice(1).map(([z, y]) => new THREE.Vector2(z, y)));
    s.lineTo(L2, S.nose); s.lineTo(L2, S.nose - .12);
  }, S.W, bev, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = sstep(L2 - .75, L2 + .1, Math.abs(z)); p.setX(i, p.getX(i) * (1 - .11 * k)); }
  add('paint', toCreasedNormals(g, .6));
  const beltAt = z => { for (let i = 0; i < top.length - 1; i++) if (z >= top[i][0] && z <= top[i + 1][0]) return lerp(top[i][1], top[i + 1][1], (z - top[i][0]) / (top[i + 1][0] - top[i][0])); return S.belt; };
  // Kabine
  if (!S.open) {
    const cab = [[S.rb, S.belt], [S.rt, S.H - .05], [S.rt + .22, S.H], [S.wt - .18, S.H], [S.wt, S.H - .05], [S.ws, S.belt + .02]], cw = S.W * S.cw;
    const gc = extrudeProfile(s => { s.moveTo(cab[0][0], cab[0][1] - .06); cab.forEach(([z, y]) => s.lineTo(z, y)); s.lineTo(S.ws, S.belt - .04); }, cw, .04, 4);
    const pc = gc.attributes.position;
    for (let i = 0; i < pc.count; i++) { const y = pc.getY(i), k = clamp((y - S.belt) / (S.H - S.belt), 0, 1); pc.setX(i, pc.getX(i) * (1 - S.tu * k)); }
    add('glass', toCreasedNormals(gc, .5));
    const rw = cw * (1 - S.tu) + .05, rz0 = S.rt + .04, rz1 = S.wt - .02;
    add('accent', extrudeProfile(s => { s.moveTo(rz0, S.H - .06); s.lineTo(rz0 + .2, S.H + .03); s.lineTo(rz1 - .18, S.H + .03); s.lineTo(rz1, S.H - .06); s.lineTo(rz0, S.H - .06); }, rw, .03, 2));
    const hw = y => cw / 2 * (1 - S.tu * clamp((y - S.belt) / (S.H - S.belt), 0, 1)) + .012;
    const _up = new THREE.Vector3(0, 1, 0);
    const pillar = (z0, y0, z1, y1, t = .09) => { for (const sd of [-1, 1]) { const p0 = new THREE.Vector3(sd * hw(y0), y0, z0), p1 = new THREE.Vector3(sd * hw(y1), y1, z1), len = p0.distanceTo(p1) + .02; const g = new THREE.BoxGeometry(.05, t, len).applyMatrix4(new THREE.Matrix4().lookAt(p0, p1, _up)); g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2); add('accent', g); } };
    pillar(S.ws, S.belt + .02, S.wt, S.H - .03); pillar(S.rb, S.belt, S.rt, S.H - .03, .14);
    const bz = lerp(S.rt, S.wt, .5); pillar(bz - .02, S.belt, bz + .02, S.H - .02, .08);
    for (const sd of [-1, 1]) { add('accent', bx(.07, .11, .2, sd * (S.W / 2 + .04), S.belt + .12, S.ws - .16)); add('dark', bx(.16, .04, .05, sd * (S.W / 2 - .04), S.belt + .08, S.ws - .12)); add('glass', bx(.01, .08, .16, sd * (S.W / 2 + .08), S.belt + .12, S.ws - .16)); }
    info.roofY = S.H + .03; info.roofZ = lerp(S.rt, S.wt, .45);
  } else {
    // Cabrio: Scheibe, Sitze, Überrollbügel
    const a = .55, ws = bx(S.W * .8, .45, .05, 0, S.belt + .2, S.ws - .08, -a); add('glass', ws);
    add('accent', bx(S.W * .82, .05, .07, 0, S.belt + .39, S.ws - .19, -a));
    for (const sd of [-1, 1]) { add('seat', bx(.5, .12, .5, sd * .38, S.belt - .02, -.35)); add('seat', bx(.5, .55, .12, sd * .38, S.belt + .22, -.62, .15)); add('chrome', new THREE.TorusGeometry(.22, .035, 6, 12, Math.PI).translate(sd * .38, S.belt + .2, -.78)); }
    add('dark', bx(S.W * .78, .04, 1.5, 0, S.belt - .02, -.2)); add('dark', cyl(.16, .16, .04, 12, -.38, S.belt + .25, .1, 'z'));
    info.roofY = S.belt + .5; info.roofZ = -.3;
  }
  // Lichter, Grill, Unterboden, Auspuff
  const ny = S.nose + .02, hy = beltAt(L2 - .3);
  for (const sd of [-1, 1]) {
    if (S.retro) { add('chrome', cyl(.16, .16, .14, 14, sd * S.W * .32, ny + .08, L2 + .02, 'z')); add('light', cyl(.13, .13, .04, 14, sd * S.W * .32, ny + .08, L2 + .09, 'z')); }
    else if (S.ev) add('light', bx(S.W * .8, .055, .08, 0, ny + .02, L2 + .05));
    else { add('dark', bx(S.W * .3, .14, .1, sd * S.W * .3, lerp(ny, hy, .4), L2 + .01, -.35)); add('light', bx(S.W * .24, .09, .06, sd * S.W * .31, lerp(ny, hy, .4) + .01, L2 + .05, -.35)); }
    add('tail', S.ev ? bx(S.W * .86, .08, .06, 0, S.tail - .1, -L2 - .06) : bx(S.W * .3, .13, .08, sd * S.W * .3, S.tail - .13, -L2 - .05));
    if (!S.ev) add('light', bx(.12, .07, .04, sd * S.W * .12, S.tail - .13, -L2 - .07));
    info.exh.push([sd * .38, S.cl + .12, -L2 - .14]);
    if (!S.ev) add('chrome', cyl(.06, .06, .22, 10, sd * .38, S.cl + .12, -L2 - .03, 'z'));
  }
  if (!S.ev) { add('dark', bx(S.W * .46, .17, .08, 0, S.nose - .04, L2 + .04)); add('chrome', bx(S.W * .48, .025, .09, 0, S.nose + .05, L2 + .04)); }
  add('dark', bx(S.W * .86, .1, S.L * .78, 0, S.cl + .05, 0));
  add('dark', bx(S.W * .9, .2, .12, 0, S.cl + .1, -L2 - .02));
  add('dark', bx(S.W * .84, .12, .1, 0, S.cl + .08, L2 - .02));
  if (S.retro) for (const zz of [L2 + .1, -L2 - .1]) add('chrome', bx(S.W * .92, .09, .08, 0, S.cl + .2, zz));
  if (S.scoop) { add('dark', bx(.7, .14, .7, 0, S.hood + .05, L2 * .4)); add('accent', bx(.78, .06, .78, 0, S.hood + .13, L2 * .4)); }
  if (S.hyper) { add('accent', bx(.06, .34, 1.1, 0, S.belt + .2, -L2 + .9)); for (const sd of [-1, 1]) add('dark', bx(.05, .3, .9, sd * (S.W / 2 + .005), S.belt - .25, -.65)); for (let i = -2; i <= 2; i++) add('dark', bx(.04, .18, .5, i * .3, S.cl + .1, -L2 + .2)); }
  if (id === 'rallye') { add('dark', bx(.5, .12, .7, 0, S.H + .08, .1)); for (let i = -1.5; i <= 1.5; i++) add('light', cyl(.08, .08, .06, 10, i * .3, S.H + .12, S.wt - .05, 'z')); for (const sd of [-1, 1]) add('dark', bx(.24, .3, .03, sd * S.W * .38, S.cl + .05, zr - ra - .05)); add('chrome', bx(S.W * .6, .06, .3, 0, S.cl, L2 - .25)); }
  if (S.police) { info.bar = [0, S.H + .1, lerp(S.rt, S.wt, .55)]; add('dark', bx(1.0, .06, .26, 0, S.H + .05, info.bar[2])); }
  // Spoiler
  const sp = find(SPOILERS, look.spoiler).id; info.deckY = beltAt(-L2 + .4); info.deckZ = -L2 + .38;
  if (sp !== 'kein') {
    const dy = info.deckY, dz = info.deckZ;
    if (sp === 'lippe') add('accent', bx(S.W * .84, .05, .22, 0, dy + .04, -L2 + .2, .25));
    else {
      const q = { klein: [.18, .86, .32], gross: [.38, .98, .42], renn: [.56, 1.06, .5], doppel: [.56, 1.06, .48] }[sp], mk = sp === 'klein' || sp === 'gross' ? 'accent' : 'dark';
      for (const sd of [-1, 1]) add('dark', bx(.06, q[0], .14, sd * S.W * .3, dy + q[0] / 2, dz));
      add(mk, bx(S.W * q[1], .06, q[2], 0, dy + q[0] + .02, dz - .05, -.08));
      if (sp === 'renn' || sp === 'doppel') for (const sd of [-1, 1]) add('accent', bx(.05, .3, q[2] + .12, sd * S.W * q[1] / 2, dy + q[0] + .05, dz - .05));
      if (sp === 'doppel') add('accent', bx(S.W * q[1], .05, q[2] * .8, 0, dy + q[0] + .24, dz - .02, -.12));
    }
  }
  // P8 full-detail only: retain original paint, lamps, wheel locations and decals.
  if(p8Cars&&!opts.simple){
    for(const sd of [-1,1]){
      const sx=sd*(S.W*.5+.009),zdoor=(S.ws+S.rb)*.5;
      add('dark',bx(.024,.035,.23,sx,S.belt-.10,zdoor-.16));
      add('chrome',bx(.027,.019,.15,sx+sd*.013,S.belt-.10,zdoor-.16));
      // Lower sill trims and subtle bumper intakes.
      add('dark',bx(.045,.055,Math.max(.24,S.wb-2*ra-.18),sx,S.cl+.07,(zf+zr)*.5));
      if(!S.ev){for(let j=0;j<4;j++)add('dark',bx(S.W*.135,.018,.035,sd*S.W*.31,S.nose-.13+j*.033,L2+.043));
        add('dark',cyl(.038,.038,.024,12,sd*.38,S.cl+.12,-L2-.153,'z'));}
      if(!S.open){add('dark',bx(.026,.045,.16,sd*(S.W/2+.09),S.belt+.13,S.ws-.16));}
    }
    if(!S.open){for(const sd of [-1,1])add('dark',bx(.025,.025,.38,sd*.21,S.belt+.052,S.ws-.13,-.03,sd*.4));}
    // Distinct surface trim and rear diffuser, not extra lights.
    if(!S.retro&&!S.ev)for(let j=-2;j<=2;j++)add('dark',bx(.035,.12,.20,j*S.W*.11,S.cl+.04,-L2-.045));
  }
  // Rennstreifen folgen dem Profil
  const dc = look.decal;
  if ((dc === 'streifen' || dc === 'rennlook') && !opts.simple) {
    const path = new THREE.Path(); path.moveTo(top[0][0], top[0][1]); path.splineThru(top.slice(1).map(([z, y]) => new THREE.Vector2(z, y)));
    let pts = path.getPoints(12).map(v => [v.x, v.y]);
    if (!S.open) pts = pts.filter(([z]) => z < S.rb - .02 || z > S.ws + .02).concat([[S.rb + .03, S.belt + .05], [S.rt + .05, S.H - .02], [S.rt + .25, S.H + .05], [S.wt - .2, S.H + .05], [S.wt + .02, S.H - .03], [S.ws - .02, S.belt + .07]]).sort((a, b) => a[0] - b[0]);
    for (const sd of [-1, 1]) {
      const pos = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [z0, y0] = pts[i], [z1, y1] = pts[i + 1], x0 = sd * .14, x1 = sd * .36, o = bev + .015;
        pos.push(x0, y0 + o, z0, x1, y0 + o, z0, x0, y1 + o, z1, x1, y0 + o, z0, x1, y1 + o, z1, x0, y1 + o, z1);
      }
      const gs = new THREE.BufferGeometry(); gs.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gs.computeVertexNormals();
      gs.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); add('stripe', gs);
    }
  }
  info.side = { z0: zr + ra + .1, z1: zf - ra - .1, y0: S.cl + .12, y1: Math.min(beltAt(0), beltAt(zr + ra), beltAt(zf - ra)) - .06, x: S.W / 2 + .012 };
  return { P, S, info, zf, zr };
}
// Utility bodies keep the same paint/material pipeline and wheel anchors as cars.
function utilityPieces(S,look,P,add,info,zf,zr){
 const id=S.utility,L=S.L,W=S.W,H=S.H,F=L/2,B=-F, cab=id==='stadtbus'?L-.35:id==='traktor'?2.05:2.55, cz=F-cab/2-.1;
 const box=(k,w,h,d,x,y,z)=>add(k,bx(w,h,d,x,y,z));
 const bus=id==='stadtbus',tractor=id==='traktor',loader=id==='radlader',exc=id==='bagger';
 box('dark',W*.70,.36,L-.3,0,.63,0);
 if(bus){
 const doorEnd=F-.25,doorStart=F-2.25;
 box('paint',W,.38,L-.15,0,.78,0);box('paint',W,.36,L-.15,0,H-.20,0);
 box('glass',W-.10,1.60,.09,0,1.97,F-.08);box('paint',W,.65,.11,0,1.1,F-.08);
 box('paint',W,H-.60,.12,0,(H+.60)/2,B+.08);box('glass',W*.72,.86,.14,0,2.28,B+.01);
 for(const sd of [-1,1]){
 const spans=sd===1?[[B+.16,doorStart],[doorEnd,F-.12]]:[[B+.16,F-.12]];
 for(const [lo,hi] of spans){const d=hi-lo,z=(lo+hi)/2;if(d<=0)continue;box('paint',.10,.62,d,sd*(W/2-.05),1.21,z);box('glass',.08,H-1.85,d,sd*(W/2-.05),(H+1.51)/2,z);for(let q=lo+.12;q<hi;q+=1.38)box('accent',.11,H-1.06,.085,sd*(W/2-.05),(H+1.06)/2,q);}
 }
 }else{
 const width=W*(tractor?.76:.96),hood=tractor?1.8:0;const czz=tractor?-.55:loader||exc?-.5:cz;
 box('paint',width,1.05,tractor?2.0:cab,0,1.22,czz);
 box('glass',width-.13,H-2.0,tractor?1.76:cab-.14,0,(H+1.65)/2,czz);
 box('accent',width+.02,.22,tractor?2.05:cab+.02,0,H-.12,czz);
 for(const sd of [-1,1]){for(const z of [czz-(tractor?.8:cab*.45),czz+(tractor?.8:cab*.45)])box('paint',.12,H-1.5,.14,sd*(width/2-.04),(H+1.4)/2,z);box('dark',.08,.12,.26,sd*width*.52,1.52,czz);}
 if(tractor){box('paint',W*.56,.95,hood,0,1.23,F-hood/2-.1);box('dark',W*.45,.58,.10,0,1.2,F-.11);add('dark',cyl(.07,.07,1.2,10,W*.31,2.05,F-1.2));}
 else if(loader||exc){box('paint',W*.92,1.0,2.2,0,1.25,B+1.2);box('dark',W*.7,.30,1.7,0,1.83,B+1.2);}
 else if(id==='lastwagen'){box('dark',W*.72,.16,L*.48,0,1.12,B+L*.25);box('chrome',.78,.16,.75,0,1.20,-1.25);}
 else if(id==='rettung'||id==='feuerwehr'){const rear=L-cab-.35,rz=B+rear/2+.07;if(id==='rettung'){box('paint',W*.98,.25,rear,0,.88,rz);box('paint',W*.98,.22,rear,0,H-.12,rz);box('paint',W*.98,H-.85,.12,0,(H+.85)/2,rz+rear/2-.06);for(const sd of [-1,1])box('paint',.13,H-.85,rear,sd*W*.465,(H+.85)/2,rz);}else box('paint',W*.98,H-.75,rear,0,(H+.75)/2,rz);for(const sd of [-1,1]){if(id==='feuerwehr'){for(let z=B+.65;z<B+rear-.3;z+=1.02){box('chrome',.075,1.45,.86,sd*W*.496,1.85,z);for(let j=0;j<8;j++)box('dark',.08,.018,.82,sd*W*.5,1.23+j*.17,z);}}else{box('white',.06,.52,1.25,sd*W*.495,H-1.2,rz);box('tail',.07,.52,.18,sd*W*.501,H-1.2,rz);box('tail',.07,.18,.52,sd*W*.501,H-1.2,rz);}}}
 else {box('dark',W*.86,.30,L-cab-.30,0,1.04,B+(L-cab)/2);}
 }
 box('dark',W*.94,.27,.22,0,.72,F-.03);box('dark',W*.94,.22,.20,0,.74,B+.03);
 for(const sd of [-1,1]){box('light',.43,.23,.10,sd*W*.36,S.nose+.10,F+.02);box('tail',.31,.22,.09,sd*W*.36,S.tail-.13,B-.02);box('dark',.22,.40,.25,sd*(W/2+.12),Math.min(H-.4,2.35),F-.55);box('chrome',.12,.28,.08,sd*(W/2+.12),Math.min(H-.4,2.35),F-.69);}
 if(S.emergency)info.bar=[0,H+.08,F-1.0];
 info.side=null;info.exh=[];info.roofY=H;return {P,S,info,zf,zr};
}
function formulaPieces(S, look, P, add, info, zf, zr) {
  const L2 = S.L / 2;
  const g = extrudeProfile(s => { s.moveTo(L2, .2); s.lineTo(L2 - .1, .12); s.lineTo(-L2 + .3, .12); s.lineTo(-L2 + .2, .55); s.lineTo(-.9, .75); s.lineTo(-.45, .95); s.lineTo(-.2, .72); s.lineTo(.5, .62); s.lineTo(L2 - .2, .38); s.lineTo(L2, .3); s.lineTo(L2, .2); }, .82, .1, 6);
  add('paint', toCreasedNormals(g, .6));
  for (const sd of [-1, 1]) add('paint', toCreasedNormals(extrudeProfile(s => { s.moveTo(.6, .15); s.lineTo(-1.3, .15); s.lineTo(-1.4, .5); s.lineTo(.2, .6); s.lineTo(.6, .45); s.lineTo(.6, .15); }, .45, .08, 4).translate(sd * .62, 0, 0), .6));
  add('dark', bx(.5, .1, .7, 0, .72, -.05)); add('accent', new THREE.SphereGeometry(.17, 12, 8).translate(0, .85, -.1)); add('glass', bx(.3, .08, .06, 0, .86, .07));
  add('accent', bx(2.0, .05, .4, 0, .12, L2 - .15)); for (const sd of [-1, 1]) add('accent', bx(.05, .22, .5, sd * 1.0, .2, L2 - .15));
  add('accent', bx(1.3, .06, .4, 0, 1.0, -L2 + .2)); add('accent', bx(1.3, .05, .3, 0, .82, -L2 + .25)); for (const sd of [-1, 1]) add('accent', bx(.05, .5, .55, sd * .65, .82, -L2 + .2)); add('dark', bx(.08, .5, .14, 0, .72, -L2 + .35));
  for (const z of [zf, zr]) for (const sd of [-1, 1]) { add('dark', bx(.85, .04, .06, sd * .5, .38, z + .1, 0, sd * .1)); add('dark', bx(.85, .04, .06, sd * .5, .3, z - .12, 0, -sd * .1)); }
  add('tail', bx(.12, .08, .04, 0, .35, -L2 + .27)); info.exh.push([0, .5, -L2 + .2]);
  info.roofY = 1.05; info.roofZ = -.2; info.deckY = .8; info.deckZ = -L2 + .2;
  info.side = { z0: -1.2, z1: .1, y0: .2, y1: .55, x: .865 };
  return { P, S, info, zf, zr };
}
// Rad-Geometrie (Aussenseite bei +x)
const WCACHE = {};
function wheelPieces(rw, tw, style, detail=false) {
  const key = rw + '_' + tw + '_' + style + '_' + detail; if (WCACHE[key]) return WCACHE[key];
  const P = [], add = (k, g) => P.push({ k, g });
  const prof = [[rw * .64, -tw / 2], [rw - .035, -tw / 2], [rw, -tw / 2 + .045], [rw, tw / 2 - .045], [rw - .035, tw / 2], [rw * .64, tw / 2]].map(([r, y]) => new THREE.Vector2(r, y));
  add('rubber', new THREE.LatheGeometry(prof, detail?40:20).rotateZ(-Math.PI / 2));
  const rr = rw * .64, f = tw / 2 - .01;
  add('dark', cyl(rr, rr, tw * .9, 18, 0, 0, 0, 'x'));
  add('rim', new THREE.TorusGeometry(rr - .015, .022, 6, 22).rotateY(Math.PI / 2).translate(f, 0, 0));
  add('caliper', bx(.06, .14, .18, f - .12, rr * .55, -rr * .35));
  const spoke = (n, w, th = .03, len = rr * .9, ang = 0, tilt = 0) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + ang, g = bx(th, len, w, f, 0, 0, a + tilt * 0, 0, 0); g.translate(0, 0, 0); const m = new THREE.Matrix4().makeRotationX(a); const gg = bx(th, len * .5, w, 0, len * .25, 0, 0, tilt, 0).applyMatrix4(m).translate(f, 0, 0); add('rim', gg); g.dispose(); } };
  if (style === 'sport') spoke(5, .07); else if (style === 'stern') spoke(10, .035);
  else if (style === 'klassik') { add('rim', cyl(rr * .9, rr * .9, .03, 18, f - .005, 0, 0, 'x')); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add('dark', cyl(.035, .035, .035, 8, f + .005, Math.cos(a) * rr * .55, Math.sin(a) * rr * .55, 'x')); } }
  else if (style === 'mono') { add('rim', cyl(rr * .96, rr * .8, .04, 20, f - .01, 0, 0, 'x')); add('dark', new THREE.TorusGeometry(rr * .55, .012, 4, 20).rotateY(Math.PI / 2).translate(f + .015, 0, 0)); }
  else if (style === 'turbine') spoke(14, .06, .02, rr * .92, 0, .6);
  else { spoke(8, .03); add('rim', new THREE.TorusGeometry(rr * .55, .02, 4, 18).rotateY(Math.PI / 2).translate(f, 0, 0)); add('rim', new THREE.TorusGeometry(rr * .3, .02, 4, 14).rotateY(Math.PI / 2).translate(f, 0, 0)); }
  add('rim', cyl(.07, .07, .05, 10, f + .01, 0, 0, 'x'));
  if(detail){
    add('chrome',cyl(rr*.80,rr*.80,.025,28,f-.075,0,0,'x'));
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;add('dark',cyl(.012,.012,.025,8,f+.039,Math.cos(a)*.046,Math.sin(a)*.046,'x'));}
    for(let i=0;i<32;i++){const a=i*Math.PI*2/32;for(const sd of [-1,1]){const g=bx(tw*.34,.012,.045,sd*tw*.23,rw-.002,0,0,sd*.32,0);g.rotateX(a);add('rubber',g);}}
  }

  return WCACHE[key] = P;
}

/* ---------- Texturen für Aufkleber, Neon, Kennzeichen ---------- */
const TEX = {};
function decalTex(kind, num) {
  const k = kind + num; if (TEX[k]) return TEX[k];
  return TEX[k] = canvasTex(512, 256, (x, w, h) => {
    if (kind === 'flammen') {
      for (const [c, s] of [['#ffd43b', 1], ['#ff922b', .78], ['#e8590c', .55]]) { x.fillStyle = c; x.beginPath(); x.moveTo(w, h * .2); for (let i = 0; i <= 5; i++) { const xx = w - i * w / 5 * s - w * (1 - s) * .2, yy = h * .5 + (i % 2 ? -1 : 1) * h * .32 * s; x.quadraticCurveTo(xx + 40, yy, xx, h * .5 + (i % 2 ? .18 : -.18) * h * s); } x.lineTo(w, h * .8); x.closePath(); x.fill(); }
    } else if (kind === 'blitze') { x.fillStyle = '#ffd43b'; x.strokeStyle = '#1d2340'; x.lineWidth = 8; x.beginPath(); x.moveTo(40, 60); x.lineTo(300, 90); x.lineTo(260, 130); x.lineTo(480, 170); x.lineTo(200, 160); x.lineTo(240, 125); x.lineTo(40, 110); x.closePath(); x.fill(); x.stroke(); }
    else if (kind === 'sterne') { x.fillStyle = '#ffd43b'; x.strokeStyle = '#fff'; x.lineWidth = 5; for (const [cx, cy, r] of [[110, 120, 70], [260, 90, 40], [360, 160, 52], [450, 80, 30], [200, 200, 26]]) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * .45 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); x.fill(); x.stroke(); } }
    else if (kind === 'karo') { const s = 32; for (let i = 0; i < w / s; i++) for (let j = 2; j < 6; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * s, j * s, s, s); } }
    else if (kind === 'nummer') { x.fillStyle = '#fff'; x.beginPath(); x.arc(256, 128, 112, 0, 7); x.fill(); x.lineWidth = 14; x.strokeStyle = '#1d2340'; x.stroke(); x.fillStyle = '#1d2340'; textFit(x, String(num), 190, 150); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(num), 256, 138); }
    else if (kind === 'polizei') { x.fillStyle = '#1c3faa'; x.fillRect(0, 70, w, 120); x.fillStyle = '#fff'; textFit(x, 'POLIZEI', w - 40, 96); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLIZEI', w / 2, 134); }
  });
}
const neonTex = () => TEX.neon || (TEX.neon = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }));
export const shadowTex = () => TEX.shadow || (TEX.shadow = canvasTex(64, 128, (x) => { const g = x.createRadialGradient(32, 64, 4, 32, 64, 60); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.scale(1, 1); x.fillRect(0, 0, 64, 128); }));
function plateTex(t) { return canvasTex(256, 56, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#2251a8'; x.fillRect(0, 0, 26, h); x.strokeStyle = '#1d2340'; x.lineWidth = 4; x.strokeRect(2, 2, w - 4, h - 4); x.fillStyle = '#1d2340'; textFit(x, t, w - 50, 40); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2 + 12, h / 2 + 2); }); }

/* ---------- Auto zusammenbauen ---------- */
// lod: 'full' (Spieler, Werkstatt), 'simple' (Gegner, Verkehr: wenige Draw-Calls)
export function makeCar(id, look, o = {}) {
  const lod = o.lod || 'full', S0 = specOf(id), paint = find(PAINTS, look.paint), acc = look.accent && look.accent !== 'gleich' ? find(ACCENTS, look.accent) : paint;
  const rc = find(RIMCOLORS, look.rimcolor), rs = find(RIMSTYLES, look.rimstyle).id;
  const wheelTune = find(WHEELSIZES, look.wheelsize || 'serie'), susp = find(SUSPENSIONS, look.suspension || 'serie');
  const S = tunedDimensions(S0,wheelTune,susp), {wheelScale,rideLift}=S;
  const { P, info, zf, zr } = bodyPieces(id, look, { simple: lod !== 'full' });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.rotation.order = 'YXZ'; body.position.y = rideLift;
  const car = { root, body, S, id, info, wheels: [], fronts: [], mounts: [], mats: [], extras: {} };
  const wp = wheelPieces(S0.rw, S0.tw, rs,p8Cars&&lod==='full'), stripeCol = ['weiss', 'gelb', 'silber', 'gold', 'perl', 'chrom', 'mint', 'himmel'].includes(paint.id) ? 0x1d2340 : 0xffffff;
  if (lod === 'full') {
    const mats = { paint: paintMat(paint), accent: acc === paint ? null : paintMat(acc), rim: rc.chrome ? M.chrome() : new THREE.MeshStandardMaterial({ color: rc.hex, metalness: .6, roughness: .3, emissive: rc.glow ? 0x22aa44 : 0 }), stripe: new THREE.MeshStandardMaterial({ color: stripeCol, roughness: .3 }) };
    mats.accent = mats.accent || mats.paint; car.paintMats=[...new Set([mats.paint,mats.accent])]; car.mats.push(mats.paint, ...(rc.chrome?[]:[mats.rim]), mats.stripe); if (mats.accent !== mats.paint) car.mats.push(mats.accent);
    const getM = k => mats[k] || M[k]();
    const groups = {}; for (const pc of P) (groups[pc.k] = groups[pc.k] || []).push(pc.g.index ? pc.g.toNonIndexed() : pc.g);
    for (const k in groups) { const g = mergeGeometries(groups[k].map(stripAttrs)); const m = new THREE.Mesh(g, getM(k)); m.castShadow = true; body.add(m); }
    const wgroups = {}; for (const pc of wp) (wgroups[pc.k] = wgroups[pc.k] || []).push(pc.g.index ? pc.g.toNonIndexed() : pc.g.clone());
    const wgeo = Object.entries(wgroups).map(([k, l]) => [k, mergeGeometries(l.map(stripAttrs))]);
    for (const [x, z, side, front] of wheelPos(S, zf, zr)) {
      const piv = new THREE.Group(); piv.position.set(x, S.rw, z); if (side < 0) piv.rotation.y = Math.PI; root.add(piv);
      const spin = new THREE.Group(); spin.scale.setScalar(wheelScale); piv.add(spin); spin.userData.side = side;
      for (const [k, g] of wgeo) { const m = new THREE.Mesh(g, getM(k)); m.castShadow = true; spin.add(m); }
      car.wheels.push(spin); car.mounts.push({x,z,pivot:piv,side}); if (front) car.fronts.push(piv);
    }
    // Aufkleber an den Seiten
    const dc = look.decal, side = info.side;
    let dk = { nummer: 'nummer', rennlook: 'nummer', flammen: 'flammen', blitze: 'blitze', sterne: 'sterne', karo: 'karo' }[dc]; if (!dk && S.police && dc === 'keine') dk = 'polizei';
    if (dk && side) {
      const tex = decalTex(dk, look.number || 7), dm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2 });
      car.mats.push(dm); let w = side.z1 - side.z0, h = side.y1 - side.y0; if (dk === 'nummer') w = h = Math.min(w, h) * 1.15; else h = Math.min(h, w / 2);
      for (const sd of [-1, 1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dm); pl.position.set(sd * side.x, (side.y0 + side.y1) / 2, (side.z0 + side.z1) / 2); pl.rotation.y = sd * Math.PI / 2; if (sd < 0 && dk !== 'nummer' && dk !== 'polizei') pl.scale.x = -1; body.add(pl); }
    }
    // Kennzeichen mit dem Namen
    if (o.plate && !S.formula) { const pm = new THREE.MeshBasicMaterial({ map: plateTex(o.plate) }); car.mats.push(pm);car.plateTexture=pm.map; for (const zz of [S.L / 2 + .06, -S.L / 2 - .06]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(.52, .115), pm); pl.position.set(0, zz > 0 ? S.cl + .2 : S.cl + .36, zz + (zz > 0 ? .03 : -.03)); if (zz < 0) pl.rotation.y = Math.PI; body.add(pl); } }
  } else {
    // vereinfachtes Modell: alles mit Vertexfarben in einem Mesh
    const colOf = k => k === 'paint' ? paint.hex : k === 'accent' ? acc.hex : k === 'rim' ? rc.hex : k === 'stripe' ? stripeCol : VCOL[k] ?? 0x888888;
    const list = P.map(pc => colorize(pc.g, colOf(pc.k)));
    body.add(new THREE.Mesh(mergeGeometries(list), simpleMat())); body.children[0].castShadow = !!o.shadow;
    const wl = wp.map(pc => colorize(pc.g, colOf(pc.k))), wg = mergeGeometries(wl);
    for (const [x, z, side, front] of wheelPos(S, zf, zr)) { const piv = new THREE.Group(); piv.position.set(x, S.rw, z); if (side < 0) piv.rotation.y = Math.PI; root.add(piv); const spin = new THREE.Mesh(wg, simpleMat()); spin.scale.setScalar(wheelScale); spin.userData.side = side; piv.add(spin); car.wheels.push(spin); car.mounts.push({x,z,pivot:piv,side}); if (front) car.fronts.push(piv); }
  }
  // Schatten, Neon, Nitro, Blaulicht
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(S.W * 1.25, S.L * 1.1).rotateX(-Math.PI / 2), shared('shadowM', () => new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 })));
  sh.position.y = .04; car.shadow = sh;
  const ne = find(NEONS, look.neon);
  if (ne.id !== 'kein') { const nm = new THREE.MeshBasicMaterial({ map: neonTex(), color: ne.hex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); const n = new THREE.Mesh(new THREE.PlaneGeometry(S.W + 1.6, S.L + 1.4).rotateX(-Math.PI / 2), nm); n.position.y = .06; root.add(n); car.extras.neon = { m: n, rainbow: ne.rainbow }; car.mats.push(nm); }
  if (lod === 'full') {
    const fm = new THREE.MeshBasicMaterial({ color: 0xffa31a, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
    const fl = new THREE.Group(); for (const [x, y, z] of info.exh) { const c = new THREE.Mesh(new THREE.ConeGeometry(.11, .9, 8).rotateX(-Math.PI / 2).translate(0, 0, -.45), fm); c.position.set(x, y, z); fl.add(c); }
    fl.visible = false; root.add(fl); car.extras.flames = { g: fl, m: fm }; car.mats.push(fm);
  }
  if (info.bar) { const red = new THREE.MeshBasicMaterial({ color: 0x550000 }), blue = new THREE.MeshBasicMaterial({ color: 0x001155 }); const a = new THREE.Mesh(new THREE.BoxGeometry(.42, .14, .22), red), b = new THREE.Mesh(new THREE.BoxGeometry(.42, .14, .22), blue); a.position.set(-.24, info.bar[1], info.bar[2]); b.position.set(.24, info.bar[1], info.bar[2]); body.add(a, b); car.extras.bar = { red, blue }; car.mats.push(red, blue); }
  if(S.utility&&lod==='full')installEquipment(car,paint);
  return car;
}
function installEquipment(car,paint){
 const S=car.S,id=S.utility,tool=utilityOf(id).tool,F=S.L/2,B=-F,W=S.W,H=S.H;
 const state={tool,open:false,amount:0,angle:0,axle:1,parts:[]};car.extras.equipment=state;
 const color=paintMat(paint);car.mats.push(color);const steel=M.chrome(),dark=M.dark(),rubber=M.rubber();
 const group=(x,y,z,parent=(p14Enabled&&tool!=='trailer'?car.body:car.root))=>{const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g;};
 const box=(p,w,h,d,x,y,z,m=color)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o;};
 if(tool==='trailer'){
  const t=trailerSpec(id),g=group(0,0,t.hitch);state.pivot=g;g.rotation.order='YXZ';state.axle=t.axle;state.trailer=t;g.visible=false;
  box(g,t.width*.83,.28,t.length,0,.91,-t.length/2,dark);const height=id==='traktor'?.9:2.05;
  box(g,t.width,height,t.length-.18,0,1.13+height/2,-t.length/2,color);
  box(g,t.width*.97,.09,t.length-.16,0,1.13+height,-t.length/2,steel);
  for(const z of [-t.axle,-t.axle+1.05])for(const side of [-1,1]){const wheel=group(side*(t.width/2-.18),.49,z,g);const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.49,.49,.33,20).rotateZ(Math.PI/2),rubber);wheel.add(mesh);const hub=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,.35,16).rotateZ(Math.PI/2),steel);wheel.add(hub);state.parts.push(wheel);}
  for(const side of [-1,1])box(g,.28,.20,.10,side*t.width*.36,1.05,-t.length,M.tail());
 }else if(tool==='doors'||tool==='rearDoors'){
  for(const sd of [-1,1]){const g=tool==='doors'?group(W/2+.025,.99,sd<0?F-.25:F-2.25):group(sd*W*.47,1.0,B-.05);state.parts.push(g);if(tool==='doors'){box(g,.10,.63,.98,0,.315,sd*.50,color);box(g,.10,1.18,.98,0,1.22,sd*.50,M.glass());box(g,.10,.08,.98,0,1.85,sd*.50,color);}else{box(g,W*.46,H-1.15,.12,-sd*W*.22,(H-1.15)/2,0,color);box(g,W*.32,.65,.14,-sd*W*.22,H-1.75,-.02,M.glass());}}
 }else if(tool==='ramp'||tool==='tipper'){
  const d=S.L-2.85,dir=tool==='ramp'?-1:1,g=group(0,1.02,tool==='ramp'?B+.18+d:B+.18);state.pivot=g;box(g,W*.95,.18,d,0,.10,dir*d/2,steel);for(const sd of [-1,1])box(g,.12,tool==='tipper'?.95:.16,d,sd*W*.46,tool==='tipper'?.55:.18,dir*d/2,color);if(tool==='tipper'){box(g,W*.95,.95,.14,0,.55,d-.08,color);box(g,W*.95,.8,.14,0,.48,.08,color);}}
 else if(tool==='ladder'){
  const g=group(0,H+.06,B+1.2);state.pivot=g;for(const sd of [-1,1])box(g,.09,.12,4.6,sd*.31,.1,2.15,steel);for(let i=0;i<13;i++)box(g,.7,.08,.08,0,.1,.05+i*.34,steel);const inner=group(0,.14,.15,g);for(const sd of [-1,1])box(inner,.07,.10,3.8,sd*.23,0,1.8,steel);for(let i=0;i<10;i++)box(inner,.48,.06,.07,0,0,i*.36,steel);state.inner=inner;
 }else{
  const g=group(0,1.35,tool==='bucket'?F-1.6:.35);state.pivot=g;const reach=tool==='bucket'?1.4:2.05;for(const sd of [-1,1])box(g,.20,.25,reach,sd*.53,0,reach/2,color);const elbow=group(0,0,reach,g);state.inner=elbow;const arm=tool==='bucket'?.48:1.45;box(elbow,.28,.27,arm,0,0,arm/2,color);box(elbow,tool==='bucket'?W*.9:1.0,.18,.75,0,-.38,arm,steel);box(elbow,tool==='bucket'?W*.9:1.0,.55,.12,0,-.15,arm+.31,steel);}
}
export function toggleEquipment(car){const e=car?.extras.equipment;if(!e)return false;e.open=!e.open;return true;}
export function updateEquipment(car,dt,speed=0,steer=0,motion=null){const e=car?.extras.equipment;if(!e)return;stepEquipment(e,dt,speed,steer,motion);const a=e.amount;
 if(e.tool==='trailer'){if(!e.open||!motion){e.pivot.rotation.x=0;e.pivot.rotation.z=0;}e.pivot.visible=e.open;e.pivot.rotation.y=e.angle;for(const w of e.parts)w.rotation.x+=speed*dt/.49;}
 else if(e.tool==='doors'||e.tool==='rearDoors')e.parts.forEach((p,i)=>p.rotation.y=(i?1:-1)*a*1.3);
 else if(e.tool==='ramp')e.pivot.rotation.x=-a*.28;
 else if(e.tool==='tipper')e.pivot.rotation.x=-a*.85;
 else if(e.tool==='ladder'){e.pivot.rotation.x=-a*.95;e.inner.position.z=.15+a*3.2;}
 else {e.pivot.rotation.x=-a*.75;e.inner.rotation.x=e.tool==='boom'?(.65-a*.7):a*.30;}
}
function wheelPos(S, zf, zr) { const x = S.formula ? S.W / 2 - S.tw / 2 + .02 : S.W / 2 - S.tw * .42; const out=[[x,zf,1,1],[-x,zf,-1,1],[x,zr,1,0],[-x,zr,-1,0]];if(S.tandem)out.push([x,zr+1.12,1,0],[-x,zr+1.12,-1,0]);return out; }
const stripAttrs = g => { const n = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a); if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); if (!n.attributes.normal) n.computeVertexNormals(); return n; };
const _c = new THREE.Color();
function colorize(g, hex) { const n = stripAttrs(g.index ? g.toNonIndexed() : g.clone()); const c = new Float32Array(n.attributes.position.count * 3); _c.setHex(hex); for (let i = 0; i < c.length; i += 3) { c[i] = _c.r; c[i + 1] = _c.g; c[i + 2] = _c.b; } n.setAttribute('color', new THREE.BufferAttribute(c, 3)); return n; }
export const simpleMat = () => shared('simple', () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .25, roughness: .35 }));
// Für geparkte Autos in der Welt: Teile direkt in den Builder
export function carIntoBuilder(B, id, look, x, y, z, ry) {
  const S = specOf(id), paint = find(PAINTS, look.paint), acc = look.accent && look.accent !== 'gleich' ? find(ACCENTS, look.accent) : paint, rc = find(RIMCOLORS, look.rimcolor);
  const { P, zf, zr } = bodyPieces(id, look, { simple: true });
  const colOf = k => k === 'paint' ? paint.hex : k === 'accent' ? acc.hex : k === 'rim' ? rc.hex : k === 'stripe' ? 0xffffff : VCOL[k] ?? 0x888888;
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y + .02, z);
  for (const pc of P) B.raw('paint', colorize(pc.g, colOf(pc.k)).applyMatrix4(m), x, z);
  for (const [wx, wz, side] of wheelPos(S, zf, zr)) { const wm = new THREE.Matrix4().makeRotationY(side < 0 ? Math.PI : 0).setPosition(wx, S.rw, wz).premultiply(m); for (const pc of wheelPieces(S.rw, S.tw, find(RIMSTYLES, look.rimstyle).id)) B.raw('paint', colorize(pc.g, colOf(pc.k)).applyMatrix4(wm), x, z); }
}
export function disposeCar(car) { const seen=new Set(); car.root.traverse(m => { if (m.isMesh && m.geometry && !seen.has(m.geometry) && !Object.values(WCACHE).some(l => l.some(p => p.g === m.geometry))) {seen.add(m.geometry);m.geometry.dispose();} }); car.mats.forEach(m => m.dispose()); car.plateTexture?.dispose(); car.shadow?.geometry?.dispose(); }

/* ---------- Werte ---------- */
export function statsOf(o) {
  const c = find(CARS, o.car), e = find(ENGINES, o.engine), t = find(TIRES, o.tire), sp = find(SPOILERS, o.spoiler), n = find(NITROS, o.nitro), ws = find(WHEELSIZES, o.wheelsize || 'serie'), su = find(SUSPENSIONS, o.suspension || 'serie');
  return { profile:tunedProfile(physicsProfile(c.id),su.id), id:c.id, utility:!!c.tool, spd: c.spd * (1 + e.spd), acc: c.acc * (1 + e.acc), turn: c.turn * (1 + (c.tool?0:sp.turn) + (t.turn || 0) + (ws.turn || 0) + (su.turn || 0)), grip: c.grip + (t.grip || 0) + (su.grip || 0), off: clamp(c.off + (t.off || 0) + (ws.off || 0) + (su.off || 0), -.3, 1), nitro: c.tool?0:n.t, blue: !c.tool&&!!n.blue, clearance: tunedDimensions(specOf(c.id),ws,su).clearance, wheelScale: ws.scale || 1 };
}
export {Driver,surfaceFactor} from './driver.js';
// Fahrzeug darstellen (Spieler und KI)
export function poseCar(car, o, dt, steer = 0, maxSpd = 40, yOff = .07) {
  car.root.position.set(o.x, o.y + yOff, o.z);
  car.root.rotation.set(o.pitch || 0, o.h, o.roll || 0);
  const sp = o.speed || 0;
  if(o.physicsActive&&o.dynamics){car.suspended=true;const d=o.dynamics;car.body.position.y=car.S.rideLift+d.heave;car.body.rotation.x=d.bodyPitch;car.body.rotation.z=d.bodyRoll;for(let i=0;i<car.mounts.length;i++){car.mounts[i].pivot.position.y=car.S.rw+(d.offsets[i]||0);}}else{if(car.suspended){car.suspended=false;car.body.position.y=car.S.rideLift;car.body.rotation.x=0;for(const m of car.mounts)m.pivot.position.y=car.S.rw;}car.body.rotation.z=-steer * clamp(Math.abs(sp) / maxSpd, 0, 1) * .05;}
  for (const w of car.wheels) w.rotation.x += sp * dt / car.S.rw * w.userData.side;
  for (const f of car.fronts) f.rotation.y = (f.rotation.y > 1.5 ? Math.PI : 0) + steer * .45;
  if (car.shadow) { car.shadow.position.set(o.x, (o.gy ?? o.y) + .05, o.z); car.shadow.rotation.y = o.h; }
}
