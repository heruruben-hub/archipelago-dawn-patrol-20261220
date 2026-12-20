// Synthesised sound, no audio files: a puttering engine whose pitch follows
// the throttle, wind over the wings, ring chimes, a cargo thunk, gulls.

export class DawnAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.muted = false;
  }

  // Browsers insist on a gesture first; main.js calls this on key/click.
  wake() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    // Engine: two detuned saws through a low-pass, putter from an LFO.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 58;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 29;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    const putter = ctx.createOscillator();
    putter.frequency.value = 11;
    const putterDepth = ctx.createGain();
    putterDepth.gain.value = 0.012;
    putter.connect(putterDepth);
    putterDepth.connect(this.engineGain.gain);
    this.engineOsc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start(); sub.start(); putter.start();
    this.subOsc = sub;
    this.putter = putter;

    // Wind: filtered noise, louder with airspeed.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 520;
    windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    windSrc.start();
  }

  update(plane, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 0.25 + plane.throttle * 0.75 : 0;
    this.engineOsc.frequency.setTargetAtTime(52 + rpm * 96, t, 0.08);
    this.subOsc.frequency.setTargetAtTime(26 + rpm * 48, t, 0.08);
    this.putter.frequency.setTargetAtTime(8 + rpm * 17, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.028 + plane.throttle * 0.05 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(
      flying ? Math.min(0.07, plane.speed / 1400) : 0, t, 0.2);
  }

  tone(freq, seconds, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  ringChime(combo) {
    const base = 660 + combo * 60;
    this.tone(base, 0.5, 'sine', 0.14);
    this.tone(base * 1.5, 0.65, 'sine', 0.1, null, 0.07);
    this.tone(base * 2, 0.8, 'triangle', 0.07, null, 0.14);
  }

  cargoThunk() {
    this.tone(150, 0.22, 'triangle', 0.16, 70);
    this.tone(880, 0.4, 'sine', 0.09, null, 0.12);
  }

  touchdown(grade) {
    this.tone(grade > 600 ? 523 : 392, 0.5, 'triangle', 0.12);
    this.tone(grade > 600 ? 784 : 523, 0.7, 'triangle', 0.1, null, 0.14);
  }

  stallHorn() {
    this.tone(440, 0.16, 'square', 0.045);
  }

  crash() {
    this.tone(220, 0.9, 'sawtooth', 0.14, 46);
    this.tone(90, 1.1, 'triangle', 0.18, 34, 0.05);
  }

  gull() {
    this.tone(1180, 0.28, 'sine', 0.035, 760);
    this.tone(1240, 0.24, 'sine', 0.03, 820, 0.34);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.muted) {
      this.engineGain.gain.value = 0;
      this.windGain.gain.value = 0;
    }
    return this.muted;
  }
}
