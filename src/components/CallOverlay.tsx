import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { formatDuration } from '../lib/api';
import type { ActiveCallState } from '../types';
import { Avatar } from './Avatar';
import { SoundboardTray } from './ChatFunTools';

interface CallOverlayProps {
  call: ActiveCallState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micMuted: boolean;
  cameraOff: boolean;
  onAccept: () => void;
  onReject: () => void;
  onEnd: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCamera?: () => void;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({
  call,
  localStream,
  remoteStream,
  micMuted,
  cameraOff,
  onAccept,
  onReject,
  onEnd,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const [showSoundboard, setShowSoundboard] = useState(false);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (call.phase !== 'connected' || !call.startedAt) {
      setElapsed(0);
      return;
    }
    const update = () => {
      setElapsed(Math.max(0, Math.floor((Date.now() - call.startedAt!) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [call.phase, call.startedAt]);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, cameraOff]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      void remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      void remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream]);

  const statusText =
    call.phase === 'ringing'
      ? call.direction === 'incoming'
        ? `Incoming ${call.callType === 'video' ? 'video' : 'voice'} call`
        : 'Ringing...'
      : call.phase === 'connecting'
        ? call.connectionNote || 'Connecting audio & video...'
        : formatDuration(elapsed);

  const hasRemoteVideo =
    call.callType === 'video' &&
    Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-[#060608] text-white flex flex-col justify-between overflow-hidden"
    >
      {/* Remote Audio Element (always mounted for voice & video) */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Remote Video Background */}
      {hasRemoteVideo && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Ambient Obsidian & Royal Gold Backdrop for Voice / Ringing */}
      {!hasRemoteVideo && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-24 left-1/4 w-96 h-96 rounded-full bg-[#D4AF37]/15 blur-3xl aurora-drift" />
          <div className="absolute top-1/3 -right-20 w-80 h-80 rounded-full bg-[#B8860B]/15 blur-3xl aurora-drift-slow" />
          <div className="absolute -bottom-24 -left-16 w-80 h-80 rounded-full bg-[#D4AF37]/10 blur-3xl aurora-drift" />
        </div>
      )}

      {/* Subtle Scrim */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/25 to-black/85 pointer-events-none" />

      {/* Top Info */}
      <div className="relative z-10 pt-8 sm:pt-10 px-6 flex flex-col items-center text-center gap-2.5 sm:gap-3">
        <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-[#F3D578] font-semibold">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>CZ Chat HD {call.callType === 'video' ? 'Video' : 'Voice'}</span>
        </div>

        {!hasRemoteVideo && (
          <div className="relative mt-5 sm:mt-8 flex items-center justify-center">
            {call.phase !== 'connected' && (
              <>
                <motion.span
                  animate={{ scale: [1, 1.48, 1], opacity: [0.55, 0, 0.55] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute w-28 h-28 rounded-full border-2 border-[#D4AF37]/65 pointer-events-none"
                />
                <motion.span
                  animate={{ scale: [1, 1.8, 1], opacity: [0.35, 0, 0.35] }}
                  transition={{
                    duration: 2.2,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: 0.45,
                  }}
                  className="absolute w-28 h-28 rounded-full border border-[#F3D578]/45 pointer-events-none"
                />
              </>
            )}
            <div className="p-1 rounded-full bg-gradient-to-tr from-[#9A6F07] via-[#D4AF37] to-[#F3D578] shadow-xl">
              <Avatar
                name={call.peer.displayName}
                color={call.peer.avatarColor}
                avatarUrl={call.peer.avatarUrl}
                size="xl"
              />
            </div>
          </div>
        )}

        <h2 className="text-2xl sm:text-3xl font-bold mt-2 max-w-full truncate">
          {call.peer.displayName}
        </h2>
        <p className="text-xs font-mono-uid text-white/75">{call.peer.uid}</p>

        <div className="mt-1 flex items-center gap-2">
          <p className="text-sm font-semibold font-mono-uid text-[#F3D578]">
            {statusText}
          </p>
        </div>

        {/* Live Audio Waveform Bars when Connected on Voice Call */}
        {call.phase === 'connected' && !hasRemoteVideo && (
          <div className="mt-4 flex items-end justify-center gap-1.5 h-8" aria-hidden="true">
            {[0.4, 0.85, 0.6, 1, 0.55, 0.9, 0.45].map((h, idx) => (
              <motion.span
                key={idx}
                animate={{
                  scaleY: micMuted ? [0.2, 0.2] : [h * 0.4, h, h * 0.35],
                }}
                transition={{
                  duration: 0.72 + idx * 0.08,
                  repeat: Infinity,
                  repeatType: 'reverse',
                  ease: 'easeInOut',
                }}
                className="w-1.5 h-8 rounded-full bg-gradient-to-t from-[#9A6F07] via-[#D4AF37] to-[#F3D578] origin-bottom"
              />
            ))}
          </div>
        )}
      </div>

      {/* Picture-in-Picture Local Video */}
      {call.callType === 'video' && localStream && !cameraOff && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10 self-end mr-4 sm:mr-5 mb-4 w-24 h-36 sm:w-36 sm:h-52 rounded-2xl overflow-hidden border-2 border-[#D4AF37]/50 shadow-2xl bg-black"
        >
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover scale-x-[-1]"
          />
        </motion.div>
      )}

      {/* Call Soundboard Drawer */}
      {showSoundboard && call.phase === 'connected' && (
        <div className="relative z-20 mx-auto w-full max-w-md px-4 mb-2">
          <div className="rounded-2xl overflow-hidden border border-[#D4AF37]/30 shadow-2xl">
            <SoundboardTray onSelectSound={() => {}} />
          </div>
        </div>
      )}

      {/* Bottom Controls */}
      <div className="relative z-10 pb-8 sm:pb-10 px-4 sm:px-6 flex items-center justify-center gap-6">
        {call.direction === 'incoming' && call.phase === 'ringing' ? (
          <>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onReject}
              aria-label="Decline call"
              className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-xl shadow-red-600/30 cursor-pointer"
            >
              <PhoneOff className="w-7 h-7" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ duration: 1.4, repeat: Infinity }}
              onClick={onAccept}
              aria-label="Accept call"
              className="w-16 h-16 rounded-full bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] flex items-center justify-center shadow-xl shadow-[#D4AF37]/40 cursor-pointer"
            >
              {call.callType === 'video' ? (
                <Video className="w-7 h-7" />
              ) : (
                <Phone className="w-7 h-7" />
              )}
            </motion.button>
          </>
        ) : (
          <div className="flex items-center gap-2.5 sm:gap-4 bg-[#101014]/90 backdrop-blur-xl px-4 sm:px-5 py-3 rounded-full border border-[#D4AF37]/25 shadow-2xl">
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                micMuted ? 'bg-white text-[#09090B]' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {call.phase === 'connected' && (
              <button
                type="button"
                onClick={() => setShowSoundboard((s) => !s)}
                aria-label="Fun soundboard"
                title="Fun Soundboard"
                className={`min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  showSoundboard
                    ? 'bg-[#D4AF37] text-[#09090B]'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Volume2 className="w-5 h-5" />
              </button>
            )}

            {call.callType === 'video' && (
              <>
                <button
                  type="button"
                  onClick={onToggleCamera}
                  aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
                  className={`min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    cameraOff ? 'bg-white text-[#09090B]' : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {cameraOff ? (
                    <VideoOff className="w-5 h-5" />
                  ) : (
                    <Video className="w-5 h-5" />
                  )}
                </button>
                {onSwitchCamera && (
                  <button
                    type="button"
                    onClick={onSwitchCamera}
                    aria-label="Switch camera"
                    title="Switch camera"
                    className="min-h-[48px] min-w-[48px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-5 h-5" />
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={onEnd}
              aria-label="End call"
              className="min-h-[48px] min-w-[56px] px-5 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer shadow-md shadow-red-600/30"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
};
