import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from './three-extra.js';

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

/* ---------- Texturen ---------- */
export function canvasTex(w, h, draw, { repeat = false, srgb = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
export function noise(x, w, h, base, amp, n, seed = 1) {
  const r = rng(seed); x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const v = (r() - .5) * amp; x.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; const s = 1 + r() * 2.5; x.fillRect(r() * w, r() * h, s, s); }
}
export function textFit(x, t, w, size, weight = 700) {
  let s = size; x.font = `${weight} ${s}px Fredoka, "Trebuchet MS", sans-serif`;
  while (x.measureText(t).width > w && s > 10) { s -= 2; x.font = `${weight} ${s}px Fredoka, "Trebuchet MS", sans-serif`; }
  return s;
}
// Atlas mit Schildern: gibt {tex, uv(i)} zurück
export function signAtlas(list, cw, ch, cols) {
  const rows = Math.ceil(list.length / cols);
  const tex = canvasTex(cw * cols, ch * rows, (x) => {
    list.forEach(([t, bg, fg], i) => {
      const ox = (i % cols) * cw, oy = Math.floor(i / cols) * ch;
      x.fillStyle = bg; x.fillRect(ox, oy, cw, ch);
      x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = ch * .06; x.strokeRect(ox + ch * .05, oy + ch * .05, cw - ch * .1, ch - ch * .1);
      x.fillStyle = fg; textFit(x, t, cw - ch * .5, ch * .62); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(t, ox + cw / 2, oy + ch / 2 + ch * .04);
    });
  }, { aniso: 8 });
  return { tex, uv: i => { const c = i % cols, r = Math.floor(i / cols); return [c / cols, 1 - (r + 1) / rows, (c + 1) / cols, 1 - r / rows]; } };
}

/* ---------- Geometrie-Vorlagen (nicht indiziert, mit uv) ---------- */
const ni = g => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
const prism = () => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); s.lineTo(-.5, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); return g; };
function lowCone(n) { // offener Kegel ohne Boden: n Dreiecke
  const p = [], uv = [];
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; p.push(Math.sin(a) * .5, 0, Math.cos(a) * .5, Math.sin(b) * .5, 0, Math.cos(b) * .5, 0, 1, 0); uv.push(0, 0, 1, 0, .5, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
// runde Baumkrone: Ikosaeder mit leichten Beulen, weichen Normalen und dunklerer Unterseite (Attribut "shade")
function crown(detail, seed) {
  const g = ni(new THREE.IcosahedronGeometry(.5, detail)), p = g.attributes.position, n = p.count, nr = new Float32Array(n * 3), sh = new Float32Array(n);
  const hs = (x, y, z) => { const v = Math.sin(Math.round(x * 997) * 12.9898 + Math.round(y * 991) * 78.233 + Math.round(z * 983) * 37.719 + seed) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < n; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const l = Math.hypot(x, y, z), k = 1 + (hs(x, y, z) - .5) * (detail ? .26 : .14);
    nr[i * 3] = x / l; nr[i * 3 + 1] = y / l; nr[i * 3 + 2] = z / l;
    x *= k; z *= k; y = y < -.15 ? y * k * .82 : y * k; p.setXYZ(i, x, y, z);
    sh[i] = (.6 + .4 * Math.min(1, Math.max(0, y + .5))) * (.93 + hs(z, x, y) * .14);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('shade', new THREE.BufferAttribute(sh, 1)); return g;
}
function firTier(seg = 12) { // gezackte Tannen-Etage mit weichen Normalen
  const p = [], nm = [], sh = [], uv = [], R = i => i % 2 ? .37 : .5, Y = i => i % 2 ? .07 : 0;
  for (let i = 0; i < seg; i++) {
    const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832, ra = R(i), rb = R(i + 1);
    p.push(Math.sin(a) * ra, Y(i), Math.cos(a) * ra, Math.sin(b) * rb, Y(i + 1), Math.cos(b) * rb, 0, 1, 0);
    for (const t of [a, b]) { const v = new THREE.Vector3(Math.sin(t), .62, Math.cos(t)).normalize(); nm.push(v.x, v.y, v.z); }
    nm.push(0, 1, 0); sh.push(i % 2 ? .78 : .68, (i + 1) % 2 ? .78 : .68, 1.05); uv.push(0, 0, 1, 0, .5, 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(sh, 1)); return g;
}
// abgerundeter Quader (Boden bei y=0), w/h/d in Metern, b = Rundung
export function rboxGeo(w, h, d, b = .08, seg = 2, round = false) {
  const s = new THREE.Shape(), iw = w / 2 - b, ih = h / 2 - b, rc = Math.min(iw, ih) * .25;
  if (!round) { s.moveTo(-iw, -ih); s.lineTo(iw, -ih); s.lineTo(iw, ih); s.lineTo(-iw, ih); s.lineTo(-iw, -ih); } else {
  s.moveTo(-iw + rc, -ih); s.lineTo(iw - rc, -ih); s.absarc(iw - rc, -ih + rc, rc, -Math.PI / 2, 0); s.lineTo(iw, ih - rc); s.absarc(iw - rc, ih - rc, rc, 0, Math.PI / 2);
  s.lineTo(-iw + rc, ih); s.absarc(-iw + rc, ih - rc, rc, Math.PI / 2, Math.PI); s.lineTo(-iw, -ih + rc); s.absarc(-iw + rc, -ih + rc, rc, Math.PI, Math.PI * 1.5); }
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 2 });
  g.translate(0, h / 2, -(d - 2 * b) / 2); return ni(toCreasedNormals(g, .7));
}
export const GFX = { hi: true, lvl: 2 };
export const TPL = {
  crownHi: crown(2, 5), crown: crown(1, 1), crown2: crown(1, 7), crownLo: crown(0, 3), crownLo2: crown(0, 9), fir: firTier(12), firLo: firTier(8),
  pole: ni(new THREE.CylinderGeometry(.5, .5, 1, 8, 1, true).translate(0, .5, 0)),
  trunkT: ni(new THREE.CylinderGeometry(.3, .5, 1, 6, 1, true).translate(0, .5, 0)),
  rbox: rboxGeo(1, 1, 1, .12, 1),
  tcone: lowCone(7),                                                 // Tannen-Etage
  trunk: ni(new THREE.CylinderGeometry(.5, .5, 1, 5, 1, true).translate(0, .5, 0)), // Stamm ohne Deckel
  box: ni(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)),      // Boden bei y=0
  boxc: ni(new THREE.BoxGeometry(1, 1, 1)),                          // zentriert
  cyl: ni(new THREE.CylinderGeometry(.5, .5, 1, 10).translate(0, .5, 0)),
  cyl6: ni(new THREE.CylinderGeometry(.5, .5, 1, 6).translate(0, .5, 0)),
  cyl16: ni(new THREE.CylinderGeometry(.5, .5, 1, 16).translate(0, .5, 0)),
  cone: ni(new THREE.ConeGeometry(.5, 1, 8).translate(0, .5, 0)),
  cone4: ni(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0)),
  ico: ni(new THREE.IcosahedronGeometry(.5, 0)),
  ico1: ni(new THREE.IcosahedronGeometry(.5, 1)),
  sphere: ni(new THREE.SphereGeometry(.5, 10, 7)),
  plane: ni(new THREE.PlaneGeometry(1, 1)),                          // steht senkrecht, schaut nach +z
  ground: ni(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),   // liegt flach
  prism: ni(prism()),                                                // Satteldach: First entlang z
  torus: ni(new THREE.TorusGeometry(.5, .1, 6, 16)),
};

for (const k in TPL) TPL[k].name = k;
/* ---------- Builder: sammelt Teile pro Material und Kachel und verschmilzt sie ---------- */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
export class Builder {
  constructor(chunk = 160) { this.chunk = chunk; this.b = new Map(); this.count = 0; this.st = {}; Builder.last = this; }
  // g: nicht indizierte Vorlage; o: {x,y,z, sx,sy,sz, rx,ry,rz, c(hex), uv:[u0,v0,u1,v1]}
  add(mk, g, o) {
    const geo = g.clone();
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _q.setFromEuler(_e);
    _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); _p.set(o.x || 0, o.y || 0, o.z || 0);
    _m.compose(_p, _q, _s); geo.applyMatrix4(_m);
    const n = geo.attributes.position.count, col = new Float32Array(n * 3), tn = (g.name || 'x') + ':' + mk; this.st[tn] = (this.st[tn] || 0) + n / 3;
    _c.setHex(o.c ?? 0xffffff);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    const sh = geo.attributes.shade; if (sh) { for (let i = 0; i < n; i++) { const k = sh.getX(i); col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k; } geo.deleteAttribute('shade'); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (o.uv) { const uv = geo.attributes.uv, [u0, v0, u1, v1] = o.uv; for (let i = 0; i < n; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); }
    else if (o.uvs) { const uv = geo.attributes.uv; for (let i = 0; i < n; i++) uv.setXY(i, uv.getX(i) * o.uvs[0], uv.getY(i) * o.uvs[1]); }
    if(o.clipGround && !o.clipGround(geo)){geo.dispose();return geo;}
    const cx = Math.floor((o.batchX ?? o.x ?? 0) / this.chunk), cz = Math.floor((o.batchZ ?? o.z ?? 0) / this.chunk), key = mk + '|' + cx + '|' + cz;
    let a = this.b.get(key); if (!a) this.b.set(key, a = []); a.push(geo); this.count++;
    return geo;
  }
  // Kurzformen
  box(mk, x, y, z, w, h, d, c, ry = 0, extra) { return this.add(mk, TPL.box, { x, y, z, sx: w, sy: h, sz: d, ry, c, ...extra }); }
  raw(mk, geo, x, z) { // fertige, nicht indizierte Geometrie (Weltkoordinaten) mit color-Attribut
    const cx = Math.floor(x / this.chunk), cz = Math.floor(z / this.chunk), key = mk + '|' + cx + '|' + cz;
    let a = this.b.get(key); if (!a) this.b.set(key, a = []); a.push(geo); this.st['raw:' + mk] = (this.st['raw:' + mk] || 0) + geo.attributes.position.count / 3;
  }
  build(parent, mats, shadowKeys = []) {
    const out = [];
    for (const [key, list] of this.b) {
      const mk = key.split('|')[0], m = mats[mk];
      if (!m) { console.warn('Material fehlt', mk); continue; }
      const g = mergeGeometries(list, false);
      if (!g) { console.warn('merge failed', key); continue; }
      const mesh = new THREE.Mesh(g, m); mesh.userData.batchKey = key; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      mesh.castShadow = shadowKeys.includes(mk); mesh.receiveShadow = true;
      parent.add(mesh); out.push(mesh);
      list.forEach(x => x.dispose());
    }
    this.b.clear(); return out;
  }
}

/* ---------- Gesichter der Figuren (SVG) ---------- */
export function face(c) {
  const h = c.hair, k = c.hat || '#1d2340';
  let s = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#ffe8a3"/>`;
  if (c.x === 'brille') s += `<circle cx="50" cy="20" r="10" fill="${h}"/>`;
  s += `<ellipse cx="50" cy="46" rx="33" ry="30" fill="${h}"/><circle cx="50" cy="57" r="27" fill="${c.skin}"/>`;
  if (c.x === 'pony') s += `<path d="M24 52Q28 28 50 28Q72 28 76 52Q64 38 50 40Q36 38 24 52Z" fill="${h}"/>`;
  if (c.x === 'bart') s += `<path d="M25 60Q50 100 75 60Q63 74 50 74Q37 74 25 60Z" fill="${h}"/>`;
  s += `<circle cx="40" cy="55" r="3.8" fill="#1d2340"/><circle cx="60" cy="55" r="3.8" fill="#1d2340"/><circle cx="33" cy="65" r="4.5" fill="#ff8fa3" opacity=".55"/><circle cx="67" cy="65" r="4.5" fill="#ff8fa3" opacity=".55"/><path d="M41 67Q50 75 59 67" stroke="#1d2340" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  if (c.x === 'brille') s += `<g fill="none" stroke="#1d2340" stroke-width="2.5"><circle cx="40" cy="55" r="8"/><circle cx="60" cy="55" r="8"/><path d="M48 55h4"/></g>`;
  if (c.x === 'koch') s += `<path d="M30 36h40v-8a10 10 0 0 0-6-17a13 13 0 0 0-28 0a10 10 0 0 0-6 17z" fill="#fff" stroke="#c9d0e6" stroke-width="2"/>`;
  if (c.x === 'helm') s += `<path d="M21 52A29 29 0 0 1 79 52Z" fill="${k}"/><rect x="21" y="47" width="58" height="6" fill="#fff" opacity=".85"/>`;
  if (c.x === 'kappe' || c.x === 'bart') s += `<path d="M24 46A26 24 0 0 1 76 46Z" fill="${k}"/><rect x="50" y="41" width="34" height="7" rx="3" fill="${k}"/>`;
  if (c.x === 'stroh') s += `<ellipse cx="50" cy="38" rx="44" ry="8" fill="#e9c46a"/><path d="M30 38Q32 14 50 14Q68 14 70 38Z" fill="#e9c46a"/><rect x="30" y="31" width="40" height="5" fill="#e03131"/>`;
  if (c.x === 'kapitaen') s += `<path d="M22 44Q24 22 50 20Q76 22 78 44Z" fill="#fff"/><rect x="22" y="40" width="56" height="7" fill="#1d2340"/><circle cx="50" cy="32" r="4" fill="#ffc928"/><path d="M27 62Q50 96 73 62Q62 74 50 74Q38 74 27 62Z" fill="${h}"/>`;
  if (c.x === 'pilot') s += `<path d="M23 46A27 25 0 0 1 77 46Z" fill="#6b4f2a"/><rect x="28" y="36" width="44" height="9" rx="4" fill="#9ec5fe" stroke="#1d2340" stroke-width="2"/>`;
  return s + '</svg>';
}
