import * as THREE from 'three';
import { AMB, toon, noOutline } from './toon.js';
import { smooth, clamp01, CROSS, RX0, RX1, RFLOOR, AZ0, AZ1, LOT, PAL } from './town.js';
import { boxGeo, boxPoints, stroke } from './box.js';
import { person, label, walk } from './se.js';
import { designSheet, orderSheet } from './sheet.js';

// つなぎ（設計図ができる・建設会社が決まる）と、3つ目の仕事「営業」。
// 建設会社の人から困りごとを聞き出し、箱を手前から奥へすべらせる入れ方を提案する。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { hear: [{ i: どの困りごと, t: 聞いた時刻 }], pull: 箱を引いた量 0〜1, done: 奥まで入った時刻 }

const BUILDER = '建設会社の人';
const HIRE = 4.8, Q0 = 9.4, REACT = 4.4, LOWER = 1.6, FILL = 4.0, YES = 4.4, ORDER = 5.4;
// 町の中の「？」：場所（立体の座標）と、聞ける話
export const MARKS = [
  { name: '川ぞいの木', at: [0.9, 0.75, 3.6], title: '「川ぞいは木と家。\nクレーンを置けるのは、\nここだけだ。」', sub: '真上から降ろせない。奥まで、箱が届かない。' },
  { name: '町の道', at: [-0.95, 0.05, 1.6], title: '「大きいトラックは、\n通れる時間が\n決まっている。」', sub: '通学の時間は、この道に入れない。' },
  { name: 'こわれた道', at: [2.35, 0.5, 0.6], title: '「みんな待ってる。\n早く、終わらせたい。」', sub: '人手も足りない。長い工事は、できない。' },
];
const pullAt = (a) => (a.hear.length === 3 ? a.hear[2].t + REACT : Infinity);
export const then = (t, a) => (a.done !== null && t >= a.done + FILL + YES + ORDER ? 'deli' : null);
export const asking = (t, a) => t >= Q0 + 0.8 && a.hear.length < 3;
export const pulling = (t, a) => a.done === null && t >= pullAt(a) + LOWER;

export const stops = (a) => [HIRE, Q0, ...(a.hear.length === 3 ? [pullAt(a)] : []), ...(a.done === null ? [] : [FILL, FILL + YES, FILL + YES + ORDER].map((x) => a.done + x))];

export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < HIRE) return { key: 'i0', title: '工事の設計図が、\nできあがった。', sub: '建設コンサルタントがまとめて、町の役所へ届ける。' };
  if (t < Q0) return { key: 'i1', title: '工事を受け持つ、\n建設会社が決まった。', sub: '町の役所が、工事を頼む会社を決める。' };
  const e = a.done === null ? -1 : t - a.done, p = pullAt(a), l = a.hear.at(-1), n = a.hear.length;
  if (e >= FILL + YES) return { key: 'e3', title: '注文が、決まった。', sub: '聞いた困りごとへの答えを、注文書にも書いておく。' };
  if (e >= FILL) return { key: 'e2', who: BUILDER, title: '「それなら、できる。\nお願いするよ。」', sub: '困りごとを聞いて、それに合う入れ方を提案した。' };
  if (e >= 0) return { key: 'e1', title: '奥まで、入った。', sub: '残りの箱も、同じようにすべらせる。' };
  if (t >= p) return { key: 'p', title: '手前に降ろして、\n奥へすべらせる。', sub: 'レールの中の鋼の球にのせると、重い箱も動く。', hint: t >= p + LOWER ? '箱を、奥へ引っぱる' : '' };
  const hint = n < 3 ? `「？」を押して聞き出す　${n} / 3` : '';
  return n ? { key: 'h' + n, who: BUILDER, title: MARKS[l.i].title, sub: MARKS[l.i].sub, hint } : { key: 'q', who: BUILDER, title: '「設計図は見た。\nでもこの現場、\n難しいんだよ。」', sub: '何に困っているのか、聞いてみよう。', hint: t > Q0 + 0.8 ? hint : '' };
}

export function state(t, a) {
  const e = a.done === null ? -99 : t - a.done - FILL - YES - ORDER;
  return { night: 1, day: 1, bird: 1, dayOnly: true, flash: 0, rain: 0, level: 0, crack: 1, fall: 60, flood: 0, stopCars: true, carBack: 2.4, pad: 0.05, baton: smooth(-0.2, 1.2, e), batonTint: 3 };
}

// カメラ：こわれた道 → 町を見わたす → 水路の手前から奥を見る → 2人のいる所
export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, W = tv * aspect, sway = Math.sin(AMB.value * 0.13) * 0.04, e = a.done === null ? -99 : t - a.done;
  const mk = (yaw, pitch, w, min, x, y, z, side) => { const dist = Math.max(w / W, min); return { yaw: yaw + sway, pitch, dist, x: wide ? x - dist * W * side : x, y, z }; };
  const low = wide || aspect < 0.52 ? 0 : 0.45;   // 短い画面のスマホは、人を文の下まで下げる
  const A = mk(0.34, 0.5, 4.6, 8.4, wide ? 2.6 : 2.0, 0.1 + low, 1.0, 0.16), B = mk(0.1, 0.78, 6.9, 11.4, wide ? 2.15 : 1.5, 0, wide ? 1.9 : 1.6, 0.17), C = mk(0.16, 0.66, 4.3, 8.4, 2.35, 0, 1.9, 0.18), D = mk(0.14, 0.5, 4.2, 8.0, wide ? 1.7 : 1.4, 0.2 + low, 1.0, 0.17);
  let p = A; const mix = (q, k) => { p = Object.fromEntries(Object.keys(p).map((n) => [n, THREE.MathUtils.lerp(p[n], q[n], k)])); };
  mix(B, smooth(Q0 - 0.8, Q0 + 1.0, t)); mix(C, smooth(-0.4, 1.5, t - pullAt(a))); mix(D, smooth(FILL - 0.6, FILL + 1.0, e));
  return p;
}

// 箱がすべる道の、手前と奥（main.js が、指の動きを箱の動きに直すのに使う）
const L = (AZ1 - AZ0) / 3, Z0 = LOT.z - 0.1, ZS = [0, 1, 2].map((i) => AZ0 + L * (i + 0.5));
export const TRACK = [new THREE.Vector3(CROSS.x, -0.3, Z0), new THREE.Vector3(CROSS.x, -0.3, ZS[0])];

export function createEi(scene) {
  const root = new THREE.Group(); scene.add(root);
  const add = (geo, col, p, parent = root) => { const m = new THREE.Mesh(geo, toon({ color: col })); m.position.set(...p); m.castShadow = true; parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // ---------- 人 ----------
  const builder = person({ coat: '#8a8f98', pants: '#3d4654', helmet: PAL.y }), you = person({ coat: PAL.blue, pants: '#2b3040', helmet: '#ffffff' });
  const PLACE = [[builder, 0.1, 0.72, 0.9], [you, 0.74, 1.3, -1.9]];
  for (const [p, x, z, ry] of PLACE) { p.g.position.set(x, 0, z); p.g.rotation.y = ry; root.add(p.g); }
  const tb = label('建設会社の人'), ty = label('あなた', true); root.add(tb, ty);
  // ---------- 工事の準備：ショベルカー、三角コーン、通行止めの柵 ----------
  const dig = new THREE.Group(); root.add(dig); dig.position.set(5.0, 0, 1.0); dig.rotation.y = Math.PI; dig.scale.setScalar(1.25);
  for (const z of [-0.2, 0.2]) { add(B(0.7, 0.14, 0.14), '#2f343c', [0, 0.08, z], dig); for (const x of [-0.33, 0.33]) add(new THREE.CylinderGeometry(0.07, 0.07, 0.15, 16).rotateX(Math.PI / 2), '#2f343c', [x, 0.08, z], dig); }
  add(B(0.6, 0.2, 0.42), PAL.o, [-0.05, 0.28, 0], dig); add(B(0.28, 0.26, 0.22), PAL.o, [0.06, 0.5, 0.1], dig); add(B(0.2, 0.16, 0.24), '#2d3a4a', [0.12, 0.52, 0.1], dig);
  const arm = (x, y, len, rz) => { const g = new THREE.Group(); g.position.set(x, y, -0.1); g.rotation.z = rz; dig.add(g); add(B(len, 0.09, 0.09), PAL.o, [len / 2, 0, 0], g); }; arm(0.2, 0.34, 0.62, 0.85); arm(0.6, 0.8, 0.52, -0.95);
  add(B(0.18, 0.18, 0.22), '#5b626c', [0.9, 0.34, -0.1], dig);
  const props = [];
  for (const x of [RX0 - 0.16, RX1 + 0.3]) for (const z of [AZ0 + 0.1, AZ1 - 0.1]) { const c = new THREE.Group(); c.position.set(x, 0, z); root.add(c); add(B(0.17, 0.02, 0.17), '#e2571e', [0, 0.01, 0], c); add(new THREE.ConeGeometry(0.07, 0.26, 18), '#e2571e', [0, 0.14, 0], c); add(new THREE.CylinderGeometry(0.036, 0.05, 0.06, 18), '#ffffff', [0, 0.16, 0], c); props.push(c); }
  for (const x of [RX0 - 0.16, RX1 + 0.3]) { const c = new THREE.Group(); c.position.set(x, 0, CROSS.z); root.add(c); for (const z of [-0.3, 0.3]) add(B(0.03, 0.34, 0.03), '#3b4048', [0, 0.17, z], c); for (let i = 0; i < 8; i++) add(B(0.03, 0.1, 0.1), i % 2 ? '#23262b' : PAL.y, [0, 0.28, -0.35 + i * 0.1], c); props.push(c); }

  // ---------- 提案（青い線）：レールと鋼の球、箱3つ、クレーン ----------
  const over = (o) => noOutline(new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, ...o })), line = over({ color: '#0a86c4' }), bar = B(1, 1, 1);
  const inst = (geo, mat, n, order) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.renderOrder = order; root.add(m); return m; };
  const W = RX1 - RX0, H = -RFLOOR, T = 0.12, RAILX = [-0.5, 0.5], railEnd = Z0 + 0.5;
  const RAIL = RAILX.flatMap((x) => [-0.07, 0.07].map((d) => [[CROSS.x + x + d, RFLOOR, railEnd], [CROSS.x + x + d, RFLOOR, AZ0]]));
  const rails = inst(bar, over({ color: '#26344a' }), RAIL.length, 10), NB = 17, ballMat = over({ color: '#f4fbff' }), balls = inst(new THREE.SphereGeometry(0.056, 16, 12), ballMat, NB * 2, 11);
  const pts = boxPoints(W, H, T, 0.1), segs = [];
  for (const c of [pts.outer, pts.inner]) c.forEach(([x0, a0], i) => { const [x1, a1] = c[(i + 1) % c.length], l = L / 2 - 0.02; for (const z of [l, -l]) segs.push([[x0, a0, z], [x1, a1, z]]); segs.push([[x0, a0, l], [x0, a0, -l]]); });
  const fillGeo = boxGeo(W, H, T, 0.1, L - 0.04), boxes = [0, 1, 2].map((n) => {
    const g = new THREE.Group(); root.add(g); const f = new THREE.Mesh(fillGeo, over({ color: n ? '#7fd3f2' : '#4fc0ee', opacity: 0.5 })); f.renderOrder = 12;
    const e = new THREE.InstancedMesh(bar, over({ color: '#0a86c4' }), segs.length); e.frustumCulled = false; e.renderOrder = 13; segs.forEach((s, i) => stroke(e, i, s, 1, 0.026)); g.add(f, e); return { g, f, e };
  });
  const s2 = 0.46, SPOT = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [LOT.x + x * s2, 0.03, LOT.z + z * s2]);
  const CR = [...SPOT.map((p, i) => [p, SPOT[(i + 1) % 4]]), [[LOT.x, 0.03, LOT.z], [LOT.x, 1.3, LOT.z]], [[LOT.x + 0.35, 1.05, LOT.z], [CROSS.x, 2.3, Z0]]], cr = inst(bar, line, CR.length + 1, 14);
  const spotFill = new THREE.Mesh(new THREE.PlaneGeometry(2 * s2, 2 * s2).rotateX(-Math.PI / 2), over({ color: '#4fc0ee', opacity: 0.4 })); spotFill.position.set(LOT.x, 0.03, LOT.z); spotFill.renderOrder = 10; root.add(spotFill);
  const only = label('ここだけ', true); root.add(only);
  // 引く向きの矢印
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.16, 0], [0.16, 0], [0.16, 0.5], [0.36, 0.5], [0, 0.95], [-0.36, 0.5], [-0.16, 0.5]].map((p) => new THREE.Vector2(...p)))).rotateX(-Math.PI / 2), over({ color: '#ffffff' })); arrow.renderOrder = 16; root.add(arrow);
  // 町の道：トラックの通り道と、待っている車の「！」
  const NR = 12, route = inst(bar, over({ color: '#e2452c' }), NR, 9), waits = [[-1.8, 0.65], [-2.95, 0.65], [6.0, 1.35]].map(([x, z]) => { const s = label('！', true); s.position.set(x, 0.72, z); root.add(s); return s; });

  const plan = designSheet(), order = orderSheet(); scene.add(plan.grp, order.grp);
  const o = new THREE.Object3D();

  function update(on, t, a, cam) {
    root.visible = on; if (!on) { plan.grp.visible = order.grp.visible = false; return; }
    const v = view(t, a), p = t - pullAt(a), e = a.done === null ? -1 : t - a.done, end = e - FILL;
    // ---------- つなぎ：建設会社の人と、道具がそろう ----------
    const pop = (k) => { const x = clamp01(k / 0.45); return x === 0 ? 1e-3 : 1 + Math.sin(x * Math.PI) * 0.18 * (1 - x) - (1 - x) ** 3; };
    props.forEach((c, i) => c.scale.setScalar(pop(t - HIRE - 0.5 - i * 0.12) * 1.25));
    dig.position.x = 5.0 + 5 * (1 - smooth(HIRE, HIRE + 2.2, t)); dig.position.y = 0.012 * Math.abs(Math.sin(t * 16)) * (t < HIRE + 2.2 ? 1 : 0);
    const big = THREE.MathUtils.lerp(1.3, 1.6, smooth(Q0 - 0.8, Q0 + 1, t) * (1 - smooth(-0.6, 1, end)));
    PLACE.forEach(([q, x, z], i) => {
      const come = i ? smooth(Q0 - 2.2, Q0 - 0.2, t) : smooth(HIRE + 0.4, HIRE + 2.4, t), nod = !i && end >= 0 && end < 1.4 ? 0.4 * Math.sin(end * 11) ** 2 * (1 - end / 1.4) : 0;
      walk(q, Math.min(1, 5 * come * (1 - come)), t * 9 + i); q.g.visible = come > 0; q.g.scale.setScalar(big); q.g.position.set(x - (1 - come) * 2.4, 0.02 * Math.abs(Math.sin(t * 9 + i)) * (come < 1 ? 1 : 0), z);
      const talk = !i && v.who === BUILDER, joy = end >= 1.6 && end < 3.6 ? Math.abs(Math.sin((end - 1.6) * 5.2 + i * 0.4)) * (1 - (end - 1.6) / 2) : 0, show = i && p > 0 && end < 0 ? 1.4 : 0;
      q.head.rotation.x = nod + 0.03 * Math.sin(AMB.value * 1.3 + i * 2); q.head.rotation.z = talk && v.key === 'q' ? 0.28 : 0; q.g.position.y += joy * 0.14;
      const ex = talk ? 0.5 + 0.22 * Math.sin(t * 3) : 0; q.armR.rotation.set(-1.5 * ex - show - 2.2 * joy, 0, 0.16 + 0.1 * ex); q.armL.rotation.set(-0.5 * ex - 2.2 * joy, 0, -0.16);
    });
    const named = !(p > 0.4 && end < 0) && end < YES; tb.visible = t > HIRE + 2.4 && named; tb.position.set(builder.g.position.x, 0.87 * big, builder.g.position.z); ty.visible = t > Q0 - 0.2 && named; ty.position.set(you.g.position.x, 0.86 * big, you.g.position.z);

    // ---------- 聞き出した困りごと ----------
    const since = (i) => { const h = a.hear.find((x) => x.i === i); return h ? t - h.t : -1; }, k0 = since(0), k1 = since(1), k2 = since(2), fade = 1 - smooth(-0.3, 0.6, p);
    const sp = k0 < 0 ? 0 : clamp01(k0 / 0.6), away = 1 - smooth(FILL - 1.2, FILL - 0.4, e);
    cr.visible = spotFill.visible = sp > 0 && away > 0.01; spotFill.material.opacity = 0.4 * sp * away; line.opacity = away; only.visible = sp > 0.9 && p < 0.2; only.position.set(LOT.x, 0.55, LOT.z);
    route.visible = k1 >= 0 && fade > 0.01; route.material.opacity = fade * (0.7 + 0.3 * Math.sin(t * 6));
    if (route.visible) { for (let i = 0; i < NR; i++) { const w = clamp01((k1 / 0.9) * NR - i); o.position.set(-6.6 + i * 0.5, 0.02, 1.0); o.quaternion.identity(); o.scale.set(0.3 * w + 1e-4, 0.012, 0.12); o.updateMatrix(); route.setMatrixAt(i, o.matrix); } route.instanceMatrix.needsUpdate = true; }
    waits.forEach((s, i) => { s.visible = k2 > i * 0.15 && fade > 0.5; s.position.y = 0.72 + 0.06 * Math.abs(Math.sin(t * 5 + i)); });

    // ---------- 提案：レール、箱、クレーン ----------
    const r = smooth(0, 0.9, p) * away; rails.visible = balls.visible = r > 0.001;
    if (rails.visible) {
      rails.material.opacity = ballMat.opacity = away; RAIL.forEach((s, i) => stroke(rails, i, s, smooth(0, 0.9, p), 0.03)); rails.instanceMatrix.needsUpdate = true;
      const len = railEnd - AZ0, roll = -(a.done === null ? a.pull : 1 + smooth(0.5, 3.1, e) * 2) * 1.4;   // 箱の半分の速さで、球も奥へ進む
      for (let i = 0; i < NB * 2; i++) { const u = ((((i % NB) / NB) * len + roll) % len + len) % len, z = AZ0 + u, w = z > railEnd - len * smooth(0, 0.9, p) ? 1 : 1e-4; o.position.set(CROSS.x + RAILX[i < NB ? 0 : 1], RFLOOR + 0.02, z); o.quaternion.identity(); o.scale.setScalar(w); o.updateMatrix(); balls.setMatrixAt(i, o.matrix); }
      balls.instanceMatrix.needsUpdate = true;
    }
    let hook = 1.3;
    boxes.forEach(({ g, f, e: ed }, n) => {
      const s0 = n === 0 ? p - 0.4 : e - 0.5 - (n - 1) * 1.3, down = smooth(0, n ? 0.6 : 1.1, s0), slide = n === 0 ? (a.done === null ? a.pull : 1) : smooth(0.55, 1.35, s0);
      g.visible = s0 > 0; if (!g.visible) return;
      const y = THREE.MathUtils.lerp(1.5, RFLOOR + 0.03, down); g.position.set(CROSS.x, y, THREE.MathUtils.lerp(Z0, ZS[n], slide)); f.material.opacity = 0.5 * smooth(0, 0.3, s0); ed.material.opacity = smooth(0, 0.3, s0);
      if (slide < 0.02) hook = y + H;
    });
    if (cr.visible) { CR.forEach((s, i) => stroke(cr, i, s, i < 4 ? sp : i === 4 ? smooth(0.3, 0.9, k0) : smooth(0.6, 1.2, k0), i < 4 ? 0.04 : 0.05)); stroke(cr, CR.length, [[CROSS.x, 2.3, Z0], [CROSS.x, hook, Z0]], smooth(1.1, 1.4, k0), 0.022); cr.instanceMatrix.needsUpdate = true; }
    const go = a.done === null && p > LOWER ? 1 - smooth(0.05, 0.3, a.pull) : 0; arrow.visible = go > 0.01; arrow.material.opacity = go; arrow.position.set(CROSS.x, 0.06, Z0 - 0.45 - 0.22 * (0.5 - 0.5 * Math.cos(t * 3.4)));

    // ---------- 紙 ----------
    plan.place(smooth(0.8, 1.6, t) * (1 - smooth(HIRE - 0.7, HIRE - 0.1, t)), smooth(1.9, 2.5, t), cam);
    const w = end - YES; order.place(smooth(0, 0.7, w) * (1 - smooth(ORDER - 0.6, ORDER, w)), smooth(1.5, 1.8, w), cam);
  }
  return { update };
}
