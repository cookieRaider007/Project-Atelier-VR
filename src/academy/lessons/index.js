import { TUTORIALS } from './tutorials.js';
import { LESSONS, LEVELS, FINALS } from './program-b.js';
import { PRACTICE } from './practice.js';
import { COURSE, CHALLENGES, challengeFor } from './course.js';
import { scenes, PROJECT_ORDER } from '../scenes.js';
export { TUTORIALS, LESSONS, LEVELS, FINALS, PRACTICE, COURSE, CHALLENGES, challengeFor, scenes, PROJECT_ORDER };
const byId = new Map([...TUTORIALS, ...LESSONS].map((l) => [l.id, l]));
export const lessonById = (id) => byId.get(id);
/** 'L05', 'A02', 'P:lines', 'G:apple' -> { kind, item, title, mins, key } */
export function resolve(key) {
  if (!key) return undefined;
  if (key.startsWith('C:')) { const c = CHALLENGES.find((x) => x.id === key.slice(2)); return c && { kind: 'challenge', item: c, title: c.title, mins: c.mins || 5, key }; }
  if (key.startsWith('P:')) { const p = PRACTICE.find((x) => x.id === key.slice(2)); return p && { kind: 'practice', item: p, title: p.title, mins: Math.ceil(p.secs / 60), key }; }
  if (key.startsWith('G:')) { const s = scenes[key.slice(2)]; return s && { kind: 'project', id: key.slice(2), item: s, title: s.title, mins: s.mins, key }; }
  const l = byId.get(key); return l && { kind: l.program === 'A' ? 'tutorial' : 'lesson', item: l, title: l.title, mins: l.mins, key };
}
export const lessonsAt = (level) => LESSONS.filter((l) => l.level === level);
export const nextLesson = (id) => { const all = [...TUTORIALS, ...LESSONS], i = all.findIndex((l) => l.id === id); return all[i + 1]; };
