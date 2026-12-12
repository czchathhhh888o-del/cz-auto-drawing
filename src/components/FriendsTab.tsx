import React, { useState } from 'react';
import {
  Check,
  Copy,
  MessageCircle,
  Phone,
  Share2,
  ShieldBan,
  UserMinus,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  blockUser,
  respondFriendRequest,
  unblockUser,
  unfriendUser,
} from '../lib/czStore';
import type {
  BlockedUserItem,
  FriendRequestItem,
  PublicUser,
  SelfUser,
} from '../types';
import { Avatar } from './Avatar';

interface FriendsTabProps {
  selfUser: SelfUser;
  friends: PublicUser[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  blockedUsers: BlockedUserItem[];
  searchQuery: string;
  onRefresh: () => void;
  onOpenAddModal: () => void;
  onOpenChat: (peer: PublicUser) => void;
  onStartCall: (peer: PublicUser, callType: 'audio' | 'video') => void;
}

export const FriendsTab: React.FC<FriendsTabProps> = ({
  selfUser,
  friends,
  incomingRequests,
  outgoingRequests,
  blockedUsers,
  searchQuery,
  onRefresh,
  onOpenAddModal,
  onOpenChat,
  onStartCall,
}) => {
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [section, setSection] = useState<'all' | 'requests' | 'blocked'>('all');

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(selfUser.uid);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleShareUid = async () => {
    const shareText = `Add me on CZ Chat! My personal UID: ${selfUser.uid}\n${window.location.origin}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Connect on CZ Chat',
          text: shareText,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyUid();
  };

  const handleRespond = async (
    requestId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => {
    setBusyId(`req-${requestId}`);
    try {
      await respondFriendRequest(requestId, action);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleUnfriend = async (friend: PublicUser) => {
    setBusyId(`unfriend-${friend.uid}`);
    try {
      await unfriendUser(selfUser.authUid, friend.authUid);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleBlock = async (friend: PublicUser) => {
    setBusyId(`block-${friend.uid}`);
    try {
      await blockUser(selfUser, friend);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (user: PublicUser) => {
    setBusyId(`unblock-${user.uid}`);
    try {
      await unblockUser(selfUser.authUid, user.authUid);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredFriends = friends.filter(
    (f) =>
      !q ||
      f.displayName.toLowerCase().includes(q) ||
      f.uid.toLowerCase().includes(q)
  );

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin pb-24 md:pb-6">
      {/* Luxury Obsidian Black & Royal Gold Personal UID Showcase Card */}
      <div className="p-4 border-b border-neutral-100 dark:border-neutral-800 space-y-3">
        <div className="p-4 rounded-2xl bg-[#0A0A0C] border border-[#D4AF37]/30 text-white shadow-lg shadow-black/20 relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 relative z-10">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-[#F3D578] font-semibold">
                Your CZ UID (share to connect)
              </p>
              <p className="text-lg font-bold font-mono-uid text-white tracking-wide truncate">
                {selfUser.uid}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => void handleCopyUid()}
                className="min-h-[40px] px-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[#F3D578]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy'}
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => void handleShareUid()}
                aria-label="Share CZ UID"
                title="Share CZ UID"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/12 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onOpenAddModal}
                className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-xs font-bold flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                Add UID
              </motion.button>
            </div>
          </div>
        </div>

        {/* Sub-filter tabs with smooth sliding highlight */}
        <div className="flex items-center gap-1 p-1 bg-[#F4F2EC] dark:bg-[#17171D] rounded-xl">
          {(
            [
              { id: 'all', label: `Friends (${friends.length})` },
              {
                id: 'requests',
                label: `Requests (${incomingRequests.length + outgoingRequests.length})`,
              },
              { id: 'blocked', label: `Blocked (${blockedUsers.length})` },
            ] as const
          ).map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`relative flex-1 min-w-0 min-h-[38px] px-1.5 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors cursor-pointer z-10 truncate ${
                  active
                    ? 'text-[#0B0B0E] dark:text-[#FAFAFA]'
                    : 'text-[#57534E] dark:text-[#A1A1AA]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="friends-section-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-white dark:bg-[#232018] border border-[#D4AF37]/25 rounded-lg shadow-xs -z-10"
                  />
                )}
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Incoming Requests directly actionable in Friends view */}
      {section === 'all' && incomingRequests.length > 0 && (
        <div className="border-b border-[#E7D49C]/80 dark:border-[#D4AF37]/25 bg-[#FAF5E4]/80 dark:bg-[#D4AF37]/10">
          <div className="px-4 pt-3 pb-1 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158]">
              Incoming Friend Requests ({incomingRequests.length})
            </span>
          </div>
          {incomingRequests.map((req) => (
            <div
              key={req.requestId}
              className="px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <Avatar
                  name={req.user.displayName}
                  color={req.user.avatarColor}
                  avatarUrl={req.user.avatarUrl}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                    {req.user.displayName}
                  </p>
                  <p className="text-xs font-mono-uid text-[#57534E] dark:text-[#A1A1AA]">
                    {req.user.uid}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <button
                  type="button"
                  disabled={busyId === `req-${req.requestId}`}
                  onClick={() => void handleRespond(req.requestId, 'accept')}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Accept
                </button>
                <button
                  type="button"
                  disabled={busyId === `req-${req.requestId}`}
                  onClick={() => void handleRespond(req.requestId, 'decline')}
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-[#57534E] dark:text-[#A1A1AA] flex items-center justify-center cursor-pointer"
                  aria-label="Decline"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'all' && outgoingRequests.length > 0 && (
        <div className="px-4 py-2.5 bg-[#FAF8F2] dark:bg-[#0B0B0E] border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
          <span className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
            {outgoingRequests.length} sent{' '}
            {outgoingRequests.length === 1 ? 'request' : 'requests'} waiting for acceptance
          </span>
          <button
            type="button"
            onClick={() => setSection('requests')}
            className="text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158] min-h-[36px] px-2 cursor-pointer shrink-0"
          >
            View
          </button>
        </div>
      )}

      {section === 'all' && (
        <div>
          {filteredFriends.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[#57534E] dark:text-[#A1A1AA]">
                {q
                  ? 'No friends match your search.'
                  : 'No friends yet. Add someone using their CZ UID!'}
              </p>
              {!q && (
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <UserPlus className="w-4 h-4" />
                  Add Friend by UID
                </button>
              )}
            </div>
          ) : (
            filteredFriends.map((friend) => (
              <motion.div
                key={friend.uid}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 border-b border-neutral-100 dark:border-neutral-800/80 hover:bg-[#FAF8F2]/80 dark:hover:bg-[#17171D]/60 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenChat(friend)}
                  className="flex items-center gap-3 flex-1 min-w-[175px] text-left cursor-pointer"
                >
                  <Avatar
                    name={friend.displayName}
                    color={friend.avatarColor}
                    avatarUrl={friend.avatarUrl}
                    online={friend.isOnline}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                      {friend.displayName}
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] truncate">
                      <span className="font-mono-uid">{friend.uid}</span> ·{' '}
                      {friend.isOnline ? 'Online' : friend.about}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0 ml-auto">
                  <button
                    type="button"
                    onClick={() => onOpenChat(friend)}
                    title="Message"
                    aria-label={`Message ${friend.displayName}`}
                    className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#9A6F07] dark:text-[#E5C158] hover:bg-[#FAF2D6] dark:hover:bg-white/5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(friend, 'audio')}
                    title="Voice Call"
                    aria-label={`Voice call ${friend.displayName}`}
                    className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(friend, 'video')}
                    title="Video Call"
                    aria-label={`Video call ${friend.displayName}`}
                    className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === `unfriend-${friend.uid}`}
                    onClick={() => void handleUnfriend(friend)}
                    title="Unfriend"
                    aria-label={`Unfriend ${friend.displayName}`}
                    className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#78716C] hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === `block-${friend.uid}`}
                    onClick={() => void handleBlock(friend)}
                    title="Block"
                    aria-label={`Block ${friend.displayName}`}
                    className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#78716C] hover:text-red-600 hover:bg-red-50 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <ShieldBan className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            ))
          )}
        </div>
      )}

      {section === 'requests' && (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
          {incomingRequests.length === 0 && outgoingRequests.length === 0 && (
            <div className="p-8 text-center text-sm text-[#57534E] dark:text-[#A1A1AA]">
              No pending friend requests.
            </div>
          )}

          {incomingRequests.length > 0 && (
            <div>
              <p className="px-4 pt-4 pb-2 text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158]">
                Incoming Requests
              </p>
              {incomingRequests.map((req) => (
                <div
                  key={req.requestId}
                  className="px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Avatar
                      name={req.user.displayName}
                      color={req.user.avatarColor}
                      avatarUrl={req.user.avatarUrl}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                        {req.user.displayName}
                      </p>
                      <p className="text-xs font-mono-uid text-[#57534E] dark:text-[#A1A1AA]">
                        {req.user.uid}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-auto">
                    <button
                      type="button"
                      disabled={busyId === `req-${req.requestId}`}
                      onClick={() => void handleRespond(req.requestId, 'accept')}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `req-${req.requestId}`}
                      onClick={() => void handleRespond(req.requestId, 'decline')}
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-[#57534E] dark:text-[#A1A1AA] flex items-center justify-center cursor-pointer"
                      aria-label="Decline"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {outgoingRequests.length > 0 && (
            <div>
              <p className="px-4 pt-4 pb-2 text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA]">
                Sent Requests
              </p>
              {outgoingRequests.map((req) => (
                <div
                  key={req.requestId}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={req.user.displayName}
                      color={req.user.avatarColor}
                      avatarUrl={req.user.avatarUrl}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                        {req.user.displayName}
                      </p>
                      <p className="text-xs font-mono-uid text-[#57534E] dark:text-[#A1A1AA]">
                        {req.user.uid}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `req-${req.requestId}`}
                    onClick={() => void handleRespond(req.requestId, 'cancel')}
                    className="min-h-[40px] px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA] cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'blocked' && (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
          {blockedUsers.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#57534E] dark:text-[#A1A1AA]">
              No blocked users.
            </div>
          ) : (
            blockedUsers.map((item) => (
              <div
                key={item.blockId}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={item.user.displayName}
                    color={item.user.avatarColor}
                    avatarUrl={item.user.avatarUrl}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                      {item.user.displayName}
                    </p>
                    <p className="text-xs font-mono-uid text-[#57534E] dark:text-[#A1A1AA]">
                      {item.user.uid}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === `unblock-${item.user.uid}`}
                  onClick={() => void handleUnblock(item.user)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158] cursor-pointer shrink-0"
                >
                  Unblock
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
