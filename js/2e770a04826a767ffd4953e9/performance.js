// Turbo-Werkstatt P1 — opt-in telemetry, independent of the game clock.
export const P1_VERSION = 'Turbo-Werkstatt-P14a7';
const params = new URLSearchParams(location.search);
export const benchName = params.get('bench');
export const perfEnabled = params.get('perf') === '1' || !!benchName;
const bounded = (v, lo, hi, fallback) => v === null || !Number.isFinite(Number(v)) ? fallback : Math.min(hi, Math.max(lo, Number(v)));
export const benchOptions = Object.freeze({
  quality: ['hoch','mittel','niedrig'].includes(params.get('quality')) ? params.get('quality') : 'hoch',
  seconds: bounded(params.get('seconds'), 5, 1800, 30),
  warmup: bounded(params.get('warmup'), 0, 120, 5),
  scale: bounded(params.get('scale'), .35, 1, 1),
  shadows: params.get('shadows') !== 'off',
  traffic: params.get('traffic') !== 'off',
  pedestrians: params.get('peds') !== 'off',
});
export function summarize(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b)=>a-b), n = sorted.length;
  const q = p => sorted[Math.max(0, Math.ceil(p*n)-1)];
  return { n, mean: sorted.reduce((s,v)=>s+v,0)/n, p50:q(.5), p95:q(.95), p99:q(.99), max:sorted[n-1] };
}
export const frameStats = values => {
  const s = summarize(values); if (!s) return null;
  return {...s, fps:1000/s.mean, over16_67:values.filter(v=>v>1000/60).length, over33_33:values.filter(v=>v>1000/30).length, over50:values.filter(v=>v>50).length, over100:values.filter(v=>v>100).length};
};
const MAX_SAMPLES = 250000;
const now = () => performance.now();
// Nonblocking WebGL2 timer queries. Results may arrive several frames later.
export class GpuTimer {
  constructor(gl) {
    this.gl=gl; this.pending=[]; this.active=null; this.invalid=0; this.skipped=0;
    try { this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch (_) { this.ext=null; }
    if (!gl.createQuery) this.ext=null;
  }
  poll() {
    if (!this.ext) return;
    const g=this.gl,e=this.ext;
    if (g.isContextLost?.()) { this.invalid+=this.pending.length; this.pending=[]; this.ext=null; return; }
    if (g.getParameter(e.GPU_DISJOINT_EXT)) { this.invalid+=this.pending.length; for(const p of this.pending) g.deleteQuery(p.q); this.pending=[]; return; }
    while(this.pending.length && g.getQueryParameter(this.pending[0].q,g.QUERY_RESULT_AVAILABLE)) {
      const p=this.pending.shift(), ms=g.getQueryParameter(p.q,g.QUERY_RESULT)/1e6; g.deleteQuery(p.q);
      if(Number.isFinite(ms) && ms>=0) p.accept(ms);
    }
  }
  begin(accept) {
    if (!this.ext || this.active) return;
    if (this.pending.length>=8 || this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) { this.skipped++; return; }
    const q=this.gl.createQuery(); if(!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT,q); this.active={q,accept};
  }
  end() { if(!this.active) return; this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.pending.push(this.active); this.active=null; }
}
export class Profiler {
  constructor(renderer, metadata, settings = metadata) {
    this.R=renderer; this.metadata=metadata; this.settings=settings; this.gpu=new GpuTimer(renderer.getContext()); this.boot={}; this.live=[]; this.capture=null; this.report=null; this.lastUI=0; this.prevMode=null;
    this.panel=document.createElement('aside'); this.panel.id='tw-profiler';
    this.panel.style.cssText='position:fixed;top:8px;right:8px;z-index:10000;background:#101820ed;color:#e5f4fa;font:11px/1.45 ui-monospace,monospace;padding:9px;border-radius:7px;max-width:min(320px,92vw);box-shadow:0 2px 12px #0006;pointer-events:none;';
    this.panel.innerHTML='<b>Turbo-Werkstatt · P3a Forests</b><pre style="margin:5px 0;white-space:pre-wrap"></pre><div style="pointer-events:auto;display:flex;gap:5px"><button data-start>60 s messen</button><button data-stop>Stop</button><button data-export>JSON</button><button data-hide>×</button></div>';
    document.body.append(this.panel); this.pre=this.panel.querySelector('pre');
    this.panel.querySelector('[data-start]').onclick=()=>{ if(!benchName) this.start('manual',60); };
    this.panel.querySelector('[data-stop]').onclick=()=>this.finish('manual-stop');
    this.panel.querySelector('[data-export]').onclick=()=>this.download();
    this.panel.querySelector('[data-hide]').onclick=()=>{this.panel.hidden=true;};
    this.panel.querySelector('[data-export]').disabled=true; this.panel.querySelector('[data-stop]').disabled=true;
    if(benchName) this.panel.querySelector('[data-start]').disabled=true;
    document.addEventListener('visibilitychange',()=>{this.live=[];this.prevMode=null;if(document.hidden && this.capture)this.finish('hidden-tab');});
    addEventListener('resize',()=>{if(this.capture)this.finish('viewport-resized');});
    addEventListener('keydown',e=>{if(e.code==='F8'){e.preventDefault();this.panel.hidden=!this.panel.hidden;}});
  }
  startup(name, start) { this.boot[name]=now()-start; }
  start(name,seconds, extra={}) {
    if(this.capture) return false;
    this.report=null;
    this.capture={name,seconds,extra,start:now(),startedAt:new Date().toISOString(),initial:this.metadata(),frames:[],gpu:[],gpuInvalid:this.gpu.invalid,gpuSkipped:this.gpu.skipped,first:true,settings:new Map(),modes:new Set(),snapshots:[],lastSnapshot:-Infinity}; return true;
  }
  begin(raw,dt,mode) {
    this.gpu.poll();
    this.f={raw,dt,mode,stages:{},start:now(),last:0,wall:now()}; this.f.last=this.f.start;
  }
  mark(name) { if(!this.f)return;const t=now();this.f.stages[name]=(this.f.stages[name]||0)+t-this.f.last;this.f.last=t; }
  values(values) { if(this.f)Object.assign(this.f.stages,values); }
  render(scene,camera,draw) {
    const c=this.capture;
    if(c && !c.first) this.gpu.begin(ms=>{if(this.capture===c && c.gpu.length<MAX_SAMPLES)c.gpu.push(ms);});
    try { if(draw)draw();else this.R.render(scene,camera); } finally { this.gpu.end(); }
  }
  end() {
    const f=this.f; if(!f)return; this.f=null;
    const info=this.R.info, r=info.render;
    const row={...f.stages,frameMs:f.raw,simDtMs:f.dt*1000,cpuMs:now()-f.start,calls:r.calls,triangles:r.triangles,points:r.points,lines:r.lines,geometries:info.memory.geometries,textures:info.memory.textures};
    if(document.hidden || this.prevMode!==f.mode || f.raw<=0) {this.live=[];this.prevMode=f.mode;} else {this.live.push(row);if(this.live.length>120)this.live.shift();}
    const c=this.capture;
    if(c) {
      if(c.first)c.first=false;
      else if(f.raw>0 && !document.hidden) {c.frames.push(row); const m=this.settings();c.modes.add(f.mode);const key=JSON.stringify([m.quality,m.pixelRatio,m.shadows]);if(!c.settings.has(key))c.settings.set(key,{quality:m.quality,pixelRatio:m.pixelRatio,shadows:m.shadows}); const elapsed=(now()-c.start)/1000;if(elapsed-c.lastSnapshot>=5){c.lastSnapshot=elapsed;c.snapshots.push({seconds:elapsed,geometries:row.geometries,textures:row.textures,jsHeapBytes:performance.memory?.usedJSHeapSize??null});}}
      if(c.frames.length>=MAX_SAMPLES)this.finish('sample-limit');
      else if(now()-c.start>=c.seconds*1000)this.finish('completed');
    }
    if(now()-this.lastUI>500) {this.lastUI=now();this.refresh();}
  }
  finish(reason='manual-stop') {
    const c=this.capture;if(!c)return this.report;this.capture=null;
    const elapsed=(now()-c.start)/1000, rows=c.frames, metrics={};
    const keys=new Set(); for(const row of rows) for(const k in row) keys.add(k);
    for(const k of keys) if(k!=='frameMs')metrics[k]=summarize(rows.map(r=>r[k]).filter(Number.isFinite));
    this.report={version:P1_VERSION,scenario:c.name,status:reason,startedAt:c.startedAt,requestedSeconds:c.seconds,elapsedSeconds:elapsed,options:c.extra,initial:c.initial,final:this.metadata(),settingsObserved:[...c.settings.values()],modes:[...c.modes],startupMs:{...this.boot},resourceTimeline:c.snapshots,resourceFirst:rows.length?{geometries:rows[0].geometries,textures:rows[0].textures}:null,resourceLast:rows.length?{geometries:rows.at(-1).geometries,textures:rows.at(-1).textures}:null,frames:frameStats(rows.map(r=>r.frameMs)),metrics,gpu:{supported:!!this.gpu.ext,samples:summarize(c.gpu),invalidQueries:this.gpu.invalid-c.gpuInvalid,skippedQueries:this.gpu.skipped-c.gpuSkipped,pendingAtStop:this.gpu.pending.length},notes:['Framezeiten sind ungekappte requestAnimationFrame-Abstände. CPU-Zeit ist JS/Render-Submission, nicht GPU-Zeit.','Renderer.info-Zähler wie von Three.js gemeldet; kein separater Schattenpass-Zähler. Ressourcenanzahl, keine Byte-Messung.','GPU-Timer nichtblockierend, nur während Aufnahme; ausstehende Ergebnisse bei Ende nicht enthalten.','Erster Aufnahmeframe ausgeschlossen; Phasenstatistik nur für Frames, in denen die Phase ausgeführt wurde. Frameabstand gehört zeitlich zum vorherigen Frame.','ResourceTimeline: GPU-Ressourcenzähler; JS-Heap nur wenn vom Browser bereitgestellt. Profiler-Speicher ist Teil des Heap-Verbrauchs.','Aufnahme auf 250000 Frames begrenzt; keine vollständige Rohdatenaufzeichnung.']};
    console.info('[Turbo-Werkstatt P3a]',this.report);this.refresh();return this.report;
  }
  refresh() {
    const f=frameStats(this.live.map(r=>r.frameMs)),r=this.live.at(-1),m=this.metadata(), c=this.capture;
    const fmt=v=>Number.isFinite(v)?v.toFixed(1):'–';
    this.pre.textContent=`${m.mode} · ${m.quality} · DPR ${fmt(m.pixelRatio)}\nFPS ${fmt(f?.fps)}  P95 ${fmt(f?.p95)}  P99 ${fmt(f?.p99)} ms\nCPU ${fmt(r?.cpuMs)} ms · Render ${fmt(r?.render)} ms\nCalls ${r?.calls??'–'} · Tris ${r?.triangles??'–'}\nGeo ${r?.geometries??'–'} · Tex ${r?.textures??'–'}\n${m.natureLOD?.enabled?`LOD Kacheln ${m.natureLOD.selectedTiles.join('/')} · ${m.natureLOD.selectedTriangles} Tris\nP3 Detail ${m.natureLOD.detailActive}/${m.natureLOD.detailCached} · Fehler ${m.natureLOD.detailErrors}\n`:''}GPU Timer ${this.gpu.ext?'verfügbar':'nicht verfügbar'}\n${c?`Aufnahme ${c.name}: ${Math.min(c.seconds,(now()-c.start)/1000).toFixed(1)}/${c.seconds} s`:this.report?`Fertig: ${this.report.scenario} (${this.report.status})`:(benchName?'Benchmark: Vorbereitung':'Bereit · F8 blendet Panel um')}`;
    this.panel.querySelector('[data-export]').disabled=!this.report;
    this.panel.querySelector('[data-stop]').disabled=!c;
    this.panel.querySelector('[data-start]').disabled=!!benchName||!!c;
  }
  download() {
    if(!this.report)return; const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(this.report,null,2)],{type:'application/json'}));a.href=url;a.download=`Turbo-Werkstatt-P3a-${this.report.scenario}-${Date.now()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
}
