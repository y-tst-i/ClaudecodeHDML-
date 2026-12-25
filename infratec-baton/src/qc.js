import * as THREE from 'three';
import { AMB, noOutline } from './toon.js';
import { smooth, clamp01, PAL } from './town.js';
import { createRoom } from './room.js';
import { boxGeo } from './box.js';
import { person, label } from './se.js';
import { createBaton } from './baton.js';

// 6つ目の仕事「品質管理」：毎日つくるテストピースの耐久試験。基準の線まで力をかけて、耐えるか確かめる（見本は割れない）。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { hold: 押し始めた時刻 | null, rel: { t, v } | null（とちゅうではなした時刻と、その時の力）, ends: [1つずつの試験が終わった時刻], miss: 時刻 | null（出すと答えた）, stop: 時刻 | null（止めた） }

const I1 = 4.8, GO = 9.8, FULL = 3, NEXT = 2.8, SEE = 1.5, E0 = 4.6, E1 = 5.0, LINE = 0.6;
const CAP = [0.7, 0.7, 0.7, 0.47], END = [0.7, 0.7, 0.7, 0.85];   // 針が上がる所までと、試験が終わる所（1で針がふりきれる）。最後の1つだけ、押しつづけても線の手前で針が止まる
const DAYS = ['1本目の箱をつくった日', '2本目の箱をつくった日', '3本目の箱をつくった日', '別の町の注文をつくった日'];
const startOf = (a, i) => (i === 0 ? GO : a.ends[i - 1] + NEXT);
export const CARDS = [{ t: 'このまま、|出荷する。' }, { t: '出荷を、|止める。', ok: 1 }];
export const pressing = (t, a) => a.ends.length < 4 && t >= startOf(a, a.ends.length) + 0.6;
export const asking = (t, a) => a.ends.length === 4 && a.stop === null && t >= a.ends[3] + SEE;
export const stops = (a) => [I1, GO, ...(a.stop === null ? [] : [a.stop + E0, a.stop + E0 + E1])];
// 力の強さ（針の位置）0〜1
function load(t, a) {
  const n = a.ends.length, b = a.ends[n - 1];
  if (a.hold !== null) return Math.min(clamp01((t - a.hold) / FULL), CAP[n]);
  if (n) { const v = CAP[n - 1]; if (n === 4) return v; if (t < b + NEXT - 0.8) return v * (1 - smooth(NEXT - 1.7, NEXT - 1.0, t - b)); }   // 合格したら、針は0へ戻る。届かなかった時は、止まったまま
  return a.rel ? a.rel.v * (1 - smooth(0, 0.4, t - a.rel.t)) : 0;
}
// 毎フレーム：押しつづけて、試験が終わる所まで来たら、その時刻を覚える
export function step(t, a) { const n = a.ends.length; if (a.hold !== null && n < 4 && (t - a.hold) / FULL >= END[n]) { a.ends.push(a.hold + END[n] * FULL); a.hold = null; a.rel = null; return n; } return -1; }
export function press(t, a) { if (pressing(t, a) && a.hold === null) a.hold = t; }
export function release(t, a) { if (a.hold !== null) { a.rel = { t, v: load(t, a) }; a.hold = null; } }

// 結果の表：[名前, 結果, good | bad | '']
export const table = (t, a) => ['1本目', '2本目', '3本目', '別の町'].map((n, i) => (a.ends.length <= i || t < a.ends[i] + 0.6 ? [n, '－', ''] : i < 3 ? [n, '○ 合格', 'good'] : [n, a.stop === null ? '× 不合格' : '× 出荷停止', 'bad']));
export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < I1) return { key: 'i0', who: '工場の試験室', title: '箱と同じ材料で、\n見本をつくる。', sub: '筒の形の見本を「テストピース」という。' };
  if (t < GO) return { key: 'i1', title: '毎日つくって、\n毎日、耐久試験。', sub: 'ぐっと力をかけて、その日の箱が丈夫かを確かめる。' };
  const n = a.ends.length;
  if (a.stop !== null) {
    const e = t - a.stop;
    if (e >= E0 + E1) return { key: 'e2', title: '合格した3本が、\nあの町へ向かう。', sub: '6つ目の仕事まで、バトンがつながった。', take: e > E0 + E1 + 0.8 };
    if (e >= E0) return { key: 'e1', title: '止めるのも、\n品質管理の仕事。', sub: '毎日確かめているから、何十年も安心して使える。' };
    return { key: 'e0', title: '出荷を、止めた。', sub: '原因を調べて、つくり直す。', good: 1 };
  }
  if (n === 4 && t >= a.ends[3] + SEE) return a.miss !== null ? { key: 'm', title: '本当に、\n出していい？', sub: '土の中で、何十年も使われる物。', cards: 1, bad: 1 } : { key: 'c', who: DAYS[3], title: '基準の線に、\n届かなかった。', sub: 'この日の製品を、どうする？', cards: 1 };
  if (n && t < a.ends[n - 1] + (n < 4 ? NEXT : 99)) return n < 4 ? { key: 'b' + n, who: DAYS[n - 1], title: '合格。', sub: '基準の力に、しっかり耐えた。', good: 1 } : { key: 'b4', who: DAYS[3], title: '針が、\n止まった。', sub: '押しつづけても、線に届かない。', bad: 1 };
  return { key: 'q' + n, who: DAYS[n], title: n ? '次の日の見本。' : 'ボタンを長押しして、\n力をかける。', sub: '赤い線まで耐えれば、合格。', press: 1 };
}
export const BATON = new THREE.Vector3(0, 3.5, 1.3);
export const state = (t, a) => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, baton: a.stop === null ? 0 : smooth(-0.2, 1.2, t - a.stop - E0 - E1), batonTint: 6 });
export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, dist = Math.max(4.95 / (tv * aspect), 10.4), w = dist * tv * aspect, k = smooth(0, 3, t), near = 0.1 * load(t, a);
  return { yaw: 0.1 + 0.03 * Math.sin(AMB.value * 0.17), pitch: 0.2 + 0.1 * (1 - k), dist: dist * (1 + 0.2 * (1 - k) - near), x: wide ? -w * 0.17 : 0, y: wide ? 1.95 : 1.5, z: 0 };
}

export function createQc() {
  const { scene, add, B } = createRoom(), lerp = THREE.MathUtils.lerp;
  // ---------- 試験機：台、2本の柱、上の板、下から上がる板 ----------
  const MX = 0.95, M = new THREE.Group(); M.position.set(MX, 0, 0.2); scene.add(M);
  add(B(1.5, 0.8, 1.0), '#4f6f93', [0, 0.4, 0], M); add(B(1.3, 0.1, 0.8), '#3b4048', [0, 0.85, 0], M);
  for (const x of [-0.58, 0.58]) add(new THREE.CylinderGeometry(0.075, 0.075, 1.9, 20), '#cfd6dc', [x, 1.8, 0], M);
  add(B(1.5, 0.42, 0.72), '#4f6f93', [0, 2.75, 0], M); add(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 24), '#cfd6dc', [0, 2.4, 0], M); add(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 28), '#8b98a5', [0, 2.16, 0], M);
  const ram = new THREE.Group(); M.add(ram); add(new THREE.CylinderGeometry(0.14, 0.14, 0.6, 24), '#cfd6dc', [0, -0.35, 0], ram); add(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 28), '#8b98a5', [0, 0, 0], ram);
  // ---------- テストピース：台と機械を行き来する。力の向きの矢印 ----------
  const PR = 0.24, PH = 0.72, pgeo = new THREE.CylinderGeometry(PR, PR, PH, 28), TONE = ['#cbc8bf', '#c4c1b8', '#d0cdc4', '#bdbab0'];
  const force = [1, -1].map((d) => { const g = new THREE.Group(), m = [[new THREE.CylinderGeometry(0.075, 0.075, 0.26, 16), 0.2], [new THREE.ConeGeometry(0.17, 0.22, 20).rotateX(Math.PI), 0]].map(([q, y]) => add(q, PAL.o, [0, y, 0], g)); m.forEach((x) => { x.castShadow = false; }); g.position.z = 0.62; g.rotation.z = d > 0 ? 0 : Math.PI; M.add(g); return g; });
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
  // ---------- うしろの製品：箱3本と、別の町の側溝 ----------
  const geo = boxGeo(2.1, 1.5, 0.24, 0.17, 1), X = [-1.98, -0.68, 0.62, 1.92]; for (const i of [0, 1, 2]) add(geo, '#d4d1c8', [X[i], 0, -2.7]).scale.set(0.5, 0.5, i === 2 ? 0.72 : 0.86);
  const u = new THREE.Shape([[-0.42, 0], [0.42, 0], [0.42, 0.55], [0.28, 0.55], [0.24, 0.13], [-0.24, 0.13], [-0.28, 0.55], [-0.42, 0.55]].map((p) => new THREE.Vector2(...p))); add(new THREE.ExtrudeGeometry(u, { depth: 0.8, bevelEnabled: false }), '#c4c8c6', [X[3], 0, -3.1]);
  // 見本をならべた台
  add(B(1.9, 0.1, 0.5), '#8c98a3', [-1.2, 0.62, 1.0]); for (const x of [-2.0, -0.4]) add(B(0.08, 0.58, 0.4), '#5d6a78', [x, 0.29, 1.0]);
  const slot = (i) => [-1.86 + i * 0.44, 0.67 + PH * 0.31, 1.0], rack = [0, 1, 2, 3].map((i) => add(pgeo, TONE[i], slot(i)));
  // ---------- 人 ----------
  const you = person({ coat: PAL.r, pants: '#2b3040', helmet: '#ffffff' }), mate = person({ coat: '#5c7fa3', pants: '#3d4654', helmet: PAL.y }), ty = label('あなた', true), tm = label('工場の人');
  for (const [p, s, x, ry] of [[you, ty, 0.0, 2.7], [mate, tm, 1.85, -2.7]]) { p.g.position.set(x, 0, 1.9); p.g.rotation.y = ry; p.g.scale.setScalar(1.45); s.scale.multiplyScalar(1.2); s.position.set(x, 1.24, 1.9); scene.add(p.g, s); }
  const baton = createBaton(); scene.add(baton.group);

  function update(t, a, s) {
    const n = a.ends.length, v = load(t, a), b = a.ends[n - 1];
    needle.rotation.z = -(A0 + SP * (v + (a.hold !== null ? 0.004 * Math.sin(t * 40) : 0)));
    // 見本：台から機械へ移り、試験が終わると、そのままの形で台へ戻る（割れない）。届かなかった1つは、機械に残す
    const inside = rack.map((m, j) => (n < j || t < GO - 0.6 ? 0 : smooth(-0.6, 0.5, t - startOf(a, j)) * (n > j && j < 3 ? 1 - smooth(NEXT - 1.7, NEXT - 0.7, t - a.ends[j]) : 1)));
    ram.position.y = lerp(0.93, 1.3, Math.max(...inside)) + 0.035 * smooth(0, 0.08, v);
    rack.forEach((m, j) => { const k = inside[j], [x, y, z] = slot(j); m.position.set(lerp(x, MX, k), lerp(y, ram.position.y + 0.05 + PH / 2, k) + 0.6 * Math.sin(k * Math.PI), lerp(z, 0.2, k)); m.scale.setScalar(lerp(0.62, 1, k)); });
    force.forEach((g, j) => { const q = smooth(0.02, 0.2, v), push = 0.05 * Math.sin(t * 9) * (a.hold !== null ? 1 : 0); g.visible = q > 0.02 && n < 4; g.scale.setScalar(q * (0.8 + 0.6 * v)); g.position.y = j ? 0.62 + push : 2.52 - push; });
    // 人
    const e = a.stop === null ? -1 : t - a.stop - E0 - E1, ok = n && n < 4 ? t - b : -1, joy = e >= 0 && e < 2.2 ? Math.abs(Math.sin(e * 5.4)) * (1 - e / 2.2) : ok >= 0 && ok < 1.1 ? 0.6 * Math.abs(Math.sin(ok * 5.7)) * (1 - ok / 1.1) : 0, sad = n === 4 && a.stop === null;
    [you, mate].forEach((p, j) => { p.g.position.y = 0.16 * joy; p.head.rotation.z = sad ? 0.3 * (j ? -1 : 1) : 0; p.head.rotation.x = 0.03 * Math.sin(AMB.value * 1.4 + j * 2); p.armL.rotation.set(-2.6 * joy, 0, -0.16); p.armR.rotation.set(-2.6 * joy - (a.hold !== null && !j ? 1.5 : a.stop !== null && !j && t - a.stop < 3 ? 1.6 : 0), 0, 0.16); });
    if (a.hold !== null) M.position.x = MX + 0.006 * v * Math.sin(t * 70); else M.position.x = MX;
    baton.update(s, 1);
  }
  return { scene, update };
}
