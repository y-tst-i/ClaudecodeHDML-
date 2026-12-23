import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// コンクリート製品（ボックスカルバート）をつくって、埋めて、100年見届ける世界。
// 工場（型枠・流し込み・締固め・脱型）と、道路の断面（据付・100年）の2つの場面がある。
// 絵は「時刻 t」と「状態（流し込んだ量・締固め・型枠の高さ・年）」だけで決まる。

export const PAL = { orange: '#FF481B', ink: '#1E120D', steel: '#2B2522', paper: '#F3EBDD' };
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
const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

// 製品の寸法（m）：外 2.0 角、壁 0.25、長さ 2.0
export const OUT = 1.0, WALL = 0.25, IN = OUT - WALL, LEN = 2.0;
export const WEIGHT_T = ((2 * OUT) ** 2 - (2 * IN) ** 2) * LEN * 2.45;   // 約 6.9 トン
// 100年のできごと
export const EVENTS = [
  { y: 2034, key: 'typhoon', text: '2034年　観測史上いちばんの大雨。\n街は、浸からなかった。' },
  { y: 2061, key: 'quake', text: '2061年　大きな地震。\n水の道は、止まらなかった。' },
  { y: 2093, key: 'renew', text: '2093年　上の街が、すっかり建て替わった。\n下は、そのまま。' },
];

// ---------- 素材の絵（その場で描く） ----------
function concreteCanvas(seed, wet = false) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = mulberry32(seed);
  g.fillStyle = wet ? '#6d6862' : '#a7a29a'; g.fillRect(0, 0, S, S);
  // むら：大きいしみをいくつも重ねる
  for (let i = 0; i < 60; i++) {
    const x = r() * S, y = r() * S, rad = 40 + r() * 140, a = 0.04 + r() * 0.05;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.5; gr.addColorStop(0, dark ? `rgba(60,55,50,${a})` : `rgba(255,250,240,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // 細かい砂
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  // 小さな気泡のあと（あばた）
  if (!wet) for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, rad = 0.6 + r() * r() * 2.6;
    g.fillStyle = 'rgba(40,36,32,0.55)'; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(x + rad * 0.4, y + rad * 0.4, rad * 0.6, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
  return tex;
}
function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
// 刻印：名前と製造年月。へこみに見せるため、上に影・下に光
export function stampCanvas(name, ink = ['rgba(30,26,22,0.85)', 'rgba(255,252,245,0.5)', 'rgba(70,64,58,0.9)']) {
  const W = 1024, H = 144, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const font = (w, s) => `${w} ${s}px "Zen Kaku Gothic New", "Hiragino Sans", "Noto Sans JP", sans-serif`;
  const draw = (dx, dy, col) => {
    g.fillStyle = col; g.textBaseline = 'middle';
    g.font = font(700, 54); g.textAlign = 'left'; g.fillText('NAGAMOCHI', 40 + dx, 72 + dy);
    g.font = font(700, 62); g.textAlign = 'center'; g.fillText(name, W / 2 + 40 + dx, 72 + dy);
    g.font = font(700, 54); g.textAlign = 'right'; g.fillText('2026.12', W - 40 + dx, 72 + dy);
  };
  draw(0, -3, ink[0]); draw(0, 3, ink[1]); draw(0, 0, ink[2]);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

// ---------- 形 ----------
// 製品の断面（ロの字）を XY に描いて Z に押し出す。立てる＝rotation.x = -π/2
function ringShape() {
  const s = new THREE.Shape([V2(-OUT, -OUT), V2(OUT, -OUT), V2(OUT, OUT), V2(-OUT, OUT)]);
  s.holes.push(new THREE.Path([V2(-IN, -IN), V2(-IN, IN), V2(IN, IN), V2(IN, -IN)]));
  return s;
}
// 工場では手前半分を切った断面で見せる（コの字）。押し出し方向が上になるよう、shape の y は「奥行きのマイナス」
function halfShape() {
  return new THREE.Shape([V2(-OUT, 0), V2(-OUT, OUT), V2(OUT, OUT), V2(OUT, 0), V2(IN, 0), V2(IN, IN), V2(-IN, IN), V2(-IN, 0)]);
}
const V2 = (x, y) => new THREE.Vector2(x, y);
const extrude = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 1 });

export function createWorld(renderer, L) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  if (L.env > 0) { scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = L.env; }
  scene.background = new THREE.Color(L.bg);
  const bgBase = new THREE.Color(L.bg), bgStorm = new THREE.Color(L.storm);

  const hemi = new THREE.HemisphereLight(L.hemi[0], L.hemi[1], L.hemi[2]); scene.add(hemi);
  const key = new THREE.DirectionalLight(L.sun[0], L.sun[1]);
  key.position.set(4, 9, 6); key.castShadow = L.shadows;
  key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -16; key.shadow.camera.right = 16; key.shadow.camera.top = 12; key.shadow.camera.bottom = -12; key.shadow.camera.far = 40;
  key.shadow.radius = L.shadowRadius; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  scene.add(key);

  // 面の材質：写真寄りの見た目は Standard、平らに塗る見た目（設計図・リソ）は Lambert
  const mat = (color, o = {}) => L.lambert
    ? new THREE.MeshLambertMaterial({ color, map: o.map ?? null, side: o.side ?? THREE.FrontSide, flatShading: !!o.flatShading })
    : new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.8, metalness: o.metalness ?? 0, map: o.map ?? null, side: o.side ?? THREE.FrontSide, flatShading: !!o.flatShading, envMapIntensity: o.envMapIntensity ?? 1 });
  const texDry = L.concreteTex ? concreteCanvas(7) : null, texWet = L.concreteTex ? concreteCanvas(8, true) : null;
  texDry?.repeat.set(0.5, 0.5); texWet?.repeat.set(0.5, 0.5);
  const matDry = mat(L.dry, { map: texDry, roughness: 0.92 });
  const matWet = mat(L.wet, { map: texWet, roughness: 0.28 });
  const matSteel = mat(L.steel, { roughness: 0.4, metalness: 0.65 });
  const matRib = mat(L.rib, { roughness: 0.55, metalness: 0.2 });
  const dryBase = new THREE.Color(L.dry);
  const shadowOnly = new THREE.ShadowMaterial({ opacity: L.shadowOpacity, color: L.shadowColor });
  const white1 = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white1.needsUpdate = true;

  // =====================================================================
  // 工場
  // =====================================================================
  const factory = new THREE.Group(); scene.add(factory);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), shadowOnly); floor.receiveShadow = true; factory.add(floor);
  // 床の目地：うっすらとした線
  const grid = new THREE.GridHelper(40, 20, L.grid[0], L.grid[0]); grid.material.transparent = true; grid.material.opacity = L.grid[1]; grid.position.y = 0.002; factory.add(grid);

  // 奥に、出来上がった製品が並ぶ（工場らしさ）
  {
    const g = extrude(ringShape(), LEN).translate(0, 0, -LEN / 2).rotateX(-Math.PI / 2).translate(0, LEN / 2, 0);
    for (const [x, z, ry] of [[-6.5, -10, 0.1], [-3.4, -11, -0.05], [3.6, -11.5, 0.08], [6.8, -10.2, 0], [-1.2, -15, 0.05], [5.5, -16, 0]]) {
      const m = new THREE.Mesh(g, matDry); m.position.set(x, 0, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; factory.add(m);
    }
  }
  // 流し込んだコンクリート（コの字の断面）。高さは scale.y で
  const fill = new THREE.Mesh(extrude(halfShape(), 1).rotateX(-Math.PI / 2), matWet);
  fill.castShadow = fill.receiveShadow = true; factory.add(fill);

  // 型枠（手前半分を切った断面）：外枠の奥・左右、内枠の奥・左右。切り口はオレンジ
  const MH = LEN + 0.2, T = 0.05;
  const moldHalf = new THREE.Group(); factory.add(moldHalf);
  const plate = (w, h, d, x, y, z, m = matSteel) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; return b; };
  moldHalf.add(
    plate(2 * OUT + 2 * T, MH, T, 0, MH / 2, -OUT - T / 2), plate(T, MH, OUT, -OUT - T / 2, MH / 2, -OUT / 2), plate(T, MH, OUT, OUT + T / 2, MH / 2, -OUT / 2),
    plate(2 * IN, MH, T, 0, MH / 2, -IN + T / 2), plate(T, MH, IN, -IN + T / 2, MH / 2, -IN / 2), plate(T, MH, IN, IN - T / 2, MH / 2, -IN / 2),
  );
  // 補強のリブ（外側、オレンジ）と、切り口のふち
  for (const y of [0.35, 1.1, 1.85]) {
    moldHalf.add(plate(2 * OUT + 0.3, 0.09, 0.1, 0, y, -OUT - T - 0.05, matRib), plate(0.1, 0.09, OUT + 0.1, -OUT - T - 0.05, y, -OUT / 2, matRib), plate(0.1, 0.09, OUT + 0.1, OUT + T + 0.05, y, -OUT / 2, matRib));
  }
  // 型枠（全体）：養生のあと、こちらに替えて上へ引き抜く
  const moldFull = new THREE.Group(); moldFull.visible = false; factory.add(moldFull);
  moldFull.add(
    plate(2 * OUT + 2 * T, MH, T, 0, MH / 2, -OUT - T / 2), plate(2 * OUT + 2 * T, MH, T, 0, MH / 2, OUT + T / 2),
    plate(T, MH, 2 * OUT, -OUT - T / 2, MH / 2, 0), plate(T, MH, 2 * OUT, OUT + T / 2, MH / 2, 0),
  );
  for (const y of [0.35, 1.1, 1.85]) for (const s of [-1, 1]) {
    moldFull.add(plate(2 * OUT + 0.3, 0.09, 0.1, 0, y, s * (OUT + T + 0.05), matRib), plate(0.1, 0.09, 2 * OUT + 0.3, s * (OUT + T + 0.05), y, 0, matRib));
  }
  // つり金具
  moldFull.add(plate(0.08, 0.5, 0.08, -0.6, MH + 0.25, 0, matRib), plate(0.08, 0.5, 0.08, 0.6, MH + 0.25, 0, matRib), plate(1.3, 0.08, 0.08, 0, MH + 0.5, 0, matRib));
  const core = new THREE.Group(); core.visible = false; factory.add(core);   // 内枠（中子）
  core.add(plate(2 * IN - 0.01, MH, 2 * IN - 0.01, 0, MH / 2, 0, matSteel), plate(0.1, 0.6, 0.1, 0, MH + 0.3, 0, matRib));
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 6).translate(0, 0.5, 0), mat(L.cable, { roughness: 0.6 }));
  cable.visible = false; factory.add(cable);

  // ホッパー（バケット）と、流れ落ちるコンクリート
  const hopper = new THREE.Group(); hopper.position.set(0, 4.2, -OUT + WALL / 2); factory.add(hopper);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.16, 0.8, 24, 1, true), mat(L.bucket, { roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }));
  bucket.castShadow = true; hopper.add(bucket);
  const streamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uMap: { value: texWet ?? white1 }, uTint: { value: new THREE.Color(L.wet) } },
    vertexShader: /* glsl */`uniform float uTime; varying vec2 vUv; varying vec3 vN;
      void main() { vUv = uv; vN = normalMatrix * normal; vec3 p = position;
        float w = sin(p.y * 9.0 + uTime * 14.0) * 0.012 + sin(p.y * 23.0 - uTime * 21.0) * 0.006;
        p.x += w; p.xz *= 1.0 + 0.12 * sin(p.y * 17.0 + uTime * 30.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`uniform float uTime; uniform sampler2D uMap; uniform vec3 uTint; varying vec2 vUv; varying vec3 vN;
      void main() { vec3 c = texture2D(uMap, vec2(vUv.x, vUv.y * 3.0 + uTime * 2.6)).rgb * uTint;
        float l = 0.55 + 0.45 * max(0.0, dot(normalize(vN), normalize(vec3(0.4, 0.6, 0.7))));
        float spec = pow(max(0.0, dot(normalize(vN), normalize(vec3(0.2, 0.3, 1.0)))), 18.0) * 0.35;
        gl_FragColor = vec4(c * l + spec, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 1, 12, 24, true).translate(0, -0.5, 0), streamMat);
  stream.visible = false; factory.add(stream);
  // はね：流れの当たる所から小さな粒が飛ぶ（1つの式で全部）
  const SPL = 24, splash = new THREE.InstancedMesh(new THREE.SphereGeometry(0.025, 8, 6), matWet, SPL); splash.visible = false; factory.add(splash);

  // 気泡：上面（コの字の帯）に浮いてきて、はじける
  const BUB = 46, br = mulberry32(11), bubbles = [];
  for (let i = 0; i < BUB; i++) {
    // コの字の帯の上の点：奥の帯か左右の帯
    const side = br(); let x, z;
    if (side < 0.5) { x = (br() * 2 - 1) * (OUT - 0.06); z = -OUT + 0.04 + br() * (WALL - 0.08); }
    else { x = (side < 0.75 ? -1 : 1) * (IN + 0.04 + br() * (WALL - 0.08)); z = -br() * (IN - 0.05) - 0.02; }
    bubbles.push({ x, z, r: 0.03 + br() * br() * 0.06, at: (i + 0.5) / BUB + (br() - 0.5) * 0.6 / BUB, ph: br() * 6.28 });
  }
  const bubMat = mat(L.bubble, { roughness: 0.08, metalness: 0.1, envMapIntensity: 1.6 });
  const bubMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), bubMat, BUB); factory.add(bubMesh);
  const ringMat = new THREE.MeshBasicMaterial({ color: L.ring, transparent: true, depthWrite: false });
  const popRings = new THREE.InstancedMesh(new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2), ringMat, BUB); factory.add(popRings);

  // 棒状バイブレーター：締固めの間だけ、ふるえる
  const vib = new THREE.Group(); vib.visible = false; factory.add(vib);
  const vibRod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 12).translate(0, 0.8, 0), matSteel);
  const vibHose = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 8).translate(0, 1.25, 0), mat(L.hose, { roughness: 0.7 }));
  vibHose.position.y = 1.6; vibRod.castShadow = true; vib.add(vibRod, vibHose);

  // 製品（ロの字）：脱型で姿を見せる。立てて置く。刻印は上の端面の帯に
  const product = new THREE.Group(); product.visible = false; scene.add(product);
  const body = new THREE.Mesh(extrude(ringShape(), LEN).translate(0, 0, -LEN / 2), matDry);
  body.castShadow = body.receiveShadow = true; product.add(body);
  const stampMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0 });
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.21), stampMat);
  stamp.position.set(0, (OUT + IN) / 2, LEN / 2 + 0.013); product.add(stamp);
  // 刻印の前に半分（コの字）の生コンの上にも出す（工場で刻むとき）
  const stampTop = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.21).rotateX(-Math.PI / 2), stampMat);
  stampTop.position.set(0, 0, -(OUT + IN) / 2); factory.add(stampTop);
  // 年月で、うっすら黒ずみ・こけ
  const ageMat = new THREE.MeshBasicMaterial({ color: L.age, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });

  // 蒸気（養生）とほこり（脱型）：ふわっとした粒
  const dot = softDot();
  const STEAM = 70, steam = [];
  const sr = mulberry32(3);
  const steamGroup = new THREE.Group(); factory.add(steamGroup);
  for (let i = 0; i < STEAM; i++) {
    // 奥行きの判定はしない（型枠と交わったところに硬い線が出るため）。湯気は手前にふんわり重ねる
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: L.steam, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
    m.renderOrder = 3; steamGroup.add(m); steam.push({ m, a: sr() * 6.28, r: 0.6 + sr() * 2.4, sp: 0.4 + sr() * 0.7, s: 1.2 + sr() * 2.2, ph: sr() });
  }
  const DUST = 40, dust = [];
  for (let i = 0; i < DUST; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: L.dust, transparent: true, depthWrite: false, opacity: 0 }));
    factory.add(m); dust.push({ m, a: sr() * 6.28, v: 1 + sr() * 2.5, s: 0.3 + sr() * 0.6 });
  }

  // =====================================================================
  // 道路の断面（据付と100年）
  // =====================================================================
  const site = new THREE.Group(); site.visible = false; scene.add(site);
  const DEPTH_TOP = -2.3, DEPTH_BOT = -4.3, CY = -3.3, TW = 1.35;   // 製品は地下 2.3〜4.3m
  const Z0 = -5, Z1 = 1;                                              // 奥 Z0〜手前 Z1（手前が切り口）
  const soilMat = (tint) => new THREE.ShaderMaterial({
    uniforms: {
      uTint: { value: new THREE.Color(tint) }, uC: { value: L.soil.map((c) => new THREE.Color(c)) },
      uShade: { value: new THREE.Vector3(...L.soilShade) }, uHatch: { value: L.hatch }, uHatchCol: { value: new THREE.Color(L.hatchColor) },
    }, lights: false,
    vertexShader: /* glsl */`varying vec3 vW; varying vec3 vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`uniform vec3 uTint; uniform vec3 uC[5]; uniform vec3 uShade; uniform float uHatch; uniform vec3 uHatchCol; varying vec3 vW; varying vec3 vN;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float y = vW.y + n(vW.xz * 0.4 + vW.y) * 0.35 + n(vec2(vW.x * 0.6, 0.0)) * 0.4;
        // 地層：表土・赤土・砂・砂利・粘土
        vec3 c = uC[0];
        c = mix(c, uC[1], smoothstep(-0.5, -0.7, y));
        c = mix(c, uC[2], smoothstep(-2.0, -2.2, y));
        c = mix(c, uC[3], smoothstep(-3.6, -3.8, y));
        c = mix(c, uC[4], smoothstep(-5.6, -5.8, y));
        c *= uTint;
        // 石ころ
        vec2 q = vec2(vW.x, vW.y) * 6.0; float s = h(floor(q)); vec2 f = fract(q) - 0.5;
        c = mix(c, c * 1.35 + 0.03, step(0.93, s) * (1.0 - smoothstep(0.18, 0.3, length(f))));
        c *= 0.88 + 0.24 * n(vec2(vW.x, vW.y) * 9.0);
        // 上面・奥の面は少し暗く、切り口（手前）は明るく
        c *= vN.z > 0.5 ? uShade.x : (vN.y > 0.5 ? uShade.y : uShade.z);
        // 設計図：土の記号（斜線）と、地層の境の線
        if (uHatch > 0.0 && vN.z > 0.5) {
          float d = abs(fract((vW.x + vW.y) * 2.2) - 0.5);
          float hatchL = (1.0 - smoothstep(0.03, 0.06, d)) * step(0.5, fract(vW.x * 0.9 + 0.25 * floor(vW.y * 2.0)));
          float bnd = 0.0;
          for (int i = 0; i < 4; i++) { float b = i == 0 ? -0.6 : (i == 1 ? -2.1 : (i == 2 ? -3.7 : -5.7)); bnd = max(bnd, 1.0 - smoothstep(0.012, 0.03, abs(y - b))); }
          c = mix(c, uHatchCol, (hatchL * 0.22 + bnd * 0.7) * uHatch * (uTint.g > 0.99 && uTint.r > 0.99 ? 1.0 : 0.6));
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const box = (x0, x1, y0, y1, m) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, Z1 - Z0); const b = new THREE.Mesh(g, m); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (Z0 + Z1) / 2); return b; };
  const earth = soilMat('#ffffff'), backfill = soilMat(L.backfill);
  site.add(box(-30, -TW, -9, 0, earth), box(TW, 30, -9, 0, earth), box(-TW, TW, -9, DEPTH_BOT, earth));
  // 埋め戻し：左右の細い帯と、上の部分。下から高さが伸びる
  const bfL = box(-TW, -OUT, DEPTH_BOT, DEPTH_TOP, backfill), bfR = box(OUT, TW, DEPTH_BOT, DEPTH_TOP, backfill), bfTop = box(-TW, TW, DEPTH_TOP, 0, backfill);
  for (const b of [bfL, bfR, bfTop]) { const h = b.geometry.parameters.height; b.geometry.translate(0, h / 2, 0); b.position.y -= h / 2; b.userData.h = h; site.add(b); }
  // 切り口のふち：細いオレンジの線（断面図らしく）
  const edge = new THREE.Mesh(new THREE.BoxGeometry(60, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: L.edge })); edge.position.set(0, 0.01, Z1); site.add(edge);

  // 道路：アスファルトと白線。埋め戻しのあとに、ローラーのように左右へ伸びる
  const road = new THREE.Group(); site.add(road);
  const asphalt = new THREE.Mesh(new THREE.BoxGeometry(60, 0.16, 2.6), mat(L.asphalt, { roughness: 0.85 }));
  asphalt.position.set(0, 0.08, -0.4); asphalt.receiveShadow = true; road.add(asphalt);
  const lineMat = new THREE.MeshBasicMaterial({ color: L.roadLine });
  for (let i = -15; i <= 15; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.01, 0.08), lineMat); l.position.set(i * 2, 0.165, -0.4); road.add(l); }
  const walk = new THREE.Mesh(new THREE.BoxGeometry(60, 0.22, 0.9), mat(L.walk, { roughness: 0.9 }));
  walk.position.set(0, 0.11, 0.55); walk.receiveShadow = true; road.add(walk);
  // 車：道を流れる。年がたつほど増える
  const CARS = 14, cars = [];
  const cr = mulberry32(21), carGeo = new THREE.BoxGeometry(0.9, 0.36, 0.5).translate(0, 0.34, 0), cabGeo = new THREE.BoxGeometry(0.5, 0.26, 0.46).translate(-0.05, 0.64, 0);
  for (let i = 0; i < CARS; i++) {
    const col = L.cars[i % L.cars.length];
    const m = mat(col, { roughness: 0.4, metalness: 0.3 });
    const g = new THREE.Group(); const a = new THREE.Mesh(carGeo, m), b = new THREE.Mesh(cabGeo, m); a.castShadow = b.castShadow = true; g.add(a, b);
    site.add(g); cars.push({ g, lane: i % 2, off: cr() * 60, sp: 3 + cr() * 2.5, from: 2026 + i * 6 + cr() * 4 });
  }
  // 街：区画ごとに、建つ・育つ・壊される・建て替わる（年 Y だけで決まる）
  const LOTS = 18, lots = [];
  const lr = mulberry32(42);
  const winTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = L.window;
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) g.fillRect(4 + x * 16, 5 + y * 16, 8, 8);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  for (let i = 0; i < LOTS; i++) {
    const x = -17 + i * 2 + (lr() - 0.5) * 0.3, w = 1.3 + lr() * 0.5, d = 1.2 + lr() * 1.4;
    // 3世代：建つ年・壊す年・高さ。後の世代ほど高い
    const gens = []; let y = 2026 - lr() * 40;
    for (let g = 0; g < 3; g++) {
      const life = 25 + lr() * 35, h = (0.8 + lr() * 1.6) * (1 + g * 0.9) * (Math.abs(x) < 6 ? 1.4 : 1);
      gens.push({ b: y, d: y + life, h, col: new THREE.Color(L.buildings[Math.floor(lr() * 5) % L.buildings.length]) });
      y += life + 1.5 + lr() * 3;
    }
    const bm = mat('#ffffff', { map: winTex.clone(), roughness: 0.8 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bm);
    m.position.set(x, 0, -2.3 - d / 2); m.scale.set(w, 1, d); m.castShadow = m.receiveShadow = true; site.add(m);
    // 足場（建設中のオレンジの骨組み）
    const sc = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: L.scaffold, wireframe: true }));
    sc.position.copy(m.position); site.add(sc);
    lots.push({ m, sc, mat: bm, w, d, gens, ph: lr() * 6.28 });
  }
  // 木：歩道に。年とともに育つ
  const trees = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(); const x = -16 + i * 4 + 1.2;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1, 6).translate(0, 0.5, 0), mat(L.trunk));
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), mat(L.crown, { roughness: 0.9, flatShading: true }));
    crown.position.y = 1.15; trunk.castShadow = crown.castShadow = true; g.add(trunk, crown); g.position.set(x, 0.22, 0.6); site.add(g); trees.push({ g, crown, at: 2026 + i * 2.5 });
  }
  // 雨：台風の年に降る（1つの式で全部）
  const RAIN = 500, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(RAIN * 6), rr = mulberry32(9), rainSeed = [];
  for (let i = 0; i < RAIN; i++) rainSeed.push([rr() * 40 - 20, rr() * 14, rr() * 6 - 5, 6 + rr() * 5]);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: L.rain, transparent: true, opacity: 0 })); rain.frustumCulled = false; site.add(rain);
  // 製品の中を流れる水
  const water = new THREE.Mesh(new THREE.BoxGeometry(2 * IN - 0.02, 1, LEN + 8).translate(0, 0, -4).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color(L.water[0]) }, uLight: { value: new THREE.Color(L.water[1]) }, uA: { value: L.water[2] } }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform float uTime; uniform vec3 uDeep; uniform vec3 uLight; uniform float uA; varying vec3 vP;
      void main() { float s = sin(vP.z * 10.0 - uTime * 9.0 + sin(vP.x * 7.0) * 1.5) * 0.5 + 0.5;
        vec3 c = mix(uDeep, uLight, pow(s, 8.0) * 0.7);
        gl_FragColor = vec4(c, uA);
        #include <colorspace_fragment>
      }`,
  }));
  water.visible = false; site.add(water);
  // 先に据え付けてある、となりの製品（奥へ続く水の道）
  for (let k = 1; k <= 2; k++) {
    const nb = new THREE.Mesh(extrude(ringShape(), LEN).translate(0, 0, -LEN / 2), matDry);
    nb.position.set(0, CY, -k * (LEN + 0.03)); nb.receiveShadow = true; site.add(nb);
  }
  // 水の道の奥：暗くして、向こうが抜けて見えないように
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(2 * OUT, 2 * OUT), new THREE.MeshBasicMaterial({ color: L.deep }));
  deep.position.set(0, CY, -3 * (LEN + 0.03) + 0.2); site.add(deep);
  // クレーンのワイヤー（据付）
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6).translate(0, 0.5, 0), mat(L.cable));
  wire.visible = false; scene.add(wire);
  const age = new THREE.Mesh(new THREE.PlaneGeometry(2 * OUT, 0.5), ageMat);
  age.position.set(0, -OUT + 0.25, LEN / 2 + 0.012); product.add(age);

  // ---------- 寸法線（設計図の見た目だけ） ----------
  const dims = { factory: new THREE.Group(), site: new THREE.Group() };
  if (L.dims) {
    const lm = new THREE.LineBasicMaterial({ color: L.edge, transparent: true, opacity: 0.9 });
    const label = (text) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
      g.fillStyle = L.edge; g.font = '500 56px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
      sp.scale.set(0.9, 0.17, 1); sp.renderOrder = 5; return sp;
    };
    // a → b の寸法線。端に短い引き出し線と斜めの止め、真ん中に数字
    const dim = (a, b, side, text, group, labelOff) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), N = new THREE.Vector3(...side);
      const pts = [A, B, A.clone().addScaledVector(N, -0.12), A.clone().addScaledVector(N, 0.12), B.clone().addScaledVector(N, -0.12), B.clone().addScaledVector(N, 0.12)];
      const dir = B.clone().sub(A).normalize(), tick = dir.clone().add(N).multiplyScalar(0.06);
      pts.push(A.clone().sub(tick), A.clone().add(tick), B.clone().sub(tick), B.clone().add(tick));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      group.add(new THREE.LineSegments(geo, lm));
      const l = label(text); l.position.copy(A).add(B).multiplyScalar(0.5).add(new THREE.Vector3(...labelOff)); group.add(l);
    };
    dim([-OUT, 0.01, OUT + 0.45], [OUT, 0.01, OUT + 0.45], [0, 0, 1], '2,000', dims.factory, [0, 0.16, 0]);
    dim([OUT + 0.5, 0, 0.3], [OUT + 0.5, LEN, 0.3], [1, 0, 0], '2,000', dims.factory, [0.42, 0, 0]);
    dim([-OUT - 0.6, 0, Z1 + 0.05], [-OUT - 0.6, DEPTH_TOP, Z1 + 0.05], [1, 0, 0], '2,300', dims.site, [-0.5, 0, 0]);
    dim([-OUT, DEPTH_BOT - 0.35, Z1 + 0.05], [OUT, DEPTH_BOT - 0.35, Z1 + 0.05], [0, 1, 0], '2,000', dims.site, [0, -0.2, 0]);
    factory.add(dims.factory); site.add(dims.site);
  }

  // ---------- 状態から絵を決める ----------
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sv = new THREE.Vector3();
  const S = {
    scene: 'factory',
    level: 0, pouring: false, pourT: 0, hopper: false,   // 流し込み
    compact: 0, vibRate: 0, vibOn: false,       // 締固め（0〜1）
    stamp: 0, stampName: '',                    // 刻印の濃さ
    steamAt: Infinity, swapped: false,          // 養生
    lift: 0, liftDone: Infinity,                // 脱型（型枠の高さ 0〜1）
    installAt: Infinity, year: 2026,            // 据付・100年
  };
  function setStamp(name) { stampMat.map?.dispose(); stampMat.map = stampCanvas(name, L.stampInk); stampMat.needsUpdate = true; S.stampName = name; }

  function updateFactory(t) {
    const lv = S.level;
    fill.scale.y = Math.max(0.0001, lv * LEN * (1 + (S.pouring ? Math.sin(t * 18) * 0.004 : 0)));
    fill.visible = !S.swapped;
    stampTop.position.y = fill.scale.y * 1.012 + 0.004; stampTop.visible = !S.swapped;
    // 流し込み
    hopper.visible = S.hopper && (S.level < 1 || t - S.pourT < 1.2);
    hopper.position.y = 4.2 + smooth(0, 1.2, t - S.pourT) * (S.level >= 1 ? 3 : 0);
    bucket.rotation.z = S.pouring ? -0.12 + Math.sin(t * 5) * 0.02 : 0;
    stream.visible = S.pouring;
    const top = fill.scale.y * 1.012, bottom = 3.8;
    stream.position.set(0, bottom, -OUT + WALL / 2); stream.scale.set(1, bottom - top, 1);
    streamMat.uniforms.uTime.value = t;
    splash.visible = S.pouring;
    if (S.pouring) for (let i = 0; i < SPL; i++) {
      const k = (t * 1.7 + i / SPL) % 1, a = i * 2.39996, sp = 0.25 + (i % 5) * 0.05;
      v.set(Math.cos(a) * sp * k, top + 2.2 * k - 4.5 * k * k * 0.9, -OUT + WALL / 2 + Math.sin(a) * sp * k * 0.4);
      const s = (1 - k) * (0.6 + (i % 3) * 0.3); m4.compose(v, q.identity(), sv.set(s, s, s)); splash.setMatrixAt(i, m4);
    }
    splash.instanceMatrix.needsUpdate = true;
    // 気泡：締固めの進み（compact）で、順にはじける。まだのものは、上面でゆっくり膨らんだりしぼんだり
    const showBub = lv > 0.98 && !S.swapped;
    for (let i = 0; i < BUB; i++) {
      const b = bubbles[i], k = (S.compact - b.at) / 0.04;   // 0〜1：はじける途中
      let s = 0, ringS = 0, ringA = 0;
      if (showBub && k < 0) s = b.r * (0.75 + 0.25 * Math.sin(t * 3 + b.ph)) * smooth(0, 0.6, t - S.pourT - 0.2);
      else if (showBub && k < 1) { s = b.r * (1 + k * 0.6) * (1 - smooth(0.7, 1, k)); ringS = b.r * (1 + k * 3); ringA = 1 - k; }
      m4.compose(v.set(b.x, top + 0.002, b.z), q.identity(), sv.set(s || 1e-4, (s || 1e-4) * 0.8, s || 1e-4)); bubMesh.setMatrixAt(i, m4);
      m4.compose(v.set(b.x, top + 0.004, b.z), q.identity(), sv.set(ringS || 1e-4, 1, ringS || 1e-4)); popRings.setMatrixAt(i, m4);
      if (i === 0) ringMat.opacity = 0.9;
      void ringA;
    }
    bubMesh.instanceMatrix.needsUpdate = popRings.instanceMatrix.needsUpdate = true;
    bubMesh.visible = popRings.visible = showBub;
    // バイブレーター：ふるえの強さ（vibRate）で揺れる
    vib.visible = S.vibOn;
    const j = S.vibRate;
    vib.position.set(0.3 + Math.sin(t * 61) * 0.02 * j, top - 0.9, -OUT + WALL / 2 + Math.cos(t * 53) * 0.015 * j);
    vib.rotation.z = Math.sin(t * 47) * 0.03 * j;
    // 生コン → 固まる：養生で色が変わる
    // 養生の蒸気
    const sk = t - S.steamAt;
    steamGroup.visible = sk > -0.1 && sk < 5;
    for (const p of steam) {
      const life = ((sk * p.sp * 0.35 + p.ph) % 1 + 1) % 1, on = smooth(0, 0.8, sk) * (1 - smooth(3.4, 4.6, sk));
      p.m.position.set(Math.cos(p.a + sk * 0.2) * p.r, life * 4.2, Math.sin(p.a + sk * 0.2) * p.r * 0.7);
      p.m.scale.setScalar(p.s * (0.5 + life)); p.m.material.opacity = on * Math.sin(life * Math.PI) * L.steamOpacity;
    }
    // 脱型：型枠（全体）を上へ
    moldHalf.visible = !S.swapped; moldFull.visible = core.visible = S.swapped && S.lift < 1.6;
    const lift = S.lift * 3.2;
    moldFull.position.y = lift; core.position.y = lift * 1.15;
    cable.visible = S.swapped && S.lift < 1.6; cable.position.set(0, MH + 0.5 + lift, 0); cable.scale.y = 10;
    product.visible = S.swapped;
    // ほこり
    const dk = t - S.liftDone;
    for (const p of dust) {
      const on = dk > 0 && dk < 2.2; p.m.visible = on; if (!on) continue;
      const r = 1.1 + p.v * (1 - Math.exp(-dk * 2.2)) * 0.6;
      p.m.position.set(Math.cos(p.a) * r, 0.15 + dk * 0.25 * p.v * 0.3, Math.sin(p.a) * r);
      p.m.scale.setScalar(p.s * (1 + dk)); p.m.material.opacity = 0.7 * (1 - dk / 2.2);
    }
  }

  // 年 Y の街
  function updateSite(t) {
    const Y = S.year;
    const typh = bell(Y, EVENTS[0].y, 1.1), quake = bell(Y, EVENTS[1].y, 0.7);
    scene.background.copy(bgBase).lerp(bgStorm, typh * 0.85);
    hemi.intensity = L.hemi[2] * (1 - typh * 0.45); key.intensity = L.sun[1] * (1 - typh * 0.7);
    // 揺れ（地震）
    const shake = quake * 0.09;
    site.position.set(Math.sin(t * 41) * shake, Math.sin(t * 37 + 1) * shake * 0.4, 0);
    for (const lot of lots) {
      let h = 0, col = null, build = 0;
      for (const g of lot.gens) {
        if (Y < g.b || Y > g.d + 0.8) continue;
        const grow = smooth(g.b, g.b + 1.6, Y), down = 1 - smooth(g.d, g.d + 0.8, Y);
        h = g.h * grow * down; col = g.col; build = grow < 1 ? 1 - grow : 0;
      }
      lot.m.visible = h > 0.01; lot.sc.visible = build > 0.02 && h > 0.01;
      if (h > 0.01) {
        lot.m.scale.set(lot.w, h, lot.d); if (col) lot.mat.color.copy(col);
        lot.mat.map.repeat.set(1, Math.max(1, Math.round(h * 2)));
        lot.m.rotation.z = Math.sin(t * 9 + lot.ph) * quake * 0.035;
        lot.sc.scale.set(lot.w + 0.1, h + 0.25, lot.d + 0.1);
      }
    }
    for (const tr of trees) { const g = smooth(tr.at, tr.at + 18, Y); tr.g.visible = Y > tr.at; tr.g.scale.setScalar(0.35 + g * 1.1); tr.crown.rotation.z = Math.sin(t * 2 + tr.at) * 0.05 * (1 + typh * 4); }
    for (const c of cars) {
      const on = Y > c.from && typh < 0.5; c.g.visible = on; if (!on) continue;
      const dir = c.lane ? 1 : -1, x = ((c.off + t * c.sp * dir) % 40 + 40) % 40 - 20;
      c.g.position.set(x, 0.0, -0.4 + (c.lane ? -0.55 : 0.55)); c.g.rotation.y = c.lane ? 0 : Math.PI;
    }
    // 雨
    rain.material.opacity = typh * L.rainOpacity;
    if (typh > 0.01) {
      for (let i = 0; i < RAIN; i++) {
        const [x, y0, z, sp] = rainSeed[i], y = ((y0 - t * sp) % 14 + 14) % 14 - 0.2 + 0.2;
        rainPos.set([x + y * 0.15, y, z, x + (y + 0.45) * 0.15, y + 0.45, z], i * 6);
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    // 水：ふだんは少し、台風の年は満ちて流れる
    water.visible = S.installAt < Infinity && t - S.installAt > 6.5;
    water.material.uniforms.uTime.value = t;
    water.position.set(site.position.x, CY - IN + 0.005, 0);
    water.scale.y = 0.06 + typh * (2 * IN - 0.25) + 0.03 * Math.sin(Y * 3.7);
    // 年月の黒ずみ
    ageMat.opacity = smooth(2026, 2126, Y) * 0.35;
    matDry.color.copy(dryBase).multiplyScalar(1 - smooth(2026, 2126, Y) * 0.22);
  }

  // 据付：s = 据付からの秒
  function updateInstall(t) {
    const s = t - S.installAt;
    if (s < 0) return;
    // つり下げて、寝かせながら下ろす
    const tip = smooth(0.2, 1.4, s), drop = smooth(1.2, 3.4, s);
    product.rotation.x = -Math.PI / 2 * (1 - tip);
    product.position.set(site.position.x, 7 + (CY - 7) * drop + Math.sin(s * 3) * 0.04 * (1 - drop), 0);
    wire.visible = s < 4.4; wire.position.set(0, product.position.y + OUT, 0); wire.scale.y = Math.max(0.01, 14 - product.position.y);
    // 埋め戻し
    const fillH = smooth(3.8, 5.6, s);
    const H = DEPTH_BOT + (0 - DEPTH_BOT) * fillH;
    for (const b of [bfL, bfR]) { const hh = Math.max(0.001, Math.min(b.userData.h, H - DEPTH_BOT)); b.scale.y = hh / b.userData.h; }
    { const hh = Math.max(0.001, H - DEPTH_TOP); bfTop.scale.y = hh / bfTop.userData.h; bfTop.visible = hh > 0.01; }
    bfL.visible = bfR.visible = fillH > 0.001;
    // 道路が左右へ伸びる
    const r = smooth(5.6, 6.6, s); road.scale.x = Math.max(0.001, r); road.visible = r > 0.001;
  }

  function update(t) {
    factory.visible = S.scene === 'factory';
    site.visible = S.scene === 'site';
    if (S.scene === 'factory') { scene.background.copy(bgBase); updateFactory(t); product.position.set(0, LEN / 2, 0); product.rotation.set(-Math.PI / 2, 0, 0); wire.visible = false; }
    else { product.visible = true; updateSite(t); updateInstall(t); if (t - S.installAt > 6.6) { product.position.set(site.position.x, CY + site.position.y, 0); product.rotation.set(0, 0, 0); } }
    stampMat.opacity = S.stamp;
    dims.factory.visible = S.scene === 'factory' && S.lift < 0.05;
    dims.site.visible = S.installAt < Infinity && t - S.installAt > 6.8;
  }

  // 気泡がいくつ残っているか
  const bubblesLeft = () => bubbles.filter((b) => S.compact < b.at + 0.04).length;
  return { scene, S, update, setStamp, bubblesLeft, BUB, product, CY };
}
