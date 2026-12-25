import * as THREE from 'three';

// 採用サイトの質感：なめらかなグラデーションの上に、ごく細かい粒を薄くのせる。
// 粒は色の変わり目にだけ出る（真っ白な面は白いまま）。形のふちは粒で溶ける。
// 乱数は画面の位置だけで決まる（時間で揺れない）。粒の大きさは uGrain（画面の画素。main.js が 1 CSS 画素に合わせる）。

export const GRAIN = { value: 2 };
export const PSCALE = { value: 400 };   // 点の大きさ：画面の高さ ÷ (2·tan(画角/2))。main.js が合わせる
export const LIGHT = { value: new THREE.Vector3(-0.45, 0.8, 0.4).normalize() };

const COMMON = /* glsl */`
  uniform float uGrain;
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  // 粒の乱数：画素の位置から整数で混ぜる（小数の式だと、場所によって縞が出る）
  float ihash(vec2 c, uint k) {
    uvec2 q = uvec2(ivec2(c) + 4096);
    uint h = (q.x * 73856093u) ^ (q.y * 19349663u) ^ (k * 83492791u);
    h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16;
    return float(h) / 4294967295.0;
  }
  float grain() { return ihash(floor(gl_FragCoord.xy / uGrain), 0u); }
  float grain2(float k) { return ihash(floor(gl_FragCoord.xy / uGrain), uint(k)); }
  // 0〜1 の濃さ t を、a→b→c のなめらかなグラデーションで描く。濃さを粒の分だけ前後にずらして、色の変わり目をざらつかせる
  vec3 stipple3(vec3 a, vec3 b, vec3 c, float t) {
    t += (grain() - 0.5) * 0.26 * smoothstep(0.0, 0.12, t);
    t = clamp(t, 0.0, 1.0);
    return t < 0.5 ? mix(a, b, t * 2.0) : mix(b, c, t * 2.0 - 1.0);
  }
  vec3 toSRGB(vec3 c) { return pow(c, vec3(1.0 / 2.2)); }`;

const VERT = /* glsl */`
  varying vec3 vW; varying vec3 vN; varying vec2 vUv;
  void main() {
    vec4 p = vec4(position, 1.0); vec3 n = normal;
    #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
    #endif
    vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const col = (c) => new THREE.Color(c);

// 立体：明るい面は a、影は b→c。下にいくほど少し暗く（地面に近い所の陰）
// opts.dissolve：1 未満で粒で溶ける（出入りに使う）
export function solid(a, b, c, opts = {}) {
  return new THREE.ShaderMaterial({
    side: opts.side ?? THREE.FrontSide,
    uniforms: { uGrain: GRAIN, uLight: LIGHT, uA: { value: col(a) }, uB: { value: col(b) }, uC: { value: col(c) }, uAmb: { value: opts.amb ?? 0.18 }, uFloor: { value: opts.floor ?? -1.2 }, uShow: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uLight; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform float uAmb; uniform float uFloor; uniform float uShow;
      varying vec3 vW; varying vec3 vN;
      void main() {
        if (grain() > uShow) discard;
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float lit = clamp(dot(n, uLight), 0.0, 1.0);
        float t = 1.0 - clamp(uAmb + lit * 1.05, 0.0, 1.0);
        t += (1.0 - smoothstep(uFloor, uFloor + 1.4, vW.y)) * 0.28;
        gl_FragColor = vec4(toSRGB(stipple3(uA, uB, uC, t)), 1.0);
      }`,
  });
}

// 色の筒やリボン：長さ方向（uv.x）に a→b のグラデーション。両端は粒で溶けて消える。影の側は少し濃く
export function ribbon(a, b, opts = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uGrain: GRAIN, uLight: LIGHT, uA: { value: col(a) }, uB: { value: col(b) }, uFade: { value: new THREE.Vector2(opts.fadeIn ?? 0.25, opts.fadeOut ?? 0.3) }, uShow: { value: 1 }, uHead: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uLight; uniform vec3 uA; uniform vec3 uB; uniform vec2 uFade; uniform float uShow; uniform float uHead;
      varying vec3 vW; varying vec3 vN; varying vec2 vUv;
      void main() {
        float u = vUv.x;
        if (u > uHead) discard;
        float alpha = smoothstep(0.0, uFade.x, u) * (1.0 - smoothstep(1.0 - uFade.y, 1.0, u)) * uShow;
        float g = grain();
        if (g > alpha) discard;
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float lit = clamp(dot(n, uLight) * 0.5 + 0.5, 0.0, 1.0);
        vec3 c = mix(uA, uB, clamp(u + (grain2(7.0) - 0.5) * 0.3, 0.0, 1.0));
        c *= mix(0.8, 1.0, smoothstep(0.25, 0.75, lit + (grain2(3.0) - 0.5) * 0.3));
        gl_FragColor = vec4(toSRGB(c), 1.0);
      }`,
  });
}

// 水：流れる縞と、深さの色。r：流れの向き（ラジアン）
export function water(opts = {}) {
  return new THREE.ShaderMaterial({
    transparent: false,
    uniforms: { uGrain: GRAIN, uTime: { value: 0 }, uA: { value: col(opts.a ?? '#32B3DC') }, uB: { value: col(opts.b ?? '#9ad8ee') }, uC: { value: col(opts.c ?? '#ffffff') }, uFlow: { value: new THREE.Vector2(0, 1) }, uMask: { value: new THREE.Vector4(0, 0, 999, 0) }, uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uSpeed: { value: opts.speed ?? 0.6 } },
    vertexShader: VERT,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform vec2 uFlow; uniform vec4 uMask; uniform vec4 uHole; uniform float uSpeed;
      varying vec3 vW;
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        // マスク：中心 (x, z) から半径 uMask.z の円の中だけ（ふちはぎざぎざ、粒で溶ける）
        float d = length(vW.xz - uMask.xy);
        float edge = uMask.z * (0.85 + 0.25 * n2(vW.xz * 1.3 + 4.0));
        float m = 1.0 - smoothstep(edge - 0.35, edge, d);
        if (grain() > m) discard;
        if (vW.x > uHole.x && vW.x < uHole.z && vW.z > uHole.y && vW.z < uHole.w) discard;
        vec2 q = vec2(dot(vW.xz, vec2(uFlow.y, -uFlow.x)), dot(vW.xz, uFlow));
        float s = n2(vec2(q.x * 3.0, q.y * 0.9 - uTime * uSpeed * 1.6)) * 0.6 + n2(vec2(q.x * 7.0, q.y * 2.2 - uTime * uSpeed * 3.0)) * 0.4;
        float t = 0.18 + smoothstep(0.45, 0.85, s) * 0.62;
        gl_FragColor = vec4(toSRGB(stipple3(uA, uB, uC, t)), 1.0);
      }`,
  });
}

// 地面の上面：キャンバスに描いた明るさ（白＝そのまま、暗い＝陰）を、白→グレーの粒で描く
export function ground(tex, shade = '#c4c4bf', dark = '#8a8a85') {
  return new THREE.ShaderMaterial({
    uniforms: { uGrain: GRAIN, tMap: { value: tex }, uB: { value: col(shade) }, uC: { value: col(dark) }, uWet: { value: 0 } },
    vertexShader: VERT,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform sampler2D tMap; uniform vec3 uB; uniform vec3 uC; uniform float uWet;
      varying vec2 vUv;
      void main() {
        float l = texture2D(tMap, vUv).r;
        float t = (1.0 - l) * 1.25 + uWet * 0.06;
        gl_FragColor = vec4(toSRGB(stipple3(vec3(1.0), uB, uC, t)), 1.0);
      }`,
  });
}

// 湯気・土ぼこり：まるい雲を、粒の密度で描く
export function puff(color = '#c4c4bf') {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uGrain: GRAIN, uC: { value: col(color) }, uScale: PSCALE },
    vertexShader: /* glsl */`
      uniform float uScale; attribute float aSize; attribute float aAlpha; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aAlpha; gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uC; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.2, 1.0, d)) * vA;
        if (grain() > a) discard;
        gl_FragColor = vec4(toSRGB(uC), 1.0);
      }`,
  });
}
