// Partikel: Reifenqualm, Staub, Funken, Wasser, Konfetti (ein einziges Points-Objekt)
import * as THREE from 'three';
import { canvasTex } from './util.js';

const N = 420;
const KIND = {
  smoke: { col: [.92, .92, .95], a: .55, size: [1.2, 4.5], life: 1.6, g: -.6, drag: 1.6 },
  dust: { col: [.72, .6, .42], a: .5, size: [1.4, 4], life: 1.2, g: -.3, drag: 2 },
  grass: { col: [.45, .62, .3], a: .45, size: [1, 2.6], life: .8, g: 2, drag: 2 },
  spark: { col: [1, .85, .35], a: 1, size: [.35, .1], life: .45, g: 14, drag: .5 },
  splash: { col: [.85, .93, 1], a: .8, size: [.9, 2.4], life: 1.1, g: 12, drag: .4 },
  confetti: { col: null, a: 1, size: [.45, .45], life: 2.6, g: 5, drag: 1.2 },
  nitro: { col: [1, .6, .2], a: .7, size: [.9, .2], life: .25, g: 0, drag: 3 },
};
const CONF = [[1, .3, .3], [.3, .6, 1], [1, .85, .2], [.3, .85, .4], [.85, .4, 1]];

export class FX {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 4); this.size = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const map = canvasTex(64, 64, (x) => { const r = x.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.45, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); }, { srgb: false });
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 500 } },
      vertexShader: 'attribute float size; attribute vec4 col; varying vec4 vC; uniform float scale; void main(){ vC=col; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(size*scale/max(-mv.z,0.5),180.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC.rgb, vC.a*t.a); if(gl_FragColor.a<0.01) discard; }',
      transparent: true, depthWrite: false,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts);
    this.p = []; for (let i = 0; i < N; i++) this.p.push({ t: 0, life: 0 });
    this.next = 0; this.g = g;
  }
  emit(kind, x, y, z, vx = 0, vy = 0, vz = 0, n = 1, spread = 1) {
    const k = KIND[kind];
    for (let i = 0; i < n; i++) {
      const p = this.p[this.next]; this.next = (this.next + 1) % N;
      p.k = k; p.t = 0; p.life = k.life * (.7 + Math.random() * .6);
      p.x = x + (Math.random() - .5) * .4 * spread; p.y = y; p.z = z + (Math.random() - .5) * .4 * spread;
      p.vx = vx + (Math.random() - .5) * 2 * spread; p.vy = vy + Math.random() * spread; p.vz = vz + (Math.random() - .5) * 2 * spread;
      p.c = k.col || CONF[Math.floor(Math.random() * CONF.length)];
    }
  }
  update(dt, cam, h) {
    this.mat.uniforms.scale.value = h * .5 * cam.projectionMatrix.elements[5];
    const P = this.pos, C = this.col, S = this.size;
    for (let i = 0; i < N; i++) {
      const p = this.p[i];
      if (p.t >= p.life) { if (S[i]) { S[i] = 0; C[i * 4 + 3] = 0; } continue; }
      p.t += dt; const u = Math.min(1, p.t / p.life), k = p.k, d = Math.exp(-k.drag * dt);
      p.vx *= d; p.vz *= d; p.vy = p.vy * d - k.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z;
      C[i * 4] = p.c[0]; C[i * 4 + 1] = p.c[1]; C[i * 4 + 2] = p.c[2]; C[i * 4 + 3] = k.a * (1 - u) * Math.min(1, p.t * 12);
      S[i] = k.size[0] + (k.size[1] - k.size[0]) * u;
    }
    const a = this.g.attributes; a.position.needsUpdate = a.col.needsUpdate = a.size.needsUpdate = true;
  }
}
