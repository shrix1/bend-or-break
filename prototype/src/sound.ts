/** Every sound is made here from nothing: steel, motors, a bell, and a slow machine beat under the count. */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private hall!: ConvolverNode; private beatAt = 0; private beatNo = 0;
  on = false; beat = 0;
  /** must be called from a click or a key */
  start() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext()), n = c.sampleRate;
      this.noise = c.createBuffer(1, n * 2, n); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = c.createBuffer(2, n * 1.7, n); for (let k = 0; k < 2; k++) { const e = ir.getChannelData(k); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * (1 - i / e.length) ** 3.4; }
      this.hall = c.createConvolver(); this.hall.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.2; this.out = c.createGain(); this.out.gain.value = 0;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.out.connect(comp); this.out.connect(this.hall); this.hall.connect(wet); wet.connect(comp); comp.connect(c.destination);
    }
    void this.ctx.resume(); this.on = true; this.out.gain.setTargetAtTime(0.62, this.ctx.currentTime, 0.05); this.beatAt = 0;
  }
  stop() { this.on = false; if (this.ctx) this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04); }
  private tone(f: number, to: number, t: number, len: number, vol: number, type: OscillatorType = 'sine', pan = 0) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + len); p.pan.value = pan; o.connect(g).connect(p).connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }
  private hiss(t: number, len: number, vol: number, f: number, q = 1, type: BiquadFilterType = 'bandpass', to = f, pan = 0) {
    const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); b.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, len / 4)); g.gain.exponentialRampToValueAtTime(0.0005, t + len); p.pan.value = pan; s.connect(b).connect(g).connect(p).connect(this.out); s.start(t, Math.random()); s.stop(t + len + 0.02);
  }
  /** struck steel: partials that are not in tune with each other */
  private steel(t: number, f: number, vol: number, len: number, pan = 0) { [1, 2.76, 5.4, 8.93, 11.3].forEach((k, i) => this.tone(f * k, f * k * 0.995, t, len / (1 + i * 0.55), vol / (1 + i * 0.9), 'sine', pan)); this.hiss(t, 0.05, vol * 0.9, 3800, 0.8, 'bandpass', 2200, pan); }
  play(what: 'shape' | 'count' | 'wind' | 'strike' | 'clear' | 'hit' | 'plate' | 'pick' | 'title' | 'ko' | 'win' | 'dark', k = 0, pan = 0) {
    if (!this.on || !this.ctx) return; const t = this.ctx.currentTime + 0.005;
    if (what === 'shape') { this.hiss(t, 0.42, 0.1, 900, 3, 'bandpass', 2400, pan); this.steel(t + 0.44, 210, 0.16, 0.4, pan); }
    if (what === 'count') { this.steel(t, [165, 196, 247][k], 0.42, 0.9); this.tone(92 + k * 14, 44, t, 0.3, 0.55); }
    if (what === 'wind') this.hiss(t, 0.3, 0.16, 500, 5, 'bandpass', 2600);
    if (what === 'strike') { this.tone(130, 32, t, 0.55, 1); this.hiss(t, 0.16, 0.6, 1400, 0.5, 'lowpass', 260); this.steel(t, 104, 0.55, 1.5); }
    if (what === 'clear') { this.hiss(t, 0.4, 0.26, 3200, 0.7, 'bandpass', 500, pan); [880, 1318.5, 1760].forEach((f, i) => this.tone(f, f * 0.998, t + 0.05 + i * 0.06, 0.9, 0.15, 'triangle', pan)); }
    if (what === 'hit') { this.tone(210, 38, t, 0.34, 0.9, 'triangle', pan); this.hiss(t, 0.28, 0.6, 900, 0.6, 'bandpass', 260, pan); this.steel(t + 0.02, 330, 0.24, 0.5, pan); }
    if (what === 'plate') this.steel(t, 420 + Math.random() * 160, 0.16, 1.1, pan);
    if (what === 'pick') { this.steel(t, 523, 0.18, 0.35, pan); this.tone(660, 990, t, 0.14, 0.14, 'square', pan); }
    if (what === 'title') { this.tone(73, 55, t, 0.7, 0.8); this.steel(t, 147, 0.34, 1.3); }
    if (what === 'ko') { this.tone(90, 24, t, 1.5, 1); this.steel(t, 82, 0.7, 2.6); this.hiss(t, 1.1, 0.4, 700, 0.5, 'lowpass', 90); }
    if (what === 'win') [392, 523.25, 659.25, 784].forEach((f, i) => { this.tone(f, f, t + i * 0.13, 0.9, 0.2, 'sawtooth'); this.steel(t + i * 0.13, f / 2, 0.1, 0.8); });
    if (what === 'dark') { this.tone(420, 50, t, 0.6, 0.3, 'sawtooth'); this.steel(t, 98, 0.3, 0.8); }
  }
  /** call every frame; `beat` 0 = silent, 1 = easy, 2 = medium, 3 = hard */
  tick() {
    if (!this.on || !this.ctx || !this.beat) { this.beatAt = 0; return; }
    const c = this.ctx, step = 0.25; if (!this.beatAt || this.beatAt < c.currentTime - 0.5) { this.beatAt = c.currentTime + 0.05; this.beatNo = 0; }
    while (this.beatAt < c.currentTime + 0.12) {
      const n = this.beatNo++ % 16, t = this.beatAt, h = this.beat;
      if (n % 4 === 0 || (h > 1 && n === 10) || (h > 2 && n === 7)) this.tone(118, 40, t, 0.2, 0.42);
      if (n % 8 === 4) { this.hiss(t, 0.14, 0.16, 1700, 0.7); this.steel(t, 620, 0.035, 0.18, 0.3); }
      if (n % 2 === 0 && h > 1) this.hiss(t, 0.035, 0.055, 8200, 1.2, 'highpass', 8000, -0.3); if (h > 2 && n % 2) this.hiss(t, 0.025, 0.035, 9500, 1.2, 'highpass', 9000, 0.3);
      const bass = [49, 49, 58.27, 49, 49, 65.41, 58.27, 43.65][Math.floor((this.beatNo - 1) / 8) % 8]; if (n % 4 === 2 || (h > 1 && n % 8 === 3)) this.tone(bass, bass, t, 0.2, 0.2, 'sawtooth');
      this.beatAt += step;
    }
  }
}
