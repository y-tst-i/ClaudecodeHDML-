import * as THREE from 'three';
import { AMB, noOutline } from './toon.js';
import { smooth, clamp01, LOT, PAL } from './town.js';
import { makeTruck } from './box.js';
import { person, label, walk } from './se.js';
import * as EI from './ei.js';

// 3つ目の仕事「営業」の後半：建設会社と工場に連絡して、箱を届ける時間を決める。
// クレーンや通学の時間の手配は、建設会社の仕事。営業は、その条件を聞いて工場とつなぐ（採用担当の話より）。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { call: [{ i: 連絡した相手, t }], at: 着く時刻 7〜15（時）, run: [{ t: 手配した時刻, at }] }

export const H0 = 7, H1 = 17, WORK = 2;   // 時間の帯は 7時〜17時。箱をおろすのに2時間
// 連絡する相手：聞ける話。ROWS は、その話で分かる「使える時間」の帯（from〜to 時）
export const CALLS = [
  { name: '建設会社', title: '「クレーンは、\n10時から2時まで\n借りてあります。」', sub: '通学の時間は、トラックを入れない約束。', pitch: 0.72 },
  { name: '工場', title: '「朝いちばんに出れば、\n9時には着くよ。」', sub: '工場からの道のりも、予定に入れる。', pitch: 0.9 },
];
export const ROWS = [{ i: 0, name: '通れる道', from: 9, to: 15 }, { i: 0, name: 'クレーン', from: 10, to: 14 }, { i: 1, name: 'トラック', from: 9, to: 17 }];
export const newTrip = () => ({ call: [], at: 7, run: [] });
const I1 = 5.0, REACT = 3.8, RUN = 2.8, OKT = 4.8, E1 = 5.2;
const setAt = (a) => (a.call.length === CALLS.length ? a.call.at(-1).t + REACT : Infinity);
const why = (h) => (h < 9 ? 'child' : h < 10 ? 'early' : h + WORK <= 14 ? 'ok' : h < 14 ? 'short' : 'gone');
const NG = {
  child: ['子どもが、\nまだ歩いている。', '通学の時間は、トラックを入れない約束だった。'], early: ['クレーンが、\nまだ来ていない。', 'トラックだけ早く着いても、箱をおろせない。'],
  short: ['とちゅうで、\nクレーンの時間が\n終わってしまう。', 'おろすのに、2時間かかる。'], gone: ['クレーンが、\nもういない。', 'おろすのに、2時間かかる。'],
};
const okAt = (a) => { const l = a.run.at(-1); return l && why(l.at) === 'ok' ? l.t + RUN : Infinity; };
export const calling = (t, a) => t >= I1 && a.call.length < CALLS.length && (!a.call.length || t > a.call.at(-1).t + 0.5);
export const setting = (t, a) => t >= setAt(a) && okAt(a) === Infinity && t >= (a.run.at(-1)?.t ?? -9) + RUN;
export const stops = (a) => [I1, ...(a.call.length === CALLS.length ? [setAt(a)] : []), ...(okAt(a) < Infinity ? [okAt(a) + OKT, okAt(a) + OKT + E1] : [])];
export function view(t, a) {
  if (t < I1) return { key: 'i0', title: '注文のあとも、\n営業の仕事は続く。', sub: '次は、箱を届ける日の段取りを決める。' };
  const l = a.run.at(-1), n = a.run.length, c = a.call.at(-1), e = t - okAt(a);
  if (e >= OKT + E1) return { key: 'e2', title: 'この現場に合う箱を、\nこれから設計する。', sub: '次のバトンは、設計へ。', take: e > OKT + E1 + 0.8 };
  if (e >= OKT) return { key: 'e1', title: '製品が届くまで、\n営業が支える。', sub: '工場との打ち合わせも、納品の手配もする。' };
  if (e >= 0) return { key: 'e0', title: `${l.at}時に、\n届けられる。`, sub: '建設会社と工場、両方の都合が合った。', good: 1 };
  if (l && t < l.t + RUN) return { key: 'run' + n, title: `${l.at}時に着く\n予定にすると……`, sub: '青いトラックで、予定どおりにいくか確かめる。', panel: 1, busy: 1 };
  if (l) return { key: 'r' + n, title: NG[why(l.at)][0], sub: NG[why(l.at)][1], panel: 1, bad: 1 };
  if (t >= setAt(a)) return { key: 'q', title: '箱をおろす2時間を、\nどこに置く？', sub: '黒い帯を、青い帯が3つとも重なる所へ動かす。', panel: 1 };
  if (c) return { key: 'c' + a.call.length, who: CALLS[c.i].name, title: CALLS[c.i].title, sub: CALLS[c.i].sub, pitch: CALLS[c.i].pitch, panel: 1 };
  return { key: 'k', title: 'いつ届けられるか、\n両方に聞く。', sub: '現場の都合と、工場の都合をつなぐ。', panel: 1 };
}
export const state = (t, a) => ({ ...EI.state(0, { done: null }), baton: smooth(-0.2, 1.2, t - okAt(a) - OKT - E1), batonTint: 3 });
export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, W = tv * aspect, sway = Math.sin(AMB.value * 0.13) * 0.04, k = smooth(0, 1.6, t), end = smooth(0, 1.4, t - okAt(a) - OKT), low = smooth(I1 - 0.6, I1 + 0.6, t) * (1 - smooth(0, 1.2, t - okAt(a)));
  const dist = Math.max(4.9 / W, 9.0) * (1.08 - 0.08 * k), z = wide ? dist * W * 0.17 : 0;
  return { yaw: 0.2 + sway, pitch: 0.52, dist, x: (wide ? 2.6 : 2.55) - z - 0.6 * end, y: (wide ? 0.4 : 0.6) - (wide ? 0 : (aspect < 0.52 ? 0.7 : 0.1) * low), z: 1.2 };
}
export function createDeli(scene) {
  const root = new THREE.Group(); scene.add(root);
  const you = person({ coat: PAL.blue, pants: '#2b3040', helmet: '#ffffff' }), ty = label('あなた', true); you.g.position.set(1.0, 0, 1.35); you.g.rotation.y = 0.5; you.g.scale.setScalar(1.5); root.add(you.g, ty); ty.position.set(1.0, 1.28, 1.35);
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.05), noOutline(new THREE.MeshBasicMaterial({ color: '#23262b' }))); phone.position.set(0.02, -0.22, 0.02); you.armR.add(phone);
  // 予定のトラックとクレーン（青くすける）
  const blue = noOutline(new THREE.MeshBasicMaterial({ color: '#3fb4e8', transparent: true, opacity: 0.6 })), truck = makeTruck(PAL.blue); truck.scale.setScalar(1.75); truck.rotation.y = Math.PI; truck.traverse((m) => { if (m.isMesh) m.material = blue; }); root.add(truck);
  const cr = new THREE.Group(); cr.position.set(LOT.x, 0, LOT.z); root.add(cr); const cm = blue.clone(), add = (g, p, r = 0) => { const m = new THREE.Mesh(g, cm); m.position.set(...p); m.rotation.z = r; cr.add(m); }, B = (w, h, d) => new THREE.BoxGeometry(w, h, d); add(B(1.3, 0.24, 0.6), [0, 0.2, 0]); add(B(0.62, 0.34, 0.56), [-0.2, 0.48, 0]); add(B(0.3, 0.42, 0.52), [0.46, 0.5, 0]); add(B(2.1, 0.12, 0.12), [-0.95, 1.5, 0], -0.85);
  const kids = [['#e8c25a', 0], ['#d96a7c', 0.45], ['#6aa6b8', 0.95]].map(([coat, dx]) => { const p = person({ coat, pants: '#3b4c6e' }); p.g.scale.setScalar(1.05); p.dx = dx; root.add(p.g); return p; });
  const mark = label('！', true); mark.scale.multiplyScalar(1.6); root.add(mark);
  function update(on, t, a) {
    root.visible = on; if (!on) return;
    const l = a.run.at(-1), k = l ? t - l.t : -1, w = l ? why(l.at) : '', e = t - okAt(a), out = 1 - smooth(OKT - 0.6, OKT, e), moved = l && t >= l.t + RUN && w !== 'ok' && a.at !== l.at, show = k < 0 || moved ? 0 : smooth(0, 0.3, k) * out;
    const stop = w === 'child' ? 6.0 : 4.55; truck.visible = show > 0.01; blue.opacity = 0.62 * show; truck.position.set(stop + (10.5 - stop) * (1 - clamp01(k / 1.8)) ** 2, 0, 1.35);
    const here = w === 'ok' || w === 'short' ? 1 : 0; cr.visible = show > 0.01 && here > 0; cm.opacity = 0.62 * show * smooth(0.6, 1.2, k);
    kids.forEach((p, i) => { p.g.visible = show > 0.01 && w === 'child'; const x = 5.4 - p.dx - 0.35 * k; p.g.position.set(Math.max(3.4 - p.dx, x), 0.03 * Math.abs(Math.sin(t * 7 + i)), 1.0 + i * 0.16); p.g.rotation.y = -Math.PI / 2; walk(p, 0.8, t * 7 + i); });
    mark.visible = show > 0.5 && k > 1.9 && w !== 'ok'; mark.position.set(truck.position.x, 1.45 + 0.05 * Math.abs(Math.sin(t * 5)), 1.35);
    const c = a.call.at(-1), call = c && t - c.t < 3.4 && e < 0 ? 1 : 0, joy = e >= 0 && e < 2.2 ? Math.abs(Math.sin(e * 5.4)) * (1 - e / 2.2) : 0; phone.visible = e < OKT;
    you.g.position.y = 0.14 * joy; you.armR.rotation.set(-2.45 * call - 2.4 * joy, 0, 0.16 + 0.35 * call); you.armL.rotation.set(-2.4 * joy - 0.4 * call * Math.abs(Math.sin(t * 3)), 0, -0.16); you.head.rotation.x = 0.03 * Math.sin(AMB.value * 1.3) + 0.14 * call * Math.sin((t - (c?.t ?? 0)) * 6) ** 2; you.head.rotation.z = -0.12 * call;
    ty.visible = e < OKT;
  }
  return { update };
}
