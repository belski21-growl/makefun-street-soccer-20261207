// Procedural Web Audio: no audio files, no network. All sounds synthesized.
export class SoundBank {
  constructor() {
    this.ctx = null; this.master = null; this.sfx = null; this.crowd = null;
    this.volumes = { master: 0.7, sfx: 0.8, crowd: 0.5 };
    this.crowdNodes = null;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.volumes.master;
    this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.volumes.sfx; this.sfx.connect(this.master);
    this.crowd = this.ctx.createGain(); this.crowd.gain.value = this.volumes.crowd * 0.12; this.crowd.connect(this.master);
  }
  setVolumes(v) {
    Object.assign(this.volumes, v);
    if (this.master) this.master.gain.value = this.volumes.master;
    if (this.sfx) this.sfx.gain.value = this.volumes.sfx;
    if (this.crowd) this.crowd.gain.value = this.volumes.crowd * 0.12;
  }
  tone(freq, dur, type = 'sine', vol = 0.25, slideTo = null, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.2, filterFreq = 1200, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.sfx); src.start(t);
  }
  click() { this.ensure(); this.tone(660, 0.07, 'square', 0.12); }
  kick() { this.ensure(); this.noise(0.09, 0.35, 900); this.tone(140, 0.1, 'sine', 0.3, 60); }
  pass() { this.ensure(); this.noise(0.06, 0.2, 1400); this.tone(300, 0.07, 'triangle', 0.15, 420); }
  whistle(times = 1) {
    this.ensure();
    for (let i = 0; i < times; i++) { this.tone(2350, 0.16, 'square', 0.1, 2100, i * 0.22); this.tone(2450, 0.16, 'sine', 0.08, 2200, i * 0.22); }
  }
  goal() {
    this.ensure();
    this.noise(0.9, 0.4, 2400); this.tone(523, 0.5, 'triangle', 0.2); this.tone(659, 0.5, 'triangle', 0.2, null, 0.12);
    this.tone(784, 0.8, 'triangle', 0.25, null, 0.24); this.cheer();
  }
  cheer() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 1.4);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / 8000) * (1 - i / len * 0.7);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
    const g = this.ctx.createGain(); g.gain.value = 0.35;
    src.connect(f); f.connect(g); g.connect(this.sfx); src.start(t);
  }
  save() { this.ensure(); this.tone(880, 0.18, 'triangle', 0.2, 440); this.noise(0.15, 0.25, 1800); }
  startCrowd() {
    this.ensure();
    if (this.crowdNodes || !this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.4;
    src.connect(f); f.connect(this.crowd); src.start();
    this.crowdNodes = { src };
  }
}
