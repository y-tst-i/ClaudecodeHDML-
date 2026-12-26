import * as THREE from 'three';
import { toon, noOutline } from './toon.js';
import { mulberry32, PAL } from './town.js';
import { boxGeo } from './box.js';

// 総合技術研究所の部屋：床、壁、窓、棚の試験体。開発（試験室）と設計で使う
export function createRoom() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#e4ebef');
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
  // 手前の床の物（スマホの縦長の画面で、下半分に見える。横長の画面では入らない）：試験体をのせた台と、材料のバケツ
  add(B(1.3, 0.12, 0.9), '#b98d5a', [1.05, 0.08, 6.0]); for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 18), ['#c9c6bd', '#d9d6cd', '#b9b8b3'][i % 3], [0.65 + (i % 3) * 0.4, 0.32, 5.78 + Math.floor(i / 3) * 0.42]);
  for (const [x, z, c] of [[-1.2, 5.6, PAL.c], [-0.75, 6.1, '#d8c9a4']]) { add(new THREE.CylinderGeometry(0.2, 0.15, 0.34, 24), '#6d7a86', [x, 0.17, z]); noOutline(add(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 24), c, [x, 0.345, z]).material); }
  return { scene, add, B };
}
