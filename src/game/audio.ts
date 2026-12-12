class ShadowAudioEngine {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private muted = false;
  private initialized = false;
  private lastImpactAt = 0;

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Engine rumble oscillators
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;

      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.value = 27.5;

      osc.connect(filter);
      subOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);

      osc.start();
      subOsc.start();

      // Siren oscillator
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 640;

      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(ctx.destination);
      sirenOsc.start();

      this.engineOsc = osc;
      this.engineSubOsc = subOsc;
      this.engineFilter = filter;
      this.engineGain = engineGain;
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;
      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx) {
      const now = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.05);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateContinuous(
    isPlaying: boolean,
    speedRatio: number,
    isNitro: boolean,
    wantedStars: number,
    nearestPoliceDist: number,
    elapsedTime: number
  ): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (!isPlaying || this.muted) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.06);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const clampedSpeed = Math.min(1.4, Math.max(0, speedRatio));
    const baseFreq = 46 + clampedSpeed * 95 + (isNitro ? 34 : 0);
    this.engineOsc?.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter?.frequency.setTargetAtTime(220 + clampedSpeed * 680 + (isNitro ? 420 : 0), now, 0.05);
    this.engineGain?.gain.setTargetAtTime(0.035 + clampedSpeed * 0.045 + (isNitro ? 0.025 : 0), now, 0.06);

    if (wantedStars > 0 && nearestPoliceDist < 95) {
      const proximity = Math.max(0.08, 1 - nearestPoliceDist / 95);
      const wail = 620 + Math.sin(elapsedTime * 5.2) * 210;
      this.sirenOsc?.frequency.setTargetAtTime(wail, now, 0.04);
      this.sirenGain?.gain.setTargetAtTime(0.035 * proximity, now, 0.08);
    } else {
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public playImpact(strength = 1): void {
    if (!this.ctx || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastImpactAt < 140) return;
    this.lastImpactAt = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    gain.gain.setValueAtTime(Math.min(0.22, 0.08 * strength), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playPickup(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.08, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.17);
    });
  }

  public playMissionComplete(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.1, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.3);
    });
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.sirenOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.initialized = false;
    this.ctx = null;
  }
}

export const shadowAudio = new ShadowAudioEngine();
