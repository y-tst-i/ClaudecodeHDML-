import * as THREE from 'three';

// アニメの背景風の材料：塗り分けの影（トゥーン）・水・空・湯けむり・光のにじみ。
// 線（輪郭）は main.js の OutlineEffect が引く。線を引かないものは noOutline() で外す。

export const PSCALE = { value: 400 };   // 点の大きさ：画面の高さ ÷ (2·tan(画角/2))。main.js が合わせる
export const AMB = { value: 0 };   // 場面の時間が止まっている間も進む時計（main.js が毎フレーム入れる）
export const noOutline = (m) => { m.userData.outlineParameters = { visible: false }; return m; };

// 影の段：暗い・中間・明るいの3段（アニメの影の塗り分け）
const grad = new THREE.DataTexture(new Uint8Array([96, 96, 96, 255, 178, 178, 178, 255, 255, 255, 255, 255]), 3, 1);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
export const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: grad, ...o });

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
