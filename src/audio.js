import { WEAPONS } from './config.js';

export class AudioSystem {
  constructor(settings) { this.settings = settings; this.ctx = null; this.engineNode = null; this.nextNote = 0; this.note = 0; }
  async start() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = this.settings.volume; this.master.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }
  tone(frequency, duration, volume = .2, type = 'sine', endFrequency = frequency, delay = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay, oscillator = this.ctx.createOscillator(), gain = this.ctx.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, t); oscillator.frequency.exponentialRampToValueAtTime(Math.max(10, endFrequency), t + duration);
    gain.gain.setValueAtTime(.001, t); gain.gain.exponentialRampToValueAtTime(Math.max(.002, volume), t + .005); gain.gain.exponentialRampToValueAtTime(.001, t + duration);
    oscillator.connect(gain); gain.connect(this.master); oscillator.start(t); oscillator.stop(t + duration + .02);
  }
  burst(duration, volume, cutoff = 1500, delay = 0, pan = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay, source = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain(), panner = this.ctx.createStereoPanner();
    source.buffer = this.noise; filter.type = 'lowpass'; filter.frequency.value = cutoff; panner.pan.value = Math.max(-1, Math.min(1, pan));
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(.001, t + duration);
    source.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(this.master); source.start(t, Math.random()); source.stop(t + duration);
  }
  shot(index, distance = 0, pan = 0) {
    const w = WEAPONS[index] || WEAPONS[0], v = .45 / (1 + distance * .065);
    if (w.sound === 'plasma') { this.tone(950, .2, v * .7, 'sawtooth', 130); this.burst(.09, v * .3, 4200, 0, pan); }
    else if (w.sound === 'rocket') { this.burst(.5, v, 600, 0, pan); this.tone(100, .35, v, 'triangle', 20); }
    else { this.burst(w.sound === 'shotgun' ? .27 : .1, v, w.sound === 'smg' ? 3100 : 1800, 0, pan); this.tone(w.sound === 'sniper' ? 120 : w.sound === 'pistol' ? 220 : 160, .12, v * .65, 'triangle', 38); }
  }
  reload() { this.burst(.06, .25, 4200); this.tone(260, .05, .14, 'square', 170, .3); this.burst(.09, .3, 2900, .65); }
  hit() { this.tone(1350, .045, .12, 'sine', 880); }
  hurt() { this.burst(.13, .32, 500); this.tone(85, .16, .24, 'triangle', 40); }
  pickup() { this.tone(520, .12, .14); this.tone(780, .15, .13, 'sine', 880, .08); }
  step() { this.burst(.06, .065, 650); }
  push() { this.burst(.11, .18, 750); this.tone(90, .09, .1, 'triangle', 50); }
  explosion(distance = 0) { const v = .75 / (1 + distance * .05); this.burst(.9, v, 700); this.tone(70, .7, v * .6, 'sine', 15); }
  update(driving, speed, active) {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.settings.volume, this.ctx.currentTime, .1);
    if (driving && !this.engineNode) {
      const o = this.ctx.createOscillator(), gain = this.ctx.createGain(); o.type = 'sawtooth'; gain.gain.value = .035; o.connect(gain); gain.connect(this.master); o.start(); this.engineNode = { o, gain };
    }
    if (!driving && this.engineNode) { this.engineNode.o.stop(); this.engineNode = null; }
    if (this.engineNode) this.engineNode.o.frequency.setTargetAtTime(35 + speed * 3, this.ctx.currentTime, .1);
    if (active && this.settings.music > 0 && this.ctx.currentTime > this.nextNote) {
      const notes = [55, 55, 65.4, 55, 73.4, 65.4, 49, 49];
      this.tone(notes[this.note++ % notes.length], 1.9, this.settings.music * .09, 'triangle');
      this.burst(.12, this.settings.music * .05, 400); this.nextNote = this.ctx.currentTime + 1.9;
    }
  }
}
