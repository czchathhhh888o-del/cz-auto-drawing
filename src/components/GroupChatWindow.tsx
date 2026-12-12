import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  ArrowLeft,
  BarChart3,
  Paintbrush,
  Paperclip,
  Send,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { firestoreDb } from '../firebase';
import { compressImageFile, formatShortTime } from '../lib/api';
import { useBackHandler } from '../lib/backHandler';
import {
  deleteGroupChat,
  sendGroupMessage,
  tsToMillis,
  voteGroupPoll,
} from '../lib/czStore';
import { playSoundboardClip, type SoundClipId } from '../lib/funAudio';
import type { ChatWallpaper, GroupChat, GroupMessage, SelfUser } from '../types';
import {
  DoodlePadModal,
  InteractivePollCard,
  PollCreatorModal,
  SoundboardTray,
} from './ChatFunTools';

export const GroupChatWindow: React.FC<{
  selfUser: SelfUser;
  group: GroupChat;
  wallpaper: ChatWallpaper;
  onBack: () => void;
}> = ({ selfUser, group, wallpaper, onBack }) => {
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showDoodle, setShowDoodle] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [showSoundboard, setShowSoundboard] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(showInfo, () => setShowInfo(false));

  useEffect(() => {
    if (!firestoreDb) return;
    const q = query(
      collection(firestoreDb, 'groups', group.id, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(120)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list: GroupMessage[] = snap.docs.map((d) => {
        const r = d.data();
        return {
          id: d.id,
          groupId: group.id,
          senderUid: String(r.senderUid || ''),
          senderCzUid: String(r.senderCzUid || ''),
          senderName: String(r.senderName || 'Member'),
          type: (r.type as GroupMessage['type']) || 'text',
          content: String(r.content || ''),
          mediaData: String(r.mediaData || ''),
          createdAt: tsToMillis(r.createdAt),
        };
      });
      setMessages(list);
    });
    return () => unsub();
  }, [group.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await sendGroupMessage(selfUser, group.id, {
        type: 'text',
        content: trimmed,
      });
      setText('');
    } finally {
      setSending(false);
    }
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSending(true);
    try {
      const compressed = await compressImageFile(file, 850, 0.72);
      await sendGroupMessage(selfUser, group.id, {
        type: 'image',
        content: 'Photo',
        mediaData: compressed,
      });
    } finally {
      setSending(false);
    }
  };

  const wallpaperClass =
    wallpaper === 'emerald'
      ? 'chat-wallpaper-emerald-light dark:chat-wallpaper-emerald-dark'
      : wallpaper === 'slate'
      ? 'chat-wallpaper-slate-light dark:chat-wallpaper-slate-dark'
      : wallpaper === 'sand'
      ? 'chat-wallpaper-sand-light dark:chat-wallpaper-sand-dark'
      : 'chat-wallpaper-light dark:chat-wallpaper-dark';

  const isAdmin = group.adminUid === selfUser.authUid;

  return (
    <div className="flex flex-col h-full w-full relative overflow-hidden">
      <header className="h-[56px] px-2 sm:px-4 bg-white/95 dark:bg-[#101014]/95 backdrop-blur-md text-[#0B0B0E] dark:text-[#FAFAFA] flex items-center justify-between gap-2 shrink-0 z-20 border-b border-neutral-200/80 dark:border-[#2A261C]">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="md:hidden min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold shrink-0"
              style={{ backgroundColor: group.avatarColor }}
            >
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold truncate">{group.name}</p>
              <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] truncate">
                {group.memberUids.length} members · UID-Only Group
              </p>
            </div>
          </button>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              void deleteGroupChat(group.id).then(onBack);
            }}
            title="Delete group"
            className="min-h-[40px] min-w-[40px] rounded-full text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </header>

      <div
        className={`flex-1 overflow-y-auto scrollbar-thin px-3 sm:px-6 py-4 space-y-2 ${wallpaperClass}`}
      >
        <div className="flex justify-center my-2">
          <span className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] bg-white/85 dark:bg-[#141419]/90 px-3.5 py-1 rounded-xl border border-black/[0.05] dark:border-[#D4AF37]/15">
            Private UID Group · Zero phone numbers exposed
          </span>
        </div>

        {messages.map((m) => {
          const isMine = m.senderUid === selfUser.authUid;
          return (
            <div
              key={m.id}
              className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[84%] sm:max-w-[68%] rounded-2xl px-3.5 py-2 shadow-xs text-[14.5px] ${
                  isMine
                    ? 'bg-[#FAF2D6] dark:bg-[#221C0D] border border-[#E7D49C] dark:border-[#D4AF37]/30 text-[#0B0B0E] dark:text-[#FAFAFA]'
                    : 'bg-white dark:bg-[#141419] border border-neutral-200/80 dark:border-neutral-800 text-[#0B0B0E] dark:text-[#FAFAFA]'
                }`}
              >
                {!isMine && (
                  <p className="text-[11px] font-bold text-[#9A6F07] dark:text-[#E5C158] mb-0.5">
                    {m.senderName} · <span className="font-mono-uid">{m.senderCzUid}</span>
                  </p>
                )}

                {(m.type === 'image' || m.type === 'doodle') && m.mediaData && (
                  <img
                    src={m.mediaData}
                    alt={m.content}
                    className="max-h-64 rounded-xl mb-1 object-contain"
                  />
                )}

                {m.type === 'poll' && m.mediaData && (
                  <InteractivePollCard
                    rawData={m.mediaData}
                    selfAuthUid={selfUser.authUid}
                    onVote={(nextJson) => void voteGroupPoll(group.id, m.id, nextJson)}
                  />
                )}

                {m.type === 'sound' && (
                  <button
                    type="button"
                    onClick={() => playSoundboardClip((m.mediaData as SoundClipId) || 'ding')}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#D4AF37]/20 text-xs font-bold cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-[#9A6F07] dark:text-[#F3D578]" />
                    <span>{m.content}</span>
                  </button>
                )}

                {m.type === 'text' && (
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                )}

                <p className="mt-1 text-[10px] font-mono-uid text-right text-[#78716C] dark:text-[#A1A1AA]">
                  {formatShortTime(m.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {showSoundboard && (
        <SoundboardTray
          onSelectSound={(id, label, emoji) => {
            setShowSoundboard(false);
            void sendGroupMessage(selfUser, group.id, {
              type: 'sound',
              content: `${emoji} ${label}`,
              mediaData: id,
            });
          }}
        />
      )}

      <form
        onSubmit={handleSendText}
        className="px-2 sm:px-3 py-2 bg-white/95 dark:bg-[#101014]/95 border-t border-neutral-200/80 dark:border-[#2A261C] flex items-center gap-1 shrink-0"
      >
        <button
          type="button"
          onClick={() => setShowDoodle(true)}
          title="Send doodle"
          className="min-h-[42px] min-w-[38px] rounded-full text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <Paintbrush className="w-4.5 h-4.5" />
        </button>
        <button
          type="button"
          onClick={() => setShowPoll(true)}
          title="Create poll"
          className="min-h-[42px] min-w-[38px] rounded-full text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <BarChart3 className="w-4.5 h-4.5" />
        </button>
        <button
          type="button"
          onClick={() => setShowSoundboard((s) => !s)}
          title="Soundboard"
          className="min-h-[42px] min-w-[38px] rounded-full text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <Volume2 className="w-4.5 h-4.5" />
        </button>
        <label className="min-h-[42px] min-w-[38px] rounded-full text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer">
          <Paperclip className="w-4.5 h-4.5" />
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handlePickPhoto(e)}
          />
        </label>
        <input
          type="text"
          placeholder="Message group..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-full bg-[#F4F2EC] dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="min-h-[42px] min-w-[42px] rounded-full bg-[#D4AF37] text-[#09090B] flex items-center justify-center cursor-pointer disabled:opacity-50"
        >
          <Send className="w-4.5 h-4.5" />
        </button>
      </form>

      {showDoodle && (
        <DoodlePadModal
          onClose={() => setShowDoodle(false)}
          onSendDoodle={(dataUrl, caption) =>
            sendGroupMessage(selfUser, group.id, {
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
            sendGroupMessage(selfUser, group.id, {
              type: 'poll',
              content: `Poll: ${poll.question}`,
              mediaData: JSON.stringify(poll),
            })
          }
        />
      )}

      {showInfo && (
        <div
          data-no-tab-swipe="true"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white dark:bg-[#101014] rounded-2xl border border-neutral-200 dark:border-[#2A261C] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">{group.name}</h3>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {group.description && (
              <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                {group.description}
              </p>
            )}
            <div>
              <p className="text-xs font-bold text-[#9A6F07] dark:text-[#E5C158] mb-1.5">
                Member CZ UIDs ({group.memberCzUids.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {group.memberCzUids.map((cz) => (
                  <span
                    key={cz}
                    className="px-2.5 py-1 rounded-lg bg-[#FAF8F2] dark:bg-[#17171D] border border-neutral-200 dark:border-[#2A261C] text-xs font-mono-uid"
                  >
                    {cz}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
