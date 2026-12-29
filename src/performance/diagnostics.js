import { scenes, sceneScript } from '../academy/scenes.js';
import { ScriptRunner } from '../instructor/script.js';
import { Painting } from '../canvas/painting.js';
import * as store from '../persistence/projects.js';
const pct = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))] || 0; };
/** Frame statistics and developer stress tests. Hidden unless enabled in Settings. */
export class Diagnostics {
  constructor(app) { this.a = app; this.f = new Float32Array(240); this.c = new Float32Array(240); this.n = 0; this.results = []; this.running = null; }
  frame(ms, cpu) { const i = this.n++ % 240; this.f[i] = ms; this.c[i] = cpu; if (ms > 60) this.long = (this.long || 0) + 1; if (this.a.s.showFps && this.n % 30 === 0) { const e = this.a.dom.fps; e.hidden = false; e.textContent = `${this.fps()} fps  ${this.cpu()} ms`; } else if (!this.a.s.showFps && !this.a.dom.fps.hidden) this.a.dom.fps.hidden = true; }
  win(a) { return Array.from(a.subarray(0, Math.min(240, this.n))); }
  fps() { const w = this.win(this.f); return Math.round(1000 / Math.max(1, pct(w, 0.5))); } low() { return Math.round(1000 / Math.max(1, pct(this.win(this.f), 0.99))); } cpu() { return +pct(this.win(this.c), 0.5).toFixed(1); }
  info() {
    const a = this.a, r = a.renderer.info, e = a.engine.stats, gl = a.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return [['Version', __APP_VERSION__], ['Frame rate', `${this.fps()} fps, 1% low ${this.low()}`], ['App time per frame', `${this.cpu()} ms (goal under 8 on Quest 3)`], ['Draw calls', r.render.calls], ['Triangles', r.render.triangles.toLocaleString()], ['Paint memory on the GPU', `${Math.round((e.bytes || 0) / 1048576)} MB`], ['Paint targets', e.targets], ['Geometries / textures', `${r.memory.geometries} / ${r.memory.textures}`], ['Dabs simulated', e.dabs.toLocaleString()], ['Long frames', this.long || 0], ['Errors caught', a.faults ? `${a.faults} (${a.lastFault})` : 0], ['Undo steps', a.p?.undoStack.length ?? 0], ['Last save', a.saveInfo ? `${a.saveInfo.tiles} tiles, ${Math.round(a.saveInfo.bytes / 1024)} KB` : 'none yet'], ['Canvas', a.p ? `${a.p.w} x ${a.p.h}, ${a.p.layers.length} layers` : ''], ['Graphics', d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'], ['XR', a.inXR ? a.xr.describe() : 'not presenting']];
  }
  wait(n = 1) { return new Promise((r) => { const t = this.a.diagN = this.n + n; const go = () => (this.n >= t ? r() : setTimeout(go, 4)); go(); }); }
  /** Runs one named test on scratch data, never on the open painting. */
  async stress(kind) {
    if (this.running) return null; const a = this.a, t0 = performance.now(); this.running = kind; const n0 = a.engine.stats.targets, b0 = a.engine.stats.bytes; let detail = '', ok = true; const mk = () => new Painting(a.engine, { w: 1024, h: 768, undoMB: 64 }); a.nav.refresh();
    try {
      if (kind === 'strokes') { const p = mk(), r = new ScriptRunner(a.engine, p), S = sceneScript(scenes.cabin), d0 = a.engine.stats.dabs; for (let k = 0; k < 2; k++) { r.setScript(S); while (!r.runInstant(8)) { p.update(true); await this.wait(); } } detail = `${S.length * 2} strokes, ${a.engine.stats.dabs - d0} dabs`; r.dispose(); p.dispose(); }
      else if (kind === 'undo') { const p = mk(), r = new ScriptRunner(a.engine, p); r.setScript(sceneScript(scenes.sunset).filter((c) => c.t === 'stroke').slice(0, 60)); r.runInstant(); let n = 0; for (let k = 0; k < 6; k++) { while (p.undo()) n++; while (p.redo()) n++; p.update(true); await this.wait(); } detail = `${n} undo and redo steps`; r.dispose(); p.dispose(); }
      else if (kind === 'save') { const p = mk(), r = new ScriptRunner(a.engine, p); r.setScript(sceneScript(scenes.sunset)); r.runInstant(); const m = store.newMeta({ w: 1024, h: 768, name: 'Stress test' }); for (let k = 0; k < 5; k++) { await store.saveProject(a.engine, m, p, a.palette, null, 8); const l = await store.loadProject(a.engine, m.id, { undoMB: 0 }); ok &&= l.painting.layers.length === p.layers.length && !l.recovered; l.painting.dispose(); } await store.deleteProject(m.id); a.palette.markAll(); detail = '5 save and load cycles'; r.dispose(); p.dispose(); }
      else if (kind === 'rooms') { const ids = ['paris', 'japan', 'tuscany', 'cabin', 'beach', 'loft', 'penthouse', 'station'], was = a.s.env, g0 = a.renderer.info.memory.geometries; for (const id of ids) { await a.loadEnv(id); await this.wait(3); } await a.loadEnv(was); await this.wait(2); const d = a.renderer.info.memory.geometries - g0; ok = d <= 2; detail = `8 rooms, geometry change ${d}`; }
      else if (kind === 'layers') { const p = mk(); for (let k = 0; k < 7; k++) p.addLayer(); p.update(true); await this.wait(2); for (let k = 0; k < 6; k++) p.mergeDown(); p.update(true); detail = '8 layers created and merged'; p.dispose(); }
      const dt = a.engine.stats.targets - n0; if (kind !== 'rooms' && dt > 3) { ok = false; detail += `, ${dt} targets not released`; } void b0;
    } catch (e) { ok = false; detail = String(e.message || e); } this.results = [{ kind, ok, detail, ms: Math.round(performance.now() - t0) }, ...this.results.filter((r) => r.kind !== kind)]; this.running = null; a.nav.refresh(); return this.results[0];
  }
}
