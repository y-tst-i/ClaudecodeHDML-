// 試作D「見えない街」を、マウスで最初から最後まで通して動かす。
//   npm run under:build && node scripts/smoke-under.mjs
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const html = await readFile('out/recruit-under/index.html');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); });
await new Promise((r) => server.listen(0, r));
const out = 'out/recruit-under/smoke';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().includes('navigator.vibrate') && errors.push(m.text()));
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
const st = () => page.evaluate(() => window.__app.state());
const after = async (sec) => { const t0 = (await st()).t; await page.waitForFunction((s) => window.__app.state().t > s, t0 + sec, { timeout: 300000, polling: 100 }); };
let n = 0; const snap = async (name) => page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` });

await after(1.5); await snap('intro');
await page.click('#startSound');
await after(2.0); await snap('open');
// 地面の点 (x, z) へ、マウスを押したままなぞって動かす
const goTo = async (x, z) => {
  const s = await page.evaluate(([x, z]) => window.__app.toScreen(x, z), [x, z]);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) { const p = await page.evaluate(() => window.__app.state().lens); const a = await page.evaluate(([x, z]) => window.__app.toScreen(x, z), [p.x, p.z]); await page.mouse.move(a.x + (s.x - a.x) * i / 8, a.y + (s.y - a.y) * i / 8); }
  await page.mouse.move(s.x, s.y); await page.mouse.up();
};
const spots = [['manhole', -4.6, 6], ['culvert', 0, -10], ['wall', 3.6, -10.3], ['tank', -4.6, 9.6]];
const s0 = await page.evaluate(() => window.__app.toScreen(0, 3.2)); await page.mouse.move(s0.x, s0.y);
for (const [name, x, z] of spots) { await goTo(x, z); await after(1.2); await snap(name); }
const f = (await st()).found;
if (f < 6) throw new Error(`見つけた数が足りない：${f}`);
await page.waitForFunction(() => window.__app.state().mode === 'finale', null, { timeout: 120000, polling: 100 });
await after(3.0); await snap('finale');
await page.waitForFunction(() => window.__app.state().mode === 'end', null, { timeout: 120000, polling: 100 });
await after(1.5); await snap('end');
console.log(JSON.stringify(await st()));
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of errors) console.log(' ', e); process.exit(1); }
console.log('smoke OK');
