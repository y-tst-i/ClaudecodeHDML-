import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// npm run concrete:build            → out/recruit-concrete/index.html（オレンジ）
// LOOK=gallery npm run concrete:build → out/recruit-concrete-gallery/index.html（打ち放し）
// 見た目は src/looks.js。blueprint（設計図）・riso（リソグラフ）も同じように書き出す
const look = process.env.LOOK || 'orange';
export default defineConfig({
  root: 'recruit-concrete',
  base: './',
  define: { __LOOK__: JSON.stringify(look) },
  plugins: [viteSingleFile()],
  build: { outDir: look === 'orange' ? '../out/recruit-concrete' : `../out/recruit-concrete-${look}`, emptyOutDir: false, assetsInlineLimit: 100_000_000, target: 'es2022' },
});
