import { EngineType } from '../types';

class HighwaySoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  // Active Engine Nodes
  private engineType: EngineType = 'rotary';
  private oscPrimary: OscillatorNode | null = null;
  private oscSecondary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscTurbo: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private vtecFilter: BiquadFilterNode | null = null;
  private vtecGain: GainNode | null = null;
  private waveShaper: WaveShaperNode | null = null;

  // Rev-limiter & spark-cut state
  private isLimiterActive = false;
  private limiterInterval: number | null = null;

  // State tracking for lift-off and BOV
  private prevThrottle = 0;
  private prevBoost = 0;
  private isRunning = false;
  private isMuted = false;

  public init() {
    if (this.ctx) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.4;
      this.engineGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.7;
      this.sfxGain.connect(this.masterGain);
    } catch (e) {
      console.warn('Web Audio API not initialized', e);
    }
  }

  public resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Create custom distortion curve for gritty engine harmonics
  private makeDistortionCurve(amount: number): Float32Array {
    const k = amount;
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  // Switch car and rebuild audio graph
  public setCarEngine(type: EngineType) {
    this.stopEngine();
    this.engineType = type;
    this.startEngine();
  }

  public startEngine() {
    if (!this.ctx) this.init();
    if (!this.ctx || this.isRunning) return;
    this.resume();

    try {
      const now = this.ctx.currentTime;

      // Master waveshaper for raw mechanical combustion texture
      this.waveShaper = this.ctx.createWaveShaper();
      const distAmount =
        this.engineType === 'rotary' ? 14 : this.engineType === 'rallyturbo' ? 12 : 8;
      this.waveShaper.curve = this.makeDistortionCurve(distAmount) as any;
      this.waveShaper.oversample = '2x';

      // Base Filter
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.setValueAtTime(400, now);
      this.engineFilter.Q.setValueAtTime(3.5, now);

      // Primary cylinder/rotor firing pulse oscillator
      this.oscPrimary = this.ctx.createOscillator();
      this.oscSecondary = this.ctx.createOscillator();
      this.oscSub = this.ctx.createOscillator();

      if (this.engineType === 'rotary') {
        // High-pitch, buzzy triangular-sawtooth rotary note with high harmonics
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'sawtooth';
        this.oscSub.type = 'triangle';
      } else if (this.engineType === 'vtec') {
        // Crisp 4-cylinder naturally aspirated note
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'triangle';
        this.oscSub.type = 'sine';

        // Secondary VTEC resonance filter & gain for crossover scream
        this.vtecFilter = this.ctx.createBiquadFilter();
        this.vtecFilter.type = 'bandpass';
        this.vtecFilter.frequency.setValueAtTime(3200, now);
        this.vtecFilter.Q.setValueAtTime(5.5, now);

        this.vtecGain = this.ctx.createGain();
        this.vtecGain.gain.setValueAtTime(0.0, now);

        this.oscPrimary.connect(this.vtecFilter);
        this.vtecFilter.connect(this.vtecGain);
        if (this.engineGain) {
          this.vtecGain.connect(this.engineGain);
        }
      } else if (this.engineType === 'rallyturbo') {
        // 4-cylinder rally turbo (4G63): Punchy, aggressive mid-range rasp with anti-lag
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'square';
        this.oscSub.type = 'triangle';
      } else if (this.engineType === 'v8muscle') {
        // American V8 Muscle (Dodge Charger / Challenger): Deep throaty crossplane rumble
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'triangle';
        this.oscSub.type = 'sawtooth';
      } else if (this.engineType === 'gtrhero') {
        // BMW M3 GTR P60B40 Race V8 + Straight-cut dogbox transmission whine
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'sawtooth';
        this.oscSub.type = 'triangle';
      } else if (this.engineType === 'exoticv10') {
        // Exotic V10 (Audi Le Mans quattro): High-frequency shrieking howl
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'triangle';
        this.oscSub.type = 'sine';
      } else {
        // Turbocharged inline-6 (RB26 & 2JZ): Deep heavy throaty rumble with sub-bass foundation
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'sawtooth';
        this.oscSub.type = 'sawtooth';
      }

      // Spool / Whistle / Transmission Whine Generator (Turbo cars & M3 GTR straight-cut dogbox)
      if (
        this.engineType === 'rotary' ||
        this.engineType === 'turbo' ||
        this.engineType === 'twinturbo' ||
        this.engineType === 'rallyturbo' ||
        this.engineType === 'gtrhero' ||
        this.engineType === 'exoticv10'
      ) {
        this.oscTurbo = this.ctx.createOscillator();
        this.oscTurbo.type = this.engineType === 'gtrhero' ? 'triangle' : 'sine';
        this.oscTurbo.frequency.setValueAtTime(this.engineType === 'gtrhero' ? 850 : 1400, now);

        this.turboGain = this.ctx.createGain();
        this.turboGain.gain.setValueAtTime(0.0, now);

        this.oscTurbo.connect(this.turboGain);
        if (this.engineGain) {
          this.turboGain.connect(this.engineGain);
        }
        this.oscTurbo.start();
      }

      // Connect standard path
      this.oscPrimary.connect(this.engineFilter);
      this.oscSecondary.connect(this.engineFilter);
      this.oscSub.connect(this.engineFilter);

      this.engineFilter.connect(this.waveShaper);
      if (this.engineGain) {
        this.waveShaper.connect(this.engineGain);
      }

      this.oscPrimary.start();
      this.oscSecondary.start();
      this.oscSub.start();

      this.isRunning = true;
    } catch (e) {
      console.warn('Failed starting engine synthesizer', e);
    }
  }

  public stopEngine() {
    try {
      if (this.limiterInterval) {
        window.clearInterval(this.limiterInterval);
        this.limiterInterval = null;
      }
      this.oscPrimary?.stop();
      this.oscSecondary?.stop();
      this.oscSub?.stop();
      this.oscTurbo?.stop();
      this.oscPrimary?.disconnect();
      this.oscSecondary?.disconnect();
      this.oscSub?.disconnect();
      this.oscTurbo?.disconnect();
    } catch (e) {
      // Ignore cleanup
    }
    this.oscPrimary = null;
    this.oscSecondary = null;
    this.oscSub = null;
    this.oscTurbo = null;
    this.isRunning = false;
  }

  // Real-time engine audio update based on RPM, Throttle, Redline, Boost, VTEC
  public update(
    rpm: number,
    redlineRpm: number,
    throttle: number,
    boostPsi: number,
    isRedlineBouncing: boolean,
    onBackfireCallback?: () => void
  ) {
    if (!this.ctx || !this.isRunning || !this.oscPrimary || !this.engineFilter || !this.engineGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const rpmNorm = Math.min(1.0, Math.max(0.1, rpm / redlineRpm));

    // Calculate base fundamental pitch frequency
    let fundamentalHz = 40;
    if (this.engineType === 'rotary') {
      // Rotary: 3 rotor faces per eccentric shaft revolution, high-pitch raspy buzz (62Hz to 495Hz)
      fundamentalHz = 62 + rpmNorm * 433;
    } else if (this.engineType === 'vtec') {
      // 4-cylinder naturally aspirated (44Hz to 355Hz)
      fundamentalHz = 44 + rpmNorm * 311;
    } else if (this.engineType === 'rallyturbo') {
      // 4-cylinder rally turbo 4G63 (46Hz to 365Hz punchy mid rasp)
      fundamentalHz = 46 + rpmNorm * 320;
    } else if (this.engineType === 'v8muscle') {
      // Crossplane American V8 (28Hz to 240Hz deep muscle rumble)
      fundamentalHz = 28 + rpmNorm * 212;
    } else if (this.engineType === 'gtrhero') {
      // P60B40 Race V8 (42Hz to 385Hz race-bred howl)
      fundamentalHz = 42 + rpmNorm * 343;
    } else if (this.engineType === 'exoticv10') {
      // High-revving Exotic V10 (52Hz to 460Hz screaming howl)
      fundamentalHz = 52 + rpmNorm * 408;
    } else {
      // Inline-6 (2JZ & RB26): 3 ignition events per crank rev with deep low-end rumble (36Hz to 285Hz)
      fundamentalHz = 36 + rpmNorm * 249;
    }

    // Apply frequency smoothly
    this.oscPrimary.frequency.setTargetAtTime(fundamentalHz, now, 0.03);

    if (this.oscSecondary) {
      // Harmonics
      const secondHarmonic =
        this.engineType === 'rotary'
          ? fundamentalHz * 1.5 // Characteristic rotary tri-lobe harmonic
          : this.engineType === 'turbo' || this.engineType === 'twinturbo'
          ? fundamentalHz * 2.0 // Deep even-order straight-six harmonic
          : this.engineType === 'rallyturbo'
          ? fundamentalHz * 1.75
          : this.engineType === 'v8muscle'
          ? fundamentalHz * 1.5
          : this.engineType === 'gtrhero'
          ? fundamentalHz * 2.0
          : this.engineType === 'exoticv10'
          ? fundamentalHz * 2.5
          : fundamentalHz * 1.33;
      this.oscSecondary.frequency.setTargetAtTime(secondHarmonic, now, 0.03);
    }

    if (this.oscSub) {
      const subHarmonic =
        this.engineType === 'rotary'
          ? fundamentalHz * 3.0
          : this.engineType === 'v8muscle'
          ? fundamentalHz * 0.5
          : this.engineType === 'exoticv10'
          ? fundamentalHz * 1.25
          : fundamentalHz * 0.5;
      this.oscSub.frequency.setTargetAtTime(subHarmonic, now, 0.035);
    }

    // Engine Filter cutoff shifts with RPM & Throttle load
    const loadBonus = throttle * 750;
    const filterCutoff =
      this.engineType === 'rotary'
        ? 500 + rpmNorm * 3200 + loadBonus // Brighter high-end rasp for rotary
        : this.engineType === 'v8muscle'
        ? 280 + rpmNorm * 1900 + loadBonus // Deeper low pass for muscle
        : this.engineType === 'gtrhero' || this.engineType === 'exoticv10'
        ? 480 + rpmNorm * 3500 + loadBonus // Crisp aggressive upper mid
        : 340 + rpmNorm * 2500 + loadBonus;
    this.engineFilter.frequency.setTargetAtTime(filterCutoff, now, 0.035);

    // VTEC Crossover Behavior (Civic Screamer - Dramatic Cam Switch at 5,800 RPM)
    if (this.engineType === 'vtec' && this.vtecGain && this.vtecFilter) {
      const isVtec = rpm >= 5800;
      if (isVtec) {
        // Dramatic VTEC high-cam induction roar engagement
        const vtecIntensity = Math.min(1.0, 0.4 + ((rpm - 5800) / 2800) * 0.6) * (0.4 + throttle * 0.6);
        this.vtecGain.gain.setTargetAtTime(0.42 * vtecIntensity, now, 0.02);
        this.vtecFilter.frequency.setTargetAtTime(3200 + rpmNorm * 1600, now, 0.02);
      } else {
        this.vtecGain.gain.setTargetAtTime(0.0, now, 0.04);
      }
    }

    // Spool / Whistle / Straight-Cut Transmission Whine (M3 GTR signature dogbox whine)
    if (this.oscTurbo && this.turboGain) {
      if (this.engineType === 'gtrhero') {
        // M3 GTR iconic straight-cut gearbox whine whistle that climbs steeply with speed and RPM
        const dogboxWhineFreq = 580 + rpmNorm * 2800;
        this.oscTurbo.frequency.setTargetAtTime(dogboxWhineFreq, now, 0.04);
        const whineVol = 0.08 + rpmNorm * 0.16 + throttle * 0.08;
        this.turboGain.gain.setTargetAtTime(whineVol, now, 0.04);
      } else {
        const boostNorm = Math.min(1.0, Math.max(0, boostPsi / 18.0));
        const turboWhistleFreq = 2000 + boostNorm * 4200 + rpmNorm * 1400;
        this.oscTurbo.frequency.setTargetAtTime(turboWhistleFreq, now, 0.05);

        const turboVol = boostNorm * (0.05 + throttle * 0.12);
        this.turboGain.gain.setTargetAtTime(turboVol, now, 0.04);

        // Detect Throttle Lift-Off under Boost -> Trigger Blow-Off Valve Flutter
        if (this.prevThrottle > 0.55 && throttle < 0.2 && this.prevBoost > 4.5) {
          this.playBlowOffValveFlutter(this.prevBoost);
          this.playExhaustBackfire();
          if (onBackfireCallback) onBackfireCallback();
        }
      }
    }

    // Rev Limiter Spark-Cut Bounce
    if (isRedlineBouncing && !this.isLimiterActive) {
      this.startRevLimiterBounce(onBackfireCallback);
    } else if (!isRedlineBouncing && this.isLimiterActive) {
      this.stopRevLimiterBounce();
    }

    // Deceleration / Lift-Off Exhaust Pops (Random burst when dropping throttle at high revs)
    if (this.prevThrottle > 0.5 && throttle <= 0.1 && rpm > 4200) {
      if (Math.random() < 0.8) {
        this.playExhaustBackfire();
        if (onBackfireCallback) onBackfireCallback();
      }
    }

    this.prevThrottle = throttle;
    this.prevBoost = boostPsi;

    // Master Engine Volume based on throttle load and rotary idle brap modulation
    if (!this.isLimiterActive) {
      let baseGain = 0.2 + throttle * 0.24 + rpmNorm * 0.16;
      if (this.engineType === 'rotary' && rpm < 1350) {
        // Rotary idle brap rhythm pulse
        const brapLope = 0.85 + Math.sin(now * 38) * 0.25;
        baseGain *= brapLope;
      }
      this.engineGain.gain.setTargetAtTime(baseGain, now, 0.03);
    }
  }

  // Rev-Limiter Ignition Cut ("tat-tat-tat-tat-tat")
  private startRevLimiterBounce(onBackfireCallback?: () => void) {
    if (this.limiterInterval) return;
    this.isLimiterActive = true;

    // Spark cut frequency ~20Hz with punchy audible pops
    let sparkState = false;
    this.limiterInterval = window.setInterval(() => {
      if (!this.ctx || !this.engineGain) return;
      sparkState = !sparkState;
      const now = this.ctx.currentTime;

      if (sparkState) {
        // Ignition cut: mute engine body, fire sharp audible rev-cut pop
        this.engineGain.gain.setValueAtTime(0.02, now);
        this.playLimiterPop();
        if (onBackfireCallback && Math.random() < 0.75) onBackfireCallback();
      } else {
        // Ignition restore
        this.engineGain.gain.setValueAtTime(0.48, now);
      }
    }, 45);
  }

  private stopRevLimiterBounce() {
    if (this.limiterInterval) {
      window.clearInterval(this.limiterInterval);
      this.limiterInterval = null;
    }
    this.isLimiterActive = false;
  }

  // Blow-Off Valve Compressor Surge Flutter ("tsu-tsu-tsu-tsu-tsu")
  public playBlowOffValveFlutter(boostLevel = 14) {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const pulseCount = 5;
      const pulseDuration = 0.055;

      for (let i = 0; i < pulseCount; i++) {
        const pulseTime = now + i * 0.065;
        const decay = Math.pow(0.62, i);

        // Filtered high-pressure surge hiss burst
        const bufferSize = Math.floor(this.ctx.sampleRate * pulseDuration);
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let j = 0; j < bufferSize; j++) {
          data[j] = (Math.random() * 2 - 1) * Math.exp((-j / bufferSize) * 4);
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(3600 - i * 380, pulseTime);
        filter.Q.setValueAtTime(5.5, pulseTime);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.45 * decay * Math.min(1.8, Math.max(0.8, boostLevel / 9)), pulseTime);
        gain.gain.exponentialRampToValueAtTime(0.001, pulseTime + pulseDuration);

        noise.connect(filter);
        filter.connect(gain);
        if (this.sfxGain) {
          gain.connect(this.sfxGain);
        }

        noise.start(pulseTime);
      }
    } catch (e) {
      // Audio fallback
    }
  }

  // Exhaust Backfire Pop with Thud
  public playExhaustBackfire() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;

      // Pop transient
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp((-i / bufferSize) * 8);
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.09);

      // Sub thud
      const sub = this.ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(30, now + 0.08);

      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.5, now);
      subGain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

      noise.connect(filter);
      filter.connect(gain);
      sub.connect(subGain);

      if (this.sfxGain) {
        gain.connect(this.sfxGain);
        subGain.connect(this.sfxGain);
      }

      noise.start(now);
      sub.start(now);
      sub.stop(now + 0.09);
    } catch (e) {
      // Audio fallback
    }
  }

  private playLimiterPop() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;

      // 1. Sharp snappy spark-cut transient
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(35, now + 0.045);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.75, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

      // 2. Crackle noise burst
      const bufSize = Math.floor(this.ctx.sampleRate * 0.035);
      const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp((-i / bufSize) * 6);
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(1400, now);
      noiseFilter.Q.setValueAtTime(3.0, now);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.65, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

      osc.connect(gain);
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);

      if (this.sfxGain) {
        gain.connect(this.sfxGain);
        noiseGain.connect(this.sfxGain);
      }

      osc.start(now);
      noise.start(now);
      osc.stop(now + 0.045);
    } catch (e) {
      // Ignore
    }
  }

  // Gear Shift Mechanical Clunk
  public playGearShift() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.05);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);

      osc.connect(gain);
      if (this.sfxGain) gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch (e) {
      // Ignore
    }
  }

  // Crash Impact Sound
  public playCrash() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;

      // Heavy explosion thud
      const sub = this.ctx.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(140, now);
      sub.frequency.exponentialRampToValueAtTime(20, now + 0.45);

      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.8, now);
      subGain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);

      // Metal Crunch Noise
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.4);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp((-i / bufferSize) * 3);
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.Q.setValueAtTime(2.0, now);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.7, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);

      sub.connect(subGain);
      noise.connect(filter);
      filter.connect(noiseGain);

      if (this.sfxGain) {
        subGain.connect(this.sfxGain);
        noiseGain.connect(this.sfxGain);
      }

      sub.start(now);
      sub.stop(now + 0.5);
      noise.start(now);
    } catch (e) {
      // Ignore
    }
  }

  public playTireScreech() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(650, now);
      osc.frequency.linearRampToValueAtTime(800, now + 0.15);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(8.0, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);

      osc.connect(filter);
      filter.connect(gain);
      if (this.sfxGain) gain.connect(this.sfxGain);

      osc.start(now);
      osc.stop(now + 0.2);
    } catch (e) {
      // Ignore
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : 0.85, this.ctx.currentTime);
    }
    return this.isMuted;
  }
}

export const sound = new HighwaySoundEngine();
