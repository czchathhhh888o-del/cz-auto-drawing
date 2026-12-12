import React, { useState } from 'react';
import { Radio, Send, ShieldOff, Target, X } from 'lucide-react';
import { UNDERCOVER_CONTACTS } from '../game/constants';
import type { CommsMessage, UndercoverContact } from '../game/types';

interface CommsModalProps {
  cash: number;
  wantedStars: number;
  hp: number;
  carName: string;
  completedMissions: number;
  onAssignMission: (title: string, reward: number) => void;
  onClearHeatWithBribe: () => boolean;
  onClose: () => void;
}

export const CommsModal: React.FC<CommsModalProps> = ({
  cash,
  wantedStars,
  hp,
  carName,
  completedMissions,
  onAssignMission,
  onClearHeatWithBribe,
  onClose,
}) => {
  const [selectedContact, setSelectedContact] = useState<UndercoverContact>(UNDERCOVER_CONTACTS[0]);
  const [threads, setThreads] = useState<Record<string, CommsMessage[]>>({
    vikram: [
      {
        id: 'init_v',
        role: 'contact',
        text: UNDERCOVER_CONTACTS[0].greeting,
      },
    ],
    zara: [
      {
        id: 'init_z',
        role: 'contact',
        text: UNDERCOVER_CONTACTS[1].greeting,
      },
    ],
    malik: [
      {
        id: 'init_m',
        role: 'contact',
        text: UNDERCOVER_CONTACTS[2].greeting,
      },
    ],
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentMessages = threads[selectedContact.id] || [];

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: CommsMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const updatedHistory = [...currentMessages, userMsg];
    setThreads((prev) => ({ ...prev, [selectedContact.id]: updatedHistory }));
    setInput('');
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/shadow/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactId: selectedContact.id,
          message: trimmed,
          history: currentMessages.map((m) => ({ role: m.role, text: m.text })),
          gameState: {
            cash,
            wantedStars,
            hp,
            carName,
            completedMissions,
          },
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        action?: 'none' | 'offer_mission' | 'clear_heat';
        missionTitle?: string;
        missionReward?: number;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(data.error || 'Encrypted channel unavailable.');
        setLoading(false);
        return;
      }

      let actionTag: string | undefined;
      if (data.action === 'offer_mission') {
        const title = data.missionTitle || 'Covert Drop';
        const reward = data.missionReward || 700;
        onAssignMission(title, reward);
        actionTag = `Contract Assigned: ${title} (+$${reward})`;
      } else if (data.action === 'clear_heat') {
        const paid = onClearHeatWithBribe();
        actionTag = paid
          ? 'Police Radar Spoofed (-$250)'
          : 'Need $250 cash to clear police radar';
      }

      const replyMsg: CommsMessage = {
        id: `c_${Date.now()}`,
        role: 'contact',
        text: data.reply || 'Stay sharp out there.',
        actionTag,
      };

      setThreads((prev) => ({
        ...prev,
        [selectedContact.id]: [...updatedHistory, replyMsg],
      }));
    } catch {
      setErrorMsg('Connection interrupted. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-white/15 bg-[#0B1120] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 bg-[#070B14]">
          <div className="flex items-center gap-3">
            <Radio className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Encrypted Undercover Comms
              </h2>
              <p className="text-xs text-slate-400">
                Talk in Roman Urdu or English · Request missions or police heat spoofing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comms"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 flex-1 min-h-0">
          {/* Left: Contact Selector */}
          <div className="border-b md:border-b-0 md:border-r border-white/10 p-4 space-y-3 bg-[#090E1A]">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900">
              <img
                src="/src/assets/images/contact_undercover_agent_1796846859875.jpg"
                alt="Undercover street informant"
                referrerPolicy="no-referrer"
                className="h-32 w-full object-cover"
              />
            </div>
            <div className="space-y-1.5">
              {UNDERCOVER_CONTACTS.map((c) => {
                const active = c.id === selectedContact.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedContact(c)}
                    className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-cyan-400 bg-slate-800/90'
                        : 'border-white/5 bg-slate-900/50 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="text-sm font-semibold text-white">{c.name}</div>
                    <div className="text-[11px] text-slate-400">{c.role}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Chat Thread */}
          <div className="md:col-span-2 flex flex-col min-h-[340px]">
            <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-3">
              {currentMessages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-cyan-500 text-slate-950 font-medium'
                        : 'bg-slate-800/90 text-slate-100 border border-white/10'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.actionTag && (
                    <span className="mt-1 text-[11px] font-mono-tabular text-amber-400">
                      {m.actionTag}
                    </span>
                  )}
                </div>
              ))}
              {loading && (
                <div className="text-xs font-mono-tabular text-cyan-400">
                  Decrypting transmission...
                </div>
              )}
              {errorMsg && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Quick action shortcuts */}
            <div className="px-4 pb-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => sendMessage('Mujhe naya high-paying mission do!')}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 cursor-pointer"
              >
                <Target className="h-3.5 w-3.5" />
                Request Mission
              </button>
              <button
                type="button"
                onClick={() => sendMessage('Police peeche hai, $250 mein heat clear karo')}
                disabled={loading || wantedStars === 0 || cash < 250}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-40 cursor-pointer"
              >
                <ShieldOff className="h-3.5 w-3.5" />
                Spoof Police ($250)
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex items-center gap-2 border-t border-white/10 p-3 bg-[#070B14]"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Message ${selectedContact.name}...`}
                className="flex-1 rounded-lg border border-white/15 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
