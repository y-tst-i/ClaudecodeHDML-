import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, noOutline } from './toon.js';

// 人：作業着、安全ベストの反射材、ヘルメット、目。体の部分ごとに1つの形にまとめて、描く回数を減らす。
// 場面は g（置き場所）と head・armL・armR（身ぶり）を動かす。呼吸、まばたき、目線、歩く足は、その内側でまとめて動かす。

const C = new THREE.Color();
const tint = (geo, col) => { C.set(col); const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
const ball = (r, sx = 1, sy = 1, sz = 1, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz);
const tube = (a, b, h, n = 18, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
let skinMat = null, eyeMat = null, eyeGeo = null;
const ALL = [];

export function person({ coat, pants, helmet, skin = '#f3cdae', hair = '#3a3230', style = 'short', card = false }) {
  skinMat ??= toon({ vertexColors: true }); eyeMat ??= noOutline(new THREE.MeshBasicMaterial({ color: '#2b2523' }));
  eyeGeo ??= mergeGeometries([-1, 1].map((s) => ball(0.0105, 1, 1.55, 0.6, 10, 8).translate(s * 0.032, 0, 0)));
  const part = (parent, list) => { const m = new THREE.Mesh(mergeGeometries(list.map(([geo, col, x = 0, y = 0, z = 0]) => tint(geo.translate(x, y, z), col))), skinMat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const group = (parent, x, y, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
  const g = new THREE.Group(), body = group(g, 0, 0), tape = '#f4f2e2', band = helmet ? '#5c6470' : null;
  // 足：もも、すね、靴
  const legs = [-0.043, 0.043].map((x) => { const l = group(g, x, 0.215); part(l, [[new THREE.CapsuleGeometry(0.037, 0.12, 4, 12), pants, 0, -0.09], [ball(0.042, 1, 0.72, 1.5), '#2a2725', 0, -0.186, 0.018]]); return l; });
  // 胴：上着、えり、首。現場の人は反射材、事務の人は名札（card）
  const coatGeo = new THREE.LatheGeometry([[0.001, 0.19], [0.094, 0.19], [0.103, 0.205], [0.1, 0.26], [0.09, 0.34], [0.086, 0.41], [0.072, 0.465], [0.046, 0.492], [0.001, 0.5]].map((p) => new THREE.Vector2(...p)), 22);
  const torso = [[coatGeo, coat], [tube(0.047, 0.058, 0.026), helmet || card ? '#f3f4f3' : coat, 0, 0.492], [tube(0.034, 0.034, 0.05), skin, 0, 0.515]];
  if (band) { torso.push([tube(0.0965, 0.1, 0.03, 22, true), tape, 0, 0.292]); for (const x of [-0.045, 0.045]) for (const s of [1, -1]) torso.push([box(0.018, 0.15, 0.01).rotateX(-0.13 * s), tape, x, 0.385, 0.077 * s]); }
  else if (card) torso.push([box(0.034, 0.042, 0.006), '#ffffff', 0.03, 0.37, 0.09], [box(0.034, 0.012, 0.008), '#32B3DC', 0.03, 0.385, 0.09]);
  part(body, torso);
  const arm = (x) => { const a = group(body, x, 0.45), m = part(a, [[new THREE.CapsuleGeometry(0.029, 0.13, 4, 12), coat, 0, -0.075], [tube(0.03, 0.03, 0.018), band ? tape : card ? '#ffffff' : coat, 0, -0.155], [ball(0.029, 1, 1.12, 1), skin, 0, -0.192]]); return [a, m]; };
  const [armL, mL] = arm(-0.095), [armR, mR] = arm(0.095);
  // 頭：耳、髪、ヘルメット（つばと、中央のすじ）
  const head = group(body, 0, 0.53), h = [[ball(0.088, 1, 1, 1, 24, 18), skin, 0, 0.07], [ball(0.02), skin, -0.087, 0.062], [ball(0.02), skin, 0.087, 0.062]];
  if (style !== 'short') h.push([ball(0.094, 1.04, 1.0, 0.82, 20, 14), hair, 0, 0.045, -0.03]); if (style === 'bun') h.push([ball(0.042), hair, 0, 0.15, -0.07]);
  if (helmet) h.push([ball(0.092, 1, 0.9, 1), hair, 0, 0.066, -0.012], [new THREE.SphereGeometry(0.1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.02, 1.08), helmet, 0, 0.09], [tube(0.108, 0.111, 0.014, 26).scale(1, 1, 1.08), helmet, 0, 0.092], [tube(0.072, 0.074, 0.012, 20), helmet, 0, 0.09, 0.062], [new THREE.TorusGeometry(0.1, 0.0085, 6, 18, Math.PI).rotateY(Math.PI / 2).scale(1, 1.03, 1.08), helmet, 0, 0.092]);
  else h.push([new THREE.SphereGeometry(0.0965, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.36), hair, 0, 0.078, -0.008]);
  const face = part(head, h), eyes = new THREE.Mesh(eyeGeo, eyeMat); eyes.position.set(0, 0.064, 0.0805); face.add(eyes);
  const p = { g, body, head, armL, armR, gait: { k: 0, ph: 0 } }; ALL.push({ g, body, face, eyes, mL, mR, legs, gait: p.gait, s: ALL.length * 1.37 }); return p;
}
// 歩く：k は歩幅（0で止まる）、ph は足の進み
export const walk = (p, k, ph) => { p.gait.k = k; p.gait.ph = ph; };

// みんなの小さな動き。時計だけで決まる（前のコマに頼らない）
const pulse = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
export function animatePeople(clock) {
  for (const { g, body, face, eyes, mL, mR, legs, gait, s } of ALL) {
    if (!g.visible) continue;
    const t = clock + s * 3.1, br = Math.sin(t * 1.9), { k, ph } = gait, st = 0.72 * k * Math.sin(ph);
    body.scale.set(1 - 0.006 * br, 1 + 0.011 * br, 1 - 0.006 * br); body.rotation.set(0.07 * k, 0, 0.014 * Math.sin(t * 0.7));
    legs[0].rotation.x = st; legs[1].rotation.x = -st; mL.rotation.set(-0.8 * st + 0.03 * br, 0, 0); mR.rotation.set(0.8 * st - 0.03 * br, 0, 0);
    const u = (t / 7.3) % 1, dir = Math.sin(Math.floor(t / 7.3) * 12.9) > 0 ? 1 : -1; face.rotation.y = 0.34 * dir * pulse((u - 0.55) * 9) * (1 - pulse((u - 0.8) * 9)) * (1 - k);   // ときどき、横を見る
    const b = t % 3.7; eyes.scale.y = b < 0.14 ? 0.12 : 1;   // まばたき
  }
}
