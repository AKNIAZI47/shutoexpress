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
      this.waveShaper.curve = this.makeDistortionCurve(this.engineType === 'rotary' ? 14 : 8) as any;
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
        // High-pitch, buzzy triangular-sawtooth rotary note
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'triangle';
        this.oscSub.type = 'sawtooth';
      } else if (this.engineType === 'vtec') {
        // Crisp 4-cylinder naturally aspirated note
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'triangle';
        this.oscSub.type = 'sine';

        // Secondary VTEC resonance filter & gain for crossover scream
        this.vtecFilter = this.ctx.createBiquadFilter();
        this.vtecFilter.type = 'bandpass';
        this.vtecFilter.frequency.setValueAtTime(2800, now);
        this.vtecFilter.Q.setValueAtTime(4.0, now);

        this.vtecGain = this.ctx.createGain();
        this.vtecGain.gain.setValueAtTime(0.0, now);

        this.oscPrimary.connect(this.vtecFilter);
        this.vtecFilter.connect(this.vtecGain);
        if (this.engineGain) {
          this.vtecGain.connect(this.engineGain);
        }
      } else {
        // Turbocharged inline-6: Deep heavy throaty rumble
        this.oscPrimary.type = 'sawtooth';
        this.oscSecondary.type = 'sawtooth';
        this.oscSub.type = 'triangle';
      }

      // Turbo spool whistle generator for turbo cars
      if (this.engineType === 'rotary' || this.engineType === 'turbo') {
        this.oscTurbo = this.ctx.createOscillator();
        this.oscTurbo.type = 'sine';
        this.oscTurbo.frequency.setValueAtTime(1200, now);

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
      // Rotary: 3 ignition events per rotor revolution, buzzes high (60Hz to 480Hz)
      fundamentalHz = 55 + rpmNorm * 380;
    } else if (this.engineType === 'vtec') {
      // 4-cylinder: 2 ignition events per crank rev (45Hz to 360Hz)
      fundamentalHz = 45 + rpmNorm * 320;
    } else {
      // Inline-6: 3 ignition events per crank rev, deeper low end (38Hz to 310Hz)
      fundamentalHz = 38 + rpmNorm * 270;
    }

    // Apply frequency smoothly
    this.oscPrimary.frequency.setTargetAtTime(fundamentalHz, now, 0.035);

    if (this.oscSecondary) {
      // Harmonics
      const secondHarmonic =
        this.engineType === 'rotary'
          ? fundamentalHz * 1.5
          : this.engineType === 'turbo'
          ? fundamentalHz * 2.0
          : fundamentalHz * 1.33;
      this.oscSecondary.frequency.setTargetAtTime(secondHarmonic, now, 0.035);
    }

    if (this.oscSub) {
      const subHarmonic = fundamentalHz * 0.5;
      this.oscSub.frequency.setTargetAtTime(subHarmonic, now, 0.04);
    }

    // Engine Filter cutoff shifts with RPM & Throttle load
    const loadBonus = throttle * 600;
    const filterCutoff = 350 + rpmNorm * 2600 + loadBonus;
    this.engineFilter.frequency.setTargetAtTime(filterCutoff, now, 0.04);

    // VTEC Crossover Behavior (Civic Screamer)
    if (this.engineType === 'vtec' && this.vtecGain && this.vtecFilter) {
      const isVtec = rpm >= 5800;
      if (isVtec) {
        // VTEC high-cam scream engagement
        const vtecIntensity = Math.min(1.0, (rpm - 5800) / 2800) * (0.3 + throttle * 0.7);
        this.vtecGain.gain.setTargetAtTime(0.25 * vtecIntensity, now, 0.03);
        this.vtecFilter.frequency.setTargetAtTime(2600 + rpmNorm * 1800, now, 0.03);
      } else {
        this.vtecGain.gain.setTargetAtTime(0.0, now, 0.05);
      }
    }

    // Turbo Spool Whistle & Blow-off Valve (BOV) Check
    if (this.oscTurbo && this.turboGain) {
      const boostNorm = Math.min(1.0, Math.max(0, boostPsi / 18.0));
      const turboWhistleFreq = 1800 + boostNorm * 3800 + rpmNorm * 1200;
      this.oscTurbo.frequency.setTargetAtTime(turboWhistleFreq, now, 0.06);

      const turboVol = boostNorm * (0.04 + throttle * 0.08);
      this.turboGain.gain.setTargetAtTime(turboVol, now, 0.05);

      // Detect Throttle Lift-Off under Boost -> Trigger Blow-Off Valve Flutter
      if (this.prevThrottle > 0.6 && throttle < 0.2 && this.prevBoost > 6.0) {
        this.playBlowOffValveFlutter(this.prevBoost);
        this.playExhaustBackfire();
        if (onBackfireCallback) onBackfireCallback();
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

    // Master Engine Volume based on throttle load
    if (!this.isLimiterActive) {
      const baseGain = 0.18 + throttle * 0.22 + rpmNorm * 0.15;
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

  // Blow-Off Valve Compressor Surge Flutter ("tsu-tsu-tsu-tsu")
  public playBlowOffValveFlutter(boostLevel = 12) {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const pulseCount = 4;
      const pulseDuration = 0.06;

      for (let i = 0; i < pulseCount; i++) {
        const pulseTime = now + i * 0.07;
        const decay = Math.pow(0.65, i);

        // Filtered high-pressure hiss burst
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
        filter.frequency.setValueAtTime(3200 - i * 300, pulseTime);
        filter.Q.setValueAtTime(5.0, pulseTime);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.35 * decay * Math.min(1.5, boostLevel / 10), pulseTime);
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
