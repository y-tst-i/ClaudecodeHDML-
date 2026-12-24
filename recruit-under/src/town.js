import * as THREE from 'three';
import { RISO, rc } from '../../recruit-concrete/src/looks.js';

// 試作D「見えない街」の世界：ジオラマのように四角く切り取った街と、その地下。
// 指でなぞった所だけ、地面に丸い穴があいて地下が見える（LENS）。最後は穴が街全体に広がる。
// 絵は時刻 t と状態（レンズの位置・半径）だけで決まる。

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// 街の大きさ（x：-HW〜HW、z：-HD〜HD、地面の厚さ DEPTH）
export const HW = 8, HD = 14, DEPTH = 5;
const AVE = 1.2;                 // 大通りの半幅（x 方向）
const CROSS = [-4, 6];           // 横道の z（幅 1.6）
const RZ = -10, RIN = 0.95;      // 川の中心 z と、水路の内側の半幅
const WATER_Y = -1.1;
const PIPE_Y = -3.0, BRANCH_Y = -2.6;

// 見つける製品（ナガモチ工業がつくっているもの）
export const TYPES = [
  { key: 'pipe', name: 'ヒューム管', unit: '本', line: '台所やお風呂の水も、ここを流れる。', hint: 'マンホールと、マンホールのあいだ' },
  { key: 'manhole', name: 'マンホール', unit: '基', line: '地下への入口。ここから点検する。', hint: '道路の、丸いふたの下' },
  { key: 'gutter', name: 'U字溝', unit: '本', line: '道のはしで、雨を受けとめる。', hint: '道のはしの、細長いふたの下' },
  { key: 'culvert', name: 'ボックスカルバート', unit: '基', line: '道路の下を、川がくぐる。', hint: '川が、大通りとまじわるところ' },
  { key: 'tank', name: '雨水貯留槽', unit: '基', line: '大雨の日、校庭の下に水をためる。', hint: '学校の、校庭の下' },
  { key: 'wall', name: 'L型擁壁', unit: '枚', line: '川岸の土を、100年おさえる。', hint: '川の岸ぞい' },
];

// ---------- 色（リソの2色を重ねた色） ----------
const C = {
  ground: rc(0.03, 0.05), lotHouse: rc(0.08, 0.02), lotApart: rc(0.02, 0.1), field: rc(0.26, 0.06),
  road: rc(0.08, 0.6), walk: rc(0.04, 0.16), mark: RISO.paper,
  concrete: rc(0.02, 0.16), water: rc(0, 0.82), deepWater: rc(0.2, 0.95),
  soil: [rc(0.5, 0.55), rc(0.2, 0.7), rc(0.8, 0.3), rc(0.35, 0.8), rc(0.55, 0.92)], bed: rc(0.25, 0.55),   // 地層は濃く（明るい製品が浮き立つ）
  wallH: [RISO.paper, rc(0.05, 0.02), rc(0.02, 0.07), rc(0.1, 0.04)], roof: [rc(0.85, 0.05), rc(0.6, 0.5), rc(0.1, 0.72), rc(0.75, 0.25), rc(0.95, 0)],
  apart: rc(0.03, 0.08), win: rc(0.1, 0.75), tree: rc(0.85, 0.06), trunk: rc(0.4, 0.85),
  cars: [rc(0.9, 0), rc(0, 0.85), RISO.paper, rc(0.5, 0.6)], cover: rc(0.35, 0.8), grate: rc(0.25, 0.7),
  rim: rc(1, 0), ghost: rc(1, 0.05),
};

// ---------- レンズ：穴の中だけ地下を見せ、地上を消す ----------
// LENS.value = (中心x, 中心z, 半径, 未使用)
export const LENS = { value: new THREE.Vector4(0, 4, 0, 0) };
// 断面：dot((nx, nz), 位置xz) > d の側（カメラ側）を消して、穴の中の製品の切り口を見せる。CUT.value = (nx, nz, d)
export const CUT = { value: new THREE.Vector3(0, 1, 1e4) };
// ルーペで撮るあいだだけ (x, y, z, 半径)：地上を消し、見つけた製品のまわり（半径の円柱の中）だけを紙の上に見せる。ふだんは半径 0
export const LOUPE = { value: new THREE.Vector4(0, 0, 0, 0) };
const LENS_VS = /* glsl */`
  vec4 lensP = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  lensP = instanceMatrix * lensP;
  #endif
  vLensW = (modelMatrix * lensP).xyz;`;
// mode：surface＝穴の中を消す / under＝穴の外を消す / wall＝穴の外の水面より下を消す（擁壁は地上に頭が出る）
const LENS_RULE = {
  surface: 'lensD < 0.0 || uLoupe.w > 0.0',
  under: '(uLoupe.w > 0.0 ? length(vLensW.xz - uLoupe.xz) > uLoupe.w : lensD > 0.0) || dot(uCut.xy, vLensW.xz) > uCut.z',
  wall: '(uLoupe.w > 0.0 ? length(vLensW.xz - uLoupe.xz) > uLoupe.w : vLensW.y < -0.7 && lensD > 0.0) || dot(uCut.xy, vLensW.xz) > uCut.z',
};
function lensify(mat, mode, extra = '') {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uLens = LENS; sh.uniforms.uLoupe = LOUPE; sh.uniforms.uCut = CUT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLensW;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${LENS_VS}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLensW; uniform vec4 uLens; uniform vec4 uLoupe; uniform vec3 uCut;')
      .replace('void main() {', `void main() {\n  float lensD = length(vLensW.xz - uLens.xy) - uLens.z;\n  if (${LENS_RULE[mode]}) discard;\n  ${extra}`);
  };
  mat.customProgramCacheKey = () => `lens-${mode}-${extra.length}`;
  return mat;
}
const lambert = (color, mode, o = {}) => lensify(new THREE.MeshLambertMaterial({ color, side: o.side ?? THREE.FrontSide, map: o.map ?? null, flatShading: !!o.flat }), mode, o.extra ?? '');
// 川の水路（大通りの下以外）は地面を抜く
const RIVER_CUT = `if (abs(vLensW.z - (${RZ.toFixed(1)})) < ${RIN.toFixed(2)} && abs(vLensW.x) > 1.6) discard;`;

// 土：地層（深さで色が変わる）。穴の壁・穴の底・ジオラマの側面に使う
function soilMaterial(side, clipToBlock) {
  return new THREE.ShaderMaterial({
    side,
    uniforms: { uC: { value: C.soil.map((c) => new THREE.Color(c)) }, uBed: { value: new THREE.Color(C.concrete) }, uDark: { value: new THREE.Color(C.deepWater) }, uWater: { value: new THREE.Color(C.water) } },
    vertexShader: /* glsl */`varying vec3 vW; varying vec3 vN;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`uniform vec3 uC[5]; uniform vec3 uBed; uniform vec3 uDark; uniform vec3 uWater; varying vec3 vW; varying vec3 vN;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        ${clipToBlock ? `if (abs(vW.x) > ${HW.toFixed(1)} + 0.001 || abs(vW.z) > ${HD.toFixed(1)} + 0.001) discard;` : `
        if (abs(vN.x) > 0.5 && abs(vW.z - (${RZ.toFixed(1)})) < ${RIN.toFixed(2)} && vW.y > -1.65) { if (vW.y > ${WATER_Y.toFixed(2)}) discard; gl_FragColor = vec4(uWater, 1.0); return; }`}
        float y = vW.y + sin(vW.x * 1.3 + vW.z * 0.7) * 0.08 + sin(vW.z * 2.1) * 0.05;
        vec3 c = uC[0];
        c = mix(c, uC[1], step(y, -0.4));
        c = mix(c, uC[2], step(y, -1.5));
        c = mix(c, uC[3], step(y, -2.7));
        c = mix(c, uC[4], step(y, -3.9));
        // 小石
        float g = hash(floor(vec2(vW.x + vW.z, vW.y) * 9.0));
        c *= g > 0.93 ? 0.8 : 1.0;
        // 向きで明るさを変える（内側＝穴の壁は暗め）
        float sh = gl_FrontFacing ? (abs(vN.z) > 0.5 ? 1.0 : 0.84) : 0.74;
        c *= sh;
        // ジオラマの側面の切り口：地下の管の断面を描く
        ${clipToBlock ? '' : `
        if (gl_FrontFacing) {
          vec2 q = abs(vN.z) > 0.5 ? vec2(vW.x, vW.y) : vec2(vW.z, vW.y);
          float best = 9.0, r = 0.0;
          if (abs(vN.z) > 0.5) { float d = length(q - vec2(0.0, ${PIPE_Y.toFixed(1)})); if (d < best) { best = d; r = 0.32; } }
          else { for (int i = 0; i < 2; i++) { float zc = i == 0 ? ${CROSS[0].toFixed(1)} : ${CROSS[1].toFixed(1)}; float d = length(q - vec2(zc, ${BRANCH_Y.toFixed(1)})); if (d < best) { best = d; r = 0.32; } } }
          if (best < r) c = best < r - 0.07 ? uDark : uBed;
        }`}
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

// ---------- 形 ----------
function uShape(w, h, t) {   // U字溝の断面
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2, -h); s.lineTo(w / 2, -h); s.lineTo(w / 2, 0); s.lineTo(w / 2 - t, 0); s.lineTo(w / 2 - t, -h + t); s.lineTo(-w / 2 + t, -h + t); s.lineTo(-w / 2 + t, 0); s.closePath();
  return s;
}
function boxRing(w, h, t) {  // ロの字（ボックスカルバートの断面・貯留槽の壁）
  const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath();
  const p = new THREE.Path(); p.moveTo(-w / 2 + t, -h / 2 + t); p.lineTo(-w / 2 + t, h / 2 - t); p.lineTo(w / 2 - t, h / 2 - t); p.lineTo(w / 2 - t, -h / 2 + t); p.closePath();
  s.holes.push(p); return s;
}
function lShape() {          // L型擁壁の断面（z が水路側から陸側へ。y は上へ）
  const s = new THREE.Shape();
  s.moveTo(0, -1.85); s.lineTo(0.95, -1.85); s.lineTo(0.95, -1.65); s.lineTo(0.14, -1.65); s.lineTo(0.14, 0.3); s.lineTo(0, 0.3); s.closePath();
  return s;
}
const extrude = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);

function instanced(geo, mat, list, { cast = false, receive = false, colors = null } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const o = new THREE.Object3D();
  list.forEach((it, i) => {
    o.position.set(it.x, it.y ?? 0, it.z); o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0); o.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1); o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (colors) m.setColorAt(i, new THREE.Color(colors(it, i)));
  });
  m.count = list.length; m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false;
  return m;
}

// ---------- 地面の絵（道・区画・校庭）を canvas に描く ----------
const PX = 48;   // 1 単位あたりの画素
function groundTexture() {
  const c = document.createElement('canvas'); c.width = HW * 2 * PX; c.height = HD * 2 * PX;
  const g = c.getContext('2d');
  const X = (x) => (x + HW) * PX, Z = (z) => (z + HD) * PX;
  const rect = (x0, z0, x1, z1, col) => { g.fillStyle = col; g.fillRect(X(x0), Z(z0), (x1 - x0) * PX, (z1 - z0) * PX); };
  rect(-HW, -HD, HW, HD, C.ground);
  for (const b of BLOCKS) rect(b[0] - 0.15, b[2] - 0.15, b[1] + 0.15, b[3] + 0.15, b[4] === 'apart' || b[4] === 'shop' ? C.lotApart : C.lotHouse);
  // 校庭とトラック
  rect(-7.3, 7.5, -2.1, 11.3, C.field);
  g.strokeStyle = C.mark; g.lineWidth = 3; g.beginPath(); g.roundRect(X(-6.8), Z(8.0), 4.2 * PX, 2.8 * PX, 1.4 * PX); g.stroke();
  // 歩道
  rect(-AVE - 0.4, -HD, AVE + 0.4, HD, C.walk);
  for (const cz of CROSS) rect(-HW, cz - 1.2, HW, cz + 1.2, C.walk);
  // 車道
  rect(-AVE, -HD, AVE, HD, C.road);
  for (const cz of CROSS) rect(-HW, cz - 0.8, HW, cz + 0.8, C.road);
  // 中央線（点線）
  g.fillStyle = C.mark;
  for (let z = -HD + 0.3; z < HD; z += 1.0) if (!CROSS.some((cz) => Math.abs(z - cz) < 1.0)) g.fillRect(X(-0.04), Z(z), 0.08 * PX, 0.5 * PX);
  for (const cz of CROSS) for (let x = -HW + 0.3; x < HW; x += 1.0) if (Math.abs(x) > AVE + 0.2) g.fillRect(X(x), Z(cz - 0.04), 0.5 * PX, 0.08 * PX);
  // 横断歩道
  for (const cz of CROSS) for (const side of [-1, 1]) for (let k = -4; k <= 4; k++) g.fillRect(X(k * 0.24 - 0.07), Z(cz + side * 1.05 - 0.17), 0.14 * PX, 0.34 * PX);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
// 区画（x0, x1, z0, z1, 種類）
const BLOCKS = [
  [-7.7, -1.8, -13.7, -11.6, 'house'], [1.8, 7.7, -13.7, -11.6, 'house'],
  [-7.7, -1.8, -8.5, -5.3, 'house'], [1.8, 7.7, -8.5, -5.3, 'apart'],
  [-7.7, -1.8, -2.7, 4.7, 'house'], [1.8, 7.7, -2.7, 4.7, 'shop'],
  [-7.7, -1.8, 7.3, 13.7, 'school'], [1.8, 7.7, 7.3, 13.7, 'house'],
];

function windowTexture(cols, rows, bg, win) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 128, 128); g.fillStyle = win;
  const cw = 128 / cols, ch = 128 / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) g.fillRect(i * cw + cw * 0.25, j * ch + ch * 0.3, cw * 0.5, ch * 0.4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createTown(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(RISO.paper);
  const hemi = new THREE.HemisphereLight('#ffffff', '#e8e0d2', 2.4); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 0.95); sun.position.set(-9, 16, 7); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 50 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.radius = 3; scene.add(sun);

  const rnd = mulberry32(20261223);
  const world = new THREE.Group(); scene.add(world);
  const probes = TYPES.map(() => []);   // 見つけたかどうかを判定する点
  const counts = TYPES.map(() => 0);

  // ---------- ジオラマ：地面の上面と、地層の見える側面 ----------
  const top = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, HD * 2).rotateX(-Math.PI / 2), lambert('#ffffff', 'surface', { map: groundTexture(), extra: RIVER_CUT }));
  top.receiveShadow = true; world.add(top);
  const block = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, DEPTH, HD * 2).translate(0, -DEPTH / 2, 0), [soilMaterial(THREE.DoubleSide, false)]);
  // 上面は地面の板が受け持つので、箱の上面は描かない
  block.geometry.clearGroups(); block.geometry.addGroup(0, 12, 0); block.geometry.addGroup(18, 18, 0);
  world.add(block);
  // 穴：壁（円筒の内側）と底
  const holeWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, -0.5, 0), soilMaterial(THREE.BackSide, true));
  const holeBottom = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), soilMaterial(THREE.FrontSide, true));
  world.add(holeWall, holeBottom);
  const rimMat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(C.rim) } }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`uniform vec3 uCol; varying vec3 vW; void main() { if (abs(vW.x) > ${HW.toFixed(1)} || abs(vW.z) > ${HD.toFixed(1)}) discard; gl_FragColor = vec4(uCol, 1.0); }`,
  });
  const rim = new THREE.Mesh(new THREE.RingGeometry(1, 1.06, 72).rotateX(-Math.PI / 2), rimMat); rim.renderOrder = 2; world.add(rim);

  // ---------- 地下の製品 ----------
  const concrete = lambert(C.concrete, 'under', { side: THREE.DoubleSide });
  // 判定点。axis：製品の長手の向き（x / z / v＝縦）。ルーペはその向きに合わせて回りこむ
  const axisOf = (it) => it.axis ?? (it.rx ? 'z' : it.rz ? 'x' : Math.abs(Math.sin(it.ry ?? 0)) > 0.5 ? 'x' : 'z');
  const add = (k, list) => { for (const it of list) probes[k].push(Object.assign(new THREE.Vector3(it.x, it.py ?? it.y ?? 0, it.z), { axis: axisOf(it) })); counts[k] += list.length; };

  // ヒューム管：大通りの下の本管と、横道の下の枝管
  const pipes = [], collars = [];
  for (let z = -HD + 1.0; z <= HD - 1.0 + 1e-6; z += 1.0) pipes.push({ x: 0, y: PIPE_Y, z, rx: Math.PI / 2 });
  for (const cz of CROSS) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) pipes.push({ x: s * (1.0 + i), y: BRANCH_Y, z: cz, rz: Math.PI / 2 });
  for (const p of pipes) collars.push({ ...p, ...(p.rx ? { z: p.z + 0.5 } : { x: p.x + 0.5 }) });
  world.add(instanced(new THREE.CylinderGeometry(0.32, 0.32, 0.94, 24, 1, true), concrete, pipes));
  world.add(instanced(new THREE.CylinderGeometry(0.37, 0.37, 0.14, 24, 1, true), concrete, collars));
  add(0, pipes);

  // マンホール：輪を積んだ縦穴。ふたは道路の上に見えている（さがす手がかり）
  const holes = [...[-13, -7, -4, 1, 6, 11].map((z) => ({ x: 0, z, d: PIPE_Y })), ...CROSS.flatMap((z) => [-4.6, 4.6].map((x) => ({ x, z, d: BRANCH_Y })))];
  const rings = [], bases = [], steps = [];
  for (const h of holes) {
    for (let y = -0.1; y > h.d - 0.1; y -= 0.56) rings.push({ x: h.x, y: y - 0.27, z: h.z });
    bases.push({ x: h.x, y: h.d - 0.45, z: h.z });
    for (let y = -0.5; y > h.d + 0.2; y -= 0.3) steps.push({ x: h.x, y, z: h.z - 0.38 });
  }
  world.add(instanced(new THREE.CylinderGeometry(0.45, 0.45, 0.52, 28, 1, true), concrete, rings));
  world.add(instanced(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 28), concrete, bases));
  world.add(instanced(new THREE.BoxGeometry(0.26, 0.03, 0.06), lambert(C.trunk, 'under'), steps));
  add(1, holes.map((h) => ({ x: h.x, z: h.z, py: -1.5, axis: 'v' })));
  world.add(instanced(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 28), lambert(C.cover, 'surface'), holes.map((h) => ({ x: h.x, y: 0.015, z: h.z })), { receive: true }));

  // U字溝：道のはし。上には細長いふた（グレーチング）
  const gutters = [];
  for (const s of [-1, 1]) for (let z = -HD + 0.7; z < HD - 0.5; z += 1.2) {
    if (CROSS.some((cz) => Math.abs(z - cz) < 1.4) || Math.abs(z - RZ) < 1.7) continue;
    gutters.push({ x: s * (AVE + 0.2), z, ry: 0 });
  }
  for (const cz of CROSS) for (const s of [-1, 1]) for (const sx of [-1, 1]) for (let x = 2.0; x < HW - 0.4; x += 1.2) gutters.push({ x: sx * x, z: cz + s * 1.0, ry: Math.PI / 2 });
  world.add(instanced(extrude(uShape(0.36, 0.34, 0.06), 1.14), concrete, gutters));
  world.add(instanced(new THREE.BoxGeometry(0.26, 0.02, 1.1), lambert(C.grate, 'surface'), gutters.map((g) => ({ ...g, y: 0.01 })), { receive: true }));
  add(2, gutters.map((g) => ({ ...g, py: -0.2 })));

  // ボックスカルバート：川が大通りの下をくぐる
  const culverts = [-1.2, -0.4, 0.4, 1.2].map((x) => ({ x, y: -1.05, z: RZ, ry: Math.PI / 2 }));
  world.add(instanced(extrude(boxRing(2.3, 1.5, 0.2), 0.78), concrete, culverts));
  add(3, culverts);

  // 雨水貯留槽：校庭の下に、箱を並べた大きな水槽
  const mods = [];
  for (const x of [-6.6, -5.4, -4.2, -3.0]) for (const z of [8.2, 9.4, 10.6]) mods.push({ x, y: -1.3, z, rx: Math.PI / 2 });
  world.add(instanced(extrude(boxRing(1.16, 1.16, 0.08), 1.6), concrete, mods));
  counts[4] = 1; for (const m of mods) probes[4].push(Object.assign(new THREE.Vector3(m.x, -1.3, m.z), { axis: 'v' }));
  const tankModules = mods.length;

  // L型擁壁：川の両岸
  const walls = [];
  for (const side of [-1, 1]) for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) walls.push({ x: sx * (2.4 + i * 1.6), y: 0, z: RZ + side * RIN, ry: side > 0 ? Math.PI : 0, py: -0.9 });
  const wallGeo = new THREE.ExtrudeGeometry(lShape(), { depth: 1.56, bevelEnabled: false }).translate(0, 0, -0.78).rotateY(Math.PI / 2);
  const wallMat = lambert(C.concrete, 'wall', { side: THREE.DoubleSide });
  world.add(instanced(wallGeo, wallMat, walls, { cast: true, receive: true }));
  add(5, walls.map((w) => ({ ...w, axis: 'x' })));
  // 水路の底
  for (const sx of [-1, 1]) {
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(HW - 1.6, RIN * 2).rotateX(-Math.PI / 2), lambert(C.bed, 'surface'));
    bed.position.set(sx * (1.6 + (HW - 1.6) / 2), -1.65, RZ); world.add(bed);
  }

  // 水：川（大通りの下は地下なので、穴の中だけ見える）と、貯留槽の中
  const waterMat = (rule) => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLens: LENS, uCut: CUT, uLoupe: LOUPE, uA: { value: new THREE.Color(C.water) }, uB: { value: new THREE.Color(RISO.paper) } },
    vertexShader: /* glsl */`varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`uniform float uTime; uniform vec4 uLens; uniform vec3 uCut; uniform vec4 uLoupe; uniform vec3 uA; uniform vec3 uB; varying vec3 vW;
      void main() {
        float lensD = uLoupe.w > 0.0 ? length(vW.xz - uLoupe.xz) - uLoupe.w : length(vW.xz - uLens.xy) - uLens.z;
        if (${rule}) discard;
        float s = sin(vW.x * 5.0 - uTime * 2.4 + sin(vW.z * 7.0) * 1.2);
        vec3 c = mix(uA, uB, smoothstep(0.86, 0.97, s) * 0.85);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const riverWater = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, RIN * 2).rotateX(-Math.PI / 2), waterMat('abs(vW.x) < 1.6 && (lensD > 0.0 || dot(uCut.xy, vW.xz) > uCut.z)'));
  riverWater.position.set(0, WATER_Y, RZ); world.add(riverWater);
  const tankWater = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 3.5).rotateX(-Math.PI / 2), waterMat('lensD > 0.0 || dot(uCut.xy, vW.xz) > uCut.z'));
  tankWater.position.set(-4.8, -1.75, 9.4); world.add(tankWater);

  // ---------- 地上：家・団地・学校・木・車 ----------
  const houses = [], roofs = [], apts = [];
  for (const b of BLOCKS) {
    const [x0, x1, z0, z1, kind] = b;
    if (kind === 'school') continue;
    if (kind === 'apart') { for (let i = 0; i < 3; i++) apts.push({ x: x0 + 1.0 + i * 2.0, z: (z0 + z1) / 2, w: 1.5, d: 2.2, h: 2.2 + rnd() * 1.4 }); continue; }
    for (let x = x0 + 0.75; x < x1 - 0.4; x += 1.5) for (let z = z0 + 0.75; z < z1 - 0.4; z += 1.5) {
      if (kind === 'shop' && x > 4.2 && z < 1.5) continue;              // 公園
      if (kind === 'shop' && x < 4.2 && z < 1.5) { if (rnd() < 0.5) apts.push({ x, z, w: 1.2, d: 1.2, h: 1.4 + rnd() * 0.8 }); continue; }
      if (rnd() < 0.12) continue;
      const w = 0.9 + rnd() * 0.35, d = 0.9 + rnd() * 0.3, h = 0.55 + rnd() * 0.3, along = rnd() < 0.5;
      const hx = x + (rnd() - 0.5) * 0.2, hz = z + (rnd() - 0.5) * 0.2;
      houses.push({ x: hx, z: hz, sx: w, sy: h, sz: d, c: C.wallH[Math.floor(rnd() * C.wallH.length)] });
      roofs.push({ x: hx, y: h, z: hz, sx: along ? w * 1.08 : d * 1.08, sy: 0.38, sz: along ? d * 1.08 : w * 1.08, ry: along ? 0 : Math.PI / 2, c: C.roof[Math.floor(rnd() * C.roof.length)] });
    }
  }
  const houseMat = lambert('#ffffff', 'surface', { side: THREE.DoubleSide });
  world.add(instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), houseMat, houses, { cast: true, receive: true, colors: (it) => it.c }));
  const roofShape = new THREE.Shape(); roofShape.moveTo(-0.5, 0); roofShape.lineTo(0.5, 0); roofShape.lineTo(0, 1); roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  world.add(instanced(roofGeo, lambert('#ffffff', 'surface', { side: THREE.DoubleSide, flat: true }), roofs, { cast: true, colors: (it) => it.c }));
  // 団地と学校：窓の模様
  const aptSide = lambert('#ffffff', 'surface', { side: THREE.DoubleSide, map: windowTexture(4, 6, C.apart, C.win) });
  const aptTop = lambert(C.apart, 'surface', { side: THREE.DoubleSide });
  const buildings = [];
  for (const a of apts) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(a.w, a.h, a.d).translate(0, a.h / 2, 0), [aptSide, aptSide, aptTop, aptTop, aptSide, aptSide]);
    m.position.set(a.x, 0, a.z); m.castShadow = m.receiveShadow = true; world.add(m); buildings.push({ x: a.x, z: a.z, w: a.w, d: a.d, h: a.h });
  }
  const school = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.5, 1.4).translate(0, 0.75, 0), [aptSide, aptSide, aptTop, aptTop, lambert('#ffffff', 'surface', { side: THREE.DoubleSide, map: windowTexture(12, 3, C.lotHouse, C.win) }), aptSide]);
  school.position.set(-4.7, 0, 12.7); school.castShadow = school.receiveShadow = true; world.add(school);
  buildings.push({ x: -4.7, z: 12.7, w: 5.4, d: 1.4, h: 1.5 });
  // 木：大通りの並木、公園、校庭のまわり
  const trees = [];
  for (const s of [-1, 1]) for (let z = -13; z < 13.5; z += 2.2) if (!CROSS.some((cz) => Math.abs(z - cz) < 1.5) && Math.abs(z - RZ) > 1.8) trees.push({ x: s * (AVE + 0.62), z });
  for (let i = 0; i < 9; i++) trees.push({ x: 4.6 + rnd() * 2.8, z: -2.3 + rnd() * 3.4 });
  for (let i = 0; i < 7; i++) trees.push({ x: -7.4 + i * 0.85, z: 7.25 });
  const crowns = trees.map((t, i) => ({ x: t.x, y: 0.75, z: t.z, sx: 0.34 + (i % 3) * 0.05, sy: 0.34 + (i % 3) * 0.05, sz: 0.34 + (i % 3) * 0.05 }));
  world.add(instanced(new THREE.IcosahedronGeometry(1, 1), lambert(C.tree, 'surface', { flat: true }), crowns, { cast: true }));
  world.add(instanced(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 6).translate(0, 0.25, 0), lambert(C.trunk, 'surface'), trees, { cast: true }));

  // 車：大通り（2車線）と横道を走る。位置は t の関数
  const lanes = [
    { ax: 'z', fixed: 0.5, dir: -1, n: 5, sp: 1.6, len: HD * 2 }, { ax: 'z', fixed: -0.5, dir: 1, n: 5, sp: 1.4, len: HD * 2 },
    ...CROSS.flatMap((cz, k) => [{ ax: 'x', fixed: cz - 0.38, dir: 1, n: 3, sp: 1.2 + k * 0.2, len: HW * 2 }, { ax: 'x', fixed: cz + 0.38, dir: -1, n: 3, sp: 1.1, len: HW * 2 }]),
  ];
  const cars = [];
  lanes.forEach((l, li) => { for (let i = 0; i < l.n; i++) cars.push({ l, ph: i / l.n + li * 0.13, c: C.cars[(i + li) % C.cars.length] }); });
  const carBody = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.16, 0.56).translate(0, 0.13, 0), lambert('#ffffff', 'surface'), cars.length);
  const carTop = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.12, 0.3).translate(0, 0.27, -0.02), lambert(RISO.paper, 'surface'), cars.length);
  cars.forEach((c, i) => carBody.setColorAt(i, new THREE.Color(c.c)));
  carBody.castShadow = carTop.castShadow = true; carBody.frustumCulled = carTop.frustumCulled = false;
  world.add(carBody, carTop);

  // ---------- 最後：地上を線だけの「ゴースト」にする ----------
  const gpts = [];
  const boxEdges = (x, z, w, d, h) => {
    const xs = [x - w / 2, x + w / 2], zs = [z - d / 2, z + d / 2];
    for (const y of [0, h]) { gpts.push(xs[0], y, zs[0], xs[1], y, zs[0], xs[1], y, zs[0], xs[1], y, zs[1], xs[1], y, zs[1], xs[0], y, zs[1], xs[0], y, zs[1], xs[0], y, zs[0]); }
    for (const xx of xs) for (const zz of zs) gpts.push(xx, 0, zz, xx, h, zz);
  };
  for (const h of houses) boxEdges(h.x, h.z, h.sx, h.sz, h.sy);
  for (const r of roofs) {   // 切妻の稜線
    const alongX = r.ry !== 0, hl = r.sz / 2;
    const a = alongX ? [r.x - hl, r.y + 0.38, r.z] : [r.x, r.y + 0.38, r.z - hl], b = alongX ? [r.x + hl, r.y + 0.38, r.z] : [r.x, r.y + 0.38, r.z + hl];
    gpts.push(...a, ...b);
  }
  for (const b of buildings) boxEdges(b.x, b.z, b.w, b.d, b.h);
  const roadLine = (x0, z0, x1, z1) => gpts.push(x0, 0.02, z0, x1, 0.02, z1);
  for (const s of [-1, 1]) { roadLine(s * AVE, -HD, s * AVE, HD); for (const cz of CROSS) { roadLine(-HW, cz + s * 0.8, -AVE, cz + s * 0.8); roadLine(AVE, cz + s * 0.8, HW, cz + s * 0.8); } }
  const ghostGeo = new THREE.BufferGeometry(); ghostGeo.setAttribute('position', new THREE.Float32BufferAttribute(gpts, 3));
  const ghostMat = new THREE.LineBasicMaterial({ color: C.ghost, transparent: true, opacity: 0, depthWrite: false });
  const ghost = new THREE.LineSegments(ghostGeo, ghostMat); ghost.renderOrder = 4; world.add(ghost);

  // ---------- 状態から絵を決める ----------
  const o = new THREE.Object3D();
  function update(t, lens) {
    LENS.value.set(lens.x, lens.z, lens.r, 0); CUT.value.set(0, 1, lens.cutZ ?? 1e4);
    holeWall.visible = holeBottom.visible = lens.r > 0.01;
    holeWall.position.set(lens.x, 0, lens.z); holeWall.scale.set(Math.max(lens.r, 0.001), DEPTH - 0.02, Math.max(lens.r, 0.001));
    holeBottom.position.set(lens.x, -DEPTH + 0.02, lens.z); holeBottom.scale.setScalar(Math.max(lens.r, 0.001));
    rim.visible = lens.r > 0.05 && lens.r < 6; rim.position.set(lens.x, 0.03, lens.z); rim.scale.setScalar(Math.max(lens.r, 0.001));
    ghostMat.opacity = lens.ghost;
    riverWater.material.uniforms.uTime.value = t; tankWater.material.uniforms.uTime.value = t;
    cars.forEach((c, i) => {
      const l = c.l, u = (((t * l.sp / l.len + c.ph) % 1) + 1) % 1, p = (u - 0.5) * l.len * l.dir;
      if (l.ax === 'z') { o.position.set(l.fixed, 0, p); o.rotation.set(0, l.dir > 0 ? 0 : Math.PI, 0); }
      else { o.position.set(p, 0, l.fixed); o.rotation.set(0, l.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0); }
      o.updateMatrix(); carBody.setMatrixAt(i, o.matrix); carTop.setMatrixAt(i, o.matrix);
    });
    carBody.instanceMatrix.needsUpdate = carTop.instanceMatrix.needsUpdate = true;
  }

  // ルーペで撮るあいだ隠すもの
  const loupeHide = [block, ghost, rim, holeWall, holeBottom];
  const cut0 = new THREE.Vector3();
  // ルーペの中は紙の上に置くので、製品を濃いめの色で刷る
  const loupeTint = new THREE.Color(rc(0.16, 0.62)), baseTint = new THREE.Color(C.concrete);
  // on：地上と土を隠し、製品だけを紙の上に。断面は (nx, nz, d)
  const loupe = (on, cut, core) => {
    if (on) LOUPE.value.copy(core); else LOUPE.value.w = 0;
    if (on) { cut0.copy(CUT.value); CUT.value.copy(cut); } else CUT.value.copy(cut0);
    for (const m of [concrete, wallMat]) m.color.copy(on ? loupeTint : baseTint);
    for (const m of loupeHide) { if (on) { m.userData.vis = m.visible; m.visible = false; } else m.visible = m.userData.vis; }
  };
  return { scene, update, probes, counts, tankModules, loupe, hint: { manholes: holes } };
}
