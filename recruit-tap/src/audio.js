// 試作E「打音」の音。すべてその場で合成する（ファイルなし）。
// 主役は叩いた音：つまった所は「キン」と高く短く、うつろな所は「コン／ボコ」と低く長く響く。
// トンネルの残響を長めにして、地下の空気を出す。曲はなく、低いうなりと水の音だけ。

let ctx = null, master = null, fx = null, amb = null, noise = null, on = false, timer = 0, nextDrip = 0, rumbleG = null;

export function initAudio(enabled) {
  on = enabled;
  if (ctx) { setSound(enabled); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ctx.createGain(); master.gain.value = enabled ? 0.9 : 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3;
  master.connect(comp).connect(ctx.destination);
  fx = ctx.createGain(); fx.gain.value = 0.9; fx.connect(master);
  amb = ctx.createGain(); amb.gain.value = 0.0; amb.connect(master);
  // トンネルの残響（2.6秒、少し暗め）
  const verb = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let s = 4242 + c * 7; let lp = 0; for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; const w = (s / 2147483647) * 2 - 1; lp += (w - lp) * 0.35; d[i] = lp * (1 - i / len) ** 2.4; } }
  verb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.42; verb.connect(wet).connect(master);
  fx.connect(verb); amb.connect(verb);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  { const d = noise.getChannelData(0); let s = 99; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } }
  ctx.resume();
  startAmbience();
  timer = setInterval(schedule, 50);
}
export function setSound(enabled) { on = enabled; if (master) master.gain.setTargetAtTime(enabled ? 0.9 : 0, ctx.currentTime, 0.05); if (enabled && ctx) ctx.resume(); }
export function soundOn() { return on; }
export function audioInfo() { return { state: ctx?.state ?? 'none', on }; }

function env(g, at, a, peak, d) { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + a + d); }
function tone(dest, { f, at, type = 'sine', a = 0.002, peak = 0.2, d = 0.3, glide = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (glide) o.frequency.exponentialRampToValueAtTime(glide, at + a + d);
  env(g, at, a, peak, d); o.connect(g).connect(dest); o.start(at); o.stop(at + a + d + 0.05);
}
function hiss(dest, { at, d = 0.1, peak = 0.1, type = 'bandpass', freq = 3000, q = 1, sweep = 0, a = 0.002 }) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, at); if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, at + d); f.Q.value = q;
  env(g, at, a, peak, d); s.connect(f).connect(g).connect(dest); s.start(at, (at * 3.7) % 1.5); s.stop(at + a + d + 0.05);
}

// 叩いた音。h：うつろさ 0〜1、seed：毎回すこし違う音にするための番号
export function tap(h, seed = 0) {
  if (!ctx || !on) return;
  const at = ctx.currentTime + 0.005, j = 1 + (((seed * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.05;
  const k = 1 - h;
  // 打撃のカチッ
  hiss(fx, { at, d: 0.012, peak: 0.28, freq: 3200 * j, q: 0.8 });
  // つまった音：高い倍音がすぐ消える（キン）
  [[2480, 0.09, 0.2], [3730, 0.06, 0.13], [5150, 0.045, 0.08], [6920, 0.03, 0.05]].forEach(([f, d, p]) => k > 0.02 && tone(fx, { f: f * j, at, d, peak: p * k }));
  // うつろな音：低く、ゆれながら長く響く（コン／ボコ）
  [[318, 0.34, 0.3], [527, 0.24, 0.18], [771, 0.16, 0.11], [1160, 0.1, 0.07]].forEach(([f, d, p]) => h > 0.02 && tone(fx, { f: f * j, at, d, peak: p * h, glide: f * j * 0.94 }));
  if (h > 0.05) hiss(fx, { at, d: 0.14, peak: 0.22 * h, type: 'lowpass', freq: 520, q: 0.7 });
}
// 空洞を見つけた：鉢のような澄んだ音
export function found(i = 0) {
  if (!ctx || !on) return;
  const at = ctx.currentTime + 0.05, base = [392, 440, 523.25][i % 3];
  [[1, 1.6, 0.12], [2.76, 0.9, 0.05], [5.4, 0.5, 0.025], [1.5, 1.2, 0.05]].forEach(([m, d, p]) => tone(fx, { f: base * m, at, a: 0.004, d, peak: p }));
}
// 透かす：下へ走る音
export function sweep() {
  if (!ctx || !on) return;
  const at = ctx.currentTime;
  hiss(fx, { at, d: 1.6, peak: 0.07, freq: 400, sweep: 5200, q: 4, a: 0.2 });
  tone(fx, { f: 180, at, a: 0.3, d: 1.4, peak: 0.06, glide: 90 });
}
// 地上の車の音（低いうなり）。on で入る、off で引く
export function rumble(v) {
  if (!ctx) return;
  if (!rumbleG) {
    rumbleG = ctx.createGain(); rumbleG.gain.value = 0;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 110; f.Q.value = 0.9;
    s.connect(f).connect(rumbleG).connect(master); s.start();
  }
  rumbleG.gain.setTargetAtTime(v ? 0.5 : 0, ctx.currentTime, 0.8);
}
// 目地を車が越える「ドン」
export function joint() { if (!ctx || !on) return; const at = ctx.currentTime; tone(fx, { f: 62, at, a: 0.01, d: 0.4, peak: 0.25, glide: 44 }); hiss(fx, { at, d: 0.2, peak: 0.08, type: 'lowpass', freq: 300 }); }
// ひびが育つ音（ぴし）
export function creak(i = 0) { if (!ctx || !on) return; const at = ctx.currentTime; hiss(fx, { at, d: 0.03 + (i % 3) * 0.01, peak: 0.12, type: 'highpass', freq: 2600 + (i % 4) * 600, q: 0.8 }); }
// かたまりがはがれる「パキッ」と、床に落ちる「ドスン」
export function snap() { if (!ctx || !on) return; const at = ctx.currentTime; hiss(fx, { at, d: 0.06, peak: 0.4, freq: 2200, q: 0.6 }); tone(fx, { f: 900, at, d: 0.05, peak: 0.1, glide: 300 }); }
export function thud() {
  if (!ctx || !on) return;
  const at = ctx.currentTime;
  tone(fx, { f: 78, at, a: 0.004, d: 0.7, peak: 0.6, glide: 38 });
  hiss(fx, { at, d: 0.35, peak: 0.35, type: 'lowpass', freq: 1100, sweep: 200 });
  for (let i = 0; i < 6; i++) hiss(fx, { at: at + 0.08 + i * 0.05 + (i % 2) * 0.02, d: 0.02, peak: 0.1, freq: 2400 + i * 300, q: 2 });
}
// 終わり：静かな和音
export function close() {
  if (!ctx || !on) return;
  const at = ctx.currentTime + 0.1;
  [196, 293.66, 392, 493.88, 587.33].forEach((f, i) => tone(fx, { f, at: at + i * 0.09, a: 0.02, d: 3.2 - i * 0.3, peak: 0.06 }));
}

// トンネルの空気：低いうなりと、ときどき落ちる水滴
function startAmbience() {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 180; g.gain.value = 0.18;
  s.connect(f).connect(g).connect(amb); s.start();
  const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 55; og.gain.value = 0.025; o.connect(og).connect(amb); o.start();
  amb.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
  nextDrip = ctx.currentTime + 1.2;
}
let drip = 0;
function schedule() {
  if (!ctx) return;
  while (nextDrip < ctx.currentTime + 0.2) {
    const k = drip++, f = 1500 + (k * 337) % 700;
    tone(amb, { f, at: nextDrip, a: 0.001, d: 0.07, peak: 0.05, glide: f * 0.55 });
    nextDrip += 2.3 + ((k * 7919) % 100) / 40;
  }
}
