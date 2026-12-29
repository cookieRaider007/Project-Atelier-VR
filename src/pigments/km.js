// Kubelka-Munk pigment optics on three bands (linear-light R, G, B).
// Paint is described by absorption K (per band) and scattering S (scalar), both linear in pigment
// concentration, so mixing paint is just adding K and S. src/painting/shaders.js holds the GLSL twin.
export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const linearToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
export const hexToLinear = (hex) => [1, 3, 5].map((i) => srgbToLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
export const linearToHex = (c) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, linearToSrgb(v))) * 255).toString(16).padStart(2, '0')).join('');
export const reflectanceToKS = (r) => { const R = Math.min(0.96, Math.max(0.0035, r)); return (1 - R) ** 2 / (2 * R); };

/** Colour of an infinitely thick coat. */
export function masstone([kr, kg, kb, s]) {
  const S = Math.max(s, 1e-4);
  return [kr, kg, kb].map((k) => { const a = k / S; return 1 + a - Math.sqrt(a * a + 2 * a); });
}
/** Colour of a coat of thickness h over a ground of reflectance bg (linear rgb). */
export function coatOver([kr, kg, kb, s], h, bg) {
  const S = Math.max(s, 1e-4);
  return [kr, kg, kb].map((k, i) => {
    const a = 1 + k / S, b = Math.sqrt(Math.max(a * a - 1, 1e-6)), x = Math.min(b * S * h, 20);
    if (x < 1e-5) return bg[i];
    const c = b / Math.tanh(x);
    return (1 - bg[i] * (a - c)) / (a - bg[i] + c);
  });
}
