import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type { Stroke } from '../lib/strokeVectorizer';
import type { FloatingScale } from './FeatureToolboxPanel';
import { COPY } from '../lib/i18n';
import { BrandMark } from './BrandMark';

export interface PreviewLaneState {
  startIdx: number;
  endIdx: number;
  completedEnd: number;
  activeIdx: number;
  pointRatio: number;
}

interface CalibrationPhonePreviewProps {
  strokes: Stroke[];
  strokeColors?: string[];
  multiColorEnabled: boolean;
  roundTimerSec: number;
  parallelLines?: 1 | 2 | 3;
  laneStates?: PreviewLaneState[];
  isPlaying: boolean;
  isPaused: boolean;
  progressStroke: number;
  progressPointRatio: number;
  penColor: string;
  speedMode: number;
  hudScale: FloatingScale;
  onChangeHudScale: (scale: FloatingScale) => void;
  hudOpacity: number;
  hudCompact: boolean;
  onChangeHudCompact: (compact: boolean) => void;
  onCycleSpeed: () => void;
  onPlayPause: () => void;
  onStop: () => void;
}

function drawSmoothStrokePath(
  ctx: CanvasRenderingContext2D,
  s: Stroke,
  size: number,
  maxPoints?: number,
  interpPoint?: [number, number] | null
) {
  const limit = maxPoints !== undefined ? Math.min(s.length, maxPoints) : s.length;
  if (limit < 1) return;

  ctx.beginPath();
  ctx.moveTo(s[0][0] * size, s[0][1] * size);

  if (limit === 2 && !interpPoint) {
    ctx.lineTo(s[1][0] * size, s[1][1] * size);
  } else {
    for (let i = 1; i < limit - 1; i++) {
      const cx = s[i][0] * size;
      const cy = s[i][1] * size;
      const nx = s[i + 1][0] * size;
      const ny = s[i + 1][1] * size;
      ctx.quadraticCurveTo(cx, cy, (cx + nx) * 0.5, (cy + ny) * 0.5);
    }
    if (limit >= 2) {
      const last = s[limit - 1];
      ctx.lineTo(last[0] * size, last[1] * size);
    }
    if (interpPoint) {
      ctx.lineTo(interpPoint[0] * size, interpPoint[1] * size);
    }
  }
  ctx.stroke();
}

const LANE_CURSOR_COLORS = ['#2563EB', '#16A34A', '#D97706'] as const;

export const CalibrationPhonePreview: React.FC<CalibrationPhonePreviewProps> = ({
  strokes,
  strokeColors,
  multiColorEnabled,
  roundTimerSec,
  parallelLines = 1,
  laneStates,
  isPlaying,
  isPaused,
  progressStroke,
  progressPointRatio,
  penColor,
  speedMode,
  hudScale,
  onChangeHudScale,
  hudOpacity,
  hudCompact,
  onChangeHudCompact,
  onCycleSpeed,
  onPlayPause,
  onStop,
}) => {
  const t = COPY;
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ghostBufferRef = useRef<HTMLCanvasElement | null>(null);
  const completedBufferRef = useRef<HTMLCanvasElement | null>(null);
  const drawnLaneEndsRef = useRef<number[]>([]);
  const drawnFullRef = useRef<boolean>(false);

  // Adjustable floating Start/Stop on-screen widget state (movable anywhere over canvas)
  const [hudPos, setHudPos] = useState<{ x: number; y: number }>({ x: 14, y: 14 });
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const handleUploadScreenshot = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCustomBgUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
  };

  // Pre-render ghost guide canvas only when strokes change
  useEffect(() => {
    const size = 1080;
    if (!ghostBufferRef.current) {
      ghostBufferRef.current = document.createElement('canvas');
      ghostBufferRef.current.width = size;
      ghostBufferRef.current.height = size;
    }
    if (!completedBufferRef.current) {
      completedBufferRef.current = document.createElement('canvas');
      completedBufferRef.current.width = size;
      completedBufferRef.current.height = size;
    }

    const gCtx = ghostBufferRef.current.getContext('2d');
    if (gCtx) {
      gCtx.clearRect(0, 0, size, size);
      gCtx.strokeStyle = 'rgba(100, 116, 139, 0.14)';
      gCtx.lineWidth = 0.9;
      gCtx.lineCap = 'round';
      gCtx.lineJoin = 'round';
      gCtx.setLineDash([5, 5]);
      for (let i = 0; i < strokes.length; i++) {
        if (strokes[i].length >= 2) {
          drawSmoothStrokePath(gCtx, strokes[i], size);
        }
      }
      gCtx.setLineDash([]);
    }

    const cCtx = completedBufferRef.current.getContext('2d');
    if (cCtx) {
      cCtx.clearRect(0, 0, size, size);
    }
    drawnLaneEndsRef.current = [];
    drawnFullRef.current = false;
  }, [strokes]);

  useEffect(() => {
    const buf = completedBufferRef.current;
    if (!buf) return;
    const cCtx = buf.getContext('2d');
    if (cCtx) {
      cCtx.clearRect(0, 0, buf.width, buf.height);
    }
    drawnLaneEndsRef.current = [];
    drawnFullRef.current = false;
  }, [penColor, isPlaying, multiColorEnabled, strokeColors, parallelLines]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ghostBuf = ghostBufferRef.current;
    const compBuf = completedBufferRef.current;
    if (!canvas || !ghostBuf || !compBuf) return;

    const ctx = canvas.getContext('2d');
    const cCtx = compBuf.getContext('2d');
    if (!ctx || !cCtx) return;

    const size = canvas.width;
    const adaptiveWidth =
      strokes.length > 2800 ? 1.75 : strokes.length > 1600 ? 2.0 : strokes.length > 700 ? 2.25 : 2.6;

    cCtx.lineWidth = adaptiveWidth;
    cCtx.lineCap = 'round';
    cCtx.lineJoin = 'round';

    if (!isPlaying) {
      drawnLaneEndsRef.current = [];
      if (!drawnFullRef.current) {
        cCtx.clearRect(0, 0, size, size);
        for (let i = 0; i < strokes.length; i++) {
          if (strokes[i].length >= 2) {
            cCtx.strokeStyle =
              multiColorEnabled && strokeColors?.[i] ? strokeColors[i] : penColor;
            drawSmoothStrokePath(cCtx, strokes[i], size);
          }
        }
        drawnFullRef.current = true;
      }
    } else if (laneStates && laneStates.length > 0) {
      drawnFullRef.current = false;
      let needsReset = drawnLaneEndsRef.current.length !== laneStates.length;
      if (!needsReset) {
        for (let l = 0; l < laneStates.length; l++) {
          const prevEnd = drawnLaneEndsRef.current[l] ?? laneStates[l].startIdx;
          const targetEnd = Math.min(
            laneStates[l].endIdx,
            Math.max(laneStates[l].startIdx, laneStates[l].completedEnd)
          );
          if (targetEnd < prevEnd) {
            needsReset = true;
            break;
          }
        }
      }
      if (needsReset) {
        cCtx.clearRect(0, 0, size, size);
        drawnLaneEndsRef.current = laneStates.map((l) => l.startIdx);
      }
      for (let l = 0; l < laneStates.length; l++) {
        const lane = laneStates[l];
        const prevEnd = drawnLaneEndsRef.current[l] ?? lane.startIdx;
        const targetEnd = Math.min(lane.endIdx, Math.max(lane.startIdx, lane.completedEnd));
        if (targetEnd > prevEnd) {
          for (let i = prevEnd; i < targetEnd; i++) {
            if (strokes[i] && strokes[i].length >= 2) {
              cCtx.strokeStyle =
                multiColorEnabled && strokeColors?.[i] ? strokeColors[i] : penColor;
              drawSmoothStrokePath(cCtx, strokes[i], size);
            }
          }
          drawnLaneEndsRef.current[l] = targetEnd;
        }
      }
    } else {
      drawnFullRef.current = false;
      const targetLimit = Math.min(strokes.length, progressStroke);
      const prevEnd = drawnLaneEndsRef.current[0] ?? 0;
      if (targetLimit < prevEnd) {
        cCtx.clearRect(0, 0, size, size);
        drawnLaneEndsRef.current = [0];
      }
      const curPrev = drawnLaneEndsRef.current[0] ?? 0;
      if (targetLimit > curPrev) {
        for (let i = curPrev; i < targetLimit; i++) {
          if (strokes[i].length >= 2) {
            cCtx.strokeStyle =
              multiColorEnabled && strokeColors?.[i] ? strokeColors[i] : penColor;
            drawSmoothStrokePath(cCtx, strokes[i], size);
          }
        }
        drawnLaneEndsRef.current[0] = targetLimit;
      }
    }

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(ghostBuf, 0, 0, size, size);
    ctx.drawImage(compBuf, 0, 0, size, size);

    const drawActiveCursor = (strokeIdx: number, pointRatio: number, laneIdx: number) => {
      if (strokeIdx >= strokes.length) return;
      const cur = strokes[strokeIdx];
      if (!cur || cur.length < 2) return;
      const totalSegs = cur.length - 1;
      const exactSeg = Math.max(0, Math.min(totalSegs, pointRatio * totalSegs));
      const fullPts = Math.floor(exactSeg);
      const frac = exactSeg - fullPts;
      let activePt: [number, number];
      let interp: [number, number] | null = null;

      if (fullPts < totalSegs) {
        const a = cur[fullPts];
        const b = cur[fullPts + 1];
        interp = [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
        activePt = interp;
      } else {
        activePt = cur[cur.length - 1];
      }

      const activeStrokeColor =
        multiColorEnabled && strokeColors?.[strokeIdx] ? strokeColors[strokeIdx] : penColor;

      ctx.strokeStyle = activeStrokeColor;
      ctx.lineWidth = adaptiveWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawSmoothStrokePath(ctx, cur, size, fullPts + 1, interp);

      ctx.beginPath();
      ctx.arc(activePt[0] * size, activePt[1] * size, 8.5, 0, Math.PI * 2);
      ctx.fillStyle =
        laneStates && laneStates.length > 1
          ? LANE_CURSOR_COLORS[laneIdx % LANE_CURSOR_COLORS.length]
          : activeStrokeColor === '#0F172A'
            ? '#2563EB'
            : activeStrokeColor;
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
    };

    if (isPlaying) {
      if (laneStates && laneStates.length > 0) {
        for (let l = 0; l < laneStates.length; l++) {
          const lane = laneStates[l];
          if (lane.activeIdx < lane.endIdx) {
            drawActiveCursor(lane.activeIdx, lane.pointRatio, l);
          }
        }
      } else if (progressStroke < strokes.length) {
        drawActiveCursor(progressStroke, progressPointRatio, 0);
      }
    }
  }, [
    strokes,
    strokeColors,
    multiColorEnabled,
    isPlaying,
    laneStates,
    progressStroke,
    progressPointRatio,
    penColor,
    parallelLines,
  ]);

  const handleHudPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button[data-no-drag="true"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: hudPos.x,
      origY: hudPos.y,
    };
  };

  const handleHudPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    const stage = stageRef.current;
    if (!d || !d.active || !stage) return;

    const dx = e.clientX - d.startClientX;
    const dy = e.clientY - d.startClientY;
    if (Math.hypot(dx, dy) > 4) {
      d.moved = true;
    }

    const maxX = Math.max(8, stage.clientWidth - e.currentTarget.offsetWidth - 8);
    const maxY = Math.max(8, stage.clientHeight - e.currentTarget.offsetHeight - 8);
    setHudPos({
      x: Math.max(8, Math.min(maxX, d.origX + dx)),
      y: Math.max(8, Math.min(maxY, d.origY + dy)),
    });
  };

  const handleHudPointerUp = () => {
    if (dragStateRef.current) {
      dragStateRef.current.active = false;
    }
  };

  const handleFloatingIconAction = () => {
    if (dragStateRef.current?.moved) return;
    if (isPlaying) {
      onStop();
    } else {
      onPlayPause();
    }
  };

  const speedLabel = speedMode === 2 ? t.speedFast : speedMode === 1 ? t.speedMed : t.speedSlow;
  const badgeScaleClass =
    hudScale === 'sm' ? 'scale-90' : hudScale === 'lg' ? 'scale-110' : 'scale-100';

  let completedTotal = 0;
  if (isPlaying && laneStates && laneStates.length > 0) {
    for (const lane of laneStates) {
      completedTotal += Math.max(0, Math.min(lane.endIdx, lane.completedEnd) - lane.startIdx);
    }
  } else {
    completedTotal = Math.min(progressStroke, strokes.length);
  }
  const progressPct =
    strokes.length > 0 ? Math.round((completedTotal / strokes.length) * 100) : 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">{t.previewTitle}</h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] text-[11px] font-semibold">
              <Clock className="w-3 h-3" />
              <span>
                {parallelLines}L · {roundTimerSec > 0 ? `${roundTimerSec}s` : speedLabel}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-500">{t.previewHint}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={bgInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadScreenshot}
            className="hidden"
          />
          {customBgUrl ? (
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(customBgUrl);
                setCustomBgUrl(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t.clearBg}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => bgInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t.testBg}</span>
            </button>
          )}
        </div>
      </div>

      {/* Hardware-accelerated 60fps Canvas + Movable On-Screen Start/Stop Widget */}
      <div
        ref={stageRef}
        className="relative w-full aspect-square rounded-xl border border-slate-300 bg-white overflow-hidden select-none"
      >
        {/* Subtle Drafting Corner Crosshairs */}
        <span className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#2563EB]/60" />
        <span className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#2563EB]/60" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#2563EB]/60" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#2563EB]/60" />

        {customBgUrl && (
          <img
            src={customBgUrl}
            alt="Custom canvas backdrop"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-contain opacity-30 pointer-events-none"
          />
        )}

        <canvas
          ref={canvasRef}
          width={1080}
          height={1080}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Adjustable On-Screen Floating Start/Stop Controller (Draggable Anywhere) */}
        <div
          onPointerDown={handleHudPointerDown}
          onPointerMove={handleHudPointerMove}
          onPointerUp={handleHudPointerUp}
          style={{
            transform: `translate3d(${hudPos.x}px, ${hudPos.y}px, 0)`,
            opacity: Math.max(0.4, Math.min(1, hudOpacity / 100)),
          }}
          className={`absolute top-0 left-0 z-10 origin-top-left transition-transform duration-75 touch-none cursor-grab active:cursor-grabbing ${badgeScaleClass}`}
        >
          {hudCompact ? (
            <div className="flex items-center gap-1 rounded-xl bg-[#0F172A]/95 border border-slate-700 p-1 shadow-lg">
              <button
                type="button"
                onClick={handleFloatingIconAction}
                disabled={strokes.length === 0}
                title={isPlaying ? 'Stop Drawing Immediately' : 'Start Drawing'}
                className={`flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  isPlaying
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                }`}
              >
                <BrandMark className="w-5 h-5 shrink-0" />
                {isPlaying ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop {progressPct}%</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>Start</span>
                  </>
                )}
              </button>
              <button
                type="button"
                data-no-drag="true"
                onClick={() => onChangeHudCompact(false)}
                title="Expand floating toolbar"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 rounded-xl bg-[#0F172A]/95 border border-slate-700 p-2 shadow-lg min-w-[208px]">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <GripHorizontal className="w-3.5 h-3.5 text-slate-400" />
                  <BrandMark className="w-4 h-4" />
                  <span>{isPlaying ? `CZ ${progressPct}%` : 'CZ Control'}</span>
                </div>
                <div className="flex items-center gap-1">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      data-no-drag="true"
                      onClick={() => onChangeHudScale(sz)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase cursor-pointer ${
                        hudScale === sz
                          ? 'bg-[#2563EB] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                  <button
                    type="button"
                    data-no-drag="true"
                    onClick={() => onChangeHudCompact(true)}
                    title="Collapse to icon"
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Minimize2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-no-drag="true"
                  onClick={onPlayPause}
                  disabled={strokes.length === 0}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  {isPlaying && !isPaused ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>{t.ctaPause}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span>{isPlaying && isPaused ? t.ctaResume : 'Start'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  data-no-drag="true"
                  onClick={onStop}
                  disabled={!isPlaying}
                  className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Preview Playback Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPlayPause}
          disabled={strokes.length === 0}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          {isPlaying && !isPaused ? (
            <>
              <Pause className="w-3.5 h-3.5" />
              <span>{t.ctaPause}</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>{t.testPreview}</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={onStop}
          disabled={!isPlaying}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
          <span>{t.ctaStop}</span>
        </button>
        <button
          type="button"
          onClick={onCycleSpeed}
          className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
        >
          {parallelLines}L · {roundTimerSec > 0 ? `${roundTimerSec}s` : speedLabel}
        </button>
      </div>
    </div>
  );
};
