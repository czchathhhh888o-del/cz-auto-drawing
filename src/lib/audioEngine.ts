import type { EqBandConfig, EqPreset } from '../types/audio';

export const DEFAULT_EQ_BANDS: EqBandConfig[] = [
  { id: 'sub', frequency: 60, label: '60 Hz', type: 'lowshelf', gainDb: 0 },
  { id: 'bass', frequency: 230, label: '230 Hz', type: 'peaking', gainDb: 0 },
  { id: 'mid', frequency: 910, label: '910 Hz', type: 'peaking', gainDb: 0 },
  { id: 'presence', frequency: 3600, label: '3.6 kHz', type: 'peaking', gainDb: 0 },
  { id: 'treble', frequency: 14000, label: '14 kHz', type: 'highshelf', gainDb: 0 },
];

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: 'Flat', gains: [0, 0, 0, 0, 0] },
  { id: 'bass-boost', name: 'Bass Boost', gains: [6, 4, 0, 1, 2] },
  { id: 'party', name: 'Party Speaker', gains: [5, 2, -1, 3, 5] },
  { id: 'vocal', name: 'Clear Vocal', gains: [-2, 0, 4, 3, 1] },
  { id: 'acoustic', name: 'Warm Acoustic', gains: [3, 2, 1, 2, 3] },
];

type AudioElementWithSink = HTMLAudioElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
  sinkId?: string;
};

type AudioContextWithSink = AudioContext & {
  setSinkId?: (sinkId: string) => Promise<void>;
  sinkId?: string;
};

export class SpeakerAudioEngine {
  private sourceAudio: AudioElementWithSink;
  private primaryOutAudio: AudioElementWithSink | null = null;
  private secondaryOutAudio: AudioElementWithSink | null = null;
  private ctx: AudioContextWithSink | null = null;
  private filters: BiquadFilterNode[] = [];
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private connectedToDestination = false;
  private primarySinkId = 'default';
  private secondarySinkId: string | null = null;
  private eqGains: number[] = [0, 0, 0, 0, 0];
  private volume = 0.85;
  private frequencyData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));

  constructor() {
    this.sourceAudio = new Audio() as AudioElementWithSink;
    this.sourceAudio.preload = 'auto';
    this.sourceAudio.crossOrigin = 'anonymous';
    this.sourceAudio.volume = 1;
  }

  public get audioElement(): HTMLAudioElement {
    return this.sourceAudio;
  }

  public isSinkSelectionSupported(): boolean {
    return (
      typeof HTMLMediaElement !== 'undefined' &&
      ('setSinkId' in HTMLMediaElement.prototype ||
        (typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype))
    );
  }

  private ensureAudioGraph(): void {
    if (this.ctx) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx() as AudioContextWithSink;
    this.ctx = ctx;

    const sourceNode = ctx.createMediaElementSource(this.sourceAudio);

    const filters = DEFAULT_EQ_BANDS.map((band, idx) => {
      const filter = ctx.createBiquadFilter();
      filter.type = band.type;
      filter.frequency.value = band.frequency;
      filter.Q.value = band.type === 'peaking' ? 1.1 : 0.7;
      filter.gain.value = this.eqGains[idx] ?? 0;
      return filter;
    });
    this.filters = filters;

    const gainNode = ctx.createGain();
    gainNode.gain.value = this.volume;
    this.gainNode = gainNode;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.78;
    this.analyser = analyser;
    this.frequencyData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    let prev: AudioNode = sourceNode;
    for (const f of filters) {
      prev.connect(f);
      prev = f;
    }
    prev.connect(gainNode);
    gainNode.connect(analyser);

    // Bridge via MediaStreamAudioDestinationNode whenever HTMLMediaElement.setSinkId is available
    // so both single and dual-speaker simultaneous output routing work cleanly.
    if ('setSinkId' in HTMLMediaElement.prototype) {
      const streamDest = ctx.createMediaStreamDestination();
      this.streamDest = streamDest;
      analyser.connect(streamDest);

      const primaryOut = new Audio() as AudioElementWithSink;
      primaryOut.srcObject = streamDest.stream;
      primaryOut.autoplay = true;
      this.primaryOutAudio = primaryOut;

      if (this.primarySinkId && this.primarySinkId !== 'default') {
        void primaryOut.setSinkId?.(this.primarySinkId).catch(() => {});
      }
      if (this.secondarySinkId) {
        void this.ensureSecondaryOutput(this.secondarySinkId);
      }
    } else {
      analyser.connect(ctx.destination);
      this.connectedToDestination = true;
      if (typeof ctx.setSinkId === 'function' && this.primarySinkId && this.primarySinkId !== 'default') {
        void ctx.setSinkId(this.primarySinkId).catch(() => {});
      }
    }
  }

  private async ensureSecondaryOutput(deviceId: string): Promise<void> {
    if (!this.streamDest) return;
    if (!this.secondaryOutAudio) {
      const secOut = new Audio() as AudioElementWithSink;
      secOut.srcObject = this.streamDest.stream;
      secOut.autoplay = true;
      this.secondaryOutAudio = secOut;
    }
    if (typeof this.secondaryOutAudio.setSinkId === 'function') {
      await this.secondaryOutAudio.setSinkId(deviceId);
    }
    if (!this.sourceAudio.paused && this.secondaryOutAudio.paused) {
      await this.secondaryOutAudio.play().catch(() => {});
    }
  }

  private teardownSecondaryOutput(): void {
    if (this.secondaryOutAudio) {
      this.secondaryOutAudio.pause();
      this.secondaryOutAudio.srcObject = null;
      this.secondaryOutAudio = null;
    }
  }

  private async syncBridgePlayback(): Promise<void> {
    if (this.primaryOutAudio && this.primaryOutAudio.paused) {
      await this.primaryOutAudio.play().catch(() => {});
    }
    if (this.secondarySinkId && this.secondaryOutAudio && this.secondaryOutAudio.paused) {
      await this.secondaryOutAudio.play().catch(() => {});
    }
  }

  public async loadAndPlay(objectUrl: string): Promise<void> {
    this.ensureAudioGraph();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (this.sourceAudio.src !== objectUrl) {
      this.sourceAudio.src = objectUrl;
      this.sourceAudio.load();
    }
    await this.sourceAudio.play();
    await this.syncBridgePlayback();
  }

  public async togglePlay(): Promise<boolean> {
    this.ensureAudioGraph();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (this.sourceAudio.paused) {
      await this.sourceAudio.play();
      await this.syncBridgePlayback();
      return true;
    }
    this.sourceAudio.pause();
    return false;
  }

  public pause(): void {
    this.sourceAudio.pause();
  }

  public seek(seconds: number): void {
    if (Number.isFinite(seconds)) {
      this.sourceAudio.currentTime = Math.max(0, seconds);
    }
  }

  public setVolume(value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    this.volume = clamped;
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.015);
    }
  }

  public setBandGain(index: number, gainDb: number): void {
    const clamped = Math.max(-12, Math.min(12, gainDb));
    this.eqGains[index] = clamped;
    const filter = this.filters[index];
    if (filter && this.ctx) {
      filter.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
    }
  }

  public setAllBandGains(gains: number[]): void {
    gains.forEach((g, idx) => this.setBandGain(idx, g));
  }

  public async setOutputDevice(deviceId: string): Promise<{ ok: boolean; error?: string }> {
    this.primarySinkId = deviceId || 'default';
    this.ensureAudioGraph();

    try {
      if (this.primaryOutAudio && typeof this.primaryOutAudio.setSinkId === 'function') {
        await this.primaryOutAudio.setSinkId(this.primarySinkId);
        await this.syncBridgePlayback();
        return { ok: true };
      }
      if (this.ctx && typeof this.ctx.setSinkId === 'function') {
        await this.ctx.setSinkId(this.primarySinkId === 'default' ? '' : this.primarySinkId);
        return { ok: true };
      }
      if (this.connectedToDestination) {
        return {
          ok: false,
          error:
            'This browser does not allow switching speaker output from a web page. Use your device Bluetooth/Sound settings to pick the active speaker.',
        };
      }
      return { ok: false, error: 'Audio output switching is unavailable in this browser.' };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Could not route audio to that speaker. Ensure it is paired and permitted.',
      };
    }
  }

  public async setSecondaryOutputDevice(
    deviceId: string | null
  ): Promise<{ ok: boolean; error?: string }> {
    this.ensureAudioGraph();

    if (!deviceId) {
      this.secondarySinkId = null;
      this.teardownSecondaryOutput();
      return { ok: true };
    }

    if (!this.streamDest || !('setSinkId' in HTMLMediaElement.prototype)) {
      return {
        ok: false,
        error:
          'Dual-speaker simultaneous output requires Chrome/Edge desktop or Android with HTMLMediaElement.setSinkId support.',
      };
    }

    try {
      this.secondarySinkId = deviceId;
      await this.ensureSecondaryOutput(deviceId);
      return { ok: true };
    } catch (err) {
      this.secondarySinkId = null;
      this.teardownSecondaryOutput();
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Could not connect the second speaker output.',
      };
    }
  }

  public readFrequencyData(): Uint8Array {
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this.frequencyData);
    } else {
      this.frequencyData.fill(0);
    }
    return this.frequencyData;
  }

  public dispose(): void {
    this.sourceAudio.pause();
    this.sourceAudio.src = '';
    if (this.primaryOutAudio) {
      this.primaryOutAudio.pause();
      this.primaryOutAudio.srcObject = null;
    }
    this.teardownSecondaryOutput();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
    }
  }
}
