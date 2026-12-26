// 書体（Noto Sans JP・SIL Open Font License）を、バトンで使う字だけにして、ファイルの中に入れる。開いた時に外から読み込まないため。
//   node scripts/baton-font.mjs          … 足りない字があれば、取り直す
//   node scripts/baton-font.mjs --check  … 足りない字があれば、止める（ビルドの前に自動で走る）
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
const root = 'infratec-baton', dir = `${root}/src/assets/fonts`, W = [500, 700, 900];
const files = [`${root}/index.html`, ...(await readdir(`${root}/src`)).filter((f) => /\.js$/.test(f)).map((f) => `${root}/src/${f}`)];
let text = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + 'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろわをんァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロワヲンヴー、。「」『』…・！？（）／：※○×▼－　';
for (const f of files) text += (await readFile(f, 'utf8')).replace(/(^|\s)\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');   // コメントの字は入れない
const need = [...new Set(text)].filter((c) => c >= ' ').sort(), have = new Set(await readFile(`${dir}/chars.txt`, 'utf8').catch(() => ''));
const lack = need.filter((c) => !have.has(c));
if (!lack.length) { console.log(`書体：${need.length}字、すべて入っています`); process.exit(0); }
if (process.argv[2] === '--check') { console.error(`書体に無い字：${lack.join('')}\n  node scripts/baton-font.mjs で取り直してください`); process.exit(1); }
await mkdir(dir, { recursive: true });
const ua = { headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' } };
for (const w of W) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@${w}&text=${encodeURIComponent(need.join(''))}`, ua)).text(), url = css.match(/url\((https:[^)]+)\)/)?.[1];
  if (!url || (css.match(/@font-face/g) ?? []).length !== 1) throw new Error('書体を取れない: ' + css.slice(0, 200));
  const buf = Buffer.from(await (await fetch(url, ua)).arrayBuffer()); if (buf.subarray(0, 4).toString() !== 'wOF2') throw new Error('woff2 ではない'); await writeFile(`${dir}/noto-${w}.woff2`, buf); console.log(w, Math.round(buf.length / 1024) + 'KB');
}
await writeFile(`${dir}/chars.txt`, need.join('')); console.log(`書体：${need.length}字を入れました`);
