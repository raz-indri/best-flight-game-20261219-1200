// Procedural WebAudio: propeller, wind, rain, ring chimes, mail bell.
// No audio files, no network — every sound is synthesised in the browser.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.46; // headroom so chimes never clip the prop
    this.master.connect(ctx.destination);

    // Propeller: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 72;
    const prop2 = ctx.createOscillator();
    prop2.type = 'square';
    prop2.frequency.value = 144;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 520;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.05;
    this.engineOsc.connect(engineFilter);
    prop2.connect(engineFilter);
    engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    prop2.start();
    this.prop2 = prop2;

    // Wind and rain: filtered noise, louder with speed and weather.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.02;
    src.connect(windFilter).connect(this.windGain).connect(this.master);
    src.start();
  }

  update(throttle, speed, weather) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(58 + throttle * 74, t, 0.08);
    this.prop2.frequency.setTargetAtTime(116 + throttle * 148, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.035 + throttle * 0.055, t, 0.1);
    this.windGain.gain.setTargetAtTime(0.012 + speed / 2600 + weather * 0.035, t, 0.15);
  }

  chime(combo) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [660, 880, 990 + combo * 40].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, t + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.55);
      osc.connect(gain).connect(this.master);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.6);
    });
  }

  bell() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 1244;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.95);
  }

  thud() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
