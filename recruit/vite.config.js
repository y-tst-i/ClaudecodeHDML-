import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// npm run recruit:build → out/recruit/index.html（音も文字も込みの1ファイル）
export default defineConfig({
  root: 'recruit',
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: '../out/recruit', emptyOutDir: false, assetsInlineLimit: 100_000_000, target: 'es2022' },
});
