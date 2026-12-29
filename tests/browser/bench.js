// Engine test bench: exposes the paint engine without the app.
import { PaintEngine } from '../../src/painting/engine.js';
import { Painting } from '../../src/canvas/painting.js';
import { ScriptRunner } from '../../src/instructor/script.js';
import { StrokeDriver, capacity } from '../../src/painting/stroke.js';
import { TOOLS, TOOL } from '../../src/brushes/brushes.js';
import * as pig from '../../src/pigments/pigments.js';
const c = document.createElement('canvas'); const gl = c.getContext('webgl2', { antialias: false });
const e = new PaintEngine(gl);
const drain = async (p) => { let out, err, ok = false; p.then((v) => { out = v; ok = true; }, (x) => { err = x; ok = true; }); while (!ok) { e.tick(); await new Promise((r) => setTimeout(r, 4)); } if (err) throw err; return out; };
/** Draw a lit picture of a painting into a visible 2D canvas (Lambert plus specular), for eyeballing. */
async function show(p, light = [-0.5, 0.6, 0.6]) {
  p.update(); const [col, nor] = [await drain(e.snapshot(p.display, p.w, p.h)), await drain(e.snapshot(p.display, p.w, p.h, [0, 0, 1, 1], 1))];
  const o = document.createElement('canvas'); o.width = p.w; o.height = p.h; const x = o.getContext('2d'), im = x.createImageData(p.w, p.h), L = Math.hypot(...light), l = light.map((v) => v / L);
  for (let y = 0; y < p.h; y++) for (let i = 0; i < p.w; i++) { const s = ((p.h - 1 - y) * p.w + i) * 4, d = (y * p.w + i) * 4, nx = (nor[s] / 255 - 0.5) * 2 * 1.4, ny = (nor[s + 1] / 255 - 0.5) * 2 * 1.4, nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny)); const df = 0.35 + 0.65 * Math.max(0, (nx * l[0] + ny * l[1] + nz * l[2]) / l[2]); const hz = Math.max(0, nx * l[0] * 0.55 + ny * l[1] * 0.55 + nz * (l[2] + 1) * 0.55), sp = Math.pow(Math.min(1, hz), 40) * 60 * (nor[s + 2] / 255); for (let k = 0; k < 3; k++) im.data[d + k] = Math.min(255, col[s + k] * df + sp); im.data[d + 3] = 255; }
  x.putImageData(im, 0, 0); document.body.append(o); return o;
}
window.B = { gl, e, Painting, ScriptRunner, StrokeDriver, capacity, TOOLS, TOOL, pig, drain, show }; window.ready = true;
