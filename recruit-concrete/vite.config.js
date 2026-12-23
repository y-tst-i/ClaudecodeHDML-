import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// npm run concrete:build → out/recruit-concrete/index.html（音も文字も込みの1ファイル）
export default defineConfig({
  root: 'recruit-concrete',
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: '../out/recruit-concrete', emptyOutDir: false, assetsInlineLimit: 100_000_000, target: 'es2022' },
});
