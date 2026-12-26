import * as THREE from 'three';
import { AMB, toon } from './toon.js';
import { smooth, clamp01, S, CROSS, RX0, RX1, RFLOOR, AZ0, AZ1, LOT, PAL } from './town.js';
import { boxGeo, makeTruck, stroke } from './box.js';
import { person, walk } from './se.js';
import { TRACK } from './ei.js';
import { createBaton } from './baton.js';

// 終わり：箱が町に着き、最後の1本を入れると、水が流れて道がつながる。6つのバトンから1つを選ぶ。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { pull: 箱を引いた量 0〜1, done: 奥まで入った時刻 | null, hear: [{ i: だれ, t }], pick: { i, t } | null }

export const JOBS = [
  { name: '技術営業', c: PAL.c, line: '町と製品のあいだを、言葉でつなぐ人。' }, { name: '開発', c: PAL.y, line: '次の町のための箱を、先に考えておく人。' }, { name: '営業', c: PAL.blue, line: '現場の困りごとに、答えを持っていく人。' },
  { name: '設計', c: PAL.g, line: '1本の線を、本物の町に変える人。' }, { name: '製造管理', c: PAL.o, line: '計画で、工場を動かす人。' }, { name: '品質管理', c: PAL.r, line: '毎日確かめて、町の安心を守る人。' },
];
const I1 = 5.0, ASK = 11.0, FIT = 3.8, WATER = 5.0, ROAD = FIT + WATER, CARS = 5.6, STAY = 5.6;   // ぴったり入る → 水が流れる → 道がのる → 引いて町
// はじめに困っていた3人（storm.js の VOICES と同じ順）：立っている所と、道が戻ったあとの声
export const VOICES = [
  { name: '子ども', at: [1.3, 0, 1.6], title: '「学校に、\nまっすぐ行ける！」', sub: 'いつもの道が、戻ってきた。', pitch: 1.5 },
  { name: '旅館の人', at: [2.12, 0, 1.45], title: '「今日からまた、\nお客さんが来るよ。」', sub: '道がつながると、町が動きだす。', pitch: 1.0 },
  { name: 'おばあさん', at: [2.9, 0, 1.6], title: '「何かあっても、\nこれで安心ね。」', sub: '病院への道も、つながった。', pitch: 1.2 },
];
const hearAt = (a) => (a.done === null ? Infinity : a.done + ROAD + CARS), stayAt = (a) => (a.hear.length === 3 ? a.hear[2].t + 3.8 : Infinity);
export const asking = (t, a) => t >= hearAt(a) + 0.6 && a.hear.length < 3 && (!a.hear.length || t > a.hear.at(-1).t + 0.6);
const endOf = (a) => stayAt(a) + STAY;
export const pulling = (t, a) => a.done === null && t >= ASK + 1.4;
export const choosing = (t, a) => t >= endOf(a) + 0.8;
export const stops = (a) => [I1, ASK, ...(a.done === null ? [] : [a.done + FIT, a.done + ROAD, hearAt(a), ...(a.hear.length === 3 ? [stayAt(a), endOf(a)] : [])])];

export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < I1) return { key: 'i0', title: '約束の日。\nトラックが、\n町に着いた。', sub: '運ぶ日も時間も、営業が決めておいた。' };
  if (t < ASK) return { key: 'i1', title: '1本、また1本。\n図面のとおりに、\n入っていく。', sub: '工事の間は、川の水を止めておく。' };
  if (a.done === null) return { key: 'q', title: '最後の1本を、\nあなたが入れる。', sub: '5mmのつなぎ目まで考えた、1,990mm。', hint: t >= ASK + 1.4 ? '箱を、奥へ引っぱる' : '' };
  const e = t - a.done;
  if (e < FIT) return { key: 'f', title: 'ぴったり、\n入った。', sub: '6つの仕事が、ここでつながった。', good: 1 };
  if (e < ROAD) return { key: 'w', title: '水が、\n流れだした。', sub: '雨の日も、この箱の中を通っていく。', good: 1 };
  if (e < ROAD + CARS) return { key: 'r', title: '道が、つながった。', sub: '水は下を流れ、車と人が上を通る。', good: 1 };
  if (t < stayAt(a)) { const h = a.hear.at(-1), v = h && VOICES[h.i]; return h ? { key: 'v' + h.i, who: v.name, title: v.title, sub: v.sub, pitch: v.pitch } : { key: 'v', title: 'あの3人に、\nもう一度聞く。', sub: '大雨の夜に、困っていた人たち。', hint: '「！」の人を押す' }; }
  if (t < endOf(a)) return { key: 's', title: '見えなくなった箱が、\nこれから何十年も、\nこの町を支える。', sub: '気づく人は、ほとんどいない。それでも。' };
  return a.pick ? { key: 'p' + a.pick.i + a.pick.t, who: JOBS[a.pick.i].name, title: 'このバトンを、\nあなたに。', sub: JOBS[a.pick.i].line, end: 1 } : { key: 'c', title: 'あなたは、\nどのバトンを\n持ちたい？', sub: '上の「メモ」で、6つの仕事を見くらべられる。', choose: 1 };
}
export function state(t, a) {
  const e = a.done === null ? -99 : t - a.done - ROAD, w = e + WATER;   // e：道がのる時から、w：水が流れだす時から
  return { night: 1, day: 1, bird: 1, dayOnly: true, flash: 0, rain: 0, level: 0, crack: 0, fall: -1, flood: 0, front: w <= 0 ? -99 : w > 3.6 ? undefined : -S + (w / 3.6) * (2 * S + 1), lay: smooth(0.2, 1.3, e), stopCars: e < 1.8, carBack: 2.4, carGo: e < 1.8 ? undefined : e - 1.8, pad: 0.06, baton: 0 };
}

export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, W = tv * aspect, sway = Math.sin(AMB.value * 0.13) * 0.04, e = a.done === null ? -99 : t - a.done;
  const mk = (yaw, pitch, w, min, x, y, z, side) => { const dist = Math.max(w / W, min); return { yaw: yaw + sway, pitch, dist, x: wide ? x - dist * W * side : x, y, z }; };
  const A = mk(0.42, 0.5, 5.4, 9.0, 3.4, wide ? 0.7 : 0, 1.6, 0.15), C = mk(0.16, 0.66, 4.3, 8.4, 2.35, wide ? 0.6 : 0, 1.9, 0.18), D = mk(0.12, 0.36, 5.8, 8.8, wide ? 1.5 : 1.15, wide ? 0.6 : 0, 1.5, 0.16), E = mk(0.55, 0.62, 12, 17, 0.6, wide ? 0.6 : -1.6, 0.6, 0.12);
  let p = A; const mix = (q, k) => { p = Object.fromEntries(Object.keys(p).map((n) => [n, THREE.MathUtils.lerp(p[n], q[n], k)])); };
  const V = mk(0.12, 0.28, 4.3, 7.6, 2.4, wide ? 0.6 : 0.15, 1.5, 0.16);   // 3人の声を聞く間は、近くに寄る
  mix(C, smooth(I1 - 0.4, I1 + 1.4, t)); mix(D, smooth(FIT - 0.6, FIT + 0.8, e)); mix(V, smooth(-1.6, 0.4, t - hearAt(a))); mix(E, smooth(-0.4, 4.2, t - stayAt(a)));
  return p;
}

const L = (AZ1 - AZ0) / 3, Z0 = TRACK[0].z, ZS = [0, 1, 2].map((i) => AZ0 + L * (i + 0.5));
export function createFin(scene) {
  const root = new THREE.Group(); scene.add(root);
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), add = (geo, col, p, parent = root) => { const m = new THREE.Mesh(geo, toon({ color: col })); m.position.set(...p); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const W = RX1 - RX0, H = -RFLOOR, boxes = [0, 1, 2].map((i) => add(boxGeo(W, H - 0.02, 0.12, 0.1, L - (i === 2 ? 0.05 : 0.02)), '#dcd9d0', [0, 0, 0]));
  const RX = [-0.5, 0.5], rails = new THREE.InstancedMesh(B(1, 1, 1), toon({ color: '#3b4654' }), 4); rails.frustumCulled = false; root.add(rails); RX.flatMap((x) => [-0.07, 0.07].map((d) => x + d)).forEach((x, i) => stroke(rails, i, [[CROSS.x + x, RFLOOR + 0.3, Z0 + 0.5], [CROSS.x + x, RFLOOR + 0.3, AZ1]], 1, 0.035));
  // ---------- クレーン車とトラック ----------
  const cr = new THREE.Group(); cr.position.set(LOT.x, 0, LOT.z); root.add(cr); add(B(1.3, 0.16, 0.6), '#3b4048', [0, 0.2, 0], cr); add(B(0.62, 0.34, 0.56), PAL.y, [-0.2, 0.45, 0], cr); add(B(0.3, 0.42, 0.52), PAL.y, [0.46, 0.46, 0], cr); add(B(0.06, 0.18, 0.44), '#2d3a4a', [0.6, 0.54, 0], cr);
  for (const x of [-0.45, 0, 0.45]) for (const z of [-0.28, 0.28]) add(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 18).rotateX(Math.PI / 2), '#23262b', [x, 0.12, z], cr);
  const boom = new THREE.InstancedMesh(B(1, 1, 1), toon({ color: PAL.y }), 1), wire = new THREE.InstancedMesh(B(1, 1, 1), toon({ color: '#23262b' }), 1); for (const m of [boom, wire]) { m.frustumCulled = false; root.add(m); } boom.castShadow = true;
  const truck = makeTruck(PAL.blue); truck.scale.setScalar(1.75); truck.rotation.y = Math.PI; root.add(truck);
  // ---------- 人：6つの仕事の人と、町の人 ----------
  const crew = JOBS.map((j, i) => { const p = person({ coat: j.c, pants: '#2b3040', helmet: '#ffffff' }); p.g.scale.setScalar(1.3); p.g.position.set(-2.0 + i * 0.52, 0, 2.05); p.g.rotation.y = 0.9 - i * 0.08; root.add(p.g); return p; });
  const folk = [['#d96a7c', '#4a4640', 1.15], ['#6aa6b8', '#5b4a3c', 0.85], ['#e8c25a', '#3b4c6e', 0.8], ['#8a77b0', '#4a4640', 1.1]].map(([coat, pants, k], i) => { const p = person({ coat, pants, style: i % 2 ? 'short' : 'bob', hair: ['#5a4034', '#3a3230', '#2b2523', '#7a5a44'][i] }); p.g.scale.setScalar(k); root.add(p.g); return p; });
  const trio = [['#e8c25a', '#3b4c6e', 1.0], ['#8a3f4d', '#33343c', 1.3], ['#7a6aa0', '#4a4640', 1.15]].map(([coat, pants, k], i) => { const p = person({ coat, pants, ...[{}, { style: 'bun' }, { style: 'bun', hair: '#c9c4bd' }][i] }); p.g.scale.setScalar(k); p.g.position.set(...VOICES[i].at); root.add(p.g); return p; });
  // ---------- 6つのバトン ----------
  const six = JOBS.map((j) => { const b = createBaton([[j.c, j.c]]); scene.add(b.group); return b; }), F = new THREE.Vector3(), R = new THREE.Vector3(), Q = new THREE.Quaternion(), EU = new THREE.Euler();

  function update(on, t, a, cam) {
    root.visible = on; if (!on) { six.forEach((b) => { b.group.visible = false; }); return; }
    const e = a.done === null ? -1 : t - a.done, lerp = THREE.MathUtils.lerp, after = e - ROAD;   // 道がのってからの秒
    // 箱：1本目と2本目は順に、3本目は学生が引く
    let hook = null; const T = [I1 + 0.6, I1 + 3.0, ASK + 0.2];
    boxes.forEach((b, i) => {
      const k = t - T[i], down = smooth(0, 1.1, k), slide = i === 2 ? (a.done === null ? a.pull : 1) : smooth(1.15, 2.3, k);
      b.visible = k > 0; if (!b.visible) return;
      const y = lerp(1.7, RFLOOR, down); b.position.set(CROSS.x, y, lerp(Z0, ZS[i] - (i === 2 ? 0.015 : 0), slide)); if (slide < 0.02) hook = y + H;
    });
    rails.visible = e < FIT + 0.2; const top = [CROSS.x, 2.5, Z0], away = smooth(0.6, 2.6, after);
    cr.position.x = LOT.x; stroke(boom, 0, [[LOT.x - 0.2, 0.62, LOT.z], top], 1, 0.12); stroke(wire, 0, [top, [CROSS.x, hook ?? 1.5, Z0]], 1, 0.025); boom.instanceMatrix.needsUpdate = wire.instanceMatrix.needsUpdate = true; cr.visible = boom.visible = wire.visible = away < 0.5;
    truck.position.set(lerp(9.5, 4.5, 1 - (1 - clamp01((t - 0.5) / 2.8)) ** 3) + 7 * clamp01((after - 0.2) / 2) ** 2, 0.01 * Math.abs(Math.sin(t * 22)) * (t < 3.2 ? 1 : 0), 1.35); truck.visible = after < 2.2;
    // 人：喜ぶ、町の人が橋をわたる
    crew.forEach((p, i) => { const k = after - 0.9 - i * 0.12, joy = k >= 0 && k < 3 ? Math.abs(Math.sin(k * 5.2)) * (1 - k / 3) : 0, fit = e >= 0 && e < 1.6 ? 0.6 * (1 - e / 1.6) : 0; p.g.position.y = 0.18 * joy; const up = Math.max(joy, fit); p.armL.rotation.set(-2.6 * up, 0, -0.16); p.armR.rotation.set(-2.6 * up, 0, 0.16); p.head.rotation.x = 0.03 * Math.sin(AMB.value * 1.4 + i * 1.7); });
    folk.forEach((p, i) => { const go = after - 2.2 - i * 0.55; p.g.visible = go > 0; if (!p.g.visible) return; const dir = i % 2 ? -1 : 1, x = dir * (-1.6 + (go * 0.62) % 7.4) + (dir < 0 ? 3.6 : 0); p.g.position.set(x, 0.03 * Math.abs(Math.sin(go * 7 + i)), i % 2 ? 0.34 : 0.52); p.g.rotation.y = (dir * Math.PI) / 2; walk(p, 1, go * 7 + i); });
    trio.forEach((p, i) => { const k = t - hearAt(a) + 1.6 - i * 0.2, h = a.hear.find((x) => x.i === i), q = h ? t - h.t : -1, talk = q >= 0 && q < 2.4 ? 1 - q / 2.4 : 0; p.g.visible = k > 0; if (!p.g.visible) return; const go = 1 - smooth(0, 1.4, k), [x, , z] = VOICES[i].at; walk(p, Math.min(1, go * 3), k * 12); p.g.position.set(x + go * (i ? 2.0 : -1.8), 0.04 * go * Math.abs(Math.sin(k * 12)) + 0.2 * talk * Math.abs(Math.sin(q * 6)), z); p.g.rotation.y = go > 0.02 ? (i ? -1 : 1) * 1.5 : 0.15; p.armL.rotation.x = p.armR.rotation.x = -2.5 * talk; p.head.rotation.x = 0.03 * Math.sin(AMB.value * 1.4 + i * 1.3); });
    // 6つのバトン：画面の手前に、立ててならべる。選ぶと1本が前へ出る
    const c = t - endOf(a), show = smooth(0, 0.9, c), pk = a.pick ? smooth(0, 0.7, t - a.pick.t) : 0;
    six.forEach((b, i) => {
      if (show <= 0) { b.group.visible = false; return; }
      const d = 8, vh = 2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), vw = vh * cam.aspect, wide = cam.aspect >= 0.8, span = wide ? vw * 0.46 : vw * 0.8, me = a.pick?.i === i;
      const x0 = (wide ? vw * 0.2 : 0) + ((i - 2.5) / 6) * span, y0 = wide ? 0 : vh * 0.02, sc = Math.min(span / 6 / 0.62, vh * 0.16), x = lerp(x0, wide ? vw * 0.2 : 0, me ? pk : 0), y = lerp(y0, wide ? 0 : vh * (cam.aspect < 0.52 ? 0.03 : -0.045), me ? pk : 0) - (1 - smooth(i * 0.08, 0.6 + i * 0.08, c)) * vh * 0.5 + 0.05 * Math.sin(AMB.value * 1.5 + i);
      F.set(x, y, -d + (me ? pk * 1.6 : 0)).applyQuaternion(cam.quaternion); R.copy(cam.position).add(F);
      b.update({ baton: me ? 1 : 1 - pk, batonTint: 0, batonPos: R, batonQuat: cam.quaternion.clone().multiply(Q.setFromEuler(EU.set(0, 0, Math.PI / 2 - 0.14 + (me ? 0.3 * pk + 0.08 * Math.sin(AMB.value * 1.2) : 0)))), batonScale: sc * (me ? 1 + (wide || cam.aspect < 0.52 ? 0.7 : 0.1) * pk : 1) }, 1);
    });
  }
  return { update };
}
