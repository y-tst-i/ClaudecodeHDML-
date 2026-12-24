// 採用サイト（recruit/・recruit-light/・recruit-lens/・recruit-concrete/・recruit-under/・recruit-tap/・recruit-draft/）で使う文字だけを切り出した Web フォントを取ってきて recruit/src/fonts/ に置く。
//   node scripts/fetch-recruit-fonts.mjs
// 文章（content.js など）を変えたら、もう一度実行する（新しい文字が入るように）。
// 名前の入力に備えて、ひらがな・カタカナ・英数字はすべて入れる。漢字の名前は端末の書体で出る。
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';

// css：どの CSS に入れるか。fonts-extra.css は試作C（雰囲気違い）だけが読む
const FONTS = [
  { family: 'Zen Maru Gothic', weights: [700], file: 'maru', css: 'fonts.css' },
  { family: 'Zen Kaku Gothic New', weights: [400, 500, 700], file: 'kaku', css: 'fonts.css' },
  { family: 'Zen Old Mincho', weights: [600], file: 'mincho', css: 'fonts-extra.css' },
  { family: 'IBM Plex Mono', weights: [500], file: 'mono', css: 'fonts-extra.css', ascii: true },
];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

const srcs = [];
for (const dir of ['recruit', 'recruit-light', 'recruit-lens', 'recruit-concrete', 'recruit-under', 'recruit-tap', 'recruit-draft']) {
  const files = await readdir(`${dir}/src`).catch(() => null); if (!files) continue;
  srcs.push(`${dir}/index.html`, ...files.filter((f) => f.endsWith('.js')).map((f) => `${dir}/src/${f}`));
}
let text = '';
for (const f of srcs) text += await readFile(f, 'utf8');
const set = new Set([...text].filter((c) => c.codePointAt(0) > 0x7f));
for (let c = 0x20; c < 0x7f; c++) set.add(String.fromCodePoint(c));
for (let c = 0x3041; c <= 0x30ff; c++) set.add(String.fromCodePoint(c));   // ひらがな・カタカナ
for (const c of '、。・「」『』（）！？ー〜…　') set.add(c);
const chars = [...set].sort().join('');
console.log('文字数', set.size);

await mkdir('recruit/src/fonts', { recursive: true });
for (const f of await readdir('recruit/src/fonts')) await unlink(`recruit/src/fonts/${f}`);
// 文字が多すぎると Google は text= を無視して普通の分割CSSを返す。400字ずつに分けて取り、同じ書体名で並べる
const CHUNK = 400, chunks = [];
for (let i = 0; i < chars.length; i += CHUNK) chunks.push(chars.slice(i, i + CHUNK));
const css = { 'fonts.css': '/* scripts/fetch-recruit-fonts.mjs が作る。手で直さない */\n', 'fonts-extra.css': '/* scripts/fetch-recruit-fonts.mjs が作る。手で直さない */\n' };
for (const f of FONTS) {
  for (const w of f.weights) {
    const parts = f.ascii ? [Array.from({ length: 95 }, (_, i) => String.fromCodePoint(32 + i)).join('')] : chunks;
    for (const [ci, part] of parts.entries()) {
      const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.family)}:wght@${w}&display=swap&text=${encodeURIComponent(part)}`;
      const res = await fetch(url, { headers: { 'user-agent': UA } });
      if (!res.ok) throw new Error(`${f.family} ${w}: ${res.status}`);
      const sheet = await res.text();
      const urls = [...sheet.matchAll(/url\((https:[^)]+)\)/g)];
      if (urls.length !== 1) throw new Error(`${f.family} ${w}: 切り出しが効いていない（URL ${urls.length} 個）`);
      const bin = Buffer.from(await (await fetch(urls[0][1], { headers: { 'user-agent': UA } })).arrayBuffer());
      const name = `${f.file}-${w}-${ci}.woff2`;
      await writeFile(`recruit/src/fonts/${name}`, bin);
      const range = [...new Set([...part].map((c) => c.codePointAt(0)))].map((c) => `U+${c.toString(16)}`).join(',');
      css[f.css] += `@font-face { font-family: "${f.family}"; font-weight: ${w}; font-display: swap; src: url("./fonts/${name}") format("woff2"); unicode-range: ${range}; }\n`;
      console.log('✓', name, `${(bin.length / 1024).toFixed(0)}KB`);
    }
  }
}
for (const [name, text] of Object.entries(css)) await writeFile(`recruit/src/${name}`, text);
