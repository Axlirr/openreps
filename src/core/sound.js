/**
 * Procedural Web Audio Chess Sound Engine
 * Zero external audio assets needed — crisp tactile wooden chess SFX & celebrations.
 */

let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', gainVal = 0.12, slideTo = null, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  gain.gain.setValueAtTime(0.001, t0);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, gainVal * Sound.volume), t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function playNoiseBurst(duration = 0.045, cutoff = 1100, gainVal = 0.18, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(cutoff, t0);
  filter.Q.setValueAtTime(1.8, t0);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(Math.max(0.0001, gainVal * Sound.volume), t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
}

export const Sound = {
  enabled: true,
  volume: 0.7, // 0..1 multiplier applied to every gain below

  move() {
    if (!this.enabled) return;
    playNoiseBurst(0.038, 900, 0.22);
    playTone(170, 0.055, 'triangle', 0.14, 95);
  },

  capture() {
    if (!this.enabled) return;
    playNoiseBurst(0.055, 1650, 0.28);
    playTone(240, 0.075, 'triangle', 0.18, 90);
  },

  castle() {
    if (!this.enabled) return;
    playNoiseBurst(0.035, 950, 0.2);
    playTone(175, 0.05, 'triangle', 0.13, 100);
    playNoiseBurst(0.035, 1100, 0.2, 0.085);
    playTone(205, 0.05, 'triangle', 0.13, 115, 0.085);
  },

  check() {
    if (!this.enabled) return;
    playNoiseBurst(0.04, 1400, 0.2);
    playTone(580, 0.13, 'triangle', 0.14, 420);
  },

  correct() {
    if (!this.enabled) return;
    playTone(523.25, 0.09, 'sine', 0.09, 659.25);
  },

  wrong() {
    if (!this.enabled) return;
    playTone(195, 0.14, 'sawtooth', 0.08, 130);
    playTone(155, 0.16, 'triangle', 0.09, 110, 0.06);
  },

  complete() {
    if (!this.enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, 0.22, 'triangle', 0.11, null, idx * 0.075);
    });
  },

  streak() {
    if (!this.enabled) return;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, idx) => {
      playTone(n, 0.28, 'sine', 0.12, null, idx * 0.065);
    });
  },

  tick() {
    if (!this.enabled) return;
    playTone(880, 0.045, 'triangle', 0.07, 660);
  },
};
