/*
 Deliberate palm-menu gesture: palm faces the head and is steady, pinch, release, pinch again inside
 the window. Every condition is checked on every sample, so ordinary hand movement cannot open it.
 Pure logic (no WebXR), so it is unit tested.
*/
export class PalmMenuGesture {
  constructor(o = {}) { Object.assign(this, { gap: 650, minGap: 90, cooldown: 1200, closeAt: 0.018, openAt: 0.034, faceDot: 0.62, maxSpeed: 0.22, steadyMs: 180, ...o }); this.reset(); this.readyAt = 0; }
  reset() { this.stage = 0; this.pinched = false; this.steadySince = null; this.t1 = 0; }
  /** s: { t ms, tracked, facing -1..1, speed m/s, pinch metres, busy } -> 'open' | 'armed' | 'first' | null */
  update(s) {
    if (!s.tracked || s.busy || s.t < this.readyAt) { this.reset(); return null; }
    const steady = s.facing > this.faceDot && s.speed < this.maxSpeed; if (!steady) { if (this.stage === 0 || s.facing < this.faceDot - 0.15 || s.speed > this.maxSpeed * 2) { this.reset(); return null; } } else this.steadySince ??= s.t;
    if (this.stage === 0 && s.t - (this.steadySince ?? s.t) < this.steadyMs) { this.pinched = s.pinch < this.openAt; return null; } // a pinch held while turning the palm does not count
    const was = this.pinched; if (was ? s.pinch > this.openAt : s.pinch < this.closeAt) this.pinched = !was;
    if (this.stage && s.t - this.t1 > this.gap) { this.stage = 0; if (this.pinched) { this.steadySince = s.t; return null; } }
    if (!was && this.pinched) { if (this.stage === 0) { this.stage = 1; this.t1 = s.t; } else if (this.stage === 2 && s.t - this.t1 >= this.minGap) { this.reset(); this.readyAt = s.t + this.cooldown; return 'open'; } }
    else if (was && !this.pinched && this.stage === 1) this.stage = 2;
    return this.stage ? 'first' : 'armed';
  }
}
/** Pinch with hysteresis. */
export class Pinch { constructor() { this.on = false; } update(d, sens = 1) { this.on = this.on ? d < 0.032 * sens : d < 0.016 * sens; return this.on; } }
