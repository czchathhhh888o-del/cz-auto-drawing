import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, ImagePlus, Mic, Palette, Plus, Send, Square, Trash2, Volume2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { compressImageFile, formatChatTimestamp, formatDuration } from '../lib/api';
import { useBackHandler } from '../lib/backHandler';
import {
  deleteStatusById,
  markStatusViewed,
  postNewStatus,
} from '../lib/czStore';
import type { SelfUser, StatusItem } from '../types';
import { Avatar } from './Avatar';

interface UpdatesTabProps {
  selfUser: SelfUser;
  statuses: StatusItem[];
  ghostMode?: boolean;
  onRefresh: () => void;
}

const STATUS_COLORS = [
  '#0A0A0C',
  '#B8860B',
  '#027eb5',
  '#5b21b6',
  '#b91c1c',
  '#1f2937',
];

const STATUS_GRADIENTS: Record<string, string> = {
  '#0A0A0C': 'linear-gradient(145deg, #1E1A0F 0%, #0A0A0C 60%, #040406 100%)',
  '#B8860B': 'linear-gradient(145deg, #E5C158 0%, #B8860B 55%, #6B4E06 100%)',
  '#008069': 'linear-gradient(145deg, #D4AF37 0%, #8A6508 55%, #12100A 100%)',
  '#027eb5': 'linear-gradient(145deg, #0ea5e9 0%, #027eb5 55%, #075985 100%)',
  '#5b21b6': 'linear-gradient(145deg, #8b5cf6 0%, #5b21b6 55%, #3b0764 100%)',
  '#b91c1c': 'linear-gradient(145deg, #ef4444 0%, #b91c1c 55%, #7f1d1d 100%)',
  '#1f2937': 'linear-gradient(145deg, #3f3f46 0%, #18181b 55%, #09090b 100%)',
};

export const UpdatesTab: React.FC<UpdatesTabProps> = ({
  selfUser,
  statuses,
  ghostMode = false,
  onRefresh,
}) => {
  const [composerMode, setComposerMode] = useState<'none' | 'text' | 'image' | 'audio'>('none');
  const [textContent, setTextContent] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [bgColor, setBgColor] = useState(STATUS_COLORS[0]);
  const [posting, setPosting] = useState(false);
  const [viewingGroup, setViewingGroup] = useState<StatusItem[] | null>(null);
  const [viewIndex, setViewIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceSec, setVoiceSec] = useState(0);
  const [voiceDataUrl, setVoiceDataUrl] = useState('');
  const [voiceCaption, setVoiceCaption] = useState('');
  const voiceRecRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceTimerRef = useRef<number | null>(null);

  useBackHandler(composerMode !== 'none', () => {
    setComposerMode('none');
    setPhotoPreview('');
    setPhotoCaption('');
    setVoiceDataUrl('');
    setVoiceCaption('');
  });

  useBackHandler(Boolean(viewingGroup), () => {
    setViewingGroup(null);
    setViewIndex(0);
    setPaused(false);
  });

  const myStatuses = statuses.filter((s) => s.authorAuthUid === selfUser.authUid);
  const friendStatuses = statuses.filter(
    (s) => s.authorAuthUid !== selfUser.authUid
  );

  // Group friend statuses by authorAuthUid
  const groupedFriends = new Map<string, StatusItem[]>();
  for (const st of friendStatuses) {
    if (!groupedFriends.has(st.authorAuthUid)) {
      groupedFriends.set(st.authorAuthUid, []);
    }
    groupedFriends.get(st.authorAuthUid)!.push(st);
  }

  useEffect(() => {
    if (!viewingGroup || paused) return;
    const current = viewingGroup[viewIndex];
    if (!current) return;
    if (!ghostMode && !current.viewedByMe && current.authorAuthUid !== selfUser.authUid) {
      void markStatusViewed(selfUser.authUid, current).then(() => onRefresh());
    }
    const timer = setTimeout(() => {
      if (viewIndex < viewingGroup.length - 1) {
        setViewIndex((i) => i + 1);
      } else {
        setViewingGroup(null);
        setViewIndex(0);
      }
    }, current.type === 'audio' ? 9500 : 5500);
    return () => clearTimeout(timer);
  }, [viewingGroup, viewIndex, paused, ghostMode, selfUser.authUid, onRefresh]);

  const handlePostText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textContent.trim()) return;
    setPosting(true);
    try {
      await postNewStatus(selfUser, {
        type: 'text',
        content: textContent.trim(),
        bgColor,
      });
      setTextContent('');
      setComposerMode('none');
      onRefresh();
    } finally {
      setPosting(false);
    }
  };

  const handleSelectImageStatus = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPosting(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.72);
      setPhotoPreview(compressed);
      setPhotoCaption('');
      setComposerMode('image');
    } finally {
      setPosting(false);
    }
  };

  const handlePostImageStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoPreview) return;
    setPosting(true);
    try {
      await postNewStatus(selfUser, {
        type: 'image',
        mediaData: photoPreview,
        content: photoCaption.trim(),
      });
      setPhotoPreview('');
      setPhotoCaption('');
      setComposerMode('none');
      onRefresh();
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteStatus = async (id: string) => {
    await deleteStatusById(id);
    setViewingGroup(null);
    onRefresh();
  };

  const toggleRecordVoiceStatus = async () => {
    if (recordingVoice && voiceRecRef.current) {
      voiceRecRef.current.stop();
      setRecordingVoice(false);
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voiceChunksRef.current, {
          type: rec.mimeType || 'audio/webm',
        });
        const reader = new FileReader();
        reader.onloadend = () => {
          const url = String(reader.result || '');
          if (url.startsWith('data:audio/') && url.length <= 685_000) {
            setVoiceDataUrl(url);
          }
        };
        reader.readAsDataURL(blob);
      };
      voiceRecRef.current = rec;
      rec.start();
      setVoiceSec(0);
      setVoiceDataUrl('');
      setRecordingVoice(true);
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSec((s) => s + 1);
      }, 1000);
    } catch {
      // mic permission denied
    }
  };

  const handlePostVoiceStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voiceDataUrl) return;
    setPosting(true);
    try {
      await postNewStatus(selfUser, {
        type: 'audio',
        mediaData: voiceDataUrl,
        content: voiceCaption.trim() || `Voice status (${formatDuration(voiceSec)})`,
        bgColor,
      });
      setVoiceDataUrl('');
      setVoiceCaption('');
      setComposerMode('none');
      onRefresh();
    } finally {
      setPosting(false);
    }
  };

  const goPrevStory = () => {
    if (!viewingGroup) return;
    if (viewIndex > 0) {
      setViewIndex((i) => i - 1);
    }
  };

  const goNextStory = () => {
    if (!viewingGroup) return;
    if (viewIndex < viewingGroup.length - 1) {
      setViewIndex((i) => i + 1);
    } else {
      setViewingGroup(null);
      setViewIndex(0);
    }
  };

  const activeStory = viewingGroup ? viewingGroup[viewIndex] : null;

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin pb-24 md:pb-6">
      {/* My Status Card */}
      <div className="p-4 border-b border-neutral-100 dark:border-neutral-800 bg-[#FAF8F2] dark:bg-[#0B0B0E]">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (myStatuses.length > 0) {
                setViewingGroup(myStatuses);
                setViewIndex(0);
              } else {
                setComposerMode('text');
              }
            }}
            className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="relative">
              <Avatar
                name={selfUser.displayName}
                color={selfUser.avatarColor}
                avatarUrl={selfUser.avatarUrl}
                ring={myStatuses.length > 0 ? 'unseen' : 'none'}
              />
              {myStatuses.length === 0 && (
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#D4AF37] text-[#09090B] flex items-center justify-center border-2 border-white dark:border-[#0B0B0E] shadow-xs">
                  <Plus className="w-3 h-3" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                My Status
              </p>
              <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                {myStatuses.length > 0
                  ? `${myStatuses.length} active · ${formatChatTimestamp(myStatuses[0].createdAt)}`
                  : 'Tap to add status update (24h)'}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setComposerMode('audio')}
              title="Voice status"
              aria-label="Voice status"
              className="min-h-[44px] min-w-[44px] rounded-full bg-neutral-200/80 dark:bg-[#17171D] hover:bg-neutral-200 dark:hover:bg-[#232018] text-[#9A6F07] dark:text-[#E5C158] flex items-center justify-center cursor-pointer"
            >
              <Mic className="w-4 h-4" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setComposerMode('text')}
              title="Write text status"
              aria-label="Write text status"
              className="min-h-[44px] min-w-[44px] rounded-full bg-neutral-200/80 dark:bg-[#17171D] hover:bg-neutral-200 dark:hover:bg-[#232018] text-[#0B0B0E] dark:text-[#FAFAFA] flex items-center justify-center cursor-pointer"
            >
              <Palette className="w-4 h-4" />
            </motion.button>
            <motion.label
              whileTap={{ scale: 0.92 }}
              title="Upload photo status"
              className="min-h-[44px] min-w-[44px] rounded-full bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] shadow-sm shadow-[#D4AF37]/25 flex items-center justify-center cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={posting}
                onChange={(e) => void handleSelectImageStatus(e)}
              />
            </motion.label>
          </div>
        </div>
      </div>

      {/* Friend Updates */}
      <div className="px-4 pt-4 pb-2">
        <p className="text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA]">
          Recent updates
        </p>
      </div>

      {groupedFriends.size === 0 ? (
        <div className="p-8 text-center text-sm text-[#57534E] dark:text-[#A1A1AA]">
          No status updates from friends in the last 24 hours.
        </div>
      ) : (
        Array.from(groupedFriends.entries()).map(([authorKey, items]) => {
          const latest = items[0];
          const hasUnseen = items.some((i) => !i.viewedByMe);
          return (
            <motion.button
              key={authorKey}
              type="button"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => {
                setViewingGroup(items);
                setViewIndex(0);
              }}
              className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[#FAF8F2]/80 dark:hover:bg-[#17171D]/60 border-b border-neutral-100 dark:border-neutral-800/70 text-left cursor-pointer"
            >
              <Avatar
                name={latest.authorName}
                color={latest.authorAvatarColor}
                avatarUrl={latest.authorAvatarUrl}
                ring={hasUnseen ? 'unseen' : 'seen'}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                  {latest.authorName}
                </p>
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                  {formatChatTimestamp(latest.createdAt)} · {items.length}{' '}
                  {items.length === 1 ? 'update' : 'updates'}
                </p>
              </div>
            </motion.button>
          );
        })
      )}

      {/* Text Status Composer Modal */}
      <AnimatePresence>
        {composerMode === 'text' && (
          <motion.div
            data-no-tab-swipe="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col justify-between p-4 sm:p-6 text-white"
            style={{ background: STATUS_GRADIENTS[bgColor] || bgColor }}
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setComposerMode('none')}
                className="min-h-[44px] min-w-[44px] rounded-full bg-black/25 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
                {STATUS_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setBgColor(c)}
                    aria-label={`Color ${c}`}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                      bgColor === c ? 'border-white scale-110' : 'border-white/40'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <form onSubmit={handlePostText} className="max-w-lg w-full mx-auto space-y-6">
              <textarea
                autoFocus
                rows={4}
                maxLength={500}
                placeholder="Type a status..."
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                className="w-full bg-transparent text-center text-2xl sm:text-3xl font-bold placeholder:text-white/60 focus:outline-none resize-none"
              />
              <button
                type="submit"
                disabled={posting || !textContent.trim()}
                className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] font-bold text-sm disabled:opacity-50 cursor-pointer shadow-lg"
              >
                {posting ? 'Posting...' : 'Post Status'}
              </button>
            </form>
            <div />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Photo Status Caption Composer Modal */}
      <AnimatePresence>
        {composerMode === 'image' && photoPreview && (
          <motion.div
            data-no-tab-swipe="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-4 text-white"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setPhotoPreview('');
                  setComposerMode('none');
                }}
                className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Cancel photo status"
              >
                <X className="w-5 h-5" />
              </button>
              <span className="text-sm font-semibold">Photo Status</span>
              <div className="w-11" />
            </div>

            <div className="flex-1 flex items-center justify-center py-4 overflow-hidden">
              <img
                src={photoPreview}
                alt="Status preview"
                className="max-h-[68vh] max-w-full rounded-2xl object-contain"
              />
            </div>

            <form
              onSubmit={handlePostImageStatus}
              className="max-w-lg w-full mx-auto flex items-center gap-2 pb-2"
            >
              <input
                type="text"
                maxLength={200}
                placeholder="Add a caption (optional)..."
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                className="flex-1 min-w-0 min-h-[46px] px-4 rounded-full bg-white/15 border border-white/20 text-sm text-white placeholder:text-white/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={posting}
                aria-label="Post photo status"
                className="min-h-[46px] min-w-[46px] rounded-full bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Voice Status Composer Modal */}
      <AnimatePresence>
        {composerMode === 'audio' && (
          <motion.div
            data-no-tab-swipe="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col justify-between p-6 text-white"
            style={{ background: STATUS_GRADIENTS[bgColor] || '#0A0A0C' }}
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setComposerMode('none');
                  setVoiceDataUrl('');
                }}
                className="min-h-[44px] min-w-[44px] rounded-full bg-black/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <span className="text-sm font-bold">24h Voice Status</span>
              <div className="w-11" />
            </div>

            <form
              onSubmit={handlePostVoiceStatus}
              className="max-w-md w-full mx-auto flex flex-col items-center gap-5"
            >
              <button
                type="button"
                onClick={() => void toggleRecordVoiceStatus()}
                className={`w-24 h-24 rounded-full flex items-center justify-center shadow-2xl cursor-pointer transition-transform active:scale-95 ${
                  recordingVoice
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-[#D4AF37] text-[#09090B]'
                }`}
              >
                {recordingVoice ? (
                  <Square className="w-8 h-8 fill-current" />
                ) : (
                  <Mic className="w-9 h-9" />
                )}
              </button>

              <p className="text-sm font-mono-uid font-bold">
                {recordingVoice
                  ? `Recording ${formatDuration(voiceSec)} · Tap to stop`
                  : voiceDataUrl
                  ? `Recorded (${formatDuration(voiceSec)})`
                  : 'Tap mic to record a voice status'}
              </p>

              {voiceDataUrl && (
                <audio controls src={voiceDataUrl} className="w-full" />
              )}

              <input
                type="text"
                maxLength={120}
                placeholder="Caption (optional)..."
                value={voiceCaption}
                onChange={(e) => setVoiceCaption(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-xl bg-black/30 border border-white/20 text-sm text-white placeholder:text-white/60 focus:outline-none"
              />

              <button
                type="submit"
                disabled={posting || !voiceDataUrl}
                className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] text-[#09090B] text-sm font-bold disabled:opacity-50 cursor-pointer"
              >
                {posting ? 'Posting...' : 'Post Voice Status'}
              </button>
            </form>
            <div />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Story Viewer */}
      <AnimatePresence>
        {activeStory && (
          <motion.div
            data-no-tab-swipe="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black flex flex-col justify-between select-none"
            style={{
              background:
                activeStory.type === 'text' || activeStory.type === 'audio'
                  ? STATUS_GRADIENTS[activeStory.bgColor] || activeStory.bgColor
                  : '#000000',
            }}
          >
            <div className="p-4 space-y-3 bg-gradient-to-b from-black/70 to-transparent z-10">
              <div className="flex gap-1.5">
                {viewingGroup!.map((item, idx) => (
                  <div
                    key={item.id}
                    className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden"
                  >
                    {idx < viewIndex ? (
                      <div className="h-full w-full bg-white" />
                    ) : idx === viewIndex ? (
                      <motion.div
                        key={`${item.id}-${paused ? 'p' : 'r'}`}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: paused ? 0.5 : 1 }}
                        transition={{
                          duration: paused ? 0 : 5.5,
                          ease: 'linear',
                        }}
                        className="h-full w-full bg-white origin-left"
                      />
                    ) : (
                      <div className="h-full w-0 bg-white" />
                    )}
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between text-white">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={activeStory.authorName}
                    color={activeStory.authorAvatarColor}
                    avatarUrl={activeStory.authorAvatarUrl}
                    size="sm"
                  />
                  <div>
                    <p className="text-sm font-semibold">{activeStory.authorName}</p>
                    <p className="text-xs text-white/75">
                      {paused ? 'Paused' : formatChatTimestamp(activeStory.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {activeStory.authorAuthUid === selfUser.authUid && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteStatus(activeStory.id)}
                      aria-label="Delete status"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingGroup(null)}
                    aria-label="Close"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive Tap Zones + Hold to Pause */}
            <div
              className="flex-1 flex flex-col items-center justify-center p-6 relative"
              onPointerDown={() => setPaused(true)}
              onPointerUp={() => setPaused(false)}
              onPointerCancel={() => setPaused(false)}
            >
              <button
                type="button"
                aria-label="Previous status"
                onClick={goPrevStory}
                className="absolute left-0 top-0 bottom-0 w-1/3 z-10 cursor-pointer flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity"
              >
                {viewIndex > 0 && (
                  <span className="w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center">
                    <ChevronLeft className="w-5 h-5" />
                  </span>
                )}
              </button>
              <button
                type="button"
                aria-label="Next status"
                onClick={goNextStory}
                className="absolute right-0 top-0 bottom-0 w-2/3 z-10 cursor-pointer flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity"
              >
                <span className="w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center">
                  <ChevronRight className="w-5 h-5" />
                </span>
              </button>

              {activeStory.type === 'image' ? (
                <div className="flex flex-col items-center gap-3">
                  <img
                    src={activeStory.mediaData}
                    alt="Status"
                    referrerPolicy="no-referrer"
                    className="max-h-[70vh] max-w-full rounded-xl object-contain"
                  />
                  {activeStory.content && (
                    <p className="px-4 py-2 rounded-xl bg-black/60 text-white text-sm text-center max-w-md">
                      {activeStory.content}
                    </p>
                  )}
                </div>
              ) : activeStory.type === 'audio' ? (
                <div className="relative z-20 flex flex-col items-center gap-4 max-w-sm w-full bg-black/35 backdrop-blur-md p-6 rounded-3xl border border-[#D4AF37]/30">
                  <div className="w-16 h-16 rounded-full bg-[#D4AF37] text-[#09090B] flex items-center justify-center shadow-lg">
                    <Volume2 className="w-8 h-8" />
                  </div>
                  <p className="text-base font-bold text-white text-center">
                    {activeStory.content || 'Voice Status'}
                  </p>
                  {activeStory.mediaData && (
                    <audio controls autoPlay src={activeStory.mediaData} className="w-full" />
                  )}
                </div>
              ) : (
                <p className="text-2xl sm:text-3xl font-bold text-white text-center max-w-lg leading-snug">
                  {activeStory.content}
                </p>
              )}
            </div>

            <div className="p-4 flex items-center justify-center text-white/80 text-xs gap-1.5 bg-gradient-to-t from-black/60 to-transparent">
              {activeStory.authorAuthUid === selfUser.authUid ? (
                <>
                  <Eye className="w-4 h-4" />
                  <span>Viewed by {activeStory.viewCount}</span>
                </>
              ) : (
                <span>Tap sides to navigate · Hold to pause</span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
