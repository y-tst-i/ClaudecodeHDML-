import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// npm run under:build → out/recruit-under/index.html（1つのHTMLにまとめる）
export default defineConfig({
  root: 'recruit-under',
  base: './',
  plugins: [viteSingleFile()],
  server: { port: 5180 },
  build: { outDir: '../out/recruit-under', emptyOutDir: false, assetsInlineLimit: 100_000_000, target: 'es2022' },
});
