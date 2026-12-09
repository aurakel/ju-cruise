// Alle Geräusche werden live erzeugt (Web Audio), keine Dateien nötig.
let AC = null, MG, eng = null, noiseBuf = null, screech = null, wind = null, musicOn = false, musicTimer = 0, musicGain = null;
export const audio = { volume: 1, music: false };

function makeNoise() { const b = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
function noiseSrc() { const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }

export function ensureAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    MG = AC.createGain(); MG.gain.value = audio.volume; MG.connect(AC.destination);
    noiseBuf = makeNoise();
    // Motor: drei Oszillatoren + Rauschen durch Tiefpass
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 2;
    const g = AC.createGain(); g.gain.value = 0;
    const o1 = AC.createOscillator(); o1.type = 'sawtooth';
    const o2 = AC.createOscillator(); o2.type = 'square';
    const o3 = AC.createOscillator(); o3.type = 'sawtooth';
    const g2 = AC.createGain(); g2.gain.value = .5; const g3 = AC.createGain(); g3.gain.value = .25;
    o1.connect(f); o2.connect(g2); g2.connect(f); o3.connect(g3); g3.connect(f);
    const n = noiseSrc(), nf = AC.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 300; nf.Q.value = 1; const ng = AC.createGain(); ng.gain.value = .25;
    n.connect(nf); nf.connect(ng); ng.connect(f);
    f.connect(g); g.connect(MG); o1.start(); o2.start(); o3.start(); n.start();
    eng = { o1, o2, o3, f, g, nf };
    // Reifenquietschen
    const sn = noiseSrc(), sf = AC.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2200; sf.Q.value = 6; const sg = AC.createGain(); sg.gain.value = 0;
    sn.connect(sf); sf.connect(sg); sg.connect(MG); sn.start(); screech = sg;
    // Fahrtwind
    const wn = noiseSrc(), wf = AC.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 500; const wg = AC.createGain(); wg.gain.value = 0;
    wn.connect(wf); wf.connect(wg); wg.connect(MG); wn.start(); wind = wg;
    musicGain = AC.createGain(); musicGain.gain.value = .32; musicGain.connect(MG);
    if (audio.music) startMusic();
  } catch (e) { AC = null; }
}
export function setVolume(v) { audio.volume = v; if (MG) MG.gain.value = v; }

// Gänge simulieren: Drehzahl steigt im Gang und fällt beim Schalten
export function engineUpdate(on, speed, maxSpeed, throttle, slip, kind = 'benzin', nitro = false, realRpm = null) {
  if (!AC || !eng) return;
  const t = AC.currentTime, v = Math.abs(speed), r = Math.min(1, v / Math.max(1, maxSpeed));
  const gears = [0, .18, .36, .55, .75, 1.01]; let gi = 1; while (gi < 5 && r > gears[gi]) gi++;
  const inGear = (r - gears[gi - 1]) / (gears[gi] - gears[gi - 1]);
  const rpm = Number.isFinite(realRpm)?realRpm:.22 + .78 * (gi === 1 ? r / gears[1] : .35 + .65 * inGear);
  const elec = kind === 'elektro';
  const base = elec ? 180 + r * 900 : kind==='diesel'?28+rpm*69:42 + rpm * 120 + (kind === 'muscle' ? -10 : 0);
  eng.o1.frequency.setTargetAtTime(base, t, .04); eng.o2.frequency.setTargetAtTime(base * (elec ? 1.5 : .5), t, .04); eng.o3.frequency.setTargetAtTime(base * (elec ? 2.01 : 1.01), t, .04);
  eng.f.frequency.setTargetAtTime(elec ? 1400 : 380 + rpm * 900 + (throttle > 0 ? 300 : 0) + (nitro ? 600 : 0), t, .05);
  eng.nf.frequency.setTargetAtTime(elec ? 2000 : 150 + rpm * 300, t, .05);
  const vol = on ? (elec ? .025 + r * .03 : .045 + (throttle > 0 ? .035 : 0) + rpm * .02) : 0;
  eng.g.gain.setTargetAtTime(vol, t, .08);
  screech.gain.setTargetAtTime(on ? Math.min(.12, slip * .06) : 0, t, .05);
  wind.gain.setTargetAtTime(on ? r * r * .07 : 0, t, .2);
}

export function tone(f, d, type = 'sine', v = .25, at = 0, f2) {
  if (!AC) return; const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(MG); o.start(t); o.stop(t + d + .05);
}
function burst(d, freq, q, v, type = 'lowpass', at = 0, f2) {
  if (!AC) return; const t = AC.currentTime + at, s = noiseSrc(), f = AC.createBiquadFilter(), g = AC.createGain();
  f.type = type; f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + d); f.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  s.connect(f); f.connect(g); g.connect(MG); s.start(t); s.stop(t + d + .05);
}
export const SFX = {
  ding() { tone(880, .15, 'triangle', .3); tone(1320, .25, 'triangle', .3, .08); },
  coin() { tone(988, .08, 'square', .12); tone(1319, .3, 'square', .12, .07); },
  bonk() { tone(120, .2, 'square', .18, 0, 50); burst(.15, 900, 1, .3); },
  buy() { [523, 659, 784, 1046].forEach((f, i) => tone(f, .2, 'triangle', .25, i * .08)); },
  fan() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, .22, 'square', .12, i * .11)); },
  beep() { tone(660, .25, 'square', .16); },
  go() { tone(1320, .5, 'square', .16); },
  rev() { tone(70, .8, 'sawtooth', .2, 0, 260); },
  jump() { tone(300, .35, 'sine', .18, 0, 700); },
  land() { burst(.25, 300, 1, .35); },
  splash() { burst(.8, 2500, .7, .5, 'lowpass', 0, 300); tone(200, .3, 'sine', .15, 0, 80); },
  nitro() { burst(1.2, 400, 1, .35, 'bandpass', 0, 2400); },
  whoosh() { burst(.5, 600, 1, .25, 'bandpass', 0, 2000); },
  whistle() { for (let i = 0; i < 2; i++) { tone(2300, .16, 'square', .07, i * .22, 2600); tone(2350, .16, 'sine', .12, i * .22, 2700); } },
  click() { tone(1200, .04, 'square', .08); },
  camera() { burst(.08, 4000, 1, .3, 'highpass'); burst(.12, 3000, 1, .25, 'highpass', .12); },
};
let sirenT = 0;
export function siren(on) { if (!AC) return; if (on && !sirenT) { const f = () => { tone(760, .42, 'triangle', .1, 0, 980); tone(980, .42, 'triangle', .1, .45, 760); }; f(); sirenT = setInterval(f, 900); } if (!on && sirenT) { clearInterval(sirenT); sirenT = 0; } }
export function horn(id) {
  ensureAudio();
  if (id === 'doppel') { tone(440, .18, 'square', .14); tone(550, .18, 'square', .1); tone(440, .2, 'square', .14, .24); tone(550, .2, 'square', .1, .24); }
  else if (id === 'troete') tone(250, .5, 'sawtooth', .18, 0, 520);
  else if (id === 'melodie') [523, 587, 659, 698, 784, 784].forEach((f, i) => tone(f, i > 3 ? .3 : .16, 'square', .12, i < 5 ? i * .17 : .85));
  else if (id === 'fanfare') [392, 523, 659, 784].forEach((f, i) => tone(f, i === 3 ? .5 : .14, 'sawtooth', .12, i * .15));
  else if (id === 'quietsch') { tone(1400, .12, 'sine', .2, 0, 1900); tone(1500, .18, 'sine', .2, .16, 2100); }
  else { tone(420, .4, 'square', .14); tone(530, .4, 'square', .1); }
}

// Kleine fröhliche Musikschleife
const MEL = [67, 0, 72, 0, 76, 74, 72, 0, 69, 0, 72, 0, 74, 0, 0, 0, 67, 0, 72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 72, 0, 0, 0];
const BAS = [48, 48, 55, 55, 45, 45, 52, 52, 53, 53, 48, 48, 50, 50, 55, 55];
const mf = n => 440 * Math.pow(2, (n - 69) / 12);
function startMusic() {
  if (!AC || musicTimer) return; let step = 0, next = AC.currentTime + .1; const dur = .16;
  musicTimer = setInterval(() => {
    while (next < AC.currentTime + .3) {
      const m = MEL[step % 32], b = BAS[Math.floor(step / 2) % 16];
      const o = (f, d, type, v) => { const os = AC.createOscillator(), g = AC.createGain(); os.type = type; os.frequency.value = f; g.gain.setValueAtTime(.0001, next); g.gain.exponentialRampToValueAtTime(v, next + .01); g.gain.exponentialRampToValueAtTime(.0001, next + d); os.connect(g); g.connect(musicGain); os.start(next); os.stop(next + d + .02); };
      if (m) o(mf(m), dur * 1.6, 'triangle', .22);
      if (step % 2 === 0) o(mf(b), dur * 1.8, 'square', .07);
      if (step % 4 === 2) { const s = noiseSrc(), f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'highpass'; f.frequency.value = 6000; g.gain.setValueAtTime(.08, next); g.gain.exponentialRampToValueAtTime(.0001, next + .05); s.connect(f); f.connect(g); g.connect(musicGain); s.start(next); s.stop(next + .06); }
      next += dur; step++;
    }
  }, 100);
}
export function setMusic(on) { audio.music = on; if (on) { ensureAudio(); startMusic(); } else if (musicTimer) { clearInterval(musicTimer); musicTimer = 0; } }
export function silence() { engineUpdate(false, 0, 1, 0, 0); siren(false); }
