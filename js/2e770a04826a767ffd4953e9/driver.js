// Player integration shared by the game and headless physics tests.
import {bodyProbes} from './utility-vehicles.js';
import {loadState,driveFactors,newDynamics,transmission,yawResponse,suspensionStep} from './vehicle-physics.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
// Geschwindigkeitsfaktor und Haftung je Untergrund
export function surfaceFactor(kind, off) {
  if (kind === 'grass') return [lerp(.62, .97, Math.max(0, off)), lerp(.6, 1, Math.max(0, off))];
  if (kind === 'sand') return [lerp(.5, .93, Math.max(0, off)), lerp(.45, .95, Math.max(0, off))];
  if (kind === 'dirt') return [lerp(.85, 1, Math.max(0, off)), lerp(.7, 1, Math.max(0, off))];
  return [off < 0 ? 1 : 1, 1];
}

/* ---------- Spielerphysik ---------- */
export class Driver {
  constructor() { this.reset(0, 0, 0); this.nitroFuel = 1; this.nitroOn = 0; }
  reset(x, z, h) { this.dynamics=newDynamics();this.physicsActive=false;this.nitroOn=0; Object.assign(this, { x, z, h, y: 0, vx: 0, vz: 0, vy: 0, air: false, airT: 0, lastVy: 0, steer: 0, pitch: 0, roll: 0, slip: 0, speed: 0, surf: 'road', sf: 0, touch: false, drift: 0 }); }
  update(dt, inp, st, W, len = 4.2, wid = 1.9, conditions = null) {
    const ev = {};
    const p=st.profile, active=!!(p&&conditions);if(active&&this.physicsId!==st.id){this.dynamics=newDynamics();this.physicsId=st.id;}const d=this.dynamics;this.physicsActive=active;
    const load=active?loadState(st.id,conditions.job,conditions.cargo,conditions.attached):null;
    
    this.steer += (inp.steer - this.steer) * Math.min(1, dt * 7);
    if ((this.sf = (this.sf + 1) % 3) === 0) this.surf = W.surfaceAt(this.x, this.z);
    const [sm, gm] = surfaceFactor(this.surf, st.off);
    const factors=active?driveFactors(p,load,conditions.wet,this.surf,this.speed):null;
    if(active){d.mass=load.mass;d.cargo=load.cargo;d.traction=factors.grip;}
    let nit = 0;
    if (inp.nitro && st.nitro > 0 && this.nitroFuel > .02 && !this.air) { this.nitroFuel = Math.max(0, this.nitroFuel - dt / st.nitro); nit = 1; if (!this.nitroOn) ev.nitro = 1; }
    else this.nitroFuel = Math.min(1, this.nitroFuel + dt / 9);
    this.nitroOn = nit;
    const max = st.spd * sm * (nit ? 1.28 : 1) * (factors?.max??1);
    const fx0 = Math.sin(this.h), fz0 = Math.cos(this.h);
    let vf = this.vx * fx0 + this.vz * fz0;
    if (!this.air) {
      const hiK = 1 - .32 * Math.min(1, Math.abs(vf) / st.spd);
      const drifting = (!active||!st.utility) && inp.thr < 0 && vf > 12 && Math.abs(inp.steer) > .3;
      this.drift += ((drifting ? 1 : 0) - this.drift) * Math.min(1, dt * 6);
      const targetYaw=this.steer * st.turn * clamp(vf / 6, -1, 1) * hiK * (1 + this.drift * .45) * (factors?.turn??1) * (active?Math.sqrt(factors.grip):1);
      if(active&&Math.abs(vf)<.12)d.yawRate=0;
      this.h += (active?yawResponse(d,targetYaw,dt,p,load):targetYaw) * dt;
    } else {if(active)d.yawRate=0;this.h += this.steer * st.turn * .25 * dt * Math.sign(vf || 1);}
    const fx = Math.sin(this.h), fz = Math.cos(this.h), rx = -fz, rz = fx;
    vf = this.vx * fx + this.vz * fz; let vr = this.vx * rx + this.vz * rz;
    if (!this.air) {
      const torque=active?transmission(d,p,vf,max,inp.thr,dt):1;
      if (inp.thr > 0) {if(active&&vf<-.5)vf=Math.min(0,vf+35*factors.brake*dt);else vf += vf < -.5 ? 35 * dt : st.acc * (1.1 - .7 * Math.max(0, vf) / st.spd) * (nit ? 2.2 : 1) * (.55 + .45 * gm) * (factors?.acc??1)*torque*dt;}
      else if (inp.thr < 0) {const brake=(this.drift > .5 ? 10 : 34)*(factors?.brake??1);vf=vf>.5?(active?Math.max(0,vf-brake*dt):vf-brake*dt):Math.max(active&&conditions.attached?-5:-10,vf-10*(factors?.acc??1)*dt);}
      else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (3 + Math.abs(vf) * .06) * (factors?.coast??1) * dt);
      if (nit && inp.thr <= 0) vf += st.acc * 1.5 * (factors?.acc??1) * dt;
      if (vf > max) vf = Math.max(max, vf - 22 * dt);
      const grip = st.grip * gm * (1 - this.drift * .78) * (factors?.grip??1);
      vr *= Math.exp(-grip * dt);
    }
    this.slip = this.air ? 0 : Math.abs(vr) + this.drift * Math.abs(vf) * .15;
    this.vx = fx * vf + rx * vr; this.vz = fz * vf + rz * vr; this.speed = vf;
    // Bewegen, Rampenkanten
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    if (W.groundAt(nx, nz) > this.y + .8) { if (Math.abs(vf) > 4) ev.bonk = 1; this.vx *= -.3; this.vz *= -.3; }
    else { this.x = nx; this.z = nz; }
    let hit = W.collide(this, 1.4);
    if(st.utility){for(const p of bodyProbes(len,wid)){const q={x:this.x+fx*p.offset,z:this.z+fz*p.offset,y:this.y},ox=q.x,oz=q.z;const h=W.collide(q,p.r);if(h){this.x+=q.x-ox;this.z+=q.z-oz;hit=h;}}}
    if (hit) {
      const vn = this.vx * hit.nx + this.vz * hit.nz;
      if (vn < 0) { this.vx -= hit.nx * vn * 1.35; this.vz -= hit.nz * vn * 1.35; if (!this.touch) { this.vx *= .75; this.vz *= .75; if (vn < -5) ev.bonk = 1; } }
      this.touch = true;
    } else this.touch = false;
    // Höhe
    const gh = W.groundAt(this.x, this.z);
    if (this.air) {
      this.vy -= 22 * dt; this.y += this.vy * dt; this.airT += dt;
      if (this.y <= gh) { this.y = gh; this.air = false; ev.land = this.airT; this.vy = 0; }
    } else if (gh < this.y - .2) { this.air = true; this.airT = 0; this.vy = this.lastVy; if (this.vy > 3) ev.jump = 1; }
    else { this.lastVy = clamp((gh - this.y) / Math.max(dt, .001), 0, Math.abs(vf) * .6); this.y = gh; }
    // Lage am Hang
    let tp, tr;
    if (!this.air) {
      const l = len * .4, w = wid * .45;
      const hf = W.groundAt(this.x + fx * l, this.z + fz * l), hb = W.groundAt(this.x - fx * l, this.z - fz * l), hr = W.groundAt(this.x + rx * w, this.z + rz * w), hl = W.groundAt(this.x - rx * w, this.z - rz * w);
      tp = -Math.atan2(hf - hb, 2 * l); tr = Math.atan2(hr - hl, 2 * w) * .9 * (active?-1:1);
      tp = clamp(tp, -.6, .6); tr = clamp(tr, -.5, .5);
    } else { tp = -Math.atan2(this.vy, Math.max(8, Math.abs(vf))) * .6; tr = this.roll * .95; }
    this.pitch += (tp - this.pitch) * Math.min(1, dt * 10); this.roll += (tr - this.roll) * Math.min(1, dt * 10);
    if(active){this.speed=this.vx*fx+this.vz*fz;suspensionStep(d,p,load,this,conditions.mounts||[],W.groundAt,dt,ev.land!==undefined);}
    if (!this.air && gh < W.WATER - .35 && !W.onPlatform(this.x, this.z)) ev.splash = 1;
    return ev;
  }
}
