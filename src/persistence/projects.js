import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { tx, deflate, inflate } from './db.js';
import { TILE } from '../painting/engine.js';
import { Painting, newId, groundOf, GROUNDS } from '../canvas/painting.js';

export const SCHEMA = 2;
/** Bring any older project record up to the current schema. Add a step here when the format changes. */
export function migrate(p) {
  const o = { ...p }; if (!o.schema) o.schema = 1;
  if (o.schema === 1) { o.collection ??= ''; o.frame ??= 'natural'; o.favorite ??= false; o.minutes ??= 0; o.layers = (o.layers || []).map((l) => ({ blend: 0, locked: false, visible: true, opacity: 1, ...l })); o.schema = 2; }
  if (o.schema > SCHEMA) throw new Error('This painting was saved by a newer version of Atelier VR. Reload the app to update it.');
  return o;
}
export const listProjects = async () => (await tx(['projects'], 'readonly', (s) => s.getAll())).map(migrate).sort((a, b) => b.modified - a.modified);
export const getProject = async (id) => { const p = await tx(['projects'], 'readonly', (s) => s.get(id)); return p && migrate(p); };
const refs = (p) => new Set(p ? [...p.layers, ...(p.palette ? [p.palette] : [])].flatMap((l) => Object.values(l.tiles)) : []);

export const newMeta = (o = {}) => ({ id: newId(), schema: SCHEMA, name: 'Untitled painting', created: Date.now(), modified: Date.now(), w: 2048, h: 1536, phys: 0.62, material: 'linen', ground: GROUNDS.white, shape: 'rect', layers: [], activeIndex: 0, palette: null, thumb: null, frame: 'natural', collection: '', favorite: false, minutes: 0, lesson: null, log: [], reference: null, ...o });

/** Reads the changed tiles back a few at a time and compresses them off the main thread. */
async function collect(engine, painting, layers, prev, budget) {
  const dirty = [...painting.saveDirty]; painting.saveDirty.clear(); const writes = new Map(), manifests = new Map(layers.map((l) => [l.id, { ...(prev.get(l.id) || {}) }]));
  try {
    for (let i = 0; i < dirty.length; i += budget) await Promise.all(dirty.slice(i, i + budget).map(async (k) => {
      const [id, x, y] = k.split('/'), l = layers.find((q) => q.id === id); if (!l) return; engine.begin(); const raw = await engine.packTile(l.surface, +x, +y);
      let any = false; for (let j = 0; j < raw.length && !any; j += 1) any = raw[j] !== 0; if (!any) { delete manifests.get(id)[`${x}/${y}`]; return; }
      const key = newId(); writes.set(key, await deflate(raw)); manifests.get(id)[`${x}/${y}`] = key;
    }));
  } catch (e) { dirty.forEach((k) => painting.saveDirty.add(k)); throw e; }
  return { writes, manifests, dirty };
}
export async function saveProject(engine, meta, painting, palette, thumb, budget = 4) {
  const old = await getProject(meta.id), maps = new Map((old?.layers || []).map((l) => [l.id, l.tiles])), A = await collect(engine, painting, [...painting.layers], maps, budget);
  const pl = palette.layers[0], B = await collect(engine, palette, [pl], new Map(old?.palette ? [[pl.id, old.palette.id === pl.id ? old.palette.tiles : {}]] : []), budget);
  const rec = { ...meta, modified: Date.now(), w: painting.w, h: painting.h, material: painting.materialId, ground: painting.ground, activeIndex: painting.activeIndex, thumb: thumb || old?.thumb || null, layers: painting.layers.map((l) => ({ id: l.id, name: l.name, opacity: l.opacity, visible: l.visible, locked: l.locked, blend: l.blend, ground: l.ground, tiles: A.manifests.get(l.id) || {} })), palette: { id: pl.id, tiles: B.manifests.get(pl.id) } };
  try {
    await tx(['projects', 'backups', 'tiles'], 'readwrite', (P, K, T) => {
      for (const w of [A.writes, B.writes]) for (const [k, v] of w) T.put(v, k); P.put(rec); if (!old) return;
      const rq = K.get(meta.id); rq.onsuccess = () => { const keep = new Set([...refs(rec), ...refs(old)]); for (const k of refs(rq.result)) if (!keep.has(k)) T.delete(k); K.put(old); };
    });
  } catch (e) { A.dirty.forEach((k) => painting.saveDirty.add(k)); B.dirty.forEach((k) => palette.saveDirty.add(k)); throw e; }
  Object.assign(meta, { modified: rec.modified, thumb: rec.thumb }); return { tiles: A.writes.size + B.writes.size, bytes: [...A.writes.values(), ...B.writes.values()].reduce((s, b) => s + b.length, 0) };
}
const getTiles = async (keys) => { const out = new Map(); if (keys.length) await tx(['tiles'], 'readonly', (T) => { keys.forEach((k) => { const r = T.get(k); r.onsuccess = () => out.set(k, r.result); }); }); return out; };
async function fill(engine, surface, tiles, missing) { const store = await getTiles(Object.values(tiles)); for (const [pos, key] of Object.entries(tiles)) { const z = store.get(key); if (!z) { missing.push(key); continue; } const raw = await inflate(z), [x, y] = pos.split('/').map(Number); if (x * TILE < surface.w && y * TILE < surface.h) { engine.begin(); engine.unpackTile(surface, x, y, raw); } } }
/** Build a live Painting from a stored record. Falls back to the previous save if tiles are missing. */
export async function loadProject(engine, id, { undoMB, palette } = {}) {
  let rec = await getProject(id); if (!rec) throw new Error('That painting could not be found.');
  const build = async (r) => { const p = new Painting(engine, { w: r.w, h: r.h, material: r.material, ground: r.ground, undoMB, layers: [] }), missing = []; try { for (const l of r.layers) { const L = p.makeLayer(l.name, l.ground || groundOf(r.ground)); Object.assign(L, { id: l.id, opacity: l.opacity, visible: l.visible, locked: l.locked, blend: l.blend }); p.layers.push(L); await fill(engine, L.surface, l.tiles, missing); } } catch (e) { p.dispose(); throw e; } p.activeIndex = Math.min(r.activeIndex || 0, p.layers.length - 1); p.shape = r.shape; return { p, missing }; };
  let { p, missing } = await build(rec), recovered = false;
  if (missing.length) { const b = await tx(['backups'], 'readonly', (s) => s.get(id)); if (b) { p.dispose(); rec = migrate(b); ({ p } = await build(rec)); recovered = true; } }
  if (palette) { palette.clearLayer(); palette.layers[0].id = rec.palette?.id || newId(); if (rec.palette) await fill(engine, palette.layers[0].surface, rec.palette.tiles, []); palette.saveDirty.clear(); palette.dirty = [0, 0, palette.w, palette.h]; }
  return { painting: p, meta: rec, recovered };
}
export async function updateMeta(id, patch) { const p = await getProject(id); if (p) await tx(['projects'], 'readwrite', (s) => s.put({ ...p, ...patch })); }
export async function deleteProject(id) { const p = await getProject(id), b = await tx(['backups'], 'readonly', (s) => s.get(id)); await tx(['projects', 'backups', 'tiles'], 'readwrite', (P, K, T) => { P.delete(id); K.delete(id); for (const k of [...refs(p), ...refs(b)]) T.delete(k); }); }
const rekey = async (p, tilesByKey, patch) => { const map = new Map(); const q = structuredClone({ ...p, thumb: null }); q.thumb = p.thumb; q.id = newId(); for (const l of [...q.layers, ...(q.palette ? [q.palette] : [])]) { for (const [pos, k] of Object.entries(l.tiles)) { if (!map.has(k)) map.set(k, newId()); l.tiles[pos] = map.get(k); } } Object.assign(q, patch); await tx(['projects', 'tiles'], 'readwrite', (P, T) => { for (const [a, b] of map) if (tilesByKey.get(a)) T.put(tilesByKey.get(a), b); P.put(q); }); return q.id; };
export async function duplicateProject(id) { const p = await getProject(id); return rekey(p, await getTiles([...refs(p)]), { name: `${p.name} copy`, created: Date.now(), modified: Date.now() }); }
/** .atelier archive: a zip with project.json, compressed tiles and a thumbnail. Works on any device. */
export async function exportArchive(id) {
  const p = await getProject(id), t = await getTiles([...refs(p)]), files = {}, thumb = p.thumb ? new Uint8Array(await p.thumb.arrayBuffer()) : null; for (const [k, v] of t) files[`tiles/${k}`] = [v, { level: 0 }]; if (thumb) files['thumb.jpg'] = [thumb, { level: 0 }];
  files['project.json'] = strToU8(JSON.stringify({ app: 'Atelier VR', project: { ...p, thumb: null } })); return new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' });
}
export async function importArchive(blob) {
  let f; try { f = unzipSync(new Uint8Array(await blob.arrayBuffer())); } catch { throw new Error('This file is not an Atelier VR project.'); }
  if (!f['project.json']) throw new Error('This file is not an Atelier VR project.'); const { project } = JSON.parse(strFromU8(f['project.json'])), p = migrate(project); if (!Array.isArray(p.layers) || !(p.w > 0 && p.w <= 8192 && p.h > 0 && p.h <= 8192)) throw new Error('This project file is damaged.');
  const t = new Map(Object.entries(f).filter(([k]) => k.startsWith('tiles/')).map(([k, v]) => [k.slice(6), v])); if (f['thumb.jpg']) p.thumb = new Blob([f['thumb.jpg']], { type: 'image/jpeg' }); return rekey(p, t, { modified: Date.now() });
}
export async function storageInfo() { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0, persistent: await navigator.storage.persisted() }; } catch { return { used: 0, quota: 0, persistent: false }; } }
