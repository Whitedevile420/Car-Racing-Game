/**
 * Procedural Web Audio synthesizer for dynamic engine acoustics,
 * turbo whine, tire screech, weather rain bed, nitro jet, and race UI cues.
 */
export class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private initialized = false;
  private muted = false;
  private masterVolume = 0.55;
  private lastGear = 1;

  public unlock() {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.masterVolume * 0.75;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic stack
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 420;
      engFilter.Q.value = 2.6;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.001;
      engFilter.connect(engGain);
      engGain.connect(master);

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 65;

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 130;

      const sub = ctx.createOscillator();
      sub.type = 'square';
      sub.frequency.value = 32.5;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.25;

      oscA.connect(engFilter);
      oscB.connect(engFilter);
      sub.connect(subGain);
      subGain.connect(engFilter);

      oscA.start();
      oscB.start();
      sub.start();

      this.engineOscA = oscA;
      this.engineOscB = oscB;
      this.engineSub = sub;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Turbo spool whistle
      const turbo = ctx.createOscillator();
      turbo.type = 'sine';
      turbo.frequency.value = 880;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0.0001;
      turbo.connect(turboGain);
      turboGain.connect(master);
      turbo.start();
      this.turboOsc = turbo;
      this.turboGain = turboGain;

      // Reusable noise buffer for tire screech, rain, and nitro
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Tire screech
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1650;
      screechFilter.Q.value = 5.5;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0.0001;
      screechSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      screechSrc.start();
      this.screechFilter = screechFilter;
      this.screechGain = screechGain;

      // Weather rain loop
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 920;
      rainFilter.Q.value = 0.6;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainGain = rainGain;

      // Nitro jet
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuf;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'lowpass';
      nitroFilter.frequency.value = 520;
      const nitroGain = ctx.createGain();
      nitroGain.gain.value = 0.0001;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroGain);
      nitroGain.connect(master);
      nitroSrc.start();
      this.nitroGain = nitroGain;

      this.initialized = true;
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume * 0.75, this.ctx.currentTime, 0.04);
    }
  }

  public setMasterVolume(volume: number) {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume * 0.75, this.ctx.currentTime, 0.04);
    }
  }

  public updateTelemetry(params: {
    active: boolean;
    rpmRatio: number;
    speedKmh: number;
    gear: number;
    throttle: boolean;
    slipAngleDeg: number;
    wetness: number;
    nitroActive: boolean;
    isRain: boolean;
  }) {
    if (!this.initialized || !this.ctx || !this.engineGain || !this.engineOscA || !this.engineOscB || !this.engineSub || !this.engineFilter) {
      return;
    }
    const t = this.ctx.currentTime;
    if (!params.active) {
      this.engineGain.gain.setTargetAtTime(0.0001, t, 0.08);
      this.turboGain?.gain.setTargetAtTime(0.0001, t, 0.08);
      this.screechGain?.gain.setTargetAtTime(0.0001, t, 0.08);
      this.nitroGain?.gain.setTargetAtTime(0.0001, t, 0.08);
      this.rainGain?.gain.setTargetAtTime(params.isRain ? 0.06 : 0.0001, t, 0.15);
      return;
    }

    const baseFreq = 52 + params.rpmRatio * 188 + Math.min(40, params.speedKmh * 0.12);
    this.engineOscA.frequency.setTargetAtTime(baseFreq, t, 0.04);
    this.engineOscB.frequency.setTargetAtTime(baseFreq * 1.98, t, 0.04);
    this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.04);
    this.engineFilter.frequency.setTargetAtTime(params.throttle ? 600 + params.rpmRatio * 1500 : 280 + params.rpmRatio * 600, t, 0.05);
    this.engineGain.gain.setTargetAtTime(params.throttle ? 0.19 : 0.085, t, 0.05);

    if (params.gear > this.lastGear && params.speedKmh > 35) {
      this.playShiftPop();
    }
    this.lastGear = params.gear;

    if (this.turboOsc && this.turboGain) {
      this.turboOsc.frequency.setTargetAtTime(1100 + params.rpmRatio * 2200, t, 0.06);
      this.turboGain.gain.setTargetAtTime(params.throttle && params.rpmRatio > 0.45 ? 0.028 * params.rpmRatio : 0.0001, t, 0.08);
    }

    if (this.screechGain && this.screechFilter) {
      const slipNorm = params.speedKmh > 25 ? Math.max(0, Math.min(1, (params.slipAngleDeg - 9) / 20)) : 0;
      this.screechFilter.frequency.setTargetAtTime(params.wetness > 0.5 ? 2100 : 1450, t, 0.05);
      this.screechGain.gain.setTargetAtTime(slipNorm * (params.wetness > 0.5 ? 0.09 : 0.12), t, 0.04);
    }

    this.rainGain?.gain.setTargetAtTime(params.isRain ? 0.11 : 0.0001, t, 0.18);
    this.nitroGain?.gain.setTargetAtTime(params.nitroActive ? 0.24 : 0.0001, t, 0.04);
  }

  public playShiftPop() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playCollision(intensity: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110 + clamped * 40, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.16);
    g.gain.setValueAtTime(0.28 * clamped, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playCountdownBeep(isGo: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, t);
    g.gain.setValueAtTime(isGo ? 0.22 : 0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.34 : 0.16));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (isGo ? 0.36 : 0.18));
  }

  public playFinishFanfare() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const start = t + idx * 0.11;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playUiTick() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.03);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  public playGunShot() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.075);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  public playRocketLaunch() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(85, t + 0.34);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.38);
  }

  public playExplosion() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(22, t + 0.42);
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.48);
  }

  public playRamSlam() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playKoSting() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [440, 659.25, 880].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const s = t + idx * 0.06;
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.16, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.24);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(s);
      osc.stop(s + 0.26);
    });
  }

  public playPickup() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(1040, t + 0.16);
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public dispose() {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
