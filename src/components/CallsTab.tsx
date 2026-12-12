import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  PhoneMissed,
  Video,
} from 'lucide-react';
import { motion } from 'motion/react';
import { formatChatTimestamp, formatDuration } from '../lib/api';
import type { CallLogItem, PublicUser } from '../types';
import { Avatar } from './Avatar';

interface CallsTabProps {
  calls: CallLogItem[];
  friends: PublicUser[];
  onStartCall: (peer: PublicUser, callType: 'audio' | 'video') => void;
}

export const CallsTab: React.FC<CallsTabProps> = ({
  calls,
  friends,
  onStartCall,
}) => {
  const [filter, setFilter] = useState<'all' | 'missed'>('all');
  const friendMap = new Map(friends.map((f) => [f.uid, f]));

  const missedCount = calls.filter(
    (c) => c.status === 'missed' || c.status === 'declined'
  ).length;

  const displayedCalls =
    filter === 'missed'
      ? calls.filter((c) => c.status === 'missed' || c.status === 'declined')
      : calls;

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin pb-24 md:pb-6">
      {calls.length > 0 && (
        <div className="px-4 py-2.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`relative min-h-[36px] px-4 rounded-lg text-xs font-bold cursor-pointer z-10 whitespace-nowrap ${
                filter === 'all'
                  ? 'text-[#09090B]'
                  : 'text-[#57534E] dark:text-[#A1A1AA]'
              }`}
            >
              {filter === 'all' && (
                <motion.span
                  layoutId="calls-filter-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-[#D4AF37] shadow-xs -z-10"
                />
              )}
              All ({calls.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('missed')}
              className={`relative min-h-[36px] px-4 rounded-lg text-xs font-bold cursor-pointer z-10 whitespace-nowrap ${
                filter === 'missed'
                  ? 'text-white'
                  : 'text-[#57534E] dark:text-[#A1A1AA]'
              }`}
            >
              {filter === 'missed' && (
                <motion.span
                  layoutId="calls-filter-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-red-600 shadow-xs -z-10"
                />
              )}
              Missed ({missedCount})
            </button>
          </div>
        </div>
      )}

      {displayedCalls.length === 0 ? (
        <div className="p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[#57534E] dark:text-[#A1A1AA]">
            {filter === 'missed'
              ? 'No missed voice or video calls.'
              : 'No recent voice or video calls.'}
          </p>
          <p className="text-xs text-[#78716C] dark:text-[#A1A1AA]">
            Open any friend&apos;s chat to start an HD audio or video call.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
          {displayedCalls.map((call) => {
            const friend = friendMap.get(call.peer.uid);
            const isMissed =
              call.status === 'missed' || call.status === 'declined';
            const peerUser: PublicUser = friend || {
              authUid: call.peer.authUid,
              uid: call.peer.uid,
              displayName: call.peer.displayName,
              about: '',
              avatarColor: call.peer.avatarColor,
              avatarUrl: call.peer.avatarUrl,
              lastSeen: call.startedAt,
            };

            return (
              <motion.div
                key={call.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF8F2]/80 dark:hover:bg-[#17171D]/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={call.peer.displayName}
                    color={call.peer.avatarColor}
                    avatarUrl={call.peer.avatarUrl}
                    online={friend?.isOnline}
                  />
                  <div className="min-w-0">
                    <p
                      className={`text-[15px] font-semibold truncate ${
                        isMissed
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-[#0B0B0E] dark:text-[#FAFAFA]'
                      }`}
                    >
                      {call.peer.displayName}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-[#57534E] dark:text-[#A1A1AA]">
                      {isMissed ? (
                        <PhoneMissed className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      ) : call.direction === 'incoming' ? (
                        <ArrowDownLeft className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158] shrink-0" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158] shrink-0" />
                      )}
                      <span>{formatChatTimestamp(call.startedAt)}</span>
                      {call.durationSec > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-uid">
                            {formatDuration(call.durationSec)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!friend}
                  onClick={() => onStartCall(peerUser, call.callType)}
                  title={
                    friend
                      ? `Call ${call.peer.displayName}`
                      : 'Add as friend to call'
                  }
                  aria-label={`Call ${call.peer.displayName}`}
                  className="min-h-[44px] min-w-[44px] rounded-full text-[#9A6F07] dark:text-[#E5C158] hover:bg-[#FAF2D6] dark:hover:bg-white/5 flex items-center justify-center disabled:opacity-35 cursor-pointer shrink-0"
                >
                  {call.callType === 'video' ? (
                    <Video className="w-5 h-5" />
                  ) : (
                    <Phone className="w-5 h-5" />
                  )}
                </button>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
