// バトンの画面を、文字やボタンを消して撮る（画像生成に添える手本用）。
//   node scripts/shoot-baton-ref.mjs <出力フォルダ>
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'out/infratec-baton/dots';
const html = await readFile('out/infratec-baton/index.html');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); });
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SHOTS = [
  ['ref_dusk', { width: 1600, height: 1000 }, 1, '', 2.5],
  ['ref_night', { width: 1600, height: 1000 }, 1, '?at=storm&skip=12', 13.6],
  ['ref_phone', { width: 390, height: 844 }, 2, '', 2.5],
  ['big_dusk', { width: 1440, height: 900 }, 2, '', 2.5],
];
for (const [name, viewport, dsf, q, T] of SHOTS) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dsf });
  await page.goto(url + q);
  await page.addStyleTag({ content: '#ui{display:none!important}' });
  await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
  await page.waitForFunction((T) => window.__app.state().t > T, T, { timeout: 300000, polling: 50 });
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('✓', name);
  await page.close();
}
await browser.close(); server.close();
