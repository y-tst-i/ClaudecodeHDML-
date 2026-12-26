import * as THREE from 'three';
import { createBaton } from './baton.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, water, skyPlane, puff, glow, noOutline, useRig, CLOUD, AMB } from './toon.js';
import { lift } from './paint.js';

// 「はじめ」の舞台：夕方の空に浮かぶ、架空の温泉の町（アニメの背景風のミニチュア）。
// 町のまん中を水路が流れ、道路はボックスカルバート（箱形の水路）の上で水路を渡る。
// 大雨の夜、古いボックスカルバートがこわれて道が落ち、水があふれる。
// 絵は時刻と状態（s）だけで決まる。

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// 町の寸法
export const S = 8;                       // 島は x, z とも -S〜S
export const TH = 1.6;                    // 島の厚み
export const RX0 = 1.4, RX1 = 3.0;        // 水路の x 範囲
export const RFLOOR = -0.7;               // 水路の底
export const AZ0 = 0.3, AZ1 = 1.7;        // 横の道路（x 方向）の z 範囲
export const BX0 = -3.4, BX1 = -2.2;      // 縦の道路（z 方向）の x 範囲
export const LOT = { x: 4.15, z: 3.6, w: 1.7, d: 1.7 };   // 水路のわきの空き地（クレーンを置く所）
export const CROSS = new THREE.Vector3((RX0 + RX1) / 2, 0, (AZ0 + AZ1) / 2);   // こわれる所

// 色（採用サイトの色）
export const PAL = { y: '#EFD934', g: '#B1CC37', c: '#32B3DC', o: '#E99E30', r: '#E3764D', blue: '#0058A4' };

// ---------- 絵の具（キャンバスで描くテクスチャ） ----------
const TEX = 2048;
const tx = (x) => ((x + S) / (2 * S)) * TEX, tz = (z) => ((z + S) / (2 * S)) * TEX;
function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, repeat = 1) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 8; return t; }

// 地面：敷地・歩道・車道・白線・横断歩道
function groundTexture() {
  const [c, g] = canvas(TEX);
  g.fillStyle = '#ebe3cd'; g.fillRect(0, 0, TEX, TEX);
  const rect = (x0, z0, x1, z1, f) => { g.fillStyle = f; g.fillRect(tx(x0), tz(z0), tx(x1) - tx(x0), tz(z1) - tz(z0)); };
  // 敷地のうすい塗りむら（筆でなでたような）
  const r = mulberry32(12);
  for (let i = 0; i < 220; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(180,165,130,0.10)'; g.beginPath(); g.ellipse(r() * TEX, r() * TEX, 40 + r() * 120, 10 + r() * 30, r() * 3, 0, Math.PI * 2); g.fill(); }
  rect(-S, AZ0 - 0.25, S, AZ1 + 0.25, '#d8d2c2'); rect(BX0 - 0.25, -S, BX1 + 0.25, S, '#d8d2c2');
  rect(RX0 - 0.45, -S, RX0, S, '#d8d2c2'); rect(RX1, -S, RX1 + 0.45, S, '#d8d2c2');
  rect(-S, AZ0, S, AZ1, '#97a0aa'); rect(BX0, -S, BX1, S, '#97a0aa');
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.setLineDash([26, 22]);
  g.beginPath(); g.moveTo(0, tz((AZ0 + AZ1) / 2)); g.lineTo(TEX, tz((AZ0 + AZ1) / 2)); g.stroke();
  g.beginPath(); g.moveTo(tx((BX0 + BX1) / 2), 0); g.lineTo(tx((BX0 + BX1) / 2), TEX); g.stroke();
  g.setLineDash([]); g.lineWidth = 3;
  for (const z of [AZ0 + 0.06, AZ1 - 0.06]) { g.beginPath(); g.moveTo(0, tz(z)); g.lineTo(TEX, tz(z)); g.stroke(); }
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 7; i++) { const z = AZ0 + 0.1 + i * 0.19; g.fillRect(tx(BX1 + 0.3), tz(z), tx(BX1 + 0.75) - tx(BX1 + 0.3), tz(z + 0.1) - tz(z)); }
  return tex(c);
}
// 家の壁：窓の並び（色）と、夜の明かり（emissive）
function windowTextures(lit, wall) {
  const N = 512, r = mulberry32(7);
  const [cc, gc] = canvas(N), [ce, ge] = canvas(N);
  gc.drawImage(wall, 0, 0, N, N); ge.fillStyle = '#000'; ge.fillRect(0, 0, N, N);   // 下地は塗り壁の絵
  gc.scale(2, 2); ge.scale(2, 2);
  for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) {
    const x = 30 + col * 72, y = 50 + row * 96, w = 48, h = 56;
    gc.fillStyle = '#6f7e8f'; gc.fillRect(x, y, w, h);
    gc.fillStyle = '#ffffff'; gc.fillRect(x + w / 2 - 2, y, 4, h);
    if (r() < lit) { ge.fillStyle = r() < 0.7 ? '#ffc56e' : '#ffe2a8'; ge.fillRect(x, y, w, h); ge.fillStyle = '#000'; ge.fillRect(x + w / 2 - 2, y, 4, h); }
  }
  return [tex(cc), tex(ce)];
}
// 立方体の上面だけ、窓のない隅を使う
function boxWithPlainTop(geo) { const g = geo.clone(), uv = g.attributes.uv; for (let i = 8; i < 12; i++) uv.setXY(i, 0.02, 0.02); uv.needsUpdate = true; return g; }
function colorize(mesh, list, seed) { const r = mulberry32(seed), c = new THREE.Color(); for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, c.set(list[Math.floor(r() * list.length)])); mesh.instanceColor.needsUpdate = true; }
function instanced(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const o = new THREE.Object3D();
  list.forEach((it, i) => { o.position.set(it.x, it.y ?? 0, it.z); o.rotation.set(0, it.ry ?? 0, 0); o.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = m.receiveShadow = true;
  return m;
}
// 切妻屋根（三角柱）
// 瓦の絵は、段が軒と平行になるように貼る（横＝棟の向き、縦＝軒から棟へ）。妻側と裏は、瓦1枚の中の1点の色
const ROWS = 6;   // 片側の段の数（絵は縦に8段）
function roofGeo() {
  const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 0.42); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    if (n.getY(i) > 0.1) uv.setXY(i, (p.getZ(i) + 0.5) * 1.1 * Math.sign(n.getX(i)), (p.getY(i) / 0.42) * (ROWS / 8));
    else uv.setXY(i, 0.24, 0.94);
  }
  return g;
}
// 地面の車道の所だけ、アスファルトの絵に置きかえる（白線は元の絵のまま残す）
const ROAD_TILE = 1.6;   // 絵1枚が覆う広さ
function withRoad(mat, road) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tRoad = { value: road };
    sh.fragmentShader = 'uniform sampler2D tRoad;\n' + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      {
        vec2 w = vec2(vMapUv.x, 1.0 - vMapUv.y) * ${(2 * S).toFixed(1)} - ${S.toFixed(1)}, a = fwidth(w);
        float az = smoothstep(${AZ0} - a.y, ${AZ0} + a.y, w.y) * (1.0 - smoothstep(${AZ1} - a.y, ${AZ1} + a.y, w.y));
        float bx = smoothstep(${BX0} - a.x, ${BX0} + a.x, w.x) * (1.0 - smoothstep(${BX1} - a.x, ${BX1} + a.x, w.x));
        float line = smoothstep(0.42, 0.85, diffuseColor.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tRoad, w / ${ROAD_TILE.toFixed(1)}).rgb, max(az, bx) * (1.0 - line));
      }`);
  };
  return mat;
}
const lerpC = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);

export function createTown(paint) {
  useRig('town'); const scene = new THREE.Scene();
  const world = new THREE.Group(); scene.add(world);
  const rnd = mulberry32(20261225);
  const sky = skyPlane(paint); scene.add(sky);

  // ---------- 光：夕方（night=0）→ 嵐の夜（night=1）。雷で一瞬明るく ----------
  const amb = new THREE.AmbientLight('#ffffff', 1); scene.add(amb);
  const sun = new THREE.DirectionalLight('#ffffff', 1); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const bolt = new THREE.DirectionalLight('#dfe8ff', 0); bolt.position.set(-12, 10, 4); scene.add(bolt);

  // ---------- 建物の配置 ----------
  const blocks = [];
  const free = (x, z, r) => !(Math.abs(z - (AZ0 + AZ1) / 2) < 0.7 + r || (x > BX0 - r && x < BX1 + r) || (x > RX0 - 0.45 - r && x < RX1 + 0.45 + r));
  blocks.push({ x: -6.0, z: -5.6, w: 2.6, d: 1.6, h: 1.5, roof: false, inn: true });   // 旅館
  blocks.push({ x: -5.2, z: -3.6, w: 1.4, d: 1.2, h: 0.9, roof: true });
  for (let gx = -7.2; gx <= 7.3; gx += 1.25) {
    for (let gz = -7.2; gz <= 7.3; gz += 1.3) {
      if (rnd() < 0.18) continue;
      const x = gx + (rnd() - 0.5) * 0.15, z = gz + (rnd() - 0.5) * 0.15;
      if (!free(x, z, 0.5)) continue;
      if (x < -4.3 && z < -2.8) continue;
      const big = rnd() < 0.14;
      blocks.push({ x, z, w: big ? 0.95 : 0.78, d: big ? 0.95 : 0.7, h: big ? 0.9 + rnd() * 0.5 : 0.42 + rnd() * 0.12, roof: !big, ry: rnd() < 0.5 ? 0 : Math.PI / 2 });
    }
  }
  const trees = [];
  for (let z = -7.4; z <= 7.4; z += 0.9) { if (Math.abs(z - (AZ0 + AZ1) / 2) < 1.1) continue; trees.push({ x: RX0 - 0.5, z: z + 0.1 }, { x: RX1 + 0.5, z: z - 0.25 }); }
  for (let i = 0; i < 16; i++) { const x = -7.5 + rnd() * 15, z = -7.5 + rnd() * 15; if (free(x, z, 0.3) && !blocks.some((b) => Math.abs(b.x - x) < b.w / 2 + 0.3 && Math.abs(b.z - z) < b.d / 2 + 0.3)) trees.push({ x, z }); }

  const inLot = (b, r) => Math.abs(b.x - LOT.x) < LOT.w / 2 + r && Math.abs(b.z - LOT.z) < LOT.d / 2 + r;
  for (const [list, r] of [[blocks, 0.35], [trees, 0.12]]) for (let i = list.length - 1; i >= 0; i--) if (!list[i].inn && inLot(list[i], r)) list.splice(i, 1);

  // ---------- 島：地面と側面 ----------
  const gmat = withRoad(toon({ map: groundTexture() }), paint.road);
  const fixUV = (mesh) => { const uv = mesh.geometry.attributes.uv, p = mesh.geometry.attributes.position; for (let i = 0; i < uv.count; i++) { const x = p.getX(i) + mesh.position.x, z = p.getZ(i); uv.setXY(i, (x + S) / (2 * S), 1 - (z + S) / (2 * S)); } uv.needsUpdate = true; };
  const topL = new THREE.Mesh(new THREE.PlaneGeometry(RX0 + S, 2 * S).rotateX(-Math.PI / 2), gmat); topL.position.set((-S + RX0) / 2, 0, 0); fixUV(topL);
  const topR = new THREE.Mesh(new THREE.PlaneGeometry(S - RX1, 2 * S).rotateX(-Math.PI / 2), gmat); topR.position.set((RX1 + S) / 2, 0, 0); fixUV(topR);
  topL.receiveShadow = topR.receiveShadow = true;
  for (const m of [topL, topR]) noOutline(m.material);
  world.add(topL, topR);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(LOT.w, LOT.d).rotateX(-Math.PI / 2), noOutline(toon({ color: '#c9b78f' }))); lot.position.set(LOT.x, 0.008, LOT.z); lot.receiveShadow = true; world.add(lot);
  const sideMat = toon({ color: '#b5a98e' });
  const bodyL = new THREE.Mesh(new THREE.BoxGeometry(RX0 + S, TH, 2 * S), sideMat); bodyL.position.set((-S + RX0) / 2, -TH / 2 - 0.03, 0);
  const bodyR = new THREE.Mesh(new THREE.BoxGeometry(S - RX1, TH, 2 * S), sideMat); bodyR.position.set((RX1 + S) / 2, -TH / 2 - 0.03, 0);
  const bodyF = new THREE.Mesh(new THREE.BoxGeometry(RX1 - RX0, TH + RFLOOR, 2 * S), sideMat); bodyF.position.set((RX0 + RX1) / 2, RFLOOR - (TH + RFLOOR) / 2, 0);
  bodyF.receiveShadow = true;
  world.add(bodyL, bodyR, bodyF);

  // ---------- 水 ----------
  const river = new THREE.Mesh(new THREE.PlaneGeometry(RX1 - RX0, 2 * S).rotateX(-Math.PI / 2), water({ speed: 0.24 }));   // 速さは一定にする（途中で変えると、模様が一気に走って見える）
  river.position.set((RX0 + RX1) / 2, -0.4, 0); world.add(river);
  const HOLE = new THREE.Vector4(RX0 + 0.05, AZ0 + 0.05, RX1 - 0.05, AZ1 - 0.05), NOHOLE = new THREE.Vector4(0, 0, 0, 0);
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(RX1 - RX0, AZ1 - AZ0 + 0.4).rotateX(-Math.PI / 2), water({ deep: '#13608f', mid: '#2b93c9', speed: 0.5 }));
  pit.position.set(CROSS.x, -0.55, CROSS.z); pit.visible = false; world.add(pit);
  const flood = new THREE.Mesh(new THREE.PlaneGeometry(2 * S, 2 * S).rotateX(-Math.PI / 2), water({ speed: 0.16, scale: 0.8 }));
  flood.position.y = 0.025; flood.material.uniforms.uMask.value.set(CROSS.x, CROSS.z, 0, 0); flood.material.uniforms.uHole.value.copy(HOLE); flood.material.uniforms.uFlow.value.set(1, 0); world.add(flood);
  const waters = [river, pit, flood];

  // ---------- ボックスカルバートと、その上の道路 ----------
  const conc = toon({ color: '#d6d2c8' });
  const W = RX1 - RX0, H = -RFLOOR, L = AZ1 - AZ0, T = 0.12;
  const wallGeo = new THREE.BoxGeometry(T, H, L); { const p = wallGeo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, H / 2 - 0.03); }   // 上の面が道路と重なってちらつかないよう、少し低く
  const wallL = new THREE.Mesh(wallGeo, conc); wallL.position.set(RX0 + T / 2, RFLOOR + H / 2, CROSS.z);
  const wallR = new THREE.Mesh(wallGeo, conc); wallR.position.set(RX1 - T / 2, RFLOOR + H / 2, CROSS.z);
  world.add(wallL, wallR);
  const deckMat = toon({ map: paint.road });
  const half = W / 2;
  const deckL = new THREE.Group(), deckR = new THREE.Group();
  deckL.position.set(RX0, 0, CROSS.z); deckR.position.set(RX1, 0, CROSS.z);
  const dL = new THREE.Mesh(new THREE.BoxGeometry(half, 0.16, L), deckMat); dL.position.set(half / 2, -0.08, 0); deckL.add(dL);
  const dR = new THREE.Mesh(new THREE.BoxGeometry(half, 0.16, L), deckMat); dR.position.set(-half / 2, -0.08, 0); deckR.add(dR);
  for (const [m, x0] of [[dL, RX0 + half / 2], [dR, RX1 - half / 2]]) { const p = m.geometry.attributes.position, uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + x0) / ROAD_TILE, (p.getZ(i) + p.getY(i) + CROSS.z) / ROAD_TILE); }   // まわりの車道と絵をつなげる
  for (const m of [wallL, wallR, dL, dR]) m.castShadow = m.receiveShadow = true;
  world.add(deckL, deckR);
  // ひび
  const crackGeo = new THREE.BufferGeometry();
  { const r = mulberry32(9), pts = []; let z = AZ0 - 0.02; while (z <= AZ1 + 0.02) { pts.push([CROSS.x + (r() - 0.5) * 0.22, z]); z += 0.11; }
    const v = [], w = 0.035, y = 0.006;
    for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1]; v.push(x0 - w, y, z0, x1 - w, y, z1, x1 + w, y, z1, x0 - w, y, z0, x1 + w, y, z1, x0 + w, y, z0); }
    crackGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); crackGeo.userData.n = pts.length - 1; }
  const crack = new THREE.Mesh(crackGeo, noOutline(new THREE.MeshBasicMaterial({ color: '#1a1a1a' })));
  world.add(crack);

  // ---------- 建物・木 ----------
  const [wc, we] = windowTextures(0.6, paint.wall);
  const houses = blocks.filter((b) => !b.inn);
  const wallMat = toon({ color: lift(237), map: wc, emissiveMap: we, emissive: '#ffffff', emissiveIntensity: 0 });
  const houseMesh = instanced(boxWithPlainTop(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), wallMat, houses.map((b) => ({ x: b.x, z: b.z, sx: b.w, sy: b.h, sz: b.d, ry: b.ry })));
  colorize(houseMesh, ['#f7f1e3', '#f1e7d2', '#e9f0f4', '#fbf6ec', '#f3e3df'], 1); world.add(houseMesh);
  const roofMesh = instanced(roofGeo(), toon({ map: paint.roof, color: lift(183) }), houses.filter((b) => b.roof).map((b) => ({ x: b.x, y: b.h, z: b.z, sx: b.w * 1.08, sy: b.w * 0.9, sz: b.d * 1.1, ry: b.ry })));
  colorize(roofMesh, ['#3f72b5', '#c9554c', '#4e9161', '#5a606d', '#d68e3c'], 2); world.add(roofMesh);
  const inn = blocks.find((b) => b.inn);
  const innMat = toon({ color: new THREE.Color('#e7cfa6').multiply(lift(237)), map: wc, emissiveMap: we, emissive: '#ffb066', emissiveIntensity: 0 });
  const innMesh = new THREE.Mesh(boxWithPlainTop(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), innMat); innMesh.scale.set(inn.w, inn.h, inn.d); innMesh.position.set(inn.x, 0, inn.z);
  const innRoof = new THREE.Mesh(new THREE.BoxGeometry(inn.w + 0.2, 0.1, inn.d + 0.2), toon({ color: PAL.o })); innRoof.position.set(inn.x, inn.h + 0.05, inn.z);
  for (const m of [innMesh, innRoof]) m.castShadow = m.receiveShadow = true;
  world.add(innMesh, innRoof);
  // 木：葉のかたまりを5つ重ねて、幹を付ける。風で少しゆれる
  const leafGeo = mergeGeometries([[0, 0.5, 0, 0.25], [0.16, 0.4, 0.07, 0.18], [-0.16, 0.42, 0.06, 0.19], [0.02, 0.4, -0.16, 0.19], [0.03, 0.68, 0.02, 0.17]].map(([x, y, z, q]) => new THREE.IcosahedronGeometry(q, q > 0.2 ? 2 : 1).translate(x, y, z)));
  const treeList = trees.map((t, i) => ({ x: t.x, z: t.z, ry: i * 2.4, s: 0.92 + 0.22 * ((i * 0.618) % 1) })), treeMesh = instanced(leafGeo, toon({ kind: 'leaf' }), treeList); treeMesh.frustumCulled = false;
  const trunks = instanced(new THREE.CylinderGeometry(0.032, 0.048, 0.34, 8).translate(0, 0.17, 0), toon({ color: '#8a6a4a' }), treeList); world.add(trunks);
  colorize(treeMesh, ['#62bd55', '#4fa84a', '#79c95e'], 3); world.add(treeMesh);

  // ---------- 川の柵、道ばたの花、電柱と電線、鳥 ----------
  const banks = [RX0 - 0.13, RX1 + 0.13], posts = [], bars = []; for (const x of banks) for (const [z0, z1] of [[-S + 0.1, AZ0 - 0.3], [AZ1 + 0.3, S - 0.1]]) { const n = Math.round((z1 - z0) / 0.55); for (let i = 0; i <= n; i++) posts.push({ x, y: 0.09, z: z0 + ((z1 - z0) * i) / n, sx: 0.026, sy: 0.18, sz: 0.026 }); for (const y of [0.1, 0.17]) bars.push({ x, y, z: (z0 + z1) / 2, sx: 0.018, sy: 0.018, sz: z1 - z0 }); }
  world.add(instanced(new THREE.BoxGeometry(1, 1, 1), toon({ color: '#eef1f2' }), [...posts, ...bars]));
  const petals = Array.from({ length: 160 }, (_, i) => { const q = mulberry32(900 + i), z = -7.6 + q() * 15.2; return { x: i % 2 ? RX0 - 0.26 - q() * 0.12 : RX1 + 0.26 + q() * 0.12, y: 0.03, z: Math.abs(z - CROSS.z) < 1.15 ? z + 3 : z, sx: 0.02 + q() * 0.014, sy: 0.022, sz: 0.02 + q() * 0.014 }; });
  const flowers = instanced(new THREE.SphereGeometry(1, 8, 6), noOutline(toon({ color: '#ffffff' })), petals); colorize(flowers, ['#f29bb4', '#ffd75e', '#ffffff', '#f2785c', '#6fbf5a', '#6fbf5a'], 6); flowers.castShadow = false; world.add(flowers);
  const PX = BX0 - 0.42, PZ = [-7.4, -4.0, -0.4, 2.7, 6.2], PH = 1.85; world.add(instanced(mergeGeometries([new THREE.CylinderGeometry(0.03, 0.042, PH, 8).translate(0, PH / 2, 0), new THREE.BoxGeometry(0.46, 0.035, 0.035).translate(0, PH - 0.12, 0), new THREE.BoxGeometry(0.34, 0.03, 0.03).translate(0, PH - 0.3, 0), new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10).translate(0.09, PH - 0.5, 0)]), toon({ color: '#8d9198' }), PZ.map((z) => ({ x: PX, z }))));
  const wire = []; for (let i = 0; i < PZ.length - 1; i++) for (const [dx, y] of [[-0.21, PH - 0.09], [0, PH - 0.09], [0.21, PH - 0.09], [0.15, PH - 0.28]]) for (let k = 0; k < 10; k++) for (const u of [k / 10, (k + 1) / 10]) wire.push(PX + dx, y - 0.64 * u * (1 - u), PZ[i] + (PZ[i + 1] - PZ[i]) * u);
  world.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), noOutline(new THREE.LineBasicMaterial({ color: '#30353f', transparent: true, opacity: 0.75 }))));
  const NB = 6, wing = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.045, 0, 0, 0.05, 0.2, 0.02, -0.03], 3)), birds = new THREE.InstancedMesh(wing, noOutline(new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })), NB * 2); birds.frustumCulled = false; world.add(birds);

  // ---------- 街灯（夜にともる） ----------
  const LAMPS = [[-6.4, AZ0 - 0.35], [-2.8, AZ1 + 0.35], [RX0 - 0.7, AZ0 - 0.35], [RX1 + 0.7, AZ1 + 0.35], [5.2, AZ0 - 0.35], [RX0 - 0.7, -4.6], [RX1 + 0.7, 5.6]];
  const poleMat = toon({ color: '#3b4048' });
  const bulbMat = noOutline(new THREE.MeshBasicMaterial({ color: '#fff1c9' }));
  const lamps = LAMPS.map(([x, z]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.1, 8).translate(0, 0.55, 0), poleMat); pole.position.set(x, 0, z); pole.castShadow = true;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), bulbMat); bulb.position.set(x, 1.12, z);
    const light = new THREE.PointLight('#ffc070', 0, 4.5, 1.6); light.position.set(x, 1.05, z);
    const halo = glow('#ffc070', 1.1); halo.position.set(x, 1.12, z);
    world.add(pole, bulb, light, halo); return { light, halo };
  });

  // ---------- 車 ----------
  const carGeo = mergeGeometries([new THREE.BoxGeometry(0.42, 0.13, 0.24).translate(0, 0.125, 0), new THREE.BoxGeometry(0.2, 0.025, 0.2).translate(-0.03, 0.305, 0)]);   // 車体と屋根
  const cars = [{ lane: AZ0 + 0.35, dir: 1, ph: 0.1, sp: 1.3 }, { lane: AZ1 - 0.35, dir: -1, ph: 0.55, sp: 1.1 }, { lane: AZ0 + 0.35, dir: 1, ph: 0.62, sp: 1.2 }, { lane: AZ1 - 0.35, dir: -1, ph: 0.05, sp: 1.25 }];
  const carMesh = new THREE.InstancedMesh(carGeo, toon(), cars.length); colorize(carMesh, ['#e2483e', '#ffffff', '#3a78c9', '#f2c53d'], 4);
  const carTop = new THREE.InstancedMesh(mergeGeometries([new THREE.CylinderGeometry(0.105 * 1.18, 0.13 * 1.18, 0.11, 4).rotateY(Math.PI / 4).scale(1.18, 1, 0.98).translate(-0.02, 0.24, 0), ...[[-0.13, 0.115], [0.13, 0.115], [-0.13, -0.115], [0.13, -0.115]].map(([x, z]) => new THREE.CylinderGeometry(0.052, 0.052, 0.03, 14).rotateX(Math.PI / 2).translate(x, 0.055, z))]), toon({ color: '#2d3a4a' }), cars.length);
  carMesh.castShadow = carTop.castShadow = true; world.add(carMesh, carTop);
  // ライト（前は白、後ろは赤）。夜に光る
  const headMat = noOutline(new THREE.MeshBasicMaterial({ color: '#fff6dc' })), tailMat = noOutline(new THREE.MeshBasicMaterial({ color: '#ff4a32' }));
  const lightGeo = new THREE.BoxGeometry(0.02, 0.045, 0.06);
  const heads = new THREE.InstancedMesh(lightGeo, headMat, cars.length * 2), tails = new THREE.InstancedMesh(lightGeo, tailMat, cars.length * 2);
  world.add(heads, tails);
  const headGlow = cars.map(() => { const g = glow('#fff1c8', 0.9); world.add(g); return g; });
  const beams = [0, 1].map(() => { const s = new THREE.SpotLight('#fff0d0', 0, 6, 0.5, 0.5, 1.4); world.add(s, s.target); return s; });

  const nightLights = [...lamps.map((l) => l.light), ...beams];

  // ---------- 湯けむり ----------
  const SPOTS = [[inn.x - 0.6, inn.h, inn.z], [inn.x + 0.7, inn.h, inn.z + 0.2], [5.6, 0.6, -5.2], [-6.6, 0.5, 4.6]];
  const NP = SPOTS.length * 7;
  const pGeo = new THREE.BufferGeometry(); const pPos = new Float32Array(NP * 3), pSize = new Float32Array(NP), pA = new Float32Array(NP);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1)); pGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pA, 1));
  const steamMat = puff();
  const steam = new THREE.Points(pGeo, steamMat); steam.frustumCulled = false; world.add(steam);

  // ---------- 雨 ----------
  const NR = 1100;
  const rainGeo = new THREE.BufferGeometry(); const rainPos = new Float32Array(NR * 6);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = noOutline(new THREE.LineBasicMaterial({ color: '#dfeaff', transparent: true, opacity: 0 }));
  const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; scene.add(rain);
  const rainSeed = Array.from({ length: NR }, (_, i) => { const r = mulberry32(i * 31 + 7); return [r() * 2 - 1, r() * 2 - 1, r(), 0.8 + r() * 0.5]; });

  // ---------- がれき ----------
  const ND = 18, debrisSeed = Array.from({ length: ND }, (_, i) => { const r = mulberry32(400 + i); return { x: CROSS.x + (r() - 0.5) * (RX1 - RX0), z: AZ0 + r() * (AZ1 - AZ0), vx: (r() - 0.5) * 2.4, vy: 1.6 + r() * 2.6, vz: (r() - 0.5) * 2.4, s: 0.07 + r() * 0.12, spin: (r() - 0.5) * 14 }; });
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), conc, ND); debris.frustumCulled = false; debris.castShadow = true; world.add(debris);

  // ---------- バトン（依頼が形になったもの）：水色→黄緑の筒に、白い口金 ----------
  const baton = createBaton(); scene.add(baton.group);

  const o = new THREE.Object3D(), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3();
  const LIGHT = new THREE.Color();
  // s：{ night 0〜1, flash 0〜1, rain 0〜1, level 0〜1, crack 0〜1, fall（落ちてからの秒／前は -1）, flood（半径）, stopCars, baton 0〜1, batonPos, batonQuat, batonScale }
  function update(t, s) {
    const day = s.day ?? 0, n = (s.night ?? 0) * (1 - day), fl = s.flash ?? 0;
    // 光
    sky.material.uniforms.uNight.value = s.night ?? 0; sky.material.uniforms.uDay.value = day; sky.material.uniforms.uFlash.value = fl; sky.material.uniforms.uTime.value = t;
    amb.color.copy(lerpC('#d9c4e0', '#56689c', s.night ?? 0)).lerp(new THREE.Color('#c3d2ee'), day); amb.intensity = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.35, 1.1, n), 1.15, day) + fl * 2.2;
    sun.color.copy(lerpC('#ffc48a', '#9fb4e2', s.night ?? 0)).lerp(new THREE.Color('#ffeac4'), day); sun.intensity = THREE.MathUtils.lerp(THREE.MathUtils.lerp(2.4, 0.9, n), 1.9, day);
    sun.position.copy(v3.set(-11, 6, 5).lerp(new THREE.Vector3(8, 14, -6), s.night ?? 0).lerp(new THREE.Vector3(9, 10, 6), day));
    bolt.intensity = fl * 3;
    LIGHT.copy(amb.color).multiplyScalar(0.55).add(new THREE.Color(0.45, 0.45, 0.45)).lerp(new THREE.Color(1, 1, 1), 1 - n);
    for (const w of waters) w.material.uniforms.uLight.value.copy(LIGHT).lerp(new THREE.Color(1, 1, 1), fl * 0.6);
    steamMat.uniforms.uLight.value.copy(LIGHT);
    const lampOn = smooth(0.15, 0.6, n) * 0.6 + n * 0.4;
    for (const l of nightLights) l.visible = !s.dayOnly;   // ずっと昼の場面では、街灯の計算ごと止めて軽くする
    wallMat.emissiveIntensity = 0.25 + 0.9 * lampOn; innMat.emissiveIntensity = 0.4 + 1.1 * lampOn;
    for (const l of lamps) { l.light.intensity = 2.2 * lampOn; l.halo.material.opacity = 0.8 * lampOn; }
    rainMat.color.copy(lerpC('#ffffff', '#cfe0ff', n));
    // 水
    river.material.uniforms.uTime.value = t; flood.material.uniforms.uTime.value = t; pit.material.uniforms.uTime.value = t;
    river.position.y = -0.42 + s.level * 0.34; river.visible = s.front !== -99; river.material.uniforms.uFront.value = s.front ?? 999;
    if (s.fall < 0) river.material.uniforms.uRoof.value.set(AZ0, AZ1); else river.material.uniforms.uRoof.value.set(0, 0);
    flood.material.uniforms.uMask.value.z = s.flood; flood.visible = s.flood > 0.01;
    pit.visible = s.fall >= 0;
    river.material.uniforms.uHole.value.copy(s.fall >= 0 ? HOLE : NOHOLE);
    // ひびと、道路が落ちる
    crack.visible = s.crack > 0 && s.fall < 0;
    crackGeo.setDrawRange(0, Math.ceil(crackGeo.userData.n * s.crack) * 6);
    if (s.fall >= 0) {
      const k = s.fall, e = k < 0.45 ? (k / 0.45) ** 2 : 1 + Math.sin((k - 0.45) * 14) * Math.exp(-(k - 0.45) * 6) * 0.08;
      const a = 0.62 * Math.min(e, 1.08);
      deckL.rotation.z = -a; deckR.rotation.z = a;
      deckL.position.y = -0.18 * Math.min(k / 0.45, 1); deckR.position.y = -0.22 * Math.min(k / 0.45, 1);
      wallL.rotation.z = 0.18 * Math.min(k / 0.5, 1); wallR.rotation.z = -0.24 * Math.min(k / 0.5, 1);
      wallL.position.y = RFLOOR + H / 2 - 0.05 * Math.min(k, 1); wallR.position.y = RFLOOR + H / 2 - 0.08 * Math.min(k, 1);
    } else {
      deckL.rotation.z = deckR.rotation.z = 0; deckL.position.y = deckR.position.y = 0;
      wallL.rotation.z = wallR.rotation.z = 0; wallL.position.y = wallR.position.y = RFLOOR + H / 2;
    }
    // 直した道路：上から降りてきて、はまる（lay 0〜1）。古い壁は、新しい箱に入れかわっている
    const lay = s.lay; deckL.visible = deckR.visible = lay === undefined || lay > 0.001; wallL.visible = wallR.visible = lay === undefined;
    if (lay !== undefined) deckL.position.y = deckR.position.y = (1 - lay) * 2.4 + 0.002;
    // 車とライト
    cars.forEach((c, i) => {
      const span = 2 * S + 1;
      const u = (((t * c.sp / span + c.ph) % 1) + 1) % 1;
      let x = -S - 0.5 + u * span; if (c.dir < 0) x = -x;
      let vis = true;
      const go = s.carGo ?? -1;   // 道が開いてからの秒：止まっていた列が、順に動きだす
      if (s.stopCars || go >= 0) {
        const run = Math.max(0, go) * 2, stop = c.dir > 0 ? RX0 - 0.6 - i * 0.55 - (s.carBack ?? 0) + run : RX1 + 0.6 + i * 0.5 + (s.carBack ?? 0) - run;
        if (c.dir > 0) { if (go < 0 && x > RX0 - 0.3) vis = false; else x = Math.min(x, stop); } else { if (go < 0 && x < RX1 + 0.3) vis = false; else x = Math.max(x, stop); }
      }
      o.position.set(x, vis ? 0 : -50, c.lane); o.rotation.set(0, c.dir > 0 ? 0 : Math.PI, 0); o.scale.setScalar(1); o.updateMatrix();
      carMesh.setMatrixAt(i, o.matrix); carTop.setMatrixAt(i, o.matrix);
      const fx = c.dir > 0 ? 1 : -1;
      for (const sd of [0, 1]) {
        const dz = sd ? 0.08 : -0.08;
        o.position.set(x + fx * 0.215, vis ? 0.16 : -50, c.lane + dz); o.updateMatrix(); heads.setMatrixAt(i * 2 + sd, o.matrix);
        o.position.set(x - fx * 0.215, vis ? 0.16 : -50, c.lane + dz); o.updateMatrix(); tails.setMatrixAt(i * 2 + sd, o.matrix);
      }
      headGlow[i].position.set(x + fx * 0.26, vis ? 0.17 : -50, c.lane); headGlow[i].material.opacity = 0.9 * lampOn;
      if (i < 2) { const b = beams[i]; b.position.set(x + fx * 0.25, 0.18, c.lane); b.target.position.set(x + fx * 3, 0, c.lane); b.intensity = vis ? 8 * lampOn : 0; }
    });
    for (const m of [carMesh, carTop, heads, tails]) m.instanceMatrix.needsUpdate = true;
    // 木は風でゆれ、鳥は昼だけ飛ぶ。雲の影も昼だけ
    CLOUD.value = day; const gust = 0.022 + 0.05 * s.rain;
    treeList.forEach((q, i) => { o.position.set(q.x, 0, q.z); o.rotation.set(gust * Math.sin(AMB.value * 1.3 + q.z * 0.8 + q.x), q.ry, gust * Math.sin(AMB.value * 1.7 + q.z * 0.6)); o.scale.setScalar(q.s); o.updateMatrix(); treeMesh.setMatrixAt(i, o.matrix); }); treeMesh.instanceMatrix.needsUpdate = true;
    birds.visible = day > 0.5;
    if (birds.visible) { for (let i = 0; i < NB; i++) { const u = (AMB.value * 0.028 + (i < 4 ? 0.1 + i * 0.022 : 0.62 + i * 0.02)) % 1, side = i % 2 ? 1 : -1; for (const w of [0, 1]) { o.position.set(-13 + 26 * u, 2.7 + 0.25 * Math.sin(u * 20 + i), -4.6 + i * 0.42 * side + 6 * u); o.rotation.set(0, (w ? Math.PI : 0) + 0.25, 0.55 * Math.sin(AMB.value * 7 + i * 1.3)); o.scale.set(1, 1, w ? -1 : 1); o.updateMatrix(); birds.setMatrixAt(i * 2 + w, o.matrix); } } birds.instanceMatrix.needsUpdate = true; }
    o.scale.setScalar(1);
    // 湯けむり
    for (let i = 0; i < NP; i++) {
      const sp = SPOTS[Math.floor(i / 7)], k = i % 7, life = 4.2, a = (((t + k * (life / 7) + i * 0.37) / life) % 1);
      pPos[i * 3] = sp[0] + Math.sin(a * 5 + i) * 0.15 + a * 0.35; pPos[i * 3 + 1] = sp[1] + a * 1.6; pPos[i * 3 + 2] = sp[2] + Math.cos(a * 4 + i) * 0.1;
      pSize[i] = 0.35 + a * 0.9; pA[i] = Math.sin(Math.PI * a) * (1 - s.rain * 0.7);
    }
    pGeo.attributes.position.needsUpdate = pGeo.attributes.aSize.needsUpdate = pGeo.attributes.aAlpha.needsUpdate = true;
    // 雨
    rainMat.opacity = 0.7 * s.rain;
    rain.visible = s.rain > 0.01;
    if (rain.visible) {
      const cnt = Math.floor(NR * (0.3 + 0.7 * s.rain));
      for (let i = 0; i < NR; i++) {
        const [rx, rz, ph, sp] = rainSeed[i];
        const y = 12 - (((t * sp * 1.4 + ph) % 1) * 14);
        const x = rx * (S + 3) + (12 - y) * 0.12, z = rz * (S + 3);
        const j = i * 6, len = 0.6;
        if (i < cnt) { rainPos[j] = x; rainPos[j + 1] = y; rainPos[j + 2] = z; rainPos[j + 3] = x - 0.07; rainPos[j + 4] = y - len; rainPos[j + 5] = z; }
        else { rainPos[j + 1] = rainPos[j + 4] = -99; }
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    // がれき
    debrisSeed.forEach((d, i) => {
      const k = s.fall;
      if (k < 0 || k > 2.5) { o.position.set(0, -50, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(0.001); }
      else { const y = 0.05 + d.vy * k - 4.9 * k * k; o.position.set(d.x + d.vx * k, Math.max(y, -0.45 - k * 0.1), d.z + d.vz * k); o.rotation.set(d.spin * k, d.spin * 0.6 * k, 0); o.scale.setScalar(y < -0.4 ? d.s * clamp01(1 - (k - 1)) : d.s); }
      o.updateMatrix(); debris.setMatrixAt(i, o.matrix);
    });
    debris.instanceMatrix.needsUpdate = true;
    baton.update(s, day);
  }
  return { scene, update, sky, center: new THREE.Vector3(0, -0.4, 0) };
}
