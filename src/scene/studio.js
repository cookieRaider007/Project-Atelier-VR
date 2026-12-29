import * as THREE from 'three';
import { TOOLS, TOOL, isWetTool } from '../brushes/brushes.js';
import { StrokeDriver, capacity } from '../painting/stroke.js';
import { PIGMENTS, mix, paintFromHex, mixHex } from '../pigments/pigments.js';
import { buildTool } from './models.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Slots around the palette edge where squeezed paint lands, in palette uv. */
export const slotFor = (i) => { const n = 12, k = i % n, row = Math.floor(i / n); return row === 0 ? [0.1 + (0.8 * k) / (n - 1), 0.86] : [k < 6 ? 0.08 : 0.92, 0.7 - 0.11 * (k % 6)]; };

/** Owns the brushes and decides what a tool tip does to whatever it touches. Input-agnostic. */
export class Studio {
  constructor(engine, ws, settings, bus) {
    this.e = engine; this.ws = ws; this.s = settings; this.bus = bus; this.states = {}; this.sizes = {}; this.custom = []; this.favorites = []; this.toolId = 'filbert'; this.hold = new THREE.Group(); this.tipModel = null;
    this.driver = new StrokeDriver(engine); this.reserve = engine.createBrush(); this.contact = null; this.symmetry = 'none'; this.angle = 0; this.follow = true; this.inkHex = '#1b2a6b'; this.brushInfo = { load: 0, rgb: null }; this.lastLoad = null; this.line = null; this.sandbox = false; this.swirl = 0; this.statAt = 0; this.setTool('filbert');
  }
  baseTool(id) { return TOOL[id] || this.custom.find((c) => c.id === id) || TOOL.round; }
  get tool() { return this.t; } get size() { return this.sizes[this.toolId] ?? this.t.size; }
  set size(v) { this.sizes[this.toolId] = clamp(v, this.t.min, this.t.max * (this.sandbox ? 2 : 1)); }
  get brush() { return (this.states[this.toolId] ||= this.e.createBrush()); }
  get cap() { return capacity(this.t); }
  setTool(id, quiet) {
    if (this.contact) this.lift(); const t = this.baseTool(id); this.toolId = id; this.t = { ...t }; if (this.tipModel) { this.hold.remove(this.tipModel); this.tipModel.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
    this.tipModel = buildTool(t, Math.max(0, TOOLS.findIndex((x) => x.look === t.look && x.id === t.id)), this.s.brushDetail); this.hold.add(this.tipModel); this.ws.rack.userData.slots.forEach((m, i) => { m.visible = TOOLS[i].id !== id; }); this.brushInfo = { load: 0, rgb: null }; this.stat(true); if (!quiet) this.bus.emit('pick', { tool: id });
  }
  stat(now) { if (!isWetTool(this.t)) return; const t = performance.now(); if (!now && t - this.statAt < 260) return; this.statAt = t; if (this.statBusy) { this.statAgain ||= !!now; return; } this.statBusy = true; const id = this.toolId, b = this.brush; this.e.begin(); this.e.readBrush(b, this.cap).then((r) => { if (id === this.toolId) { this.brushInfo = r; this.bus.emit('brush', r); } }, () => {}).finally(() => { this.statBusy = false; if (this.statAgain) { this.statAgain = false; this.stat(true); } }); }
  updateTip(bend = [0, 0, 0, 0]) { const tip = this.tipModel?.userData.tip; if (!tip) return; const u = tip.material.uniforms, b = this.states[this.toolId]; if (b) { if (this.extFor !== b.tex[0]) { this.extCache ||= new Map(); const g = (t) => { if (!this.extCache.has(t)) { const e = new THREE.ExternalTexture(t); e.needsUpdate = true; this.extCache.set(t, e); } return this.extCache.get(t); }; u.tP.value = g(b.tex[0]); u.tV.value = g(b.tex[1]); this.extFor = b.tex[0]; } else if (!u.tP.value) { u.tP.value = this.extCache.get(b.tex[0]); u.tV.value = this.extCache.get(b.tex[1]); } u.uHas.value = 1; u.uCap.value = this.cap; } u.uBend.value.set(...bend); }
  scaleTip() { const t = this.t, k = isWetTool(t) && t.look !== 'knife' ? clamp(this.size / t.size, 0.5, 2.4) : clamp(this.size / t.size, 0.7, 1.6); this.tipModel.scale.set(k, 1 + (k - 1) * 0.35, k); }

  // --- paint sources ---
  loadBrush(mixOrHex, amt = 0.9) { if (!isWetTool(this.t)) { if (typeof mixOrHex === 'string') this.inkHex = mixOrHex; else this.inkHex = mixHex(mixOrHex); return; } const pig = typeof mixOrHex === 'string' ? paintFromHex(mixOrHex) : mix(mixOrHex); this.e.begin(); this.e.fillBrush(this.brush, { keep: this.s.autoClean ? 0 : 0.12, add: this.cap * amt, pig }); this.lastLoad = mixOrHex; const hx = typeof mixOrHex === 'string' ? mixOrHex : mixHex(mixOrHex); this.brushInfo = { load: Math.min(1, amt), rgb: [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16)) }; this.stat(true); this.bus.emit('load', { from: 'direct', mix: mixOrHex }); }
  squeeze(i, uv, r = 0.045, h = 3.4) { const p = this.ws.palP, s = uv || slotFor(i), pg = PIGMENTS[i]; this.e.begin(); const R = this.e.blob(p.active.surface, s[0] * p.w, s[1] * p.h, r * p.w, h, mix({ [pg.id]: 1 }), i + performance.now() * 0.001); if (R) p.mark(R); this.bus.emit('squeeze', { pigment: pg.id }); }
  squeezeHex(hex, uv = [0.5, 0.4]) { const p = this.ws.palP; this.e.begin(); const R = this.e.blob(p.active.surface, uv[0] * p.w, uv[1] * p.h, 0.045 * p.w, 3.4, paintFromHex(hex), 1); if (R) p.mark(R); this.bus.emit('squeeze', { hex }); }
  cleanPalette() { const p = this.ws.palP; this.e.begin(); this.e.clear(p.active.surface, p.active.ground); p.markAll(); this.bus.emit('palette-clean'); }
  rinse(keep) { if (!this.states[this.toolId]) return; this.e.begin(); this.e.fillBrush(this.brush, { keep }); this.stat(); }
  cleanBrush() { this.rinse(0); this.stat(true); this.bus.emit('clean', { how: 'button' }); }
  addMedium(v) { this.e.begin(); this.e.fillBrush(this.brush, { keep: 1, add: v, pig: [0, 0, 0, 0] }); this.stat(); }

  // --- contact with a surface. s: { px, py, p, angle, tiltU, lean, speed } in surface pixels ---
  touch(where, s, dt) {
    const P = where === 'canvas' ? this.ws.canvas.p : this.ws.palP, ppm = where === 'canvas' ? this.ws.canvas.pxPerM : P.w / (this.ws.palW * this.ws.palette.scale.x); if (where === 'canvas' && !P.canPaint) { if (!this.warned) { this.warned = true; this.bus.emit('toast', P.active?.locked ? 'This layer is locked.' : 'This layer is hidden.'); } return; }
    if (this.contact && this.contact.where !== where) this.lift();
    if (!this.contact) {
      if (where === 'palette' && this.s.autoClean && this.lastWhere === 'canvas') this.rinse(0); const unlimited = this.s.unlimitedPaint || this.sandbox; const t = unlimited && where === 'canvas' ? { ...this.t, run: this.t.run * 3, h0: this.t.h0 } : this.t; this.e.begin(); if (unlimited && where === 'canvas' && isWetTool(t)) this.e.copyBrush(this.brush, this.reserve);
      if (where === 'canvas') { P.selection = this.selection || null; P.beginEdit('Stroke'); } this.driver.begin(P, this.brush, t, { ink: t.inkable ? this.inkHex : undefined, symmetry: where === 'canvas' ? this.symmetry : 'none', impasto: this.s.impasto, seed: 0.37 }); this.contact = { where, pts: [], t0: performance.now(), len: 0, unlimited, load0: this.brushInfo.load }; if (where === 'canvas' && this.log) this.log.start(this, P);
    }
    const c = this.contact, q = { x: s.px, y: s.py, p: clamp(s.p, 0, 1), angle: s.angle, tiltU: s.tiltU || 0, lean: s.lean || 0, sizePx: this.size * ppm }; if (this.line && where === 'canvas') this.constrain(q, c);
    this.e.begin(); this.driver.sample(q, dt); const d = Math.hypot(q.x - (c.lx ?? q.x), q.y - (c.ly ?? q.y)); c.len += d; c.speed = d / ppm / Math.max(dt, 0.004); if (c.pts.length < 900 && (!c.pts.length || d > 2)) { c.pts.push([q.x / P.w, 1 - q.y / P.h, q.p, performance.now() - c.t0, q.angle]); } if (where === 'canvas' && this.log) this.log.point(q, P); c.lx = q.x; c.ly = q.y; this.stat();
  }
  constrain(q, c) { c.ox ??= q.x; c.oy ??= q.y; if (this.line === 'line') { const dx = q.x - c.ox, dy = q.y - c.oy, L = Math.hypot(dx, dy); if (L > 4) { const a = (c.dir ??= L > 18 ? Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12) : undefined); if (a === undefined) return; const k = dx * Math.cos(a) + dy * Math.sin(a); q.x = c.ox + Math.cos(a) * k; q.y = c.oy + Math.sin(a) * k; } } else if (this.line === 'circle') { const P = this.ws.canvas.p, cx = P.w / 2, cy = P.h / 2, r = (c.rad ??= Math.hypot(q.x - cx, q.y - cy)), a = Math.atan2(q.y - cy, q.x - cx); q.x = cx + Math.cos(a) * r; q.y = cy + Math.sin(a) * r; } }
  lift() {
    const c = this.contact; if (!c) return; this.contact = null; this.e.begin(); this.driver.end(); this.lastWhere = c.where; if (c.where === 'canvas') { const P = this.ws.canvas.p; P.endEdit(); this.log?.end(); if (c.unlimited && isWetTool(this.t)) this.e.copyBrush(this.reserve, this.brush); } this.stat(true); this.warned = false;
    if (c.pts.length) this.bus.emit('stroke', { where: c.where, tool: this.toolId, group: this.t.group, pts: c.pts, len: c.len / (c.where === 'canvas' ? this.ws.canvas.p.w : this.ws.palP.w), ms: performance.now() - c.t0, load: this.brushInfo.load, load0: c.load0, size: this.size });
  }
}
