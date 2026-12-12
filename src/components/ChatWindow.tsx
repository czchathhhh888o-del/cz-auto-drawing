import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Copy,
  Eye,
  Flame,
  Gamepad2,
  Ghost,
  Image as ImageIcon,
  Languages,
  Lock,
  Mic,
  MoreVertical,
  Paintbrush,
  Paperclip,
  Pause,
  Phone,
  Pin,
  Play,
  Plus,
  Radio,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Square,
  Star,
  Timer,
  Trash2,
  Unlock,
  UserMinus,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useBackHandler } from '../lib/backHandler';
import {
  compressImageFile,
  formatDateDivider,
  formatDuration,
  formatLastSeen,
  formatShortTime,
} from '../lib/api';
import {
  blockUser,
  deleteChatMessage,
  markViewOnceOpened,
  reactToMessage,
  toggleStarMessage,
  unblockUser,
  unfriendUser,
  updateChatPreference,
  updateConversationSettings,
  updateInteractiveMessageData,
} from '../lib/czStore';
import {
  playAudioWithVoiceEffect,
  playSoundboardClip,
  playWalkieBeep,
  startSpeechTranscriptCapture,
  triggerNudgeFeedback,
  VOICE_EFFECTS,
  type SoundClipId,
  type SpeechCaptureHandle,
} from '../lib/funAudio';
import { TRANSLATE_LANGS, translateMessageText } from '../lib/translate';
import type {
  ChatHubTool,
  ChatMessage,
  ChatMessageType,
  ChatSummary,
  ChatWallpaper,
  PublicUser,
  SelfUser,
  VoiceEffectType,
} from '../types';
import { Avatar } from './Avatar';
import {
  detectRainEffectFromText,
  DoodlePadModal,
  GameLauncherModal,
  InteractiveGameCard,
  InteractivePollCard,
  PollCreatorModal,
  ScheduleModal,
  SoundboardTray,
  ViewOnceModal,
  type RainEffectKind,
} from './ChatFunTools';

interface ChatWindowProps {
  selfUser: SelfUser;
  chat: ChatSummary;
  messages: ChatMessage[];
  isPeerTyping: boolean;
  wallpaper: ChatWallpaper;
  isLockedChat?: boolean;
  onToggleLockChat?: () => void;
  onTriggerRain?: (kind: RainEffectKind) => void;
  onScheduleMessage?: (content: string, sendAt: number) => void;
  scheduledCount?: number;
  launchTool?: ChatHubTool | null;
  onToolLaunched?: () => void;
  onBack: () => void;
  onSendMessage: (payload: {
    type: Exclude<ChatMessageType, 'system'>;
    content: string;
    mediaData?: string;
    meta?: string;
    replyToId?: string;
    disappearSec?: number;
    vanishMode?: boolean;
  }) => Promise<void>;
  onTyping: (isTyping: boolean) => void;
  onStartCall: (peer: PublicUser, callType: 'audio' | 'video') => void;
  onRefreshChats: () => void;
  onRefreshMessages: () => void;
}

const QUICK_EMOJIS = ['❤️', '👍', '😂', '😮', '😢', '🙏', '🔥', '👏', '🎉', '🤝', '😎', '✅'];
const WAVE_HEIGHTS = [35, 65, 90, 50, 80, 40, 95, 60, 45, 85, 70, 35, 75, 55, 90, 50, 65, 40];

function renderSafeMessageText(text: string, searchQuery: string): React.ReactNode {
  const urlRegex = /(https?:\/\/[^\s<>"']+)/g;
  const parts = text.split(urlRegex);
  const q = searchQuery.trim().toLowerCase();

  const highlightChunk = (chunk: string, keyPrefix: string): React.ReactNode => {
    if (!q) return chunk;
    const lower = chunk.toLowerCase();
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    let idx = lower.indexOf(q, cursor);
    let matchCount = 0;
    while (idx !== -1) {
      if (idx > cursor) {
        nodes.push(chunk.slice(cursor, idx));
      }
      nodes.push(
        <mark
          key={`${keyPrefix}-m-${matchCount++}`}
          className="bg-[#F3D578]/70 dark:bg-[#D4AF37]/45 text-[#0B0B0E] dark:text-white rounded px-0.5"
        >
          {chunk.slice(idx, idx + q.length)}
        </mark>
      );
      cursor = idx + q.length;
      idx = lower.indexOf(q, cursor);
    }
    if (cursor < chunk.length) {
      nodes.push(chunk.slice(cursor));
    }
    return nodes;
  };

  return parts.map((part, i) => {
    if (/^https?:\/\/[^\s<>"']+$/.test(part)) {
      return (
        <a
          key={`url-${i}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-[#9A6F07] dark:decoration-[#E5C158] text-[#9A6F07] dark:text-[#E5C158] break-all hover:opacity-80"
        >
          {highlightChunk(part, `u-${i}`)}
        </a>
      );
    }
    return <React.Fragment key={`txt-${i}`}>{highlightChunk(part, `t-${i}`)}</React.Fragment>;
  });
}

const VoiceNotePlayer: React.FC<{
  src: string;
  isMine: boolean;
  voiceEffect?: VoiceEffectType;
  transcript?: string;
  isWalkie?: boolean;
}> = ({ src, isMine, voiceEffect = 'normal', transcript = '', isWalkie = false }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopFxRef = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [showTranscript, setShowTranscript] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onLoaded = () => {
      if (Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
      stopFxRef.current?.();
      stopFxRef.current = null;
    };
  }, [src]);

  const togglePlay = async () => {
    if (playing) {
      stopFxRef.current?.();
      stopFxRef.current = null;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setPlaying(false);
      return;
    }

    if (voiceEffect !== 'normal') {
      try {
        setPlaying(true);
        const stopFn = await playAudioWithVoiceEffect(src, voiceEffect, () => {
          setPlaying(false);
          stopFxRef.current = null;
        });
        stopFxRef.current = stopFn;
        return;
      } catch {
        setPlaying(false);
      }
    }

    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.playbackRate = speed;
      await audio.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  const cycleSpeed = () => {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const fxDef =
    voiceEffect !== 'normal'
      ? VOICE_EFFECTS.find((v) => v.id === voiceEffect)
      : null;

  return (
    <div className="mb-1.5 min-w-[180px] sm:min-w-[240px] max-w-full pr-6">
      <div className="flex items-center gap-2 sm:gap-2.5">
        <audio ref={audioRef} src={src} preload="metadata" />
        <button
          type="button"
          onClick={() => void togglePlay()}
          aria-label={playing ? 'Pause voice note' : 'Play voice note'}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-xs ${
            isWalkie
              ? 'bg-emerald-500 text-white hover:bg-emerald-600'
              : isMine
                ? 'bg-[#D4AF37] text-[#09090B] hover:bg-[#C19A24]'
                : 'bg-[#0A0A0C] dark:bg-[#D4AF37] text-[#F3D578] dark:text-[#09090B] hover:bg-neutral-800 dark:hover:bg-[#C19A24]'
          }`}
        >
          {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <div className="flex-1 min-w-0">
          <div
            className="flex items-center gap-[3px] h-7 cursor-pointer"
            onClick={(e) => {
              if (!audioRef.current || !duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              audioRef.current.currentTime = ratio * duration;
              setCurrentTime(ratio * duration);
            }}
          >
            {WAVE_HEIGHTS.map((h, idx) => {
              const barProgress = (idx + 1) / WAVE_HEIGHTS.length;
              const filled = barProgress <= progress;
              return (
                <span
                  key={idx}
                  className={`flex-1 rounded-full transition-colors ${
                    filled
                      ? isWalkie
                        ? 'bg-emerald-500'
                        : 'bg-[#9A6F07] dark:bg-[#D4AF37]'
                      : 'bg-black/20 dark:bg-white/25'
                  }`}
                  style={{ height: `${h}%` }}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] font-mono-uid text-[#57534E] dark:text-[#A1A1AA] mt-0.5">
            <span className="flex items-center gap-1">
              {formatDuration(Math.floor(playing ? currentTime : duration || currentTime))}
              {fxDef && (
                <span className="px-1 rounded bg-[#D4AF37]/20 text-[#9A6F07] dark:text-[#F3D578] font-sans font-bold">
                  {fxDef.emoji} {fxDef.label}
                </span>
              )}
            </span>
            <div className="flex items-center gap-1">
              {transcript && (
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 font-sans font-bold text-[#9A6F07] dark:text-[#F3D578] cursor-pointer"
                >
                  {showTranscript ? 'Hide Text' : 'Read Text'}
                </button>
              )}
              <button
                type="button"
                onClick={cycleSpeed}
                className="px-1.5 py-0.5 rounded bg-black/8 dark:bg-white/10 font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] cursor-pointer"
              >
                {speed}x
              </button>
            </div>
          </div>
        </div>
      </div>
      {showTranscript && transcript && (
        <p className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-xs italic text-[#0B0B0E] dark:text-[#FAFAFA]">
          &ldquo;{transcript}&rdquo;
        </p>
      )}
    </div>
  );
};

function parseVoiceMeta(raw?: string): {
  transcript: string;
  voiceEffect: VoiceEffectType;
} {
  if (!raw) return { transcript: '', voiceEffect: 'normal' };
  try {
    const parsed = JSON.parse(raw) as {
      transcript?: string;
      voiceEffect?: VoiceEffectType;
    };
    return {
      transcript: typeof parsed.transcript === 'string' ? parsed.transcript : '',
      voiceEffect: parsed.voiceEffect || 'normal',
    };
  } catch {
    return { transcript: '', voiceEffect: 'normal' };
  }
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  selfUser,
  chat,
  messages,
  isPeerTyping,
  wallpaper,
  isLockedChat = false,
  onToggleLockChat,
  onTriggerRain,
  onScheduleMessage,
  scheduledCount = 0,
  launchTool = null,
  onToolLaunched,
  onBack,
  onSendMessage,
  onTyping,
  onStartCall,
  onRefreshChats,
  onRefreshMessages,
}) => {
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showContactInfo, setShowContactInfo] = useState(false);
  const [infoTab, setInfoTab] = useState<'overview' | 'media' | 'starred'>('overview');
  const [activeMsgMenu, setActiveMsgMenu] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingMode, setRecordingMode] = useState<'audio' | 'walkie'>('audio');
  const [recordSec, setRecordSec] = useState(0);
  const [voiceEffect, setVoiceEffect] = useState<VoiceEffectType>('normal');
  const [errorBanner, setErrorBanner] = useState('');

  // Fun & Privacy tools state
  const [showFunTray, setShowFunTray] = useState(false);
  const [showSoundboard, setShowSoundboard] = useState(false);
  const [showDoodle, setShowDoodle] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [showGames, setShowGames] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [activeViewOnce, setActiveViewOnce] = useState<ChatMessage | null>(null);
  const [nudgeShake, setNudgeShake] = useState(false);

  // Live Translate state
  const [translateLang, setTranslateLang] = useState<string>('off');
  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({});

  // In-chat search & scroll enhancements
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const typingTimeoutRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);
  const speechCaptureRef = useRef<SpeechCaptureHandle | null>(null);
  const recordingModeRef = useRef<'audio' | 'walkie'>('audio');
  const voiceEffectRef = useRef<VoiceEffectType>('normal');
  const viewOnceInputRef = useRef<HTMLInputElement | null>(null);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const convInitIdRef = useRef<string>('');

  voiceEffectRef.current = voiceEffect;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, chat.peer.uid, isPeerTyping]);

  useEffect(() => {
    setSearchOpen(false);
    setChatSearch('');
    setReplyTo(null);
    setActiveMsgMenu(null);
    setShowFunTray(false);
    setShowSoundboard(false);
    setTranslatedMap({});
    seenMsgIdsRef.current = new Set();
    convInitIdRef.current = '';
  }, [chat.convId]);

  // Trigger Nudge Shake, Walkie-Talkie Auto-Play & Emoji Rain on fresh incoming messages
  useEffect(() => {
    if (convInitIdRef.current !== chat.convId) {
      convInitIdRef.current = chat.convId;
      seenMsgIdsRef.current = new Set(messages.map((m) => m.id));
      return;
    }
    const fresh = messages.filter((m) => !seenMsgIdsRef.current.has(m.id));
    if (fresh.length === 0) return;
    fresh.forEach((m) => seenMsgIdsRef.current.add(m.id));

    for (const m of fresh) {
      if (m.deletedForEveryone) continue;
      const isIncoming = m.senderAuthUid !== selfUser.authUid;

      if (m.type === 'nudge' && isIncoming) {
        triggerNudgeFeedback();
        setNudgeShake(true);
        window.setTimeout(() => setNudgeShake(false), 650);
      }

      if (m.type === 'walkie' && isIncoming && m.mediaData) {
        playWalkieBeep('start');
        try {
          const a = new Audio(m.mediaData);
          void a.play().catch(() => {});
        } catch {
          // autoplay blocked by OS until tap
        }
      }

      if (m.type === 'sound' && isIncoming && m.mediaData) {
        playSoundboardClip(m.mediaData as SoundClipId);
      }

      if (m.type === 'text' && m.content) {
        const rain = detectRainEffectFromText(m.content);
        if (rain) onTriggerRain?.(rain);
      }
    }
  }, [messages, chat.convId, selfUser.authUid, onTriggerRain]);

  // Auto Live Translate text messages when language is selected
  useEffect(() => {
    if (translateLang === 'off') return;
    let cancelled = false;
    const targets = messages
      .filter((m) => m.type === 'text' && !m.deletedForEveryone && m.content.trim())
      .slice(-25);

    for (const m of targets) {
      const key = `${m.id}:${translateLang}`;
      if (translatedMap[key]) continue;
      void translateMessageText(m.content, translateLang)
        .then((res) => {
          if (!cancelled && res && res !== m.content) {
            setTranslatedMap((prev) => ({ ...prev, [key]: res }));
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [translateLang, messages, translatedMap]);

  useBackHandler(showMenu, () => setShowMenu(false));
  useBackHandler(searchOpen, () => {
    setSearchOpen(false);
    setChatSearch('');
  });
  useBackHandler(showEmojiPicker, () => setShowEmojiPicker(false));
  useBackHandler(showFunTray, () => setShowFunTray(false));
  useBackHandler(showSoundboard, () => setShowSoundboard(false));
  useBackHandler(showContactInfo, () => setShowContactInfo(false));
  useBackHandler(Boolean(activeMsgMenu), () => setActiveMsgMenu(null));
  useBackHandler(Boolean(lightboxImg), () => setLightboxImg(null));

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      speechCaptureRef.current?.stop();
    };
  }, []);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 240);
  };

  const jumpToMessage = (id: string) => {
    const el = msgRefs.current.get(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(id);
    window.setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === id ? null : cur));
    }, 1700);
  };

  const handleInputChange = (val: string) => {
    setText(val);
    onTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      onTyping(false);
    }, 1500);
  };

  const handleSendText = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setErrorBanner('');
    setSending(true);
    onTyping(false);
    const rain = detectRainEffectFromText(trimmed);
    if (rain) onTriggerRain?.(rain);
    try {
      await onSendMessage({
        type: 'text',
        content: trimmed,
        replyToId: replyTo?.id,
      });
      setText('');
      setReplyTo(null);
      setShowEmojiPicker(false);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Message failed.');
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    asViewOnce = false
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorBanner('');
    setSending(true);
    setShowFunTray(false);
    try {
      const compressed = await compressImageFile(file, 900, 0.72);
      await onSendMessage({
        type: asViewOnce ? 'view_once' : 'image',
        content: asViewOnce ? 'View-once photo' : 'Photo',
        mediaData: compressed,
        replyToId: replyTo?.id,
      });
      setReplyTo(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not send photo.');
    } finally {
      setSending(false);
    }
  };

  const cancelVoiceRecording = () => {
    discardRecordingRef.current = true;
    speechCaptureRef.current?.stop();
    speechCaptureRef.current = null;
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
    setRecordSec(0);
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
  };

  const toggleVoiceRecording = async (mode: 'audio' | 'walkie' = 'audio') => {
    if (recording && mediaRecorderRef.current) {
      discardRecordingRef.current = false;
      if (recordingModeRef.current === 'walkie') {
        playWalkieBeep('end');
      }
      mediaRecorderRef.current.stop();
      setRecording(false);
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      return;
    }

    setErrorBanner('');
    discardRecordingRef.current = false;
    recordingModeRef.current = mode;
    setRecordingMode(mode);
    if (mode === 'walkie') {
      playWalkieBeep('start');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      speechCaptureRef.current = startSpeechTranscriptCapture();
      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) audioChunksRef.current.push(evt.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const transcript = speechCaptureRef.current?.stop() || '';
        speechCaptureRef.current = null;
        if (discardRecordingRef.current) {
          audioChunksRef.current = [];
          setRecordSec(0);
          return;
        }
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 400) return;
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result || '');
          if (!dataUrl.startsWith('data:audio/')) return;
          if (dataUrl.length > 740_000) {
            setErrorBanner('Voice note is too long. Please keep it under ~30 seconds.');
            setRecordSec(0);
            return;
          }
          setSending(true);
          try {
            const chosenMode = recordingModeRef.current;
            const chosenFx = chosenMode === 'walkie' ? 'normal' : voiceEffectRef.current;
            const metaJson =
              transcript || chosenFx !== 'normal'
                ? JSON.stringify({ transcript, voiceEffect: chosenFx })
                : undefined;
            await onSendMessage({
              type: chosenMode,
              content:
                chosenMode === 'walkie'
                  ? `📻 Walkie-Talkie (${formatDuration(recordSec)})`
                  : `Voice note (${formatDuration(recordSec)})`,
              mediaData: dataUrl,
              meta: metaJson,
            });
          } catch (err) {
            setErrorBanner(
              err instanceof Error ? err.message : 'Failed to send voice note.'
            );
          } finally {
            setSending(false);
            setRecordSec(0);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSec(0);
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
    } catch {
      speechCaptureRef.current?.stop();
      speechCaptureRef.current = null;
      setErrorBanner('Microphone permission is needed to record voice notes.');
    }
  };

  const handleSendNudge = async () => {
    if (sending) return;
    setShowFunTray(false);
    triggerNudgeFeedback();
    setNudgeShake(true);
    window.setTimeout(() => setNudgeShake(false), 650);
    await onSendMessage({
      type: 'nudge',
      content: '⚡ Sent a Nudge!',
    });
  };

  const handleTranslateSingle = async (msg: ChatMessage) => {
    setActiveMsgMenu(null);
    const target = translateLang === 'off' ? 'en' : translateLang;
    try {
      const res = await translateMessageText(msg.content, target);
      setTranslatedMap((prev) => ({ ...prev, [`${msg.id}:${target}`]: res }));
      if (translateLang === 'off') {
        setTranslateLang(target);
      }
    } catch {
      setErrorBanner('Translation unavailable right now.');
    }
  };

  const handleCycleDisappear = async () => {
    setShowMenu(false);
    const order = [0, 30, 300, 86400];
    const idx = order.indexOf(chat.disappearSec || 0);
    const next = order[(idx + 1) % order.length];
    await updateConversationSettings(selfUser, chat.peer, { disappearSec: next });
  };

  const handleToggleVanish = async () => {
    setShowMenu(false);
    await updateConversationSettings(selfUser, chat.peer, {
      vanishMode: !chat.vanishMode,
    });
  };

  const handleClearBoth = async () => {
    setShowMenu(false);
    await updateConversationSettings(selfUser, chat.peer, {
      clearedBothAt: Date.now(),
    });
    onRefreshMessages();
    onRefreshChats();
  };

  const handleReact = async (msg: ChatMessage, emoji: string) => {
    setActiveMsgMenu(null);
    await reactToMessage(selfUser.authUid, chat.convId, msg, emoji);
    onRefreshMessages();
  };

  const handleStar = async (msg: ChatMessage) => {
    setActiveMsgMenu(null);
    await toggleStarMessage(selfUser.authUid, chat.convId, msg);
    onRefreshMessages();
  };

  const handleDeleteMsg = async (
    msg: ChatMessage,
    scope: 'me' | 'everyone'
  ) => {
    setActiveMsgMenu(null);
    const isLatest =
      messages.length > 0 && messages[messages.length - 1].id === msg.id;
    await deleteChatMessage(selfUser.authUid, chat.convId, msg, scope, isLatest);
    onRefreshMessages();
    onRefreshChats();
  };

  const handleChatPref = async (patch: {
    pinned?: boolean;
    muted?: boolean;
    archived?: boolean;
    clearChat?: boolean;
  }) => {
    setShowMenu(false);
    await updateChatPreference(selfUser.authUid, chat.peer.authUid, patch, {
      pinned: chat.pinned,
      muted: chat.muted,
      archived: chat.archived,
      clearedAt: chat.clearedAt,
    });
    onRefreshChats();
    if (patch.clearChat) {
      onRefreshMessages();
    }
  };

  const handleUnfriend = async () => {
    setShowMenu(false);
    await unfriendUser(selfUser.authUid, chat.peer.authUid);
    onRefreshChats();
  };

  const handleToggleBlock = async () => {
    setShowMenu(false);
    if (chat.blockedByMe) {
      await unblockUser(selfUser.authUid, chat.peer.authUid);
    } else {
      await blockUser(selfUser, chat.peer);
    }
    onRefreshChats();
  };

  const launchHandlerRef = useRef<(tool: ChatHubTool) => void>(() => {});
  launchHandlerRef.current = (tool: ChatHubTool) => {
    switch (tool) {
      case 'doodle':
        setShowDoodle(true);
        break;
      case 'poll':
        setShowPoll(true);
        break;
      case 'games':
        setShowGames(true);
        break;
      case 'soundboard':
        setShowSoundboard(true);
        break;
      case 'schedule':
        setShowSchedule(true);
        break;
      case 'view_once':
        setShowFunTray(true);
        break;
      case 'nudge':
        if (chat.isFriend && !chat.blockedByMe && !chat.blockedByPeer) {
          void handleSendNudge();
        }
        break;
      case 'translate':
        setTranslateLang((prev) => (prev === 'off' ? 'ur' : prev));
        setShowMenu(true);
        break;
      case 'voice_fx':
        if (!recording && chat.isFriend && !chat.blockedByMe && !chat.blockedByPeer) {
          void toggleVoiceRecording('audio');
        }
        break;
      case 'walkie':
        if (!recording && chat.isFriend && !chat.blockedByMe && !chat.blockedByPeer) {
          void toggleVoiceRecording('walkie');
        }
        break;
      case 'disappear':
        void handleCycleDisappear();
        break;
      case 'vanish':
        void handleToggleVanish();
        break;
      case 'lock_chat':
        onToggleLockChat?.();
        break;
      case 'clear_both':
        setShowMenu(true);
        break;
      case 'open_chat':
      default:
        break;
    }
  };

  useEffect(() => {
    if (!launchTool) return;
    const t = launchTool;
    onToolLaunched?.();
    const timer = window.setTimeout(() => {
      launchHandlerRef.current(t);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [launchTool, chat.convId, onToolLaunched]);

  const wallpaperClass =
    wallpaper === 'emerald'
      ? 'chat-wallpaper-emerald-light dark:chat-wallpaper-emerald-dark'
      : wallpaper === 'slate'
        ? 'chat-wallpaper-slate-light dark:chat-wallpaper-slate-dark'
        : wallpaper === 'sand'
          ? 'chat-wallpaper-sand-light dark:chat-wallpaper-sand-dark'
          : 'chat-wallpaper-light dark:chat-wallpaper-dark';

  const canMessage =
    chat.isFriend && !chat.blockedByMe && !chat.blockedByPeer;

  const messageMap = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);

  const trimmedChatSearch = chatSearch.trim().toLowerCase();
  const displayedMessages = useMemo(() => {
    if (!trimmedChatSearch) return messages;
    return messages.filter(
      (m) =>
        !m.deletedForEveryone &&
        m.content.toLowerCase().includes(trimmedChatSearch)
    );
  }, [messages, trimmedChatSearch]);

  const sharedMedia = useMemo(
    () =>
      messages.filter(
        (m) => m.type === 'image' && Boolean(m.mediaData) && !m.deletedForEveryone
      ),
    [messages]
  );

  const starredMessages = useMemo(
    () => messages.filter((m) => m.starred && !m.deletedForEveryone),
    [messages]
  );

  const disappearLabel =
    chat.disappearSec === 30
      ? '30s'
      : chat.disappearSec === 300
        ? '5m'
        : chat.disappearSec === 86400
          ? '24h'
          : 'Off';

  return (
    <motion.div
      animate={nudgeShake ? { x: [-9, 9, -7, 7, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.45 }}
      className="flex flex-col h-full w-full relative overflow-hidden"
    >
      {/* Chat Top Header */}
      <header className="h-[56px] px-1.5 sm:px-4 bg-white/95 dark:bg-[#101014]/95 backdrop-blur-md text-[#0B0B0E] dark:text-[#FAFAFA] flex items-center justify-between gap-1 sm:gap-2 shrink-0 z-20 border-b border-neutral-200/80 dark:border-[#2A261C]">
        <div className="flex items-center gap-1 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to chats"
            className="md:hidden min-h-[44px] min-w-[38px] sm:min-w-[44px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setInfoTab('overview');
              setShowContactInfo(true);
            }}
            className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer"
          >
            <Avatar
              name={chat.peer.displayName}
              color={chat.peer.avatarColor}
              avatarUrl={chat.peer.avatarUrl}
              size="sm"
              online={chat.peer.isOnline}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-[14px] sm:text-[15px] font-semibold truncate leading-tight">
                  {chat.peer.displayName}
                </p>
                {chat.streakCount > 0 && (
                  <span
                    title={`${chat.streakCount}-day chat streak`}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#FAF2D6] dark:bg-[#D4AF37]/20 text-[10px] font-bold text-[#9A6F07] dark:text-[#F3D578] shrink-0"
                  >
                    <Flame className="w-3 h-3" />
                    {chat.streakCount}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] truncate">
                {isPeerTyping ? (
                  <span className="text-[#9A6F07] dark:text-[#E5C158] font-semibold">
                    typing...
                  </span>
                ) : chat.peer.mood ? (
                  `${chat.peer.mood} · ${chat.peer.isOnline ? 'online' : formatLastSeen(chat.peer.lastSeen)}`
                ) : chat.peer.isOnline ? (
                  `online · ${chat.peer.uid}`
                ) : (
                  `${formatLastSeen(chat.peer.lastSeen)}`
                )}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-0 sm:gap-0.5 shrink-0 relative text-[#57534E] dark:text-[#A1A1AA]">
          {/* Compact Auto-Translate Dropdown */}
          <label
            title="Auto-Translate chat"
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAF8F2] dark:bg-[#17171D] border border-neutral-200 dark:border-neutral-800 text-[11px] font-semibold mr-1 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158]" />
            <select
              value={translateLang}
              onChange={(e) => setTranslateLang(e.target.value)}
              aria-label="Translate language"
              className="bg-transparent focus:outline-none cursor-pointer text-[#0B0B0E] dark:text-[#FAFAFA]"
            >
              {TRANSLATE_LANGS.map((l) => (
                <option key={l.code} value={l.code} className="bg-white dark:bg-[#17171D]">
                  {l.code === 'off' ? 'Translate: Off' : l.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              setChatSearch('');
            }}
            title="Search in chat"
            aria-label="Search in chat"
            className={`min-h-[44px] min-w-[36px] sm:min-w-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 hover:text-[#0B0B0E] dark:hover:text-white cursor-pointer transition-colors ${
              searchOpen ? 'bg-[#FAF2D6] dark:bg-[#1E1A0F] text-[#9A6F07] dark:text-[#E5C158]' : ''
            }`}
          >
            <Search className="w-4.5 h-4.5" />
          </button>
          <button
            type="button"
            disabled={!canMessage}
            onClick={() => onStartCall(chat.peer, 'video')}
            title="Video Call"
            aria-label="Video Call"
            className="min-h-[44px] min-w-[36px] sm:min-w-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 hover:text-[#9A6F07] dark:hover:text-[#E5C158] disabled:opacity-40 cursor-pointer transition-colors"
          >
            <Video className="w-5 h-5" />
          </button>
          <button
            type="button"
            disabled={!canMessage}
            onClick={() => onStartCall(chat.peer, 'audio')}
            title="Voice Call"
            aria-label="Voice Call"
            className="min-h-[44px] min-w-[36px] sm:min-w-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 hover:text-[#9A6F07] dark:hover:text-[#E5C158] disabled:opacity-40 cursor-pointer transition-colors"
          >
            <Phone className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowMenu((m) => !m)}
            aria-label="Chat options"
            className="min-h-[44px] min-w-[36px] sm:min-w-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 hover:text-[#0B0B0E] dark:hover:text-white cursor-pointer transition-colors"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {showMenu && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setShowMenu(false)}
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="absolute right-1 top-12 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white dark:bg-[#17171D] text-[#0B0B0E] dark:text-[#FAFAFA] shadow-2xl border border-neutral-200 dark:border-[#2A261C] py-1.5 z-30 text-sm max-h-[80vh] overflow-y-auto"
              >
                <div className="sm:hidden px-4 py-2 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158]" />
                    Auto Translate
                  </span>
                  <select
                    value={translateLang}
                    onChange={(e) => setTranslateLang(e.target.value)}
                    className="text-xs font-bold bg-[#FAF8F2] dark:bg-[#101014] px-2 py-1 rounded-lg"
                  >
                    {TRANSLATE_LANGS.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setInfoTab('overview');
                    setShowContactInfo(true);
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                  Contact &amp; UID Info
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setInfoTab('media');
                    setShowContactInfo(true);
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                  Media &amp; Starred ({sharedMedia.length + starredMessages.length})
                </button>
                {onToggleLockChat && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onToggleLockChat();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                  >
                    {isLockedChat ? (
                      <Unlock className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                    )}
                    {isLockedChat ? 'Unlock Chat' : 'Lock Chat with PIN'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCycleDisappear()}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Timer className="w-4 h-4" /> Disappearing Timer
                  </span>
                  <span className="text-xs font-bold text-[#9A6F07] dark:text-[#E5C158]">
                    {disappearLabel}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleVanish()}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Ghost className="w-4 h-4" /> Vanish Mode
                  </span>
                  <span className="text-xs font-bold text-[#9A6F07] dark:text-[#E5C158]">
                    {chat.vanishMode ? 'ON' : 'Off'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleChatPref({ pinned: !chat.pinned })}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                >
                  <Pin className="w-4 h-4" />
                  {chat.pinned ? 'Unpin Chat' : 'Pin Chat'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleChatPref({ muted: !chat.muted })}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                >
                  <VolumeX className="w-4 h-4" />
                  {chat.muted ? 'Unmute Notifications' : 'Mute Notifications'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleChatPref({ clearChat: true })}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear for Me
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearBoth()}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 text-amber-600 dark:text-amber-400 flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear for Both Sides
                </button>
                {chat.isFriend && (
                  <button
                    type="button"
                    onClick={() => void handleUnfriend()}
                    className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 text-amber-600 dark:text-amber-400 flex items-center gap-2.5 cursor-pointer"
                  >
                    <UserMinus className="w-4 h-4" />
                    Unfriend
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleToggleBlock()}
                  className="w-full px-4 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-white/5 text-red-600 dark:text-red-400 flex items-center gap-2.5 cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  {chat.blockedByMe ? 'Unblock User' : 'Block User'}
                </button>
              </motion.div>
            </>
          )}
        </div>
      </header>

      {/* In-Chat Search Bar */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-white/95 dark:bg-[#101014]/95 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800 overflow-hidden z-10"
          >
            <div className="px-3 py-2 flex items-center gap-2">
              <Search className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158] shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search messages in this chat..."
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                className="flex-1 min-w-0 bg-transparent text-sm text-[#0B0B0E] dark:text-[#FAFAFA] placeholder:text-[#78716C] focus:outline-none"
              />
              {trimmedChatSearch && (
                <span className="text-[11px] font-mono-uid text-[#57534E] dark:text-[#A1A1AA] shrink-0">
                  {displayedMessages.length} found
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setChatSearch('');
                }}
                aria-label="Close chat search"
                className="min-h-[36px] min-w-[36px] rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-[#57534E] dark:text-[#A1A1AA]" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages Feed */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        className={`flex-1 overflow-y-auto scrollbar-thin px-3 sm:px-6 md:px-12 py-4 space-y-1.5 relative ${wallpaperClass}`}
      >
        <div className="flex flex-wrap justify-center gap-1.5 my-2">
          <span className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] bg-white/85 dark:bg-[#141419]/90 backdrop-blur-sm px-3.5 py-1 rounded-xl shadow-2xs border border-black/[0.05] dark:border-[#D4AF37]/15 text-center">
            UID-to-UID private chat · No phone numbers shared
          </span>
          {(chat.vanishMode || chat.disappearSec > 0) && (
            <span className="text-[11px] font-bold text-[#9A6F07] dark:text-[#F3D578] bg-[#FAF2D6]/90 dark:bg-[#221C0D]/90 px-3 py-1 rounded-xl border border-[#D4AF37]/30 flex items-center gap-1">
              {chat.vanishMode ? (
                <>
                  <Ghost className="w-3.5 h-3.5" /> Vanish Mode Active (90s)
                </>
              ) : (
                <>
                  <Timer className="w-3.5 h-3.5" /> Disappearing: {disappearLabel}
                </>
              )}
            </span>
          )}
          {scheduledCount > 0 && (
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-3 py-1 rounded-xl border border-emerald-500/30 flex items-center gap-1">
              <Clock className="w-3 h-3" /> {scheduledCount} scheduled
            </span>
          )}
        </div>

        {displayedMessages.length === 0 && trimmedChatSearch && (
          <div className="py-12 text-center">
            <span className="text-xs px-3.5 py-2 rounded-xl bg-white/90 dark:bg-[#141419] text-[#57534E] dark:text-[#A1A1AA] shadow-xs">
              No messages match &ldquo;{chatSearch}&rdquo;
            </span>
          </div>
        )}

        {displayedMessages.map((msg, idx) => {
          const prev = displayedMessages[idx - 1];
          const showDate =
            !prev ||
            new Date(prev.createdAt).toDateString() !==
              new Date(msg.createdAt).toDateString();
          const isMine = msg.senderAuthUid === selfUser.authUid;
          const repliedMsg = msg.replyToId ? messageMap.get(msg.replyToId) : null;
          const reactionValues = Object.values(msg.reactions || {});
          const voiceMeta =
            msg.type === 'audio' || msg.type === 'walkie'
              ? parseVoiceMeta(msg.meta)
              : null;
          const translatedText =
            translateLang !== 'off'
              ? translatedMap[`${msg.id}:${translateLang}`]
              : undefined;

          return (
            <React.Fragment key={msg.id}>
              {showDate && (
                <div className="flex justify-center my-3">
                  <span className="text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] bg-white/90 dark:bg-[#141419]/90 backdrop-blur-sm px-3 py-1 rounded-xl shadow-2xs border border-black/[0.04] dark:border-white/[0.05]">
                    {formatDateDivider(msg.createdAt)}
                  </span>
                </div>
              )}

              <motion.div
                ref={(el) => {
                  if (el) msgRefs.current.set(msg.id, el);
                  else msgRefs.current.delete(msg.id);
                }}
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`flex ${isMine ? 'justify-end' : 'justify-start'} group relative`}
              >
                <div
                  className={`relative max-w-[85%] sm:max-w-[68%] rounded-2xl px-3.5 py-2 shadow-xs text-[14.5px] leading-snug ${
                    highlightedMsgId === msg.id ? 'msg-highlight-flash' : ''
                  } ${
                    isMine
                      ? 'bg-[#FAF2D6] dark:bg-[#221C0D] border border-[#E7D49C] dark:border-[#D4AF37]/30 text-[#0B0B0E] dark:text-[#FAFAFA] rounded-tr-xs'
                      : 'bg-white dark:bg-[#141419] border border-neutral-200/80 dark:border-neutral-800 text-[#0B0B0E] dark:text-[#FAFAFA] rounded-tl-xs'
                  }`}
                >
                  {/* Reply Quote (click to jump) */}
                  {repliedMsg && (
                    <button
                      type="button"
                      onClick={() => jumpToMessage(repliedMsg.id)}
                      className="w-full text-left mb-1.5 px-2.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-black/30 border border-black/[0.06] dark:border-[#D4AF37]/20 text-xs cursor-pointer hover:bg-black/[0.08] transition-colors"
                    >
                      <p className="font-semibold text-[#9A6F07] dark:text-[#E5C158]">
                        {repliedMsg.senderAuthUid === selfUser.authUid
                          ? 'You'
                          : chat.peer.displayName}
                      </p>
                      <p className="truncate text-[#57534E] dark:text-[#A1A1AA]">
                        {repliedMsg.content}
                      </p>
                    </button>
                  )}

                  {/* Deleted Label */}
                  {msg.deletedForEveryone ? (
                    <p className="italic text-[#78716C] dark:text-[#A1A1AA] text-sm pr-12">
                      This message was deleted
                    </p>
                  ) : (
                    <>
                      {/* Image or Doodle */}
                      {(msg.type === 'image' || msg.type === 'doodle') &&
                        msg.mediaData && (
                          <button
                            type="button"
                            onClick={() => setLightboxImg(msg.mediaData)}
                            className="block mb-1.5 rounded-xl overflow-hidden cursor-pointer"
                          >
                            <img
                              src={msg.mediaData}
                              alt={msg.type === 'doodle' ? 'Sketch doodle' : 'Shared attachment'}
                              referrerPolicy="no-referrer"
                              className="max-h-72 w-auto rounded-xl object-cover"
                            />
                            {msg.type === 'doodle' && msg.content && (
                              <span className="block text-left text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-1">
                                🎨 {msg.content}
                              </span>
                            )}
                          </button>
                        )}

                      {/* View-Once Photo */}
                      {msg.type === 'view_once' && (
                        <button
                          type="button"
                          disabled={!msg.mediaData}
                          onClick={() => {
                            if (msg.mediaData) setActiveViewOnce(msg);
                          }}
                          className={`mb-1 px-3.5 py-2.5 rounded-xl border flex items-center gap-2 text-xs font-bold ${
                            msg.mediaData
                              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#9A6F07] dark:text-[#F3D578] cursor-pointer'
                              : 'bg-black/[0.04] dark:bg-white/[0.04] border-transparent text-[#78716C] cursor-default italic'
                          }`}
                        >
                          <Eye className="w-4 h-4" />
                          <span>
                            {msg.mediaData ? 'Tap to View Once Photo' : 'Opened & Burned'}
                          </span>
                        </button>
                      )}

                      {/* Audio / Walkie-Talkie */}
                      {(msg.type === 'audio' || msg.type === 'walkie') &&
                        msg.mediaData && (
                          <VoiceNotePlayer
                            src={msg.mediaData}
                            isMine={isMine}
                            isWalkie={msg.type === 'walkie'}
                            voiceEffect={voiceMeta?.voiceEffect || 'normal'}
                            transcript={voiceMeta?.transcript || ''}
                          />
                        )}

                      {/* Live Poll */}
                      {msg.type === 'poll' && msg.mediaData && (
                        <InteractivePollCard
                          rawData={msg.mediaData}
                          selfAuthUid={selfUser.authUid}
                          onVote={(nextJson) =>
                            void updateInteractiveMessageData(
                              chat.convId,
                              msg.id,
                              nextJson
                            )
                          }
                        />
                      )}

                      {/* Mini-Game */}
                      {msg.type === 'game' && msg.mediaData && (
                        <InteractiveGameCard
                          rawData={msg.mediaData}
                          selfAuthUid={selfUser.authUid}
                          peerName={chat.peer.displayName}
                          onUpdateGame={(nextJson) =>
                            void updateInteractiveMessageData(
                              chat.convId,
                              msg.id,
                              nextJson
                            )
                          }
                        />
                      )}

                      {/* Nudge */}
                      {msg.type === 'nudge' && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerNudgeFeedback();
                            setNudgeShake(true);
                            window.setTimeout(() => setNudgeShake(false), 600);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-bold cursor-pointer pr-6"
                        >
                          <Zap className="w-4 h-4" />
                          <span>{msg.content}</span>
                        </button>
                      )}

                      {/* Soundboard Effect */}
                      {msg.type === 'sound' && (
                        <button
                          type="button"
                          onClick={() =>
                            playSoundboardClip((msg.mediaData as SoundClipId) || 'ding')
                          }
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#D4AF37]/20 text-xs font-bold cursor-pointer pr-6"
                        >
                          <Volume2 className="w-4 h-4 text-[#9A6F07] dark:text-[#F3D578]" />
                          <span>{msg.content}</span>
                        </button>
                      )}

                      {/* Plain Text + Optional Translation */}
                      {msg.type === 'text' && msg.content && (
                        <div className="pr-12 space-y-1">
                          <p className="whitespace-pre-wrap break-words">
                            {renderSafeMessageText(msg.content, chatSearch)}
                          </p>
                          {translatedText && (
                            <p className="text-xs px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/25 text-[#0B0B0E] dark:text-[#FAFAFA]">
                              <span className="font-bold text-[#9A6F07] dark:text-[#F3D578] mr-1">
                                🌐
                              </span>
                              {translatedText}
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {/* Timestamp + Ticks */}
                  <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#78716C] dark:text-[#A1A1AA] select-none">
                    {msg.starred && <Star className="w-3 h-3 fill-[#D4AF37] text-[#D4AF37]" />}
                    <span className="font-mono-uid">
                      {formatShortTime(msg.createdAt)}
                    </span>
                    {isMine && !msg.deletedForEveryone && (
                      <>
                        {msg.status === 'sent' && <Check className="w-3.5 h-3.5" />}
                        {msg.status === 'delivered' && (
                          <CheckCheck className="w-3.5 h-3.5" />
                        )}
                        {msg.status === 'read' && (
                          <CheckCheck className="w-3.5 h-3.5 text-[#B8860B] dark:text-[#F3D578]" />
                        )}
                      </>
                    )}
                  </div>

                  {/* Reaction Badges */}
                  {reactionValues.length > 0 && (
                    <motion.div
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="mt-1 inline-flex items-center gap-0.5 bg-white dark:bg-[#1D1D24] border border-neutral-200 dark:border-neutral-700 rounded-full px-1.5 py-0.5 text-xs shadow-xs"
                    >
                      {reactionValues.map((emoji, i) => (
                        <span key={i}>{emoji}</span>
                      ))}
                    </motion.div>
                  )}

                  {/* Message Action Trigger */}
                  {!msg.deletedForEveryone && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveMsgMenu(activeMsgMenu === msg.id ? null : msg.id)
                      }
                      aria-label="Message actions"
                      className="absolute top-1 right-1 w-7 h-7 rounded-full opacity-80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center transition-opacity cursor-pointer"
                    >
                      <Smile className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA]" />
                    </button>
                  )}

                  {activeMsgMenu === msg.id && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setActiveMsgMenu(null)}
                      />
                      <motion.div
                        initial={{ opacity: 0, scale: 0.92, y: 6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className={`absolute ${
                          isMine ? 'right-0' : 'left-0'
                        } bottom-full mb-1.5 z-30 bg-white dark:bg-[#17171D] rounded-2xl shadow-2xl border border-neutral-200 dark:border-[#2A261C] p-2 min-w-[205px] max-w-[calc(100vw-2rem)]`}
                      >
                        <div className="flex items-center justify-between gap-1 pb-2 mb-1 border-b border-neutral-100 dark:border-neutral-800">
                          {['❤️', '👍', '😂', '😮', '😢', '🙏'].map((em) => (
                            <motion.button
                              key={em}
                              whileHover={{ scale: 1.25 }}
                              whileTap={{ scale: 0.9 }}
                              type="button"
                              onClick={() => void handleReact(msg, em)}
                              className="w-8 h-8 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 text-base flex items-center justify-center cursor-pointer"
                            >
                              {em}
                            </motion.button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo(msg);
                            setActiveMsgMenu(null);
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-medium rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" /> Reply
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleStar(msg)}
                          className="w-full px-3 py-2 text-left text-xs font-medium rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />{' '}
                          {msg.starred ? 'Unstar' : 'Star message'}
                        </button>
                        {msg.type === 'text' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleTranslateSingle(msg)}
                              className="w-full px-3 py-2 text-left text-xs font-medium rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                            >
                              <Languages className="w-3.5 h-3.5" /> Translate
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(msg.content);
                                setActiveMsgMenu(null);
                              }}
                              className="w-full px-3 py-2 text-left text-xs font-medium rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" /> Copy text
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteMsg(msg, 'me')}
                          className="w-full px-3 py-2 text-left text-xs font-medium rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5 text-red-600 dark:text-red-400 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete for me
                        </button>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteMsg(msg, 'everyone')}
                            className="w-full px-3 py-2 text-left text-xs font-medium rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5 text-red-600 dark:text-red-400 flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete for everyone
                          </button>
                        )}
                      </motion.div>
                    </>
                  )}
                </div>
              </motion.div>
            </React.Fragment>
          );
        })}

        {/* Animated Typing Indicator Bubble */}
        <AnimatePresence>
          {isPeerTyping && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className="flex justify-start pt-1"
            >
              <div className="bg-white dark:bg-[#141419] border border-neutral-200/80 dark:border-neutral-800 rounded-2xl rounded-tl-xs px-3.5 py-2.5 shadow-xs inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D4AF37] typing-dot" />
                <span className="w-2 h-2 rounded-full bg-[#D4AF37] typing-dot-2" />
                <span className="w-2 h-2 rounded-full bg-[#D4AF37] typing-dot-3" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={bottomRef} />
      </div>

      {/* Floating Scroll to Bottom Button */}
      <AnimatePresence>
        {showScrollBottom && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.85, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 8 }}
            onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}
            aria-label="Scroll to latest message"
            className="absolute right-4 bottom-20 z-10 w-10 h-10 rounded-full bg-white dark:bg-[#17171D] text-[#57534E] dark:text-[#FAFAFA] border border-neutral-200 dark:border-[#D4AF37]/30 shadow-lg flex items-center justify-center cursor-pointer"
          >
            <ChevronDown className="w-5 h-5" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Error Banner */}
      {errorBanner && (
        <div className="px-4 py-2 bg-red-600 text-white text-xs flex items-center justify-between">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Reply Bar */}
      <AnimatePresence>
        {replyTo && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-3 sm:px-4 py-2 bg-[#FAF8F2]/95 dark:bg-[#0B0B0E]/95 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 overflow-hidden"
          >
            <div className="min-w-0 flex-1 rounded-xl bg-white dark:bg-[#17171D] border border-neutral-200/80 dark:border-[#D4AF37]/25 px-3 py-1.5">
              <p className="text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158]">
                Replying to{' '}
                {replyTo.senderAuthUid === selfUser.authUid
                  ? 'yourself'
                  : chat.peer.displayName}
              </p>
              <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] truncate">
                {replyTo.content}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Cancel reply"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Emoji Tray */}
      <AnimatePresence>
        {showEmojiPicker && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-3 py-2 bg-white dark:bg-[#101014] border-t border-neutral-200 dark:border-neutral-800 flex items-center gap-1 overflow-x-auto"
          >
            {QUICK_EMOJIS.map((em) => (
              <motion.button
                key={em}
                whileHover={{ scale: 1.2 }}
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={() => setText((t) => t + em)}
                className="min-h-[40px] min-w-[40px] text-xl rounded-lg hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
              >
                {em}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden input for View-Once Photo */}
      <input
        ref={viewOnceInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={sending}
        onChange={(e) => void handlePickImage(e, true)}
      />

      {/* Fun & Interactive Tray */}
      <AnimatePresence>
        {showFunTray && canMessage && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-[#FAF8F2] dark:bg-[#141419] border-t border-neutral-200 dark:border-[#2A261C] overflow-hidden"
          >
            <div className="p-2.5 grid grid-cols-4 sm:grid-cols-8 gap-1.5 text-center">
              <button
                type="button"
                onClick={() => {
                  setShowFunTray(false);
                  setShowDoodle(true);
                }}
                className="p-2 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-neutral-800 flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer hover:border-[#D4AF37]"
              >
                <Paintbrush className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                Doodle
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFunTray(false);
                  setShowPoll(true);
                }}
                className="p-2 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-neutral-800 flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer hover:border-[#D4AF37]"
              >
                <BarChart3 className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                Poll
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFunTray(false);
                  setShowGames(true);
                }}
                className="p-2 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-neutral-800 flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer hover:border-[#D4AF37]"
              >
                <Gamepad2 className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                Games
              </button>
              <button
                type="button"
                onClick={() => void handleSendNudge()}
                className="p-2 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-neutral-800 flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer hover:border-[#D4AF37]"
              >
                <Zap className="w-4 h-4 text-amber-500" />
                Nudge
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFunTray(false);
                  setShowSoundboard((s) => !s);
                }}
                className="p-2 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-neutral-800 flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer hover:border-[#D4AF37]"
              >
                <Volume2 className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                Sounds
              </button>
              <button
                type="button"
                onClick={() => viewOnceInputRef.current?.click()}
                className="p-2 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-neutral-800 flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer hover:border-[#D4AF37]"
              >
                <Eye className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                View Once
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFunTray(false);
                  onTriggerRain?.('celebrate');
                  void onSendMessage({ type: 'text', content: '🎉✨' });
                }}
                className="p-2 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-neutral-800 flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer hover:border-[#D4AF37]"
              >
                <Sparkles className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                Rain FX
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFunTray(false);
                  setShowSchedule(true);
                }}
                className="p-2 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-neutral-800 flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer hover:border-[#D4AF37]"
              >
                <Clock className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                Schedule
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Soundboard Tray */}
      {showSoundboard && canMessage && (
        <SoundboardTray
          onSelectSound={(clipId, label, emoji) => {
            setShowSoundboard(false);
            void onSendMessage({
              type: 'sound',
              content: `${emoji} ${label}`,
              mediaData: clipId,
            });
          }}
        />
      )}

      {/* Voice Effect Bar when recording normal voice note */}
      {recording && recordingMode === 'audio' && (
        <div className="px-3 py-1.5 bg-[#FAF8F2] dark:bg-[#141419] border-t border-neutral-200 dark:border-[#2A261C] flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-bold text-[#9A6F07] dark:text-[#E5C158] shrink-0">
            Voice FX:
          </span>
          {VOICE_EFFECTS.map((fx) => (
            <button
              key={fx.id}
              type="button"
              onClick={() => setVoiceEffect(fx.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                voiceEffect === fx.id
                  ? 'bg-[#D4AF37] text-[#09090B]'
                  : 'bg-white dark:bg-[#1C1C24] text-[#57534E] dark:text-[#A1A1AA]'
              }`}
            >
              {fx.emoji} {fx.label}
            </button>
          ))}
        </div>
      )}

      {/* Bottom Composer or Blocked Notice */}
      {!canMessage ? (
        <div className="p-4 bg-[#FAF8F2] dark:bg-[#101014] border-t border-neutral-200 dark:border-neutral-800 text-center text-xs text-[#57534E] dark:text-[#A1A1AA] flex flex-wrap items-center justify-center gap-3">
          {chat.blockedByMe ? (
            <>
              <span>You blocked this contact.</span>
              <button
                type="button"
                onClick={() => void handleToggleBlock()}
                className="font-bold text-[#9A6F07] dark:text-[#E5C158] underline cursor-pointer"
              >
                Tap to Unblock
              </button>
            </>
          ) : chat.blockedByPeer ? (
            <span>You cannot send messages to this user.</span>
          ) : (
            <span>You are no longer friends with this user.</span>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSendText}
          className="px-1.5 sm:px-3 py-2 bg-white/95 dark:bg-[#101014]/95 backdrop-blur-md border-t border-neutral-200/80 dark:border-[#2A261C] flex items-center gap-1 sm:gap-1.5 shrink-0"
        >
          {!recording && (
            <>
              <button
                type="button"
                onClick={() => setShowFunTray((s) => !s)}
                aria-label="Fun and privacy tools"
                title="Fun & Privacy Tools"
                className={`min-h-[42px] min-w-[36px] sm:min-w-[40px] rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                  showFunTray
                    ? 'bg-[#D4AF37] text-[#09090B]'
                    : 'text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/10'
                }`}
              >
                <Plus className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setShowEmojiPicker((s) => !s)}
                aria-label="Emoji picker"
                className="min-h-[42px] min-w-[34px] sm:min-w-[40px] rounded-full text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
              >
                <Smile className="w-5 h-5" />
              </button>

              <label
                title="Send photo"
                className="min-h-[42px] min-w-[34px] sm:min-w-[40px] rounded-full text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
              >
                <Paperclip className="w-5 h-5" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={sending}
                  onChange={(e) => void handlePickImage(e, false)}
                />
              </label>
            </>
          )}

          {recording ? (
            <>
              <button
                type="button"
                onClick={cancelVoiceRecording}
                aria-label="Cancel voice recording"
                className="min-h-[44px] min-w-[44px] rounded-full text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center cursor-pointer shrink-0"
              >
                <Trash2 className="w-5 h-5" />
              </button>
              <div className="flex-1 min-w-0 min-h-[44px] px-3 sm:px-4 rounded-full bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center justify-between gap-2 text-xs sm:text-sm text-red-600 dark:text-red-300 font-medium">
                <span className="flex items-center gap-2 truncate">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 shrink-0" />
                  <span className="truncate">
                    {recordingMode === 'walkie'
                      ? 'Walkie-Talkie Live...'
                      : 'Recording voice...'}
                  </span>
                </span>
                <span className="font-mono-uid shrink-0">{formatDuration(recordSec)}</span>
              </div>
            </>
          ) : (
            <input
              type="text"
              placeholder="Message"
              value={text}
              onChange={(e) => handleInputChange(e.target.value)}
              className="flex-1 min-w-0 min-h-[42px] px-3.5 sm:px-4 rounded-full bg-[#F4F2EC] dark:bg-[#17171D] border border-neutral-200/80 dark:border-neutral-800 text-[15px] text-[#0B0B0E] dark:text-[#FAFAFA] placeholder:text-[#78716C] dark:placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
            />
          )}

          {text.trim() ? (
            <motion.button
              type="submit"
              whileTap={{ scale: 0.92 }}
              disabled={sending}
              aria-label="Send message"
              className="min-h-[44px] min-w-[44px] rounded-full bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] flex items-center justify-center shadow-md shadow-[#D4AF37]/25 cursor-pointer shrink-0"
            >
              <Send className="w-5 h-5" />
            </motion.button>
          ) : (
            <div className="flex items-center gap-1 shrink-0">
              {!recording && (
                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording('walkie')}
                  title="Walkie-Talkie Live Voice"
                  aria-label="Walkie-Talkie Live Voice"
                  className="min-h-[42px] min-w-[38px] rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center cursor-pointer"
                >
                  <Radio className="w-4.5 h-4.5" />
                </button>
              )}
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => void toggleVoiceRecording(recording ? recordingMode : 'audio')}
                aria-label={recording ? 'Stop and send voice note' : 'Record voice note'}
                className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center shadow-md cursor-pointer shrink-0 ${
                  recording
                    ? 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/25'
                    : 'bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] shadow-[#D4AF37]/25'
                }`}
              >
                {recording ? (
                  <Square className="w-4 h-4 fill-current" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </motion.button>
            </div>
          )}
        </form>
      )}

      {/* Lightbox Image Modal */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            aria-label="Close preview"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxImg}
            alt="Full preview"
            referrerPolicy="no-referrer"
            className="max-h-[90vh] max-w-full rounded-lg object-contain"
          />
        </div>
      )}

      {/* Contact Info & Shared Media / Starred Modal */}
      <AnimatePresence>
        {showContactInfo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              className="w-full sm:max-w-md bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-neutral-200 dark:border-[#2A261C] overflow-hidden max-h-[88vh] flex flex-col"
            >
              <div className="px-5 py-4 bg-[#0A0A0C] text-white flex items-center justify-between border-b border-[#D4AF37]/25 shrink-0">
                <h3 className="font-bold text-base">Contact Info</h3>
                <button
                  type="button"
                  onClick={() => setShowContactInfo(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Sub-tabs */}
              <div className="px-4 pt-3 pb-2 flex items-center gap-1 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setInfoTab('overview')}
                  className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                    infoTab === 'overview'
                      ? 'bg-[#D4AF37] text-[#09090B]'
                      : 'text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/5'
                  }`}
                >
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => setInfoTab('media')}
                  className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                    infoTab === 'media'
                      ? 'bg-[#D4AF37] text-[#09090B]'
                      : 'text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/5'
                  }`}
                >
                  Photos ({sharedMedia.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInfoTab('starred')}
                  className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                    infoTab === 'starred'
                      ? 'bg-[#D4AF37] text-[#09090B]'
                      : 'text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/5'
                  }`}
                >
                  Starred ({starredMessages.length})
                </button>
              </div>

              <div className="p-5 overflow-y-auto scrollbar-thin flex-1">
                {infoTab === 'overview' && (
                  <div className="flex flex-col items-center text-center space-y-3">
                    <Avatar
                      name={chat.peer.displayName}
                      color={chat.peer.avatarColor}
                      avatarUrl={chat.peer.avatarUrl}
                      size="xl"
                      online={chat.peer.isOnline}
                    />
                    <div>
                      <h4 className="text-xl font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                        {chat.peer.displayName}
                      </h4>
                      <p className="mt-0.5 text-sm font-mono-uid text-[#9A6F07] dark:text-[#E5C158]">
                        {chat.peer.uid}
                      </p>
                    </div>
                    <p className="text-sm text-[#57534E] dark:text-[#A1A1AA]">
                      {chat.peer.about}
                    </p>

                    {canMessage && (
                      <div className="w-full pt-3 grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShowContactInfo(false);
                            onStartCall(chat.peer, 'audio');
                          }}
                          className="min-h-[44px] rounded-xl border border-neutral-200 dark:border-[#D4AF37]/30 hover:bg-[#FAF2D6]/50 dark:hover:bg-white/5 flex items-center justify-center gap-2 text-sm font-semibold text-[#9A6F07] dark:text-[#E5C158] cursor-pointer"
                        >
                          <Phone className="w-4 h-4" /> Audio Call
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowContactInfo(false);
                            onStartCall(chat.peer, 'video');
                          }}
                          className="min-h-[44px] rounded-xl border border-neutral-200 dark:border-[#D4AF37]/30 hover:bg-[#FAF2D6]/50 dark:hover:bg-white/5 flex items-center justify-center gap-2 text-sm font-semibold text-[#9A6F07] dark:text-[#E5C158] cursor-pointer"
                        >
                          <Video className="w-4 h-4" /> Video Call
                        </button>
                      </div>
                    )}

                    <div className="w-full pt-2 space-y-2">
                      {chat.isFriend && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowContactInfo(false);
                            void handleUnfriend();
                          }}
                          className="w-full min-h-[44px] rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <UserMinus className="w-4 h-4" /> Unfriend
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setShowContactInfo(false);
                          void handleToggleBlock();
                        }}
                        className="w-full min-h-[44px] rounded-xl bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Ban className="w-4 h-4" />{' '}
                        {chat.blockedByMe ? 'Unblock Contact' : 'Block Contact'}
                      </button>
                    </div>
                  </div>
                )}

                {infoTab === 'media' && (
                  sharedMedia.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[#57534E] dark:text-[#A1A1AA]">
                      No shared photos in this chat yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {sharedMedia.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setShowContactInfo(false);
                            setLightboxImg(m.mediaData);
                          }}
                          className="aspect-square rounded-xl overflow-hidden bg-neutral-100 dark:bg-[#17171D] cursor-pointer"
                        >
                          <img
                            src={m.mediaData}
                            alt="Shared"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )
                )}

                {infoTab === 'starred' && (
                  starredMessages.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[#57534E] dark:text-[#A1A1AA]">
                      No starred messages yet. Tap any message to star it.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {starredMessages.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setShowContactInfo(false);
                            jumpToMessage(m.id);
                          }}
                          className="w-full text-left p-3 rounded-xl bg-[#FAF8F2] dark:bg-[#17171D] border border-neutral-200 dark:border-neutral-800 space-y-1 cursor-pointer hover:border-[#9A6F07] dark:hover:border-[#D4AF37]"
                        >
                          <div className="flex items-center justify-between text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                            <span className="font-semibold text-[#9A6F07] dark:text-[#E5C158]">
                              {m.senderAuthUid === selfUser.authUid
                                ? 'You'
                                : chat.peer.displayName}
                            </span>
                            <span className="font-mono-uid">
                              {formatShortTime(m.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-[#0B0B0E] dark:text-[#FAFAFA] line-clamp-3">
                            {m.content}
                          </p>
                        </button>
                      ))}
                    </div>
                  )
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fun Modals */}
      {showDoodle && (
        <DoodlePadModal
          onClose={() => setShowDoodle(false)}
          onSendDoodle={(dataUrl, caption) =>
            onSendMessage({
              type: 'doodle',
              content: caption,
              mediaData: dataUrl,
            })
          }
        />
      )}

      {showPoll && (
        <PollCreatorModal
          onClose={() => setShowPoll(false)}
          onCreatePoll={(poll) =>
            onSendMessage({
              type: 'poll',
              content: `📊 Poll: ${poll.question}`,
              mediaData: JSON.stringify(poll),
            })
          }
        />
      )}

      {showGames && (
        <GameLauncherModal
          selfAuthUid={selfUser.authUid}
          peerAuthUid={chat.peer.authUid}
          onClose={() => setShowGames(false)}
          onLaunchGame={(label, payload) =>
            onSendMessage({
              type: 'game',
              content: label,
              mediaData: JSON.stringify(payload),
            })
          }
        />
      )}

      {showSchedule && onScheduleMessage && (
        <ScheduleModal
          peerName={chat.peer.displayName}
          initialText={text}
          onClose={() => setShowSchedule(false)}
          onSchedule={(content, sendAt) => {
            onScheduleMessage(content, sendAt);
            setText('');
          }}
        />
      )}

      {activeViewOnce && activeViewOnce.mediaData && (
        <ViewOnceModal
          mediaData={activeViewOnce.mediaData}
          senderName={
            activeViewOnce.senderAuthUid === selfUser.authUid
              ? 'You'
              : chat.peer.displayName
          }
          onCloseAndBurn={() => {
            const msgId = activeViewOnce.id;
            setActiveViewOnce(null);
            void markViewOnceOpened(chat.convId, msgId);
          }}
        />
      )}
    </motion.div>
  );
};
