import * as THREE from 'three';
import { propMat, box, merge } from '../scene/models.js';
export const FRAMES = { natural: 'Natural wood', dark: 'Dark wood', white: 'White', black: 'Black', gold: 'Ornamental gold', floating: 'Floating', frameless: 'Frameless' };
const COL = { natural: '#b98a56', dark: '#46301f', white: '#f1efea', black: '#1d1d1f', gold: '#c79b3b' };
/** Frame geometry around a w x h picture, facing +Z. */
export function buildFrame(kind, w, h) {
  const g = []; if (kind === 'frameless') return null; if (kind === 'floating') { const c = '#2a2624', t = 0.01, s = 0.014, D = 0.035; for (const k of [-1, 1]) { g.push(box(t, h + 2 * s + 2 * t, D, k * (w / 2 + s + t / 2), 0, -0.012, c), box(w + 2 * s, t, D, 0, k * (h / 2 + s + t / 2), -0.012, c)); } return new THREE.Mesh(merge(g), propMat({ spec: 0.2 })); }
  const c = COL[kind], t = kind === 'gold' ? 0.055 : 0.04; for (const k of [-1, 1]) { g.push(box(t, h + 2 * t, 0.03, k * (w / 2 + t / 2), 0, 0, c), box(w, t, 0.03, 0, k * (h / 2 + t / 2), 0, c)); if (kind === 'gold') { g.push(box(t * 0.35, h + 2 * t + 0.008, 0.045, k * (w / 2 + t * 0.82), 0, 0, '#dcb552'), box(w + 2 * t, t * 0.35, 0.045, 0, k * (h / 2 + t * 0.82), 0, '#dcb552'), box(0.008, h, 0.036, k * (w / 2 + 0.006), 0, 0, '#8a6420'), box(w, 0.008, 0.036, 0, k * (h / 2 + 0.006), 0, '#8a6420')); for (let i = -3; i <= 3; i++) g.push(box(0.018, 0.018, 0.045, (i / 3) * (w / 2), k * (h / 2 + t * 0.45), 0, '#e6c56c', 0, 0.785), box(0.018, 0.018, 0.045, k * (w / 2 + t * 0.45), (i / 3) * (h / 2), 0, '#e6c56c', 0, 0.785)); } else g.push(box(0.006, h, 0.034, k * (w / 2 + 0.004), 0, 0, kind === 'white' ? '#cfccc4' : '#2a1c11')); }
  return new THREE.Mesh(merge(g), propMat({ spec: kind === 'gold' ? 0.7 : 0.15 }));
}
/** Curved wall of framed paintings around a seated visitor. Up to eight at once, paged. */
export class GalleryRoom {
  constructor() { this.group = new THREE.Group(); this.group.visible = false; this.items = []; this.page = 0; this.per = 8; }
  clear() { this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); this.group.clear(); this.items = []; }
  async show(list, page = 0) {
    const token = (this.token = (this.token || 0) + 1); this.clear(); this.page = Math.max(0, Math.min(page, Math.ceil(list.length / this.per) - 1)); const L = list.slice(this.page * this.per, (this.page + 1) * this.per), R = 2.5; this.group.visible = true;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.08, R + 0.08, 2.5, 40, 1, true, Math.PI - 1.05, 2.1), new THREE.MeshBasicMaterial({ color: '#4a4d4c', side: THREE.BackSide })); wall.position.y = 1.35; this.group.add(wall); // a plain curved wall, so pictures read clearly in any room
    for (let i = 0; i < L.length; i++) { const p = L[i], g = new THREE.Group(), a = p.w / p.h, S = 0.62, w = a >= 1 ? S : S * a, h = a >= 1 ? S / a : S, row = L.length > 4 ? Math.floor(i / 4) : 0, n = Math.min(4, L.length - row * 4), th = ((i % 4) - (n - 1) / 2) * 0.42; g.position.set(Math.sin(th) * R, 1.35 + (L.length > 4 ? (row ? -0.42 : 0.42) : 0), -Math.cos(th) * R); g.rotation.y = -th; let map = null; if (p.thumb) { try { const bmp = await createImageBitmap(p.thumb, { imageOrientation: 'flipY' }); if (token !== this.token) return; map = new THREE.Texture(bmp); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; } catch { /* show an empty frame */ } }
      const round = p.shape === 'round', m = new THREE.Mesh(round ? new THREE.CircleGeometry(w / 2, 48) : new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: map ? '#fff' : '#ddd8cc' })); m.position.z = 0.002; g.add(m); const f = !round && buildFrame(p.frame, w, h); if (f) g.add(f); g.userData.id = p.id; m.userData.id = p.id; this.group.add(g); this.items.push(m); }
  }
  hide() { this.token = (this.token || 0) + 1; this.group.visible = false; this.clear(); }
}
