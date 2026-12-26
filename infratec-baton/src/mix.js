import * as THREE from 'three';
import { AMB, noOutline } from './toon.js';
import { smooth, clamp01, mulberry32, PAL } from './town.js';
import { createRoom } from './room.js';
import { person, label } from './se.js';

// 2つ目の仕事「開発」の前半：水とセメントの量を変えて、ちょうどいいまぜ方を探す。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { w: 水 0〜2, c: セメント 0〜2, run: [{ t: 試した時刻, w, c }] }

export const AMOUNT = ['少なめ', '中くらい', '多め'];
export const newMix = () => ({ w: 2, c: 0, run: [] });
const I1 = 4.8, ASK = 10.0, RUN = 3.6, OKT = 4.6, MANY = 6.2;
// 水が少ないと流れない。水に対してセメントが少ないと弱い。セメントが多いと高い
export const judge = ({ w, c }) => ({ strong: c >= w, flow: w > 0, price: c < 2 });
const why = (r) => { const j = judge(r); return !j.flow ? 'flow' : !j.strong ? (r.w === 2 ? 'wet' : 'poor') : !j.price ? 'price' : 'ok'; };
const SAY = {
  flow: ['かたくて、型のすみまで\n流れない。', '水が少ないと、流しにくくなる。'],
  wet: ['おもりをのせたら、\nこわれた。', '水が多いと、固まったあとに弱くなる。'],
  poor: ['おもりをのせたら、\nこわれた。', 'セメントが少ないと、砂や砂利がくっつかない。'],
  price: ['強いけれど、\n値段が高すぎる。', 'セメントを増やすほど、値段も上がる。'],
  ok: ['強くて、流しやすい。\n値段も高すぎない。', '3つとも合格のまぜ方が、見つかった。'],
};
const okAt = (a) => { const l = a.run.at(-1); return l && why(l) === 'ok' ? l.t + RUN : Infinity; };
export const busy = (t, a) => t < ASK || t < (a.run.at(-1)?.t ?? -9) + RUN || okAt(a) < Infinity;
export const stops = (a) => [I1, ASK, ...(okAt(a) < Infinity ? [okAt(a) + OKT, okAt(a) + OKT + MANY] : [])];
export const then = (t, a) => (t >= okAt(a) + OKT + MANY ? 'dev' : null);
export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < I1) return { key: 'i0', who: '総合技術研究所の試験室', title: '話は、町の工事より\nずっと前にもどる。', sub: '総合技術研究所が、新しい箱を材料から考えている。' };
  if (t < ASK) return { key: 'i1', title: 'コンクリートは、\nまぜ方で変わる。', sub: 'セメント、水、砂、砂利。割合で、強さが変わる。' };
  const l = a.run.at(-1), n = a.run.length, e = t - okAt(a);
  if (e >= OKT) return { key: 'e1', title: '実際の開発では、\nこれを何十回も\nくり返す。', sub: 'ある新製品では、3年で100〜200種類を試した。' };
  if (l && t < l.t + RUN) return { key: 'run' + n, who: `${n}回目の試験`, title: t < l.t + 1.3 ? 'まぜる。' : 'まぜて、試す。', sub: '流れ方を見て、固めて、重さをかける。', panel: 1, busy: 1 };
  if (l) { const k = why(l); return { key: 'r' + n, who: `${n}回目の試験`, title: SAY[k][0], sub: SAY[k][1], panel: k === 'ok' ? 0 : 1, good: k === 'ok', bad: k !== 'ok', res: judge(l) }; }
  return { key: 'q', title: 'ちょうどいい\nまぜ方を探す。', sub: '量を選んで、試す。目標は、3つとも○。', panel: 1 };
}
export const state = () => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, baton: 0, work: 0.35 });
export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, dist = Math.max(4.9 / (tv * aspect), 9.6), w = dist * tv * aspect, k = smooth(0, 3, t), low = smooth(ASK - 0.8, ASK + 0.4, t) * (1 - smooth(0, 1.2, t - okAt(a)));
  return { yaw: 0.1 + 0.04 * Math.sin(AMB.value * 0.17), pitch: 0.24 + 0.1 * (1 - k), dist: dist * (1 + 0.2 * (1 - k)), x: wide ? -w * 0.17 : 0, y: wide ? 1.75 : 1.7 - 1.3 * low, z: 0 };
}

export function createMix() {
  const { scene, add, B } = createRoom(), lerp = THREE.MathUtils.lerp, TY = 0.92, GREY = '#a9a69d';
  // ---------- 台 ----------
  add(B(4.7, 0.1, 1.3), '#8c98a3', [0, TY - 0.05, 0]); for (const x of [-2.1, 0, 2.1]) for (const z of [-0.5, 0.5]) add(B(0.1, TY - 0.1, 0.1), '#5d6a78', [x, (TY - 0.1) / 2, z]);
  // ---------- ミキサー：水とセメントを入れて、羽根でまぜる ----------
  const M = new THREE.Group(); M.position.set(-1.55, TY, 0); scene.add(M);
  add(new THREE.CylinderGeometry(0.5, 0.38, 0.5, 32, 1, true), PAL.y, [0, 0.3, 0], M, { side: THREE.DoubleSide }); add(new THREE.CylinderGeometry(0.39, 0.39, 0.06, 32), '#5d6a78', [0, 0.05, 0], M);
  const paste = add(new THREE.CylinderGeometry(0.46, 0.42, 0.06, 32), GREY, [0, 0.36, 0], M), axis = new THREE.Group(); M.add(axis); add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 12), '#5d6a78', [0, 0.75, 0], axis); for (const s of [-1, 1]) add(B(0.3, 0.16, 0.03), '#8b98a5', [s * 0.17, 0.4, 0], axis);
  add(B(0.34, 0.22, 0.3), '#4f6f93', [0, 1.3, 0], M);
  const water = add(new THREE.CylinderGeometry(0.035, 0.05, 0.62, 12), PAL.c, [-0.24, 0.72, 0.1], M), powder = add(new THREE.CylinderGeometry(0.05, 0.08, 0.62, 12), '#e4e1d6', [0.24, 0.72, 0.1], M);
  // 使う量：水のタンクと、セメントの袋（うしろの床）
  add(B(0.56, 0.9, 0.4), '#dfe9ef', [-2.0, 0.45, 1.05]); const tank = noOutline(add(B(0.5, 1, 0.02), PAL.c, [-2.0, 0, 1.26]).material) && scene.children.at(-1), bags = [0, 1, 2, 3, 4, 5].map((i) => add(B(0.5, 0.16, 0.34), '#efe9d8', [-1.25, 0.08 + i * 0.165, 1.1]));
  // ---------- 流れ方：円すいの型を持ち上げると、やわらかいほど広がる ----------
  add(B(0.94, 0.03, 0.94), '#dfe3e6', [-0.18, TY + 0.015, 0]); const cone = add(new THREE.CylinderGeometry(0.12, 0.22, 0.6, 28, 1, true), '#c9d1d8', [0, 0, 0], scene, { side: THREE.DoubleSide }), heap = add(new THREE.CylinderGeometry(0.12, 0.22, 1, 32), GREY, [-0.18, 0, 0]);
  // ---------- 強さ：固めた見本に、おもりをのせる ----------
  const PX = 1.4, PR = 0.2, PH = 0.6, piece = add(new THREE.CylinderGeometry(PR, PR, PH, 28), '#cbc8bf', [PX, TY + PH / 2, 0]), cones = [1, -1].map((s) => add(new THREE.CylinderGeometry(s > 0 ? PR : 0.08, s > 0 ? 0.08 : PR, PH * 0.44, 20), '#cbc8bf', [PX, 0, 0]));
  const weight = new THREE.Group(); scene.add(weight); add(B(0.8, 0.4, 0.6), '#3b4048', [0, 0.2, 0], weight); add(new THREE.TorusGeometry(0.1, 0.03, 10, 24), '#5d6a78', [0, 0.46, 0], weight);
  const rnd = mulberry32(33), NS = 16, SH = Array.from({ length: NS }, () => ({ a: rnd() * 6.283, v: 0.4 + rnd() * 0.8, u: 0.3 + rnd() * 0.9, s: 0.04 + rnd() * 0.07 })), shard = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), piece.material, NS); shard.frustumCulled = false; scene.add(shard);
  // ---------- 人 ----------
  const you = person({ coat: PAL.y, pants: '#2b3040', helmet: '#ffffff' }), mate = person({ coat: PAL.y, pants: '#2b3040', helmet: '#ffffff', style: 'bob' }), ty = label('あなた', true), tm = label('先輩');
  for (const [p, s, x, ry] of [[you, ty, -0.6, 2.8], [mate, tm, 2.0, -2.7]]) { p.g.position.set(x, 0, 1.75); p.g.rotation.y = ry; p.g.scale.setScalar(1.35); s.scale.multiplyScalar(1.15); s.position.set(x, 1.16, 1.75); scene.add(p.g, s); }

  const o = new THREE.Object3D();
  function update(t, a) {
    const l = a.run.at(-1), n = a.run.length, k = l ? t - l.t : -1, run = k >= 0 && k < RUN, r = l ?? a, j = judge(r), e = t - okAt(a);
    tank.scale.y = 0.2 + 0.28 * a.w; tank.position.y = 0.04 + tank.scale.y / 2; bags.forEach((b, i) => { b.visible = i < (a.c + 1) * 2; });
    // まぜる 0〜1.3
    const pour = run ? smooth(0, 0.1, k) * (1 - smooth(0.55, 0.65, k)) : 0; water.visible = powder.visible = pour > 0.01; water.scale.set(pour * (0.5 + 0.5 * l?.w || 0.01), 1, pour * (0.5 + 0.5 * l?.w || 0.01)); powder.scale.set(pour * (0.5 + 0.5 * l?.c || 0.01), 1, pour * (0.5 + 0.5 * l?.c || 0.01));
    axis.rotation.y = AMB.value * 0.8 + (run ? 9 * smooth(0.3, 1.5, k) : 0) + n * 9; paste.position.y = 0.34 + (run ? 0.03 * Math.sin(k * 16) : 0);
    // 流れ方 1.3〜2.2：型が上がり、やわらかいほど低く広がる
    const lift = k < 0 ? 0 : smooth(1.3, 1.8, k), slump = k < 0 ? 0 : smooth(1.5, 2.2, k), h = lerp(0.6, [0.56, 0.36, 0.13][r.w], slump), wide = Math.sqrt(0.6 / h); heap.visible = k >= 1.1 || (n > 1 && k < 0.2); heap.scale.set(wide, h, wide); heap.position.y = TY + 0.03 + h / 2;
    const back = run ? 1 - smooth(0, 0.3, k) : 0, up = Math.max(lift, n > 1 ? back : 0) * 0.75; cone.position.set(-0.18 + 0.62 * smooth(0.4, 0.75, up), TY + 0.33 + up * 0.75, -0.1 * up);
    // 強さ 2.2〜3.2：おもりがのる
    const drop = k < 0 ? 0 : smooth(2.2, 2.8, k), broke = k >= 2.85 && !j.strong, hit = broke ? k - 2.85 : -1, top = TY + PH; piece.visible = !broke; weight.position.set(PX, lerp(top + 1.1, broke ? TY + PH * 0.62 : top, drop) - (broke ? 0 : 0.02 * Math.exp(-Math.max(0, k - 2.8) * 6) * Math.sin(k * 30) * (k > 2.8 ? 1 : 0)), 0);
    cones.forEach((m, i) => { m.visible = broke; m.scale.y = 0.7; m.position.y = TY + PH * (i ? 0.16 : 0.46); }); shard.visible = broke;
    if (broke) { SH.forEach((q, i) => { const f = Math.min(hit, 1.2), x = Math.cos(q.a) * (0.18 + q.v * f), z = Math.sin(q.a) * (0.18 + q.v * f); o.position.set(PX + x, Math.max(Math.abs(z) < 0.6 && PX + x < 2.3 ? TY + 0.03 : 0.04, TY + 0.3 + q.u * f - 4.9 * f * f), z); o.rotation.set(f * 6 + i, f * 5, 0); o.scale.setScalar(q.s); o.updateMatrix(); shard.setMatrixAt(i, o.matrix); }); shard.instanceMatrix.needsUpdate = true; }
    const joy = e >= 0 && e < 2.2 ? Math.abs(Math.sin(e * 5.4)) * (1 - e / 2.2) : 0, sad = l && !run && e < 0 && k < RUN + 3;
    [you, mate].forEach((p, i) => { p.g.position.y = 0.16 * joy; p.head.rotation.z = sad ? 0.3 * (i ? -1 : 1) : 0; p.head.rotation.x = 0.03 * Math.sin(AMB.value * 1.4 + i * 2); p.armL.rotation.set(-2.6 * joy, 0, -0.16); p.armR.rotation.set(-2.6 * joy - (run && !i ? 1.3 + 0.2 * Math.sin(t * 6) : 0), 0, 0.16); });
  }
  return { scene, update };
}
