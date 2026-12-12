import type { VoiceEffectType } from '../types';

export type SoundClipId =
  | 'applause'
  | 'drumroll'
  | 'ding'
  | 'laugh'
  | 'whoosh'
  | 'fanfare';

export interface SoundClipDef {
  id: SoundClipId;
  emoji: string;
  label: string;
}

export const SOUNDBOARD_CLIPS: SoundClipDef[] = [
  { id: 'applause', emoji: '👏', label: 'Applause' },
  { id: 'drumroll', emoji: '🥁', label: 'Drumroll' },
  { id: 'ding', emoji: '🔔', label: 'Ding!' },
  { id: 'laugh', emoji: '😂', label: 'Haha' },
  { id: 'whoosh', emoji: '💨', label: 'Whoosh' },
  { id: 'fanfare', emoji: '🎺', label: 'Fanfare' },
];

export const VOICE_EFFECTS: Array<{ id: VoiceEffectType; label: string; emoji: string }> = [
  { id: 'normal', label: 'Normal', emoji: '🎙️' },
  { id: 'deep', label: 'Deep Bass', emoji: '🦁' },
  { id: 'robot', label: 'Robot', emoji: '🤖' },
  { id: 'chipmunk', label: 'High Pitch', emoji: '🐿️' },
  { id: 'echo', label: 'Hall Echo', emoji: '🏔️' },
];

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playSoundboardClip(id: SoundClipId): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  if (id === 'ding') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, now);
    osc.frequency.exponentialRampToValueAtTime(1567.98, now + 0.12);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.56);
    return;
  }

  if (id === 'fanfare') {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + (idx === 3 ? 0.45 : 0.16));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
    return;
  }

  if (id === 'drumroll') {
    for (let i = 0; i < 12; i++) {
      const t = now + i * 0.055;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let s = 0; s < ch.length; s++) {
        ch[s] = (Math.random() * 2 - 1) * Math.exp(-s / (ch.length * 0.35));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 320 + i * 40;
      const gain = ctx.createGain();
      gain.gain.value = 0.28;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
    }
    return;
  }

  if (id === 'applause') {
    for (let i = 0; i < 16; i++) {
      const t = now + i * 0.065 + Math.random() * 0.03;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.09), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let s = 0; s < ch.length; s++) {
        ch[s] = (Math.random() * 2 - 1) * Math.exp(-s / (ch.length * 0.28));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 900;
      const gain = ctx.createGain();
      gain.gain.value = 0.18;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
    }
    return;
  }

  if (id === 'whoosh') {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.45), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let s = 0; s < ch.length; s++) {
      ch[s] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.22);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.45);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    return;
  }

  // 'laugh'
  for (let i = 0; i < 5; i++) {
    const t = now + i * 0.12;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480 - i * 28, t);
    osc.frequency.exponentialRampToValueAtTime(320 - i * 18, t + 0.09);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }
}

export function triggerNudgeFeedback(): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([120, 60, 120, 60, 180]);
    }
  } catch {
    // ignore
  }
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.14].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now + offset);
    osc.frequency.exponentialRampToValueAtTime(95, now + offset + 0.11);
    gain.gain.setValueAtTime(0.2, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.13);
  });
}

export function playWalkieBeep(kind: 'start' | 'end' = 'start'): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(kind === 'start' ? 1180 : 780, now);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

/**
 * Plays a base64 audio Data URI through Web Audio API with optional voice effect.
 * Returns a stop() function so callers can pause/cancel playback.
 */
export async function playAudioWithVoiceEffect(
  dataUrl: string,
  effect: VoiceEffectType,
  onEnded?: () => void
): Promise<() => void> {
  if (effect === 'normal') {
    const audio = new Audio(dataUrl);
    if (onEnded) audio.onended = onEnded;
    await audio.play();
    return () => {
      audio.pause();
      audio.currentTime = 0;
    };
  }

  const ctx = getAudioContext();
  if (!ctx) {
    const audio = new Audio(dataUrl);
    if (onEnded) audio.onended = onEnded;
    await audio.play();
    return () => audio.pause();
  }

  const res = await fetch(dataUrl);
  const arrayBuf = await res.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));

  const src = ctx.createBufferSource();
  src.buffer = decoded;

  if (effect === 'deep') {
    src.playbackRate.value = 0.78;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowshelf';
    lowpass.frequency.value = 260;
    lowpass.gain.value = 7;
    src.connect(lowpass);
    lowpass.connect(ctx.destination);
  } else if (effect === 'chipmunk') {
    src.playbackRate.value = 1.42;
    src.connect(ctx.destination);
  } else if (effect === 'robot') {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 55;
    const modGain = ctx.createGain();
    modGain.gain.value = 0.55;
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.9;
    osc.connect(modGain.gain);
    src.connect(modGain);
    modGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    osc.start();
    src.onended = () => {
      try {
        osc.stop();
      } catch {
        // ignore
      }
      onEnded?.();
    };
    src.start();
    return () => {
      try {
        src.stop();
        osc.stop();
      } catch {
        // ignore
      }
    };
  } else if (effect === 'echo') {
    const delay = ctx.createDelay();
    delay.delayTime.value = 0.22;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.36;
    src.connect(ctx.destination);
    src.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(ctx.destination);
  } else {
    src.connect(ctx.destination);
  }

  src.onended = () => onEnded?.();
  src.start();
  return () => {
    try {
      src.stop();
    } catch {
      // ignore
    }
  };
}

export interface SpeechCaptureHandle {
  stop: () => string;
}

export function startSpeechTranscriptCapture(): SpeechCaptureHandle {
  if (typeof window === 'undefined') {
    return { stop: () => '' };
  }
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
  };
  const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Rec) {
    return { stop: () => '' };
  }

  let latestText = '';
  try {
    const recognition = new Rec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';
    recognition.onresult = (ev) => {
      const chunks: string[] = [];
      for (let i = 0; i < ev.results.length; i++) {
        const item = ev.results[i];
        if (item && item[0]?.transcript) {
          chunks.push(item[0].transcript);
        }
      }
      latestText = chunks.join(' ').trim();
    };
    recognition.onerror = () => {};
    recognition.start();
    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
        return latestText;
      },
    };
  } catch {
    return { stop: () => '' };
  }
}
