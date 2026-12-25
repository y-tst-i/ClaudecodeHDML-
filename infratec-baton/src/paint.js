import * as THREE from 'three';
import duskUrl from './assets/paint/sky_dusk.webp';
import stormUrl from './assets/paint/sky_storm.webp';
import wallUrl from './assets/paint/wall.webp';
import roofUrl from './assets/paint/roof.webp';
import roadUrl from './assets/paint/road.webp';

// 手描きの素材5枚（空2・質感3）。最初の1コマの前に全部読む（絵が途中で変わらないように）。
// 元の絵は 1536×1024（空）と 1024×1024（質感）の PNG。スマホ用に WebP にし、質感は 512×512 にした。
// 壁だけは筆のむらが見えるよう、濃淡を3倍にしてある（明るさの平均は元のまま）。
async function load(url) { const i = new Image(); i.src = url; await i.decode(); return i; }
function tile(img) { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; return t; }
function sky(img) { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }

export async function loadPaint() {
  const [dusk, storm, wall, roof, road] = await Promise.all([duskUrl, stormUrl, wallUrl, roofUrl, roadUrl].map(load));
  return { dusk: sky(dusk), storm: sky(storm), wall, roof: tile(roof), road: tile(road) };   // wall は窓の絵の下に敷くので画像のまま
}
// 灰色の絵に家の色を掛けると暗くなる。その分を戻す倍率（平均の明るさ 0〜255 から）
export const lift = (avg) => { const k = 1 / new THREE.Color().setRGB(avg / 255, 0, 0, THREE.SRGBColorSpace).r; return new THREE.Color(k, k, k); };
