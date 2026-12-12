import { BackingTrackEngine } from './musicSynth';
import type {
  AspectRatio,
  AutoEditPlan,
  ColorGrade,
  EditStyle,
  MusicMood,
  SourceClip,
  TimelineSegment,
  UILanguage,
  VisualEffect,
} from '../types/video';

export interface TimelineBoundItem {
  index: number;
  segment: TimelineSegment;
  startOut: number;
  endOut: number;
  durationOut: number;
}

export function getSegmentDurationOut(seg: TimelineSegment): number {
  const span = Math.max(0.4, seg.trimEnd - seg.trimStart);
  const spd = Math.max(0.5, Math.min(2.5, seg.speed || 1));
  return span / spd;
}

export function getSourceTimeAndRate(
  seg: TimelineSegment,
  localOutElapsed: number,
  durationOut: number
): { srcTime: number; instantRate: number } {
  const span = Math.max(0.4, seg.trimEnd - seg.trimStart);
  const dur = Math.max(0.1, durationOut);
  const u = Math.max(0, Math.min(1, localOutElapsed / dur));
  const baseSpeed = Math.max(0.5, Math.min(2.5, seg.speed || 1));
  const profile = seg.speedProfile || 'constant';

  let srcFrac = u;
  let relSlope = 1;

  if (profile === 'slow-mo-drop') {
    // Fast lively entry -> smooth dreamy slow-mo in middle -> smooth ramp out
    const k = 0.45;
    srcFrac = u + (k * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);
    relSlope = 1 + k * Math.cos(2 * Math.PI * u);
  } else if (profile === 'ramp-in') {
    // Opens in dreamy slow-mo -> glides smoothly faster toward cut
    srcFrac = 0.55 * u + 0.45 * u * u;
    relSlope = 0.55 + 0.9 * u;
  } else if (profile === 'beat-pulse') {
    // Two smooth rhythmic speed pulses across the clip
    const k = 0.35;
    srcFrac = u + (k * Math.sin(4 * Math.PI * u)) / (4 * Math.PI);
    relSlope = 1 + k * Math.cos(4 * Math.PI * u);
  }

  const srcTime = seg.trimStart + Math.max(0, Math.min(1, srcFrac)) * span;
  const instantRate = Math.max(0.35, Math.min(2.5, baseSpeed * relSlope));
  return { srcTime, instantRate };
}

export function computeTimelineBounds(segments: TimelineSegment[]): {
  items: TimelineBoundItem[];
  totalDuration: number;
} {
  let cursor = 0;
  const items: TimelineBoundItem[] = segments.map((segment, index) => {
    const durationOut = getSegmentDurationOut(segment);
    const startOut = cursor;
    const endOut = cursor + durationOut;
    cursor = endOut;
    return { index, segment, startOut, endOut, durationOut };
  });
  return { items, totalDuration: cursor };
}

export function getDimensionsForAspect(
  aspectRatio: AspectRatio,
  mode: 'preview' | 'export'
): { width: number; height: number } {
  if (mode === 'export') {
    if (aspectRatio === '9:16') return { width: 720, height: 1280 };
    if (aspectRatio === '1:1') return { width: 960, height: 960 };
    return { width: 1280, height: 720 };
  }
  if (aspectRatio === '9:16') return { width: 540, height: 960 };
  if (aspectRatio === '1:1') return { width: 720, height: 720 };
  return { width: 960, height: 540 };
}

export function getColorGradeCss(grade: ColorGrade): string {
  switch (grade) {
    case 'wedding-gold':
      return 'contrast(1.08) saturate(1.14) sepia(0.1) brightness(1.03)';
    case 'cinematic':
      return 'contrast(1.14) saturate(1.16) brightness(0.96)';
    case 'warm':
      return 'sepia(0.18) saturate(1.24) contrast(1.06) brightness(1.03)';
    case 'vibrant':
      return 'saturate(1.38) contrast(1.1) brightness(1.03)';
    case 'noir':
      return 'grayscale(1) contrast(1.32) brightness(0.95)';
    case 'cool':
      return 'hue-rotate(12deg) saturate(0.95) contrast(1.1) brightness(1.01)';
    default:
      return 'none';
  }
}

export function drawVideoFrameCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvasW: number,
  canvasH: number,
  opts?: {
    scale?: number;
    offsetX?: number;
    offsetY?: number;
    alpha?: number;
    grade?: ColorGrade;
    extraBlurPx?: number;
  }
): void {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return;
  }
  const scale = opts?.scale ?? 1;
  const offsetX = opts?.offsetX ?? 0;
  const offsetY = opts?.offsetY ?? 0;
  const alpha = opts?.alpha ?? 1;
  const grade = opts?.grade ?? 'natural';
  const extraBlurPx = opts?.extraBlurPx ?? 0;

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const coverScale = Math.max(canvasW / vw, canvasH / vh) * scale;
  const drawW = vw * coverScale;
  const drawH = vh * coverScale;
  const dx = (canvasW - drawW) / 2 + offsetX;
  const dy = (canvasH - drawH) / 2 + offsetY;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const baseFilter = getColorGradeCss(grade);
  const blurFilter = extraBlurPx > 0.2 ? `blur(${extraBlurPx.toFixed(1)}px)` : '';
  ctx.filter =
    baseFilter === 'none'
      ? blurFilter || 'none'
      : blurFilter
        ? `${baseFilter} ${blurFilter}`
        : baseFilter;
  ctx.drawImage(video, dx, dy, drawW, drawH);
  ctx.filter = 'none';

  // Subtle color tint / filmic vignette
  if (grade === 'wedding-gold') {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.05)';
    ctx.fillRect(offsetX, offsetY, canvasW, canvasH);
    const vig = ctx.createRadialGradient(
      canvasW / 2,
      canvasH / 2,
      Math.min(canvasW, canvasH) * 0.3,
      canvasW / 2,
      canvasH / 2,
      Math.max(canvasW, canvasH) * 0.78
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(24, 12, 6, 0.24)');
    ctx.fillStyle = vig;
    ctx.fillRect(offsetX, offsetY, canvasW, canvasH);
  } else if (grade === 'cinematic') {
    const vig = ctx.createRadialGradient(
      canvasW / 2,
      canvasH / 2,
      Math.min(canvasW, canvasH) * 0.25,
      canvasW / 2,
      canvasH / 2,
      Math.max(canvasW, canvasH) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(5, 10, 20, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(offsetX, offsetY, canvasW, canvasH);
  } else if (grade === 'warm') {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.06)';
    ctx.fillRect(offsetX, offsetY, canvasW, canvasH);
  } else if (grade === 'cool') {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.fillRect(offsetX, offsetY, canvasW, canvasH);
  }
  ctx.restore();
}

function drawVisualEffectOverlay(
  ctx: CanvasRenderingContext2D,
  effect: VisualEffect,
  timeSec: number,
  canvasW: number,
  canvasH: number
): void {
  if (effect === 'none') return;
  ctx.save();

  if (effect === 'film-glow') {
    ctx.globalCompositeOperation = 'screen';
    const leakX = canvasW * (0.18 + Math.sin(timeSec * 0.55) * 0.14);
    const leakY = canvasH * (0.16 + Math.cos(timeSec * 0.4) * 0.08);
    const glow = ctx.createRadialGradient(
      leakX,
      leakY,
      10,
      leakX,
      leakY,
      Math.max(canvasW, canvasH) * 0.65
    );
    glow.addColorStop(0, 'rgba(253, 224, 140, 0.22)');
    glow.addColorStop(0.45, 'rgba(245, 158, 11, 0.09)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvasW, canvasH);
  } else if (effect === 'golden-bokeh') {
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 14; i++) {
      const x =
        (((i * 113 + timeSec * (18 + (i % 3) * 8)) % (canvasW + 80)) +
          canvasW +
          80) %
          (canvasW + 80) -
        40;
      const y =
        canvasH * (0.1 + ((i * 41) % 80) / 100) +
        Math.sin(timeSec * 0.9 + i * 1.3) * 16;
      const r = 16 + (i % 5) * 12;
      const alpha = 0.14 + 0.12 * Math.sin(timeSec * 1.4 + i);
      const b = ctx.createRadialGradient(x, y, 2, x, y, r);
      b.addColorStop(0, `rgba(254, 240, 138, ${alpha})`);
      b.addColorStop(0.65, `rgba(251, 191, 36, ${alpha * 0.55})`);
      b.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = b;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (effect === 'rose-petals') {
    for (let i = 0; i < 18; i++) {
      const fallSpeed = 42 + (i % 4) * 14;
      const py =
        (((i * 67 + timeSec * fallSpeed) % (canvasH + 50)) + canvasH + 50) %
          (canvasH + 50) -
        25;
      const px =
        (((i * 97 + Math.sin(timeSec * 1.2 + i) * 32) % canvasW) + canvasW) %
        canvasW;
      const rot = timeSec * (1.2 + (i % 3) * 0.4) + i;
      const scale = 0.75 + (i % 3) * 0.25;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.scale(scale, scale);
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(244, 63, 94, 0.52)'
          : i % 3 === 1
            ? 'rgba(251, 113, 133, 0.45)'
            : 'rgba(253, 164, 175, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (effect === 'sparkle-mist') {
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 24; i++) {
      const sx =
        (((i * 89 + timeSec * 12) % canvasW) + canvasW) % canvasW;
      const sy =
        (((i * 53 - timeSec * 16) % canvasH) + canvasH) % canvasH;
      const pulse = 0.2 + 0.55 * Math.pow(Math.sin(timeSec * 2.5 + i * 1.7), 2);
      const r = 2.5 + (i % 3) * 1.5;
      const sp = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, r * 3);
      sp.addColorStop(0, `rgba(255, 251, 235, ${pulse})`);
      sp.addColorStop(0.5, `rgba(253, 224, 71, ${pulse * 0.35})`);
      sp.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = sp;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  caption: string,
  position: 'top' | 'center' | 'bottom',
  localElapsed: number,
  canvasW: number,
  canvasH: number
): void {
  const clean = caption.trim();
  if (!clean) return;

  const fadeIn = Math.min(1, localElapsed / 0.32);
  const slideOffset = (1 - fadeIn) * 14;

  const fontSize = Math.max(22, Math.round(Math.min(canvasW, canvasH) * 0.052));
  ctx.save();
  ctx.globalAlpha = fadeIn;
  ctx.font = `700 ${fontSize}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxTextWidth = canvasW * 0.82;
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxTextWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const lineHeight = fontSize * 1.24;
  const blockH = lines.length * lineHeight + 22;
  const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const boxW = Math.min(canvasW * 0.9, maxLineW + 44);

  let centerY = canvasH * 0.84;
  if (position === 'top') centerY = canvasH * 0.14;
  if (position === 'center') centerY = canvasH * 0.5;
  centerY += slideOffset;

  // Measured contrast scrim behind caption text
  const boxX = (canvasW - boxW) / 2;
  const boxY = centerY - blockH / 2;
  ctx.fillStyle = 'rgba(11, 13, 18, 0.72)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, blockH, 10);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  const startY = centerY - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, canvasW / 2, startY + idx * lineHeight);
  });

  ctx.restore();
}

export function renderCompositeAtTime(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  bounds: TimelineBoundItem[],
  outTimeSec: number,
  videoMap: Map<string, HTMLVideoElement>
): TimelineBoundItem | null {
  ctx.fillStyle = '#0B0D12';
  ctx.fillRect(0, 0, canvasW, canvasH);

  if (bounds.length === 0) return null;

  let activeIdx = bounds.findIndex(
    (b) => outTimeSec >= b.startOut && outTimeSec < b.endOut
  );
  if (activeIdx === -1) {
    activeIdx = outTimeSec <= 0 ? 0 : bounds.length - 1;
  }

  const current = bounds[activeIdx];
  const prev = activeIdx > 0 ? bounds[activeIdx - 1] : null;
  const localElapsed = Math.max(0, outTimeSec - current.startOut);
  const currentVideo = videoMap.get(current.segment.sourceClipId);
  const prevVideo = prev ? videoMap.get(prev.segment.sourceClipId) : undefined;

  const transDur =
    prev && current.segment.transitionIn !== 'hardCut'
      ? Math.min(current.segment.transitionDuration, current.durationOut * 0.45)
      : 0;

  const inTransition = Boolean(prev && transDur > 0 && localElapsed < transDur);

  if (inTransition && prev && prevVideo && currentVideo) {
    const p = Math.max(0, Math.min(1, localElapsed / transDur));
    const ease = p * p * (3 - 2 * p); // smoothstep cubic for silky transitions
    const kind = current.segment.transitionIn;

    if (kind === 'lightLeak') {
      drawVideoFrameCover(ctx, prevVideo, canvasW, canvasH, {
        alpha: 1,
        scale: 1 + ease * 0.03,
        grade: prev.segment.colorGrade,
      });
      drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
        alpha: ease,
        scale: 1.03 - ease * 0.03,
        grade: current.segment.colorGrade,
      });
      // Warm optical champagne flare sweep
      const bell = Math.sin(p * Math.PI);
      const flareX = canvasW * (0.15 + p * 0.7);
      const flare = ctx.createRadialGradient(
        flareX,
        canvasH * 0.45,
        10,
        flareX,
        canvasH * 0.45,
        Math.max(canvasW, canvasH) * 0.75
      );
      flare.addColorStop(0, `rgba(255, 247, 224, ${bell * 0.75})`);
      flare.addColorStop(0.45, `rgba(251, 191, 36, ${bell * 0.38})`);
      flare.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = flare;
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.restore();
    } else if (kind === 'smoothBlur') {
      const blurAmount = Math.sin(p * Math.PI) * 10;
      drawVideoFrameCover(ctx, prevVideo, canvasW, canvasH, {
        alpha: 1 - ease,
        scale: 1 + ease * 0.04,
        grade: prev.segment.colorGrade,
        extraBlurPx: blurAmount,
      });
      drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
        alpha: ease,
        scale: 1.04 - ease * 0.04,
        grade: current.segment.colorGrade,
        extraBlurPx: blurAmount,
      });
    } else if (kind === 'crossfade') {
      drawVideoFrameCover(ctx, prevVideo, canvasW, canvasH, {
        alpha: 1,
        grade: prev.segment.colorGrade,
      });
      drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
        alpha: ease,
        grade: current.segment.colorGrade,
      });
    } else if (kind === 'zoomIn') {
      drawVideoFrameCover(ctx, prevVideo, canvasW, canvasH, {
        alpha: 1 - ease * 0.6,
        scale: 1 + ease * 0.08,
        grade: prev.segment.colorGrade,
      });
      drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
        alpha: ease,
        scale: 1.16 - ease * 0.16,
        grade: current.segment.colorGrade,
      });
    } else if (kind === 'slideLeft') {
      drawVideoFrameCover(ctx, prevVideo, canvasW, canvasH, {
        offsetX: -ease * canvasW,
        grade: prev.segment.colorGrade,
      });
      drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
        offsetX: (1 - ease) * canvasW,
        grade: current.segment.colorGrade,
      });
    } else if (kind === 'dipBlack') {
      if (p < 0.5) {
        drawVideoFrameCover(ctx, prevVideo, canvasW, canvasH, {
          alpha: 1 - p * 2,
          grade: prev.segment.colorGrade,
        });
      } else {
        drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
          alpha: (p - 0.5) * 2,
          grade: current.segment.colorGrade,
        });
      }
    } else if (kind === 'flash') {
      if (p < 0.45) {
        drawVideoFrameCover(ctx, prevVideo, canvasW, canvasH, {
          grade: prev.segment.colorGrade,
        });
      } else {
        drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
          grade: current.segment.colorGrade,
        });
      }
      const flashAlpha = p < 0.45 ? p / 0.45 : Math.max(0, 1 - (p - 0.45) / 0.55);
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha * 0.88})`;
      ctx.fillRect(0, 0, canvasW, canvasH);
    } else {
      drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
        grade: current.segment.colorGrade,
      });
    }
  } else if (currentVideo) {
    // Subtle organic slow push-in motion for silky DSLR gimbal feel
    const progress = localElapsed / Math.max(0.2, current.durationOut);
    const subtleMotionScale = 1 + progress * 0.035;
    drawVideoFrameCover(ctx, currentVideo, canvasW, canvasH, {
      scale: subtleMotionScale,
      grade: current.segment.colorGrade,
    });
  }

  drawVisualEffectOverlay(
    ctx,
    current.segment.visualEffect,
    outTimeSec,
    canvasW,
    canvasH
  );

  drawCaptionOverlay(
    ctx,
    current.segment.caption,
    current.segment.captionPosition,
    localElapsed,
    canvasW,
    canvasH
  );

  return current;
}

export async function exportMontageVideo(params: {
  clips: SourceClip[];
  segments: TimelineSegment[];
  aspectRatio: AspectRatio;
  musicMood: MusicMood;
  musicVolume: number;
  customMusicBuffer?: AudioBuffer | null;
  onProgress: (progress01: number) => void;
  signal?: AbortSignal;
}): Promise<{ blob: Blob; mimeType: string; durationSec: number }> {
  const {
    clips,
    segments,
    aspectRatio,
    musicMood,
    musicVolume,
    customMusicBuffer,
    onProgress,
    signal,
  } = params;

  const { items, totalDuration } = computeTimelineBounds(segments);
  if (items.length === 0 || totalDuration <= 0.1) {
    throw new Error('Timeline is empty.');
  }

  const { width, height } = getDimensionsForAspect(aspectRatio, 'export');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const clipMap = new Map(clips.map((c) => [c.id, c]));
  const videoMap = new Map<string, HTMLVideoElement>();
  const audioCtx = new AudioContext();
  const destNode = audioCtx.createMediaStreamDestination();
  const clipGainMap = new Map<string, GainNode>();

  const loadPromises: Promise<void>[] = [];
  for (const seg of segments) {
    if (videoMap.has(seg.sourceClipId)) continue;
    const clip = clipMap.get(seg.sourceClipId);
    if (!clip) continue;

    const v = document.createElement('video');
    v.src = clip.url;
    v.playsInline = true;
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    v.muted = false;
    videoMap.set(clip.id, v);

    loadPromises.push(
      new Promise<void>((resolve) => {
        const done = () => resolve();
        v.addEventListener('canplay', done, { once: true });
        v.addEventListener('error', done, { once: true });
        v.load();
        setTimeout(done, 1500);
      })
    );
  }

  await Promise.all(loadPromises);

  // Route each video element's audio into MediaStreamDestination
  for (const [id, video] of videoMap.entries()) {
    try {
      const src = audioCtx.createMediaElementSource(video);
      const gain = audioCtx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(destNode);
      clipGainMap.set(id, gain);
    } catch {
      // Video has no audio or browser restricts media element source
    }
  }

  const musicEngine = new BackingTrackEngine();
  if (musicMood !== 'none' || customMusicBuffer) {
    musicEngine.startSynth(audioCtx, destNode, musicMood, musicVolume, customMusicBuffer, 0);
  }

  const canvasStream = canvas.captureStream(30);
  const combinedTracks = [
    ...canvasStream.getVideoTracks(),
    ...destNode.stream.getAudioTracks(),
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const preferredMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const mimeType =
    preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_200_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const cleanupAll = () => {
    musicEngine.stop();
    for (const v of videoMap.values()) {
      v.pause();
      v.src = '';
    }
    audioCtx.close().catch(() => undefined);
  };

  return new Promise((resolve, reject) => {
    let rafId = 0;
    let lastActiveSegId = '';

    recorder.onstop = () => {
      cleanupAll();
      if (signal?.aborted) {
        reject(new Error('Export cancelled.'));
        return;
      }
      resolve({
        blob: new Blob(chunks, { type: mimeType }),
        mimeType,
        durationSec: totalDuration,
      });
    };

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      cleanupAll();
      reject(new Error('Video encoder failed during export.'));
    };

    // Prepare first segment
    const first = items[0];
    const firstVid = videoMap.get(first.segment.sourceClipId);
    if (firstVid) {
      firstVid.currentTime = first.segment.trimStart;
      firstVid.playbackRate = first.segment.speed;
    }

    recorder.start(150);
    const startPerf = performance.now();

    const step = () => {
      if (signal?.aborted) {
        cancelAnimationFrame(rafId);
        recorder.stop();
        return;
      }

      const elapsedSec = (performance.now() - startPerf) / 1000;
      if (elapsedSec >= totalDuration) {
        onProgress(1);
        recorder.stop();
        return;
      }

      const active = renderCompositeAtTime(ctx, width, height, items, elapsedSec, videoMap);
      const activeIdx = active ? items.findIndex((b) => b.segment.id === active.segment.id) : -1;
      const prevBound = activeIdx > 0 ? items[activeIdx - 1] : null;
      const inTransitionWindow = Boolean(
        active &&
          prevBound &&
          active.segment.transitionIn !== 'hardCut' &&
          elapsedSec - active.startOut <
            Math.min(active.segment.transitionDuration, active.durationOut * 0.45)
      );

      // Sync video playback (including outgoing clip during transitions + speed ramps)
      for (const [clipId, vid] of videoMap.entries()) {
        const isCurrent = active && active.segment.sourceClipId === clipId;
        const isOutgoing =
          inTransitionWindow &&
          prevBound &&
          prevBound.segment.sourceClipId === clipId &&
          !isCurrent;
        const gNode = clipGainMap.get(clipId);

        if (isCurrent && active) {
          const { srcTime, instantRate } = getSourceTimeAndRate(
            active.segment,
            elapsedSec - active.startOut,
            active.durationOut
          );
          if (lastActiveSegId !== active.segment.id) {
            vid.currentTime = Math.max(0, srcTime);
            vid.playbackRate = instantRate;
            vid.play().catch(() => undefined);
            lastActiveSegId = active.segment.id;
          } else {
            if (Math.abs(vid.playbackRate - instantRate) > 0.08) {
              vid.playbackRate = instantRate;
            }
            if (Math.abs(vid.currentTime - srcTime) > 0.22) {
              vid.currentTime = Math.max(0, srcTime);
            }
          }
          if (vid.paused) vid.play().catch(() => undefined);
          if (gNode) gNode.gain.setTargetAtTime(active.segment.volume, audioCtx.currentTime, 0.03);
        } else if (isOutgoing && prevBound) {
          if (vid.paused) vid.play().catch(() => undefined);
          if (gNode) gNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
        } else {
          if (!vid.paused) vid.pause();
          if (gNode) gNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
        }
      }

      onProgress(Math.min(0.99, elapsedSec / totalDuration));
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
  });
}

export function createQuickCombinePlan(
  clips: SourceClip[],
  style: EditStyle,
  language: UILanguage
): AutoEditPlan {
  const transitionsByStyle: Record<EditStyle, TimelineSegment['transitionIn'][]> = {
    'wedding-cinema': ['dipBlack', 'lightLeak', 'smoothBlur', 'crossfade'],
    'viral-reels': ['hardCut', 'zoomIn', 'flash', 'slideLeft'],
    cinematic: ['dipBlack', 'smoothBlur', 'lightLeak', 'crossfade'],
    'travel-vlog': ['hardCut', 'slideLeft', 'lightLeak', 'zoomIn'],
    'clean-minimal': ['hardCut', 'crossfade', 'crossfade', 'crossfade'],
  };

  const gradeByStyle: Record<EditStyle, ColorGrade> = {
    'wedding-cinema': 'wedding-gold',
    'viral-reels': 'vibrant',
    cinematic: 'cinematic',
    'travel-vlog': 'warm',
    'clean-minimal': 'natural',
  };

  const effectByStyle: Record<EditStyle, VisualEffect[]> = {
    'wedding-cinema': ['film-glow', 'golden-bokeh', 'rose-petals', 'sparkle-mist'],
    'viral-reels': ['none', 'none', 'none', 'none'],
    cinematic: ['film-glow', 'none', 'film-glow', 'none'],
    'travel-vlog': ['film-glow', 'none', 'golden-bokeh', 'none'],
    'clean-minimal': ['none', 'none', 'none', 'none'],
  };

  const musicByStyle: Record<EditStyle, MusicMood> = {
    'wedding-cinema': 'wedding-strings',
    'viral-reels': 'energetic-beat',
    cinematic: 'cinematic-pulse',
    'travel-vlog': 'upbeat-pop',
    'clean-minimal': 'lofi-chill',
  };

  const seq = transitionsByStyle[style];
  const fxSeq = effectByStyle[style];
  const weddingProfiles: TimelineSegment['speedProfile'][] = [
    'slow-mo-drop',
    'ramp-in',
    'constant',
    'slow-mo-drop',
  ];
  const weddingSpeeds = [0.85, 1.0, 0.72, 0.9];

  const segments: TimelineSegment[] = clips.map((clip, i) => {
    const isWedding = style === 'wedding-cinema';
    const isReels = style === 'viral-reels';
    const speedProfile: TimelineSegment['speedProfile'] = isWedding
      ? weddingProfiles[i % weddingProfiles.length]
      : isReels
        ? i % 2 === 0
          ? 'beat-pulse'
          : 'slow-mo-drop'
        : style === 'cinematic'
          ? 'slow-mo-drop'
          : 'constant';

    const speed = isWedding
      ? weddingSpeeds[i % weddingSpeeds.length]
      : isReels
        ? 1.15
        : style === 'cinematic'
          ? 0.85
          : 1.0;

    // Gentle smart trim of first/last 5% if clip is long enough (> 3.5s)
    const trimMargin = clip.duration > 3.5 ? 0.2 : 0;

    return {
      id: `quick-${i + 1}-${clip.id}`,
      sourceClipId: clip.id,
      trimStart: trimMargin,
      trimEnd: Number((clip.duration - trimMargin).toFixed(2)),
      speed,
      speedProfile,
      transitionIn: i === 0 ? 'dipBlack' : seq[i % seq.length],
      transitionDuration:
        i === 0 ? 0.45 : isWedding ? 0.65 : isReels ? 0.3 : 0.45,
      colorGrade: gradeByStyle[style],
      visualEffect: fxSeq[i % fxSeq.length],
      caption: '',
      captionPosition: 'bottom',
      volume: 0.85,
      directorNote:
        language === 'hi'
          ? speedProfile === 'slow-mo-drop'
            ? 'डायनामिक स्लो-मोशन और स्मूथ इफेक्ट'
            : 'स्मूथ वेडिंग सीक्वेंस और रियलिस्टिक लुक'
          : language === 'ur'
            ? speedProfile === 'slow-mo-drop'
              ? 'Kahin slow-mo aur smooth cinematic effect'
              : 'Smooth wedding flow aur realistic color grade'
            : speedProfile === 'slow-mo-drop'
              ? 'Dynamic slow-motion ramp with realistic wedding effects.'
              : 'Smooth ceremonial flow with matched grading and transitions.',
    };
  });

  return {
    projectTitle:
      language === 'hi'
        ? style === 'wedding-cinema'
          ? 'शादी और वलीमा फिल्म'
          : 'मेरा ऑटो वीडियो एडिट'
        : language === 'ur'
          ? style === 'wedding-cinema'
            ? 'Shaadi Aur Walima Film'
            : 'Mera Auto Video Edit'
          : style === 'wedding-cinema'
            ? 'Wedding & Walima Film'
            : 'Combined Montage',
    summary:
      language === 'hi'
        ? 'सभी क्लिप्स को स्लो-मोशन रैंप, स्मूथ ट्रांज़िशन और रियलिस्टिक इफेक्ट्स के साथ जोड़ा गया है।'
        : language === 'ur'
          ? 'Clips ko dynamic slow-mo ramps, smooth transitions aur sahi sahi effects ke sath ek realistic video mein jor diya gaya hai.'
          : 'All clips combined with dynamic slow-motion ramps, silky transitions, and realistic visual effects.',
    recommendedMusic: musicByStyle[style],
    segments,
  };
}
