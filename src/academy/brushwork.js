// A vocabulary of painting gestures. Each returns script commands (see instructor/script.js), so
// lessons and projects are written as "sky, then ridge, then trees" and stay real, repeatable brushwork.
export const rng = (seed) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export function lerpMix(a, b, t) { const n = (m) => { const s = Object.values(m).reduce((x, y) => x + y, 0); return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v / s])); }; const A = n(a), B = n(b), o = {}; for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const v = (A[k] || 0) * (1 - t) + (B[k] || 0) * t; if (v > 0.002) o[k] = +v.toFixed(3); } return o; }
/** Colour along [[position, recipe], ...]. */
export function ramp(stops, t) { if (t <= stops[0][0]) return stops[0][1]; for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return lerpMix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])); return stops[stops.length - 1][1]; }

export const stroke = (tool, size, mix, pts, o = {}) => ({ t: 'stroke', tool, size, mix, pts: pts.map((p) => p.map((v) => +v.toFixed(4))), ...o });
export const line = (tool, size, mix, x0, y0, x1, y1, o) => stroke(tool, size, mix, [[x0, y0], [x1, y1]], o);
export const dry = () => ({ t: 'dry' });
export const sketch = (paths, o = {}) => paths.map((p) => stroke('charcoal', 0.005, null, p, { p: 0.4, speed: 0.6, quick: true, ...o }));

/** Horizontal graded wash: stops are [y, recipe]. */
export function wash(stops, { x0 = -0.03, x1 = 1.03, tool = 'landscape', size = 0.1, wobble = 0.004, seed = 1, p = 0.6, overlap = 0.55, load = 0.9 } = {}, A = 4 / 3) {
  const r = rng(seed), y0 = stops[0][0], y1 = stops[stops.length - 1][0], n = Math.max(2, Math.ceil((y1 - y0) / (size * A * overlap))), out = [];
  for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n), w = () => y + (r() - 0.5) * wobble * 2, fwd = i % 2; const xs = [0, 0.33, 0.66, 1].map((t) => lerp(x0, x1, fwd ? 1 - t : t)); out.push(stroke(tool, size, ramp(stops, y), xs.map((x) => [x, w()]), { p, load, speed: 1.1, quick: true })); }
  return out;
}
/** Clean soft brush worked up and down across the bands, then drawn level, to melt a wash. */
export function soften(y0, y1, { x0 = 0, x1 = 1, size = 0.12, tool = 'blender', p = 0.55, passes = 1 } = {}, A = 4 / 3) {
  const out = [], q = size * A * 0.42; for (let y = y0 + q; y < y1; y += q * 1.7) { const n = Math.round((x1 - x0) / (size * 0.3)), a = Math.min(q, y - y0, Math.max(0.01, y1 - y)); out.push(stroke(tool, size, null, Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), y + (i % 2 ? a : -a)]), { p, speed: 2.2, quick: true })); }
  for (let k = 0; k < passes; k++) { const n = Math.ceil((y1 - y0) / (size * A * 0.45)); for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n), f = (i + k) % 2; out.push(stroke(tool, size, null, [[f ? x1 : x0, y], [f ? x0 : x1, y]], { p, speed: 1.3, quick: true, keep: i > 0 && i % 5 !== 0 })); } } return out;
}
/** Fill any region with strokes. inside(x,y), dir(x,y) in degrees (y down), mix(x,y). */
export function fill({ box, inside, dir = 0, mix, tool = 'filbert', size = 0.04, len = 2.2, step = 0.6, jitter = 0.25, p = 0.6, seed = 3, load = 0.7, params, edge = null }, A = 4 / 3) {
  const r = rng(seed), out = [], d = typeof dir === 'function' ? dir : () => dir, [x0, y0, x1, y1] = box, sx = size * step * (1 + len * 0.45), sy = size * step * A; let row = 0;
  for (let y = y0; y <= y1; y += sy, row++) for (let x = x0 + (row % 2) * sx * 0.5; x <= x1; x += sx) {
    const cx = x + (r() - 0.5) * jitter * size, cy = y + (r() - 0.5) * jitter * size * A; if (!inside(cx, cy)) continue;
    const a = (d(cx, cy) * Math.PI) / 180, L = (size * len) / 2; let a0 = 1, a1 = 1; const at = (t) => [cx + Math.cos(a) * L * t, cy + Math.sin(a) * L * t * A];
    while (a0 > 0.15 && !inside(...at(-a0))) a0 -= 0.2; while (a1 > 0.15 && !inside(...at(a1))) a1 -= 0.2;
    const c = mix(cx, cy); if (c) out.push(stroke(tool, size, c, [at(-Math.max(0.08, a0)), [cx, cy], at(Math.max(0.08, a1))], { p: p * (0.9 + 0.2 * r()), load, speed: 0.7, quick: true, ...(params ? { params } : {}) }));
  }
  // Cut the contour in with strokes that follow it, so edges are drawn, not stepped.
  if (edge) { const m = edge.length, es = Math.min(size * 0.7, 0.03); let k = 0; while (k < m - 1) { const seg = edge.slice(k, Math.min(m, k + 4)), mid = seg[Math.floor(seg.length / 2)], c = mix(mid[0], mid[1]); if (c && seg.length > 1) out.push(stroke('filbert', es, c, seg.map(([x, y]) => [x, y]), { p: 0.5, load: 0.9, speed: 0.6, quick: true })); k += 3; } }
  return out;
}
export const ellipse = (cx, cy, rx, ryx, A = 4 / 3) => { const ry = ryx * A; return { box: [cx - rx, cy - ry, cx + rx, cy + ry], inside: (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1, ring: (k = 1, n = 24, a0 = 0, a1 = 360) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]; }), cx, cy, rx, ry, edge: Array.from({ length: 25 }, (_, i) => { const a = (i * 15 * Math.PI) / 180; return [cx + Math.cos(a) * (rx - 0.006), cy + Math.sin(a) * (ry - 0.006 * A)]; }) }; };
const inset = (pts) => { const c = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]), out = []; pts.forEach((a, i) => { const e = pts[(i + 1) % pts.length], f = ([x, y]) => { const d = Math.hypot(x - c[0], y - c[1]) || 1, k = Math.max(0, 1 - 0.009 / d); return [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]; }; for (let t = 0; t < 3; t++) out.push(f([a[0] + ((e[0] - a[0]) * t) / 3, a[1] + ((e[1] - a[1]) * t) / 3])); }); out.push(out[0]); return out; };
export const polygon = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return { pts, edge: inset(pts), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], inside: (x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if (pts[i][1] > y !== pts[j][1] > y && x < ((pts[j][0] - pts[i][0]) * (y - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c; return c; } }; };
/** Round form lit from the upper left. tones: [[0 light .. 1 dark, recipe]]. */
export function sphere(e, tones, { light = [-0.5, -0.55], size = 0.035, tool = 'filbert', seed = 5, step = 0.5 } = {}, A = 4 / 3) {
  const val = (x, y) => { const u = (x - e.cx) / e.rx, v = (y - e.cy) / e.ry, z = Math.sqrt(Math.max(0, 1 - u * u - v * v)), n = u * light[0] + v * light[1] + z * 0.67; return clamp(0.92 - n * 0.95 - Math.max(0, u * 0.5 + v * 0.6 - 0.62) * 0.7); };
  return fill({ ...e, tool, size, step, seed, dir: (x, y) => (Math.atan2((y - e.cy) / A, x - e.cx) * 180) / Math.PI + 90, mix: (x, y) => ramp(tones, val(x, y)), p: 0.55 }, A);
}
/** Mountain silhouette from ridge points, filled with strokes that fall away from the ridge. */
export function mountain(ridge, base, { body, light, size = 0.035, seed = 7, side = 1, snow = 0.5, tool = 'filbert' }, A = 4 / 3) {
  const r = rng(seed), yAt = (x) => { for (let i = 1; i < ridge.length; i++) if (x <= ridge[i][0]) { const [a, b] = [ridge[i - 1], ridge[i]]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1)); } return ridge[ridge.length - 1][1]; };
  const out = fill({ box: [ridge[0][0], Math.min(...ridge.map((p) => p[1])), ridge[ridge.length - 1][0], base], inside: (x, y) => x >= ridge[0][0] && x <= ridge[ridge.length - 1][0] && y > yAt(x) + size * 0.4 && y <= base, dir: (x) => (yAt(x + 0.01) > yAt(x) ? 58 : 122), mix: (x, y) => (Array.isArray(body) ? ramp(body, (y - yAt(x)) / Math.max(0.05, base - yAt(x))) : body), tool, size, len: 2.6, seed }, A);
  out.push(stroke('flat', size * 0.5, Array.isArray(body) ? body[0][1] : body, ridge.map(([x, y]) => [x, y + size * 0.25]), { p: 0.6, speed: 0.6, ang: 90 }));
  if (light) out.push(dry()); if (light) for (let i = 1; i < ridge.length - 1; i++) { const [x, y] = ridge[i]; if (y < ridge[i - 1][1] && y <= ridge[i + 1][1] + 0.02) { const h = (base - y) * snow; for (let k = 0; k < 7; k++) { const t = k / 7, L = h * (0.35 + 0.4 * r()) * (1 - t * 0.5), sx = x + side * t * h * 0.55 / A * 0.9, sy = y + t * h * 0.75; out.push(stroke('knife', size * (0.7 + 0.5 * r()), light, [[sx, sy, 0.7], [sx + side * L * 0.3, sy + L * 0.5, 0.5], [sx + side * L * 0.42, sy + L, 0.15]], { p: 0.5, load: 0.35, ang: 20 * side, speed: 0.4 })); } } }
  return out;
}
export function cloud(cx, cy, w, { light, shade, seed = 11, size = 0.045, tool = 'filbert', n = 26 }, A = 4 / 3) {
  const r = rng(seed), out = [dry()], puff = (x, y, s, m, p) => { const a = r() * 6.28; out.push(stroke(tool, s, m, [0, 1.6, 3.2, 4.6].map((t) => [x + Math.cos(a + t) * s * 0.42, y + Math.sin(a + t) * s * 0.32 * A]), { p, load: 0.5, speed: 0.5, quick: true })); };
  for (let i = 0; i < n * 0.45; i++) { const t = r() * 2 - 1; puff(cx + t * w * 0.5, cy + (0.12 - 0.02 * r()) * w * A * 0.55, size * (0.8 + r() * 0.4), shade, 0.45); }
  for (let i = 0; i < n; i++) { const t = (i / (n - 1)) * 2 - 1, top = Math.sqrt(1 - t * t) * (0.65 + 0.35 * Math.sin(t * 5 + seed)); puff(cx + t * w * 0.46, cy - top * w * 0.2 * A * (0.3 + 0.7 * r()), size * (0.7 + 0.6 * r()), light, 0.5); }
  out.push(stroke('blender', size * 1.6, null, [[cx - w * 0.5, cy + w * 0.08 * A], [cx, cy + w * 0.09 * A], [cx + w * 0.5, cy + w * 0.08 * A]], { p: 0.3, quick: true })); return out;
}
export function conifer(x, base, h, { dark, light, seed = 13, size = 0.03 }, A = 4 / 3) {
  const r = rng(seed), out = [line('liner', Math.max(0.004, size * 0.2), dark, x, base - h, x, base, { p: 0.6 })], n = Math.max(6, Math.round(h / (size * A * 0.34)));
  for (let i = 0; i < n; i++) { const t = (i + 0.6) / n, y = base - h + t * h * 0.96, w = t * h * 0.27 / A * (0.8 + 0.4 * r()); for (const s of [-1, 1]) out.push(stroke('fan', size * (0.45 + 0.65 * t), dark, [[x, y], [x + s * w * 0.6, y + 0.012], [x + s * w, y + 0.022 + 0.01 * r(), 0.4]], { p: 0.55, load: 0.6, ang: 90, speed: 0.6, quick: true })); if (light && i % 2 && i > 1) out.push(stroke('fan', size * (0.3 + 0.4 * t), light, [[x - w * 0.35, y], [x - w * 0.85, y + 0.014, 0.3]], { p: 0.35, load: 0.35, ang: 90, quick: true })); }
  return out;
}
export function foliage(cx, cy, w, h, tones, { n = 50, size = 0.03, tool = 'sponge', seed = 17, p = 0.6 } = {}) {
  const r = rng(seed), out = [dry()]; for (const [k, m] of tones.entries()) { const c = Math.round(n * [1, 0.7, 0.4][k] || n * 0.3); for (let i = 0; i < c; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * [1, 0.85, 0.7][k], x = cx + Math.cos(a) * d * w * 0.5 - k * w * 0.07, y = cy + Math.sin(a) * d * h * 0.5 - k * h * 0.12; out.push(stroke(tool, size * (0.7 + 0.6 * r()) * (1 - k * 0.2), m, [[x, y], [x + size * 0.35, y + size * 0.2], [x - size * 0.2, y + size * 0.45]], { p: p * (0.9 + r() * 0.4), load: 0.95, quick: true, speed: 0.4 })); } } return out;
}
export function branch(x, y, ang, len, size, mix, depth = 3, seed = 19, A = 4 / 3) {
  const r = rng(seed), out = [], go = (x, y, a, L, s, d) => { const b = a + (r() - 0.5) * 0.5, m = [x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5 * A], e = [m[0] + Math.cos(b) * L * 0.5, m[1] + Math.sin(b) * L * 0.5 * A]; out.push(stroke(s > 0.009 ? 'round' : 'liner', s, mix, [[x, y, 1], [...m, 0.85], [...e, 0.6]], { p: 0.7, speed: 0.4, quick: true })); if (d > 0) for (const q of [-1, 1]) go(...e, b + q * (0.35 + 0.35 * r()), L * (0.62 + 0.18 * r()), s * 0.6, d - 1); };
  go(x, y, (ang * Math.PI) / 180, len, size, depth); return out;
}
export function grass(x0, x1, y0, y1, tones, { n = 60, h = 0.07, size = 0.008, seed = 23, tool = 'liner', lean = 0.15 } = {}) {
  const r = rng(seed), out = []; for (let i = 0; i < n; i++) { const t = i / n, y = lerp(y0, y1, t), x = lerp(x0, x1, r()), H = h * (0.5 + 0.8 * t) * (0.7 + 0.6 * r()), l = (r() - 0.5) * 0.6 * H + lean * H; out.push(stroke(tool, size * (0.6 + 0.7 * t), tones[Math.floor(r() * tones.length)], [[x, y, 1], [x + l * 0.4, y - H * 0.6, 0.7], [x + l, y - H, 0.1]], { p: 0.6, speed: 0.5, quick: true })); } return out;
}
/** Horizontal broken strokes: ripples, reflections, distant fields. */
export function ripples(x0, x1, y0, y1, tones, { n = 40, len = 0.18, size = 0.012, tool = 'flat', seed = 29, p = 0.4, load = 0.45 } = {}) {
  const r = rng(seed), out = []; for (let i = 0; i < n; i++) { const t = i / n, y = lerp(y0, y1, t), L = len * (0.4 + 0.9 * t) * (0.5 + r()), x = lerp(x0, x1 - L * 0.5, r()); out.push(stroke(tool, size * (0.5 + 0.9 * t), tones[Math.floor(r() * tones.length)], [[x, y, 0.4], [x + L * 0.5, y + (r() - 0.5) * 0.004, 1], [Math.min(x1, x + L), y, 0.3]], { p, load, ang: 90, speed: 0.6, quick: true })); } return out;
}
export const rect = (x0, y0, x1, y1, mix, { tool = 'flat', size = 0.03, dir = 0, seed = 31, p = 0.6, load = 0.75 } = {}, A = 4 / 3) => {
  const out = [], v = dir === 90, a = v ? x0 : y0, b = v ? x1 : y1, s = size * (v ? 1 : A), n = Math.max(1, Math.round((b - a) / (s * 0.7))), hs = size * 0.12;
  for (let i = 0; i < n; i++) { const c = n === 1 ? (a + b) / 2 : lerp(a + s / 2, b - s / 2, i / (n - 1)), m = typeof mix === 'function' ? mix(i / Math.max(1, n - 1)) : mix; out.push(v ? stroke(tool, size, m, [[c, y0 + hs * A], [c, y1 - hs * A]], { p, load, speed: 0.7, quick: true }) : stroke(tool, size, m, [[x0 + hs, c], [x1 - hs, c]], { p, load, speed: 0.7, quick: true })); } return out;
};
export const quad = (pts, mix, { size = 0.025, dir = 0, tool = 'flat', step = 0.55, seed = 37, len = 3 } = {}, A) => fill({ ...polygon(pts), mix: typeof mix === 'function' ? mix : () => mix, dir, size, tool, step, len, seed, jitter: 0.1 }, A);
export const dots = (list, size, mix, { tool = 'detail', p = 0.8, load = 1 } = {}) => list.map(([x, y, s = 1]) => stroke(tool, size * s, mix, [[x - size * 0.15, y], [x + size * 0.25, y + size * 0.1]], { p, load, quick: true, speed: 0.15 }));
export { lerp, clamp };
