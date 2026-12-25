// 試作D〜F（recruit-under/・recruit-tap/・recruit-draft/）を撮って、1枚の一覧（sheet.png）にする。
//   node scripts/shoot-proto.mjs under out/recruit-under/shots/v1 [撮る場面をカンマ区切りで]
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const name = process.argv[2];
const dir = name === 'baton' ? 'out/infratec-baton' : `out/recruit-${name}`;
const out = process.argv[3] ?? `${dir}/shots`;
const ALL = {
  under: [
    ['intro', '', 2.5], ['open', '?at=explore&lx=0&lz=3.2', 2.0], ['manhole', '?at=explore&lx=-4.6&lz=6&found=2', 2.0],
    ['river', '?at=explore&lx=0.6&lz=-10&found=3', 2.0], ['school', '?at=explore&lx=-4.6&lz=9.6&found=4', 2.0],
    ['fin2', '?at=finale', 2.6], ['fin5', '?at=finale', 5.5], ['end', '?at=end', 3.5],
  ],
  tap: [['intro', '', 2.5]],
  baton: [
    ['intro', '', 2.5], ['rain', '?at=storm', 2.8], ['rise', '?at=storm&skip=5', 6.6], ['crack', '?at=storm&skip=7.5', 8.6],
    ['fall', '?at=storm&skip=9', 9.8], ['flood', '?at=storm&skip=12', 13.6], ['req', '?at=storm&skip=16', 17.5],
    ['baton', '?at=storm&skip=19', 20.5], ['next', '?at=next', 2.2],
  ],
  draft: [['intro', '', 2.5]],
};
const only = process.argv[4]?.split(',');
const SHOTS = ALL[name].filter(([k]) => !only || only.includes(k));
const html = await readFile(`${dir}/index.html`);
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); });
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const VIEWS = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
const errors = [], files = [];
for (const [vname, viewport] of Object.entries(VIEWS)) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: +(process.env.DSF ?? 1) });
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
<div style="display:flex;gap:12px;flex-wrap:wrap">${(await Promise.all(mob.map((x) => cell(x, 220)))).join('')}</div>
<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px">${(await Promise.all(desk.map((x) => cell(x, 460)))).join('')}</div></body>
<style>figure{margin:0}figcaption{margin-top:4px}</style>`;
const p = await browser.newPage({ viewport: { width: 1980, height: 900 } });
await p.setContent(sheet); await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/sheet.png`, fullPage: true });
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of errors) console.log(' ', e); process.exitCode = 1; }
console.log('→', `${out}/sheet.png`);
