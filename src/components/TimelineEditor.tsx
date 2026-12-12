import React from 'react';
import { ArrowLeft, ArrowRight, RotateCcw, Trash2 } from 'lucide-react';
import { computeTimelineBounds, getSegmentDurationOut } from '../lib/videoCompositor';
import type { StudioCopy } from '../lib/studioCopy';
import type {
  CaptionPosition,
  ColorGrade,
  SourceClip,
  SpeedProfile,
  TimelineSegment,
  TransitionType,
  VisualEffect,
} from '../types/video';

interface TimelineEditorProps {
  copy: StudioCopy;
  clips: SourceClip[];
  segments: TimelineSegment[];
  selectedSegmentId: string | null;
  onSelectSegment: (id: string) => void;
  onUpdateSegment: (id: string, patch: Partial<TimelineSegment>) => void;
  onMoveSegment: (id: string, direction: -1 | 1) => void;
  onRemoveSegment: (id: string) => void;
  onRestoreAll: () => void;
}

const TRANSITIONS: Array<{ value: TransitionType; label: string }> = [
  { value: 'lightLeak', label: 'Golden Light Leak' },
  { value: 'smoothBlur', label: 'Silky Blur Dissolve' },
  { value: 'crossfade', label: 'Smooth Crossfade' },
  { value: 'dipBlack', label: 'Dip to Black' },
  { value: 'zoomIn', label: 'Smooth Zoom' },
  { value: 'slideLeft', label: 'Slide Flow' },
  { value: 'flash', label: 'Soft Flash' },
  { value: 'hardCut', label: 'Direct Cut' },
];

const GRADES: Array<{ value: ColorGrade; label: string }> = [
  { value: 'wedding-gold', label: 'Wedding Gold (Natural Skin)' },
  { value: 'cinematic', label: 'Cinematic Film' },
  { value: 'warm', label: 'Warm Sunset' },
  { value: 'vibrant', label: 'Vibrant Festive' },
  { value: 'cool', label: 'Cool Evening' },
  { value: 'noir', label: 'Classic B&W' },
  { value: 'natural', label: 'Natural Original' },
];

const EFFECTS: Array<{ value: VisualEffect; label: string }> = [
  { value: 'film-glow', label: 'Warm Film Glow' },
  { value: 'golden-bokeh', label: 'Golden Bokeh Lights' },
  { value: 'rose-petals', label: 'Floating Rose Petals' },
  { value: 'sparkle-mist', label: 'Walima Sparkle Mist' },
  { value: 'none', label: 'No Overlay Effect' },
];

const SPEEDS = [0.65, 0.75, 0.85, 1.0, 1.25, 1.5];

const SPEED_PROFILES: Array<{ value: SpeedProfile; label: string }> = [
  { value: 'slow-mo-drop', label: 'Slow-Mo Drop (Hero)' },
  { value: 'ramp-in', label: 'Slow-to-Fast Ramp' },
  { value: 'beat-pulse', label: 'Beat Pulse' },
  { value: 'constant', label: 'Steady Pace' },
];

export const TimelineEditor: React.FC<TimelineEditorProps> = ({
  copy,
  clips,
  segments,
  selectedSegmentId,
  onSelectSegment,
  onUpdateSegment,
  onMoveSegment,
  onRemoveSegment,
  onRestoreAll,
}) => {
  const clipMap = new Map(clips.map((c) => [c.id, c]));
  const { items, totalDuration } = computeTimelineBounds(segments);
  const selectedSeg =
    segments.find((s) => s.id === selectedSegmentId) || segments[0] || null;
  const selectedIdx = selectedSeg
    ? segments.findIndex((s) => s.id === selectedSeg.id)
    : -1;
  const selectedSource = selectedSeg
    ? clipMap.get(selectedSeg.sourceClipId)
    : undefined;

  return (
    <section
      id="timeline"
      className="rounded-xl border border-white/10 bg-[#131722] p-5 flex flex-col gap-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-lg font-semibold text-white">
            {copy.timelineHeading}
          </h2>
          {segments.length > 0 && (
            <span className="text-xs text-slate-400 font-mono-tabular">
              {segments.length} {copy.clipsLabel} · {totalDuration.toFixed(1)}s
            </span>
          )}
        </div>

        {clips.length > 0 && segments.length < clips.length && (
          <button
            type="button"
            onClick={onRestoreAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-[#1B202C] hover:bg-[#242A3A] text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{copy.restoreAll}</span>
          </button>
        )}
      </div>

      {segments.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/10 bg-[#0E1119] py-8 px-4 text-center text-sm text-slate-400">
          {copy.timelineEmpty}
        </div>
      ) : (
        <>
          {/* Proportional Visual Sequence Strip */}
          <div className="flex items-stretch gap-2 overflow-x-auto pb-2 scrollbar-thin">
            {items.map((item, idx) => {
              const seg = item.segment;
              const src = clipMap.get(seg.sourceClipId);
              const isSelected = selectedSeg?.id === seg.id;
              const widthPx = Math.max(136, Math.round(item.durationOut * 48));
              const thumb = src?.keyframes[1] || src?.keyframes[0];

              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => onSelectSegment(seg.id)}
                  style={{ minWidth: `${widthPx}px`, maxWidth: `${Math.max(widthPx, 250)}px` }}
                  className={`group relative flex flex-col justify-between rounded-lg border overflow-hidden text-left transition-colors cursor-pointer shrink-0 ${
                    isSelected
                      ? 'border-[#3B82F6] bg-[#1A2438]'
                      : 'border-white/10 bg-[#181D2A] hover:border-white/25'
                  }`}
                >
                  <div className="relative h-20 w-full bg-black overflow-hidden">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={src?.name || `Clip ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                      />
                    ) : (
                      <div className="w-full h-full bg-slate-800" />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/85 to-transparent" />
                    <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-white">
                      <span className="truncate font-medium">
                        {idx + 1}. {src?.name || 'Clip'}
                      </span>
                      <span className="shrink-0 text-slate-200">
                        {getSegmentDurationOut(seg).toFixed(1)}s
                      </span>
                    </div>
                  </div>

                  <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="truncate">
                      {seg.speed}x · {seg.speedProfile || 'constant'} ·{' '}
                      {seg.visualEffect !== 'none' ? seg.visualEffect : seg.transitionIn}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Segment Inspector */}
          {selectedSeg && selectedSource && (
            <div className="border-t border-white/10 pt-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-semibold text-white truncate">
                    {copy.inspectorHeading} — {selectedIdx + 1}. {selectedSource.name}
                  </h3>
                  {selectedSeg.directorNote && (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {selectedSeg.directorNote}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={selectedIdx <= 0}
                    onClick={() => onMoveSegment(selectedSeg.id, -1)}
                    className="h-9 px-3 rounded-lg border border-white/10 bg-[#1B202C] hover:bg-[#242A3A] disabled:opacity-35 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{copy.moveLeft}</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedIdx >= segments.length - 1}
                    onClick={() => onMoveSegment(selectedSeg.id, 1)}
                    className="h-9 px-3 rounded-lg border border-white/10 bg-[#1B202C] hover:bg-[#242A3A] disabled:opacity-35 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>{copy.moveRight}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSegment(selectedSeg.id)}
                    className="h-9 px-3 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{copy.removeSeg}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Trim Start */}
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>{copy.trimStart}</span>
                    <span className="font-mono-tabular text-slate-400">
                      {selectedSeg.trimStart.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, selectedSeg.trimEnd - 0.6)}
                    step={0.1}
                    value={selectedSeg.trimStart}
                    onChange={(e) =>
                      onUpdateSegment(selectedSeg.id, {
                        trimStart: Number(e.target.value),
                      })
                    }
                    className="accent-[#3B82F6] cursor-pointer"
                  />
                </label>

                {/* Trim End */}
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>{copy.trimEnd}</span>
                    <span className="font-mono-tabular text-slate-400">
                      {selectedSeg.trimEnd.toFixed(1)}s / {selectedSource.duration.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.min(selectedSource.duration, selectedSeg.trimStart + 0.6)}
                    max={selectedSource.duration}
                    step={0.1}
                    value={selectedSeg.trimEnd}
                    onChange={(e) =>
                      onUpdateSegment(selectedSeg.id, {
                        trimEnd: Number(e.target.value),
                      })
                    }
                    className="accent-[#3B82F6] cursor-pointer"
                  />
                </label>

                {/* Speed */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs text-slate-300">{copy.speed}</span>
                  <select
                    value={selectedSeg.speed}
                    onChange={(e) =>
                      onUpdateSegment(selectedSeg.id, { speed: Number(e.target.value) })
                    }
                    className="h-9 px-3 rounded-lg bg-[#0E1119] border border-white/10 text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    {SPEEDS.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}x
                      </option>
                    ))}
                  </select>
                </label>

                {/* Speed Ramp Profile */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs text-slate-300">{copy.speedProfile}</span>
                  <select
                    value={selectedSeg.speedProfile || 'constant'}
                    onChange={(e) =>
                      onUpdateSegment(selectedSeg.id, {
                        speedProfile: e.target.value as SpeedProfile,
                      })
                    }
                    className="h-9 px-3 rounded-lg bg-[#0E1119] border border-white/10 text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    {SPEED_PROFILES.map((sp) => (
                      <option key={sp.value} value={sp.value}>
                        {sp.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Transition */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs text-slate-300">{copy.transition}</span>
                  <select
                    value={selectedSeg.transitionIn}
                    onChange={(e) => {
                      const val = e.target.value as TransitionType;
                      onUpdateSegment(selectedSeg.id, {
                        transitionIn: val,
                        transitionDuration: val === 'hardCut' ? 0 : 0.6,
                      });
                    }}
                    className="h-9 px-3 rounded-lg bg-[#0E1119] border border-white/10 text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    {TRANSITIONS.map((tr) => (
                      <option key={tr.value} value={tr.value}>
                        {tr.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Color Grade */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs text-slate-300">{copy.colorGrade}</span>
                  <select
                    value={selectedSeg.colorGrade}
                    onChange={(e) =>
                      onUpdateSegment(selectedSeg.id, {
                        colorGrade: e.target.value as ColorGrade,
                      })
                    }
                    className="h-9 px-3 rounded-lg bg-[#0E1119] border border-white/10 text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    {GRADES.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Realistic Visual Effect */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs text-slate-300">{copy.visualEffect}</span>
                  <select
                    value={selectedSeg.visualEffect}
                    onChange={(e) =>
                      onUpdateSegment(selectedSeg.id, {
                        visualEffect: e.target.value as VisualEffect,
                      })
                    }
                    className="h-9 px-3 rounded-lg bg-[#0E1119] border border-white/10 text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    {EFFECTS.map((fx) => (
                      <option key={fx.value} value={fx.value}>
                        {fx.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Caption Text */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs text-slate-300">{copy.captionText}</span>
                  <input
                    type="text"
                    value={selectedSeg.caption}
                    maxLength={60}
                    placeholder={copy.captionPlaceholder}
                    onChange={(e) =>
                      onUpdateSegment(selectedSeg.id, { caption: e.target.value })
                    }
                    className="h-9 px-3 rounded-lg bg-[#0E1119] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
                  />
                </label>

                {/* Caption Position & Clip Audio */}
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs text-slate-300">{copy.captionPos}</span>
                    <select
                      value={selectedSeg.captionPosition}
                      onChange={(e) =>
                        onUpdateSegment(selectedSeg.id, {
                          captionPosition: e.target.value as CaptionPosition,
                        })
                      }
                      className="h-9 px-2.5 rounded-lg bg-[#0E1119] border border-white/10 text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                    >
                      <option value="top">Top</option>
                      <option value="center">Center</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>{copy.clipVolume}</span>
                      <span className="font-mono-tabular text-slate-400">
                        {Math.round(selectedSeg.volume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedSeg.volume}
                      onChange={(e) =>
                        onUpdateSegment(selectedSeg.id, {
                          volume: Number(e.target.value),
                        })
                      }
                      className="accent-[#3B82F6] cursor-pointer mt-2"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
