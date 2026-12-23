// 採用の体験型サイト（recruit/）の通しテスト。スマホの画面で、学生と同じように最初から最後まで操作する。
//   npm run recruit:build && node scripts/smoke-recruit.mjs
// 公開先と同じ CSP をかける。途中のコマは out/recruit/smoke/ に撮る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const html = await readFile('out/recruit/index.html');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "connect-src 'self'" }); res.end(html); });
await new Promise((r) => server.listen(0, r));
const dir = 'out/recruit/smoke';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const W = 390, H = 844;
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction(() => window.__app, null, { timeout: 120000 });
const st = () => page.evaluate(() => window.__app.state());
const until = (fn, arg, ms = 180000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 });
const scr = (name) => page.evaluate((n) => window.__app.screenOf(n), name);
const shot = (n) => page.screenshot({ path: `${dir}/${n}.png` });
const settle = () => until(() => window.__app.state().camSettled);
const ok = (m) => console.log('✓', m);

// 1 はじめに：名前を入れて、音ありで始める
await page.fill('#name', '山田');
await shot('01-intro');
await page.click('#startSound');
await until(() => window.__app.state().mode === 'vision');
ok(`はじめに → 目指す明日（音：${(await st()).audio.state}）`);
await settle();

// 2 目指す明日：島をなぞる（指でジグザグ）
const c = await scr('island');
await page.mouse.move(c.x - 150, c.y - 90);
await page.mouse.down();
for (let i = 0; i < 40 && (await st()).ratio < 0.8; i++) {
  const row = (i % 8) - 3.5;
  await page.mouse.move(i % 2 ? c.x + 170 : c.x - 170, c.y + row * 30, { steps: 10 });
  if (i === 3) await shot('02-vision-sweeping');
}
await page.mouse.up();
ok(`目指す明日：${Math.round((await st()).ratio * 100)}% なぞった`);
await until(() => window.__app.state().panel === 'vision');
await page.waitForTimeout(800);
await shot('03-vision-done');
ok('目指す明日：街が全部立ち上がり、文が出る');
await page.click('#visionNext');

// 3-1 つくる：長押しで橋げたを3本
await until(() => window.__app.state().mode === 'build');
await settle();
// 途中で離すと戻る
await page.mouse.move(W / 2, H * 0.7);
await page.mouse.down();
await until(() => window.__app.state().charge > 0.3);
await page.mouse.up();
await until(() => window.__app.state().charge === 0);
ok('つくる：途中で離すと、橋げたが上へ戻る');
for (let k = 1; k <= 3; k++) {
  await page.mouse.down();
  await until(() => window.__app.state().charge >= 1);
  if (k === 2) await shot('04-build-charged');
  await page.mouse.up();
  await until((n) => window.__app.state().placed >= n, k);
}
ok('つくる：3本架けた');
await page.waitForTimeout(1200);
await shot('05-build-car');
await until(() => window.__app.state().panel === 'job');
await page.waitForTimeout(600);
await shot('06-build-sheet');
await page.click('#like');
await page.click('#jobNext');

// 3-2 つなぐ：旗の家から駅まで、糸を引く
await until(() => window.__app.state().mode === 'connect');
await settle();
// 駅以外で離すと戻る
{
  const a = await scr('flag0');
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y + 160, { steps: 8 }); await page.mouse.up();
  if ((await st()).links !== 0) throw new Error('駅以外で離したのにつながった');
  ok('つなぐ：駅以外で離すと、糸が戻る');
}
for (let k = 0; k < 3; k++) {
  const a = await scr(`flag${k}`), b = await scr('hub');
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 8 });
  if (k === 1) await shot('07-connect-dragging');
  await page.mouse.move(b.x, b.y, { steps: 8 }); await page.mouse.up();
  await until((n) => window.__app.state().links >= n, k + 1);
}
ok('つなぐ：3軒つないだ');
await page.waitForTimeout(500);
await shot('08-connect-done');
await until(() => window.__app.state().panel === 'job');
await page.click('#jobNext');

// 3-3 支える：夜。点滅する建物を5回タップ
await until(() => window.__app.state().mode === 'support');
for (let k = 1; k <= 5; k++) {
  await until(() => window.__app.state().flicker);
  if (k === 1) { await settle(); await shot('09-support-flicker'); }
  const p = await scr('flicker');
  await page.mouse.click(p.x, p.y);
  await until((n) => window.__app.state().fixed >= n, k);
}
ok('支える：5か所直した');
await until(() => window.__app.state().panel === 'job');
await page.waitForTimeout(600);
await shot('10-support-sheet');
await page.click('#like');
await page.click('#jobNext');

// 4 人：3人をタップ
await until(() => window.__app.state().mode === 'people');
await settle();
await page.waitForTimeout(1200);
for (let k = 0; k < 3; k++) {
  const p = await scr(`figure${k}`);
  await page.mouse.click(p.x, p.y);
  await until((n) => window.__app.state().seen >= n, k + 1);
  await page.waitForTimeout(500);
  if (k === 0) await shot('11-people-first');
}
await shot('12-people-all');
ok('人：3人の話を読んだ');
await page.click('#peopleNext');

// 5 問い：3つ答える
await until(() => window.__app.state().mode === 'questions');
for (let k = 0; k < 3; k++) {
  await until((n) => window.__app.state().qi === n && window.__app.state().panel === 'question', k);
  await page.waitForTimeout(500);
  const opts = await page.$$('#qOptions .opt');
  await opts[k === 2 ? 1 : 0].click();
  if (k === 1) { await page.waitForTimeout(700); await shot('13-question-answered'); }
}
ok('問い：3つ答えた');

// 6 カード
await until(() => window.__app.state().cardReady);
await page.waitForTimeout(900);
await shot('14-card');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
await dl.saveAs(`${dir}/card.png`);
ok(`カード：保存できた（${dl.suggestedFilename()}）`);
const s = await st();
console.log('state:', JSON.stringify({ liked: s.liked, answers: s.answers, audio: s.audio }));
await browser.close(); server.close();
if (errors.length) { console.log('⚠ エラー'); for (const e of [...new Set(errors)]) console.log('  ', e); process.exit(1); }
console.log('smoke OK');
