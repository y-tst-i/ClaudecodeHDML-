// 同じ体験を、雰囲気だけ変えて書き出すための「見た目の設定」。
//   orange    … 最初の版（オレンジの世界の模型）
//   gallery   … 打ち放し：明るいグレーの建築写真。白い建築模型の街、明朝の見出し
//   blueprint … 設計図：紺の紙に白い線。面は塗らず、輪郭と寸法線で描く
//   riso      … リソグラフ：ピンクと青の2色刷り。網点と版ズレ
// ビルド時に LOOK=gallery のように選ぶ（開発中は ?look=gallery でも切り替えられる）。

// リソの色：紙にピンク（a）と青（b）のインクを重ねたときの色をつくる
const PAPER = [0.953, 0.929, 0.878], PINK = [1, 0.282, 0.69], BLUE = [0, 0.471, 0.749];
export const RISO = { paper: '#F3EDE0', pink: '#FF48B0', blue: '#0078BF' };
export function rc(a, b) {
  const ch = (i) => PAPER[i] * (1 - a * (1 - Math.min(1, PINK[i] / PAPER[i]))) * (1 - b * (1 - Math.min(1, BLUE[i] / PAPER[i])));
  const hex = (x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0');
  return `#${hex(ch(0))}${hex(ch(1))}${hex(ch(2))}`;
}

const base = {
  tone: 'neutral', exposure: 1, shadows: true, shadowOpacity: 0.22, shadowColor: '#5a1400', shadowRadius: 6,
  env: 0.55, lambert: false, concreteTex: true, post: null, dims: false,
  grid: ['#e8401a', 0.35],
  hemi: ['#fff1e2', '#ff6a3a', 1.1], sun: ['#fff4ea', 2.6],
  dry: '#ffffff', wet: '#ffffff',
  steel: '#5b524c', rib: '#FF5A26', bucket: '#FF5A26', hose: '#141010', cable: '#1a1412',
  bubble: '#e9e3da', ring: '#f6efe4', steam: '#fff7ee', steamOpacity: 0.75, dust: '#efe6da',
  soil: ['#3d1f12', '#6b2e17', '#8c522b', '#5c3824', '#452619'], soilShade: [1, 0.75, 0.6], backfill: '#f4e0ca', hatch: 0, hatchColor: '#ffffff',
  edge: '#ff8a5a', asphalt: '#2c2725', roadLine: '#f3ebdd', walk: '#cfc4b6',
  cars: ['#f3ebdd', '#1e120d', '#ff8a5a', '#8f8a84', '#ffd49a'],
  buildings: ['#f3ebdd', '#e9dccb', '#d9cbb8', '#fff6ea', '#cfc0ae'], window: '#7a6a5e', scaffold: '#ff6a3a',
  trunk: '#4a2a1c', crown: '#c23a12',
  rain: '#f3ebdd', rainOpacity: 0.55,
  water: ['#17272a', '#80a0a3', 0.9], deep: '#140c09', age: '#2f3a20',
  stampInk: ['rgba(30,26,22,0.85)', 'rgba(255,252,245,0.5)', 'rgba(70,64,58,0.9)'],
};

export const LOOKS = {
  orange: { ...base, id: 'orange', name: 'オレンジ', bg: '#FF481B', storm: '#6b3a2c', theme: '#FF481B' },

  gallery: {
    ...base, id: 'gallery', name: '打ち放し', bg: '#E4E2DD', storm: '#A3A29E', theme: '#E4E2DD',
    shadowOpacity: 0.3, shadowColor: '#000000', shadowRadius: 3, env: 0.6,
    grid: ['#bdb9b1', 0.55],
    hemi: ['#ffffff', '#c9c5bd', 1.15], sun: ['#fffaf0', 3.2],
    steel: '#46464a', rib: '#333336', bucket: '#333336', hose: '#111111', cable: '#111111',
    bubble: '#f2f0eb', ring: '#ffffff', steam: '#f7f6f2', steamOpacity: 0.5, dust: '#bdb8af',
    soil: ['#4a4845', '#5f5d59', '#7b7873', '#585652', '#43413e'], backfill: '#f2f1ee',
    edge: '#111111', asphalt: '#3a3a3a', roadLine: '#f2f1ee', walk: '#d4d1cb',
    cars: ['#f4f3f0', '#1f1f1f', '#9a9894', '#d9d6d0', '#4a4a48'],
    buildings: ['#f7f6f3', '#efede9', '#e6e3de', '#fbfbf9', '#dcd9d3'], window: '#8f8b84', scaffold: '#1f1f1f',
    trunk: '#2a2a2a', crown: '#55554f',
    rain: '#4b4b49', rainOpacity: 0.5,
    water: ['#2c3437', '#a9b4b7', 0.9], deep: '#151515', age: '#30352a',
  },

  blueprint: {
    ...base, id: 'blueprint', name: '設計図', bg: '#15406B', storm: '#0B2745', theme: '#15406B',
    tone: 'none', shadows: false, shadowOpacity: 0, env: 0, lambert: true, concreteTex: false, post: 'edges', dims: true,
    grid: ['#cfe3f7', 0.16],
    hemi: ['#ffffff', '#9fb8d6', 2.8], sun: ['#ffffff', 0.5],
    dry: '#1e5089', wet: '#1a4a7e', steel: '#17436f', rib: '#17436f', bucket: '#17436f', hose: '#17436f', cable: '#cfe3f7',
    bubble: '#cfe3f7', ring: '#eaf3fc', steam: '#d9e9f8', steamOpacity: 0.35, dust: '#d9e9f8',
    soil: ['#1b4876', '#1d4c7c', '#1f5082', '#1c4979', '#1a4470'], soilShade: [1, 0.85, 0.8], backfill: '#ffffff', hatch: 1, hatchColor: '#d9e9f8',
    edge: '#eaf3fc', asphalt: '#123a62', roadLine: '#eaf3fc', walk: '#1a4775',
    cars: ['#1e5089'], buildings: ['#184573'], window: '#2d63a0', scaffold: '#eaf3fc',
    trunk: '#184573', crown: '#184573',
    rain: '#d9e9f8', rainOpacity: 0.6,
    water: ['#1f5f99', '#bfe6ff', 0.85], deep: '#0e2b4b', age: '#0e2b4b',
    stampInk: ['rgba(10,30,55,0.6)', 'rgba(255,255,255,0.15)', 'rgba(234,243,252,0.95)'],
  },

  riso: {
    ...base, id: 'riso', name: 'リソグラフ', bg: RISO.paper, storm: rc(0.18, 0.32), theme: RISO.paper,
    tone: 'none', shadowOpacity: 0.32, shadowColor: rc(0.4, 0.9), shadowRadius: 4, env: 0, lambert: true, concreteTex: false, post: 'riso',
    grid: [rc(0, 0.5), 0.35],
    hemi: ['#ffffff', '#e8e0d2', 2.4], sun: ['#ffffff', 0.9],
    dry: rc(0.02, 0.15), wet: rc(0.1, 0.42), steel: rc(0.25, 0.85), rib: rc(0.9, 0), bucket: rc(0.9, 0), hose: rc(0.4, 0.9), cable: rc(0.4, 0.9),
    bubble: RISO.paper, ring: RISO.paper, steam: RISO.paper, steamOpacity: 0.5, dust: RISO.paper,
    soil: [rc(0.22, 0.3), rc(0.12, 0.36), rc(0.5, 0.12), rc(0.36, 0.3), rc(0.16, 0.46)], soilShade: [1, 0.85, 0.75], backfill: '#ffffff',
    edge: rc(0.9, 0), asphalt: rc(0.4, 0.72), roadLine: RISO.paper, walk: rc(0.1, 0.14),
    cars: [rc(0.85, 0), rc(0, 0.8), rc(0.6, 0.6), RISO.paper],
    buildings: [rc(0.04, 0.03), rc(0.08, 0.02), rc(0.02, 0.07), RISO.paper], window: rc(0.65, 0.05), scaffold: rc(0.9, 0),
    trunk: rc(0.3, 0.8), crown: rc(0.85, 0.05),
    rain: rc(0, 0.9), rainOpacity: 0.7,
    water: [rc(0.12, 0.8), rc(0, 0.3), 0.95], deep: rc(0.5, 0.95), age: rc(0.3, 0.3),
    stampInk: [rc(0.7, 0.35), 'rgba(255,255,255,0)', rc(1, 0.05)],   // 名前はピンクの版で刷る
  },
};
