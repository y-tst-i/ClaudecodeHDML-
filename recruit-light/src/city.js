import * as THREE from 'three';

// 眠っている夜の大都市。建物は1つの InstancedMesh（約3,600棟）を1つの式で灯す。
// 「いつ灯るか」はマス目ごとの時刻（litMap）に書いておき、建物・道・車は uTime と比べて光る。
// → 絵は「時刻 t」と「引いた線（状態）」だけで決まる。

export const N = 112, HALF = N / 2;         // 112×112 マス、1マス 1m。中心が駅。外側は霧に溶けて地平線まで続いて見える
export const UNLIT = 1e6;
export const PAL = { orange: '#FF481B', amber: '#FF8A3D', gold: '#FFD49A', night: '#0B0504' };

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

// 道：6マスごと。駅のまわり（半径2.5）と、目的地のまわりは空ける
export const isRoad = (i, j) => i % 6 === 0 || j % 6 === 0;
export const cellOf = (x, z) => [Math.floor(x + HALF), Math.floor(z + HALF)];
export const centerOf = (i, j) => [i - HALF + 0.5, j - HALF + 0.5];

// 灯りを届ける3か所（駅からの距離は 12〜15m。電線1本では届かない）
export const PLACES = [
  { key: 'hospital', name: '病院', x: -11.5, z: -8.5, line: '病院に灯りが届いた。\n今夜も、手術室が止まらない。' },
  { key: 'school', name: '学校', x: 13.5, z: -5.5, line: '学校に灯りが届いた。\n明日の朝、教室があたたかい。' },
  { key: 'port', name: '港', x: 3.5, z: 14.5, line: '港に灯りが届いた。\n夜明け前の船が、出ていける。' },
];

const hashGLSL = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

export function createCity() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.night);

  // 灯る時刻のマップ（1マス＝1画素）。建物・道・車がこれを読む
  const lit = new Float32Array(N * N).fill(UNLIT);
  const litTex = new THREE.DataTexture(lit, N, N, THREE.RedFormat, THREE.FloatType);
  litTex.minFilter = litTex.magFilter = THREE.NearestFilter; litTex.needsUpdate = true;
  const U = { uTime: { value: 0 }, uLit: { value: litTex }, uN: { value: N }, uGlow: { value: 0 }, uFog: { value: new THREE.Color('#0d0605') }, uFogC: { value: new THREE.Vector2() }, uFogR: { value: new THREE.Vector2(30, 70) } };
  // 霧の色は、街が灯るほど地平線の照り返し（深いオレンジ）に寄せる
  const fogGLSL = /* glsl */`
    uniform vec3 uFog; uniform float uGlow; uniform vec2 uFogC; uniform vec2 uFogR;
    // 霧の色＝空の地平線の色（つなぎ目が見えないように）
    vec3 fogCol() { return mix(uFog, vec3(0.11, 0.035, 0.014), uGlow) + vec3(0.32, 0.09, 0.03) * uGlow * 0.55; }
    // 霧は「見ている場所からの横の距離」で決める（スマホでカメラが遠くても、手前の街は消えない）
    float fogAt(vec3 w) { return smoothstep(uFogR.x, uFogR.y, length(w.xz - uFogC)); }
  `;
  // 空：上は黒、地平線は街の灯りの照り返し
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: /* glsl */`varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`${fogGLSL} varying vec3 vP;
      void main() { float h = normalize(vP).y;
        vec3 c = mix(fogCol(), vec3(0.012, 0.005, 0.004), smoothstep(0.0, 0.34, h));
        c += vec3(0.32, 0.09, 0.03) * uGlow * 0.45 * exp(-max(h, 0.0) * 9.0) * smoothstep(0.0, 0.02, h);   // 地平線の照り返し
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);

  // ---------- 建物 ----------
  const r = mulberry32(20261224);
  const cells = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (isRoad(i, j)) continue;
    const [x, z] = centerOf(i, j), d = Math.hypot(x, z);
    if (d < 2.6) continue;
    if (PLACES.some((p) => Math.hypot(x - p.x, z - p.z) < 1.6)) continue;
    // 真ん中ほど高い。ところどころ高層
    const core = Math.exp(-((d / 11) ** 2));
    let h = (0.3 + r() * 0.8) * (1 + core * 3.0);
    if (r() < 0.03 + core * 0.35) h += 2.5 + r() * 6 * (0.3 + core);   // 真ん中に高層の塊（スカイライン）
    const w = 0.62 + r() * 0.22;
    cells.push({ i, j, x: x + (r() - 0.5) * 0.12, z: z + (r() - 0.5) * 0.12, h, w });
  }
  const bGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const aCell = new Float32Array(cells.length * 2), aSize = new Float32Array(cells.length * 2);
  const bMat = new THREE.ShaderMaterial({
    uniforms: U, fog: false,
    vertexShader: /* glsl */`
      attribute vec2 aCell; attribute vec2 aSize;
      uniform sampler2D uLit; uniform float uN;
      varying vec3 vLocal; varying vec3 vN; varying vec2 vSize; varying float vLit; varying float vSeed; varying vec3 vW;
      ${hashGLSL}
      void main() {
        vLocal = position; vN = normal; vSize = aSize;
        vLit = texture2D(uLit, (aCell + 0.5) / uN).r;
        vSeed = hash(aCell);
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; ${fogGLSL}
      varying vec3 vLocal; varying vec3 vN; varying vec2 vSize; varying float vLit; varying float vSeed; varying vec3 vW;
      ${hashGLSL}
      void main() {
        float on = smoothstep(vLit, vLit + 0.35, uTime);           // この建物に電気が来たか
        // 面の明るさ（屋根 > 東面 > 南面）
        float shade = vN.y > 0.5 ? 1.0 : (abs(vN.x) > 0.5 ? 0.55 : 0.38);
        vec3 col = vec3(0.05, 0.034, 0.032) * shade;
        col += vec3(0.03, 0.01, 0.005) * on * shade;                  // 灯った街は壁もほんのり照り返す
        // 眠っている街も形は読める：上のふちに、空の明かりが少し乗る
        float topEdge = smoothstep(0.9, 1.0, vLocal.y) * step(vN.y, 0.5);
        col += vec3(0.1, 0.055, 0.045) * topEdge;
        if (vN.y < 0.5) {
          // 窓：面の横の位置（m）と高さ（m）でマス目を切る
          float u = (abs(vN.x) > 0.5 ? vLocal.z : vLocal.x) * vSize.x;
          float v = vLocal.y * vSize.y;
          vec2 g = vec2(u / 0.16, v / 0.2);
          vec2 f = fract(g), id = floor(g);
          float inWin = step(0.26, f.x) * step(f.x, 0.74) * step(0.32, f.y) * step(f.y, 0.74) * step(0.12, v) * step(v, vSize.y - 0.08);
          float h1 = hash(id + vSeed * 91.0 + vN.x * 3.0), h2 = hash(id * 1.7 + vSeed * 13.0);
          float delay = h2 * 1.4;
          float w = smoothstep(vLit + 0.2 + delay, vLit + 0.32 + delay, uTime) * step(h1, 0.4);
          // 灯った瞬間に一度だけ強く光る
          float flash = exp(-max(0.0, uTime - vLit - 0.2 - delay) * 4.0) * w;
          vec3 wc = mix(vec3(1.0, 0.54, 0.24), vec3(1.0, 0.83, 0.6), h2) * (1.05 + 2.2 * flash);
          float asleep = step(h1, 0.05) * 0.35;                      // 眠っている街にも、起きている窓が少し
          col = mix(col, wc, inWin * w) + inWin * asleep * vec3(0.5, 0.25, 0.12) * (1.0 - w);
        } else {
          // 屋上のふち：灯った街ではオレンジの線
          float e = max(abs(vLocal.x), abs(vLocal.z));
          col += vec3(0.08, 0.05, 0.045) * smoothstep(0.42, 0.5, e) + vec3(1.0, 0.35, 0.1) * smoothstep(0.46, 0.5, e) * on * 0.35;
        }
        // 高い建物のてっぺん：赤い灯（ゆっくり点滅）
        float tall = step(4.0, vSize.y) * step(0.5, vN.y) * (1.0 - smoothstep(0.06, 0.09, length(vLocal.xz)));
        col += vec3(2.0, 0.25, 0.06) * tall * step(0.0, sin(uTime * 2.6 + vSeed * 6.0));
        col = mix(col, fogCol(), fogAt(vW));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const buildings = new THREE.InstancedMesh(bGeo, bMat, cells.length);
  const m4 = new THREE.Matrix4();
  cells.forEach((c, k) => {
    m4.makeScale(c.w, c.h, c.w).setPosition(c.x, 0, c.z);
    buildings.setMatrixAt(k, m4);
    aCell[k * 2] = c.i; aCell[k * 2 + 1] = c.j; aSize[k * 2] = c.w; aSize[k * 2 + 1] = c.h;
  });
  bGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(aCell, 2));
  bGeo.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 2));
  buildings.frustumCulled = false;
  scene.add(buildings);

  // ---------- 地面と道：道の真ん中に街灯の点。灯ったマスだけ光る ----------
  const ground = new THREE.Mesh(new THREE.CircleGeometry(280, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uLit; uniform float uN; uniform float uTime; ${fogGLSL}
      varying vec3 vW;
      void main() {
        vec2 c = vW.xz + uN * 0.5;
        float litT = texture2D(uLit, (floor(c) + 0.5) / uN).r;
        float on = smoothstep(litT, litT + 0.5, uTime);
        float inside = step(0.0, c.x) * step(c.x, uN) * step(0.0, c.y) * step(c.y, uN);
        // 道：6マスごとの帯（道の中心は 6 の倍数のマスの真ん中）
        vec2 m = abs(mod(c - 0.5, 6.0) - 3.0);          // 3 = 道の真ん中
        float road = max(smoothstep(2.62, 2.7, m.x), smoothstep(2.62, 2.7, m.y)) * inside;
        vec3 col = mix(vec3(0.03, 0.018, 0.016), vec3(0.055, 0.034, 0.03), road);
        // 街灯：道に沿って 1m おき。灯るとアンバーの点と、まわりのにじみ
        vec2 lp = fract(c) - 0.5;
        float along = max(smoothstep(2.9, 3.0, m.x), smoothstep(2.9, 3.0, m.y));
        float dotL = (1.0 - smoothstep(0.03, 0.09, length(lp))) * along * inside;
        float pool = (1.0 - smoothstep(0.0, 0.5, length(lp))) * road;
        col += on * (vec3(1.6, 0.8, 0.35) * dotL + vec3(0.22, 0.09, 0.03) * pool + vec3(0.05, 0.018, 0.006) * road);
        col = mix(col, fogCol(), fogAt(vW));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(ground);

  // ---------- 車：道に沿って流れる光（前は金、後ろは赤）。灯ったマスの上だけ見える ----------
  const CARS = 1500;
  const carGeo = new THREE.PlaneGeometry(0.34, 0.09).rotateX(-Math.PI / 2).translate(0, 0.03, 0);
  const aCar = new Float32Array(CARS * 4), cr = mulberry32(5);
  for (let k = 0; k < CARS; k++) {
    const lane = Math.floor(cr() * (N / 6)) * 6;   // どの道か
    aCar[k * 4] = lane; aCar[k * 4 + 1] = cr() < 0.5 ? 0 : 1;   // 横の道か縦の道か
    aCar[k * 4 + 2] = cr() * N; aCar[k * 4 + 3] = (cr() < 0.5 ? -1 : 1) * (1.4 + cr() * 1.8);
  }
  const carInst = new THREE.InstancedBufferGeometry().copy(carGeo); carInst.instanceCount = CARS;
  carInst.setAttribute('aCar', new THREE.InstancedBufferAttribute(aCar, 4));
  const cars = new THREE.Mesh(carInst, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aCar; uniform float uTime; uniform sampler2D uLit; uniform float uN;
      varying float vA; varying float vX; varying float vDir;
      void main() {
        float s = mod(aCar.z + aCar.w * uTime, uN);
        float side = aCar.w > 0.0 ? 0.18 : -0.18;
        vec2 c = aCar.y < 0.5 ? vec2(s, aCar.x + 0.5 + side) : vec2(aCar.x + 0.5 + side, s);
        float litT = texture2D(uLit, (floor(c) + 0.5) / uN).r;
        vA = smoothstep(litT + 0.6, litT + 1.4, uTime);
        vec3 p = position;
        if (aCar.y > 0.5) p.xz = p.zx;
        vX = (aCar.y < 0.5 ? position.x : position.x) / 0.17 * sign(aCar.w);
        vec4 w = vec4(p.x + c.x - uN * 0.5, p.y, p.z + c.y - uN * 0.5, 1.0);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      varying float vA; varying float vX;
      void main() {
        vec3 head = vec3(1.8, 1.4, 0.9), tail = vec3(1.6, 0.12, 0.05);
        vec3 c = mix(tail, head, smoothstep(-0.2, 0.6, vX)) * (0.4 + 0.6 * abs(vX));
        gl_FragColor = vec4(c * vA, 1.0);
      }`,
  }));
  cars.frustumCulled = false; scene.add(cars);

  // ---------- 駅（電気の出どころ）：脈打つオレンジの芯 ----------
  const station = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.orange).multiplyScalar(2.2) }));
  core.position.y = 0.9;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.4, 32), new THREE.MeshBasicMaterial({ color: '#1a0c08' }));
  base.position.y = 0.2;
  const ringMat = new THREE.MeshBasicMaterial({ color: PAL.orange, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64).rotateX(-Math.PI / 2), ringMat.clone()); m.position.y = 0.05; station.add(m); return m; });
  station.add(base, core); scene.add(station);

  // ---------- 目的地：暗い塔＋点滅する赤い灯。届くとアンバーの柱が立つ ----------
  const places = PLACES.map((p) => {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.2, 1.4).translate(0, 1.6, 0), new THREE.MeshBasicMaterial({ color: '#160a07' }));
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff2a10' }));
    beacon.position.y = 3.5;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.32, 40, 16, 1, true).translate(0, 20, 0), new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */`varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`uniform float uA; varying float vY; void main() { gl_FragColor = vec4(vec3(1.0, 0.55, 0.22) * uA * pow(1.0 - vY, 2.2) * 1.6, 1.0); }`,
    }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 64).rotateX(-Math.PI / 2), ringMat.clone()); ring.position.y = 0.06;
    g.add(tower, beacon, pillar, ring); scene.add(g);
    return { ...p, g, beacon, pillar, ring, at: Infinity };
  });

  // ---------- 電線：引いた線（筒）。電気が通ると明るい頭が先へ走る ----------
  const lineMat = () => new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uT0: { value: 1e6 }, uLen: { value: 1 }, uDraft: { value: 1 } },
    // 地面の高さに引くとビルに隠れる。指でなぞった線なので、いつも一番手前に描く
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`varying float vS; uniform float uLen; void main() { vS = uv.x * uLen; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uT0; uniform float uDraft; varying float vS;
      void main() {
        float front = (uTime - uT0) * 9.0;                                // 電気の先頭（m）
        float done = step(vS, front);
        float head = exp(-abs(vS - front) * 1.6) * step(front, 60.0);
        float dash = step(0.5, fract(vS * 2.0 - uTime * 3.0));
        vec3 c = vec3(1.0, 0.3, 0.08) * (uDraft * (0.9 + 0.9 * dash) + (1.0 - uDraft) * (0.7 + 1.6 * done)) + vec3(1.5, 1.2, 0.8) * head * (1.0 - uDraft) * 2.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const lines = [];   // { mesh, pts, len, t0 }
  let draft = null;
  const tubeOf = (pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], 0.12, p[1]))), Math.max(8, pts.length * 3), 0.12, 8, false);
  const lenOf = (pts) => { let l = 0; for (let k = 1; k < pts.length; k++) l += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); return l; };
  function setDraft(pts) {
    if (!pts || pts.length < 2) { if (draft) draft.visible = false; return; }
    if (!draft) { draft = new THREE.Mesh(new THREE.BufferGeometry(), lineMat()); draft.renderOrder = 10; scene.add(draft); }
    draft.visible = true; draft.geometry.dispose(); draft.geometry = tubeOf(pts);
    draft.material.uniforms.uLen.value = lenOf(pts);
  }

  // 電線を確定：線に沿って電気が走り（9m/s）、線のまわり（半径 R）のマスが順に灯る
  const V_LINE = 9, V_SPREAD = 4.5, R = 2.9;
  function commit(pts, t0) {
    const m = new THREE.Mesh(tubeOf(pts), lineMat());
    const len = lenOf(pts);
    m.material.uniforms.uT0.value = t0; m.material.uniforms.uLen.value = len; m.material.uniforms.uDraft.value = 0;
    m.renderOrder = 10; scene.add(m); lines.push({ mesh: m, pts, len, t0 });
    // 線の各点までの「線に沿った距離」
    const acc = [0]; for (let k = 1; k < pts.length; k++) acc.push(acc[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    let newly = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const [x, z] = centerOf(i, j);
      let best = Infinity, bs = 0;
      for (let k = 1; k < pts.length; k++) {
        const ax = pts[k - 1][0], az = pts[k - 1][1], dx = pts[k][0] - ax, dz = pts[k][1] - az, l2 = dx * dx + dz * dz || 1e-6;
        const u = clamp01(((x - ax) * dx + (z - az) * dz) / l2), d = Math.hypot(x - ax - dx * u, z - az - dz * u);
        if (d < best) { best = d; bs = acc[k - 1] + Math.sqrt(l2) * u; }
      }
      if (best > R) continue;
      const tt = t0 + bs / V_LINE + best / V_SPREAD;
      if (tt < lit[j * N + i]) { if (lit[j * N + i] === UNLIT) newly++; lit[j * N + i] = tt; }
    }
    litTex.needsUpdate = true;
    return { len, newly };
  }
  // 最後：まだ暗いマスへ、灯ったところから波が広がる（地平線まで）
  function finale(t0, v = 6.5) {
    const D = new Float32Array(N * N).fill(Infinity);
    for (let k = 0; k < N * N; k++) if (lit[k] < UNLIT) D[k] = 0;
    // 2回なめる距離変換（斜めは √2）
    const s2 = Math.SQRT2;
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i; let d = D[k];
        if (i > 0) d = Math.min(d, D[k - 1] + 1); if (j > 0) d = Math.min(d, D[k - N] + 1);
        if (i > 0 && j > 0) d = Math.min(d, D[k - N - 1] + s2); if (i < N - 1 && j > 0) d = Math.min(d, D[k - N + 1] + s2);
        D[k] = d;
      }
      for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) {
        const k = j * N + i; let d = D[k];
        if (i < N - 1) d = Math.min(d, D[k + 1] + 1); if (j < N - 1) d = Math.min(d, D[k + N] + 1);
        if (i < N - 1 && j < N - 1) d = Math.min(d, D[k + N + 1] + s2); if (i > 0 && j < N - 1) d = Math.min(d, D[k + N - 1] + s2);
        D[k] = d;
      }
    }
    let newly = 0;
    for (let k = 0; k < N * N; k++) if (lit[k] === UNLIT) { lit[k] = t0 + D[k] / v; newly++; }
    litTex.needsUpdate = true;
    return newly;
  }
  // 駅のまわりは最初から灯っている（ここから線を引く）
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const [x, z] = centerOf(i, j); if (Math.hypot(x, z) < 3.2) lit[j * N + i] = -10; }
  litTex.needsUpdate = true;

  const litAt = (x, z) => { const [i, j] = cellOf(x, z); if (i < 0 || j < 0 || i >= N || j >= N) return UNLIT; return lit[j * N + i]; };
  // 今の時刻までに灯った建物の数
  const litCount = (t) => { let n = 0; for (const c of cells) if (lit[c.j * N + c.i] <= t) n++; return n; };

  function update(t, glow = 0, fog = { x: 0, z: 0, R: 30 }) {
    U.uTime.value = t; U.uGlow.value = glow;
    U.uFogC.value.set(fog.x, fog.z); U.uFogR.value.set(fog.R * 1.05, fog.R * 1.9);
    core.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
    rings.forEach((m, k) => { const p = ((t * 0.5 + k / 3) % 1); m.scale.setScalar(1 + p * 2.6); m.material.opacity = (1 - p) * 0.8; });
    for (const p of places) {
      const k = t - p.at;
      p.beacon.visible = k > 0 || Math.sin(t * 2.2 + p.x) > 0;
      p.beacon.material.color.set(k > 0 ? PAL.gold : '#ff2a10');
      p.pillar.material.uniforms.uA.value = k > 0 ? smooth(0, 0.4, k) * (0.7 * Math.exp(-k * 1.5) + 0.32 + 0.04 * Math.sin(t * 4)) : 0;
      const q = k > 0 ? (k * 0.6) % 1 : ((t * 0.35 + p.z) % 1);
      p.ring.scale.setScalar(1 + q * (k > 0 ? 6 : 1.6)); p.ring.material.opacity = (1 - q) * (k > 0 ? 0.9 : 0.35);
    }
  }

  return { scene, update, commit, finale, setDraft, litAt, litCount, lines, places, total: cells.length, lenOf };
}
