import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// npm run light:build → out/recruit-light/index.html（音も文字も込みの1ファイル）
export default defineConfig({
  root: 'recruit-light',
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: '../out/recruit-light', emptyOutDir: false, assetsInlineLimit: 100_000_000, target: 'es2022' },
});
