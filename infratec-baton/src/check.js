import { smooth } from './town.js';
import * as DS from './ds.js';

// 4つ目の仕事「設計」の後半：図面を見直して、まちがいを3つ見つける（図面は index.html の SVG）。
//   a = { found: [{ i: どのまちがい, t }], miss: 最後にちがう所を押した時刻 | null }
export const newCheck = () => ({ found: [], miss: null });
const I1 = 4.8, REACT = 3.8, OKT = 4.8;
export const FIX = [
  { title: '「1,900」ではなく、\n「1,990」。', sub: 'このままつくると、大きなすき間ができる。' },
  { title: 'つなぎ目は、\n「50」ではなく「5」。', sub: '1けたちがうだけで、箱が収まらない。' },
  { title: '上の鉄筋が、\n抜けていた。', sub: '車の重さを、いちばん受ける所。' },
];
const okAt = (a) => (a.found.length === 3 ? a.found[2].t + REACT : Infinity);
export const looking = (t, a) => t >= I1 && a.found.length < 3;
export const done = (t, a) => t >= okAt(a);
export const stops = (a) => [I1, ...(okAt(a) < Infinity ? [okAt(a), okAt(a) + OKT] : [])];
export function view(t, a) {
  if (t < I1) return { key: 'i0', title: '工場へ送る前に、\nもう一度見直す。', sub: '図面のまちがいは、そのまま製品になってしまう。' };
  const l = a.found.at(-1), n = a.found.length, e = t - okAt(a);
  if (e >= OKT) return { key: 'e1', title: 'この図面で、\n工場が動きだす。', sub: '次のバトンは、製造管理へ。', take: e > OKT + 0.8 };
  if (e >= 0) return { key: 'e0', title: 'まちがいは、\nもうない。', sub: '自分で見て、先輩にも見てもらう。それが設計。', panel: 1, good: 1 };
  if (a.miss !== null && (!l || a.miss > l.t)) return { key: 'm' + a.miss, title: 'そこは、\n合っている。', sub: '下の「決めたこと」と、くらべてみよう。', panel: 1, bad: 1 };
  if (l) return { key: 'f' + n, who: `${n} / 3`, title: FIX[l.i].title, sub: FIX[l.i].sub, panel: 1, good: 1 };
  return { key: 'q', title: '図面の中に、\nまちがいが3つ。', sub: '「決めたこと」とくらべて、ちがう所をタップ。', panel: 1 };
}
export const state = (t, a) => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, baton: smooth(-0.2, 1.2, t - okAt(a) - OKT), batonTint: 4 });
// うしろの絵は「ぴったり収まった」所のまま
export function camParams(t, a, aspect, plan) { const p = DS.camParams(DS.readyAt(plan), plan, aspect); if (aspect < 0.8) p.y += 0.3; return p; }   // スマホ：札が図面の後ろに半分かくれないように
