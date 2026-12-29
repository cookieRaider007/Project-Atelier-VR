import * as THREE from 'three';
import { Pinch } from './gesture.js';
// Turns controllers and tracked hands into one shape: { tracked, hand, kind, grip, ray, trigger, squeeze, buttons, stick, pinchPoint, joints }.
const V = () => new THREE.Vector3(), JOINTS = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip', 'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip', 'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip', 'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip', 'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'];
export { JOINTS };
const mkHand = (hand) => ({ hand, tracked: false, kind: 'none', lost: 1e9, pos: V(), quat: new THREE.Quaternion(), ray: new THREE.Ray(), trigger: 0, squeeze: 0, down: {}, pressed: {}, released: {}, stick: { x: 0, y: 0 }, joints: JOINTS.map(() => ({ p: V(), r: 0.008 })), pinch: new Pinch(), pinchDist: 1, pinchPos: V(), palmN: V(), vel: 0, wrist: V(), wristVel: 0, source: null });
export class XRInput {
  constructor(settings) { this.s = settings; this.hands = { left: mkHand('left'), right: mkHand('right') }; this.m = new THREE.Matrix4(); }
  /** rig maps XR space to the app's world, so recentering never touches tracking data. */
  update(frame, space, rig, dt) {
    const seen = { left: false, right: false };
    for (const src of frame?.session.inputSources || []) {
      const h = this.hands[src.handedness]; if (!h || (src.targetRayMode !== 'tracked-pointer' && !src.hand)) continue; const prev = h.pos.clone(); let ok = false; h.source = src;
      if (src.hand && frame.getJointPose) {
        ok = true; for (let i = 0; i < JOINTS.length; i++) { const js = src.hand.get(JOINTS[i]), p = js && frame.getJointPose(js, space); if (!p) { ok = false; break; } const o = p.transform.position; h.joints[i].p.set(o.x, o.y, o.z).applyMatrix4(rig); h.joints[i].r = p.radius || 0.008; }
        if (ok) { h.kind = 'hand'; const J = h.joints; h.wristVel = h.wristVel * 0.7 + (J[0].p.distanceTo(h.wrist) / Math.max(dt, 0.005)) * 0.3; h.wrist.copy(J[0].p); /* the wrist, because closing the fingers moves the pinch point */ h.pinchDist = J[4].p.distanceTo(J[9].p); h.pinch.update(h.pinchDist, this.s.gestureSens); h.pinchPos.copy(J[4].p).add(J[9].p).multiplyScalar(0.5); const a = J[6].p.clone().sub(J[0].p), b = J[21].p.clone().sub(J[0].p); h.palmN.crossVectors(a, b).normalize(); if (h.hand === 'left') h.palmN.negate(); // points out of the palm
          const web = J[6].p.clone().lerp(J[1].p, 0.35), dir = h.pinchPos.clone().sub(web).normalize(), side = V().crossVectors(dir, h.palmN).normalize(), up = V().crossVectors(side, dir); this.smooth(h, h.pinchPos, new THREE.Quaternion().setFromRotationMatrix(this.m.makeBasis(side, up, dir.clone().negate())), dt); this.buttons(h, { trigger: h.pinch.on ? 1 : 0, squeeze: h.pinch.on ? 1 : 0 }); h.trigger = h.squeeze = h.pinch.on ? 1 : 0; }
      } else if (src.gripSpace) {
        const p = frame.getPose(src.gripSpace, space); if (p && !(p.emulatedPosition && h.kind === 'controller' && h.lost > 0.2)) { ok = true; h.kind = 'controller'; const o = p.transform; this.m.fromArray(o.matrix).premultiply(rig); const q = new THREE.Quaternion(), pos = V(); this.m.decompose(pos, q, V()); this.smooth(h, pos, q, dt); }
        const g = src.gamepad, b = (i) => g?.buttons[i]?.pressed || false; h.trigger = g?.buttons[0]?.value || 0; h.squeeze = g?.buttons[1]?.value || 0; h.stick.x = g?.axes[2] || 0; h.stick.y = g?.axes[3] || 0; this.buttons(h, { trigger: h.trigger > 0.55, squeeze: h.squeeze > 0.55, stick: b(3), [h.hand === 'right' ? 'a' : 'x']: b(4), [h.hand === 'right' ? 'b' : 'y']: b(5), menu: b(12) || b(6) });
      }
      if (ok) { const rp = frame.getPose(src.targetRaySpace, space); if (rp) { this.m.fromArray(rp.transform.matrix).premultiply(rig); h.ray.origin.setFromMatrixPosition(this.m); h.ray.direction.set(0, 0, -1).transformDirection(this.m); } h.vel = h.vel * 0.7 + (h.pos.distanceTo(prev) / Math.max(dt, 0.005)) * 0.3; h.justFound = !h.tracked; h.tracked = true; h.lost = 0; seen[h.hand] = true; }
    }
    for (const k of ['left', 'right']) if (!seen[k]) { const h = this.hands[k]; h.lost += dt; h.pressed = {}; h.released = {}; h.trigger = 0; h.squeeze = 0; h.justFound = false; if (h.lost > 0.12) { h.tracked = false; h.down = {}; } } // a blink keeps the pose but can never paint, because tracked input is required
    for (const k of ['left', 'right']) this.hands[k].fresh = seen[k];
  }
  smooth(h, p, q, dt) { const d = h.pos.distanceTo(p); if (h.lost > 0.12 || d > 0.4) { h.pos.copy(p); h.quat.copy(q); return; } const s = this.s.smoothing * (h.kind === 'hand' ? 1.3 : 0.7), cut = 6 / Math.max(0.05, s) + (d / Math.max(dt, 0.005)) * 60, a = s <= 0.01 ? 1 : 1 - Math.exp(-cut * dt); h.pos.lerp(p, a); h.quat.slerp(q, a); }
  buttons(h, now) { h.pressed = {}; h.released = {}; for (const k in now) { const v = !!now[k]; if (v && !h.down[k]) h.pressed[k] = true; if (!v && h.down[k]) h.released[k] = true; h.down[k] = v; } }
  pulse(hand, strength, ms) { const v = strength * this.s.haptics; if (v < 0.02) return; try { this.hands[hand].source?.gamepad?.hapticActuators?.[0]?.pulse(Math.min(1, v), ms)?.catch?.(() => {}); } catch {} }
}
