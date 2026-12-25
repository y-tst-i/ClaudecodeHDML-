// バトンを、はじめから今ある最後の場面まで、ボタンを押して通しで確かめる。
//   node scripts/smoke-baton.mjs [phone|pc] [a|b|c|d]   （時計を3倍速にする。a：はじめ〜技術営業、b：開発・営業、c：設計・製造管理、d：品質管理・終わり。同時に走らせてよい）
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
const url = `http://localhost:${server.address().port}/`, part = process.argv[3] ?? 'abcd';
// ほしい物が出るまで、文をタップで進める（ボタンと、画面の何もない所を、かわるがわる）
let taps = 0;
const until = async (sel) => {
  for (const end = Date.now() + 90000; ;) {
    if (await page.locator(sel).first().isVisible()) return;
    if (Date.now() > end) throw new Error('出てこない: ' + sel);
    if (await page.locator('#next.on').isVisible()) { if (taps++ % 2) await page.mouse.click(view.width * 0.72, view.height * 0.55); else await page.locator('#next').click({ timeout: 2000 }).catch(() => {}); }
    await page.waitForTimeout(120);
  }
};
if (part.includes('a')) {
  await page.goto(url);
  await page.waitForFunction(() => window.__app);
  await page.click('#startSound');
  await page.waitForFunction(() => window.__app.state().wait); await page.waitForTimeout(1500); const t0 = await page.evaluate(() => window.__app.state().t); if (t0 > 3.61) throw new Error('タップを待たずに進んだ: ' + t0); await say('タップするまで、待っている');
  await until('#take.on'); await page.click('#take');
  await until('#cont.on'); await say('技術営業のバトンを受けとった');
  await page.click('#goJob');
  const OK = ['工場で完成させて', '重いトラック', '重くて大きい'];
  for (let i = 0; i < 3; i++) {
    const right = page.locator('#cards.on .card', { hasText: OK[i] }), wrong = page.locator('#cards.on .card').filter({ hasNotText: OK[i] });
    await until('#cards.on'); await right.waitFor();
    await wrong.click(); await page.waitForFunction(() => document.querySelector('#cards .card:disabled')); await say(`${i + 1}問目：伝わらなかった`);
    await right.click(); await page.waitForFunction(() => !document.querySelector('#cards').classList.contains('on')); await say(`${i + 1}問目：伝わった`);
  }
  await until('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await until('#cont.on'); await say('開発の手前まで来た');
  await page.goto(url + '?at=next&job=2'); await until('#cont.on');
  await page.click('#again'); await page.waitForFunction(() => window.__app.state().phase === 'storm' && window.__app.state().t > 1); console.log('はじめからに戻れた');
}
if (part.includes('b')) {
  // 開発：細いひび → 重すぎ → 正解（厚い壁）。もう1つの正解（鉄筋）は、あとで別に確かめる
  await page.goto(url + '?at=next&job=2'); await until('#cont.on'); await page.click('#goJob');
  const pick = (key, name) => page.locator(`#lab.on [data-key="${key}"] button`, { hasText: new RegExp(`^${name}$`) }).click();
  const test = async (word) => { await page.click('#runTest'); await page.waitForFunction((w) => document.querySelector('#sayTitle').textContent.includes(w), word); await say('試験：' + word); };
  await until('#lab.on:not(.busy)');
  await pick('th', '厚い'); await test('細いひび');
  await pick('th', 'とても厚い'); await page.waitForFunction(() => document.querySelector('#weightText').textContent.includes('運べない')); await test('重すぎる');
  await pick('th', '厚い'); await pick('re', '多い'); await test('厚い壁で');
  await until('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await until('#cont.on'); await say('営業の手前まで来た');
  // 営業：困りごとを3つ聞いて、箱を奥まで引っぱる
  await page.click('#goJob');
  for (const name of ['こわれた道', '川ぞいの木', '町の道']) {   // 札は町と一緒にゆっくり動くので、その時の場所を実際に押す
    const m = page.locator('.mark.on', { hasText: name }); await until('.mark.on'); await m.waitFor(); await page.waitForTimeout(600); const b = await m.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForFunction((n) => [...document.querySelectorAll('.mark.heard')].some((x) => x.textContent.includes(n)), name); await say('聞いた：' + name); }
  await until('#hint.on:has-text("引っぱる")');
  await page.mouse.move(view.width / 2, view.height * 0.8); await page.mouse.down(); await page.mouse.move(view.width / 2 + 4, view.height * 0.73, { steps: 3 }); await page.mouse.up(); const half = await page.evaluate(() => window.__app.state().pull); if (!(half > 0.05 && half < 0.97)) throw new Error('とちゅうで止まらない: ' + half); await say('とちゅうで指をはなした');
  await page.mouse.move(view.width / 2, view.height * 0.95); await page.mouse.down(); await page.mouse.move(view.width / 2 + 60, view.height * 0.1, { steps: 8 }); await page.mouse.up();
  await page.waitForFunction(() => window.__app.state().pull === 1); await say('奥まで引けた');
  await until('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await until('#cont.on'); await say('設計の手前まで来た');
  await page.goto(url + '?at=ei&skip=22&hear=11,14,17'); await until('#hint.on'); for (let i = 0; i < 13; i++) await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => window.__app.state().pull === 1); console.log('キーボードでも引けた');
  await page.goto(url + '?at=dev&skip=14'); await until('#lab.on:not(.busy)'); await pick('re', 'とても多い'); await test('鉄筋で');
}
if (part.includes('c')) {
  // 設計：四角をなぞる（とちゅうで一度はなす）→ 5mm（はみ出す）→ 15mm（すき間）→ 10mm（ぴったり）
  await page.goto(url + '?at=next&job=4'); await until('#cont.on'); await page.click('#goJob'); await until('#hint.on');
  const corner = (i) => page.evaluate((i) => { const { cam } = window.__app.gfx, [x, y] = [[-1.15, 1.62], [1.15, 1.62], [1.15, 3.22], [-1.15, 3.22]][i % 4], v = new cam.position.constructor(x, y, 0.06).project(cam); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }, i);
  const go = async (from, to) => { for (let i = from; i <= to; i++) await page.mouse.move(...(await corner(i)), { steps: 5 }); };
  await page.mouse.move(...(await corner(0))); await page.mouse.down(); await go(0, 2); await page.mouse.up();
  const mid = await page.evaluate(() => window.__app.state().trace); if (!(mid > 0.35 && mid < 0.65)) throw new Error('なぞった量がおかしい: ' + mid); await say('半分なぞって、指をはなした');
  await page.mouse.down(); await go(2, 4); await page.mouse.up(); await page.waitForFunction(() => window.__app.state().trace === 1); await say('なぞり終えた');
  for (const [mm, word] of [['5mm', 'はみ出す'], ['15mm', 'すき間'], ['10mm', 'ぴったり']]) { await until('#fit.on:not(.busy)'); await page.locator('#fit button', { hasText: new RegExp(`^${mm}$`) }).click(); await page.waitForFunction((w) => document.querySelector('#sayTitle').textContent.includes(w), word); await say(mm + '：' + word); }
  await until('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await until('#cont.on'); await say('製造管理の手前まで来た');
  // 製造管理：順番をまちがえる（工場が止まる）→ 直す → 3本そろう
  await page.click('#goJob'); await until('#week.on:not(.busy)');
  const card = (n) => page.locator('#tray button', { hasText: n }).click(), day = (n) => page.locator('#days button').nth(n - 1).click();
  const runPlan = async (word) => { await page.click('#runPlan'); await page.waitForFunction(() => document.querySelector('#week').classList.contains('busy')); await page.waitForTimeout(500); await page.mouse.click(view.width * 0.72, view.height * 0.4); await page.waitForFunction((w) => document.querySelector('#sayTitle').textContent.includes(w), word); await say('工場を動かした：' + word); };
  await card('材料'); await card('1,990'); await card('鉄筋'); await card('2,000'); await card('2,000'); await runPlan('組めていない');
  await day(2); await day(4); await card('鉄筋'); await card('1,990'); await runPlan('直すことに');
  await day(4); await day(6); await card('2,000'); await card('1,990'); await runPlan('そろった');
  await until('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await until('#cont.on'); await say('品質管理の手前まで来た');
  await page.click('#goJob'); await page.waitForFunction(() => window.__app.state().phase === 'qc' && window.__app.state().t < 3); console.log('品質管理へ進めた');
}
if (part.includes('d')) {
  // 品質管理：とちゅうではなす（終わらない）→ 4つ試験する → 出荷する（考え直す）→ 止める
  await page.goto(url + '?at=next&job=6'); await until('#cont.on'); await page.click('#goJob'); const out = []; page.on('request', (r) => out.push(r.url()));
  const S = () => page.evaluate(() => window.__app.state()), hold = async (sel) => { await until('#press.on'); const b = await page.locator(sel).boundingBox(); await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.5); await page.mouse.down(); };
  await hold('#press'); await page.waitForTimeout(250); await page.mouse.up(); await page.waitForTimeout(300); if ((await S()).ends !== 0) throw new Error('はなしたのに、試験が終わった'); await say('とちゅうではなした');
  for (let i = 1; i <= 4; i++) { await hold(i % 2 ? '#press' : 'canvas'); await page.waitForFunction((n) => window.__app.state().ends === n, i); await page.mouse.up(); await say(i + '個目の試験が終わった'); }
  await until('#cards.on'); await page.locator('#cards .card', { hasText: '出荷する' }).click(); await page.waitForFunction(() => document.querySelector('#sayTitle').textContent.includes('本当に')); await say('出荷する、を選んだ');
  await page.locator('#cards .card', { hasText: '止める' }).click(); await until('#take.on'); await say('最後のバトンが出た'); await page.click('#take'); await until('#cont.on'); await say('町へ行く手前'); await page.click('#goJob');
  // 終わり：最後の1本を入れる → バトンを選ぶ → 選び直す → はじめへ
  await until('#hint.on:has-text("引っぱる")'); await page.mouse.move(view.width / 2, view.height * 0.9); await page.mouse.down(); await page.mouse.move(view.width / 2 + 40, view.height * 0.1, { steps: 8 }); await page.mouse.up();
  await page.waitForFunction(() => window.__app.state().done !== null); await say('最後の1本が入った');
  await until('#choose.on'); await say('6つのバトンが並んだ'); await page.locator('#picks button', { hasText: '設計' }).click(); await until('#end.on'); await page.waitForTimeout(500); await page.screenshot({ path: `out/probe/baton-end-${process.argv[2] ?? 'phone'}.png` }); await say('設計を選んだ');
  await page.click('#other'); await until('#choose.on'); await page.locator('#picks button', { hasText: '開発' }).click(); await until('#end.on'); await say('開発を選び直した');
  const sent = out.filter((u) => !/^(blob|data):|^https:\/\/fonts\.(gstatic|googleapis)\.com\//.test(u)); /* 書体の読み込みだけは除く */ if (sent.length) throw new Error('外へ送っている: ' + sent.join(' ')); console.log('選んだバトンは、どこにも送っていない');
  await page.click('#restart'); await page.waitForFunction(() => window.__app.state().phase === 'intro'); console.log('はじめに戻れた');
}
console.log(errs.length ? 'エラー: ' + errs.join(' / ') : 'エラーなし'); if (errs.length) process.exitCode = 1;
await browser.close(); server.close();
