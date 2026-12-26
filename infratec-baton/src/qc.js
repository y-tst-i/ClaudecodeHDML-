import * as THREE from 'three';
import { AMB, noOutline } from './toon.js';
import { smooth, clamp01, mulberry32, PAL } from './town.js';
import { createRoom } from './room.js';
import { boxGeo } from './box.js';
import { person, label } from './se.js';
import { createBaton } from './baton.js';

// 6つ目の仕事「品質管理」：毎日つくるテストピースの耐久試験。割れるまで力をかけて、基準の線をこえるか確かめる。
// 基準を下回ることは、ほとんどない。それでも毎日やる、という話にする（不合格は出さない）。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { hold: 押し始めた時刻 | null, rel: { t, v } | null（とちゅうではなした時刻と、その時の力）, ends: [こわれた時刻], miss: 時刻 | null（明日は休むと答えた）, stop: 時刻 | null（明日も確かめると答えた） }

const I1 = 4.8, GO = 9.8, FULL = 2.6, NEXT = 2.3, N = 3, E0 = 5.4, E1 = 5.0, LINE = 0.6;
const STRONG = [0.8, 0.86, 0.78];   // 割れる力（1で針がふりきれる）。3つとも、基準をこえる
const DAYS = ['1本目の箱をつくった日', '2本目の箱をつくった日', '3本目の箱をつくった日'];
const startOf = (a, i) => (i === 0 ? GO : a.ends[i - 1] + NEXT);
export const CARDS = [{ t: 'ずっと合格だから、|明日は休む。' }, { t: '明日も、|同じように確かめる。', ok: 1 }];
export const pressing = (t, a) => a.ends.length < N && t >= startOf(a, a.ends.length) + 0.6;
export const asking = (t, a) => a.ends.length === N && a.stop === null && t >= a.ends[N - 1] + NEXT;
export const stops = (a) => [I1, GO, ...(a.stop === null ? [] : [a.stop + E0, a.stop + E0 + E1])];
// 力の強さ（針の位置）0〜1
function load(t, a) {
  if (a.hold !== null) return clamp01((t - a.hold) / FULL);
  const n = a.ends.length, b = a.ends[n - 1];
  if (n === N) return STRONG[N - 1] * (a.stop === null ? 1 : 1 - smooth(0.2, 0.9, t - a.stop));
  if (n && t < b + NEXT - 0.2) return STRONG[n - 1] * (1 - smooth(NEXT - 0.8, NEXT - 0.2, t - b));   // 割れた所で針が止まり、次の前に0へ戻る
  return a.rel ? a.rel.v * (1 - smooth(0, 0.4, t - a.rel.t)) : 0;
}
// 毎フレーム：押しつづけて、こわれる力に届いたら、その時刻を覚える
export function step(t, a) { const n = a.ends.length; if (a.hold !== null && n < N && (t - a.hold) / FULL >= STRONG[n]) { a.ends.push(a.hold + STRONG[n] * FULL); a.hold = null; a.rel = null; return n; } return -1; }
export function press(t, a) { if (pressing(t, a) && a.hold === null) a.hold = t; }
export function release(t, a) { if (a.hold !== null) { a.rel = { t, v: load(t, a) }; a.hold = null; } }

// 結果の表：[名前, 結果, good | bad | '']
export const table = (t, a) => ['1本目', '2本目', '3本目', '明日'].map((n, i) => (a.ends.length <= i || t < a.ends[i] + 0.6 ? [n, '－', ''] : [n, '○ 合格', 'good']));
// 「明日も確かめる」と答えたあと：合格した日が、つづいていく（○の数）
export const days = (t, a) => (a.stop === null ? 0 : 3 + Math.floor(37 * smooth(0.8, 4.4, t - a.stop)));
export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < I1) return { key: 'i0', who: '工場の試験室', title: '箱と同じ材料で、\n見本をつくる。', sub: '筒の形の見本を「テストピース」という。' };
  if (t < GO) return { key: 'i1', title: '毎日つくって、\n毎日、耐久試験。', sub: '割れるまで力をかけて、どこまで耐えるかを見る。' };
  const n = a.ends.length;
  if (a.stop !== null) {
    const e = t - a.stop;
    if (e >= E0 + E1) return { key: 'e2', title: '合格した3本が、\nあの町へ向かう。', sub: '6つ目の仕事まで、バトンがつながった。', take: e > E0 + E1 + 0.8 };
    if (e >= E0) return { key: 'e1', title: '毎日の合格が、\n町の安心になる。', sub: '土の中で、何十年も使う物だから。' };
    return { key: 'e0', title: 'それでも、\n毎日確かめる。', sub: 'つくった日は、必ず試験をする。', good: 1 };
  }
  if (n === N && t >= a.ends[N - 1] + NEXT) return a.miss !== null ? { key: 'm', title: '本当に、\n休んでいい？', sub: '土の中に入れたら、もう確かめられない。', cards: 1, bad: 1 } : { key: 'c', who: '3日つづけて、合格', title: '基準を下回ることは、\nほとんどない。', sub: '明日の試験は、どうする？', cards: 1 };
  if (n && t < a.ends[n - 1] + NEXT) return { key: 'b' + n, who: DAYS[n - 1], title: '合格。', sub: '線をこえるまで、割れなかった。', good: 1 };
  return { key: 'q' + n, who: DAYS[n], title: n ? '次の日の見本。' : 'ボタンを長押しして、\n力をかける。', sub: '赤い線をこえるまで割れなければ、合格。', press: 1 };
}
export const BATON = new THREE.Vector3(0, 3.5, 1.3);
export const state = (t, a) => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, baton: a.stop === null ? 0 : smooth(-0.2, 1.2, t - a.stop - E0 - E1), batonTint: 6 });
export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, dist = Math.max(4.95 / (tv * aspect), 10.4), w = dist * tv * aspect, k = smooth(0, 3, t), near = (wide ? 0.02 : 0.09) * load(t, a);
  return { yaw: 0.1 + 0.03 * Math.sin(AMB.value * 0.17), pitch: 0.2 + 0.1 * (1 - k), dist: dist * (1 + 0.2 * (1 - k) - near), x: wide ? -w * 0.17 : 0, y: wide ? 1.95 : aspect < 0.52 ? 1.5 : 2.15, z: 0 };   // 短い画面のスマホは、基準の線が文にかくれないように下げる
}

export function createQc() {
  const { scene, add, B } = createRoom(), lerp = THREE.MathUtils.lerp;
  // ---------- 試験機：台、2本の柱、上の板、下から上がる板 ----------
  const MX = 0.95, M = new THREE.Group(); M.position.set(MX, 0, 0.2); scene.add(M);
  add(B(1.5, 0.8, 1.0), '#4f6f93', [0, 0.4, 0], M); add(B(1.3, 0.1, 0.8), '#3b4048', [0, 0.85, 0], M);
  for (const x of [-0.58, 0.58]) add(new THREE.CylinderGeometry(0.075, 0.075, 1.9, 20), '#cfd6dc', [x, 1.8, 0], M);
  add(B(1.5, 0.42, 0.72), '#4f6f93', [0, 2.75, 0], M); add(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 24), '#cfd6dc', [0, 2.4, 0], M); add(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 28), '#8b98a5', [0, 2.16, 0], M);
  const ram = new THREE.Group(); M.add(ram); add(new THREE.CylinderGeometry(0.14, 0.14, 0.6, 24), '#cfd6dc', [0, -0.35, 0], ram); add(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 28), '#8b98a5', [0, 0, 0], ram);
  // ---------- テストピース：機械の中の1本と、つぶれた時のかけら ----------
  const PR = 0.24, PH = 0.72, pgeo = new THREE.CylinderGeometry(PR, PR, PH, 28), TONE = ['#cbc8bf', '#c4c1b8', '#d0cdc4', '#bdbab0'], piece = add(pgeo, TONE[0], [0, 0, 0], M);
  const cone = [1, -1].map((s) => add(new THREE.CylinderGeometry(s > 0 ? PR : 0.1, s > 0 ? 0.1 : PR, PH * 0.44, 20), TONE[0], [0, 0, 0], M));
  const NS = 26, rnd = mulberry32(61), SH = Array.from({ length: NS }, () => ({ a: rnd() * 6.283, v: 0.5 + rnd() * 1.1, u: 0.4 + rnd() * 1.4, y: rnd() * 0.5, s: 0.05 + rnd() * 0.09, r: rnd() * 9 })), shard = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), piece.material.clone(), NS); shard.frustumCulled = false; shard.castShadow = true; M.add(shard);
  // 力の向きの矢印（上と下から、はさんで押す）
  const force = [1, -1].map((d) => { const g = new THREE.Group(); for (const [q, y] of [[new THREE.CylinderGeometry(0.075, 0.075, 0.26, 16), 0.2], [new THREE.ConeGeometry(0.17, 0.22, 20).rotateX(Math.PI), 0]]) add(q, PAL.o, [0, y, 0], g).castShadow = false; g.position.z = 0.62; g.rotation.z = d > 0 ? 0 : Math.PI; M.add(g); return g; });
  // ---------- 大きな針の盤 ----------
  const D = new THREE.Group(); D.position.set(-1.15, 2.35, -0.2); scene.add(D); add(B(0.14, 1.4, 0.14), '#5d6a78', [0, -1.65, -0.1], D); add(B(0.9, 0.08, 0.6), '#5d6a78', [0, -2.31, 0], D);
  add(new THREE.CylinderGeometry(1.06, 1.06, 0.14, 56).rotateX(Math.PI / 2), '#4f6f93', [0, 0, -0.08], D);
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), A0 = Math.PI * 0.75, SP = Math.PI * 1.5;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const dial = () => {
    g.fillStyle = '#fdfcf7'; g.fillRect(0, 0, 512, 512); g.lineWidth = 36; g.strokeStyle = '#d9dee2'; g.beginPath(); g.arc(256, 256, 198, A0, A0 + SP * LINE); g.stroke(); g.strokeStyle = '#7cc08a'; g.beginPath(); g.arc(256, 256, 198, A0 + SP * LINE, A0 + SP); g.stroke();
    for (let i = 0; i <= 30; i++) { const k = A0 + (SP * i) / 30, r = i % 5 ? 170 : 154; g.strokeStyle = '#26344a'; g.lineWidth = i % 5 ? 4 : 7; g.beginPath(); g.moveTo(256 + Math.cos(k) * 180, 256 + Math.sin(k) * 180); g.lineTo(256 + Math.cos(k) * r, 256 + Math.sin(k) * r); g.stroke(); }
    const k = A0 + SP * LINE; g.strokeStyle = '#e2452c'; g.lineWidth = 12; g.beginPath(); g.moveTo(256 + Math.cos(k) * 136, 256 + Math.sin(k) * 136); g.lineTo(256 + Math.cos(k) * 222, 256 + Math.sin(k) * 222); g.stroke();
    g.fillStyle = '#e2452c'; g.font = '900 40px "Noto Sans JP", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('基準', 256 + Math.cos(k) * 92 + 6, 256 + Math.sin(k) * 96); g.fillStyle = '#26344a'; g.font = '900 38px "Noto Sans JP", sans-serif'; g.fillText('力', 256, 408); tex.needsUpdate = true;
  }; dial(); document.fonts?.load('900 40px "Noto Sans JP"', '基準力').then(dial, () => {});
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.97, 56), noOutline(new THREE.MeshBasicMaterial({ map: tex }))); face.position.z = 0.01; D.add(face);
  const needle = new THREE.Group(); needle.position.z = 0.05; D.add(needle); const nm = noOutline(new THREE.MeshBasicMaterial({ color: '#26344a' })), hand = new THREE.Mesh(B(0.8, 0.045, 0.02), nm); hand.position.x = 0.3; needle.add(hand, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 24).rotateX(Math.PI / 2), nm));
  // ---------- うしろの製品：箱3本と、側溝 ----------
  const geo = boxGeo(2.1, 1.5, 0.24, 0.17, 1), X = [-1.98, -0.68, 0.62, 1.92]; for (const i of [0, 1, 2]) add(geo, '#d4d1c8', [X[i], 0, -2.7]).scale.set(0.5, 0.5, i === 2 ? 0.72 : 0.86);
  const u = new THREE.Shape([[-0.42, 0], [0.42, 0], [0.42, 0.55], [0.28, 0.55], [0.24, 0.13], [-0.24, 0.13], [-0.28, 0.55], [-0.42, 0.55]].map((p) => new THREE.Vector2(...p))); add(new THREE.ExtrudeGeometry(u, { depth: 0.8, bevelEnabled: false }), '#c4c8c6', [X[3], 0, -3.1]);
  // 次の見本をならべた台
  add(B(1.9, 0.1, 0.5), '#8c98a3', [-1.2, 0.62, 1.0]); for (const x of [-2.0, -0.4]) add(B(0.08, 0.58, 0.4), '#5d6a78', [x, 0.29, 1.0]);
  const rack = [0, 1, 2, 3].map((i) => { const m = add(pgeo, TONE[i], [-1.86 + i * 0.44, 0.67 + PH * 0.31, 1.0]); m.scale.setScalar(0.62); return m; });
  // ---------- 人 ----------
  const you = person({ coat: PAL.r, pants: '#2b3040', helmet: '#ffffff' }), mate = person({ coat: '#5c7fa3', pants: '#3d4654', helmet: PAL.y }), ty = label('あなた', true), tm = label('工場の人');
  for (const [p, s, x, ry] of [[you, ty, 0.0, 2.7], [mate, tm, 1.85, -2.7]]) { p.g.position.set(x, 0, 1.9); p.g.rotation.y = ry; p.g.scale.setScalar(1.45); s.scale.multiplyScalar(1.2); s.position.set(x, 1.24, 1.9); scene.add(p.g, s); }
  const baton = createBaton(); scene.add(baton.group);

  const o = new THREE.Object3D();
  function update(t, a, s) {
    const n = a.ends.length, v = load(t, a), b = a.ends[n - 1], next = n === N ? (a.stop ?? Infinity) + 1 : startOf(a, n), showBroke = n > 0 && t < next - 0.5, i = showBroke ? n - 1 : Math.min(3, n), k = showBroke ? t - b : -1;
    needle.rotation.z = -(A0 + SP * (v + (a.hold !== null ? 0.004 * Math.sin(t * 40) : 0)));
    // 見本：台から機械へ移る。力がかかると少し縮み、限界でくだける
    const come = showBroke ? 1 : t < GO - 0.6 ? 0 : smooth(-0.6, 0.5, t - next), y0 = 0.98 + PH / 2; ram.position.y = lerp(0.93, 1.3, come) - (showBroke ? 0 : 0); const py = ram.position.y + 0.05 + PH / 2, squash = 1 - 0.05 * v;
    piece.visible = !showBroke && come > 0; piece.material.color.set(TONE[i]); piece.scale.y = squash; piece.position.set(lerp(-1.2, 0, come), lerp(y0, py, come) + 0.5 * Math.sin(come * Math.PI) - (PH * (1 - squash)) / 2, lerp(0.8, 0, come));
    cone.forEach((m, j) => { m.visible = showBroke; m.position.set(0, py + (j ? -0.24 : 0.2) * PH - 0.03, 0); m.rotation.z = (j ? -0.06 : 0.09) * smooth(0, 0.2, k); });
    shard.visible = showBroke; if (showBroke) { SH.forEach((q, j) => { const f = Math.min(k, 1.6), gy = py - 0.1 + (q.y - 0.25) + q.u * f - 4.9 * f * f, floor = Math.hypot(Math.cos(q.a) * q.v * f, Math.sin(q.a) * q.v * f) < 0.6 ? 0.94 : 0.06; o.position.set(Math.cos(q.a) * (0.2 + q.v * f), Math.max(floor, gy), Math.sin(q.a) * (0.2 + q.v * f)); o.rotation.set(q.r + f * 6, f * 5, 0); o.scale.setScalar(q.s); o.updateMatrix(); shard.setMatrixAt(j, o.matrix); }); shard.instanceMatrix.needsUpdate = true; }
    rack.forEach((m, j) => { m.visible = j > i || (j === i && come === 0 && !showBroke); });
    force.forEach((g, j) => { const q = showBroke || n === N ? 0 : smooth(0.02, 0.2, v), push = a.hold !== null ? 0.05 * Math.sin(t * 9) : 0; g.visible = q > 0.02; g.scale.setScalar(Math.max(0.01, q * (0.8 + 0.6 * v))); g.position.y = j ? 0.62 + push : 2.52 - push; });
    // 人
    const e = a.stop === null ? -1 : t - a.stop - E0 - E1, ok = n && a.stop === null ? t - b : -1, joy = e >= 0 && e < 2.2 ? Math.abs(Math.sin(e * 5.4)) * (1 - e / 2.2) : ok >= 0 && ok < 1.1 ? 0.6 * Math.abs(Math.sin(ok * 5.7)) * (1 - ok / 1.1) : 0;
    [you, mate].forEach((p, j) => { p.g.position.y = 0.16 * joy; p.head.rotation.z = 0; p.head.rotation.x = 0.03 * Math.sin(AMB.value * 1.4 + j * 2); p.armL.rotation.set(-2.6 * joy, 0, -0.16); p.armR.rotation.set(-2.6 * joy - (a.hold !== null && !j ? 1.5 : a.stop !== null && !j && t - a.stop < 3 ? 1.6 : 0), 0, 0.16); });
    if (a.hold !== null) M.position.x = MX + 0.006 * v * Math.sin(t * 70); else M.position.x = MX;
    baton.update(s, 1);
  }
  return { scene, update };
}
