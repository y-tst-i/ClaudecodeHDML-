import * as THREE from 'three';
import { AMB, noOutline } from './toon.js';
import { smooth, clamp01, PAL } from './town.js';
import { createRoom } from './room.js';
import { boxGeo, boxPoints, stroke } from './box.js';
import { person, label } from './se.js';
import { createBaton } from './baton.js';
import { productSheet } from './sheet.js';

// 4つ目の仕事「設計」：箱の形をなぞって図面にし、3本がぴったり収まる長さを決める。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { s0: なぞり始めた所 0〜1, dir: 向き ±1, trace: なぞった量 0〜1, traced: なぞり終えた時刻, fit: [{ mm: 短くした長さ, t }] }
//   図の上では、つなぎ目の 5mm を 0.15（箱1本の8分の1）まで大きくかいている

const T0 = 4.8, RISE = 5.0, LAY = 6.2, DROP = 1.0, FIT = 4.8, SHEET = 5.2;
export const CUTS = [5, 10, 15];
const MM = 0.03, LEN = 1.2, JOINT = 5 * MM, GAP = 3 * LEN;            // 1mm、箱の長さ、つなぎ目、現場の長さ
const CY = 1.62, BW = 2.3, BH = 1.6, BT = 0.24, BC = 0.18, BZ = 0.06;   // なぞる箱：下の高さ、幅、高さ、厚さ、すみ、板からの浮き
export const BATON = new THREE.Vector3(0, 3.35, 1.4);
const askAt = (a) => (a.traced === null ? Infinity : a.traced + RISE + LAY);
const okAt = (a) => { const l = a.fit.at(-1); return l?.mm === 10 ? l.t + DROP : Infinity; };
export const tracing = (t, a) => a.traced === null && t >= T0;
export const fitting = (t, a) => t >= askAt(a) && okAt(a) === Infinity && t >= (a.fit.at(-1)?.t ?? -9) + DROP;

export const stops = (a) => [T0, ...(a.traced === null ? [] : [a.traced + RISE, askAt(a)]), ...(okAt(a) < Infinity ? [okAt(a) + FIT, okAt(a) + FIT + SHEET] : [])];

export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < T0) return { key: 'i0', who: '総合技術研究所', title: '現場に合わせて、\n製品の図面を引く。', sub: '注文書と、現場の寸法が届いた。' };
  if (a.traced === null) return { key: 'q', title: '箱の形を、\n指でなぞる。', sub: '点線の、どこから始めてもいい。', hint: '点線をなぞる' };
  const d = t - a.traced, l = a.fit.at(-1), e = t - okAt(a);
  if (d < RISE) return { key: 'r', title: '線が、\n製品になる。', sub: '壁の厚さも鉄筋も、計算して決めた線。' };
  if (d < RISE + LAY) return { key: 'l', title: 'つないでみると、\n3本目が入らない。', sub: 'つなぎ目は、1か所で5mmずつ伸びる。' };
  if (e >= FIT + SHEET) return { key: 'e2', title: 'この図面で、\n工場が動きだす。', sub: '次のバトンは、製造管理へ。', take: e > FIT + SHEET + 0.8 };
  if (e >= FIT) return { key: 'e1', title: '製品の図面が、\nできあがった。', sub: '工場は、この図面どおりにつくる。' };
  if (e >= 0) return { key: 'e0', title: 'ぴったり、\n収まった。', sub: 'つなぎ目2つ分の10mmを、図面で先に見ておく。', good: 1 };
  if (l && t < l.t + DROP) return { key: 'd' + a.fit.length, title: `3本目を、\n${l.mm}mm短くする。`, sub: '図面の上で、もう一度つなぐ。', panel: 1, busy: 1 };
  if (l) return { key: 'n' + a.fit.length, title: l.mm < 10 ? 'まだ、5mm\nはみ出す。' : 'こんどは、\nすき間ができた。', sub: l.mm < 10 ? 'つなぎ目は、いくつある？' : '5mm、短くしすぎた。', panel: 1, bad: 1 };
  return { key: 'a', title: '3本目を、\nどれだけ短くする？', sub: '現場の長さは、変えられない。', panel: 1 };
}
export const state = (t, a) => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, baton: smooth(-0.2, 1.2, t - okAt(a) - FIT - SHEET), batonTint: 4 });

export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, k = smooth(0, 3, t);
  const turn = a.traced === null ? 0 : smooth(0.9, 2.6, t - a.traced) * (1 - smooth(RISE - 0.6, RISE + 0.8, t - a.traced)), side = a.traced === null ? 0 : smooth(RISE, RISE + 1.6, t - a.traced);
  const dist = Math.max((4.95 + 0.45 * side) / (tv * aspect), 10.4), w = dist * tv * aspect;
  return { yaw: 0.02 + 0.03 * Math.sin(AMB.value * 0.17) + 0.34 * turn + 0.1 * side, pitch: 0.05 + 0.12 * (1 - k) + 0.16 * turn + 0.1 * side, dist: dist * (1 + 0.22 * (1 - k)), x: wide ? -w * 0.17 : 0, y: wide ? 2.15 : 1.75, z: 0 };
}

// ---------- なぞる ----------
const C = [[-BW / 2, CY], [BW / 2, CY], [BW / 2, CY + BH], [-BW / 2, CY + BH]], PER = 2 * (BW + BH), CUM = [0, BW, BW + BH, 2 * BW + BH, PER].map((x) => x / PER), mod = (x) => ((x % 1) + 1) % 1;
const at = (s) => { const u = mod(s), i = Math.min(3, CUM.findIndex((c, k) => k < 4 && u < CUM[k + 1])), k = (u - CUM[i]) / (CUM[i + 1] - CUM[i]), p = C[i], q = C[(i + 1) % 4]; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
// 指の場所 p（板の上の x, y）から、なぞった量を進める。線から大きくはずれたら、そこで止まる
export function trace(a, p, t) {
  // from から to までの中で、指にいちばん近い所と、そこまでの距離
  const best = (from, to, pos = at) => { let b = from, m = Infinity; for (let i = 0; i <= 160; i++) { const u = from + ((to - from) * i) / 160, [x, y] = pos(u), k = Math.hypot(x - p.x, y - p.y); if (k < m) { m = k; b = u; } } return [b, m]; };
  if (a.s0 === null) { const [s, m] = best(0, 1); if (m < 0.5) a.s0 = s; return; }
  if (!a.dir) { const d = best(a.s0 - 0.2, a.s0 + 0.2)[0] - a.s0; if (Math.abs(d) > 0.012) { a.dir = Math.sign(d); a.trace = Math.abs(d); } return; }
  const [u, m] = best(a.trace, Math.min(1, a.trace + 0.22), (k) => at(a.s0 + a.dir * k));
  if (m < 0.55) a.trace = u;
  if (a.trace > 0.965) { a.trace = 1; a.traced = t; }
}
// なぞった所までの線分（角でまがる）
function drawn(a) {
  if (a.s0 === null || !a.trace) return [];
  const pts = [at(a.s0)], stops = []; for (let i = 0; i < 4; i++) { const d = mod(a.dir * (CUM[i] - a.s0)); if (d > 1e-6 && d < a.trace) stops.push([d, C[i]]); }
  stops.sort((x, y) => x[0] - y[0]).forEach(([, c]) => pts.push(c)); pts.push(at(a.s0 + a.dir * a.trace));
  return pts.slice(1).map((q, i) => [[...pts[i], BZ], [...q, BZ]]);
}

export function createDs() {
  const { scene, add, B } = createRoom();
  // ---------- 大きな図面の板 ----------
  const PW = 4.7, PH = 3.6, PY = 2.35;
  for (const x of [-1.9, 1.9]) { add(B(0.12, 0.6, 0.12), '#5d6a78', [x, 0.3, -0.08]);   // 板の下だけ（うしろに柱を通すと、輪郭線が表ににじむ）
    add(B(0.16, 0.1, 1.3), '#5d6a78', [x, 0.05, -0.1]); }
  add(B(PW + 0.16, PH + 0.16, 0.1), '#5d6a78', [0, PY, -0.08]);
  const c = document.createElement('canvas'); c.width = 1410; c.height = 1080; const g = c.getContext('2d'); g.fillStyle = '#fdfcf7'; g.fillRect(0, 0, 1410, 1080);
  for (let i = 1; i < 47; i++) { g.strokeStyle = i % 5 ? '#e3ecf3' : '#bfd3e2'; g.lineWidth = i % 5 ? 2 : 3; g.beginPath(); g.moveTo(i * 30, 0); g.lineTo(i * 30, 1080); if (i < 36) { g.moveTo(0, i * 30); g.lineTo(1410, i * 30); } g.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), noOutline(new THREE.MeshBasicMaterial({ map: tex }))); face.position.set(0, PY, 0); scene.add(face);
  // ---------- なぞる線 ----------
  const bar = B(1, 1, 1), ink = (col, o = {}) => noOutline(new THREE.MeshBasicMaterial({ color: col, transparent: true, ...o })), inst = (m, n) => { const x = new THREE.InstancedMesh(bar, m, n); x.frustumCulled = false; scene.add(x); return x; };
  const ND = 52, dash = inst(ink('#8fa9bd'), ND), pen = inst(ink('#26344a'), 6), inner = inst(ink('#26344a'), 8), IN = boxPoints(BW, BH, BT, BC).inner.map(([x, y]) => [x, y + CY, BZ]);
  for (let i = 0; i < ND; i++) { const [x0, y0] = at(i / ND), [x1, y1] = at((i + 0.55) / ND); stroke(dash, i, [[x0, y0, 0.045], [x1, y1, 0.045]], 1, 0.035); }
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), ink(PAL.r)); scene.add(dot);
  const pencil = new THREE.Group(); scene.add(pencil); { const m = add(new THREE.CylinderGeometry(0.05, 0.05, 0.62, 8), PAL.g, [0, 0.47, 0], pencil), n = add(new THREE.ConeGeometry(0.05, 0.16, 8).rotateX(Math.PI), '#f0d9b5', [0, 0.08, 0], pencil); m.castShadow = n.castShadow = false; }
  // ---------- 箱3本と、現場（いまある水路にはさまれた所） ----------
  const S = 0.55, YB = 1.75, ZB = 0.62, geo = boxGeo(BW, BH, BT, BC, 1), boxes = [0, 1, 2].map(() => add(geo, '#d4d1c8', [0, 0, 0]));
  const site = new THREE.Group(); scene.add(site); add(B(GAP + 0.9, 0.12, 1.5), '#b98c60', [0, YB - 0.06, ZB], site); for (const x of [-1, 1]) add(B(0.34, 1.02, 1.36), '#9aa3ab', [x * (GAP / 2 + 0.17), YB + 0.51, ZB], site);
  const seams = [0, 1].map(() => add(B(1, 0.84, 1.2), PAL.o, [0, YB + 0.43, ZB]));
  const over = new THREE.Mesh(B(1, 0.96, 1.42), noOutline(new THREE.MeshBasicMaterial({ color: '#e2452c', transparent: true, opacity: 0.7, depthTest: false }))); over.renderOrder = 12; scene.add(over);
  const small = (txt, dark) => { const s = label(txt, dark); s.scale.multiplyScalar(0.95); scene.add(s); return s; };
  const long = [small('2,000'), small('2,000'), small('2,000')], cut = CUTS.map((mm) => small((2000 - mm).toLocaleString('en-US'), true)), five = [small('5mm', true), small('5mm', true)], span = small('現場の長さ 6,000mm'), bad = [small('10mm はみ出す', true), small('5mm はみ出す', true), small('5mm のすき間', true)];
  // ---------- 人：あなた（設計）と、開発 ----------
  const you = person({ coat: PAL.g, pants: '#2b3040' }), mate = person({ coat: PAL.y, pants: '#2b3040' });
  const ty = label('あなた', true), tm = label('開発');
  for (const [p, s, x, ry] of [[you, ty, -1.62, 2.7], [mate, tm, 1.7, -2.6]]) { p.g.position.set(x, 0, 1.9); p.g.rotation.y = ry; p.g.scale.setScalar(1.45); s.scale.multiplyScalar(1.2); s.position.set(x, 1.24, 1.9); scene.add(p.g, s); }
  const baton = createBaton(); scene.add(baton.group);
  const paper = productSheet(); scene.add(paper.grp);

  const lerp = THREE.MathUtils.lerp;
  function update(t, a, s, cam) {
    const d = a.traced === null ? -1 : t - a.traced, l = a.fit.at(-1), n = a.fit.length, e = t - okAt(a), lay = d - RISE;
    // ---------- 線 ----------
    const segs = drawn(a), flat = d < 0 ? 1 : 1 - smooth(1.4, 2.0, d); for (let i = 0; i < 6; i++) stroke(pen, i, segs[i] ?? [[0, -9, 0], [0, -9, 1]], segs[i] ? 1 : 0, 0.055); pen.instanceMatrix.needsUpdate = true; pen.material.opacity = flat;
    IN.forEach((p, i) => stroke(inner, i, [p, IN[(i + 1) % 8]], d < 0 ? 0 : clamp01((d - 0.2) * 9 - i), 0.045)); inner.instanceMatrix.needsUpdate = true; inner.material.opacity = flat;
    dash.material.opacity = smooth(1.4, 2.6, t) * flat;
    const tip = a.s0 === null ? at(0.02 + 0.1 * smooth(0, 1, (t * 0.45) % 1)) : at(a.s0 + a.dir * a.trace), on = tracing(t, a); dot.visible = pencil.visible = on || (t > 2.6 && t < T0);
    dot.position.set(tip[0], tip[1], 0.07); dot.scale.setScalar(1 + 0.25 * Math.sin(t * 5)); pencil.position.set(tip[0], tip[1], 0.1); pencil.rotation.set(0.5, 0, -0.55);
    // ---------- 箱：なぞった形が立ち上がり、横を向いて並ぶ ----------
    const mm = l ? (t < l.t + 0.35 ? a.fit[n - 2]?.mm ?? 0 : l.mm) : 0, k = l ? smooth(0.35, 0.7, t - l.t) : 1, m0 = a.fit[n - 2]?.mm ?? 0, short = l ? lerp(m0, l.mm, k) : 0, bounce = l ? 0.9 * smooth(0, 0.3, t - l.t) * (1 - smooth(0.7, DROP, t - l.t)) : 0;
    const len = [LEN, LEN, LEN - short * MM], left = [-GAP / 2, -GAP / 2 + LEN + JOINT, -GAP / 2 + 2 * (LEN + JOINT)];
    boxes.forEach((b, i) => {
      const go = i === 0 ? smooth(0, 1.4, lay) : smooth(1.3 + (i - 1) * 0.9, 2.1 + (i - 1) * 0.9, lay), z = len[i];
      b.visible = i === 0 ? d > 1.0 : go > 0; if (!b.visible) return;
      const x = left[i] + z / 2;
      if (i === 0) { const up = smooth(1.0, 2.4, d) * 1.5 + 0.01, q = lerp(1, S, go); b.scale.set(q, q, lerp(up, z, go)); b.rotation.y = (go * Math.PI) / 2; b.position.set(lerp(0, x, go), lerp(CY, YB, go) + 0.5 * Math.sin(go * Math.PI), lerp(up / 2 + 0.02, ZB, go)); }
      else { b.scale.set(S, S, z); b.rotation.y = Math.PI / 2; b.position.set(x + (i === 1 ? (1 - go) * 2.6 : 0), YB + (1 - go) * (i === 1 ? 0.4 : 2.4) + (i === 2 ? bounce : 0), ZB); }
    });
    site.visible = lay > 0.1; const rise = smooth(0.1, 1.0, lay); site.position.y = -0.6 * (1 - rise); site.scale.setScalar(Math.max(1e-3, rise)); site.position.x = 0;
    const seam = [smooth(2.1, 2.5, lay), smooth(3.0, 3.4, lay)]; seams.forEach((m, i) => { m.visible = seam[i] > 0; m.scale.x = Math.max(1e-3, JOINT * seam[i]); m.position.x = left[i + 1] - JOINT / 2; });
    // ---------- はみ出し、すき間 ----------
    const extra = 10 - mm, still = lay > 3.3 && (!l || t >= l.t + DROP || t < l.t); over.visible = still && extra !== 0; if (over.visible) { const w = Math.abs(extra) * MM; over.scale.x = w; over.position.set(GAP / 2 + (extra > 0 ? w / 2 : -w / 2), YB + 0.48, ZB); over.material.opacity = 0.55 + 0.25 * Math.sin(t * 6); }
    // ---------- 数字の札 ----------
    const tag = (q, vis, x, y, z = ZB + 0.8) => { q.visible = vis; if (vis) q.position.set(x, y, z); }, num = lay > 2.2 && e < FIT;
    tag(long[0], num, left[0] + LEN / 2, YB + 0.42); tag(long[1], num, left[1] + LEN / 2, YB + 0.42); tag(long[2], num && lay > 3.1 && mm === 0, left[2] + LEN / 2 - 0.1, YB + 0.42); cut.forEach((q, i) => tag(q, num && mm === CUTS[i], left[2] + len[2] / 2, YB + 0.42 + bounce));
    five.forEach((q, i) => tag(q, num && seam[i] > 0.9, left[i + 1] - JOINT / 2, YB + 1.12)); tag(span, num, 0, YB - 0.24);
    bad.forEach((q, i) => tag(q, over.visible && (extra === 10 ? 0 : extra === 5 ? 1 : 2) === i, GAP / 2 - 0.42, YB + 1.42));
    // ---------- 人 ----------
    const joy = e >= 0 && e < 2.2 ? Math.abs(Math.sin(e * 5.4)) * (1 - e / 2.2) : 0, sad = over.visible && l && t < l.t + 4;
    [you, mate].forEach((p, i) => { p.g.position.y = 0.16 * joy; p.head.rotation.z = sad ? 0.3 * (i ? -1 : 1) : 0; p.head.rotation.x = 0.03 * Math.sin(AMB.value * 1.4 + i * 2); p.armL.rotation.set(-2.6 * joy, 0, -0.16); p.armR.rotation.set(-2.6 * joy - (on && !i ? 2.0 + 0.2 * Math.sin(t * 4) : 0), 0, 0.16); });
    ty.visible = tm.visible = e < FIT;
    baton.update(s, 1);
    const w = e - FIT; paper.place(smooth(0, 0.7, w) * (1 - smooth(SHEET - 0.6, SHEET, w)), smooth(1.5, 1.8, w), cam);
  }
  return { scene, update };
}
