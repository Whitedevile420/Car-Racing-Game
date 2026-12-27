/**
 * Procedural Web Audio synthesizer for dynamic engine acoustics,
 * turbo whine, tire screech, weather rain bed, nitro jet, race UI cues,
 * and looping synthwave racing background music.
 * Hardened for Android WebView / Capacitor APK & mobile Safari unlock.
 */
export type MusicMode = 'off' | 'menu' | 'race' | 'battle';

const MENU_BASS = [55, 55, 65.41, 49, 43.65, 43.65, 49, 55]; // A1-C2-G1-F1
const RACE_BASS = [55, 55, 55, 65.41, 73.42, 73.42, 65.41, 49, 43.65, 43.65, 43.65, 49, 55, 55, 61.74, 55];
const RACE_ARP = [220, 261.63, 329.63, 392, 329.63, 261.63, 293.66, 349.23, 440, 349.23, 293.66, 261.63, 220, 329.63, 440, 392];
const BATTLE_BASS = [49, 49, 58.27, 49, 43.65, 43.65, 65.41, 58.27];
const BATTLE_ARP = [196, 233.08, 293.66, 196, 174.61, 220, 261.63, 349.23];

export class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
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
  private noiseBuf: AudioBuffer | null = null;
  private initialized = false;
  private muted = false;
  private masterVolume = 0.85;
  private musicVolume = 0.72;
  private sfxVolume = 0.88;
  private lastGear = 1;
  private musicMode: MusicMode = 'menu';
  private musicTimer: number | null = null;
  private musicStep = 0;

  public unlock() {
    if (this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') {
        void this.ctx.resume().catch(() => {});
      }
      this.playSilentKick();
      this.ensureMusicTimer();
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
        void ctx.resume().catch(() => {});
      }

      // Dynamics compressor keeps phone speakers loud & punchy without distortion
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;
      compressor.connect(ctx.destination);
      this.compressor = compressor;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.masterVolume * 0.92;
      master.connect(compressor);
      this.masterGain = master;

      // Dedicated music bus (slightly ducked during race so engine + combat punch through)
      const musicGain = ctx.createGain();
      musicGain.gain.value = this.musicMode === 'off' ? 0.0001 : this.getTargetMusicGain();
      musicGain.connect(master);
      this.musicGain = musicGain;

      // Dedicated SFX & Engine bus
      const sfxGain = ctx.createGain();
      sfxGain.gain.value = this.sfxVolume;
      sfxGain.connect(master);
      this.sfxGain = sfxGain;

      // Engine harmonic stack
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 460;
      engFilter.Q.value = 2.4;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0001;
      engFilter.connect(engGain);
      engGain.connect(sfxGain);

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
      turboGain.connect(sfxGain);
      turbo.start();
      this.turboOsc = turbo;
      this.turboGain = turboGain;

      // Reusable noise buffer for tire screech, rain, nitro, and percussion
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = noiseBuf;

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
      screechGain.connect(sfxGain);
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
      rainGain.connect(sfxGain);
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
      nitroGain.connect(sfxGain);
      nitroSrc.start();
      this.nitroGain = nitroGain;

      this.initialized = true;
      this.playSilentKick();
      this.setMusicMode(this.musicMode);
      this.ensureMusicTimer();
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  private playSilentKick() {
    if (!this.ctx) return;
    try {
      const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  private getTargetMusicGain(): number {
    const base = this.musicMode === 'off' ? 0 : this.musicMode === 'menu' ? 0.44 : this.musicMode === 'battle' ? 0.38 : 0.34;
    return Math.max(0.0001, base * this.musicVolume);
  }

  public setMusicMode(mode: MusicMode) {
    if (this.musicMode !== mode) {
      this.musicMode = mode;
      this.musicStep = 0;
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getTargetMusicGain(), this.ctx.currentTime, 0.25);
    }
    if (this.initialized) {
      this.ensureMusicTimer();
    }
  }

  private ensureMusicTimer() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (!this.initialized || this.musicMode === 'off') return;
    const stepMs = this.musicMode === 'battle' ? 215 : this.musicMode === 'race' ? 235 : 440;
    this.musicTimer = window.setInterval(() => this.triggerMusicStep(), stepMs);
  }

  private triggerMusicStep() {
    if (!this.initialized || !this.ctx || !this.musicGain || this.muted || this.musicMode === 'off') {
      return;
    }
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const step = this.musicStep++;

    if (this.musicMode === 'menu') {
      const bassFreq = MENU_BASS[step % MENU_BASS.length];
      this.playSynthTone(bassFreq, 'triangle', 0.38, 0.22, t, 340);
      if (step % 2 === 0) {
        this.playSynthTone(bassFreq * 4, 'sine', 0.55, 0.08, t, 1400);
      }
      if (step % 4 === 0) {
        this.playKick(t, 0.18);
      }
      return;
    }

    const isBattle = this.musicMode === 'battle';
    const bassList = isBattle ? BATTLE_BASS : RACE_BASS;
    const arpList = isBattle ? BATTLE_ARP : RACE_ARP;
    const bassFreq = bassList[step % bassList.length];
    const arpFreq = arpList[step % arpList.length];

    // Driving punchy bassline
    this.playSynthTone(bassFreq, 'sawtooth', isBattle ? 0.17 : 0.19, 0.26, t, isBattle ? 480 : 420);
    // Synthwave arpeggio lead
    if (step % 1 === 0) {
      this.playSynthTone(arpFreq, isBattle ? 'square' : 'triangle', 0.12, isBattle ? 0.09 : 0.11, t, 2200);
    }
    // Kick on quarter beats
    if (step % 2 === 0) {
      this.playKick(t, isBattle ? 0.36 : 0.28);
    }
    // Off-beat crisp hi-hat
    if (step % 2 === 1) {
      this.playHat(t, isBattle ? 0.12 : 0.09);
    }
  }

  private playSynthTone(
    freq: number,
    type: OscillatorType,
    dur: number,
    vol: number,
    startTime: number,
    filterHz: number
  ) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterHz, startTime);
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private playKick(startTime: number, vol: number) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.12);
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.15);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + 0.16);
  }

  private playHat(startTime: number, vol: number) {
    if (!this.ctx || !this.musicGain || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(5200, startTime);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.045);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    src.start(startTime);
    src.stop(startTime + 0.05);
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume * 0.92, this.ctx.currentTime, 0.04);
    }
  }

  public setMasterVolume(volume: number) {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume * 0.92, this.ctx.currentTime, 0.04);
    }
  }

  public setMusicVolume(volume: number) {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getTargetMusicGain(), this.ctx.currentTime, 0.08);
    }
  }

  public setSfxVolume(volume: number) {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(Math.max(0.0001, this.sfxVolume), this.ctx.currentTime, 0.05);
    }
  }

  private getSfxTarget(): AudioNode | null {
    return this.sfxGain || this.masterGain;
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
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineGain ||
      !this.engineOscA ||
      !this.engineOscB ||
      !this.engineSub ||
      !this.engineFilter
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    if (!params.active) {
      this.engineGain.gain.setTargetAtTime(0.0001, t, 0.08);
      this.turboGain?.gain.setTargetAtTime(0.0001, t, 0.08);
      this.screechGain?.gain.setTargetAtTime(0.0001, t, 0.08);
      this.nitroGain?.gain.setTargetAtTime(0.0001, t, 0.08);
      this.rainGain?.gain.setTargetAtTime(params.isRain ? 0.07 : 0.0001, t, 0.15);
      return;
    }

    const baseFreq = 54 + params.rpmRatio * 195 + Math.min(44, params.speedKmh * 0.13);
    this.engineOscA.frequency.setTargetAtTime(baseFreq, t, 0.04);
    this.engineOscB.frequency.setTargetAtTime(baseFreq * 1.98, t, 0.04);
    this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.04);
    this.engineFilter.frequency.setTargetAtTime(
      params.throttle ? 640 + params.rpmRatio * 1600 : 300 + params.rpmRatio * 620,
      t,
      0.05
    );
    this.engineGain.gain.setTargetAtTime(params.throttle ? 0.24 : 0.11, t, 0.05);

    if (params.gear > this.lastGear && params.speedKmh > 35) {
      this.playShiftPop();
    }
    this.lastGear = params.gear;

    if (this.turboOsc && this.turboGain) {
      this.turboOsc.frequency.setTargetAtTime(1100 + params.rpmRatio * 2200, t, 0.06);
      this.turboGain.gain.setTargetAtTime(
        params.throttle && params.rpmRatio > 0.45 ? 0.036 * params.rpmRatio : 0.0001,
        t,
        0.08
      );
    }

    if (this.screechGain && this.screechFilter) {
      const slipNorm =
        params.speedKmh > 25 ? Math.max(0, Math.min(1, (params.slipAngleDeg - 9) / 20)) : 0;
      this.screechFilter.frequency.setTargetAtTime(params.wetness > 0.5 ? 2100 : 1450, t, 0.05);
      this.screechGain.gain.setTargetAtTime(slipNorm * (params.wetness > 0.5 ? 0.11 : 0.14), t, 0.04);
    }

    this.rainGain?.gain.setTargetAtTime(params.isRain ? 0.12 : 0.0001, t, 0.18);
    this.nitroGain?.gain.setTargetAtTime(params.nitroActive ? 0.28 : 0.0001, t, 0.04);
  }

  public playShiftPop() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
    g.gain.setValueAtTime(0.32 * clamped, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
    g.gain.setValueAtTime(isGo ? 0.26 : 0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.34 : 0.16));
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
      g.gain.setValueAtTime(0.2, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(g);
      const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
      g.gain.setValueAtTime(0.2, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.24);
      osc.connect(g);
      const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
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
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    const out = this.getSfxTarget();
    if (!out) return;
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public dispose() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.compressor = null;
    this.initialized = false;
  }
}
