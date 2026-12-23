// サンプルC「百年」の通しテスト：はじめから、本当にマウスで操作して最後の画面まで進める。
//   npm run concrete:build && node scripts/smoke-concrete.mjs
// 長押しで流し込む → 画面をこすって締め固める → 名前を入れる → 型枠を上へ引き抜く → 埋める → 左右になぞって2126年へ
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const out = `out/recruit-concrete${process.env.LOOK && process.env.LOOK !== 'orange' ? `-${process.env.LOOK}` : ''}/smoke`;
// LOOK=gallery のように選ぶと、その見た目の書き出しを使う
const LOOK = process.env.LOOK && process.env.LOOK !== 'orange' ? `-${process.env.LOOK}` : '';
const html = await readFile(`out/recruit-concrete${LOOK}/index.html`);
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
const mode = (m, ms = 300000) => page.waitForFunction((m) => window.__app.state().mode === m, m, { timeout: ms, polling: 100 });
const after = async (sec) => { const t0 = (await st()).t; await page.waitForFunction((s) => window.__app.state().t > s, t0 + sec, { timeout: 300000, polling: 100 }); };
let n = 0; const snap = async (name) => page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` });

await after(1.5); await snap('intro');
await page.click('#startSound');
await mode('pour'); await after(2.2);
// 長押しで流し込む
await page.mouse.move(195, 600); await page.mouse.down();
await after(2.0); await snap('pouring');
await mode('compact'); await page.mouse.up();
await after(2.0); await snap('compact');
// こする：速く左右に
let k = 0;
while ((await st()).mode === 'compact') {
  await page.mouse.move(195, 600); await page.mouse.down();
  for (let i = 0; i < 12; i++) await page.mouse.move(i % 2 ? 80 : 310, 560 + (i % 3) * 30);
  await page.mouse.up();
  if (++k === 3) await snap('rubbing');
  if (k > 400) throw new Error('締固めが終わらない');
}
await mode('stamp'); await page.waitForSelector('#stampPanel.on'); await after(0.6); await snap('stamp-form');
await page.fill('#name', 'さえき');
await page.click('#stampForm button');
await after(1.5); await snap('stamped');
await mode('steam'); await after(2.0); await snap('steam');
await mode('demold'); await after(1.6); await snap('demold');
// 型枠を上へ引き抜く
await page.mouse.move(195, 700); await page.mouse.down();
for (let i = 1; i <= 20; i++) await page.mouse.move(195, 700 - i * 22);
await snap('lifting');
await page.mouse.up();
await mode('reveal'); await page.waitForSelector('#reveal.on'); await after(1.0); await snap('reveal');
await page.click('#toSite');
await mode('install'); await after(2.6); await snap('install-drop');
await after(2.6); await snap('install-fill');
await mode('century'); await after(2.6); await snap('century');
// 左右になぞって100年
const drag = async (dx) => { await page.mouse.move(60, 500); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(60 + dx * i / 10, 500); await page.mouse.up(); await after(0.3); };
const shots = { 2034: 'typhoon', 2061: 'quake', 2093: 'renew' };
while ((await st()).year < 2126) {
  await drag(80);
  const y = (await st()).year;
  for (const [yy, name] of Object.entries(shots)) if (Math.abs(y - yy) < 2) { await snap(`y${Math.floor(y)}-${name}`); delete shots[yy]; }
}
await mode('end'); await after(3.0); await snap('end');
const s = await st();
console.log(JSON.stringify(s));
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of errors) console.log(' ', e); process.exit(1); }
console.log('smoke OK');
