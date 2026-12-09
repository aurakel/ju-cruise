// Turbo-Werkstatt: Stadtleben – Ampeln, Fussgänger, parkierte Autos, Bushaltestellen, Blitzer
import * as THREE from 'three';
import { ROADS, JUNC, posAt, H, roadNear, blocked, addBox, addCircle, onOtherRoad, WATER } from './world.js';
import { rng, clamp, canvasTex, TPL, rboxGeo } from './util.js';
import { toCreasedNormals, mergeGeometries } from './three-extra.js';
import { PLACES, PEOPLE_SPOTS } from './places.js';

export const LT = { t: 0 }; // gemeinsame Uhr für Ampeln
const CYC = 31;
export const LIGHTS = [], STOPS = [], BLITZ = [], ZEBRAS = [], PARKED = [];
// Phase für die Autos auf Strasse R: 0..11 grün, 11..14 gelb, danach rot
export function lightPhase(L, R) { const u = ((LT.t + L.off) % CYC + CYC) % CYC; return R === L.A ? u : (u + 15.5) % CYC; }
export function lightState(L, R) { const v = lightPhase(L, R); return v < 11 ? 'g' : v < 14 ? 'y' : 'r'; }

const nearJunc = (r, s, m) => r.junc.some(j => Math.abs(j.s - s) < j.r.w / 2 + m);
const inLen = (r, s) => r.closed || (s > 0 && s < r.len);
function side(r, s, dir, off) { const p = posAt(r, s), tx = p.tx * dir, tz = p.tz * dir; return { x: p.x - tz * off, z: p.z + tx * off, y: p.y, tx, tz, p }; }

/* ---------- Ampeln ---------- */
export function buildLights(B) {
  const r0 = rng(901);
  for (const r of ROADS) r.lights = [];
  for (const j of JUNC) {
    const A = j.a, Bq = j.b;
    if (!(A.city && Bq.city && A.kind === 'road' && Bq.kind === 'road')) continue;
    if (LIGHTS.some(L => Math.hypot(L.x - j.x, L.z - j.z) < 45)) continue;
    const L = { x: j.x, z: j.z, A, B: Bq, sa: j.sa, sb: j.sb, off: r0() * CYC, ap: [], heads: [], st: {} };
    for (const [R, s, O] of [[A, j.sa, Bq], [Bq, j.sb, A]]) for (const dir of [-1, 1]) {
      const sd = O.w / 2 + 5; if (!inLen(R, s - dir * (sd + 8))) continue;
      const q = side(R, s - dir * sd, dir, 0), hw = R.w / 2;
      L.ap.push({ R, s, dir, sd, x0: q.x, z0: q.z, tx: q.tx, tz: q.tz, hw, prev: null, wait: 0 });
      R.lights.push({ L, s, sd });
      // Mast rechts vom Fahrstreifen, Lampen schauen zum ankommenden Auto
      const m = side(R, s - dir * sd, dir, hw + .9), y = H(m.x, m.z), ry = Math.atan2(-m.tx, -m.tz);
      B.add('solid', TPL.pole, { x: m.x, y, z: m.z, sx: .17, sy: 3.6, sz: .17, c: 0x5c636a }); B.add('solid', TPL.cyl6, { x: m.x, y, z: m.z, sx: .3, sy: .35, sz: .3, c: 0x4a5056 });
      B.add('solid', TPL.rbox, { x: m.x - m.tx * .02, y: y + 2.15, z: m.z - m.tz * .02, sx: .5, sy: 1.45, sz: .32, ry, c: 0x24282c });
      B.add('solid', TPL.rbox, { x: m.x + m.tx * .15, y: y + 2.08, z: m.z + m.tz * .15, sx: .7, sy: 1.6, sz: .05, ry, c: 0xf8f9fa }); // weisse Kontrasttafel
      for (let i = 0; i < 3; i++) B.add('solid', TPL.boxc, { x: m.x - m.tx * .27, y: y + 3.08 + .45 - i * .45, z: m.z - m.tz * .27, sx: .4, sy: .035, sz: .2, ry, rx: -.25, c: 0x24282c }); // Schirme
      const c = addCircle(m.x, m.z, .25, 3.4); c.base = y;
      L.heads.push({ R, x: m.x - m.tx * .19, y: y + 2.87, z: m.z - m.tz * .19, ry });
    }
    if (L.ap.length >= 2) { LIGHTS.push(L); for (const [R, s, O] of [[A, j.sa, Bq], [Bq, j.sb, A]]) for (const e of R.junc) if (e.r === O && Math.abs(e.s - s) < 2) e.L = L; } else for (const a of L.ap) a.R.lights = a.R.lights.filter(q => q.L !== L);
    // Zebrastreifen dieser Kreuzung (wie in buildRoads)
    for (const [R1, s1, R2] of [[A, j.sa, Bq], [Bq, j.sb, A]]) for (const d of [-1, 1]) { const s = s1 + d * (R2.w / 2 + 2.6); if (inLen(R1, s)) ZEBRAS.push({ R: R1, s, L: LIGHTS.includes(L) ? L : null }); }
  }
}
let lampMesh = null;
const OFFC = [0x3a1212, 0x3a3010, 0x0f3518], ONC = [0xff2a1a, 0xffc21a, 0x2bff6a];
export function buildLightLamps(scene) {
  const n = LIGHTS.reduce((a, L) => a + L.heads.length * 3, 0); if (!n) return;
  lampMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(.17, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
  const m = new THREE.Matrix4(), c = new THREE.Color(); let k = 0;
  for (const L of LIGHTS) for (const h of L.heads) { h.k = k; for (let i = 0; i < 3; i++) { m.makeRotationY(h.ry).setPosition(h.x, h.y + .45 - i * .45, h.z); lampMesh.setMatrixAt(k, m); lampMesh.setColorAt(k, c.setHex(OFFC[i])); k++; } }
  lampMesh.frustumCulled = false; scene.add(lampMesh);
}
const _c = new THREE.Color();
export function updLights(dt) {
  LT.t += dt; if (!lampMesh) return; let ch = false;
  for (const L of LIGHTS) for (const h of L.heads) {
    const s = lightState(L, h.R); if (h.s === s) continue; h.s = s; ch = true;
    const on = s === 'r' ? 0 : s === 'y' ? 1 : 2;
    for (let i = 0; i < 3; i++) lampMesh.setColorAt(h.k + i, _c.setHex(i === on ? ONC[i] : OFFC[i]));
  }
  if (ch) lampMesh.instanceColor.needsUpdate = true;
}
// Spieler an der Ampel: gibt 'rot' (über Rot gefahren) oder 'wait' (brav gewartet) zurück
export function playerAtLights(drv, dt) {
  let ev = null;
  const fx = Math.sin(drv.h), fz = Math.cos(drv.h), sp = Math.hypot(drv.vx, drv.vz);
  for (const L of LIGHTS) {
    if (Math.abs(L.x - drv.x) > 70 || Math.abs(L.z - drv.z) > 70) { for (const a of L.ap) { a.prev = null; a.wait = 0; } continue; }
    for (const a of L.ap) {
      const dx = drv.x - a.x0, dz = drv.z - a.z0, al = dx * a.tx + dz * a.tz, lat = -dx * a.tz + dz * a.tx, hd = fx * a.tx + fz * a.tz;
      const on = Math.abs(lat) < a.hw + .8 && hd > .55;
      if (!on) { a.prev = null; a.wait = 0; continue; }
      const st = lightState(L, a.R);
      if (al < 0 && al > -16 && sp < 1 && st === 'r') a.wait += dt;
      if (a.prev !== null && a.prev < 0 && al >= 0 && al < 6) {
        if (st === 'r' && sp > 2 && lightPhase(L, a.R) > 15) ev = { k: 'rot', L };
        else if (st === 'g' && a.wait > 1.5) ev = { k: 'wait', L };
        else if (st !== 'r') ev = ev || { k: 'pass', L };
        a.wait = 0;
      }
      a.prev = al;
    }
  }
  return ev;
}

/* ---------- Bushaltestellen und Blitzer ---------- */
export function buildStops(B) {
  const r0 = rng(515), cand = ROADS.filter(r => r.city && r.kind === 'road' && r.len > 220);
  for (const r of cand) for (let s = 70; s < r.len - 60; s += 230 + r0() * 80) {
    if (nearJunc(r, s, 25)) continue;
    for (const dir of [1, -1]) {
      const ss = s + dir * 14, q = side(r, ss, dir, r.w / 2 + 2.3);
      if (blocked(q.x, q.z, 1.5) || onOtherRoad(q.x, q.z, r, 1) || H(q.x, q.z) < WATER + .8 || Object.values(PLACES).some(p => Math.hypot(p.x - q.x, p.z - q.z) < 18)) continue;
      const y = H(q.x, q.z), ry = Math.atan2(q.tx, q.tz), bx = q.x - q.tz * .7, bz = q.z + q.tx * .7;
      B.box('glass', bx, y + .12, bz, .06, 2.1, 4.1, 0x9fc6e0, ry);
      B.add('solid', TPL.rbox, { x: q.x, y: y + 2.28, z: q.z, sx: 2, sy: .16, sz: 4.7, ry, c: 0x3d4a5c });
      for (const e of [-2.05, 2.05]) B.add('solid', TPL.pole, { x: bx + q.tx * e, y, z: bz + q.tz * e, sx: .11, sy: 2.3, sz: .11, c: 0x3d4a5c });
      const ax = q.x - q.tz * .05 + q.tx * 2.25, az = q.z + q.tx * .05 + q.tz * 2.25; // beleuchtete Werbevitrine an der Seite
      B.add('solid', TPL.rbox, { x: ax, y: y + .15, z: az, sx: 1.25, sy: 1.9, sz: .14, ry, c: 0x3d4a5c }); B.add('emis', TPL.box, { x: ax, y: y + .3, z: az, sx: 1.05, sy: 1.6, sz: .16, ry, c: [0xffd8a8, 0xa5d8ff, 0xb2f2bb, 0xfcc2d7][STOPS.length % 4] });
      B.add('solid', TPL.rbox, { x: q.x - q.tz * .4, y: y + .38, z: q.z + q.tx * .4, sx: .42, sy: .08, sz: 2.4, ry, c: 0x9c6b3f }); // Bank
      for (const e of [-.9, .9]) B.box('solid', q.x - q.tz * .4 + q.tx * e, y, q.z + q.tx * .4 + q.tz * e, .3, .38, .06, 0x343a40, ry);
      const px = q.x + q.tz * .9 + q.tx * 3, pz = q.z - q.tx * .9 + q.tz * 3;
      B.add('solid', TPL.cyl6, { x: px, y, z: pz, sx: .1, sy: 2.6, sz: .1, c: 0x868e96 });
      B.box('solid', px, y + 2.3, pz, .06, .55, .55, 0xf5c400, ry); B.box('solid', px, y + 2.42, pz, .07, .3, .3, 0x2f9e44, ry);
      const c = addBox(bx, bz, .5, 4.4, ry, 2.5); c.base = y;
      STOPS.push({ r, s: ss, dir, x: q.x, z: q.z, y });
    }
  }
  // Blitzer an langen geraden Stadtstrassen
  const signs = [];
  for (const r of cand) {
    if (BLITZ.length >= 7) break;
    const s = r.len * .5 + 17; if (nearJunc(r, s, 30) || STOPS.some(t => t.r === r && Math.abs(t.s - s) < 30)) continue;
    const dir = BLITZ.length % 2 ? -1 : 1, q = side(r, s, dir, r.w / 2 + 1.2);
    if (blocked(q.x, q.z, 1)) continue;
    const y = H(q.x, q.z), ry = Math.atan2(q.tx, q.tz);
    B.add('solid', TPL.pole, { x: q.x, y, z: q.z, sx: .4, sy: 1.95, sz: .4, c: 0x495057 }); B.add('solid', TPL.rbox, { x: q.x, y: y + 1.85, z: q.z, sx: .62, sy: .6, sz: .82, ry, c: 0x868e96 });
    B.box('emis', q.x - q.tx * .41, y + 2.05, q.z - q.tz * .41, .3, .22, .02, 0x1d2340, ry);
    const c = addBox(q.x, q.z, .6, .6, ry, 2.5); c.base = y;
    const sq = side(r, s - dir * 40, dir, r.w / 2 + 1.1), sy = H(sq.x, sq.z);
    B.add('solid', TPL.cyl6, { x: sq.x, y: sy, z: sq.z, sx: .09, sy: 2.2, sz: .09, c: 0x868e96 });
    signs.push({ x: sq.x - sq.tx * .06, y: sy + 2.35, z: sq.z - sq.tz * .06, ry: Math.atan2(-sq.tx, -sq.tz) });
    BLITZ.push({ r, s, dir, x: q.x, z: q.z, y, t: 0 });
  }
  return signs;
}
export function buildSigns(scene, signs) {
  if (!signs.length) return;
  const tex = canvasTex(128, 128, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.lineWidth = 14; x.strokeStyle = '#d9201a'; x.beginPath(); x.arc(64, 64, 54, 0, 7); x.stroke(); x.fillStyle = '#111'; x.font = '700 58px Fredoka, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('50', 64, 68); });
  const gs = signs.map(s => new THREE.CircleGeometry(.42, 18).rotateY(s.ry).translate(s.x, s.y, s.z));
  const m = new THREE.Mesh(mergeAll(gs), new THREE.MeshLambertMaterial({ map: tex })); scene.add(m);
  const back = new THREE.Mesh(mergeAll(signs.map(s => new THREE.CircleGeometry(.42, 18).rotateY(s.ry + Math.PI).translate(s.x + Math.sin(s.ry) * -.01, s.y, s.z + Math.cos(s.ry) * -.01))), new THREE.MeshLambertMaterial({ color: 0x9aa0a8 })); scene.add(back);
}
function mergeAll(gs) { // kleine Zusammenführung ohne Zusatzmodul
  let n = 0, ni = 0; for (const g of gs) { n += g.attributes.position.count; ni += g.index.count; }
  const p = new Float32Array(n * 3), no = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array(ni); let o = 0, oi = 0;
  for (const g of gs) { p.set(g.attributes.position.array, o * 3); no.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.array[i] + o; o += g.attributes.position.count; oi += g.index.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}

// parkierte Autos: gerundete Karosserie aus einem Seitenprofil (ca. 450 Dreiecke), drei Bauformen
const CARV = [
  { L: 3.95, W: 1.74, rw: .31, wb: 2.45, hood: .86, belt: .94, ws: .55, rf: -.25, rr: -1.62, rb: -1.86, top: 1.44 }, // Kompaktwagen
  { L: 4.6, W: 1.82, rw: .33, wb: 2.75, hood: .84, belt: .92, ws: .72, rf: .05, rr: -.95, rb: -1.6, top: 1.42 },   // Limousine
  { L: 4.7, W: 1.84, rw: .34, wb: 2.85, hood: .9, belt: .98, ws: .82, rf: .15, rr: -2.15, rb: -2.25, top: 1.55 },   // Kombi
];
let CARTPL = null;
function ext(shape, depth, b, curve = 3) { // Profil (z,y) über die Breite extrudieren, weich schattiert, zentriert
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: curve });
  g.translate(0, 0, -(depth - 2 * b) / 2); g.rotateY(-Math.PI / 2); const n = toCreasedNormals(g, .75);
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n.index ? n.toNonIndexed() : n;
}
function carTpl(v) {
  const L2 = v.L / 2, cl = .17, ra = v.rw + .09, zf = v.wb / 2 + .05, zr = -v.wb / 2 + .05, b = .07;
  const s = new THREE.Shape();
  s.moveTo(-L2 + .3, cl); s.lineTo(zr - ra, cl); s.lineTo(zr - ra, v.rw); s.absarc(zr, v.rw, ra, Math.PI, 0, true); s.lineTo(zr + ra, cl);
  s.lineTo(zf - ra, cl); s.lineTo(zf - ra, v.rw); s.absarc(zf, v.rw, ra, Math.PI, 0, true); s.lineTo(zf + ra, cl);
  s.lineTo(L2 - .3, cl); s.quadraticCurveTo(L2 - b, cl, L2 - b, .42); s.lineTo(L2 - b - .03, v.hood - .2); s.quadraticCurveTo(L2 - b - .05, v.hood, L2 - .45, v.hood);
  s.lineTo(v.ws, v.belt); s.lineTo(v.rb + .15, v.belt + .03); s.quadraticCurveTo(-L2 + b, v.belt + .02, -L2 + b, v.belt - .25); s.lineTo(-L2 + b, .42); s.quadraticCurveTo(-L2 + b, cl, -L2 + .3, cl);
  const body = ext(s, v.W, b);
  const c = new THREE.Shape(), ty = v.top - .05; // Kabine (Glas)
  c.moveTo(v.ws + .05, v.belt - .02); c.quadraticCurveTo(v.rf + .2, ty - .05, v.rf, ty); c.lineTo(v.rr + .12, ty); c.quadraticCurveTo(v.rr - .02, ty - .02, v.rb, v.belt + .01); c.lineTo(v.ws + .05, v.belt - .02);
  const cab = ext(c, v.W * .86, .06, 3);
  const roof = new THREE.Shape(); roof.moveTo(v.rf + .04, ty - .02); roof.lineTo(v.rr + .1, ty - .02); roof.lineTo(v.rr + .14, ty + .06); roof.lineTo(v.rf, ty + .06); roof.lineTo(v.rf + .04, ty - .02);
  const top = ext(roof, v.W * .82, .04, 2);
  const wh = [], wg = new THREE.CylinderGeometry(v.rw, v.rw, .22, 9).rotateZ(Math.PI / 2), hubs = [];
  for (const x of [-(v.W / 2 - .17), v.W / 2 - .17]) for (const z of [zf, zr]) { wh.push(wg.clone().translate(x, v.rw, z).toNonIndexed()); hubs.push(new THREE.CircleGeometry(v.rw * .58, 8).rotateY(Math.sign(x) * Math.PI / 2).translate(x + Math.sign(x) * .112, v.rw, z).toNonIndexed()); }
  const bump = [rboxGeo(v.W - .04, .2, .22, .07).translate(0, .2, L2 - .06), rboxGeo(v.W - .04, .2, .22, .07).translate(0, .2, -L2 + .06)];
  const lf = [], lr = [];
  for (const x of [-1, 1]) { lf.push(new THREE.BoxGeometry(.36, .13, .08).translate(x * (v.W / 2 - .3), v.hood - .17, L2 - .015)); lr.push(new THREE.BoxGeometry(.34, .14, .08).translate(x * (v.W / 2 - .25), v.belt - .13, -L2 + .015)); }
  const M = l => { const g = mergeGeometries(l.map(q => { const n = q.index ? q.toNonIndexed() : q; if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; })); return g; };
  return { body: M([body, top]), cab, dark: M([...wh, ...bump]), hub: M(hubs), lf: M(lf), lr: M(lr) };
}
function lowCar(B, x, y, z, ry, col, v) {
  if (!CARTPL) CARTPL = CARV.map(carTpl);
  const T = CARTPL[v < .45 ? 0 : v < .8 ? 1 : 2], o = { x, y, z, ry };
  B.add('paint', T.body, { ...o, c: col }); B.add('glass', T.cab, { ...o, c: 0x34404e }); B.add('solid', T.dark, { ...o, c: 0x1e2023 });
  B.add('solid', T.hub, { ...o, c: 0xadb5bd }); B.add('emis', T.lf, { ...o, c: 0xf1f3f5 }); B.add('emis', T.lr, { ...o, c: 0xc92a2a });
}
/* ---------- Strassenmöbel: Fahrleitungen über den Tramstrecken, Bänke, Abfalleimer ---------- */
export function buildFurniture(B) {
  for (const id of ['quai_o', 'bahnhofstr', 'bhbr']) {
    const r = ROADS.find(q => q.id === id); if (!r) continue; let prev = null;
    for (let s = 12; s < r.len - 8; s += 32) {
      const p = posAt(r, s), nx = -p.tz, nz = p.tx, hw = r.w / 2 + .6, wy = p.y + 6.1; let ok = !nearJunc(r, s, 4);
      const poles = [-1, 1].map(sd => ({ x: p.x + nx * hw * sd, z: p.z + nz * hw * sd }));
      for (const q of poles) if (H(q.x, q.z) < WATER + .5 || blocked(q.x, q.z, .4) || onOtherRoad(q.x, q.z, r, .5)) ok = false;
      if (!ok) { prev = null; continue; }
      for (const q of poles) { const y = H(q.x, q.z); B.add('solid', TPL.cyl6, { x: q.x, y, z: q.z, sx: .22, sy: wy - y + .35, sz: .22, c: 0x6c757d }); const c = addCircle(q.x, q.z, .2, 7); c.base = y; }
      B.box('solid', p.x, wy + .2, p.z, .05, .05, r.w + 1.2, 0x2b2d31, Math.atan2(nx, nz));
      if (prev) { const dx = p.x - prev.x, dz = p.z - prev.z; B.box('solid', (p.x + prev.x) / 2, (wy + prev.y) / 2, (p.z + prev.z) / 2, .045, .045, Math.hypot(dx, dz), 0x2b2d31, Math.atan2(dx, dz)); }
      prev = { x: p.x, y: wy, z: p.z };
    }
  }
  const r0 = rng(808), cand = ROADS.filter(q => q.city && q.kind === 'road');
  for (const r of cand) for (let s = 20 + r0() * 20; s < r.len - 15; s += 34 + r0() * 30) {
    if (nearJunc(r, s, 12)) continue;
    const dir = r0() < .5 ? 1 : -1, q = side(r, s, dir, r.w / 2 + 2.85);
    if (blocked(q.x, q.z, 1.3) || onOtherRoad(q.x, q.z, r, 1.5) || H(q.x, q.z) < WATER + .6 || STOPS.some(t => Math.hypot(t.x - q.x, t.z - q.z) < 8) || BLITZ.some(t => Math.hypot(t.x - q.x, t.z - q.z) < 6)) continue;
    const y = H(q.x, q.z), ry = Math.atan2(q.tx, q.tz);
    if (r0() < .5) { // Abfalleimer
      B.add('solid', TPL.cyl, { x: q.x, y, z: q.z, sx: .5, sy: .9, sz: .5, c: 0x2f6f3e }); B.add('solid', TPL.cyl, { x: q.x, y: y + .9, z: q.z, sx: .56, sy: .06, sz: .56, c: 0x1d2b22 });
      const c = addCircle(q.x, q.z, .3, 1); c.base = y;
    } else { // Bank, Rückenlehne zum Haus
      const bx = q.x - q.tz * .1, bz = q.z + q.tx * .1;
      B.add('solid', TPL.rbox, { x: bx, y: y + .4, z: bz, sx: .46, sy: .08, sz: 1.7, ry, c: 0x9c6b3f }); B.add('solid', TPL.rbox, { x: bx - q.tz * .22, y: y + .52, z: bz + q.tx * .22, sx: .07, sy: .42, sz: 1.7, ry, rz: -.15, c: 0x9c6b3f });
      for (const e of [-.7, .7]) B.box('solid', bx + q.tx * e, y, bz + q.tz * e, .42, .42, .07, 0x343a40, ry);
      const c = addBox(bx, bz, .6, 1.8, ry, 1); c.base = y;
    }
  }
}

/* ---------- Parkierte Autos (halb auf dem Trottoir, wie in der Schweiz üblich) ---------- */
export function buildParked(B, n, colors) {
  const r0 = rng(4242), cand = ROADS.filter(r => r.city && r.kind === 'road' && r.w >= 10); let k = 0;
  const avoid = (x, z) => Object.values(PLACES).some(p => Math.hypot(p.x - x, p.z - z) < 22) || STOPS.some(t => Math.hypot(t.x - x, t.z - z) < 14) || BLITZ.some(t => Math.hypot(t.x - x, t.z - z) < 10);
  for (let tries = 0; tries < n * 6 && k < n; tries++) {
    const r = cand[Math.floor(r0() * cand.length)], s0 = 20 + r0() * (r.len - 40), dir = r0() < .5 ? 1 : -1, run = 2 + Math.floor(r0() * 4);
    for (let i = 0; i < run && k < n; i++) {
      const s = s0 + i * 6.2 * dir; if (!inLen(r, s - 5) || !inLen(r, s + 5) || nearJunc(r, s, 14)) break;
      const q = side(r, s, dir, r.w / 2 + .15);
      if (avoid(q.x, q.z) || blocked(q.x, q.z, 2.4) || onOtherRoad(q.x, q.z, r, 2.5) || H(q.x, q.z) < WATER + .8) break;
      const rn = roadNear(q.x, q.z); if (rn && rn.r !== r) break;
      const y = r.H[posAt(r, s).i] + .1, ry = Math.atan2(q.tx, q.tz);
      lowCar(B, q.x, y, q.z, ry, colors[Math.floor(r0() * colors.length)], r0());
      const c = addBox(q.x, q.z, 1.9, 4.1, ry, 1.6); c.base = y; k++; PARKED.push({ x: q.x, z: q.z, y, ry });
    }
  }
  return k;
}

/* ---------- Fussgänger ---------- */
const SHIRTS = [0xe03131, 0x1f6feb, 0xffd43b, 0x2f9e44, 0xcc5de8, 0xf08c00, 0xf8f9fa, 0x1d2340, 0x20c997, 0xf783ac, 0x868e96, 0x8d5a3b, 0x5c7cfa, 0xa61e4d];
const PANTS = [0x343a40, 0x1d2b53, 0x495057, 0x6b4f3a, 0x2b4a7a, 0x1b1b1f, 0x8c7b6b, 0x364fc7];
const SKINS = [0xf2c29b, 0xe0a979, 0xc68642, 0x8d5524, 0xf6d5b8, 0xdba67a];
const HAIRS = [0x2b1d0e, 0x5c3b1e, 0x8d5a2b, 0xd9b26a, 0x1a1a1a, 0xb0b0b0, 0xa0522d];
export const PEDS = { list: [], parts: null, dogs: null };
function pedBase(r0, o) {
  const kid = r0() < .18;
  return Object.assign({ sc: kid ? .64 + r0() * .1 : .95 + r0() * .12, ph: r0() * 6, v: (kid ? 1.4 : 1.05) + r0() * .5, hop: 0, x: 0, y: 0, z: 0, h: 0, mv: 0, vis: false,
    shirt: SHIRTS[Math.floor(r0() * SHIRTS.length)], pants: PANTS[Math.floor(r0() * PANTS.length)], skin: SKINS[Math.floor(r0() * SKINS.length)], hair: HAIRS[Math.floor(r0() * HAIRS.length)] }, o);
}
export function buildPeople(scene, N, castShadow) {
  const r0 = rng(77), city = ROADS.filter(q => q.city && q.kind !== 'rail'), cl = city.reduce((a, q) => a + q.len, 0), L = PEDS.list;
  // Spaziergänger auf den Trottoirs
  const nWalk = Math.round(N * .62);
  for (let i = 0; i < nWalk; i++) {
    let u = r0() * cl, q = city[0]; for (const rr of city) { if (u < rr.len) { q = rr; break; } u -= rr.len; }
    const gasse = q.kind === 'gasse', sd = r0() < .5 ? -1 : 1;
    L.push(pedBase(r0, { kind: 'walk', r: q, s: u, side: sd, lane: gasse ? q.w / 2 - .6 - r0() * 1.4 : q.w / 2 + 1.5 + r0() * 1.3, dir: r0() < .5 ? -1 : 1, dog: r0() < .08 }));
  }
  // Leute, die bei Grün über den Zebrastreifen gehen
  const zl = ZEBRAS.filter(z => z.L);
  for (let i = 0; i < Math.round(N * .14) && zl.length; i++) { const z = zl[Math.floor(r0() * zl.length)]; L.push(pedBase(r0, { kind: 'cross', zb: z, side: r0() < .5 ? -1 : 1, u: 0, st: 0, lo: (r0() - .5) * 2 })); }
  // Gruppen an Orten und Haltestellen
  const spots = [];
  for (const k in PEOPLE_SPOTS) { const [x, z] = PEOPLE_SPOTS[k]; spots.push({ x, z, n: 5, r: 4 }); }
  for (const id of ['bahnhof', 'rathaus', 'stadion', 'zoo', 'freizeitpark', 'strandbar', 'stadtpark', 'schoggi', 'camping', 'hafen']) { const p = PLACES[id]; if (p) spots.push({ x: p.x, z: p.z, n: id === 'bahnhof' || id === 'stadion' ? 8 : 5, r: 8, place: 1 }); }
  for (const t of STOPS) spots.push({ x: t.x, z: t.z, n: 1 + Math.floor(r0() * 3), r: 1.6, stop: 1 });
  for (const sp of spots) for (let i = 0; i < sp.n && L.length < N; i++) {
    let x = sp.x, z = sp.z;
    for (let t = 0; t < 12; t++) { const a = r0() * 6.28, d = (sp.place ? 6 : 0) + r0() * sp.r; x = sp.x + Math.cos(a) * d; z = sp.z + Math.sin(a) * d; if (!blocked(x, z, .6) && !(roadNear(x, z)?.e < -.3) && H(x, z) > WATER + .3) break; }
    L.push(pedBase(r0, { kind: 'idle', x0: x, z0: z, x, z, y: H(x, z), h: Math.atan2(sp.x - x, sp.z - z) + (r0() - .5), cx: sp.x, cz: sp.z }));
  }
  // Instanzen: Beine, Rumpf, Arme, Kopf, Haare, Hund
  const n = L.length, mk = (g) => { const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), n); m.frustumCulled = false; m.castShadow = castShadow; m.count = 0; scene.add(m); return m; };
  // weiche Figuren: Kapsel-Beine mit Schuhen, gedrechselter Oberkörper, ovaler Kopf mit Hals
  const vc = (g, hex = 0xffffff) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const leg = mergeGeometries([vc(new THREE.CapsuleGeometry(.088, .7, 1, 5).translate(0, -.44, 0)), vc(rboxGeo(.15, .11, .27, .04, 1).translate(0, -.9, .045), 0x2a2a2e)]);
  const arm = vc(new THREE.CapsuleGeometry(.066, .48, 1, 5).translate(0, -.29, 0));
  const prof = [[0, .82], [.18, .84], [.205, .95], [.185, 1.12], [.215, 1.33], [.215, 1.44], [.12, 1.52], [0, 1.535]].map(([x, y]) => new THREE.Vector2(x, y));
  const torso = vc(new THREE.LatheGeometry(prof, 8).scale(1, 1, .64));
  const head = mergeGeometries([vc(new THREE.SphereGeometry(.15, 9, 6).scale(1, 1.13, 1.04).translate(0, 1.7, 0)), vc(new THREE.CylinderGeometry(.06, .07, .14, 6, 1, true).translate(0, 1.55, 0))]);
  const hair = vc(new THREE.SphereGeometry(.162, 9, 3, 0, Math.PI * 2, 0, Math.PI * .52).scale(1, 1.1, 1.06).translate(0, 1.72, -.012));
  const P = PEDS.parts = { legL: mk(leg), legR: mk(leg.clone()), torso: mk(torso), armL: mk(arm), armR: mk(arm.clone()), head: mk(head), hair: mk(hair) };
  const dg = vc(new THREE.CapsuleGeometry(.12, .4, 2, 6).rotateX(Math.PI / 2).translate(0, .4, 0)), hd = vc(new THREE.SphereGeometry(.11, 7, 5).scale(1, 1, 1.3).translate(0, .55, .34)), legs = vc(new THREE.BoxGeometry(.18, .3, .44).translate(0, .15, 0));
  PEDS.dogs = mk(mergeGeometries([dg, hd, legs]));
  for (const q of city) juncSides(q);
  for (const p of L) if (p.kind === 'walk') { const j = crossAt(p, p.s); if (j) p.s = clamp(j.s - p.dir * (j.r.w / 2 + 1.5), 3, p.r.len - 3); placeWalker(p); }
  PEDS.dogs.castShadow = false;
  return n;
}
const OWN = [], DOWN = [], _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _t = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _col = new THREE.Color();
function placeWalker(p) {
  const r = p.r, q = posAt(r, p.s), o = p.lane * p.side;
  p.x = q.x - q.tz * o; p.z = q.z + q.tx * o; p.y = q.y + (r.kind === 'gasse' ? .09 : .13); p.h = Math.atan2(q.tx * p.dir, q.tz * p.dir);
}
// Rückgabe: true, wenn der Spieler jemanden erschreckt hat
// Querstrasse, die ein Spaziergänger bei Strassenposition s gerade überquert (oder null)
function crossAt(p, s) {
  for (const j of p.r.junc) { if (!(j.sides & (p.side > 0 ? 1 : 2))) continue; if (Math.abs(s - j.s) < j.r.w / 2 + .9) return j; }
  return null;
}
function juncSides(r) { // auf welcher Seite von r geht die Querstrasse weiter? (1 = links/+, 2 = rechts/−)
  for (const j of r.junc) {
    if (j.sides !== undefined) continue; j.sides = 0; const q = posAt(r, j.s), pj = posAt(j.r, j.s2); j.x = pj.x; j.z = pj.z;
    for (const d of [-12, 12]) { if (!inLen(j.r, j.s2 + d)) continue; const P = posAt(j.r, j.s2 + d), lat = -(P.x - q.x) * q.tz + (P.z - q.z) * q.tx; j.sides |= lat > 0 ? 1 : 2; }
  }
}
export function updPeople(dt, now, show, drv, cpos, cdir, cap, range, busy) {
  const P = PEDS.parts; if (!P) return false;
  let scared = false, k = 0; const sp = Math.hypot(drv.vx, drv.vz), R2 = range * range;
  for (let i = 0; i < PEDS.list.length; i++) {
    const p = PEDS.list[i];
    const cdx = p.x - cpos.x, cdz = p.z - cpos.z, near = cdx * cdx + cdz * cdz < R2;
    if (!show) continue;
    if (!near && (i + (now >> 6)) % 4) continue; // ferne Leute nur ab und zu bewegen
    const ddt = near ? dt : dt * 4;
    p.mv = 0;
    if (p.kind === 'walk') {
      const cur = crossAt(p, p.s), ns = p.s + p.v * ddt * p.dir * (cur ? 1.35 : 1), nx = cur ? null : crossAt(p, ns);
      let go = true;
      if (nx) { // vor der Querstrasse: Verkehrsregeln beachten
        if (nx.r.kind === 'rail') go = false;
        else if (nx.L) { const v = lightPhase(nx.L, nx.r); go = v > 14.3 && v < 19.5 && !busy(nx.x, nx.z, 9); }
        else go = !busy(nx.x, nx.z, 24);
        if (!go) { p.wt = (p.wt || 0) + ddt; if (nx.r.kind === 'rail' || p.wt > (nx.L ? 40 : 22)) { p.dir *= -1; p.wt = 0; } }
      }
      if (go) {
        p.wt = 0; p.s = ns; if (!p.r.closed && (p.s > p.r.len - 3 || p.s < 3)) { p.dir *= -1; p.s = clamp(p.s, 3, p.r.len - 3); } if (p.r.closed) p.s = (p.s + p.r.len) % p.r.len;
        p.mv = 1;
      } else p.mv = 0;
      placeWalker(p);
    } else if (p.kind === 'cross') {
      const z = p.zb, R = z.R, L = z.L, hw = R.w / 2 + 1.5;
      if (p.st === 0) { const v = lightPhase(L, R); if (v > 14.6 && v < 19) p.st = 1; }
      else { p.u += p.v * ddt * 1.15; if (p.u >= hw * 2) { p.u = 0; p.side *= -1; p.st = 0; } }
      const q = posAt(R, z.s), lat = (-hw + p.u) * -p.side;
      p.x = q.x - q.tz * lat + q.tx * p.lo; p.z = q.z + q.tx * lat + q.tz * p.lo; p.y = q.y + (Math.abs(lat) > R.w / 2 ? .13 : .1);
      p.h = Math.atan2(q.tz * p.side, -q.tx * p.side); p.mv = p.st;
    } else { // idle: steht, schaut sich um
      p.h += Math.sin(now * .0004 + p.ph) * ddt * .3;
    }
    // Spieler kommt: rechtzeitig zur Seite ausweichen; Strafe nur bei einem echten, heftigen Zusammenstoss
    p.ox = p.ox || 0; p.oz = p.oz || 0;
    const px = p.x + p.ox, pz = p.z + p.oz, dx = px - drv.x, dz = pz - drv.z, d2 = dx * dx + dz * dz;
    if (d2 < 49 && sp > 2.5 && Math.abs(drv.y - p.y) < 2.5 && dx * drv.vx + dz * drv.vz > 0) {
      const ux = drv.vx / sp, uz = drv.vz / sp, lat = -dx * uz + dz * ux, sg = lat >= 0 ? 1 : -1; // seitlicher Abstand zur Fahrlinie
      if (Math.abs(lat) < 3) { p.ox += -uz * sg * 3.2 * ddt; p.oz += ux * sg * 3.2 * ddt; const ol = Math.hypot(p.ox, p.oz); if (ol > 2.6) { p.ox *= 2.6 / ol; p.oz *= 2.6 / ol; } if (p.hop <= 0 && d2 < 30) p.hop = .55; }
    } else if (d2 > 36) { p.ox *= 1 - Math.min(1, ddt * .7); p.oz *= 1 - Math.min(1, ddt * .7); }
    if (d2 < 2.6 && sp > 7.5 && Math.abs(drv.y - p.y) < 2 && !p.hitT) { scared = true; p.hitT = 3; p.hop = .55; }
    if (p.hitT) p.hitT = Math.max(0, p.hitT - ddt);
    if (p.hop > 0) p.hop -= ddt;
  }
  // Zeichnen: die nächsten "cap" Leute in Reichweite
  const cx = cpos.x, cz = cpos.z, fl = Math.hypot(cdir.x, cdir.z) || 1, fx = cdir.x / fl, fz = cdir.z / fl;
  let dk = 0;
  for (let i = 0; i < PEDS.list.length && k < cap; i++) {
    const p = PEDS.list[i]; if (!show) break;
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
    if (d2 > 900 && dx * fx + dz * fz < -.2 * Math.sqrt(d2)) continue; // hinter der Kamera
    const hy = p.hop > 0 ? Math.sin(p.hop / .55 * Math.PI) * .7 : 0, t = now * .001 * p.v * 5.2 + p.ph, sw = p.mv ? Math.sin(t) * .55 : 0, bob = p.mv ? Math.abs(Math.cos(t)) * .04 : 0;
    _e.set(0, p.h, 0); _q.setFromEuler(_e); _v.set(p.x + (p.ox || 0), p.y + hy + bob, p.z + (p.oz || 0)); _s.setScalar(p.sc); _b.compose(_v, _q, _s);
    const put = (mesh, ox, oy, rx, col) => { _t.makeTranslation(ox, oy, 0); _r.makeRotationX(rx); _m.multiplyMatrices(_b, _t).multiply(_r); mesh.setMatrixAt(k, _m); if (col !== undefined) mesh.setColorAt(k, _col.setHex(col)); };
    const fresh = OWN[k] !== p; OWN[k] = p;
    put(P.legL, -.11, .88, sw, fresh ? p.pants : undefined); put(P.legR, .11, .88, -sw, fresh ? p.pants : undefined);
    put(P.armL, -.3, 1.47, p.hop > 0 ? -2.6 : -sw * .8, fresh ? p.shirt : undefined); put(P.armR, .3, 1.47, p.hop > 0 ? -2.6 : sw * .8, fresh ? p.shirt : undefined);
    P.torso.setMatrixAt(k, _b); P.head.setMatrixAt(k, _b); P.hair.setMatrixAt(k, _b);
    if (fresh) { P.torso.setColorAt(k, _col.setHex(p.shirt)); P.head.setColorAt(k, _col.setHex(p.skin)); P.hair.setColorAt(k, _col.setHex(p.hair)); }
    if (p.dog) { _e.set(0, p.h, 0); _q.setFromEuler(_e); const o = .75; _v.set(p.x + (p.ox || 0) + Math.cos(p.h) * o + Math.sin(p.h) * .4, p.y, p.z + (p.oz || 0) - Math.sin(p.h) * o + Math.cos(p.h) * .4); _s.setScalar(1); _m.compose(_v, _q, _s); PEDS.dogs.setMatrixAt(dk, _m); if (DOWN[dk] !== p) { PEDS.dogs.setColorAt(dk, _col.setHex(p.ph > 3 ? 0x8d5a2b : 0xe9d8a6)); DOWN[dk] = p; } dk++; }
    k++;
  }
  for (const key in P) { const m = P[key]; m.count = k; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  PEDS.dogs.count = dk; PEDS.dogs.instanceMatrix.needsUpdate = true; if (PEDS.dogs.instanceColor) PEDS.dogs.instanceColor.needsUpdate = true;
  return scared;
}
