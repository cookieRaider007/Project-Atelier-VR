// Writes dist/sw.js with a list of the built files, so the app opens offline after the first visit.
import { readdirSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const files = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = `${d}/${f}`; if (statSync(p).isDirectory()) walk(p); else files.push(p.slice(5)); } }; walk('dist');
const list = files.filter((f) => f !== 'sw.js' && !f.endsWith('.map')).sort(), core = list.filter((f) => !f.startsWith('references/')), pics = list.filter((f) => f.startsWith('references/')), h = createHash('sha256'); for (const f of list) h.update(f).update(readFileSync(`dist/${f}`)); const v = h.digest('hex').slice(0, 12);
writeFileSync('dist/sw.js', `const V='atelier-${v}',CORE=${JSON.stringify(['./', ...core])},PICS=${JSON.stringify(pics)};
self.addEventListener('install',(e)=>{e.waitUntil(caches.open(V).then((c)=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',(e)=>{e.waitUntil((async()=>{const old=(await caches.keys()).filter((k)=>k.startsWith('atelier-')&&k!==V);for(const k of old)await caches.delete(k);await self.clients.claim();if(old.length)for(const c of await self.clients.matchAll())c.postMessage('updated');const c=await caches.open(V);for(const p of PICS){try{if(!(await c.match(p)))await c.add(p);}catch{}}})());});
self.addEventListener('fetch',(e)=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
 if(r.mode==='navigate'){e.respondWith(fetch(r).then((x)=>{if(x.ok){const y=x.clone();caches.open(V).then((c)=>c.put('./',y));}return x;}).catch(()=>caches.match('./').then((x)=>x||caches.match('index.html'))));return;}
 e.respondWith(caches.match(r,{ignoreSearch:true,ignoreVary:true}).then((x)=>x||fetch(r).then((y)=>{if(y.ok){const z=y.clone();caches.open(V).then((c)=>c.put(r,z));}return y;})));});
`); console.log(`sw.js: ${core.length} core files, ${pics.length} pictures, version ${v}`);
