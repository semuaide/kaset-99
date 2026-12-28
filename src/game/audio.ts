export class VhsAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private hissGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  public enabled = true;
  private started = false;

  public unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.72;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this.makeNoiseBuffer(2.0);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started) {
      this.startAmbience();
      this.started = true;
    }
  }

  public setEnabled(on: boolean) {
    this.enabled = on;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(on ? 0.72 : 0.0001, this.ctx.currentTime, 0.05);
    }
    if (on) this.unlock();
  }

  private makeNoiseBuffer(sec: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.06 * w) / 1.06;
      ch[i] = w * 0.45 + last * 0.55;
    }
    return buf;
  }

  private startAmbience() {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const ctx = this.ctx;

    // Subtle VHS tape hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.noiseBuf;
    hiss.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3400;
    bp.Q.value = 0.9;
    this.hissGain = ctx.createGain();
    this.hissGain.gain.value = 0.022;
    hiss.connect(bp);
    bp.connect(this.hissGain);
    this.hissGain.connect(this.master);
    hiss.start();

    // Subtle 55Hz CRT + fluorescent hum
    const hum = ctx.createOscillator();
    hum.type = "sawtooth";
    hum.frequency.value = 55;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 140;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.028;
    hum.connect(lp);
    lp.connect(this.humGain);
    this.humGain.connect(this.master);
    hum.start();
  }

  public setCamMode(inCam: boolean) {
    if (!this.ctx || !this.hissGain || !this.humGain) return;
    const t = this.ctx.currentTime;
    this.hissGain.gain.setTargetAtTime(inCam ? 0.045 : 0.018, t, 0.08);
    this.humGain.gain.setTargetAtTime(inCam ? 0.038 : 0.022, t, 0.08);
  }

  public playCamClick() {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuf) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Crisp mechanical relay click
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.045);
    g.gain.setValueAtTime(0.13, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.06);

    // Brief VHS static burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1200;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.12, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.master);
    src.start(t, Math.random() * 1.2, 0.12);
  }

  public playDoor(locked: boolean) {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuf) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Heavy metallic magnetic slam
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(locked ? 135 : 195, t);
    osc.frequency.exponentialRampToValueAtTime(locked ? 38 : 68, t + 0.22);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.28);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = locked ? 420 : 680;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.2, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    src.start(t, Math.random(), 0.2);
  }

  public playLure() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const freqs = [660, 880, 520];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      const st = t + idx * 0.11;
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.11, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(st);
      osc.stop(st + 0.24);
    });
  }

  public playFootstep(intensity = 0.5) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(92, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.14);
    g.gain.setValueAtTime(0.16 * intensity, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playHeartbeat(intensity = 0.6) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [0, 0.22].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      const st = t + offset;
      osc.frequency.setValueAtTime(idx === 0 ? 64 : 52, st);
      osc.frequency.exponentialRampToValueAtTime(28, st + 0.16);
      g.gain.setValueAtTime((idx === 0 ? 0.22 : 0.15) * intensity, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.18);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(st);
      osc.stop(st + 0.2);
    });
  }

  public playBlockSuccess() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // Heavy knock on steel door + relieved low chime
    [0, 0.16].forEach((off) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(110, t + off);
      osc.frequency.exponentialRampToValueAtTime(42, t + off + 0.1);
      g.gain.setValueAtTime(0.24, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.12);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(t + off);
      osc.stop(t + off + 0.13);
    });
  }

  public playBreachSting() {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuf) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1100;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.36, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    src.start(t, 0, 0.68);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(185, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.62);
    og.gain.setValueAtTime(0.26, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.64);
    osc.connect(og);
    og.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.66);
  }

  public playShiftWin() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      const st = t + i * 0.22;
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.14, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.65);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(st);
      osc.stop(st + 0.68);
    });
  }
}
