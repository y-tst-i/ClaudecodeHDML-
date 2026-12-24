import '../../recruit/src/fonts.css';
import './style.css';
import * as THREE from 'three';
import { createTown, TYPES, HW, HD, smooth, clamp01 } from './town.js';
import { createPost } from './post.js';
import * as A from '../../recruit/src/audio.js';

// 試作D「見えない街」：指でなぞった所だけ地面に穴があき、街の地下が見える。
// 6種類のコンクリート製品を見つけると、最後は穴が街全体に広がって、地下がぜんぶ見える。

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true });
let dpr = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
$('stage').appendChild(renderer.domElement);
const T = createTown(renderer);
const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 300);
const post = createPost(renderer, T.scene, camera);
const loupeCam = new THREE.PerspectiveCamera(34, 1, 0.5, 200);
const wide = () => innerWidth / innerHeight > 1.05;
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight, dpr); }
addEventListener('resize', resize); resize();

// ---------- 状態 ----------
let t = 0;
const R = () => (wide() ? 2.3 : 2.1);
const app = {
  mode: 'intro', openAt: Infinity, finAt: Infinity, user: false, drag: false,
  lx: 0, lz: 3.2, found: TYPES.map(() => Infinity), lastFind: 0, tag: null, countShown: -1,
};
const queue = []; const later = (d, fn) => queue.push({ at: t + d, fn });
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* 震えない端末 */ } };
// まだ起きていないこと（時刻 Infinity）は 0 のまま
const ease = (at, dur, x) => (at === Infinity ? 0 : smooth(at, at + dur, x));
const nFound = () => app.found.filter((f) => f < Infinity).length;
const TOTAL = T.counts.reduce((a, b) => a + b, 0) - 1 + T.tankModules;   // 貯留槽は箱の数で数える

// ---------- 文字 ----------
function lines(el, text) { el.replaceChildren(...String(text).split('\n').map((l, i) => { const s = document.createElement('span'); s.className = 'ln'; s.style.setProperty('--i', i); s.textContent = l; return s; })); }
function show(id) { for (const el of document.querySelectorAll('.panel')) el.classList.toggle('on', el.id === id); }
function say(title, sub = '') { const el = $('say'); lines($('sayTitle'), title); $('saySub').textContent = sub; el.classList.remove('on'); void el.offsetWidth; el.classList.toggle('on', !!title); }
lines($('introTitle'), 'あなたの街の下に、\nなにがある？');

// ---------- カメラ：街（ジオラマ）が画面に収まる距離 ----------
function updateCamera() {
  const f = ease(app.finAt, 6, t);
  const vf = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
  const dist = Math.max(8.9 / Math.tan(hf / 2), (wide() ? 14.2 : 13.4) / Math.tan(vf / 2)) * (1 - 0.08 * f);
  const pitch = THREE.MathUtils.degToRad(56 - 19 * f);
  const yaw = Math.sin(t * 0.11) * 0.035 + f * 0.42 + (app.mode === 'end' ? Math.sin((t - app.finAt) * 0.07) * 0.08 : 0);
  const ty = -0.6 - 1.9 * f;
  camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, 0.6 + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(0, ty, 0.6);
  const w = innerWidth, h = innerHeight, off = wide() ? [0.17, 0.0] : [0, 0.035];
  camera.setViewOffset(w, h, -off[0] * w, -off[1] * h, w, h);
}

// ---------- レンズ ----------
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
function aim(e) {
  // 指でなぞるときは、穴が指に隠れないよう少し上にずらす
  const lift = e.pointerType === 'touch' ? 72 : 0;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY - lift) / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (ray.ray.intersectPlane(ground, hit)) { app.lx = Math.max(-HW, Math.min(HW, hit.x)); app.lz = Math.max(-HD, Math.min(HD, hit.z)); }
}
function lensNow() {
  const r0 = R() * ease(app.openAt, 0.55, t);
  const grow = ease(app.finAt + 0.3, 3.9, t);
  const r = r0 + (34 - r0) * grow * grow;
  // 断面：ふだんは穴の中心で切る。見つけた直後は、その製品のまん中で切る（切り口が見える）
  const cutZ = r < 5 ? (app.tag ? app.tag.p.z + 0.01 : app.lz) : 1e4;
  return { x: app.lx, z: app.lz, r, cutZ, ghost: ease(app.finAt + 1.2, 2.2, t) };
}

// ---------- ルーペ：見つけた直後だけ出る、製品の寄り。穴に重ならないよう上（入らなければ下・横）に出す ----------
const v4 = new THREE.Vector3();
// 製品ごとの寄り：half＝写す範囲の半分の高さ、core＝まわりを残す半径、pitch＝見下ろす角度
const LOUPE_VIEW = [
  { half: 0.95, core: 1.3, pitch: 24 }, { half: 1.75, core: 0.9, pitch: 16 }, { half: 0.62, core: 1.0, pitch: 30 },
  { half: 1.3, core: 1.5, pitch: 22 }, { half: 1.7, core: 1.8, pitch: 30 }, { half: 1.25, core: 1.1, pitch: 18 },
];
function placeLoupe(lens) {
  if (app.mode !== 'explore' || !app.tag || lens.r < 0.6) return { on: false };
  const age = t - app.tag.at, k = smooth(0, 0.28, age) * (1 - smooth(3.3, 3.75, age));
  if (k < 0.02) return { on: false };
  const W = innerWidth, H = innerHeight, R0 = wide() ? 150 : 112, r = R0 * (0.6 + 0.4 * k);
  v3.set(lens.x, 0, lens.z).project(camera); v4.set(lens.x + lens.r, 0, lens.z).project(camera);
  const hx = ((v3.x + 1) / 2) * W, hy = ((1 - v3.y) / 2) * H, hr = Math.abs(v4.x - v3.x) / 2 * W;
  let x, y;
  const top = 64 + 88;   // 上に札が入るだけの余白
  if (wide()) { x = hx + hr + R0 + 32; y = hy - R0 * 0.35; if (x + R0 > W - 16) x = hx - hr - R0 - 32; }
  else { x = hx; y = hy - hr - R0 - 32; if (y - R0 < top) y = hy + hr + R0 + 32; }
  x = Math.max(R0 + 12, Math.min(W - R0 - 12, x)); y = Math.max(R0 + top, Math.min(H - R0 - 12, y));
  // ルーペのカメラ：見つけた製品を、長手の向きから少しずらして寄りで（切り口がこちらを向く）。ゆっくり回りこむ
  const p = app.tag.p, L = LOUPE_VIEW[app.tag.k];
  const pitch = THREE.MathUtils.degToRad(L.pitch), yaw = (p.axis === 'x' ? 1.3 : 0.42) - age * 0.06;
  const dist = L.half / Math.tan(THREE.MathUtils.degToRad(17)) * (1.12 - 0.12 * smooth(0, 1.2, age));
  loupeCam.position.set(p.x + Math.sin(yaw) * Math.cos(pitch) * dist, p.y + Math.sin(pitch) * dist, p.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  loupeCam.lookAt(p.x, p.y, p.z);
  // 断面：製品のまん中を、カメラに向いた面で切る
  const cut = new THREE.Vector3(Math.sin(yaw), Math.cos(yaw), 0); cut.z = cut.x * p.x + cut.y * p.z + 0.01;
  const core = new THREE.Vector4(p.x, p.y, p.z, L.core);
  return { on: true, cam: loupeCam, x, y, r, below: y > hy, before: () => T.loupe(true, cut, core), after: () => T.loupe(false) };
}

const stage = $('stage');
stage.addEventListener('pointerdown', (e) => {
  if (app.mode !== 'explore') return;
  app.drag = true; app.user = true; stage.setPointerCapture?.(e.pointerId); aim(e);
  if (nFound() >= 1) say('');
});
stage.addEventListener('pointermove', (e) => { if (app.mode !== 'explore') return; if (app.drag || e.pointerType === 'mouse') { app.user = true; aim(e); } });
const up = () => { app.drag = false; };
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);

// ---------- 見つける ----------
const tagEl = $('tag'), v3 = new THREE.Vector3();
function find(k, p) {
  app.found[k] = t; app.lastFind = t;
  const ty = TYPES[k];
  $('tagName').textContent = ty.name; $('tagLine').textContent = ty.line;
  app.tag = { p: Object.assign(p.clone(), { axis: p.axis }), k, at: t };
  tagEl.classList.remove('on'); void tagEl.offsetWidth; tagEl.classList.add('on');
  A.chime(k); buzz(30);
  updateTrack();
  if (nFound() === TYPES.length) later(2.6, finale);
}
function updateTrack() {
  const n = nFound();
  $('trackN').textContent = `${n} / ${TYPES.length}`;
  [...$('trackBar').children].forEach((el, i) => el.classList.toggle('done', i < n));
  $('more').classList.toggle('on', app.mode === 'explore' && (n >= 4 || t - app.openAt > 75) && n < TYPES.length);
}
function hintText() {
  const k = app.found.findIndex((f) => f === Infinity);
  return k < 0 ? '' : `ヒント：${TYPES[k].hint}`;
}

// ---------- 流れ ----------
function start(sound) {
  A.initAudio(sound); A.setLayer(1); $('sound').textContent = sound ? '音あり' : '音なし';
  app.mode = 'explore'; app.openAt = t; show(null);
  later(0.4, () => { $('track').classList.add('on'); updateTrack(); });
  $('hint').textContent = '地面をなぞると、地下がのぞける。見えない製品を6つ見つけて'; $('hint').classList.add('on'); app.intro = true;
}
function finale() {
  if (app.mode !== 'explore') return;
  app.mode = 'finale'; app.finAt = t; say(''); tagEl.classList.remove('on');
  $('track').classList.remove('on'); $('more').classList.remove('on'); $('hint').classList.remove('on');
  A.setLayer(2); A.rustle(); buzz([40, 60, 40]);
  later(1.2, () => say('街を、\nぜんぶめくる。'));
  later(4.0, () => { say(''); $('count').classList.add('on'); app.countAt = t; });
  later(7.6, end);
}
function end() {
  app.mode = 'end'; A.fanfare();
  $('count').classList.remove('on');
  lines($('endTitle'), `見えないところで、\n${TOTAL}個が\nはたらいている。`);
  const dl = $('tally'); dl.replaceChildren();
  TYPES.forEach((ty, k) => {
    const dt = document.createElement('dt'); dt.textContent = ty.name;
    const dd = document.createElement('dd'); dd.textContent = ty.key === 'tank' ? `1基（${T.tankModules}ブロック）` : `${T.counts[k]}${ty.unit}`;
    dl.append(dt, dd);
  });
  show('end');
}
$('startSound').addEventListener('click', () => start(true));
$('startMute').addEventListener('click', () => start(false));
$('more').addEventListener('click', finale);
$('again').addEventListener('click', () => { location.search = ''; });
$('sound').addEventListener('click', () => { const on = !A.soundOn(); A.initAudio(on); $('sound').textContent = on ? '音あり' : '音なし'; });
$('sound').textContent = '音なし';

// ---------- 毎フレーム ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].at) { const q = queue.splice(i, 1)[0]; q.fn(); }
  const lens = lensNow();
  T.update(t, lens);
  updateCamera();

  if (app.mode === 'explore' && lens.r > R() * 0.9) {
    for (let k = 0; k < TYPES.length; k++) {
      if (app.found[k] < Infinity) continue;
      const p = T.probes[k].find((q) => Math.hypot(q.x - lens.x, q.z - lens.z) < lens.r - 0.4);
      if (p) { find(k, p); break; }
    }
    const idle = t - Math.max(app.lastFind, app.openAt);
    const h = $('hint');
    if (app.intro && (app.user || idle > 6)) { app.intro = false; }
    if (app.intro) h.classList.add('on');
    else if (idle > 10 && nFound() < TYPES.length) { const s = hintText(); if (h.textContent !== s) h.textContent = s; h.classList.add('on'); } else h.classList.remove('on');
    if (Math.floor(t) !== app.lastSec) { app.lastSec = Math.floor(t); updateTrack(); }
  }
  // 見つけた製品の札：地下の位置に合わせて動かす
  const loupe = placeLoupe(lens);
  if (app.tag) {
    let x, y;
    const below = loupe.on && loupe.below;
    tagEl.classList.toggle('below', below);
    if (loupe.on) { x = loupe.x; y = below ? loupe.y + loupe.r + 4 : loupe.y - loupe.r - 4; } else { v3.copy(app.tag.p).project(camera); x = ((v3.x + 1) / 2) * innerWidth; y = ((1 - v3.y) / 2) * innerHeight; }
    tagEl.style.transform = `translate(${x}px, ${y}px)`;
    tagEl.classList.toggle('flip', x > innerWidth - 248);
    if (t - app.tag.at > 3.8) { tagEl.classList.remove('on'); app.tag = null; }
  }
  // 数え上げ
  if (app.mode === 'finale' && app.countAt !== undefined) {
    const n = Math.round(TOTAL * smooth(app.countAt + 0.2, app.countAt + 2.2, t));
    if (n !== app.countShown) { app.countShown = n; $('countN').textContent = n; if (n % 7 === 0) A.tick(); }
  }

  post.render(loupe);
  requestAnimationFrame(frame);
}

// ---------- 途中から見る（撮影用）：?at=explore&lx=&lz=&found= / ?at=finale / ?at=end ----------
const jump = params.get('at');
if (jump) {
  A.initAudio(false);
  app.mode = 'explore'; app.openAt = -5; app.user = true; show(null); $('track').classList.add('on');
  app.lx = Number(params.get('lx') ?? 0); app.lz = Number(params.get('lz') ?? 3.2);
  const nf = Number(params.get('found') ?? 0); for (let k = 0; k < nf; k++) app.found[k] = -10;
  updateTrack();
  if (jump === 'finale' || jump === 'end') { app.found = app.found.map(() => -10); app.mode = 'explore'; finale(); }
  if (jump === 'end') { app.finAt = -8; queue.length = 0; $('count').classList.remove('on'); say(''); end(); }
}
window.__app = {
  state: () => ({ t, mode: app.mode, found: nFound(), lens: lensNow(), total: TOTAL, audio: A.audioInfo() }),
  // 地面の点 (x, z) が画面のどこに来るか（自動の確認用）
  toScreen: (x, z) => { v3.set(x, 0, z).project(camera); return { x: ((v3.x + 1) / 2) * innerWidth, y: ((1 - v3.y) / 2) * innerHeight }; },
};
requestAnimationFrame(frame);
