// Shared helper: serve the project with Vite and open it in headless Chromium.
import { createServer, preview } from 'vite';
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
export async function open({ built = false, path = '/', width = 1280, height = 800, hasTouch = false } = {}) {
  const server = built ? await preview({ preview: { port: 0 }, logLevel: 'error' }) : await (await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' })).listen();
  const url = (server.resolvedUrls.local[0]).replace(/\/$/, '');
  const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height }, hasTouch }); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url + path); page.setDefaultTimeout(180000);
  let up = true; const stop = async () => { if (!up) return; up = false; server.httpServer?.closeAllConnections?.(); await (server.close ? server.close() : new Promise((r) => server.httpServer.close(r))); };
  return { page, errors, url, stop, close: async () => { await browser.close(); await stop(); } };
}
