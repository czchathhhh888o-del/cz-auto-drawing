import type { SourceClip } from '../types/video';

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `clip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function resolveVideoDuration(video: HTMLVideoElement, knownDuration?: number): Promise<number> {
  if (typeof knownDuration === 'number' && Number.isFinite(knownDuration) && knownDuration > 0.2) {
    return knownDuration;
  }
  if (Number.isFinite(video.duration) && video.duration > 0.2) {
    return video.duration;
  }
  // Chrome WebM MediaRecorder blobs sometimes report Infinity until seeking past end
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      const d = Number.isFinite(video.duration) && video.duration > 0.2 ? video.duration : 3.5;
      video.currentTime = 0;
      resolve(d);
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = 1e6;
    setTimeout(() => {
      video.removeEventListener('seeked', onSeeked);
      resolve(Number.isFinite(video.duration) && video.duration > 0.2 ? video.duration : 3.5);
    }, 1200);
  });
}

async function seekAndCapture(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  timeSec: number
): Promise<string> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.74));
    };
    video.addEventListener('seeked', finish, { once: true });
    try {
      video.currentTime = Math.max(0, timeSec);
    } catch {
      finish();
    }
    setTimeout(finish, 900);
  });
}

export async function analyzeVideoFile(
  file: Blob,
  fileName: string,
  options?: { knownDuration?: number; isDemo?: boolean }
): Promise<SourceClip> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error(`Could not decode video "${fileName}".`));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.load();
  });

  const duration = await resolveVideoDuration(video, options?.knownDuration);
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;

  const targetW = 320;
  const targetH = Math.max(180, Math.round((targetW * height) / Math.max(1, width)));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');

  const keyframes: string[] = [];
  if (ctx) {
    const ratios = [0.15, 0.5, 0.84];
    for (const r of ratios) {
      const frame = await seekAndCapture(video, canvas, ctx, duration * r);
      keyframes.push(frame);
    }
  }

  video.src = '';
  video.load();

  return {
    id: createId(),
    name: fileName,
    url,
    file,
    duration: Number(duration.toFixed(2)),
    width,
    height,
    keyframes,
    isDemo: options?.isDemo,
  };
}

interface DemoSceneSpec {
  fileName: string;
  durationSec: number;
  palette: [string, string, string];
  mode: 'baraat-royal' | 'nikah-lanterns' | 'rukhsati-petals' | 'walima-grand';
  label: string;
}

const DEMO_SCENES: DemoSceneSpec[] = [
  {
    fileName: '01_Baraat_Royal_Entrance.webm',
    durationSec: 3.2,
    palette: ['#1E090D', '#7F1D1D', '#D97706'],
    mode: 'baraat-royal',
    label: 'BARAAT',
  },
  {
    fileName: '02_Nikah_Golden_Mandap.webm',
    durationSec: 3.0,
    palette: ['#18100A', '#92400E', '#FDE68A'],
    mode: 'nikah-lanterns',
    label: 'NIKAH',
  },
  {
    fileName: '03_Rukhsati_Rose_Shower.webm',
    durationSec: 3.0,
    palette: ['#240B14', '#9D174D', '#FBCFE8'],
    mode: 'rukhsati-petals',
    label: 'RUKHSATI',
  },
  {
    fileName: '04_Walima_Chandelier_Night.webm',
    durationSec: 3.2,
    palette: ['#090D16', '#1E293B', '#E2E8F0'],
    mode: 'walima-grand',
    label: 'WALIMA',
  },
];

function drawDemoFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  spec: DemoSceneSpec
) {
  const [c0, c1, c2] = spec.palette;
  const grad = ctx.createLinearGradient(0, 0, w * 0.4, h);
  grad.addColorStop(0, c0);
  grad.addColorStop(0.55, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (spec.mode === 'baraat-royal') {
    // Festive golden procession arches & fireworks glow
    for (let i = 0; i < 16; i++) {
      const bx = ((i * 83 + t * 48) % (w + 60)) - 30;
      const by = h * (0.2 + ((i * 29) % 55) / 100) + Math.sin(t * 4 + i) * 8;
      const br = 16 + (i % 4) * 12;
      const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
      g.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
      g.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    // Royal velvet drape silhouette
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
    ctx.lineWidth = 3;
    for (let a = 0; a < 3; a++) {
      ctx.beginPath();
      ctx.arc(w * (0.2 + a * 0.3), 0, 110 + Math.sin(t * 2 + a) * 6, 0, Math.PI);
      ctx.stroke();
    }
  } else if (spec.mode === 'nikah-lanterns') {
    // Warm hanging lanterns swaying softly
    for (let i = 0; i < 7; i++) {
      const lx = w * (0.12 + i * 0.13);
      const sway = Math.sin(t * Math.PI * 2 + i) * 7;
      const ly = h * (0.28 + (i % 3) * 0.14);
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx + sway, ly);
      ctx.stroke();

      const glow = ctx.createRadialGradient(lx + sway, ly, 3, lx + sway, ly, 42);
      glow.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      glow.addColorStop(0.4, 'rgba(251, 191, 36, 0.45)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx + sway, ly, 42, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spec.mode === 'rukhsati-petals') {
    // Soft falling rose petals & warm twilight halo
    const halo = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, w * 0.55);
    halo.addColorStop(0, 'rgba(253, 164, 175, 0.35)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 24; i++) {
      const px = ((i * 61 + Math.sin(t * 3 + i) * 30) % w + w) % w;
      const py = ((i * 47 + t * 240) % (h + 40)) - 20;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 3 + i);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(244, 63, 94, 0.72)' : 'rgba(251, 207, 232, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Grand Walima crystal chandelier bokeh & champagne mist
    for (let i = 0; i < 22; i++) {
      const cx = ((i * 73 + t * 35) % (w + 60)) - 30;
      const cy = h * (0.14 + ((i * 31) % 70) / 100);
      const r = 14 + (i % 5) * 10;
      const bokeh = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      bokeh.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
      bokeh.addColorStop(0.5, 'rgba(226, 232, 240, 0.25)');
      bokeh.addColorStop(1, 'rgba(226, 232, 240, 0)');
      ctx.fillStyle = bokeh;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft cinematic edge falloff
  const leak = ctx.createRadialGradient(
    w * (0.2 + t * 0.6),
    h * 0.25,
    10,
    w * 0.5,
    h * 0.5,
    w * 0.72
  );
  leak.addColorStop(0, 'rgba(254, 243, 199, 0.14)');
  leak.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = leak;
  ctx.fillRect(0, 0, w, h);
}

async function renderDemoSceneBlob(spec: DemoSceneSpec): Promise<Blob> {
  const w = 640;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    throw new Error('Your browser does not support in-browser demo clip recording.');
  }

  const stream = canvas.captureStream(24);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
    ? 'video/webm;codecs=vp8'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 1_200_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start(100);
  const totalFrames = Math.round(spec.durationSec * 24);
  for (let frame = 0; frame <= totalFrames; frame++) {
    const t = frame / totalFrames;
    drawDemoFrame(ctx, w, h, t, spec);
    await new Promise((r) => setTimeout(r, 1000 / 28));
  }
  recorder.stop();
  return done;
}

export async function generateDemoClips(): Promise<SourceClip[]> {
  const results: SourceClip[] = [];
  for (const spec of DEMO_SCENES) {
    const blob = await renderDemoSceneBlob(spec);
    const clip = await analyzeVideoFile(blob, spec.fileName, {
      knownDuration: spec.durationSec,
      isDemo: true,
    });
    results.push(clip);
  }
  return results;
}
