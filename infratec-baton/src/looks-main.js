import * as THREE from 'three';
import { createTown, smooth, clamp01, CROSS } from './town.js';
import { GRAIN, PSCALE } from './grain.js';
import { applyLook } from './looks.js';

// テイストの見比べ用（社内用・静止画）：?look=base|model|night|anime&t=11
// 「大雨の夜」の同じ瞬間を、同じカメラで描く。時間割とカメラは main.js と同じ式。
const q = new URLSearchParams(location.search);
const look = q.get('look') ?? 'base', t = +(q.get('t') ?? 11);
const T = { rise: 3.2, crack: 7.0, fall: 8.8, flood: 9.7, split: 13.0, req: 16.0, baton: 18.6 };
const ease = (x) => 1 - (1 - clamp01(x)) ** 3;
const s = {
  rain: smooth(0, 2.6, t) * (1 - 0.55 * smooth(T.split, T.req + 2, t)),
  level: smooth(T.rise, T.crack + 0.6, t) * (1 - 0.3 * smooth(T.fall + 1, T.fall + 3, t)),
  crack: smooth(T.crack + 0.3, T.fall - 0.1, t), fall: t >= T.fall ? t - T.fall : -1,
  flood: t >= T.flood ? 0.4 + 4.4 * ease((t - T.flood) / 5) : 0, stopCars: t >= T.fall,
  decoShow: 0.1, pad: 0, baton: 0,
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pr = Math.min(2, devicePixelRatio || 1);
renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 1, 300);
GRAIN.value = pr; PSCALE.value = (innerHeight * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(16)));

const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), a = cam.aspect;
let dist = a < 0.8 ? Math.max(5.6 / (tv * a), 8 / tv) : Math.max(10.5 / (tv * a), 7.6 / tv);
const k = smooth(T.crack - 1.2, T.fall + 0.6, t), back = smooth(T.split - 0.5, T.req + 1, t);
const yaw = THREE.MathUtils.lerp(0.62 + Math.sin(t * 0.07) * 0.18, 0.38, k), pitch = THREE.MathUtils.lerp(0.86, 0.6, k) + back * 0.12;
dist *= THREE.MathUtils.lerp(1, 0.5, k) + back * 0.18;
const TGT = new THREE.Vector3(0.4, -0.4, 0.3).lerp(new THREE.Vector3(CROSS.x, -0.2, CROSS.z), k * (1 - back * 0.4));
cam.position.set(TGT.x + Math.sin(yaw) * Math.cos(pitch) * dist, TGT.y + Math.sin(pitch) * dist, TGT.z + Math.cos(yaw) * Math.cos(pitch) * dist);
cam.lookAt(TGT);

const town = createTown();
town.update(t, s);
town.state = s;
const render = applyLook(town, look, renderer, cam);
if (look === 'base') town.scene.background.set('#d6dce1').lerp(new THREE.Color('#ffffff'), 1 - s.rain * 0.9);
render(); requestAnimationFrame(() => { render(); window.__done = true; });
