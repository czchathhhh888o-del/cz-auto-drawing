import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Play, Rocket, Smartphone } from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import {
  CalibrationPhonePreview,
  type PreviewLaneState,
} from './components/CalibrationPhonePreview';
import { DrawingBuilderPanel } from './components/DrawingBuilderPanel';
import type { FloatingScale } from './components/FeatureToolboxPanel';
import { AndroidOverlayPanel } from './components/AndroidOverlayPanel';
import { COPY } from './lib/i18n';
import {
  type CanvasBoxBounds,
  WEPLAY_DEFAULT_BOUNDS,
  pushJobAndStartOverlay,
  pushOverlayConfigToAndroid,
  readNativeStatus,
  subscribeNativeStatus,
} from './lib/nativeBridge';
import {
  type Stroke,
  compactStrokesForTargetTime,
  strokeLength,
} from './lib/strokeVectorizer';

type AppPage = 'studio' | 'android';

interface LaneTimelineEntry {
  strokeIdx: number;
  startMs: number;
  endMs: number;
}

interface LaneTimeline {
  startIdx: number;
  endIdx: number;
  totalMs: number;
  entries: LaneTimelineEntry[];
}

function clampLines(n: number | undefined): 1 | 2 | 3 {
  if (n === 2) return 2;
  if (n === 3) return 3;
  return 1;
}

function buildLaneTimelines(
  strokes: Stroke[],
  parallelLines: 1 | 2 | 3,
  roundTimerSec: number,
  speedMode: number
): { timelines: LaneTimeline[]; maxMs: number } {
  const n = strokes.length;
  if (n === 0) {
    return { timelines: [], maxMs: 0 };
  }

  const lanesCount = n < parallelLines * 2 ? 1 : parallelLines;
  const chunkSize = Math.ceil(n / lanesCount);
  const timelines: LaneTimeline[] = [];
  let maxMs = 0;

  // Base travel pace when Manual mode is selected
  const manualPxPerSec = speedMode === 2 ? 2.4 : speedMode === 1 ? 1.35 : 0.75;
  const manualFixedMs = speedMode === 2 ? 13 : speedMode === 1 ? 22 : 45;

  for (let l = 0; l < lanesCount; l++) {
    const startIdx = l * chunkSize;
    const endIdx = Math.min(n, (l + 1) * chunkSize);
    if (startIdx >= endIdx) continue;

    const weights: number[] = [];
    let rawTotal = 0;
    for (let i = startIdx; i < endIdx; i++) {
      const len = strokeLength(strokes[i]);
      const w = manualFixedMs + (len / manualPxPerSec) * 1000;
      weights.push(w);
      rawTotal += w;
    }

    const targetTotalMs =
      roundTimerSec > 0 ? Math.max(800, roundTimerSec * 930) : Math.max(400, rawTotal);
    const scale = rawTotal > 0 ? targetTotalMs / rawTotal : 1;

    const entries: LaneTimelineEntry[] = [];
    let cursor = 0;
    for (let k = 0; k < weights.length; k++) {
      const dur = Math.max(8, weights[k] * (roundTimerSec > 0 ? scale : 1));
      entries.push({
        strokeIdx: startIdx + k,
        startMs: cursor,
        endMs: cursor + dur,
      });
      cursor += dur;
    }

    timelines.push({ startIdx, endIdx, totalMs: cursor, entries });
    if (cursor > maxMs) maxMs = cursor;
  }

  return { timelines, maxMs };
}

export default function App() {
  const t = COPY;
  const [page, setPage] = useState<AppPage>('studio');

  const [rawStrokes, setRawStrokes] = useState<Stroke[]>([]);
  const [rawColors, setRawColors] = useState<string[] | undefined>(undefined);

  const [nativeStatus, setNativeStatus] = useState(() => readNativeStatus());
  const [bounds, setBounds] = useState<CanvasBoxBounds>(() =>
    nativeStatus.nativeAndroid ? nativeStatus.bounds : WEPLAY_DEFAULT_BOUNDS
  );
  const [speedMode, setSpeedMode] = useState<number>(() =>
    nativeStatus.nativeAndroid ? nativeStatus.speedMode : 2
  );
  const [roundTimerSec, setRoundTimerSec] = useState<number>(() =>
    nativeStatus.nativeAndroid && typeof nativeStatus.roundTimerSec === 'number'
      ? nativeStatus.roundTimerSec
      : 10
  );
  // Single-Touch (1 Line) by default so WePlay accepts every stroke cleanly
  const [parallelLines, setParallelLines] = useState<1 | 2 | 3>(() =>
    nativeStatus.nativeAndroid ? clampLines(nativeStatus.parallelLines) : 1
  );

  const [penColor, setPenColor] = useState<string>('#0F172A');
  const [multiColorEnabled, setMultiColorEnabled] = useState<boolean>(false);
  const [hudScale, setHudScale] = useState<FloatingScale>('md');
  const [hudOpacity, setHudOpacity] = useState<number>(95);
  const [hudCompact, setHudCompact] = useState<boolean>(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [progressStroke, setProgressStroke] = useState<number>(0);
  const [progressPointRatio, setProgressPointRatio] = useState<number>(0);
  const [laneStates, setLaneStates] = useState<PreviewLaneState[] | undefined>(undefined);

  const rafRef = useRef<number | null>(null);
  const elapsedMsRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);

  useEffect(() => {
    const unsub = subscribeNativeStatus((next) => {
      setNativeStatus(next);
      if (next.bounds?.width) setBounds(next.bounds);
    });
    return unsub;
  }, []);

  // Preview & Android overlay share one welded, timer-matched compaction pass (10s -> 640 1-line HD strokes)
  const compacted = useMemo(
    () =>
      compactStrokesForTargetTime(
        rawStrokes,
        rawColors,
        roundTimerSec,
        parallelLines,
        roundTimerSec > 0
      ),
    [rawStrokes, rawColors, roundTimerSec, parallelLines]
  );

  const previewStrokes = compacted.strokes;
  const previewColors = compacted.colors;
  const androidStrokes = compacted.strokes;

  const { timelines, maxMs } = useMemo(
    () => buildLaneTimelines(previewStrokes, parallelLines, roundTimerSec, speedMode),
    [previewStrokes, parallelLines, roundTimerSec, speedMode]
  );

  const stopPreview = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    elapsedMsRef.current = 0;
    lastFrameTimeRef.current = 0;
    setIsPlaying(false);
    setIsPaused(false);
    setProgressStroke(0);
    setProgressPointRatio(0);
    setLaneStates(undefined);
  }, []);

  const handleUpdateStrokes = useCallback(
    (nextStrokes: Stroke[], nextColors?: string[]) => {
      stopPreview();
      setRawStrokes(nextStrokes);
      setRawColors(nextColors);
    },
    [stopPreview]
  );

  useEffect(() => {
    stopPreview();
  }, [roundTimerSec, parallelLines, stopPreview]);

  useEffect(() => {
    if (!isPlaying || isPaused || timelines.length === 0) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    lastFrameTimeRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - lastFrameTimeRef.current));
      lastFrameTimeRef.current = now;
      elapsedMsRef.current += dt;
      const curMs = elapsedMsRef.current;

      const nextLaneStates: PreviewLaneState[] = [];
      let totalCompleted = 0;
      let firstActiveRatio = 0;

      for (let l = 0; l < timelines.length; l++) {
        const lane = timelines[l];
        if (curMs >= lane.totalMs) {
          nextLaneStates.push({
            startIdx: lane.startIdx,
            endIdx: lane.endIdx,
            completedEnd: lane.endIdx,
            activeIdx: lane.endIdx,
            pointRatio: 1,
          });
          totalCompleted += lane.endIdx - lane.startIdx;
          continue;
        }

        // Binary search active entry in this lane
        let lo = 0;
        let hi = lane.entries.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (lane.entries[mid].endMs <= curMs) {
            lo = mid + 1;
          } else {
            hi = mid;
          }
        }
        const entry = lane.entries[lo];
        const ratio = Math.max(
          0,
          Math.min(1, (curMs - entry.startMs) / Math.max(1, entry.endMs - entry.startMs))
        );
        const completedEnd = entry.strokeIdx;
        totalCompleted += Math.max(0, completedEnd - lane.startIdx);
        if (l === 0) firstActiveRatio = ratio;

        nextLaneStates.push({
          startIdx: lane.startIdx,
          endIdx: lane.endIdx,
          completedEnd,
          activeIdx: entry.strokeIdx,
          pointRatio: ratio,
        });
      }

      setLaneStates(nextLaneStates);
      setProgressStroke(totalCompleted);
      setProgressPointRatio(firstActiveRatio);

      if (curMs >= maxMs) {
        setIsPlaying(false);
        setIsPaused(false);
        setLaneStates(undefined);
        setProgressStroke(previewStrokes.length);
        setProgressPointRatio(1);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, isPaused, timelines, maxMs, previewStrokes.length]);

  const handlePlayPause = useCallback(() => {
    if (previewStrokes.length === 0) return;
    if (!isPlaying) {
      elapsedMsRef.current = 0;
      setProgressStroke(0);
      setProgressPointRatio(0);
      setLaneStates(undefined);
      setIsPaused(false);
      setIsPlaying(true);
    } else {
      setIsPaused((prev) => !prev);
    }
  }, [isPlaying, previewStrokes.length]);

  const handlePrimaryHeaderAction = () => {
    if (nativeStatus.nativeAndroid) {
      const ok = pushJobAndStartOverlay(
        androidStrokes,
        bounds,
        speedMode,
        roundTimerSec,
        { scale: hudScale, opacity: hudOpacity, compact: hudCompact },
        parallelLines
      );
      if (ok) {
        setNativeStatus(readNativeStatus());
        return;
      }
    }
    if (page !== 'studio') {
      setPage('studio');
    }
    handlePlayPause();
  };

  const handleCycleSpeed = () => {
    if (roundTimerSec === 5) {
      setRoundTimerSec(8);
    } else if (roundTimerSec === 8) {
      setRoundTimerSec(10);
    } else if (roundTimerSec === 10) {
      setRoundTimerSec(0);
      setSpeedMode(2);
    } else if (roundTimerSec > 0) {
      setRoundTimerSec(5);
    } else {
      setSpeedMode((prev) => (prev === 2 ? 1 : prev === 1 ? 0 : 2));
    }
  };

  const syncHudToAndroid = (
    scale: FloatingScale,
    opacity: number,
    compact: boolean
  ) => {
    if (nativeStatus.nativeAndroid) {
      pushOverlayConfigToAndroid(scale, opacity, compact);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Clean Single-Row Studio Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
                {t.brand}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Quick <=10s Speed Presets + Single-Touch Line Toggle */}
            <div className="hidden md:flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
              {([5, 8, 10] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setRoundTimerSec(sec)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    roundTimerSec === sec
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sec}s
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setParallelLines((prev) => (prev === 1 ? 2 : prev === 2 ? 3 : 1))
                }
                title="Touch finger mode (1L recommended for WePlay)"
                className="px-2.5 py-1 rounded-md text-xs font-bold bg-white text-[#2563EB] border border-slate-200 hover:bg-blue-50 cursor-pointer"
              >
                {parallelLines}L
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              disabled={previewStrokes.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {nativeStatus.nativeAndroid ? (
                <>
                  <Rocket className="w-4 h-4" />
                  <span>{t.ctaLaunchOverlay}</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>{t.testPreview}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Clean 2-Tab Navigation */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage('studio')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              page === 'studio'
                ? 'bg-slate-100 text-[#2563EB]'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{t.navStudio}</span>
          </button>
          <button
            type="button"
            onClick={() => setPage('android')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              page === 'android'
                ? 'bg-slate-100 text-[#2563EB]'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>{t.navAndroid}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {page === 'studio' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Live Output Viewport (Top on Mobile, Right Column on Desktop) */}
            <div className="lg:col-span-5 lg:order-2 lg:sticky lg:top-28 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <CalibrationPhonePreview
                strokes={previewStrokes}
                strokeColors={previewColors}
                multiColorEnabled={multiColorEnabled}
                roundTimerSec={roundTimerSec}
                parallelLines={parallelLines}
                laneStates={laneStates}
                isPlaying={isPlaying}
                isPaused={isPaused}
                progressStroke={progressStroke}
                progressPointRatio={progressPointRatio}
                penColor={penColor}
                speedMode={speedMode}
                hudScale={hudScale}
                onChangeHudScale={(s) => {
                  setHudScale(s);
                  syncHudToAndroid(s, hudOpacity, hudCompact);
                }}
                hudOpacity={hudOpacity}
                hudCompact={hudCompact}
                onChangeHudCompact={(c) => {
                  setHudCompact(c);
                  syncHudToAndroid(hudScale, hudOpacity, c);
                }}
                onCycleSpeed={handleCycleSpeed}
                onPlayPause={handlePlayPause}
                onStop={stopPreview}
              />
            </div>

            {/* Drawing Studio Builder & Toolbox (Left Column on Desktop) */}
            <div className="lg:col-span-7 lg:order-1">
              <DrawingBuilderPanel
                strokes={previewStrokes}
                strokeColors={previewColors}
                onUpdateStrokes={handleUpdateStrokes}
                speedMode={speedMode}
                penColor={penColor}
                onChangePenColor={setPenColor}
                multiColorEnabled={multiColorEnabled}
                onToggleMultiColor={setMultiColorEnabled}
                roundTimerSec={roundTimerSec}
                onChangeRoundTimer={setRoundTimerSec}
                parallelLines={parallelLines}
                onChangeParallelLines={setParallelLines}
                hudScale={hudScale}
                onChangeHudScale={(s) => {
                  setHudScale(s);
                  syncHudToAndroid(s, hudOpacity, hudCompact);
                }}
                hudOpacity={hudOpacity}
                onChangeHudOpacity={(o) => {
                  setHudOpacity(o);
                  syncHudToAndroid(hudScale, o, hudCompact);
                }}
                hudCompact={hudCompact}
                onChangeHudCompact={(c) => {
                  setHudCompact(c);
                  syncHudToAndroid(hudScale, hudOpacity, c);
                }}
              />
            </div>
          </div>
        ) : (
          <AndroidOverlayPanel
            strokes={androidStrokes}
            bounds={bounds}
            speedMode={speedMode}
            roundTimerSec={roundTimerSec}
            parallelLines={parallelLines}
            overlayConfig={{ scale: hudScale, opacity: hudOpacity, compact: hudCompact }}
          />
        )}
      </main>
    </div>
  );
}
