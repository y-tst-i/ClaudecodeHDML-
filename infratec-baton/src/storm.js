import * as THREE from 'three';
import { smooth, clamp01, CROSS, PAL } from './town.js';
import { AMB, toon } from './toon.js';
import { person } from './se.js';

// はじめ「大雨の夜」：水路がこわれ、町が分かれる。両側の3人に話を聞くと、依頼が届く。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { hear: [{ i: だれ, t: 聞いた時刻 }] }

export const T = { rise: 3.2, crack: 7.0, fall: 8.8, flood: 9.7, split: 13.0, ask: 16.0 };
const REACT = 3.8, REQ = 3.4;
// 傘をさした3人：立っている所（flood の外）と、聞ける話
export const VOICES = [
  { name: '子ども', at: [-2.6, 0, 0.75], title: '「学校は、\nこの川の\n向こうなんだ。」', sub: '毎朝歩く道が、なくなった。', pitch: 1.5 },
  { name: '旅館の人', at: [-3.45, 0, -2.6], title: '「お客さんが、\n来られない。」', sub: '道がないと、旅館は休むしかない。', pitch: 1.0 },
  { name: 'おばあさん', at: [4.9, 0, 4.9], title: '「病院へは、\nこの道しか\nないのよ。」', sub: '何かあった時に、間に合わない。', pitch: 1.2 },
];
const reqAt = (a) => (a.hear.length === 3 ? a.hear[2].t + REACT : Infinity);
export const batonAt = (a) => reqAt(a) + REQ;
export const asking = (t, a) => t >= T.ask + 0.6 && a.hear.length < 3 && (!a.hear.length || t > a.hear.at(-1).t + 0.6);
export const stops = (a) => [3.6, T.crack, T.fall, T.split, T.ask, ...(a.hear.length === 3 ? [reqAt(a), batonAt(a)] : [])];   // 道路が落ちる直前でも、一度止まる
export const askCam = (t, a) => smooth(T.split - 0.3, T.ask + 0.8, t) * (1 - smooth(-0.2, 1.8, t - reqAt(a)));   // 話を聞く間だけ、3人が見えるように引く
export const FLASH = [1.5, 4.7, T.fall];

export function view(t, a) {
  if (t < 0.6) return { key: '-' };
  if (t < 3.6) return { key: 0, title: 'ある大雨の夜。', sub: '温泉の町に、雨が降りつづいた。' };
  if (t < T.crack) return { key: 1, title: '水路の水かさが、\n上がっていく。', sub: '道路は、水路の上を渡っている。' };
  if (t < T.fall + 0.25) return { key: 2, title: '道路の下には、\n古いボックスカルバート。', sub: '道路の下で水を通す、箱の形のコンクリート製品。' };
  if (t < T.split) return { key: 3, title: 'こわれた。', sub: '道路が落ちて、水があふれた。' };
  if (t < T.ask) return { key: 4, title: '町が、東と西に\n分かれてしまった。', sub: '通学路も、旅館への道も、通れない。' };
  if (t >= batonAt(a)) return { key: 7, title: 'この依頼を、\n6つの仕事でつなぐ。', sub: '最初のバトンは、技術営業へ。', take: t > batonAt(a) + 0.8, relay: 1 };
  if (t >= reqAt(a)) return { key: 6, title: '「早く、\n元に戻してほしい。」', sub: '町の役所から、依頼が届いた。', cls: 'req', good: 1 };
  if (a.hear.length) { const h = a.hear.at(-1), v = VOICES[h.i]; return { key: 'v' + h.i, who: v.name, title: v.title, sub: v.sub, pitch: v.pitch }; }
  return { key: 5, title: '町の人に、\n話を聞こう。', sub: '道の両側で、3人が困っている。', hint: '「！」の人を押す' };
}
const ease = (x) => 1 - (1 - clamp01(x)) ** 3;
export function state(t, a) {
  const level = smooth(T.rise, T.crack + 0.6, t) * (1 - 0.3 * smooth(T.fall + 1, T.fall + 3, t)), b = batonAt(a);
  return {
    night: smooth(0, 3.5, t), flash: 0, rain: smooth(0, 2.6, t) * (1 - 0.55 * smooth(T.split, T.ask + 2, t)), level,
    crack: smooth(T.crack + 0.3, T.fall - 0.1, t), fall: t >= T.fall ? t - T.fall : -1, flood: t >= T.flood ? 0.4 + 4.4 * ease((t - T.flood) / 5) : 0,
    stopCars: t >= T.fall, pad: 0.06 * smooth(0, 2, t - b), baton: smooth(-0.4, 1.2, t - b),
  };
}

// ---------- 傘をさした3人 ----------
export function createVoices(scene) {
  const root = new THREE.Group(); scene.add(root);
  const mk = (coat, pants, umb, k, look = {}) => {
    const p = person({ coat, pants, ...look }), add = (geo, col, pos) => { const m = new THREE.Mesh(geo, toon({ color: col })); m.position.set(...pos); m.castShadow = true; u.add(m); return m; }, u = new THREE.Group(); p.g.add(u);
    u.position.set(0.12, 0.42, 0.06); u.rotation.z = -0.1; add(new THREE.CylinderGeometry(0.009, 0.009, 0.52, 8), '#3b4048', [0, 0.22, 0]);
    add(new THREE.SphereGeometry(0.3, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 0.62, 1), umb, [0, 0.32, 0]); p.armR.rotation.set(-1.7, 0, 0.1); p.g.scale.setScalar(k); root.add(p.g); return { ...p, u };
  };
  const P = [mk('#e8c25a', '#3b4c6e', PAL.y, 1.9), mk('#8a3f4d', '#33343c', PAL.r, 2.3, { style: 'bun' }), mk('#7a6aa0', '#4a4640', '#8fb6d9', 2.1, { style: 'bun', hair: '#c9c4bd' })];
  P.forEach((p, i) => p.g.position.set(...VOICES[i].at));
  function update(on, t, a) {
    root.visible = on && t > T.fall + 1.5; if (!root.visible) return;
    P.forEach((p, i) => {
      const h = a.hear.find((x) => x.i === i), k = h ? t - h.t : -1, talk = k >= 0 && k < 2.6 ? 1 : 0;
      p.g.rotation.y = Math.atan2(CROSS.x - VOICES[i].at[0], CROSS.z - VOICES[i].at[2]) + (h ? 0.7 * smooth(0, 0.4, k) * (i === 2 ? -1 : 1) : 0);   // 川を見ていて、話しかけると、こちらを向く
      p.g.position.y = talk ? 0.05 * Math.abs(Math.sin(k * 6)) * (1 - k / 2.6) : 0; p.head.rotation.x = 0.12 + 0.04 * Math.sin(AMB.value * 1.3 + i * 2) + talk * 0.1 * Math.sin(k * 12); p.armL.rotation.x = talk ? -0.7 - 0.3 * Math.sin(k * 7) : 0;
    });
  }
  return { update };
}
