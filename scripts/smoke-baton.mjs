// バトンを、はじめから今ある最後の場面まで、ボタンを押して通しで確かめる。
//   node scripts/smoke-baton.mjs [phone|pc] [a|b]   （時計を3倍速にする。a：はじめ〜開発の手前、b：開発から先。同時に走らせてよい）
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
const url = `http://localhost:${server.address().port}/`, part = process.argv[3] ?? 'ab';
if (part.includes('a')) {
  await page.goto(url);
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
  await page.goto(url + '?at=next&job=2'); await page.waitForSelector('#cont.on');
  await page.click('#again'); await page.waitForFunction(() => window.__app.state().phase === 'storm' && window.__app.state().t > 1); console.log('はじめからに戻れた');
}
if (part.includes('b')) {
  // 開発：細いひび → 重すぎ → 正解（厚い壁）。もう1つの正解（鉄筋）は、あとで別に確かめる
  await page.goto(url + '?at=next&job=2'); await page.waitForSelector('#cont.on'); await page.click('#goJob');
  const pick = (key, name) => page.locator(`#lab.on [data-key="${key}"] button`, { hasText: new RegExp(`^${name}$`) }).click();
  const test = async (word) => { await page.click('#runTest'); await page.waitForFunction((w) => document.querySelector('#sayTitle').textContent.includes(w), word); await say('試験：' + word); };
  await page.waitForSelector('#lab.on:not(.busy)');
  await pick('th', '厚い'); await test('細いひび');
  await pick('th', 'とても厚い'); await page.waitForFunction(() => document.querySelector('#weightText').textContent.includes('運べない')); await test('重すぎる');
  await pick('th', '厚い'); await pick('re', '多い'); await test('厚い壁で');
  await page.waitForSelector('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await page.waitForSelector('#cont.on'); await say('営業の手前まで来た');
  // 営業：困りごとを3つ聞いて、箱を奥まで引っぱる
  await page.click('#goJob');
  for (const name of ['こわれた道', '川ぞいの木', '町の道']) {   // 札は町と一緒にゆっくり動くので、その時の場所を実際に押す
    const m = page.locator('.mark.on', { hasText: name }); await m.waitFor(); await page.waitForFunction(() => window.__app.state().t > 11); const b = await m.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForFunction((n) => [...document.querySelectorAll('.mark.heard')].some((x) => x.textContent.includes(n)), name); await say('聞いた：' + name); }
  await page.waitForFunction(() => document.querySelector('#hint.on')?.textContent.includes('引っぱる'));
  await page.mouse.move(view.width / 2, view.height * 0.8); await page.mouse.down(); await page.mouse.move(view.width / 2 + 4, view.height * 0.73, { steps: 3 }); await page.mouse.up(); const half = await page.evaluate(() => window.__app.state().pull); if (!(half > 0.05 && half < 0.97)) throw new Error('とちゅうで止まらない: ' + half); await say('とちゅうで指をはなした');
  await page.mouse.move(view.width / 2, view.height * 0.95); await page.mouse.down(); await page.mouse.move(view.width / 2 + 60, view.height * 0.1, { steps: 8 }); await page.mouse.up();
  await page.waitForFunction(() => window.__app.state().pull === 1); await say('奥まで引けた');
  await page.waitForSelector('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await page.waitForSelector('#cont.on'); await say('設計の手前まで来た');
  await page.click('#goJob'); await page.waitForFunction(() => window.__app.state().phase === 'ei' && window.__app.state().t < 3); console.log('営業をもう一度、ができた');
  await page.goto(url + '?at=ei&skip=22&hear=11,14,17'); await page.waitForFunction(() => document.querySelector('#hint.on')); for (let i = 0; i < 13; i++) await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => window.__app.state().pull === 1); console.log('キーボードでも引けた');
  await page.goto(url + '?at=dev&skip=14'); await page.waitForSelector('#lab.on:not(.busy)'); await pick('re', 'とても多い'); await test('鉄筋で');
}
console.log(errs.length ? 'エラー: ' + errs.join(' / ') : 'エラーなし'); if (errs.length) process.exitCode = 1;
await browser.close(); server.close();
