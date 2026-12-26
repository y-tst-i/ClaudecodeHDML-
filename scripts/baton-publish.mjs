// 使い方：node scripts/baton-publish.mjs https://（置く場所）/baton/
// 「バトン」を学生に URL で渡すためのひとそろいを作る → out/infratec-baton/公開用/（index.html と og.png を、そのまま置くだけ）
// og.png は、LINE やメールに URL を貼った時に出る絵。絵の場所は https:// から書く決まりなので、URL が決まってから作る
import { createRequire } from 'node:module'; import { mkdir, readFile, writeFile } from 'node:fs/promises'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = process.argv[2], dir = 'out/infratec-baton/公開用'; if (!arg || !/^https:\/\//.test(arg)) throw new Error('置く場所の URL（https:// から）を付けてください');
const url = arg.endsWith('/') ? arg : arg + '/', src = 'out/infratec-baton/index.html', html = await readFile(src, 'utf8'); if (!html.includes('<!--og-->')) throw new Error('index.html に差しこむ所がない');
await mkdir(dir, { recursive: true });
await writeFile(dir + '/index.html', html.replace('<!--og-->', `<meta property="og:url" content="${url}">\n  <meta property="og:image" content="${url}og.png">\n  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">`));
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.addInitScript(() => { window.__hq = true; }); await p.goto(pathToFileURL(resolve(src)).href); await p.waitForFunction(() => window.__app); await p.evaluate(() => document.fonts.ready);
await p.addStyleTag({ content: '#sound, #intro .btn, #intro .body, #intro .note, #intro small { display: none !important; } #intro .row, #intro .btns { display: none !important; } #bar { height: 96px !important; } #bar .logo { height: 40px !important; } #intro { left: 64px !important; bottom: 72px !important; } #intro h1 { font-size: 120px !important; } #intro .kicker { font-size: 26px !important; }' });
await p.waitForTimeout(1500); await p.screenshot({ path: dir + '/og.png' }); await b.close(); console.log('→', dir);
