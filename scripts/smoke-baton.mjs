// バトンを、はじめから今ある最後の場面まで、ボタンを押して通しで確かめる。
//   node scripts/smoke-baton.mjs [phone|pc]   （時計を3倍速にして、1分ほどで終わる）
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const view = process.argv[2] === 'pc' ? { width: 1280, height: 720 } : { width: 390, height: 844 };
const html = await readFile('out/infratec-baton/index.html');
const server = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); });
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: view });
page.setDefaultTimeout(90000);
await page.addInitScript(() => { const p = performance.now.bind(performance); performance.now = () => p() * 3; });
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const say = async (msg) => console.log(msg, JSON.stringify(await page.evaluate(() => ({ ...window.__app.state(), 文字: document.querySelector('#sayTitle').textContent }))));
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction(() => window.__app);
await page.click('#startSound');
await page.waitForSelector('#take.on'); await page.click('#take');
await page.waitForSelector('#cont.on'); await say('技術営業のバトンを受けとった');
await page.click('#goJob');
const OK = ['工場で完成させて', '重いトラック', '重くて大きい'];
for (let i = 0; i < 3; i++) {
  const right = page.locator('#cards.on .card', { hasText: OK[i] }), wrong = page.locator('#cards.on .card').filter({ hasNotText: OK[i] });
  await right.waitFor();
  await wrong.click(); await page.waitForFunction(() => document.querySelector('#cards .card:disabled')); await say(`${i + 1}問目：伝わらなかった`);
  await right.click(); await page.waitForFunction(() => !document.querySelector('#cards').classList.contains('on')); await say(`${i + 1}問目：伝わった`);
}
await page.waitForSelector('#take.on'); await say('次のバトンが出た'); await page.click('#take');
await page.waitForSelector('#cont.on'); await say('開発の手前まで来た');
// 開発：細いひび → 重すぎ → 正解（厚い壁）。もう1つの正解（鉄筋）は、あとで別に確かめる
await page.click('#goJob');
const pick = (key, name) => page.locator(`#lab.on [data-key="${key}"] button`, { hasText: new RegExp(`^${name}$`) }).click();
const test = async (word) => { await page.click('#runTest'); await page.waitForFunction((w) => document.querySelector('#sayTitle').textContent.includes(w), word); await say('試験：' + word); };
await page.waitForSelector('#lab.on:not(.busy)');
await pick('th', '厚い'); await test('細いひび');
await pick('th', 'とても厚い'); await page.waitForFunction(() => document.querySelector('#weightText').textContent.includes('運べない')); await test('重すぎる');
await pick('th', '厚い'); await pick('re', '多い'); await test('厚い壁で');
await page.waitForSelector('#take.on'); await say('次のバトンが出た'); await page.click('#take');
await page.waitForSelector('#cont.on'); await say('営業の手前まで来た');
await page.click('#goJob'); await page.waitForFunction(() => window.__app.state().phase === 'dev' && window.__app.state().t < 3); console.log('開発をもう一度、ができた');
await page.goto(`http://localhost:${server.address().port}/?at=dev&skip=14`); await page.waitForSelector('#lab.on:not(.busy)'); await pick('re', 'とても多い'); await test('鉄筋で');
await page.goto(`http://localhost:${server.address().port}/?at=next&job=2`); await page.waitForSelector('#cont.on');
await page.click('#again'); await page.waitForFunction(() => window.__app.state().phase === 'storm' && window.__app.state().t > 1); console.log('はじめからに戻れた');
console.log(errs.length ? 'エラー: ' + errs.join(' / ') : 'エラーなし'); if (errs.length) process.exitCode = 1;
await browser.close(); server.close();
