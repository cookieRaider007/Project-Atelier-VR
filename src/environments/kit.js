import * as THREE from 'three';
// Builds a whole room as one mesh with light baked into its vertices, so an environment costs one or two draw calls.
export const MATS = ['plain', 'wood', 'plaster', 'stone', 'fabric', 'planks', 'brick', 'leaf'];
let matTex = null;
function materials() {
  if (matTex) return matTex; const N = 512, out = new Uint8Array(N * N * 4 * MATS.length); let s = 77; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lat = (n) => { const a = Float32Array.from({ length: n * n }, rnd); return (x, y) => { x = ((x % n) + n) % n; y = ((y % n) + n) % n; const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), A = (p, q) => a[((q % n) * n) + (p % n)]; return (A(i, j) * (1 - u) + A(i + 1, j) * u) * (1 - v) + (A(i, j + 1) * (1 - u) + A(i + 1, j + 1) * u) * v; }; };
  const n8 = lat(8), n32 = lat(32), n128 = lat(128), f = (x, y) => n8(x * 8, y * 8) * 0.5 + n32(x * 32, y * 32) * 0.3 + n128(x * 128, y * 128) * 0.2;
  const grain = (x, y, o) => { const w = n8(x * 8 + o, y * 1), r = n32(x * 32 + w * 3 + o * 5, y * 2), k = n128(x * 128 + o, y * 8); return 0.62 + 0.28 * r + 0.14 * k; };
  MATS.forEach((m, l) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N, y = j / N; let v = 1;
    if (m === 'wood') v = grain(x, y, 0); else if (m === 'plaster') v = 0.88 + 0.16 * f(x, y); else if (m === 'fabric') v = 0.72 + 0.18 * (((i >> 1) + (j >> 1)) & 1) + 0.16 * n32(x * 32, y * 32);
    else if (m === 'planks') { const p = Math.floor(x * 4), e = Math.min(1, Math.min((x * 4) % 1, 1 - ((x * 4) % 1)) * 26), sy = (y + p * 0.37) % 1, e2 = Math.min(1, Math.min((sy * 2) % 1, 1 - ((sy * 2) % 1)) * 130); v = grain(x, y, p * 2 + Math.floor(sy * 2)) * (0.84 + 0.2 * ((p * 7 + Math.floor(sy * 2) * 3) % 5) / 5) * (0.35 + 0.65 * Math.min(e, e2)); }
    else if (m === 'brick') { const r = Math.floor(y * 8), bx = (x * 4 + (r % 2) * 0.5) % 1, by = (y * 8) % 1, e = Math.min(1, Math.min(Math.min(bx, 1 - bx) * 26, Math.min(by, 1 - by) * 13)); v = (0.68 + 0.3 * f(x, y)) * (0.55 + 0.45 * e) * (0.88 + 0.2 * n8(Math.floor(x * 4 + (r % 2) * 0.5) * 1.7, r * 1.3)); }
    else if (m === 'stone') { let d1 = 9, d2 = 9, id = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const cx = Math.floor(x * 5) + a, cy = Math.floor(y * 5) + b, h = (((cx + 5) % 5) * 17 + ((cy + 5) % 5) * 31) % 25, px = cx + 0.2 + 0.6 * ((h * 7) % 11) / 11, py = cy + 0.2 + 0.6 * ((h * 5) % 13) / 13, d = Math.hypot(x * 5 - px, y * 5 - py); if (d < d1) { d2 = d1; d1 = d; id = h; } else if (d < d2) d2 = d; } v = (0.72 + 0.28 * f(x, y)) * (0.5 + 0.5 * Math.min(1, (d2 - d1) * 9)) * (0.86 + 0.24 * (id / 25)); }
    else if (m === 'leaf') v = 0.6 + 0.5 * n32(x * 32, y * 32);
    const o = (l * N * N + j * N + i) * 4; out[o] = out[o + 1] = out[o + 2] = Math.max(0, Math.min(255, v * 235)); out[o + 3] = 255; } });
  matTex = new THREE.DataArrayTexture(out, N, N, MATS.length); Object.assign(matTex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); return matTex;
}
const C = new THREE.Color();
export class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.mat = []; this.emit = []; this.idx = []; this.boxes = []; this.windows = []; this.lamps = []; this.open = false; }
  vert(p, n, c, u, m, e) { this.pos.push(...p); this.nor.push(...n); this.col.push(...c); this.uv.push(...u); this.mat.push(m); this.emit.push(e); return this.mat.length - 1; }
  patch(o, U, V, n, { color = '#ffffff', mat = 'plain', seg = 0.3, scale = 1, emit = 0 } = {}) {
    const lu = Math.hypot(...U), lv = Math.hypot(...V), a = Math.max(1, Math.min(40, Math.ceil(lu / seg))), b = Math.max(1, Math.min(40, Math.ceil(lv / seg))), base = this.mat.length, c = C.set(color).toArray(), m = MATS.indexOf(mat);
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const s = i / a, t = j / b, p = [0, 1, 2].map((k) => o[k] + U[k] * s + V[k] * t); this.vert(p, n, c, [(s * lu + o[0] * 0.37) / (1.6 * scale), (t * lv + o[1] * 0.41) / (1.6 * scale)], m, emit); }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const q = base + j * (a + 1) + i; this.idx.push(q, q + 1, q + a + 2, q, q + a + 2, q + a + 1); }
  }
  /** Axis-aligned box by centre and size. grain: 'x'|'y'|'z' runs the wood grain. */
  box(x, y, z, w, h, d, o = {}) {
    const [a, b, c] = [w / 2, h / 2, d / 2], P = (o0, U, V, n) => this.patch(o0, U, V, n, o), skip = o.skip || '';
    if (!skip.includes('t')) P(...(o.grain === 'x' ? [[x - a, y + b, z - c], [0, 0, d], [w, 0, 0]] : [[x - a, y + b, z + c], [w, 0, 0], [0, 0, -d]]), [0, 1, 0]);
    if (!skip.includes('b')) P([x - a, y - b, z - c], [w, 0, 0], [0, 0, d], [0, -1, 0]);
    if (!skip.includes('f')) P(...(o.grain === 'x' ? [[x + a, y - b, z + c], [0, h, 0], [-w, 0, 0]] : [[x - a, y - b, z + c], [w, 0, 0], [0, h, 0]]), [0, 0, 1]);
    if (!skip.includes('k')) P(...(o.grain === 'x' ? [[x - a, y - b, z - c], [0, h, 0], [w, 0, 0]] : [[x + a, y - b, z - c], [-w, 0, 0], [0, h, 0]]), [0, 0, -1]);
    if (!skip.includes('r')) P([x + a, y - b, z + c], [0, 0, -d], [0, h, 0], [1, 0, 0]);
    if (!skip.includes('l')) P([x - a, y - b, z - c], [0, 0, d], [0, h, 0], [-1, 0, 0]);
    if (!o.noShadow && !o.emit) this.boxes.push([x - a, y - b, z - c, x + a, y + b, z + c]);
  }
  /** Surface of revolution; profile = [[radius, y], ...] from bottom to top. */
  lathe(x, y, z, profile, { color = '#fff', mat = 'plain', n = 14, emit = 0, shadow = false } = {}) {
    const c = C.set(color).toArray(), m = MATS.indexOf(mat), base = this.mat.length, R = Math.max(...profile.map((p) => p[0]));
    profile.forEach(([r, h], j) => { const [r1, h1] = profile[Math.min(profile.length - 1, j + 1)], [r0, h0] = profile[Math.max(0, j - 1)], L = Math.hypot(r1 - r0, h1 - h0) || 1, ny = -(r1 - r0) / L, nr = (h1 - h0) / L; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; this.vert([x + Math.cos(a) * r, y + h, z + Math.sin(a) * r], [Math.cos(a) * nr, ny, Math.sin(a) * nr], c, [(i / n) * R * 4, h], m, emit); } });
    for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; this.idx.push(q, q + n + 1, q + n + 2, q, q + n + 2, q + 1); }
    if (shadow) this.boxes.push([x - R * 0.7, y + profile[0][1], z - R * 0.7, x + R * 0.7, y + profile[profile.length - 1][1], z + R * 0.7]);
  }
  cyl(x, y, z, r0, r1, h, o = {}) { this.lathe(x, y, z, [[0, 0], [r0, 0], [r1, h], [0, h]], o); }
  leaf(p, dir, len, wid, color, droop = 0.4) { const c = C.set(color).toArray(), m = MATS.indexOf('leaf'), s = [-dir[2], 0, dir[0]], sl = Math.hypot(...s) || 1, base = this.mat.length; for (let i = 0; i <= 4; i++) { const t = i / 4, w = Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) * wid, q = [p[0] + dir[0] * len * t, p[1] + dir[1] * len * t - droop * len * t * t, p[2] + dir[2] * len * t]; for (const k of [-1, 1]) this.vert([q[0] + (s[0] / sl) * w * k, q[1] + w * 0.25, q[2] + (s[2] / sl) * w * k], [0, 0.9, 0.2], c, [t, k], m, 0); } for (let i = 0; i < 4; i++) { const q = base + i * 2; this.idx.push(q, q + 1, q + 3, q, q + 3, q + 2, q, q + 3, q + 1, q, q + 2, q + 3); } }
  plant(x, y, z, h, n = 16, color = '#3f6b35', pot = '#c9b49a') { this.lathe(x, y, z, [[0, 0], [h * 0.14, 0], [h * 0.19, h * 0.3], [h * 0.16, h * 0.3], [0, h * 0.27]], { color: pot, shadow: true }); for (let i = 0; i < n; i++) { const a = i * 2.4, e = 0.5 + 0.9 * ((i * 7) % 10) / 10, d = [Math.cos(a) * Math.cos(e), Math.sin(e) * 1.2, Math.sin(a) * Math.cos(e)]; this.leaf([x, y + h * 0.28, z], d, h * (0.55 + 0.3 * ((i * 3) % 5) / 5), h * 0.07, i % 3 ? color : '#5c8a45'); } }
  /** Window opening on a wall; axis is the wall normal axis. Adds frame, bars and a sky light. */
  window(axis, at, u0, v0, u1, v1, { bars = [2, 3], color = '#efe9dd', th = 0.06, sill = true, inward = 1 } = {}) {
    const B = (u, v, w, h, d = th) => (axis === 'z' ? this.box(u, v, at, w, h, d, { color, mat: 'wood', seg: 1 }) : this.box(at, v, u, d, h, w, { color, mat: 'wood', seg: 1 })), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, W = u1 - u0, H = v1 - v0;
    B(u0, cv, 0.07, H, th * 1.6); B(u1, cv, 0.07, H, th * 1.6); B(cu, v0, W, 0.07, th * 1.6); B(cu, v1, W, 0.07, th * 1.6);
    for (let i = 1; i < bars[0]; i++) B(u0 + (W * i) / bars[0], cv, 0.035, H, th * 0.7); for (let i = 1; i < bars[1]; i++) B(cu, v0 + (H * i) / bars[1], W, 0.035, th * 0.7);
    if (sill) (axis === 'z' ? this.box(cu, v0 - 0.05, at + inward * 0.12, W + 0.2, 0.05, 0.3, { color, mat: 'wood', seg: 0.4 }) : this.box(at + inward * 0.12, v0 - 0.05, cu, 0.3, 0.05, W + 0.2, { color, mat: 'wood', seg: 0.4 }));
    this.windows.push({ axis, at, u0, v0, u1, v1, bars, inward });
  }
  /** Wall with rectangular holes. holes: [u0,v0,u1,v1]. */
  wall(axis, at, u0, u1, v0, v1, holes, o, inward = 1) {
    const T = o.thick || 0.12, us = [u0, u1, ...holes.flatMap((h) => [h[0], h[2]])].sort((a, b) => a - b), vs = [v0, v1, ...holes.flatMap((h) => [h[1], h[3]])].sort((a, b) => a - b), c = at - (inward * T) / 2;
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) { const [a, b, d, e] = [us[i], us[i + 1], vs[j], vs[j + 1]]; if (b - a < 0.01 || e - d < 0.01) continue; const mu = (a + b) / 2, mv = (d + e) / 2; if (holes.some((h) => mu > h[0] && mu < h[2] && mv > h[1] && mv < h[3])) continue; if (axis === 'z') this.box(mu, mv, c, b - a, e - d, T, { ...o }); else this.box(c, mv, mu, T, e - d, b - a, { ...o }); }
  }
  lamp(x, y, z, power = 1, color = '#ffcf94') { this.lamps.push([x, y, z, power, color]); }
  hit(o, d, max) { for (const b of this.boxes) { let t0 = 0.012, t1 = max; for (let k = 0; k < 3; k++) { const inv = 1 / (d[k] || 1e-9); let a = (b[k] - o[k]) * inv, c = (b[k + 3] - o[k]) * inv; if (a > c) [a, c] = [c, a]; if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) break; } if (t0 <= t1) return true; } return false; }
  /** Bake sky, lamp and occlusion terms. Yields so loading never blocks a frame for long. */
  async bake(quality = 1, onProgress) {
    const n = this.mat.length, out = new Float32Array(n * 3), cache = new Map(), dirs = Array.from({ length: Math.round(14 * quality) + 6 }, (_, i, ) => { const m = Math.round(14 * quality) + 6, z = (i + 0.5) / m, a = i * 2.39996, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; }); let t = performance.now();
    for (let v = 0; v < n; v++) {
      const N = this.nor.slice(v * 3, v * 3 + 3), p = this.pos.slice(v * 3, v * 3 + 3).map((x, k) => x + N[k] * 0.015), key = [...p, ...N].map((x) => x.toFixed(2)).join(); let r = cache.get(key);
      if (!r) {
        let sky = 0, lamp = 0, ao = 0; const T = Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [-N[2], 0, N[0]], tl = Math.hypot(...T) || 1, a = T.map((q) => q / tl), b = [N[1] * a[2] - N[2] * a[1], N[2] * a[0] - N[0] * a[2], N[0] * a[1] - N[1] * a[0]];
        for (const d of dirs) { const D = [0, 1, 2].map((k) => a[k] * d[0] + b[k] * d[1] + N[k] * d[2]); const far = this.open ? 8 : 1.3; if (!this.hit(p, D, far)) ao += 1; } ao /= dirs.length;
        if (this.open) sky = ao * (0.55 + 0.45 * Math.max(0, N[1])) * 1.1;
        for (const w of this.windows) { const G = 3, A = ((w.u1 - w.u0) * (w.v1 - w.v0)) / (G * G); for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const U = w.u0 + ((i + 0.5) / G) * (w.u1 - w.u0), V = w.v0 + ((j + 0.5) / G) * (w.v1 - w.v0), q = w.axis === 'z' ? [U, V, w.at + w.inward * 0.1] : [w.at + w.inward * 0.1, V, U], d = q.map((x, k) => x - p[k]), L = Math.hypot(...d) || 1, D = d.map((x) => x / L), c = D[0] * N[0] + D[1] * N[1] + D[2] * N[2], cw = Math.abs(w.axis === 'z' ? D[2] : D[0]); if (c > 0 && !this.hit(p, D, L - 0.05)) sky += (c * cw * A) / Math.max(0.25, L * L) / 1.6; } }
        for (const l of this.lamps) { const d = [l[0] - p[0], l[1] - p[1], l[2] - p[2]], L = Math.hypot(...d) || 1, D = d.map((x) => x / L), c = D[0] * N[0] + D[1] * N[1] + D[2] * N[2]; if (c > -0.2 && !this.hit(p, D, Math.max(0, L - 0.22))) lamp += (l[3] * Math.max(0.06, c)) / (0.25 + L * L); }
        r = [sky + 0.1 * ao, lamp + 0.035 * ao, ao]; cache.set(key, r);
      }
      out.set(r, v * 3); if ((v & 63) === 0 && performance.now() - t > 9) { onProgress?.(v / n); await new Promise((q) => setTimeout(q)); t = performance.now(); }
    }
    this.bakeData = out;
  }
  mesh() {
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), s)); A('position', this.pos, 3); A('normal', this.nor, 3); A('color', this.col, 3); A('uv', this.uv, 2); A('aBake', this.bakeData, 3); A('aMat', this.mat.map((m, i) => m + (this.emit[i] ? 0 : 0)), 1); A('aEmit', this.emit, 1); g.setIndex(this.idx); g.computeBoundingSphere();
    const W = this.windows.slice(0, 8), mat = new THREE.ShaderMaterial({ defines: { NW: Math.max(1, W.length) }, vertexColors: true, uniforms: { tMat: { value: materials() }, uSky: { value: new THREE.Color(1, 1, 1) }, uLamp: { value: new THREE.Color(1, 0.75, 0.5) }, uSun: { value: new THREE.Color(0, 0, 0) }, uSunD: { value: new THREE.Vector3(0.4, 0.6, -0.7).normalize() }, uFire: { value: 1 }, uOpen: { value: this.open ? 1 : 0 }, uW: { value: W.length ? W.map((w) => new THREE.Vector4(w.u0, w.v0, w.u1, w.v1)) : [new THREE.Vector4()] }, uX: { value: W.length ? W.map((w) => new THREE.Vector4(w.axis === 'z' ? 1 : 0, w.at, w.bars[0], w.bars[1])) : [new THREE.Vector4(0, -1e4, 1, 1)] } },
      vertexShader: 'attribute vec3 aBake; attribute float aMat,aEmit; varying vec3 vB,vC,vP,vN; varying vec2 vU; varying float vM,vE; void main(){ vB=aBake; vC=color; vU=uv; vM=aMat; vE=aEmit; vN=normal; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray tMat; uniform vec3 uSky,uLamp,uSun,uSunD; uniform float uFire,uOpen; uniform vec4 uW[NW]; uniform vec4 uX[NW]; varying vec3 vB,vC,vP,vN; varying vec2 vU; varying float vM,vE;
void main(){ vec3 a=vC*texture(tMat,vec3(vU,floor(vM+.5))).rgb*1.12; float nl=max(0.,dot(normalize(vN),uSunD)); float s=0.;
 if(uSun.r+uSun.g>.01&&nl>0.){ if(uOpen>.5) s=smoothstep(.25,.6,vB.z); else for(int i=0;i<NW;i++){ vec4 w=uW[i],x=uX[i]; float pn=x.x>.5?vP.z:vP.x, dn=x.x>.5?uSunD.z:uSunD.x; float t=(x.y-pn)/dn; if(t>.02){ vec3 q=vP+uSunD*t; vec2 uv=(vec2(x.x>.5?q.x:q.z,q.y)-w.xy)/(w.zw-w.xy); float e=.012+t*.006; vec2 b=smoothstep(vec2(0.),vec2(e),uv)*smoothstep(vec2(0.),vec2(e),1.-uv); vec2 g=abs(fract(uv*x.zw)-.5)*2.; vec2 m=1.-smoothstep(1.-.05*x.zw/2.-t*.012,vec2(1.),g)*.85; s+=b.x*b.y*m.x*m.y; } } }
 vec3 l=uSky*vB.x+uLamp*vB.y*uFire+uSun*nl*min(s,1.)*(.4+.6*vB.z); vec3 c=mix(a*l,vC*vE*mix(uFire,1.,.5),step(.01,vE)); c=c/(1.+max(vec3(0.),c-.75)*.7); gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}` });
    mat.glslVersion = null; return new THREE.Mesh(g, mat);
  }
}
