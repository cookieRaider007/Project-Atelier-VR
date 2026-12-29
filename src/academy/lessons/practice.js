import * as b from '../brushwork.js';
/* Practice room: short measurable drills. guide: script whose strokes are the targets. */
const B = { ultramarine: 1.5, titanium: 1 }, l = b.line, s = b.stroke;
const P = (id, title, skill, secs, text, tools, guide, check, o = {}) => ({ id, title, skill, secs, text, tools, guide, check, ...o });
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(0.15 + (0.7 * i) / (n - 1), i));
export const PRACTICE = [
  P('lines', 'Straight lines', 'brush', 120, 'Follow six level guides. Look at the end point, not at the brush.', ['round'], rows(6, (y) => l('round', 0.02, B, 0.12, y, 0.88, y, { p: 0.5 })), { path: 0.03, strokes: { n: 6, dir: 'h' } }),
  P('curves', 'Curved lines', 'brush', 120, 'Follow the waves without stopping in the middle.', ['round'], rows(4, (y) => s('round', 0.02, B, [[0.1, y], [0.3, y - 0.07], [0.5, y], [0.7, y + 0.07], [0.9, y]], { p: 0.5 })), { path: 0.035, strokes: { n: 4 } }),
  P('circles', 'Circles', 'brush', 120, 'Trace six circles. Use your whole forearm.', ['round'], [0, 1, 2, 3, 4, 5].map((i) => s('round', 0.016, B, b.ellipse(0.2 + (i % 3) * 0.3, 0.3 + Math.floor(i / 3) * 0.4, 0.1, 0.1).ring(1, 18), { p: 0.45 })), { path: 0.03, strokes: { n: 6 } }),
  P('pressure', 'Pressure consistency', 'brush', 120, 'Paint five lines that keep the same width from start to finish.', ['filbert'], rows(5, (y) => l('filbert', 0.035, B, 0.12, y, 0.88, y, { p: 0.5 })), { strokes: { n: 5, steady: true }, path: 0.05 }),
  P('thin', 'Thin lines', 'brush', 120, 'Use a liner and very light pressure.', ['liner'], rows(8, (y) => l('liner', 0.005, B, 0.15, y, 0.85, y, { p: 0.4 })), { path: 0.025, strokes: { n: 8, tool: 'liner' } }),
  P('thick', 'Thick strokes', 'texture', 120, 'Load the brush fully and lay down five thick strokes. Reload each time.', ['bright', 'bristle'], rows(5, (y) => l('bright', 0.06, B, 0.15, y, 0.85, y, { p: 0.7, load: 1 })), { thick: true, strokes: { n: 5 } }),
  P('rotation', 'Brush rotation', 'brush', 120, 'Turn a flat brush while you move, so the stroke goes from wide to thin and back.', ['flat'], rows(3, (y) => s('flat', 0.06, B, [[0.12, y], [0.35, y - 0.05], [0.6, y + 0.05], [0.88, y]], { p: 0.5, ang: 30 })), { strokes: { n: 3, rotate: true } }),
  P('match', 'Color matching', 'color', 240, 'Mix a color that matches the target patch, and paint it on the canvas.', ['filbert', 'knife'], [], { target: true }, { random: true }),
  P('gradient', 'Gradient creation', 'color', 180, 'Blend smoothly from dark at the top to light at the bottom.', ['landscape', 'blender'], [], { cover: 0.55, grad: 'y' }),
  P('blend', 'Blending', 'color', 150, 'Paint two colors side by side and remove the seam between them.', ['filbert', 'blender'], [], { cover: 0.2, smooth: true }),
  P('edges', 'Edge control', 'light', 180, 'Paint a shape with one crisp side and one soft side.', ['flat', 'blender'], [], { cover: 0.08, edges: true }),
  P('knife', 'Palette knife control', 'texture', 150, 'Lay six separate knife marks. Do not touch them again.', ['knife'], [0, 1, 2, 3, 4, 5].map((i) => l('knife', 0.09, B, 0.12 + (i % 3) * 0.28, 0.3 + Math.floor(i / 3) * 0.35, 0.3 + (i % 3) * 0.28, 0.25 + Math.floor(i / 3) * 0.35, { p: 0.5 })), { strokes: { n: 6, tool: 'knife' } }),
  P('branches', 'Tree branches', 'landscape', 180, 'Start heavy at the trunk and lift as each branch reaches out.', ['round', 'liner'], b.branch(0.5, 0.95, -90, 0.34, 0.03, { burntumber: 2 }, 3, 4).slice(0, 9), { strokes: { n: 7, vary: true } }),
  P('clouds', 'Clouds', 'landscape', 180, 'Paint one cloud with a firm top and a soft base.', ['filbert', 'mop'], [], { cover: 0.12, strokes: { n: 8 }, values: 2 }),
  P('water', 'Water reflections', 'landscape', 180, 'Pull colors straight down, then cross them with level strokes.', ['flat', 'fan'], [], { strokes: { n: 8, both: true }, cover: 0.2 }),
  P('texture', 'Texture', 'texture', 150, 'Create three different textures with three different tools.', ['sponge', 'dry', 'fan', 'knife'], [], { ev: ['stroke', 3, 'tools'], cover: 0.12 })
];
