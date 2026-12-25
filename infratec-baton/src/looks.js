import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { HorizontalTiltShiftShader } from 'three/examples/jsm/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/examples/jsm/shaders/VerticalTiltShiftShader.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mulberry32, S, RX0, RX1, AZ0, AZ1, BX0, BX1, CROSS } from './town.js';

// 見比べ用：同じ町・同じ瞬間を、テイストだけ変えて描く。
//   model … 模型を撮った写真風（ぼけ・柔らかい影・素材の質感）
//   night … 夜のドラマ（街灯・窓の明かり・ぬれた道・光のにじみ）
//   anime … アニメの背景風（輪郭線・塗り分けの影・描いた空）

const TEX = 2048;
const tx = (x) => ((x + S) / (2 * S)) * TEX, tz = (z) => ((z + S) / (2 * S)) * TEX;

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, srgb = true, repeat = 1) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 8; return t;
}
// 細かいむら（素材の質感）を重ねる
function grime(g, w, h, amp, seed, size = 2) {
  const r = mulberry32(seed);
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
    const v = (r() - 0.5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(x, y, size, size);
  }
}

// 地面の色：敷地・道路・歩道・白線
function groundTexture(p) {
  const [c, g] = canvas(TEX);
  g.fillStyle = p.lot; g.fillRect(0, 0, TEX, TEX);
  if (p.lotNoise) grime(g, TEX, TEX, p.lotNoise, 11, 4);
  const rect = (x0, z0, x1, z1, f) => { g.fillStyle = f; g.fillRect(tx(x0), tz(z0), tx(x1) - tx(x0), tz(z1) - tz(z0)); };
  // 歩道
  rect(-S, AZ0 - 0.25, S, AZ1 + 0.25, p.walk); rect(BX0 - 0.25, -S, BX1 + 0.25, S, p.walk);
  rect(RX0 - 0.45, -S, RX0, S, p.walk); rect(RX1, -S, RX1 + 0.45, S, p.walk);
  // 車道
  rect(-S, AZ0, S, AZ1, p.road); rect(BX0, -S, BX1, S, p.road);
  if (p.roadNoise) { g.save(); g.beginPath(); g.rect(0, tz(AZ0), TEX, tz(AZ1) - tz(AZ0)); g.rect(tx(BX0), 0, tx(BX1) - tx(BX0), TEX); g.clip(); grime(g, TEX, TEX, p.roadNoise, 21, 2); g.restore(); }
  // 白線
  g.strokeStyle = p.line; g.lineWidth = 5; g.setLineDash([26, 22]);
  g.beginPath(); g.moveTo(0, tz((AZ0 + AZ1) / 2)); g.lineTo(TEX, tz((AZ0 + AZ1) / 2)); g.stroke();
  g.beginPath(); g.moveTo(tx((BX0 + BX1) / 2), 0); g.lineTo(tx((BX0 + BX1) / 2), TEX); g.stroke();
  g.setLineDash([]); g.lineWidth = 3;
  for (const z of [AZ0 + 0.06, AZ1 - 0.06]) { g.beginPath(); g.moveTo(0, tz(z)); g.lineTo(TEX, tz(z)); g.stroke(); }
  // 横断歩道（交差点の手前）
  g.fillStyle = p.line;
  for (let i = 0; i < 7; i++) { const z = AZ0 + 0.1 + i * 0.19; g.fillRect(tx(BX1 + 0.3), tz(z), tx(BX1 + 0.75) - tx(BX1 + 0.3), tz(z + 0.1) - tz(z)); }
  return tex(c);
}

// 水面のさざ波（法線マップ）：波の高さから法線を作る
function rippleNormal(seed = 3, rep = 5) {
  const N = 256, [c, g] = canvas(N), img = g.createImageData(N, N), r = mulberry32(seed);
  const waves = Array.from({ length: 9 }, () => ({ kx: Math.round((r() - 0.5) * 12), ky: Math.round(2 + r() * 10), p: r() * 6.28, a: 0.4 + r() }));
  const h = (x, y) => waves.reduce((s, w) => s + w.a * Math.sin((w.kx * x + w.ky * y) * 2 * Math.PI / N + w.p), 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1), nz = 6;
    const l = Math.hypot(dx, dy, nz), i = (y * N + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return tex(c, false, rep);
}
// アニメの水の白い流れ（emissive に使う）
function foamTexture() {
  const [c, g] = canvas(512), r = mulberry32(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#fff';
  for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 512, w = 30 + r() * 120, hh = 3 + r() * 6; g.beginPath(); g.ellipse(x, y, w / 2, hh / 2, 0, 0, Math.PI * 2); g.fill(); }
  return tex(c, true, 3);
}
// 家の壁：窓の並び（色と、夜の明かり）
function windowTextures(lit) {
  const N = 256, r = mulberry32(7);
  const [cc, gc] = canvas(N), [ce, ge] = canvas(N);
  gc.fillStyle = '#ffffff'; gc.fillRect(0, 0, N, N); ge.fillStyle = '#000'; ge.fillRect(0, 0, N, N);
  for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) {
    const x = 30 + col * 72, y = 50 + row * 96, w = 48, h = 56;
    gc.fillStyle = '#7d8790'; gc.fillRect(x, y, w, h);
    gc.fillStyle = '#ffffff'; gc.fillRect(x + w / 2 - 2, y, 4, h);
    if (r() < lit) { ge.fillStyle = r() < 0.7 ? '#ffc56e' : '#ffe2a8'; ge.fillRect(x, y, w, h); }
  }
  return [tex(cc), tex(ce)];
}
// 立方体の上面だけ、窓のない隅を使う（屋根の下や屋上に窓が出ないように）
function boxWithPlainTop(geo) {
  const g = geo.clone(), uv = g.attributes.uv;
  for (let i = 8; i < 12; i++) uv.setXY(i, 0.02, 0.02);
  uv.needsUpdate = true; return g;
}
function colorize(mesh, list, seed) {
  const r = mulberry32(seed), c = new THREE.Color();
  for (let i = 0; i < mesh.count; i++) { mesh.setColorAt(i, c.set(list[Math.floor(r() * list.length)])); }
  mesh.instanceColor.needsUpdate = true;
}
// 川の水面を、こわれた所の前後の2枚に分ける（穴の中は低い水が見えるように）
function splitRiver(P, mat) {
  const y = P.river.position.y, cx = (RX0 + RX1) / 2, W = RX1 - RX0, out = [];
  for (const [z0, z1] of [[-S, AZ0], [AZ1, S]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, z1 - z0).rotateX(-Math.PI / 2), mat);
    m.position.set(cx, y, (z0 + z1) / 2); m.receiveShadow = true; P.world.add(m); out.push(m);
  }
  P.river.visible = false; return out;
}
// あふれた水：ぎざぎざの円。こわれた所は穴にする
function floodMesh(P, r, mat) {
  const sh = new THREE.Shape();
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2, rr = r * (0.9 + 0.12 * Math.sin(3 * a + 1) + 0.07 * Math.sin(7 * a + 2) + 0.04 * Math.sin(13 * a));
    const x = Math.cos(a) * rr * 1.25, z = Math.sin(a) * rr;
    i ? sh.lineTo(x, -z) : sh.moveTo(x, -z);
  }
  const hole = new THREE.Path(), x0 = RX0 + 0.05 - CROSS.x, x1 = RX1 - 0.05 - CROSS.x, z0 = AZ0 + 0.05 - CROSS.z, z1 = AZ1 - 0.05 - CROSS.z;
  hole.moveTo(x0, -z0); hole.lineTo(x0, -z1); hole.lineTo(x1, -z1); hole.lineTo(x1, -z0); hole.closePath(); sh.holes.push(hole);
  const geo = new THREE.ShapeGeometry(sh, 4).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat); m.position.set(CROSS.x, 0.03, CROSS.z); m.receiveShadow = true;
  P.flood.visible = false; P.world.add(m); return m;
}
function sunLight(color, intensity, pos, size = 2048) {
  const l = new THREE.DirectionalLight(color, intensity); l.position.copy(pos); l.castShadow = true;
  Object.assign(l.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 }); l.shadow.mapSize.set(size, size);
  l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; return l;
}
function shadows(P) {
  for (const m of [P.houseMesh, P.roofMesh, P.innMesh, P.innRoof, P.treeMesh, P.carMesh, P.carTop, P.dL, P.dR, P.wallL, P.wallR, P.debris]) { m.castShadow = true; m.receiveShadow = true; }
  for (const m of [P.topL, P.topR, P.bodyF]) m.receiveShadow = true;
}

export function applyLook(town, look, renderer, cam) {
  const { scene, parts: P } = town;
  if (look === 'base') return () => renderer.render(scene, cam);

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = look === 'anime' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  P.deco.visible = false; P.crack.visible = false; P.steam.visible = false;
  shadows(P);
  const W = innerWidth, H = innerHeight;
  const boxGeo = boxWithPlainTop(P.houseMesh.geometry);

  if (look === 'model') {
    // ---- 模型を撮った写真風 ----
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
    scene.background = new THREE.Color('#c3c9cf'); scene.fog = new THREE.Fog('#c3c9cf', 36, 80);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new THREE.HemisphereLight('#e6ebf0', '#7d7466', 1.1));
    scene.add(sunLight('#fff3e2', 2.4, new THREE.Vector3(-7, 13, 6)));
    const gt = groundTexture({ lot: '#d5cfc2', walk: '#c4beb1', road: '#5b5e62', line: '#f2f2ee', lotNoise: 0.06, roadNoise: 0.08 });
    const gm = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.92 }); P.topL.material = P.topR.material = gm;
    const [cc] = canvas(256); { const g = cc.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256); grime(g, 256, 256, 0.12, 31, 2); }
    const concTex = tex(cc, true, 2);
    const conc = new THREE.MeshStandardMaterial({ color: '#bdb8ae', map: concTex, roughness: 0.95 });
    for (const m of [P.bodyL, P.bodyR, P.bodyF]) m.material = new THREE.MeshStandardMaterial({ color: '#a59f94', map: concTex, roughness: 1 });
    for (const m of [P.wallL, P.wallR, P.dL, P.dR, P.debris]) m.material = conc;
    const [wc] = windowTextures(0);
    P.houseMesh.geometry = boxGeo; P.houseMesh.material = new THREE.MeshStandardMaterial({ map: wc, roughness: 0.85 });
    colorize(P.houseMesh, ['#f3efe6', '#ebe3d3', '#e2dccf', '#f6f4ef', '#dcd3c0'], 1);
    P.roofMesh.material = new THREE.MeshStandardMaterial({ roughness: 0.7 }); colorize(P.roofMesh, ['#4a5059', '#7a4a36', '#3b4a5e', '#5d5a55', '#8f5b3f'], 2);
    P.innMesh.material = new THREE.MeshStandardMaterial({ color: '#c8ad86', map: wc, roughness: 0.8 }); P.innRoof.material = new THREE.MeshStandardMaterial({ color: '#3f3b36', roughness: 0.6 });
    P.treeMesh.material = new THREE.MeshStandardMaterial({ roughness: 1 }); colorize(P.treeMesh, ['#5c8537', '#6b9241', '#4f7a33', '#77984a'], 3);
    P.carMesh.material = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 }); colorize(P.carMesh, ['#c8312b', '#f1f1f1', '#2b4c7e', '#d9b23a'], 4);
    P.carTop.material = new THREE.MeshStandardMaterial({ color: '#20262c', roughness: 0.1, metalness: 0.6 });
    const nrm = rippleNormal();
    const muddy = new THREE.MeshStandardMaterial({ color: '#6a5840', roughness: 0.04, normalMap: nrm, normalScale: new THREE.Vector2(1.4, 1.4), envMapIntensity: 2.2 });
    const [r1, r2] = splitRiver(P, muddy); for (const r of [r1, r2]) { r.material = muddy.clone(); r.material.normalMap = rippleNormal(3, 1); r.material.normalMap.repeat.set(1, 4); }
    const fm = muddy.clone(); fm.normalMap = rippleNormal(3, 0.6); floodMesh(P, town.state.flood, fm);
    P.pit.material = new THREE.MeshStandardMaterial({ color: '#5e503a', roughness: 0.1, normalMap: nrm, normalScale: new THREE.Vector2(1, 1) });
    P.rain.material.color.set('#ffffff'); P.rain.material.opacity = 0.32;
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, cam));
    for (let k = 0; k < (W / H < 0.8 ? 1 : 2); k++) {
      const h = new ShaderPass(HorizontalTiltShiftShader); h.uniforms.h.value = 2.2 / W; h.uniforms.r.value = 0.5; composer.addPass(h);
      const v = new ShaderPass(VerticalTiltShiftShader); v.uniforms.v.value = 2.2 / H; v.uniforms.r.value = 0.5; composer.addPass(v);
    }
    const vg = new ShaderPass(VignetteShader); vg.uniforms.offset.value = 0.95; vg.uniforms.darkness.value = 1.15; composer.addPass(vg);
    composer.addPass(new OutputPass());
    return () => composer.render();
  }

  if (look === 'night') {
    // ---- 夜のドラマ ----
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
    scene.background = new THREE.Color('#0b1520'); scene.fog = new THREE.Fog('#0b1520', 30, 70);
    scene.add(new THREE.HemisphereLight('#3a5478', '#06090d', 0.9));
    const moon = sunLight('#8aa6d6', 0.9, new THREE.Vector3(8, 14, -6)); scene.add(moon);
    const gt = groundTexture({ lot: '#4a4d50', walk: '#5a5c5e', road: '#24272b', line: '#c9c9c2', lotNoise: 0.1, roadNoise: 0.1 });
    const gm = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.32, metalness: 0.1 }); P.topL.material = P.topR.material = gm;
    const conc = new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.6 });
    for (const m of [P.bodyL, P.bodyR, P.bodyF]) m.material = new THREE.MeshStandardMaterial({ color: '#3a3a3c', roughness: 0.9 });
    for (const m of [P.wallL, P.wallR, P.dL, P.dR, P.debris]) m.material = conc;
    const [wc, we] = windowTextures(0.62);
    P.houseMesh.geometry = boxGeo;
    P.houseMesh.material = new THREE.MeshStandardMaterial({ map: wc, emissiveMap: we, emissive: '#ffffff', emissiveIntensity: 0.7, roughness: 0.8 });
    colorize(P.houseMesh, ['#9aa0a6', '#8c9196', '#a7a39b', '#8f8a80'], 1);
    P.roofMesh.material = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2 }); colorize(P.roofMesh, ['#2b3038', '#3a2f2a', '#28323f'], 2);
    P.innMesh.material = new THREE.MeshStandardMaterial({ color: '#a08a6a', map: wc, emissiveMap: we, emissive: '#ffb066', emissiveIntensity: 1.1, roughness: 0.8 });
    P.innRoof.material = new THREE.MeshStandardMaterial({ color: '#E99E30', roughness: 0.5 });
    P.treeMesh.material = new THREE.MeshStandardMaterial({ roughness: 1 }); colorize(P.treeMesh, ['#1f3b2b', '#24452f', '#1a3326'], 3);
    P.carMesh.material = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.5 }); colorize(P.carMesh, ['#d8d8d8', '#9b2a24', '#2a3f66', '#cfcfcf'], 4);
    P.carTop.material = new THREE.MeshStandardMaterial({ color: '#0d1013', roughness: 0.05, metalness: 0.8 });
    const nrm = rippleNormal();
    const dark = new THREE.MeshStandardMaterial({ color: '#0f2b3d', roughness: 0.06, normalMap: nrm, normalScale: new THREE.Vector2(0.6, 0.6) });
    dark.envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; dark.envMapIntensity = 0.35;
    const [n1, n2] = splitRiver(P, dark); for (const r of [n1, n2]) { r.material = dark.clone(); r.material.normalMap = rippleNormal(3, 1); r.material.normalMap.repeat.set(1, 4); }
    const fd = dark.clone(); fd.normalMap = rippleNormal(3, 0.6); floodMesh(P, town.state.flood, fd);
    P.pit.material = new THREE.MeshStandardMaterial({ color: '#081a26', roughness: 0.05, normalMap: nrm, normalScale: new THREE.Vector2(1.2, 1.2) });
    P.rain.material.color.set('#9fc7ff'); P.rain.material.opacity = 0.55; P.rain.material.blending = THREE.AdditiveBlending;
    // 街灯：道路ぞいに。電球は光ってにじむ
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.6 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd08a').multiplyScalar(2.2), toneMapped: false });
    const LAMPS = [[-6.4, AZ0 - 0.35], [-2.8, AZ1 + 0.35], [RX0 - 0.7, AZ0 - 0.35], [RX1 + 0.7, AZ1 + 0.35], [5.2, AZ0 - 0.35], [RX0 - 0.7, -4.6], [RX1 + 0.7, 5.6], [BX1 + 0.4, -4.2]];
    for (const [x, z] of LAMPS) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.1, 8).translate(0, 0.55, 0), poleMat); pole.position.set(x, 0, z); pole.castShadow = true;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), bulbMat); bulb.position.set(x, 1.12, z);
      const pl = new THREE.PointLight('#ffb35c', 4, 4.5, 1.8); pl.position.set(x, 1.05, z);
      P.world.add(pole, bulb, pl);
    }
    // 車のライト：止まった車が、こわれた所を照らす
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), qq = new THREE.Quaternion(), sc = new THREE.Vector3();
    const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3d6').multiplyScalar(3), toneMapped: false });
    const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3020').multiplyScalar(2), toneMapped: false });
    for (let i = 0; i < P.carMesh.count; i++) {
      P.carMesh.getMatrixAt(i, m4); m4.decompose(p, qq, sc); if (p.y < -10) continue;
      const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(qq);
      for (const side of [-1, 1]) {
        const off = new THREE.Vector3(0, 0, side * 0.08).applyQuaternion(qq);
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.05), headMat); hl.position.copy(p).addScaledVector(fwd, 0.215).add(off).setY(0.16); hl.quaternion.copy(qq);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.05), tailMat); tl.position.copy(p).addScaledVector(fwd, -0.215).add(off).setY(0.16); tl.quaternion.copy(qq);
        P.world.add(hl, tl);
      }
      if (i < 2) {
        const spot = new THREE.SpotLight('#fff0d0', 24, 7, 0.5, 0.6, 1.5); spot.position.copy(p).addScaledVector(fwd, 0.25).setY(0.18);
        spot.target.position.copy(p).addScaledVector(fwd, 3).setY(0); P.world.add(spot, spot.target);
      }
    }
    // 雷の光：横から一瞬、青白く
    const flash = new THREE.DirectionalLight('#cfe0ff', 1.6); flash.position.set(-12, 9, 4); scene.add(flash);
    // こわれた所を照らす工事灯（だれかが置いた非常灯）
    const work = new THREE.PointLight('#ffe9c4', 6, 4, 1.4); work.position.set(CROSS.x - 1.1, 0.9, CROSS.z - 1.0); P.world.add(work);
    const warn = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4a2a').multiplyScalar(3), toneMapped: false }));
    for (const [dx, dz] of [[-1.0, -0.6], [-1.0, 2.0], [2.6, -0.6], [2.6, 2.0]]) { const w = warn.clone(); w.position.set(RX0 + dx * 0.5 + 0.2, 0.12, AZ0 + dz * 0.5); P.world.add(w); }
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, cam));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.45, 0.35, 0.92));
    const vg = new ShaderPass(VignetteShader); vg.uniforms.offset.value = 1.0; vg.uniforms.darkness.value = 1.1; composer.addPass(vg);
    composer.addPass(new OutputPass());
    return () => composer.render();
  }

  // ---- アニメの背景風 ----
  renderer.toneMapping = THREE.NoToneMapping;
  {
    const [c, g] = canvas(1024, 1024);
    const gr = g.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, '#5d6c8f'); gr.addColorStop(0.55, '#9aa6bd'); gr.addColorStop(1, '#c9cfda');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
    const r = mulberry32(8);
    for (let i = 0; i < 40; i++) { const x = r() * 1024, y = r() * 700, w = 120 + r() * 260; g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(60,70,100,0.22)'; g.beginPath(); g.ellipse(x, y, w, w * 0.28, 0, 0, Math.PI * 2); g.fill(); }
    scene.background = tex(c);
  }
  const grad = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1); grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  const toon = (o) => new THREE.MeshToonMaterial({ gradientMap: grad, ...o });
  scene.add(new THREE.AmbientLight('#cfd8ff', 1.3));
  scene.add(sunLight('#fff4e4', 2.3, new THREE.Vector3(-7, 13, 6)));
  const gt = groundTexture({ lot: '#e9e1cc', walk: '#d6d0c0', road: '#959ca5', line: '#ffffff' });
  P.topL.material = P.topR.material = toon({ map: gt });
  for (const m of [P.bodyL, P.bodyR, P.bodyF]) m.material = toon({ color: '#b3a88f' });
  const conc = toon({ color: '#d4d0c6' });
  for (const m of [P.wallL, P.wallR, P.dL, P.dR, P.debris]) m.material = conc;
  const [wc] = windowTextures(0);
  P.houseMesh.geometry = boxGeo; P.houseMesh.material = toon({ map: wc }); colorize(P.houseMesh, ['#f7f1e3', '#f1e7d2', '#e9f0f4', '#fbf6ec', '#f3e3df'], 1);
  P.roofMesh.material = toon({}); colorize(P.roofMesh, ['#3f72b5', '#c9554c', '#4e9161', '#5a606d', '#d68e3c'], 2);
  P.innMesh.material = toon({ color: '#e7cfa6', map: wc }); P.innRoof.material = toon({ color: '#E99E30' });
  P.treeMesh.material = toon({}); colorize(P.treeMesh, ['#62bd55', '#4fa84a', '#79c95e'], 3);
  P.carMesh.material = toon({}); colorize(P.carMesh, ['#e2483e', '#ffffff', '#3a78c9', '#f2c53d'], 4); P.carTop.material = toon({ color: '#2d3a4a' });
  const wat = toon({ color: '#3aaee6', emissiveMap: foamTexture(), emissive: '#ffffff', emissiveIntensity: 0.85 });
  splitRiver(P, wat); floodMesh(P, town.state.flood, wat);
  P.pit.material = toon({ color: '#2389c4', emissiveMap: foamTexture(), emissive: '#ffffff', emissiveIntensity: 0.9 });
  P.rain.material.color.set('#ffffff'); P.rain.material.opacity = 0.75;
  const effect = new OutlineEffect(renderer, { defaultThickness: 0.006, defaultColor: [0.16, 0.17, 0.2], defaultAlpha: 1 });
  return () => effect.render(scene, cam);
}
