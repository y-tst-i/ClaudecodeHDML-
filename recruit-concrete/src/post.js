import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RISO } from './looks.js';

// 画面全体にかける仕上げ。
//   edges … 設計図：深さと面の向きの変わり目を線にして、紺の紙に白で描く。方眼を重ねる
//   riso  … リソグラフ：色をピンクと青のインクの濃さに分け、網点で刷る（版ズレ・インクむら・紙の目）
// どちらも時刻 t の純関数（紙の目・むらは画面の位置だけで決まる）。

// 仕上げのシェーダーは OutputPass の後（画面の色＝sRGB の値）で計算するので、色も sRGB の値のまま渡す
const srgb = (hex) => { const n = parseInt(hex.slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };

export function createPost(renderer, scene, camera, L) {
  if (!L.post) return null;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());
  const size = new THREE.Vector2();
  let normalTarget = null, pass, normalMat, hidden = [];

  if (L.post === 'edges') {
    normalTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    normalTarget.depthTexture = new THREE.DepthTexture(1, 1);
    normalMat = new THREE.MeshNormalMaterial();
    pass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null }, tNormal: { value: null }, tDepth: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uNear: { value: 0.1 }, uFar: { value: 200 },
        uLine: { value: srgb(L.edge) }, uBg: { value: srgb(L.bg) },
      },
      vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform sampler2D tNormal; uniform sampler2D tDepth;
        uniform vec2 uRes; uniform float uPx; uniform float uNear; uniform float uFar; uniform vec3 uLine; uniform vec3 uBg;
        varying vec2 vUv;
        float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec3 col = texture2D(tDiffuse, vUv).rgb;
          vec2 e = uPx / uRes;
          float d0 = lin(texture2D(tDepth, vUv).r);
          vec3 n0 = texture2D(tNormal, vUv).rgb;
          float edge = 0.0;
          for (int i = 0; i < 4; i++) {
            vec2 o = i == 0 ? vec2(e.x, 0.0) : (i == 1 ? vec2(-e.x, 0.0) : (i == 2 ? vec2(0.0, e.y) : vec2(0.0, -e.y)));
            float d = lin(texture2D(tDepth, vUv + o).r);
            vec3 n = texture2D(tNormal, vUv + o).rgb;
            edge = max(edge, smoothstep(0.012, 0.03, abs(d - d0) / min(d, d0)));
            edge = max(edge, smoothstep(0.18, 0.35, length(n - n0)));
          }
          // 製図用紙の方眼（8px と 40px）
          vec2 px = gl_FragCoord.xy / uPx;
          float g1 = 1.0 - smoothstep(0.0, 1.0, min(mod(px.x, 8.0), mod(px.y, 8.0)));
          float g2 = 1.0 - smoothstep(0.0, 1.0, min(mod(px.x, 40.0), mod(px.y, 40.0)));
          col = mix(col, uLine, g1 * 0.035 + g2 * 0.07);
          // 線：手描きのように、少しだけかすれる
          float k = edge * (0.82 + 0.18 * hash(floor(px / 2.0)));
          col = mix(col, uLine, k);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    // ShaderPass は入力を複製するとき描画先のテクスチャを落とすので、複製の後で入れる
    pass.uniforms.tNormal.value = normalTarget.texture; pass.uniforms.tDepth.value = normalTarget.depthTexture;
    composer.addPass(pass);
  }

  if (L.post === 'riso') {
    const c = srgb;
    pass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 },
        uPaper: { value: c(RISO.paper) }, uPink: { value: c(RISO.pink) }, uBlue: { value: c(RISO.blue) },
      },
      vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uPx; uniform vec3 uPaper; uniform vec3 uPink; uniform vec3 uBlue;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        // 色 → インクの濃さ（ピンク a・青 b）。赤の欠けは青インク、緑の欠けはピンク（と青）
        vec2 inks(vec2 uv) {
          vec3 t = texture2D(tDiffuse, uv).rgb / uPaper;
          float b = clamp(1.0 - t.r, 0.0, 1.0);
          float a = clamp((1.0 - t.g / max(1.0 - 0.494 * b, 0.05)) / 0.696, 0.0, 1.0);
          return vec2(a, b);
        }
        // 網点：角度を変えた格子のマス目の真ん中からの距離で、点の大きさを決める
        float dots(vec2 p, float ang, float cell, float v) {
          float cs = cos(ang), sn = sin(ang);
          vec2 q = mat2(cs, -sn, sn, cs) * p / cell;
          vec2 f = fract(q) - 0.5;
          float r = sqrt(max(v - 0.035, 0.0) / 0.965) * 0.72;   // ごく薄いところは刷らない
          float aa = 0.9 / cell;
          return 1.0 - smoothstep(r - aa, r + aa, length(f));
        }
        void main() {
          vec2 px = gl_FragCoord.xy / uPx;
          vec2 mis = vec2(1.4, -1.0) * uPx / uRes;            // 版ズレ（青の版が少しずれる）
          vec2 dA = inks(vUv), dB = inks(vUv + mis);
          float a = dA.x, b = dB.y;
          // 濃いところはベタに近づける
          float cell = 4.0;
          float inkA = a > 0.92 ? 1.0 : dots(px, 0.26, cell, a);
          float inkB = b > 0.92 ? 1.0 : dots(px, 1.31, cell, b);
          // インクのむら（大きいしみ）と、かすれ（細かい点）
          float blot = 0.82 + 0.18 * noise(px / 60.0);
          float speck = step(0.06, hash(floor(px)));
          inkA *= blot * speck; inkB *= (0.8 + 0.2 * noise(px / 47.0 + 13.0)) * speck;
          vec3 tA = min(uPink / uPaper, 1.0), tB = min(uBlue / uPaper, 1.0);
          vec3 col = uPaper * (1.0 - inkA * (1.0 - tA)) * (1.0 - inkB * (1.0 - tB));
          // 紙の目
          col *= 0.97 + 0.03 * noise(px * 0.7) + 0.02 * (hash(px) - 0.5);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    composer.addPass(pass);
  }

  function setSize(w, h, dpr) {
    composer.setPixelRatio(dpr); composer.setSize(w, h);
    renderer.getDrawingBufferSize(size);
    pass.uniforms.uRes.value.copy(size); pass.uniforms.uPx.value = dpr;
    if (normalTarget) { normalTarget.setSize(size.x, size.y); }
  }
  function render() {
    if (normalTarget) {
      // 面の向きと深さだけを描く（透明なもの・粒・線は描かない）
      hidden.length = 0;
      scene.traverseVisible((o) => { if (o.isSprite || o.isLine || o.isPoints || (o.material && o.material.transparent)) hidden.push(o); });
      for (const o of hidden) o.visible = false;
      const bg = scene.background; scene.background = null; scene.overrideMaterial = normalMat;
      renderer.setRenderTarget(normalTarget); renderer.setClearColor(0x8080ff, 1); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(null); scene.overrideMaterial = null; scene.background = bg;
      for (const o of hidden) o.visible = true;
      pass.uniforms.uNear.value = camera.near; pass.uniforms.uFar.value = camera.far;
    }
    composer.render();
  }
  return { setSize, render };
}
