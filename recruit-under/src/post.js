import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RISO } from '../../recruit-concrete/src/looks.js';

// 試作D の仕上げ：リソグラフ（ピンクと青の2色刷り）＋ 穴をのぞく「ルーペ」。
// ルーペは別のカメラで穴の中を寄りで撮り、画面の丸い窓に差し込んでから、まとめて網点で刷る。
const srgb = (hex) => { const n = parseInt(hex.slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };

export function createPost(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());
  const loupeRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 4 });
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, tLoupe: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 },
      uLoupe: { value: new THREE.Vector4(0, 0, 0, 0) },   // 中心x, 中心y（下から）, 半径（画素）, 出ているか
      uPaper: { value: srgb(RISO.paper) }, uPink: { value: srgb(RISO.pink) }, uBlue: { value: srgb(RISO.blue) },
    },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform sampler2D tLoupe; uniform vec2 uRes; uniform float uPx; uniform vec4 uLoupe;
      uniform vec3 uPaper; uniform vec3 uPink; uniform vec3 uBlue;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      // 画面の色：ルーペの窓の中はルーペのカメラの絵（こちらは線形なので sRGB に直す）
      vec3 colorAt(vec2 uv) {
        vec2 fc = uv * uRes;
        if (uLoupe.w > 0.5) {
          vec2 d = fc - uLoupe.xy;
          if (length(d) < uLoupe.z) return toSRGB(texture2D(tLoupe, d / (2.0 * uLoupe.z) + 0.5).rgb);
        }
        return texture2D(tDiffuse, uv).rgb;
      }
      vec2 inks(vec2 uv) {
        vec3 t = colorAt(uv) / uPaper;
        float b = clamp(1.0 - t.r, 0.0, 1.0);
        float a = clamp((1.0 - t.g / max(1.0 - 0.494 * b, 0.05)) / 0.696, 0.0, 1.0);
        return vec2(a, b);
      }
      float dots(vec2 p, float ang, float cell, float v) {
        float cs = cos(ang), sn = sin(ang);
        vec2 q = mat2(cs, -sn, sn, cs) * p / cell;
        vec2 f = fract(q) - 0.5;
        float r = sqrt(max(v - 0.035, 0.0) / 0.965) * 0.72;
        float aa = 0.9 / cell;
        return 1.0 - smoothstep(r - aa, r + aa, length(f));
      }
      void main() {
        vec2 px = gl_FragCoord.xy / uPx;
        vec2 mis = vec2(1.4, -1.0) * uPx / uRes;
        float a = inks(vUv).x, b = inks(vUv + mis).y;
        float cell = 4.0;
        float inkA = a > 0.92 ? 1.0 : dots(px, 0.26, cell, a);
        float inkB = b > 0.92 ? 1.0 : dots(px, 1.31, cell, b);
        // ルーペのふち：ピンクの太い輪と、少しずれた青の輪
        if (uLoupe.w > 0.5) {
          float d = length(gl_FragCoord.xy - uLoupe.xy) - uLoupe.z;
          float dB = length(gl_FragCoord.xy - uLoupe.xy - vec2(2.0, -2.0) * uPx) - uLoupe.z;
          inkA = max(inkA, 1.0 - smoothstep(2.5 * uPx, 3.5 * uPx, abs(d - 1.5 * uPx)));
          inkB = max(inkB, (1.0 - smoothstep(0.6 * uPx, 1.4 * uPx, abs(dB - 5.0 * uPx))));
        }
        float blot = 0.82 + 0.18 * noise(px / 60.0);
        float speck = step(0.06, hash(floor(px)));
        inkA *= blot * speck; inkB *= (0.8 + 0.2 * noise(px / 47.0 + 13.0)) * speck;
        vec3 tA = min(uPink / uPaper, 1.0), tB = min(uBlue / uPaper, 1.0);
        vec3 col = uPaper * (1.0 - inkA * (1.0 - tA)) * (1.0 - inkB * (1.0 - tB));
        col *= 0.97 + 0.03 * noise(px * 0.7) + 0.02 * (hash(px) - 0.5);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  composer.addPass(pass);
  const size = new THREE.Vector2();
  let dpr = 1;
  renderer.shadowMap.autoUpdate = false;

  function setSize(w, h, d) {
    dpr = d; composer.setPixelRatio(d); composer.setSize(w, h);
    renderer.getDrawingBufferSize(size);
    pass.uniforms.uRes.value.copy(size); pass.uniforms.uPx.value = d;
  }
  // loupe：{ on, cam, x, y, r }（x, y は画面の CSS 画素、上から）
  function render(loupe) {
    renderer.shadowMap.needsUpdate = true;
    if (loupe?.on) {
      const n = Math.min(1024, Math.round(loupe.r * 2 * dpr));
      if (loupeRT.width !== n) loupeRT.setSize(n, n);
      loupe.before?.();
      renderer.setRenderTarget(loupeRT); renderer.render(scene, loupe.cam); renderer.setRenderTarget(null);
      loupe.after?.();
      pass.uniforms.tLoupe.value = loupeRT.texture;
      pass.uniforms.uLoupe.value.set(loupe.x * dpr, size.y - loupe.y * dpr, loupe.r * dpr, 1);
    } else pass.uniforms.uLoupe.value.w = 0;
    composer.render();
  }
  return { setSize, render };
}
