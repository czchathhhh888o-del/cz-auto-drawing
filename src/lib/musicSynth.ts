import type { MusicMood } from '../types/video';

interface MoodConfig {
  bpm: number;
  chords: number[][];
  bass: number[];
  wave: OscillatorType;
  hatBrightness: number;
}

const MOOD_CONFIGS: Record<Exclude<MusicMood, 'none'>, MoodConfig> = {
  'wedding-strings': {
    bpm: 74,
    chords: [
      [293.66, 369.99, 440.0, 587.33], // Dmaj
      [220.0, 277.18, 329.63, 440.0], // A
      [246.94, 293.66, 369.99, 493.88], // Bm7
      [196.0, 246.94, 293.66, 392.0], // Gmaj7
    ],
    bass: [73.42, 55.0, 61.74, 49.0],
    wave: 'sine',
    hatBrightness: 3200,
  },
  'upbeat-pop': {
    bpm: 116,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 349.23], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    wave: 'triangle',
    hatBrightness: 7000,
  },
  'lofi-chill': {
    bpm: 82,
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm9
      [196.0, 246.94, 293.66, 349.23], // G7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    bass: [73.42, 98.0, 65.41, 110.0],
    wave: 'sine',
    hatBrightness: 3800,
  },
  'cinematic-pulse': {
    bpm: 94,
    chords: [
      [220.0, 261.63, 329.63, 440.0], // Am
      [174.61, 220.0, 261.63, 349.23], // F
      [261.63, 329.63, 392.0, 523.25], // C
      [196.0, 246.94, 293.66, 392.0], // G
    ],
    bass: [55.0, 43.65, 65.41, 49.0],
    wave: 'sawtooth',
    hatBrightness: 4500,
  },
  'energetic-beat': {
    bpm: 126,
    chords: [
      [164.81, 196.0, 246.94, 329.63], // Em
      [261.63, 329.63, 392.0, 493.88], // C
      [196.0, 246.94, 293.66, 392.0], // G
      [293.66, 369.99, 440.0, 587.33], // D
    ],
    bass: [82.41, 65.41, 98.0, 73.42],
    wave: 'triangle',
    hatBrightness: 8200,
  },
};

export class BackingTrackEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSources: Array<{ stop: () => void }> = [];
  private stepIdx = 0;
  private nextStepTime = 0;
  private noiseBuffer: AudioBuffer | null = null;
  private customSource: AudioBufferSourceNode | null = null;

  public startSynth(
    ctx: AudioContext,
    destination: AudioNode,
    mood: MusicMood,
    volume: number,
    customBuffer?: AudioBuffer | null,
    offsetSec = 0
  ): void {
    this.stop();
    if (mood === 'none' && !customBuffer) return;

    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0, Math.min(1, volume)) * 0.45, ctx.currentTime);
    master.connect(destination);
    this.masterGain = master;
    this.activeNodes.push(master);

    if (customBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = customBuffer;
      src.loop = true;
      src.connect(master);
      const safeOffset =
        customBuffer.duration > 0 ? offsetSec % customBuffer.duration : 0;
      src.start(ctx.currentTime, safeOffset);
      this.customSource = src;
      this.activeSources.push(src);
      return;
    }

    if (mood === 'none') return;
    const cfg = MOOD_CONFIGS[mood];

    // Precompute white noise buffer for soft percussion
    const bufLen = Math.floor(ctx.sampleRate * 0.12);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = noiseBuf;

    const eighthSec = 60 / cfg.bpm / 2;
    this.stepIdx = Math.max(0, Math.floor(offsetSec / eighthSec));
    this.nextStepTime = ctx.currentTime + 0.03;

    const scheduleAhead = () => {
      if (!this.ctx || !this.masterGain) return;
      while (this.nextStepTime < this.ctx.currentTime + 0.25) {
        this.scheduleStep(this.stepIdx, this.nextStepTime, eighthSec, cfg);
        this.nextStepTime += eighthSec;
        this.stepIdx++;
      }
    };

    scheduleAhead();
    this.timerId = window.setInterval(scheduleAhead, 70);
  }

  public setVolume(volume: number): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0, Math.min(1, volume)) * 0.45,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  private scheduleStep(step: number, time: number, stepDur: number, cfg: MoodConfig): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const barStep = step % 8;
    const chordIdx = Math.floor(step / 8) % cfg.chords.length;
    const chord = cfg.chords[chordIdx];
    const bassFreq = cfg.bass[chordIdx];

    // Pad chord on downbeat of each bar
    if (barStep === 0) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, time);
      filter.connect(this.masterGain);

      for (const freq of chord) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = cfg.wave;
        osc.frequency.setValueAtTime(freq, time);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(0.075, time + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 7.8);
        osc.connect(gain);
        gain.connect(filter);
        osc.start(time);
        osc.stop(time + stepDur * 8);
      }
    }

    // Rhythmic bass pulse
    if (barStep === 0 || barStep === 3 || barStep === 4 || barStep === 6) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bassFreq, time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.28, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.4);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + stepDur * 1.5);
    }

    // Subtle arpeggio pluck
    if (barStep % 2 === 1) {
      const note = chord[(barStep + chordIdx) % chord.length] * 2;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note, time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.055, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 0.9);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + stepDur);
    }

    // Kick drum on 0 and 4 (gentler warm pulse for wedding-strings)
    if (barStep === 0 || barStep === 4) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
      gain.gain.setValueAtTime(cfg.bpm <= 76 ? 0.14 : 0.36, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.16);
    }

    // Soft hi-hat / shaker on every eighth note (omit harsh hats on wedding-strings)
    if (this.noiseBuffer && cfg.bpm > 76) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(cfg.hatBrightness, time);
      const gain = ctx.createGain();
      const isAccent = barStep === 2 || barStep === 6;
      gain.gain.setValueAtTime(isAccent ? 0.09 : 0.035, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + (isAccent ? 0.09 : 0.04));
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(time);
      src.stop(time + 0.1);
    }
  }

  public stop(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.customSource) {
      try {
        this.customSource.stop();
      } catch {
        // already stopped
      }
      this.customSource = null;
    }
    for (const s of this.activeSources) {
      try {
        s.stop();
      } catch {
        // ignore
      }
    }
    this.activeSources = [];
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
    this.masterGain = null;
  }
}
