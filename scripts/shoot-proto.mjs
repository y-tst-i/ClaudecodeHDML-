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
    ['fall', '?at=storm&skip=9', 9.8], ['flood', '?at=storm&skip=12', 13.6], ['ask', '?at=storm&skip=17', 18], ['voice', '?at=storm&skip=18.5&hear=18', 19.4], ['voice3', '?at=storm&skip=24&hear=18,21,23.8', 25], ['req', '?at=storm&skip=27&hear=17,20,23', 28.6], ['baton', '?at=storm&skip=31.4&hear=17,20,23', 32.6],
    ['memo1', '?at=next&job=2&memo=1', 2.4], ['next', '?at=next', 2.2],
    ['se0', '?at=se&skip=2.6', 3.4], ['sepick', '?at=se&skip=5.4', 6.4], ['sewall', '?at=se&skip=6.4&pick=0-6.2', 7.8], ['seditch', '?at=se&skip=8.4&pick=0-6.2,2-8.2', 9.8], ['sefit', '?at=se&skip=8&pick=1-7', 9.8], ['se1', '?at=se&skip=11.6&pick=1-7', 12.2], ['se1ok', '?at=se&skip=12.2&pick=1-7&ok=12', 13.0],
    ['se2ok', '?at=se&skip=18&pick=1-7&ok=12,17', 19.4], ['se3ok', '?at=se&skip=24&pick=1-7&ok=12,17,22', 25], ['seput', '?at=se&skip=27.4&pick=1-7&ok=12,17,22&pull=0.35', 28.4], ['sesheet', '?at=se&skip=29.4&pick=1-7&ok=12,17,22&put=29', 30.4],
    ['sethin', '?at=se&skip=34&pick=1-7&ok=12,17,22&put=29', 36.2], ['sebaton', '?at=se&skip=39.6&pick=1-7&ok=12,17,22&put=29', 40.8], ['next2', '?at=next&job=2', 2.2],
    ['mix0', '?at=mix&skip=2', 3.6], ['mixq', '?at=mix&skip=11', 11.6], ['mixrun', '?at=mix&skip=12&run=12-2-0', 12.6], ['mixwet', '?at=mix&skip=15&run=12-2-0', 16], ['mixflow', '?at=mix&skip=15&run=12-0-1', 16], ['mixok', '?at=mix&skip=15&run=12-1-1', 16.4], ['mixmany', '?at=mix&skip=21&run=12-1-1', 22],
    ['delicall', '?at=deli&skip=5.4', 6], ['delivoice', '?at=deli&skip=10.4&call=6,10', 11], ['deliset', '?at=deli&skip=18.6&call=6,10,14', 19.4], ['delichild', '?at=deli&skip=22&call=6,10,14&run=20-8', 22.6], ['deling', '?at=deli&skip=23&call=6,10,14&run=20-13', 23.6], ['deliok', '?at=deli&skip=23&call=6,10,14&run=20-10', 23.6], ['delibaton', '?at=deli&skip=33.4&call=6,10,14&run=20-10', 34.4],
    ['chk0', '?at=check&skip=5.4', 6], ['chk2', '?at=check&skip=10.4&found=6,10', 11], ['chkok', '?at=check&skip=18.4&found=6,10,14', 19], ['chkbaton', '?at=check&skip=23.4&found=6,10,14', 24.4],
    ['look0', '?at=look&skip=2', 3.6], ['lookpull', '?at=look&skip=6&pull=0.55', 6.8], ['looknum', '?at=look&skip=8&done=8', 9], ['looksee', '?at=look&skip=12.6&done=8', 13.4], ['looksurf', '?at=look&skip=17&done=8&see=13,16.5', 18], ['lookin', '?at=look&skip=25&done=8&see=13,17,21', 25.6],
    ['pmcall', '?at=pm&skip=15&call=14', 15.6], ['pmtalk', '?at=pm&skip=18&call=14', 19], ['pmre', '?at=pm&skip=23&call=14', 24],
    ['dev0', '?at=dev&skip=2', 3.5], ['devdeep', '?at=dev&skip=6', 7.0], ['devthin', '?at=dev&skip=12', 13.4], ['devask', '?at=dev&skip=15', 15.5], ['devng', '?at=dev&skip=18&test=16-1-0', 19.2], ['devheavy', '?at=dev&skip=18&test=16-2-1', 19.6],
    ['devrun', '?at=dev&skip=17&test=16-1-1', 17.9], ['devok', '?at=dev&skip=19&test=16-1-1', 19.7], ['devtwo', '?at=dev&skip=26&test=16-1-1', 26.6], ['devbaton', '?at=dev&skip=31&test=16-1-1', 31.6], ['next3', '?at=next&job=3', 2.2],
    ['eiplan', '?at=ei&skip=2', 3.4], ['eihire', '?at=ei&skip=7', 8.4], ['eiq', '?at=ei&skip=11', 12], ['eih1', '?at=ei&skip=12&hear=11', 13], ['eih3', '?at=ei&skip=18&hear=11,14,17', 19], ['eipull', '?at=ei&skip=22&hear=11,14,17', 23.8], ['eimid', '?at=ei&skip=22&hear=11,14,17&pull=0.5', 24],
    ['eifill', '?at=ei&skip=28&hear=11,14,17&done=26', 28.2], ['eiyes', '?at=ei&skip=31&hear=11,14,17&done=26', 32.4], ['eiorder', '?at=ei&skip=36&hear=11,14,17&done=26', 37.4], ['eibaton', '?at=ei&skip=41&hear=11,14,17&done=26', 42], ['next4', '?at=next&job=4', 2.2],
    ['ds0', '?at=ds&skip=2', 3.6], ['dstrace', '?at=ds&skip=6&trace=0.6', 6.6], ['dsrise', '?at=ds&skip=10&traced=8', 11.4], ['dsrow', '?at=ds&skip=16&traced=8', 18.6], ['dsask', '?at=ds&skip=19&traced=8', 20.4], ['ds5', '?at=ds&skip=22&traced=8&fit=21-5', 22.8],
    ['ds15', '?at=ds&skip=22&traced=8&fit=21-15', 22.8], ['ds10', '?at=ds&skip=22&traced=8&fit=21-10', 22.9], ['dssheet', '?at=ds&skip=28&traced=8&fit=21-10', 29.8], ['dsbaton', '?at=ds&skip=33&traced=8&fit=21-10', 34], ['next5', '?at=next&job=5', 2.2],
    ['pm0', '?at=pm&skip=2', 3.8], ['pmask', '?at=pm&skip=11&plan=mat,bar,other,long,-,-', 11.6], ['pmmat', '?at=pm&skip=14&run=14&plan=mat,bar,other,long,long,short', 14.9], ['pmbar', '?at=pm&skip=16&run=14&plan=mat,bar,other,long,long,short', 17.5], ['pmother', '?at=pm&skip=18&run=14&plan=mat,bar,other,long,long,short', 19.1], ['pmpour', '?at=pm&skip=20&run=14&plan=mat,bar,other,long,long,short', 21.1], ['pmlift', '?at=pm&skip=22&run=14&plan=mat,bar,other,long,long,short', 24.15],
    ['pmng', '?at=pm&skip=18&run=14&plan=mat,long,other,bar,long,short', 18.4], ['pmmold', '?at=pm&skip=24&run=14&plan=mat,bar,other,short,long,long', 25], ['pmok', '?at=pm&skip=27&run=14&plan=mat,bar,other,long,long,short', 28], ['pmbaton', '?at=pm&skip=36&run=14&plan=mat,bar,other,long,long,short', 37.6], ['next6', '?at=next&job=6', 2.2],
    ['qc0', '?at=qc&skip=2', 3.8], ['qchold', '?at=qc&skip=11&hold=11', 12.4], ['qcok', '?at=qc&skip=12.2&ends=12.6', 13.2], ['qcask', '?at=qc&skip=23&ends=12,16,20', 24], ['qcyes', '?at=qc&skip=28&ends=12,16,20&stop=27', 31.6], ['qcwhy', '?at=qc&skip=32.6&ends=12,16,20&stop=27', 34], ['qcbaton', '?at=qc&skip=37.6&ends=12,16,20&stop=27', 39.4], ['next7', '?at=next&job=7', 2.2],
    ['fin0', '?at=fin&skip=3', 4.2], ['finin', '?at=fin&skip=7', 9.0], ['finpull', '?at=fin&skip=13&pull=0.4', 13.4], ['finfit', '?at=fin&skip=14&done=14', 15.2], ['finwater', '?at=fin&skip=18&done=14', 19.8], ['finroad', '?at=fin&skip=23&done=14', 26.6], ['finv', '?at=fin&skip=29&done=14', 30.4], ['finv1', '?at=fin&skip=31&done=14&hear=30', 31.6], ['finstay', '?at=fin&skip=42&done=14&hear=29,33,37', 45.6], ['finask', '?at=fin&skip=47&done=14&hear=29,33,37', 49], ['finpick', '?at=fin&skip=49&done=14&hear=29,33,37&pick=3-49', 51],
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
// 何枚かを同時に撮る。バトンは時計を止めて撮るので、待ち時間なしで、毎回同じ絵になる
const FREEZE = name === 'baton';
const JOBS = Object.entries(VIEWS).flatMap(([vname, viewport]) => SHOTS.map(([k, q, T]) => ({ vname, viewport, k, q, T, f: `${out}/${vname}-${k}.png` })));
files.push(...JOBS);
let next = 0;
await Promise.all(Array.from({ length: +(process.env.PAR ?? 3) }, async () => {
  for (let job; (job = JOBS[next++]);) {
    const { vname, viewport, k, q, T, f } = job;
    const page = await browser.newPage({ viewport, deviceScaleFactor: +(process.env.DSF ?? 1) });
    page.on('pageerror', (e) => errors.push(`${vname} ${k}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !m.text().includes('navigator.vibrate') && errors.push(`${vname} ${k}: ${m.text()}`));
    if (FREEZE) await page.addInitScript(() => { window.__hq = true; window.__ms = 1000; performance.now = () => window.__ms; });
    await page.goto(url + q);
    await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
    if (FREEZE) { await page.evaluate((T) => { window.__ms += (T - window.__app.state().t) * 1000; }, T); await page.waitForTimeout(1600); }   // 文字の出方（CSS）が終わるまで
    else await page.waitForFunction((T) => window.__app.state().t > T, T, { timeout: 300000, polling: 50 });
    await page.screenshot({ path: f });
    await page.close();
    console.log('✓', vname, k);
  }
}));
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
