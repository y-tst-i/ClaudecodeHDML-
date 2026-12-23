import '../../recruit/src/fonts.css';
import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createCity, PLACES, UNLIT, smooth, clamp01 } from './city.js';
import * as A from '../../recruit/src/audio.js';

// サンプルB「一本の線」：眠っている夜の大都市に、指で電線を引いて灯りを届ける。
// 3か所に届くと、街じゅうが地平線まで一斉に灯る。絵は t と「引いた線」だけで決まる。

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const params = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer: coarse)').matches;
const MAXLEN = 12;                       // 電線1本の長さ（m）。1本では目的地に届かない

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
let dpr = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr);
$('stage').appendChild(renderer.domElement);
const city = createCity();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 2000);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(city.scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.4, 0.88);
composer.addPass(bloom);
composer.addPass(new OutputPass());
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth / 2, innerHeight / 2);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------- カメラ：地面の円（半径 R）が画面に収まる距離に置く ----------
const POSES = {
  intro: { x: 0, z: 0, R: 30, pitch: 1.12, yaw: 0.55, fog: 30 },
  play: { x: 1, z: 2, R: 17.5, pitch: 1.04, yaw: 0.55, fog: 17.5 },
  // 最後は街の中から：どの画面でも同じ距離（D）に置き、地平線と空を入れる
  finale: { x: 0, z: 0, R: 24, D: 36, pitch: 0.2, yaw: 1.25, y: 2.2, fog: 40 },
};
const cam = { from: POSES.intro, to: POSES.intro, t0: -10, dur: 1 };
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
function camTo(name, dur = 2.2) { cam.from = poseNow(); cam.to = POSES[name]; cam.t0 = t; cam.dur = dur; cam.name = name; }
function poseNow() {
  const k = ease(clamp01((t - cam.t0) / cam.dur)), a = cam.from, b = cam.to, o = {};
  for (const key of ['x', 'z', 'R', 'pitch', 'yaw', 'y', 'fog']) o[key] = (a[key] ?? 0) + ((b[key] ?? 0) - (a[key] ?? 0)) * k;
  o.dist = distOf(a) + (distOf(b) - distOf(a)) * k;
  return o;
}
// 地面の円（半径 R）が画面に収まる距離。D があればそれを使う
function distOf(p) {
  if (p.D) return p.D;
  const vf = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
  return p.R / Math.sin(Math.min(vf, hf) / 2);
}
function updateCamera() {
  const p = poseNow();
  let yaw = p.yaw;
  if (cam.name === undefined) yaw += t * 0.03;                 // はじめの画面：ゆっくり回る
  if (cam.name === 'finale') yaw += Math.max(0, t - cam.t0 - cam.dur) * 0.025;
  const dist = p.dist;
  camera.position.set(p.x + Math.sin(yaw) * Math.cos(p.pitch) * dist, Math.sin(p.pitch) * dist, p.z + Math.cos(yaw) * Math.cos(p.pitch) * dist);
  camera.lookAt(p.x, p.y, p.z);
}

// ---------- 状態 ----------
let t = 0;
const app = { mode: 'intro', drawing: null, lines: 0, total: 0, reached: 0, finaleAt: Infinity, endAt: Infinity, popAt: 0, popN: 0, lastLit: 0, tickAt: 0 };
const queue = []; const later = (d, fn) => queue.push({ at: t + d, fn });
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* 震えない端末 */ } };

// ---------- 画面の文字 ----------
const toScreen = (v) => { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, z: p.z }; };
const ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), 0);
function groundAt(cx, cy) {
  ray.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
  return p && [p.x, p.z];
}
function lines(el, text) { el.replaceChildren(...String(text).split('\n').map((l, i) => { const s = document.createElement('span'); s.className = 'ln'; s.style.setProperty('--i', i); s.textContent = l; return s; })); }
function show(id) { for (const el of document.querySelectorAll('.panel')) el.classList.toggle('on', el.id === id); }
let toastTimer = 0;
function toast(text, sec = 3.6) {
  const el = $('toast'); lines(el, text); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), sec * 1000);
}
// 目的地の名札：塔の上に小さく
const tags = PLACES.map((p) => { const el = document.createElement('div'); el.className = 'tag'; el.innerHTML = '<i></i><span></span>'; el.querySelector('span').textContent = p.name; $('ui').appendChild(el); return el; });
function updateTags() {
  city.places.forEach((p, k) => {
    const s = toScreen(V(p.x, 4.2, p.z)), el = tags[k];
    el.style.transform = `translate(${s.x}px, ${s.y}px)`;
    el.classList.toggle('on', app.mode === 'play');
    el.classList.toggle('done', p.at <= t);
  });
  const h = $('hint'), s = toScreen(V(0, 1.6, 0));
  h.style.transform = `translate(${s.x}px, ${s.y}px)`;
  h.classList.toggle('on', app.mode === 'play' && app.lines === 0 && !app.drawing && t - cam.t0 > 1.6);
  $('status').replaceChildren(...city.places.map((p) => { const e = document.createElement('span'); e.textContent = p.name; e.className = p.at <= t ? 'done' : ''; return e; }));
}

// ---------- 流れ ----------
lines($('introTitle'), 'この街は、\nまだ眠っている。');
function start(sound) {
  A.initAudio(sound); updateSound();
  show(null); app.mode = 'play'; camTo('play', 2.6); A.setLayer(0);
  later(2.4, () => toast('駅から指で電線を引いて、\n病院・学校・港に灯りを届けてください。', 4.6));
}
$('startSound').onclick = () => start(true);
$('startMute').onclick = () => start(false);
function updateSound() { $('sound').textContent = A.soundOn() ? '音あり' : '音なし'; }
$('sound').onclick = () => { if (A.audioInfo().state === 'none') A.initAudio(true); else A.setSound(!A.soundOn()); updateSound(); };
$('again').onclick = () => location.reload();
updateSound();

function checkPlaces() {
  for (const p of city.places) {
    if (p.at !== Infinity || city.litAt(p.x, p.z) > t) continue;
    p.at = t; app.reached++;
    A.chime(app.reached + 2); buzz(30); toast(p.line);
    if (app.reached === PLACES.length) { app.finaleAt = t + 2.2; }
  }
}
function finale() {
  app.mode = 'finale'; app.drawing = null; city.setDraft(null);
  city.finale(t + 0.4, 8);
  camTo('finale', 9);
  A.setLayer(2); A.fanfare(); buzz(60);
  app.endAt = t + 7.5;
}
function end() {
  app.mode = 'end';
  $('stLines').textContent = `${app.lines}本・${Math.round(app.total)}m`;
  $('stLit').textContent = `${city.total.toLocaleString('ja-JP')}棟`;
  lines($('endTitle'), '見えないところで、\nまちの明日をつくる。');
  show('end');
}

// ---------- 操作：指で電線を引く ----------
const el = renderer.domElement;
function mark(x, y, cls = '') { const m = document.createElement('i'); m.className = `tap ${cls}`; m.style.left = `${x}px`; m.style.top = `${y}px`; document.body.appendChild(m); m.addEventListener('animationend', () => m.remove()); }
el.addEventListener('pointerdown', (e) => {
  if (app.mode !== 'play') return;
  el.setPointerCapture(e.pointerId);
  const g = groundAt(e.clientX, e.clientY); if (!g) return;
  if (city.litAt(g[0], g[1]) > t + 0.2) {
    mark(e.clientX, e.clientY, 'no'); A.tick(); buzz(8);
    toast('灯りのある所から、線を引いてください。', 2.4);
    return;
  }
  mark(e.clientX, e.clientY);
  app.drawing = { pts: [g], len: 0 }; A.chargeStart();
});
el.addEventListener('pointermove', (e) => {
  const d = app.drawing; if (!d) return;
  const g = groundAt(e.clientX, e.clientY); if (!g) return;
  const last = d.pts[d.pts.length - 1], step = Math.hypot(g[0] - last[0], g[1] - last[1]);
  if (step < 0.35) return;
  if (d.len + step > MAXLEN) { if (!d.full) { d.full = true; buzz(12); A.tick(); } return; }
  d.pts.push(g); d.len += step;
  city.setDraft(d.pts);
  if (t - app.tickAt > 0.09) { app.tickAt = t; A.tick(); }
});
const up = () => {
  const d = app.drawing; if (!d) return;
  app.drawing = null; A.chargeStop(); city.setDraft(null);
  if (d.len < 1.2) return;
  city.commit(d.pts, t);
  app.lines++; app.total += d.len;
  A.twang(app.lines); buzz(20);
};
el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

// ---------- 毎コマ ----------
let last = performance.now(), frames = 0, slow = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt;
  frames++; if (frames > 30 && frames < 150) { slow += dt > 1 / 28 ? 1 : 0; if (frames === 149 && slow > 60 && dpr > 1) { dpr = Math.max(1, dpr - 0.5); renderer.setPixelRatio(dpr); resize(); } }
  for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].at) queue.splice(i, 1)[0].fn();
  if (app.mode === 'play') checkPlaces();
  if (t >= app.finaleAt) { app.finaleAt = Infinity; finale(); }
  if (t >= app.endAt) { app.endAt = Infinity; end(); }
  // 灯っていく建物の数に合わせて、ポン（多いほど速く、上限あり）
  const n = city.litCount(t), gain = n - app.lastLit; app.lastLit = n;
  if (gain > 0 && t - app.popAt > (app.mode === 'finale' ? 0.07 : 0.11)) { app.popAt = t; A.pop(app.popN++ % 10); }
  $('count').textContent = n.toLocaleString('ja-JP');
  $('meter').style.setProperty('--k', app.drawing ? app.drawing.len / MAXLEN : 0);
  $('meter').classList.toggle('on', !!app.drawing);
  $('meterText').textContent = app.drawing ? `電線 ${app.drawing.len.toFixed(1)} / ${MAXLEN}m` : '';
  $('hud').classList.toggle('on', app.mode === 'play');
  const ratio = n / city.total;
  const pose = poseNow();
  city.update(t, smooth(0.05, 1, ratio), { x: pose.x, z: pose.z, R: pose.fog });
  bloom.strength = 0.6 + 0.5 * smooth(0.2, 1, ratio);
  updateCamera();
  updateTags();
  composer.render();
  requestAnimationFrame(frame);
}

// ---------- テスト・確認用 ----------
// ?at=play（遊ぶ画面から） / ?at=finale（3か所に届けた直後から）
function jump(key) {
  A.initAudio(false); updateSound(); show(null);
  if (key === 'play') { app.mode = 'play'; cam.from = cam.to = POSES.play; cam.name = 'play'; cam.t0 = -10; }
  if (key === 'finale' || key === 'end') {
    app.mode = 'play'; cam.from = cam.to = POSES.play; cam.name = 'play'; cam.t0 = -10;
    const route = [[[0, 0], [-6, -4.5], [-10.5, -6.5]], [[-10.5, -6.5], [-11.5, -8.5]], [[0, 0], [7, -3], [11, -4.5]], [[11, -4.5], [13.5, -5.5]], [[0, 0], [2, 7], [3, 11]], [[3, 11], [3.5, 14.5]]];
    for (const r of route) { city.commit(r, -30); app.lines++; app.total += city.lenOf(r); }
    if (key === 'end') city.places.forEach((p) => { p.at = -30; });
    if (key === 'end') { city.finale(-20); app.mode = 'finale'; cam.from = cam.to = POSES.finale; cam.name = 'finale'; cam.t0 = -40; cam.dur = 1; app.endAt = 0.5; }
  }
}
window.__app = {
  state: () => ({ t, mode: app.mode, lines: app.lines, reached: app.reached, lit: city.litCount(t), total: city.total, camSettled: t - cam.t0 > cam.dur + 0.2, audio: A.audioInfo() }),
  screenOf: (x, z) => toScreen(V(x, 0, z)),
  scene: city.scene,
};
show('intro');
if (params.get('at')) jump(params.get('at'));
requestAnimationFrame(frame);
