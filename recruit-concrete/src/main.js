import '../../recruit/src/fonts.css';
import '../../recruit/src/fonts-extra.css';
import './style.css';
import * as THREE from 'three';
import { createWorld, EVENTS, WEIGHT_T, smooth, clamp01 } from './scene.js';
import { LOOKS } from './looks.js';
import { createPost } from './post.js';
import * as A from '../../recruit/src/audio.js';

// サンプルC「百年」：コンクリート製品をひとつ、つくって、埋めて、100年見届ける。
// 流し込む（長押し）→ 締め固める（スマホを振る／画面をこする）→ 名前を刻む → 養生 → 型枠を引き抜く（上へなぞる）
// → 道路の下に埋める → 左右になぞって 2026〜2126年を進める。

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// 見た目（ビルド時に LOOK で決まる。開発中は ?look= でも切り替えられる）
const LOOK = LOOKS[params.get('look')] ?? LOOKS[typeof __LOOK__ !== 'undefined' ? __LOOK__ : 'orange'] ?? LOOKS.orange;
document.documentElement.dataset.look = LOOK.id;
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', LOOK.theme);
const renderer = new THREE.WebGLRenderer({ antialias: true });
let dpr = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr);
renderer.shadowMap.enabled = LOOK.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = LOOK.tone === 'none' ? THREE.NoToneMapping : THREE.NeutralToneMapping; renderer.toneMappingExposure = LOOK.exposure;
$('stage').appendChild(renderer.domElement);
const W = createWorld(renderer, LOOK), S = W.S;
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
const post = createPost(renderer, W.scene, camera, LOOK);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post?.setSize(innerWidth, innerHeight, dpr); }
addEventListener('resize', resize); resize();

// ---------- カメラ：見たい範囲（半径 R）が画面に収まる距離 ----------
const POSES = {
  intro: { x: 0, y: 1.1, z: 0, R: 2.9, pitch: 0.4, yaw: 0.55, p: [0, 0.2], l: [0.2, 0.04] },
  pour: { x: 0, y: 1.5, z: -0.2, R: 2.7, pitch: 0.55, yaw: 0.38, p: [0, 0.1], l: [0.12, 0.04] },
  compact: { x: 0, y: 2.0, z: -0.35, R: 1.6, pitch: 0.95, yaw: 0.25, p: [0, 0.1], l: [0.12, 0.04] },
  stamp: { x: 0, y: 2.0, z: -0.5, R: 1.3, pitch: 1.05, yaw: 0.12, p: [0, -0.16], l: [0.16, 0] },
  steam: { x: 0, y: 1.4, z: 0, R: 2.8, pitch: 0.42, yaw: 0.5, p: [0, 0.06], l: [0.1, 0.04] },
  demold: { x: 0, y: 2.3, z: 0, R: 3.4, pitch: 0.3, yaw: 0.62, p: [0, 0.08], l: [0.12, 0.04] },
  reveal: { x: 0, y: 1.0, z: 0, R: 2.7, pitch: 0.38, yaw: 0.72, p: [0, -0.2], l: [0.18, 0] },
  // 断面の場面は、縦長の画面では高さで収める（製品が小さくなりすぎないように）
  install: { x: 0, y: -1.2, z: 0, R: 5.2, pitch: 0.16, yaw: 0.26, p: [0, 0.04], l: [0.1, 0.04], fitV: 1 },
  century: { x: 0, y: -0.3, z: -0.5, R: 5.8, pitch: 0.12, yaw: 0.2, p: [0, 0], l: [0.12, 0.06], fitV: 1 },
  // 最後は、名前の入った端面に寄る
  end: { x: 0, y: -2.6, z: 0, R: 2.6, pitch: 0.08, yaw: 0.16, p: [0, -0.34], l: [0.22, 0.02], fitV: 1 },
};
const cam = { from: POSES.intro, to: POSES.intro, t0: -10, dur: 1 };
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
function camTo(name, dur = 1.6) { cam.from = dur ? poseNow() : POSES[name]; cam.to = POSES[name]; cam.t0 = t; cam.dur = Math.max(dur, 0.001); cam.name = name; }
function poseNow() {
  const k = ease(clamp01((t - cam.t0) / cam.dur)), a = cam.from, b = cam.to, o = {};
  for (const key of ['x', 'y', 'z', 'R', 'pitch', 'yaw']) o[key] = a[key] + (b[key] - a[key]) * k;
  o.fitV = (a.fitV ?? 0) + ((b.fitV ?? 0) - (a.fitV ?? 0)) * k;
  const wide = camera.aspect > 1.05, oa = a.off ?? (wide ? a.l : a.p) ?? [0, 0], ob = b.off ?? (wide ? b.l : b.p) ?? [0, 0];
  o.off = [oa[0] + (ob[0] - oa[0]) * k, oa[1] + (ob[1] - oa[1]) * k];
  return o;
}
function updateCamera() {
  const p = poseNow();
  const vf = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
  const dist = p.R / Math.sin((Math.min(vf, hf) + (vf - Math.min(vf, hf)) * p.fitV) / 2);
  const yaw = p.yaw + Math.sin(t * 0.21) * 0.025 + (app.mode === 'end' ? (t - app.endAt) * 0.012 : 0);
  camera.position.set(p.x + Math.sin(yaw) * Math.cos(p.pitch) * dist, p.y + Math.sin(p.pitch) * dist, p.z + Math.cos(yaw) * Math.cos(p.pitch) * dist);
  camera.lookAt(p.x, p.y, p.z);
  // 文字の場所をよけて、製品を画面の中でずらす
  const w = innerWidth, h = innerHeight;
  camera.setViewOffset(w, h, -p.off[0] * w, -p.off[1] * h, w, h);
}

// ---------- 状態 ----------
let t = 0;
const app = { mode: 'intro', endAt: Infinity, popLeft: W.BUB, popAt: 0, popN: 0, rub: 0, shake: 0, motion: false, lastMove: null, drag: null, liftFrom: 0, liftAt: -1, liftTo: 0, stampAt: Infinity, yearMark: 2026, evShown: -1, endTimer: Infinity, steamLast: -1 };
const queue = []; const later = (d, fn) => queue.push({ at: t + d, fn });
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* 震えない端末 */ } };

// ---------- 文字 ----------
function lines(el, text) { el.replaceChildren(...String(text).split('\n').map((l, i) => { const s = document.createElement('span'); s.className = 'ln'; s.style.setProperty('--i', i); s.textContent = l; return s; })); }
function show(id) { for (const el of document.querySelectorAll('.panel')) el.classList.toggle('on', el.id === id); }
function say(title, sub = '') { const el = $('say'); lines($('sayTitle'), title); $('saySub').textContent = sub; el.classList.remove('on'); void el.offsetWidth; el.classList.toggle('on', !!title); }
function chapter(no, name) {
  const el = $('chapter'); $('chNo').textContent = no; $('chName').textContent = name;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
// 刻印は canvas に描く。書体を先に読み込んでおく
const fontsReady = Promise.all([...document.fonts].filter((f) => /^"?Zen /.test(f.family)).map((f) => f.load())).catch(() => {});
lines($('introTitle'), 'あなたが最初につくるものは、\nあなたより長生きする。');

// ---------- 流れ ----------
async function start(sound) {
  A.initAudio(sound); updateSound();
  // iPhone は、タップの中で許可をもらわないと振っても届かない
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch { /* 断られたら、こする */ }
  show(null); goPour();
}
function goPour() {
  app.mode = 'pour'; S.hopper = true; camTo('pour', 1.8); chapter('01', '流し込む');
  later(1.4, () => say('長押しで、\nコンクリートを流し込む。', '型枠のいちばん上まで'));
}
function goCompact() {
  app.mode = 'compact'; S.vibOn = true; camTo('compact', 1.6); chapter('02', '締め固める');
  A.thunk(1); buzz(20);
  later(1.2, () => say('スマホを振って、\n中の空気を追い出す。', '振れない時は、画面をこすってもOK'));
}
function goStamp() {
  app.mode = 'stamp'; S.vibOn = false; S.vibRate = 0; camTo('stamp', 1.4); chapter('03', '名前を刻む');
  say(''); A.chime(2); buzz(30);
  later(1.2, () => { show('stampPanel'); setTimeout(() => $('name').focus({ preventScroll: true }), 300); });
}
function doStamp() {
  const name = ($('name').value || '').trim().slice(0, 10) || 'あなた';
  app.name = name; show(null); $('name').blur();
  fontsReady.then(() => W.setStamp(name));
  app.stampAt = t; A.thunk(3); buzz(40);
  later(0.4, () => say(`「${name}」\n2026年12月 製造`, '製品の端に、ずっと残ります'));
  later(2.6, goSteam);
}
function goSteam() {
  app.mode = 'steam'; S.steamAt = t; camTo('steam', 1.8); chapter('04', '養生'); say('');
  A.rustle(); $('clock').classList.add('on');
  later(2.0, () => { S.swapped = true; });
  later(4.6, goDemold);
}
function goDemold() {
  app.mode = 'demold'; camTo('demold', 1.4); $('clock').classList.remove('on');
  say('型枠を、\n上へ引き抜く。', '下から上へなぞる');
}
function demolded() {
  app.mode = 'reveal'; S.liftDone = t; A.thunk(0); buzz([30, 40, 60]);
  camTo('reveal', 2.2); say('');
  later(1.6, () => { lines($('revealTitle'), `できた。\n重さ 約${WEIGHT_T.toFixed(1)}トン。`); show('reveal'); });
}
function goInstall() {
  show(null); app.mode = 'install'; chapter('05', '埋める');
  S.scene = 'site'; S.installAt = t + 0.2; S.year = 2026; camTo('install', 0); A.rustle();
  later(4.0, () => { A.thunk(2); buzz(50); });
  later(7.0, () => say('見えなくなった。\nここからが、本当の仕事。'));
  later(10.2, goCentury);
}
function goCentury() {
  app.mode = 'century'; camTo('century', 2.4); chapter('06', '百年'); say('');
  later(1.6, () => { $('years').classList.add('on'); $('hint').classList.add('on'); });
}
function end() {
  app.mode = 'end'; app.endAt = t; camTo('end', 2.4); $('years').classList.remove('on'); $('event').classList.remove('on');
  A.setLayer(2); A.fanfare(); buzz([40, 60, 80]);
  lines($('endTitle'), `2126年。\n${app.name ?? 'あなた'}の名前は、\nまだここで水を流している。`);
  show('end');
}
$('startSound').onclick = () => start(true);
$('startMute').onclick = () => start(false);
$('stampForm').onsubmit = (e) => { e.preventDefault(); doStamp(); };
$('toSite').onclick = goInstall;
$('again').onclick = () => location.reload();
function updateSound() { $('sound').textContent = A.soundOn() ? '音あり' : '音なし'; }
$('sound').onclick = () => { if (A.audioInfo().state === 'none') A.initAudio(true); else A.setSound(!A.soundOn()); updateSound(); };
updateSound();

// ---------- 体の動き：振る ----------
let lastAcc = null;
addEventListener('devicemotion', (e) => {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  if (lastAcc) { const j = Math.abs(a.x - lastAcc.x) + Math.abs(a.y - lastAcc.y) + Math.abs(a.z - lastAcc.z); app.shake += j; app.motion = true; }
  lastAcc = { x: a.x, y: a.y, z: a.z };
});

// ---------- 指の動き ----------
const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  app.drag = { x: e.clientX, y: e.clientY, y0: e.clientY, year0: S.year, lift0: S.lift };
  app.lastMove = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (app.mode === 'pour' && S.level < 1) { S.pouring = true; A.chargeStart(); buzz(10); }
});
el.addEventListener('pointermove', (e) => {
  const d = app.drag; if (!d) return;
  const now = performance.now(), lm = app.lastMove, dist = Math.hypot(e.clientX - lm.x, e.clientY - lm.y);
  app.lastMove = { x: e.clientX, y: e.clientY, t: now };
  if (app.mode === 'compact') app.rub += dist;
  if (app.mode === 'demold' && app.liftAt < 0) { S.lift = clamp01((d.y0 - e.clientY) / (innerHeight * 0.38)) * 0.75; if (Math.floor(S.lift * 20) !== Math.floor((d.lastLift ?? 0) * 20)) A.tick(); d.lastLift = S.lift; }
  if (app.mode === 'century') {
    const y = Math.min(2126, Math.max(2026, d.year0 + (e.clientX - d.x) / innerWidth * 42 + (d.y0 - e.clientY) / innerHeight * 20));
    S.year = y;
  }
});
const up = () => {
  if (!app.drag) return; app.drag = null;
  if (S.pouring) { S.pouring = false; A.chargeStop(); }
  if (app.mode === 'demold' && app.liftAt < 0) {
    if (S.lift > 0.42) { app.liftFrom = S.lift; app.liftTo = 1.6; app.liftAt = t; A.chargeStart(); later(0.7, () => { A.chargeStop(); demolded(); }); }
    else { app.liftFrom = S.lift; app.liftTo = 0; app.liftAt = t; later(0.35, () => { app.liftAt = -1; }); }
  }
  if (app.mode === 'century' && S.year >= 2125.9) app.endTimer = t + 1.0;
};
el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

// ---------- 毎コマ ----------
let last = performance.now(), frames = 0, slow = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt;
  frames++; if (frames > 30 && frames < 150) { slow += dt > 1 / 28 ? 1 : 0; if (frames === 149 && slow > 60 && dpr > 1) { dpr = Math.max(1, dpr - 0.5); renderer.setPixelRatio(dpr); resize(); } }
  for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].at) queue.splice(i, 1)[0].fn();

  if (app.mode === 'pour') {
    if (S.pouring) { S.level = Math.min(1, S.level + dt * 0.2); if (Math.floor(t * 12) !== Math.floor((t - dt) * 12)) buzz(4); }
    if (S.level >= 1 && S.pourT === 0) { S.pouring = false; A.chargeStop(); S.pourT = t; say(''); later(0.8, goCompact); }
    $('meterBar').style.setProperty('--k', S.level);
  }
  if (app.mode === 'compact') {
    // 振る（加速度の変化）＋こする（指の移動量）を、ふるえの強さにする
    const rate = Math.min(1.6, app.shake / dt / 500 + app.rub / dt / 1400);
    app.shake = 0; app.rub = 0;
    S.vibRate += (rate - S.vibRate) * Math.min(1, dt * 8);
    S.compact = Math.min(1.05, S.compact + S.vibRate * dt * 0.3);
    const left = W.bubblesLeft();
    if (left < app.popLeft && t - app.popAt > 0.05) { app.popAt = t; A.pop(app.popN++ % 10); buzz(8); app.popLeft = left; }
    if (S.vibRate > 0.15 && Math.floor(t * 10) !== Math.floor((t - dt) * 10)) buzz(Math.round(10 + 20 * Math.min(1, S.vibRate)));
    $('meterBar').style.setProperty('--k', 1 - left / W.BUB);
    if (left === 0) goStamp();
  }
  S.stamp = smooth(0, 0.5, t - app.stampAt);
  if (app.mode === 'steam') { const h = Math.min(8, Math.floor(smooth(0.3, 4.2, t - S.steamAt) * 8 + 0.0001)); $('clockH').textContent = h; if (h !== app.steamLast) { app.steamLast = h; if (h > 0) A.tick(); } }
  if (app.liftAt >= 0) S.lift = app.liftFrom + (app.liftTo - app.liftFrom) * ease(clamp01((t - app.liftAt) / (app.liftTo > 1 ? 0.8 : 0.3)));
  if (app.mode === 'century') {
    const Y = S.year;
    $('yearNo').textContent = Math.floor(Y);
    $('yearAge').textContent = `${Math.floor(Y - 2026)}年目`;
    $('yearBar').style.setProperty('--k', (Y - 2026) / 100);
    // 10年ごとにカチッ
    const dec = Math.floor(Y / 10);
    if (dec !== Math.floor(app.yearMark / 10)) { A.tick(); buzz(6); }
    // できごと
    const ev = EVENTS.findIndex((e) => Math.abs(Y - e.y) < 2.2);
    if (ev !== app.evShown) {
      app.evShown = ev; const box = $('event');
      if (ev >= 0) { lines(box, EVENTS[ev].text); box.classList.add('on'); const k = EVENTS[ev].key; if (k === 'quake') { A.thunk(0); buzz([80, 40, 120, 40, 80]); } else if (k === 'typhoon') { A.rustle(); buzz(30); } else A.chime(3); }
      else box.classList.remove('on');
    }
    if (Y > 2027) $('hint').classList.remove('on');
    app.yearMark = Y;
    if (t >= app.endTimer && !app.drag) { app.endTimer = Infinity; end(); }
  }
  $('meter').classList.toggle('on', app.mode === 'pour' || app.mode === 'compact');
  $('meterLabel').textContent = app.mode === 'pour' ? '流し込み' : '空気抜き';
  $('vibe').classList.toggle('on', app.mode === 'compact' && S.vibRate > 0.12);
  W.update(t);
  updateCamera();
  if (post) post.render(); else renderer.render(W.scene, camera);
  requestAnimationFrame(frame);
}

// ---------- テスト・確認用 ----------
// ?at=compact / stamp / demold / reveal / century / end
function jump(key) {
  A.initAudio(false); updateSound(); show(null);
  const set = (mode) => { app.mode = mode; cam.from = cam.to = POSES[mode]; cam.t0 = -10; };
  if (['compact', 'stamp', 'steam', 'demold', 'reveal'].includes(key)) { S.level = 1; S.pourT = -5; }
  if (key === 'pour') { set('pour'); S.hopper = true; S.level = 0.55; S.pouring = true; }
  if (key === 'compact') { set('compact'); S.vibOn = true; }
  if (key === 'stamp') { set('stamp'); S.compact = 1.05; app.popLeft = 0; app.name = 'さえき'; fontsReady.then(() => W.setStamp('さえき')); app.stampAt = -5; }
  if (key === 'demold' || key === 'reveal') { S.compact = 1.05; fontsReady.then(() => W.setStamp('さえき')); app.name = 'さえき'; app.stampAt = -5; S.swapped = true; set('demold'); }
  if (key === 'reveal') { S.lift = 1.6; S.liftDone = -10; set('reveal'); }
  if (key === 'steam') { S.level = 1; S.pourT = -5; S.compact = 1.05; app.name = 'さえき'; fontsReady.then(() => W.setStamp('さえき')); app.stampAt = -5; set('stamp'); goSteam(); }
  if (key === 'century' || key === 'end') {
    fontsReady.then(() => W.setStamp('さえき')); app.name = 'さえき'; app.stampAt = -5; S.swapped = true; S.lift = 1.6; S.scene = 'site'; S.installAt = -20; set('century');
    S.year = Number(params.get('year') ?? (key === 'end' ? 2126 : 2026));
    if (key === 'century') { $('years').classList.add('on'); }
    if (key === 'end') { app.endTimer = 0.5; app.mode = 'century'; cam.from = cam.to = POSES.century; }
  }
}
window.__app = {
  scene: W.scene,
  state: () => ({ t, mode: app.mode, level: S.level, compact: S.compact, bubbles: W.bubblesLeft(), lift: S.lift, year: S.year, camSettled: t - cam.t0 > cam.dur + 0.2, audio: A.audioInfo() }),
  setYear: (y) => { S.year = y; },
};
show('intro');
if (params.get('at')) jump(params.get('at'));
requestAnimationFrame(frame);
