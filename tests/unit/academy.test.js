import { describe, it, expect } from 'vitest';
import { TUTORIALS, LESSONS, LEVELS, FINALS, PRACTICE, COURSE, CHALLENGES, challengeFor, scenes, PROJECT_ORDER, resolve, lessonsAt, nextLesson } from '../../src/academy/lessons/index.js';
import { buildSteps } from '../../src/academy/session.js';
import { TOOL } from '../../src/brushes/brushes.js';
import { PIGMENT, mix } from '../../src/pigments/pigments.js';
import { assess, analyse, strokeStats, followPaths, colorHint, countEvents } from '../../src/assessment/assess.js';
import { Progress, ACHIEVEMENTS, migrateProgress, blank } from '../../src/academy/progress.js';
const cmdsOk = (cmds) => { for (const c of cmds) { expect(['stroke', 'blob', 'dry', 'wait']).toContain(c.t); if (c.t !== 'stroke') continue; expect(TOOL[c.tool]).toBeTruthy(); if (c.mix) mix(c.mix); expect(c.pts.length).toBeGreaterThan(0); for (const p of c.pts) for (const v of p) expect(Number.isFinite(v)).toBe(true); } };
describe('curriculum', () => {
  it('has 12 tutorials, 75 lessons in 7 levels, 16 drills, 23 guided paintings and 30 days', () => { expect(TUTORIALS).toHaveLength(12); expect(LESSONS).toHaveLength(75); expect(LEVELS).toHaveLength(7); expect([1, 2, 3, 4, 5, 6, 7].map((n) => lessonsAt(n).length)).toEqual([10, 10, 10, 10, 10, 10, 15]); expect(PRACTICE).toHaveLength(16); expect(PROJECT_ORDER).toHaveLength(23); expect(COURSE).toHaveLength(30); expect(FINALS.every((f) => scenes[f])).toBe(true); });
  it('has no repeated titles, theory or task texts', () => { for (const f of [(l) => l.title, (l) => l.th[0], (l) => l.guided[0], (l) => l.solo[0], (l) => l.demo[0]]) expect(new Set(LESSONS.map(f)).size).toBe(75); });
  it.each(LESSONS.map((l) => [l.id, l]))('%s is complete and its demonstration is valid', (_, l) => { expect(l.goals.length).toBeGreaterThan(1); expect(l.th.length).toBeGreaterThan(1); l.tools.forEach((t) => expect(TOOL[t]).toBeTruthy()); l.paints.forEach((p) => expect(PIGMENT[p]).toBeTruthy()); expect(l.demo[1].filter((c) => c.t === 'stroke').length).toBeGreaterThan(2); cmdsOk(l.demo[1]); const k = buildSteps('lesson', l, l.id).map((s) => s.k); expect(k).toEqual(['overview', ...l.th.map(() => 'theory'), 'demo', 'along', 'assist', 'solo', 'review', 'done']); });
  it('has valid guided paintings and drills', () => { for (const s of Object.values(scenes)) { expect(s.stages.length).toBeGreaterThan(2); s.stages.forEach((q) => { expect(q.text.length).toBeGreaterThan(20); cmdsOk(q.cmds); }); } PRACTICE.forEach((p) => cmdsOk(p.guide)); });
  it('points every course day at something real', () => COURSE.forEach((d) => d.items.forEach((k) => expect(resolve(k), k).toBeTruthy())));
  it('changes the daily challenge with the date', () => { expect(CHALLENGES.length).toBeGreaterThan(20); expect(challengeFor(new Date(2027, 0, 1)).id).not.toBe(challengeFor(new Date(2027, 0, 2)).id); });
  it('continues from tutorials into lessons', () => { expect(nextLesson('A12').id).toBe('L01'); expect(nextLesson('L75')).toBeUndefined(); });
});
const line = (pts, o = {}) => ({ type: 'stroke', where: 'canvas', tool: 'round', ms: 1000, pts, ...o }), h = (y, p = 0.5) => line(Array.from({ length: 20 }, (_, i) => [0.1 + i * 0.04, y, p, i * 30, 1.57]));
const img = (f, w = 24, H = 18) => { const a = new Uint8Array(w * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) a.set([...f((x + 0.5) / w, 1 - (y + 0.5) / H), 255], (y * w + x) * 4); return analyse(a, w, H, [247, 246, 242]); };
const ctx = (o) => ({ strokes: [], events: [], ...o });
describe('assessment', () => {
  it('recognises direction and straightness', () => { expect(strokeStats(h(0.5)).dir).toBe('h'); expect(strokeStats(line([[0.5, 0.9, 1], [0.5, 0.2, 1]])).dir).toBe('up'); expect(strokeStats(line(Array.from({ length: 30 }, (_, i) => [0.5 + 0.2 * Math.cos(i / 5), 0.5 + 0.2 * Math.sin(i / 5), 1]))).dir).toBe('curve'); });
  it('scores guide following', () => { const g = [h(0.5).pts.map(([x, y]) => [x, y])]; expect(followPaths([h(0.51)], g, 0.04).cover).toBeGreaterThan(0.9); expect(followPaths([h(0.8)], g, 0.04).cover).toBe(0); });
  it('passes four level strokes and explains what is missing', () => { const c = { strokes: { n: 4, dir: 'h' } }; expect(assess(c, ctx({ strokes: [0.2, 0.4, 0.6, 0.8].map((y) => h(y)) })).ok).toBe(true); const r = assess(c, ctx({ strokes: [h(0.2)] })); expect(r.ok).toBe(false); expect(r.parts[0].text).toContain('1 of 4'); });
  it('measures a gradient', () => { const g = assess({ grad: 'y' }, ctx({ img: img((x, y) => [40 + y * 180, 60 + y * 170, 120 + y * 120]) })), flat = assess({ grad: 'y' }, ctx({ img: img(() => [90, 90, 160]) })); expect(g.ok).toBe(true); expect(flat.ok).toBe(false); });
  it('finds values, coverage and temperature', () => { const A = img((x) => (x < 0.3 ? [20, 20, 30] : x < 0.6 ? [230, 110, 40] : x < 0.9 ? [60, 110, 200] : [247, 246, 242])); const r = assess({ values: 3, cover: 0.8, temp: true }, ctx({ img: A })); expect(r.ok).toBe(true); expect(A.cover).toBeGreaterThan(0.85); });
  it('gives usable color advice', () => { expect(colorHint([40, 60, 120], [150, 170, 220])).toContain('white'); expect(colorHint([200, 200, 90], [200, 200, 92])).toContain('close'); });
  it('counts filtered events', () => { const e = [{ type: 'pick', tool: 'round' }, { type: 'pick', tool: 'flat' }, { type: 'squeeze', pigment: 'lemon' }, { type: 'squeeze', pigment: 'lemon' }]; expect(countEvents(e, ['pick', 1, 'flat|bright'])).toBe(1); expect(countEvents(e, ['squeeze', 2, 'distinct:pigment'])).toBe(1); });
  it('never fails on an empty canvas', () => { for (const l of [...LESSONS.flatMap((q) => [q.guided[1], q.solo[1]]), ...PRACTICE.map((p) => p.check), ...CHALLENGES.map((c) => c.check)]) { const r = assess(l, ctx({ img: img(() => [247, 246, 242]), pal: img(() => [247, 246, 242]), paths: [[[0.1, 0.1]]], target: [100, 100, 100] })); expect(r.ok).toBe(false); expect(Number.isFinite(r.score)).toBe(true); r.parts.forEach((p) => expect(p.text).toBeTruthy()); } });
});
describe('progress', () => {
  const P = () => { const p = new Progress(); p.save = () => {}; return p; };
  it('completes a course day only when every part is done', () => { const p = P(); p.record('lesson', 'L03'); expect(p.p.days[2]).toBeUndefined(); p.record('practice', 'lines', { score: 80 }); expect(p.p.days[2]).toBeTruthy(); });
  it('keeps the best score', () => { const p = P(); p.record('practice', 'lines', { score: 80 }); p.record('practice', 'lines', { score: 50 }); expect(p.p.practice.lines.best).toBe(80); expect(p.p.practice.lines.history).toHaveLength(2); });
  it('awards achievements once', () => { const p = P(); LESSONS.slice(0, 7).forEach((l) => p.record('lesson', l.id)); const t = p.p.achievements.seven; expect(t).toBeTruthy(); p.check(); expect(p.p.achievements.seven).toBe(t); expect(ACHIEVEMENTS).toHaveLength(10); });
  it('repairs damaged progress without losing the rest', () => { const m = migrateProgress({ lessons: { L01: { done: true } }, strokes: 'x' }); expect(m.lessons.L01.done).toBe(true); expect(m.strokes).toBe(0); expect(Object.keys(m)).toEqual(expect.arrayContaining(Object.keys(blank()))); });
  it('unlocks levels and honours free learning', () => { const p = P(); expect(p.unlocked(2)).toBe(false); expect(p.unlocked(7, true)).toBe(true); lessonsAt(1).slice(0, 5).forEach((l) => p.record('lesson', l.id)); expect(p.unlocked(2)).toBe(true); });
});
