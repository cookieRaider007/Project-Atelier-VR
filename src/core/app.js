import * as THREE from 'three';
import { PaintEngine } from '../painting/engine.js';
import { Painting, FORMATS, groundOf, newId } from '../canvas/painting.js';
import { Settings, PRESETS } from '../settings/settings.js';
import { Bus } from './bus.js';
import { TOOLS } from '../brushes/brushes.js';
import { AudioEngine } from '../audio/audio.js';
import { EnvironmentManager } from '../environments/index.js';
import { Workspace } from '../scene/workspace.js';
import { Studio } from '../scene/studio.js';
import { Ghost } from '../instructor/ghost.js';
import { ScriptRunner } from '../instructor/script.js';
import { Progress, migrateProgress } from '../academy/progress.js';
import { Session } from '../academy/session.js';
import { Voice } from '../academy/voice.js';
import { lessonById, PRACTICE, challengeFor, scenes, resolve } from '../academy/lessons/index.js';
import { Reference } from '../reference/reference.js';
import { GalleryRoom } from '../gallery/gallery.js';
import { StrokeLog } from '../recording/timelapse.js';
import * as store from '../persistence/projects.js';
import * as out from '../canvas/exports.js';
import { Nav, DomView } from '../ui/nav.js';
import { Panel } from '../ui/panel.js';
import { makePages } from '../ui/pages.js';
import { Desktop } from './desktop.js';
import { XRStudio } from '../xr/interact.js';
import { Diagnostics } from '../performance/diagnostics.js';

const KEY = 'atelier.settings', read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
export const loadSettings = () => read(KEY) || {};

export class App {
  constructor(dom, { safe = false } = {}) {
    this.dom = dom; this.s = new Settings(loadSettings()); this.safe = safe || this.s.safeMode; if (this.safe) Object.assign(this.s, PRESETS.ultrasaver, { name: undefined, preset: 'ultrasaver', env: 'dark', smoothing: this.s.smoothing });
    this.bus = new Bus(); this.audio = new AudioEngine(this.s); this.renderer = new THREE.WebGLRenderer({ canvas: dom.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); const r = this.renderer; r.setClearColor(0x000000, 0); r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor'); r.info.autoReset = true;
    this.projectStore = store; this.scene = new THREE.Scene(); this.rig = new THREE.Group(); this.camera = new THREE.PerspectiveCamera(55, 1, 0.02, 400); this.rig.add(this.camera); this.scene.add(this.rig); this.engine = new PaintEngine(r.getContext());
    this.env = new EnvironmentManager(r, this.scene, this.s); this.ws = new Workspace(this.s); this.scene.add(this.ws.root); this.gallery = new GalleryRoom(); this.scene.add(this.gallery.group);
    this.palette = new Painting(this.engine, { w: 800, h: 560, material: 'palette', ground: '#d8c7a6', undoMB: 0 }); this.ws.setPalettePainting(this.palette); this.studio = new Studio(this.engine, this.ws, this.s, this.bus); this.scene.add(this.studio.hold);
    this.ghost = new Ghost(this.s); this.ref = new Reference(this.ws, this.bus); this.progress = new Progress(this.bus); this.voice = new Voice(this.s, (t) => this.subtitle(t)); this.session = null; this.meta = null; this.projects = [];
    this.pages = makePages(this); this.nav = new Nav(this.pages.home); this.view = new DomView(dom.panel, this.nav, { onClick: () => this.audio.play('click') }); this.panel = new Panel(this.nav, { settings: this.s, onClick: () => { this.audio.play('click'); } }); this.panel.visible = false; this.scene.add(this.panel.group);
    this.desktop = new Desktop(this); this.xr = new XRStudio(this); this.diag = new Diagnostics(this); this.busy = 0; this.lastPaint = 0; this.lastSave = 0; this.rev = 0; this.mipTick = 0; this.palettes = read('atelier.palettes') || []; this.recent = []; this.studio.custom = read('atelier.brushes') || []; this.studio.favorites = read('atelier.favorites') || [];
    this.bindEvents(); this.applySettings();
  }
  get inXR() { return this.renderer.xr.isPresenting; }
  get usingHands() { return this.xr.usingHands; }
  get p() { return this.ws.canvas.p; }

  async start(onStep = () => {}) {
    onStep('Opening your studio'); try { await this.progress.load(); await this.refreshProjects(); } catch { this.storageBroken = true; }
    const lastId = read('atelier.last'); let ok = false; if (lastId && this.projects.some((p) => p.id === lastId)) { onStep('Restoring your painting'); try { await this.openProject(lastId, true); ok = true; } catch (e) { console.warn('restore failed', e); } }
    if (!ok) await this.newPainting({}, true); onStep('Lighting the room'); await this.loadEnv(this.s.env); this.last = performance.now(); this.renderer.setAnimationLoop((t, f) => this.loop(t, f)); this.nav.refresh(); this.desktop.setView('studio', true); setTimeout(() => write('atelier.boot', 0), 6000);
    if (this.storageBroken) this.toast('Storage is blocked in this browser, so paintings cannot be saved. Export your work before closing.', 9000);
  }
  // --- settings ---
  set(k, v) { this.s.set(k, v); }
  persist() { clearTimeout(this.pt); this.pt = setTimeout(() => write(KEY, { ...this.s.json(), workspace: this.ws.state() }), 400); }
  bindEvents() {
    this.s.on((k) => { this.applySettings(k); this.persist(); if (k === 'hand') { this.ws.reset(); this.bus.emit('hand'); } });
    this.bus.on('toast', (t) => this.toast(t)); this.bus.on('achievement', (a) => { this.toast(`Achievement: ${a.name}`, 5000); this.audio.play('done'); });
    this.bus.on('stroke', (s) => { const p = this.progress.p; this.lastPaint = performance.now(); if (s.where === 'canvas') { p.strokes++; if (s.group === 'knife') p.knife++; if (this.meta) { this.meta.strokes = (this.meta.strokes || 0) + 1; this.meta.minutes += Math.min(1, s.ms / 60000 + 0.05); } } else p.mixes++; p.paintSeconds += Math.min(60, s.ms / 1000); if (s.where === 'canvas' ? p.strokes === 1 : p.mixes === 3) this.progress.check(); else this.progress.save(); if (this.studio.brushInfo.rgb) this.remember(this.studio.brushInfo.rgb); });
    this.bus.on('squeeze', (e) => { this.audio.play('squeeze'); const P = this.progress.p; if (e.pigment && !P.pigments.includes(e.pigment)) { P.pigments.push(e.pigment); this.progress.check(); } }); this.bus.on('pick', () => this.audio.play('pick')); this.bus.on('brush', () => this.hud());
    addEventListener('resize', () => this.resize()); this.resize(); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.studio.lift(); this.audio.suspend(); this.autosave(true); } else { this.audio.resume(); this.last = performance.now(); } }); addEventListener('pagehide', () => { this.autosave(true); this.progress.flush(); });
    const c = this.dom.canvas; c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.studio.contact = null; this.toast('The graphics system was reset. Restoring your painting...', 8000); clearTimeout(this.lostTimer); this.lostTimer = setTimeout(() => this.recover(), 4000); }, false); c.addEventListener('webglcontextrestored', () => this.recover(), false);
  }
  /** GPU memory is gone after a context loss, so the studio restarts from the last save. */
  recover() { if (this.recovering) return; this.recovering = true; write('atelier.recovered', 1); location.reload(); }
  applySettings(k) {
    const s = this.s, r = this.renderer; if (!k || ['volMaster', 'volEnv', 'volTools', 'volUi'].includes(k)) this.audio.volumes(); if (!k || k === 'preset' || k === 'renderScale') { r.xr.setFramebufferScaleFactor(s.renderScale); this.resize(); } if (!k || k === 'preset' || k === 'foveation') r.xr.setFoveation(s.foveation);
    if (['time', 'weather', 'particles'].includes(k)) { this.env.refresh(); this.ambience(); } if (['roomBrightness', 'lamps', 'backdropBrightness'].includes(k)) this.env.light(); if (k === 'preset' || k === 'envDetail') this.loadEnv(s.env); if (k === 'paletteSize') this.ws.palette.scale.setScalar(s.paletteSize); if (this.p && (k === 'undoMB' || k === 'preset')) this.p.store?.setBudget(s.undoMB);
    if (this.p) this.p.undoLimit = s.undoLimit; if (!k || k === 'textSize' || k === 'contrast') { document.documentElement.style.setProperty('--ts', s.textSize); document.documentElement.classList.toggle('contrast', s.contrast); } if (!s.subtitles) this.subtitle(''); this.panel.dirty = true; this.relight();
  }
  relight() { if (this.ws.canvas.p) { this.ws.root.updateMatrixWorld(true); this.ws.light(this.s, this.env.def?.none ? null : this.env.dayness ?? 0.6); } }
  ambience() { const e = this.env, l = (e.sounds || []).filter((k) => !(k === 'birds' && (e.time === 'night' || e.weather !== 'clear'))); if (e.weather === 'rain' && !l.includes('rain')) l.push('rain'); if (e.weather === 'snow' && !l.includes('wind')) l.push('wind'); this.audio.setBeds(l); }
  async loadEnv(id) { this.busy++; try { const ok = await this.env.load(this.mr ? 'mr' : id); if (ok) { this.ambience(); this.relight(); this.bus.emit('env', { id }); } } catch (e) { console.warn('environment', e); if (id !== 'dark') await this.env.load('dark'); this.toast('That room could not be loaded, so the dark studio is shown.'); } finally { this.busy--; } }
  setEnv(id) { this.s.set('env', id); return this.loadEnv(id); }

  // --- paintings ---
  async refreshProjects() { this.projects = await store.listProjects(); }
  mount(p, meta) { const old = this.p; this.studio.lift(); this.meta = meta; p.undoLimit = this.s.undoLimit; p.shape = meta.shape; this.ws.canvas.setPainting(p, meta.phys); this.ws.canvas.group.rotation.z = 0; this.ws.canvas.mat.uniforms.uFlip.value = 0; this.ws.resizeCanvas(meta.phys); this.studio.selection = null; this.selBox(); old?.dispose(); this.studio.log = this.log = new StrokeLog(meta.log || (meta.log = [])); this.rev = p.revision; this.relight(); this.gridOverlay(); this.hud(); }
  async newPainting(o = {}, quiet) {
    if (!quiet) await this.autosave(true); const f = o.format || 'landscape', a = o.aspect || (FORMATS[f] || FORMATS.landscape)[1], R = o.res || this.s.canvasRes, w = Math.round((a >= 1 ? R : R * a) / 8) * 8, h = Math.round((a >= 1 ? R / a : R) / 8) * 8; const meta = store.newMeta({ w, h, shape: f === 'circular' ? 'round' : 'rect', name: o.name || 'Untitled painting', phys: o.phys || (f === 'panoramic' ? 0.85 : 0.62), material: o.material || 'linen', ground: o.ground || '#f7f6f2', lesson: o.lesson || null, collection: o.collection || '' });
    let p; try { p = new Painting(this.engine, { w, h, material: meta.material, ground: meta.ground, undoMB: this.s.undoMB }); } catch (e) { this.toast('There was not enough graphics memory for that size. A smaller canvas was made.'); console.warn(e); return this.newPainting({ ...o, res: 1024 }, true); }
    this.mount(p, meta); if (!o.keepRef) this.ref.clear(); return meta;
  }
  async openProject(id, quiet) { if (!quiet) await this.autosave(true); this.busy++; try { const r = await this.pump(store.loadProject(this.engine, id, { undoMB: this.s.undoMB, palette: this.palette })); this.mount(r.painting, r.meta); this.rev = r.painting.revision; r.painting.saveDirty.clear(); await this.ref.restore(r.meta.reference); write('atelier.last', id); if (r.recovered) this.toast('The newest save was incomplete, so the previous version was restored.', 6000); if (!quiet) this.bus.emit('reopen', { id }); } finally { this.busy--; } }
  /** GPU reads resolve from the frame loop. Before it starts, keep ticking here. */
  async pump(pr) { let done = false; const q = pr.finally(() => { done = true; }); q.catch(() => {}); while (!done) { if (!this.running) this.engine.tick(); await new Promise((r) => setTimeout(r, 4)); } return q; }
  get worthSaving() { return !!this.meta && ((this.meta.strokes || 0) > 0 || this.projects.some((p) => p.id === this.meta.id)); }
  async save(loud) {
    if (this.saving) { await this.saving.catch(() => {}); if (!loud && this.p.revision === this.rev) return; } const p = this.p, m = this.meta; if (!p || this.lost) return; const rev = p.revision; m.reference = this.ref.tex ? this.ref.state() : null; m.log = this.log.list; m.frame ??= 'natural';
    this.saving = (async () => { const th = await out.thumbnail(this.engine, p), r = await store.saveProject(this.engine, m, p, this.palette, th, this.inXR ? 2 : 8); if (this.meta === m) this.rev = rev; write('atelier.last', m.id); this.lastSave = performance.now(); this.saveInfo = r; const i = this.projects.findIndex((q) => q.id === m.id), rec = { ...m }; if (i >= 0) this.projects[i] = rec; else this.projects.unshift(rec); })();
    try { await this.pump(this.saving); if (loud) { this.toast('Saved'); this.bus.emit('save'); } this.saveError = null; } catch (e) { this.saveError = e; console.warn('save', e); this.toast(e?.name === 'QuotaExceededError' ? 'Storage is full. Delete or export old paintings, then save again.' : 'Saving failed. Your painting is still open; export it to be safe.', 8000); } finally { this.saving = null; }
  }
  autosave(force) { if (!this.p || this.lost || !this.worthSaving || this.p.revision === this.rev || (this.studio.contact && !force)) return Promise.resolve(); return this.save(false); }
  async finishPainting(guided) { this.progress.finish({ id: this.meta.id, at: Date.now(), guided: !!guided }); this.meta.finished = Date.now(); await this.save(false); }
  rename(n) { if (!n) return; this.meta.name = n; this.bus.emit('name'); this.meta.strokes = Math.max(1, this.meta.strokes || 0); this.save(false); }
  async export(kind) {
    const n = out.safeName(this.meta.name); this.toast('Preparing the file...'); try { let b, f; if (kind === 'atelier') { await this.save(false); b = await store.exportArchive(this.meta.id); f = `${n}.atelier`; } else if (kind === 'glb') { b = await this.pump(out.exportGlb(this.engine, this.p, this.meta.phys)); f = `${n}.glb`; } else { b = await this.pump(out.exportImage(this.engine, this.p, kind)); f = `${n}${{ normal: '-normal', height: '-height', transparent: '-transparent' }[kind] || ''}.${kind === 'jpeg' ? 'jpg' : 'png'}`; } this.lastExport = { name: f, size: b.size, blob: b }; out.download(b, f); this.bus.emit('export', { kind }); this.toast(`Saved to your downloads: ${f}`, 5000); } catch (e) { console.warn(e); this.toast(`Export failed. ${e.message || ''}`); }
  }
  async importFile(file) { try { const id = await store.importArchive(file); await this.refreshProjects(); await this.openProject(id); this.toast('Project imported'); this.nav.refresh(); } catch (e) { this.toast(e.message || 'That file could not be imported.', 6000); } }
  async backup() { const o = { app: 'Atelier VR', kind: 'progress', progress: this.progress.p, settings: this.s.json(), palettes: this.palettes, brushes: this.studio.custom }; out.download(new Blob([JSON.stringify(o)], { type: 'application/json' }), 'atelier-progress.json'); }
  async restore(f) { try { const o = JSON.parse(await f.text()); if (o.kind !== 'progress') throw new Error(); this.progress.p = migrateProgress(o.progress); await this.progress.flush(); if (Array.isArray(o.palettes)) { this.palettes = o.palettes; this.savePalettes(); } if (Array.isArray(o.brushes)) { this.studio.custom = o.brushes; this.saveBrushes(); } this.toast('Progress restored'); this.nav.refresh(); } catch { this.toast('That is not an Atelier VR progress file.'); } }
  freshCanvas() { this.p.clearLayer(); this.log.list.length = 0; this.nav.refresh(); this.toast('Fresh canvas. Undo brings the old one back.'); }
  undo() { this.studio.lift(); const l = this.p.undo(); if (l) { if (l === 'Stroke') this.log.undo(); this.bus.emit('undo'); this.hud(); } else this.toast('Nothing to undo'); }
  redo() { this.studio.lift(); const l = this.p.redo(); if (l) { if (l === 'Stroke') this.log.redo(); this.bus.emit('redo'); this.hud(); } else this.toast('Nothing to redo'); }
  dry() { this.studio.lift(); this.p.dry(); this.log.add({ t: 'dry' }); this.bus.emit('dry'); this.toast('The paint is dry'); }

  // --- cleaning station ---
  get tools() { return TOOLS; }
  rinse() { this.studio.rinse(0.06); this.studio.stat(true); this.audio.play('water'); this.bus.emit('rinse'); this.bus.emit('clean', { how: 'water' }); this.muddy(); }
  wipe() { this.studio.rinse(0.02); this.studio.stat(true); this.audio.play('place'); this.bus.emit('wipe'); this.bus.emit('clean', { how: 'cloth' }); }
  rinseAll() { this.studio.rinse(0); this.studio.stat(true); this.audio.play('water'); this.bus.emit('rinse'); this.bus.emit('clean', { how: 'button' }); this.muddy(); }
  dipMedium() { this.studio.addMedium(this.studio.cap * 0.18); this.audio.play('water'); this.bus.emit('medium'); }
  /** The water slowly takes on the colour of what was rinsed off. */
  muddy() { const c = this.studio.brushInfo; if (c.rgb && c.load > 0.01) this.ws.jar.userData.water.material.uniforms.uTint.value.lerp(new THREE.Color(`rgb(${c.rgb})`), Math.min(0.35, c.load)); }
  freshWater() { this.ws.jar.userData.water.material.uniforms.uTint.value.set('#a9c3cc'); this.audio.play('water'); }
  flipView() { const u = this.ws.canvas.mat.uniforms.uFlip; u.value = u.value ? 0 : 1; this.toast(u.value ? 'Mirror view: check your drawing' : 'Normal view'); this.nav.refresh(); }
  setSelection(a, b) { const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y); this.studio.selection = w > 8 && h > 8 ? { px: [x0 + w / 2, y0 + h / 2, w / 2, h / 2], rect: [x0, y0, x0 + w, y0 + h], kind: this.selKind || 1 } : null; this.selBox(); }
  selBox() { const s = this.studio.selection, P = this.p; if (!this.selMesh) { this.selMesh = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e3a63a' })); this.selMesh.position.z = 0.002; this.selMesh.frustumCulled = false; this.ws.canvas.group.add(this.selMesh); } this.selMesh.visible = !!s; if (!s) return; const [x0, y0, x1, y1] = s.rect, W = this.ws.canvas.w, H = this.ws.canvas.h, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, pts = []; const flip = this.ws.canvas.mat.uniforms.uFlip.value; const add = (x, y) => pts.push(new THREE.Vector3((flip ? -1 : 1) * (x / P.w - 0.5) * W, (y / P.h - 0.5) * H, 0)); if (s.kind === 2) for (let i = 0; i < 48; i++) add(cx + (Math.cos((i / 48) * 6.283) * (x1 - x0)) / 2, cy + (Math.sin((i / 48) * 6.283) * (y1 - y0)) / 2); else { add(x0, y0); add(x1, y0); add(x1, y1); add(x0, y1); } this.selMesh.geometry.setFromPoints(pts); }
  showPanel(v) { const e = this.dom.panel; e.hidden = v === undefined ? !e.hidden : !v; if (this.inXR) return; document.body.classList.toggle('open', !e.hidden); this.desktop.layout(); }

  // --- colour helpers ---
  remember(rgb) { const h = typeof rgb === 'string' ? rgb : `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`; if (this.recent[0] === h) return; this.recent = [h, ...this.recent.filter((x) => x !== h)].slice(0, 16); }
  savePalettes() { write('atelier.palettes', this.palettes); } saveBrushes() { write('atelier.brushes', this.studio.custom); write('atelier.favorites', this.studio.favorites); }
  async pickColor(board, px) { const P = board.p, s = 5 / P.w; P.update(true); this.engine.begin(); const d = await this.engine.snapshot(P.display, 4, 4, [Math.max(0, px.x / P.w - s / 2), Math.max(0, px.y / P.h - s / 2), s, s]); const c = [0, 0, 0]; for (let i = 0; i < 16; i++) for (let k = 0; k < 3; k++) c[k] += d[i * 4 + k] / 16; const hex = `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`; this.pickMode = false; this.useColor(hex); return hex; }
  useColor(hexOrMix, hex) { this.studio.loadBrush(hexOrMix); this.color = hex || (typeof hexOrMix === 'string' ? hexOrMix : null); if (this.color) this.remember(this.color); this.hud(); this.nav.refresh(); }
  layOut(paints, tool) { this.studio.cleanPalette(); const all = this.ws.pigments; paints.forEach((id, k) => { const i = all.findIndex((p) => p.id === id); if (i >= 0) this.studio.squeeze(i, [paints.length > 1 ? 0.1 + (0.8 * k) / (paints.length - 1) : 0.5, 0.85], Math.min(0.05, 0.36 / paints.length)); }); if (tool) this.studio.setTool(tool); this.toast('Paints are on your palette'); }

  // --- guides ---
  showGuide(tex) { const g = this.ws.guide; if (g.material.map !== tex) { g.material.map = tex; g.material.needsUpdate = true; } g.visible = true; } hideGuide() { this.ws.guide.visible = false; } setGhostRef(u) { this.ref.setGuide(u); }
  gridOverlay(kind = this.gridKind || 'none') {
    this.gridKind = kind; const g = this.ws.grid; if (kind === 'none') { g.visible = false; return; } const c = (this.gridC ||= document.createElement('canvas')), W = 1024, H = Math.round((1024 * this.ws.canvas.h) / this.ws.canvas.w); c.width = W; c.height = H; const x = c.getContext('2d'), ln = (a, b, d, e) => { for (const [s, w] of [['rgba(255,255,255,.8)', 5], ['rgba(180,60,40,.9)', 2]]) { x.strokeStyle = s; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); } };
    if (kind === 'thirds') for (const k of [1 / 3, 2 / 3]) { ln(W * k, 0, W * k, H); ln(0, H * k, W, H * k); } else if (kind === 'grid') { const n = 8; for (let i = 1; i < n; i++) ln((W * i) / n, 0, (W * i) / n, H); for (let y = W / n; y < H; y += W / n) ln(0, y, W, y); } else if (kind === 'center') { ln(W / 2, 0, W / 2, H); ln(0, H / 2, W, H / 2); ln(0, 0, W, H); ln(W, 0, 0, H); } else { const hz = H * 0.42, V = kind === 'persp1' ? [[W / 2, hz]] : [[-W * 0.1, hz], [W * 1.1, hz]]; ln(0, hz, W, hz); for (const [vx, vy] of V) for (let a = 0; a < 24; a++) { const t = (a / 24) * Math.PI * 2; ln(vx, vy, vx + Math.cos(t) * W * 2, vy + Math.sin(t) * W * 2); } }
    this.gridT?.dispose(); this.gridT = new THREE.CanvasTexture(c); this.gridT.colorSpace = THREE.SRGBColorSpace; g.material.map = this.gridT; g.material.opacity = 0.7; g.material.needsUpdate = true; g.visible = true;
  }

  // --- academy ---
  async begin(kind, id, item, step, canvas = {}) {
    this.leaveGallery(); this.voice.stop(); this.session?.dispose(); this.session = null; const saved = this.projects.find((p) => p.lesson === `${kind}:${id}` && !p.finished && step); if (saved) await this.openProject(saved.id, false); else await this.newPainting({ aspect: item.aspect || 4 / 3, name: item.title, collection: kind === 'project' ? 'Guided paintings' : 'Academy', lesson: `${kind}:${id}`, ...canvas });
    this.session = new Session(this, kind, id, item, step || 0); this.nav.stack = [this.pages.home, this.session.page]; this.nav.refresh(); this.desktop.view = 'lesson'; this.frameLesson(); this.xr.showPanel();
  }
  startLesson(id, step) { const l = lessonById(id); return this.begin(l.program === 'A' ? 'tutorial' : 'lesson', id, l, step); }
  startProject(id, step) { return this.begin('project', id, scenes[id], step, { ground: '#f3ead8' }); }
  startPractice(id) { return this.begin('practice', id, PRACTICE.find((p) => p.id === id), 0); }
  startChallenge() { const c = challengeFor(); return this.begin('challenge', c.id, c, 0); }
  startKey(k, step) { const r = resolve(k); if (!r) return undefined; return r.kind === 'challenge' ? this.begin('challenge', r.item.id, r.item, 0) : r.kind === 'practice' ? this.startPractice(r.item.id) : r.kind === 'project' ? this.startProject(r.id, step) : this.startLesson(r.item.id, step); }
  continueAcademy() { const l = this.progress.p.last, ok = resolve(l?.key); return this.startKey(ok ? l.key : this.progress.next, ok ? l.step || 0 : 0); }
  restartSession() { const s = this.session; if (s) this.begin(s.kind, s.id, s.item, 0, { ground: this.meta.ground }); }
  async endSession(to = 'learn') { this.session?.dispose(); this.session = null; await this.autosave(true); this.nav.stack = [this.pages.home, this.pages[to]]; if (to === 'gallery') this.openGallery(); this.nav.refresh(); this.desktop.setView('studio'); }

  // --- gallery ---
  openGallery() { this.autosave(true).then(() => { this.nav.refresh(); if (this.wall) this.showWall(0); }); this.bus.emit('gallery'); }
  async showWall(page) { this.wall = true; this.ws.root.visible = false; this.studio.hold.visible = false; await this.gallery.show(this.pages.sorted(), page); this.desktop.setView('gallery'); this.nav.refresh(); }
  leaveGallery() { if (!this.wall) return; this.wall = false; this.gallery.hide(); this.ws.root.visible = true; this.desktop.setView('studio'); }
  // --- time-lapse ---
  async playTimelapse(again) { const list = structuredClone(this.log.list); if (!list.length) { this.toast('Paint something first. Strokes are recorded as you go.'); return; } if (this.session) await this.endSession('studio'); const P = this.p, k = Math.min(1, 1024 / Math.max(P.w, P.h)); this.stopTimelapse(); const q = new Painting(this.engine, { w: Math.round(P.w * k), h: Math.round(P.h * k), material: P.materialId, ground: P.ground, relief: 0.8 }); q.shape = P.shape; this.ws.demo.setPainting(q, 0.5); this.ws.demo.group.visible = true; this.relight(); const r = new ScriptRunner(this.engine, q); r.setScript(list); r.speed = 1; this.tl = { r, q, n: list.length, speed: 8, acc: 0 }; this.desktop.setView('lesson'); if (!again) this.nav.push(this.pages.timelapse); else this.nav.refresh(); }
  stopTimelapse() { if (!this.tl) return; this.tl.r.dispose(); this.tl.q.dispose(); this.tl = null; this.ws.demo.group.visible = false; }

  // --- view, feedback ---
  recenter() { if (this.inXR) this.xr.recenter(); else this.desktop.setView('studio'); this.bus.emit('recenter'); }
  resetWorkspace() { this.ws.reset(); this.ws.root.position.set(0, 0, 0); this.ws.root.rotation.set(0, 0, 0); this.recenter(); this.relight(); this.persist(); }
  /** Keep the demonstration board in view while it is up, and use the whole view for the canvas otherwise. */
  frameLesson() { const d = this.desktop; if (d && (d.view === 'lesson' || d.view === 'studio')) d.setView(this.ws.demo.group.visible ? 'lesson' : 'studio'); }
  toast(t, ms = 3200) { const e = this.dom.toast; if (e) { e.textContent = t; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), ms); } this.xr?.caption(t, ms); }
  subtitle(t) { const e = this.dom.sub; if (e) { e.textContent = t; e.classList.toggle('on', !!t); clearTimeout(this.stt); if (t) this.stt = setTimeout(() => e.classList.remove('on'), 2500 + t.length * 75); } if (t && this.inXR && !this.panel.visible) this.xr.caption(t, 2500 + t.length * 75); }
  hud() { this.desktop?.hud(); }
  resize() { if (this.inXR) return; const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * Math.min(1, this.s.renderScale)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.desktop?.layout(); this.camera.updateProjectionMatrix(); }

  // --- the only loop ---
  loop(t, frame) {
    if (this.lost) return; this.running = true; const now = performance.now(), raw = now - this.last, dt = Math.min(0.1, Math.max(0.001, raw / 1000)); this.last = now;
    this.engine.inFrame = true;
    try {
      this.engine.tick(); if (this.inXR) this.xr.update(frame, dt); else this.desktop.update(dt); const T = performance.now(); this.session?.update(dt); if (this.tl) this.tickTimelapse(dt); const g = this.session?.runner, demo = this.session?.step.k; this.ghost.update(g && !this.session.next && ['demo', 'along', 'stage'].includes(demo) ? g : null, this.s.ghostWhere === 'canvas' ? this.ws.canvas : this.ws.demo, dt); this.env.update(dt);
      if (this.s.drying !== 'wet' && this.p && !this.studio.contact) { this.dryT = (this.dryT || 0) + dt; if (this.dryT > 4) { const f = this.s.drying === 'instant' ? 1 : 1 - Math.exp(-this.dryT / (this.s.dryMinutes * 20)); this.dryT = 0; if (this.lastPaint !== this.dried || f < 1) { this.p.ageDry(f); if (f === 1) this.dried = this.lastPaint; } } }
      this.mipTick++; const m = !this.studio.contact || this.mipTick % this.s.mipEvery === 0; this.p?.update(m); this.palette.update(m); this.panel.update(); this.diag.frame(raw, performance.now() - T);
      if (!this.saving && !this.studio.contact && this.p?.revision !== this.rev && (now - this.lastPaint > 1500 || now - this.lastSave > 45000)) { if (this.worthSaving) this.autosave(); else this.rev = this.p.revision; }
    } catch (e) { this.fault(e); }
    if (this.engine.used) { this.engine.used = false; const r = this.renderer, rt = r.getRenderTarget(); r.resetState(); r.setRenderTarget(rt); } this.renderer.render(this.scene, this.camera); this.engine.inFrame = false;
  }
  tickTimelapse(dt) { const l = this.tl; if (l.paused) return; if (l.speed >= 60) l.r.runInstant(6); else for (let i = 0; i < 3 && !l.r.done; i++) { l.r.speed = l.speed / 3 * 1.0; l.r.advance(dt); } l.q.update(true); l.acc += dt; if (l.acc > 0.5 || l.r.done !== l.was) { l.acc = 0; l.was = l.r.done; this.nav.refresh(); } }
  /** One broken feature must not take the studio down or lose the painting. */
  fault(e) { this.faults = (this.faults || 0) + 1; if (this.faults < 6) console.error(e); this.lastFault = String(e?.message || e); if (this.faults === 1) { this.toast('Something went wrong. Your painting is safe and has been saved.'); this.studio.contact = null; this.autosave(true); } if (this.session && this.faults % 30 === 0) { this.session.dispose(); this.session = null; } }
}
export { THREE, groundOf, newId };
