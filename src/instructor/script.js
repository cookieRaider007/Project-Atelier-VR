import { TOOL } from '../brushes/brushes.js';
import { StrokeDriver, capacity } from '../painting/stroke.js';
import { mix as mixOf, paintFromHex } from '../pigments/pigments.js';
const mix = (m) => (typeof m === 'string' ? paintFromHex(m) : mixOf(m));

/*
 A painting script is a list of plain commands in canvas-relative units (x, y from the top left in
 0..1, size as a fraction of canvas width). The same data drives reference artwork, the ghost
 instructor, guides and assessment.
   { t:'stroke', tool, size, mix, mix2, load, pts:[[x,y,p],...], p, ang (deg, or omitted = across the motion), speed, keep }
   { t:'blob', x, y, r, h, mix }   { t:'dry' }   { t:'wait', s }
*/
export function smoothPath(pts, n = 14) {
  if (pts.length < 2) return pts.map((p) => [...p]);
  const out = [], g = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) {
    const t = k / n, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    out.push([0, 1, 2].map((j) => { const [A, B, C, D] = [a[j] ?? 1, b[j] ?? 1, c[j] ?? 1, d[j] ?? 1]; return 0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t * t + (3 * B - A - 3 * C + D) * t * t * t); }));
  }
  const e = pts[pts.length - 1]; out.push([e[0], e[1], e[2] ?? 1]); return out;
}

export class ScriptRunner {
  constructor(engine, painting, { lefty = false } = {}) {
    this.e = engine; this.p = painting; this.brush = engine.createBrush(); this.driver = new StrokeDriver(engine); this.driver.maxDabs = 200; this.lefty = lefty;
    this.cmds = []; this.i = 0; this.phase = 'idle'; this.t = 0; this.speed = 1; this.paused = false; this.pose = { x: 0.5, y: 0.5, p: 0, down: false, ang: 0, tool: 'round', lift: 1 }; this.loadedMix = null;
  }
  setScript(cmds) { this.cmds = cmds; this.i = 0; this.phase = 'idle'; this.t = 0; this.driver.active = false; }
  get done() { return this.i >= this.cmds.length; }
  prepare(c) {
    const T = { ...TOOL[c.tool || 'round'], ...c.params }, cap = capacity(T);
    this.e.begin();
    if (!c.keep) this.e.fillBrush(this.brush, { keep: 0, add: c.mix && T.mode < 2 ? cap * (c.load ?? 0.9) : 0, pig: c.mix ? mix(c.mix) : [0, 0, 0, 0], pig2: c.mix2 ? mix(c.mix2) : null, split: c.mix2 ? 1 : 0 });
    const W = this.p.w, H = this.p.h, path = smoothPath(c.pts, c.pts.length > 12 ? 3 : 12).map(([x, y, p]) => [x * W, (1 - y) * H, (p ?? 1) * (c.p ?? 0.5)]);
    let len = 0; const at = [0]; for (let i = 1; i < path.length; i++) at.push((len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])));
    this.cur = { c, T, path, at, len, size: (c.size ?? 0.04) * W, dur: Math.max(0.25, len / W / (c.speed ?? 0.35)), ang: 0 }; this.strokeNo = (this.strokeNo || 0) + 1;
  }
  angleAt(i) {
    const { c, path } = this.cur; if (c.ang !== undefined) return (c.ang * Math.PI) / 180;
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1]; return Math.hypot(dx, dy) < 0.01 ? 0 : Math.atan2(dy, dx) + Math.PI / 2;
  }
  poseAt(f) {
    const { path, at, len } = this.cur, d = f * len; let i = 1; while (i < at.length - 1 && at[i] < d) i++;
    if (path.length < 2) return { x: path[0][0], y: path[0][1], p: path[0][2], angle: this.angleAt(0) };
    const k = at[i] > at[i - 1] ? (d - at[i - 1]) / (at[i] - at[i - 1]) : 1, a = path[i - 1], b = path[i]; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, p: a[2] + (b[2] - a[2]) * k, angle: this.angleAt(i) };
  }
  startStroke() { const { T, c } = this.cur; this.p.beginEdit?.('Demo'); this.driver.begin(this.p, this.brush, T, { ink: c.ink, seed: 0.37 + (this.i % 17) * 0.05, impasto: c.impasto }); }
  other(c) { this.e.begin(); if (c.t === 'dry') this.p.markAll(void this.p.layers.forEach((l) => this.e.dry(l.surface))); else if (c.t === 'blob') { const r = this.e.blob(this.p.active.surface, c.x * this.p.w, (1 - c.y) * this.p.h, c.r * this.p.w, c.h ?? 3, mix(c.mix), this.i); if (r) this.p.mark(r); } }
  /** Run instantly, up to a time budget. Returns true when finished. */
  runInstant(budgetMs = Infinity, until = this.cmds.length) {
    const t0 = performance.now();
    while (this.i < until) {
      const c = this.cmds[this.i];
      if (c.t === 'stroke') {
        this.prepare(c); this.startStroke(); const n = Math.max(2, Math.ceil(this.cur.len / Math.max(6, this.cur.size * 0.5))); this.e.begin();
        for (let k = 0; k <= n; k++) this.driver.sample({ ...this.poseAt(k / n), sizePx: this.cur.size }, 0.016); this.driver.end(); this.p.endEdit?.();
      } else this.other(c);
      this.i++; this.phase = 'idle'; if (performance.now() - t0 > budgetMs) return this.done;
    }
    return true;
  }
  /** Advance the animated demonstration. */
  advance(dt) {
    if (this.paused || this.done) return; let left = Math.min(dt, 0.1) * this.speed, guard = 0;
    while (left > 0 && !this.done && guard++ < 50) {
      const c = this.cmds[this.i];
      if (c.t !== 'stroke') { if (this.phase === 'idle') { this.other(c); this.t = c.t === 'wait' ? c.s : 0.4; this.phase = 'wait'; } this.t -= left; left = 0; if (this.t <= 0) { this.i++; this.phase = 'idle'; } continue; }
      if (this.phase === 'idle') { this.prepare(c); this.from = { ...this.pose }; const key = JSON.stringify([c.tool, c.mix, c.mix2]); this.loading = !c.keep && !!c.mix && key !== this.loadedMix; this.loadedMix = key; this.phase = 'travel'; this.t = 0; this.travel = this.loading ? 1.6 : c.quick ? 0.12 : 0.45; }
      const s = this.poseAt(0), W = this.p.w, H = this.p.h;
      if (this.phase === 'travel') {
        const use = Math.min(left, this.travel - this.t); this.t += use; left -= use; const k = this.t / this.travel, e = k * k * (3 - 2 * k);
        Object.assign(this.pose, { x: this.from.x + (s.x / W - this.from.x) * e, y: this.from.y + (s.y / H - this.from.y) * e, p: 0, down: false, ang: s.angle, tool: this.cur.T.id, lift: Math.sin(Math.PI * k) * 0.6 + (1 - e) * this.from.lift, loading: this.loading ? Math.sin(Math.PI * Math.min(1, k * 1.25)) : 0, size: this.cur.size / W });
        if (this.t >= this.travel - 1e-6) { this.phase = 'draw'; this.t = 0; this.startStroke(); }
      } else {
        const use = Math.min(left, this.cur.dur - this.t); this.t += use; left -= use; const n = Math.max(1, Math.ceil(use / 0.016)); this.e.begin(); let q;
        for (let k = 1; k <= n; k++) { q = this.poseAt((this.t - use + (use * k) / n) / this.cur.dur); this.driver.sample({ ...q, sizePx: this.cur.size }, use / n); }
        if (q) Object.assign(this.pose, { x: q.x / W, y: q.y / H, p: q.p, down: true, ang: q.angle, lift: 0, loading: 0 });
        if (this.t >= this.cur.dur - 1e-6) { this.e.begin(); this.driver.end(); this.p.endEdit?.(); this.i++; this.phase = 'idle'; this.pose.down = false; this.pose.p = 0; }
      }
    }
  }
  dispose() { this.e.free(this.brush); }
}
