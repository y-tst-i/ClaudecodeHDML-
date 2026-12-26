import * as THREE from 'three';
import { createTown, smooth, clamp01, CROSS, PAL } from './town.js';
import { PSCALE, AMB } from './toon.js';
import { loadPaint } from './paint.js';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { audio } from './audio.js';
import * as SE from './se.js';
import * as DEV from './dev.js';
import * as EI from './ei.js';
import * as DS from './ds.js';
import * as PM from './pm.js';
import * as QC from './qc.js';
import * as FIN from './fin.js';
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
const paint = await loadPaint(), town = createTown(paint);
const cam = new THREE.PerspectiveCamera(32, 1, 1, 300);
const se = SE.createSe(town.scene), dev = DEV.createDev(paint), ei = EI.createEi(town.scene), ds = DS.createDs(), pm = PM.createPm(), qc = QC.createQc(), fin = FIN.createFin(town.scene);

// 軽くするための上限：描く細かさは画面の1.5倍まで、回数は毎秒30回まで（指で動かしている間だけ60回）。
// それでも遅い端末では、細かさを少しずつ下げる。文字とボタンはHTMLなので、ぼやけない。
let quality = 1.5;
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(quality, devicePixelRatio || 1);
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  cam.aspect = w / h; cam.updateProjectionMatrix();
  PSCALE.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
  town.sky.material.uniforms.uAspect.value = w / h;
}
addEventListener('resize', resize); resize();

// ---------- 状態 ----------
const q = new URLSearchParams(location.search || window.__review || '');   // window.__review：確認用の版（scripts/review-baton.mjs）が入れる、始める場面
const st = { phase: 'intro', t: 0, clock: performance.now() / 1000, passed: 0, wait: false, yaw: 0, lastIdx: -1, fired: new Set(), job: 1, leave: 40, ans: { ok: [], miss: [] }, lab: { set: [], test: [] }, site: { hear: [], pull: 0, done: null }, plan: null };
const newPlan = () => ({ s0: null, dir: 0, trace: 0, traced: null, fit: [] }); st.plan = newPlan(); st.week = { plan: PM.emptyPlan(), run: [] };
const newExam = () => ({ hold: null, rel: null, ends: [], miss: null, stop: null }), newLast = () => ({ pull: 0, done: null, pick: null }); st.exam = newExam(); st.last = newLast();
let drag = null, tap = null;
const now = () => performance.now() / 1000;
const local = () => st.t;   // 場面の時間。frame() の中で advance() が進める
function go(phase, skip = 0) {
  document.body.classList.remove('cont', 'relay', 'day'); $('cont').classList.remove('on'); $('cards').classList.remove('on'); $('lab').classList.remove('on'); $('fit').classList.remove('on'); for (const id of ['week', 'exam', 'press', 'choose', 'end']) $(id).classList.remove('on'); $('hint').classList.remove('on'); marks.forEach((b) => b.classList.remove('on')); $('take').classList.remove('on'); $('say').classList.remove('on');
  if (phase === 'storm' || phase === 'intro') setRelay(0);
  if (phase === 'se') { st.ans = { ok: [], miss: [] }; setRelay(1); }
  if (phase === 'dev') { st.lab = { set: [], test: [] }; setRelay(2); }
  if (phase === 'ei') { st.site = { hear: [], pull: 0, done: null }; setRelay(3); marks.forEach((b) => { b.classList.remove('heard'); b.disabled = false; }); }
  if (phase === 'ds') { st.plan = newPlan(); setRelay(4); }
  if (phase === 'pm') { st.week = { plan: PM.emptyPlan(), run: [] }; setRelay(5); drawWeek(); }
  if (phase === 'qc') { st.exam = newExam(); setRelay(6); }
  if (phase === 'fin') { st.last = newLast(); setRelay(7); }
  if (['dev', 'ei', 'ds', 'pm', 'qc', 'fin'].includes(phase)) { $('cut').classList.remove('on'); void $('cut').offsetWidth; $('cut').classList.add('on'); }   // 町と試験室のあいだは、白くとばして移る
  st.phase = phase; st.t = skip; st.clock = now(); st.passed = skip; st.wait = false; st.lastIdx = -1; st.fired.clear(); document.body.dataset.phase = phase;
}
// 上の帯：now 番目の仕事が、いま走っている
function setRelay(now) { document.querySelectorAll('#relay li').forEach((li, i) => { li.classList.toggle('now', i + 1 === now); li.classList.toggle('done', i + 1 < now); }); }

// ---------- 場面の時間：文が変わる手前で止まり、タップで進む ----------
const stopsOf = { storm: () => STORM_STOPS, se: () => SE.stops(st.ans), dev: () => DEV.stops(st.lab), ei: () => EI.stops(st.site), ds: () => DS.stops(st.plan), pm: () => PM.stops(st.week), qc: () => QC.stops(st.exam), fin: () => FIN.stops(st.last) };
const nextStop = () => (window.__hq ? Infinity : Math.min(Infinity, ...(stopsOf[st.phase]?.() ?? []).filter((x) => x > st.passed + 1e-6)));
function advance() {
  const c = now(), dt = c - st.clock, stop = nextStop(); st.clock = c;
  let t = st.t + dt; if (st.t < st.passed) t = Math.min(st.t + dt * 5, Math.max(st.passed, t));   // 途中でタップしたら、次の文まで早送り
  st.wait = t >= stop - 0.02; st.t = st.wait ? Math.max(st.t, stop - 0.02) : t;
  $('next').classList.toggle('on', stop < Infinity && st.t > 0.7); $('next').classList.toggle('wait', st.wait);
}
function next() { const s = nextStop(); if (s < Infinity && st.t > 0.4) { st.passed = s; audio.tick(); } else if (st.phase === 'pm') st.passed = Math.max(st.passed, PM.skipTo(st.t, st.week)); }

// 仕事と仕事のあいだの画面（バトンを受けとった所）
const JOBS = {
  1: { kicker: '1 / 6　技術営業', title: '建設コンサルタントと<br>役所に、直し方を<br>提案する。', body: '建設コンサルタントは、道路や川の設計をする会社です。ここからは、あなたが技術営業です。', btn: '提案しに行く', to: 'se' },
  2: { kicker: '2 / 6　開発', title: '道のすぐ下に<br>置ける箱を、<br>考える。', body: '時間を、ずっと前へさかのぼります。ここからは、あなたが開発です。', btn: '試験室へ行く', to: 'dev' },
  3: { kicker: '3 / 6　営業', title: '工事を受け持つ<br>建設会社へ、<br>提案する。', body: '試験室から、今の町へ戻ります。ここからは、あなたが営業です。', btn: '今の町へ戻る', to: 'ei' },
  4: { kicker: '4 / 6　設計', title: 'この現場に合う<br>箱の図面を、<br>引く。', body: '注文書が、総合技術研究所に届きました。ここからは、あなたが設計です。', btn: '図面を引く', to: 'ds' },
  5: { kicker: '5 / 6　製造管理', title: '工場の計画を、<br>立てる。', body: '製品の図面が、工場に届きました。ここからは、あなたが製造管理です。', btn: '工場へ行く', to: 'pm' },
  6: { kicker: '6 / 6　品質管理', title: 'できた箱を、<br>確かめる。', body: 'できた箱が、出荷の前に試験室へ届きました。ここからは、あなたが品質管理です。', btn: '試験室へ行く', to: 'qc' },
  7: { kicker: '6つの仕事が、つながった', title: 'あの町へ、<br>届ける。', body: '合格した3本をのせて、トラックが町へ向かいます。最後の1本は、あなたが入れてください。', btn: '町へ行く', to: 'fin' },
};
const FROM = { 1: 'storm', 2: 'se', 3: 'dev', 4: 'ei', 5: 'ds', 6: 'pm', 7: 'qc' };   // その仕事のバトンを、どの場面で受けとったか
function receive(job, skip = 0) {
  st.job = job; const j = JOBS[job];
  $('contKicker').textContent = j.kicker; $('contTitle').innerHTML = j.title; $('contBody').textContent = j.body; $('goJob').textContent = j.btn;
  go('next', skip); setRelay(job); document.body.classList.toggle('day', job > 1);
}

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
const STORM_STOPS = [3.6, T.crack, T.fall, T.split, T.req, T.baton];   // 道路が落ちる直前でも、一度止まる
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
function townCam(t, phase) {
  let yaw = 0.62 + Math.sin(t * 0.07) * 0.18, pitch = 0.86, dist = fitDist();
  TGT.set(0.4, -0.4, 0.3);
  if (phase !== 'intro') {
    const k = phase === 'next' ? 1 : smooth(T.crack - 1.2, T.fall + 0.6, t), back = phase === 'next' ? 1 : smooth(T.split - 0.5, T.req + 1, t);
    yaw = THREE.MathUtils.lerp(yaw, 0.38, k);
    pitch = THREE.MathUtils.lerp(0.86, 0.6, k) + back * 0.12;
    dist *= THREE.MathUtils.lerp(1, 0.5, k) + back * 0.18;
    TGT.lerp(V.set(CROSS.x, -0.2, CROSS.z), k * (1 - back * 0.4));
  }
  return { yaw, pitch, dist, x: TGT.x, y: TGT.y, z: TGT.z };
}
function camera(t, phase) {
  let p;
  if (phase === 'se') {   // 夜の町のカメラから、水路の正面へ
    const k = smooth(0.2, 4.0, t), a = townCam(30, 'next'), b = SE.camParams(t, st.ans, cam.aspect);
    p = Object.fromEntries(Object.keys(a).map((n) => [n, THREE.MathUtils.lerp(a[n], b[n], k)]));
  } else if (phase === 'dev') p = DEV.camParams(t, st.lab, cam.aspect);
  else if (phase === 'ei') p = EI.camParams(t, st.site, cam.aspect);
  else if (phase === 'ds') p = DS.camParams(t, st.plan, cam.aspect);
  else if (phase === 'pm') p = PM.camParams(t, st.week, cam.aspect);
  else if (phase === 'qc') p = QC.camParams(t, st.exam, cam.aspect);
  else if (phase === 'fin') p = FIN.camParams(t, st.last, cam.aspect);
  else p = townCam(t, phase);
  const { pitch, dist } = p, yaw = p.yaw + st.yaw;
  TGT.set(p.x, p.y, p.z);
  cam.position.set(TGT.x + Math.sin(yaw) * Math.cos(pitch) * dist, TGT.y + Math.sin(pitch) * dist, TGT.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  // 道路が落ちた瞬間のゆれ
  if (phase === 'storm' && t > T.fall) { const k = Math.exp(-(t - T.fall) * 5) * 0.18; cam.position.x += Math.sin(t * 61) * k; cam.position.y += Math.sin(t * 47 + 1) * k; }
  cam.lookAt(TGT); cam.updateMatrixWorld();
}

// ---------- 画面の文字 ----------
function showLine(i) { if (i < 0) { $('say').classList.remove('on'); return; } const [, title, sub, cls] = LINES[i]; show(title, sub, cls); }
function show(title, sub, cls, who) {
  const say = $('say');
  $('sayWho').innerHTML = who ? `<span>${who}</span>` : '';
  say.classList.remove('on'); void say.offsetWidth;
  $('sayTitle').innerHTML = title.split('\n').map((l) => `<span>${l}</span>`).join('<br>'); $('saySub').innerHTML = `<span>${sub}</span>`; say.dataset.kind = cls ?? '';
  say.classList.add('on');
}

// カードを選ぶ：伝わったか、伝わらなかったかと、その時刻だけを覚える
function setCards(list, ask = 'どう答える？') { $('cards').firstElementChild.textContent = ask; document.querySelectorAll('#cards .card').forEach((b, i) => { b.innerHTML = list[i].t.split('|').map((w) => `<span>${w}</span>`).join(''); b.disabled = !!list[i].off; }); }
function answer(i) {
  if (st.phase === 'qc') { const t = local(); if (!QC.asking(t, st.exam)) return; if (QC.CARDS[i].ok) st.exam.stop = t; else if (st.exam.miss === null) st.exam.miss = t; return; }
  const t = local(), v = SE.view(t, st.ans); if (st.phase !== 'se' || v.q === undefined) return;
  if (SE.QS[v.q].cards[i].ok) { st.ans.ok.push(t); audio.ding(); } else if (!v.miss) { st.ans.miss.push({ q: v.q, t }); audio.hmm(); }
}

// 試験室：箱の形を変える（壁の厚さ・鉄筋）、トラックを通す。変えた時刻だけを覚える
function setBox(key, i) {
  const t = local(), cur = DEV.now(st.lab); if (st.phase !== 'dev' || DEV.busy(t, st.lab) || cur[key] === i) return;
  st.lab.set.push({ t, th: cur.th, re: cur.re, [key]: i }); audio.tick(); drawLab();
}
function drawLab() {
  const cur = DEV.now(st.lab), heavy = DEV.judge(cur) === 'heavy';
  for (const key of ['th', 're']) document.querySelectorAll(`#lab [data-key="${key}"] button`).forEach((b, i) => { b.setAttribute('aria-pressed', i === cur[key]); });
  $('weightText').textContent = heavy ? '× 重すぎて、運べない' : '○ 運べる重さ'; $('weightText').classList.toggle('over', heavy);
}
for (const [key, names] of [['th', DEV.TH], ['re', DEV.RE]]) names.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = n; b.onclick = () => setBox(key, i); document.querySelector(`#lab [data-key="${key}"]`).append(b); });
$('runTest').onclick = () => { const t = local(); if (st.phase !== 'dev' || DEV.busy(t, st.lab)) return; const { th, re } = DEV.now(st.lab); st.lab.test.push({ t, th, re }); audio.tick(); };

// 営業：町の中の「？」を押して、困りごとを聞く
const marks = EI.MARKS.map((m, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn mark'; b.innerHTML = `<i>？</i>${m.name}`;
  b.onclick = () => { const t = local(); if (st.phase !== 'ei' || !EI.asking(t, st.site) || st.site.hear.some((h) => h.i === i)) return; st.site.hear.push({ i, t }); b.classList.add('heard'); b.disabled = true; audio.ding(); };
  $('marks').append(b); return b;
});
function placeMark(b, at) {   // 立体の場所を画面の場所に直す。画面の外へは出さない
  V.set(...at).project(cam); const w = b.offsetWidth / 2 + 8;
  b.style.transform = `translate(${THREE.MathUtils.clamp((V.x * 0.5 + 0.5) * innerWidth, w, innerWidth - w).toFixed(1)}px, ${((0.5 - V.y * 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
}
// 箱を引いた量（0〜1）。奥まで入ったら、その時刻を覚える（営業と、終わりの場面で使う）
const pullable = () => (st.phase === 'ei' && EI.pulling(local(), st.site) ? st.site : st.phase === 'fin' && FIN.pulling(local(), st.last) ? st.last : null);
function pull(v) { const a = pullable(); if (!a) return; a.pull = clamp01(v); if (a.pull >= 0.97) { a.pull = 1; a.done = local(); drag = null; audio.baton(); } }
addEventListener('keydown', (e) => { const a = pullable(); if (e.key === 'ArrowUp' && a) pull(a.pull + 0.08); });

// 品質管理：長押しで力をかける（ボタンでも、画面のどこでも）。終わり：バトンを1つ選ぶ
$('press').onpointerdown = (e) => { e.preventDefault(); QC.press(local(), st.exam); };
$('press').oncontextmenu = (e) => e.preventDefault();
$('press').onkeydown = (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) QC.press(local(), st.exam); };
for (const n of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(n, () => QC.release(local(), st.exam));
FIN.JOBS.forEach((j, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.innerHTML = `<i style="background:${j.c}"></i>${j.name}`; b.onclick = () => { if (st.phase !== 'fin' || !FIN.choosing(local(), st.last) || st.last.pick) return; st.last.pick = { i, t: local() }; audio.baton(); }; $('picks').append(b); });
$('other').onclick = () => { st.last.pick = null; audio.tick(); };
$('restart').onclick = () => go('intro');

// 設計：図面の線をなぞる（指の場所を、板の上の場所に直す）。3本目の長さを決める
function traceAt(e) { V.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position); DS.trace(st.plan, V.multiplyScalar(-cam.position.z / V.z).add(cam.position), local()); if (st.plan.traced !== null) { drag = null; audio.baton(); } }
for (const mm of DS.CUTS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = `${mm}mm`; b.onclick = () => { const t = local(); if (st.phase !== 'ds' || !DS.fitting(t, st.plan)) return; st.plan.fit.push({ mm, t }); audio.tick(); }; document.querySelector('#fit .seg').append(b); }
addEventListener('keydown', (e) => { const p = st.plan; if (e.key === 'ArrowRight' && st.phase === 'ds' && DS.tracing(local(), p)) { p.s0 ??= 0; p.dir ||= 1; p.trace = Math.min(1, p.trace + 0.08); if (p.trace === 1) { p.traced = local(); audio.baton(); } } });

// 製造管理：札を予定表にならべる。札を押すと、空いているいちばん早い日に入り、日を押すと戻る
const dayCells = Array.from({ length: 6 }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'day'; b.onclick = () => { if (!canPlan() || i === PM.BUSY || !st.week.plan[i]) return; st.week.plan[i] = null; audio.tick(); drawWeek(); }; $('days').append(b); return b; });
const cardBtns = Object.entries(PM.CARDS).filter(([, c]) => c.num).map(([k, c]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.onclick = () => { const i = st.week.plan.indexOf(null); if (!canPlan() || i < 0 || left(k) < 1) return; st.week.plan[i] = k; audio.tick(); drawWeek(); }; $('tray').append(b); return [k, c, b]; });
const canPlan = () => st.phase === 'pm' && PM.planning(local(), st.week), left = (k) => PM.CARDS[k].num - st.week.plan.filter((x) => x === k).length;
function drawWeek(mark = -1) {
  dayCells.forEach((b, i) => { const c = PM.CARDS[st.week.plan[i]]; b.innerHTML = `<small>${i + 1}日目</small>${c ? `<span>${c.a}</span><span>${c.b}</span>` : ''}`; b.className = `day${c ? ' has' : ''}${i === PM.BUSY ? ' fixed' : ''}${i === mark ? ' bad' : ''}`; });
  cardBtns.forEach(([k, c, b]) => { const n = left(k); b.textContent = `${c.a}${c.b.match(/\d/) ? ' ' : ''}${c.b}${c.num > 1 ? ` ×${n}` : ''}`; b.disabled = n < 1; });
  $('runPlan').disabled = st.week.plan.includes(null);
}
$('runPlan').onclick = () => { if (!canPlan() || st.week.plan.includes(null)) return; st.week.run.push({ t: local(), plan: [...st.week.plan] }); audio.tick(); drawWeek(); };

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
$('take').onclick = () => { audio.baton(); st.leave = local();   // 押した瞬間の絵のまま、つぎへ渡す
  receive({ se: 2, dev: 3, ei: 4, ds: 5, pm: 6, qc: 7 }[st.phase] ?? 1); };
$('goJob').onclick = () => { audio.tick(); go(JOBS[st.job].to); };
[...document.querySelectorAll('#cards .card')].forEach((b, i) => { b.onclick = () => answer(i); });
$('next').onclick = next;
addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && document.activeElement?.tagName !== 'BUTTON') next(); });
$('again').onclick = () => { go('storm'); };

// ドラッグで町を少しまわせる
renderer.domElement.addEventListener('pointerdown', (e) => {
  tap = { x: e.clientX, y: e.clientY };
  drag = { x: e.clientX, yaw: st.yaw };
  if (st.phase === 'ds' && DS.tracing(local(), st.plan)) { drag = { trace: true }; traceAt(e); }
  if (st.phase === 'qc') QC.press(local(), st.exam);
  if (pullable()) {   // 箱の道を画面にうつし、その向きに動いた分だけ箱を動かす
    const [a, b] = EI.TRACK.map((p) => { V.copy(p).project(cam); return [V.x * innerWidth / 2, -V.y * innerHeight / 2]; }), d = [b[0] - a[0], b[1] - a[1]];
    drag = { box: true, x: e.clientX, y: e.clientY, d, n: d[0] ** 2 + d[1] ** 2, from: pullable().pull };
  }
});
addEventListener('pointermove', (e) => { if (drag?.trace) traceAt(e); else if (drag?.box) pull(drag.from + ((e.clientX - drag.x) * drag.d[0] + (e.clientY - drag.y) * drag.d[1]) / drag.n); else if (drag) st.yaw = THREE.MathUtils.clamp(drag.yaw + (e.clientX - drag.x) * 0.004, -0.9, 0.9); });
addEventListener('pointerup', (e) => { if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) next(); tap = drag = null; });   // 動かさずにはなしたら、タップ
addEventListener('pointercancel', () => { tap = drag = null; });

// ---------- 毎フレーム ----------
const BQ = new THREE.Quaternion(), BQ2 = new THREE.Quaternion(), E = new THREE.Euler();
// バトンの浮く所：場面ごとの位置と大きさ（big：浮いている時、end：手前へ飛んできた時）
const HOVER = { storm: { at: [CROSS.x, 2.2, CROSS.z], big: 2.4, end: 0.96, sway: 0.15 }, se: { at: [CROSS.x, 0.95, CROSS.z], big: 1.15, end: 0.92, sway: 0.06 }, dev: { at: DEV.BATON.toArray(), big: 1.5, end: 0.9, sway: 0.06 }, ei: { at: [CROSS.x, 1.0, CROSS.z], big: 1.15, end: 0.92, sway: 0.06 }, ds: { at: DS.BATON.toArray(), big: 1.5, end: 0.9, sway: 0.06 }, pm: { at: PM.BATON.toArray(), big: 1.5, end: 0.9, sway: 0.06 }, qc: { at: QC.BATON.toArray(), big: 1.5, end: 0.9, sway: 0.06 } };
function hoverBaton(s, t, from) {
  const h = HOVER[from]; s.batonPos = new THREE.Vector3(...h.at); s.batonPos.y += Math.sin(t * 1.6) * h.sway; s.batonScale = h.big;
  s.batonQuat = cam.quaternion.clone().multiply(BQ.setFromEuler(E.set(t * 1.2, 0, 0.22 + Math.sin(t * 0.9) * 0.08)));
}
// 場面の状態と絵（受けとったあとの画面でも、押した瞬間の時刻で同じ絵を描く）
const stateOf = { storm: () => stormState(30), se: (t) => SE.state(t, st.ans), dev: (t) => DEV.state(t, st.lab), ei: (t) => EI.state(t, st.site), ds: (t) => DS.state(t, st.plan), pm: (t) => PM.state(t, st.week), qc: (t) => QC.state(t, st.exam) };
function draw(scene, t, clock, s) {
  if (scene === 'dev') { dev.update(t, st.lab, s); outline.render(dev.scene, cam); return; }
  if (scene === 'qc') { qc.update(t, st.exam, s); outline.render(qc.scene, cam); return; }
  if (scene === 'pm') { pm.update(t, st.week, s); outline.render(pm.scene, cam); return; }
  if (scene === 'ds') { ds.update(t, st.plan, s, cam); outline.render(ds.scene, cam); return; }
  se.update(scene === 'se', t, st.ans, cam); ei.update(scene === 'ei', t, st.site, cam); fin.update(scene === 'fin', t, st.last, cam); town.update(clock, s); outline.render(town.scene, cam);
}
let drawn = 0, slow = 0;
function frame(at) {
  requestAnimationFrame(frame);
  const gap = at - drawn, busy = drag || (st.phase === 'next' && local() < 1.6);
  if (gap < (busy ? 12 : 29)) return;
  drawn = at;
  if (gap < 1000 && !window.__hq) { slow = gap > 48 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 20 && quality > 0.75) { quality -= 0.25; slow = 0; resize(); } }   // 毎秒20回を下回りつづけたら
  advance(); const clock = now(), t = local(); AMB.value = clock;
  let s = INTRO, flash = 0;
  if (st.phase === 'storm') {
    camera(t, 'storm');
    s = stormState(t); hoverBaton(s, t, 'storm');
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
    const from = FROM[st.job], h = HOVER[from], tl = from === 'storm' ? 30 : st.leave;   // 受けとる前の場面の、最後の絵のまま
    s = { ...stateOf[from](tl), flash: 0, baton: 1 };
    // バトンが手前（カメラ）へ飛んでくる
    const e = ease(t / 1.1);
    camera(tl, from === 'storm' ? 'next' : from);
    FWD.set(0, 0, -1).applyQuaternion(cam.quaternion);
    s.batonPos = new THREE.Vector3(...h.at).lerp(TGT.copy(cam.position).addScaledVector(FWD, 4).add(new THREE.Vector3(0, -0.4, 0)), e);
    const q0 = cam.quaternion.clone().multiply(BQ.setFromEuler(E.set(t * 1.2, 0, 0.22)));
    s.batonQuat = q0.slerp(cam.quaternion.clone().multiply(BQ2.setFromEuler(E.set(t * 1.2 + 2, 0, 0.5))), e);
    s.batonScale = THREE.MathUtils.lerp(h.big, h.end, e);
    s.baton = 1 - smooth(1.0, 1.5, t);
    $('cont').classList.toggle('on', t > 1.2); document.body.classList.toggle('cont', t > 1.0);
  }
  if (st.phase === 'intro') camera(clock, 'intro');
  if (st.phase === 'se') {
    camera(t, 'se'); s = SE.state(t, st.ans); hoverBaton(s, t, 'se');
    const v = SE.view(t, st.ans);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.key === 'e1') audio.ding();
      if (v.q !== undefined) { setCards(SE.QS[v.q].cards.map((c) => ({ ...c, off: v.miss && !c.ok }))); }
    }
    $('cards').classList.toggle('on', v.q !== undefined); $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.toggle('day', s.day > 0.5); document.body.classList.add('relay');
  } else if (st.phase === 'storm') $('take').textContent = '最初のバトンを受けとる';
  if (st.phase === 'dev') {
    camera(t, 'dev'); s = DEV.state(t, st.lab); hoverBaton(s, t, 'dev');
    const v = DEV.view(t, st.lab), l = st.lab.test.at(-1);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.kind) (v.kind === 'rebar' || v.kind === 'thick' ? audio.ding : audio.hmm)();
      if (v.key === 'q' || v.kind) drawLab();
    }
    const crackAt = l ? (DEV.judge(l).startsWith('crack') ? l.t + 1.2 : Infinity) : DEV.CRACK;   // ひびの音
    if (t >= crackAt && t < crackAt + 0.5 && !st.fired.has(crackAt)) { st.fired.add(crackAt); audio.crack(6, 0.8); }
    $('lab').classList.toggle('on', !!v.panel); $('lab').classList.toggle('busy', !!v.busy); $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'ei') {
    camera(t, 'ei'); s = EI.state(t, st.site); hoverBaton(s, t, 'ei');
    const v = EI.view(t, st.site);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.key === 'i1' || v.key === 'e2' || v.key === 'e3') audio.ding();
    }
    const ask = EI.asking(t, st.site);
    marks.forEach((b, i) => { b.classList.toggle('on', ask); if (ask) placeMark(b, EI.MARKS[i].at); });
    $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint); renderer.domElement.style.cursor = EI.pulling(t, st.site) ? 'grab' : '';
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'ds') {
    camera(t, 'ds'); s = DS.state(t, st.plan); hoverBaton(s, t, 'ds');
    const v = DS.view(t, st.plan);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.good || v.key === 'e1') audio.ding(); if (v.bad || v.key === 'l') audio.hmm();
    }
    $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint); renderer.domElement.style.cursor = v.hint ? 'crosshair' : '';
    $('fit').classList.toggle('on', !!v.panel); $('fit').classList.toggle('busy', !!v.busy);
    document.querySelectorAll('#fit button').forEach((b, i) => b.setAttribute('aria-pressed', DS.CUTS[i] === st.plan.fit.at(-1)?.mm));
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'pm') {
    camera(t, 'pm'); s = PM.state(t, st.week); hoverBaton(s, t, 'pm');
    const v = PM.view(t, st.week);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.good || v.key === 'e1') audio.ding(); else if (v.bad !== undefined) audio.hmm(); else if (v.busy) audio.tick();
      drawWeek(v.bad);
    }
    const d = PM.today(t, st.week); dayCells.forEach((b, i) => b.classList.toggle('now', i === d));
    $('week').classList.toggle('on', !!v.panel); $('week').classList.toggle('busy', !!v.busy);
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'qc') {
    if (QC.step(t, st.exam) >= 0) audio.crack(5, 0.25);
    camera(t, 'qc'); s = QC.state(t, st.exam); hoverBaton(s, t, 'qc');
    const v = QC.view(t, st.exam);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.good || v.key === 'e1') audio.ding(); if (v.bad) audio.hmm();
      if (v.cards) setCards(QC.CARDS.map((c) => ({ ...c, off: st.exam.miss !== null && !c.ok })), 'どうする？');
    }
    const tb = QC.table(t, st.exam), nd = QC.days(t, st.exam), tk = tb + '/' + nd; if (st.examKey !== tk) { st.examKey = tk; $('exam').classList.toggle('many', nd > 0); $('exam').innerHTML = nd ? '<p>合格した日</p>' + '<i></i>'.repeat(nd) : tb.map(([n, r, c]) => `<div class="${c}"><span>${n}</span><b>${r}</b></div>`).join(''); }
    $('exam').classList.toggle('on', /^[qb]|^e[01]/.test(v.key));
    $('press').classList.toggle('on', !!v.press); $('cards').classList.toggle('on', !!v.cards);
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '3本を、町へ送り出す';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'fin') {
    camera(t, 'fin'); s = FIN.state(t, st.last);
    const v = FIN.view(t, st.last);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.good) audio.ding();
    }
    $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint); renderer.domElement.style.cursor = v.hint ? 'grab' : '';
    $('choose').classList.toggle('on', !!v.choose && FIN.choosing(t, st.last)); $('end').classList.toggle('on', !!v.end);
    document.body.classList.add('relay', 'day');
  }
  audio.set(s);
  draw(st.phase === 'next' ? FROM[st.job] : st.phase, st.phase === 'next' ? st.leave : t, clock, s);
}

// ---------- 撮影・確認用（?at=storm&skip=9 など） ----------
const at = q.get('at');
if (at === 'storm') go('storm', +(q.get('skip') ?? 0));
else if (at === 'next') { if (q.get('job') === '2') st.ans.ok = [6, 12, 18]; if (q.get('job') === '4') st.site = { hear: [0, 1, 2].map((i) => ({ i, t: 11 + i * 3 })), pull: 1, done: 26 }; const GOOD = ['mat', 'bar', 'other', 'long', 'long', 'short']; if (q.get('job') === '7') st.exam = { hold: null, rel: null, ends: [12, 16, 20], miss: null, stop: 27 }; if (q.get('job') === '6') st.week = { plan: GOOD, run: [{ t: 14, plan: GOOD }] }; if (q.get('job') === '5') st.plan = { s0: 0, dir: 1, trace: 1, traced: 8, fit: [{ mm: 10, t: 21 }] }; if (q.get('job') === '3') { st.lab = { set: [{ t: 15, th: 1, re: 1 }], test: [{ t: 16, th: 1, re: 1 }] }; } receive(+(q.get('job') ?? 1), +(q.get('skip') ?? 0)); }
else if (at === 'se') { go('se', +(q.get('skip') ?? 0)); const n = (k) => (q.get(k) ?? '').split(',').filter(Boolean).map(Number); st.ans = { ok: n('ok'), miss: n('miss').map((t, i) => ({ q: n('ok').filter((x) => x < t).length, t })) }; }   // ok=6,12（伝わった時刻） miss=5（伝わらなかった時刻）
else if (at === 'dev') { go('dev', +(q.get('skip') ?? 0)); for (const x of (q.get('test') ?? '').split(',').filter(Boolean)) { const [t, th, re] = x.split('-').map(Number); st.lab.set.push({ t: t - 1, th, re }); st.lab.test.push({ t, th, re }); } drawLab(); }   // test=16-1-0,21-1-1（時刻-壁-鉄筋）
else if (at === 'ei') { go('ei', +(q.get('skip') ?? 0)); const h = (q.get('hear') ?? '').split(',').filter(Boolean).map(Number); st.site = { hear: h.map((t, i) => ({ i, t })), pull: +(q.get('pull') ?? 0), done: q.has('done') ? +q.get('done') : null }; if (st.site.done !== null) st.site.pull = 1; h.forEach((_, i) => { marks[i].classList.add('heard'); marks[i].disabled = true; }); }   // hear=11,14,17（聞いた時刻） pull=0.5 done=26
else if (at === 'ds') { go('ds', +(q.get('skip') ?? 0)); st.plan = { s0: 0.05, dir: 1, trace: +(q.get('trace') ?? 0), traced: q.has('traced') ? +q.get('traced') : null, fit: (q.get('fit') ?? '').split(',').filter(Boolean).map((x) => { const [t, mm] = x.split('-').map(Number); return { t, mm }; }) }; if (st.plan.traced !== null) st.plan.trace = 1; else if (!st.plan.trace) st.plan = newPlan(); }   // trace=0.6 traced=8 fit=21-5,24-10（時刻-短くした長さ）
else if (at === 'pm') { go('pm', +(q.get('skip') ?? 0)); const p = (q.get('plan') ?? '').split(',').filter(Boolean).map((x) => (x === '-' ? null : x)); if (p.length) st.week.plan = p; if (q.has('run')) st.week.run = [{ t: +q.get('run'), plan: [...p] }]; drawWeek(); }   // plan=mat,bar,other,long,long,short（空きは -） run=14
else if (at === 'qc') { go('qc', +(q.get('skip') ?? 0)); st.exam = { ...newExam(), hold: q.has('hold') ? +q.get('hold') : null, ends: (q.get('ends') ?? '').split(',').filter(Boolean).map(Number), stop: q.has('stop') ? +q.get('stop') : null }; }   // ends=12,16（見本が割れた時刻） hold=18 stop=27
else if (at === 'fin') { go('fin', +(q.get('skip') ?? 0)); st.last = { pull: +(q.get('pull') ?? 0), done: q.has('done') ? +q.get('done') : null, pick: q.has('pick') ? { i: +q.get('pick').split('-')[0], t: +q.get('pick').split('-')[1] } : null }; if (st.last.done !== null) st.last.pull = 1; }   // pull=0.4 done=14 pick=3-33
else go('intro');
// 確認用の版だけ：上の帯の仕事名を押すと、その場面へ飛ぶ
if (window.__review) { document.body.classList.add('review'); ['se', 'dev', 'ei', 'ds', 'pm', 'qc'].forEach((p, i) => { document.querySelectorAll('#relay li')[i].onclick = () => go(p); }); }
window.__app = { state: () => ({ phase: st.phase, t: local(), pull: st.site.pull, trace: st.plan.trace, wait: st.wait, done: st.last.done, ends: st.exam.ends.length }), info: renderer.info, gfx: { renderer, outline, cam, town, dev, ds, pm, qc } };
requestAnimationFrame(frame);
