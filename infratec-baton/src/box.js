import * as THREE from 'three';
import { toon } from './toon.js';

// 場面をまたいで使う形：ボックスカルバートの断面と、トラック

// 箱の断面の頂点（外側4つ、内側8つ）。内側の四すみは斜め（ハンチ）。原点は底のまん中
export function boxPoints(w, h, t, c) {
  const x = w / 2 - t, y0 = t, y1 = h - t;
  return {
    outer: [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]],
    inner: [[-x + c, y0], [x - c, y0], [x, y0 + c], [x, y1 - c], [x - c, y1], [-x + c, y1], [-x, y1 - c], [-x, y0 + c]],
  };
}
export function boxGeo(w, h, t, c, len) {
  const { outer, inner } = boxPoints(w, h, t, c), v = (p) => new THREE.Vector2(...p);
  const s = new THREE.Shape(outer.map(v)); s.holes.push(new THREE.Path(inner.map(v).reverse()));
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}
// 長さ 0.86 のトラック（+x 向き）。原点はタイヤの下
export function makeTruck(cab) {
  const g = new THREE.Group();
  for (const [w, h, d, x, y, c] of [[0.62, 0.3, 0.4, -0.14, 0.27, '#f2f2ee'], [0.24, 0.26, 0.38, 0.32, 0.23, cab], [0.06, 0.12, 0.34, 0.42, 0.28, '#2d3a4a'], [0.86, 0.05, 0.36, 0, 0.1, '#3b4048']]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon({ color: c })); m.position.set(x, y, 0); m.castShadow = true; g.add(m); }
  for (const x of [-0.32, -0.14, 0.3]) for (const z of [-0.17, 0.17]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 18).rotateX(Math.PI / 2), toon({ color: '#23262b' })); m.position.set(x, 0.07, z); g.add(m); }
  return g;
}
// 線分 [p, q] を、始まりから k（0〜1）まで伸ばして、太さ th の棒で描く
const O = new THREE.Object3D(), A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
export function stroke(mesh, i, [p, q], k, th) {
  A.set(...p); B.set(...q).sub(A); const len = B.length(); B.normalize(); O.quaternion.setFromUnitVectors(X, B); O.position.copy(A).addScaledVector(B, (len * k) / 2);
  O.scale.set(Math.max(1e-4, len * k + (k > 0.99 ? th : 0)), k > 0 ? th : 1e-4, k > 0 ? th : 1e-4); O.updateMatrix(); mesh.setMatrixAt(i, O.matrix);
}
