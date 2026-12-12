import React, { useState } from 'react';
import { Check, Users, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useBackHandler } from '../lib/backHandler';
import { createGroupChat } from '../lib/czStore';
import type { GroupChat, PublicUser, SelfUser } from '../types';
import { Avatar } from './Avatar';

export const GroupChatModal: React.FC<{
  selfUser: SelfUser;
  friends: PublicUser[];
  onClose: () => void;
  onCreated: (group: GroupChat) => void;
}> = ({ selfUser, friends, onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useBackHandler(true, onClose);

  const toggleFriend = (authUid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(authUid)) next.delete(authUid);
      else if (next.size < 24) next.add(authUid);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || creating) return;
    setCreating(true);
    setError('');
    try {
      const members = friends.filter((f) => selected.has(f.authUid));
      const group = await createGroupChat(selfUser, {
        name: name.trim(),
        description: desc.trim(),
        members,
      });
      onCreated(group);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create group.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      data-no-tab-swipe="true"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full sm:max-w-md bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-[#2A261C] overflow-hidden shadow-2xl max-h-[88vh] flex flex-col"
      >
        <div className="px-4 py-3.5 bg-[#0A0A0C] text-white flex items-center justify-between border-b border-[#D4AF37]/25 shrink-0">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#F3D578]" />
            <h3 className="text-sm font-bold">New UID-Only Group</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto flex-1">
          <input
            type="text"
            required
            maxLength={50}
            placeholder="Group Name (e.g. Royal Squad)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D] text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
          />
          <input
            type="text"
            maxLength={160}
            placeholder="Description (optional)"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            className="w-full min-h-[40px] px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#17171D] text-xs text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none"
          />

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA]">
              Select Friends ({selected.size}/24) · Phone numbers stay hidden
            </p>
            {friends.length === 0 ? (
              <p className="text-xs text-[#78716C] py-4 text-center">
                Add friends by CZ UID first to invite them.
              </p>
            ) : (
              <div className="max-h-52 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800">
                {friends.map((f) => {
                  const picked = selected.has(f.authUid);
                  return (
                    <button
                      key={f.authUid}
                      type="button"
                      onClick={() => toggleFriend(f.authUid)}
                      className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#FAF8F2] dark:hover:bg-[#17171D] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={f.displayName}
                          color={f.avatarColor}
                          avatarUrl={f.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                            {f.displayName}
                          </p>
                          <p className="text-[11px] font-mono-uid text-[#9A6F07] dark:text-[#E5C158]">
                            {f.uid}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                          picked
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#09090B]'
                            : 'border-neutral-300 dark:border-neutral-700'
                        }`}
                      >
                        {picked && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            {creating ? 'Creating Group...' : 'Create Private Group'}
          </button>
        </form>
      </motion.div>
    </div>
  );
};
