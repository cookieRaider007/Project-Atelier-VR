// Checks that everything the app refers to exists and stays within the download budget. Run after `npm run build`.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { LESSONS, TUTORIALS, PRACTICE, COURSE, CHALLENGES, PROJECT_ORDER, scenes, resolve } from '../src/academy/lessons/index.js';
import { PIGMENTS } from '../src/pigments/pigments.js';
import { TOOL } from '../src/brushes/brushes.js';
const bad = [], need = (c, m) => { if (!c) bad.push(m); }, pic = (n) => `public/references/${n}.webp`, checkPic = (n) => { need(existsSync(pic(n)), `missing picture ${n}`); if (existsSync(pic(n))) { const b = readFileSync(pic(n)); need(b.subarray(0, 4).toString() === 'RIFF' && b.length > 400, `damaged picture ${n}`); } };
for (const k of PROJECT_ORDER) { need(scenes[k], `unknown project ${k}`); checkPic(k); scenes[k]?.stages.forEach((_, i) => checkPic(`${k}-${i + 1}`)); } for (const l of LESSONS) checkPic(l.id);
const pig = new Set(PIGMENTS.map((p) => p.id)); for (const l of [...LESSONS, ...TUTORIALS]) { for (const p of l.paints || []) need(pig.has(p), `${l.id}: unknown paint ${p}`); for (const t of l.tools || []) need(TOOL[t], `${l.id}: unknown tool ${t}`); }
for (const d of COURSE) for (const k of d.items) need(resolve(k), `day ${d.day}: unknown lesson ${k}`); need(LESSONS.length >= 60, 'fewer than 60 lessons'); need(COURSE.length === 30, 'the course is not 30 days');
const man = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')); for (const i of man.icons) need(existsSync(`public/${i.src.replace(/^\.?\//, '')}`), `missing icon ${i.src}`);
let first = 0, total = 0; if (existsSync('dist')) { const walk = (d) => { for (const f of readdirSync(d)) { const p = `${d}/${f}`; if (statSync(p).isDirectory()) walk(p); else { total += statSync(p).size; if (/\.(js|css|html)$/.test(f)) first += gzipSync(readFileSync(p)).length; } } }; walk('dist'); need(existsSync('dist/sw.js'), 'dist/sw.js is missing'); need(!/(?:src|href)="\//.test(readFileSync('dist/index.html', 'utf8')), 'dist/index.html uses absolute paths'); need(first < 700e3, `code is ${Math.round(first / 1e3)} KB compressed, budget 700 KB`); need(total < 12e6, `site is ${(total / 1e6).toFixed(1)} MB, budget 12 MB`); }
if (bad.length) { console.error(bad.join('\n')); console.error(`${bad.length} problems`); process.exit(1); }
console.log(`Assets are complete: ${LESSONS.length} lessons, ${TUTORIALS.length} tutorials, ${PROJECT_ORDER.length} guided paintings, ${PRACTICE.length} drills, ${CHALLENGES.length} challenges.${first ? ` Code ${Math.round(first / 1e3)} KB compressed, whole site ${(total / 1e6).toFixed(1)} MB.` : ''}`);
