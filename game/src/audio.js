// audio.js — every sound is synthesized with WebAudio: the low rumble of granite on
// pebbled ice, the clack of a takeout, brush swish, crowd cheer and UI clicks.
// Nothing is loaded; the context starts on the first user interaction.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleGain = null;
    this.sweepGain = null;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoiseBuffer();
    this.startRumbleLoop();
    this.startSweepLoop();
  }

  makeNoiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {           // pinkish noise for ice and crowd
      const white = Math.random() * 2 - 1;
      last = last * 0.82 + white * 0.18;
      data[i] = last * 2.4;
    }
    return buffer;
  }

  noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    return src;
  }

  startRumbleLoop() {
    const src = this.noiseSource();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 240;
    this.rumbleGain = this.ctx.createGain(); this.rumbleGain.gain.value = 0;
    src.connect(filter).connect(this.rumbleGain).connect(this.master);
    src.start();
  }

  startSweepLoop() {
    const src = this.noiseSource();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 2600; filter.Q.value = 0.7;
    this.sweepGain = this.ctx.createGain(); this.sweepGain.gain.value = 0;
    src.connect(filter).connect(this.sweepGain).connect(this.master);
    src.start();
  }

  // Called every frame while a stone slides: rumble follows speed, swish follows brush.
  setIceLevels(stoneSpeed, sweepIntensity) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rumble = this.muted ? 0 : Math.min(0.34, stoneSpeed / 1500);
    const swish = this.muted ? 0 : sweepIntensity * 0.16;
    this.rumbleGain.gain.setTargetAtTime(rumble, t, 0.08);
    this.sweepGain.gain.setTargetAtTime(swish, t, 0.05);
  }

  tone(freq, seconds, type = 'sine', volume = 0.18, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t0); osc.stop(t0 + seconds + 0.02);
  }

  click() { this.tone(880, 0.07, 'triangle', 0.12, 660); }
  deliveryWhoosh() { this.tone(180, 0.35, 'sine', 0.1, 90); }

  // Granite clack: a short filtered noise burst plus a ringing partial, scaled by impact.
  clack(impact) {
    if (!this.ctx || this.muted) return;
    const strength = Math.min(1, impact / 420);
    const src = this.noiseSource();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 1900; filter.Q.value = 2.2;
    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.5 * strength + 0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t); src.stop(t + 0.18);
    this.tone(1240, 0.22, 'sine', 0.1 * strength + 0.02, 1180);
  }

  cheer(big = false) {
    if (!this.ctx || this.muted) return;
    const src = this.noiseSource();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.4;
    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(big ? 0.4 : 0.22, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 2.4 : 1.3));
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t); src.stop(t + 2.6);
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.12, null, i * 0.13));
  }

  groan() { this.tone(220, 0.6, 'sawtooth', 0.05, 150); }
  fanfare() { [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.16, null, i * 0.16)); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.setIceLevels(0, 0);
    return this.muted;
  }
}
