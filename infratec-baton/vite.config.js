import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// npm run baton:build → out/infratec-baton/index.html（1つのHTMLにまとめる）
export default defineConfig({
  root: 'infratec-baton',
  base: './',
  plugins: [viteSingleFile()],
  server: { port: 5190 },
  build: { outDir: '../out/infratec-baton', emptyOutDir: false, assetsInlineLimit: 100_000_000, target: 'es2022' },
});
