// バトン：すべての場面を、いろいろな画面の大きさで開き、文字と操作の箱が重なっていないか、はみ出していないかを調べる。
//   node scripts/overlap-baton.mjs [n/m]   （m 個に分けた n 番目だけ。同時に走らせてよい）   KEYS=chk0,chk2 で場面をしぼる
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { SHOTS } from './baton-shots.mjs';
const SIZES = (process.env.SIZES ?? '390x664,375x553,360x640,390x844,1148x590,1280x577,1366x625,1536x730,1920x950,960x480,768x960').split(',').map((x) => x.split('x').map(Number));
const [n, m] = (process.argv[2] ?? '1/1').split('/').map(Number), keys = process.env.KEYS?.split(','), list = SHOTS.filter(([k], i) => (keys ? keys.includes(k) : i % m === n - 1));
const html = await readFile('out/infratec-baton/index.html'), server = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }); await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const bad = {}; let count = 0;
for (const [k, q, T] of list) {
  const page = await browser.newPage({ viewport: { width: 390, height: 664 } });
  await page.addInitScript(() => { window.__hq = true; window.__ms = 1000; performance.now = () => window.__ms; });
  await page.goto(`http://localhost:${server.address().port}/${q}`); await page.waitForFunction(() => window.__app); await page.evaluate((T) => { window.__ms += (T - window.__app.state().t) * 1000; }, T); await page.waitForTimeout(700);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(260); count++;
    const out = await page.evaluate(() => {
      const W = innerWidth, H = innerHeight, on = (e) => getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.3, all = (s) => [...document.querySelectorAll(s)].filter(on), box = (e, name) => [...(name === '文' ? e.getClientRects() : [e.getBoundingClientRect()])].map((r) => ({ name: name + (name === '文' ? '' : ':' + (e.id || e.textContent.trim().slice(0, 8))), l: r.left, t: r.top, r: r.right, b: r.bottom }));
      const say = document.querySelector('#say.on') && on(document.querySelector('#say')) ? [...document.querySelectorAll('#say span')].flatMap((e) => box(e, '文')) : [];
      const ops = all('#lab.on,#fit.on,#week.on,#choose.on,#end.on,.box.on,#chk.on #rules,#goods.on,#cards.on,#exam.on,#press.on,#hint.on,#take.on,#cont.on,#intro').filter((e) => e.id !== 'intro' || document.body.dataset.phase === 'intro').flatMap((e) => box(e, '箱')), marks = all('.mark.on').flatMap((e) => box(e, '札'));
      const top = [...(getComputedStyle(document.querySelector('#relay')).opacity > 0.3 ? all('#relay span, #relay .chip').filter((e) => e.offsetWidth) : []), ...all('#bar .logo, #sound')].flatMap((e) => box(e, '上'));
      const hit = (a, b, p = 0) => a.l < b.r - p && b.l < a.r - p && a.t < b.b - p && b.t < a.b - p, res = [];
      for (const [A, B] of [[say, ops], [say, top], [say, marks], [ops, top], [ops, marks], [top, marks]]) for (const a of A) for (const b of B) if (hit(a, b, 1)) res.push(`${a.name}×${b.name}(${Math.round(Math.min(a.b, b.b) - Math.max(a.t, b.t))}px)`);
      for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) if (hit(marks[i], marks[j], 1)) res.push(`${marks[i].name}×${marks[j].name}`);
      for (let i = 0; i < ops.length; i++) for (let j = i + 1; j < ops.length; j++) if (hit(ops[i], ops[j], 1) && !/rules/.test(ops[j].name)) res.push(`${ops[i].name}×${ops[j].name}`);
      for (const a of [...say, ...ops, ...marks, ...top]) if (a.l < -1 || a.t < -1 || a.r > W + 1 || a.b > H + 1) res.push(`はみ出し ${a.name}`);
      for (const e of document.querySelectorAll('#ui button, #ui .btn')) if (on(e) && !e.matches('.mark, .chip') && e.offsetWidth && e.scrollWidth > e.clientWidth + 1) res.push(`字があふれる ${e.id || e.textContent.trim().slice(0, 10)}`);
      if (say.length) { for (const e of document.querySelectorAll('#sayTitle span')) if (e.getClientRects().length > 1) res.push('見出しが折り返す ' + e.textContent); if (W >= 390 && document.querySelector('#saySub span')?.getClientRects().length > 1) res.push('下の文が折り返す ' + document.querySelector('#saySub').textContent); }
      const memo = document.querySelector('#memo.on article'); if (memo && memo.scrollHeight > memo.clientHeight + 1) res.push(`メモが入りきらない(${memo.scrollHeight - memo.clientHeight}px)`);
      return [...new Set(res)];
    });
    if (out.length) (bad[k] ??= []).push(`${width}x${height}: ${out.join(' / ')}`);
  }
  await page.close();
}
for (const [k, v] of Object.entries(bad)) console.log(`■ ${k}\n   ${v.join('\n   ')}`);
console.log(`${n}/${m}：${list.length}場面 × ${SIZES.length}の大きさ、重なり ${Object.values(bad).flat().length}件（${count}通り）`); if (Object.keys(bad).length) process.exitCode = 1;
await browser.close(); server.close();
