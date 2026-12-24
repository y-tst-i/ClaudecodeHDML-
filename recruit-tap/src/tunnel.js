import * as THREE from 'three';

// 試作E「打音」の世界：道路の下を通るボックスカルバート（四角いトンネル）の中。
// 左の壁の1区画（REGION）の中に、見えない空洞が3つある。叩いた音でそれを探す。
// 絵は時刻 t と状態（叩いた記録・進み具合）だけで決まる。

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// トンネルの寸法（m）：内幅 B、内高 HH、1区画の長さ SL、すみの面取り HAUNCH
export const B = 3.6, HH = 3.0, SL = 2.0, HAUNCH = 0.25, WALL_X = -B / 2;
const Z_FAR = -58, Z_NEAR = 8;
// 叩く区画：左の壁の z -1〜1、高さ 0.25〜2.75
export const REGION = { z0: -1, z1: 1, y0: 0.25, y1: 2.75 };
// 壁の中の空洞（見つけるもの）。形は角度で半径がゆらぐ「いびつな丸」
export const VOIDS = [
  { z: -0.42, y: 2.1, r: 0.25, ph: 0.7, name: '浮き', line: '表面のすぐ奥で、はがれかけている。', hint: '細いひびの、まわり' },
  { z: 0.5, y: 0.94, r: 0.23, ph: 2.3, name: '空洞', line: '壁の裏の土が流れて、すき間ができた。', hint: '白いしみの、すこし上' },
  { z: 0.1, y: 1.56, r: 0.2, ph: 4.1, name: 'ジャンカ', line: 'つくるとき、締め固めが足りなかった。', hint: '見た目では分からない。まんなかを、こまかく' },
];
export function voidShape(v, z, y) {
  const dz = z - v.z, dy = y - v.y, d = Math.hypot(dz, dy), th = Math.atan2(dy, dz);
  return { d, re: v.r * (1 + 0.22 * Math.sin(3 * th + v.ph) + 0.1 * Math.sin(5 * th + 2 * v.ph)) };
}
// その点を叩いたときの「うつろさ」0〜1 と、どの空洞か
export function hollowAt(z, y) {
  let h = 0, k = -1;
  VOIDS.forEach((v, i) => { const { d, re } = voidShape(v, z, y); const s = smooth(re * 1.18, re * 0.72, d); if (s > h) { h = s; k = i; } });
  return { h, k };
}
// 見逃した場合に、かたまりが落ちる場所（左の壁、3つ先の区画）
export const SPALL = { z: -6.3, y: 2.05 };

// ---------- 壁の表情（ひび・しみ・刻印）を描いた板 ----------
const RW = 512, RH = 640;
const rx = (z) => ((1 - z) / 2) * RW, ry = (y) => (1 - (y - REGION.y0) / (REGION.y1 - REGION.y0)) * RH;
function detailCanvas() {
  const c = document.createElement('canvas'); c.width = RW; c.height = RH;
  const g = c.getContext('2d'); const rnd = mulberry32(1976);
  // 空洞「浮き」のそばを通る細いひび
  const crack = (pts, w, a) => { g.strokeStyle = `rgba(28,26,24,${a})`; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([z, y], i) => (i ? g.lineTo(rx(z), ry(y)) : g.moveTo(rx(z), ry(y)))); g.stroke(); };
  const walk = (z, y, dz, dy, n, s) => { const p = [[z, y]]; for (let i = 0; i < n; i++) { z += dz * s + (rnd() - 0.5) * s * 0.9; y += dy * s + (rnd() - 0.5) * s * 0.9; p.push([z, y]); } return p; };
  crack(walk(-0.95, 2.62, 0.62, -0.5, 26, 0.04), 1.4, 0.75);
  crack(walk(-0.5, 2.25, 0.3, -0.7, 8, 0.035), 1.0, 0.55);
  // 空洞「空洞」の下：水のしみと、白い遊離石灰のすじ
  const st = g.createRadialGradient(rx(0.52), ry(0.74), 4, rx(0.52), ry(0.74), 92);
  st.addColorStop(0, 'rgba(78,70,58,0.32)'); st.addColorStop(1, 'rgba(78,70,58,0)');
  g.fillStyle = st; g.beginPath(); g.ellipse(rx(0.52), ry(0.7), 70, 110, 0, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 7; i++) {
    const z = 0.38 + i * 0.04 + (rnd() - 0.5) * 0.02, y0 = 0.82 + (rnd() - 0.5) * 0.06, len = 0.18 + rnd() * 0.32;
    const gr = g.createLinearGradient(0, ry(y0), 0, ry(y0 - len));
    gr.addColorStop(0, 'rgba(246,244,236,0.85)'); gr.addColorStop(1, 'rgba(246,244,236,0)');
    g.fillStyle = gr; g.fillRect(rx(z) - 2 - rnd() * 2, ry(y0), 3 + rnd() * 3, ry(y0 - len) - ry(y0));
  }
  // 製造の刻印（50年前に、だれかがつくった）
  const px = rx(-0.62), py = ry(0.44);
  g.fillStyle = 'rgba(60,58,54,0.16)'; g.fillRect(px - 64, py - 14, 128, 28);
  g.strokeStyle = 'rgba(40,38,35,0.35)'; g.lineWidth = 1; g.strokeRect(px - 64, py - 14, 128, 28);
  g.fillStyle = 'rgba(36,34,31,0.62)'; g.font = '700 11px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('NAGAMOCHI  1976.4', px, py - 5); g.fillText('BOX 3630  No.0412', px, py + 7);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
  return tex;
}

// ---------- チョーク：叩いてうつろだった所に印。見つけた空洞は輪で囲んで名前を書く ----------
export function createChalk() {
  const c = document.createElement('canvas'); c.width = RW; c.height = RH;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
  let key = '';
  // marks：[{ z, y, i }]、rings：[{ k, p（0〜1 描いた割合） }]
  function draw(marks, rings) {
    const k = marks.length + '|' + rings.map((r) => `${r.k}:${r.p.toFixed(2)}`).join(',');
    if (k === key) return; key = k;
    g.clearRect(0, 0, RW, RH);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const m of marks) {   // 短い斜め線（点検の印）
      const r = mulberry32(m.i * 977 + 13), a = -0.9 + r() * 0.5, l = 7 + r() * 4;
      g.lineWidth = 2.2; g.globalAlpha = 0.85;
      g.beginPath(); g.moveTo(rx(m.z) - Math.cos(a) * l, ry(m.y) - Math.sin(a) * l); g.lineTo(rx(m.z) + Math.cos(a) * l, ry(m.y) + Math.sin(a) * l); g.stroke();
    }
    for (const ring of rings) {
      const v = VOIDS[ring.k], n = 90, upto = Math.floor(n * ring.p);
      for (let pass = 0; pass < 3; pass++) {   // 3回なぞって、チョークのかすれを出す
        const r = mulberry32(ring.k * 31 + pass * 7);
        g.lineWidth = 3.2 - pass * 0.8; g.globalAlpha = 0.9 - pass * 0.25;
        g.beginPath();
        for (let i = 0; i <= upto; i++) {
          const th = (i / n) * Math.PI * 2 * 1.06 - 0.4, re = v.r * (1 + 0.22 * Math.sin(3 * th + v.ph) + 0.1 * Math.sin(5 * th + 2 * v.ph)) * 1.22 + 0.03;
          const j = (r() - 0.5) * 0.012;
          const z = v.z + Math.cos(th) * (re + j), y = v.y + Math.sin(th) * (re + j);
          i ? g.lineTo(rx(z), ry(y)) : g.moveTo(rx(z), ry(y));
        }
        g.stroke();
      }
      if (ring.p > 0.98) {
        g.globalAlpha = 0.95; g.font = '700 30px "Zen Kaku Gothic New", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        const x = rx(v.z) + v.r * RW * 0.36, y = ry(v.y + v.r * 1.25);
        g.save(); g.translate(x, y); g.rotate(-0.06); g.fillText(v.name, 0, 0); g.restore();
      }
    }
    // かすれ：細かく抜く
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out';
    const r = mulberry32(5);
    for (let i = 0; i < 2600; i++) g.fillRect(r() * RW, r() * RH, 1 + r() * 1.5, 1 + r() * 1.5);
    g.globalCompositeOperation = 'source-over';
    tex.needsUpdate = true;
  }
  return { tex, draw };
}

// ---------- 見逃した場合：ひびが育ち、しみが垂れ、最後にかたまりが落ちる（進み具合 p だけで描く） ----------
const SW = 512, SR = 0.8;   // 板は SPALL を中心に ±0.8m
const sx = (z) => ((SPALL.z + SR - z) / (2 * SR)) * SW, sy = (y) => ((SPALL.y + SR - y) / (2 * SR)) * SW;
export const CHUNK = (() => {   // 落ちるかたまりの輪郭（壁の上の z, y）
  const r = mulberry32(2046), pts = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, rad = 0.2 + r() * 0.1; pts.push([SPALL.z + Math.cos(a) * rad, SPALL.y + Math.sin(a) * rad * 0.8]); }
  return pts;
})();
function createSpall() {
  const c = document.createElement('canvas'); c.width = SW; c.height = SW;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace;
  const r = mulberry32(31);
  const branches = [];
  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2 + r() * 0.5; let z = SPALL.z + Math.cos(a) * 0.12, y = SPALL.y + Math.sin(a) * 0.1; const p = [[z, y]];
    for (let i = 0; i < 16; i++) { z += Math.cos(a) * 0.04 + (r() - 0.5) * 0.04; y += Math.sin(a) * 0.035 + (r() - 0.5) * 0.04; p.push([z, y]); }
    branches.push(p);
  }
  const drips = [0, 2, 3, 5].map((b) => ({ b, at: 4 + Math.floor(r() * 6), len: 0.25 + r() * 0.3, w: 3 + r() * 3 }));
  let key = '';
  function draw(p, fallen) {
    const k = `${p.toFixed(3)}|${fallen}`; if (k === key) return; key = k;
    g.clearRect(0, 0, SW, SW);
    // さび・しみ
    const rs = g.createRadialGradient(sx(SPALL.z), sy(SPALL.y - 0.1), 4, sx(SPALL.z), sy(SPALL.y - 0.1), 200);
    rs.addColorStop(0, `rgba(96,62,36,${0.35 * smooth(0.3, 1, p)})`); rs.addColorStop(1, 'rgba(96,62,36,0)');
    g.fillStyle = rs; g.fillRect(0, 0, SW, SW);
    // ひび
    g.strokeStyle = 'rgba(26,24,22,0.9)'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const br of branches) {
      const n = Math.floor((br.length - 1) * smooth(0, 0.75, p)); if (n < 1) continue;
      g.lineWidth = 1.2 + 1.2 * p; g.beginPath(); br.slice(0, n + 1).forEach(([z, y], i) => (i ? g.lineTo(sx(z), sy(y)) : g.moveTo(sx(z), sy(y)))); g.stroke();
    }
    // 白いすじ（遊離石灰）
    for (const d of drips) {
      const q = smooth(0.25, 1, p); if (q <= 0) continue;
      const [z, y] = branches[d.b][d.at], len = d.len * q;
      const gr = g.createLinearGradient(0, sy(y), 0, sy(y - len)); gr.addColorStop(0, 'rgba(246,244,238,0.92)'); gr.addColorStop(1, 'rgba(246,244,238,0)');
      g.fillStyle = gr; g.fillRect(sx(z) - d.w / 2, sy(y), d.w, sy(y - len) - sy(y));
    }
    // かたまりの輪郭のひび
    const q = smooth(0.55, 0.95, p);
    if (q > 0) {
      g.lineWidth = 2.4; g.beginPath();
      const n = Math.floor(CHUNK.length * q);
      for (let i = 0; i <= n; i++) { const [z, y] = CHUNK[i % CHUNK.length]; i ? g.lineTo(sx(z), sy(y)) : g.moveTo(sx(z), sy(y)); }
      g.stroke();
    }
    // 落ちたあと：えぐれた穴と、さびた鉄筋
    if (fallen) {
      g.fillStyle = 'rgba(52,50,46,1)'; g.beginPath(); CHUNK.forEach(([z, y], i) => (i ? g.lineTo(sx(z), sy(y)) : g.moveTo(sx(z), sy(y)))); g.closePath(); g.fill();
      g.save(); g.clip();
      g.fillStyle = 'rgba(30,29,27,1)'; g.beginPath(); g.ellipse(sx(SPALL.z), sy(SPALL.y), 60, 46, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(120,70,36,1)'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(0, sy(SPALL.y + 0.06)); g.lineTo(SW, sy(SPALL.y + 0.08)); g.stroke();
      g.beginPath(); g.moveTo(sx(SPALL.z - 0.07), 0); g.lineTo(sx(SPALL.z - 0.05), SW); g.stroke();
      g.restore();
      g.strokeStyle = 'rgba(200,196,188,0.6)'; g.lineWidth = 2; g.beginPath(); CHUNK.forEach(([z, y], i) => (i ? g.lineTo(sx(z), sy(y)) : g.moveTo(sx(z), sy(y)))); g.closePath(); g.stroke();
    }
    tex.needsUpdate = true;
  }
  return { tex, draw };
}

// ---------- トンネルの面：打ち放しコンクリートを、光の当たり方まで式で描く ----------
const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  float sm(float a, float b, float x) { float k = clamp((x - a) / (b - a), 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }`;
function tunnelMaterial(detail, chalk, spall) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uTaps: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) },
      uVoids: { value: VOIDS.map((v) => new THREE.Vector4(v.z, v.y, v.r, v.ph)) }, uXray: { value: 0 },
      uLight: { value: new THREE.Vector3(1.2, 2.7, 0.6) }, uLight2: { value: new THREE.Vector3(0, 2.6, 3) }, uFlood: { value: 0 },
      uCam: { value: new THREE.Vector3() }, tDetail: { value: detail }, tChalk: { value: chalk }, tSpall: { value: spall },
    },
    vertexShader: /* glsl */`varying vec3 vW; varying vec3 vN;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform vec4 uTaps[8]; uniform vec4 uVoids[3]; uniform float uXray;
      uniform vec3 uLight; uniform vec3 uLight2; uniform float uFlood; uniform vec3 uCam;
      uniform sampler2D tDetail; uniform sampler2D tChalk; uniform sampler2D tSpall;
      varying vec3 vW; varying vec3 vN;
      ${NOISE}
      float hgt(vec2 s) { return fbm(s * 5.0) * 0.6 + noise(s * 38.0) * 0.25 + noise(s * 140.0) * 0.08; }
      void main() {
        vec3 n = normalize(vN);
        // 面の上の2次元の座標（壁は z,y／床と天井は z,x）
        vec2 s = abs(n.x) > 0.5 ? vec2(vW.z, vW.y) : abs(n.y) > 0.5 ? vec2(vW.z, vW.x) : vec2(vW.z, vW.y + vW.x * 0.7);
        float seg = floor((1.0 - vW.z) / ${SL.toFixed(1)});
        float jz = fract((1.0 - vW.z) / ${SL.toFixed(1)});
        // 下地の色：区画ごとに少し違う打ち放しのグレー。大きなむら・細かな粒・気泡
        float m = fbm(s * 0.9 + seg * 7.13);
        vec3 alb = vec3(0.47, 0.455, 0.43) * (0.86 + 0.26 * m) * (0.94 + 0.12 * hash(vec2(seg, 3.0)));
        alb *= 0.93 + 0.12 * noise(s * 95.0);
        vec2 bc = floor(s * 32.0); vec2 bf = fract(s * 32.0) - 0.5;
        if (hash(bc + seg) > 0.982) alb *= mix(0.45, 1.0, smoothstep(0.08, 0.2, length(bf)));
        // 床ぎわの汚れと、天井から垂れたすじ
        if (abs(n.x) > 0.5) {
          alb *= mix(0.72, 1.0, smoothstep(0.0, 0.6, vW.y));
          alb *= 1.0 - 0.1 * smoothstep(0.55, 0.95, noise(vec2(s.x * 16.0, s.y * 0.7 + seg))) * smoothstep(1.2, 2.9, vW.y);
        }
        if (n.y > 0.5) alb *= 0.82 + 0.12 * noise(s * 3.0);
        // 区画のつなぎ目（目地）
        float joint = smoothstep(0.0, 0.004, jz) * smoothstep(0.0, 0.004, 1.0 - jz);
        alb *= mix(0.55, 1.0, smoothstep(0.0, 0.012, jz) * smoothstep(0.0, 0.012, 1.0 - jz));
        // 叩く区画：ひび・しみ・刻印と、チョーク
        bool region = n.x > 0.5 && vW.x < ${(WALL_X + 0.05).toFixed(2)} && vW.z > ${REGION.z0.toFixed(1)} && vW.z < ${REGION.z1.toFixed(1)} && vW.y > ${REGION.y0.toFixed(2)} && vW.y < ${REGION.y1.toFixed(2)};
        vec2 ruv = vec2((1.0 - vW.z) / 2.0, (vW.y - ${REGION.y0.toFixed(2)}) / ${(REGION.y1 - REGION.y0).toFixed(2)});
        if (region) { vec4 d = texture2D(tDetail, ruv); alb = mix(alb, d.rgb, d.a); }
        bool sp = n.x > 0.5 && vW.x < ${(WALL_X + 0.05).toFixed(2)} && abs(vW.z - (${SPALL.z.toFixed(2)})) < ${SR.toFixed(2)} && abs(vW.y - ${SPALL.y.toFixed(2)}) < ${SR.toFixed(2)} && vW.y < ${(HH - HAUNCH).toFixed(2)};
        if (sp) { vec2 suv = vec2((${(SPALL.z + SR).toFixed(2)} - vW.z) / ${(2 * SR).toFixed(2)}, (vW.y - ${(SPALL.y - SR).toFixed(2)}) / ${(2 * SR).toFixed(2)}); vec4 d = texture2D(tSpall, suv); alb = mix(alb, d.rgb, d.a); }
        if (region) { vec4 ch = texture2D(tChalk, ruv); float grain = smoothstep(0.25, 0.6, noise(s * 260.0) + 0.25); alb = mix(alb, vec3(0.93, 0.92, 0.88), ch.a * grain); }

        // でこぼこ（斜めの光で肌理が出る）
        vec2 e = vec2(0.004, 0.0);
        float h0 = hgt(s), hx = hgt(s + e.xy), hy = hgt(s + e.yx);
        vec3 tA = abs(n.x) > 0.5 ? vec3(0, 0, 1) : vec3(0, 0, 1), tB = abs(n.x) > 0.5 ? vec3(0, 1, 0) : vec3(1, 0, 0);
        vec3 nb = normalize(n - (tA * (hx - h0) + tB * (hy - h0)) * 2.2 * joint);
        // 光：壁をなめる作業灯＋投光器＋出口からの光
        vec3 L = uLight - vW; float dl = length(L); L /= dl;
        float diff = max(dot(nb, L), 0.0) / (1.0 + 0.1 * dl * dl);
        vec3 L2 = uLight2 - vW; float d2 = length(L2); L2 /= d2;
        float diff2 = max(dot(nb, L2), 0.0) / (1.0 + 0.012 * d2 * d2);
        float endGlow = exp((vW.z - ${Z_FAR.toFixed(1)}) * -0.09) * (0.6 + 0.4 * max(nb.z, 0.0));
        float amb = 0.3 + 0.08 * n.y;
        vec3 lit = alb * (amb + 2.1 * diff + uFlood * 1.6 * diff2) + alb * endGlow * 1.4;
        lit *= mix(0.25, 1.0, joint);

        // 叩いた所：広がる輪と、当たった点
        if (n.x > 0.5) {
          float rip = 0.0, hit = 0.0;
          for (int i = 0; i < 8; i++) {
            vec4 tp = uTaps[i]; float age = uTime - tp.z;
            if (age < 0.0 || age > 1.4) continue;
            vec2 d = vec2(vW.z - tp.x, vW.y - tp.y); float dist = length(d), ang = atan(d.y, d.x);
            float R = age * mix(0.95, 0.5, tp.w) * (1.0 + tp.w * 0.14 * sin(ang * 5.0 + age * 18.0));
            rip += exp(-pow((dist - R) / mix(0.01, 0.02, tp.w), 2.0)) * exp(-age * mix(6.5, 2.4, tp.w));
            hit += exp(-dist * dist / 0.0006) * exp(-age * 7.0);
          }
          lit *= 1.0 - 0.28 * clamp(rip, 0.0, 1.0);
          lit *= 1.0 - 0.45 * clamp(hit, 0.0, 1.0);
        }

        // 透かし：上から下へ走査して、壁の中（鉄筋と空洞）を見せる
        if (region && uXray > 0.0) {
          float front = 1.0 - uXray * 1.15;
          float on = smoothstep(front + 0.004, front - 0.004, 1.0 - ruv.y);
          float rbz = abs(fract((vW.z + 1.0) / 0.15) - 0.5) * 0.15, rby = abs(fract(vW.y / 0.2) - 0.5) * 0.2;
          float rebar = max(smoothstep(0.009, 0.004, rbz), smoothstep(0.009, 0.004, rby));
          vec3 xr = vec3(0.075, 0.078, 0.082) + 0.035 * fbm(s * 7.0) + rebar * vec3(0.62);
          for (int i = 0; i < 3; i++) {
            vec4 v = uVoids[i]; vec2 d = vec2(vW.z - v.x, vW.y - v.y); float dist = length(d), th = atan(d.y, d.x);
            float re = v.z * (1.0 + 0.22 * sin(3.0 * th + v.w) + 0.1 * sin(5.0 * th + 2.0 * v.w));
            float inside = smoothstep(re + 0.006, re - 0.006, dist);
            float rim = exp(-pow((dist - re) / 0.01, 2.0));
            xr = mix(xr, vec3(0.92, 0.92, 0.9) * (0.75 + 0.25 * fbm(s * 22.0 + float(i))), inside) + rim * 0.5;
          }
          vec4 ch = texture2D(tChalk, ruv); xr = mix(xr, vec3(0.98), ch.a * 0.7);
          float scan = exp(-pow(((1.0 - ruv.y) - front) / 0.006, 2.0));
          lit = mix(lit, xr, on) + scan * vec3(1.0) * step(uXray, 0.999);
        }

        // 奥ほど、明るいもやに溶ける
        float dc = length(uCam - vW);
        lit = mix(lit, vec3(0.78, 0.77, 0.74), (1.0 - exp(-dc * 0.022)) * 0.85);
        gl_FragColor = vec4(pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
      }`,
  });
}

// 断面（内側に面が向く）を z 方向に伸ばした、トンネルの内側
function tunnelGeometry() {
  const h = HAUNCH, X = B / 2;
  const prof = [[-X + h, 0], [X - h, 0], [X, h], [X, HH - h], [X - h, HH], [-X + h, HH], [-X, HH - h], [-X, h]];
  const pos = [], nor = [];
  for (let i = 0; i < prof.length; i++) {
    const [xi, yi] = prof[i], [xj, yj] = prof[(i + 1) % prof.length];
    const dx = xj - xi, dy = yj - yi, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    const A = [xi, yi, Z_NEAR], Bv = [xj, yj, Z_NEAR], C = [xj, yj, Z_FAR], D = [xi, yi, Z_FAR];
    for (const p of [A, Bv, C, A, C, D]) { pos.push(...p); nor.push(nx, ny, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export function createTunnel() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c9c6bf');
  const chalk = createChalk(), spall = createSpall();
  const mat = tunnelMaterial(detailCanvas(), chalk.tex, spall.tex);
  scene.add(new THREE.Mesh(tunnelGeometry(), mat));
  // 出口：まぶしい白
  const exit = new THREE.Mesh(new THREE.PlaneGeometry(B, HH).translate(0, HH / 2, 0), new THREE.MeshBasicMaterial({ color: '#fbfaf6' }));
  exit.position.z = Z_FAR + 0.02; scene.add(exit);

  // 落ちるかたまり
  const shape = new THREE.Shape(CHUNK.map(([z, y]) => new THREE.Vector2(-(z - SPALL.z), y - SPALL.y)));
  const chunkGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 1 }).translate(0, 0, -0.07);
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a877f', 1.4));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(1, 3, 2); scene.add(sun);
  const chunk = new THREE.Mesh(chunkGeo, new THREE.MeshLambertMaterial({ color: '#8f8c85' }));
  chunk.visible = false; scene.add(chunk);

  // ほこり：叩いた所の粉と、かたまりが落ちたときの土ぼこり（1つの式で全部動かす）
  const N_TAP = 8 * 10, N_FALL = 90, N = N_TAP + N_FALL;
  const dustGeo = new THREE.BufferGeometry(); const dustPos = new Float32Array(N * 3); const dustA = new Float32Array(N);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3)); dustGeo.setAttribute('alpha', new THREE.BufferAttribute(dustA, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uScale: { value: 300 } },
    vertexShader: /* glsl */`attribute float alpha; varying float vA; uniform float uScale;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = alpha; gl_PointSize = uScale * 0.012 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`varying float vA; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(0.86, 0.85, 0.82, vA * smoothstep(0.5, 0.1, d)); }`,
  });
  const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; scene.add(dust);
  const seeds = Array.from({ length: N }, (_, i) => { const r = mulberry32(i * 7919 + 3); return [r(), r(), r(), r()]; });

  const o = new THREE.Object3D();
  // s：{ taps: [{z,y,at,h}], xray, flood, cam, spallP, fallAt }
  function update(t, s) {
    mat.uniforms.uTime.value = t; mat.uniforms.uXray.value = s.xray; mat.uniforms.uFlood.value = s.flood; mat.uniforms.uCam.value.copy(s.cam);
    const last = s.taps.slice(-8);
    mat.uniforms.uTaps.value.forEach((v, i) => { const tp = last[i]; if (tp) v.set(tp.z, tp.y, tp.at, tp.h); else v.set(0, 0, -99, 0); });
    // 叩いた所の粉
    for (let i = 0; i < N_TAP; i++) {
      const tp = last[Math.floor(i / 10)], sd = seeds[i];
      let a = 0;
      if (tp) {
        const age = t - tp.at;
        if (age >= 0 && age < 1.2) {
          const sp = 0.25 + sd[0] * 0.5, ang = sd[1] * Math.PI * 2;
          dustPos[i * 3] = WALL_X + 0.02 + age * sp * 0.6 * (0.4 + sd[2]);
          dustPos[i * 3 + 1] = tp.y + Math.sin(ang) * age * sp * 0.4 - 0.5 * 1.6 * age * age;
          dustPos[i * 3 + 2] = tp.z + Math.cos(ang) * age * sp * 0.4;
          a = (1 - age / 1.2) * (0.35 + 0.5 * tp.h) * (sd[3] > 0.3 ? 1 : 0);
        }
      }
      dustA[i] = a;
    }
    // かたまり
    const fa = t - s.fallAt;
    chunk.visible = fa >= 0;
    let land = { x: WALL_X + 0.6, z: SPALL.z + 0.15 };
    if (fa >= 0) {
      const y0 = SPALL.y, tHit = Math.sqrt((2 * (y0 - 0.06)) / 9.8);
      if (fa < tHit) {
        o.position.set(WALL_X + 0.001 + fa * 0.85, y0 - 0.5 * 9.8 * fa * fa, SPALL.z + fa * 0.2);
        o.rotation.set(fa * 2.2, -Math.PI / 2 + fa * 0.6, fa * 3.1);
      } else {
        const b = fa - tHit, bt = 0.32, k = Math.min(b / bt, 1);
        const hx = WALL_X + 0.001 + tHit * 0.85, hz = SPALL.z + tHit * 0.2;
        land = { x: hx + 0.18, z: hz + 0.06 };
        o.position.set(hx + 0.18 * k, 0.06 + (b < bt ? 0.12 * Math.sin(Math.PI * k) : 0), hz + 0.06 * k);
        const r0 = [tHit * 2.2, -Math.PI / 2 + tHit * 0.6, tHit * 3.1], r1 = [-Math.PI / 2, 0.4, 0];
        const e = smooth(0, 1, k);
        o.rotation.set(r0[0] + (r1[0] - r0[0]) * e, r0[1] + (r1[1] - r0[1]) * e, r0[2] + (r1[2] - r0[2]) * e);
      }
      o.updateMatrix(); chunk.matrix.copy(o.matrix); chunk.matrixAutoUpdate = false;
    }
    // 落ちたときの土ぼこり（落ちる途中のかけらも）
    const yHit = Math.sqrt((2 * (SPALL.y - 0.06)) / 9.8);
    for (let j = 0; j < N_FALL; j++) {
      const i = N_TAP + j, sd = seeds[i]; let a = 0;
      const age = fa - (j < 30 ? 0 : yHit);
      if (fa >= 0 && age >= 0 && age < 2.6) {
        if (j < 30) {   // 穴からこぼれる粉
          dustPos[i * 3] = WALL_X + 0.05 + sd[0] * 0.1 + age * 0.1; dustPos[i * 3 + 1] = SPALL.y - 0.5 * 9.8 * 0.35 * age * age - sd[1] * 0.1; dustPos[i * 3 + 2] = SPALL.z + (sd[2] - 0.5) * 0.4;
          a = dustPos[i * 3 + 1] > 0.05 ? 0.7 * (1 - age / 2.6) : 0;
        } else {        // 床で舞いあがる
          const ang = sd[0] * Math.PI * 2, sp = 0.4 + sd[1] * 0.9, e = 1 - Math.exp(-age * 2.2);
          dustPos[i * 3] = land.x + Math.cos(ang) * sp * e * 0.8; dustPos[i * 3 + 1] = 0.03 + e * (0.15 + sd[2] * 0.6) + age * 0.05; dustPos[i * 3 + 2] = land.z + Math.sin(ang) * sp * e * 0.8;
          a = 0.55 * (1 - age / 2.6) * (sd[3] > 0.2 ? 1 : 0);
        }
      }
      dustA[i] = a;
    }
    dustGeo.attributes.position.needsUpdate = true; dustGeo.attributes.alpha.needsUpdate = true;
    spall.draw(s.spallP, fa >= 0);
  }
  return { scene, update, chalk, setDustScale: (v) => { dustMat.uniforms.uScale.value = v; } };
}
