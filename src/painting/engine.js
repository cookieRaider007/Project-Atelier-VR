import { VERT, FS } from './shaders.js';

export const TILE = 128;
const ATLAS_TILES = 16, CHUNK = 512, PAD = 2, BRUSH_RES = 64;

/** Thin WebGL2 layer that runs the paint passes. It knows nothing about three.js, tools or UI. */
export class PaintEngine {
  constructor(gl, { scratch = 1024 } = {}) {
    this.gl = gl;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This device cannot render to floating point textures, which the paint simulation needs.');
    this.scratchSize = Math.min(scratch, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    this.reads = []; this.stats = { dabs: 0, targets: 0, bytes: 0 };
    this.vao = gl.createVertexArray(); this.progs = {};
    this.scratch = this.createSurface(this.scratchSize, this.scratchSize);
    this.noise = this.makeNoise(256);
    this.grains = {};
    this.acc = [0, 1].map(() => this.target(CHUNK + PAD * 2, CHUNK + PAD * 2, [gl.RGBA8, gl.RG16F]));
    this.packT = this.target(TILE * 2, TILE * 2, [gl.RGBA8]);
    this.statT = this.target(8, 8, [gl.RGBA8]);
    this.snapT = {};
    this.brushTmp = this.createBrush();
  }

  tex(w, h, fmt, filter, wrap, levels = 1) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
    return t;
  }
  target(w, h, fmts, levels = 1) {
    const gl = this.gl, bpp = { [gl.RGBA16F]: 8, [gl.RGBA8]: 4, [gl.RG16F]: 4 };
    const tex = fmts.map((f) => this.tex(w, h, f, gl.LINEAR, null, levels)), fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const bytes = fmts.reduce((s, f) => s + w * h * bpp[f] * (levels > 1 ? 1.34 : 1), 0);
    const o = { w, h, tex, fbo, bytes }; this.stats.targets++; this.stats.bytes += bytes;
    if (!ok || gl.getError() === gl.OUT_OF_MEMORY) { this.free(o); throw new Error('Not enough graphics memory for this canvas size.'); }
    return o;
  }
  free(o) {
    if (!o || o.freed) return; o.freed = true; const gl = this.gl;
    o.tex.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(o.fbo); this.stats.targets--; this.stats.bytes -= o.bytes;
  }
  createSurface(w, h, ground = [0, 0, 0, 0]) { const gl = this.gl, s = this.target(w, h, [gl.RGBA16F, gl.RGBA8, gl.RG16F]); this.clear(s, ground); return s; }
  createDisplay(w, h) { const gl = this.gl; return this.target(w, h, [gl.RGBA8, gl.RGBA8], Math.floor(Math.log2(Math.max(w, h))) + 1); }
  createBrush() {
    this.begin(); const gl = this.gl, b = this.target(BRUSH_RES, BRUSH_RES, [gl.RGBA16F, gl.RG16F]); this.bindTarget(b); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return b;
  }
  makeNoise(n) {
    // Tileable value noise, fixed seed so scripted paintings replay identically everywhere.
    const gl = this.gl; let s = 1234567; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const d = new Uint8Array(n * n); const base = Float32Array.from({ length: n * n }, rnd);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const at = (i, j) => base[((y + j + n) % n) * n + ((x + i + n) % n)];
      const v = at(0, 0) * 0.4 + (at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1)) * 0.15; d[y * n + x] = Math.max(0, Math.min(255, ((v - 0.5) * 1.9 + 0.5) * 255));
    }
    const t = this.tex(n, n, gl.R8, gl.LINEAR, gl.REPEAT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); return t;
  }
  grain(kind) {
    if (this.grains[kind]) return this.grains[kind];
    const gl = this.gl, t = this.tex(512, 512, gl.RGBA8, gl.LINEAR, gl.REPEAT), fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    this.run('grain', { fbo, w: 512, h: 512 }, [0, 0, 512, 512], { uKind: ['1i', kind], uNoise: this.noise }); gl.deleteFramebuffer(fbo);
    return (this.grains[kind] = t);
  }

  program(name) {
    if (this.progs[name]) return this.progs[name];
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FS[name]]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${name}: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Program ${name}: ${gl.getProgramInfoLog(p)}`);
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; let unit = 0;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = { loc: gl.getUniformLocation(p, a.name), unit: a.type === gl.SAMPLER_2D ? unit++ : -1, type: a.type }; }
    return (this.progs[name] = { p, u });
  }
  /** Set GL to a known state before a batch of passes. three.js state must be reset afterwards. */
  begin() {
    this.used = true; const gl = this.gl; gl.bindVertexArray(this.vao);
    // Work started outside the frame loop must not leave a painting surface bound: a WebXR runtime may clear whatever is bound when the next frame starts.
    if (!this.inFrame && !this.unbinding) { this.unbinding = true; queueMicrotask(() => { this.unbinding = false; gl.bindFramebuffer(gl.FRAMEBUFFER, null); }); }
    for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.POLYGON_OFFSET_FILL]) gl.disable(c);
    gl.colorMask(true, true, true, true); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  }
  bindTarget(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h); }
  run(name, target, rect, uniforms) {
    const gl = this.gl, { p, u } = this.program(name); gl.useProgram(p); this.bindTarget(target); gl.bindVertexArray(this.vao);
    gl.uniform4f(u.uRect.loc, rect[0], rect[1], rect[2], rect[3]); gl.uniform2f(u.uTarget.loc, target.w, target.h);
    for (const k in uniforms) {
      const d = u[k]; if (!d) continue; const v = uniforms[k];
      if (d.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + d.unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(d.loc, d.unit); }
      else if (typeof v === 'number') gl.uniform1f(d.loc, v);
      else if (v[0] === '1i') gl.uniform1i(d.loc, v[1]);
      else if (v.length === 2) gl.uniform2f(d.loc, v[0], v[1]); else gl.uniform4f(d.loc, v[0], v[1], v[2], v[3]);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  src(s) { return { sA: s.tex[0], sB: s.tex[1], sC: s.tex[2] }; }
  clear(s, ground) { this.begin(); this.run('clear', s, [0, 0, s.w, s.h], { uGround: ground }); }
  copyRect(from, fx, fy, to, tx, ty, w, h) { this.run('copy', to, [tx, ty, w, h], { ...this.src(from), uOrg: [fx - tx, fy - ty] }); }

  /** One contact between a brush and a surface. d is built by StrokeDriver. Returns the touched rect. */
  dab(s, brush, d) {
    const R = Math.hypot(d.half[0], d.half[1]) + 1, m = Math.hypot(d.move[0], d.move[1]) * 1.6 + Math.min(d.half[0], d.half[1]) * 0.2 + 3;
    const c = Math.abs(d.ax[0]), si = Math.abs(d.ax[1]), ex = Math.min(R, c * d.half[0] + si * d.half[1] + 1), ey = Math.min(R, si * d.half[0] + c * d.half[1] + 1);
    const x0 = Math.max(0, Math.floor(d.x - ex)), y0 = Math.max(0, Math.floor(d.y - ey)), x1 = Math.min(s.w, Math.ceil(d.x + ex)), y1 = Math.min(s.h, Math.ceil(d.y + ey));
    if (x1 <= x0 || y1 <= y0) return null;
    const ox = Math.max(0, Math.floor(x0 - m)), oy = Math.max(0, Math.floor(y0 - m)), w = Math.min(this.scratchSize, Math.min(s.w, Math.ceil(x1 + m)) - ox), h = Math.min(this.scratchSize, Math.min(s.h, Math.ceil(y1 + m)) - oy);
    this.copyRect(s, ox, oy, this.scratch, 0, 0, w, h);
    const u = { ...this.src(this.scratch), uP: brush.tex[0], uV: brush.tex[1], uNoise: this.noise, uGrainTex: d.grainTex, uGrainScale: d.grainScale, uOrg: [ox, oy], uScratch: [w, h],
      uC: [d.x, d.y], uAx: d.ax, uHalf: d.half, uMove: d.move, uShape: d.shape, uPress: d.press, uRate: d.rate, uBris: d.bris, uKnife: d.knife, uSpread: d.spread, uFill: d.fill || 0, uInk: d.ink, uGround: d.ground, uSel: d.sel || [0, 0, 1, 1], uSelKind: d.sel ? d.selKind : 0 };
    this.run('dab', s, [x0, y0, x1 - x0, y1 - y0], u);
    if (d.knife[0] < 1.5) {
      const t = this.brushTmp; this.run('brush', t, [0, 0, BRUSH_RES, BRUSH_RES], u);
      this.brushTmp = { ...t, tex: brush.tex, fbo: brush.fbo }; brush.tex = t.tex; brush.fbo = t.fbo; // swap storage, keep the brush object
    }
    this.stats.dabs++; return [x0, y0, x1, y1];
  }
  fillBrush(brush, { keep = 1, add = 0, pig = [0, 0, 0, 0], pig2 = null, split = 0, streak = 0.2 }) {
    const t = this.brushTmp; this.run('brushFill', t, [0, 0, BRUSH_RES, BRUSH_RES], { uP: brush.tex[0], uV: brush.tex[1], uNoise: this.noise, uPig: pig, uPig2: pig2 || pig, uF: [keep, add, split, streak] });
    this.brushTmp = { ...t, tex: brush.tex, fbo: brush.fbo }; brush.tex = t.tex; brush.fbo = t.fbo;
  }
  /** Copy one brush load into another. */
  copyBrush(from, to) { this.run('brushFill', to, [0, 0, BRUSH_RES, BRUSH_RES], { uP: from.tex[0], uV: from.tex[1], uNoise: this.noise, uPig: [0, 0, 0, 0], uPig2: [0, 0, 0, 0], uF: [1, 0, 0, 0] }); }
  /** Average colour and fill level of a brush, read without blocking. */
  async readBrush(brush, cap) {
    this.run('brushStat', this.statT, [0, 0, 8, 8], { uP: brush.tex[0], uV: brush.tex[1], uCap: cap }); const d = await this.read(this.statT, 0, 0, 8, 8); let n = 0, c = [0, 0, 0], v = 0;
    for (let i = 0; i < 64; i++) { const a = d[i * 4 + 3]; v += a; if (a > 2) { n += a; for (let k = 0; k < 3; k++) c[k] += d[i * 4 + k] * a; } } return { load: v / 64 / 255, rgb: n ? c.map((x) => Math.round(x / n)) : null };
  }
  region(s, x0, y0, x1, y1) { x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(s.w, Math.ceil(x1)); y1 = Math.min(s.h, Math.ceil(y1)); return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null; }
  /** Run a shader that reads and rewrites a region of s, in scratch-sized pieces. */
  rewrite(name, s, rect, uniforms) {
    const n = this.scratchSize;
    for (let y = rect[1]; y < rect[3]; y += n) for (let x = rect[0]; x < rect[2]; x += n) {
      const w = Math.min(n, rect[2] - x), h = Math.min(n, rect[3] - y); this.copyRect(s, x, y, this.scratch, 0, 0, w, h);
      this.run(name, s, [x, y, w, h], { ...this.src(this.scratch), uOrg: [x, y], uNoise: this.noise, ...uniforms });
    }
  }
  blob(s, x, y, r, h, pig, seed = 0) { const R = this.region(s, x - r * 1.2, y - r * 1.2, x + r * 1.2, y + r * 1.2); if (R) this.rewrite('blob', s, R, { uC: [x, y], uR: r, uH: h, uSeed: seed, uPig: pig }); return R; }
  dry(s, f = 1, rect = [0, 0, s.w, s.h]) { this.rewrite('dry', s, rect, { uF: f }); return rect; }
  merge(low, up, opacity) { this.rewrite('merge', low, [0, 0, low.w, low.h], { tA: up.tex[0], tB: up.tex[1], tC: up.tex[2], uOpacity: opacity }); }
  transformed(s, w, h, m) { const o = this.createSurface(w, h); this.run('flip', o, [0, 0, w, h], { ...this.src(s), uM: m, uSize: [w, h] }); return o; }

  /** Rebuild the display textures for rect from the visible layers, bottom to top. */
  compose(layers, display, rect, { grainTex, grainScale, relief, weave }) {
    for (let y = rect[1]; y < rect[3]; y += CHUNK) for (let x = rect[0]; x < rect[2]; x += CHUNK) {
      const w = Math.min(CHUNK, rect[2] - x), h = Math.min(CHUNK, rect[3] - y), org = [x - PAD, y - PAD]; let k = 0;
      layers.forEach((L, i) => { const [a, b] = [this.acc[k], this.acc[1 - k]]; this.run('accum', b, [0, 0, w + PAD * 2, h + PAD * 2], { ...this.src(L.surface), uAcc: a.tex[0], uAccH: a.tex[1], uOrg: org, uOpacity: L.opacity, uFirst: i ? 0 : 1, uBlend: ['1i', L.blend] }); k = 1 - k; });
      if (!layers.length) { this.bindTarget(this.acc[k]); this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT); }
      this.run('final', display, [x, y, w, h], { uAcc: this.acc[k].tex[0], uAccH: this.acc[k].tex[1], uGrainTex: grainTex, uGrainScale: grainScale, uRelief: relief, uWeave: weave, uOrg: org });
    }
  }
  mips(display) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); for (const t of display.tex) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); } }

  /** Non-blocking read of an RGBA8 target. Resolves from tick(). */
  read(target, x, y, w, h) {
    const gl = this.gl, buf = gl.createBuffer(), bytes = w * h * 4;
    this.bindTarget(target); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ);
    gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    return new Promise((resolve, reject) => this.reads.push({ sync, buf, bytes, resolve, reject }));
  }
  tick() {
    const gl = this.gl;
    while (this.reads.length) {
      const r = this.reads[0]; if (gl.isContextLost()) { this.reads.shift(); r.reject(new Error('Graphics context lost')); continue; }
      const st = gl.clientWaitSync(r.sync, 0, 0); if (st === gl.TIMEOUT_EXPIRED) break;
      const out = new Uint8Array(r.bytes); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteSync(r.sync); gl.deleteBuffer(r.buf); this.reads.shift(); r.resolve(out);
    }
  }
  /** Downsample part of a display texture (uv rect) and read it back. */
  snapshot(display, w, h, src = [0, 0, 1, 1], which = 0) {
    const key = `${w}x${h}`; const t = (this.snapT[key] ||= this.target(w, h, [this.gl.RGBA8]));
    const lod = Math.max(0, Math.log2(Math.min((display.w * src[2]) / w, (display.h * src[3]) / h)));
    this.run('shrink', t, [0, 0, w, h], { uT: display.tex[which], uSrc: src, uTargetPx: [w, h], uLod: lod }); return this.read(t, 0, 0, w, h);
  }
  packTile(s, tx, ty) { this.run('pack', this.packT, [0, 0, TILE * 2, TILE * 2], { ...this.src(s), uOrg: [tx * TILE, ty * TILE] }); return this.read(this.packT, 0, 0, TILE * 2, TILE * 2); }
  unpackTile(s, tx, ty, bytes) {
    const gl = this.gl; this.upTex ||= this.tex(TILE * 2, TILE * 2, gl.RGBA8, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.upTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TILE * 2, TILE * 2, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    this.run('unpack', s, [tx * TILE, ty * TILE, Math.min(TILE, s.w - tx * TILE), Math.min(TILE, s.h - ty * TILE)], { uT: this.upTex, uOrg: [tx * TILE, ty * TILE] });
  }
}

/** Undo storage: 128px tiles kept in GPU atlases with a fixed byte budget. */
export class TileStore {
  constructor(engine, budgetMB) { this.e = engine; this.atlases = []; this.free = []; this.setBudget(budgetMB); }
  setBudget(mb) { this.max = Math.max(1, Math.round(mb / 64)); }
  get capacity() { return this.max * ATLAS_TILES ** 2; }
  get bytes() { return this.atlases.length * 64 * 1048576; }
  alloc() {
    if (!this.free.length && this.atlases.length < this.max) {
      let s; try { s = this.e.createSurface(ATLAS_TILES * TILE, ATLAS_TILES * TILE); } catch { this.max = Math.max(1, this.atlases.length); return null; }
      const a = this.atlases.push(s) - 1; for (let i = ATLAS_TILES ** 2 - 1; i >= 0; i--) this.free.push(a * 256 + i);
    }
    return this.free.length ? this.free.pop() : null;
  }
  loc(id) { const i = id % 256; return [this.atlases[id >> 8], (i % ATLAS_TILES) * TILE, Math.floor(i / ATLAS_TILES) * TILE]; }
  save(s, tx, ty, id) { const [a, x, y] = this.loc(id); this.e.copyRect(s, tx * TILE, ty * TILE, a, x, y, Math.min(TILE, s.w - tx * TILE), Math.min(TILE, s.h - ty * TILE)); }
  restore(s, tx, ty, id) { const [a, x, y] = this.loc(id); this.e.copyRect(a, x, y, s, tx * TILE, ty * TILE, Math.min(TILE, s.w - tx * TILE), Math.min(TILE, s.h - ty * TILE)); }
  release(id) { this.free.push(id); }
  dispose() { this.atlases.forEach((a) => this.e.free(a)); this.atlases = []; this.free = []; }
}
