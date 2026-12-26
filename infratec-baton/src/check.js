import { smooth } from './town.js';
import * as DS from './ds.js';

// 4つ目の仕事「設計」の後半：図面を見直して、まちがいを3つ見つける（図面は index.html の SVG）。
//   a = { found: [{ i: どのまちがい 0〜2, t }], miss: [{ i: 合っている所 3〜6, t }] }
export const newCheck = () => ({ found: [], miss: [] });
const I1 = 4.8, REACT = 3.8, OKT = 4.8;
export const FIX = [
  { title: '見つけた。\n正しくは「1,990」。', sub: '1,900のままつくると、大きなすき間ができる。' },
  { title: '見つけた。\nつなぎ目は「5」。', sub: '50のままだと、箱が現場に収まらない。' },
  { title: '見つけた。\n上の鉄筋がない。', sub: '車の重さを受ける所。このままだと、こわれる。' },
];
const okAt = (a) => (a.found.length === 3 ? a.found[2].t + REACT : Infinity);
export const looking = (t, a) => t >= I1 && a.found.length < 3;
export const done = (t, a) => t >= okAt(a);
export const stops = (a) => [I1, ...(okAt(a) < Infinity ? [okAt(a), okAt(a) + OKT] : [])];
export function view(t, a) {
  if (t < I1) return { key: 'i0', title: '工場へ送る前に、\n図面をもう一度見直す。', sub: 'まちがいがあると、そのまま製品になってしまう。' };
  const l = a.found.at(-1), n = a.found.length, e = t - okAt(a);
  if (e >= OKT) return { key: 'e1', title: 'この図面で、\n工場が動きだす。', sub: '次のバトンは、製造管理へ。', take: e > OKT + 0.8 };
  if (e >= 0) return { key: 'e0', title: 'まちがいは、\nもうない。', sub: '最後に、先輩にも見てもらう。', panel: 1, good: 1 };
  const m = a.miss.at(-1), tip = t - Math.max(okAt(a) === Infinity ? 0 : t, I1, l?.t ?? 0, m?.t ?? 0) > 9 ? [0, 1, 2].find((i) => !a.found.some((f) => f.i === i)) : undefined;   // 9秒手が止まったら、次に見る所を光らせる
  if (m && (!l || m.t > l.t)) return { key: 'm' + m.t, title: 'そこは、\n合っている。', sub: '「正しい内容」とちがう所を、押そう。', panel: 1, bad: 1, tip };
  if (l) return { key: 'f' + n, who: `${n} / 3`, title: FIX[l.i].title, sub: FIX[l.i].sub, panel: 1, good: 1, tip };
  return { key: 'q', title: '図面の中に、\nまちがいが3つある。', sub: '「正しい内容」とちがう所を、押そう。', panel: 1, tip };
}
export const state = (t, a) => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, baton: smooth(-0.2, 1.2, t - okAt(a) - OKT), batonTint: 4 });
// うしろの絵は「ぴったり収まった」所のまま
export function camParams(t, a, aspect, plan) { const p = DS.camParams(DS.readyAt(plan), plan, aspect); if (aspect < 0.8) p.y += 0.3; return p; }   // スマホ：札が図面の後ろに半分かくれないように
