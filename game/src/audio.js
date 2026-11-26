// audio.js — procedural WebAudio: the engine note follows throttle and
// airspeed, wind rises with speed, a stall horn shouts, rings chime, and a
// hard landing thuds. No samples, nothing borrowed.

const Audio = {
  ctx: null,
  engine: null,
  wind: null,
  horn: null,
  master: null,
};

export function initAudio() {
  if (Audio.ctx) return Audio;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  // engine: two detuned saws through a lowpass, gain by throttle
  const eg = ctx.createGain(); eg.gain.value = 0.0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 60;
  const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 61.7;
  o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(master);
  o1.start(); o2.start();

  // wind: filtered noise, level by airspeed
  const wg = ctx.createGain(); wg.gain.value = 0.0;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.7;
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  noise.connect(bp); bp.connect(wg); wg.connect(master);
  noise.start();

  // stall horn: a square wail, gated
  const hg = ctx.createGain(); hg.gain.value = 0.0;
  const ho = ctx.createOscillator(); ho.type = 'square'; ho.frequency.value = 420;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 3.1;
  const lfoG = ctx.createGain(); lfoG.gain.value = 60;
  lfo.connect(lfoG); lfoG.connect(ho.frequency);
  ho.connect(hg); hg.connect(master);
  ho.start(); lfo.start();

  Audio.ctx = ctx; Audio.master = master;
  Audio.engine = { gain: eg, lp, o1, o2 };
  Audio.wind = { gain: wg, bp };
  Audio.horn = { gain: hg };
  return Audio;
}

export function updateAudio(a, s) {
  if (!a || a.ctx.state === 'suspended') return;
  const t = a.ctx.currentTime;
  const rpmHz = 45 + s.rpm * 85 + s.v * 0.35;
  a.engine.o1.frequency.setTargetAtTime(rpmHz, t, 0.06);
  a.engine.o2.frequency.setTargetAtTime(rpmHz * 1.01 + 1.7, t, 0.06);
  a.engine.lp.frequency.setTargetAtTime(500 + s.rpm * 1600, t, 0.08);
  a.engine.gain.gain.setTargetAtTime(s.rpm * 0.22, t, 0.1);
  a.wind.gain.gain.setTargetAtTime(Math.min(0.14, s.v * 0.0016), t, 0.12);
  a.horn.gain.gain.setTargetAtTime(s.stalled ? 0.12 : 0, t, 0.05);
}

export function chime(a, freq = 880) {
  if (!a || a.ctx.state === 'suspended') return;
  const o = a.ctx.createOscillator(), g = a.ctx.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.2, a.ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, a.ctx.currentTime + 0.5);
  o.connect(g); g.connect(a.master);
  o.start(); o.stop(a.ctx.currentTime + 0.55);
}

export function thud(a, strength = 1) {
  if (!a || a.ctx.state === 'suspended') return;
  const o = a.ctx.createOscillator(), g = a.ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(90, a.ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(35, a.ctx.currentTime + 0.25);
  g.gain.setValueAtTime(0.35 * strength, a.ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, a.ctx.currentTime + 0.3);
  o.connect(g); g.connect(a.master);
  o.start(); o.stop(a.ctx.currentTime + 0.35);
}
