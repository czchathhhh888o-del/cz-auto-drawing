import React from 'react';
import {
  Bluetooth,
  Check,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioTrack } from '../types/audio';
import { SpectrumVisualizer } from './SpectrumVisualizer';
import { formatDuration } from './TrackLibraryPanel';

interface NowPlayingConsoleProps {
  currentTrack: AudioTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isLoop: boolean;
  isShuffle: boolean;
  activeSpeakerLabel: string;
  isBluetoothSpeaker: boolean;
  playbackError: string | null;
  readFrequencyData: () => Uint8Array;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (timeSec: number) => void;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
  onToggleLoop: () => void;
  onToggleShuffle: () => void;
  onPickSpeakerClick: () => void;
}

export const NowPlayingConsole: React.FC<NowPlayingConsoleProps> = ({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  isLoop,
  isShuffle,
  activeSpeakerLabel,
  isBluetoothSpeaker,
  playbackError,
  readFrequencyData,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onChangeVolume,
  onToggleMute,
  onToggleLoop,
  onToggleShuffle,
  onPickSpeakerClick,
}) => {
  const safeDuration = duration > 0 ? duration : currentTrack?.duration || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <section className="rounded-2xl bg-[#0F172A] text-white p-5 sm:p-7 border border-slate-800">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Track Info + Active Speaker Route */}
        <div className="lg:col-span-5 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{isPlaying ? 'Playing Now' : 'Ready to Play'}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onPickSpeakerClick}
              className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 transition-colors truncate"
            >
              {isBluetoothSpeaker ? (
                <Bluetooth className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Check className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{activeSpeakerLabel}</span>
            </button>
          </div>

          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-white truncate">
            {currentTrack ? currentTrack.title : 'Select a song to start'}
          </h1>
          <p className="mt-1 text-sm text-slate-400 truncate">
            {currentTrack ? currentTrack.artist : 'Add your own MP3 or play a built-in speaker test'}
          </p>

          {playbackError && (
            <p className="mt-3 text-xs text-amber-300 bg-amber-950/50 border border-amber-800/70 rounded-lg px-3 py-2">
              {playbackError}
            </p>
          )}
        </div>

        {/* Spectrum Visualizer + Scrubber */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 pt-2.5 pb-1.5">
            <SpectrumVisualizer isPlaying={isPlaying} readFrequencyData={readFrequencyData} />
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 font-mono-tabular w-10 text-right shrink-0">
              {formatDuration(currentTime)}
            </span>
            <div className="relative flex-1 flex items-center">
              <input
                type="range"
                min={0}
                max={safeDuration || 100}
                step={0.1}
                value={Math.min(currentTime, safeDuration || 100)}
                disabled={!currentTrack}
                aria-label="Song progress"
                onChange={(e) => onSeek(Number(e.target.value))}
                style={{
                  background: `linear-gradient(to right, #3B82F6 ${progressPct}%, rgba(148,163,184,0.25) ${progressPct}%)`,
                }}
                className="audio-range w-full h-1.5 rounded-full"
              />
            </div>
            <span className="text-xs text-slate-400 font-mono-tabular w-10 shrink-0">
              {formatDuration(safeDuration)}
            </span>
          </div>
        </div>

        {/* Transport & Master Volume */}
        <div className="lg:col-span-3 flex flex-col sm:flex-row lg:flex-col items-center justify-between lg:items-end gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
                isShuffle
                  ? 'bg-blue-500/20 text-blue-400'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <SkipBack className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="h-12 w-12 flex items-center justify-center rounded-full bg-[#2563EB] text-white hover:bg-[#1D4ED8] active:scale-95 transition-all"
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <SkipForward className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleLoop}
              aria-label="Toggle repeat"
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
                isLoop
                  ? 'bg-blue-500/20 text-blue-400'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Repeat className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-44">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              aria-label="Master speaker volume"
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #3B82F6 ${(isMuted ? 0 : volume) * 100}%, rgba(148,163,184,0.25) ${(isMuted ? 0 : volume) * 100}%)`,
              }}
              className="audio-range flex-1 h-1.5 rounded-full"
            />
            <span className="text-xs text-slate-400 font-mono-tabular w-9 text-right shrink-0">
              {Math.round((isMuted ? 0 : volume) * 100)}%
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
