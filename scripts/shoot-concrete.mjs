// サンプルC「百年」（recruit-concrete/）を撮って、1枚の一覧（sheet.png）にする。
//   npm run concrete:build && node scripts/shoot-concrete.mjs [出力フォルダ]
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'out/recruit-concrete/shots';
// LOOK=gallery のように選ぶと、その見た目の書き出しを使う
const LOOK = process.env.LOOK && process.env.LOOK !== 'orange' ? `-${process.env.LOOK}` : '';
const html = await readFile(`out/recruit-concrete${LOOK}/index.html`);
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); });
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const VIEWS = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
const only = process.argv[3]?.split(',');
const SHOTS = [
  ['intro', '', 2.5], ['pour', '?at=pour', 2.5], ['compact', '?at=compact', 2.5], ['stamp', '?at=stamp', 2.5], ['steam', '?at=steam', 2.2], ['demold', '?at=demold', 2.5], ['reveal', '?at=reveal', 2.5],
  ['y2026', '?at=century&year=2026', 2.5], ['y2034', '?at=century&year=2034', 2.5], ['y2061', '?at=century&year=2061', 2.5], ['y2100', '?at=century&year=2100', 2.5], ['end', '?at=end', 4.5],
].filter(([k]) => !only || only.includes(k));
const errors = [], files = [];
for (const [vname, viewport] of Object.entries(VIEWS)) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`${vname}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('navigator.vibrate') && errors.push(`${vname}: ${m.text()}`));
  for (const [k, q, T] of SHOTS) {
    await page.goto(url + q);
    await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
    await page.waitForFunction((T) => window.__app.state().t > T, T, { timeout: 300000, polling: 50 });
    const f = `${out}/${vname}-${k}.png`;
    await page.screenshot({ path: f });
    files.push({ f, vname, k });
    console.log('✓', vname, k);
  }
  await page.close();
}
const img = async (f) => `data:image/png;base64,${(await readFile(f)).toString('base64')}`;
const cell = async (x, w) => `<figure><img src="${await img(x.f)}" style="width:${w}px"><figcaption>${x.vname} · ${x.k}</figcaption></figure>`;
const mob = files.filter((x) => x.vname === 'mobile'), desk = files.filter((x) => x.vname === 'desktop');
const sheet = `<body style="margin:0;background:#222;color:#ccc;font:12px sans-serif;padding:16px">
<div style="display:flex;gap:12px;flex-wrap:wrap">${(await Promise.all(mob.map((x) => cell(x, 180)))).join('')}</div>
<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px">${(await Promise.all(desk.map((x) => cell(x, 372)))).join('')}</div></body>
<style>figure{margin:0}figcaption{margin-top:4px}</style>`;
const p = await browser.newPage({ viewport: { width: 1980, height: 900 } });
await p.setContent(sheet); await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/sheet.png`, fullPage: true });
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of errors) console.log(' ', e); process.exitCode = 1; }
console.log('→', `${out}/sheet.png`);
