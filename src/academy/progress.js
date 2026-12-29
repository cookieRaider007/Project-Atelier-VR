import { kvGet, kvSet } from '../persistence/db.js';
import { LESSONS, TUTORIALS, COURSE, PRACTICE, scenes, resolve } from './lessons/index.js';
export const SKILLS = { brush: 'Brush control', color: 'Color mixing', light: 'Light and shadow', composition: 'Composition', perspective: 'Perspective', landscape: 'Landscape painting', texture: 'Texture techniques', portrait: 'Portrait painting' };
const LAND = ['sunset', 'clouds', 'tree', 'silhouette', 'beach', 'snowy', 'forest', 'cabin', 'waves', 'rice', 'island', 'arayat', 'dramatic', 'moonlit', 'reflections', 'japan', 'waterfall'];
export const ACHIEVEMENTS = [
  ['stroke', 'First Brushstroke', 'Make a mark on a canvas.', (p) => p.strokes > 0], ['mix', 'First Color Mixture', 'Mix paint on the palette.', (p) => p.mixes > 0], ['painting', 'First Completed Painting', 'Finish a guided painting or mark your own as finished.', (p) => p.finished.length > 0], ['landscape', 'First Landscape', 'Finish a landscape.', (p) => LAND.some((k) => p.projects[k]?.done)],
  ['seven', 'Seven Lessons Completed', 'Complete any seven painting lessons.', (p) => count(p) >= 7], ['explorer', 'Color Explorer', 'Use twelve different pigments.', (p) => p.pigments.length >= 12], ['knife', 'Palette Knife Apprentice', 'Make fifty strokes with a palette knife.', (p) => p.knife >= 50], ['painter', 'Landscape Painter', 'Finish four landscapes.', (p) => LAND.filter((k) => p.projects[k]?.done).length >= 4],
  ['thirty', 'Thirty-Day Graduate', 'Complete all thirty days of the journey.', (p) => COURSE.every((d) => p.days[d.day])], ['artist', 'Independent Artist', 'Finish three original paintings.', (p) => p.finished.filter((f) => !f.guided).length >= 3]
].map(([id, name, text, test]) => ({ id, name, text, test }));
const count = (p) => LESSONS.filter((l) => p.lessons[l.id]?.done).length;
export const blank = () => ({ v: 1, lessons: {}, projects: {}, practice: {}, days: {}, challenges: {}, achievements: {}, finished: [], strokes: 0, mixes: 0, knife: 0, pigments: [], paintSeconds: 0, last: null, skills: {} });
/** Older or damaged progress is completed with defaults, never discarded. */
export const migrateProgress = (p) => { const b = blank(); if (!p || typeof p !== 'object') return b; for (const k in b) if (p[k] === undefined || (b[k] !== null && typeof b[k] !== typeof p[k])) p[k] = b[k]; return p; };
export class Progress {
  constructor(bus) { this.p = blank(); this.bus = bus; }
  async load() { try { this.p = migrateProgress(await kvGet('progress')); } catch { this.p = blank(); } }
  save() { clearTimeout(this.tm); this.tm = setTimeout(() => this.flush(), 1200); }
  flush() { clearTimeout(this.tm); return kvSet('progress', this.p).catch(() => {}); }
  check() { for (const a of ACHIEVEMENTS) if (!this.p.achievements[a.id] && a.test(this.p)) { this.p.achievements[a.id] = Date.now(); this.bus?.emit('achievement', a); } this.save(); }
  resume(key, step) { this.p.last = { key, step, at: Date.now() }; this.save(); }
  record(kind, id, r = {}) {
    const box = kind === 'challenge' ? {} : kind === 'project' ? this.p.projects : kind === 'practice' ? this.p.practice : this.p.lessons, o = (box[id] ||= { times: 0 }); o.times++; o.done = o.done || r.done !== false; o.at = Date.now(); if (r.score !== undefined) { o.best = Math.max(o.best || 0, r.score); (o.history ||= []).push([Date.now(), r.score]); if (o.history.length > 30) o.history.shift(); }
    if (r.skill && r.done !== false) this.p.skills[r.skill] = (this.p.skills[r.skill] || 0) + 1; for (const d of COURSE) if (!this.p.days[d.day] && d.items.every((k) => this.isDone(k))) this.p.days[d.day] = Date.now(); if (this.p.last?.key === (kind === 'project' ? `G:${id}` : kind === 'practice' ? `P:${id}` : kind === 'challenge' ? `C:${id}` : id)) this.p.last = null; this.check();
  }
  isDone(k) { const p = this.p; return !!(k.startsWith('G:') ? p.projects[k.slice(2)] : k.startsWith('P:') ? p.practice[k.slice(2)] : p.lessons[k])?.done; }
  get lessonsDone() { return count(this.p); } get tutorialsDone() { return TUTORIALS.filter((t) => this.p.lessons[t.id]?.done).length; }
  /** 0..1 per category, from lessons, drills and projects available in it. */
  skill(k) { const L = LESSONS.filter((l) => l.skill === k), P = PRACTICE.filter((l) => l.skill === k), d = L.filter((l) => this.p.lessons[l.id]?.done).length + P.filter((l) => this.p.practice[l.id]?.done).length * 0.5; return Math.min(1, d / Math.max(1, L.length + P.length * 0.5)); }
  get day() { return COURSE.find((d) => !this.p.days[d.day]) || COURSE[COURSE.length - 1]; }
  get next() { const l = this.p.last?.key; if (resolve(l)) return l; const t = TUTORIALS.find((x) => !this.p.lessons[x.id]?.done); if (t && this.tutorialsDone + this.lessonsDone < 3) return t.id; return (LESSONS.find((x) => !this.p.lessons[x.id]?.done) || LESSONS[0]).id; }
  unlocked(level, free) { if (free || level <= 1) return true; const prev = LESSONS.filter((l) => l.level === level - 1), d = prev.filter((l) => this.p.lessons[l.id]?.done).length; return d >= 5; }
  finish(entry) { if (!this.p.finished.some((f) => f.id === entry.id)) this.p.finished.push(entry); this.check(); }
  get projectCount() { return Object.keys(scenes).filter((k) => this.p.projects[k]?.done).length; }
}
