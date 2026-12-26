// 音：すべてその場で作る（音のファイルは使わない）。
// 「はじめる（音あり）」を押したときに start() する。音なしのときは何も鳴らさない。

let ac = null, master = null, noiseBuf = null, on = false;
const beds = {};   // ずっと鳴っている音（雨・水・町の音）。gain を時刻で動かす

function noise() {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  let s = 12345; for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff) * 2 - 1; }
  return noiseBuf;
}
function bed(type, f, q, gain = 0) {
  const src = ac.createBufferSource(); src.buffer = noise(); src.loop = true;
  const flt = ac.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q;
  const g = ac.createGain(); g.gain.value = gain;
  src.connect(flt).connect(g).connect(master); src.start();
  return { g, flt };
}

// 朝の町の鳥：短い「ピピッ」を、間をあけて
let birdAt = 0, birdN = 0;
function bird(t) {
  const base = 3100 + ((birdN * 5) % 4) * 320, n = 2 + (birdN % 3), pan = ac.createStereoPanner(); pan.pan.value = ((birdN * 3) % 5) / 2.5 - 0.8; pan.connect(master);
  for (let i = 0; i < n; i++) {
    const at = t + i * 0.13, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(base * 0.86, at); o.frequency.exponentialRampToValueAtTime(base * (i % 2 ? 0.95 : 1.18), at + 0.07);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.028, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0005, at + 0.1); o.connect(g).connect(pan); o.start(at); o.stop(at + 0.12);
  }
}

// 工場の、遠くの金物の音：「カン、カン」を、間をあけて
let clankAt = 0, clankN = 0;
function clank(t, v) {
  const base = 620 + ((clankN * 3) % 4) * 90, n = 1 + (clankN % 3), pan = ac.createStereoPanner(); pan.pan.value = ((clankN * 2) % 5) / 2.5 - 0.8; pan.connect(master);
  for (let i = 0; i < n; i++) for (const [m, g0] of [[1, 0.03], [2.76, 0.016], [5.4, 0.007]]) { const at = t + i * 0.34, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = base * m; g.gain.setValueAtTime(g0 * v, at); g.gain.exponentialRampToValueAtTime(0.0003, at + 0.42 / m ** 0.4); o.connect(g).connect(pan); o.start(at); o.stop(at + 0.45); }
}

export const audio = {
  get on() { return on; },
  start() {
    if (ac) { on = true; master.gain.setTargetAtTime(0.9, ac.currentTime, 0.1); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.9;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp).connect(ac.destination);
    beds.rain = bed('highpass', 900, 0.4);
    beds.rain2 = bed('bandpass', 3200, 0.6);
    beds.water = bed('lowpass', 260, 0.8);
    beds.hum = bed('lowpass', 95, 1.2);   // 工場の機械の低いうなり
    beds.town = bed('bandpass', 520, 0.3);   // 町のざわめき（ごく小さく）
    // 町の時間の和音（ごく小さく、ゆっくり揺れる）
    beds.pad = ac.createGain(); beds.pad.gain.value = 0; beds.pad.connect(master);
    for (const [f, d] of [[220, 0], [277.2, 3], [329.6, -4], [440, 2]]) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = d;
      const g = ac.createGain(); g.gain.value = 0.05;
      const lfo = ac.createOscillator(); lfo.frequency.value = 0.07 + f / 4000; const lg = ac.createGain(); lg.gain.value = 0.03;
      lfo.connect(lg).connect(g.gain); lfo.start();
      o.connect(g).connect(beds.pad); o.start();
    }
    on = true;
  },
  mute(m) { on = !m; if (ac) master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.08); },
  // 毎フレーム：雨の強さ・水の勢い・町の音
  set(s) {
    if (!ac) return;
    const t = ac.currentTime;
    beds.rain.g.gain.setTargetAtTime(0.32 * s.rain, t, 0.3);
    beds.rain2.g.gain.setTargetAtTime(0.12 * s.rain, t, 0.3);
    beds.water.g.gain.setTargetAtTime(0.05 + 0.5 * s.level + 0.35 * Math.min(1, s.flood / 3), t, 0.4);
    beds.water.flt.frequency.setTargetAtTime(200 + 260 * s.level, t, 0.4);
    beds.town.g.gain.setTargetAtTime(0.02 * (1 - s.rain), t, 0.5);
    beds.pad.gain.setTargetAtTime(s.pad, t, 1.2);
    beds.hum.g.gain.setTargetAtTime(0.42 * (s.work ?? 0), t, 0.6);
    if (s.work > 0.3 && on && t > clankAt) { if (clankAt) clank(t, s.work); clankN++; clankAt = t + 1.9 + ((clankN * 7) % 5) * 0.8; }
    if (s.bird > 0.6 && on && t > birdAt) { if (birdAt) bird(t); birdN++; birdAt = t + 2.4 + ((birdN * 7) % 5) * 0.9; }
  },
  // 雷：光ってから少し遅れて、低い音が長く響く
  thunder(delay = 0.35, size = 1) {
    if (!ac || !on) return;
    const t = ac.currentTime + delay;
    const src = ac.createBufferSource(); src.buffer = noise(); src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(120, t + 2.5);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * size, t + 0.04); g.gain.exponentialRampToValueAtTime(0.25 * size, t + 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + 3.2);
    src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + 3.4);
  },
  // ひびが走る：細かい「ピシッ」を何度か
  crack(n = 6, span = 1.2) {
    if (!ac || !on) return;
    for (let i = 0; i < n; i++) {
      const t = ac.currentTime + (i / n) * span + (i % 2) * 0.04;
      const src = ac.createBufferSource(); src.buffer = noise();
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400 + (i % 3) * 900; f.Q.value = 3;
      const g = ac.createGain(); g.gain.setValueAtTime(0.5 + 0.4 * (i / n), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      src.connect(f).connect(g).connect(master); src.start(t, i * 0.1); src.stop(t + 0.06);
    }
  },
  // 道路が落ちる：重い衝撃と、水がどっと流れこむ音
  crash() {
    if (!ac || !on) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.8);
    const og = ac.createGain(); og.gain.setValueAtTime(0.9, t); og.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    o.connect(og).connect(master); o.start(t); o.stop(t + 1.2);
    const src = ac.createBufferSource(); src.buffer = noise(); src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(300, t + 2.4);
    const g = ac.createGain(); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + 2.7);
  },
  // 依頼が届く：短い2音
  ding() {
    if (!ac || !on) return;
    [[880, 0], [1318.5, 0.14]].forEach(([fr, d]) => {
      const t = ac.currentTime + d;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      o.connect(g).connect(master); o.start(t); o.stop(t + 1);
    });
  },
  // バトンを受けとる：明るい和音を上へ
  baton() {
    if (!ac || !on) return;
    [523.3, 659.3, 784, 1046.5, 1318.5].forEach((fr, i) => {
      const t = ac.currentTime + i * 0.07;
      const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = fr;
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.14, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
      o.connect(g).connect(master); o.start(t); o.stop(t + 1.7);
    });
  },
  // 伝わらなかった時の、やわらかい低い音
  hmm() {
    if (!ac || !on) return;
    [[330, 0], [277, 0.16]].forEach(([fr, d]) => {
      const t = ac.currentTime + d, o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = fr;
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.4);
    });
  },
  // 人が話す時の「ぽぽぽ」。声の高さは人ごと（言葉の長さで、鳴る数が変わる）
  talk(pitch = 1, len = 8) {
    if (!ac || !on) return;
    for (let i = 0; i < Math.min(9, Math.max(4, len / 2)); i++) {
      const t = ac.currentTime + 0.1 + i * 0.085, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(230 * pitch * (1 + 0.09 * Math.sin(i * 2.3 + pitch)), t);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.075); o.connect(g).connect(master); o.start(t); o.stop(t + 0.08);
    }
  },
  // 電話のベル：2回
  ring() {
    if (!ac || !on) return;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) { const t = ac.currentTime + 0.5 + j * 1.3 + i * 0.09, o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = i % 2 ? 1180 : 980; g.gain.setValueAtTime(0.035, t); g.gain.linearRampToValueAtTime(0.001, t + 0.085); o.connect(g).connect(master); o.start(t); o.stop(t + 0.09); }
  },
  tick() {
    if (!ac || !on) return;
    const t = ac.currentTime, o = ac.createOscillator(); o.frequency.value = 1600;
    const g = ac.createGain(); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.05);
  },
};
