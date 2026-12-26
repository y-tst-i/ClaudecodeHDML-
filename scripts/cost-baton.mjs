// 使い方：node scripts/cost-baton.mjs [HTMLのパス] [key,key,...]
// バトンの各場面の「1コマを描く時間」と「描く回数」を測る（スマホの大きさ、CPUで描くので実機より遅い。前後をくらべるための数字）
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
import { SHOTS } from './baton-shots.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const file = pathToFileURL(resolve(process.argv[2] ?? 'out/infratec-baton/index.html')).href, keys = (process.argv[3] ?? 'crack,se1,mixq,devask,eiq,deling,dsask,pmask,looksee,qchold,finpull,finv').split(',');
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const k of keys) {   // 1つずつ測る（同時に走らせると、数字がくるう）
  const [, q] = SHOTS.find((s) => s[0] === k), p = await b.newPage({ viewport: { width: 390, height: 664 } });
  await p.addInitScript(() => {
    window.__hq = true; const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { const c = get.call(this, t, ...r); if (/webgl/.test(t)) window.__gl = c; return c; };
    window.__ms = []; const raf = window.requestAnimationFrame.bind(window), px = new Uint8Array(4); window.requestAnimationFrame = (f) => raf((at) => { const n = window.__app?.info.render.frame ?? 0, s = performance.now(); f(at); if ((window.__app?.info.render.frame ?? 0) > n) { __gl.readPixels(0, 0, 1, 1, __gl.RGBA, __gl.UNSIGNED_BYTE, px); __ms.push(performance.now() - s); } });
  });
  await p.goto(file + q); await p.waitForFunction(() => window.__ms.length > 6, null, { timeout: 30000 }); await p.evaluate(() => { window.__ms.length = 0; }); await p.waitForFunction(() => window.__ms.length > 24, null, { timeout: 30000 });
  const r = await p.evaluate(() => { const m = [...window.__ms].sort((x, y) => x - y); return { ms: m[m.length >> 1], calls: window.__app.info.render.calls, tri: window.__app.info.render.triangles }; });
  console.log(k.padEnd(9), r.ms.toFixed(0).padStart(4), 'ms', String(r.calls).padStart(4), '回', String(Math.round(r.tri / 1000)).padStart(4), '千面'); await p.close();
}
await b.close();
