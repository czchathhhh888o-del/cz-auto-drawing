import React, { useRef, useState } from 'react';
import { Music2, Pause, Play, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { AudioTrack } from '../types/audio';

interface TrackLibraryPanelProps {
  tracks: AudioTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  onSelectTrack: (track: AudioTrack) => void;
  onAddFiles: (files: FileList | File[]) => void;
  onDeleteTrack: (trackId: string) => void;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const TrackLibraryPanel: React.FC<TrackLibraryPanelProps> = ({
  tracks,
  currentTrackId,
  isPlaying,
  onSelectTrack,
  onAddFiles,
  onDeleteTrack,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<'all' | 'local' | 'builtin'>('all');
  const [query, setQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const filteredTracks = tracks.filter((track) => {
    if (filter !== 'all' && track.source !== filter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      track.title.toLowerCase().includes(q) ||
      track.artist.toLowerCase().includes(q)
    );
  });

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-2xl border bg-white p-5 sm:p-6 transition-colors ${
        isDragging ? 'border-[#2563EB] bg-[#2563EB]/[0.03]' : 'border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Your Song Library</h2>
          <p className="mt-1 text-sm text-slate-600">
            Add MP3, WAV, M4A, or FLAC songs from your device. Songs stay saved locally in your browser.
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Songs</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'all', label: 'All Tracks' },
              { id: 'local', label: 'My Songs' },
              { id: 'builtin', label: 'Speaker Tests' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Upload Drop Hint */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs font-medium text-slate-600 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
      >
        <Upload className="h-4 w-4 shrink-0" />
        <span>Drop audio files here or click to choose songs from your phone / computer</span>
      </button>

      {/* Track List */}
      <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
        {filteredTracks.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <Music2 className="mx-auto h-6 w-6 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-800">
              {filter === 'local' ? 'No personal songs added yet' : 'No matching songs found'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {filter === 'local'
                ? 'Click "Add Songs" to load MP3, WAV, or M4A music from your device.'
                : 'Try clearing your search filter.'}
            </p>
          </div>
        ) : (
          filteredTracks.map((track, idx) => {
            const isCurrent = track.id === currentTrackId;
            return (
              <div
                key={track.id}
                className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                  isCurrent ? 'bg-[#2563EB]/[0.04]' : 'hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(track)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left min-h-[44px]"
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold font-mono-tabular ${
                      isCurrent
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isCurrent && isPlaying ? (
                      <Pause className="h-4 w-4" />
                    ) : isCurrent ? (
                      <Play className="h-4 w-4" />
                    ) : (
                      <span>{String(idx + 1).padStart(2, '0')}</span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-sm font-medium ${
                        isCurrent ? 'text-[#2563EB]' : 'text-slate-900'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {track.artist}
                      <span aria-hidden="true"> · </span>
                      <span>{track.source === 'local' ? 'Device Song' : 'Built-in Test'}</span>
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-slate-500 font-mono-tabular">
                    {formatDuration(track.duration)}
                  </span>
                  {track.source === 'local' && (
                    <button
                      type="button"
                      onClick={() => onDeleteTrack(track.id)}
                      aria-label={`Remove ${track.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
