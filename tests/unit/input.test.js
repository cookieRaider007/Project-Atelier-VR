import { describe, it, expect } from 'vitest';
import { PalmMenuGesture, Pinch } from '../../src/xr/gesture.js';
import { TOOLS, TOOL } from '../../src/brushes/brushes.js';
import { capacity, footprint, dabRates } from '../../src/painting/stroke.js';
const run = (seq, o) => { const g = new PalmMenuGesture(o); let t = 0, opened = 0; for (const [ms, s] of seq) for (const end = t + ms; t < end; t += 11) if (g.update({ t: t + 5000, tracked: true, facing: 0.9, speed: 0.03, pinch: 0.08, busy: false, ...s }) === 'open') opened++; return opened; };
const P = { pinch: 0.01 };
describe('palm menu gesture', () => {
  it('opens on a deliberate double pinch', () => expect(run([[400, {}], [90, P], [150, {}], [90, P], [100, {}]])).toBe(1));
  it('ignores a single pinch', () => expect(run([[400, {}], [120, P], [1500, {}]])).toBe(0));
  it('ignores a double pinch with the palm turned away', () => expect(run([[400, { facing: 0.1 }], [90, { ...P, facing: 0.1 }], [150, { facing: 0.1 }], [90, { ...P, facing: 0.1 }]])).toBe(0));
  it('ignores a double pinch while the hand is moving fast', () => expect(run([[400, { speed: 0.6 }], [90, { ...P, speed: 0.6 }], [150, { speed: 0.6 }], [90, { ...P, speed: 0.6 }]])).toBe(0));
  it('ignores two slow pinches', () => expect(run([[400, {}], [90, P], [900, {}], [90, P], [300, {}]])).toBe(0));
  it('ignores a pinch held while the palm turns to the face', () => expect(run([[300, { ...P, facing: 0 }], [300, P], [150, {}], [90, P], [900, {}]])).toBe(0));
  it('does nothing while the hand is busy or lost', () => { expect(run([[400, { busy: true }], [90, { ...P, busy: true }], [150, { busy: true }], [90, { ...P, busy: true }]])).toBe(0); expect(run([[400, {}], [90, P], [150, { tracked: false }], [90, P]])).toBe(0); });
  it('has a cooldown so it cannot flicker', () => expect(run([[400, {}], [90, P], [150, {}], [90, P], [120, {}], [90, P], [120, {}], [90, P], [100, {}]])).toBe(1));
  it('tolerates tracking jitter around the pinch threshold', () => { const p = new Pinch(); let flips = 0, was = false; for (let i = 0; i < 200; i++) { const v = p.update(0.02 + 0.006 * Math.sin(i)); if (v !== was) flips++; was = v; } expect(flips).toBeLessThan(3); });
});
describe('brush model', () => {
  it('ships 22 complete tools', () => { expect(TOOLS).toHaveLength(22); for (const t of TOOLS) { expect(t.min).toBeLessThan(t.max); expect(t.size).toBeGreaterThanOrEqual(t.min); expect(t.about.length).toBeGreaterThan(10); } });
  it('widens with pressure', () => { for (const id of ['round', 'filbert', 'liner']) { const a = footprint(TOOL[id], 40, 0.1), b = footprint(TOOL[id], 40, 0.9); expect(b[0]).toBeGreaterThan(a[0]); } });
  it('runs out of paint: a dry brush sooner than a liner', () => { expect(capacity(TOOL.dry)).toBeLessThan(capacity(TOOL.landscape)); for (const t of TOOLS) expect(capacity(t)).toBeGreaterThan(0); });
  it('keeps every exchange rate inside 0..1 at any spacing', () => { for (const t of TOOLS) for (const st of [0.3, 2, 20, 200]) for (const r of dabRates(t, [12, 4], st).slice(0, 3)) { expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(1); } });
  it('moves the same total paint whatever the dab spacing', () => { const t = TOOL.filbert, keep = (st) => (1 - dabRates(t, [12, 4], st)[1]) ** (8 / st); expect(keep(1)).toBeCloseTo(keep(4), 2); });
});
