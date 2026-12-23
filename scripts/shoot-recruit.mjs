// 採用の体験型サイト（recruit/）の各段階を撮って、1枚の一覧（sheet.png）にする。
//   npm run recruit:build && node scripts/shoot-recruit.mjs [出力フォルダ] [段階...]
// 段階：intro vision build connect support people questions card（?at= で手前まで済ませた状態から撮る）
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'out/recruit/shots';
const keys = process.argv.slice(3).length ? process.argv.slice(3) : ['intro', 'vision', 'build', 'connect', 'support', 'people', 'questions', 'card'];
const html = await readFile('out/recruit/index.html');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "connect-src 'self'" }); res.end(html); });
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const VIEWS = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
const errors = [];
const files = [];
for (const [vname, viewport] of Object.entries(VIEWS)) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`${vname}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${vname}: ${m.text()}`));
  for (const k of keys) {
    await page.goto(k === 'intro' ? url : `${url}?at=${k}`);
    await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
    await page.waitForFunction(() => window.__app.state().camSettled && window.__app.state().t > 2.6, null, { timeout: 180000, polling: 250 });
    if (k === 'vision') await page.waitForTimeout(200);
    if (k === 'card') await page.waitForFunction(() => window.__app.state().cardReady, null, { timeout: 180000, polling: 250 });
    await page.waitForTimeout(700);
    const f = `${out}/${vname}-${k}.png`;
    await page.screenshot({ path: f });
    files.push({ f, vname, k, ...viewport });
    console.log('✓', vname, k);
  }
  await page.close();
}
// 一覧：スマホは1列に並べ、パソコンはその下に2列で並べる
const img = async (f) => `data:image/png;base64,${(await readFile(f)).toString('base64')}`;
const mob = files.filter((x) => x.vname === 'mobile'), desk = files.filter((x) => x.vname === 'desktop');
const cell = async (x, w) => `<figure><img src="${await img(x.f)}" style="width:${w}px"><figcaption>${x.vname} · ${x.k}</figcaption></figure>`;
const sheet = `<html><body style="margin:0;background:#222;color:#ddd;font:12px sans-serif;padding:16px">
<div style="display:flex;gap:12px;flex-wrap:wrap">${(await Promise.all(mob.map((x) => cell(x, 234)))).join('')}</div>
<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px">${(await Promise.all(desk.map((x) => cell(x, 480)))).join('')}</div>
<style>figure{margin:0}figcaption{padding:4px 0}</style></body></html>`;
await writeFile(`${out}/sheet.html`, sheet);
const sp = await browser.newPage({ viewport: { width: 2040, height: 800 } });
await sp.setContent(sheet);
await sp.screenshot({ path: `${out}/sheet.png`, fullPage: true });
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of [...new Set(errors)]) console.log('  ', e); }
console.log(`→ ${out}/sheet.png`);
