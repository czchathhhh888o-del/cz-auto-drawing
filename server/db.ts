import Database from 'better-sqlite3';
import crypto from 'crypto';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'czchat.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    about TEXT NOT NULL DEFAULT 'Hey there! I am using CZ Chat.',
    avatar_color TEXT NOT NULL DEFAULT '#008069',
    avatar_url TEXT NOT NULL DEFAULT '',
    last_seen INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS otp_challenges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_otp_email_created ON otp_challenges(email, created_at DESC);

  CREATE TABLE IF NOT EXISTS friend_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_uid TEXT NOT NULL,
    receiver_uid TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'declined')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE(sender_uid, receiver_uid)
  );
  CREATE INDEX IF NOT EXISTS idx_fr_sender ON friend_requests(sender_uid);
  CREATE INDEX IF NOT EXISTS idx_fr_receiver ON friend_requests(receiver_uid);

  CREATE TABLE IF NOT EXISTS blocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    blocker_uid TEXT NOT NULL,
    blocked_uid TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(blocker_uid, blocked_uid)
  );
  CREATE INDEX IF NOT EXISTS idx_blocks_pair ON blocks(blocker_uid, blocked_uid);

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    sender_uid TEXT NOT NULL,
    receiver_uid TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('text', 'image', 'audio', 'system')),
    content TEXT NOT NULL,
    media_data TEXT NOT NULL DEFAULT '',
    reply_to_id TEXT NOT NULL DEFAULT '',
    reactions_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'sent' CHECK(status IN ('sent', 'delivered', 'read')),
    deleted_for_everyone INTEGER NOT NULL DEFAULT 0,
    deleted_for_uids_json TEXT NOT NULL DEFAULT '[]',
    starred_by_uids_json TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_msg_conv_time ON messages(conversation_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_msg_receiver_status ON messages(receiver_uid, status);

  CREATE TABLE IF NOT EXISTS call_logs (
    id TEXT PRIMARY KEY,
    caller_uid TEXT NOT NULL,
    callee_uid TEXT NOT NULL,
    call_type TEXT NOT NULL CHECK(call_type IN ('audio', 'video')),
    status TEXT NOT NULL CHECK(status IN ('ringing', 'answered', 'missed', 'declined', 'ended')),
    duration_sec INTEGER NOT NULL DEFAULT 0,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_calls_users ON call_logs(caller_uid, callee_uid, started_at DESC);

  CREATE TABLE IF NOT EXISTS statuses (
    id TEXT PRIMARY KEY,
    author_uid TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('text', 'image')),
    content TEXT NOT NULL,
    bg_color TEXT NOT NULL DEFAULT '#008069',
    media_data TEXT NOT NULL DEFAULT '',
    viewed_by_json TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_statuses_author_exp ON statuses(author_uid, expires_at DESC);

  CREATE TABLE IF NOT EXISTS chat_preferences (
    user_uid TEXT NOT NULL,
    peer_uid TEXT NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0,
    muted INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    cleared_at INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_uid, peer_uid)
  );
`);

const AVATAR_COLORS = [
  '#008069',
  '#027eb5',
  '#6b4c9a',
  '#b45309',
  '#be185d',
  '#0f766e',
  '#4338ca',
  '#15803d',
];

const UID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateUniqueUid(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.randomBytes(6);
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += UID_CHARS[bytes[i] % UID_CHARS.length];
    }
    const uid = `CZ-${code}`;
    const existing = db.prepare('SELECT uid FROM users WHERE uid = ?').get(uid);
    if (!existing) {
      return uid;
    }
  }
  return `CZ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function getConversationId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}::${uidB}` : `${uidB}::${uidA}`;
}

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  display_name: string;
  about: string;
  avatar_color: string;
  avatar_url: string;
  last_seen: number;
  created_at: number;
}

export function toPublicUser(user: DbUser) {
  return {
    uid: user.uid,
    displayName: user.display_name,
    about: user.about,
    avatarColor: user.avatar_color,
    avatarUrl: user.avatar_url,
    lastSeen: user.last_seen,
  };
}

export function toSelfUser(user: DbUser) {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.display_name,
    about: user.about,
    avatarColor: user.avatar_color,
    avatarUrl: user.avatar_url,
    lastSeen: user.last_seen,
    createdAt: user.created_at,
  };
}

export function areFriends(uidA: string, uidB: string): boolean {
  const row = db
    .prepare(
      `SELECT id FROM friend_requests
       WHERE status = 'accepted'
       AND ((sender_uid = ? AND receiver_uid = ?) OR (sender_uid = ? AND receiver_uid = ?))
       LIMIT 1`
    )
    .get(uidA, uidB, uidB, uidA);
  return Boolean(row);
}

export function isBlockedBetween(uidA: string, uidB: string): {
  blockedByMe: boolean;
  blockedByPeer: boolean;
  anyBlocked: boolean;
} {
  const byMe = db
    .prepare('SELECT id FROM blocks WHERE blocker_uid = ? AND blocked_uid = ? LIMIT 1')
    .get(uidA, uidB);
  const byPeer = db
    .prepare('SELECT id FROM blocks WHERE blocker_uid = ? AND blocked_uid = ? LIMIT 1')
    .get(uidB, uidA);
  return {
    blockedByMe: Boolean(byMe),
    blockedByPeer: Boolean(byPeer),
    anyBlocked: Boolean(byMe || byPeer),
  };
}
