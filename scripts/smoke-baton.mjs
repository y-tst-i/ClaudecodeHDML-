// バトンを、はじめから今ある最後の場面まで、ボタンを押して通しで確かめる。
//   node scripts/smoke-baton.mjs [phone|pc] [a|b|c|d]   （時計を3倍速にする。a：はじめ〜技術営業、b：開発・営業、c：設計・製造管理、d：品質管理・終わり。同時に走らせてよい）
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const view = process.argv[2] === 'pc' ? { width: 1148, height: 590 } : { width: 390, height: 664 };
const html = await readFile('out/infratec-baton/index.html');
const server = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); });
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: view });
page.setDefaultTimeout(90000);
await page.addInitScript(() => { const p = performance.now.bind(performance); performance.now = () => p() * 3; });
const errs = [], outside = []; page.on('request', (r) => { if (!r.url().startsWith('http://localhost') && !/^(blob|data):/.test(r.url())) outside.push(r.url()); }); page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const say = async (msg) => console.log(msg, JSON.stringify(await page.evaluate(() => ({ ...window.__app.state(), 文字: document.querySelector('#sayTitle').textContent }))));
const url = `http://localhost:${server.address().port}/`, part = process.argv[3] ?? 'abcd';
// ほしい物が出るまで、文をタップで進める（ボタンと、画面の何もない所を、かわるがわる）
let taps = 0;
const until = async (sel) => {
  for (const end = Date.now() + 90000; ;) {
    if (await page.locator(sel).first().isVisible()) return;
    if (Date.now() > end) throw new Error('出てこない: ' + sel);
    if (await page.locator('#memo.on:not(.fly) #memoOk').isVisible()) await page.locator('#memoOk').click({ timeout: 2000 }).catch(() => {});   // 仕事メモは、もらって先へ
    if (await page.locator('#next.on').isVisible()) { if (taps++ % 2) await page.mouse.click(view.width * 0.72, view.height * 0.55); else await page.locator('#next').click({ timeout: 2000 }).catch(() => {}); }
    await page.waitForTimeout(120);
  }
};
if (part.includes('a')) {
  // はじめ：タップするまで待つ → 3人に話を聞く → 最初のバトン
  await page.goto(url); await page.waitForFunction(() => window.__app); if (await page.locator('#resume').isVisible()) throw new Error('はじめてなのに「続きから」が出た');
  await page.click('#startSound');
  await page.waitForFunction(() => window.__app.state().wait); await page.waitForTimeout(1500); const t0 = await page.evaluate(() => window.__app.state().t); if (t0 > 3.61) throw new Error('タップを待たずに進んだ: ' + t0); await say('タップするまで、待っている');
  for (const name of ['子ども', '旅館の人', 'おばあさん']) { const m = page.locator('.mark.on:not(.wait)', { hasText: name }); await until('.mark.on:not(.wait)'); await page.waitForTimeout(500); await m.click(); await page.waitForFunction((n) => document.querySelector('#sayWho').textContent === n, name); await say(name + 'の話を聞いた'); }
  await until('#take.on'); await page.click('#take'); await until('#cont.on'); await say('技術営業のバトンを受けとった'); await page.click('#goJob');
  // 技術営業：合わない製品 → 合う製品 → 3つの質問（まちがい → 正しい）→ 設計図にはめる
  await until('#goods.on'); await page.locator('#goods .card', { hasText: '擁壁' }).click(); await page.waitForFunction(() => document.querySelector('#sayTitle').textContent.includes('土は止まる')); await say('擁壁を選んだ');
  if (await page.locator('#goods .card', { hasText: '擁壁' }).isEnabled()) throw new Error('合わなかった製品を、もう一度押せる'); await page.locator('#goods .card', { hasText: 'ボックスカルバート' }).click(); await say('ボックスカルバートを選んだ');
  const OK = ['工場で完成させて', '重いトラック', '重くて大きい'];
  for (let i = 0; i < 3; i++) {
    const right = page.locator('#cards.on .card', { hasText: OK[i] }), wrong = page.locator('#cards.on .card').filter({ hasNotText: OK[i] });
    await until(`#cards.on .card:has-text("${OK[i].slice(0, 5)}")`); await wrong.first().click(); await page.waitForTimeout(400); await right.click(); await say(`${i + 1}問目に答えた`); await page.waitForTimeout(400);
  }
  await until('#hint.on:has-text("上へ動かす")'); const y = view.height * 0.7, move = async (dy) => { await page.mouse.move(view.width * 0.6, y); await page.mouse.down(); await page.mouse.move(view.width * 0.6, y - dy, { steps: 5 }); await page.mouse.up(); };
  await move(30); const half = await page.evaluate(() => window.__app.state().put); if (!(half > 0.05 && half < 0.9)) throw new Error('製品が、指についてこない: ' + half); await say('とちゅうまで動かした'); await move(260); await page.waitForFunction(() => window.__app.state().put === 1); await say('設計図にはまった');
  // 仕事メモ：もらう → 上の帯から読み返す（その間、場面は止まる）
  await until('#take.on'); await page.click('#take'); await page.locator('#memo.on').waitFor(); await page.waitForTimeout(600); await page.screenshot({ path: `out/probe/baton-memo-${process.argv[2] ?? 'phone'}.png` });
  if ((await page.textContent('#memoName')) !== '技術営業') throw new Error('ちがう仕事のメモ'); await page.click('#memoOk'); await page.locator('#cont.on').waitFor(); await say('メモをもらって、開発の手前まで来た');
  await page.locator('#relay .chip').first().click(); await page.locator('#memo.on.read').waitFor(); await page.click('#memoOk'); await page.waitForFunction(() => !document.querySelector('#memo').classList.contains('on')); console.log('メモを読み返せた');
  // 閉じて、もう一度開く → 続きから
  await page.goto(url); await page.locator('#resume').waitFor(); const label = await page.textContent('#resume'); if (!label.includes('開発')) throw new Error('続きの場所がちがう: ' + label); await page.click('#resume'); await until('#cont.on'); await page.click('#goJob'); await page.waitForFunction(() => window.__app.state().phase === 'mix'); console.log(label + ' で、開発から始まった');
  await page.goto(url + '?at=next&job=2'); await until('#cont.on');
  await page.click('#again'); await page.waitForFunction(() => window.__app.state().phase === 'storm' && window.__app.state().t > 1); console.log('はじめからに戻れた');
}
if (part.includes('b')) {
  // 開発の前半：まぜ方。弱い → 流れない → 高い → 正解
  await page.goto(url + '?at=next&job=2'); await until('#cont.on'); await page.click('#goJob');
  const mix = async (w, c, word) => { await until('#mix.on:not(.busy)'); for (const [k, n] of [['w', w], ['c', c]]) await page.locator(`#mix [data-key="${k}"] button`, { hasText: n }).click(); await page.click('#runMix'); await page.waitForFunction((x) => document.querySelector('#sayTitle').textContent.includes(x), word); await say(`水${w}、セメント${c}`); };
  await mix('多め', '少なめ', 'こわれた'); await mix('少なめ', '中くらい', '流れない'); await mix('中くらい', '多め', '高すぎる'); await mix('中くらい', '中くらい', '高すぎない');
  // 開発の後半：細いひび → 重すぎ → 正解（厚い壁）。もう1つの正解（鉄筋）は、あとで別に確かめる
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
  // 営業の後半：建設会社と工場に連絡して、届ける時間を決める（8時 → 13時 → 10時）
  await until('#deli.on .grp button'); for (const name of ['建設会社', '工場']) { await page.waitForTimeout(400); await page.locator('#lines .grp button', { hasText: name }).click(); await page.waitForFunction((n) => document.querySelector('#sayWho').textContent === n, name); await say(name + 'に連絡した'); }
  for (const [h, word] of [[8, '子どもが'], [13, 'クレーンの時間が'], [10, '届けられる']]) { await until('#deli.ready:not(.busy)'); await page.locator('#hour').fill(String(h)); await page.click('#runTrip'); await page.waitForFunction((x) => document.querySelector('#sayTitle').textContent.includes(x), word); await say(`${h}時で手配した`); }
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
  // 設計の後半：合っている所を押す → まちがいを3つ見つける
  await until('#chk.on'); await page.locator('#sheet [data-i="3"]').click(); await page.waitForFunction(() => document.querySelector('#sayTitle').textContent.includes('そこは')); await say('合っている所を押した');
  for (const [i, word] of [[2, '鉄筋がない'], [0, '1,990'], [1, 'つなぎ目']]) { await page.locator(`#sheet [data-i="${i}"]`).click(); await page.waitForFunction((x) => document.querySelector('#sayTitle').textContent.includes(x), word); await say('まちがいを見つけた'); }
  await until('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await until('#cont.on'); await say('製造管理の手前まで来た');
  // 製造管理：順番をまちがえる（工場が止まる）→ 直す → 3本そろう
  await page.click('#goJob'); await until('#week.on:not(.busy)');
  const card = (n) => page.locator('#tray button', { hasText: n }).click(), day = (n) => page.locator('#days button').nth(n - 1).click();
  const runPlan = async (word) => { await page.click('#runPlan'); await page.waitForFunction(() => document.querySelector('#week').classList.contains('busy')); await page.waitForTimeout(500); await page.mouse.click(view.width * 0.72, view.height * 0.4); await page.waitForFunction((w) => document.querySelector('#sayTitle').textContent.includes(w), word); await say('工場を動かした：' + word); };
  await card('材料'); await card('1,990'); await card('鉄筋'); await card('2,000'); await card('2,000'); await runPlan('組めていない');
  await day(2); await day(4); await card('鉄筋'); await card('1,990'); await runPlan('直すことに');
  await day(4); await day(6); await card('2,000'); await card('1,990'); await page.click('#runPlan'); await page.waitForFunction(() => document.querySelector('#sayTitle').textContent.includes('いける')); await page.waitForFunction(() => window.__app.state().call !== null); await say('電話が鳴った');
  // 予定が変わって、組み直す：2日目が、別の町の注文
  await until('#week.on:not(.busy)'); if (await page.locator('#days button.fixed').count() !== 1 || !(await page.locator('#days button').nth(1).getAttribute('class')).includes('fixed')) throw new Error('うまる日が、2日目に変わっていない');
  await card('材料'); await card('鉄筋'); await card('2,000'); await card('2,000'); await card('1,990'); await runPlan('そろった');
  await until('#take.on'); await say('次のバトンが出た'); await page.click('#take');
  await until('#cont.on'); await say('品質管理の手前まで来た');
  await page.click('#goJob'); await page.waitForFunction(() => window.__app.state().phase === 'look' && window.__app.state().t < 3); console.log('品質管理へ進めた');
}
if (part.includes('d')) {
  // 品質管理：とちゅうではなす（割れない）→ 3つ割る → 明日は休む（考え直す）→ 明日も確かめる
  await page.goto(url + '?at=next&job=6'); await until('#cont.on'); await page.click('#goJob'); const out = []; page.on('request', (r) => { if (!/^(blob|data):/.test(r.url())) out.push(r.url()); });
  const S = () => page.evaluate(() => window.__app.state()), hold = async (sel) => { await until('#press.on'); const b = await page.locator(sel).boundingBox(); await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.5); await page.mouse.down(); };
  // 前半：長さを測る（とちゅうではなす → 端まで）→ 3か所を見る
  await until('#hint.on:has-text("メジャー")'); const drag = async (d) => { const x = view.width * 0.35, y = view.height * 0.6; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + d, y + 4, { steps: 5 }); await page.mouse.up(); };
  await page.waitForTimeout(400); await drag(40); const tape = (await S()).tape; if (!(tape > 0.03 && tape < 0.9)) throw new Error('メジャーが、指についてこない: ' + tape); await say('とちゅうまで引いた'); await drag(view.width * 0.6); await drag(view.width * 0.6); await page.waitForFunction(() => document.querySelector('#sayTitle').textContent.includes('ぴったり')); await say('長さを測った');
  for (const name of ['内側', '角', '表面']) { await until('.mark.on'); await page.waitForTimeout(300); const b = await page.locator('.mark.on', { hasText: name }).boundingBox(); const at = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.id + '.' + e.className + ' ' + e.textContent.trim().slice(0, 8); }, [b.x + b.width / 2, b.y + b.height / 2]); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForFunction((n) => [...document.querySelectorAll('.mark.heard')].some((x) => x.textContent.includes(n)), name, { timeout: 15000 }).catch(async () => { const b2 = await page.locator('.mark.on', { hasText: name }).boundingBox().catch(() => null); throw new Error(`${name}の札を押せない：押した所にあった物 ${at}／${JSON.stringify(b)} → ${JSON.stringify(b2)}／${JSON.stringify(await S())}`); }); await say(name + 'を見た'); }
  await hold('#press'); await page.waitForTimeout(250); await page.mouse.up(); await page.waitForTimeout(300); if ((await S()).ends !== 0) throw new Error('はなしたのに、割れた'); await say('とちゅうではなした');
  for (let i = 1; i <= 3; i++) { await hold(i % 2 ? '#press' : 'canvas'); await page.waitForFunction((n) => window.__app.state().ends === n, i); await page.mouse.up(); await say(i + '個目が割れた'); }
  await until('#cards.on'); await page.locator('#cards .card', { hasText: '明日は休む' }).click(); await page.waitForFunction(() => document.querySelector('#sayTitle').textContent.includes('本当に')); await say('明日は休む、を選んだ');
  await page.locator('#cards .card', { hasText: '同じように' }).click(); await until('#take.on'); await say('最後のバトンが出た'); await page.click('#take'); await until('#cont.on'); await say('町へ行く手前'); await page.click('#goJob');
  // 終わり：最後の1本を入れる → バトンを選ぶ → 選び直す → はじめへ
  await until('#hint.on:has-text("引っぱる")'); await page.mouse.move(view.width / 2, view.height * 0.9); await page.mouse.down(); await page.mouse.move(view.width / 2 + 40, view.height * 0.1, { steps: 8 }); await page.mouse.up();
  await page.waitForFunction(() => window.__app.state().done !== null, null, { timeout: 15000 }).catch(async () => { throw new Error('最後の箱が入らない: ' + JSON.stringify(await page.evaluate(() => ({ ...window.__app.state(), under: document.elementFromPoint(innerWidth / 2, innerHeight * 0.9)?.id, hint: document.querySelector('#hint').textContent, memo: document.querySelector('#memo').className })))); }); await say('最後の1本が入った');
  for (const name of ['子ども', '旅館の人', 'おばあさん']) { const m = page.locator('.mark.on:not(.wait)', { hasText: name }); await until('.mark.on:not(.wait)'); await page.waitForTimeout(500); await m.click(); await page.waitForFunction((n) => document.querySelector('#sayWho').textContent === n, name); await say(name + 'に、もう一度聞いた'); }
  await until('#choose.on'); await say('6つのバトンが並んだ'); await page.locator('#picks button', { hasText: '設計' }).click(); await until('#end.on'); await page.waitForTimeout(500); await page.screenshot({ path: `out/probe/baton-end-${process.argv[2] ?? 'phone'}.png` }); await say('設計を選んだ');
  await page.click('#other'); await until('#choose.on'); await page.locator('#picks button', { hasText: '開発' }).click(); await until('#end.on'); await say('開発を選び直した');
  if (out.length) throw new Error('通信している: ' + out.join(' ')); console.log('選んだバトンは、どこにも送っていない');
  await page.click('#restart'); await page.waitForFunction(() => window.__app.state().phase === 'intro'); console.log('はじめに戻れた');
}
if (outside.length) errs.push('外から読み込んでいる: ' + outside.join(' '));
console.log(errs.length ? 'エラー: ' + errs.join(' / ') : 'エラーなし'); if (errs.length) process.exitCode = 1;
await browser.close(); server.close();
