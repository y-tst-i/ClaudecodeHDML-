// サンプルB「一本の線」（recruit-light/）を撮って、1枚の一覧（sheet.png）にする。
//   npm run light:build && node scripts/shoot-light.mjs [出力フォルダ]
// intro（はじめ）/ play（遊ぶ画面）/ finale（3か所に届いたあと、街じゅうが灯っていく途中のコマ）
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'out/recruit-light/shots';
const html = await readFile('out/recruit-light/index.html');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "connect-src 'self'" }); res.end(html); });
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const VIEWS = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
const SHOTS = [['intro', '', [3]], ['play', '?at=play', [3]], ['finale', '?at=finale', [3.2, 5.5, 8, 11.5]]];
const errors = [], files = [];
for (const [vname, viewport] of Object.entries(VIEWS)) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`${vname}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('navigator.vibrate') && errors.push(`${vname}: ${m.text()}`));
  for (const [k, q, times] of SHOTS) {
    await page.goto(url + q);
    await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
    for (const T of times) {
      await page.waitForFunction((T) => window.__app.state().t > T, T, { timeout: 300000, polling: 50 });
      const f = `${out}/${vname}-${k}-${T}.png`;
      await page.screenshot({ path: f });
      files.push({ f, vname, k: `${k} ${T}s` });
      console.log('✓', vname, k, T, JSON.stringify(await page.evaluate(() => window.__app.state())));
    }
  }
  await page.close();
}
const img = async (f) => `data:image/png;base64,${(await readFile(f)).toString('base64')}`;
const cell = async (x, w) => `<figure><img src="${await img(x.f)}" style="width:${w}px"><figcaption>${x.vname} · ${x.k}</figcaption></figure>`;
const mob = files.filter((x) => x.vname === 'mobile'), desk = files.filter((x) => x.vname === 'desktop');
const sheet = `<body style="margin:0;background:#222;color:#ccc;font:12px sans-serif;padding:16px">
<div style="display:flex;gap:12px;flex-wrap:wrap">${(await Promise.all(mob.map((x) => cell(x, 234)))).join('')}</div>
<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px">${(await Promise.all(desk.map((x) => cell(x, 480)))).join('')}</div></body>
<style>figure{margin:0}figcaption{margin-top:4px}</style>`;
const p = await browser.newPage({ viewport: { width: 1980, height: 900 } });
await p.setContent(sheet); await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/sheet.png`, fullPage: true });
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of errors) console.log(' ', e); process.exitCode = 1; }
console.log('→', `${out}/sheet.png`);
