import { hexToLinear, reflectanceToKS, masstone, linearToHex, srgbToLinear } from './km.js';

// tone: masstone colour. s: scattering, i.e. hiding power. k: extra tinting strength multiplier.
// These are virtual approximations of the named artist pigments, not spectral measurements.
const P = (id, name, tone, s, k, warm, gloss, note) => ({ id, name, tone, s, k, warm, gloss, note });
export const PIGMENTS = [
  P('titanium', 'Titanium White', '#fbfaf5', 10, 1, 0, 0.5, 'Strong, opaque white. The workhorse for tints.'),
  P('zinc', 'Zinc White', '#f8f9f8', 3, 1, -1, 0.6, 'Softer, semi-transparent white. Good for gentle tints and glazes.'),
  P('ivory', 'Ivory Black', '#17161a', 1.2, 0.6, -1, 0.4, 'Slightly blue, semi-transparent black. Makes a quiet green with yellow.'),
  P('mars', 'Mars Black', '#161412', 4, 1, 1, 0.25, 'Dense, opaque, warm black. A little goes a long way.'),
  P('cadyellow', 'Cadmium Yellow (hue)', '#ffc21a', 6, 1, 1, 0.5, 'Warm, opaque yellow. Makes rich oranges.'),
  P('lemon', 'Lemon Yellow', '#fbe920', 4, 1, -1, 0.5, 'Cool yellow. Makes the cleanest, brightest greens.'),
  P('ochre', 'Yellow Ochre', '#c78c2b', 5, 1, 1, 0.3, 'Earthy gold. Lovely in landscapes and skin.'),
  P('rawsienna', 'Raw Sienna', '#a8692a', 2, 1, 1, 0.4, 'Transparent golden earth.'),
  P('burntsienna', 'Burnt Sienna', '#7d3218', 1.8, 1, 1, 0.4, 'Warm red-brown. Neutralises ultramarine to rich greys.'),
  P('rawumber', 'Raw Umber', '#4d3a22', 2, 1, -1, 0.25, 'Cool, greenish brown. Fine for underpainting.'),
  P('burntumber', 'Burnt Umber', '#44261a', 2.2, 1, 1, 0.25, 'Deep warm brown for shadows and wood.'),
  P('orange', 'Orange', '#f4651a', 5, 1, 1, 0.5, 'Opaque, bright orange.'),
  P('warmred', 'Warm Red', '#dd2a1c', 5, 1, 1, 0.5, 'Leans to orange. Clean oranges, dull violets.'),
  P('alizarin', 'Alizarin Crimson (hue)', '#7a0f22', 0.6, 0.8, -1, 0.7, 'Deep transparent cool red. Beautiful glazes.'),
  P('crimson', 'Crimson Red', '#b3122b', 2, 1, -1, 0.6, 'Cool mid red for roses and violets.'),
  P('magenta', 'Magenta', '#b8146f', 1, 1, -1, 0.6, 'Clean cool pink-red. Makes vivid violets.'),
  P('ultramarine', 'Ultramarine Blue', '#1f2a9c', 1, 0.85, 1, 0.6, 'Warm, transparent blue that leans to violet.'),
  P('cobalt', 'Cobalt Blue (hue)', '#1b4db3', 2.4, 0.8, 0, 0.5, 'Balanced sky blue.'),
  P('cerulean', 'Cerulean Blue (hue)', '#1f86b8', 4, 0.8, -1, 0.3, 'Light, opaque, greenish blue for skies.'),
  P('phthaloblue', 'Phthalo Blue', '#0c3a80', 0.6, 0.9, -1, 0.7, 'Extremely strong cool blue. Use a tiny amount.'),
  P('phthalogreen', 'Phthalo Green', '#04503f', 0.6, 0.9, -1, 0.7, 'Extremely strong blue-green.'),
  P('sap', 'Sap Green', '#3d5a18', 0.9, 0.9, 1, 0.6, 'Natural, warm foliage green.'),
  P('viridian', 'Viridian (hue)', '#116b54', 1.1, 0.7, -1, 0.6, 'Cool transparent green. Useful in water.'),
  P('dioxazine', 'Dioxazine Purple', '#3a1470', 0.6, 0.8, -1, 0.7, 'Intense deep violet. Mix with white to see it.')
].map((p) => {
  const ks = hexToLinear(p.tone).map(reflectanceToKS);
  return { ...p, ks4: [...ks.map((v) => v * p.s * p.k), p.s] };
});
export const PIGMENT = Object.fromEntries(PIGMENTS.map((p) => [p.id, p]));

/** {titanium: 3, cobalt: 1} -> [Kr, Kg, Kb, S] per unit of thickness. */
export function mix(recipe) {
  const out = [0, 0, 0, 0]; let total = 0;
  for (const [id, parts] of Object.entries(recipe)) {
    const p = PIGMENT[id]; if (!p) throw new Error(`Unknown pigment ${id}`);
    total += parts; for (let i = 0; i < 4; i++) out[i] += p.ks4[i] * parts;
  }
  return total ? out.map((v) => v / total) : out;
}
export const mixHex = (recipe) => linearToHex(masstone(mix(recipe)));

/** Turn any screen colour into an opaque virtual paint (used by swatches and the colour picker). */
export function paintFromHex(hex, s = 5) { return [...hexToLinear(hex).map((r) => reflectanceToKS(r) * s), s]; }

export function rgbToHsv(r, g, b) {
  const M = Math.max(r, g, b), d = M - Math.min(r, g, b); let h = 0;
  if (d) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, M ? d / M : 0, M];
}
export function hsvToHex(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Warm / cool / neutral label for a colour. */
export function temperature(hex) {
  const [h, s] = rgbToHsv(...hexToRgb(hex).map((v) => v / 255));
  return s < 0.12 ? 'neutral' : h < 75 || h > 320 ? 'warm' : h > 140 && h < 280 ? 'cool' : 'balanced';
}
export function harmonies(hex) {
  const [h, s, v] = rgbToHsv(...hexToRgb(hex).map((x) => x / 255));
  const at = (d) => hsvToHex((h + d + 360) % 360, s, v);
  return { Complementary: [hex, at(180)], Analogous: [at(-30), hex, at(30)], Triadic: [hex, at(120), at(240)], 'Split complementary': [hex, at(150), at(210)] };
}
/** CIE76 difference between two sRGB triples in 0..255. Roughly 2 = just noticeable, 20 = clearly different. */
export function deltaE(a, b) { const A = rgbToLab(a), B = rgbToLab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); }
export function rgbToLab(c) {
  const [r, g, b] = c.map((v) => srgbToLinear(v / 255));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
