import * as THREE from 'three';
import { toon, glow } from './toon.js';
import { PAL } from './town.js';

// バトン（依頼が形になったもの）：2色の筒に、白い口金。次の仕事へ渡るたびに色が変わる
function tint(from, to) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 8; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, from); gr.addColorStop(1, to); g.fillStyle = gr; g.fillRect(0, 0, 256, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function createBaton(list = [[PAL.c, PAL.g], [PAL.c, PAL.y], [PAL.y, PAL.blue], [PAL.blue, PAL.g], [PAL.g, PAL.o], [PAL.o, PAL.r], [PAL.r, PAL.c]]) {   // 0：はじめ、1〜5：次の仕事へ（1＝開発）、6：町へ
  const group = new THREE.Group(); group.visible = false;
  const tints = list.map((x) => tint(...x));
  const mat = toon({ map: tints[0], emissive: '#ffffff', emissiveMap: tints[0], emissiveIntensity: 0.35, transparent: true });
  const geo = new THREE.CylinderGeometry(0.2, 0.2, 1.6, 40, 1, false).rotateZ(Math.PI / 2), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + 0.8) / 1.6, 0.5);
  group.add(new THREE.Mesh(geo, mat));
  const cap = toon({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.25, transparent: true });
  for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.16, 40).rotateZ(Math.PI / 2), cap); c.position.x = sx * 0.78; group.add(c); }
  const halo = glow('#bff3ff', 3.2); group.add(halo);
  group.traverse((m) => { m.renderOrder = 15; });   // 提案の青い線より手前に描く
  // s：{ baton 0〜1, batonTint, batonPos, batonQuat, batonScale }、day：朝の明るさ 0〜1
  function update(s, day) {
    group.visible = s.baton > 0.001; if (!group.visible) return;
    mat.map = mat.emissiveMap = tints[s.batonTint ?? 0]; mat.opacity = cap.opacity = s.baton; halo.material.opacity = 0.55 * s.baton * (1 - 0.75 * day);
    group.position.copy(s.batonPos); group.quaternion.copy(s.batonQuat); group.scale.setScalar(s.batonScale);
  }
  return { group, update };
}
