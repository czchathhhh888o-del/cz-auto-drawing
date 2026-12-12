import React, { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bluetooth,
  Check,
  Copy,
  Link2,
  LogOut,
  Play,
  Plus,
  Smartphone,
  Upload,
  Users,
} from 'lucide-react';
import type { RoomDevice, RoomPlaybackState, RoomSharedTrackMeta } from '../types/audio';

interface DualDeviceRoomPanelProps {
  roomId: string | null;
  role: 'host' | 'guest' | null;
  connectionStatus: 'disconnected' | 'connecting' | 'connected';
  devices: RoomDevice[];
  sharedTracks: RoomSharedTrackMeta[];
  roomPlayback: RoomPlaybackState | null;
  activeSpeakerLabel: string;
  deviceName: string;
  guestLocalAudioEnabled: boolean;
  roomError: string | null;
  isUploadingTrack: boolean;
  onChangeDeviceName: (name: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onUploadSharedTrack: (file: File) => void;
  onPlaySharedTrack: (track: RoomSharedTrackMeta) => void;
  onToggleGuestLocalAudio: () => void;
}

export const DualDeviceRoomPanel: React.FC<DualDeviceRoomPanelProps> = ({
  roomId,
  role,
  connectionStatus,
  devices,
  sharedTracks,
  roomPlayback,
  activeSpeakerLabel,
  deviceName,
  guestLocalAudioEnabled,
  roomError,
  isUploadingTrack,
  onChangeDeviceName,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUploadSharedTrack,
  onPlaySharedTrack,
  onToggleGuestLocalAudio,
}) => {
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const shareUrl =
    typeof window !== 'undefined' && roomId
      ? `${window.location.origin}${window.location.pathname}?room=${roomId}`
      : '';

  const handleCopyInvite = () => {
    if (!shareUrl) return;
    void navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 1800);
    });
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            2-Device Shared Speaker Link
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Connect two phones or laptops to the same Bluetooth speaker session—both devices can queue songs and control playback together.
          </p>
        </div>

        {roomId && (
          <button
            type="button"
            onClick={onLeaveRoom}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Disconnect Room</span>
          </button>
        )}
      </div>

      {roomError && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {roomError}
        </div>
      )}

      {!roomId ? (
        <div className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="device-name-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              This Device Name
            </label>
            <input
              id="device-name-input"
              type="text"
              value={deviceName}
              onChange={(e) => onChangeDeviceName(e.target.value)}
              maxLength={40}
              placeholder="e.g. Hamza's Phone"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Option 1: Host */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Bluetooth className="h-4 w-4 text-[#2563EB]" />
                  <span>Device 1 · Host Speaker</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Use on the device paired with the Bluetooth speaker. Generates a 6-digit code &amp; QR for the second device.
                </p>
              </div>
              <button
                type="button"
                onClick={onCreateRoom}
                disabled={connectionStatus === 'connecting'}
                className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] transition-colors disabled:opacity-50"
              >
                <Link2 className="h-4 w-4" />
                <span>
                  {connectionStatus === 'connecting' ? 'Connecting...' : 'Start Speaker Room'}
                </span>
              </button>
            </div>

            {/* Option 2: Join */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Smartphone className="h-4 w-4 text-slate-700" />
                  <span>Device 2 · Join Speaker</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Enter the Room Code from Device 1 to connect and send your songs to its speaker.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCodeInput.trim().length >= 4) {
                    onJoinRoom(joinCodeInput.trim());
                  }
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) =>
                    setJoinCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                  }
                  placeholder="CODE"
                  maxLength={6}
                  className="h-[42px] w-28 rounded-lg border border-slate-200 bg-white px-3 text-center text-sm font-semibold tracking-widest text-slate-900 font-mono-tabular uppercase focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joinCodeInput.trim().length < 4 || connectionStatus === 'connecting'}
                  className="min-h-[42px] flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  Join Room
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Active Room Code + QR */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="min-w-0 space-y-2">
              <div className="text-xs text-slate-500">
                Room Code · {role === 'host' ? 'Host (Speaker Connected)' : 'Guest Device'}
                <span aria-hidden="true"> · </span>
                <span className="font-medium text-emerald-700">
                  {connectionStatus === 'connected' ? 'Live Sync' : 'Reconnecting'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-2xl font-bold tracking-widest text-slate-900 font-mono-tabular">
                  {roomId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedInvite ? 'Link Copied' : 'Copy Join Link'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-600 truncate">
                Speaker Output: <span className="font-medium text-slate-900">{activeSpeakerLabel}</span>
              </p>
            </div>

            {shareUrl && (
              <div className="rounded-lg bg-white p-2 border border-slate-200 shrink-0 self-start sm:self-center">
                <QRCodeSVG value={shareUrl} size={84} level="M" />
              </div>
            )}
          </div>

          {/* Connected Devices List */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 pb-2">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                <span>Connected Devices ({devices.length})</span>
              </span>
              <span>{devices.length >= 2 ? '2+ Devices Linked' : 'Waiting for 2nd Device'}</span>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {devices.map((dev) => (
                <div
                  key={dev.clientId}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Smartphone className="h-4 w-4 text-slate-500 shrink-0" />
                    <span className="truncate font-medium text-slate-900">{dev.name}</span>
                  </div>
                  <span className="text-slate-500 shrink-0">
                    {dev.role === 'host' ? 'Host · Speaker' : 'Guest · Remote'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Guest local audio monitor toggle */}
          {role === 'guest' && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Play Audio on This Guest Device Too
                </div>
                <div className="text-[11px] text-slate-500">
                  Off by default so music plays strictly from Device 1&apos;s Bluetooth speaker.
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleGuestLocalAudio}
                className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  guestLocalAudioEnabled
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {guestLocalAudioEnabled ? 'On (Both Play)' : 'Off (Host Only)'}
              </button>
            </div>
          )}

          {/* Share Songs Between Devices */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Shared Room Songs ({sharedTracks.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Upload any song from Device 1 or Device 2 to play directly on the linked speaker.
                </p>
              </div>
              <div>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      onUploadSharedTrack(file);
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={isUploadingTrack}
                  onClick={() => uploadInputRef.current?.click()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {isUploadingTrack ? <Upload className="h-3.5 w-3.5 animate-bounce" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{isUploadingTrack ? 'Sending...' : 'Send Song to Speaker'}</span>
                </button>
              </div>
            </div>

            {sharedTracks.length > 0 && (
              <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {sharedTracks.map((track) => {
                  const isCurrent = roomPlayback?.trackId === track.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => onPlaySharedTrack(track)}
                      className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                        isCurrent ? 'bg-[#2563EB]/5' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`truncate text-xs font-semibold ${isCurrent ? 'text-[#2563EB]' : 'text-slate-900'}`}>
                          {track.title}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          Sent by {track.uploadedBy}
                        </div>
                      </div>
                      <Play className={`h-4 w-4 shrink-0 ${isCurrent ? 'text-[#2563EB]' : 'text-slate-400'}`} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
