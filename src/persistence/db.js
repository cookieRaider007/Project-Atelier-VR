// Promise wrapper over IndexedDB. All project writes go through single transactions, so an
// interrupted save leaves the previous version intact.
const NAME = 'atelier-vr', VERSION = 1; let dbp = null;
export function openDb() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => { const d = r.result; for (const s of ['projects', 'backups']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); for (const s of ['tiles', 'kv']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); }; r.onerror = () => { dbp = null; rej(r.error); };
  }); return dbp;
}
export async function tx(stores, mode, fn) {
  const d = await openDb(); return new Promise((res, rej) => { const t = d.transaction(stores, mode, { durability: 'strict' }); let out; t.oncomplete = () => res(out?.result !== undefined || out instanceof IDBRequest ? out.result : out); t.onerror = t.onabort = () => rej(t.error || new Error('Storage write was interrupted')); out = fn(...stores.map((s) => t.objectStore(s))); });
}
export const kvGet = (k) => tx(['kv'], 'readonly', (s) => s.get(k));
export const kvSet = (k, v) => tx(['kv'], 'readwrite', (s) => s.put(v, k));
export async function pipe(bytes, S) { const w = new Blob([bytes]).stream().pipeThrough(S); return new Uint8Array(await new Response(w).arrayBuffer()); }
export const deflate = (b) => pipe(b, new CompressionStream('deflate-raw'));
export const inflate = (b) => pipe(b, new DecompressionStream('deflate-raw'));
