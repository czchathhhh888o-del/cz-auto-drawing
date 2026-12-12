import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  Eraser,
  Eye,
  Gamepad2,
  Paintbrush,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useBackHandler } from '../lib/backHandler';
import { playSoundboardClip, SOUNDBOARD_CLIPS, type SoundClipId } from '../lib/funAudio';

// --- 1. Emoji Rain Fullscreen Effect ---
export type RainEffectKind = 'celebrate' | 'love' | 'fire' | 'eid' | 'sparkles';

const RAIN_SETS: Record<RainEffectKind, string[]> = {
  celebrate: ['🎉', '🥳', '✨', '🎊', '⭐'],
  love: ['❤️', '💖', '💕', '✨', '🌹'],
  fire: ['🔥', '⚡', '💥', '✨', '🚀'],
  eid: ['🌙', '✨', '🕌', '⭐', '💛'],
  sparkles: ['✨', '👑', '💛', '🌟', '💫'],
};

export function detectRainEffectFromText(text: string): RainEffectKind | null {
  const lower = text.toLowerCase();
  if (lower.includes('eid mubarak') || text.includes('🌙')) return 'eid';
  if (lower.includes('happy birthday') || text.includes('🎉') || text.includes('🥳')) return 'celebrate';
  if (text.includes('❤️') || lower.includes('i love you') || lower.includes('love u')) return 'love';
  if (text.includes('🔥')) return 'fire';
  if (text.includes('✨')) return 'sparkles';
  return null;
}

export const EmojiRainOverlay: React.FC<{
  effect: RainEffectKind | null;
  onDone: () => void;
}> = ({ effect, onDone }) => {
  useEffect(() => {
    if (!effect) return;
    const t = window.setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [effect, onDone]);

  if (!effect) return null;
  const emojis = RAIN_SETS[effect] || RAIN_SETS.celebrate;

  return (
    <div
      className="fixed inset-0 z-50 pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      {Array.from({ length: 24 }).map((_, i) => {
        const left = (i * 4.2 + (i % 3) * 2) % 96;
        const delay = (i % 6) * 0.12;
        const duration = 1.6 + (i % 5) * 0.22;
        const emoji = emojis[i % emojis.length];
        return (
          <motion.span
            key={`${effect}-${i}`}
            initial={{ y: -40, opacity: 0, rotate: -20, scale: 0.7 }}
            animate={{ y: '105vh', opacity: [0, 1, 1, 0], rotate: 35, scale: [0.9, 1.2, 1] }}
            transition={{ duration, delay, ease: 'easeIn' }}
            style={{ left: `${left}%` }}
            className="absolute top-0 text-2xl sm:text-3xl select-none"
          >
            {emoji}
          </motion.span>
        );
      })}
    </div>
  );
};

// --- 2. Doodle Pad Modal ---
const DOODLE_COLORS = ['#D4AF37', '#FFFFFF', '#0B0B0E', '#EF4444', '#10B981', '#0EA5E9'];

export const DoodlePadModal: React.FC<{
  onClose: () => void;
  onSendDoodle: (dataUrl: string, caption: string) => Promise<void>;
}> = ({ onClose, onSendDoodle }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [color, setColor] = useState('#D4AF37');
  const [brushSize, setBrushSize] = useState(5);
  const [bgDark, setBgDark] = useState(true);
  const [caption, setCaption] = useState('');
  const [sending, setSending] = useState(false);

  useBackHandler(true, onClose);

  const resetCanvas = (dark: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = dark ? '#0B0B0E' : '#FAF8F2';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    resetCanvas(true);
  }, []);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleSend = async () => {
    if (!canvasRef.current || sending) return;
    setSending(true);
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png', 0.85);
      await onSendDoodle(dataUrl, caption.trim() || 'Sketch doodle');
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      data-no-tab-swipe="true"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full sm:max-w-md bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-[#2A261C] overflow-hidden shadow-2xl"
      >
        <div className="px-4 py-3.5 bg-[#0A0A0C] text-white flex items-center justify-between border-b border-[#D4AF37]/25">
          <div className="flex items-center gap-2">
            <Paintbrush className="w-4 h-4 text-[#F3D578]" />
            <h3 className="text-sm font-bold">Live Sketch Doodle</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close doodle pad"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <canvas
            ref={canvasRef}
            width={520}
            height={360}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full aspect-[52/36] rounded-2xl border border-[#D4AF37]/30 touch-none cursor-crosshair shadow-inner"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {DOODLE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Color ${c}`}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                    color === c ? 'border-[#D4AF37] scale-110' : 'border-neutral-300 dark:border-neutral-700'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {[3, 6, 11].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setBrushSize(sz)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    brushSize === sz
                      ? 'bg-[#D4AF37] text-[#09090B]'
                      : 'bg-[#F4F2EC] dark:bg-[#17171D] text-[#57534E] dark:text-[#A1A1AA]'
                  }`}
                >
                  {sz === 3 ? 'Thin' : sz === 6 ? 'Med' : 'Bold'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const next = !bgDark;
                  setBgDark(next);
                  resetCanvas(next);
                }}
                className="px-2 py-1 rounded-lg bg-[#F4F2EC] dark:bg-[#17171D] text-[11px] font-semibold text-[#57534E] dark:text-[#A1A1AA] cursor-pointer"
              >
                {bgDark ? 'Light BG' : 'Dark BG'}
              </button>
              <button
                type="button"
                onClick={() => resetCanvas(bgDark)}
                aria-label="Clear sketch"
                className="p-2 rounded-lg bg-[#F4F2EC] dark:bg-[#17171D] text-red-500 cursor-pointer"
              >
                <Eraser className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={80}
              placeholder="Optional caption..."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none"
            />
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSend()}
              className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : 'Send'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

// --- 3. Poll Creator & Card ---
export interface PollPayload {
  question: string;
  options: Array<{ id: string; text: string; votes: string[] }>;
}

export const PollCreatorModal: React.FC<{
  onClose: () => void;
  onCreatePoll: (poll: PollPayload) => Promise<void>;
}> = ({ onClose, onCreatePoll }) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [busy, setBusy] = useState(false);

  useBackHandler(true, onClose);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    const validOpts = options.map((o) => o.trim()).filter(Boolean);
    if (!q || validOpts.length < 2 || busy) return;
    setBusy(true);
    try {
      await onCreatePoll({
        question: q.slice(0, 140),
        options: validOpts.slice(0, 4).map((text, idx) => ({
          id: `opt_${idx}`,
          text: text.slice(0, 60),
          votes: [],
        })),
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-no-tab-swipe="true"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full sm:max-w-md bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-[#2A261C] overflow-hidden shadow-2xl"
      >
        <div className="px-4 py-3.5 bg-[#0A0A0C] text-white flex items-center justify-between border-b border-[#D4AF37]/25">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#F3D578]" />
            <h3 className="text-sm font-bold">Create Quick Poll</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <input
            type="text"
            maxLength={140}
            required
            placeholder="Ask a question (e.g. Chai or Coffee?)"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D] text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
          />

          <div className="space-y-2">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={60}
                  required
                  placeholder={`Option ${idx + 1}`}
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) =>
                      prev.map((v, i) => (i === idx ? e.target.value : v))
                    )
                  }
                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-2 text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 4 && (
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ''])}
                className="text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Option
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={busy || !question.trim() || options.filter((o) => o.trim()).length < 2}
            className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Sending Poll...' : 'Send Poll'}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

export const InteractivePollCard: React.FC<{
  rawData: string;
  selfAuthUid: string;
  onVote: (nextRawJson: string) => void;
}> = ({ rawData, selfAuthUid, onVote }) => {
  let poll: PollPayload | null = null;
  try {
    poll = JSON.parse(rawData) as PollPayload;
  } catch {
    return <p className="text-xs italic opacity-75">Poll unavailable</p>;
  }
  if (!poll || !Array.isArray(poll.options)) return null;

  const totalVotes = poll.options.reduce(
    (sum, o) => sum + (Array.isArray(o.votes) ? o.votes.length : 0),
    0
  );

  const handleVote = (optId: string) => {
    const next: PollPayload = {
      question: poll!.question,
      options: poll!.options.map((o) => {
        const cleanVotes = (o.votes || []).filter((u) => u !== selfAuthUid);
        if (o.id === optId) {
          const already = (o.votes || []).includes(selfAuthUid);
          return {
            ...o,
            votes: already ? cleanVotes : [...cleanVotes, selfAuthUid],
          };
        }
        return { ...o, votes: cleanVotes };
      }),
    };
    onVote(JSON.stringify(next));
  };

  return (
    <div className="min-w-[220px] sm:min-w-[260px] max-w-full space-y-2 pr-5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9A6F07] dark:text-[#E5C158]">
        <BarChart3 className="w-3.5 h-3.5" />
        <span>Poll</span>
      </div>
      <p className="text-sm font-bold leading-snug">{poll.question}</p>
      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const votes = Array.isArray(opt.votes) ? opt.votes : [];
          const picked = votes.includes(selfAuthUid);
          const pct = totalVotes > 0 ? Math.round((votes.length / totalVotes) * 100) : 0;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleVote(opt.id)}
              className={`w-full relative overflow-hidden rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all cursor-pointer ${
                picked
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                  : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04]'
              }`}
            >
              <div
                className="absolute inset-y-0 left-0 bg-[#D4AF37]/25 transition-all"
                style={{ width: `${pct}%` }}
              />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="truncate">
                  {picked ? '✓ ' : ''}
                  {opt.text}
                </span>
                <span className="font-mono-uid text-[11px] shrink-0">
                  {votes.length} ({pct}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-[#78716C] dark:text-[#A1A1AA]">
        {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'} · Tap to vote
      </p>
    </div>
  );
};

// --- 4. Mini-Games Launcher & Live Synced Cards ---
export type MiniGamePayload =
  | {
      game: 'ttt';
      board: string[]; // 9 cells: '', 'X', 'O'
      xUid: string;
      oUid: string;
      turnUid: string;
      winner: string; // '' | 'X' | 'O' | 'draw'
    }
  | {
      game: 'rps';
      moves: Record<string, 'rock' | 'paper' | 'scissors'>;
      round: number;
    }
  | {
      game: 'quiz';
      creatorUid: string;
      question: string;
      choices: string[];
      correctIdx: number;
      picks: Record<string, number>;
    };

function checkTttWinner(b: string[]): string {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const [a, c, d] of lines) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return b.every(Boolean) ? 'draw' : '';
}

export const GameLauncherModal: React.FC<{
  selfAuthUid: string;
  peerAuthUid: string;
  onClose: () => void;
  onLaunchGame: (label: string, payload: MiniGamePayload) => Promise<void>;
}> = ({ selfAuthUid, peerAuthUid, onClose, onLaunchGame }) => {
  const [mode, setMode] = useState<'menu' | 'quiz'>('menu');
  const [quizQ, setQuizQ] = useState('');
  const [choices, setChoices] = useState(['', '', '']);
  const [correctIdx, setCorrectIdx] = useState(0);
  const [busy, setBusy] = useState(false);

  useBackHandler(true, onClose);

  const launchTtt = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onLaunchGame('🎮 Tic-Tac-Toe Challenge', {
        game: 'ttt',
        board: Array(9).fill(''),
        xUid: selfAuthUid,
        oUid: peerAuthUid,
        turnUid: selfAuthUid,
        winner: '',
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const launchRps = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onLaunchGame('✊✋✌️ Rock Paper Scissors', {
        game: 'rps',
        moves: {},
        round: 1,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const launchQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = quizQ.trim();
    const clean = choices.map((c) => c.trim()).filter(Boolean);
    if (!q || clean.length < 2 || busy) return;
    setBusy(true);
    try {
      await onLaunchGame(`🧠 Quiz: ${q.slice(0, 40)}`, {
        game: 'quiz',
        creatorUid: selfAuthUid,
        question: q.slice(0, 120),
        choices: clean.slice(0, 3),
        correctIdx: Math.min(correctIdx, clean.length - 1),
        picks: {},
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-no-tab-swipe="true"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full sm:max-w-md bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-[#2A261C] overflow-hidden shadow-2xl"
      >
        <div className="px-4 py-3.5 bg-[#0A0A0C] text-white flex items-center justify-between border-b border-[#D4AF37]/25">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-[#F3D578]" />
            <h3 className="text-sm font-bold">In-Chat Mini Games</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {mode === 'menu' ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void launchTtt()}
                className="w-full p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#17171D] border border-[#D4AF37]/30 hover:border-[#D4AF37] text-left flex items-center gap-3 cursor-pointer"
              >
                <span className="text-2xl">🎮</span>
                <div>
                  <p className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Tic-Tac-Toe (Live X / O)
                  </p>
                  <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                    Play 3x3 board live inside the chat bubble
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void launchRps()}
                className="w-full p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#17171D] border border-[#D4AF37]/30 hover:border-[#D4AF37] text-left flex items-center gap-3 cursor-pointer"
              >
                <span className="text-2xl">✊</span>
                <div>
                  <p className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Rock Paper Scissors
                  </p>
                  <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                    Pick secretly — reveals together when both play!
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('quiz')}
                className="w-full p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#17171D] border border-[#D4AF37]/30 hover:border-[#D4AF37] text-left flex items-center gap-3 cursor-pointer"
              >
                <span className="text-2xl">🧠</span>
                <div>
                  <p className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Friendship Quiz Challenge
                  </p>
                  <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                    Ask a question about you &amp; test if they know!
                  </p>
                </div>
              </button>
            </>
          ) : (
            <form onSubmit={launchQuiz} className="space-y-3">
              <input
                type="text"
                required
                maxLength={120}
                placeholder="Your quiz question (e.g. My favorite color?)"
                value={quizQ}
                onChange={(e) => setQuizQ(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA]"
              />
              {choices.map((c, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCorrectIdx(idx)}
                    className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                      correctIdx === idx
                        ? 'bg-[#D4AF37] text-[#09090B]'
                        : 'bg-neutral-200 dark:bg-neutral-800 text-[#57534E] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {correctIdx === idx ? '✓ Correct' : `Opt ${idx + 1}`}
                  </button>
                  <input
                    type="text"
                    required={idx < 2}
                    maxLength={40}
                    placeholder={`Answer ${idx + 1}`}
                    value={c}
                    onChange={(e) =>
                      setChoices((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.value : v))
                      )
                    }
                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA]"
                  />
                </div>
              ))}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('menu')}
                  className="flex-1 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
                >
                  Send Quiz
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export const InteractiveGameCard: React.FC<{
  rawData: string;
  selfAuthUid: string;
  peerName: string;
  onUpdateGame: (nextRawJson: string) => void;
}> = ({ rawData, selfAuthUid, peerName, onUpdateGame }) => {
  let g: MiniGamePayload | null = null;
  try {
    g = JSON.parse(rawData) as MiniGamePayload;
  } catch {
    return <p className="text-xs italic opacity-75">Game unavailable</p>;
  }
  if (!g) return null;

  if (g.game === 'ttt') {
    const myMark = g.xUid === selfAuthUid ? 'X' : 'O';
    const isMyTurn = !g.winner && g.turnUid === selfAuthUid;
    const handleTap = (idx: number) => {
      if (!isMyTurn || g!.game !== 'ttt' || g.board[idx] || g.winner) return;
      const nextBoard = [...g.board];
      nextBoard[idx] = myMark;
      const winner = checkTttWinner(nextBoard);
      const nextTurn = g.turnUid === g.xUid ? g.oUid : g.xUid;
      onUpdateGame(
        JSON.stringify({
          ...g,
          board: nextBoard,
          turnUid: nextTurn,
          winner,
        })
      );
    };

    const handleReset = () => {
      if (g!.game !== 'ttt') return;
      onUpdateGame(
        JSON.stringify({
          ...g,
          board: Array(9).fill(''),
          turnUid: g.xUid,
          winner: '',
        })
      );
    };

    return (
      <div className="min-w-[200px] max-w-full space-y-2 pr-4">
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#9A6F07] dark:text-[#E5C158]">
          <span className="flex items-center gap-1">
            <Gamepad2 className="w-3.5 h-3.5" /> Tic-Tac-Toe
          </span>
          <span>You: {myMark}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 w-[174px]">
          {g.board.map((cell, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleTap(idx)}
              className={`h-13 rounded-xl border text-lg font-black flex items-center justify-center cursor-pointer transition-colors ${
                cell === 'X'
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#9A6F07] dark:text-[#F3D578]'
                  : cell === 'O'
                  ? 'bg-sky-500/15 border-sky-400/50 text-sky-600 dark:text-sky-300'
                  : isMyTurn
                  ? 'bg-black/[0.04] dark:bg-white/[0.05] border-black/10 dark:border-white/10 hover:border-[#D4AF37]'
                  : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/5 dark:border-white/5 opacity-80'
              }`}
            >
              {cell}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
          {g.winner ? (
            <span className="flex items-center gap-1 text-[#9A6F07] dark:text-[#F3D578]">
              <Trophy className="w-3.5 h-3.5" />
              {g.winner === 'draw'
                ? 'Draw!'
                : g.winner === myMark
                ? 'You won!'
                : `${peerName} won!`}
            </span>
          ) : (
            <span className="text-[#57534E] dark:text-[#A1A1AA]">
              {isMyTurn ? 'Your turn!' : `Waiting for ${peerName}...`}
            </span>
          )}
          {g.winner && (
            <button
              type="button"
              onClick={handleReset}
              className="px-2 py-0.5 rounded-lg bg-[#D4AF37] text-[#09090B] text-[10px] font-bold cursor-pointer"
            >
              Rematch
            </button>
          )}
        </div>
      </div>
    );
  }

  if (g.game === 'rps') {
    const myMove = g.moves[selfAuthUid];
    const entries = Object.entries(g.moves);
    const otherEntry = entries.find(([u]) => u !== selfAuthUid);
    const bothPlayed = Boolean(myMove && otherEntry);

    const emojiMap: Record<string, string> = {
      rock: '✊ Rock',
      paper: '✋ Paper',
      scissors: '✌️ Scissors',
    };

    const getRpsResult = () => {
      if (!myMove || !otherEntry) return '';
      const otherMove = otherEntry[1];
      if (myMove === otherMove) return "It's a Tie!";
      if (
        (myMove === 'rock' && otherMove === 'scissors') ||
        (myMove === 'paper' && otherMove === 'rock') ||
        (myMove === 'scissors' && otherMove === 'paper')
      ) {
        return 'You Win! 🎉';
      }
      return `${peerName} Wins!`;
    };

    return (
      <div className="min-w-[215px] max-w-full space-y-2 pr-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A6F07] dark:text-[#E5C158]">
          ✊✋✌️ Rock Paper Scissors · R{g.round}
        </p>
        {!myMove ? (
          <div className="grid grid-cols-3 gap-1.5">
            {(['rock', 'paper', 'scissors'] as const).map((mv) => (
              <button
                key={mv}
                type="button"
                onClick={() =>
                  onUpdateGame(
                    JSON.stringify({
                      ...g,
                      moves: { ...(g as Extract<MiniGamePayload, { game: 'rps' }>).moves, [selfAuthUid]: mv },
                    })
                  )
                }
                className="py-2 px-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-[#D4AF37]/25 border border-black/10 dark:border-white/10 text-xs font-bold cursor-pointer"
              >
                {emojiMap[mv]}
              </button>
            ))}
          </div>
        ) : !bothPlayed ? (
          <p className="text-xs font-medium text-[#57534E] dark:text-[#A1A1AA]">
            Locked in {emojiMap[myMove]}. Waiting for {peerName}...
          </p>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold bg-black/[0.04] dark:bg-white/[0.05] px-2.5 py-2 rounded-xl">
              <span>You: {emojiMap[myMove]}</span>
              <span>{peerName}: {emojiMap[otherEntry![1]]}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#9A6F07] dark:text-[#F3D578]">
                {getRpsResult()}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateGame(
                    JSON.stringify({
                      game: 'rps',
                      moves: {},
                      round: (g as Extract<MiniGamePayload, { game: 'rps' }>).round + 1,
                    })
                  )
                }
                className="px-2 py-0.5 rounded-lg bg-[#D4AF37] text-[#09090B] text-[10px] font-bold cursor-pointer"
              >
                Play Again
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Friendship Quiz
  const myPick = g.picks[selfAuthUid];
  const isCreator = g.creatorUid === selfAuthUid;
  const pickEntries = Object.entries(g.picks);

  return (
    <div className="min-w-[220px] max-w-full space-y-2 pr-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A6F07] dark:text-[#E5C158]">
        🧠 Friendship Quiz
      </p>
      <p className="text-sm font-bold leading-snug">{g.question}</p>
      <div className="space-y-1.5">
        {g.choices.map((ch, idx) => {
          const picked = myPick === idx;
          const showCorrect =
            (isCreator || myPick !== undefined) && idx === g!.correctIdx;
          return (
            <button
              key={idx}
              type="button"
              disabled={isCreator || myPick !== undefined}
              onClick={() =>
                onUpdateGame(
                  JSON.stringify({
                    ...g,
                    picks: {
                      ...(g as Extract<MiniGamePayload, { game: 'quiz' }>).picks,
                      [selfAuthUid]: idx,
                    },
                  })
                )
              }
              className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center justify-between cursor-pointer disabled:cursor-default ${
                showCorrect
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : picked
                  ? 'border-red-500 bg-red-500/15 text-red-600 dark:text-red-300'
                  : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04]'
              }`}
            >
              <span>{ch}</span>
              {showCorrect && <span>✓</span>}
              {picked && !showCorrect && <span>✗</span>}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-[#78716C] dark:text-[#A1A1AA]">
        {isCreator
          ? pickEntries.length > 0
            ? `${peerName} guessed: ${g.choices[pickEntries[0][1]] || ''}`
            : `Waiting for ${peerName} to guess`
          : myPick === undefined
          ? 'Tap the right answer!'
          : myPick === g.correctIdx
          ? 'Spot on! 🎉'
          : 'Oops, nice try!'}
      </p>
    </div>
  );
};

// --- 5. Schedule Message Modal ---
export const ScheduleModal: React.FC<{
  peerName: string;
  initialText: string;
  onClose: () => void;
  onSchedule: (content: string, sendAt: number) => void;
}> = ({ peerName, initialText, onClose, onSchedule }) => {
  const [content, setContent] = useState(initialText);
  const [delayMin, setDelayMin] = useState(5);

  useBackHandler(true, onClose);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    onSchedule(content.trim(), Date.now() + delayMin * 60_000);
    onClose();
  };

  return (
    <div
      data-no-tab-swipe="true"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full sm:max-w-md bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-[#2A261C] overflow-hidden shadow-2xl"
      >
        <div className="px-4 py-3.5 bg-[#0A0A0C] text-white flex items-center justify-between border-b border-[#D4AF37]/25">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#F3D578]" />
            <h3 className="text-sm font-bold">Schedule Message</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
            Will auto-send to <strong className="text-[#0B0B0E] dark:text-white">{peerName}</strong> while CZ Chat is open.
          </p>
          <textarea
            rows={3}
            required
            maxLength={1000}
            placeholder="Write message to send later..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full p-3 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none"
          />
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { m: 1, label: '1 min' },
              { m: 5, label: '5 min' },
              { m: 30, label: '30 min' },
              { m: 60, label: '1 hour' },
            ].map((item) => (
              <button
                key={item.m}
                type="button"
                onClick={() => setDelayMin(item.m)}
                className={`min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                  delayMin === item.m
                    ? 'bg-[#D4AF37] text-[#09090B]'
                    : 'bg-[#F4F2EC] dark:bg-[#17171D] text-[#57534E] dark:text-[#A1A1AA]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={!content.trim()}
            className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] text-[#09090B] text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            Schedule for {delayMin} min from now
          </button>
        </form>
      </motion.div>
    </div>
  );
};

// --- 6. Soundboard Tray ---
export const SoundboardTray: React.FC<{
  onSelectSound: (clipId: SoundClipId, label: string, emoji: string) => void;
}> = ({ onSelectSound }) => {
  return (
    <div className="px-3 py-2 bg-[#FAF8F2] dark:bg-[#141419] border-t border-neutral-200 dark:border-[#2A261C] flex items-center gap-2 overflow-x-auto">
      <Volume2 className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158] shrink-0" />
      {SOUNDBOARD_CLIPS.map((clip) => (
        <button
          key={clip.id}
          type="button"
          onClick={() => {
            playSoundboardClip(clip.id);
            onSelectSound(clip.id, clip.label, clip.emoji);
          }}
          className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#1C1C24] border border-neutral-200 dark:border-[#2A261C] text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer hover:border-[#D4AF37]"
        >
          <span>{clip.emoji}</span>
          <span>{clip.label}</span>
        </button>
      ))}
    </div>
  );
};

// --- 7. View-Once Photo Viewer Modal ---
export const ViewOnceModal: React.FC<{
  mediaData: string;
  senderName: string;
  onCloseAndBurn: () => void;
}> = ({ mediaData, senderName, onCloseAndBurn }) => {
  useBackHandler(true, onCloseAndBurn);

  return (
    <div
      data-no-tab-swipe="true"
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-4 select-none"
    >
      <div className="flex items-center justify-between text-white">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#F3D578]" />
          <span className="text-sm font-bold">{senderName} · View Once</span>
        </div>
        <button
          type="button"
          onClick={onCloseAndBurn}
          className="min-h-[44px] px-3.5 rounded-full bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
        >
          Close &amp; Burn
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center py-4 overflow-hidden">
        <img
          src={mediaData}
          alt="View once"
          draggable={false}
          className="max-h-[75vh] max-w-full rounded-2xl object-contain pointer-events-none"
        />
      </div>

      <p className="text-center text-xs text-white/70 flex items-center justify-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-[#F3D578]" />
        This photo permanently disappears as soon as you close it.
      </p>
    </div>
  );
};
