import React from 'react';
import { RotateCcw } from 'lucide-react';
import { DEFAULT_EQ_BANDS, EQ_PRESETS } from '../lib/audioEngine';

interface EqualizerPanelProps {
  gains: number[];
  activePresetId: string | null;
  onChangeBand: (index: number, gainDb: number) => void;
  onApplyPreset: (presetId: string) => void;
  onReset: () => void;
}

export const EqualizerPanel: React.FC<EqualizerPanelProps> = ({
  gains,
  activePresetId,
  onChangeBand,
  onApplyPreset,
  onReset,
}) => {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">5-Band Speaker Equalizer</h2>
          <p className="mt-1 text-sm text-slate-600">
            Tune bass punch and vocal clarity live before audio reaches your Bluetooth speaker.
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* Presets */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {EQ_PRESETS.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyPreset(preset.id)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              {preset.name}
            </button>
          );
        })}
      </div>

      {/* 5 Band Sliders */}
      <div className="mt-5 grid grid-cols-5 gap-3 sm:gap-4">
        {DEFAULT_EQ_BANDS.map((band, index) => {
          const val = gains[index] ?? 0;
          return (
            <div
              key={band.id}
              className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-slate-50/70 px-2 py-3.5"
            >
              <span className="text-xs font-semibold text-slate-900 font-mono-tabular">
                {val > 0 ? `+${val}` : val} dB
              </span>

              <div className="my-3 flex h-32 items-center justify-center">
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={val}
                  aria-label={`${band.label} equalizer gain`}
                  onChange={(e) => onChangeBand(index, Number(e.target.value))}
                  className="audio-range w-28 -rotate-90 accent-[#2563EB] bg-slate-200 rounded-full h-1.5"
                />
              </div>

              <span className="text-[11px] font-medium text-slate-600 font-mono-tabular whitespace-nowrap">
                {band.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};
