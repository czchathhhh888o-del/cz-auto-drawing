import type { AudioTrack } from '../types/audio';

function encodeWavStereo(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const numFrames = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function generateWarmChordTrack(sampleRate = 44100, durationSec = 24): Blob {
  const total = sampleRate * durationSec;
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const chords = [
    [220.0, 261.63, 329.63, 392.0], // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0], // G6
    [164.81, 196.0, 246.94, 329.63], // Em7
  ];

  const beatSec = 0.5; // 120 BPM
  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / 4) % chords.length;
    const chord = chords[barIdx];
    const barTime = t % 4;
    const env = Math.min(1, barTime / 0.08) * Math.exp(-barTime * 0.45);

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n += 1) {
      const f = chord[n];
      const detune = n % 2 === 0 ? 1.002 : 0.998;
      padL += Math.sin(2 * Math.PI * f * t) * 0.11;
      padR += Math.sin(2 * Math.PI * f * detune * t) * 0.11;
    }

    // Subtle kick & bass pulse every beat
    const beatPos = t % beatSec;
    const kickEnv = Math.exp(-beatPos * 16);
    const kickFreq = 52 + 75 * Math.exp(-beatPos * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * beatPos) * kickEnv * 0.32;

    // Gentle stereo shimmer
    const pan = 0.5 + 0.35 * Math.sin(2 * Math.PI * 0.25 * t);
    const fadeOut = t > durationSec - 1.5 ? (durationSec - t) / 1.5 : 1;
    const fadeIn = t < 0.15 ? t / 0.15 : 1;
    const master = Math.max(0, fadeIn * fadeOut);

    left[i] = (padL * env * (1.2 - pan) + kick) * master;
    right[i] = (padR * env * (0.4 + pan) + kick) * master;
  }

  return encodeWavStereo(left, right, sampleRate);
}

function generateAcousticPulseTrack(sampleRate = 44100, durationSec = 20): Blob {
  const total = sampleRate * durationSec;
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const notes = [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63];

  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const step = Math.floor(t / 0.25);
    const stepTime = t % 0.25;
    const freq = notes[step % notes.length];

    // Pluck harmonic overtones
    const pluckEnv = Math.exp(-stepTime * 11);
    const pluck =
      (Math.sin(2 * Math.PI * freq * stepTime) * 0.6 +
        Math.sin(2 * Math.PI * freq * 2 * stepTime) * 0.25 +
        Math.sin(2 * Math.PI * freq * 3 * stepTime) * 0.1) *
      pluckEnv *
      0.28;

    // Soft hi-hat tick on off-beats
    const hatPhase = (t + 0.125) % 0.25;
    const hatNoise = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * Math.exp(-hatPhase * 65) * 0.08;

    // Warm sub foundation
    const bassFreq = step % 8 < 4 ? 73.42 : 87.31;
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * 0.22;

    const stereoSpread = step % 2 === 0 ? 0.62 : 0.38;
    const fadeOut = t > durationSec - 1.2 ? (durationSec - t) / 1.2 : 1;
    const fadeIn = t < 0.1 ? t / 0.1 : 1;
    const master = Math.max(0, fadeIn * fadeOut);

    left[i] = (pluck * stereoSpread + bass + hatNoise * 0.8) * master;
    right[i] = (pluck * (1 - stereoSpread) + bass + hatNoise * 1.1) * master;
  }

  return encodeWavStereo(left, right, sampleRate);
}

function generateBassCheckTrack(sampleRate = 44100, durationSec = 18): Blob {
  const total = sampleRate * durationSec;
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const bassNotes = [55.0, 55.0, 65.41, 73.42, 49.0, 55.0, 82.41, 73.42];

  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const bar = Math.floor(t / 0.5);
    const stepTime = t % 0.5;
    const subFreq = bassNotes[bar % bassNotes.length];

    const subEnv = Math.min(1, stepTime / 0.02) * Math.exp(-stepTime * 3.2);
    const sub =
      (Math.sin(2 * Math.PI * subFreq * t) * 0.42 +
        Math.sin(2 * Math.PI * subFreq * 2 * t) * 0.14) *
      subEnv;

    // Stereo L/R speaker test ping every 2 seconds
    const pingSlot = t % 2.0;
    const pingEnv = Math.exp(-pingSlot * 14);
    const ping = Math.sin(2 * Math.PI * 880 * pingSlot) * pingEnv * 0.16;
    const isLeftPing = Math.floor(t / 2.0) % 2 === 0;

    const fadeOut = t > durationSec - 1.0 ? (durationSec - t) / 1.0 : 1;
    const fadeIn = t < 0.1 ? t / 0.1 : 1;
    const master = Math.max(0, fadeIn * fadeOut);

    left[i] = (sub + (isLeftPing ? ping : 0)) * master;
    right[i] = (sub + (isLeftPing ? 0 : ping)) * master;
  }

  return encodeWavStereo(left, right, sampleRate);
}

export function createBuiltInTestTracks(): AudioTrack[] {
  const now = Date.now();
  const track1Blob = generateWarmChordTrack();
  const track2Blob = generateAcousticPulseTrack();
  const track3Blob = generateBassCheckTrack();

  return [
    {
      id: 'builtin-warm-rhodes',
      title: 'Warm Rhodes & Kick (Speaker Check)',
      artist: 'Built-in Acoustic Test · Stereo',
      duration: 24,
      source: 'builtin',
      mimeType: 'audio/wav',
      sizeBytes: track1Blob.size,
      addedAt: now,
      objectUrl: URL.createObjectURL(track1Blob),
    },
    {
      id: 'builtin-acoustic-pulse',
      title: 'Crisp Pluck & Highs (Clarity Check)',
      artist: 'Built-in Acoustic Test · Mid/Treble',
      duration: 20,
      source: 'builtin',
      mimeType: 'audio/wav',
      sizeBytes: track2Blob.size,
      addedAt: now + 1,
      objectUrl: URL.createObjectURL(track2Blob),
    },
    {
      id: 'builtin-bass-lr',
      title: 'Sub Bass & Left/Right Ping',
      artist: 'Built-in Acoustic Test · 49–82Hz',
      duration: 18,
      source: 'builtin',
      mimeType: 'audio/wav',
      sizeBytes: track3Blob.size,
      addedAt: now + 2,
      objectUrl: URL.createObjectURL(track3Blob),
    },
  ];
}
