import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { buildProjectZipBuffer } from './server/exportZip.ts';
import { pushProjectToGitHub } from './server/githubPush.ts';
import { getOrCreateSigningInfo } from './server/keystoreManager.ts';
import { attachSpeakerRoomServer } from './server/speakerRooms.ts';

const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '20mb' }));

const ANDROID_PACKAGE_NAME =
  (process.env.ANDROID_PACKAGE_NAME || 'com.weplay.autodraw').trim() || 'com.weplay.autodraw';

function getAndroidFingerprints(): string[] {
  const raw = (process.env.ANDROID_SHA256_FINGERPRINT || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter((item) => /^[A-F0-9]{2}(:[A-F0-9]{2}){31}$/.test(item));
}

app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
  const fingerprints = getAndroidFingerprints();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-cache');
  res.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: ANDROID_PACKAGE_NAME,
        sha256_cert_fingerprints:
          fingerprints.length > 0
            ? fingerprints
            : ['REPLACE_WITH_YOUR_PLAY_CONSOLE_OR_KEYSTORE_SHA256_FINGERPRINT'],
      },
    },
  ]);
});

app.get('/api/health', (_req: Request, res: Response) => {
  const fingerprints = getAndroidFingerprints();
  res.json({
    ok: true,
    backend: 'firebase-firestore',
    twa: {
      packageName: ANDROID_PACKAGE_NAME,
      assetLinksConfigured: fingerprints.length > 0,
      fingerprintCount: fingerprints.length,
    },
  });
});

app.get('/api/android-signing-info', (_req: Request, res: Response) => {
  try {
    const info = getOrCreateSigningInfo(process.cwd());
    res.json({
      packageName: ANDROID_PACKAGE_NAME,
      sha1: info.sha1,
      sha256: info.sha256,
    });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error ? err.message : 'Unable to read signing info.',
    });
  }
});

app.get('/api/export-project-zip', (_req: Request, res: Response) => {
  try {
    const zipBuffer = buildProjectZipBuffer(process.cwd());
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="CZ-Auto-Drawing-Android.zip"'
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to package project ZIP.',
    });
  }
});

app.post('/api/push-to-github', async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as {
      token?: unknown;
      repoName?: unknown;
      isPrivate?: unknown;
    };
    const token = typeof body.token === 'string' ? body.token : '';
    const repoName = typeof body.repoName === 'string' ? body.repoName : 'cz-auto-drawing';
    const isPrivate = Boolean(body.isPrivate);

    if (!token.trim()) {
      res.status(400).json({ error: 'GitHub token is required.' });
      return;
    }

    const result = await pushProjectToGitHub({
      token,
      repoName,
      isPrivate,
      rootDir: process.cwd(),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error:
        err instanceof Error
          ? err.message
          : 'Failed to push project to GitHub.',
    });
  }
});

app.post('/api/translate', async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as {
      text?: unknown;
      targetLang?: unknown;
    };
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    const rawLang = typeof body.targetLang === 'string' ? body.targetLang.trim() : 'en';

    if (!rawText) {
      res.status(400).json({ error: 'Text is required.' });
      return;
    }
    if (!/^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(rawLang)) {
      res.status(400).json({ error: 'Invalid target language code.' });
      return;
    }

    const clipped = rawText.slice(0, 3000);
    let translatedText = '';
    let detectedLang = 'auto';

    // 1. Try Google GTX endpoint
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(rawLang)}&dt=t&q=${encodeURIComponent(clipped)}`;
      const upstream = await fetch(url, {
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(6000),
      });
      if (upstream.ok) {
        const data = (await upstream.json()) as unknown;
        if (Array.isArray(data)) {
          if (Array.isArray(data[0])) {
            const parts: string[] = [];
            for (const chunk of data[0]) {
              if (Array.isArray(chunk) && typeof chunk[0] === 'string') {
                parts.push(chunk[0]);
              }
            }
            if (parts.length > 0) translatedText = parts.join('');
          }
          if (typeof data[2] === 'string') {
            detectedLang = data[2];
          }
        }
      }
    } catch {
      // Fall through to secondary translation provider
    }

    // 2. Automatic fallback via MyMemory API (when GTX is rate-limited or unreachable)
    if (!translatedText) {
      const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clipped.slice(0, 500))}&langpair=${encodeURIComponent(`Autodetect|${rawLang}`)}`;
      const mmRes = await fetch(mmUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(7000),
      });
      if (mmRes.ok) {
        const mmData = (await mmRes.json()) as {
          responseData?: { translatedText?: string; detectedLanguage?: string };
        };
        if (mmData.responseData?.translatedText) {
          translatedText = mmData.responseData.translatedText;
          if (mmData.responseData.detectedLanguage) {
            detectedLang = mmData.responseData.detectedLanguage;
          }
        }
      }
    }

    if (!translatedText) {
      res.status(502).json({ error: 'Translation service unavailable.' });
      return;
    }

    res.json({
      translatedText,
      detectedLang,
      targetLang: rawLang,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Translation failed.',
    });
  }
});

app.post('/api/shadow/contact', async (req: Request, res: Response) => {
  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as {
      contactId?: unknown;
      message?: unknown;
      history?: unknown;
      gameState?: {
        cash?: number;
        wantedStars?: number;
        hp?: number;
        carName?: string;
        completedMissions?: number;
      };
    };

    const contactId = typeof body.contactId === 'string' ? body.contactId : 'vikram';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const personas: Record<string, string> = {
      vikram:
        'You are Vikram "Ghost", a sharp, street-smart undercover informant in Shadow City. Speak naturally in a crisp mix of Roman Urdu and English (matching whichever language the player uses). You know police patrol routes, syndicate cash drops, and street shortcuts.',
      zara:
        'You are Agent Zara, an encrypted police-band hacker & handler inside Shadow City. Speak concisely, smartly, matching Roman Urdu or English from the player. You can offer high-paying covert intel runs or advise on losing wanted heat.',
      malik:
        'You are Don Malik, a notorious underground syndicate boss in Shadow City. Speak with calm authority, matching Roman Urdu or English from the player. You respect bold drivers and offer risky high-stakes smuggling runs.',
    };

    const state = body.gameState || {};
    const systemInstruction = `${personas[contactId] || personas.vikram}
Current player telemetry: Cash=$${Number(state.cash ?? 0)}, WantedStars=${Number(state.wantedStars ?? 0)}/5, Vehicle=${String(state.carName || 'Shadow Coupe')}, Hull=${Number(state.hp ?? 100)}%, CompletedRuns=${Number(state.completedMissions ?? 0)}.
Keep replies punchy (2-3 sentences max) so the player can read fast while driving.
If the player asks for a job/mission/kaam/cash, set action="offer_mission". If the player asks to clear police/heat/stars/bribe and has enough cash ($250+), set action="clear_heat". Otherwise set action="none".`;

    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((m: unknown) => {
            const item = m as { role?: unknown; text?: unknown };
            return `${item.role === 'user' ? 'Player' : 'Contact'}: ${String(item.text || '').slice(0, 200)}`;
          })
          .join('\n')
      : '';

    const prompt = historyLines ? `${historyLines}\nPlayer: ${message}` : `Player: ${message}`;

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'In-character short reply to the driver.',
            },
            action: {
              type: Type.STRING,
              description: 'One of: none, offer_mission, clear_heat',
            },
            missionTitle: {
              type: Type.STRING,
              description: 'Optional short mission title when action is offer_mission.',
            },
            missionReward: {
              type: Type.INTEGER,
              description: 'Optional cash reward between 400 and 1200 when action is offer_mission.',
            },
          },
          required: ['reply', 'action'],
        },
      },
    });

    const raw = (response.text || '{}').trim();
    const parsed = JSON.parse(raw) as {
      reply?: string;
      action?: string;
      missionTitle?: string;
      missionReward?: number;
    };

    res.json({
      reply: parsed.reply || 'Signal clear. Keep moving through the neon blocks.',
      action:
        parsed.action === 'offer_mission' || parsed.action === 'clear_heat'
          ? parsed.action
          : 'none',
      missionTitle: parsed.missionTitle || 'Syndicate Drop',
      missionReward:
        typeof parsed.missionReward === 'number'
          ? Math.max(400, Math.min(1500, Math.round(parsed.missionReward)))
          : 650,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Undercover comms error.';
    res.status(500).json({ error: message });
  }
});

interface IncomingClipMetadata {
  id?: unknown;
  name?: unknown;
  duration?: unknown;
  width?: unknown;
  height?: unknown;
  keyframes?: unknown;
}

const VALID_TRANSITIONS = new Set([
  'lightLeak',
  'smoothBlur',
  'crossfade',
  'flash',
  'zoomIn',
  'slideLeft',
  'dipBlack',
  'hardCut',
]);
const VALID_GRADES = new Set([
  'wedding-gold',
  'natural',
  'cinematic',
  'warm',
  'vibrant',
  'noir',
  'cool',
]);
const VALID_EFFECTS = new Set([
  'none',
  'film-glow',
  'golden-bokeh',
  'rose-petals',
  'sparkle-mist',
]);
const VALID_MUSIC = new Set([
  'wedding-strings',
  'upbeat-pop',
  'lofi-chill',
  'cinematic-pulse',
  'energetic-beat',
]);
const VALID_POSITIONS = new Set(['top', 'center', 'bottom']);
const VALID_SPEED_PROFILES = new Set([
  'constant',
  'slow-mo-drop',
  'ramp-in',
  'beat-pulse',
]);

function extractCleanErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Auto-edit failed.');
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
      if (parsed.error?.message) return parsed.error.message;
      if (parsed.message) return parsed.message;
    } catch {
      // fall through
    }
  }
  return raw;
}

function isTransientDemandError(err: unknown): boolean {
  const msg = extractCleanErrorMessage(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('overloaded')
  );
}

app.post('/api/video/auto-edit', async (req: Request, res: Response) => {
  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as {
      clips?: unknown;
      style?: unknown;
      aspectRatio?: unknown;
      instruction?: unknown;
      language?: unknown;
    };

    if (!Array.isArray(body.clips) || body.clips.length === 0) {
      res.status(400).json({ error: 'Please add at least 1 video clip to auto-edit.' });
      return;
    }

    const rawClips = (body.clips as IncomingClipMetadata[]).slice(0, 20);
    const clips = rawClips.map((c, idx) => {
      const id = typeof c.id === 'string' && c.id ? c.id : `clip-${idx + 1}`;
      const name = typeof c.name === 'string' ? c.name.slice(0, 120) : `Clip ${idx + 1}`;
      const duration =
        typeof c.duration === 'number' && Number.isFinite(c.duration) && c.duration > 0.2
          ? Math.min(300, c.duration)
          : 4;
      const width = typeof c.width === 'number' && c.width > 0 ? Math.round(c.width) : 1280;
      const height = typeof c.height === 'number' && c.height > 0 ? Math.round(c.height) : 720;
      const keyframes = Array.isArray(c.keyframes)
        ? c.keyframes
            .filter((k): k is string => typeof k === 'string' && k.startsWith('data:image/'))
            .slice(0, 3)
        : [];
      return { id, name, duration, width, height, keyframes };
    });

    const style = typeof body.style === 'string' ? body.style : 'wedding-cinema';
    const aspectRatio = typeof body.aspectRatio === 'string' ? body.aspectRatio : '16:9';
    const instruction =
      typeof body.instruction === 'string' ? body.instruction.trim().slice(0, 500) : '';
    const language =
      body.language === 'hi' ? 'hi' : body.language === 'ur' ? 'ur' : 'en';

    const langLabel =
      language === 'hi'
        ? 'Hindi (Devanagari script, natural warm wording)'
        : language === 'ur'
          ? 'Roman Urdu (natural conversational Urdu in Latin script)'
          : 'English';

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    const clipSummaryText = clips
      .map(
        (c, i) =>
          `Clip ${i + 1}: id="${c.id}", filename="${c.name}", duration=${c.duration.toFixed(2)}s, resolution=${c.width}x${c.height}`
      )
      .join('\n');

    parts.push({
      text: `You are an elite luxury wedding & cinematic montage director.
The user uploaded ${clips.length} small video clips (potentially including wedding events such as Mehndi, Baraat, Nikah, Rukhsati, Walima, or general highlights) and wants you to combine and edit them together into one ultra-smooth, realistic, breathtaking film.

Target Editing Style: ${style}
Target Aspect Ratio: ${aspectRatio}
User Language Preference: ${langLabel}
User Custom Instruction: ${instruction || 'Make a truly professional wedding/montage film: vary pacing with slow-motion in emotional/hero moments and upbeat energy in celebration clips, plus realistic lighting effects and silky transitions.'}

Here are the uploaded clips:
${clipSummaryText}

Keyframes from each clip are attached in order below. Inspect the visual content, lighting, colors, outfits, and mood of every clip!
Create an editing plan that:
1. Includes ALL ${clips.length} clips. If these are wedding clips (e.g. Mehndi -> Baraat -> Nikah -> Rukhsati -> Walima), order them in a natural ceremonial story flow from anticipation and Baraat arrival to ceremony and Walima reception!
2. Trims dead air cleanly while preserving smooth, unhurried emotional beats (keep trimEnd - trimStart >= 1.2s unless source < 1.3s, and never exceed source duration).
3. Chooses silky smooth transitions ("lightLeak", "smoothBlur", "crossfade", "dipBlack", "zoomIn", "slideLeft", "flash", "hardCut") with generous smooth transitionDuration (0.45 to 0.75s for wedding/cinematic, 0.25 to 0.45s for reels). Avoid harsh jarring cuts for wedding-cinema! First clip should use "dipBlack" or "hardCut".
4. Varies pacing realistically across clips! Do NOT give every clip the same flat speed:
   - Choose "speed" (0.6 to 0.85 for dreamy slow-motion moments, 1.0 for natural motion, 1.15 to 1.35 for upbeat celebratory moments).
   - Choose "speedProfile":
     * "slow-mo-drop" (starts lively and drops smoothly into dramatic slow-motion — ideal for Baraat entry, couple smiles, or bouquet/petal throws)
     * "ramp-in" (starts in dreamy slow-mo and glides up to normal pace into the next cut)
     * "beat-pulse" (subtle rhythmic pace modulation for dance/celebration clips)
     * "constant" (steady speed for calm establishing shots or steady slow-mo)
5. Chooses a flattering, realistic colorGrade ("wedding-gold", "cinematic", "warm", "natural", "vibrant", "cool", "noir"). For wedding-cinema, prefer "wedding-gold", "warm", or "cinematic".
6. Places realistic visualEffect purposefully ("film-glow", "golden-bokeh", "rose-petals", "sparkle-mist", "none"):
   - "rose-petals" on romantic/Baraat/Rukhsati moments
   - "golden-bokeh" on warm evening/lantern shots
   - "sparkle-mist" on Walima reception/chandelier shots
   - "film-glow" for soft cinema halation
   - "none" on select clips so the film breathes naturally.
7. Writes short, poetic or punchy on-screen captions (2 to 5 words max, empty string "" on some clips so the visuals breathe) in ${langLabel}.
8. Recommends background music mood ("wedding-strings", "upbeat-pop", "lofi-chill", "cinematic-pulse", or "energetic-beat"). Use "wedding-strings" for wedding-cinema.
9. Writes a warm 1-2 sentence summary explaining your editing choices in ${langLabel}.`,
    });

    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      parts.push({ text: `--- Frames for clip id="${clip.id}" (${clip.name}) ---` });
      for (const kf of clip.keyframes) {
        const commaIdx = kf.indexOf(',');
        if (commaIdx > 0) {
          const header = kf.slice(0, commaIdx);
          const base64 = kf.slice(commaIdx + 1);
          const mimeMatch = header.match(/^data:([^;]+);/);
          parts.push({
            inlineData: {
              mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
              data: base64,
            },
          });
        }
      }
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        projectTitle: {
          type: Type.STRING,
          description: 'Beautiful short title for the final edited film.',
        },
        summary: {
          type: Type.STRING,
          description: '1-2 sentence explanation of how the clips were arranged and styled.',
        },
        recommendedMusic: {
          type: Type.STRING,
          description:
            'One of: wedding-strings, upbeat-pop, lofi-chill, cinematic-pulse, energetic-beat',
        },
        segments: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              sourceClipId: { type: Type.STRING },
              trimStart: { type: Type.NUMBER },
              trimEnd: { type: Type.NUMBER },
              speed: { type: Type.NUMBER },
              speedProfile: { type: Type.STRING },
              transitionIn: { type: Type.STRING },
              transitionDuration: { type: Type.NUMBER },
              colorGrade: { type: Type.STRING },
              visualEffect: { type: Type.STRING },
              caption: { type: Type.STRING },
              captionPosition: { type: Type.STRING },
              directorNote: { type: Type.STRING },
            },
            required: [
              'sourceClipId',
              'trimStart',
              'trimEnd',
              'speed',
              'speedProfile',
              'transitionIn',
              'transitionDuration',
              'colorGrade',
              'visualEffect',
              'caption',
              'captionPosition',
              'directorNote',
            ],
          },
        },
      },
      required: ['projectTitle', 'summary', 'recommendedMusic', 'segments'],
    };

    const callModel = async (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents: { parts },
        config: {
          ...(modelName === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema,
        },
      });

    let response;
    let lastErr: unknown;
    const attempts = [
      { model: 'gemini-4-hydrogen', delayMs: 0 },
      { model: 'gemini-4-hydrogen', delayMs: 700 },
      { model: 'gemini-3.5-flash-lite', delayMs: 300 },
    ];
    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await new Promise((r) => setTimeout(r, attempt.delayMs));
      }
      try {
        response = await callModel(attempt.model);
        break;
      } catch (err) {
        lastErr = err;
        if (!isTransientDemandError(err)) {
          throw err;
        }
      }
    }
    if (!response) {
      throw lastErr || new Error('AI Director is temporarily busy. Please try again.');
    }

    const rawText = (response.text || '{}').trim();
    const parsed = JSON.parse(rawText) as {
      projectTitle?: string;
      summary?: string;
      recommendedMusic?: string;
      segments?: Array<{
        sourceClipId?: string;
        trimStart?: number;
        trimEnd?: number;
        speed?: number;
        speedProfile?: string;
        transitionIn?: string;
        transitionDuration?: number;
        colorGrade?: string;
        visualEffect?: string;
        caption?: string;
        captionPosition?: string;
        directorNote?: string;
      }>;
    };

    const clipMap = new Map(clips.map((c) => [c.id, c]));
    const usedIds = new Set<string>();
    const sanitizedSegments = [];

    const incomingSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
    for (let i = 0; i < incomingSegments.length; i++) {
      const seg = incomingSegments[i];
      const clip = seg.sourceClipId ? clipMap.get(seg.sourceClipId) : undefined;
      if (!clip) continue;
      usedIds.add(clip.id);

      const minSpan = Math.min(0.8, clip.duration * 0.6);
      const rawStart =
        typeof seg.trimStart === 'number' && Number.isFinite(seg.trimStart)
          ? seg.trimStart
          : 0;
      const trimStart = Math.max(0, Math.min(clip.duration - minSpan, rawStart));
      const rawEnd =
        typeof seg.trimEnd === 'number' && Number.isFinite(seg.trimEnd)
          ? seg.trimEnd
          : clip.duration;
      const trimEnd = Math.max(trimStart + minSpan, Math.min(clip.duration, rawEnd));

      const rawSpeed =
        typeof seg.speed === 'number' && Number.isFinite(seg.speed) ? seg.speed : 1;
      const speed = Math.max(0.55, Math.min(2.0, Math.round(rawSpeed * 20) / 20));

      const speedProfile =
        seg.speedProfile && VALID_SPEED_PROFILES.has(seg.speedProfile)
          ? seg.speedProfile
          : style === 'wedding-cinema'
            ? i % 2 === 0
              ? 'slow-mo-drop'
              : 'ramp-in'
            : 'constant';

      const transitionIn =
        seg.transitionIn && VALID_TRANSITIONS.has(seg.transitionIn)
          ? seg.transitionIn
          : i === 0
            ? 'dipBlack'
            : 'lightLeak';

      const rawTransDur =
        typeof seg.transitionDuration === 'number' && Number.isFinite(seg.transitionDuration)
          ? seg.transitionDuration
          : 0.5;
      const transitionDuration =
        transitionIn === 'hardCut' ? 0 : Math.max(0.25, Math.min(0.85, rawTransDur));

      const colorGrade =
        seg.colorGrade && VALID_GRADES.has(seg.colorGrade)
          ? seg.colorGrade
          : 'wedding-gold';

      const visualEffect =
        seg.visualEffect && VALID_EFFECTS.has(seg.visualEffect)
          ? seg.visualEffect
          : style === 'wedding-cinema'
            ? 'film-glow'
            : 'none';

      const captionPosition =
        seg.captionPosition && VALID_POSITIONS.has(seg.captionPosition)
          ? seg.captionPosition
          : 'bottom';

      sanitizedSegments.push({
        id: `seg-${i + 1}-${clip.id}`,
        sourceClipId: clip.id,
        trimStart: Number(trimStart.toFixed(2)),
        trimEnd: Number(trimEnd.toFixed(2)),
        speed,
        speedProfile,
        transitionIn,
        transitionDuration: Number(transitionDuration.toFixed(2)),
        colorGrade,
        visualEffect,
        caption: typeof seg.caption === 'string' ? seg.caption.slice(0, 60) : '',
        captionPosition,
        volume: 0.85,
        directorNote:
          typeof seg.directorNote === 'string' ? seg.directorNote.slice(0, 140) : '',
      });
    }

    // Ensure every uploaded clip appears at least once if Gemini omitted any
    for (const clip of clips) {
      if (!usedIds.has(clip.id)) {
        sanitizedSegments.push({
          id: `seg-extra-${clip.id}`,
          sourceClipId: clip.id,
          trimStart: 0,
          trimEnd: Number(clip.duration.toFixed(2)),
          speed: 1,
          speedProfile: style === 'wedding-cinema' ? 'slow-mo-drop' : 'constant',
          transitionIn: sanitizedSegments.length === 0 ? 'dipBlack' : 'smoothBlur',
          transitionDuration: sanitizedSegments.length === 0 ? 0.35 : 0.55,
          colorGrade: style === 'wedding-cinema' ? 'wedding-gold' : 'cinematic',
          visualEffect: style === 'wedding-cinema' ? 'film-glow' : 'none',
          caption: '',
          captionPosition: 'bottom',
          volume: 0.85,
          directorNote: 'Included in sequence for complete coverage.',
        });
      }
    }

    const recommendedMusic =
      parsed.recommendedMusic && VALID_MUSIC.has(parsed.recommendedMusic)
        ? parsed.recommendedMusic
        : style === 'wedding-cinema'
          ? 'wedding-strings'
          : 'upbeat-pop';

    res.json({
      projectTitle:
        typeof parsed.projectTitle === 'string' && parsed.projectTitle.trim()
          ? parsed.projectTitle.trim().slice(0, 80)
          : 'Wedding & Montage Film',
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 320)
          : 'All clips combined with dynamic slow-motion ramps, smooth transitions, and unified color grading.',
      recommendedMusic,
      segments: sanitizedSegments,
    });
  } catch (err) {
    const cleanMsg = extractCleanErrorMessage(err);
    const status = isTransientDemandError(err) ? 503 : 500;
    res.status(status).json({ error: cleanMsg });
  }
});

app.use((req: Request, res: Response, next) => {
  if (req.path === '/dev-sw.js' || req.path === '/sw.js') {
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (req.path === '/manifest.webmanifest') {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  next();
});

const server = http.createServer(app);
attachSpeakerRoomServer(app, server);

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CZ Chat server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
