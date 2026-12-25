// バトンの2つの版（前・後）を、同じ時刻・同じカメラで撮って並べる。
//   node scripts/shoot-baton-compare.mjs <前のhtml> <後のhtml> <出力フォルダ>
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const [before, after, out] = process.argv.slice(2);
const pages = { '/before': await readFile(before), '/after': await readFile(after) };
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(pages[req.url.split('?')[0]] ?? ''); });
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const VIEWS = {
  pc: { viewport: { width: 1440, height: 900 }, close: { x: 600, y: 240, width: 600, height: 375 } },
  phone: { viewport: { width: 390, height: 844 }, close: { x: 60, y: 300, width: 200, height: 260 } },
};
for (const [v, { viewport, close }] of Object.entries(VIEWS)) for (const ver of ['before', 'after']) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => { console.log('⚠', v, ver, e.message); process.exitCode = 1; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) console.log('⚠', v, ver, m.text().slice(0, 300)); });
  // 時計を止めて、2つの版で同じ瞬間を撮る
  await page.addInitScript(() => { window.__ms = 1000; performance.now = () => window.__ms; });
  const shoot = async (name, q, ms, clip) => {
    await page.goto(`${url}/${ver}${q}`); await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
    await page.addStyleTag({ content: '#ui{display:none!important}' });
    await page.evaluate((ms) => { window.__ms = ms; }, ms);
    await page.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 3 ? r() : requestAnimationFrame(f)); f(); }));
    await page.screenshot({ path: `${out}/${v}-${name}-${ver}.png` });
    if (clip) await page.screenshot({ path: `${out}/${v}-close-${ver}.png`, clip });
  };
  await shoot('dusk', '', 3000, close);
  await shoot('storm', '?at=storm&skip=12', 2600);
  console.log('✓', v, ver);
  await page.close();
}
await browser.close(); server.close();
