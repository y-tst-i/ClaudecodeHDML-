import * as THREE from 'three';
import { toon, noOutline } from './toon.js';
import { smooth, clamp01, mulberry32, PAL } from './town.js';
import { boxGeo, boxPoints, makeTruck } from './box.js';
import { person, label } from './se.js';
import { createBaton } from './baton.js';

// 2つ目の仕事「開発」：総研の試験室。道のすぐ下に置いても、こわれない箱を考える。
// 絵は「場面が始まってからの時間 t」と「いつ、箱をどう変え、いつトラックを通したか a」だけで決まる。
//   a = { set: [{ t, th, re }], test: [{ t, th, re }] }   th：壁の厚さ 0〜2、re：鉄筋 0〜2

export const TH = ['ふつう', '厚い', 'とても厚い'], RE = ['ふつう', '多い', 'とても多い'];
const DEEP = 5.0, THIN = 9.4, FIRST = 10.8, ASK = 14.4, RUN = 2.9, OKT = 5.0, TWO = 6.0;
export const BATON = new THREE.Vector3(0, 3.55, 1.0), CRACK = FIRST + 1.2;   // バトンの浮く所、最初のひびの時刻
// 結果：鉄筋を特別に組むか、壁を厚くするかの2通りが正解。とても厚いと重すぎて運べない
export const judge = ({ th, re }) => (th === 2 ? 'heavy' : th === 0 && re === 2 ? 'rebar' : th === 1 && re >= 1 ? 'thick' : th + re === 1 ? 'crack1' : 'crack2');
const good = (k) => k === 'rebar' || k === 'thick';
export const weight = ({ th, re }) => [0.5, 0.68, 0.94][th] + re * 0.03;   // 運べる重さの線は 0.8
export const now = (a) => a.set.at(-1) ?? { t: 0, th: 0, re: 0 };
const okAt = (a) => { const l = a.test.at(-1); return l && good(judge(l)) ? l.t + RUN : Infinity; };

const SAY = {
  crack2: ['また、ひびが入った。', 'まだ、弱い。もっと丈夫にしたい。'],
  crack1: ['おしい。\n細いひびが残った。', 'あと少しだけ、丈夫にしたい。'],
  heavy: ['丈夫だけど、\n重すぎる。', '線をこえると、運べない。運ぶ所まで考える。'],
  rebar: ['こわれない。\n鉄筋で、支えた。', '壁の厚さはそのままで、鉄筋を特別に組んだ箱。'],
  thick: ['こわれない。\n厚い壁で、支えた。', '壁を厚くして、鉄筋も足した箱。'],
};
export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < DEEP) return { key: 'i0', who: '総合技術研究所の試験室', title: 'この町の工事より、\nずっと前。', sub: '設計と開発がいる部署。新しい箱を、試している。' };
  if (t < THIN) return { key: 'i1', title: '上の土が厚いと、\n重さが散る。', sub: '車の重さは、土の中で広がって、箱に届く。' };
  if (t < ASK) return { key: 'i2', title: '土がうすいと、\n重さがじかにかかる。', sub: '道のすぐ下に置く箱は、ここがむずかしい。' };
  const e = t - okAt(a), l = a.test.at(-1), run = l && t < l.t + RUN;
  if (e >= OKT + TWO) return { key: 'e2', title: 'この箱が、\nあの町へ届く。', sub: '次のバトンは、営業へ。', take: e > OKT + TWO + 0.8 };
  if (e >= OKT) return { key: 'e1', title: '答えは、\n1つじゃなかった。', sub: '厚い壁と、特別な鉄筋。どちらも実際につくる箱。' };
  if (run) return { key: 'run' + a.test.length, who: '試験', title: 'トラックを通す。', sub: '道のすぐ下で、重さを受けとめられるか。', panel: 1, busy: 1 };
  if (l) { const k = judge(l); return { key: 'r' + a.test.length, title: SAY[k][0], sub: SAY[k][1], panel: good(k) ? 0 : 1, kind: k }; }
  return { key: 'q', title: 'ふつうの箱では、\nひびが入った。', sub: '壁の厚さと鉄筋を変えて、こわれない箱を考える。', panel: 1 };
}
// 音と、バトンの状態
export const state = (t, a) => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, baton: smooth(OKT + TWO - 0.2, OKT + TWO + 1.2, t - okAt(a)), batonTint: 2 });
export const busy = (t, a) => t < ASK || t < (a.test.at(-1)?.t ?? -9) + RUN || okAt(a) < Infinity;

export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, dist = Math.max(4.9 / (tv * aspect), 10.8), w = dist * tv * aspect, k = smooth(0, 3, t);
  const low = smooth(ASK - 0.8, ASK + 0.4, t) * (1 - smooth(0, 1.2, t - okAt(a)));   // スマホ：操作の箱が出ている間だけ、絵を上へよける
  return { yaw: 0.16 + Math.sin(t * 0.17) * 0.05, pitch: 0.2 + 0.14 * (1 - k), dist: dist * (1 + 0.25 * (1 - k)), x: wide ? -w * 0.17 : -0.12, y: wide ? 2.05 : 2.3 - 1.0 * low, z: 0 };
}

export function createDev(paint) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#e4ebef');
  scene.add(new THREE.AmbientLight('#dfe7f5', 1.25));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.0); sun.position.set(-5, 9, 8); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -4, near: 1, far: 30 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; scene.add(sun);
  const add = (geo, col, p, parent = scene, extra = {}) => { const m = new THREE.Mesh(geo, toon({ color: col, ...extra })); m.position.set(...p); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // ---------- 部屋：床、壁、窓、棚の試験体 ----------
  noOutline(add(new THREE.PlaneGeometry(60, 30).rotateX(-Math.PI / 2), '#c9d2d8', [0, 0, 0]).material);
  noOutline(add(new THREE.PlaneGeometry(60, 20), '#eef2f4', [0, 10, -4.2]).material);
  add(B(60, 0.5, 0.06), PAL.y, [0, 0.9, -4.16]);
  for (const x of [-6.6, -3.3, 3.3, 6.6]) { add(B(2.3, 2.2, 0.08), '#ffffff', [x, 6.6, -4.14]); noOutline(add(B(2.06, 1.96, 0.1), '#a9d5ee', [x, 6.6, -4.12]).material); add(B(0.06, 1.96, 0.12), '#ffffff', [x, 6.6, -4.1]); }
  for (const sx of [-1, 1]) for (let r = 0; r < 3; r++) {
    const y = 1.7 + r * 1.05; add(B(4.6, 0.08, 0.7), '#8c98a3', [sx * 3.4, y, -3.75]);
    const rnd = mulberry32(50 + r * 7 + sx);
    for (let i = 0; i < 11; i++) { const x = sx * 3.4 - 2.05 + i * 0.41; if (rnd() < 0.12) continue; if (rnd() < 0.7) add(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 16), ['#c9c6bd', '#d9d6cd', '#b9b8b3'][Math.floor(rnd() * 3)], [x, y + 0.29, -3.75]); else { const m = add(boxGeo(0.36, 0.34, 0.06, 0.05, 0.4), '#cfccc3', [x, y + 0.04, -3.75]); m.rotation.y = 0.3; } }
  }

  // ---------- 試験の台：土、箱、道路 ----------
  const X = 5.2, Z = 1.0, Y0 = 0.42, IW = 1.9, IH = 1.2;   // 土の横幅の半分、奥行の半分、台の高さ、箱の内側の広さ
  add(B(2 * X + 0.3, 0.3, 2 * Z + 0.3), '#5d6a78', [0, 0.27, 0]);
  for (const x of [-4.6, -1.6, 1.6, 4.6]) for (const z of [-0.8, 0.8]) add(B(0.18, 0.14, 0.18), '#3b4048', [x, 0.07, z]);
  const soilMat = { color: '#b98c60' }, bed = add(B(2 * X, 0.12, 2 * Z), '#d8cfbd', [0, Y0 + 0.06, 0]);
  const sL = add(B(1, 1, 2 * Z), soilMat.color, [0, 0, 0]), sR = add(B(1, 1, 2 * Z), soilMat.color, [0, 0, 0]), cov = add(B(2 * X, 1, 2 * Z), '#a97c52', [0, 0, 0]);
  const road = add(B(2 * X, 0.09, 2 * Z), '#ffffff', [0, 0, 0], scene, { map: (() => { const t = paint.road.clone(); t.repeat.set(7, 1.3); t.needsUpdate = true; return t; })() });
  const lines = Array.from({ length: 12 }, (_, i) => noOutline(add(B(0.5, 0.012, 0.07), '#ffffff', [-5 + i * 0.9, 0, 0]).material) && scene.children.at(-1));
  { const rnd = mulberry32(77); for (let i = 0; i < 64; i++) { const x = (1.75 + rnd() * 3.3) * (i % 2 ? 1 : -1), m = add(new THREE.SphereGeometry(0.05 + rnd() * 0.05, 10, 8), ['#d3ac80', '#9a7048', '#8a8f94'][i % 3], [x, 0.66 + rnd() * 1.2, Z]); m.scale.z = 0.25; noOutline(m.material); m.castShadow = false; } }
  const boxMat = toon({ color: '#d4d1c8' }), box = new THREE.Mesh(new THREE.BufferGeometry(), boxMat); box.castShadow = box.receiveShadow = true; box.position.y = Y0 + 0.12; scene.add(box);
  let built = -1;
  // 鉄筋：断面に見える点と、それをつなぐ線
  const ND = 220, steel = noOutline(new THREE.MeshBasicMaterial({ color: '#c4521f' })), dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12).rotateX(Math.PI / 2), steel, ND), bars = new THREE.InstancedMesh(B(1, 1, 1), steel, 8);
  dots.frustumCulled = bars.frustumCulled = false; box.add(dots, bars);
  // ひび
  const crackMat = noOutline(new THREE.MeshBasicMaterial({ color: '#1c1c1e', side: THREE.DoubleSide })), CR = [];
  for (const [x, dir, big] of [[0.02, 1, 0], [-0.42, 1, 1], [0.46, 1, 1], [-0.86, 1, 1], [0.88, 1, 1]]) {
    const r = mulberry32(Math.round(x * 100) + 200), g = new THREE.BufferGeometry(), v = [], N = 7; let px = 0;
    for (let i = 0; i < N; i++) { const nx = px + (r() - 0.5) * 0.09, y0 = i / N, y1 = (i + 1) / N, w0 = 0.024 * (1 - y0 * 0.75), w1 = 0.024 * (1 - y1 * 0.75); v.push(px - w0, y0, 0, px + w0, y0, 0, nx + w1, y1, 0, px - w0, y0, 0, nx + w1, y1, 0, nx - w1, y1, 0); px = nx; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const m = new THREE.Mesh(g, crackMat); m.position.set(x, 0, Z + 0.012); m.frustumCulled = false; box.add(m); CR.push({ m, big, N });
  }
  // 重さの矢印
  const NA = 11, aMat = noOutline(new THREE.MeshBasicMaterial({ color: '#e2452c', transparent: true, opacity: 0.92, depthTest: false }));
  const heads = new THREE.InstancedMesh(new THREE.ConeGeometry(0.085, 0.15, 18).rotateX(Math.PI).translate(0, 0.075, 0), aMat, NA), shafts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 10).translate(0, 0.5, 0), aMat, NA);
  for (const m of [heads, shafts]) { m.frustumCulled = false; m.renderOrder = 10; scene.add(m); }

  const truck = makeTruck(PAL.o); truck.scale.setScalar(2.1); scene.add(truck);
  // 人：あなた（開発）と、設計
  const you = person({ coat: PAL.y, pants: '#2b3040', helmet: '#ffffff' }), mate = person({ coat: PAL.g, pants: '#2b3040', helmet: '#ffffff' });
  for (const [p, x, ry] of [[you, -1.42, 0.9 + Math.PI / 2], [mate, 1.62, -0.9 - Math.PI / 2]]) { p.g.position.set(x, 0, 2.3); p.g.rotation.y = ry; p.g.scale.setScalar(1.45); scene.add(p.g); }
  const ty = label('あなた', true), tm = label('設計'); for (const [s, p] of [[ty, you], [tm, mate]]) { s.scale.multiplyScalar(1.3); s.position.set(p.g.position.x, 1.3, 2.3); scene.add(s); }

  const tags = [label('鉄筋を特別に組んだ箱', true), label('壁を厚くした箱', true)]; for (const s of tags) { s.scale.multiplyScalar(1.5); scene.add(s); }
  const baton = createBaton(); scene.add(baton.group);

  const o = new THREE.Object3D();
  function update(t, a, s) {
    // ---------- 箱の形（変えた時は 0.35 秒で変わる） ----------
    const e = t - okAt(a), n = a.set.length, cur = now(a), prev = a.set[n - 2] ?? { th: 0, re: 0 };
    let th = n ? THREE.MathUtils.lerp(prev.th, cur.th, smooth(0, 0.35, t - cur.t)) : 0, re = cur.re;
    if (e >= OKT) { const kind = judge(a.test.at(-1)), u = (e - OKT) / 1.9, first = kind === 'thick' ? 1 : 0, w = smooth(0.75, 1, u % 1), i = Math.floor(u), at = (j) => (j + first) % 2; th = THREE.MathUtils.lerp(at(i), at(i + 1), w); re = th > 0.5 ? 1 : 2; if (e > OKT + TWO) { th = 1; re = 1; } }   // 2つの答えを、かわるがわる見せる
    const T = th < 1 ? 0.2 + 0.11 * th : 0.31 + 0.16 * (th - 1), W = IW + 2 * T, H = IH + 2 * T, C = 0.16;
    if (Math.abs(T - built) > 1e-4) { box.geometry.dispose(); box.geometry = boxGeo(W, H, T, C, 2 * Z); built = T; }
    const top = box.position.y + H, c = THREE.MathUtils.lerp(0.95, 0.1, smooth(THIN - 0.2, THIN + 1.1, t));
    const sh = H; for (const [m, d] of [[sL, -1], [sR, 1]]) { const w = X - W / 2; m.scale.set(w, sh, 0.998); m.position.set(d * (W / 2 + w / 2), box.position.y + sh / 2, 0); }
    cov.scale.y = c; cov.position.y = top + c / 2; road.position.y = top + c + 0.045; lines.forEach((l) => { l.position.y = top + c + 0.093; });
    tags.forEach((g, i) => { g.visible = e >= OKT && e < OKT + TWO && (th > 0.5 ? 1 : 0) === i; g.position.set(0, top + 0.95, Z); });
    baton.update(s, 1);
    // 鉄筋
    let k = 0, b = 0; const step = [0.36, 0.2, 0.13][re];
    const ring = (d) => {
      const w = W / 2 - d, y0 = d, y1 = H - d;
      const seg = [[-w, y0, w, y0], [w, y0, w, y1], [w, y1, -w, y1], [-w, y1, -w, y0]];
      for (const [x0, a0, x1, a1] of seg) {
        const L = Math.hypot(x1 - x0, a1 - a0), m = Math.max(1, Math.round(L / step));
        for (let i = 0; i < m && k < ND; i++) { o.position.set(x0 + ((x1 - x0) * i) / m, a0 + ((a1 - a0) * i) / m, Z + 0.012); o.quaternion.identity(); o.scale.setScalar(1); o.updateMatrix(); dots.setMatrixAt(k++, o.matrix); }
        o.position.set((x0 + x1) / 2, (a0 + a1) / 2, Z + 0.004); o.scale.set(Math.abs(x1 - x0) + 0.016, Math.abs(a1 - a0) + 0.016, 0.006); o.updateMatrix(); bars.setMatrixAt(b++, o.matrix);
      }
    };
    ring(0.06); if (re > 0) ring(T - 0.06);
    o.scale.setScalar(1e-4); o.position.set(0, -9, 0); o.updateMatrix(); for (; k < ND; k++) dots.setMatrixAt(k, o.matrix); for (; b < 8; b++) bars.setMatrixAt(b, o.matrix);
    dots.instanceMatrix.needsUpdate = bars.instanceMatrix.needsUpdate = true;

    // ---------- トラックと重さ ----------
    const tests = [{ t: DEEP + 0.2, sev: 0 }, { t: FIRST, sev: 1 }, ...a.test.map((x) => ({ t: x.t, sev: { crack2: 1, crack1: 0.35 }[judge(x)] ?? 0 }))].filter((x) => t >= x.t), l = tests.at(-1), tt = l ? t - l.t : -1;
    const out = 1.7 + (tests.length > 1 ? 1.2 : 0.9), x = tt < 0 ? -9 : tt < out ? -8 + 8 * (1 - (1 - clamp01(tt / 1.4)) ** 3) : 9 * clamp01((tt - out) / 1.3) ** 2;
    const press = Math.exp(-((x / 1.3) ** 2)), sink = press * (0.02 + 0.02 * (l?.sev ?? 0) * smooth(1.2, 1.8, tt));
    truck.visible = tt >= 0 && x < 8.9; truck.position.set(x, top + c + 0.09 - sink + 0.012 * Math.abs(Math.sin(t * 22)) * (Math.abs(x) > 0.05 ? 1 : 0), 0.28);
    const spread = 1.5 + 2 * c * 1.05, len = 0.62 * (1.7 / spread) ** 1.4;
    for (let i = 0; i < NA; i++) {
      const ax = ((i / (NA - 1)) * 2 - 1) * (W / 2 - 0.1), q = press * smooth(spread / 2 + 0.12, spread / 2 - 0.12, Math.abs(ax - x)) * len;
      o.quaternion.identity(); o.position.set(ax, top - 0.02 + 0.03 * Math.sin(t * 9 + i), Z + 0.05); const s = clamp01(q * 6); o.scale.set(Math.max(1e-4, s), Math.max(1e-4, s), Math.max(1e-4, s)); o.updateMatrix(); heads.setMatrixAt(i, o.matrix);
      o.position.y += 0.13 * s; o.scale.y = Math.max(1e-4, q); o.updateMatrix(); shafts.setMatrixAt(i, o.matrix);
    }
    heads.instanceMatrix.needsUpdate = shafts.instanceMatrix.needsUpdate = true;
    // ひび：箱を作り直すと消える
    const grow = l && l.sev > 0 && !(cur.t > l.t) ? smooth(1.15, 2.1, tt) : 0;
    CR.forEach(({ m, big, N }) => { m.visible = grow > 0 && (!big || l.sev > 0.5); if (m.visible) { m.position.y = H - T; m.scale.set(l.sev > 0.5 ? 1 : 0.55, T * (l.sev > 0.5 ? 0.92 : 0.6), 1); m.geometry.setDrawRange(0, Math.ceil(N * grow) * 6); } });

    // ---------- 人 ----------
    const bad = l && l.sev > 0 && grow > 0.5 && tt < 4, joy = e >= 0 && e < 2.2;
    for (const [i, p] of [you, mate].entries()) { p.head.rotation.z = bad ? 0.35 * (i ? -1 : 1) : 0; p.head.rotation.x = 0.03 * Math.sin(t * 1.4 + i * 2); p.g.position.y = joy ? 0.16 * Math.abs(Math.sin(e * 5.5 + i * 0.5)) * (1 - e / 2.2) : 0; const up = joy ? 1 : 0; p.armL.rotation.set(-2.6 * up, 0, -0.16); p.armR.rotation.set(-2.6 * up - (n && t - cur.t < 0.8 && !i ? 1.4 : 0), 0, 0.16); }
  }
  return { scene, update };
}
