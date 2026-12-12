import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { BackingTrackEngine } from '../lib/musicSynth';
import {
  computeTimelineBounds,
  getDimensionsForAspect,
  getSourceTimeAndRate,
  renderCompositeAtTime,
} from '../lib/videoCompositor';
import type {
  AspectRatio,
  MusicMood,
  SourceClip,
  TimelineSegment,
} from '../types/video';

interface VideoPreviewPlayerProps {
  clips: SourceClip[];
  segments: TimelineSegment[];
  aspectRatio: AspectRatio;
  musicMood: MusicMood;
  musicVolume: number;
  customMusicBuffer: AudioBuffer | null;
  emptyTitle: string;
  emptyBody: string;
  onActiveSegmentChange?: (segmentId: string | null) => void;
}

function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export const VideoPreviewPlayer: React.FC<VideoPreviewPlayerProps> = ({
  clips,
  segments,
  aspectRatio,
  musicMood,
  musicVolume,
  customMusicBuffer,
  emptyTitle,
  emptyBody,
  onActiveSegmentChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoMapRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const musicEngineRef = useRef<BackingTrackEngine>(new BackingTrackEngine());
  const rafRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const currentTimeRef = useRef(0);
  const lastActiveSegIdRef = useRef<string | null>(null);

  const { items, totalDuration } = useMemo(
    () => computeTimelineBounds(segments),
    [segments]
  );

  const { width: canvasW, height: canvasH } = useMemo(
    () => getDimensionsForAspect(aspectRatio, 'preview'),
    [aspectRatio]
  );

  const clipMap = useMemo(() => new Map(clips.map((c) => [c.id, c])), [clips]);

  // Keep hidden HTMLVideoElement instances synced with loaded clips
  useEffect(() => {
    const map = videoMapRef.current;
    const validIds = new Set(clips.map((c) => c.id));

    for (const [id, vid] of map.entries()) {
      if (!validIds.has(id)) {
        vid.pause();
        vid.src = '';
        map.delete(id);
      }
    }

    for (const clip of clips) {
      if (!map.has(clip.id)) {
        const v = document.createElement('video');
        v.src = clip.url;
        v.playsInline = true;
        v.preload = 'auto';
        v.muted = true;
        v.load();
        map.set(clip.id, v);
      }
    }
  }, [clips]);

  // Clean up on unmount
  useEffect(() => {
    const engine = musicEngineRef.current;
    const map = videoMapRef.current;
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      engine.stop();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => undefined);
      }
      for (const vid of map.values()) {
        vid.pause();
        vid.src = '';
      }
      map.clear();
    };
  }, []);

  // Clamp currentTime if timeline shrinks
  useEffect(() => {
    if (currentTimeRef.current > totalDuration) {
      currentTimeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying(false);
    musicEngineRef.current.stop();
  }, [totalDuration, segments]);

  const drawFrameAt = useCallback(
    (timeSec: number, syncSeek: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (items.length === 0) {
        ctx.fillStyle = '#0F131C';
        ctx.fillRect(0, 0, canvasW, canvasH);
        return;
      }

      const active =
        items.find((b) => timeSec >= b.startOut && timeSec < b.endOut) ||
        items[items.length - 1];

      if (active) {
        const vid = videoMapRef.current.get(active.segment.sourceClipId);
        const { srcTime } = getSourceTimeAndRate(
          active.segment,
          Math.max(0, timeSec - active.startOut),
          active.durationOut
        );

        if (vid && syncSeek) {
          vid.currentTime = Math.min(
            Math.max(0, srcTime),
            Math.max(0.1, (clipMap.get(active.segment.sourceClipId)?.duration ?? 10) - 0.05)
          );
        }

        if (lastActiveSegIdRef.current !== active.segment.id) {
          lastActiveSegIdRef.current = active.segment.id;
          onActiveSegmentChange?.(active.segment.id);
        }
      }

      renderCompositeAtTime(ctx, canvasW, canvasH, items, timeSec, videoMapRef.current);
    },
    [items, canvasW, canvasH, clipMap, onActiveSegmentChange]
  );

  // Render frame when idle or scrubbing or changing aspect/grade
  useEffect(() => {
    if (!isPlaying) {
      const id = setTimeout(() => drawFrameAt(currentTimeRef.current, true), 45);
      return () => clearTimeout(id);
    }
  }, [isPlaying, drawFrameAt, segments, aspectRatio]);

  // Update music volume dynamically while playing
  useEffect(() => {
    musicEngineRef.current.setVolume(isMuted ? 0 : musicVolume);
    for (const vid of videoMapRef.current.values()) {
      vid.muted = isMuted;
    }
  }, [musicVolume, isMuted]);

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    musicEngineRef.current.stop();
    for (const vid of videoMapRef.current.values()) {
      vid.pause();
    }
    setIsPlaying(false);
  }, []);

  const startPlayback = useCallback(async () => {
    if (items.length === 0 || totalDuration <= 0.05) return;

    if (currentTimeRef.current >= totalDuration - 0.05) {
      currentTimeRef.current = 0;
      setCurrentTime(0);
    }

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext();
    }
    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }

    musicEngineRef.current.startSynth(
      audioCtxRef.current,
      audioCtxRef.current.destination,
      musicMood,
      isMuted ? 0 : musicVolume,
      customMusicBuffer,
      currentTimeRef.current
    );

    setIsPlaying(true);
  }, [items.length, totalDuration, musicMood, isMuted, musicVolume, customMusicBuffer]);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying || items.length === 0) return;

    let lastPerf = performance.now();
    let activeClipKey = '';

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastPerf) / 1000);
      lastPerf = now;

      const nextTime = currentTimeRef.current + dt;
      if (nextTime >= totalDuration) {
        currentTimeRef.current = totalDuration;
        setCurrentTime(totalDuration);
        drawFrameAt(totalDuration - 0.01, true);
        stopPlayback();
        return;
      }

      currentTimeRef.current = nextTime;
      setCurrentTime(nextTime);

      const active =
        items.find((b) => nextTime >= b.startOut && nextTime < b.endOut) ||
        items[items.length - 1];
      const activeIdx = active ? items.findIndex((b) => b.segment.id === active.segment.id) : -1;
      const prevBound = activeIdx > 0 ? items[activeIdx - 1] : null;
      const inTransitionWindow = Boolean(
        active &&
          prevBound &&
          active.segment.transitionIn !== 'hardCut' &&
          nextTime - active.startOut <
            Math.min(active.segment.transitionDuration, active.durationOut * 0.45)
      );

      for (const [clipId, vid] of videoMapRef.current.entries()) {
        const isCurrent = Boolean(active && active.segment.sourceClipId === clipId);
        const isOutgoing = Boolean(
          inTransitionWindow &&
            prevBound &&
            prevBound.segment.sourceClipId === clipId &&
            !isCurrent
        );

        if (isCurrent && active) {
          const { srcTime, instantRate } = getSourceTimeAndRate(
            active.segment,
            nextTime - active.startOut,
            active.durationOut
          );
          const segKey = active.segment.id;
          vid.muted = isMuted;
          vid.volume = isMuted ? 0 : Math.max(0, Math.min(1, active.segment.volume));

          if (activeClipKey !== segKey) {
            activeClipKey = segKey;
            vid.currentTime = Math.max(0, srcTime);
            vid.playbackRate = instantRate;
            vid.play().catch(() => undefined);
          } else {
            if (Math.abs(vid.playbackRate - instantRate) > 0.08) {
              vid.playbackRate = instantRate;
            }
            if (Math.abs(vid.currentTime - srcTime) > 0.24) {
              vid.currentTime = Math.max(0, srcTime);
            }
          }
          if (vid.paused) {
            vid.playbackRate = instantRate;
            vid.play().catch(() => undefined);
          }
        } else if (isOutgoing) {
          vid.muted = true;
          if (vid.paused) {
            vid.play().catch(() => undefined);
          }
        } else if (!vid.paused) {
          vid.pause();
        }
      }

      drawFrameAt(nextTime, false);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, items, totalDuration, isMuted, drawFrameAt, stopPlayback]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  };

  const handleRestart = () => {
    stopPlayback();
    currentTimeRef.current = 0;
    setCurrentTime(0);
    drawFrameAt(0, true);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (isPlaying) stopPlayback();
    currentTimeRef.current = val;
    setCurrentTime(val);
    drawFrameAt(val, true);
  };

  const stageAspectStyle =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[460px]'
      : aspectRatio === '1:1'
        ? 'aspect-square max-h-[440px]'
        : 'aspect-video w-full max-h-[420px]';

  return (
    <div className="flex flex-col gap-3">
      {/* Monitor Stage */}
      <div className="relative w-full rounded-xl bg-[#07090D] border border-white/10 flex items-center justify-center p-3 min-h-[300px]">
        {items.length === 0 ? (
          <div className="text-center max-w-sm py-12 px-4">
            <p className="font-display text-base font-semibold text-slate-200">
              {emptyTitle}
            </p>
            <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
              {emptyBody}
            </p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            width={canvasW}
            height={canvasH}
            onClick={handleTogglePlay}
            className={`${stageAspectStyle} rounded-lg bg-black shadow-lg cursor-pointer object-contain`}
          />
        )}
      </div>

      {/* Transport Controls */}
      <div className="flex items-center gap-3 px-1">
        <button
          type="button"
          onClick={handleTogglePlay}
          disabled={items.length === 0}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="h-10 px-4 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current" />
          )}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <button
          type="button"
          onClick={handleRestart}
          disabled={items.length === 0}
          aria-label="Restart"
          className="h-10 w-10 rounded-lg bg-[#1A1F2B] hover:bg-[#232938] disabled:opacity-40 border border-white/10 text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <input
          type="range"
          min={0}
          max={Math.max(0.1, totalDuration)}
          step={0.05}
          value={Math.min(currentTime, totalDuration)}
          onChange={handleScrub}
          disabled={items.length === 0}
          aria-label="Timeline scrub"
          className="flex-1 accent-[#3B82F6] h-1.5 bg-white/10 rounded-lg cursor-pointer"
        />

        <span className="font-mono-tabular text-xs text-slate-300 whitespace-nowrap shrink-0">
          {formatTimecode(currentTime)} / {formatTimecode(totalDuration)}
        </span>

        <button
          type="button"
          onClick={() => setIsMuted((m) => !m)}
          aria-label={isMuted ? 'Unmute' : 'Mute'}
          className="h-10 w-10 rounded-lg bg-[#1A1F2B] hover:bg-[#232938] border border-white/10 text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
