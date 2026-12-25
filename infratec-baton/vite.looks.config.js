import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// テイストの見比べ用（社内用）。npx vite build --config infratec-baton/vite.looks.config.js → out/infratec-baton-looks/looks.html
export default defineConfig({
  root: 'infratec-baton',
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: '../out/infratec-baton-looks', emptyOutDir: true, assetsInlineLimit: 100_000_000, target: 'es2022', rollupOptions: { input: 'infratec-baton/looks.html' } },
});
