import { KIND } from '../brushes/brushes.js';
import { hexToLinear } from '../pigments/km.js';

/** Volume a full brush holds, in thickness units. Pure, so tests can check depletion. */
export const capacity = (t) => Math.max(0.05, t.h0) * Math.min(60, (t.run / Math.max(t.ratio, 0.12)) * 0.5);
/** Footprint half-size in pixels for a pressure in 0..1. */
export function footprint(t, sizePx, p, lean = 0) {
  const w = sizePx * (t.minWidth + (1 - t.minWidth) * Math.min(1, p * 1.6) + t.widen * p * p * (1.2 - t.stiff * 0.6));
  const len = t.ratio >= 0.9 ? 1 + lean * 0.5 : 1 + lean * 1.2 + p * 0.8 * (1.2 - t.stiff);
  return [Math.max(0.8, w / 2), Math.max(0.8, (w * t.ratio * len) / 2)];
}
/** Convert "per brush length" rates into per-dab rates for a given spacing. */
export function dabRates(t, half, step, o = {}) {
  const w = half[0] * 2, len = half[1] * 2, per = Math.min(1, step / len), rate = (x) => 1 - (1 - Math.min(0.98, x)) ** per;
  return [Math.min(0.9, (step / (t.run * w)) * (o.flow ?? 1) * 3), rate(t.pick), 1 - (1 - Math.min(0.97, t.smear)) ** Math.min(1, per * 1.6), rate(t.blur) * 1.4];
}

/**
 * Turns irregular pose samples into evenly spaced dabs. Between samples it follows a smoothed
 * quadratic path, so fast strokes stay curved and gap-free whatever the tracking rate is.
 */
export class StrokeDriver {
  constructor(engine) { this.e = engine; this.active = false; this.maxDabs = 48; this.seed = 1; }
  begin(painting, brush, tool, opt = {}) {
    this.painting = painting; this.brush = brush; this.tool = tool; this.opt = opt; this.active = true; this.prev = null; this.carry = 0; this.idle = 0; this.length = 0; this.count = 0;
    this.shapeSeed = tool.jitter ? 0 : (opt.seed ?? 0.37); this.ink = tool.mode === 2 ? [...hexToLinear(opt.ink || tool.ink), tool.opacity] : [0, 0, 0, 0];
  }
  /** s: {x,y px, p, angle rad, tiltU, lean 0..1, leanDir} */
  sample(s, dt = 0.016) {
    if (!this.active) return; const q = this.prev;
    if (!q) { this.prev = { ...s, mx: s.x, my: s.y }; this.emit(s, Math.max(1, s.sizePx * this.tool.ratio * 0.3), [0, 0]); return; }
    const mid = { x: (q.x + s.x) / 2, y: (q.y + s.y) / 2 }, a = { x: q.mx, y: q.my }, c = { x: q.x, y: q.y };
    const L = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(mid.x - c.x, mid.y - c.y);
    const sizePx = s.sizePx, f0 = footprint(this.tool, sizePx, q.p, q.lean || 0); let step = Math.max(0.75, Math.min(f0[0], f0[1]) * 2 * this.tool.spacing * (this.tool.ratio < 0.9 ? 1.5 : 1));
    if (L / step > this.maxDabs) step = L / this.maxDabs; // a very fast stroke: widen spacing slightly instead of stalling the frame
    let da = s.angle - q.angle; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    let d = step - this.carry, last = { x: a.x, y: a.y };
    if (L > 1e-3) {
      while (d <= L) {
        const t = d / L, u = 1 - t, x = u * u * a.x + 2 * u * t * c.x + t * t * mid.x, y = u * u * a.y + 2 * u * t * c.y + t * t * mid.y, k = t;
        this.emit({ x, y, p: q.p + (s.p - q.p) * k, angle: q.angle + da * k, tiltU: (q.tiltU || 0) + ((s.tiltU || 0) - (q.tiltU || 0)) * k, lean: s.lean || 0, sizePx }, step, [x - last.x, y - last.y]);
        last = { x, y }; d += step;
      }
      this.carry = L - (d - step); this.length += L; this.idle = 0;
    }
    if (L < 0.3) { this.idle += dt; if (this.idle > 0.14) { this.idle = 0.08; this.emit(s, step * 0.15, [0, 0]); } } // resting contact keeps soaking or loading slowly
    this.prev = { ...s, mx: mid.x, my: mid.y };
  }
  end() {
    if (this.active && this.prev) { const q = this.prev, dx = q.x - q.mx, dy = q.y - q.my, L = Math.hypot(dx, dy); if (L > 1) { const n = Math.min(12, Math.ceil(L / Math.max(1, q.sizePx * 0.08))); for (let i = 1; i <= n; i++) this.emit({ ...q, x: q.mx + (dx * i) / n, y: q.my + (dy * i) / n, p: q.p * (1 - (0.5 * i) / n) }, L / n, [dx / n, dy / n]); } }
    this.active = false; this.prev = null;
  }
  emit(s, step, move) {
    const t = this.tool, P = this.painting, o = this.opt; if (s.p <= 0.004) return;
    if (t.jitter) this.shapeSeed = (this.shapeSeed + 0.6180339) % 1;
    const ang = s.angle + (t.jitter ? this.shapeSeed * 6.283 : 0), half = footprint(t, s.sizePx, s.p, s.lean || 0), cap = capacity(t) * (t.mode === 1 ? 1.2 : 1);
    const speed = Math.min(1, Math.hypot(move[0], move[1]) / (half[1] * 2 + 1)), rate = dabRates(t, half, Math.max(step, 0.2), { flow: 1 - 0.25 * speed });
    if (t.mode >= 2) rate[1] = 1 - (1 - t.pick) ** Math.min(1, step / (half[1] * 2) * 2);
    const M = P.material, base = {
      half, press: [s.p, s.tiltU || 0, t.reach ?? 1.4, t.grain * M.tooth], shape: [KIND[t.kind], t.clumps, t.soft, this.shapeSeed], rate, bris: [t.vary, t.density * 0.045, cap, t.dryness * (1.15 - t.wet * 0.5)],
      knife: [t.mode, (0.12 + 1.5 * (1 - s.p)) * t.h0, 3.5 * t.h0 * (o.impasto ?? 1), t.level || 0], spread: t.spread, fill: M.kind === 6 && (t.mode === 1 || (t.mode === 0 && t.smear < 0.5)) ? 1 : 0, ink: [...this.ink.slice(0, 3), t.opacity * Math.min(1, 0.25 + s.p)], ground: P.activeGround, grainTex: this.e.grain(M.kind), grainScale: P.grainScale, sel: P.selection?.px, selKind: P.selection?.kind || 0
    };
    if (t.mode === 0) base.rate[0] *= t.opacity;
    const go = (x, y, a, m) => { const r = { ...base, x, y, ax: [Math.cos(a), Math.sin(a)], move: m }; const R = Math.hypot(half[0], half[1]) + 2; P.touch(x - R, y - R, x + R, y + R); const hit = this.e.dab(P.active.surface, this.brush, r); if (hit) P.mark(hit); };
    go(s.x, s.y, ang, move); const sym = o.symmetry, W = P.w, Hh = P.h;
    if (sym === 'vertical' || sym === 'both') go(W - s.x, s.y, Math.PI - ang, [-move[0], move[1]]);
    if (sym === 'horizontal' || sym === 'both') go(s.x, Hh - s.y, -ang, [move[0], -move[1]]);
    if (sym === 'both') go(W - s.x, Hh - s.y, Math.PI + ang, [-move[0], -move[1]]);
    if (sym === 'radial') for (let i = 1; i < 6; i++) { const r = (i * Math.PI) / 3, c = Math.cos(r), n = Math.sin(r), dx = s.x - W / 2, dy = s.y - Hh / 2; go(W / 2 + dx * c - dy * n, Hh / 2 + dx * n + dy * c, ang + r, [move[0] * c - move[1] * n, move[0] * n + move[1] * c]); }
    this.count++;
  }
}
