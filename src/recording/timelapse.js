/*
 Time-lapse: strokes are logged as script commands and repainted by the engine on a separate canvas.
 The log stores the average brush colour per stroke, so playback is a close retelling, not a pixel copy.
*/
const MAX = 6000, r3 = (v) => Math.round(v * 1000) / 1000;
export class StrokeLog {
  constructor(list = []) { this.list = list; this.cur = null; this.on = true; }
  start(studio, P) { if (!this.on || this.list.length >= MAX) return; const b = studio.brushInfo, t = studio.t, hex = b.rgb ? `#${b.rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}` : undefined; this.cur = { t: 'stroke', tool: studio.t.base || studio.t.id, size: r3((studio.size * studio.ws.canvas.pxPerM) / P.w), mix: t.mode < 2 && b.load > 0.01 ? hex : undefined, load: r3(Math.min(1, b.load * 1.1)), ink: t.inkable ? studio.inkHex : undefined, pts: [], p: 1, quick: true, speed: 1.2 }; this.lx = -9; }
  point(q, P) { const c = this.cur; if (!c || c.pts.length > 160) return; const x = q.x / P.w, y = 1 - q.y / P.h; if (Math.hypot(x - this.lx, y - this.ly) < 0.012) { this.end0 = [r3(x), r3(y), r3(q.p)]; return; } this.lx = x; this.ly = y; this.end0 = null; c.pts.push([r3(x), r3(y), r3(q.p)]); c.ang ??= Math.round((q.angle * 180) / Math.PI); }
  end() { const c = this.cur; this.cur = null; if (!c) return; if (this.end0) c.pts.push(this.end0); if (c.pts.length) this.list.push(c); }
  /** Undone strokes are removed so the replay shows the painting that exists. */
  undo() { this.redoList ||= []; const c = this.list.pop(); if (c) this.redoList.push(c); } redo() { const c = this.redoList?.pop(); if (c) this.list.push(c); }
  add(c) { if (this.list.length < MAX) this.list.push(c); }
}
