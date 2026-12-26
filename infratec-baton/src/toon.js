import * as THREE from 'three';

// アニメの背景風の材料：塗り分けの影（トゥーン）・水・空・湯けむり・光のにじみ。
// 線（輪郭）は main.js の OutlineEffect が引く。線を引かないものは noOutline() で外す。

export const PSCALE = { value: 400 };   // 点の大きさ：画面の高さ ÷ (2·tan(画角/2))。main.js が合わせる
export const AMB = { value: 0 };   // 場面の時間が止まっている間も進む時計（main.js が毎フレーム入れる）
export const noOutline = (m) => { m.userData.outlineParameters = { visible: false }; return m; };

// 影の段：暗い・中間・明るいの3段（アニメの影の塗り分け）
const grad = new THREE.DataTexture(new Uint8Array([96, 96, 96, 255, 178, 178, 178, 255, 255, 255, 255, 255]), 3, 1);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
// 質感：色を見て、コンクリート・床・土・木などを塗り分ける（形の向きに合わせて貼るので、動く物でもずれない）
const KIND = { conc: 1, floor: 2, soil: 3, wood: 4, wall: 5, leaf: 6 };
const LOOKS = {
  conc: ['#d4d1c8', '#cfccc3', '#d6d2c8', '#dcd9d0', '#c9c6bd', '#d9d6cd', '#b9b8b3', '#cbc8bf', '#c4c1b8', '#d0cdc4', '#bdbab0', '#c4c8c6', '#d8cfbd'],
  floor: ['#c9d2d8', '#b9bfc4'], soil: ['#b98c60', '#a97c52', '#b5a98e', '#c9b78f'], wood: ['#b98d5a', '#8a6a4a'], wall: ['#eef2f4', '#e3e6e4'],
};
const BY = Object.fromEntries(Object.entries(LOOKS).flatMap(([k, l]) => l.map((c) => [c, k])));
// 光：部屋は大きな窓から差す光、町は流れる雲の影。useRig() のあとに作った材料に付く
const RIG = { none: { n: 0, u: {} }, room: { n: 1, u: {} }, town: { n: 2, u: { uCloud: { value: 0 }, uSkyT: AMB } } };
let rig = RIG.none; export const useRig = (k) => { rig = RIG[k]; }; export const CLOUD = RIG.town.u.uCloud;
const VARY = 'varying vec3 vGO; varying vec3 vGN; varying vec3 vGW;\n';
const PAINT = /* glsl */`
  #if KIND > 0
  {
    vec3 an = abs(vGN); vec2 q = an.y > an.x && an.y > an.z ? vGO.xz : (an.x > an.z ? vGO.zy : vGO.xy), fq = fwidth(q); float px = max(fq.x, fq.y);
    #if KIND == 1
      float b = gn(q * 1.5 + 3.0) * 0.6 + gn(q * 5.3) * 0.4; diffuseColor.rgb *= 0.9 + 0.15 * smoothstep(0.32, 0.66, b);
      float near = 1.0 - smoothstep(0.02, 0.05, px);   // 遠くの物には点を出さない（ちらつくため）
      if (near > 0.0) {
        vec2 p = q * 8.0, i = floor(p), f = fract(p); float h = gh(i);
        if (h > 0.6) { vec2 c = 0.25 + 0.5 * vec2(gh(i + 17.0), gh(i + 31.0)); float r = 0.045 + 0.1 * fract(h * 37.0), d = length(f - c), e = px * 8.0; diffuseColor.rgb *= 1.0 - 0.32 * near * (1.0 - smoothstep(r - e, r + e, d)); diffuseColor.rgb *= 1.0 + 0.1 * near * (1.0 - smoothstep(r - e, r + e, length(f - c + vec2(0.0, r * 0.9)))); }   // 気泡のあと
        diffuseColor.rgb *= 1.0 + 0.05 * near * (gh(floor(q * 70.0)) - 0.5);
      }
    #elif KIND == 2
      float b = gn(q * 0.55) * 0.6 + gn(q * 2.1) * 0.4; diffuseColor.rgb *= 0.93 + 0.11 * smoothstep(0.3, 0.7, b);
      diffuseColor.rgb *= 1.0 - 0.05 * smoothstep(0.72, 0.8, gn(vec2(q.x * 0.9 + q.y * 0.3, q.y * 9.0)));   // こすれたあと
    #elif KIND == 3
      diffuseColor.rgb *= 0.9 + 0.16 * smoothstep(0.35, 0.65, gn(vec2(q.x * 0.8, q.y * 5.0)) * 0.65 + gn(q * 7.0) * 0.35);
      diffuseColor.rgb *= 1.0 + 0.12 * (1.0 - smoothstep(0.01, 0.04, px)) * (gh(floor(q * 26.0)) - 0.5);
    #elif KIND == 4
      diffuseColor.rgb *= 0.9 + 0.18 * smoothstep(0.35, 0.65, gn(vec2(q.x * 1.4, q.y * 24.0)));
    #elif KIND == 5
      diffuseColor.rgb *= 0.965 + 0.06 * gn(q * 1.1);
    #elif KIND == 6
      float b = gn(vGO.xz * 9.0 + vGO.y * 6.0); diffuseColor.rgb *= (b > 0.58 ? 1.16 : b < 0.34 ? 0.86 : 1.0) * (0.8 + 0.28 * smoothstep(0.1, 0.62, vGO.y));   // 葉のかたまり：上は明るく、下は暗く
    #endif
  }
  #endif
  #if RIG == 1
    diffuseColor.rgb *= 0.78 + 0.22 * smoothstep(0.0, 1.3, max(vGW.y, vGW.z + 4.2));   // 床と壁の合わせ目は、少し暗い
  #endif`;
const LIGHTS = /* glsl */`
  #if RIG == 1
  {
    // 手前の高い窓から差す光。光の向き（room.js・pm.js の sun）にさかのぼって、窓の形を床・壁・物に映す
    vec2 w = vec2(vGW.x + 0.625 * vGW.z + 0.9, vGW.y - 1.125 * vGW.z), e = fwidth(w) + 0.02; float x = abs(fract(w.x / 3.6) - 0.5) * 3.6;
    float pane = (1.0 - smoothstep(1.3 - e.x, 1.3 + e.x, x)) * smoothstep(0.045 - e.x, 0.045 + e.x, x), v = w.y > 3.0 ? w.y - 9.6 : w.y;
    pane *= smoothstep(-4.3 - e.y, -4.3 + e.y, v) * (1.0 - smoothstep(0.3 - e.y, 0.3 + e.y, v)) * smoothstep(0.05 - e.y, 0.05 + e.y, abs(v + 2.0));
    reflectedLight.directDiffuse *= mix(vec3(0.66, 0.69, 0.76), vec3(1.16, 1.1, 1.0), pane);
  }
  #elif RIG == 2
    if (uCloud > 0.0) reflectedLight.directDiffuse *= 1.0 - 0.36 * uCloud * smoothstep(0.52, 0.57, gn(vGW.xz * 0.16 + vec2(uSkyT * 0.022, uSkyT * 0.009)));
  #endif`;
const HELP = /* glsl */`
  float gh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
  #if RIG == 2
    uniform float uCloud; uniform float uSkyT;
  #endif
`;
export function toon({ kind, ...o } = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: grad, ...o }), r = rig, k = KIND[kind ?? BY[o.color]] ?? 0; if (!k && !r.n) return m;
  m.defines = { ...m.defines, KIND: k, RIG: r.n };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, r.u);
    sh.vertexShader = VARY + sh.vertexShader.replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
      { mat4 gM = modelMatrix;
      #ifdef USE_INSTANCING
        gM = modelMatrix * instanceMatrix;
      #endif
      vGW = (gM * vec4(transformed, 1.0)).xyz; vGO = transformed * vec3(length(gM[0].xyz), length(gM[1].xyz), length(gM[2].xyz)); vGN = objectNormal; }`);
    sh.fragmentShader = VARY + sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HELP).replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LIGHTS);
  };
  return m;
}

const NOISE = /* glsl */`
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }`;

// 水：濃い青・明るい青・白い流れの3色を、流れる縞で塗り分ける。
// uMask：中心(x,z)と半径の円の中だけ（あふれた水）。uHole：四角い穴（こわれた所）。uLight：夜の暗さ（掛ける色）
export function water(opts = {}) {
  const c = (x) => new THREE.Color(x);
  return noOutline(new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uDeep: { value: c(opts.deep ?? '#1f86c9') }, uMid: { value: c(opts.mid ?? '#47b7ea') }, uFoam: { value: c(opts.foam ?? '#f4fbff') },
      uFlow: { value: new THREE.Vector2(0, 1) }, uMask: { value: new THREE.Vector4(0, 0, 999, 0) }, uHole: { value: new THREE.Vector4(0, 0, 0, 0) },
      uFront: { value: 999 }, uRoof: { value: new THREE.Vector2(0, 0) },   // 流れてくる水の先頭（z）と、道の下で暗くなる所（z の範囲）
      uSpeed: { value: opts.speed ?? 0.6 }, uLight: { value: new THREE.Color(1, 1, 1) }, uScale: { value: opts.scale ?? 1 },
    },
    vertexShader: /* glsl */`varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uFoam; uniform vec2 uFlow; uniform vec4 uMask; uniform vec4 uHole; uniform float uFront; uniform vec2 uRoof; uniform float uSpeed; uniform vec3 uLight; uniform float uScale;
      varying vec3 vW;
      void main() {
        float d = length(vW.xz - uMask.xy);
        float edge = uMask.z * (0.88 + 0.2 * n2(vW.xz * 1.1 + 4.0));
        if (d > edge) discard;
        if (vW.x > uHole.x && vW.x < uHole.z && vW.z > uHole.y && vW.z < uHole.w) discard;
        vec2 q = vec2(dot(vW.xz, vec2(uFlow.y, -uFlow.x)), dot(vW.xz, uFlow)) * uScale;
        float s = n2(vec2(q.x * 2.6, q.y * 0.7 - uTime * uSpeed * 1.4)) * 0.62 + n2(vec2(q.x * 6.0, q.y * 1.8 - uTime * uSpeed * 2.6)) * 0.38;
        vec3 col = s < 0.5 ? uDeep : (s < 0.68 ? uMid : uFoam);
        float fr = uFront + 0.5 * n2(vec2(vW.x * 2.2, uTime * 1.6)) - vW.z; if (fr < 0.0) discard; if (fr < 0.3 && uFront < 900.0) col = uFoam;
        if (vW.z > uRoof.x && vW.z < uRoof.y) col *= 0.5;
        // ふちの白い泡
        if (d > edge - 0.12 && uMask.z < 900.0) col = uFoam;
        gl_FragColor = vec4(col * uLight, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
}

// 背景の空：画面いっぱいの板。夕焼けと嵐の夜の絵を、同じ位置に重ねて uNight でまぜる（雲の形が同じなので二重に見えない）
export function skyPlane(paint) {
  const mat = noOutline(new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: {
      uNight: { value: 0 }, uDay: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 },
      tDusk: { value: paint.dusk }, tNight: { value: paint.storm }, uTexAspect: { value: paint.dusk.image.width / paint.dusk.image.height },
    },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uNight; uniform float uDay; uniform float uFlash; uniform float uTime; uniform float uAspect; uniform sampler2D tDusk; uniform sampler2D tNight; uniform float uTexAspect;
      varying vec2 vUv;
      void main() {
        // 画面をおおうように合わせる（はみ出しは切る）。ふちが出ない幅だけ、ゆっくり横に流す
        vec2 uv = (vUv - 0.5) * 0.96;
        if (uAspect > uTexAspect) uv.y *= uTexAspect / uAspect; else uv.x *= uAspect / uTexAspect;
        uv += vec2(0.5 + 0.019 * sin(uTime * 0.05), 0.5);
        vec3 dusk = texture2D(tDusk, uv).rgb;
        vec3 col = mix(dusk, texture2D(tNight, uv).rgb, uNight);
        if (uDay > 0.0) {
          // 朝：夕焼けの絵から雲の濃淡だけを取り出し、朝の空の色にのせる
          vec3 c = pow(dusk, vec3(1.0 / 2.2)), base = mix(vec3(0.97, 0.62, 0.46), vec3(0.32, 0.39, 0.67), smoothstep(0.05, 0.95, uv.y));
          float cloud = dot(c - base, vec3(0.45, 0.35, 0.20));
          vec3 day = mix(vec3(1.0, 0.93, 0.82), vec3(0.42, 0.68, 0.92), smoothstep(0.05, 0.85, uv.y)) + cloud * vec3(1.35, 1.1, 0.9);
          col = mix(col, pow(clamp(day, 0.0, 1.0), vec3(2.2)), uDay);
        }
        col = mix(col, vec3(0.72, 0.79, 1.0), uFlash * 0.75);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  m.frustumCulled = false; m.renderOrder = -1;
  return m;
}

// 湯けむり：ふちのはっきりした白い丸（アニメの湯気）
export function puff() {
  return noOutline(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: PSCALE, uLight: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: /* glsl */`
      uniform float uScale; attribute float aSize; attribute float aAlpha; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aAlpha; gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uLight; varying float vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float shade = step(0.25, c.y + c.x * 0.3);   // 下側に1段かげ
        vec3 col = mix(vec3(1.0), vec3(0.82, 0.85, 0.92), shade) * uLight;
        gl_FragColor = vec4(col, vA * 0.85);
        #include <colorspace_fragment>
      }`,
  }));
}

// 光のにじみ（街灯・窓・車のライトのまわり）
let glowTex = null;
export function glow(color, size) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(noOutline(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  s.scale.setScalar(size); return s;
}
