import { TILE, TileStore } from '../painting/engine.js';
import { hexToLinear } from '../pigments/km.js';

export const MATERIALS = {
  linen: { name: 'Fine linen', kind: 0, tooth: 0.8, weave: 0.35, scale: 1 }, cotton: { name: 'Cotton', kind: 1, tooth: 1, weave: 0.5, scale: 1 }, rough: { name: 'Rough canvas', kind: 2, tooth: 1.35, weave: 0.9, scale: 1 },
  smooth: { name: 'Smooth canvas', kind: 3, tooth: 0.35, weave: 0.15, scale: 1 }, wood: { name: 'Primed wood', kind: 4, tooth: 0.7, weave: 0.5, scale: 1 }, paper: { name: 'Textured paper', kind: 5, tooth: 1.1, weave: 0.7, scale: 1 }, palette: { name: 'Palette', kind: 6, tooth: 0.05, weave: 0, scale: 1 }
};
export const FORMATS = { landscape: ['Landscape', 4 / 3], portrait: ['Portrait', 3 / 4], square: ['Square', 1], panoramic: ['Panoramic', 2.2], circular: ['Circular', 1] };
export const GROUNDS = { white: '#f7f6f2', 'warm white': '#f3ead8', beige: '#dccbab', gray: '#8f8f8c', black: '#1c1b1b' };
export const BLENDS = ['Normal', 'Multiply', 'Screen', 'Overlay'];
export const groundOf = (hex) => [...hexToLinear(hex).map(Math.sqrt), 1];
let uid = 0; const newId = () => Date.now().toString(36) + (uid++).toString(36) + Math.floor(Math.random() * 1e6).toString(36);
export { newId };

/** A stack of simulated paint layers plus its display textures, undo history and dirty tracking. */
export class Painting {
  constructor(engine, { w, h, material = 'linen', ground = GROUNDS.white, undoMB = 0, relief = 1, layers = null }) {
    Object.assign(this, { e: engine, w, h, ground, relief, shape: 'rect' }); this.setMaterial(material); this.grainScale = (2048 / Math.max(w, h)) / 512 * 1;
    this.display = engine.createDisplay(w, h); this.layers = []; this.activeIndex = 0; this.undoStack = []; this.redoStack = []; this.stroke = null; this.selection = null;
    this.store = undoMB ? new TileStore(engine, undoMB) : null; this.undoLimit = 200; this.saveDirty = new Set(); this.revision = 0; this.log = null;
    if (!layers) this.layers.push(this.makeLayer('Canvas', groundOf(ground)));
    this.dirty = [0, 0, w, h];
  }
  setMaterial(id) { this.materialId = id; this.material = MATERIALS[id] || MATERIALS.linen; this.dirty = this.w ? [0, 0, this.w, this.h] : null; }
  makeLayer(name, ground = [0, 0, 0, 0]) { return { id: newId(), name, surface: this.e.createSurface(this.w, this.h, ground), ground, opacity: 1, visible: true, locked: false, blend: 0 }; }
  get active() { return this.layers[this.activeIndex]; }
  get activeGround() { return this.active.ground; }
  get canPaint() { const a = this.active; return !!a && a.visible && !a.locked; }
  get bytes() { return this.layers.reduce((s, l) => s + l.surface.bytes, 0) + this.display.bytes; }

  mark(r, layer = this.active) {
    const d = this.dirty; this.dirty = d ? [Math.min(d[0], r[0]), Math.min(d[1], r[1]), Math.max(d[2], r[2]), Math.max(d[3], r[3])] : [...r];
    for (let y = Math.floor(r[1] / TILE); y * TILE < r[3]; y++) for (let x = Math.floor(r[0] / TILE); x * TILE < r[2]; x++) this.saveDirty.add(`${layer.id}/${x}/${y}`);
    this.revision++;
  }
  markAll(layer) { for (const l of layer ? [layer] : this.layers) this.mark([0, 0, this.w, this.h], l); }

  // --- undo ---
  beginEdit(label = 'Stroke') { this.endEdit(); if (this.store) this.stroke = { label, layer: this.active, tiles: new Map(), full: false }; }
  touch(x0, y0, x1, y1) {
    const s = this.stroke; if (!s) return;
    for (let ty = Math.max(0, Math.floor(y0 / TILE)); ty * TILE < Math.min(this.h, y1); ty++) for (let tx = Math.max(0, Math.floor(x0 / TILE)); tx * TILE < Math.min(this.w, x1); tx++) {
      const k = ty * 1024 + tx; if (s.tiles.has(k)) continue;
      let id = this.store.alloc(); while (id === null && this.undoStack.length) { this.evict(this.undoStack.shift()); id = this.store.alloc(); }
      if (id === null) { s.full = true; return; } // one edit larger than the whole budget cannot be undone
      this.store.save(s.layer.surface, tx, ty, id); s.tiles.set(k, id);
    }
  }
  endEdit(extra) {
    const s = this.stroke; this.stroke = null; if (!s && !extra) return;
    if (s?.full) { this.evict(s); this.clearHistory(); return; }
    if (s && !s.tiles.size && !extra) return;
    this.pushEdit({ tiles: new Map(), ...s, ...extra });
  }
  pushEdit(e) { this.redoStack.forEach((r) => this.evict(r)); this.redoStack = []; this.undoStack.push(e); while (this.undoStack.length > this.undoLimit) this.evict(this.undoStack.shift()); }
  evict(e) { e.tiles?.forEach((id) => this.store.release(id)); e.drop?.(e); }
  clearHistory() { [...this.undoStack, ...this.redoStack].forEach((e) => this.evict(e)); this.undoStack = []; this.redoStack = []; }
  swap(e, dir) {
    if (dir < 0) e.undo?.(); // structural part first when undoing
    for (const [k, id] of e.tiles || []) {
      const tx = k % 1024, ty = Math.floor(k / 1024), S = e.layer.surface; let n = this.store.alloc();
      if (n === null) { const o = (dir < 0 ? this.undoStack : this.redoStack).shift(); if (o) { this.evict(o); n = this.store.alloc(); } }
      if (n !== null) this.store.save(S, tx, ty, n);
      this.store.restore(S, tx, ty, id); this.store.release(id); if (n === null) e.tiles.delete(k); else e.tiles.set(k, n);
      this.mark([tx * TILE, ty * TILE, Math.min(this.w, (tx + 1) * TILE), Math.min(this.h, (ty + 1) * TILE)], e.layer);
    }
    if (dir > 0) e.redo?.();
  }
  undo() { if (this.stroke) this.endEdit(); const e = this.undoStack.pop(); if (!e) return null; this.e.begin(); this.swap(e, -1); this.redoStack.push(e); return e.label; }
  redo() { const e = this.redoStack.pop(); if (!e) return null; this.e.begin(); this.swap(e, 1); this.undoStack.push(e); return e.label; }

  // --- layers ---
  addLayer(name) {
    const l = this.makeLayer(name || `Layer ${this.layers.length + 1}`), i = this.activeIndex + 1; this.insert(l, i);
    this.structural('Add layer', () => this.remove(l), () => this.insert(l, i), l); return l;
  }
  insert(l, i) { this.layers.splice(i, 0, l); this.activeIndex = i; this.markAll(l); }
  remove(l) { const i = this.layers.indexOf(l); if (i < 0) return; this.layers.splice(i, 1); this.activeIndex = Math.max(0, Math.min(this.activeIndex, this.layers.length - 1)); this.dirty = [0, 0, this.w, this.h]; this.revision++; }
  structural(label, undo, redo, owned) { const drop = () => { if (owned && !this.layers.includes(owned)) this.e.free(owned.surface); }; if (this.store) this.pushEdit({ label, tiles: new Map(), undo, redo, drop }); }
  deleteLayer(i = this.activeIndex) { if (this.layers.length < 2) return false; const l = this.layers[i]; this.remove(l); this.structural('Delete layer', () => this.insert(l, i), () => this.remove(l), l); return true; }
  duplicateLayer() { const a = this.active, l = this.makeLayer(`${a.name} copy`, a.ground), i = this.activeIndex + 1; Object.assign(l, { opacity: a.opacity, blend: a.blend }); this.e.copyRect(a.surface, 0, 0, l.surface, 0, 0, this.w, this.h); this.insert(l, i); this.structural('Duplicate layer', () => this.remove(l), () => this.insert(l, i), l); return l; }
  moveLayer(d) { const i = this.activeIndex, j = i + d; if (j < 0 || j >= this.layers.length) return; const f = (a, b) => { [this.layers[a], this.layers[b]] = [this.layers[b], this.layers[a]]; this.activeIndex = b; this.dirty = [0, 0, this.w, this.h]; this.revision++; }; f(i, j); this.structural('Move layer', () => f(j, i), () => f(i, j)); }
  mergeDown() {
    const i = this.activeIndex; if (i < 1) return false; const up = this.layers[i], low = this.layers[i - 1]; if (low.locked) return false;
    this.activeIndex = i - 1; this.beginEdit('Merge layers'); this.touch(0, 0, this.w, this.h); this.e.begin(); if (up.visible) this.e.merge(low.surface, up.surface, up.opacity);
    this.remove(up); this.activeIndex = i - 1; this.markAll(low);
    this.endEdit({ label: 'Merge layers', layer: low, undo: () => this.insert(up, i), redo: () => { this.remove(up); this.activeIndex = i - 1; }, drop: () => { if (!this.layers.includes(up)) this.e.free(up.surface); } }); return true;
  }
  setLayer(l, props) { Object.assign(l, props); this.dirty = [0, 0, this.w, this.h]; this.revision++; }
  dry(all = true) { const keep = this.activeIndex; for (const l of all ? this.layers : [this.active]) { this.activeIndex = this.layers.indexOf(l); this.beginEdit('Dry paint'); this.touch(0, 0, this.w, this.h); this.e.begin(); this.e.dry(l.surface); this.markAll(l); this.endEdit(); } this.activeIndex = keep; }
  /** Slow drying: not an undo step, called every few seconds. */
  ageDry(f) { this.e.begin(); for (const l of this.layers) { this.e.dry(l.surface, f); this.markAll(l); } }
  clearLayer(l = this.active) { this.beginEdit('Clear layer'); this.touch(0, 0, this.w, this.h); this.e.clear(l.surface, l.ground); this.markAll(l); this.endEdit(); }
  flip(horizontal) {
    const go = () => { this.e.begin(); const m = horizontal ? [-1, 0, 0, 1] : [1, 0, 0, -1]; for (const l of this.layers) { const n = this.e.transformed(l.surface, this.w, this.h, m); this.e.free(l.surface); l.surface = n; } this.markAll(); };
    this.clearHistory(); go(); if (this.store) this.pushEdit({ label: 'Flip', tiles: new Map(), undo: go, redo: go });
  }

  /** Refresh display textures if anything changed. */
  update(mips = true) {
    if (!this.dirty) { if (this.mipPending && mips) { this.e.begin(); this.e.mips(this.display); this.mipPending = false; return true; } return false; }
    const r = this.dirty.map((v, i) => (i < 2 ? Math.max(0, v - 1) : Math.min(i === 2 ? this.w : this.h, v + 1))); this.dirty = null; this.e.begin();
    const res = Math.max(this.w, this.h) / 2048;
    this.e.compose(this.layers.filter((l) => l.visible && l.opacity > 0), this.display, r, { grainTex: this.e.grain(this.material.kind), grainScale: this.grainScale, relief: 0.55 * this.relief * Math.max(0.5, res), weave: this.material.weave });
    if (mips) { this.e.mips(this.display); this.mipPending = false; } else this.mipPending = true;
    return true;
  }
  dispose() { this.clearHistory(); this.layers.forEach((l) => this.e.free(l.surface)); this.e.free(this.display); this.store?.dispose(); this.layers = []; }
}
