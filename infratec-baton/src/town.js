import * as THREE from 'three';
import { solid, ribbon, water, ground, puff, LIGHT } from './grain.js';

// 「はじめ」の舞台：白い空間に浮かぶ、架空の温泉の町（ミニチュア）。
// 町のまん中を水路が流れ、道路はボックスカルバート（箱形の水路）の上で水路を渡る。
// 大雨で水かさが増え、古いボックスカルバートがこわれて道が落ち、水があふれる。
// 絵は時刻と状態（s）だけで決まる。

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// 町の寸法
export const S = 8;                       // 島は x, z とも -S〜S
export const TH = 1.6;                           // 島の厚み
export const RX0 = 1.4, RX1 = 3.0;        // 水路の x 範囲
export const RFLOOR = -0.7;                      // 水路の底
export const AZ0 = 0.3, AZ1 = 1.7;        // 横の道路（x 方向）の z 範囲
export const BX0 = -3.4, BX1 = -2.2;             // 縦の道路（z 方向）の x 範囲
export const CROSS = new THREE.Vector3((RX0 + RX1) / 2, 0, (AZ0 + AZ1) / 2);   // こわれる所

// 色（採用サイトの色）
export const PAL = { y: '#EFD934', g: '#B1CC37', c: '#32B3DC', o: '#E99E30', r: '#E3764D', p: '#F2A7B8', blue: '#0058A4' };
const WHITE = '#ffffff', SHADE = '#c9c9c4', DARK = '#8e8e89';

// ---------- 地面の上面（道・敷地・影）をキャンバスに描く ----------
const TEX = 1024;
const tx = (x) => ((x + S) / (2 * S)) * TEX, tz = (z) => ((z + S) / (2 * S)) * TEX;
function groundCanvas(blocks) {
  const c = document.createElement('canvas'); c.width = c.height = TEX;
  const g = c.getContext('2d');
  // 明るさだけを描く（白＝地、暗いほど陰）
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, TEX, TEX);
  const rect = (x0, z0, x1, z1, fill) => { g.fillStyle = fill; g.fillRect(tx(x0), tz(z0), tx(x1) - tx(x0), tz(z1) - tz(z0)); };
  // 道路（薄いグレー）と白線
  rect(-S, AZ0, S, AZ1, '#ececec');
  rect(BX0, -S, BX1, S, '#ececec');
  g.setLineDash([10, 12]); g.strokeStyle = '#ffffff'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(tx(-S), tz((AZ0 + AZ1) / 2)); g.lineTo(tx(S), tz((AZ0 + AZ1) / 2)); g.stroke();
  g.beginPath(); g.moveTo(tx((BX0 + BX1) / 2), tz(-S)); g.lineTo(tx((BX0 + BX1) / 2), tz(S)); g.stroke();
  g.setLineDash([]);
  // 水路ぞいの歩道のふち
  g.strokeStyle = '#d0d0d0'; g.lineWidth = 3;
  for (const x of [RX0 - 0.25, RX1 + 0.25]) { g.beginPath(); g.moveTo(tx(x), tz(-S)); g.lineTo(tx(x), tz(S)); g.stroke(); }
  // 建物の影：光と反対へずらした形を、ぼかして重ねる
  const L = LIGHT.value, ox = -L.x / L.y, oz = -L.z / L.y;
  g.filter = 'blur(3px)'; g.fillStyle = 'rgba(0,0,0,0.26)';
  for (const b of blocks) {
    const len = b.h * 0.85;
    const x0 = Math.min(b.x - b.w / 2, b.x - b.w / 2 + ox * len), x1 = Math.max(b.x + b.w / 2, b.x + b.w / 2 + ox * len);
    const z0 = Math.min(b.z - b.d / 2, b.z - b.d / 2 + oz * len), z1 = Math.max(b.z + b.d / 2, b.z + b.d / 2 + oz * len);
    g.fillRect(tx(x0), tz(z0), tx(x1) - tx(x0), tz(z1) - tz(z0));
  }
  g.filter = 'none';
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8;
  return tex;
}

function instanced(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const o = new THREE.Object3D();
  list.forEach((it, i) => { o.position.set(it.x, it.y ?? 0, it.z); o.rotation.set(0, it.ry ?? 0, 0); o.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  return m;
}
// 切妻屋根（三角柱）。幅1・奥行1・高さ0.5
function roofGeo() {
  const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 0.42); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
}

export function createTown() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ffffff');
  const world = new THREE.Group(); scene.add(world);
  const rnd = mulberry32(20261225);

  // ---------- 建物の配置 ----------
  const blocks = [];          // { x, z, w, d, h, roof }
  const free = (x, z, r) => !(Math.abs(z - (AZ0 + AZ1) / 2) < 0.7 + r || (x > BX0 - r && x < BX1 + r) || (x > RX0 - 0.45 - r && x < RX1 + 0.45 + r));
  // 旅館（左奥）：大きめの建物
  blocks.push({ x: -6.0, z: -5.6, w: 2.6, d: 1.6, h: 1.5, roof: false, inn: true });
  blocks.push({ x: -5.2, z: -3.6, w: 1.4, d: 1.2, h: 0.9, roof: true });
  for (let gx = -7.2; gx <= 7.3; gx += 1.25) {
    for (let gz = -7.2; gz <= 7.3; gz += 1.3) {
      if (rnd() < 0.18) continue;
      const x = gx + (rnd() - 0.5) * 0.15, z = gz + (rnd() - 0.5) * 0.15;
      if (!free(x, z, 0.5)) continue;
      if (x < -4.3 && z < -2.8) continue;   // 旅館の敷地
      const big = rnd() < 0.14;
      blocks.push({ x, z, w: big ? 0.95 : 0.78, d: big ? 0.95 : 0.7, h: big ? 0.9 + rnd() * 0.5 : 0.42 + rnd() * 0.12, roof: !big, ry: rnd() < 0.5 ? 0 : Math.PI / 2 });
    }
  }
  const trees = [];
  for (let z = -7.4; z <= 7.4; z += 0.9) {
    if (Math.abs(z - (AZ0 + AZ1) / 2) < 1.1) continue;
    trees.push({ x: RX0 - 0.5, z: z + 0.1 }, { x: RX1 + 0.5, z: z - 0.25 });
  }
  for (let i = 0; i < 16; i++) { const x = -7.5 + rnd() * 15, z = -7.5 + rnd() * 15; if (free(x, z, 0.3) && !blocks.some((b) => Math.abs(b.x - x) < b.w / 2 + 0.3 && Math.abs(b.z - z) < b.d / 2 + 0.3)) trees.push({ x, z }); }

  // ---------- 島：地面の上面と、側面 ----------
  const gtex = groundCanvas(blocks);
  const gmat = ground(gtex);
  // 上面は水路のところで切れているので、左右2枚に分ける
  const topL = new THREE.Mesh(new THREE.PlaneGeometry(RX0 + S, 2 * S).rotateX(-Math.PI / 2), gmat);
  topL.position.set((-S + RX0) / 2, 0, 0);
  // UV を島全体の座標に合わせる
  const fixUV = (mesh, x0, x1) => { const uv = mesh.geometry.attributes.uv; const p = mesh.geometry.attributes.position; for (let i = 0; i < uv.count; i++) { const x = p.getX(i) + mesh.position.x, z = p.getZ(i); uv.setXY(i, (x + S) / (2 * S), 1 - (z + S) / (2 * S)); } uv.needsUpdate = true; };
  fixUV(topL);
  const topR = new THREE.Mesh(new THREE.PlaneGeometry(S - RX1, 2 * S).rotateX(-Math.PI / 2), gmat);
  topR.position.set((RX1 + S) / 2, 0, 0); fixUV(topR);
  world.add(topL, topR);
  // 側面と水路の壁・底
  const sideMat = solid(SHADE, DARK, '#5f5f5b', { amb: 0.35, floor: -TH - 0.2 });
  const bodyL = new THREE.Mesh(new THREE.BoxGeometry(RX0 + S, TH, 2 * S), sideMat); bodyL.position.set((-S + RX0) / 2, -TH / 2 - 0.03, 0);
  const bodyR = new THREE.Mesh(new THREE.BoxGeometry(S - RX1, TH, 2 * S), sideMat); bodyR.position.set((RX1 + S) / 2, -TH / 2 - 0.03, 0);
  const bodyF = new THREE.Mesh(new THREE.BoxGeometry(RX1 - RX0, TH + RFLOOR, 2 * S), sideMat); bodyF.position.set((RX0 + RX1) / 2, RFLOOR - (TH + RFLOOR) / 2, 0);
  world.add(bodyL, bodyR, bodyF);

  // ---------- 水路の水 ----------
  const river = new THREE.Mesh(new THREE.PlaneGeometry(RX1 - RX0, 2 * S).rotateX(-Math.PI / 2), water());
  river.position.set((RX0 + RX1) / 2, -0.4, 0); world.add(river);
  const HOLE = new THREE.Vector4(RX0 + 0.05, AZ0 + 0.05, RX1 - 0.05, AZ1 - 0.05);
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(RX1 - RX0, AZ1 - AZ0 + 0.4).rotateX(-Math.PI / 2), water({ a: '#1f8fb8', b: '#32B3DC', c: '#e8f6fb', speed: 2.2 }));
  pit.position.set(CROSS.x, -0.55, CROSS.z); pit.visible = false; world.add(pit);
  // あふれた水（こわれた所から広がる）
  const flood = new THREE.Mesh(new THREE.PlaneGeometry(2 * S, 2 * S).rotateX(-Math.PI / 2), water({ b: '#bfe6f3', speed: 0.25 }));
  flood.position.y = 0.025; flood.material.uniforms.uMask.value.set(CROSS.x, CROSS.z, 0, 0); flood.material.uniforms.uHole.value.set(RX0 + 0.05, AZ0 + 0.05, RX1 - 0.05, AZ1 - 0.05); flood.material.uniforms.uFlow.value.set(1, 0); world.add(flood);

  // ---------- ボックスカルバート（道路の下で水を通す箱）と、その上の道路 ----------
  const conc = solid(WHITE, SHADE, DARK, { amb: 0.28 });
  const box = new THREE.Group(); world.add(box);
  const W = RX1 - RX0, H = -RFLOOR, L = AZ1 - AZ0, T = 0.12;
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(T, H, L), conc); wallL.position.set(RX0 + T / 2, RFLOOR + H / 2, CROSS.z);
  const wallR = new THREE.Mesh(new THREE.BoxGeometry(T, H, L), conc); wallR.position.set(RX1 - T / 2, RFLOOR + H / 2, CROSS.z);
  box.add(wallL, wallR);
  // 道路の板は、まん中で2つに割れて落ちる。それぞれ外側のふちを軸にする
  const deckMat = solid('#efefec', SHADE, DARK, { amb: 0.3 });
  const half = (W / 2);
  const deckL = new THREE.Group(), deckR = new THREE.Group();
  deckL.position.set(RX0, 0, CROSS.z); deckR.position.set(RX1, 0, CROSS.z);
  const dL = new THREE.Mesh(new THREE.BoxGeometry(half, 0.16, L), deckMat); dL.position.set(half / 2, -0.08, 0); deckL.add(dL);
  const dR = new THREE.Mesh(new THREE.BoxGeometry(half, 0.16, L), deckMat); dR.position.set(-half / 2, -0.08, 0); deckR.add(dR);
  world.add(deckL, deckR);
  // ひび（割れる前に走る黒い線）：細い帯をつないで、先から順に見せる
  const crackGeo = new THREE.BufferGeometry();
  { const r = mulberry32(9), pts = []; let z = AZ0 - 0.02; while (z <= AZ1 + 0.02) { pts.push([CROSS.x + (r() - 0.5) * 0.22, z]); z += 0.11; }
    const v = [], w = 0.035, y = 0.006;
    for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1]; v.push(x0 - w, y, z0, x1 - w, y, z1, x1 + w, y, z1, x0 - w, y, z0, x1 + w, y, z1, x0 + w, y, z0); }
    crackGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); crackGeo.userData.n = pts.length - 1; }
  const crack = new THREE.Mesh(crackGeo, new THREE.MeshBasicMaterial({ color: '#111111' }));
  world.add(crack);

  // ---------- 建物・木 ----------
  const wallMat = solid(WHITE, SHADE, DARK, { amb: 0.22 });
  const houses = blocks.filter((b) => !b.inn);
  const houseMesh = instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), wallMat, houses.map((b) => ({ x: b.x, z: b.z, sx: b.w, sy: b.h, sz: b.d, ry: b.ry }))); world.add(houseMesh);
  const roofMat = solid('#e9e9e6', '#bdbdb8', '#80807b', { amb: 0.2 });
  const roofMesh = instanced(roofGeo(), roofMat, houses.filter((b) => b.roof).map((b) => ({ x: b.x, y: b.h, z: b.z, sx: b.w * 1.08, sy: b.w * 0.9, sz: b.d * 1.1, ry: b.ry }))); world.add(roofMesh);
  const inn = blocks.find((b) => b.inn);
  const innMesh = new THREE.Mesh(new THREE.BoxGeometry(inn.w, inn.h, inn.d).translate(0, inn.h / 2, 0), wallMat); innMesh.position.set(inn.x, 0, inn.z); world.add(innMesh);
  const innRoof = new THREE.Mesh(new THREE.BoxGeometry(inn.w + 0.2, 0.1, inn.d + 0.2), solid(PAL.o, '#c98425', '#9a6216', { amb: 0.4 })); innRoof.position.set(inn.x, inn.h + 0.05, inn.z); world.add(innRoof);
  const treeMat = solid(PAL.g, '#8fae1f', '#5f7d10', { amb: 0.3 });
  const treeMesh = instanced(new THREE.IcosahedronGeometry(0.32, 4).translate(0, 0.42, 0), treeMat, trees.map((t) => ({ x: t.x, z: t.z, sy: 1.15 }))); world.add(treeMesh);

  // ---------- 車（横の道路を走る。道が落ちたら手前で止まる） ----------
  const carMat = solid('#f4f4f2', SHADE, DARK, { amb: 0.3 });
  const carGeo = new THREE.BoxGeometry(0.42, 0.18, 0.24).translate(0, 0.14, 0);
  const cars = [{ lane: AZ0 + 0.35, dir: 1, ph: 0.1, sp: 1.3 }, { lane: AZ1 - 0.35, dir: -1, ph: 0.55, sp: 1.1 }, { lane: AZ0 + 0.35, dir: 1, ph: 0.62, sp: 1.2 }, { lane: AZ1 - 0.35, dir: -1, ph: 0.05, sp: 1.25 }];
  const carMesh = new THREE.InstancedMesh(carGeo, carMat, cars.length); world.add(carMesh);
  const carBlue = solid(PAL.c, '#2793b6', '#1b6c87', { amb: 0.35 });
  const carTop = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.1, 0.2).translate(-0.02, 0.28, 0), carBlue, cars.length); world.add(carTop);

  // ---------- 湯けむり（旅館と、町の何か所か） ----------
  const SPOTS = [[inn.x - 0.6, inn.h, inn.z], [inn.x + 0.7, inn.h, inn.z + 0.2], [5.6, 0.6, -5.2], [-6.6, 0.5, 4.6]];
  const NP = SPOTS.length * 7;
  const pGeo = new THREE.BufferGeometry(); const pPos = new Float32Array(NP * 3), pSize = new Float32Array(NP), pA = new Float32Array(NP);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1)); pGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pA, 1));
  const steam = new THREE.Points(pGeo, puff('#b9b9b4')); steam.frustumCulled = false; world.add(steam);

  // ---------- 雨 ----------
  const NR = 900;
  const rainGeo = new THREE.BufferGeometry(); const rainPos = new Float32Array(NR * 6);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: '#3aa9d2', transparent: true, opacity: 0 });
  const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; scene.add(rain);
  const rainSeed = Array.from({ length: NR }, (_, i) => { const r = mulberry32(i * 31 + 7); return [r() * 2 - 1, r() * 2 - 1, r(), 0.8 + r() * 0.5]; });

  // ---------- 島のまわりを流れる、色の帯と形（採用サイトの世界） ----------
  const deco = new THREE.Group(); scene.add(deco);
  // 帯は島のまわりを、カメラから見て奥側を通る（手前は島の下にもぐる）。aC：カメラのある向き
  const aC = Math.atan2(Math.cos(0.62), Math.sin(0.62));
  const arc = (r, tube, a0, a1, ca, cb, y0, amp, fade) => {
    const curve = new THREE.Curve();
    curve.getPoint = (u) => { const a = aC + a0 + (a1 - a0) * u; return new THREE.Vector3(Math.cos(a) * r, y0 - amp * Math.cos(a - aC), Math.sin(a) * r); };
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, tube, 16, false), ribbon(ca, cb, fade));
    deco.add(m); return m;
  };
  const arcs = [
    arc(12.5, 0.6, 1.2, 5.1, PAL.y, PAL.g, -0.6, 3.2, { fadeIn: 0.22, fadeOut: 0.22 }),
    arc(14.0, 0.34, 1.5, 4.6, PAL.c, PAL.g, 0.6, 3.6, { fadeIn: 0.3, fadeOut: 0.3 }),
    arc(11.0, 0.26, 2.2, 5.4, PAL.o, PAL.r, -1.4, 2.4, { fadeIn: 0.3, fadeOut: 0.25 }),
  ];
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1.2, 40, 24), ribbon(PAL.r, PAL.y, { fadeIn: 0.15, fadeOut: 0.2 }));
  ball.position.set(Math.cos(aC + 2.3) * 13, 2.5, Math.sin(aC + 2.3) * 13); deco.add(ball);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 4, 32, 1, true).rotateZ(Math.PI / 2), ribbon(PAL.p, PAL.y, { fadeIn: 0.15, fadeOut: 0.5 }));
  cyl.position.set(Math.cos(aC + 4.2) * 14, 3.2, Math.sin(aC + 4.2) * 14); cyl.rotation.y = 0.6; deco.add(cyl);

  // ---------- がれき（道路が落ちた瞬間に飛ぶ） ----------
  const ND = 18, debrisSeed = Array.from({ length: ND }, (_, i) => { const r = mulberry32(400 + i); return { x: CROSS.x + (r() - 0.5) * (RX1 - RX0), z: AZ0 + r() * (AZ1 - AZ0), vx: (r() - 0.5) * 2.4, vy: 1.6 + r() * 2.6, vz: (r() - 0.5) * 2.4, s: 0.07 + r() * 0.12, spin: (r() - 0.5) * 14 }; });
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), conc, ND); debris.frustumCulled = false; world.add(debris);

  // ---------- バトン（依頼が形になったもの） ----------
  const baton = new THREE.Group(); scene.add(baton);
  const batonMat = ribbon(PAL.c, PAL.g, { fadeIn: 0.02, fadeOut: 0.02 });
  const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.6, 40, 1, false).rotateZ(Math.PI / 2), batonMat);
  // 筒の UV.x は周方向なので、長さ方向に色が変わるよう uv を張り直す
  { const p = bm.geometry.attributes.position, uv = bm.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (p.getX(i) + 0.8) / 1.6); }
  baton.add(bm);
  const capMat = solid('#f4f4f2', '#bdbdb8', '#80807b', { amb: 0.35 });
  for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.16, 40).rotateZ(Math.PI / 2), capMat); c.position.x = sx * 0.78; baton.add(c); }
  baton.visible = false;

  const o = new THREE.Object3D();
  // s：{ rain 0〜1, level（水位の上がり 0〜1）, crack 0〜1, fall（落ちてからの秒、未満なら -1）, flood（あふれた水の半径）, stopCars, decoShow }
  function update(t, s) {
    // 水
    river.material.uniforms.uTime.value = t; flood.material.uniforms.uTime.value = t;
    river.material.uniforms.uSpeed.value = 0.5 + s.level * 1.4;
    river.position.y = -0.42 + s.level * 0.34;
    flood.material.uniforms.uMask.value.z = s.flood;
    flood.visible = s.flood > 0.01;
    pit.visible = s.fall >= 0; pit.material.uniforms.uTime.value = t;
    river.material.uniforms.uHole.value.copy(s.fall >= 0 ? HOLE : new THREE.Vector4(0, 0, 0, 0));
    gmat.uniforms.uWet.value = s.rain;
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
    // 車
    cars.forEach((c, i) => {
      const span = 2 * S + 1;
      let u = (((t * c.sp / span + c.ph) % 1) + 1) % 1;
      let x = -S - 0.5 + u * span; if (c.dir < 0) x = -x;
      let vis = true;
      if (s.stopCars) {   // こわれた所の手前で止まる（向こう側の車は消える）
        const stop = c.dir > 0 ? RX0 - 0.6 - i * 0.55 : RX1 + 0.6 + i * 0.5;
        if (c.dir > 0) { if (x > RX0 - 0.3) vis = false; else x = Math.min(x, stop); } else { if (x < RX1 + 0.3) vis = false; else x = Math.max(x, stop); }
      }
      o.position.set(x, vis ? 0 : -50, c.lane); o.rotation.set(0, c.dir > 0 ? 0 : Math.PI, 0); o.scale.setScalar(1); o.updateMatrix();
      carMesh.setMatrixAt(i, o.matrix); carTop.setMatrixAt(i, o.matrix);
    });
    carMesh.instanceMatrix.needsUpdate = carTop.instanceMatrix.needsUpdate = true;
    // 湯けむり
    for (let i = 0; i < NP; i++) {
      const sp = SPOTS[Math.floor(i / 7)], k = i % 7, life = 4.2, a = (((t + k * (life / 7) + i * 0.37) / life) % 1);
      pPos[i * 3] = sp[0] + Math.sin(a * 5 + i) * 0.15 + a * 0.35; pPos[i * 3 + 1] = sp[1] + a * 1.6; pPos[i * 3 + 2] = sp[2] + Math.cos(a * 4 + i) * 0.1;
      pSize[i] = 0.5 + a * 1.4; pA[i] = Math.sin(Math.PI * a) * 0.55 * (1 - s.rain * 0.6);
    }
    pGeo.attributes.position.needsUpdate = pGeo.attributes.aSize.needsUpdate = pGeo.attributes.aAlpha.needsUpdate = true;
    // 雨：上から斜めに落ちる線（位置は時刻の式）
    rainMat.opacity = 0.55 * s.rain;
    rain.visible = s.rain > 0.01;
    if (rain.visible) {
      const n = Math.floor(NR * (0.3 + 0.7 * s.rain));
      for (let i = 0; i < NR; i++) {
        const [rx, rz, ph, sp] = rainSeed[i];
        const y = 12 - (((t * sp * 1.4 + ph) % 1) * 14);
        const x = rx * (S + 3) + (12 - y) * 0.12, z = rz * (S + 3);
        const j = i * 6, len = 0.55;
        if (i < n) { rainPos[j] = x; rainPos[j + 1] = y; rainPos[j + 2] = z; rainPos[j + 3] = x - 0.06; rainPos[j + 4] = y - len; rainPos[j + 5] = z; }
        else { rainPos[j + 1] = rainPos[j + 4] = -99; }
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    // 色の帯：ゆっくり回る。雨のあいだは引っこむ
    deco.rotation.y = Math.sin(t * 0.05) * 0.15;
    for (const m of [...arcs, ball, cyl]) m.material.uniforms.uShow.value = s.decoShow;
    ball.position.y = 2.5 + Math.sin(t * 0.4) * 0.3; cyl.rotation.x = t * 0.1;
    // がれき：落ちてからの時間だけで位置が決まる。水面より下に行ったら沈んで消える
    debrisSeed.forEach((d, i) => {
      const k = s.fall;
      if (k < 0 || k > 2.5) { o.position.set(0, -50, 0); o.scale.setScalar(0.001); }
      else { const y = 0.05 + d.vy * k - 4.9 * k * k; o.position.set(d.x + d.vx * k, Math.max(y, -0.45 - k * 0.1), d.z + d.vz * k); o.rotation.set(d.spin * k, d.spin * 0.6 * k, 0); o.scale.setScalar(y < -0.4 ? d.s * clamp01(1 - (k - 1)) : d.s); }
      o.updateMatrix(); debris.setMatrixAt(i, o.matrix);
    });
    debris.instanceMatrix.needsUpdate = true;
    // バトン：s.baton 0〜1 で、こわれた所の上に粒で現れる。s.batonPos があればそこへ
    baton.visible = s.baton > 0.001;
    if (baton.visible) {
      batonMat.uniforms.uShow.value = s.baton; for (const c of baton.children) if (c.material.uniforms.uShow) c.material.uniforms.uShow.value = s.baton;
      baton.position.copy(s.batonPos); baton.quaternion.copy(s.batonQuat); baton.scale.setScalar(s.batonScale);
    }
  }
  // 見比べ用（looks.js）に部品を渡す
  const parts = { world, topL, topR, bodyL, bodyR, bodyF, river, pit, flood, wallL, wallR, dL, dR, crack, houseMesh, roofMesh, innMesh, innRoof, treeMesh, carMesh, carTop, steam, rain, deco, debris, houses, trees, inn, gtex };
  return { scene, update, baton, parts, center: new THREE.Vector3(0, -0.4, 0) };
}
