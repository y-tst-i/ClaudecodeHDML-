// サンプルB「一本の線」の通しテスト：はじめから、本当にマウスで電線を引いて3か所に届け、最後の画面まで進める。
//   npm run light:build && node scripts/smoke-light.mjs
// 途中のコマを out/recruit-light/smoke/ に残す。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const out = 'out/recruit-light/smoke';
const html = await readFile('out/recruit-light/index.html');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); });
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().includes('navigator.vibrate') && errors.push(m.text()));
await mkdir(out, { recursive: true });
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
const st = () => page.evaluate(() => window.__app.state());
const wait = (fn, arg, ms = 240000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 });
let n = 0; const snap = async (name) => page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` });

await snap('intro');
await page.click('#startSound');
await wait(() => window.__app.state().camSettled && window.__app.state().mode === 'play');
await snap('play');

// 暗い所から引こうとすると、引けない
{
  const p = await page.evaluate(() => window.__app.screenOf(10, 10));
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up();
  if ((await st()).lines !== 0) throw new Error('暗い所から線が引けてしまった');
}
// 線を引く：世界の点を順に画面の点にしてなぞる
async function draw(pts, name) {
  const scr = await page.evaluate((pts) => pts.map(([x, z]) => window.__app.screenOf(x, z)), pts);
  await page.mouse.move(scr[0].x, scr[0].y); await page.mouse.down();
  for (let k = 1; k < scr.length; k++) {
    const a = scr[k - 1], b = scr[k];
    for (let s = 1; s <= 8; s++) await page.mouse.move(a.x + (b.x - a.x) * s / 8, a.y + (b.y - a.y) * s / 8);
  }
  if (name) await snap(name);
  await page.mouse.up();
  const before = (await st()).lines;
  return before;
}
const ROUTES = [
  [[[0.5, -0.5], [-4, -3.5], [-8.5, -6.2]], [[-8.3, -6.1], [-10.5, -7.6], [-11.5, -8.5]]],
  [[[0.6, 0], [5, -2], [10.5, -4.5]], [[10.3, -4.4], [13.5, -5.5]]],
  [[[0, 0.6], [1.5, 5.5], [2.8, 10.5]], [[2.8, 10.3], [3.5, 14.5]]],
];
for (const [k, legs] of ROUTES.entries()) {
  for (const [li, leg] of legs.entries()) {
    await draw(leg, k === 0 && li === 0 ? 'drawing' : null);
    // 電気が線の先まで届き、まわりが灯るまで待つ
    await wait((s) => window.__app.state().t > s + 2.2, (await st()).t);
    if (k === 0 && li === 0) await snap('first-line');
  }
  await wait((k) => window.__app.state().reached > k, k);
  await snap(`reached-${k + 1}`);
}
await wait(() => window.__app.state().mode === 'finale');
for (const dt of [1.5, 3.5, 6]) { await wait((s) => window.__app.state().t > s, (await st()).t + (dt === 1.5 ? 1.5 : 2.2)); await snap(`finale-${dt}`); }
await wait(() => window.__app.state().mode === 'end');
await page.waitForTimeout(1500);
await snap('end');
const s = await st();
console.log(JSON.stringify(s));
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of errors) console.log(' ', e); process.exit(1); }
if (s.reached !== 3 || s.lit !== s.total) { console.log('✗ 街が灯りきっていない'); process.exit(1); }
console.log('smoke OK');
