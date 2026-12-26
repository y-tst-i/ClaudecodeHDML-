import * as THREE from 'three';
import { toon, noOutline, useRig } from './toon.js';
import { mulberry32, PAL } from './town.js';
import { boxGeo } from './box.js';

// 総合技術研究所の部屋：床、壁、窓、棚の試験体。開発（試験室）と設計で使う
export function createRoom() {
  useRig('room'); const scene = new THREE.Scene(); scene.background = new THREE.Color('#e4ebef');
  scene.add(new THREE.AmbientLight('#dfe7f5', 1.25));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.0); sun.position.set(-5, 9, 8); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -4, near: 1, far: 30 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; scene.add(sun);
  const add = (geo, col, p, parent = scene, extra = {}) => { const m = new THREE.Mesh(geo, toon({ color: col, ...extra })); m.position.set(...p); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // ---------- 部屋：床、壁、窓、棚の試験体 ----------
  noOutline(add(new THREE.PlaneGeometry(60, 30).rotateX(-Math.PI / 2), '#c9d2d8', [0, 0, 0]).material);
  noOutline(add(new THREE.PlaneGeometry(60, 20), '#eef2f4', [0, 10, -4.2]).material);
  for (let i = -8; i <= 8; i++) noOutline(add(B(0.02, 0.004, 16), '#b7c2ca', [i * 1.3, 0.002, 4]).material); for (let i = 0; i < 9; i++) noOutline(add(B(30, 0.004, 0.02), '#b7c2ca', [0, 0.002, -3.4 + i * 1.3]).material);
  noOutline(add(B(30, 0.006, 0.09), PAL.y, [0, 0.004, 3.1]).material);
  add(B(60, 0.5, 0.06), PAL.y, [0, 0.9, -4.16]);
  for (const x of [-6.6, -3.3, 3.3, 6.6]) { add(B(2.3, 2.2, 0.08), '#ffffff', [x, 6.6, -4.14]); noOutline(add(B(2.06, 1.96, 0.1), '#a9d5ee', [x, 6.6, -4.12]).material); add(B(0.06, 1.96, 0.12), '#ffffff', [x, 6.6, -4.1]); }
  for (const sx of [-1, 1]) for (let r = 0; r < 3; r++) {
    const y = 1.7 + r * 1.05; add(B(4.6, 0.08, 0.7), '#8c98a3', [sx * 3.4, y, -3.75]);
    const rnd = mulberry32(50 + r * 7 + sx);
    for (let i = 0; i < 11; i++) { const x = sx * 3.4 - 2.05 + i * 0.41; if (rnd() < 0.12) continue; if (rnd() < 0.7) add(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 16), ['#c9c6bd', '#d9d6cd', '#b9b8b3'][Math.floor(rnd() * 3)], [x, y + 0.29, -3.75]); else { const m = add(boxGeo(0.36, 0.34, 0.06, 0.05, 0.4), '#cfccc3', [x, y + 0.04, -3.75]); m.rotation.y = 0.3; } }
  }
  // 壁の物：掲示板（紙は無地）、時計、配管、消火器、扉
  add(B(1.9, 1.24, 0.06), '#a9794a', [0, 3.0, -4.14]); add(B(1.76, 1.1, 0.07), '#d9c39a', [0, 3.0, -4.13]); for (const [x, y, w, h, c, r] of [[-0.55, 3.2, 0.36, 0.48, '#ffffff', 0.04], [-0.08, 3.18, 0.4, 0.3, PAL.c, -0.03], [0.48, 3.16, 0.4, 0.54, '#ffffff', -0.02], [-0.5, 2.68, 0.3, 0.22, PAL.y, -0.05], [-0.05, 2.76, 0.34, 0.44, '#ffffff', 0.05], [0.5, 2.66, 0.44, 0.26, PAL.g, 0.03]]) { const m = add(B(w, h, 0.012), c, [x, y, -4.085]); m.rotation.z = r; }
  add(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 32).rotateX(Math.PI / 2), '#3b4048', [0, 4.5, -4.12]); noOutline(add(new THREE.CircleGeometry(0.29, 32), '#ffffff', [0, 4.5, -4.07]).material); for (const [l, a, w] of [[0.15, -1.0, 0.035], [0.23, 0.9, 0.022]]) { const m = add(B(w, l, 0.01).translate(0, l / 2, 0), '#23262b', [0, 4.5, -4.06]); m.rotation.z = a; }
  for (const y of [5.05, 5.25]) add(new THREE.CylinderGeometry(0.055, 0.055, 26, 12).rotateZ(Math.PI / 2), y > 5.1 ? '#8c98a3' : PAL.c, [0, y, -4.0]);
  for (const x of [-6.3, 6.3]) add(new THREE.CylinderGeometry(0.07, 0.07, 5.2, 12), '#8c98a3', [x, 2.6, -4.0]);
  const ext = new THREE.Group(); ext.position.set(1.28, 0, -3.95); scene.add(ext); add(new THREE.CylinderGeometry(0.1, 0.1, 0.4, 18), '#d8321e', [0, 0.24, 0], ext); add(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 14), '#23262b', [0, 0.48, 0], ext); add(B(0.17, 0.03, 0.05), '#23262b', [0.04, 0.54, 0], ext);
  // 手前の床の物（スマホの縦長の画面で、下半分に見える。横長の画面では入らない）：試験体をのせた台と、材料のバケツ
  add(B(1.3, 0.12, 0.9), '#b98d5a', [1.05, 0.08, 6.0]); for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 18), ['#c9c6bd', '#d9d6cd', '#b9b8b3'][i % 3], [0.65 + (i % 3) * 0.4, 0.32, 5.78 + Math.floor(i / 3) * 0.42]);
  for (const [x, z, c] of [[-1.2, 5.6, PAL.c], [-0.75, 6.1, '#d8c9a4']]) { add(new THREE.CylinderGeometry(0.2, 0.15, 0.34, 24), '#6d7a86', [x, 0.17, z]); noOutline(add(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 24), c, [x, 0.345, z]).material); }
  return { scene, add, B };
}
