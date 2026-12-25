// テイストの見比べ（社内用）を撮って、1枚に並べる。
//   npx vite build --config infratec-baton/vite.looks.config.js && node scripts/shoot-looks.mjs [t]
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const t = process.argv[2] ?? '11';
const out = 'out/infratec-baton-looks';
const html = await readFile(`${out}/looks.html`);
const server = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); });
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const LOOKS = [['base', '今（採用サイト寄せ）'], ['model', '模型を撮った写真風'], ['night', '夜のドラマ'], ['anime', 'アニメの背景風']];
const VIEWS = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
const errors = [], files = [];
await mkdir(out, { recursive: true });
for (const [v, viewport] of Object.entries(VIEWS)) for (const [look, label] of LOOKS) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(`${look}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${look}: ${m.text()}`));
  await page.goto(`http://localhost:${server.address().port}/?look=${look}&t=${t}`);
  await page.waitForFunction(() => window.__done, null, { timeout: 300000 });
  await page.waitForTimeout(300);
  const f = `${out}/${v}-${look}.png`; await page.screenshot({ path: f }); files.push({ f, v, look, label });
  console.log('✓', v, look); await page.close();
}
const img = async (f) => `data:image/png;base64,${(await readFile(f)).toString('base64')}`;
const cell = async (x, w) => `<figure><img src="${await img(x.f)}" style="width:${w}px"><figcaption>${x.label}</figcaption></figure>`;
const row = async (v, w) => (await Promise.all(files.filter((x) => x.v === v).map((x) => cell(x, w)))).join('');
const sheet = `<body style="margin:0;background:#fff;color:#000;font:700 16px 'Noto Sans JP',sans-serif;padding:32px">
<div style="display:flex;gap:24px">${await row('mobile', 300)}</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:32px;width:1272px">${await row('desktop', 624)}</div></body>
<style>figure{margin:0}figcaption{margin-top:8px}img{display:block;border:1px solid #ddd}</style>`;
const p = await browser.newPage({ viewport: { width: 1336, height: 900 } });
await p.setContent(sheet); await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/sheet.png`, fullPage: true });
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of errors) console.log(' ', e); process.exitCode = 1; }
console.log('→', `${out}/sheet.png`);
