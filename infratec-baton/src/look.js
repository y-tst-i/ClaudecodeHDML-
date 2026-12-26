import * as THREE from 'three';
import { AMB, noOutline } from './toon.js';
import { smooth, clamp01, PAL } from './town.js';
import { createRoom } from './room.js';
import { boxGeo } from './box.js';
import { person, label, walk as step } from './se.js';

// 6つ目の仕事「品質管理」の前半：できた箱の長さを測り、表面を見る。見えない中身は、このあとの試験で確かめる。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { pull: メジャーを引いた量 0〜1, done: 測り終えた時刻 | null, see: [{ i: 見た所, t }] }
export const newLook = () => ({ pull: 0, done: null, see: [] });
const I1 = 4.8, NUM = 4.0, REACT = 3.6, LEN = 3.1, S = 0.92, Y = 0.36, BH = 1.5 * S, BW = 2.1 * S, FZ = BW / 2;
export const TRACK = [new THREE.Vector3(-LEN / 2, Y + BH, FZ), new THREE.Vector3(LEN / 2, Y + BH, FZ)];
export const SPOTS = [
  { name: '角', at: [LEN / 2, Y + BH + 0.12, FZ], title: '角は、\n欠けていない。', sub: '運ぶ時に、ぶつかりやすい所。' },
  { name: '表面', at: [-0.1, Y + BH * 0.62, FZ + 0.05], title: '表面に、\nひびはない。', sub: '光を横から当てると、小さなひびも見える。' },
  { name: '内側', at: [-LEN / 2, Y + BH * 0.5, 0.15], title: '内側は、\nなめらか。', sub: '水が、ひっかからずに流れる。' },
];
const seeAt = (a) => (a.done === null ? Infinity : a.done + NUM), endAt = (a) => (a.see.length === 3 ? a.see[2].t + REACT : Infinity);
export const pulling = (t, a) => a.done === null && t >= I1 + 0.4;
export const seeing = (t, a) => t >= seeAt(a) + 0.5 && a.see.length < 3;
export const stops = (a) => [I1, ...(a.done === null ? [] : [seeAt(a)]), ...(a.see.length === 3 ? [endAt(a), endAt(a) + 5.0] : [])];
export const then = (t, a) => (t >= endAt(a) + 5.0 ? 'qc' : null);
export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < I1) return { key: 'i0', who: '工場の検査場', title: 'できた箱を、\n1本ずつ見る。', sub: '図面のとおりにできたか、目と手で確かめる。' };
  if (a.done === null) return { key: 'q', title: '長さを測る。', sub: '図面の数字は、1,990mm。', hint: 'メジャーを、右へ引っぱる' };
  if (t < seeAt(a)) return { key: 'n', title: 'ぴったり、\n1,990mm。', sub: '図面の数字と、同じだった。', good: 1 };
  if (t >= endAt(a)) return { key: 'e', title: '見える所は、合格。\nでも、中身は？', sub: '町へ届ける箱を、割って確かめるわけにはいかない。' };
  const l = a.see.at(-1); return l ? { key: 's' + a.see.length, title: SPOTS[l.i].title, sub: SPOTS[l.i].sub, good: 1, hint: a.see.length < 3 ? `あと${3 - a.see.length}か所` : '' } : { key: 's', title: '次は、\n表面を見る。', sub: '欠けや、ひびがないか。', hint: '3か所を押して、確かめる' };
}
export const state = () => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, baton: 0, work: 0.7 });
export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, dist = Math.max(5.3 / (tv * aspect), 9.8), w = dist * tv * aspect, k = smooth(0, 3, t);
  return { yaw: -0.62 + 0.03 * Math.sin(AMB.value * 0.17), pitch: 0.3 + 0.1 * (1 - k), dist: dist * (1 + 0.2 * (1 - k)), x: wide ? -w * 0.14 : 0, y: wide ? 1.3 : 1.35, z: wide ? -w * 0.1 : 0 };
}
export function createLook() {
  const { scene, add, B } = createRoom(), lerp = THREE.MathUtils.lerp;
  // ---------- 台の上の箱（長さは横向き）と、うしろの2本 ----------
  const geo = boxGeo(BW, BH, 0.24 * S, 0.17 * S, 1); const lay = (z, x, len) => { const m = add(geo, '#d4d1c8', [x, Y, z]); m.scale.z = len; m.rotation.y = Math.PI / 2; for (const d of [-0.36, 0.36]) add(B(0.2, Y, BW + 0.2), '#8c98a3', [x + d * len, Y / 2, z]); return m; };
  const box = lay(0, 0, LEN); for (const x of [-0.95, 0.95]) for (const y of [0.24, 0.76]) { const m = add(new THREE.CircleGeometry(0.055, 20), '#8f8c84', [x, Y + BH * y, FZ + 0.006]); noOutline(m.material); m.castShadow = false; }   // 吊る金具のあと
  lay(-2.7, -2.3, LEN * 1.03); lay(-2.7, 1.6, LEN * 1.03);
  // 手前の床（この場面は斜めから見るので、部屋のほうの手前の物は入らない）：木の台に、次に見る側溝
  for (const [x, z] of [[-3.6, 3.2], [-2.6, 4.1]]) { const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = -0.5; scene.add(p); add(B(1.3, 0.12, 0.8), '#b98d5a', [0, 0.08, 0], p); add(boxGeo(0.5, 0.42, 0.08, 0.05, 1.05), '#cfccc3', [0, 0.14, 0], p).rotation.y = Math.PI / 2; }
  // ---------- メジャー：左の端に引っかけて、右へ引く ----------
  const [A, Z] = TRACK, reel = new THREE.Group(); scene.add(reel); add(B(0.34, 0.34, 0.16), PAL.y, [0.17, 0.02, 0], reel); add(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 24).rotateX(Math.PI / 2), '#23262b', [0.17, 0.02, 0], reel);
  const tape = add(B(1, 0.012, 0.09), '#f7e27a', [0, 0, 0]), hook = add(B(0.03, 0.12, 0.12), '#5d6a78', [A.x - 0.015, A.y - 0.03, A.z + 0.03]), NT = 40, ticks = new THREE.InstancedMesh(B(0.012, 0.004, 0.05), noOutline(new THREE.MeshBasicMaterial({ color: '#23262b' })), NT); ticks.frustumCulled = false; scene.add(ticks);
  // 数字の札（引いた長さが、そのまま出る）
  const c = document.createElement('canvas'); c.width = 360; c.height = 112; const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; let shown = '';
  const num = new THREE.Sprite(noOutline(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }))); num.scale.set(1.29, 0.4, 1); num.renderOrder = 20; scene.add(num);
  const put = (txt) => { if (txt === shown) return; shown = txt; g.fillStyle = '#000'; g.fillRect(0, 0, 360, 112); g.fillStyle = '#fff'; g.font = '900 64px "Noto Sans JP", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 180, 60); tex.needsUpdate = true; };
  const beam = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), noOutline(new THREE.MeshBasicMaterial({ color: '#fff6c2', transparent: true, opacity: 0, depthWrite: false }))); beam.position.set(0, 0, FZ + 0.02); scene.add(beam);
  // ---------- 人 ----------
  const you = person({ coat: PAL.r, pants: '#2b3040', helmet: '#ffffff' }), mate = person({ coat: '#5c7fa3', pants: '#3d4654', helmet: PAL.y }), ty = label('あなた', true), tm = label('工場の人');
  for (const [p, s, x, z, ry] of [[you, ty, 0, 1.75, 2.8], [mate, tm, -2.05, 1.5, 2.2]]) { p.g.position.set(x, 0, z); p.g.rotation.y = ry; p.g.scale.setScalar(1.3); s.scale.multiplyScalar(1.15); s.position.set(x, 1.12, z); scene.add(p.g, s); }
  const o = new THREE.Object3D();
  function update(t, a) {
    const k = a.done === null ? a.pull : 1, gone = a.done === null ? 0 : smooth(NUM - 0.6, NUM, t - a.done), x = lerp(A.x, Z.x, k * (1 - gone)), L = x - A.x, nudge = a.done === null && a.pull === 0 && t > I1 ? 0.06 * Math.max(0, Math.sin(t * 4)) : 0;
    reel.position.set(x + nudge, A.y + 0.12, A.z + 0.02); tape.visible = L > 0.01; tape.scale.x = Math.max(1e-3, L); tape.position.set(A.x + L / 2, A.y + 0.012, A.z - 0.02); hook.visible = reel.visible = gone < 0.98;
    for (let i = 0; i < NT; i++) { const q = A.x + ((i + 0.5) / NT) * LEN; o.position.set(q, q < x ? A.y + 0.022 : -9, A.z - 0.04 + (i % 5 ? 0.012 : 0)); o.scale.set(1, 1, i % 5 ? 0.6 : 1.3); o.updateMatrix(); ticks.setMatrixAt(i, o.matrix); } ticks.instanceMatrix.needsUpdate = true;
    num.visible = t > I1 - 0.2 && gone < 0.5; num.position.set(x + 0.15 - 0.55 * k, A.y + 0.62, A.z); put(Math.round(1990 * k).toLocaleString('en-US'));
    const l = a.see.at(-1), s = l ? t - l.t : -1; beam.material.opacity = l?.i === 1 && s < 3.4 ? 0.55 * smooth(0, 0.3, s) : 0; beam.position.set(-0.9 + 1.6 * smooth(0, 2.4, s), Y + BH * 0.55, FZ + 0.02);
    // あなたは、測る所・見る所へ歩く
    const px = a.done === null ? lerp(-1.3, 1.5, k) : l ? lerp(l0(a, 1), l0(a, 0), smooth(0, 0.7, s)) : 1.5, walk = l && s < 0.7 ? 1 : 0;
    step(you, walk ? 1 : a.done === null && a.pull > 0.02 ? 0.5 : 0, walk ? s * 14 : px * 8); you.g.position.set(px, 0.03 * walk * Math.abs(Math.sin(s * 14)), 1.75); ty.position.x = px; you.armR.rotation.set(-1.5 - 0.1 * Math.sin(t * 3), 0, 0.16); you.armL.rotation.set(l ? -1.2 : 0, 0, -0.16);
    [you, mate].forEach((p, i) => { p.head.rotation.x = 0.04 * Math.sin(AMB.value * 1.4 + i * 2) + (l && s < 1.4 && i ? 0.35 * Math.sin(s * 11) ** 2 * (1 - s / 1.4) : 0); });
  }
  const WX = [1.5, 0.2, -1.35], l0 = (a, n) => { const q = a.see.at(-1 - n); return q ? WX[q.i] : 1.5; };
  return { scene, update };
}
