// Every tool as data. Lengths are relative: size is the brush width in metres on the canvas.
// kind: shape id used by the shader. ratio: thickness / width. h0: paint thickness laid by a full brush.
// run: how many brush widths a full load lasts. pick / smear / blur: rates per brush length travelled.
const K = { round: 0, flat: 1, filbert: 2, fan: 3, angular: 4, sponge: 5 };
const T = (id, name, o) => ({
  id, name, group: 'brush', kind: 'round', ratio: 1, size: 0.02, min: 0.003, max: 0.07, soft: 0.25, stiff: 0.6, density: 14, clumps: 0, vary: 0.5, grain: 0.55, dryness: 0.7,
  h0: 1, run: 26, pick: 0.35, smear: 0.35, blur: 0, opacity: 1, wet: 0.5, spacing: 0.14, spread: 0.02, widen: 0.35, minWidth: 0.4, mode: 0, look: 'round', bristle: '#c9a46a', ...o
});
export const TOOLS = [
  T('flat', 'Flat Brush', { kind: 'flat', ratio: 0.22, size: 0.03, look: 'flat', widen: 0.12, minWidth: 0.85, about: 'Broad, even strokes. Turn it on edge for thin lines.' }),
  T('round', 'Round Brush', { size: 0.016, soft: 0.35, about: 'All-rounder. Press for width, lift for a point.', minWidth: 0.25, widen: 0.6 }),
  T('filbert', 'Filbert Brush', { kind: 'filbert', ratio: 0.32, size: 0.026, look: 'filbert', about: 'A flat with a rounded tip: soft edges for clouds and petals.' }),
  T('fan', 'Fan Brush', { kind: 'fan', ratio: 0.4, size: 0.045, clumps: 9, density: 30, vary: 0.65, h0: 0.55, run: 16, look: 'fan', about: 'Spread bristles for grass, foliage and gentle blending.' }),
  T('angular', 'Angular Brush', { kind: 'angular', ratio: 0.45, size: 0.022, look: 'angular', about: 'Slanted tip for corners, petals and crisp edges.', minWidth: 0.7 }),
  T('detail', 'Detail Brush', { size: 0.006, min: 0.0015, max: 0.02, density: 6, vary: 0.2, grain: 0.25, run: 60, h0: 0.9, look: 'small', bristle: '#8a4a22', about: 'Tiny round for highlights and small shapes.' }),
  T('liner', 'Liner Brush', { size: 0.0035, min: 0.001, max: 0.01, density: 4, vary: 0.12, grain: 0.15, run: 170, h0: 0.8, look: 'liner', bristle: '#8a4a22', about: 'Long hairs that hold lots of paint for branches and lines.' }),
  T('mop', 'Mop Brush', { size: 0.045, soft: 0.7, vary: 0.12, grain: 0.1, pick: 0.12, smear: 0.4, blur: 0.5, h0: 0.35, look: 'mop', bristle: '#5b4636', about: 'Large and very soft. Softens skies and clouds.' }),
  T('bright', 'Bright Brush', { kind: 'flat', ratio: 0.26, size: 0.024, vary: 0.5, h0: 1.5, stiff: 0.9, smear: 0.42, widen: 0.05, minWidth: 0.92, look: 'bright', about: 'Short stiff flat that lays thick, square strokes.' }),
  T('dry', 'Dry Brush', { kind: 'flat', ratio: 0.3, size: 0.036, vary: 0.95, grain: 1.5, dryness: 1.1, reach: 0.75, h0: 0.45, run: 16, pick: 0.06, smear: 0.06, look: 'flat', about: 'Holds little paint and catches only the raised canvas.' }),
  T('texture', 'Texture Brush', { kind: 'sponge', size: 0.04, vary: 0.9, density: 24, grain: 0.8, h0: 1.1, spacing: 0.4, jitter: 1, look: 'bright', about: 'Broken, irregular marks for stone and bark.' }),
  T('bristle', 'Bristle Brush', { kind: 'filbert', ratio: 0.4, size: 0.034, vary: 0.72, density: 20, h0: 1.4, smear: 0.45, look: 'filbert', bristle: '#e0c48e', about: 'Coarse hog hair that leaves deep furrows.' }),
  T('blender', 'Soft Blending Brush', { size: 0.04, soft: 0.8, vary: 0.1, grain: 0.05, pick: 0.1, smear: 0.55, blur: 0.8, h0: 0.2, look: 'mop', bristle: '#2f2a28', about: 'Use it clean and dry to melt wet edges together.' }),
  T('landscape', 'Landscape Brush', { kind: 'flat', ratio: 0.3, size: 0.06, max: 0.12, vary: 0.5, run: 22, h0: 0.8, look: 'flat', bristle: '#ddd0b8', about: 'Two-inch brush for skies, washes and big shapes.' }),
  T('knife', 'Palette Knife', { group: 'knife', kind: 'flat', ratio: 0.16, size: 0.04, soft: 0.08, vary: 0.25, density: 5, grain: 0.15, mode: 1, h0: 1.8, run: 22, level: 0.45, smear: 0.55, look: 'knife', minWidth: 0.9, widen: 0.05, about: 'Spreads, flattens and mixes thick paint.' }),
  T('sponge', 'Painting Sponge', { group: 'special', kind: 'sponge', size: 0.05, vary: 0.8, density: 16, grain: 0.6, h0: 0.6, run: 18, spacing: 0.5, jitter: 1, look: 'sponge', bristle: '#e2b14c', about: 'Dab for foliage, foam and mottled texture.' }),
  T('charcoal', 'Charcoal Pencil', { group: 'dry', size: 0.006, min: 0.002, max: 0.03, soft: 0.6, vary: 0.5, density: 8, grain: 1.7, mode: 2, ink: '#1d1b1b', opacity: 0.5, look: 'pencil', about: 'Soft dark line for sketching. Works on dry canvas.' }),
  T('graphite', 'Graphite Pencil', { group: 'dry', size: 0.0025, min: 0.001, max: 0.012, soft: 0.5, vary: 0.2, density: 4, grain: 1.3, mode: 2, ink: '#4d4f55', opacity: 0.45, look: 'pencil', about: 'Fine grey line for careful drawing.' }),
  T('eraser', 'Eraser', { group: 'special', size: 0.025, soft: 0.3, vary: 0, grain: 0, mode: 3, pick: 0.6, look: 'eraser', about: 'Removes paint and pencil down to the canvas.' }),
  T('smudge', 'Smudge Tool', { group: 'special', size: 0.018, soft: 0.7, vary: 0.05, grain: 0.1, h0: 0, pick: 0.03, smear: 0.85, blur: 0.12, look: 'stump', about: 'A paper stump that drags wet paint.' }),
  T('scraper', 'Scraping Tool', { group: 'knife', kind: 'flat', ratio: 0.2, size: 0.03, soft: 0.1, vary: 0.25, density: 7, grain: 0.7, mode: 4, pick: 0.55, look: 'knife', about: 'Lifts wet paint off and leaves a stain.' }),
  T('pen', 'Fine Detail Pen', { group: 'dry', size: 0.0018, min: 0.0008, max: 0.008, soft: 0.3, vary: 0, grain: 0.1, mode: 2, ink: '#14161c', opacity: 0.9, look: 'pen', inkable: true, about: 'A clean opaque line in any colour, for signing.' })
];
export const TOOL = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
export const KIND = K;
export const isWetTool = (t) => t.mode < 2;

/** User-adjustable parameters: key, label, min, max. */
export const BRUSH_PARAMS = [
  ['soft', 'Softness', 0.03, 1], ['stiff', 'Stiffness', 0.1, 1], ['density', 'Bristle density', 2, 40], ['vary', 'Bristle spread', 0, 1.2], ['run', 'Paint capacity', 6, 200],
  ['wet', 'Wetness', 0, 1], ['opacity', 'Opacity', 0.05, 1], ['grain', 'Texture', 0, 2], ['widen', 'Pressure sensitivity', 0, 1], ['spacing', 'Stroke spacing', 0.06, 0.8],
  ['h0', 'Paint release', 0.05, 3], ['pick', 'Paint pickup', 0, 0.9], ['smear', 'Drag', 0, 0.95], ['blur', 'Blending strength', 0, 1]
];
