// Turbo-Werkstatt 2: Hauptprogramm
import * as THREE from 'three';
import { RoomEnvironment } from './three-extra.js';
import { SAVE_KEY, OLD_KEY, KMH, CARS, PAINTS, CATS, LOOK_KEYS, DEF_LOOK, FACTS, CH, STORY, THINGS, PASSENGERS, DONE, NITROS, ENGINES, WHEELSIZES, SUSPENSIONS } from './data.js';
import { clamp, lerp, wrapA, rng, nextFrame, canvasTex, noise, face, GFX, rboxGeo } from './util.js';
import { audio, ensureAudio, setVolume, engineUpdate, SFX, siren, horn as playHorn, setMusic, silence } from './audio.js';
import { BOUND, WORLD_HALF, expanded, WATER, Hb, terrainAt, ROADS, road, roadNear, H, surfaceAt, groundAt, onPlatform, collide, rayBlock, buildTerrain, buildWater, buildRoads, shoreZ, shoreDist, RAMPS, blocked, posAt, JUNC, forestCover } from './world.js';
import { makeCar, disposeCar, statsOf, Driver, poseCar, simpleMat, shadowTex, toggleEquipment, updateEquipment, p14Enabled } from './car.js';
import { LT, LIGHTS, STOPS, BLITZ, buildFurniture, buildLights, buildLightLamps, updLights, lightState, playerAtLights, buildStops, buildSigns, buildParked, buildPeople, updPeople } from './life.js';
import { PLACES, AREAS, ANIM, SLALOM, PEOPLE_SPOTS, LAMPS, buildPlaces, shopAtlas, placeAtlas, facadeMats, FOOT, forestStats, LIVING_ANCHORS } from './places.js';
import { FX } from './fx.js';
import { Profiler, perfEnabled, benchName, benchOptions } from './performance.js';
import { NatureBuilder } from './nature-lod.js';
import { terrainInfo } from './terrain-material.js';
import { loadUrban, urbanSurface, urbanInfo } from './urban-material.js';
import { UrbanDetails } from './urban-detail.js';
import { GroundDetailLayer, groundAtlas } from './ground-detail.js';
import { Atmosphere, atmosphereFlags, enhanceSky, makeSkyProbe, enhanceWater, patchWind, patchTreeWind } from './atmosphere.js';
import { AtmospherePost } from './atmosphere-post.js';
import { NightLighting, NIGHT_CONFIG } from './night-light.js';
import { AssetLayer } from './asset-layer.js';
import { WorldDetailLayer } from './world-design.js';
import { LivingWorld } from './living-world.js';
import { DetailBudget,streamingEnabled,StaticCull } from './streaming.js';
const detailBudget=new DetailBudget();
import {JOBS,jobOf,fitsJob,jobCount,variants,createContract,chooseStop,workStatus,workTick,advanceWork,recordJob} from './jobs.js';
import {UTILITY,utilityOf,equipmentLabel,bodyProbes,trailerProbes,trailerSpec} from './utility-vehicles.js';
import {findRoute,nextWaypoint,clampMap,snapRoad} from './navigation.js';
import {trailerGroundPose} from './vehicle-physics.js';
import {profile,pixelRatio} from './mobile-policy.js';
import {MobileAA} from './mobile-aa.js';
import {makeTerrainMaterial,terrainMode} from './terrain-material.js';
import {qualityDecision} from './quality-policy.js';
import {WorkshopLift,ServiceCutaway} from './workshop.js';
import {careTick,inWashBay,dirtValue,ownedSnapshot,readSlot,htmlText,cleanName,simulateTest} from './workshop-policy.js';
const bootStarted = performance.now();
let P1 = null, profileAA = null;

const $ = s => document.querySelector(s);
const find = (l, id) => l.find(x => x.id === id) || l[0];
const LISTS = Object.fromEntries(CATS.map(c => [c.id, c.list]));
const hex6 = h => '#' + h.toString(16).padStart(6, '0');
const num = v => String(Math.round(v * 10) / 10).replace('.', ',');
const setLoad = (p, msg) => { $('#loadBar i').style.width = Math.round(p * 100) + '%'; if (msg) $('#loadMsg').textContent = msg; };

/* ---------- Spielstand ---------- */
const D0 = {
  stars: 0, own: { car: ['flitzer',...UTILITY.map(v=>v.id)], paint: ['rot', 'blau', 'gelb', 'weiss'], accent: ['gleich'], rimstyle: ['sport'], rimcolor: ['silber'], wheelsize: ['serie'], suspension: ['serie'], spoiler: ['kein'], decal: ['keine'], neon: ['kein'], engine: ['m1'], nitro: ['kein'], tire: ['strasse'], horn: ['hupe'] },
  jobs: {}, car: 'flitzer', looks: {}, engine: 'm1', nitro: 'kein', tire: 'strasse', horn: 'hupe', name: 'Blitzi', mission: 0, sound: 1, vol: .8, music: 0, wins: 0, fact: 0, best: {}, gfx: 'auto', pause: 0, fines: 0, svc: 0, tod: 'auto', dirt: 0, garageSlots: [],
};
function migrate(o) {
  const ow = o.own || {}, dm = d => d === 'beides' ? 'rennlook' : d, n = { stars: +o.stars || 0, name: o.name || 'Blitzi', wins: o.wins || 0, fact: o.fact || 0, sound: o.sound === 0 ? 0 : 1, own: {}, looks: {}, migrated: 1 };
  Object.assign(n.own, { car: ow.car || [], paint: ow.color || [], rimcolor: ow.rim || [], spoiler: ow.spoiler || [], decal: (ow.decal || []).map(dm), engine: ow.engine || [], tire: ow.tire || [], horn: ow.horn || [] });
  for (const k of ['car', 'engine', 'tire', 'horn']) if (o[k]) n[k] = o[k];
  for (const id in o.looks || {}) { const l = o.looks[id] || {}; n.looks[id] = { paint: l.color, rimcolor: l.rim, spoiler: l.spoiler, decal: dm(l.decal), number: l.number }; }
  return n;
}
let S = null;
if (!benchName) try { S = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { }
if (!S || typeof S !== 'object') { S = {}; if (!benchName) try { const o = JSON.parse(localStorage.getItem(OLD_KEY)); if (o && typeof o === 'object') S = migrate(o); } catch (e) { } }
for (const k in D0) if (S[k] === undefined || S[k] === null) S[k] = JSON.parse(JSON.stringify(D0[k]));
S.dirt=dirtValue(S.dirt); if(!Array.isArray(S.garageSlots))S.garageSlots=[]; S.garageSlots=S.garageSlots.slice(0,4); S.name=cleanName(S.name);
if(!S.jobs||typeof S.jobs!=='object'||Array.isArray(S.jobs))S.jobs={};
for (const k in D0.own) { const ok = LISTS[k].map(x => x.id); S.own[k] = [...new Set([...(D0.own[k]), ...(Array.isArray(S.own[k]) ? S.own[k] : [])])].filter(id => ok.includes(id)); }
for (const k of ['car', 'engine', 'nitro', 'tire', 'horn']) if (!S.own[k].includes(S[k])) S[k] = D0[k];
if (benchName) { Math.random = rng(0x54575031); S.gfx = benchOptions.quality; S.tod = benchName === 'night' ? 'nacht' : 'tag'; S.sound = 0; S.music = 0; }
const save = () => { if (benchName) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { } };
const owned = (c, id) => S.own[c].includes(id);
const look = id => { const defaults={polizei:'weiss',rettung:'weiss',feuerwehr:'rot',traktor:'gruen',radlader:'gelb',bagger:'gelb',stadtbus:'blau',abschlepper:'gelb',muldenkipper:'orange',lastwagen:'blau'}; const L = Object.assign({}, DEF_LOOK, defaults[id] ? { paint: defaults[id] } : {}, S.looks[id] || {}); for (const k of LOOK_KEYS) if (!owned(k, L[k])) L[k] = DEF_LOOK[k]; if (id === 'polizei' && !S.looks[id]) L.paint = 'weiss'; return L; };
const plate = () => (S.name || 'Blitzi').toUpperCase().slice(0, 9);
audio.music = !!S.music; setVolume(S.sound ? S.vol : 0);

/* ---------- Grafik ---------- */
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const QS = { hoch: { pr: 1.5, sh: 2048, far: 900, cars: 60, peds: 340, cap: 220, prange: 170, parked: 170 }, mittel: { pr: 1, sh: 1024, far: 640, cars: 46, peds: 260, cap: 130, prange: 140, parked: 100 }, niedrig: { pr: .75, sh: 0, far: 460, cars: 30, peds: 170, cap: 80, prange: 105, parked: 60 } };
if(profile.mobile&&!benchName){Object.assign(QS.mittel,{pr:1,sh:0,far:470,cars:30,peds:120,cap:60,prange:85,parked:60});Object.assign(QS.niedrig,{pr:.85,far:370,cars:20,peds:70,cap:35,prange:65,parked:35});}
const automaticQuality=profile.mobile||(profile.disabled&&TOUCH)?'mittel':'hoch';
let qName = S.gfx === 'auto' ? automaticQuality : S.gfx, Q = QS[qName], prScale = 1;
const canvas = $('#c');
const R = new THREE.WebGLRenderer({ canvas, antialias: profile.mobile || S.gfx === 'hoch' || (S.gfx === 'auto' && !TOUCH), powerPreference: 'high-performance' });
R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
const HOR = new THREE.Color('#cde6f7');
scene.background = HOR.clone(); scene.fog = new THREE.Fog(HOR, 200, 600);
const cam = new THREE.PerspectiveCamera(62, 1, profile.mobile?.8:.4, 1000);
const SUN = new THREE.Vector3(.38, .78, -.5).normalize();
// Himmel
const skyMat = new THREE.ShaderMaterial({
  uniforms: { top: { value: new THREE.Color('#3f8fe0') }, hor: { value: HOR }, sun: { value: SUN }, sunCol: { value: new THREE.Color(1, .95, .8) }, night: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize((modelMatrix*vec4(position,1.0)).xyz - cameraPosition); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 sun; uniform vec3 sunCol; uniform float night; varying vec3 vD; float hash(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } void main(){ float h = vD.y; vec3 c = mix(hor, top, pow(clamp(h,0.0,1.0),0.55)); c = mix(c, hor*vec3(.92,.95,.9), clamp(-h*6.0,0.0,1.0)); float s = max(dot(vD,sun),0.0); c += sunCol*(pow(s,700.0)*1.8 + pow(s,12.0)*.18*(1.0-night) + pow(s,3.0)*.06*(1.0-night)); if (night > 0.01 && h > 0.02) { float st = hash(floor(vD*220.0)); c += vec3(step(0.9972, st)) * night * clamp(h*5.0,0.0,1.0) * (0.5+0.5*fract(st*97.0)); } gl_FragColor = vec4(c,1.0); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
});
enhanceSky(skyMat);
const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 12), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
let cloudMat = null; const clouds = new THREE.Group(); scene.add(clouds);
{
  const ct = canvasTex(256, 128, (x) => { const r = rng(4); for (let i = 0; i < 14; i++) { const cx = 50 + r() * 156, cy = 60 + r() * 30, rr = 22 + r() * 30, g = x.createRadialGradient(cx, cy, 2, cx, cy, rr); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.6, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 128); } });
  const cm = cloudMat = new THREE.SpriteMaterial({ map: ct, fog: false, depthWrite: false, transparent: true, opacity: .9 }), r = rng(11);
  for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(cm), a = r() * Math.PI * 2; s.userData = { a, d: .72 + r() * .2, y: .16 + r() * .14 }; s.scale.set(160 + r() * 120, 60 + r() * 40, 1); clouds.add(s); }
}
if(atmosphereFlags.clouds) clouds.visible=false;
const atmosphere=new Atmosphere(scene), post=profile.mobile?null:new AtmospherePost(R), mobileAA=new MobileAA(R,profile.aa);
const hemi = new THREE.HemisphereLight(0xe4f2ff, 0x6b8a45, 1.35); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4); scene.add(sun, sun.target);
sun.shadow.camera.left = sun.shadow.camera.bottom = -70; sun.shadow.camera.right = sun.shadow.camera.top = 70; sun.shadow.camera.near = 20; sun.shadow.camera.far = 420; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
let pmrem = null, envDay = null, envNight = null;
try { pmrem = new THREE.PMREMGenerator(R); const es = new THREE.Scene(); const sk = sky.clone(); es.add(sk); const gd = new THREE.Mesh(new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6f9a4a })); gd.position.y = -6; es.add(gd); scene.environment = envDay = pmrem.fromScene(es, 0, .1, 300).texture; const en = new THREE.Scene(); en.background = new THREE.Color(0x0d1426); envNight = pmrem.fromScene(en, 0, .1, 300).texture; } catch (e) { console.warn('Keine Umgebungsreflexion', e); }
if(atmosphereFlags.env&&pmrem){try{const newDay=makeSkyProbe(pmrem),newNight=makeSkyProbe(pmrem,true);envDay?.dispose();envNight?.dispose();envDay=newDay;envNight=newNight;scene.environment=envDay;}catch(e){console.warn('P7 HDR probe fallback',e);}}
function applyQuality() {
  Q = QS[qName];
  R.setPixelRatio(pixelRatio(innerWidth,innerHeight,window.devicePixelRatio,Q.pr,prScale,profile.mobile) * (benchName ? benchOptions.scale : 1));
  R.shadowMap.enabled = Q.sh > 0 && (!benchName || benchOptions.shadows); sun.castShadow = R.shadowMap.enabled;
  if (Q.sh && sun.shadow.mapSize.x !== Q.sh) { sun.shadow.mapSize.set(Q.sh, Q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  if(atmosphereFlags.sun){const radius=qName==='hoch'?64:48;Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.025;sun.shadow.radius=2;}
  scene.fog.near = Q.far * .3; scene.fog.far = Q.far * .97; cam.far = Q.far + 40; cam.updateProjectionMatrix();
  for (const c of clouds.children) { const u = c.userData; c.position.set(Math.cos(u.a) * Q.far * u.d, Q.far * u.y, Math.sin(u.a) * Q.far * u.d); }
  if (pcar) pcar.shadow.visible = !Q.sh || (!profile.mobile&&atmosphereFlags.ao);
  R.getContext() && resize();
}

/* ---------- Welt bauen ---------- */
let fx, water, worldReady = false, FAC = {}, natureLOD, groundLayer, urbanLayer, assetLayer, worldDetailLayer, livingWorld, terrainStream, staticCull;
const W = { surfaceAt, groundAt, collide, onPlatform, WATER };
const rampMats = {}, rampMat = c => rampMats[c] || (rampMats[c] = new THREE.MeshLambertMaterial({ color: c }));
async function buildWorld() {
  let stage = performance.now();
  const terrainTask=terrainMode==='photo'&&!profile.disabled?makeTerrainMaterial(R).catch(e=>{console.warn('Terrain:',e);return null;}):undefined;
  setLoad(.06, 'Stadtmaterialien werden geladen …'); await nextFrame(); await loadUrban(R); P1?.startup('urban_textures',stage);
  setLoad(.08, 'Die Stadt wird gebaut …'); await nextFrame();
  stage = performance.now(); water = buildWater(scene); P1?.startup('water', stage); stage = performance.now();
  const B = natureLOD = new NatureBuilder(200);
  GFX.hi = qName !== 'niedrig'; GFX.lvl = profile.mobile&&qName!=='hoch'?0:qName === 'hoch' ? 2 : qName === 'mittel' ? 1 : 0; B.mobile=profile.mobile&&qName!=='hoch'; if(B.mobile)B.detailEnabled=false;
  await buildPlaces(B, { scene, waterMat: water.mats[0], rampMat },!profile.disabled); P1?.startup('places', stage);
  setLoad(.35, 'Bäume werden gepflanzt …'); await nextFrame();
  stage = performance.now(); setLoad(.35,'Bodenmaterialien werden geladen …'); terrainStream=await buildTerrain(scene, R, terrainTask);terrainStream?.update(394,162,0,0,cam.far,true); P1?.startup('terrain', stage); if(water.sea){const m=enhanceWater(water.mats[0],terrainAt,WATER,water.sea,WORLD_HALF);if(m)water.mats.push(m);}
  setLoad(.55, 'Strassen werden geteert …'); await nextFrame();
  stage = performance.now(); buildRoads(scene, B); P1?.startup('roads', stage); stage = performance.now();
  buildLights(B); const signs = buildStops(B); buildFurniture(B); buildParked(B, Q.parked, PCOL);
  const tileTex = canvasTex(128, 128, (x, w, h) => { noise(x, w, h, '#ffffff', .14, 1600, 5); x.strokeStyle = 'rgba(60,60,60,.22)'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 32); x.lineTo(w, i * 32); x.stroke(); } for (let j = 0; j < 4; j++) for (let i = 0; i <= 2; i++) { const xx = i * 64 + (j % 2) * 32; x.beginPath(); x.moveTo(xx, j * 32); x.lineTo(xx, j * 32 + 32); x.stroke(); } }, { repeat: true });
  const groundTex = groundAtlas();
  const mats = {
    solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
    tiles: urbanSurface(new THREE.MeshLambertMaterial({ vertexColors: true, map: tileTex }),'paving'),
    urbanWall:urbanSurface(new THREE.MeshLambertMaterial({vertexColors:true}),'plaster'),
    urbanBrick:urbanSurface(new THREE.MeshLambertMaterial({vertexColors:true}),'brick'),
    urbanRoof:urbanSurface(new THREE.MeshLambertMaterial({vertexColors:true}),'roof'),
    urbanConcrete:urbanSurface(new THREE.MeshLambertMaterial({vertexColors:true}),'concrete'),
    grassfx: patchWind(new THREE.MeshLambertMaterial({ vertexColors: true, map: groundTex, transparent: true, alphaTest: .33, side: THREE.DoubleSide })),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .65, roughness: .1 }),
    emis: new THREE.MeshBasicMaterial({ vertexColors: true }),
    signs: new THREE.MeshLambertMaterial({ vertexColors: true, map: shopAtlas.tex, emissive: 0xffffff, emissiveMap: shopAtlas.tex, emissiveIntensity: .35 }),
    psigns: new THREE.MeshLambertMaterial({ vertexColors: true, map: placeAtlas.tex, emissive: 0xffffff, emissiveMap: placeAtlas.tex, emissiveIntensity: .35 }),
    paint: simpleMat(),
    ...(FAC = facadeMats()),
  };
  if(atmosphereFlags.wind)mats.natureWind=patchTreeWind(mats.solid.clone());
  P1?.startup('furniture_materials', stage);
  setLoad(.72, 'Alles wird zusammengeschraubt …'); await nextFrame();
  stage = performance.now(); const staticMeshes=B.build(scene, mats, ['solid', 'paint', 'fa', 'fs', 'fb','faBrick','fbBrick','urbanWall','urbanBrick','urbanRoof','urbanConcrete']); if(profile.mobile){B.visibleRange=cam.far+100;staticCull=new StaticCull(scene,staticMeshes);} B.update(cam.position.x,cam.position.z,true); P1?.startup('static_batch', stage); stage = performance.now();
  if(!profile.mobile)urbanLayer=new UrbanDetails(scene,FOOT);P1?.startup('urban_plan',stage);stage=performance.now();
  if(!profile.mobile)assetLayer=await AssetLayer.create(scene,FOOT);P1?.startup('asset_plan',stage);stage=performance.now();
  if(!profile.mobile)worldDetailLayer=new WorldDetailLayer(scene,PLACES);P1?.startup('world_detail_plan',stage);stage=performance.now();
  livingWorld=new LivingWorld(scene,LIVING_ANCHORS);P1?.startup('living_world',stage);stage=performance.now();
  groundLayer = new GroundDetailLayer(scene, mats); if(!profile.mobile)groundLayer.update(cam.position.x, cam.position.z, true); P1?.startup('ground_detail_build', stage); stage = performance.now();
  buildLightLamps(scene); buildSigns(scene, signs);
  fx = new FX(scene);
  buildStars(); buildMarkers(); P1?.startup('lights_fx_stars', stage); stage = performance.now(); buildTraffic(); buildGlows(); P1?.startup('traffic_build', stage); stage = performance.now(); buildPeople(scene, Q.peds, Q.sh > 0); P1?.startup('people_build', stage); stage = performance.now(); await buildMapBase(); P1?.startup('map_build', stage);
  setLoad(.9, 'Gleich geht es los …'); await nextFrame();
  worldReady = true;
}

/* ---------- Tag und Nacht ---------- */
const DAY = { top: new THREE.Color('#3f8fe0'), hor: new THREE.Color('#cde6f7'), hs: new THREE.Color(0xe4f2ff), hg: new THREE.Color(0x6b8a45), sun: new THREE.Color(0xfff1dc) };
const NIGHT = { top: new THREE.Color('#02040c'), hor: new THREE.Color('#0e1528'), hs: new THREE.Color(0x3d5090), hg: new THREE.Color(0x0d1018), sun: new THREE.Color(0x8fa8ff) };
const DUSK = new THREE.Color('#f29a5c'), _tc = new THREE.Color();
let todT = 0, nk = -1, nkShown = -2, nightLighting = null;
function buildGlows() { nightLighting = new NightLighting(scene, LAMPS, groundAt, TRAFFIC.length + 10); }
function setGlow(e) { nightLighting?.setNight(e); }
function todTarget() { if (S.tod === 'tag') return 0; if (S.tod === 'nacht') return 1; const c = (todT / 660) % 1; return c < .55 ? 0 : c < .62 ? (c - .55) / .07 : c < .92 ? 1 : 1 - (c - .92) / .08; }
function updTime(dt) {
  todT += dt; const t = todTarget(); nk = nk < 0 ? t : nk + clamp(t - nk, -dt * .3, dt * .3);
  if (Math.abs(nk - nkShown) < .004) return; nkShown = nk; applyNight(nk);
}
function applyNight(k) {
  const e = k * k * (3 - 2 * k), dusk = Math.max(0, 1 - Math.abs(k - .42) / .32);
  skyMat.uniforms.top.value.copy(DAY.top).lerp(NIGHT.top, e).lerp(_tc.set('#7a6aa8'), dusk * .25);
  HOR.copy(DAY.hor).lerp(NIGHT.hor, e).lerp(DUSK, dusk * .55); scene.fog.color.copy(HOR); scene.background.copy(HOR);
  skyMat.uniforms.night.value = e; skyMat.uniforms.sunCol.value.setRGB(1, .95, .8).lerp(_tc.setRGB(.8, .86, 1), e);
  hemi.color.copy(DAY.hs).lerp(NIGHT.hs, e); hemi.groundColor.copy(DAY.hg).lerp(NIGHT.hg, e); hemi.intensity = lerp(1.35, .42, e); R.toneMappingExposure = lerp(1.12, .95, e);
  sun.color.copy(DAY.sun).lerp(NIGHT.sun, e).lerp(DUSK, dusk * .45); sun.intensity = lerp(2.4, .36, e);
  for (const k2 in FAC) FAC[k2].emissiveIntensity = e * (k2 === 'fc' ? .8 : k2.startsWith('fb') ? .6 : 1);
  if (cloudMat) { cloudMat.color.setScalar(1 - .9 * e).lerp(DUSK, dusk * .35); cloudMat.opacity = .9 - .5 * e; }
  if (envDay && envNight) scene.environment = e > .5 ? envNight : envDay;
  setGlow(e); timeLabel();
}
const TOD_TXT = { auto: ['<svg viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="9" fill="#3b4a8c"/><path d="M12 3a9 9 0 0 1 0 18z" fill="#ffc928"/><circle cx="12" cy="12" r="9" fill="none" stroke="#1d2340" stroke-width="1.5"/></svg>', 'Tag und Nacht wechseln sich ab'], nacht: ['<svg viewBox="0 0 24 24" width="24" height="24"><path d="M15.5 2.5a9.5 9.5 0 1 0 6 16.8A8 8 0 0 1 15.5 2.5z" fill="#3b4a8c"/><circle cx="19" cy="5" r="1.1" fill="#f2a900"/><circle cx="21.5" cy="10" r=".8" fill="#f2a900"/></svg>', 'Jetzt ist Nacht'], tag: ['<svg viewBox="0 0 24 24" width="24" height="24"><g stroke="#f2a900" stroke-width="2.2" stroke-linecap="round"><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/></g><circle cx="12" cy="12" r="5" fill="#ffc928"/></svg>', 'Jetzt ist Tag'] };
function updateAtmosphere(dt){const e=Math.max(0,nkShown),n=e*e*(3-2*e);atmosphere.update(dt,cam,qName,n);const w=atmosphere.state;
 if(atmosphereFlags.weather){scene.fog.near=Q.far*.3*(1-w.fog*.88);scene.fog.far=Q.far*.97*(1-w.fog*.76);scene.fog.color.copy(HOR).lerp(_tc.set(n>.5?0x182339:0xb6c2c9),w.cloud*.32+w.fog*.35);sun.intensity=lerp(2.4,.36,n)*(1-w.cloud*.55);hemi.intensity=lerp(1.35,.42,n)*(1-w.cloud*.13);}
 if(atmosphereFlags.sun){const dusk=Math.max(0,1-Math.abs(e-.42)/.32);SUN.set(.38,.78-dusk*.55,-.5).normalize();}
}
const weatherButton=$('#bWeather');weatherButton.hidden=!atmosphereFlags.weather;weatherButton.addEventListener('click',()=>{SFX.click();toast('Wetter: '+atmosphere.cycle());});
function timeLabel() { const b = $('#bTime'); if (b && b.dataset.m !== S.tod) { b.dataset.m = S.tod; b.innerHTML = TOD_TXT[S.tod][0]; } }
$('#bTime').addEventListener('click', () => { SFX.click(); S.tod = { auto: 'nacht', nacht: 'tag', tag: 'auto' }[S.tod] || 'auto'; save(); timeLabel(); toast(TOD_TXT[S.tod][1]); });
timeLabel();
function updCarGlow(dt) {
  if (!nightLighting || nightLighting.e <= .03) return;
  const vehicles = [...TRAFFIC];
  if (thief) vehicles.push(thief);
  if (race) vehicles.push(...race.ais);
  nightLighting.update(drv, pcar, vehicles, qName, dt);
}

/* ---------- Spieler ---------- */
const drv = new Driver();
const trailerEuler=new THREE.Euler(0,0,0,'YXZ'),trailerQuat=new THREE.Quaternion();
let pcar = null, st = null, cargoObj = null, sirenOn = false, bonkT = 0, smokeT = 0, safeT = 0, respawnT = 0, jumpStarT = 0;
const lastSafe = { x: 394, z: 162, h: Math.PI };
const engKind = id => id === 'elektro' ? 'elektro' : id === 'muscle' ? 'muscle' : p14Enabled&&utilityOf(id)?'diesel':'benzin';
function rebuildPlayer() {
  if (pcar) { scene.remove(pcar.root, pcar.shadow); disposeCar(pcar); }
  const L = look(S.car); pcar = makeCar(S.car, L, { lod: 'full', plate: plate() });
  scene.add(pcar.root, pcar.shadow); pcar.shadow.visible = !Q.sh || (!profile.mobile&&atmosphereFlags.ao); applyDirt(pcar, S.dirt || 0);
  updateEquipmentButton();
  st = statsOf({ car: S.car, engine: S.engine, tire: S.tire, spoiler: L.spoiler, nitro: find(NITROS, S.nitro).id, wheelsize: L.wheelsize, suspension: L.suspension });
  if (pcar.extras.flames) pcar.extras.flames.m.color.set(st.blue ? 0x58a6ff : 0xffa31a);
  cargoObj = null; if (MS && MS.step === 1 && MS.d.type === 'deliver') setCargo(true);
  if (sirenOn && !pcar.S.police&&!pcar.S.emergency) { sirenOn = false; siren(false); }
}
function setCargo(on) {
  if (cargoObj) { cargoObj.removeFromParent(); cargoObj = null; }
  if (!on) return;
  const g = new THREE.Group(), y = pcar.S.formula ? .95 : pcar.S.open ? 1.05 : (pcar.S.H || 1.3) + .02;
  const b = new THREE.Mesh(new THREE.BoxGeometry(.95, .55, .95), new THREE.MeshLambertMaterial({ color: 0xc8955b })); b.position.y = y + .28; g.add(b);
  const t = new THREE.Mesh(new THREE.BoxGeometry(.97, .57, .16), new THREE.MeshLambertMaterial({ color: 0xe03131 })); t.position.y = y + .28; g.add(t);
  g.position.z = pcar.S.formula ? -.6 : -.2; (p14Enabled?pcar.body:pcar.root).add(g); cargoObj = g;
}
function placePlayer(x, z, h) { if(MS?.d.type==='job'){MS=null;clearMission();updGoal();toast('Berufsauftrag beendet. Du kannst ihn erneut starten.');} if(pcar?.extras.equipment){const e=pcar.extras.equipment;e.open=false;e.amount=0;e.angle=0;updateEquipment(pcar,0);updateEquipmentButton();} drv.reset(x, z, h); drv.y = groundAt(x, z); drv.nitroFuel = 1; lastSafe.x = x; lastSafe.z = z; lastSafe.h = h; poseCar(pcar, drv, 0, 0); snapCam(); }

/* ---------- Eingabe ---------- */
const K = {}, T = { l: 0, r: 0, g: 0, b: 0, n: 0 };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return; K[e.code] = 1; ensureAudio();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat || mode === 'garage' || jobBoardOpen) return;
  if (e.code === 'Space' || e.code === 'KeyH') honk();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyE') operateEquipment();
  if (e.code === 'KeyF') requestWork();
  if (e.code === 'KeyR' && mode === 'free') rescue();
});
addEventListener('keyup', e => { K[e.code] = 0; });
addEventListener('blur', () => { for (const k in K) K[k] = 0; for (const k in T) T[k] = 0; });
for (const [id, k] of [['tL', 'l'], ['tR', 'r'], ['tGas', 'g'], ['tBrake', 'b'], ['tNitro', 'n']]) {
  const el = $('#' + id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); T[k] = 1; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) { } ensureAudio(); });
  const up = () => { T[k] = 0; el.classList.remove('on'); };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, up);
}
$('#tHorn').addEventListener('pointerdown', e => { e.preventDefault(); honk(); });
if (TOUCH) document.body.classList.add('touch');
addEventListener('touchstart', () => document.body.classList.add('touch'), { passive: true, once: true });
const inp = () => ({ thr: (K.ArrowUp || K.KeyW || T.g ? 1 : 0) - (K.ArrowDown || K.KeyS || T.b ? 1 : 0), steer: (K.ArrowLeft || K.KeyA || T.l ? 1 : 0) - (K.ArrowRight || K.KeyD || T.r ? 1 : 0), nitro: K.ShiftLeft || K.ShiftRight || K.KeyN || T.n ? 1 : 0 });
function updateEquipmentButton(){const b=$('#bEquipment'),e=pcar?.extras.equipment;b.hidden=!e;if(e)b.textContent=equipmentLabel[e.tool][Number(e.open)]+' (E)';}
function operateEquipment(){const e=pcar?.extras.equipment;if(!e||mode!=='free'||paused)return;if(e.tool==='trailer'&&e.open&&MS?.d.type==='job'&&MS.cargo){toast('Liefere die Ladung zuerst ab!');return;}if(drv.air||Math.abs(drv.speed)>1.0){toast('Zuerst anhalten!');return;}if(e.tool==='trailer'&&!e.open){const fx=Math.sin(drv.h),fz=Math.cos(drv.h);for(const p of trailerProbes(e.trailer,0)){const x=drv.x+fz*p.x+fx*p.z,z=drv.z-fx*p.x+fz*p.z;if(blocked(x,z,p.r)||groundAt(x,z)<WATER-.2||Math.abs(x)>BOUND-p.r||Math.abs(z)>BOUND-p.r||TRAFFIC.some(v=>Math.hypot(v.x-x,v.z-z)<p.r+1.5)){toast('Hinter dir ist zu wenig Platz.');return;}}}toggleEquipment(pcar);updateEquipmentButton();SFX.click();}
$('#bEquipment').addEventListener('click',operateEquipment);
function honk() { ensureAudio(); if (pcar?.S.police||pcar?.S.emergency) { sirenOn = !sirenOn; siren(sirenOn); toast(sirenOn ? 'Blaulicht an!' : 'Blaulicht aus'); } else playHorn(S.horn); }

/* ---------- Kamera ---------- */
let camH = 0, camDist = 8;
function snapCam() { camH = drv.h; camDist = 8; const fx = Math.sin(camH), fz = Math.cos(camH); cam.position.set(drv.x - fx * 8, drv.y + 3.2, drv.z - fz * 8); cam.lookAt(drv.x + fx * 3, drv.y + (pcar?.S.utility?pcar.S.H*.64:1.1), drv.z + fz * 3); }
function updCam(dt) {
  const k = 1 - Math.exp(-dt * 5), sp = Math.abs(drv.speed);
  camH += wrapA((drv.speed < -2 ? drv.h : drv.h) - camH) * Math.min(1, dt * (drv.air ? 1.5 : 4.5));
  const fx = Math.sin(camH), fz = Math.cos(camH);
  const extra=pcar?.S.utility?Math.max(0,pcar.S.L-4)*.7+(pcar.extras.equipment?.tool==='trailer'&&pcar.extras.equipment.open?pcar.extras.equipment.trailer.length*.85:0):0;
  let back = 7.4 + extra + sp * .05 + (drv.nitroOn ? 1.2 : 0);
  const tx = drv.x - fx * back, tz = drv.z - fz * back, t = rayBlock(drv.x, drv.z, tx, tz, drv.y + 2.2);
  if (t < 1) back = Math.max(2.6, back * t - .6);
  camDist += (back - camDist) * (back < camDist ? Math.min(1, dt * 12) : k);
  const cx = drv.x - fx * camDist, cz = drv.z - fz * camDist;
  let cy = drv.y + 2.6 + camDist * .1 + (pcar?.S.utility?pcar.S.H*.45:0); cy = Math.max(cy, H(cx, cz) + 1.2);
  cam.position.x += (cx - cam.position.x) * Math.min(1, k * 2.2); cam.position.z += (cz - cam.position.z) * Math.min(1, k * 2.2); cam.position.y += (cy - cam.position.y) * Math.min(1, k * 1.6);
  cam.lookAt(drv.x + fx * 3, drv.y + (pcar?.S.utility?pcar.S.H*.64:1.1), drv.z + fz * 3);
  const f = 60 + Math.min(14, sp * .3) + (drv.nitroOn ? 6 : 0);
  if (Math.abs(cam.fov - f) > .1) { cam.fov += (f - cam.fov) * k; cam.updateProjectionMatrix(); }
}
const p7ShadowRight=new THREE.Vector3(),p7ShadowUp=new THREE.Vector3(),p7ShadowCenter=new THREE.Vector3(),p7WorldUp=new THREE.Vector3(0,1,0);
function updSun() {
  const x = drv.x, y = drv.y, z = drv.z; p7ShadowCenter.set(x,y,z);
  if(atmosphereFlags.sun&&Q.sh){p7ShadowRight.crossVectors(p7WorldUp,SUN).normalize();p7ShadowUp.crossVectors(SUN,p7ShadowRight).normalize();const step=2*sun.shadow.camera.right/Q.sh;for(const axis of [p7ShadowRight,p7ShadowUp]){const d=p7ShadowCenter.dot(axis);p7ShadowCenter.addScaledVector(axis,Math.round(d/step)*step-d);}}
  sun.target.position.copy(p7ShadowCenter); sun.position.copy(p7ShadowCenter).addScaledVector(SUN,200);
  sky.position.copy(cam.position); clouds.position.set(cam.position.x, 0, cam.position.z);
}

/* ---------- UI-Helfer ---------- */
let toastT = 0, paused = false;
function toast(t, kind) { const e = $('#toast'); e.textContent = t; e.classList.toggle('bad', kind === 'bad'); e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1700); }
function dlg(o) {
  paused = true; $('#dlg').hidden = false; const c = CH[o.who] || CH.otto;
  $('#dFace').innerHTML = face(c); $('#dWho').textContent = c.name; $('#dTxt').textContent = o.text;
  const B = $('#dBtns'); B.innerHTML = '';
  o.btns.forEach(([l, cl, fn], i) => { const b = document.createElement('button'); b.className = 'btn ' + cl; b.textContent = l; b.onclick = () => { ensureAudio(); SFX.click(); $('#dlg').hidden = true; paused = false; fn && fn(); }; B.appendChild(b); if (i === 0) setTimeout(() => b.focus({ preventScroll: true }), 60); });
}
function fade(fn) { const f = $('#fade'); f.classList.add('on'); setTimeout(() => { fn(); setTimeout(() => f.classList.remove('on'), 120); }, 380); }

/* ---------- Figuren ---------- */
const SHIRT = { otto: '#e03131', mia: '#1f6feb', bruno: '#f8f9fa', ilse: '#cc5de8', ronja: '#f08c00', kalle: '#1d2340', kim: '#1c3faa', fred: '#e03131', berta: '#2f9e44', hein: '#1d2340', paula: '#8d5a3b', mona: '#c92a2a', lars: '#2b8a3e', luna: '#cc5de8' };
function personMesh(who, shirt) {
  const c = CH[who] || { hair: '#5c3b1e', skin: '#f2c29b' }, g = new THREE.Group(), M = col => new THREE.MeshLambertMaterial({ color: col });
  const add = (geo, col, x, y, z) => { const m = new THREE.Mesh(geo, M(col)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(.22, .85, .26), '#2b3a67', -.14, .43, 0); add(new THREE.BoxGeometry(.22, .85, .26), '#2b3a67', .14, .43, 0);
  add(new THREE.BoxGeometry(.62, .78, .34), shirt || SHIRT[who] || '#1f6feb', 0, 1.24, 0);
  add(new THREE.SphereGeometry(.27, 12, 10), c.skin, 0, 1.92, 0);
  const hair = add(new THREE.SphereGeometry(.29, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), c.hair, 0, 1.96, -.02); hair.scale.y = .9;
  if (c.hat) add(new THREE.CylinderGeometry(.3, .3, .14, 12), c.hat, 0, 2.17, 0);
  add(new THREE.BoxGeometry(.15, .66, .15), shirt || SHIRT[who] || '#1f6feb', -.4, 1.25, 0);
  const arm = new THREE.Group(); arm.position.set(.36, 1.55, 0); const a = new THREE.Mesh(new THREE.BoxGeometry(.15, .66, .15), M(shirt || SHIRT[who] || '#1f6feb')); a.position.y = .3; arm.add(a); g.add(arm); g.userData.arm = arm;
  g.scale.setScalar(1.25); return g;
}

/* ---------- Markierungen ---------- */
let marker, beam, arrow, npc = null, npcWho = '';
function gradTex(stops) { return canvasTex(4, 64, (x) => { const g = x.createLinearGradient(0, 0, 0, 64); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, 4, 64); }); }
function buildMarkers() {
  const t = gradTex([[0, 'rgba(255,212,59,0)'], [1, 'rgba(255,212,59,.85)']]);
  marker = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 6, 40, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  marker.geometry.translate(0, 3, 0); scene.add(marker);
  beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 120, 12, 1, true), new THREE.MeshBasicMaterial({ map: gradTex([[0, 'rgba(255,220,80,0)'], [.7, 'rgba(255,220,80,.35)'], [1, 'rgba(255,220,80,.7)']]), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  beam.geometry.translate(0, 60, 0); scene.add(beam);
  const amat = new THREE.MeshLambertMaterial({ color: 0xffd43b, emissive: 0x8a6d00, transparent: true, opacity: NIGHT_CONFIG.arrowOpacity, depthWrite: false });
  const shaft = new THREE.CylinderGeometry(.32, .32, 1.6, 14); shaft.rotateX(Math.PI / 2); shaft.translate(0, 0, -.5);
  const head = new THREE.ConeGeometry(.85, 1.3, 18); head.rotateX(Math.PI / 2); head.translate(0, 0, .95);
  arrow = new THREE.Group(); const am = new THREE.Group(); am.add(new THREE.Mesh(shaft, amat), new THREE.Mesh(head, amat)); am.rotation.x = .35; arrow.add(am); arrow.scale.setScalar(.8); scene.add(arrow);
  marker.visible = beam.visible = arrow.visible = false;
}
function showNpc(who, x, z, shirt) {
  if (npc && npcWho === who + x + z) return;
  if (npc) scene.remove(npc); npc = null; npcWho = '';
  if (!who) return;
  npc = personMesh(who, shirt); npcWho = who + x + z;
  let ox = x + 4, oz = z + 3; for (let a = 0; a < 6.3; a += .5) { const tx = x + Math.cos(a) * 5, tz = z + Math.sin(a) * 5; if (!blocked(tx, tz, 1) && !(roadNear(tx, tz)?.e < 0)) { ox = tx; oz = tz; break; } }
  npc.position.set(ox, groundAt(ox, oz) + .1, oz); npc.rotation.y = Math.atan2(x - ox, z - oz); scene.add(npc);
}

/* ---------- Sterne ---------- */
let starMesh, STARS = [];
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
function buildStars() {
  const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .45 : 1, a = i / 10 * Math.PI * 2 + Math.PI / 2; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: .25, bevelEnabled: true, bevelThickness: .12, bevelSize: .1, bevelSegments: 2 }); g.translate(0, 0, -.12);
  const r = rng(321), pts = [], tooClose = (x, z) => pts.some(p => Math.hypot(p.x - x, p.z - z) < 30) || Object.values(PLACES).some(p => Math.hypot(p.x - x, p.z - z) < 12);
  const roads = ROADS.filter(q => q.kind !== 'rail'), total = roads.reduce((a, q) => a + q.len, 0);
  for (let k = 0; k < 2400 && pts.length < 150; k++) {
    let u = r() * total, q = roads[0]; for (const rr of roads) { if (u < rr.len) { q = rr; break; } u -= rr.len; }
    const i = Math.floor(r() * q.n), off = (r() - .5) * q.w * .5, x = q.X[i] - q.TZ[i] * off, z = q.Z[i] + q.TX[i] * off;
    if (tooClose(x, z) || blocked(x, z, 2)) continue; pts.push({ x, z, y: groundAt(x, z) + 1.3 });
  }
  for (const rp of RAMPS) if (rp.H >= 3) { const d = rp.L * 1.6, x = rp.x + rp.s * d, z = rp.z + rp.c * d; pts.push({ x, z, y: rp.y + rp.H * 1.35, air: 1 }); }
  STARS = pts.map(p => ({ ...p, t: 0 }));
  starMesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffc400, emissive: 0x8a5a00, metalness: .6, roughness: .25 }), STARS.length);
  starMesh.frustumCulled = false; starMesh.castShadow = true; scene.add(starMesh);
}
function updStars(dt, now) {
  for (let i = 0; i < STARS.length; i++) {
    const s = STARS[i]; let sc = 1;
    if (s.t > 0) { s.t -= dt; sc = 0; }
    else if (mode !== 'garage' && !paused) {
      const dx = drv.x - s.x, dz = drv.z - s.z, dy = drv.y + .7 - s.y;
      if (dx * dx + dz * dz < 9 && Math.abs(dy) < 3) { s.t = 90; sc = 0; S.stars++; save(); SFX.coin(); toast('+1 ★'); fx.emit('confetti', s.x, s.y, s.z, 0, 3, 0, 14, 2); }
    }
    _e.set(0, now * .002 + i, 0); _q.setFromEuler(_e); _v.set(s.x, s.y + Math.sin(now * .003 + i) * .25, s.z); _s.setScalar(sc * .9);
    _m4.compose(_v, _q, _s); starMesh.setMatrixAt(i, _m4);
  }
  starMesh.instanceMatrix.needsUpdate = true;
}

/* ---------- Verkehr: Autos biegen an Kreuzungen ab, Trams, Zug, Fussgänger ---------- */
const TCOL = ['blau', 'weiss', 'silber', 'schwarz', 'rot', 'gruenmet', 'gelb', 'mint', 'blaumet', 'orange', 'tuerkis', 'rotmet'];
const PCOL = [0x1f5fe0, 0xf2f2f2, 0xb8c0c8, 0x1c1c22, 0xe0262b, 0x0e6b3a, 0x2251a8, 0xa3121c, 0x70757e, 0xf5c400, 0x8ce99a, 0x6b4f3a];
const TMOD = ['flitzer', 'flitzer', 'gt', 'rallye', 'elektro', 'retro', 'muscle', 'roadster', 'polizei'];
const pathPos = posAt;
class RoadCar {
  constructor(car, r, s, dir, v, o = {}) { Object.assign(this, { car, r, s, dir, vmax: v, v: 0, blend: 0, bx: 0, bz: 0, x: 0, z: 0, y: 0, h: 0, speed: 0, half: 2.2, wait: 0 }, o); this.place(true); }
  lane() { return this.r.w / 4 + .35; }
  place(snap, dt = 0) {
    const r = this.r, p = posAt(r, this.s), tx = p.tx * this.dir, tz = p.tz * this.dir, l = this.lane();
    let x = p.x - tz * l, z = p.z + tx * l;
    if (this.blend > 0) { const k = this.blend * this.blend; x = lerp(x, this.bx, k); z = lerp(z, this.bz, k); }
    const th = Math.atan2(tx, tz); this.h = snap ? th : this.h + wrapA(th - this.h) * Math.min(1, dt * 7);
    this.x = x; this.z = z; this.y = p.y;
  }
  update(dt, others, chooser) {
    const fx = Math.sin(this.h), fz = Math.cos(this.h), rx = -fz, rz = fx;
    let target = this.vmax * (this.r.city ? .8 : 1);
    for (const o of others) { if (o === this) continue; const dx = o.x - this.x, dz = o.z - this.z, need = (o.half || 2.2) + this.half + 2.1; if (Math.abs(dx) > need + 9 || Math.abs(dz) > need + 9) continue; const al = dx * fx + dz * fz, lat = Math.abs(dx * rx + dz * rz); if (al > 0 && al < need + 7.5 && lat < 2.8 && (o.isPlayer || o.block || Math.sin(o.h) * fx + Math.cos(o.h) * fz > .3)) target = Math.min(target, Math.max(0, (al - need) * 1.5)); }
    // Ampeln: bei Rot (und bei Gelb, wenn noch genug Platz ist) vor der Haltelinie anhalten
    if (!this.rebel && this.r.lights) for (const q of this.r.lights) { const d = ((q.s - this.dir * q.sd) - this.s) * this.dir - this.half; if (d < -1.5 || d > 55) continue; const ls = lightState(q.L, this.r); if (ls === 'r' || (ls === 'y' && d > 8)) target = Math.min(target, Math.max(0, (d - .8) * 1.1)); }
    // Bus: an Haltestellen kurz warten
    if (this.bus) {
      if (this.wait > 0) { this.wait -= dt; target = 0; }
      else for (const t of STOPS) { if (t.r !== this.r || t.dir !== this.dir) continue; const d = (t.s - this.s) * this.dir; if (d > 0 && d < 35) target = Math.min(target, Math.max(0, d * .8)); if (Math.abs(d) < 1.5 && this.v < .8 && this.lastStop !== t) { this.wait = 6; this.lastStop = t; } }
    }
    this.v += clamp(target - this.v, -16 * dt, 5 * dt);
    const s0 = this.s, r = this.r; this.s += this.v * dt * this.dir;
    for (const j of r.junc) {
      if ((j.s - s0) * this.dir <= 0 || (j.s - this.s) * this.dir > 0) continue;
      if (j.r.kind !== 'road') continue;
      const opts = [null]; for (const d of [-1, 1]) if (j.r.closed || (d > 0 ? j.r.len - j.s2 > 40 : j.s2 > 40)) opts.push(d);
      const pickd = chooser ? chooser(this, j, opts) : (Math.random() < .45 ? opts[1 + Math.floor(Math.random() * (opts.length - 1))] : null);
      if (pickd) { this.bx = this.x; this.bz = this.z; this.blend = 1; this.r = j.r; this.s = j.s2; this.dir = pickd; this.v *= .7; }
      break;
    }
    if (!this.r.closed) { if (this.s > this.r.len - 4) { this.s = this.r.len - 4; this.dir = -1; this.bx = this.x; this.bz = this.z; this.blend = 1; } else if (this.s < 4) { this.s = 4; this.dir = 1; this.bx = this.x; this.bz = this.z; this.blend = 1; } }
    this.blend = Math.max(0, this.blend - dt * 1.6);
    this.place(false, dt); this.speed = this.v;
  }
}
// Fahrzeuge, die auf einer Strasse hin und her pendeln (Tram, Zug)
const RM = {}, rmat = (c, basic) => RM[c + (basic ? 'b' : '')] || (RM[c + (basic ? 'b' : '')] = basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c }));
function rmesh(w, h, d, rad, c, x, y, z, basic) { const m = new THREE.Mesh(rboxGeo(w, h, d, rad, 3, true).translate(0, -h / 2, 0), rmat(c, basic)); m.position.set(x, y, z); m.castShadow = !basic; return m; }
function railMesh(kind) { // Tram und Zug mit gerundeten Kanten und Stirnseiten
  const g = new THREE.Group(), L = kind === 'loco' ? 15 : 16, col = kind === 'tram' ? 0x1f5fb5 : 0xd52b1e, band = kind === 'tram' ? 0xffffff : 0x1d2340;
  g.add(rmesh(2.66, 2.9, L - .5, .38, col, 0, 2.05, 0));
  g.add(rmesh(2.72, .5, L - .9, .14, band, 0, 1.55, 0));
  g.add(rmesh(2.74, .95, L - 1.3, .18, 0x26323f, 0, 2.62, 0));
  for (const e of [-1, 1]) { g.add(rmesh(2.2, 1.05, .2, .12, 0x26323f, 0, 2.68, e * (L / 2 - .3))); for (const x of [-.75, .75]) { const h = new THREE.Mesh(new THREE.CircleGeometry(.14, 12), rmat(e > 0 ? 0xfff3bf : 0xff4d3a, true)); h.position.set(x, 1.15, e * (L / 2 - .23) + e * .02); if (e < 0) h.rotation.y = Math.PI; g.add(h); } }
  g.add(rmesh(2.36, .28, L - 1.6, .12, 0xa5adb5, 0, 3.6, 0));
  if (kind !== 'coach') { // Stromabnehmer
    const pm = rmat(0x343a40); for (const r of [.55, -.55]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.1, 5), pm); a.position.set(0, 4.05, r * .45); a.rotation.x = r; g.add(a); }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.6, 5).rotateZ(Math.PI / 2), pm); top.position.set(0, 4.5, 0); g.add(top);
  }
  for (const e of [-1, 1]) g.add(rmesh(2.2, .75, 2.6, .2, 0x2b2d33, 0, .55, e * (L / 2 - 2.4)));
  g.add(rmesh(2.2, .4, L - 2, .1, 0x3a3d44, 0, .7, 0));
  g.traverse(o => { if (o.isMesh && o.material.isMeshLambertMaterial) o.castShadow = true; }); g.userData.L = L; return g;
}
class Shuttle {
  constructor(r, parts, o) { Object.assign(this, { r, parts, s: o.s ?? 30, dir: 1, v: 0, vmax: o.v, wait: 0, gap: o.gap, lane: o.lane || 0, end0: o.end0 ?? 20, end1: o.end1 ?? r.len - 20, stopW: o.stopW ?? 10 }); this.pts = parts.map(() => ({ x: 0, z: 0, y: 0, h: 0, v: 0, block: 1 })); parts.forEach(p => scene.add(p)); }
  update(dt) {
    if (this.wait > 0) { this.wait -= dt; this.v = 0; }
    else {
      const left = this.dir > 0 ? this.end1 - this.s : this.s - this.end0; let t = Math.min(this.vmax, Math.sqrt(Math.max(0, left) * 2 * 1.2) + .5);
      const fx = Math.sin(this.pts[0].h), fz = Math.cos(this.pts[0].h), head = this.pts[0], dx = drv.x - head.x, dz = drv.z - head.z, al = dx * fx + dz * fz, lat = Math.abs(-dx * fz + dz * fx);
      if (this.lane === 0 && al > 0 && al < 18 && lat < 2.6) t = Math.min(t, Math.max(0, (al - 8) * 1.2));
      if (this.r.lights) for (const q of this.r.lights) { const d = ((q.s - this.dir * q.sd) - this.s) * this.dir; if (d < -1 || d > 60) continue; const ls = lightState(q.L, this.r); if (ls !== 'g') t = Math.min(t, Math.max(0, Math.sqrt(Math.max(0, d - 1) * 2 * 2.6))); }
      this.v += clamp(t - this.v, -3 * dt, 1.4 * dt); this.s += this.v * dt * this.dir;
      if (left < .6) { this.dir *= -1; this.wait = this.stopW; }
    }
    let s = this.s;
    for (let k = 0; k < this.parts.length; k++) {
      const idx = this.dir > 0 ? k : this.parts.length - 1 - k, part = this.parts[idx], L = part.userData.L, c = s - this.dir * L / 2;
      const a = posAt(this.r, c + L * .4), b = posAt(this.r, c - L * .4), p = posAt(this.r, c);
      part.position.set((a.x + b.x) / 2 - p.tz * this.lane, (a.y + b.y) / 2 + .1, (a.z + b.z) / 2 + p.tx * this.lane);
      const hh = Math.atan2(a.x - b.x, a.z - b.z); part.rotation.set(0, hh, 0);
      const P = this.pts[idx]; P.x = part.position.x; P.z = part.position.z; P.y = part.position.y; P.h = this.dir > 0 ? hh : hh + Math.PI; P.v = this.v;
      s -= this.dir * (L + this.gap);
    }
  }
  bumpAll() { for (const p of this.parts) { const L = p.userData.L, fx = Math.sin(p.rotation.y), fz = Math.cos(p.rotation.y); for (const k of [-.33, 0, .33]) { const o = { x: p.position.x + fx * L * k, z: p.position.z + fz * L * k, y: p.position.y, v: 0 }; if (bump(o, 'tram')) return; } } }
}
let TRAFFIC = [], SHUTTLES = [], CROSS = [], thief = null, DRIVE = null;
function busCar(col) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const box = (w, h, d, c, x, y, z, basic, rad = .06) => { const m = rmesh(w, h, d, Math.min(rad, w / 2.2, h / 2.2, d / 2.2), c, x, y, z, basic); body.add(m); return m; };
  box(2.5, 2.5, 11, col, 0, 1.8, 0, false, .34); box(2.56, .95, 10.1, 0x23303d, 0, 2.2, .15, false, .16); box(2.52, .3, 11.02, 0xf8f9fa, 0, 1.4, 0); box(2.3, .2, 10.4, 0xced4da, 0, 3.12, -.2);
  box(2.32, 1.1, .06, 0x23303d, 0, 2.25, 5.51); box(1.5, .28, .07, 0xffa94d, 0, 2.95, 5.54, 1); box(2.2, .3, .06, 0x343a40, 0, .9, 5.53);
  for (const x of [-.85, .85]) box(.38, .2, .07, 0xfff3bf, x, .95, 5.55, 1);
  const wheels = [], wg = new THREE.CylinderGeometry(.5, .5, .36, 16).rotateZ(Math.PI / 2), wm = new THREE.MeshLambertMaterial({ color: 0x1b1b1f });
  for (const x of [-1.12, 1.12]) for (const z of [-3.4, 3.6]) { const w = new THREE.Mesh(wg, wm); w.position.set(x, .5, z); w.userData.side = 1; root.add(w); wheels.push(w); }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: .85 }));
  return { root, body, shadow, wheels, fronts: [], S: { rw: .5 } };
}
const busChooser = (me, j, opts) => (j.r.city && j.r.kind === 'road' && Math.random() < .45) ? opts[1 + Math.floor(Math.random() * (opts.length - 1))] || null : null;
function buildTraffic() {
  const r = rng(77), drive = DRIVE = ROADS.filter(q => q.kind === 'road'), city = drive.filter(q => q.city), pick = list => { const total = list.reduce((a, q) => a + q.len, 0); let u = r() * total; for (const rr of list) { if (u < rr.len) return [rr, u]; u -= rr.len; } return [list[0], 10]; };
  for (let i = 0; i < Q.cars; i++) {
    const [q, u] = pick(r() < .65 ? city : drive);
    const id = TMOD[Math.floor(r() * TMOD.length)], car = makeCar(id, { paint: id === 'polizei' ? 'weiss' : TCOL[Math.floor(r() * TCOL.length)], rimstyle: 'sport', rimcolor: 'silber' }, { lod: 'simple' });
    scene.add(car.root, car.shadow); TRAFFIC.push(new RoadCar(car, q, clamp(u, 10, q.len - 10), r() < .5 ? 1 : -1, 12 + r() * 5));
  }
  // Stadtbusse
  for (let i = 0; i < 4; i++) {
    const withStops = city.filter(q => STOPS.some(t => t.r === q)), [q, u] = pick(withStops.length ? withStops : city), car = busCar([0x1f5fb5, 0x1f5fb5, 0x2b8a3e, 0x1f5fb5][i]);
    scene.add(car.root, car.shadow); TRAFFIC.push(new RoadCar(car, q, clamp(u, 15, q.len - 15), r() < .5 ? 1 : -1, 10.5, { bus: 1, half: 5.6 }));
  }
  // Trams (blau-weiss) und eine S-Bahn
  SHUTTLES.push(new Shuttle(road('quai_o'), [railMesh('tram'), railMesh('tram')], { v: 9, gap: .6, s: 120, stopW: 8 }));
  SHUTTLES.push(new Shuttle(road('bahnhofstr'), [railMesh('tram'), railMesh('tram')], { v: 8, gap: .6, s: 200, stopW: 8 }));
  SHUTTLES.push(new Shuttle(road('bhbr'), [railMesh('tram'), railMesh('tram')], { v: 9, gap: .6, s: 60, stopW: 8 }));
  const bahn = road('bahn'); SHUTTLES.push(new Shuttle(bahn, [railMesh('loco'), railMesh('coach'), railMesh('coach'), railMesh('coach')], { v: 20, gap: .8, s: 75, end0: 72, end1: bahn.len - 30, stopW: 14 }));
  // Bahnschranken
  for (const j of JUNC) {
    if (!((j.a.id === 'bahn') ^ (j.b.id === 'bahn'))) continue;
    const R2 = j.a.id === 'bahn' ? j.b : j.a, s2 = j.a.id === 'bahn' ? j.sb : j.sa, sB = j.a.id === 'bahn' ? j.sa : j.sb;
    if (R2.kind === 'rail') continue;
    const arms = [];
    for (const d of [-1, 1]) {
      const p = posAt(R2, s2 + d * 7), ox = -p.tz * (R2.w / 2 + 1.2) * d, oz = p.tx * (R2.w / 2 + 1.2) * d, x = p.x + ox, z = p.z + oz, y = H(x, z);
      const post = new THREE.Mesh(new THREE.BoxGeometry(.4, 1.6, .4), new THREE.MeshLambertMaterial({ color: 0xf1f3f5 })); post.position.set(x, y + .8, z); scene.add(post);
      const arm = new THREE.Group(); const bar = new THREE.Mesh(new THREE.BoxGeometry(.18, .18, R2.w), new THREE.MeshLambertMaterial({ color: 0xe03131 })); bar.position.z = -R2.w / 2; arm.add(bar);
      for (let k = 0; k < 3; k++) { const w2 = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, R2.w / 6), new THREE.MeshLambertMaterial({ color: 0xffffff })); w2.position.z = -R2.w / 6 - k * R2.w / 3; arm.add(w2); }
      arm.position.set(x, y + 1.5, z); arm.rotation.order = 'YXZ'; arm.rotation.y = Math.atan2(ox, oz); scene.add(arm);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0x550000 })); lamp.position.set(x, y + 1.9, z); scene.add(lamp);
      arms.push({ arm, lamp, x, z });
    }
    CROSS.push({ arms, sB, road: R2, x: j.x, z: j.z, down: 0 });
  }
}
function bump(o, kind) { // Spieler gegen bewegtes Fahrzeug
  let ox=drv.x,oz=drv.z,limit=3.1;
  if(pcar?.S.utility){let best=Infinity;const f=Math.sin(drv.h),g=Math.cos(drv.h);const probes=bodyProbes(pcar.S.L,pcar.S.W).map(p=>({x:0,z:p.offset,r:p.r}));const e=pcar.extras.equipment;if(e?.tool==='trailer'&&e.open)probes.push(...trailerProbes(e.trailer,e.angle));for(const p of probes){const x=drv.x+g*p.x+f*p.z,z=drv.z-f*p.x+g*p.z,d=Math.hypot(x-o.x,z-o.z)-p.r;if(d<best){best=d;ox=x;oz=z;limit=p.r+1.45;}}}
  const dx = ox - o.x, dz = oz - o.z, d = Math.hypot(dx, dz);
  if (d < limit && d > .01 && Math.abs(drv.y - o.y) < 2) {
    const nx = dx / d, nz = dz / d; drv.x += nx * (limit-d); drv.z += nz * (limit-d);
    const vn = drv.vx * nx + drv.vz * nz; if (vn < 0) { drv.vx -= nx * vn * 1.4; drv.vz -= nz * vn * 1.4; }
    o.v = (o.v || 0) * .4; if (bonkT <= 0 && (Math.abs(drv.speed) > 4 || Math.abs(vn) > 3)) { SFX.bonk(); bonkT = .6; fx.emit('spark', (drv.x + o.x) / 2, drv.y + .7, (drv.z + o.z) / 2, 0, 2, 0, 8, 2); if (kind && Math.abs(vn) > 6.5) offense(kind); }
    return true;
  }
  return false;
}
const ME = { isPlayer: 1, x: 0, z: 0, h: 0 }, _cd = new THREE.Vector3();
function pedBusy(x, z, r) { // fährt gerade ein Auto (oder der Spieler) über diese Kreuzung?
  if (Math.abs(drv.x - x) < r && Math.abs(drv.z - z) < r && Math.hypot(drv.vx, drv.vz) > 1.5) return true;
  for (const w of TRAFFIC) if (Math.abs(w.x - x) < r && Math.abs(w.z - z) < r && w.car.root.visible !== false && (w.v || 0) > 1) return true;
  return false;
}
let recI = 0;
function recycle() { // ein weit entferntes Auto in die Nähe des Spielers versetzen, damit rundherum immer Betrieb ist
  if (!TRAFFIC.length) return; recI = (recI + 1) % TRAFFIC.length; const w = TRAFFIC[recI];
  if (w.bus || Math.hypot(w.x - drv.x, w.z - drv.z) < Q.far * .8) return;
  const fx = Math.sin(camH), fz = Math.cos(camH), city = DRIVE.filter(q => q.city);
  for (let t = 0; t < 8; t++) {
    const list = Math.random() < .7 ? city : DRIVE, q = list[Math.floor(Math.random() * list.length)], s = 10 + Math.random() * (q.len - 20), p = posAt(q, s);
    const dx = p.x - drv.x, dz = p.z - drv.z, d = Math.hypot(dx, dz);
    if (d < 110 || d > Q.far * .65 || (d < 260 && dx * fx + dz * fz > -.2 * d)) continue;
    if (TRAFFIC.some(o => o !== w && Math.abs(o.x - p.x) < 14 && Math.abs(o.z - p.z) < 14)) continue;
    Object.assign(w, { r: q, s, dir: Math.random() < .5 ? 1 : -1, blend: 0 }); w.v = w.vmax * .5; w.place(true); return;
  }
}
function updTraffic(dt, now) {
  const show = mode === 'free' && !race, far2 = (Q.far * .8) ** 2;
  ME.x = drv.x; ME.z = drv.z; ME.h = drv.h;
  const trafficOn = !benchName || benchOptions.traffic;
  const blockers = SHUTTLES.flatMap(t => t.pts), all = [...(trafficOn ? TRAFFIC : []), ME, ...blockers];
  for (const w of TRAFFIC) {
    if (!trafficOn) { w.car.root.visible = w.car.shadow.visible = false; continue; }
    w.update(dt, all, w.bus ? busChooser : null); const vis = show && (w.x - cam.position.x) ** 2 + (w.z - cam.position.z) ** 2 < far2;
    w.car.root.visible = w.car.shadow.visible = vis; if (!vis) continue;
    poseCar(w.car, w, dt, 0, 20);
    if (w.bus) { for (const k of [-3.6, 0, 3.6]) if (bump({ x: w.x + Math.sin(w.h) * k, z: w.z + Math.cos(w.h) * k, y: w.y, v: 0 }, 'ramm')) { w.v *= .4; break; } } else bump(w, 'ramm');
  }
  for (const t of SHUTTLES) { t.update(dt); for (const p of t.parts) p.visible = show || t.r.id === 'bahn'; if (show) t.bumpAll(); }
  // Schranken: senken sich, wenn der Zug kommt
  const tr = SHUTTLES[SHUTTLES.length - 1];
  for (const c of CROSS) {
    const near = Math.abs(tr.s - c.sB) < 140 && tr.wait <= 0 || Math.abs(tr.s - c.sB) < 40; c.down += clamp((near ? 1 : 0) - c.down, -dt * .7, dt * .7);
    const blink = near && Math.floor(now / 400) % 2;
    c.arms.forEach((a, k) => { a.arm.rotation.x = -(1 - c.down) * 1.35; a.lamp.material.color.set(near && (blink ^ k) ? 0xff2020 : 0x550000); });
    if (show && c.down > .6 && Math.abs(drv.speed) > 2 && Math.hypot(drv.x - c.x, drv.z - c.z) < 6) offense('schranke');
  }
  if (show && trafficOn) recycle();
  P1?.mark('traffic');
  cam.getWorldDirection(_cd);
  if (updPeople(dt, now, show && (!benchName || benchOptions.pedestrians), drv, cam.position, _cd, Q.cap, Q.prange, pedBusy)) offense('fuss');
  P1?.mark('pedestrians');
}

/* ---------- P13 Berufsaufträge ---------- */
let jobBoardOpen=false,jobVisual=null,jobSite=null,jobFX=0;
function closeJobBoard(){if(jobBoardOpen){jobBoardOpen=false;paused=mapOpen||!$('#dlg').hidden;$('#sheet').hidden=true;}}
function showActiveJob(){const m=MS,t=m?.d.steps[m.step];if(!t)return;dlg({who:m.d.who,text:`${m.d.name} – Schritt ${m.step+1} von ${m.d.steps.length}. Fahre nach ${t.target.name}, halte an und ${t.action.toLowerCase()}. Bestätige mit F oder dem Arbeitsknopf.`,btns:[['Weiterfahren','go',null],['Berufsauftrag abbrechen','ghost',()=>{MS=null;clearMission();updGoal();}]]});}
function showJobs(){if(race||benchName||mapOpen)return;if(MS?.d.type==='job'){showActiveJob();return;}jobBoardOpen=true;paused=true;for(const k in K)K[k]=0;for(const k in T)T[k]=0;
 const list=JOBS.map(j=>{const cars=j.car?[j.car]:j.cars,ownedCars=cars.filter(c=>owned('car',c)),available=mode==='garage'?ownedCars.length>0:fitsJob(j,S.car),carNames=cars.map(c=>CARS.find(a=>a.id===c)?.name||c);const label=j.car?carNames[0]:'Personenwagen';const ready=variants(j,PLACES).length>0;return `<div class="race"><div><b>${j.name}</b><p>${j.desc}</p><small>${label} · ${j.reward} ★ · ${jobCount(S.jobs,j.id)} geschafft</small></div><button class="btn ${available&&ready?'go':'ghost'}" data-job="${j.id}" ${available&&ready?'':'disabled'}>${!ready?'Nicht verfügbar':!ownedCars.length?'Freischalten':available?'Starten':'Fahrzeug wechseln'}</button></div>`;}).join('');
 sheet('Berufe & Aufträge',`<p class="lead">Wähle einen Beruf. Halte an der gelben Markierung an. E bedient den Fahrzeugaufbau, F startet die Arbeit. Kein Zeitdruck!</p>${mode==='free'?'<button class="btn ghost" id="jobsGarage">Zur Werkstatt / Fahrzeug wechseln</button>':''}<div class="races">${list}<div class="race"><div><b>Rennfahrer</b><p>Wähle eine der vorhandenen Rennstrecken und sammle Medaillen.</p><small>${S.wins} Siege</small></div><button class="btn race" id="jobsRace">Rennen</button></div></div>`);
}
function contractStop(p,car){const spec=utilityOf(car)?.spec,probes=bodyProbes(spec?.L||4.5,spec?.W||1.95).map(q=>({x:0,z:q.offset,r:q.r+.15}));if(utilityOf(car)?.tool==='trailer')probes.push(...trailerProbes(trailerSpec(car),0).map(q=>({...q,r:q.r+.15})));
 const base=snapRoad(ROADS,p.x,p.z);if(!base)return null;const r=base.r,candidates=[];
 for(const d of [0,8,-8,16,-16,25,-25,40,-40,60,-60,85,-85,120,-120]){const at=posAt(r,base.s+d),h=Math.atan2(at.tx,at.tz);for(const side of [1,-1])for(const off of [Math.max(0,r.w/2-1.9),r.w/2+2,0]){candidates.push({x:at.x-at.tz*side*off,z:at.z+at.tx*side*off,h:h+(side===1?Math.PI:0)});}}
 const closest=posAt(r,base.s),h=Math.atan2(closest.tx,closest.tz);candidates.unshift({x:p.x,z:p.z,h},{x:p.x,z:p.z,h:h+Math.PI});return chooseStop(p,candidates,{ground:groundAt,blocked,water:WATER,bound:BOUND},probes);
}
function selectJob(job){if(!jobBoardOpen||race)return;const car=fitsJob(job,S.car)?S.car:mode==='garage'?(job.car||job.cars.find(c=>owned('car',c))):null;if(!car||!owned('car',car)){toast('Wähle zuerst das passende Fahrzeug.');return;}
 let d=null;for(const route of variants(job,PLACES,jobCount(S.jobs,job.id))){const stops=Object.fromEntries(route.map(k=>[k,contractStop(PLACES[k],car)]));const plan=createContract(job,route,stops,car);if(!plan)continue;const start=mode==='garage'?PLACES.werkstatt.spawn:drv;let prev=start,ok=true;for(const k of route){if(!findRoute(ROADS,JUNC,posAt,prev,stops[k])){ok=false;break;}prev=stops[k];}if(ok){d=plan;break;}}
 if(!d){toast('Für diesen Auftrag wurde keine freie, verbundene Route gefunden.','bad');return;}
 const launch=()=>{closeJobBoard();if(mode==='garage'){S.car=car;save();leaveGarage();const w=PLACES.werkstatt.spawn;placePlayer(w.x,w.z,w.h);awayFromGarage=false;}clearMission();navTo=null;MS={d,step:0,got:0,gate:0,cargo:0,working:false,elapsed:0};updGoal();refreshJobVisual();toast('Neuer Berufsauftrag: '+d.name);};
 if(MS){closeJobBoard();dlg({who:job.who,text:'Dein bisheriger Auftrag wird abgebrochen. Möchtest du stattdessen diesen Berufsauftrag starten?',btns:[['Ja, starten','go',launch],['Zurück','ghost',showJobs]]});}else launch();
}
function updateWorkButton(){const b=$('#bWork'),m=MS?.d.type==='job'?MS:null;b.hidden=!m||!!race;if(m)b.textContent=m.working?'Arbeit läuft …':'Arbeiten (F)';}
function currentWorkStatus(){const m=MS;if(!m||m.d.type!=='job')return 'Kein Berufsauftrag aktiv.';if(S.car!==m.d.car)return 'Du brauchst das passende Fahrzeug.';return workStatus(m.d.steps[m.step],drv,S.car,pcar?.extras.equipment,{respawning:respawnT>0});}
function requestWork(){if(mode!=='free'||paused||race||MS?.d.type!=='job'||MS.working)return;const why=currentWorkStatus();if(why){toast(why);return;}MS.working=true;MS.elapsed=0;jobFX=0;updateWorkButton();SFX.click();}
function jobTick(dt){const m=MS,step=m.d.steps[m.step];if(!step)return;const r=workTick(m,dt,m.working?currentWorkStatus():null);if(r==='interrupted'){if(jobSite)jobSite.scale.setScalar(1);updateWorkButton();toast('Arbeit unterbrochen – halte an und versuche es nochmals.');}if(r==='working'){const b=$('#bWork'),text='Arbeit läuft … '+Math.min(100,Math.floor(m.elapsed/step.hold*10)*10)+' %';if(b.textContent!==text)b.textContent=text;}if(r==='working'&&step.effect==='water'){jobFX-=dt;if(jobFX<=0){jobFX=.12;const p=jobSite?.position||step.target;fx.emit('splash',p.x,groundAt(p.x,p.z)+1.7,p.z,0,2,0,6,2);if(jobSite)jobSite.scale.setScalar(Math.max(.15,1-m.elapsed/step.hold));}}if(r==='done'){const finished=advanceWork(m);SFX.ding();if(m.step>=m.d.steps.length){complete();return;}refreshJobVisual();updGoal();toast(finished.action+' – erledigt!');}}
function clearJobVisual(){for(const g of [jobVisual,jobSite]){if(!g)continue;g.removeFromParent();g.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});}jobVisual=jobSite=null;}
function refreshJobVisual(){clearJobVisual();if(MS?.d.type!=='job')return;const step=MS.d.steps[MS.step];if(step?.effect==='water'){const p=step.target;for(const off of [7,-7,10,-10,13,-13]){const x=p.x+Math.cos(p.h)*off,z=p.z-Math.sin(p.h)*off,y=groundAt(x,z);if(blocked(x,z,2)||y<WATER+.3||Math.abs(y-groundAt(p.x,p.z))>2||roadNear(x,z)?.e<1)continue;const g=new THREE.Group();const base=new THREE.Mesh(new THREE.CylinderGeometry(.85,.85,.3,12),new THREE.MeshLambertMaterial({color:0x45434a}));base.position.y=.15;g.add(base);for(let i=0;i<5;i++){const a=i*2.4,o=new THREE.Mesh(new THREE.ConeGeometry(.28,.8+(i%3)*.25,7),new THREE.MeshBasicMaterial({color:i%2?0xffce4c:0xf57926}));o.position.set(Math.sin(a)*.35,.75,Math.cos(a)*.35);g.add(o);}g.position.set(x,y+.05,z);scene.add(g);jobSite=g;break;}}if(!MS.cargo)return;const m=MS,e=pcar.extras.equipment,g=new THREE.Group();const box=(w,h,d,x,y,z,color)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));o.position.set(x,y,z);g.add(o);};
 if(m.d.id==='tow'){// Small car secured on moving bed; no independent collision body.
  box(1.68,.47,3.05,0,.45,-1.95,0xe84e3c);box(1.45,.48,1.6,0,.9,-1.75,0x42647e);for(const x of [-.77,.77])for(const z of [-2.95,-.95])box(.22,.42,.43,x,.27,z,0x20252a);e.pivot.add(g);
 }else if(m.d.id==='tipper'){const d=pcar.S.L-2.85;for(let i=0;i<6;i++)box(1.95,.35+(i%2)*.16,d/6+.03,0,.43,(i+.5)*d/6,0x928577);e.pivot.add(g);
 }else if(m.d.id==='post'){for(let i=0;i<Math.min(m.cargo,3);i++)box(.53,.38,.51,(i-1)*.56,pcar.S.H+.20,-.15,0xc69a60);(p14Enabled?pcar.body:pcar.root).add(g);
 }else if(p14Enabled&&m.d.id==='loader'){for(let j=0;j<4;j++)box(.44,.25+(j%2)*.10,.42,(j-1.5)*.46,-.13,.48,0x928577);e.inner.add(g);
 }else return;jobVisual=g;
}
$('#bJobs').addEventListener('click',()=>{SFX.click();showJobs();});
$('#bGarageJobs').addEventListener('click',()=>{SFX.click();showJobs();});
$('#bWork').addEventListener('click',requestWork);

/* ---------- Aufträge ---------- */
let MS = null, ITEMS = [], GATES = [];
const AREA_TXT = { stadtpark: 'im Stadtpark', strand: 'am Strand', stuntpark: 'im Stunt-Park', bauernhof: 'auf dem Bauernhof', freizeitpark: 'im Freizeitpark', zoo: 'im Zoo', kieswerk: 'im Kieswerk', stadion: 'im Stadion' };
const TRACKS = [
  { id: 'stadtring', name: 'Stadtring', road: 'ring', laps: 1, at: [430, -110], lane: 3.2, desc: 'Eine Runde auf der Ringstrasse rund um die Stadt, über zwei Brücken.', ai: [27, 29, 31.5] },
  { id: 'rennstrecke', name: 'Rennstrecke', road: 'track', laps: 2, at: [570, 30], lane: 3.6, desc: 'Zwei Runden auf der echten Rennstrecke. Viele Kurven!', ai: [31, 33, 35.5] },
  { id: 'bergrennen', name: 'Bergrennen', road: 'berg', at: [0, 470], open: 1, lane: 2.6, desc: 'Die kurvige Bergstrasse hinauf bis zum Gipfel.', ai: [30, 32.5, 35] },
  { id: 'sprint', name: 'Startbahn-Sprint', road: 'runway', at: [-805, 330], open: 1, lane: 5, desc: 'Immer geradeaus über die Startbahn. Nur das Tempo zählt!', ai: [30, 32, 34] },
];
const trackStart = tr => { const r = road(tr.road), i = nearestIdx(r, tr.at[0], tr.at[1]); return { x: r.X[i], z: r.Z[i], i }; };
function nearestIdx(r, x, z) { let b = 0, bd = 1e12; for (let i = 0; i < r.n; i++) { const d = (r.X[i] - x) ** 2 + (r.Z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; }
function gen(n) {
  const q = rng(n * 7 + 3), pick = a => a[Math.floor(q() * a.length)], PK = Object.keys(PLACES).filter(k => k !== 'werkstatt' && (!k.startsWith('p11_') || n>=60)), who = () => pick(Object.keys(CH));
  const r = n % 8;
  if (r === 0 || r === 4) { const a = pick(PK); let b = pick(PK); while (b === a) b = pick(PK); const [th, pr] = pick(THINGS), w = PLACES[a].who || who(); return { who: w, type: 'deliver', from: a, to: b, reward: 5 + Math.floor(q() * 3), text: `Kannst du mir helfen? Ich brauche ${th}. Hol ${pr} ${PLACES[a].von} ab und bring ${pr} ${PLACES[b].zu}.` }; }
  if (r === 1) { const area = pick(Object.keys(AREA_TXT)), item = area === 'bauernhof' ? 'kuerbis' : 'ballon', k = 5 + Math.floor(q() * 3); return { who: item === 'kuerbis' ? 'berta' : who(), type: 'collect', area, item, n: k, reward: 6 + (k - 5), text: item === 'kuerbis' ? `Schon wieder sind ${k} Kürbisse vom Anhänger gekullert! Sie liegen ${AREA_TXT[area]}. Sammelst du sie ein?` : `Hilfe! Der Wind hat ${k} Luftballons weggeweht. Sie schweben jetzt ${AREA_TXT[area]}. Fahr einfach durch sie hindurch.` }; }
  if (r === 2) { let a = pick(PK), b = pick(PK); while (b === a) b = pick(PK); const p = pick(PASSENGERS); return { who: PLACES[a].who || who(), type: 'taxi', from: a, to: b, pass: p, reward: 6, text: `Taxi, bitte! ${p} wartet ${PLACES[a].von.replace(/^vom /, 'am ').replace(/^von der /, 'an der ')} und möchte ${PLACES[b].zu} fahren. Holst du ${/^(Frau|Tante|Lisa|Emma|Mila|Ida)/.test(p) ? 'sie' : 'ihn'} ab?` }; }
  if (r === 3) { const t = [1.2, 1.4, 1.6, 1.8][Math.floor(n / 8) % 4]; return { who: 'ronja', type: 'jump', t, reward: 6, hint: 'stuntpark', text: `Neue Herausforderung im Stunt-Park! Schaffst du einen Sprung, bei dem du ${num(t)} Sekunden in der Luft bist? Nimm die grosse orange Rampe und gib Vollgas.`, goal: `Springe ${num(t)} Sekunden weit` }; }
  if (r === 5) { const tr = pick(TRACKS); return { who: 'kalle', type: 'race', track: tr.id, reward: 6, text: `Kalle ruft: Ein neues Rennen! ${tr.name}: ${tr.desc} Fahr zur Startlinie, die anderen warten schon.`, goal: 'Fahre zur Startlinie' }; }
  if (r === 6) { const area = pick(Object.keys(SLALOM)); return { who: area === 'flugplatz' ? 'paula' : 'ronja', type: 'slalom', area, reward: 7, text: `Slalom-Training ${area === 'flugplatz' ? 'auf dem Flugplatz' : 'im Stunt-Park'}! Fahr durch alle Tore, eins nach dem anderen. Das nächste Tor leuchtet gelb.`, goal: 'Slalom: Fahr durch die Tore' }; }
  return { who: 'kim', type: 'chase', reward: 10, text: 'Hier spricht Kommissarin Kim! Der Flitzi-Dieb ist wieder unterwegs und flitzt durch die Stadt. Fang ihn! Tipp ihn einfach mit deinem Auto an.', goal: 'Fang den Flitzi-Dieb', done: 'Erwischt! Du bist der beste Hilfspolizist der Stadt.' };
}
const curDef = () => S.mission < STORY.length ? STORY[S.mission] : gen(S.mission - STORY.length);
function goalText() {
  if (!MS) return navTo ? 'Navi: ' + navTo.name : '';
  const d = MS.d;
  if(d.type==='job'){const t=d.steps[MS.step];return t?`${d.name} ${MS.step+1}/${d.steps.length}: ${t.target.name} – ${t.action}${MS.cargo?(d.id==='bus'?` · ${MS.cargo} Fahrgäste`:d.id==='post'?` · ${MS.cargo} Pakete`:' · geladen'):''}`:d.name;}
  if (d.type === 'deliver') return MS.step === 0 ? 'Abholen: ' + PLACES[d.from].name : 'Bringen: ' + PLACES[d.to].name;
  if (d.type === 'taxi') return MS.step === 0 ? `Abholen: ${d.pass || 'Lisa'} (${PLACES[d.from].name})` : 'Fahren: ' + PLACES[d.to].name;
  if (d.type === 'collect') return `${d.item === 'kuerbis' ? 'Kürbisse' : d.item === 'abfall' ? 'Abfallsäcke' : 'Luftballons'}: ${MS.got} von ${d.n}`;
  if (d.type === 'school') return `Verkehrsschule: Ampel ${MS.got + 1} von ${d.n}`;
  if (d.type === 'slalom') return MS.gate === 0 && !MS.t0 ? 'Slalom: Fahr zum ersten Tor' : `Slalom: Tor ${MS.gate + 1} von ${GATES.length}`;
  if (d.type === 'race') return d.goal || 'Fahre zur Startlinie';
  return d.goal || ('Fahre ' + PLACES[d.to].zu);
}
function updGoal() { $('#goal').textContent = race ? '' : goalText(); $('#bMission').textContent = race ? 'Aufgeben' : 'Auftrag'; updateWorkButton(); }
function showMission() {
  if ((S.fines || 0) >= 10) { dlg({ who: 'kim', text: `Moment! Du hast ${S.fines} Strafpunkte. Arbeite zuerst ein paar davon mit Sozialdienst ab, dann kannst du in der Werkstatt wieder einkaufen.`, btns: [['Sozialdienst starten', 'go', startService], ['Normaler Auftrag', 'ghost', showMissionReal]] }); return; }
  showMissionReal();
}
function showMissionReal() { const d = curDef(); dlg({ who: d.who, text: d.text, btns: [["Los geht's!", 'go', () => acceptMission(d)], ['Später', 'ghost', null]] }); }
function acceptMission(d) {
  clearMission(); navTo = null; MS = { d, step: 0, got: 0, gate: 0 };
  if (d.type === 'collect') { if (d.item === 'abfall') spawnTrash(d.n); else spawnItems(d.area, d.item || 'ballon', d.n); }
  if (d.type === 'school') MS.lights = pickLights(d.n);
  if (d.type === 'slalom') spawnGates(d.area);
  if (d.type === 'chase') spawnThief();
  updGoal();
}
function clearMission() { clearJobVisual(); for (const b of ITEMS) scene.remove(b.g); ITEMS = []; for (const g of GATES) scene.remove(g.g); GATES = []; if (thief) { scene.remove(thief.car.root, thief.car.shadow); disposeCar(thief.car); thief = null; } if (pcar) setCargo(false); showNpc(null); }
function complete() {
  const d = MS.d; let bonus = 0;
  if(d.type==='job'){MS=null;clearMission();S.stars+=d.reward;S.jobs=recordJob(S.jobs,d.id);save();SFX.fan();updGoal();fx.emit('confetti',drv.x,drv.y+2,drv.z,0,5,0,55,3);dlg({who:d.who,text:`${d.name}: Super gemacht! Du bekommst ${d.reward} Sterne. ${jobCount(S.jobs,d.id)} Aufträge in diesem Beruf geschafft.`,btns:[['Weitere Berufe','go',showJobs],['Frei fahren','ghost',null]]});return;}
  if (d.service) {
    MS = null; clearMission(); S.fines = Math.max(0, (S.fines || 0) - d.service); save(); SFX.fan(); updGoal(); updFines();
    fx.emit('confetti', drv.x, drv.y + 2, drv.z, drv.vx * .5, 6, drv.vz * .5, 50, 4);
    dlg({ who: 'kim', text: `Super gemacht! ${d.service} Strafpunkte sind weg. ${S.fines ? `Du hast noch ${S.fines}.` : 'Jetzt hast du gar keine Strafpunkte mehr. Weiter so!'}`, btns: S.fines ? [['Noch ein Sozialdienst', 'go', startService], ['Frei fahren', 'ghost', null]] : [['Nächster Auftrag', 'go', showMission], ['Frei fahren', 'ghost', null]] });
    return;
  }
  if (d.type === 'slalom' && MS.t0) { const t = (performance.now() - MS.t0) / 1000; bonus = t < 40 ? 2 : 0; }
  MS = null; clearMission(); S.stars += d.reward + bonus; S.mission++; save(); SFX.fan(); updGoal();
  fx.emit('confetti', drv.x, drv.y + 2, drv.z, drv.vx * .5, 6, drv.vz * .5, 70, 4);
  const txt = (d.done || DONE[S.mission % DONE.length]) + ` Du bekommst ${d.reward + bonus} Sterne.`;
  if (d.type === 'goto' && d.to === 'werkstatt') dlg({ who: d.who, text: txt, btns: [['Zur Werkstatt', 'go', openGarage]] });
  else dlg({ who: d.type === 'goto' && PLACES[d.to].who ? PLACES[d.to].who : d.who, text: txt, btns: [['Nächster Auftrag', 'go', showMission], ['Frei fahren', 'ghost', null]] });
}
function areaSpot(A, q, tries = 80) {
  for (let t = 0; t < tries; t++) {
    const a = q() * Math.PI * 2, rr = Math.sqrt(q()) * A.r, x = A.x + Math.cos(a) * rr, z = A.z + Math.sin(a) * rr;
    if (blocked(x, z, 2.5) || H(x, z) < WATER + .4 || (A.avoid || []).some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar) || ITEMS.some(b => Math.hypot(b.x - x, b.z - z) < 8)) continue;
    return [x, z];
  }
  return [A.x + (q() - .5) * 10, A.z + (q() - .5) * 10];
}
const itemGeo = {};
function spawnItems(area, item, n) {
  const A = AREAS[area], q = rng(S.mission * 13 + 5), cols = [0xff4fa3, 0x7b3fe4, 0x1f5fe0, 0xf5c400, 0x1fae4b, 0xff6b2b];
  for (let i = 0; i < n; i++) {
    const [x, z] = areaSpot(A, q), g = new THREE.Group(), y = groundAt(x, z);
    if (item === 'kuerbis') {
      const m = new THREE.Mesh(itemGeo.k || (itemGeo.k = new THREE.SphereGeometry(.75, 14, 10)), new THREE.MeshLambertMaterial({ color: 0xf08c00 })); m.scale.y = .78; m.position.y = .58; m.castShadow = true; g.add(m);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, .35, 6), new THREE.MeshLambertMaterial({ color: 0x2f9e44 })); s.position.y = 1.2; g.add(s);
    } else {
      const m = new THREE.Mesh(itemGeo.b || (itemGeo.b = new THREE.SphereGeometry(.9, 14, 10)), new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: .25, metalness: .1 })); m.scale.y = 1.15; m.position.y = 2.7; m.castShadow = true; g.add(m);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.7, 4), new THREE.MeshLambertMaterial({ color: 0x555555 })); l.position.y = 1.0; g.add(l);
    }
    g.position.set(x, y, z); scene.add(g); ITEMS.push({ x, z, y, g, t: i, float: item !== 'kuerbis' });
  }
}
function spawnGates(area) {
  const P = SLALOM[area];
  P.forEach((p, i) => {
    const q = P[Math.min(i + 1, P.length - 1)], o = P[Math.max(i - 1, 0)], dx = q[0] - o[0], dz = q[1] - o[1], h = Math.atan2(dx, dz), g = new THREE.Group(), y = groundAt(p[0], p[1]);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0 }), ban = new THREE.MeshLambertMaterial({ color: 0xe03131 });
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 4, 8), mat); post.position.set(s * 4.2, 2, 0); post.castShadow = true; g.add(post); }
    const b = new THREE.Mesh(new THREE.BoxGeometry(8.8, .9, .15), ban); b.position.y = 4; g.add(b);
    g.position.set(p[0], y, p[1]); g.rotation.y = h; scene.add(g); GATES.push({ x: p[0], z: p[1], g, mat, ban });
  });
  colorGates();
}
function colorGates() { GATES.forEach((G, i) => { G.g.visible = i >= MS.gate; const nx = i === MS.gate; G.mat.color.set(nx ? 0xffd43b : 0xffffff); G.mat.emissive.set(nx ? 0x806000 : 0); G.ban.color.set(nx ? 0xffd43b : 0xe03131); }); }
function spawnThief() {
  const car = makeCar('flitzer', { paint: 'gruen', accent: 'schwarz', rimstyle: 'stern', rimcolor: 'gold', spoiler: 'gross' }, { lod: 'simple' }); scene.add(car.root, car.shadow);
  const cityR = ROADS.filter(q => q.city && q.kind === 'road'); let best = null, bd = 1e9;
  for (const q of cityR) for (let i = 0; i < q.n; i += 5) { const d = Math.hypot(q.X[i] - drv.x, q.Z[i] - drv.z); if (d > 150 && d < bd) { bd = d; best = [q, q.D[i]]; } }
  if (!best) best = [cityR[0], 20];
  thief = new RoadCar(car, best[0], best[1], 1, 22, { rebel: 1 }); thief.mark = makeThiefMark(); car.root.add(thief.mark);
}
function makeThiefMark() { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.ConeGeometry(.6, 1.2, 4), new THREE.MeshBasicMaterial({ color: 0xff3b3b })); m.rotation.x = Math.PI; m.position.y = 3.4; g.add(m); return g; }
function updThief(dt, now) {
  if (!thief) return;
  const d = Math.hypot(thief.x - drv.x, thief.z - drv.z);
  thief.vmax = d > 170 ? 6 : d < 40 ? Math.min(25, st.spd * .8) : Math.min(22, st.spd * .72);
  thief.update(dt, [thief, ME], (me, j, opts) => {
    const score = d => { const r2 = d ? j.r : me.r, s2 = d ? j.s2 + d * 40 : j.s + me.dir * 40, p = posAt(r2, s2); return Math.hypot(p.x - drv.x, p.z - drv.z) + (r2.city ? 30 : 0); };
    if (Math.random() < .25) return opts[Math.floor(Math.random() * opts.length)];
    let b = null, bs = -1; for (const o of opts) { const v = score(o); if (v > bs) { bs = v; b = o; } } return b;
  });
  poseCar(thief.car, thief, dt, 0, 25); thief.mark.children[0].position.y = 3.4 + Math.sin(now * .006) * .3; thief.mark.rotation.y += dt * 3;
  if (d < 4.6 && MS && MS.d.type === 'chase') { SFX.ding(); complete(); }
  else bump(thief);
}
function target() {
  if (race) return null;
  if (!MS) return navTo;
  const d = MS.d;
  if(d.type==='job')return d.steps[MS.step]?.target||null;
  if (d.type === 'goto') return PLACES[d.to];
  if (d.type === 'deliver' || d.type === 'taxi') return PLACES[MS.step ? d.to : d.from];
  if (d.type === 'jump') return { x: 650, z: -606, name: 'Rampe' };
  if (d.type === 'race') { const tr = TRACKS.find(t => t.id === d.track); return trackStart(tr); }
  if (d.type === 'chase') return thief ? { x: thief.x, z: thief.z, moving: 1 } : null;
  if (d.type === 'slalom') return GATES[MS.gate] || null;
  if (d.type === 'school') { const L = MS.lights[MS.got]; return L ? { x: L.x, z: L.z, name: 'Ampel' } : null; }
  if (d.type === 'collect') { let best = null, bd = 1e9; for (const b of ITEMS) { const dd = Math.hypot(b.x - drv.x, b.z - drv.z); if (dd < bd) { bd = dd; best = b; } } return best; }
  return null;
}
const near = (p, r) => Math.hypot(drv.x - p.x, drv.z - p.z) < r;
let awayFromGarage = true, inWash = false, navTo = null, careClock=0, washFx=0, careSaveClock=0, savedDirt=-1;
function missionTick(dt) {
  if (MS) {
    const d = MS.d;
    if(d.type==='job'){jobTick(dt);return;}
    if (d.type === 'goto' && near(PLACES[d.to], 9)) { complete(); return; }
    if (d.type === 'deliver' || d.type === 'taxi') {
      if (MS.step === 0 && near(PLACES[d.from], 9)) { MS.step = 1; if (d.type === 'deliver') setCargo(true); SFX.ding(); toast(d.type === 'taxi' ? `${d.pass || 'Lisa'} steigt ein!` : 'Eingeladen!'); showNpc(null); updGoal(); }
      else if (MS.step === 1 && near(PLACES[d.to], 9)) { complete(); return; }
    }
    if (d.type === 'collect') for (const b of ITEMS.slice()) if (near(b, 3.4)) { scene.remove(b.g); ITEMS.splice(ITEMS.indexOf(b), 1); MS.got++; SFX.coin(); fx.emit('confetti', b.x, b.y + 2, b.z, 0, 4, 0, 20, 2); updGoal(); if (MS.got >= d.n) { complete(); return; } }
    if (d.type === 'slalom') { const G = GATES[MS.gate]; if (G && near(G, 5)) { if (!MS.t0) MS.t0 = performance.now(); MS.gate++; SFX.ding(); colorGates(); updGoal(); if (MS.gate >= GATES.length) { complete(); return; } } }
    if (d.type === 'race') { const tr = TRACKS.find(t => t.id === d.track), s = trackStart(tr); if (near(s, 14)) { MS = null; startRace(tr, d); return; } }
  } else if (navTo && near(navTo, 10)) { toast('Angekommen: ' + navTo.name); navTo = null; updGoal(); }
  const w = PLACES.werkstatt, dw = Math.hypot(drv.x - w.x, drv.z - w.z); if (dw > 16) awayFromGarage = true;
  if (awayFromGarage && dw < 6 && !(MS && MS.d.type === 'goto' && MS.d.to === 'werkstatt')) { awayFromGarage = false; openGarage(); return; }

}
function npcTick() {
  if (!MS) { showNpc(null); return; }
  const d = MS.d;
  if(d.type==='job'){const t=d.steps[MS.step];if(t&&['bus','taxi','medical'].includes(d.id)&&t.cargo>0&&!MS.working)showNpc(d.who,t.target.x,t.target.z);else showNpc(null);return;}
  if ((d.type === 'deliver' || d.type === 'taxi') && MS.step === 0) { const p = PLACES[d.from]; showNpc(d.type === 'taxi' ? 'lars' : (p.who || d.who), p.x, p.z, d.type === 'taxi' ? '#f783ac' : null); }
  else if (d.type === 'goto' || d.type === 'deliver' || d.type === 'taxi') { const p = PLACES[d.to]; showNpc(p.who || d.who, p.x, p.z); }
  else showNpc(null);
}

/* ---------- Verkehrsregeln, Strafpunkte, Sozialdienst ---------- */
const OFF = { rot: [2, 'Über Rot gefahren!'], ramm: [1, 'Auto angefahren!'], tram: [2, 'Tram angefahren!'], fuss: [1, 'Fussgänger angefahren!'], blitz: [1, 'Geblitzt! Hier gilt Tempo 50.'], schranke: [3, 'Die Schranke war zu!'] };
const offT = {};
const exempt = () => !!race || mode !== 'free' || ((pcar?.S.police||pcar?.S.emergency) && sirenOn);
function offense(k) {
  if (benchName || exempt() || (offT[k] || 0) > T0) return; offT[k] = T0 + (k === 'fuss' ? 10 : 7);
  const [n, txt] = OFF[k]; S.fines = (S.fines || 0) + n; save(); SFX.whistle(); toast(`${txt} +${n} Strafpunkt${n > 1 ? 'e' : ''}`, 'bad'); updFines();
  if (S.fines >= 10 && !S.finesWarned) { S.finesWarned = 1; setTimeout(policeStop, 1400); }
}
function goodWait() {
  if ((offT.good || 0) > T0) return; offT.good = T0 + 30;
  if (S.fines > 0) { S.fines--; toast('Bravo, bei Rot gewartet! −1 Strafpunkt'); } else { S.stars++; toast('Bravo, bei Rot gewartet! +1 ★'); }
  save(); SFX.coin(); updFines();
}
function updFines() { const n = S.fines || 0, e = $('#hFines'); e.hidden = !n; $('#hFinesN').textContent = n; e.classList.toggle('max', n >= 10); if (n < 10) S.finesWarned = 0; }
function policeStop() {
  if (race || mode !== 'free' || paused) { S.finesWarned = 0; return; }
  drv.vx = drv.vz = 0; SFX.whistle();
  dlg({ who: 'kim', text: `Halt, Polizei! Du hast schon ${S.fines} Strafpunkte gesammelt. Mit so vielen Strafpunkten darfst du in der Werkstatt nichts mehr kaufen. Du kannst sie mit Sozialdienst abarbeiten. Ich habe eine Aufgabe für dich!`, btns: [['Sozialdienst starten', 'go', startService], ['Später', 'ghost', null]] });
}
function finesInfo() {
  const n = S.fines || 0;
  dlg({ who: 'kim', text: `Du hast ${n} Strafpunkte. ${n >= 10 ? 'Solange es 10 oder mehr sind, kannst du in der Werkstatt nichts kaufen. ' : ''}Strafpunkte gibt es fürs Fahren bei Rot, fürs Anfahren von Autos und Trams, fürs Anfahren von Fussgängern, für zu schnelles Fahren beim Blitzer (ab 65 km/h) und fürs Fahren bei geschlossener Bahnschranke. Mit Sozialdienst arbeitest du sie ab. Und wer brav bei Rot wartet, wird auch einen Punkt los.`, btns: [['Sozialdienst starten', 'go', startService], ['Weiterfahren', 'ghost', null]] });
}
function startService() {
  if (race) return;
  const k = (S.svc = (S.svc || 0) + 1) % 3; save(); let d;
  if (k === 0) d = { who: 'kim', type: 'collect', item: 'abfall', n: 6, service: 4, reward: 0, text: 'Sozialdienst: In der Stadt liegen Abfallsäcke herum. Sammle 6 davon ein, dann sind 4 Strafpunkte weg!' };
  else if (k === 1 && LIGHTS.length >= 3) d = { who: 'kim', type: 'school', n: 3, service: 5, reward: 0, text: 'Sozialdienst: Verkehrsschule! Fahr über die 3 Ampeln, die dir der Pfeil zeigt. Bei Rot wartest du, bei Grün fährst du. Das gibt 5 Strafpunkte weniger.' };
  else { const PK = Object.keys(PLACES).filter(q => q !== 'werkstatt' && q !== 'rathaus'), b = PK[Math.floor(Math.random() * PK.length)]; d = { who: 'kim', type: 'deliver', from: 'rathaus', to: b, service: 3, reward: 0, text: `Sozialdienst: Hol beim Rathaus ein Paket mit neuen Verkehrsschildern ab und bring es ${PLACES[b].zu}. Das gibt 3 Strafpunkte weniger.` }; }
  dlg({ who: 'kim', text: d.text, btns: [["Los geht's!", 'go', () => acceptMission(d)], ['Später', 'ghost', null]] });
}
function pickLights(n) {
  const out = []; let px = drv.x, pz = drv.z;
  while (out.length < n) { let b = null, bd = 1e12; for (const L of LIGHTS) { if (out.includes(L)) continue; const d = Math.hypot(L.x - px, L.z - pz); if (d > 55 && d < bd) { bd = d; b = L; } } if (!b) break; out.push(b); px = b.x; pz = b.z; }
  return out;
}
function spawnTrash(n) {
  const city = ROADS.filter(q => q.city && q.kind === 'road'); let tries = 0;
  const mat = new THREE.MeshLambertMaterial({ color: 0x2b2f36 }), tagM = new THREE.MeshBasicMaterial({ color: 0xffd43b });
  while (ITEMS.length < n && tries++ < 2400) {
    const q = city[Math.floor(Math.random() * city.length)], s = 5 + Math.random() * (q.len - 10), sd = Math.random() < .5 ? -1 : 1, p = posAt(q, s), o = (q.w / 2 + 1.4) * sd, x = p.x - p.tz * o, z = p.z + p.tx * o, d = Math.hypot(x - drv.x, z - drv.z);
    if (d < 40 || d > (tries < 600 ? 280 : 600) || blocked(x, z, 1.2) || ITEMS.some(b => Math.hypot(b.x - x, b.z - z) < (tries < 1200 ? 30 : 12))) continue;
    const g = new THREE.Group(), y = groundAt(x, z), m = new THREE.Mesh(itemGeo.t || (itemGeo.t = new THREE.SphereGeometry(.55, 10, 8)), mat); m.scale.set(1, 1.25, 1); m.position.y = .66; m.castShadow = true; g.add(m);
    const k = new THREE.Mesh(new THREE.ConeGeometry(.2, .35, 6), mat); k.position.y = 1.45; g.add(k);
    const tag = new THREE.Mesh(new THREE.BoxGeometry(.3, .08, .3), tagM); tag.position.y = 1.32; g.add(tag);
    g.position.set(x, y, z); scene.add(g); ITEMS.push({ x, z, y, g, t: ITEMS.length, float: false });
  }
}
function flash() { const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); SFX.camera(); }
function lawTick(dt) {
  if (race || mode !== 'free') return;
  const ev = playerAtLights(drv, dt);
  if (ev) {
    if (ev.k === 'rot') offense('rot'); else if (ev.k === 'wait') goodWait();
    if (MS && MS.d.type === 'school' && ev.L === MS.lights[MS.got]) {
      if (ev.k === 'rot') toast('Bei Rot zählt es nicht! Versuch es nochmal.', 'bad');
      else { MS.got++; SFX.ding(); updGoal(); if (MS.got >= MS.d.n) { complete(); return; } toast(ev.k === 'wait' ? 'Super gewartet!' : 'Gut gefahren!'); }
    }
  }
  for (const b of BLITZ) { b.t -= dt; if (b.t <= 0 && Math.abs(drv.x - b.x) < 10 && Math.abs(drv.z - b.z) < 10 && Math.abs(drv.speed) * KMH > 65 && !exempt()) { b.t = 6; flash(); offense('blitz'); } }
}

/* ---------- Sprünge, Wasser, Rettung ---------- */
function landed(t) {
  if (t < .5) return; SFX.land(); fx.emit('dust', drv.x, drv.y + .2, drv.z, 0, 1, 0, 14, 3);
  toast(`Sprung! ${num(t)} Sekunden`);
  if (MS && MS.d.type === 'jump' && t >= MS.d.t - .001) { complete(); return; }
  if (t >= 1.2 && jumpStarT <= 0) { const n = t >= 1.8 ? 2 : 1; S.stars += n; save(); jumpStarT = 3; setTimeout(() => toast(`Toller Sprung! +${n} ★`), 900); }
}
function splash() {
  if (respawnT > 0) return; SFX.splash(); fx.emit('splash', drv.x, WATER + .3, drv.z, drv.vx * .2, 5, drv.vz * .2, 50, 3); respawnT = 1.1; toast('Platsch! Zurück an Land …');
  setTimeout(() => fade(() => { placePlayer(lastSafe.x, lastSafe.z, lastSafe.h); respawnT = 0; }), 500);
}
function rescue() { fade(() => { const rn = roadNear(drv.x, drv.z); if (rn && rn.e < 40) { const r = rn.r, i = rn.i; placePlayer(r.X[i], r.Z[i], Math.atan2(r.TX[i], r.TZ[i])); } else placePlayer(lastSafe.x, lastSafe.z, lastSafe.h); }); }

/* ---------- Spieler aktualisieren ---------- */
function updateCare(dt){if(mode!=='free'||benchName||race)return;const bay=PLACES.waschanlage,inside=bay&&Math.abs(drv.x-bay.x)<10&&Math.abs(drv.z-bay.z)<3.4&&inWashBay(drv.x,drv.z,drv.y,groundAt(drv.x,drv.z),bay)&&!drv.air&&Math.abs(drv.speed)<=5;const before=S.dirt;S.dirt=careTick(before,{dt,speed:drv.speed,surface:drv.surf,rain:atmosphere.state.rain,inside});careClock+=dt;careSaveClock+=dt;if(careSaveClock>=10){careSaveClock=0;if(Math.abs(S.dirt-savedDirt)>.02){savedDirt=S.dirt;save();}}if(inside){washFx+=dt;if(!inWash){toast('Waschanlage: langsam fahren oder anhalten.');SFX.whoosh();}if(washFx>.25&&S.dirt>0){washFx=0;fx.emit('splash',drv.x,drv.y+1.7,drv.z,0,1,0,9,2);}if(before>0&&S.dirt===0){toast('Blitzblank!');save();}}else washFx=0;if(inWash&&!inside)save();inWash=inside;if(careClock>=.2){careClock=0;applyDirt(pcar,Math.round(S.dirt*50)/50);}}
function updatePlayer(dt, locked) {
  const i = locked || respawnT > 0 ? { thr: 0, steer: 0, nitro: 0 } : inp();
  const e=pcar.extras.equipment,old=e?.tool==='trailer'&&e.open?{x:drv.x,z:drv.z,y:drv.y,h:drv.h,pitch:drv.pitch,roll:drv.roll,air:drv.air,airT:drv.airT,vy:drv.vy,lastVy:drv.lastVy}:null,oldAngle=e?.angle||0;
  if(e&&e.tool!=='trailer'&&(e.open||e.amount>.04)){i.thr=0;i.nitro=0;}
  const job=MS?.d.type==='job'?MS.d.id:MS?.d.type==='deliver'&&MS.step===1?'story':MS?.d.type==='taxi'&&MS.step===1?'taxi':null;
  const cargo=MS?.d.type==='job'?MS.cargo||0:job?1:0;
  const ev = drv.update(dt, i, st, W, pcar.S.L, pcar.S.W, p14Enabled?{job,cargo,attached:e?.tool==='trailer'&&e.open,wet:atmosphere.state.wet,mounts:pcar.mounts}:null);
  const motion=p14Enabled&&old?{yawRate:wrapA(drv.h-old.h)/Math.max(dt,.001)}:null;
  updateEquipment(pcar,dt,drv.speed,drv.steer,motion);
  if(e?.tool==='trailer'&&e.open){const fx=Math.sin(drv.h),fz=Math.cos(drv.h);for(const p of trailerProbes(e.trailer,e.angle)){const x=drv.x+fz*p.x+fx*p.z,z=drv.z-fx*p.x+fz*p.z;if(blocked(x,z,p.r*.94)||Math.abs(x)>BOUND-p.r||Math.abs(z)>BOUND-p.r||groundAt(x,z)<WATER-.3){Object.assign(drv,old,{vx:0,vz:0,speed:0});e.angle=oldAngle;e.pivot.rotation.y=oldAngle;if(p14Enabled){drv.dynamics.yawRate=0;drv.dynamics.lastSpeed=0;delete ev.land;delete ev.jump;delete ev.splash;}ev.bonk=1;break;}}}
  if (ev.nitro) SFX.nitro();
  if (ev.bonk && bonkT <= 0) { SFX.bonk(); bonkT = .5; fx.emit('spark', drv.x + Math.sin(drv.h) * 2, drv.y + .6, drv.z + Math.cos(drv.h) * 2, 0, 2, 0, 10, 2); }
  if (ev.land !== undefined) landed(ev.land);
  if (ev.splash) splash();
  bonkT -= dt; jumpStarT -= dt;
  drv.gy = drv.air ? groundAt(drv.x, drv.z) : drv.y;
  poseCar(pcar, drv, dt, drv.steer, st.spd);
  if(p14Enabled&&e?.tool==='trailer'&&e.open&&!drv.air){const tp=trailerGroundPose(e.trailer,e.angle,drv,groundAt);trailerEuler.set(tp.pitch,drv.h+e.angle,tp.roll,'YXZ');trailerQuat.setFromEuler(trailerEuler);e.pivot.quaternion.copy(pcar.root.quaternion).invert().multiply(trailerQuat);}else if(p14Enabled&&e?.tool==='trailer'){e.pivot.rotation.set(0,e.angle,0,'YXZ');}
  // Effekte
  const fl = pcar.extras.flames; if (fl) { fl.g.visible = !!drv.nitroOn; if (drv.nitroOn) fl.g.scale.set(1, 1, .8 + Math.random() * .5); }
  if (pcar.extras.neon) { const n = pcar.extras.neon; if (n.rainbow) n.m.material.color.setHSL((performance.now() / 2500) % 1, 1, .55); n.m.position.y = .06 - (drv.air ? 0 : 0); }
  if (pcar.extras.bar) { const on = sirenOn && Math.floor(performance.now() / 180) % 2; pcar.extras.bar.red.color.set(sirenOn && on ? (pcar.S.emergency?0x2060ff:0xff2020) : (pcar.S.emergency?0x001155:0x550000)); pcar.extras.bar.blue.color.set(sirenOn && !on ? 0x2060ff : 0x001155); }
  smokeT -= dt;
  if (!drv.air && smokeT <= 0) {
    smokeT = .045; const fx0 = Math.sin(drv.h), fz0 = Math.cos(drv.h), rx = -fz0, rz = fx0, b = pcar.S.L * .33, w = pcar.S.W * .42, sp = Math.abs(drv.speed);
    const sf = drv.surf;
    if (drv.slip > 5 && sp > 5 && (sf === 'road' || sf === 'track' || sf === 'paved' || sf === 'runway')) for (const s of [-1, 1]) fx.emit('smoke', drv.x - fx0 * b + rx * w * s, drv.y + .3, drv.z - fz0 * b + rz * w * s, -drv.vx * .1, .8, -drv.vz * .1, 1);
    else if (sp > 8 && (sf === 'dirt' || sf === 'sand' || sf === 'grass')) fx.emit(sf === 'grass' ? 'grass' : 'dust', drv.x - fx0 * b, drv.y + .3, drv.z - fz0 * b, -drv.vx * .15, 1, -drv.vz * .15, 1, 1.5);
  }
  if (drv.nitroOn && Math.random() < .5) fx.emit('nitro', drv.x - Math.sin(drv.h) * pcar.S.L * .55, drv.y + .4, drv.z - Math.cos(drv.h) * pcar.S.L * .55, -Math.sin(drv.h) * 8, 0, -Math.cos(drv.h) * 8, 1, .3);
  // sicherer Ort
  safeT -= dt;
  if (safeT <= 0 && !drv.air && respawnT <= 0) { safeT = 1; const sf = drv.surf; if ((sf === 'road' || sf === 'track' || sf === 'paved' || sf === 'runway' || sf === 'dirt') && groundAt(drv.x, drv.z) > WATER + .5 && Math.hypot(drv.vx, drv.vz) > 1) { lastSafe.x = drv.x; lastSafe.z = drv.z; lastSafe.h = drv.h; } }
  engineUpdate(true, drv.speed, st.spd, i.thr, drv.air ? 0 : Math.max(0, drv.slip - 3) / 4, engKind(S.car), !!drv.nitroOn, drv.physicsActive?drv.dynamics.rpm:null);
}

/* ---------- Rennen ---------- */
let race = null;
const AIN = [{ n: 'Turbo-Tom', car: 'gt', paint: 'gruen', accent: 'schwarz', spoiler: 'gross' }, { n: 'Rasende Rosi', car: 'roadster', paint: 'pink', accent: 'weiss', spoiler: 'klein' }, { n: 'Kalle junior', car: 'muscle', paint: 'orange', accent: 'schwarz', spoiler: 'renn' }, { n: 'Flinke Fiona', car: 'elektro', paint: 'lila', accent: 'weiss' }, { n: 'Blitz-Ben', car: 'hyper', paint: 'gelb', accent: 'schwarz', spoiler: 'doppel' }];
function vmaxOf(r) {
  if (r.vmax) return r.vmax; const n = r.n, v = new Float32Array(n), w = i => r.closed ? (i + n) % n : clamp(i, 0, n - 1);
  for (let i = 0; i < n; i++) { const a = w(i - 3), b = w(i + 3), d = wrapA(Math.atan2(r.TX[b], r.TZ[b]) - Math.atan2(r.TX[a], r.TZ[a])), k = Math.abs(d) / 24; v[i] = Math.min(70, Math.sqrt(17 / Math.max(k, 1e-4))); }
  return (r.vmax = v);
}
function startRace(tr, def) {
  endRace(true); MS=null;clearMission(); navTo = null;
  const r = road(tr.road), s0 = nearestIdx(r, tr.at[0], tr.at[1]), D0 = r.D[s0], total = r.closed ? r.len * tr.laps : r.D[r.n - 1] - 6 - D0;
  race = { tr, r, s0, D0, def, t: -3.6, total, ais: [], fin: [], lastBeep: 4, me: { prog: 0, idx: s0 }, wrong: 0 };
  const boost = Math.min(5, (S.wins || 0) * .4), slot = (k) => { const back = 9 + Math.floor(k / 2) * 9, lat = (k % 2 ? 1 : -1) * tr.lane; const p = pathPos(r, D0 - back); return { x: p.x - p.tz * lat, z: p.z + p.tx * lat, h: Math.atan2(p.tx, p.tz), s: D0 - back, lat }; };
  const picks = [...AIN].sort((a, b) => (a.n.length * 7 + tr.id.length) % 5 - (b.n.length * 7 + tr.id.length) % 5).slice(0, 3);
  [0, 1, 3].forEach((k, j) => {
    const a = picks[j], sl = slot(k), car = makeCar(a.car, { rimstyle: 'stern', rimcolor: 'schwarz', ...a }, { lod: 'simple', shadow: true }); scene.add(car.root, car.shadow);
    race.ais.push({ ...a, car, s: sl.s, lane: sl.lat, laneT: sl.lat, v: 0, top: tr.ai[j] + boost, x: sl.x, z: sl.z, y: 0, h: sl.h, prog: sl.s - D0, speed: 0 });
  });
  const me = slot(2); placePlayer(me.x, me.z, me.h);
  // Start-/Zielbogen
  const fp = r.closed ? pathPos(r, D0) : pathPos(r, r.D[r.n - 1] - 6), g = new THREE.Group(), hw = r.w / 2 + 1.2;
  const pm = new THREE.MeshLambertMaterial({ color: 0x1d2340 }), bt = canvasTex(512, 64, (x, w, h) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); } x.fillStyle = '#ffc928'; x.fillRect(176, 4, 160, 56); x.fillStyle = '#1d2340'; x.font = '700 44px Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ZIEL', 256, 34); });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.6, 7, .6), pm); p.position.set(s * hw, 3.5, 0); p.castShadow = true; g.add(p); }
  const ban = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + .6, 1.6, .3), [pm, pm, pm, pm, new THREE.MeshLambertMaterial({ map: bt }), new THREE.MeshLambertMaterial({ map: bt })]); ban.position.y = 6.6; g.add(ban);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(r.w, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: bt, polygonOffset: true, polygonOffsetFactor: -6 })); line.position.y = .12; g.add(line);
  g.position.set(fp.x, fp.y, fp.z); g.rotation.y = Math.atan2(fp.tx, fp.tz); race.arch = g; scene.add(g);
  mode = 'race'; $('#count').textContent = ''; updGoal(); SFX.rev();
}
function endRace(silent) {
  if (!race) return; for (const a of race.ais) { scene.remove(a.car.root, a.car.shadow); disposeCar(a.car); } if (race.arch) scene.remove(race.arch);
  race = null; mode = mode === 'race' ? 'free' : mode; $('#raceInfo').textContent = ''; $('#count').textContent = ''; if (!silent) updGoal(); updGoal();
}
function trackIdx(r, x, z, i0) {
  let b = i0, bd = 1e12; for (let k = -24; k <= 24; k++) { const j = r.closed ? (i0 + k + r.n) % r.n : clamp(i0 + k, 0, r.n - 1), d = (r.X[j] - x) ** 2 + (r.Z[j] - z) ** 2; if (d < bd) { bd = d; b = j; } }
  if (bd > 50 * 50) { const j = nearestIdx(r, x, z); if ((r.X[j] - x) ** 2 + (r.Z[j] - z) ** 2 < bd) b = j; }
  return b;
}
function updateRace(dt) {
  const ra = race, r = ra.r, vm = vmaxOf(r);
  ra.t += dt;
  if (ra.t < 0) { const n = Math.ceil(-ra.t); if (n !== ra.lastBeep && n <= 3) { ra.lastBeep = n; $('#count').textContent = n; SFX.beep(); } }
  else if (ra.lastBeep !== 0) { ra.lastBeep = 0; $('#count').textContent = 'LOS!'; SFX.go(); setTimeout(() => { if ($('#count').textContent === 'LOS!') $('#count').textContent = ''; }, 900); }
  updatePlayer(dt, ra.t < 0 || ra.done);
  // Fortschritt Spieler
  const me = ra.me, j = trackIdx(r, drv.x, drv.z, me.idx);
  if (r.closed) { let dd = r.D[j] - r.D[me.idx]; if (dd < -r.len / 2) dd += r.len; if (dd > r.len / 2) dd -= r.len; me.prog += dd; } else me.prog = r.D[j] - ra.D0;
  me.idx = j;
  const tx = r.TX[j], tz = r.TZ[j], fwd = Math.sin(drv.h) * tx + Math.cos(drv.h) * tz;
  ra.wrong = fwd < -.3 && Math.abs(drv.speed) > 4 ? ra.wrong + dt : 0;
  // Gegner
  for (const a of ra.ais) {
    if (ra.t > 0) {
      const gap = a.prog - me.prog, band = ra.done ? .7 : gap > 30 ? .86 : gap > 10 ? .95 : gap < -60 ? 1.12 : gap < -25 ? 1.05 : 1;
      let vt = a.top * band; const p0 = pathPos(r, a.s), i0 = p0.i;
      for (let k = 1; k <= 14; k++) { const ii = r.closed ? (i0 + k * 2) % r.n : Math.min(r.n - 1, i0 + k * 2), dist = k * 8; vt = Math.min(vt, Math.sqrt(vm[ii] ** 2 + 2 * 15 * dist)); }
      vt = Math.min(vt, vm[i0]);
      if (!r.closed && a.prog >= ra.total) vt = 0;
      a.v += clamp(vt - a.v, -15 * dt, (11 + a.top * .12) * dt); a.s += a.v * dt; a.prog = a.s - ra.D0;
      // dem Spieler ausweichen
      const dx = drv.x - a.x, dz = drv.z - a.z, fx = Math.sin(a.h), fz = Math.cos(a.h), al = dx * fx + dz * fz, lat = -dx * fz + dz * fx;
      if (al > 0 && al < 10 && Math.abs(lat - a.lane) < 2.4) a.laneT = lat > 0 ? -ra.tr.lane : ra.tr.lane; else if (al < -8) a.laneT += (Math.sign(a.laneT || 1) * ra.tr.lane - a.laneT) * dt;
      a.lane += clamp(a.laneT - a.lane, -2.5 * dt, 2.5 * dt);
      if (a.prog >= ra.total && !a.done) { a.done = 1; ra.fin.push(a); }
    }
    const p = pathPos(r, a.s), pa = pathPos(r, a.s + 3), pb = pathPos(r, a.s - 3);
    a.x = p.x - p.tz * a.lane; a.z = p.z + p.tx * a.lane; a.y = p.y; a.h = Math.atan2(p.tx, p.tz); a.pitch = -Math.atan2(pa.y - pb.y, 6); a.speed = a.v;
    poseCar(a.car, a, dt, 0, 30); bump(a);
  }
  // Anzeige
  if (!ra.done) {
    const place = 1 + ra.ais.filter(a => a.prog > me.prog).length, lap = r.closed ? Math.min(ra.tr.laps, 1 + Math.floor(Math.max(0, me.prog) / r.len)) : 0;
    $('#raceInfo').textContent = ra.wrong > .8 ? 'Falsche Richtung!' : `Platz ${place} von 4${lap && ra.tr.laps > 1 ? ` · Runde ${lap} von ${ra.tr.laps}` : ''}`;
    if (me.prog >= ra.total && ra.t > 0) { ra.done = 1; finishRace(1 + ra.fin.length); }
  }
}
function finishRace(place) {
  const ra = race, rw = [12, 8, 5, 3][place - 1], def = ra.def; let n = rw;
  if (def) { n += def.reward; S.mission++; }
  if (place === 1) S.wins = (S.wins || 0) + 1;
  const old = S.best[ra.tr.id]; if (!old || place < old) S.best[ra.tr.id] = place;
  S.stars += n; save(); $('#raceInfo').textContent = ''; SFX.fan();
  fx.emit('confetti', drv.x, drv.y + 2, drv.z, drv.vx * .4, 7, drv.vz * .4, place === 1 ? 90 : 40, 4);
  const medal = ['Gold', 'Silber', 'Bronze', ''][place - 1];
  const txt = place === 1 ? `Sieg! Du bist Erster geworden und bekommst die Goldmedaille. Dafür gibt es ${n} Sterne!` : `Du bist ${place}. geworden${medal ? ` und bekommst die ${medal}medaille` : ''}. Dafür gibt es ${n} Sterne. ${place > 2 ? 'Tipp: In der Werkstatt kannst du deinen Motor verbessern.' : 'Fast hättest du gewonnen!'}`;
  setTimeout(() => dlg({ who: 'kalle', text: txt, btns: [['Nochmal fahren', 'race', () => startRace(ra.tr, null)], ['Frei fahren', 'go', () => { endRace(); if (def) setTimeout(showMission, 300); }], ['Werkstatt', 'ghost', openGarage]] }), 1200);
}

/* ---------- Karte ---------- */
const MAPW = expanded?2560:1280, MEXT = expanded?2500:1250, mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = profile.mobile?MAPW/2:MAPW;
const mu = x => (MEXT - x) / (2 * MEXT) * MAPW, mv = z => (MEXT - z) / (2 * MEXT) * MAPW;
async function buildMapBase() {
  const lo = document.createElement('canvas'), N = profile.mobile?(expanded?280:140):expanded?560:280; lo.width = lo.height = N; const lx = lo.getContext('2d'), img = lx.createImageData(N, N);
  for (let j = 0; j < N; j++) {if(!profile.disabled&&j%32===0)await nextFrame(); for (let i = 0; i < N; i++) {
    const x = MEXT - (i + .5) / N * 2 * MEXT, z = MEXT - (j + .5) / N * 2 * MEXT, h = Hb(x, z), k = (j * N + i) * 4;
    let c = [118, 196, 82]; const s = shoreDist(x, z);
    if (h < WATER) c = [64, 156, 222]; else if (s < 45) c = [236, 214, 152]; else if (h > 70) c = [240, 244, 248]; else if (h > 38) c = [160, 160, 150]; else { const f = 1 - h / 120; c = [118 * f, 196 * f + 8, 82 * f]; }
    if(h>=WATER&&s>=45&&h<79){const f=forestCover.at(x,z)*.85;if(f>0)c=c.map((v,k)=>lerp(v,[51,111,49][k],f));}
    img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
  }
  }
  lx.putImageData(img, 0, 0);
  const x = mapBase.getContext('2d'); x.imageSmoothingEnabled = true; x.setTransform(mapBase.width/MAPW,0,0,mapBase.height/MAPW,0,0); x.drawImage(lo, 0, 0, MAPW, MAPW);
  const sc = MAPW / (2 * MEXT);
  x.lineCap = x.lineJoin = 'round';
  for (const pass of [0, 1]) for (const r of ROADS) {
    if (r.kind === 'rail') { if (pass) { x.setLineDash([6, 5]); x.strokeStyle = '#6b5a4a'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i < r.n; i++) { const a = mu(r.X[i]), b = mv(r.Z[i]); i ? x.lineTo(a, b) : x.moveTo(a, b); } x.stroke(); x.setLineDash([]); } continue; }
    x.strokeStyle = pass ? ({ track: '#4a4d57', dirt: '#b08a5a', runway: '#8b8e93', gasse: '#9a948c' }[r.kind] || '#6c707c') : 'rgba(255,255,255,.85)'; x.lineWidth = Math.max(pass ? 2.5 : 4, r.w * sc + (pass ? 0 : 2));
    x.beginPath(); for (let i = 0; i < r.n; i++) { const a = mu(r.X[i]), b = mv(r.Z[i]); i ? x.lineTo(a, b) : x.moveTo(a, b); } if (r.closed) x.closePath(); x.stroke();
  }
  // Häuser als kleine Rechtecke
  for (const f of FOOT) {
    x.save(); x.translate(mu(f.x), mv(f.z)); x.rotate(f.ry); x.fillStyle = f.h > 20 ? '#a9adb5' : '#d9cfbf'; x.strokeStyle = 'rgba(80,70,60,.55)'; x.lineWidth = 1;
    x.fillRect(-f.w / 2 * sc, -f.d / 2 * sc, f.w * sc, f.d * sc); x.strokeRect(-f.w / 2 * sc, -f.d / 2 * sc, f.w * sc, f.d * sc); x.restore();
  }
}
function drawMini(tg) {
  const c = $('#mini'), x = c.getContext('2d'), Wd = c.width, sc = MAPW / (2 * MEXT), zoom = 1.6;
  x.save(); x.fillStyle = '#409cde'; x.fillRect(0, 0, Wd, Wd); x.translate(Wd / 2, Wd / 2); x.rotate(drv.h); x.scale(zoom, zoom);
  x.drawImage(mapBase, -mu(drv.x), -mv(drv.z),MAPW,MAPW);
  const P = (wx, wz) => [mu(wx) - mu(drv.x), mv(wz) - mv(drv.z)];
  drawRoute(x,navRoute(tg),P,3/zoom);
  for (const k in PLACES) { const p = PLACES[k], [a, b] = P(p.x, p.z); if (Math.abs(a) > 90 || Math.abs(b) > 90) continue; x.fillStyle = p.col; x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); x.stroke(); }
  const dots = race ? race.ais : (mode === 'free' ? [] : []); for (const o of dots) { const [a, b] = P(o.x, o.z); x.fillStyle = '#fff'; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); }
  if (thief) { const [a, b] = P(thief.x, thief.z); x.fillStyle = '#ff3b3b'; x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); }
  x.restore();
  if (tg) { // Ziel: am Rand, falls ausserhalb
    let a = (mu(tg.x) - mu(drv.x)) * zoom, b = (mv(tg.z) - mv(drv.z)) * zoom; const cs = Math.cos(drv.h), sn = Math.sin(drv.h); [a, b] = [a * cs - b * sn, a * sn + b * cs];
    const m = Wd / 2 - 9, d = Math.max(Math.abs(a), Math.abs(b)); if (d > m) { a *= m / d; b *= m / d; }
    x.fillStyle = '#ffd43b'; x.strokeStyle = '#1d2340'; x.lineWidth = 2.5; x.beginPath(); x.arc(Wd / 2 + a, Wd / 2 + b, 6 + Math.sin(performance.now() / 200) * 1.5, 0, 7); x.fill(); x.stroke();
  }
  x.fillStyle = '#ef3b36'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(Wd / 2, Wd / 2 - 9); x.lineTo(Wd / 2 + 6, Wd / 2 + 7); x.lineTo(Wd / 2, Wd / 2 + 3); x.lineTo(Wd / 2 - 6, Wd / 2 + 7); x.closePath(); x.fill(); x.stroke();
}
let mapOpen = false, mapZoom=1,mapX=MAPW/2,mapY=MAPW/2,mapDrag=null,mapMoved=false;
let routeCache=null, routeTarget=null,routeX=Infinity,routeZ=Infinity,routeAt=0;
function navRoute(tg){if(!tg||tg.moving||race||MS&&['collect','slalom','jump','school','chase'].includes(MS.d.type)){routeCache=null;routeTarget=null;return null;}const now=performance.now();if(!routeTarget||routeTarget.x!==tg.x||routeTarget.z!==tg.z||Math.hypot(drv.x-routeX,drv.z-routeZ)>25&&now-routeAt>650){routeTarget={x:tg.x,z:tg.z};routeX=drv.x;routeZ=drv.z;routeAt=now;routeCache=findRoute(ROADS,JUNC,posAt,drv,tg);}return routeCache;}
function drawRoute(ctx,route,project,width){if(!route?.points.length)return;ctx.save();ctx.strokeStyle='#fff';ctx.lineWidth=width+3;ctx.lineJoin=ctx.lineCap='round';ctx.beginPath();route.points.forEach((p,i)=>{const [x,y]=project(p.x,p.z);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();ctx.strokeStyle='#e9a900';ctx.lineWidth=width;ctx.stroke();ctx.restore();}
function zoomMap(v){mapZoom=Math.max(1,Math.min(6,v));mapX=clampMap(mapX,mapZoom,MAPW);mapY=clampMap(mapY,mapZoom,MAPW);renderMap();}

function toggleMap(force) {
  mapOpen = force !== undefined ? force : !mapOpen; $('#map').hidden = !mapOpen; paused = mapOpen || !$('#dlg').hidden;
  if (!mapOpen) return; SFX.click();renderMap();
}
function renderMap(){if(!mapOpen)return;
  const c = $('#mapC'), s = Math.max(180,Math.min(innerWidth - 40, innerHeight - 230, 760)); c.style.width = c.style.height = s + 'px'; c.width = c.height = Math.round(s * Math.min(2, devicePixelRatio || 1));
  const x = c.getContext('2d'), k = c.width / MAPW * mapZoom; x.setTransform(k, 0, 0, k, c.width/2-mapX*k, c.height/2-mapY*k); x.drawImage(mapBase, 0, 0,MAPW,MAPW);
  const tg = target(),route=navRoute(tg);drawRoute(x,route,(a,b)=>[mu(a),mv(b)],7/mapZoom);$('#mapDistance').textContent=route?'Route: '+(route.distance/1000).toFixed(1)+' km':'';
  for (const id in PLACES) { const p = PLACES[id], a = mu(p.x), b = mv(p.z), tgt = tg === p || navTo === p; x.fillStyle = p.col; x.strokeStyle = tgt ? '#ffd43b' : '#fff'; x.lineWidth = tgt ? 6 : 3; x.beginPath(); x.arc(a, b, tgt ? 13 : 9, 0, 7); x.fill(); x.stroke(); if (mapZoom<2&&Math.abs(p.x) < 440 && Math.abs(p.z) < 440 && id !== 'werkstatt' && id !== 'bahnhof' && !tgt) continue; x.font = `600 ${22/Math.sqrt(mapZoom)}px sans-serif`; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = 'rgba(255,255,255,.9)'; x.strokeText(p.name, a, b - 16); x.fillStyle = '#1d2340'; x.fillText(p.name, a, b - 16); }
  if(tg&&!Object.values(PLACES).includes(tg)){x.fillStyle='#ffd43b';x.strokeStyle='#fff';x.lineWidth=3/mapZoom;x.beginPath();x.arc(mu(tg.x),mv(tg.z),10/mapZoom,0,7);x.fill();x.stroke();}
  x.save(); x.translate(mu(drv.x), mv(drv.z)); x.rotate(Math.atan2(-Math.sin(drv.h), -Math.cos(drv.h)) + Math.PI / 2); x.fillStyle = '#ef3b36'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(16, 0); x.lineTo(-10, -11); x.lineTo(-5, 0); x.lineTo(-10, 11); x.closePath(); x.fill(); x.stroke(); x.restore();
  $('#mapPlaces').innerHTML = Object.values(PLACES).map(p => `<button class="chip${navTo === p ? ' on' : ''}" data-p="${p.id}"><i style="background:${p.col}"></i>${p.name}</button>`).join('');
  $('#mapNote').textContent = MS ? 'Du hast gerade einen Auftrag. Das Navi zeigt dir den Weg dorthin.' : 'Ort oder Strasse wählen, Karte ziehen oder zoomen.';
}
$('#mapPlaces').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; const p = PLACES[b.dataset.p]; if (MS) { toast('Erst den Auftrag fertig machen!'); return; } navTo = navTo === p ? null : p; updGoal(); toggleMap(false); if (navTo) toast('Navi: ' + p.name); });
const mapCanvas=$('#mapC');
mapCanvas.addEventListener('pointerdown',e=>{mapMoved=false;mapDrag={x:e.clientX,y:e.clientY,cx:mapX,cy:mapY};mapCanvas.setPointerCapture?.(e.pointerId);});
mapCanvas.addEventListener('pointermove',e=>{if(!mapDrag)return;const dx=e.clientX-mapDrag.x,dy=e.clientY-mapDrag.y;if(Math.hypot(dx,dy)<4&&!mapMoved)return;mapMoved=true;const k=MAPW/(mapCanvas.getBoundingClientRect().width*mapZoom);mapX=clampMap(mapDrag.cx-dx*k,mapZoom,MAPW);mapY=clampMap(mapDrag.cy-dy*k,mapZoom,MAPW);renderMap();});
for(const ev of ['pointerup','pointercancel'])mapCanvas.addEventListener(ev,()=>{mapDrag=null;});
mapCanvas.addEventListener('wheel',e=>{e.preventDefault();zoomMap(mapZoom*(e.deltaY<0?1.2:1/1.2));},{passive:false});
$('#mapPlus').onclick=()=>zoomMap(mapZoom*1.5);$('#mapMinus').onclick=()=>zoomMap(mapZoom/1.5);$('#mapCenter').onclick=()=>{mapX=mu(drv.x);mapY=mv(drv.z);zoomMap(Math.max(2,mapZoom));};
mapCanvas.addEventListener('click',e=>{if(MS||mapMoved)return;const rc=mapCanvas.getBoundingClientRect(),u=mapX+((e.clientX-rc.left)/rc.width-.5)*MAPW/mapZoom,v=mapY+((e.clientY-rc.top)/rc.height-.5)*MAPW/mapZoom;let best=null,bd=48/mapZoom;for(const p of Object.values(PLACES)){const d=Math.hypot(mu(p.x)-u,mv(p.z)-v);if(d<bd){bd=d;best=p;}}if(!best){const wx=MEXT-u/MAPW*2*MEXT,wz=MEXT-v/MAPW*2*MEXT,p=snapRoad(ROADS,wx,wz);if(p&&Math.hypot(wx-p.x,wz-p.z)<Math.max(18,65/mapZoom))best={x:p.x,z:p.z,name:'Kartenpunkt'};}if(best){navTo=best;updGoal();toggleMap(false);toast('Navi: '+best.name);}});
$('#mapClose').onclick = () => toggleMap(false);
$('#mapRescue').onclick = () => { toggleMap(false); if (race) return; rescue(); };
$('#mapHome').onclick = () => { toggleMap(false); if (race) endRace(); fade(() => { const w = PLACES.werkstatt; placePlayer(w.x, w.z - 8, Math.PI); awayFromGarage = false; }); };

/* ---------- Werkstatt ---------- */
let gScene, gCam, gCar = null, gAng = .8, gView = 'front', drag = null, cat = 'car', cur = {}, gp = { a: .8, y: 2.6, r: 8.6, ty: .75, tx: 0, tz: 0 }, gIdle = 0, gLift = 0, gLiftTarget = 0, gLiftRig=null, gTech=null, gTilt=0, gZoom=1, gTest=0;
const VIEWS = { front: { a: .75, y: 2.4, r: 8.4, ty: .7 }, side: { a: Math.PI / 2, y: 1.5, r: 7.4, ty: .65 }, rear: { a: Math.PI - .65, y: 2.3, r: 8, ty: .8 }, wheel: { a: 1.05, y: .9, r: 5, ty: .4, tx: .6, tz: 1 }, top: { a: .55, y: 7, r: 5.8, ty: .3 }, low: { a: .6, y: .45, r: 7.6, ty: .45 } };
function buildGarage() {
  gScene = new THREE.Scene(); gScene.background = new THREE.Color(0x1d2547); gScene.fog = new THREE.Fog(0x1d2547, 22, 48);
  try { if (pmrem) gScene.environment = pmrem.fromScene(new RoomEnvironment(R), .04).texture; } catch (e) { }
  gCam = new THREE.PerspectiveCamera(40, 1, .3, 120);
  gScene.add(new THREE.HemisphereLight(0xffffff, 0x2a3355, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(5, 11, 7); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 2, far: 30 }); key.shadow.bias = -.0005; gScene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc5ff, 1.1); rim.position.set(-8, 5, -6); gScene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2b3560, roughness: .5, metalness: .15 })); floor.receiveShadow = true; gScene.add(floor);
  gLiftRig=new WorkshopLift(gScene);
  const floorTile=new THREE.MeshStandardMaterial({color:0x38475b,roughness:.75});
  const tileGeo=new THREE.BoxGeometry(1,.025,1);for(const x of [-7,-6,6,7])for(let z=-6;z<=6;z++){const tile=new THREE.Mesh(tileGeo,floorTile);tile.position.set(x,.014,z);gScene.add(tile);}
  const cabinetMat=new THREE.MeshStandardMaterial({color:0xa82e35,metalness:.25,roughness:.5}), workMat=new THREE.MeshStandardMaterial({color:0x778596,roughness:.55});
  for(const x of [-7,7]){const cabinet=new THREE.Mesh(new THREE.BoxGeometry(2.8,1.05,.85),cabinetMat);cabinet.position.set(x,.55,-5.8);gScene.add(cabinet);for(let i=0;i<4;i++){const drawer=new THREE.Mesh(new THREE.BoxGeometry(2.4,.035,.08),workMat);drawer.position.set(x,.25+i*.22,-5.34);gScene.add(drawer);}const top=new THREE.Mesh(new THREE.BoxGeometry(3.1,.12,1.0),workMat);top.position.set(x,1.12,-5.8);gScene.add(top);}
  // Rückwand mit Leuchtschrift, Werkzeugwand, Reifen, Hebebühne
  const wallM = new THREE.MeshStandardMaterial({ color: 0x313c6b, roughness: .8 });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 10, 48, 1, true, Math.PI * .6, Math.PI * .8), wallM); wall.position.y = 5; wall.material.side = THREE.BackSide; gScene.add(wall);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 192, (x, w, h) => { x.fillStyle = '#1d2340'; x.fillRect(0, 0, w, h); x.shadowColor = '#ffc928'; x.shadowBlur = 24; x.fillStyle = '#ffd84d'; x.font = '700 120px Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TURBO-WERKSTATT', w / 2, h / 2 + 6); }) }));
  sign.position.set(0, 6.4, -16.4); gScene.add(sign);
  const tools = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshLambertMaterial({ map: canvasTex(512, 256, (x, w, h) => { x.fillStyle = '#5c6a9e'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 24; i++) for (let j = 0; j < 12; j++) x.fillRect(10 + i * 21, 10 + j * 21, 4, 4); x.fillStyle = '#e8ecf5'; for (let i = 0; i < 7; i++) { x.save(); x.translate(50 + i * 66, 128); x.fillRect(-7, -70, 14, 110); x.beginPath(); x.arc(0, -78, 20, 0, 7); x.fill(); x.restore(); } }) }));
  tools.position.set(-9.8, 3, -13.1); tools.rotation.y = .62; gScene.add(tools);
  const tire = new THREE.TorusGeometry(.55, .25, 10, 20).rotateX(Math.PI / 2), tm = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: .9 });
  for (const [x, z] of [[9.5, -12], [11, -10.4]]) for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(tire, tm); m.position.set(x, .25 + i * .5, z); m.castShadow = true; gScene.add(m); }
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(.35, 4.5, .35), new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: .5 })); post.position.set(14 + s * 2.2, 2.25, -6); gScene.add(post); }
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, .7), new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: .4, metalness: .3 })); box.position.set(-12, .55, -8); box.rotation.y = .9; gScene.add(box);
}
function applyDirt(car, dirt = 0) { if (!car) return; const d = dirtValue(dirt); if(car.appliedDirt===d)return;car.appliedDirt=d; for (const m of car.paintMats || []) { if (!m || !m.color) continue; if (!m.userData.baseColor) m.userData.baseColor = m.color.clone(); m.color.copy(m.userData.baseColor).multiplyScalar(1 - d * .28); if ('roughness' in m) { if (m.userData.baseRoughness === undefined) m.userData.baseRoughness = m.roughness || 0; m.roughness = Math.min(1, m.userData.baseRoughness + d * .35); } } }
function garageSnapshot(){return ownedSnapshot(cur,S.name,owned,LOOK_KEYS);}
function loadGarageSlot(i){const raw=S.garageSlots[i];if(!raw)return;const slot=readSlot({...raw,look:{...DEF_LOOK,...raw.look}},owned,LOOK_KEYS);if(!slot){toast('Dieser Umbau enthält nicht freigeschaltete Teile.');return;}cur={...slot.look,car:slot.car,engine:slot.engine,nitro:slot.nitro,tire:slot.tire,horn:slot.horn};S.name=slot.name;$('#carName').value=S.name;commit();rebuildPreview();renderGarage();toast('Garage-Slot geladen.');}
function saveGarageSlot(i){if(!Number.isInteger(i)||i<0||i>=4)return;const snap=garageSnapshot();if(!snap){toast('Kaufe zuerst die ausgewählten Teile.');return;}const go=()=>{S.garageSlots[i]=snap;save();renderGarage();toast('Umbau gespeichert.');};if(S.garageSlots[i])dlg({who:'otto',text:'Diesen gespeicherten Umbau ersetzen?',btns:[['Ersetzen','go',go],['Behalten','ghost',null]]});else go();}
function showDyno() { const st2 = statsOf({ car: cur.car, engine: cur.engine, tire: cur.tire, spoiler: cur.spoiler, nitro: cur.nitro, wheelsize: cur.wheelsize, suspension: cur.suspension }); const result=simulateTest(Driver,st2,gCar?.mounts||[],KMH); const bands = [['Höchsttempo', Math.round(st2.spd * KMH) + ' km/h', clamp(st2.spd / 62, 0, 1)], ['Beschleunigung', Math.round(st2.acc * 4) + ' Punkte', clamp(st2.acc / 36, 0, 1)], ['Kurvenhalt', Math.round(st2.turn * 40) + ' %', clamp(st2.turn / 3.9, 0, 1)], ['Gelände', Math.round((st2.off + .3) / 1.3 * 100) + ' %', clamp((st2.off + .3) / 1.3, 0, 1)], ['Bodenfreiheit', Math.round(st2.clearance * 100) + ' cm', clamp(st2.clearance / .5, 0, 1)]]; sheet('Leistungsprüfstand', `<p class="lead">Prüfstand für <b>${find(CARS, cur.car).name}</b>. So verändert deine aktuelle Abstimmung das Auto.</p><p>Simulierter Test auf trockener, ebener Strasse ohne Ladung: <b>0–50 km/h: ${result.accel===null?"nicht erreicht":num(result.accel)+" s"}</b> · Bremsweg ab 50 km/h: <b>${result.brake===null?"–":num(result.brake)+" m"}</b>. Spielphysik, keine Herstellerwerte.</p><div class="races">${bands.map(([l, t, v]) => `<div class="race"><div style="flex:1"><b>${l}</b><div class="bar"><i style="width:${Math.round(v * 100)}%"></i></div><small>${t}</small></div></div>`).join('')}</div><div class="gx-tech"><div class="pill"><b>Motor</b><small>${find(ENGINES, cur.engine).name}</small></div><div class="pill"><b>Nitro</b><small>${find(NITROS, cur.nitro).name}</small></div><div class="pill"><b>Fahrwerk</b><small>${find(SUSPENSIONS, cur.suspension).name}</small></div><div class="pill"><b>Räder</b><small>${find(WHEELSIZES, cur.wheelsize).name}</small></div></div>`); }
function renderGarageExtras(){const dirt=Math.round(dirtValue(S.dirt)*100),slots=Array.from({length:4},(_,i)=>S.garageSlots[i]);const technical=gCar&&!gCar.S.utility&&!gCar.S.formula;const controls=technical?['hood','doors','trunk'].map((k,i)=>`<button class="btn small ghost" data-gx="${k}" aria-pressed="${!!gTech?.target[k]}">${['Motorhaube','Türen','Kofferraum'][i]}</button>`).join(''):gCar?.extras.equipment?'<button class="btn small ghost" data-gx="equipment">Aufbau bedienen</button>':'<small>Rennwagen: freie Fahrzeugansicht</small>';
 $('#garageExtras').innerHTML=`<div class="gx-card"><div class="gx-head"><b>Hebebühne & Kamera</b></div><div class="gx-row"><button class="btn small ghost" data-gx="lift">${gLiftTarget>1?'Senken':'Heben'}</button><button class="btn small ghost" data-gx="zoomout">− Zoom</button><button class="btn small ghost" data-gx="zoomin">+ Zoom</button><button class="btn small ghost" data-gx="camera">Kamera zurück</button></div><small>Ziehe das Bild waagrecht oder senkrecht, um das Auto von allen Seiten zu sehen.</small></div><div class="gx-card"><div class="gx-head"><b>Technik entdecken</b></div><div class="gx-row">${controls}</div><small>Technikansicht: vereinfachtes Modell der Fahrzeugteile.</small></div><div class="gx-card"><div class="gx-head"><b>Fahrzeugpflege & Prüfstand</b></div><div class="gx-dirt"><div class="bar"><i style="width:${dirt}%"></i></div><span>${dirt}% Schmutz</span></div><div class="gx-row"><button class="btn small ghost" data-gx="wash">Waschen</button><button class="btn small ghost" data-gx="dyno">Fahrwerte</button><button class="btn small ghost" data-gx="test">Motor / Rollen-Test</button></div></div><div class="gx-card"><div class="gx-head"><b>Meine Sammlung</b><small>4 Umbauten</small></div>${slots.map((slot,i)=>`<div class="gx-slot"><div><b>Slot ${i+1}</b><small>${slot?htmlText(find(CARS,slot.car).name)+' · '+htmlText(slot.name):'leer'}</small></div><div class="gx-slot-row"><button class="btn small ghost" data-gx="save" data-slot="${i}">Speichern</button><button class="btn small ${slot?'go':'ghost'}" data-gx="load" data-slot="${i}" ${slot?'':'disabled'}>Laden</button></div></div>`).join('')}</div>`;}
function rebuildPreview(){gTech?.dispose();gTech=null;gTest=0; if(gCar){gScene.remove(gCar.root,gCar.shadow);disposeCar(gCar);}gCar=makeCar(cur.car,cur,{lod:'full',plate:plate()});gLiftRig.configure(gCar);gCar.root.position.y=gLiftRig.deck+gLift;gCar.root.traverse(o=>{if(o.isMesh)o.castShadow=true;});applyDirt(gCar,S.dirt);gScene.add(gCar.root);}
const fromSave = () => Object.assign({ car: S.car, engine: S.engine, nitro: S.nitro, tire: S.tire, horn: S.horn }, look(S.car));
function commit() {
  if (owned('car', cur.car)) { S.car = cur.car; const L = look(cur.car); for (const k of LOOK_KEYS) if (owned(k, cur[k])) L[k] = cur[k]; L.number = cur.number; S.looks[cur.car] = L; }
  for (const k of ['engine', 'nitro', 'tire', 'horn']) if (owned(k, cur[k])) S[k] = cur[k];
  save();
}
function swatch(c, it) {
  if (c === 'paint' || c === 'accent' || c === 'rimcolor') { if (it.id === 'gleich') return '<span class="sw" style="background:conic-gradient(#e0262b,#1f5fe0,#ffc928,#e0262b)"></span>'; const h = hex6(it.hex), f = it.fin || (it.chrome ? 'chrome' : ''); const bg = f === 'chrome' || it.chrome ? 'linear-gradient(135deg,#fff,#9aa3ad 45%,#fff 55%,#7d858f)' : f === 'metal' ? `linear-gradient(135deg,${h},#ffffff88 45%,${h} 60%)` : f === 'pearl' ? `linear-gradient(135deg,${h},#ffd6f5 50%,${h})` : h; return `<span class="sw${f === 'matte' ? ' matte' : ''}" style="background:${bg}"></span>`; }
  if (c === 'neon') return it.hex ? `<span class="sw" style="background:${it.rainbow ? 'conic-gradient(red,orange,yellow,lime,cyan,blue,magenta,red)' : hex6(it.hex)};box-shadow:0 0 12px ${hex6(it.hex)}"></span>` : '<span class="sw" style="background:#d5dbee"></span>';
  if (c === 'car') { const s = statsOf({ car: it.id, engine: 'm1', tire: 'strasse', spoiler: 'kein', nitro: 'kein' }); return `<span class="ic">${Math.round(s.spd * KMH)} km/h</span>`; }
  if (c === 'engine') return `<span class="ic">+${Math.round(it.spd * 100)} %</span>`;
  if (c === 'wheelsize') return `<span class="ic">${Math.round((it.scale - 1) * 100)} %</span>`;
  if (c === 'suspension') return `<span class="ic">${Math.round((it.lift || 0) * 100)} cm</span>`;
  if (c === 'nitro') return `<span class="ic">${it.t ? num(it.t) + ' s' : '–'}</span>`;
  return '';
}
function renderGarage() {
  $('#gStars').textContent = S.stars; $('#model').textContent = find(CARS, cur.car).name;
  const st2 = statsOf({ car: cur.car, engine: cur.engine, tire: cur.tire, spoiler: cur.spoiler, nitro: cur.nitro, wheelsize: cur.wheelsize, suspension: cur.suspension });
  const rows = [['Tempo', st2.spd / 62, Math.round(st2.spd * KMH) + ' km/h'], ['Beschleunigung', st2.acc / 36], ['Lenkung', st2.turn / 3.9], ['Gelände', (st2.off + .3) / 1.3], ['Bodenfreiheit', st2.clearance / .5, Math.round(st2.clearance * 100) + ' cm']];
  $('#stats').innerHTML = rows.map(([l, v, t]) => `<span>${l}</span><div class="bar"><i style="width:${Math.round(clamp(v, 0, 1) * 100)}%"></i></div><small>${t || ''}</small>`).join('');
  $('#tabs').innerHTML = CATS.filter(c=>!utilityOf(cur.car)||!['spoiler','decal','nitro'].includes(c.id)).map(c => `<button class="tab${c.id === cat ? ' on' : ''}" data-c="${c.id}">${c.label}</button>`).join('') + `<button class="tab${cat==='service'?' on':''}" data-c="service">Service</button>`;
  const service=cat==='service';$('#items').hidden=service;$('#buy').hidden=service;$('#garageExtras').hidden=!service;if(service){renderGarageExtras();return;}
  const C = CATS.find(c => c.id === cat);
  $('#items').innerHTML = C.list.map(it => { const o = owned(cat, it.id), sel = cur[cat] === it.id; return `<button class="item${sel ? ' sel' : ''}${o ? '' : ' locked'}" data-i="${it.id}">${swatch(cat, it)}<span class="nm">${it.name}</span><span class="pr">${o ? (sel ? 'Ausgewählt' : 'Gehört dir') : '★ ' + it.price}</span></button>`; }).join('');
  const it = find(C.list, cur[cat]), o = owned(cat, it.id);
  const desc = it.desc || (cat === 'paint' ? `Lackiere dein Auto in ${it.name}${it.fin === 'metal' ? '. Der Lack glitzert in der Sonne' : it.fin === 'matte' ? '. Matt, ganz ohne Glanz' : it.fin === 'pearl' ? '. Der Lack schimmert in vielen Farben' : ''}.` : cat === 'rimcolor' ? `Felgen in ${it.name}.` : '');
  let h = `<div class="bd"><b>${it.name}</b><p>${desc}</p></div>`;
  h += o ? '<div class="ok">✓ Gehört dir</div>' : (S.fines || 0) >= 10 ? `<div class="need">Zu viele Strafpunkte (${S.fines})! Erst mit Sozialdienst abarbeiten.</div>` : S.stars >= it.price ? `<button class="btn go" id="bBuy">Kaufen für ★ ${it.price}</button>` : `<div class="need">Dir fehlen noch ★ ${it.price - S.stars}</div>`;
  if (cat === 'decal' && (cur.decal === 'nummer' || cur.decal === 'rennlook')) h += `<div class="num">Nummer <button data-n="-1" aria-label="kleiner">−</button><b>${cur.number}</b><button data-n="1" aria-label="grösser">+</button></div>`;
  $('#buy').innerHTML = h;
}

function setView(v) { gView = v; gIdle = 0; gUser = false;gTilt=0;gZoom=1; }
$('#tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (!b) return; SFX.click(); cat = b.dataset.c; setView(CATS.find(c => c.id === cat)?.view||'front'); renderGarage(); $('#items').scrollTop = 0; $('#tabs .on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); });
$('#items').addEventListener('click', e => {
  const b = e.target.closest('.item'); if (!b) return; ensureAudio(); const id = b.dataset.i;
  if (cat === 'car') { cur.car = id; Object.assign(cur, look(id)); } else cur[cat] = id;
  commit(); if (cat === 'horn') playHorn(id); else if (cat === 'engine' || cat === 'car' || cat === 'nitro') SFX.rev(); else SFX.click();
  rebuildPreview(); renderGarage();
});
$('#buy').addEventListener('click', e => {
  if (e.target.id === 'bBuy') { const it = find(LISTS[cat], cur[cat]); if (owned(cat, it.id) || S.stars < it.price || (S.fines || 0) >= 10) return; S.stars -= it.price; S.own[cat].push(it.id); commit(); SFX.buy(); toast(`Neu: ${it.name}!`); S.fact++; save(); showFact(); rebuildPreview(); renderGarage(); return; }
  const n = e.target.closest('[data-n]'); if (n) { cur.number = ((cur.number - 1 + (+n.dataset.n)) % 99 + 99) % 99 + 1; commit(); rebuildPreview(); renderGarage(); }
});
$('#garageExtras').addEventListener('click', e => {
  const b = e.target.closest('[data-gx]'); if (!b) return; ensureAudio();
  const a = b.dataset.gx, i = +b.dataset.slot;
  if (a === 'lift') { gLiftTarget = gLiftTarget > 1 ? 0 : 2.1; renderGarageExtras(); SFX.click(); }
  else if(a==='zoomin'||a==='zoomout'){gZoom=clamp(gZoom*(a==='zoomin'?.85:1.18),.72,1.75);gUser=true;}
  else if(a==='camera'){setView('front');}
  else if(['hood','doors','trunk'].includes(a)&&gCar&&!gCar.S.formula&&!gCar.S.utility){if(!gTech)gTech=new ServiceCutaway(gCar,find(PAINTS,cur.paint).hex);gTech.toggle(a);renderGarageExtras();}
  else if(a==='equipment'&&gCar?.extras.equipment){toggleEquipment(gCar);}
  else if(a==='test'){gTest=3;SFX.rev();toast('Rollen-Test: Vorschau, keine echte Messung.');}
  else if (a === 'wash') { S.dirt = 0; save(); applyDirt(gCar, 0); applyDirt(pcar, 0); renderGarage(); toast('Alles wieder sauber!'); SFX.buy(); }
  else if (a === 'dyno') { SFX.click(); showDyno(); }
  else if (a === 'save') { SFX.buy(); saveGarageSlot(i); }
  else if (a === 'load') { SFX.click(); loadGarageSlot(i); }
});
$('#carName').addEventListener('input', e => { S.name = cleanName(e.target.value); save(); if(cat==='service')renderGarageExtras(); });
$('#carName').addEventListener('change', () => rebuildPreview());
function showFact() { $('#factTxt').textContent = FACTS[S.fact % FACTS.length]; }
let mode = 'garage';
function openGarage() {
  closeJobBoard();endRace(true); if(MS?.d.type==='job'){MS=null;clearMission();updGoal();toast('Berufsauftrag beendet.');} if (MS && MS.d.type === 'chase') { MS = null; clearMission(); }
  mode = 'garage'; paused = false; toggleMap(false); $('#dlg').hidden = true; $('#sheet').hidden = true; $('#hud').hidden = true; $('#garage').hidden = false;
  cur = fromSave(); cat = 'car'; gLift = gLiftTarget = 0;gLiftRig.update(0); setView('front'); $('#carName').value = S.name; S.fact++; save(); showFact(); rebuildPreview(); renderGarage(); silence(); sirenOn = false; resize();
}
function leaveGarage() {gTech?.dispose();gTech=null;if(gCar){gScene.remove(gCar.root,gCar.shadow);disposeCar(gCar);gCar=null;}gTest=0; jobBoardOpen=false; $('#garage').hidden = true; $('#hud').hidden = false; $('#sheet').hidden = true; rebuildPlayer(); mode = 'free'; resize(); }
$('#bDrive').addEventListener('click', () => { ensureAudio(); leaveGarage(); const w = PLACES.werkstatt.spawn; placePlayer(w.x, w.z, w.h); awayFromGarage = false; updGoal(); if (!MS) setTimeout(showMission, 450); });
$('#bRace').addEventListener('click', () => { ensureAudio(); SFX.click(); showRaces(); });
$('#bGarage').addEventListener('click', () => { SFX.click(); openGarage(); });
$('#bMap').addEventListener('click', () => toggleMap());
$('#bMission').addEventListener('click', () => {
  SFX.click();
  if (race) { dlg({ who: 'kalle', text: 'Möchtest du das Rennen wirklich aufgeben?', btns: [['Weiterfahren', 'go', null], ['Aufgeben', 'ghost', () => { const d = race.def; endRace(); if (d) { MS = { d, step: 0, got: 0, gate: 0 }; updGoal(); } }]] }); return; }
  if(MS?.d.type==='job'){showActiveJob();return;}
  if (MS) { const d = MS.d; dlg({ who: d.who, text: d.text, btns: [['Weiter', 'go', null], ['Auftrag abbrechen', 'ghost', () => { MS = null; clearMission(); updGoal(); }]] }); } else showMission();
});
const sndLabel = () => { $('#bSound').textContent = S.sound ? 'Ton an' : 'Ton aus'; }; sndLabel();
$('#bSound').addEventListener('click', () => { S.sound = S.sound ? 0 : 1; save(); sndLabel(); ensureAudio(); setVolume(S.sound ? S.vol : 0); });
canvas.addEventListener('pointerdown', e => { if (mode === 'garage') { drag = { x: e.clientX, y:e.clientY, a: gAng, tilt:gTilt }; try { canvas.setPointerCapture(e.pointerId); } catch (_) { } } });
canvas.addEventListener('pointermove', e => { if (drag) { gAng = drag.a - (e.clientX - drag.x) * .01;gTilt=clamp(drag.tilt+(e.clientY-drag.y)*.008,-.35,1.0); gIdle = 0; gUser = true; } });
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { drag = null; });
let gUser = false;
function updGarage(dt) {
  const v = VIEWS[gView] || VIEWS.front, scale=gCar?.S.utility?Math.max(1,gCar.S.L/4.4):1, k = 1 - Math.exp(-dt * 4), port = gCam.aspect < 1;
  gIdle += dt;
  if (!drag) { if (!gUser&&gIdle > 4 && (gView === 'front' || gView === 'top' || gView === 'low')) gAng += dt * .25; else if (!gUser) gAng += wrapA(v.a - gAng) * k; }
  gp.y += (Math.max(.55,(v.y+gTilt*5)*scale)-gp.y)*k; gp.r += (v.r * scale * gZoom * (port ? 1.5 : 1) - gp.r) * k; gp.ty += (v.ty * scale - gp.ty) * k; gp.tx += ((v.tx || 0) - gp.tx) * k; gp.tz += ((v.tz || 0) - gp.tz) * k;
  gLift += (gLiftTarget - gLift) * Math.min(1, dt * 4);gLiftRig.update(gLift);if(gCar){gCar.root.position.y=gLiftRig.deck+gLift;gTech?.update(dt);updateEquipment(gCar,dt);if(gTest>0){gTest=Math.max(0,gTest-dt);for(const w of gCar.wheels)w.rotation.x+=dt*8*w.userData.side;}}
  gCam.position.set(Math.sin(gAng) * gp.r, gp.y + gLift * .75, Math.cos(gAng) * gp.r); gCam.lookAt(gp.tx, gp.ty + gLift * .85, gp.tz);
  if (gCar && gCar.extras.neon && gCar.extras.neon.rainbow) gCar.extras.neon.m.material.color.setHSL((performance.now() / 2500) % 1, 1, .55);
}

/* ---------- Bögen: Rennen und Eltern-Ecke ---------- */
function sheet(title, html) { $('#shTitle').textContent = title; $('#shBody').innerHTML = html; $('#sheet').hidden = false; }
$('#shClose').onclick = () => { SFX.click(); closeJobBoard(); $('#sheet').hidden = true; };
function showRaces() {
  const medal = p => p ? `<span class="medal m${p}">${['', 'Gold', 'Silber', 'Bronze', '4.'][p]}</span>` : '<span class="medal">noch keine</span>';
  sheet('Rennen', `<p class="lead">Wähle ein Rennen. Für jeden Platz gibt es Sterne, für den Sieg die meisten!</p><div class="races">${TRACKS.map(t => `<div class="race"><div><b>${t.name}</b><p>${t.desc}</p>${medal(S.best[t.id])}</div><button class="btn race" data-t="${t.id}">Starten</button></div>`).join('')}</div>`);
}
$('#shBody').addEventListener('click', e => {
  const j=e.target.closest('[data-job]');if(j){const job=jobOf(j.dataset.job);if(job)selectJob(job);return;}
  if(e.target.id==='jobsGarage'){closeJobBoard();openGarage();showJobs();return;}
  if(e.target.id==='jobsRace'){closeJobBoard();const go=()=>{openGarage();showRaces();};if(MS)dlg({who:'kalle',text:'Möchtest du den aktuellen Auftrag verlassen und ein Rennen wählen?',btns:[['Rennen','go',go],['Zurück','ghost',showJobs]]});else go();return;}
  const t = e.target.closest('[data-t]'); if (t) { const tr = TRACKS.find(x => x.id === t.dataset.t); $('#sheet').hidden = true; leaveGarage(); startRace(tr, null); return; }
  const g = e.target.closest('[data-gfx]'); if (g) { const old = S.gfx; S.gfx = g.dataset.gfx; save(); qName = S.gfx === 'auto' ? automaticQuality : S.gfx; prScale = 1; applyQuality(); showParents(); if(!profile.mobile&&(old === 'hoch') !== (S.gfx === 'hoch')) toast('Kantenglättung ändert sich beim nächsten Start'); else if(profile.mobile)toast('Geometrieprofil wird beim nächsten Start aktualisiert.'); return; }
  const p = e.target.closest('[data-pause]'); if (p) { S.pause = +p.dataset.pause; playT = 0; save(); showParents(); return; }
  if (e.target.id === 'pMusic') { S.music = S.music ? 0 : 1; save(); ensureAudio(); setMusic(!!S.music); showParents(); return; }
  if (e.target.id === 'pReset') { const a = 3 + Math.floor(Math.random() * 7), b = 3 + Math.floor(Math.random() * 7); $('#pResetBox').innerHTML = `<label>Für Eltern: Wie viel ist ${a} × ${b}? <input id="pAns" inputmode="numeric" autocomplete="off"></label><button class="btn ghost" id="pResetOk" data-ans="${a * b}">Alles löschen</button>`; return; }
  if (e.target.id === 'pResetOk') { if (benchName) { toast('Benchmark: Spielstand geschützt'); return; } if ($('#pAns').value.trim() === e.target.dataset.ans) { try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(OLD_KEY); } catch (_) { } location.reload(); } else toast('Das stimmt leider nicht'); }
});
$('#shBody').addEventListener('input', e => { if (e.target.id === 'pVol') { S.vol = +e.target.value / 100; save(); ensureAudio(); setVolume(S.sound ? S.vol : 0); } });
function showParents() {
  const g = [['auto', 'Automatisch'], ['hoch', 'Hoch'], ['mittel', 'Mittel'], ['niedrig', 'Niedrig']], p = [[0, 'Aus'], [20, '20 Min.'], [30, '30 Min.'], [45, '45 Min.']];
  sheet('Eltern-Ecke', `<p class="lead">Turbo-Werkstatt ist kostenlos, ohne Werbung und ohne Käufe. Der Spielstand bleibt nur auf diesem Gerät.</p>
  <div class="opt"><b>Grafik</b><div class="seg">${g.map(([v, l]) => `<button class="${S.gfx === v ? 'on' : ''}" data-gfx="${v}">${l}</button>`).join('')}</div><small>Ruckelt es? Dann wähle „Niedrig“. Gerade aktiv: ${({ hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' })[qName]} · ${profile.mobile?'Tablet':'Desktop'} · ${profile.size} px Texturen.</small></div>
  <div class="opt"><b>Lautstärke</b><input type="range" id="pVol" min="0" max="100" value="${Math.round(S.vol * 100)}"></div>
  <div class="opt"><b>Musik</b><button class="btn ${S.music ? 'go' : 'ghost'}" id="pMusic">${S.music ? 'Musik an' : 'Musik aus'}</button></div>
  <div class="opt"><b>Pausen-Erinnerung</b><div class="seg">${p.map(([v, l]) => `<button class="${S.pause === v ? 'on' : ''}" data-pause="${v}">${l}</button>`).join('')}</div><small>Meister Otto erinnert nach dieser Zeit freundlich an eine Pause.</small></div>
  <div class="opt"><b>Fortschritt</b><small>${S.stars} Sterne, ${S.mission} Aufträge geschafft, ${S.wins} Rennen gewonnen, ${JOBS.reduce((n,j)=>n+jobCount(S.jobs,j.id),0)} Berufsaufträge geschafft.</small><div id="pResetBox"><button class="btn ghost" id="pReset">Spielstand löschen …</button></div></div>
  <p class="keys">Version: P15h${/^[a-f0-9]{24}$/.test(window.__twRelease||'')?' · '+window.__twRelease.slice(0,8):' · lokal'}</p>
  <p class="keys">Tastatur: Pfeiltasten oder WASD fahren, Umschalt = Nitro, Leertaste = Hupe, M = Karte, R = zurück auf die Strasse.</p>`);
}
$('#bParents').addEventListener('click', () => { SFX.click(); showParents(); });
$('#hFines').addEventListener('click', () => { SFX.click(); finesInfo(); });

/* ---------- Grösse, Leistung ---------- */
function resize() {
  const w = innerWidth, h = innerHeight; if(profile.mobile)R.setPixelRatio(pixelRatio(w,h,window.devicePixelRatio,Q.pr,prScale,true)); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  if (gCam) { gCam.aspect = w / h; if (w > h) { const pw = Math.min(440, w * .44) + 12; gCam.setViewOffset(w, h, pw / 2, 0, w, h); } else gCam.setViewOffset(w, h, 0, h * .27, w, h); gCam.updateProjectionMatrix(); }
}
addEventListener('resize',()=>{resize();if(mapOpen)renderMap();});
document.addEventListener('visibilitychange', () => { if (document.hidden) { silence(); } });
let fAcc = 0, fN = 0, playT = 0;const autoQuality={slow:0,fast:0};
function perf(rawDt) {
  if (mode === 'garage' || paused || benchName || S.gfx!=='auto' || document.hidden || rawDt>1) { fAcc = fN = 0;autoQuality.slow=autoQuality.fast=0;return; }
  fAcc += rawDt; fN++;
  if (fAcc > 4) { const fps=fN/fAcc;fAcc=fN=0;const q=qualityDecision(qName,prScale,fps,autoQuality,profile.mobile);if(q){qName=q.quality;prScale=q.scale;applyQuality();console.info('Grafik angepasst:',qName,prScale);} }
}

/* ---------- P1: isolierte, zeitbasierte Teststrecken ---------- */
const P1_ROUTES = {
  city: ['quai_o', .10, .85], station: ['bahnhofstr', .04, .96],
  forest: ['wald', .04, .96], harbor: ['kueste', .43, .70],
  park: ['park', .04, .97], track: ['track', 0, 1],
  night: ['quai_o', .10, .85], endurance: ['ring', 0, 1],
};
let bench = null;
function benchPose(progress, dt) {
  const b = bench, r = b.route;
  const d = b.from + (b.to - b.from) * progress, p = posAt(r, d), o = r.kind === 'track' ? 0 : Math.min(2, r.w * .22);
  const x = p.x - p.tz * o, z = p.z + p.tx * o;
  const speed = b.speed;
  Object.assign(drv, { x, z, y: groundAt(x,z), h: Math.atan2(p.tx,p.tz), vx:p.tx*speed, vz:p.tz*speed, speed, air:false, pitch:0, roll:0, steer:0, gy:groundAt(x,z) });
  poseCar(pcar, drv, dt, 0, st.spd);
}
function prepareBenchmark() {
  if (benchName !== 'garage' && !Object.hasOwn(P1_ROUTES,benchName)) throw new Error('Unbekannter P1-Benchmark: '+benchName);
  bench = { first:null, recording:false, done:false };
  // Testfahrt nicht versehentlich durch Spielbedienelemente verändern.
  for(const type of ['pointerdown','pointerup','click','keydown','keyup','touchstart']) document.addEventListener(type,e=>{if(e.code==='F8'||e.target?.closest?.('#tw-profiler'))return; e.stopImmediatePropagation(); if(e.cancelable)e.preventDefault();}, {capture:true,passive:false});
  if (benchName !== 'garage') {
    const [id,from,to] = P1_ROUTES[benchName], route=road(id);
    if (!route || !route.len) throw new Error('P1-Teststrasse fehlt: '+id);
    leaveGarage();
    Object.assign(bench,{route,from:route.len*from,to:route.len*to,speed:(route.len*(to-from))/benchOptions.seconds});
    if(benchName==='endurance') {bench.to=bench.from+15*benchOptions.seconds;bench.speed=15;}
    benchPose(0,0); snapCam();
    updTime(0);
  }
}
function benchmarkFrame(now) {
  if (!bench || bench.done) return;
  if (document.hidden) { bench.done=true; P1.finish('hidden-tab'); return; }
  if (bench.first===null) bench.first=now;
  if (!bench.recording && now-bench.first>=benchOptions.warmup*1000) {
    bench.recording=true; bench.start=now;
    P1.start(benchName,benchOptions.seconds,{...benchOptions,route:bench.route?.id || null,from:bench.from??null,to:bench.to??null,kind:bench.route?'scripted-route':'garage'});
  } else if (bench.recording && !P1.capture) bench.done=true;
}
function benchmarkPoseNow(now,dt) {
  if (!bench?.route) return false;
  if (bench.done) { drv.speed=drv.vx=drv.vz=0; return true; }
  const p=bench.recording ? Math.min(1,Math.max(0,(now-bench.start)/(benchOptions.seconds*1000))) : 0;
  benchPose(p,dt); return true;
}
function profileMetadata() {
  return {mode,mobile:profile,quality:qName,qualitySetting:S.gfx,worldQuality:GFX.lvl,shadows:R.shadowMap.enabled,shadowSize:sun.shadow.mapSize.x,pixelRatio:R.getPixelRatio(),width:R.domElement.width,height:R.domElement.height,viewport:[innerWidth,innerHeight],devicePixelRatio:window.devicePixelRatio,three:THREE.REVISION,ua:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,deviceMemory:navigator.deviceMemory??null,traffic:TRAFFIC.length,pedestrianTarget:Q.peds,animations:ANIM.length,roads:ROADS.length,car:S.car,time:S.tod,antialias:profileAA,forest:forestStats,natureLOD:natureLOD?.stats()??null,groundDetail:groundLayer?.stats()??null,urban:{...urbanInfo},urbanDetail:urbanLayer?.stats()??null,assetDetail:assetLayer?.stats()??null,worldDetail:worldDetailLayer?.stats()??null,terrainStream:terrainStream?.stats()??null,livingWorld:livingWorld?.stats()??null,terrain:{...terrainInfo}};
}

/* ---------- Hauptschleife ---------- */
$('#driveInfo').hidden=!p14Enabled;
let last = performance.now(), frameN = 0, lastStars = -1, lastKmh = -1, lastNit = -1, lastDriveInfo='', T0 = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rawMs = now - last, dt = Math.min(.05, rawMs / 1000); last = now;
  if (benchName) benchmarkFrame(now);
  P1?.begin(rawMs,dt,mode); T0 += dt; perf(rawMs/1000); P1?.mark('frame_setup');
  if (mode === 'garage') { updGarage(dt); P1?.mark('garage_update'); if(P1) {P1.render(gScene,gCam);P1.mark('render');P1.end();} else R.render(gScene, gCam); return; }
  if (!paused) {
    if (benchName && benchmarkPoseNow(now,dt)) { P1?.mark('scripted_pose'); } else if (race) { updateRace(dt); P1?.mark('race'); } else { updatePlayer(dt, false); P1?.mark('player'); missionTick(dt); lawTick(dt); P1?.mark('missions_law'); }
    updLights(dt); updTime(dt); P1?.mark('lights_time');
    updTraffic(dt, now); updThief(dt, now); P1?.mark('thief');
    updateCare(dt);
    if (S.pause && (playT += dt) > S.pause * 60) { playT = 0; dlg({ who: 'otto', text: `Du fährst schon ${S.pause} Minuten. Zeit für eine kleine Pause! Deine Augen und dein Auto ruhen sich in der Werkstatt aus.`, btns: [['Okay, Pause!', 'go', openGarage], ['Noch 5 Minuten', 'ghost', () => { playT = S.pause * 60 - 300; }]] }); }
  } else engineUpdate(false, 0, 1, 0, 0);
  P1?.mark('pause_audio');
  for (const a of ANIM) a.f(T0, dt); P1?.mark('world_animation');
  updStars(dt, now); P1?.mark('stars'); fx.update(dt, cam, R.domElement.height); P1?.mark('particles');
  for (const m of water.mats) if (m.normalMap) { m.normalMap.offset.x = T0 * .004; m.normalMap.offset.y = T0 * .006; }
  for (const b of ITEMS) if (b.float) b.g.position.y = b.y + Math.sin(now / 500 + b.t) * .4; else b.g.rotation.y += dt;
  if (npc) { npc.userData.arm.rotation.z = 2.6 + Math.sin(now / 160) * .5; }
  if (!paused && frameN % 20 === 0) npcTick();
  P1?.mark('other_animation');
  // Ziel, Pfeil
  const tg = target(), td = tg ? Math.hypot(tg.x - drv.x, tg.z - drv.z) : 0, waypoint=nextWaypoint(navRoute(tg),drv.x,drv.z)||tg;
  if (tg && td > 10) { arrow.visible = true; arrow.position.set(drv.x + Math.sin(drv.h) * 1.4, drv.y + (pcar.S.H || 1.2) + 1.15 + Math.sin(now / 250) * .1, drv.z + Math.cos(drv.h) * 1.4); arrow.rotation.y = Math.atan2(waypoint.x - drv.x, waypoint.z - drv.z); } else arrow.visible = false;
  const showM = tg && !tg.moving && !(MS && MS.d.type === 'collect') && !(MS && MS.d.type === 'slalom');
  if (showM) { const gy = groundAt(tg.x, tg.z); marker.visible = true; marker.position.set(tg.x, gy, tg.z); marker.scale.y = 1 + Math.sin(now / 300) * .08; beam.visible = td > 45; beam.position.set(tg.x, gy, tg.z); } else marker.visible = beam.visible = false;
  if (race && ra_wrongArrow()) { arrow.visible = true; const r = race.r, i = race.me.idx, j = r.closed ? (i + 6) % r.n : Math.min(r.n - 1, i + 6); arrow.position.set(drv.x, drv.y + (pcar.S.H || 1.2) + 1.15, drv.z); arrow.rotation.y = Math.atan2(r.X[j] - drv.x, r.Z[j] - drv.z); }
  P1?.mark('navigation');
  // Anzeigen
  if (S.stars !== lastStars) { lastStars = S.stars; $('#hStars').textContent = S.stars; updFines(); }
  const kmh = Math.round(Math.abs(drv.speed) * KMH); if (kmh !== lastKmh) { lastKmh = kmh; $('#speed b').textContent = kmh; }
  if(p14Enabled){const d=drv.dynamics,info=(Math.abs(drv.speed)<.15?'N':drv.speed<0?'R':st.profile.gears===1?'D':String(d.gear))+(d.cargo>0?' · Beladen':'')+(d.traction<.85?' · Weniger Grip':'');if(info!==lastDriveInfo){lastDriveInfo=info;$('#driveInfo').textContent=info;}}
  const nit = st.nitro ? Math.round(drv.nitroFuel * 20) : -1; if (nit !== lastNit) { lastNit = nit; $('#nitroBar').hidden = nit < 0; $('#tNitro').hidden = nit < 0; $('#nitroBar i').style.width = (nit * 5) + '%'; }
  P1?.mark('hud');
  if (++frameN % (profile.mobile?4:2) === 0) { drawMini(tg || (race ? null : null)); P1?.mark('minimap'); }
  updCam(dt); updateAtmosphere(dt); updSun(); updCarGlow(dt); P1?.mark('camera_lighting');
  detailBudget.begin([natureLOD,groundLayer,urbanLayer,assetLayer,worldDetailLayer]);
  terrainStream?.update(cam.position.x,cam.position.z,drv.h,drv.speed,cam.far);
  if(expanded&&streamingEnabled())natureLOD.visibleRange=cam.far+(profile.mobile?100:160);
  staticCull?.update(cam.position.x,cam.position.z,cam.far+80);
  natureLOD.update(cam.position.x,cam.position.z); P1?.mark('nature_lod');
  groundLayer?.update(cam.position.x,cam.position.z); P1?.mark('ground_detail');
  urbanLayer?.update(cam.position.x,cam.position.z);P1?.mark('urban_detail');
  assetLayer?.update(cam.position.x,cam.position.z,drv.h,drv.speed,profile.mobile&&qName!=='hoch'?'niedrig':qName);P1?.mark('asset_detail');
  worldDetailLayer?.update(cam.position.x,cam.position.z,drv.h,drv.speed,profile.mobile&&qName!=='hoch'?'niedrig':qName);P1?.mark('world_detail');
  livingWorld?.update(T0,cam.position.x,cam.position.z,qName,Math.max(0,nkShown),atmosphere.state.rain);P1?.mark('living_world');
  if(P1) P1.values({natureSelectedTriangles:natureLOD.selectedTriangles,natureActiveBatches:natureLOD.activeBatches,natureDetailActive:natureLOD.detailActive,natureDetailCachedTriangles:natureLOD.detailTriangles,groundTriangles:groundLayer?.triangles??0,groundActiveCells:groundLayer?.active.size??0,urbanInstances:urbanLayer?.instances??0,urbanActiveCells:urbanLayer?.active.size??0,worldDetailInstances:worldDetailLayer?.instances??0,worldDetailActiveCells:worldDetailLayer?.active.size??0});
  const renderWorld=()=>profile.mobile?mobileAA.render(scene,cam):post.render(scene,cam,qName,Math.max(0,nkShown));
  if(P1) { P1.render(scene,cam,renderWorld); P1.mark('render'); P1.end(); } else renderWorld();
}
const ra_wrongArrow = () => race && (race.wrong > .8 || (roadNear(drv.x, drv.z)?.e > 25));

/* ---------- Start ---------- */
async function boot() {
  try {
    if(perfEnabled) { profileAA=R.getContext().getContextAttributes()?.antialias??null; P1 = new Profiler(R, profileMetadata, () => ({quality:qName,pixelRatio:R.getPixelRatio(),shadows:R.shadowMap.enabled})); }
    P1?.startup('module_setup', bootStarted);
    setLoad(.03, 'Der Motor startet …'); applyQuality(); resize();
    let started=performance.now(); await buildWorld(); P1?.startup('world_total', started);
    started=performance.now(); buildGarage(); rebuildPlayer(); P1?.startup('garage_player_build', started);
    const w = PLACES.werkstatt.spawn; placePlayer(w.x, w.z, w.h);
    setLoad(.96, 'Fertig!'); await nextFrame();
    started=performance.now(); try { if(!profile.mobile)R.compile(scene, cam); } catch (e) { } P1?.startup('shader_compile_submission', started);
    resize(); openGarage(); if(benchName) prepareBenchmark(); P1?.startup('boot_total', bootStarted); $('#load').hidden = true;
    requestAnimationFrame(t => { last = t; frame(t); });
    if(profile.mobile){
      // Optional scenery has no collision or mission state; start only after the first garage frame.
      const later=fn=>{if(typeof requestIdleCallback==='function')requestIdleCallback(fn,{timeout:1500});else setTimeout(fn,150);};
      requestAnimationFrame(()=>later(async()=>{try{assetLayer=await AssetLayer.create(scene,FOOT);}catch(e){console.warn('Optionale Props:',e);}later(()=>{try{worldDetailLayer=new WorldDetailLayer(scene,PLACES);}catch(e){console.warn('Optionale Landschaft:',e);}});}));
    }
    if(!profile.disabled&&!benchName&&location.protocol==='https:'&&navigator.serviceWorker)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(e=>console.warn('Asset-Cache:',e));
    if (benchName) { /* Benchmark bleibt isoliert; keine Einführungsmeldung. */ }
    else if (S.migrated) { delete S.migrated; save(); setTimeout(() => toast('Deine Sterne und Teile sind mitgekommen!'), 1500); }
    else if (S.mission === 0 && S.stars === 0) setTimeout(() => toast('Tipp: Drück auf Losfahren!'), 1500);
    window.__tw = { S, drv, atmosphere, post, mobile:profile, mobileAA, get staticCull(){return staticCull?.stats();}, PLACES, get assets(){return assetLayer?.stats();}, get worldDetail(){return worldDetailLayer?.stats();}, get terrainStream(){return terrainStream?.stats();}, get livingWorld(){return livingWorld?.stats();}, get terrain(){return {...terrainInfo};}, get urban(){return {...urbanInfo,detail:urbanLayer?.stats()};}, get natureLOD(){return natureLOD.stats();}, get forest(){return forestStats;}, get race() { return race; }, get MS() { return MS; }, get jobs(){return {...S.jobs};}, showJobs, startRace, TRACKS, acceptMission, gen, placePlayer, R, scene, cam, leaveGarage, openGarage, toggleMap, get mode() { return mode; }, target, get ITEMS() { return ITEMS; }, get GATES() { return GATES; }, blocked, groundAt, roadNear, H, WATER, showParents, showRaces, TRAFFIC, SHUTTLES, CROSS, W, LIGHTS, offense, startService, get MSd() { return MS && MS.d; } };
    if(P1) window.__twPerf = { start:(seconds=60)=>!benchName&&P1.start('manual',Math.max(5,Math.min(1800,Number(seconds)||60))), stop:()=>P1.finish(), download:()=>P1.download(), get report(){return P1.report;}, get startup(){return {...P1.boot};} };
  } catch (e) { console.error(e); $('#loadMsg').textContent = 'Oh nein, da ist etwas schiefgegangen: ' + (e && e.message || e); }
}
boot();
