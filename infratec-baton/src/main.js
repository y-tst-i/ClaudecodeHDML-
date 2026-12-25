import * as THREE from 'three';
import { createTown, smooth, clamp01, CROSS, PAL } from './town.js';
import { PSCALE } from './toon.js';
import { loadPaint } from './paint.js';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { audio } from './audio.js';
import logoUrl from './assets/logo.svg';

// 体験型サイト「バトン」 — はじめ「大雨の夜」
// 場面の絵は「場面が始まってからの時間」と、押したボタンなどの状態だけで決まる。

const $ = (id) => document.getElementById(id);
for (const img of document.querySelectorAll('img.logo')) img.src = logoUrl;

// ---------- 描画の準備 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
// アニメの背景風：輪郭線を引く
const outline = new OutlineEffect(renderer, { defaultThickness: 0.006, defaultColor: [0.14, 0.15, 0.2], defaultAlpha: 1 });
$('stage').appendChild(renderer.domElement);
const town = createTown(await loadPaint());
const cam = new THREE.PerspectiveCamera(32, 1, 1, 300);

function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(2, devicePixelRatio || 1);
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  cam.aspect = w / h; cam.updateProjectionMatrix();
  PSCALE.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
  town.sky.material.uniforms.uAspect.value = w / h;
}
addEventListener('resize', resize); resize();

// ---------- 状態 ----------
const q = new URLSearchParams(location.search);
const st = { phase: 'intro', start: performance.now() / 1000, yaw: 0, lastIdx: -1, fired: new Set() };
const now = () => performance.now() / 1000;
const local = () => now() - st.start;
function go(phase, skip = 0) { document.body.classList.remove('cont', 'relay'); $('cont').classList.remove('on'); st.phase = phase; st.start = now() - skip; st.lastIdx = -1; st.fired.clear(); document.body.dataset.phase = phase; }

// ---------- 大雨の夜：時間割（秒） ----------
const T = { rain: 0, rise: 3.2, crack: 7.0, fall: 8.8, flood: 9.7, split: 13.0, req: 16.0, baton: 18.6 };
const LINES = [
  [0.6, 'ある大雨の夜。', '温泉の町に、雨が降りつづいた。'],
  [3.6, '水路の水かさが、\n上がっていく。', '道路は、水路の上を渡っている。'],
  [T.crack, '道路の下には、\n古いボックスカルバート。', '道路の下で水を通す、箱の形のコンクリート製品。'],
  [T.fall + 0.25, 'こわれた。', '道路が落ちて、水があふれた。'],
  [T.split, '町が、東と西に\n分かれてしまった。', '通学路も、旅館への道も、通れない。'],
  [T.req, '「早く、\n元に戻してほしい。」', '町の役所から、依頼が届いた。', 'req'],
  [T.baton, 'この依頼を、\n6つの仕事でつなぐ。', '最初のバトンは、技術営業へ。', 'baton'],
];
const FLASH = [1.5, 4.7, T.fall];
const ease = (x) => 1 - (1 - clamp01(x)) ** 3;

function stormState(t) {
  const rain = smooth(0, 2.6, t) * (1 - 0.55 * smooth(T.split, T.req + 2, t));
  const level = smooth(T.rise, T.crack + 0.6, t) * (1 - 0.3 * smooth(T.fall + 1, T.fall + 3, t));
  return {
    night: smooth(0, 3.5, t), flash: 0, rain, level,
    crack: smooth(T.crack + 0.3, T.fall - 0.1, t),
    fall: t >= T.fall ? t - T.fall : -1,
    flood: t >= T.flood ? 0.4 + 4.4 * ease((t - T.flood) / 5) : 0,
    stopCars: t >= T.fall,
    pad: 0.06 * smooth(T.baton, T.baton + 2, t),
    baton: smooth(T.baton - 0.4, T.baton + 1.2, t),
  };
}
const INTRO = { night: 0, flash: 0, rain: 0, level: 0.08, crack: 0, fall: -1, flood: 0, stopCars: false, pad: 0.07, baton: 0 };

// ---------- カメラ ----------
const V = new THREE.Vector3(), TGT = new THREE.Vector3(), FWD = new THREE.Vector3();
function fitDist() {
  const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), a = cam.aspect;
  return a < 0.8 ? Math.max(5.6 / (tv * a), 8 / tv) : Math.max(10.5 / (tv * a), 7.6 / tv);
}
function camera(t, phase) {
  let yaw = 0.62 + Math.sin(t * 0.07) * 0.18, pitch = 0.86, dist = fitDist();
  TGT.set(0.4, -0.4, 0.3);
  if (phase === 'storm' || phase === 'next') {
    const k = phase === 'next' ? 1 : smooth(T.crack - 1.2, T.fall + 0.6, t), back = phase === 'next' ? 1 : smooth(T.split - 0.5, T.req + 1, t);
    yaw = THREE.MathUtils.lerp(0.62 + Math.sin(t * 0.07) * 0.18, 0.38, k);
    pitch = THREE.MathUtils.lerp(0.86, 0.6, k) + back * 0.12;
    dist *= THREE.MathUtils.lerp(1, 0.5, k) + back * 0.18;
    TGT.lerp(V.set(CROSS.x, -0.2, CROSS.z), k * (1 - back * 0.4));
  }
  yaw += st.yaw;
  cam.position.set(TGT.x + Math.sin(yaw) * Math.cos(pitch) * dist, TGT.y + Math.sin(pitch) * dist, TGT.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  // 道路が落ちた瞬間のゆれ
  if (phase === 'storm' && t > T.fall) { const k = Math.exp(-(t - T.fall) * 5) * 0.18; cam.position.x += Math.sin(t * 61) * k; cam.position.y += Math.sin(t * 47 + 1) * k; }
  cam.lookAt(TGT);
}

// ---------- 画面の文字 ----------
function showLine(i) {
  const say = $('say');
  if (i < 0) { say.classList.remove('on'); return; }
  const [, title, sub, cls] = LINES[i];
  say.classList.remove('on'); void say.offsetWidth;
  $('sayTitle').innerHTML = title.split('\n').map((l) => `<span>${l}</span>`).join('<br>'); $('saySub').innerHTML = `<span>${sub}</span>`; say.dataset.kind = cls ?? '';
  say.classList.add('on');
}

// ---------- ボタン ----------
function start(withSound) {
  if (withSound) audio.start(); else audio.mute(true);
  $('sound').textContent = withSound ? '音：あり' : '音：なし';
  go('storm');
}
$('startSound').onclick = () => start(true);
$('startMute').onclick = () => start(false);
$('sound').onclick = () => {
  if (!audio.on) { audio.start(); audio.mute(false); $('sound').textContent = '音：あり'; } else { audio.mute(true); $('sound').textContent = '音：なし'; }
};
$('take').onclick = () => { audio.baton(); go('next'); };
$('again').onclick = () => { go('storm'); };

// ドラッグで町を少しまわせる
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw: st.yaw }; });
addEventListener('pointermove', (e) => { if (drag) st.yaw = THREE.MathUtils.clamp(drag.yaw + (e.clientX - drag.x) * 0.004, -0.9, 0.9); });
addEventListener('pointerup', () => { drag = null; });

// ---------- 毎フレーム ----------
const BQ = new THREE.Quaternion(), BQ2 = new THREE.Quaternion(), E = new THREE.Euler();
function hoverBaton(s, t) {
  s.batonPos = new THREE.Vector3(CROSS.x, 2.2 + Math.sin(t * 1.6) * 0.15, CROSS.z);
  s.batonQuat = cam.quaternion.clone().multiply(BQ.setFromEuler(E.set(t * 1.2, 0, 0.22 + Math.sin(t * 0.9) * 0.08)));
  s.batonScale = 2.4;
}
function frame() {
  const clock = now(), t = local();
  let s = INTRO, flash = 0;
  if (st.phase === 'storm') {
    camera(t, 'storm');
    s = stormState(t); hoverBaton(s, t);
    // 文字
    let idx = -1; for (let i = 0; i < LINES.length; i++) if (t >= LINES[i][0]) idx = i;
    if (idx !== st.lastIdx) { st.lastIdx = idx; showLine(idx); if (LINES[idx]?.[3] === 'req') audio.ding(); }
    document.body.classList.toggle('relay', t >= T.baton);
    $('take').classList.toggle('on', t >= T.baton + 0.8);
    // 一度だけ鳴らす音
    const once = (k, at, fn) => { if (t >= at && !st.fired.has(k)) { st.fired.add(k); if (t - at < 0.5) fn(); } };
    FLASH.forEach((f, i) => once('th' + i, f, () => audio.thunder(i === 2 ? 0.05 : 0.35, i === 2 ? 0.6 : 1)));
    once('crack', T.crack + 0.3, () => audio.crack(7, T.fall - T.crack - 0.5));
    once('crash', T.fall, () => audio.crash());
    for (const f of FLASH) if (t > f) flash += Math.exp(-(t - f) * 7) * (0.7 + 0.3 * Math.sin((t - f) * 60));
    s.flash = clamp01(flash);
  } else if (st.phase === 'next') {
    const k = stormState(30); k.night = 1; k.flash = 0;
    s = { ...k, baton: 1 };
    // バトンが手前（カメラ）へ飛んでくる
    const e = ease(t / 1.1);
    camera(30, 'next');
    FWD.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const from = V.set(CROSS.x, 2.2, CROSS.z), to = TGT.copy(cam.position).addScaledVector(FWD, 4).add(new THREE.Vector3(0, -0.4, 0));
    s.batonPos = from.clone().lerp(to, e);
    const q0 = cam.quaternion.clone().multiply(BQ.setFromEuler(E.set(t * 1.2, 0, 0.22)));
    const q1 = cam.quaternion.clone().multiply(BQ2.setFromEuler(E.set(t * 1.2 + 2, 0, 0.5)));
    s.batonQuat = q0.slerp(q1, e);
    s.batonScale = 2.4 * (1 - e * 0.6);
    s.baton = 1 - smooth(1.0, 1.5, t);
    $('cont').classList.toggle('on', t > 1.2); document.body.classList.toggle('cont', t > 1.0);
  }
  if (st.phase === 'intro') camera(clock, 'intro');
  town.update(clock, s);
  audio.set(s);
  outline.render(town.scene, cam);
  requestAnimationFrame(frame);
}

// ---------- 撮影・確認用（?at=storm&skip=9 など） ----------
const at = q.get('at');
if (at === 'storm') go('storm', +(q.get('skip') ?? 0));
else if (at === 'next') go('next', +(q.get('skip') ?? 0));
else go('intro');
window.__app = { state: () => ({ phase: st.phase, t: local() }), info: renderer.info };
requestAnimationFrame(frame);
