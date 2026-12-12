export type ChatMessageType =
  | 'text'
  | 'image'
  | 'audio'
  | 'view_once'
  | 'doodle'
  | 'poll'
  | 'game'
  | 'nudge'
  | 'sound'
  | 'walkie'
  | 'system';

export type VoiceEffectType = 'normal' | 'deep' | 'robot' | 'chipmunk' | 'echo';

export interface SelfUser {
  authUid: string;
  uid: string;
  email: string;
  displayName: string;
  about: string;
  mood?: string;
  avatarColor: string;
  avatarUrl: string;
  lastSeen: number;
  createdAt: number;
}

export interface PublicUser {
  authUid: string;
  uid: string;
  displayName: string;
  about: string;
  mood?: string;
  avatarColor: string;
  avatarUrl: string;
  lastSeen: number;
  isOnline?: boolean;
  isBurner?: boolean;
  expiresAt?: number;
}

export interface ChatSummary {
  convId: string;
  peer: PublicUser;
  isFriend: boolean;
  blockedByMe: boolean;
  blockedByPeer: boolean;
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  clearedAt: number;
  clearedBothAt: number;
  disappearSec: number;
  vanishMode: boolean;
  streakCount: number;
  streakDay: string;
  isPeerTyping: boolean;
  unreadCount: number;
  lastMessage: {
    id: string;
    senderUid: string;
    type: ChatMessageType | 'none';
    content: string;
    status: 'sent' | 'delivered' | 'read';
    deletedForEveryone: boolean;
    createdAt: number;
  } | null;
  sortTime: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderAuthUid: string;
  receiverAuthUid: string;
  senderUid: string;
  receiverUid: string;
  type: ChatMessageType;
  content: string;
  mediaData: string;
  meta?: string;
  expiresAt?: number;
  replyToId: string;
  reactions: Record<string, string>;
  status: 'sent' | 'delivered' | 'read';
  deletedForEveryone: boolean;
  deletedForUids: string[];
  starredByUids: string[];
  starred: boolean;
  createdAt: number;
}

export interface FriendRequestItem {
  requestId: string;
  senderAuthUid: string;
  receiverAuthUid: string;
  requestedAt: number;
  user: PublicUser;
}

export interface BlockedUserItem {
  blockId: string;
  blockedAt: number;
  user: PublicUser;
}

export interface StatusItem {
  id: string;
  authorAuthUid: string;
  authorUid: string;
  authorName: string;
  authorAvatarColor: string;
  authorAvatarUrl: string;
  type: 'text' | 'image' | 'audio';
  content: string;
  bgColor: string;
  mediaData: string;
  viewedByUids: string[];
  viewedByMe: boolean;
  viewCount: number;
  createdAt: number;
  expiresAt: number;
}

export interface CallLogItem {
  id: string;
  direction: 'incoming' | 'outgoing';
  peer: {
    authUid: string;
    uid: string;
    displayName: string;
    avatarColor: string;
    avatarUrl: string;
  };
  callType: 'audio' | 'video';
  status: 'ringing' | 'answered' | 'missed' | 'declined' | 'ended';
  durationSec: number;
  startedAt: number;
}

export interface ActiveCallState {
  callId: string;
  peer: PublicUser;
  callType: 'audio' | 'video';
  direction: 'incoming' | 'outgoing';
  phase: 'ringing' | 'connecting' | 'connected';
  startedAt?: number;
  pendingOfferSdp?: RTCSessionDescriptionInit;
  connectionNote?: string;
  signalingReady?: boolean;
}

export interface GroupChat {
  id: string;
  name: string;
  description: string;
  avatarColor: string;
  adminUid: string;
  memberUids: string[];
  memberCzUids: string[];
  lastMessageText: string;
  lastMessageSenderName: string;
  createdAt: number;
  updatedAt: number;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  senderUid: string;
  senderCzUid: string;
  senderName: string;
  type: 'text' | 'image' | 'audio' | 'doodle' | 'poll' | 'sound';
  content: string;
  mediaData: string;
  createdAt: number;
}

export interface ScheduledMessageItem {
  id: string;
  peerAuthUid: string;
  peerName: string;
  content: string;
  sendAt: number;
}

export interface BurnerUidItem {
  czUid: string;
  label: string;
  createdAt: number;
  expiresAt: number;
}

export type MainTab = 'chats' | 'updates' | 'friends' | 'calls';
export type ChatWallpaper = 'doodle' | 'emerald' | 'slate' | 'sand';

export type ChatHubTool =
  | 'open_chat'
  | 'doodle'
  | 'poll'
  | 'games'
  | 'nudge'
  | 'soundboard'
  | 'view_once'
  | 'schedule'
  | 'translate'
  | 'voice_fx'
  | 'walkie'
  | 'disappear'
  | 'vanish'
  | 'clear_both'
  | 'lock_chat';

