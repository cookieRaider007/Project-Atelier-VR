import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));
// base './' keeps every URL relative, so the build works in any sub-directory (GitHub Pages) or at a domain root.
export default defineConfig({
  base: process.env.ATELIER_BASE || './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, sourcemap: false,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } } },
  test: { include: ['tests/unit/**/*.test.js'] }
});
