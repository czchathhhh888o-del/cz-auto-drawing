import React, { useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Clock,
  Contrast,
  Crop,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Layers,
  Palette,
  RotateCw,
  Save,
  Sliders,
  Trash2,
} from 'lucide-react';
import type { ImagePrepOptions } from '../lib/strokeVectorizer';
import type { SavedArtwork } from '../lib/favoritesStore';

export type FloatingScale = 'sm' | 'md' | 'lg';

interface FeatureToolboxPanelProps {
  imagePrep: ImagePrepOptions;
  onChangeImagePrep: (next: ImagePrepOptions) => void;
  multiColorEnabled: boolean;
  onToggleMultiColor: (next: boolean) => void;
  activeColorCount: number;
  roundTimerSec: number;
  onChangeRoundTimer: (sec: number) => void;
  parallelLines: 1 | 2 | 3;
  onChangeParallelLines: (lines: 1 | 2 | 3) => void;
  hudScale: FloatingScale;
  onChangeHudScale: (scale: FloatingScale) => void;
  hudOpacity: number;
  onChangeHudOpacity: (opacity: number) => void;
  hudCompact: boolean;
  onChangeHudCompact: (compact: boolean) => void;
  savedArtworks: SavedArtwork[];
  canSaveCurrent: boolean;
  onSaveCurrentArtwork: (name: string) => void;
  onLoadSavedArtwork: (item: SavedArtwork) => void;
  onDeleteSavedArtwork: (id: string) => void;
}

type ModuleKey = 'prep' | 'color' | 'timer' | 'overlay' | 'saved';

const TIMER_PRESETS = [0, 5, 8, 10, 15, 30, 60] as const;

export const FeatureToolboxPanel: React.FC<FeatureToolboxPanelProps> = ({
  imagePrep,
  onChangeImagePrep,
  multiColorEnabled,
  onToggleMultiColor,
  activeColorCount,
  roundTimerSec,
  onChangeRoundTimer,
  parallelLines,
  onChangeParallelLines,
  hudScale,
  onChangeHudScale,
  hudOpacity,
  onChangeHudOpacity,
  hudCompact,
  onChangeHudCompact,
  savedArtworks,
  canSaveCurrent,
  onSaveCurrentArtwork,
  onLoadSavedArtwork,
  onDeleteSavedArtwork,
}) => {
  const [openModule, setOpenModule] = useState<ModuleKey | null>('prep');
  const [saveName, setSaveName] = useState('');

  const toggleModule = (key: ModuleKey) => {
    setOpenModule((prev) => (prev === key ? null : key));
  };

  const updatePrep = (patch: Partial<ImagePrepOptions>) => {
    onChangeImagePrep({
      ...imagePrep,
      enabled: true,
      ...patch,
    });
  };

  const resetPrep = () => {
    onChangeImagePrep({
      enabled: false,
      rotateDeg: 0,
      flipH: false,
      flipV: false,
      cropZoom: 1,
      removeBg: false,
      contrastBoost: false,
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveCurrent) return;
    onSaveCurrentArtwork(saveName);
    setSaveName('');
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col divide-y divide-slate-200">
      <div className="px-4 py-3 bg-slate-50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#2563EB]" />
          <span className="text-xs font-bold text-slate-900">Pro Function Modules</span>
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          5 Separate Tool Suites
        </span>
      </div>

      {/* Module 1: Image Prep & Background Cleaner */}
      <div>
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleModule('prep')}
            className="flex-1 flex items-center gap-2.5 text-left cursor-pointer"
          >
            <Crop className="w-4 h-4 text-[#2563EB] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                1. Image Prep &amp; Background Cleaner
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Crop Zoom, Rotate, Mirror Flip, BG Remover &amp; Contrast
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onChangeImagePrep({ ...imagePrep, enabled: !imagePrep.enabled })
              }
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                imagePrep.enabled
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {imagePrep.enabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => toggleModule('prep')}
              aria-label="Toggle Image Prep controls"
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {openModule === 'prep' ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {openModule === 'prep' && (
          <div className="px-4 pb-4 pt-1 flex flex-col gap-3 bg-slate-50/50">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updatePrep({
                    rotateDeg: (((imagePrep.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                  })
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Rotate {imagePrep.rotateDeg}°</span>
              </button>

              <button
                type="button"
                onClick={() => updatePrep({ flipH: !imagePrep.flipH })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  imagePrep.flipH
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>Flip H</span>
              </button>

              <button
                type="button"
                onClick={() => updatePrep({ flipV: !imagePrep.flipV })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  imagePrep.flipV
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span>Flip V</span>
              </button>

              <button
                type="button"
                onClick={() => updatePrep({ removeBg: !imagePrep.removeBg })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  imagePrep.removeBg
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Remove BG</span>
              </button>

              <button
                type="button"
                onClick={() => updatePrep({ contrastBoost: !imagePrep.contrastBoost })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  imagePrep.contrastBoost
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Contrast className="w-3.5 h-3.5" />
                <span>Crisp Contrast</span>
              </button>

              {imagePrep.enabled && (
                <button
                  type="button"
                  onClick={resetPrep}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <div className="flex justify-between font-medium text-slate-700">
                <span>Crop Zoom Frame</span>
                <span className="font-mono-tabular text-slate-500">
                  {imagePrep.cropZoom.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={2.2}
                step={0.1}
                value={imagePrep.cropZoom}
                onChange={(e) => updatePrep({ cropZoom: Number(e.target.value) })}
                className="accent-[#2563EB] cursor-pointer"
              />
            </label>
          </div>
        )}
      </div>

      {/* Module 2: Multi-Color Palette Engine */}
      <div>
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleModule('color')}
            className="flex-1 flex items-center gap-2.5 text-left cursor-pointer"
          >
            <Palette className="w-4 h-4 text-[#2563EB] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                2. Multi-Color Palette Engine
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {multiColorEnabled
                  ? `Active (${activeColorCount} color layers detected)`
                  : 'Single mono ink stroke mode'}
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleMultiColor(!multiColorEnabled)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                multiColorEnabled
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {multiColorEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => toggleModule('color')}
              aria-label="Toggle Multi-Color settings"
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {openModule === 'color' ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {openModule === 'color' && (
          <div className="px-4 pb-4 pt-1 flex flex-col gap-2.5 bg-slate-50/50 text-xs text-slate-600">
            <p className="leading-relaxed">
              Automatically extracts RGB color tones from scenes, uploaded artwork, and library
              illustrations into an 8-ink game palette for multi-color layered previews.
            </p>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
              <span className="font-medium text-slate-800">Multi-Color Stroke Rendering</span>
              <button
                type="button"
                onClick={() => onToggleMultiColor(!multiColorEnabled)}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  multiColorEnabled ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {multiColorEnabled ? 'Multi-Color Active' : 'Switch to Multi-Color'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Module 3: Round Timer & Speed Sync */}
      <div>
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleModule('timer')}
            className="flex-1 flex items-center gap-2.5 text-left cursor-pointer"
          >
            <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                3. Round Timer &amp; Fast Touch Mode
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {roundTimerSec > 0
                  ? `${parallelLines === 1 ? '1-Line Fast' : `${parallelLines}L Parallel`} · Finishes in <= ${roundTimerSec}s`
                  : `${parallelLines === 1 ? '1-Line' : `${parallelLines}L`} · Manual speed control`}
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeRoundTimer(roundTimerSec > 0 ? 0 : 10)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                roundTimerSec > 0
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {roundTimerSec > 0 ? `${roundTimerSec}s` : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => toggleModule('timer')}
              aria-label="Toggle Round Timer settings"
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {openModule === 'timer' ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {openModule === 'timer' && (
          <div className="px-4 pb-4 pt-1 flex flex-col gap-3 bg-slate-50/50">
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {TIMER_PRESETS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChangeRoundTimer(sec)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    roundTimerSec === sec
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {sec === 0 ? 'Manual' : `${sec}s`}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                <span>Touch Finger Mode</span>
                <span className="text-[#2563EB]">
                  {parallelLines === 1 ? 'Single-Touch (WePlay Safe)' : `${parallelLines}x Multi-Touch`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 3] as const).map((lines) => (
                  <button
                    key={lines}
                    type="button"
                    onClick={() => onChangeParallelLines(lines)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                      parallelLines === lines
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {lines === 1 ? '1 Line (Fast Safe)' : lines === 2 ? '2 Lines' : '3 Lines'}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              1-Line Single-Touch guarantees WePlay and drawing apps capture every stroke reliably
              while completing any artwork inside {roundTimerSec > 0 ? `${roundTimerSec}s` : 'your timer'}.
            </p>
          </div>
        )}
      </div>

      {/* Module 4: Floating Icon & Overlay Customizer */}
      <div>
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleModule('overlay')}
            className="flex-1 flex items-center gap-2.5 text-left cursor-pointer"
          >
            <Layers className="w-4 h-4 text-[#2563EB] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                4. Floating CZ Icon &amp; Opacity
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Size: {hudScale.toUpperCase()} · Opacity: {hudOpacity}% ·{' '}
                {hudCompact ? 'Compact Icon' : 'Expanded Bar'}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => toggleModule('overlay')}
            aria-label="Toggle Floating Icon controls"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {openModule === 'overlay' ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {openModule === 'overlay' && (
          <div className="px-4 pb-4 pt-1 flex flex-col gap-3 bg-slate-50/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70">
                {(['sm', 'md', 'lg'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeHudScale(sz)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold uppercase cursor-pointer ${
                      hudScale === sz
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onChangeHudCompact(!hudCompact)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {hudCompact ? 'Mode: Compact Icon' : 'Mode: Full Toolbar'}
              </button>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <div className="flex justify-between font-medium text-slate-700">
                <span>Icon Transparency (Opacity)</span>
                <span className="font-mono-tabular text-slate-500">{hudOpacity}%</span>
              </div>
              <input
                type="range"
                min={45}
                max={100}
                step={5}
                value={hudOpacity}
                onChange={(e) => onChangeHudOpacity(Number(e.target.value))}
                className="accent-[#2563EB] cursor-pointer"
              />
            </label>
          </div>
        )}
      </div>

      {/* Module 5: Saved Favorites & Custom Library */}
      <div>
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleModule('saved')}
            className="flex-1 flex items-center gap-2.5 text-left cursor-pointer"
          >
            <Bookmark className="w-4 h-4 text-[#2563EB] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                5. Saved Custom Sketches ({savedArtworks.length})
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Save traced drawings offline for 1-tap loading during games
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => toggleModule('saved')}
            aria-label="Toggle Saved Sketches"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {openModule === 'saved' ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {openModule === 'saved' && (
          <div className="px-4 pb-4 pt-1 flex flex-col gap-3 bg-slate-50/50">
            <form onSubmit={handleSave} className="flex items-center gap-2">
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Name current sketch (e.g. Sunset Wolf)"
                className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="submit"
                disabled={!canSaveCurrent}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Current</span>
              </button>
            </form>

            {savedArtworks.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No custom sketches saved yet. Trace any photo or artwork and tap Save Current.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {savedArtworks.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadSavedArtwork(item)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.strokeCount} strokes
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedArtwork(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
