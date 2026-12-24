import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// npm run tap:build → out/recruit-tap/index.html（1つのHTMLにまとめる）
export default defineConfig({
  root: 'recruit-tap',
  base: './',
  plugins: [viteSingleFile()],
  server: { port: 5181 },
  build: { outDir: '../out/recruit-tap', emptyOutDir: false, assetsInlineLimit: 100_000_000, target: 'es2022' },
});
