/* global B */
// Paints every reference picture with the app's own engine, so no artwork is imported.
// Usage: node scripts/bake-references.mjs [--shard 1/4] [ids...]
import { open } from './browser.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2), si = args.indexOf('--shard'), [k, n] = si >= 0 ? args[si + 1].split('/').map(Number) : [1, 1], ids = args.filter((a, i) => i !== si && i !== si + 1); mkdirSync('public/references', { recursive: true });
const { page, errors, close } = await open({ path: '/tests/browser/bench.html' }); await page.waitForFunction('window.ready');
const jobs = await page.evaluate(async () => { const { scenes } = await import('/src/academy/scenes.js'), { LESSONS } = await import('/src/academy/lessons/program-b.js'); return [...Object.keys(scenes), ...LESSONS.map((l) => l.id)]; });
const mine = ids.length ? ids : jobs.filter((_, i) => i % n === k - 1);
for (const id of mine) {
  const t = Date.now(), out = await page.evaluate(async (id) => {
    const { scenes, sceneScript } = await import('/src/academy/scenes.js'), { LESSONS } = await import('/src/academy/lessons/program-b.js'), S = scenes[id], L = LESSONS.find((l) => l.id === id), a = S?.aspect || L.aspect || 4 / 3, w = a >= 1 ? 704 : 528, h = Math.round(w / a);
    const p = new B.Painting(B.e, { w, h, ground: '#f3ead8', relief: 0.8 }), r = new B.ScriptRunner(B.e, p), files = {}, shot = async (name) => { document.body.innerHTML = ''; const o = await B.show(p), c = document.createElement('canvas'), q = name.includes('-') || L ? 0.8 : 1; c.width = Math.round(w * q); c.height = Math.round(h * q); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, c.width, c.height); files[name] = c.toDataURL('image/webp', 0.8); };
    if (S) { for (let i = 0; i < S.stages.length; i++) { r.setScript([...(i ? [{ t: 'dry' }] : []), ...S.stages[i].cmds]); r.runInstant(); await shot(`${id}-${i + 1}`); } await shot(id); } else { r.setScript(L.demo[1]); r.runInstant(); await shot(id); } void sceneScript; p.dispose(); r.dispose(); return files;
  }, id);
  for (const [f, d] of Object.entries(out)) writeFileSync(`public/references/${f}.webp`, Buffer.from(d.split(',')[1], 'base64')); console.log(id, `${Object.keys(out).length} files, ${Date.now() - t} ms`);
}
const bad = [...new Set(errors.filter((e) => !/404/.test(e)))]; if (bad.length) console.log(bad.join('\n').slice(0, 2000)); await close(); process.exit(bad.length ? 1 : 0);
