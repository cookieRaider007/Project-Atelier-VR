import * as THREE from 'three';
import { HandModel, penGrip, buildTool } from '../scene/models.js';
import { TOOLS, TOOL } from '../brushes/brushes.js';
import { mixHex } from '../pigments/pigments.js';
import { smoothPath } from './script.js';

const canvasTex = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = 768; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, x: c.getContext('2d'), t }; };
/** Translucent teacher: a hand and tool that follow a ScriptRunner's pose, plus stroke-path guides. It never touches the user's surface. */
export class Ghost {
  constructor(settings) {
    this.s = settings; this.group = new THREE.Group(); this.group.visible = false; this.lean = new THREE.Group(); this.group.add(this.lean); this.hand = new HandModel({ ghost: true, detail: 1 }); this.hand.set(penGrip()); this.lean.add(this.hand.group); this.tools = {}; this.holder = new THREE.Group(); this.lean.add(this.holder); this.g = canvasTex(); this.key = '';
    // Handle leans toward the painter, right and down, like a natural pen grip.
    const y = new THREE.Vector3(0.42, -0.5, 0.76).normalize(), x = new THREE.Vector3(1, 0, 0).addScaledVector(y, -y.x).normalize(), z = new THREE.Vector3().crossVectors(x, y); this.lean.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); this.at = new THREE.Vector3(); this.ang = 0;
  }
  tool(id) { if (!this.tools[id]) { const m = buildTool(TOOL[id], TOOLS.findIndex((t) => t.id === id), 1); this.tools[id] = m; this.holder.add(m); } for (const k in this.tools) this.tools[k].visible = k === id; return this.tools[id]; }
  /** board: { group, w, h }. */
  update(runner, board, dt) {
    const show = this.s.ghostShow, on = !!runner && !!board && !runner.done && show !== 'path'; this.group.visible = on; if (!on) return; if (this.group.parent !== board.group) board.group.add(this.group);
    const p = runner.pose, m = this.tool(p.tool), left = this.s.hand === 'left'; this.group.scale.set(left ? -1 : 1, 1, 1); this.hand.group.visible = show === 'hand'; this.hand.mat.uniforms.uA.value = this.s.ghostAlpha;
    const tx = (p.x - 0.5) * board.w, ty = (0.5 - p.y) * board.h, tz = 0.001 + Math.max(0, p.lift) * 0.05 - p.p * 0.002; this.at.set(tx, ty, tz); if (p.loading) { this.at.lerp(new THREE.Vector3(tx * 0.3, -board.h / 2 - 0.09, 0.07), p.loading); } this.group.position.copy(this.at);
    let d = p.ang - this.ang; d = Math.atan2(Math.sin(d * 2), Math.cos(d * 2)) / 2; this.ang += d * Math.min(1, dt * 14); this.holder.rotation.y = left ? this.ang : -this.ang; const k = Math.max(0.5, Math.min(2.4, ((p.size || 0.04) * board.w) / TOOL[p.tool].size)); m.scale.setScalar(Math.min(k, 1.8)); const c = runner.cur?.c, tip = m.userData.tip; if (tip && c?.mix) { const key = JSON.stringify(c.mix); if (this.tipKey !== key + p.tool) { this.tipKey = key + p.tool; this.tipHex = typeof c.mix === 'string' ? c.mix : mixHex(c.mix); } if (p.down || p.loading < 0.3) tip.material.uniforms.uCol.value.set(this.tipHex); tip.material.uniforms.uBend.value.set(0, 0, p.p * 0.35, p.p * 0.5); }
  }
  /** Draw paths with a start dot, arrow and order number. active highlights one stroke. */
  drawPaths(strokes, aspect, active = -1, tool = true) {
    const { c, x } = this.g, H = Math.round(1024 / aspect); if (c.height !== H) { c.height = H; this.g.t.dispose(); } x.clearRect(0, 0, c.width, H); x.lineCap = x.lineJoin = 'round'; const hc = this.s.contrast;
    strokes.forEach((s, i) => {
      const on = active < 0 || i === active, P = smoothPath(s.pts, 10).map(([a, b]) => [a * 1024, b * H]); x.globalAlpha = on ? 1 : 0.35; const go = () => { x.beginPath(); P.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
      if (tool) { x.strokeStyle = 'rgba(227,166,58,.16)'; x.lineWidth = Math.min(160, (s.size || 0.04) * 1024); go(); } x.setLineDash([16, 12]); x.strokeStyle = hc ? '#fff' : 'rgba(20,20,20,.75)'; x.lineWidth = 7; go(); x.strokeStyle = hc ? '#000' : '#f0b03c'; x.lineWidth = 4; go(); x.setLineDash([]);
      const n = P.length, e = P[n - 1], q = P[Math.max(0, n - 6)], a = Math.atan2(e[1] - q[1], e[0] - q[0]); if (n > 2) { x.fillStyle = '#f0b03c'; x.strokeStyle = '#222'; x.lineWidth = 2; x.beginPath(); x.moveTo(e[0] + Math.cos(a) * 18, e[1] + Math.sin(a) * 18); x.lineTo(e[0] + Math.cos(a + 2.5) * 16, e[1] + Math.sin(a + 2.5) * 16); x.lineTo(e[0] + Math.cos(a - 2.5) * 16, e[1] + Math.sin(a - 2.5) * 16); x.closePath(); x.fill(); x.stroke(); }
      x.fillStyle = '#2f8f5b'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(P[0][0], P[0][1], 13, 0, 7); x.fill(); x.stroke(); if (strokes.length > 1 && strokes.length < 25) { x.fillStyle = '#fff'; x.font = '600 16px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), P[0][0], P[0][1] + 1); }
    }); x.globalAlpha = 1; this.g.t.needsUpdate = true; return this.g.t;
  }
}
