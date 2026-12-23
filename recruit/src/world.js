import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { figureCanvases, FIG_W, FIG_H } from './people.js';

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
// 立っている人：紙人形。表に人物を刷った板（絵は people.js）＋後ろの支え（斜めの紙の脚）。板は絵で切り抜く
function makeFigureStand() {
  const leg = box(0.26, 0.82, 0.025).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.42)).translate(0, 0, -0.03);
  return { geo: mergeGeometries([part(leg, PAL.kraft)]), win: [], w: 0.8, d: 0.12, h: 1.55 };
}

// 紙の繊維：細かな粒＋短い繊維の線。種から作るので毎回同じ
function makePaperTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), r = mulberry32(31);
  x.fillStyle = '#808080'; x.fillRect(0, 0, N, N);
  const img = x.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { const v = 128 + (r() - 0.5) * 60; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
  x.putImageData(img, 0, 0);
  x.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const px = r() * N, py = r() * N, a = r() * Math.PI, l = 3 + r() * 14, light = r() < 0.5;
    x.strokeStyle = light ? `rgba(255,255,255,${0.12 + r() * 0.2})` : `rgba(0,0,0,${0.08 + r() * 0.14})`;
    x.lineWidth = 0.6 + r() * 0.8;
    for (const o of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {   // 端をまたいで描いて、つなぎ目を消す
      x.beginPath(); x.moveTo(px + o[0], py + o[1]); x.quadraticCurveTo(px + o[0] + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, py + o[1] + Math.sin(a) * l * 0.5, px + o[0] + Math.cos(a) * l, py + o[1] + Math.sin(a) * l); x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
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
  // 陸のものはすべて root に入れる（開いた瞬間、切り紙の段のあとに上から着地させる）
  const root = new THREE.Group(); scene.add(root);

  const grad = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  // 紙とペン：面には紙の繊維（世界の座標から3方向に貼る）、暗い面にはペンの斜線。
  // 斜線は画面に対して一定の間隔で、1秒12コマでわずかにずらす（輪郭の震えと同じ手描きのリズム）
  const paperTex = makePaperTexture();
  const ink = { uPaper: { value: paperTex }, uPx: { value: 1 }, uTime: { value: 0 }, uInk: { value: new THREE.Color(PAL.ink) }, uHatch: { value: 1 } };
  const toon = (opts) => {
    const m = new THREE.MeshToonMaterial({ gradientMap: grad, ...opts });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, ink);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos; varying vec3 vWNrm;
          uniform sampler2D uPaper; uniform float uPx; uniform float uTime; uniform vec3 uInk; uniform float uHatch;`)
        .replace('#include <opaque_fragment>', `
          {
            vec3 an = abs(normalize(vWNrm)); an /= (an.x + an.y + an.z);
            float fib = texture2D(uPaper, vWPos.zy * 0.45).r * an.x + texture2D(uPaper, vWPos.xz * 0.45).r * an.y + texture2D(uPaper, vWPos.xy * 0.45).r * an.z;
            outgoingLight *= 0.9 + 0.16 * fib;
            float base = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.05);
            float lit = dot(outgoingLight, vec3(0.299, 0.587, 0.114)) / base;
            float f = floor(uTime * 12.0);
            vec2 px = gl_FragCoord.xy / uPx + vec2(fract(sin(f * 12.9898) * 43758.5) * 3.0, 0.0);
            float d = abs(fract((px.x + px.y) / 5.0) - 0.5) * 5.0;              // 斜線までの距離（画面の点）
            float line = 1.0 - smoothstep(0.35, 1.05, d);
            float dark = 1.0 - smoothstep(0.62, 0.8, lit);                         // いちばん暗い段だけ
            outgoingLight = mix(outgoingLight, uInk, line * dark * 0.42 * uHatch);
          }
          #include <opaque_fragment>`);
    };
    return m;
  };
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
  const islands = new THREE.Group(); root.add(islands);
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
  // 海：島のまわりに切り紙の段を2枚重ねる（外へ行くほど低く、背景のオレンジに近い）。ゆっくり上下する
  const offsetPts = (pts, dd) => pts.map(([x, z], i) => {
    const [ax, az] = pts[(i + pts.length - 1) % pts.length], [bx, bz] = pts[(i + 1) % pts.length];
    let nx = bz - az, nz = -(bx - ax); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const sgn = inPoly(pts, x + nx * 0.01, z + nz * 0.01) ? -1 : 1;           // 外向きにそろえる
    return [x + sgn * nx * dd, z + sgn * nz * dd];
  });
  const tiers = [];
  const TIER = [{ d0: 0.0, d1: 0.9, y: -0.95, c: '#FF5A2C', n: '#3C1409' }, { d0: 0.7, d1: 1.9, y: -1.6, c: '#FF5226', n: '#351107' }];
  [mainPts, westPts].forEach((pts, k) => TIER.forEach((tr, j) => {
    const toV = (q) => q.map(([x, z]) => new THREE.Vector2(x, -z));
    const shape = new THREE.Shape(toV(offsetPts(pts, tr.d1)));
    shape.holes.push(new THREE.Path(toV(offsetPts(pts, tr.d0 + 0.02))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2);
    const grp = new THREE.Group();
    const mat = toon({ color: tr.c });
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
    grp.add(m, new THREE.Mesh(outlineGeo(g), outlineMat));
    grp.userData = { y: tr.y + k * 0.04, ph: k * 1.3 + j * 2.1, mat, day: new THREE.Color(tr.c), night: new THREE.Color(tr.n) };
    scene.add(grp); tiers.push(grp); grp.userData.j = j;
  }));

  // 雲の影：雲そのものは描かず（文字やボタンに重なるので）、影だけが街の上をゆっくり流れる
  const cloudGeo = (() => {
    const sh = new THREE.Shape(), bumps = [[-1.1, 0.0, 0.55], [-0.45, 0.35, 0.7], [0.35, 0.45, 0.8], [1.05, 0.1, 0.55]];
    sh.moveTo(-1.65, -0.25);
    for (const [cx, cy, rr] of bumps) sh.absarc(cx, cy, rr, Math.PI * 0.95, Math.PI * 0.05, true);
    sh.lineTo(1.6, -0.25); sh.lineTo(-1.65, -0.25);
    return new THREE.ShapeGeometry(sh, 8).rotateX(-Math.PI / 2);
  })();
  const cloudMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  const CLOUDS = [{ x: -6, y: 9, z: -3, s: 2.2, v: 0.22 }, { x: 9, y: 9, z: 2.5, s: 1.8, v: 0.18 }];
  const clouds = CLOUDS.map((c) => {
    const g = new THREE.Mesh(cloudGeo, cloudMat); g.castShadow = true; g.renderOrder = -1;
    g.scale.setScalar(c.s); root.add(g);
    return { g, ...c };
  });

  const onLand = (x, z, margin = 0.6) => (inPoly(mainPts, x, z) && distPoly(mainPts, x, z) > margin) || (inPoly(westPts, x, z) && distPoly(westPts, x, z) > margin);

  // 道（クラフト紙の帯）と広場
  const ROADS = [[[-2.4, 1.5], [3.0, 1.6]], [[3.0, 1.6], [7.6, -2.6]], [[2.2, 1.6], [2.0, 4.4]], [[0.6, 1.5], [-0.4, -3.8]], [[-5.2, 1.5], [-8.6, 0.2]]];
  const roadMat = toon({ color: PAL.kraft });
  for (const [a, b] of ROADS) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + 0.5, 0.02, 0.5), roadMat);
    m.position.set((a[0] + b[0]) / 2, 0.01, (a[1] + b[1]) / 2); m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    m.receiveShadow = true; root.add(m);
  }
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.025, 2.6), roadMat);
  plaza.position.set(2.0, 0.012, 4.4); plaza.receiveShadow = true; root.add(plaza);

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
    root.add(yawG);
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
  const figures = FIG_SPOTS.map(([x, z, yaw], i) => {
    const b = add(makeFigureStand(), x, z, yaw, { name: `figure${i}`, kind: 'figure' });
    const { front, back } = figureCanvases(i), H = 1.62, W = H * FIG_W / FIG_H;
    const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    for (const [c, ry] of [[front, 0], [back, Math.PI]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H).translate(0, H / 2 - 0.03, 0), toon({ map: tex(c), alphaTest: 0.5 }));
      m.rotation.y = ry; m.position.z = ry ? -0.004 : 0.004; m.castShadow = true; m.receiveShadow = true;
      b.inner.add(m);
    }
    b.cards = b.inner.children.slice(-2); b.portrait = front;
    return b;
  });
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
    g.visible = false; root.add(g);
    return g;
  });
  for (const x of [BRIDGE.x0 + segW, BRIDGE.x0 + segW * 2]) {
    const p = new THREE.Mesh(part(box(0.14, 2.4, 0.5), PAL.roofInk), bodyMat);
    p.position.set(x, -2.55, BRIDGE.z); root.add(p);
  }
  const car = new THREE.Group();
  {
    const g = mergeGeometries([part(box(0.55, 0.2, 0.34), PAL.roofInk, M(0, 0.06, 0)), part(box(0.3, 0.16, 0.3), PAL.paper, M(-0.04, 0.26, 0))]);
    car.add(new THREE.Mesh(g, bodyMat), new THREE.Mesh(outlineGeo(g), outlineMat));
    car.visible = false; root.add(car);
  }

  // ---------- 街の暮らし：街が立ち上がったあと、いつも少しだけ動いている ----------
  // 車：道を行ったり来たり（端で止まって向きを変える）。人：道ばたを歩く。煙・鳥・塔の灯り
  const life = new THREE.Group(); root.add(life);
  const carColors = [[PAL.paper, PAL.roofInk], [PAL.kraft, PAL.ink], [PAL.roofInk, PAL.paper], [PAL.paper, PAL.kraftDark], [PAL.kraftDark, PAL.paper]];
  // 広場へ行く道（2）は車も人も使わない：社員の紙人形の前を横切るので
  const cars = [[0, 0.12, 0.0], [1, 0.1, 0.4], [3, 0.14, 0.7], [4, 0.11, 0.2], [0, 0.09, 0.55]].map(([ri, v, ph], i) => {
    const [body, top] = carColors[i];
    const g = mergeGeometries([part(box(0.46, 0.16, 0.26), body, M(0, 0.05, 0)), part(box(0.24, 0.13, 0.22), top, M(-0.04, 0.21, 0)),
      ...[-0.15, 0.15].flatMap((x) => [-0.13, 0.13].map((z) => part(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 8).rotateX(Math.PI / 2), PAL.ink, M(x, 0.055, z))))]);
    const grp = new THREE.Group(), m = new THREE.Mesh(g, bodyMat); m.castShadow = true;
    grp.add(m, new THREE.Mesh(outlineGeo(g), outlineMat)); grp.scale.setScalar(0); life.add(grp);
    return { grp, road: ROADS[ri], v, ph, lane: i % 2 ? 0.12 : -0.12 };
  });
  const walkerGeo = (c) => mergeGeometries([part(new THREE.CylinderGeometry(0.07, 0.09, 0.26, 7).translate(0, 0.13, 0), c), part(new THREE.SphereGeometry(0.085, 8, 6), PAL.paper, M(0, 0.34, 0)), part(new THREE.SphereGeometry(0.088, 8, 6, 0, Math.PI * 2, 0, 1.3), PAL.ink, M(0, 0.355, 0))]);
  const walkers = [[0, 0.04, 0.1], [1, 0.035, 0.6], [3, 0.05, 0.3], [3, 0.04, 0.85], [4, 0.045, 0.45], [1, 0.03, 0.15], [0, 0.05, 0.7]].map(([ri, v, ph], i) => {
    const g = walkerGeo([PAL.roofInk, PAL.kraftDark, PAL.ink, PAL.kraft][i % 4]);
    const grp = new THREE.Group(), m = new THREE.Mesh(g, bodyMat); m.castShadow = true;
    grp.add(m, new THREE.Mesh(outlineGeo(g), outlineMat)); grp.scale.setScalar(0); life.add(grp);
    return { grp, road: ROADS[ri], v, ph, side: i % 2 ? 0.36 : -0.36 };
  });
  // 往復：0..1 を行って戻る。端では少し止まる（車がその場で向きを変える）
  const pingpong = (u) => { const k = ((u % 2) + 2) % 2, x = k < 1 ? k : 2 - k; return { x: smooth(0.04, 0.96, x), dir: k < 1 ? 1 : -1, turn: Math.min(x, 1 - x) }; };
  const alongRoad = (road, x, off) => {
    const [a, b] = road, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    return { x: a[0] + dx * x - (dz / l) * off, z: a[1] + dz * x + (dx / l) * off, yaw: -Math.atan2(dz, dx), len: l };
  };
  // 煙：工場の煙突から紙の丸が昇って膨らむ（5つを1つの式で）
  const chim = new THREE.Vector3(0.85, 2.4, -0.55).applyAxisAngle(V(0, 1, 0), 0.15).add(V(-8.4, 0, -1.4));
  const puffGeo = part(new THREE.IcosahedronGeometry(0.22, 1), PAL.paper);
  const puffs = [0, 1, 2, 3, 4].map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(puffGeo, bodyMat), new THREE.Mesh(outlineGeo(puffGeo), outlineMat)); g.scale.setScalar(0); life.add(g); return g; });
  // 鳥：紙を折った「へ」の字。羽ばたきながら空を横切る
  const wingGeo = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.38, 0.06), new THREE.Vector2(0.1, 0.16)]));
  const wingMat = new THREE.MeshBasicMaterial({ color: PAL.ink, side: THREE.DoubleSide });
  const birds = [0, 1, 2, 3, 4].map((i) => {
    const g = new THREE.Group(), L = new THREE.Mesh(wingGeo, wingMat), R = new THREE.Mesh(wingGeo, wingMat);
    L.rotation.x = -Math.PI / 2; R.rotation.x = -Math.PI / 2; R.scale.x = -1;
    const lp = new THREE.Group(), rp = new THREE.Group(); lp.add(L); rp.add(R); g.add(lp, rp); life.add(g);
    return { g, lp, rp, i };
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: PAL.orange }));
  beacon.position.set(tower.x, 5.85, tower.z); life.add(beacon);

  function updateLife(t) {
    const alive = t - S.aliveAt;
    life.visible = alive > 0;
    if (!life.visible) return;
    cars.forEach((c, i) => {
      const pp = pingpong(t * c.v * 3 / Math.hypot(c.road[1][0] - c.road[0][0], c.road[1][1] - c.road[0][1]) + c.ph);
      const p = alongRoad(c.road, pp.x, c.lane * pp.dir);
      const k = clamp01((alive - i * 0.25) / 0.5);
      c.grp.scale.setScalar(k > 0 ? easeOutBack(k) : 0);
      c.grp.position.set(p.x, 0.02 + Math.abs(Math.sin(t * 9 + i)) * 0.015, p.z);
      // 端で向きを変える：止まっている間に半回転（端の手前と後で角度がつながるように）
      const q = (Math.PI / 2) * (1 - smooth(0, 0.04, pp.turn)), far = pp.x > 0.5;
      c.grp.rotation.y = p.yaw + (pp.dir > 0 ? (far ? q : -q) : Math.PI + (far ? -q : q));
    });
    walkers.forEach((w, i) => {
      const pp = pingpong(t * w.v * 3 / Math.hypot(w.road[1][0] - w.road[0][0], w.road[1][1] - w.road[0][1]) + w.ph);
      const p = alongRoad(w.road, pp.x, w.side);
      const k = clamp01((alive - 0.6 - i * 0.18) / 0.5);
      w.grp.scale.setScalar(k > 0 ? easeOutBack(k) : 0);
      const step = t * 7 + i * 1.7;
      w.grp.position.set(p.x, Math.abs(Math.sin(step)) * 0.06, p.z);
      w.grp.rotation.set(0, p.yaw + (pp.dir > 0 ? -Math.PI / 2 : Math.PI / 2), Math.sin(step) * 0.08);
    });
    puffs.forEach((g, i) => {
      const u = ((t * 0.32 + i / puffs.length) % 1 + 1) % 1;
      const k = clamp01(alive / 0.8);
      g.position.set(chim.x + u * 0.9 + Math.sin(u * 6 + i) * 0.12, chim.y + 0.1 + u * 1.9, chim.z - u * 0.3);
      g.scale.setScalar(k * (0.45 + u * 1.1) * (1 - smooth(0.75, 1, u)));
      g.rotation.set(u * 2, i, u);
    });
    birds.forEach((b) => { b.g.visible = S.birds; });
    if (S.birds) birds.forEach((b) => {
      const flock = b.i < 3 ? 0 : 1, period = flock ? 34 : 26, u = ((t + flock * 13) % period) / period;
      const off = [[0, 0], [-0.7, 0.5], [-0.7, -0.5], [0, 0], [-0.6, 0.45]][b.i];
      const x = -18 + u * 36 + off[0], z = (flock ? 5 : -6) + off[1] + Math.sin(u * 5) * 1.2;
      b.g.position.set(x, (flock ? 7.5 : 8.5) + Math.sin(t * 1.3 + b.i) * 0.15, z);
      b.g.rotation.y = 0.15 * Math.cos(u * 5);
      const flap = Math.sin(t * 9 + b.i * 1.3) * 0.7;
      b.lp.rotation.x = flap; b.rp.rotation.x = flap;
    });
    // 塔の灯り：ゆっくり点滅。夜ほどはっきり
    beacon.visible = Math.sin(t * 2.4) > -0.2;
    beacon.material.color.set(PAL.orange).lerp(new THREE.Color(PAL.glow), S.night * 0.6);
  }

  // ---------- 糸（つなぐ）：家 → 駅。たるんだ曲線をそのつど作る ----------
  const stringMat = new THREE.MeshBasicMaterial({ color: PAL.ink });
  const dotMat = new THREE.MeshBasicMaterial({ color: PAL.glow });
  const strings = flagged.map(() => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), stringMat); mesh.visible = false; root.add(mesh);
    const dots = [0, 1, 2].map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), dotMat); d.visible = false; root.add(d); return d; });
    return { mesh, dots, curve: new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)), key: '' };
  });
  const hubTop = V(hub.x + 0.9, 2.3, hub.z + 0.2);
  const flagTop = (b) => V(b.x, b.h + 0.35, b.z);

  // ---------- 印（輪）と紙吹雪 ----------
  const ringMat = new THREE.MeshBasicMaterial({ color: PAL.glow, transparent: true, depthWrite: false });
  const rings = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.0, 48).rotateX(-Math.PI / 2), ringMat.clone()); m.visible = false; root.add(m); return m; });
  // 紙吹雪：すべての欠片を1つの式で動かす（6回分の出来事 × 24枚）
  const BITS = 24, EVENTS = 6;
  const bitMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.1), bitMat, BITS * EVENTS);
  bits.frustumCulled = false; root.add(bits);
  const br = mulberry32(7), bitP = Array.from({ length: BITS }, () => ({ a: br() * 6.283, sp: 1.2 + br() * 2.2, up: 2.5 + br() * 3, spin: (br() - 0.5) * 16, tilt: br() * 3 }));
  const bursts = [];   // { t0, x, y, z, color }
  const bitColor = new THREE.Color();
  for (let i = 0; i < BITS * EVENTS; i++) bits.setColorAt(i, bitColor.set(PAL.paper));

  // ---------- 状態（main.js が書き換える） ----------
  const S = {
    night: 0,
    aliveAt: Infinity,
    birds: false,                                   // 鳥を飛ばすか（文字のパネルに重なる場面では止める）                              // 街が立ち上がった時刻（ここから暮らしが動き出す）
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
    // 弾む：伸びて、縮んで、揺れが収まる（体積を保つように横は逆に動く）
    const bk = bt === undefined ? 1 : clamp01((t - bt) / 0.6);
    const bounce = bk < 1 ? Math.sin(bk * Math.PI * 2.5) * (1 - bk) * 0.16 : 0;
    b.hinge.rotation.x = -(1 - rise) * (Math.PI / 2);
    const depth = 0.05 + 0.95 * smooth(0.25, 0.85, rise);
    b.inner.scale.set(1 - bounce * 0.5, 1 + bounce, depth * (1 - bounce * 0.5));
    b.inner.position.z = (b.d / 2) * depth;
    b.rise = rise;
    b.yawG.visible = !(b.activeAt === Infinity && (b.kind === 'yours' || b.kind === 'figure'));
  }

  function update(t) {
    outlineMat.uniforms.uTime.value = t; ink.uTime.value = t;
    const n = S.night;
    scene.background.copy(bgDay).lerp(bgNight, n);
    shadowMat.color.set(PAL.shadow).lerp(new THREE.Color(PAL.nightShadow), n);
    sun.intensity = 1.75 * (1 - n * 0.82);
    amb.intensity = 1.45 * (1 - n * 0.5);
    amb.color.set('#ffc6b0').lerp(new THREE.Color('#d0806a'), n);

    updateLife(t);
    // 開いた瞬間：外の段 → 内の段 → 島の順に、下から重なって着地する
    const land = (d) => { const k = clamp01((t - d) / 0.9); return k >= 1 ? 0 : (1 - easeOutBack(k)) * -9; };
    root.position.y = land(0.45);
    for (const tr of tiers) {
      const u = tr.userData;
      tr.position.y = u.y + Math.sin(t * 0.7 + u.ph) * 0.07 + land(u.j ? 0.05 : 0.22);
      u.mat.color.copy(u.day).lerp(u.night, n);
    }
    for (const c of clouds) {
      const x = ((c.x + 16 + t * c.v) % 32 + 32) % 32 - 16;                    // 端まで行ったら反対から
      c.g.position.set(x, c.y, c.z);
    }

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
    hubTop, flagTop, onLand, burst, update, ink,
    visionSet: buildings.filter((b) => b.vision),
  };
}
