import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 飛び出す絵本の街。紙（生成り・クラフト）とインク（輪郭）だけで描き、背景はテーマのオレンジで揃える。
// 絵は t と状態（建物ごとの立ち上がった時刻など）だけで決まる。乱数は mulberry32 の種から。

export const PAL = {
  orange: '#FF481B', shadow: '#E03C12', night: '#2E0E06', nightShadow: '#1E0803',
  paper: '#F3EBDD', kraft: '#D8C3A0', kraftDark: '#B89C74', ink: '#1A1614', roofInk: '#3A302A',
  win: '#5A4C42', glow: '#FFD49A',
};

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const easeOutBack = (k) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2; };
export const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const easeOutBounce = (x) => {
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};

// ---------- 形の部品 ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (x = 0, y = 0, z = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), V(1, 1, 1));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
// 三角屋根：x 方向に伸びる三角柱。底が y=0、頂点が y=height
const prism = (len, width, height) => new THREE.CylinderGeometry(1, 1, len, 3, 1, false, Math.PI / 2)
  .rotateZ(Math.PI / 2).scale(1, height / 1.5, width / Math.sqrt(3)).translate(0, height / 3, 0);

// 面ごとに平らな法線＋頂点色にそろえる（トゥーンの面がくっきり出るように）
function part(geo, hex, m) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  if (g.attributes.normal) g.deleteAttribute('normal');
  if (m) g.applyMatrix4(m);
  g.computeVertexNormals();
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// 輪郭用：位置だけで頂点をまとめ、角で法線を平均する（押し出したときに角が割れない）
function outlineGeo(geo) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', geo.attributes.position.clone());
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}
// 壁の窓（板）。face: 'z' 前後, 'x' 左右。y0..y1 の範囲に rows×cols
function windows(out, w, d, y0, y1, rows, cols, faces = 'zx', ww = 0.16, wh = 0.2) {
  const plane = new THREE.PlaneGeometry(ww, wh);
  const put = (len, off, rot) => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const u = (c + 0.5) / cols - 0.5, y = y0 + (rows === 1 ? 0.5 : r / (rows - 1)) * (y1 - y0);
      for (const s of [1, -1]) {
        const g = plane.clone();
        const m = new THREE.Matrix4().makeRotationY(rot + (s < 0 ? Math.PI : 0));
        const p = rot === 0 ? V(u * len * 0.8 * s, y, s * (off + 0.012)) : V(s * (off + 0.012), y, -u * len * 0.8 * s);
        m.setPosition(p);
        out.push(g.applyMatrix4(m));
      }
    }
  };
  if (faces.includes('z')) put(w, d / 2, 0);
  if (faces.includes('x')) put(d, w / 2, Math.PI / 2);
}

// ---------- 建物の種類 ----------
function makeHouse(r, opt = {}) {
  const w = opt.w ?? 0.85 + r() * 0.35, d = opt.d ?? 0.75 + r() * 0.25, h = opt.h ?? 0.6 + r() * 0.3, rh = 0.38 + r() * 0.12;
  const wall = opt.wall ?? PAL.paper;
  const roof = opt.roof ?? [PAL.kraftDark, PAL.roofInk, PAL.kraft][Math.floor(r() * 3)];
  const parts = [part(box(w, h, d), wall), part(prism(w + 0.12, d + 0.14, rh), roof, M(0, h, 0))];
  if (r() < 0.45) parts.push(part(box(0.14, 0.4, 0.14), PAL.kraftDark, M(w * 0.25, h + rh * 0.3, -d * 0.18)));
  const win = []; windows(win, w, d, h * 0.5, h * 0.5, 1, w > 1 ? 2 : 1, 'zx');
  return { geo: mergeGeometries(parts), win, w, d, h: h + rh };
}
function makeApartment(r, opt = {}) {
  const w = opt.w ?? 0.9 + r() * 0.5, d = opt.d ?? 0.8 + r() * 0.4, h = opt.h ?? 1.5 + r() * 1.7;
  const wall = opt.wall ?? (r() < 0.75 ? PAL.paper : PAL.kraft);
  const parts = [part(box(w, h, d), wall), part(box(w + 0.08, 0.08, d + 0.08), PAL.kraftDark, M(0, h, 0))];
  if (r() < 0.5) parts.push(part(box(w * 0.35, 0.28, d * 0.35), PAL.kraftDark, M(-w * 0.15, h + 0.08, 0)));
  const rows = Math.max(2, Math.floor((h - 0.3) / 0.42));
  const win = []; windows(win, w, d, 0.35, h - 0.3, rows, w > 1.15 ? 3 : 2, 'zx', 0.14, 0.18);
  return { geo: mergeGeometries(parts), win, w, d, h };
}
function makeTree(r) {
  const s = 0.7 + r() * 0.5, crown = r() < 0.5 ? PAL.kraft : PAL.kraftDark;
  const parts = [part(new THREE.CylinderGeometry(0.06, 0.08, 0.4 * s, 5).translate(0, 0.2 * s, 0), PAL.kraftDark),
    r() < 0.5
      ? part(new THREE.IcosahedronGeometry(0.36 * s, 0), crown, M(0, 0.62 * s, 0))
      : part(new THREE.ConeGeometry(0.34 * s, 0.9 * s, 6).translate(0, 0.8 * s, 0), crown)];
  return { geo: mergeGeometries(parts), win: [], w: 0.5 * s, d: 0.5 * s, h: 1.2 * s };
}
function makeStation() {
  const parts = [part(box(3.0, 1.0, 1.5), PAL.paper), part(prism(3.15, 1.65, 0.5), PAL.roofInk, M(0, 1.0, 0)),
    part(box(0.72, 2.7, 0.72), PAL.paper, M(0.9, 0, 0.1)), part(new THREE.ConeGeometry(0.62, 0.7, 4).rotateY(Math.PI / 4).translate(0, 0.35, 0), PAL.roofInk, M(0.9, 2.7, 0.1)),
    part(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16).rotateX(Math.PI / 2), PAL.kraft, M(0.9, 2.2, 0.47))];
  const win = []; windows(win, 3.0, 1.5, 0.5, 0.5, 1, 5, 'z', 0.24, 0.34);
  return { geo: mergeGeometries(parts), win, w: 3.0, d: 1.5, h: 3.4 };
}
function makeTower() {
  const parts = [part(box(1.1, 0.5, 1.1), PAL.kraft), part(new THREE.CylinderGeometry(0.22, 0.34, 3.6, 6).translate(0, 2.3, 0), PAL.paper),
    part(new THREE.CylinderGeometry(0.62, 0.5, 0.55, 8).translate(0, 4.35, 0), PAL.paper), part(new THREE.CylinderGeometry(0.68, 0.68, 0.1, 8).translate(0, 4.65, 0), PAL.roofInk),
    part(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 4).translate(0, 5.25, 0), PAL.roofInk)];
  const win = []; windows(win, 1.0, 1.0, 4.35, 4.35, 1, 2, 'zx', 0.18, 0.2);
  return { geo: mergeGeometries(parts), win, w: 1.1, d: 1.1, h: 5.8 };
}
function makeFactory() {
  const parts = [part(box(2.4, 1.0, 1.6), PAL.paper)];
  for (let i = 0; i < 3; i++) parts.push(part(prism(0.8, 1.6, 0.42), i % 2 ? PAL.kraftDark : PAL.roofInk, M(-0.8 + i * 0.8, 1.0, 0, Math.PI / 2)));
  parts.push(part(new THREE.CylinderGeometry(0.14, 0.2, 2.4, 8).translate(0, 1.2, 0), PAL.kraftDark, M(0.85, 0, -0.55)));
  const win = []; windows(win, 2.4, 1.6, 0.55, 0.55, 1, 4, 'z', 0.26, 0.3);
  return { geo: mergeGeometries(parts), win, w: 2.4, d: 1.6, h: 2.4 };
}
// 立っている人（紙の切り絵）。kind で髪形と持ち物を変える
function makeFigure(kind) {
  const depth = 0.07, ex = (shape) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -depth / 2);
  const body = new THREE.Shape();
  const bw = [0.26, 0.3, 0.25][kind], bh = [0.78, 0.86, 0.74][kind];
  body.moveTo(-bw, 0); body.lineTo(bw, 0); body.lineTo(bw * 0.95, bh * 0.82);
  body.quadraticCurveTo(bw * 0.9, bh, 0, bh); body.quadraticCurveTo(-bw * 0.9, bh, -bw * 0.95, bh * 0.82); body.lineTo(-bw, 0);
  const head = new THREE.Shape(); head.absarc(0, 0, 0.19, 0, Math.PI * 2, false);
  const hair = new THREE.Shape();
  if (kind === 0) { hair.absarc(0, 0, 0.215, -0.25, Math.PI + 0.25, false); hair.lineTo(-0.21, -0.18); hair.lineTo(-0.12, -0.02); hair.lineTo(0.12, -0.02); hair.lineTo(0.21, -0.18); }
  else if (kind === 1) { hair.absarc(0, 0.02, 0.2, 0.15, Math.PI - 0.15, false); }
  else { hair.absarc(0, 0.01, 0.21, -0.1, Math.PI + 0.1, false); }
  const parts = [part(ex(body), [PAL.paper, PAL.kraft, PAL.paper][kind]), part(ex(head), PAL.paper, M(0, bh + 0.2, 0)),
    part(ex(hair), PAL.roofInk, M(0, bh + 0.22, 0.012))];
  for (const ex0 of [-0.065, 0.065]) parts.push(part(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 8).rotateX(Math.PI / 2), PAL.ink, M(ex0, bh + 0.17, 0.045)));
  if (kind === 2) { const t = new THREE.Shape(); t.absarc(0, 0, 0.09, 0, Math.PI * 2, false); parts.push(part(ex(t), PAL.roofInk, M(0.22, bh + 0.24, 0.012))); }
  if (kind === 0) parts.push(part(box(0.32, 0.22, 0.04), PAL.roofInk, M(0, bh * 0.32, 0.07)));
  if (kind === 1) parts.push(part(box(0.18, 0.26, 0.1), PAL.kraftDark, M(bw + 0.06, bh * 0.15, 0)));
  if (kind === 2) parts.push(part(new THREE.TorusGeometry(0.21, 0.025, 4, 12, Math.PI), PAL.roofInk, M(0, bh + 0.22, 0.05)));
  return { geo: mergeGeometries(parts), win: [], w: 0.6, d: 0.1, h: bh + 0.42 };
}

// ---------- 島 ----------
function blob(cx, cz, rx, rz, seed, clampFn) {
  const r = mulberry32(seed), p1 = r() * 6.28, p2 = r() * 6.28, pts = [];
  for (let i = 0; i < 80; i++) {
    const a = (i / 80) * Math.PI * 2, k = 1 + 0.05 * Math.sin(3 * a + p1) + 0.035 * Math.sin(5 * a + p2);
    const [x, z] = clampFn(cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k);
    pts.push([x, z]);
  }
  return pts;
}
const inPoly = (pts, x, z) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};
const distPoly = (pts, x, z) => { let m = Infinity; for (const [px, pz] of pts) m = Math.min(m, Math.hypot(px - x, pz - z)); return m; };
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], k = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k);
};

export function createWorld({ shadowSize = 2048 } = {}) {
  const scene = new THREE.Scene();
  const bgDay = new THREE.Color(PAL.orange), bgNight = new THREE.Color(PAL.night);
  scene.background = bgDay.clone();

  // 光：白い日差し＋オレンジがかった環境光（影がオレンジに寄る＝背景と一続きに見える）
  const sun = new THREE.DirectionalLight('#ffffff', 1.75);
  sun.position.set(7, 15, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  const amb = new THREE.AmbientLight('#ffc6b0', 1.45);
  scene.add(sun, sun.target, amb);

  const grad = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: grad, ...opts });
  const bodyMat = toon({ vertexColors: true });

  // 輪郭：裏返した殻。太さは「カメラからの距離 × 一定」で画面上ほぼ一定。1秒12コマでわずかに震わせる（手描きの線）
  const outlineMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uColor: { value: new THREE.Color(PAL.ink) }, uWidth: { value: 0.0016 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      uniform float uWidth; uniform float uTime;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 n = normalize(mat3(modelMatrix) * normal);
        float d = distance(wp.xyz, cameraPosition);
        float boil = 0.8 + 0.4 * fract(sin(dot(floor(wp.xyz * 4.0), vec3(12.9898, 78.233, 37.719)) + floor(uTime * 12.0) * 1.37) * 43758.5453);
        wp.xyz += n * uWidth * d * boil;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      void main() { gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }`,
  });

  // 島（2つ。あいだの切れ目に橋を架ける）
  const mainPts = blob(2, 0, 8.6, 7.4, 11, (x, z) => [Math.max(x, -2.4 + 0.06 * Math.sin(z * 2.1)), z]);
  const westPts = blob(-8.1, 0.6, 3.8, 4.7, 23, (x, z) => [Math.min(x, -5.2 + 0.06 * Math.sin(z * 1.7)), z]);
  const islands = new THREE.Group(); scene.add(islands);
  const groundMats = [toon({ color: PAL.paper }), toon({ color: PAL.kraft })];
  const shadowMat = new THREE.MeshBasicMaterial({ color: PAL.shadow });
  for (const pts of [mainPts, westPts]) {
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2).translate(0, -0.55, 0);
    const m = new THREE.Mesh(g, groundMats); m.receiveShadow = true; islands.add(m);
    const o = new THREE.Mesh(outlineGeo(g), outlineMat); islands.add(o);
    const s = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), shadowMat);
    s.position.set(0.7, -2.4, 0.9); islands.add(s);
  }
  const onLand = (x, z, margin = 0.6) => (inPoly(mainPts, x, z) && distPoly(mainPts, x, z) > margin) || (inPoly(westPts, x, z) && distPoly(westPts, x, z) > margin);

  // 道（クラフト紙の帯）と広場
  const ROADS = [[[-2.4, 1.5], [3.0, 1.6]], [[3.0, 1.6], [7.6, -2.6]], [[2.2, 1.6], [2.0, 4.4]], [[0.6, 1.5], [-0.4, -3.8]], [[-5.2, 1.5], [-8.6, 0.2]]];
  const roadMat = toon({ color: PAL.kraft });
  for (const [a, b] of ROADS) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + 0.5, 0.02, 0.5), roadMat);
    m.position.set((a[0] + b[0]) / 2, 0.01, (a[1] + b[1]) / 2); m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    m.receiveShadow = true; scene.add(m);
  }
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.025, 2.6), roadMat);
  plaza.position.set(2.0, 0.012, 4.4); plaza.receiveShadow = true; scene.add(plaza);

  // ---------- 建物を並べる ----------
  const buildings = [];
  const add = (spec, x, z, yaw, opt = {}) => {
    const yawG = new THREE.Group(); yawG.position.set(x, 0, z); yawG.rotation.y = yaw;
    const hinge = new THREE.Group(); hinge.position.z = -spec.d / 2; yawG.add(hinge);
    const inner = new THREE.Group(); hinge.add(inner);
    const body = new THREE.Mesh(spec.geo, bodyMat); body.castShadow = true; body.receiveShadow = true;
    const line = new THREE.Mesh(outlineGeo(spec.geo), outlineMat);
    inner.add(body, line);
    let winMat = null;
    if (spec.win.length) {
      winMat = new THREE.MeshBasicMaterial({ color: PAL.win });
      inner.add(new THREE.Mesh(mergeGeometries(spec.win), winMat));
    }
    scene.add(yawG);
    const b = { ...opt, yawG, hinge, inner, body, winMat, x, z, w: spec.w, d: spec.d, h: spec.h, activeAt: Infinity };
    buildings.push(b);
    return b;
  };

  const r = mulberry32(20261223);
  const hub = add(makeStation(), 3.0, 0.4, 0, { name: 'hub', kind: 'hub', vision: true });
  const tower = add(makeTower(), -0.4, -4.6, 0.3, { name: 'tower', kind: 'tower', vision: true });
  const factory = add(makeFactory(), -8.4, -1.4, 0.15, { name: 'factory', kind: 'factory', vision: true });
  // 困りごとのある家（つなぐ）。旗を立てる
  const FLAG_SPOTS = [[7.4, -4.4], [9.0, -1.4], [5.4, -5.6]];
  const flagged = FLAG_SPOTS.map(([x, z], i) => {
    const b = add(makeHouse(r, { w: 1.0, d: 0.85, h: 0.75 }), x, z, -0.2 + i * 0.25, { name: `flag${i}`, kind: 'house', vision: true });
    const flag = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 4).translate(0, 0.65, 0), new THREE.MeshBasicMaterial({ color: PAL.ink }));
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.7, -0.2), new THREE.Vector2(0, -0.42)]);
    const triGeo = new THREE.ShapeGeometry(tri);
    const pen = new THREE.Mesh(triGeo, new THREE.MeshBasicMaterial({ color: PAL.orange, side: THREE.DoubleSide }));
    const penLine = new THREE.LineLoop(new THREE.EdgesGeometry(triGeo), new THREE.LineBasicMaterial({ color: PAL.ink }));
    pen.add(penLine);
    pen.position.y = 1.28; flag.add(pole, pen); flag.position.set(0.2, b.h - 0.1, 0.1);
    b.inner.add(flag); b.flag = flag; b.pennant = pen;
    return b;
  });
  // 人（広場）
  const FIG_SPOTS = [[1.0, 4.6, 0.25], [2.1, 3.9, 0.0], [3.1, 4.7, -0.25]];
  const figures = FIG_SPOTS.map(([x, z, yaw], i) => add(makeFigure(i), x, z, yaw, { name: `figure${i}`, kind: 'figure' }));
  // あなたの建物（問いに答えるたびに1つ立つ。オレンジ＝画面で唯一の差し色）
  const YOUR_SPOTS = [[5.6, 4.7], [6.9, 3.2], [4.4, 6.0]];
  const yours = [
    add(makeApartment(r, { w: 1.0, d: 0.9, h: 2.4, wall: PAL.orange }), ...YOUR_SPOTS[0], 0.1, { name: 'your0', kind: 'yours' }),
    add(makeHouse(r, { w: 1.1, d: 0.9, h: 0.9, wall: PAL.orange, roof: PAL.roofInk }), ...YOUR_SPOTS[1], -0.3, { name: 'your1', kind: 'yours' }),
    add(makeApartment(r, { w: 0.8, d: 0.8, h: 3.4, wall: PAL.orange }), ...YOUR_SPOTS[2], 0.4, { name: 'your2', kind: 'yours' }),
  ];
  // 埋める：ずらした格子から、道・特別な場所・海辺を避けて置く
  const AVOID = [[3.0, 0.4, 2.4], [-0.4, -4.6, 1.4], [-8.4, -1.4, 1.9], [2.0, 4.4, 2.2], [-3.8, 1.5, 1.6], ...FLAG_SPOTS.map(([x, z]) => [x, z, 1.1]), ...YOUR_SPOTS.map(([x, z]) => [x, z, 1.1])];
  for (let gx = -11.5; gx <= 10.5; gx += 1.35) for (let gz = -7.5; gz <= 7.5; gz += 1.35) {
    const x = gx + (r() - 0.5) * 0.7, z = gz + (r() - 0.5) * 0.7, kind = r();
    if (!onLand(x, z, 0.75)) continue;
    if (AVOID.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
    if (ROADS.some(([a, b]) => segDist(x, z, a, b) < 0.75)) continue;
    const yaw = Math.round(r() * 4) * (Math.PI / 2) + (r() - 0.5) * 0.25;
    // 真ん中ほど背が高い（街の中心）
    const center = Math.hypot(x - 2.5, z - 0.5) < 4.2;
    if (kind < 0.24) add(makeTree(r), x, z, yaw, { kind: 'tree', vision: true });
    else if (kind < (center ? 0.7 : 0.4)) add(makeApartment(r), x, z, yaw, { kind: 'apartment', vision: true });
    else add(makeHouse(r), x, z, yaw, { kind: 'house', vision: true });
  }

  // ---------- 橋（つくる） ----------
  const BRIDGE = { x0: -5.2, x1: -2.4, z: 1.5 };
  const segW = (BRIDGE.x1 - BRIDGE.x0) / 3;
  const segGeo = part(box(segW - 0.02, 0.16, 1.0), PAL.kraft);
  const beams = [0, 1, 2].map((i) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(segGeo, bodyMat); m.castShadow = true; m.position.y = -0.14;
    const o = new THREE.Mesh(outlineGeo(segGeo), outlineMat); o.position.y = -0.14;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 4).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: PAL.ink }));
    cable.scale.y = 14; g.add(m, o, cable);
    g.userData = { x: BRIDGE.x0 + segW * (i + 0.5), cable };
    g.visible = false; scene.add(g);
    return g;
  });
  for (const x of [BRIDGE.x0 + segW, BRIDGE.x0 + segW * 2]) {
    const p = new THREE.Mesh(part(box(0.14, 2.4, 0.5), PAL.roofInk), bodyMat);
    p.position.set(x, -2.55, BRIDGE.z); scene.add(p);
  }
  const car = new THREE.Group();
  {
    const g = mergeGeometries([part(box(0.55, 0.2, 0.34), PAL.roofInk, M(0, 0.06, 0)), part(box(0.3, 0.16, 0.3), PAL.paper, M(-0.04, 0.26, 0))]);
    car.add(new THREE.Mesh(g, bodyMat), new THREE.Mesh(outlineGeo(g), outlineMat));
    car.visible = false; scene.add(car);
  }

  // ---------- 糸（つなぐ）：家 → 駅。たるんだ曲線をそのつど作る ----------
  const stringMat = new THREE.MeshBasicMaterial({ color: PAL.ink });
  const dotMat = new THREE.MeshBasicMaterial({ color: PAL.glow });
  const strings = flagged.map(() => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), stringMat); mesh.visible = false; scene.add(mesh);
    const dots = [0, 1, 2].map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), dotMat); d.visible = false; scene.add(d); return d; });
    return { mesh, dots, curve: new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)), key: '' };
  });
  const hubTop = V(hub.x + 0.9, 2.3, hub.z + 0.2);
  const flagTop = (b) => V(b.x, b.h + 0.35, b.z);

  // ---------- 印（輪）と紙吹雪 ----------
  const ringMat = new THREE.MeshBasicMaterial({ color: PAL.glow, transparent: true, depthWrite: false });
  const rings = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.0, 48).rotateX(-Math.PI / 2), ringMat.clone()); m.visible = false; scene.add(m); return m; });
  // 紙吹雪：すべての欠片を1つの式で動かす（6回分の出来事 × 24枚）
  const BITS = 24, EVENTS = 6;
  const bitMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.1), bitMat, BITS * EVENTS);
  bits.frustumCulled = false; scene.add(bits);
  const br = mulberry32(7), bitP = Array.from({ length: BITS }, () => ({ a: br() * 6.283, sp: 1.2 + br() * 2.2, up: 2.5 + br() * 3, spin: (br() - 0.5) * 16, tilt: br() * 3 }));
  const bursts = [];   // { t0, x, y, z, color }
  const bitColor = new THREE.Color();
  for (let i = 0; i < BITS * EVENTS; i++) bits.setColorAt(i, bitColor.set(PAL.paper));

  // ---------- 状態（main.js が書き換える） ----------
  const S = {
    night: 0,
    beam: { placed: [], charge: 0, held: false, show: false },
    bridgeDoneAt: Infinity,
    links: flagged.map(() => ({ at: Infinity })),   // 駅とつながった時刻
    drag: null,                                     // { i, x, y, z } 引っぱり中の糸の先
    retract: null,                                  // { i, from: Vector3, t0 } 離して戻る糸
    flicker: null,                                  // { b, t0 } 点滅中の建物
    fixed: [],                                      // { b, t0 } 直した建物
    bounce: new Map(),                              // 建物 → タップされた時刻
  };

  const tmp = new THREE.Object3D();
  const curveOf = (i, end) => {
    const a = flagTop(flagged[i]);
    const mid = a.clone().lerp(end, 0.5); mid.y = Math.max(a.y, end.y) + 0.4 - a.distanceTo(end) * 0.08;
    const s = strings[i]; s.curve.v0.copy(a); s.curve.v1.copy(mid); s.curve.v2.copy(end);
    return s.curve;
  };
  const setString = (i, end, key) => {
    const s = strings[i];
    if (s.key !== key) { s.mesh.geometry.dispose(); s.mesh.geometry = new THREE.TubeGeometry(curveOf(i, end), 28, 0.04, 5, false); s.key = key; }
    s.mesh.visible = true;
  };

  function poseBuilding(b, t) {
    const k = clamp01((t - b.activeAt) / 0.55);
    const rise = b.activeAt === Infinity ? 0 : easeOutBack(k);
    const bt = S.bounce.get(b);
    const bounce = bt !== undefined && t - bt < 0.5 ? Math.sin(((t - bt) / 0.5) * Math.PI) * 0.12 : 0;
    b.hinge.rotation.x = -(1 - rise) * (Math.PI / 2);
    const depth = 0.05 + 0.95 * smooth(0.25, 0.85, rise);
    b.inner.scale.set(1, 1 + bounce, depth);
    b.inner.position.z = (b.d / 2) * depth;
    b.rise = rise;
    b.yawG.visible = !(b.activeAt === Infinity && (b.kind === 'yours' || b.kind === 'figure'));
  }

  function update(t) {
    outlineMat.uniforms.uTime.value = t;
    const n = S.night;
    scene.background.copy(bgDay).lerp(bgNight, n);
    shadowMat.color.set(PAL.shadow).lerp(new THREE.Color(PAL.nightShadow), n);
    sun.intensity = 1.75 * (1 - n * 0.82);
    amb.intensity = 1.45 * (1 - n * 0.5);
    amb.color.set('#ffc6b0').lerp(new THREE.Color('#d0806a'), n);

    for (const b of buildings) {
      poseBuilding(b, t);
      if (!b.winMat) continue;
      // 夜は窓が灯る（家ごとに少しずつ違う時刻・明るさ）。つながった家と直した建物は昼でも灯る
      const seed = (Math.sin(b.x * 12.9 + b.z * 78.2) * 43758.5) % 1;
      let g = n * (0.55 + 0.45 * Math.abs(seed)) * smooth(0, 1, (n - Math.abs(seed) * 0.4) / 0.6);
      if (b.linkAt !== undefined) g = Math.max(g, smooth(0, 0.4, t - b.linkAt));
      if (S.flicker && S.flicker.b === b) {
        const k = Math.floor((t - S.flicker.t0) * 12);
        g = (Math.sin(k * 91.7) * 43758.5) % 1 > 0.1 ? 0.15 : 1.0;
      }
      const fx = S.fixed.find((f) => f.b === b);
      if (fx) g = Math.max(g, 1);
      b.winMat.color.set(PAL.win).lerp(new THREE.Color(PAL.glow), clamp01(g) * (b.rise > 0.9 ? 1 : 0));
    }

    // 旗：つながったら倒れて消える
    flagged.forEach((b, i) => {
      const at = S.links[i].at, k = smooth(0, 0.5, t - at);
      b.flag.rotation.z = -k * 1.4; b.flag.scale.setScalar(1 - k);
      b.pennant.rotation.y = Math.sin(t * 3 + i) * 0.3;
    });

    // 橋
    const { placed, charge } = S.beam;
    beams.forEach((g, i) => {
      const ud = g.userData;
      if (i < placed.length) {
        const k = clamp01((t - placed[i]) / 0.35);
        g.visible = true; g.position.set(ud.x, 0.5 * (1 - easeOutBounce(k)), BRIDGE.z);
        g.rotation.z = 0; ud.cable.visible = k < 0.3; ud.cable.scale.y = 14;
      } else if (i === placed.length && S.beam.show) {
        const e = 1 - (1 - charge) ** 3;
        g.visible = true;
        const shake = charge >= 1 ? Math.sin(t * 70) * 0.025 : 0;
        g.position.set(ud.x + shake, 0.5 + (1 - e) * 4.5, BRIDGE.z);
        g.rotation.z = Math.sin(t * 2.2) * 0.06 * (1 - e); ud.cable.visible = true;
      } else g.visible = false;
    });
    const ct = t - S.bridgeDoneAt - 0.5;
    car.visible = ct > 0 && ct < 3.2;
    if (car.visible) { const k = easeInOut(clamp01(ct / 3.0)); car.position.set(-8.2 + k * 10.6, 0, BRIDGE.z + 0.15); }

    // 糸
    strings.forEach((s, i) => {
      const link = S.links[i];
      if (link.at <= t) {
        setString(i, hubTop, 'link');
        s.dots.forEach((d, k) => { d.visible = true; d.position.copy(s.curve.getPoint(((t - link.at) * 0.45 + k / 3) % 1)); });
      } else if (S.drag && S.drag.i === i) {
        const end = V(S.drag.x, Math.max(0.3, S.drag.y), S.drag.z);
        setString(i, end, `d${end.x.toFixed(2)},${end.z.toFixed(2)}`);
        s.dots.forEach((d) => { d.visible = false; });
      } else if (S.retract && S.retract.i === i && t - S.retract.t0 < 0.35) {
        const a = flagTop(flagged[i]), k = easeInOut(clamp01((t - S.retract.t0) / 0.35));
        const end = S.retract.from.clone().lerp(a, k);
        setString(i, end, `r${k.toFixed(3)}`);
      } else { s.mesh.visible = false; s.dots.forEach((d) => { d.visible = false; }); }
    });

    // 輪：点滅中の建物に脈打つ輪、直した建物から広がる輪
    rings.forEach((m) => { m.visible = false; });
    let ri = 0;
    if (S.flicker) {
      const m = rings[ri++], p = ((t - S.flicker.t0) * 1.4) % 1, b = S.flicker.b;
      m.visible = true; m.position.set(b.x, 0.05, b.z); m.scale.setScalar(0.8 + p * 0.9); m.material.opacity = (1 - p) * 0.9;
    }
    for (const f of S.fixed) {
      const k = (t - f.t0) / 0.9;
      if (k < 0 || k > 1 || ri >= rings.length) continue;
      const m = rings[ri++];
      m.visible = true; m.position.set(f.b.x, 0.05, f.b.z); m.scale.setScalar(0.6 + easeInOut(k) * 2.4); m.material.opacity = 1 - k;
    }

    // 紙吹雪
    for (let e = 0; e < EVENTS; e++) {
      const ev = bursts[bursts.length - 1 - e];
      for (let j = 0; j < BITS; j++) {
        const i = e * BITS + j, p = bitP[j];
        const tau = ev ? t - ev.t0 : -1;
        if (!ev || tau < 0 || tau > 1.6) { tmp.scale.setScalar(0); tmp.updateMatrix(); bits.setMatrixAt(i, tmp.matrix); continue; }
        tmp.position.set(ev.x + Math.cos(p.a) * p.sp * tau, ev.y + p.up * tau - 5.2 * tau * tau, ev.z + Math.sin(p.a) * p.sp * tau);
        tmp.rotation.set(p.tilt + p.spin * tau, p.spin * tau * 0.7, p.tilt);
        tmp.scale.setScalar(1 - smooth(1.1, 1.6, tau));
        tmp.updateMatrix(); bits.setMatrixAt(i, tmp.matrix);
        bits.setColorAt(i, bitColor.set(ev.color));
      }
    }
    bits.instanceMatrix.needsUpdate = true; bits.instanceColor.needsUpdate = true;
  }

  const burst = (t0, x, y, z, color = PAL.paper) => { bursts.push({ t0, x, y, z, color }); if (bursts.length > EVENTS) bursts.shift(); };

  return {
    scene, buildings, hub, tower, factory, flagged, figures, yours, beams, car, BRIDGE, S, outlineMat,
    hubTop, flagTop, onLand, burst, update,
    visionSet: buildings.filter((b) => b.vision),
  };
}
