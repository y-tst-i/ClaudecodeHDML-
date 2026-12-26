// 確認用の版：決めた場面からすぐ始まり、上の帯の仕事名を押すと、ほかの場面へ飛べる。学生に送るのは index.html のほう。
//   node scripts/review-baton.mjs 製造管理だけ pm   （se：技術営業、mix：開発、ei：営業、ds：設計、pm：製造管理、look：品質管理、fin：終わり）
import { readFile, writeFile } from 'node:fs/promises';
const [, , name, scene] = process.argv, dir = 'out/infratec-baton';
const html = await readFile(`${dir}/index.html`, 'utf8');
if (!html.includes('<head>')) throw new Error('head がない');
await writeFile(`${dir}/${name}.html`, html.replace('<head>', () => `<head><script>window.__review='?at=${scene}'</script>`));
console.log('→', `${dir}/${name}.html`);
