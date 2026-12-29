import { describe, it, expect } from 'vitest';
import { mix, mixHex, PIGMENTS, hexToRgb, rgbToHsv, paintFromHex, deltaE, temperature, harmonies } from '../../src/pigments/pigments.js';
import { masstone, linearToHex } from '../../src/pigments/km.js';
const hue = (h) => rgbToHsv(...hexToRgb(h).map((v) => v / 255)), rgb = (m) => hexToRgb(mixHex(m));
describe('pigment mixing', () => {
  it('has 24 distinct pigments', () => { expect(PIGMENTS).toHaveLength(24); expect(new Set(PIGMENTS.map((p) => p.id)).size).toBe(24); });
  it('makes green from yellow and blue, not grey as RGB averaging would', () => { const [h, s] = hue(mixHex({ lemon: 2, cobalt: 1 })); expect(h).toBeGreaterThan(80); expect(h).toBeLessThan(170); expect(s).toBeGreaterThan(0.25); });
  it('makes orange from yellow and red', () => { const [h] = hue(mixHex({ cadyellow: 1, warmred: 0.5 })); expect(h).toBeGreaterThan(8); expect(h).toBeLessThan(42); });
  it('makes violet from crimson and ultramarine with white', () => { const [h] = hue(mixHex({ crimson: 1, ultramarine: 1, titanium: 1 })); expect(h).toBeGreaterThan(225); expect(h).toBeLessThan(345); });
  it('white lightens and black darkens', () => { const L = (m) => rgb(m).reduce((a, b) => a + b); expect(L({ cobalt: 1, titanium: 4 })).toBeGreaterThan(L({ cobalt: 1 })); expect(L({ cobalt: 1, mars: 1 })).toBeLessThan(L({ cobalt: 1 })); });
  it('neutralises with a complement', () => { expect(hue(mixHex({ ultramarine: 1, burntsienna: 1, titanium: 3 }))[1]).toBeLessThan(0.3); });
  it('does not depend on the amount, only on the proportions', () => { const a = mix({ lemon: 1, cobalt: 1 }), b = mix({ lemon: 5, cobalt: 5 }); a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6)); });
  it('round-trips a picked color', () => { for (const h of ['#e3a63a', '#1f2a9c', '#808080', '#f3ead8']) expect(deltaE(hexToRgb(linearToHex(masstone(paintFromHex(h)))), hexToRgb(h))).toBeLessThan(1.5); });
  it('rejects unknown pigments', () => expect(() => mix({ nope: 1 })).toThrow());
  it('labels temperature and harmonies', () => { expect(temperature('#e06020')).toBe('warm'); expect(temperature('#2060d0')).toBe('cool'); expect(temperature('#888888')).toBe('neutral'); expect(harmonies('#ff0000').Complementary[1]).toBe('#00ffff'); });
});
