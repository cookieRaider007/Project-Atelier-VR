import './ui/styles.css';
import { App } from './core/app.js';
const $ = (id) => document.getElementById(id), boot = $('boot'), msg = (t, e) => { boot.querySelector('p').textContent = t; boot.classList.toggle('error', !!e); };
const file = document.createElement('input'); file.type = 'file'; file.hidden = true; document.body.append(file);
const dom = { canvas: $('view'), panel: $('panel'), bar: $('bar'), toast: $('toast'), sub: $('sub'), tip: $('tip'), fps: $('fps'), file: (accept, cb) => { file.accept = accept; file.value = ''; file.onchange = () => { if (file.files[0]) cb(file.files[0]); }; file.click(); } };
const q = new URLSearchParams(location.search), get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
// Two starts in a row that never became healthy lead to Safe Mode instead of a third crash.
const tries = (get('atelier.boot') || 0) + 1; put('atelier.boot', tries); const safe = q.has('safe') || tries > 2;
async function go() {
  try {
    const app = new App(dom, { safe }); window.atelier = app; if (innerWidth <= 820) { dom.panel.hidden = true; } app.showPanel(innerWidth > 820);
    await app.start((t) => msg(t)); app.xr.support().then(() => app.nav.refresh()); navigator.xr?.addEventListener?.('devicechange', () => app.xr.support().then(() => app.nav.refresh())); boot.classList.add('gone'); setTimeout(() => boot.remove(), 600); if (innerWidth <= 820) app.showPanel(true); document.body.dataset.ready = '1';
    if (get('atelier.recovered')) { put('atelier.recovered', 0); app.toast('The graphics system was reset. Your painting was restored from its last save.', 7000); } else if (safe) app.toast('Safe Mode: simple room and light graphics. Turn it off in Settings, Quality.', 7000);
    navigator.serviceWorker?.addEventListener?.('message', (e) => { if (e.data === 'updated') app.toast('A new version is ready. It loads the next time you open the app.', 6000); });
  } catch (e) { console.error(e); msg(/WebGL|context|floating/i.test(e.message || '') ? 'This browser or device cannot run the paint engine. Try the latest Chrome, Edge or Meta Quest Browser with hardware acceleration on.' : `Atelier VR could not start: ${e.message}`, true); const b = document.createElement('a'); b.href = '?safe=1'; b.textContent = 'Try Safe Mode'; boot.append(b); }
}
go();
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
