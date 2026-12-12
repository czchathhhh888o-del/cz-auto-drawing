import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { firestoreDb, handleFirestoreError, OperationType } from '../firebase';
import type {
  BurnerUidItem,
  CallLogItem,
  ChatMessage,
  ChatMessageType,
  GroupChat,
  GroupMessage,
  PublicUser,
  SelfUser,
  StatusItem,
} from '../types';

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

function requireDb() {
  if (!firestoreDb) {
    throw new Error('Firebase Firestore is not configured.');
  }
  return firestoreDb;
}

export function pairId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function tsToMillis(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (
    typeof val === 'object' &&
    val !== null &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

const inFlightEnsureMap = new Map<string, Promise<SelfUser>>();

export async function deriveEmailKey(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function deriveCzUid(
  seed: string,
  attempt = 0
): Promise<string> {
  const input = attempt === 0 ? seed : `${seed}:${attempt}`;
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += UID_CHARS[bytes[i] % UID_CHARS.length];
  }
  return `CZ-${code}`;
}

export function mapCzDocToPublicUser(
  data: Record<string, unknown>
): PublicUser {
  return {
    authUid: String(data.ownerUid || ''),
    uid: String(data.czUid || ''),
    displayName: String(data.displayName || 'CZ User'),
    about: String(data.about || 'Hey there! I am using CZ Chat.'),
    mood: String(data.mood || ''),
    avatarColor: String(data.avatarColor || '#008069'),
    avatarUrl: String(data.avatarUrl || ''),
    isOnline: Boolean(data.isOnline),
    isBurner: Boolean(data.isBurner),
    expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
    lastSeen: tsToMillis(data.lastSeen),
  };
}

function defaultDisplayName(user: User, email: string): string {
  return (
    (user.displayName && user.displayName.trim().slice(0, 40)) ||
    email
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c: string) => c.toUpperCase())
      .slice(0, 32) ||
    'CZ User'
  );
}

export function ensureUserAccount(user: User): Promise<SelfUser> {
  const existingPromise = inFlightEnsureMap.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }
  const task = runEnsureUserAccount(user).finally(() => {
    inFlightEnsureMap.delete(user.uid);
  });
  inFlightEnsureMap.set(user.uid, task);
  return task;
}

async function runEnsureUserAccount(user: User): Promise<SelfUser> {
  const db = requireDb();
  const authEmail = (user.email || '').trim();
  const normalizedEmail = authEmail.toLowerCase();
  if (!authEmail) {
    throw new Error('Verified Google email is required.');
  }

  const emailKey = await deriveEmailKey(normalizedEmail);
  const userRef = doc(db, 'users', user.uid);
  const emailRef = doc(db, 'email_accounts', emailKey);

  let existingEmailSnap;
  let existingUserSnap;
  try {
    [existingEmailSnap, existingUserSnap] = await Promise.all([
      getDoc(emailRef),
      getDoc(userRef),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `email_accounts/${emailKey}`);
  }

  // Case 1 (Canonical Lock): This Gmail already owns a permanent CZ UID in email_accounts
  if (existingEmailSnap.exists()) {
    const emailData = existingEmailSnap.data();
    const existingCzUid = String(emailData.czUid || '');
    const czRef = doc(db, 'cz_uids', existingCzUid);

    let czSnap;
    try {
      czSnap = await getDoc(czRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `cz_uids/${existingCzUid}`);
    }

    if (czSnap.exists()) {
      const czData = czSnap.data();
      const batch = writeBatch(db);
      let needsBatch = false;

      if (!existingUserSnap.exists()) {
        batch.set(userRef, {
          uid: user.uid,
          czUid: existingCzUid,
          email: normalizedEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        needsBatch = true;
      }

      if (String(emailData.uid || '') !== user.uid) {
        batch.update(emailRef, {
          uid: user.uid,
          updatedAt: serverTimestamp(),
        });
        needsBatch = true;
      }

      if (needsBatch) {
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        }
      }

      if (String(czData.ownerUid || '') === user.uid) {
        void updateDoc(czRef, {
          isOnline: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      return {
        authUid: user.uid,
        uid: existingCzUid,
        email: normalizedEmail,
        displayName: String(czData.displayName || 'CZ User'),
        about: String(czData.about || 'Hey there! I am using CZ Chat.'),
        mood: String(czData.mood || ''),
        avatarColor: String(czData.avatarColor || pickAvatarColor(existingCzUid)),
        avatarUrl: String(czData.avatarUrl || ''),
        lastSeen: Date.now(),
        createdAt: tsToMillis(
          existingUserSnap.exists()
            ? existingUserSnap.data().createdAt
            : emailData.createdAt
        ),
      };
    }

    // Public directory doc missing: recreate preserving exact existingCzUid
    const defaultName = defaultDisplayName(user, normalizedEmail);
    const avatarColor = pickAvatarColor(existingCzUid);
    const batch = writeBatch(db);
    if (!existingUserSnap.exists()) {
      batch.set(userRef, {
        uid: user.uid,
        czUid: existingCzUid,
        email: normalizedEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(czRef, {
      czUid: existingCzUid,
      ownerUid: user.uid,
      displayName: defaultName,
      about: 'Hey there! I am using CZ Chat.',
      avatarColor,
      avatarUrl: '',
      isOnline: true,
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (String(emailData.uid || '') !== user.uid) {
      batch.update(emailRef, {
        uid: user.uid,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cz_uids/${existingCzUid}`);
    }
    return {
      authUid: user.uid,
      uid: existingCzUid,
      email: normalizedEmail,
      displayName: defaultName,
      about: 'Hey there! I am using CZ Chat.',
      avatarColor,
      avatarUrl: '',
      lastSeen: Date.now(),
      createdAt: tsToMillis(emailData.createdAt),
    };
  }

  // Case 2: Existing account in users/{uid} without email_accounts backfill yet
  if (existingUserSnap.exists()) {
    const userData = existingUserSnap.data();
    const czUid = String(userData.czUid || '');
    const czRef = doc(db, 'cz_uids', czUid);

    let czSnap;
    try {
      czSnap = await getDoc(czRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `cz_uids/${czUid}`);
    }

    if (czSnap.exists()) {
      const czData = czSnap.data();
      try {
        await setDoc(emailRef, {
          emailKey,
          email: normalizedEmail,
          uid: user.uid,
          czUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal backfill
      }

      if (String(czData.ownerUid || '') === user.uid) {
        await updateDoc(czRef, {
          isOnline: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      return {
        authUid: user.uid,
        uid: czUid,
        email: normalizedEmail,
        displayName: String(czData.displayName || 'CZ User'),
        about: String(czData.about || 'Hey there! I am using CZ Chat.'),
        mood: String(czData.mood || ''),
        avatarColor: String(czData.avatarColor || pickAvatarColor(czUid)),
        avatarUrl: String(czData.avatarUrl || ''),
        lastSeen: Date.now(),
        createdAt: tsToMillis(userData.createdAt),
      };
    }

    const defaultName = defaultDisplayName(user, normalizedEmail);
    const avatarColor = pickAvatarColor(czUid);
    try {
      await setDoc(czRef, {
        czUid,
        ownerUid: user.uid,
        displayName: defaultName,
        about: 'Hey there! I am using CZ Chat.',
        avatarColor,
        avatarUrl: '',
        isOnline: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(emailRef, {
        emailKey,
        email: normalizedEmail,
        uid: user.uid,
        czUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cz_uids/${czUid}`);
    }
    return {
      authUid: user.uid,
      uid: czUid,
      email: normalizedEmail,
      displayName: defaultName,
      about: 'Hey there! I am using CZ Chat.',
      avatarColor,
      avatarUrl: '',
      lastSeen: Date.now(),
      createdAt: tsToMillis(userData.createdAt),
    };
  }

  // Case 3: First-time registration for this Gmail -> derive deterministic CZ UID from normalized email
  let chosenCzUid = await deriveCzUid(normalizedEmail, 0);
  let reuseExistingCzDoc = false;
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = await deriveCzUid(normalizedEmail, attempt);
    let candidateSnap;
    try {
      candidateSnap = await getDoc(doc(db, 'cz_uids', candidate));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `cz_uids/${candidate}`);
    }
    if (!candidateSnap.exists()) {
      chosenCzUid = candidate;
      reuseExistingCzDoc = false;
      break;
    }
    if (candidateSnap.data().ownerUid === user.uid) {
      chosenCzUid = candidate;
      reuseExistingCzDoc = true;
      break;
    }
  }

  const defaultName = defaultDisplayName(user, normalizedEmail);
  const avatarColor = pickAvatarColor(chosenCzUid);

  const batch = writeBatch(db);
  batch.set(userRef, {
    uid: user.uid,
    czUid: chosenCzUid,
    email: normalizedEmail,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(emailRef, {
    emailKey,
    email: normalizedEmail,
    uid: user.uid,
    czUid: chosenCzUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (!reuseExistingCzDoc) {
    batch.set(doc(db, 'cz_uids', chosenCzUid), {
      czUid: chosenCzUid,
      ownerUid: user.uid,
      displayName: defaultName,
      about: 'Hey there! I am using CZ Chat.',
      avatarColor,
      avatarUrl: '',
      isOnline: true,
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  return {
    authUid: user.uid,
    uid: chosenCzUid,
    email: normalizedEmail,
    displayName: defaultName,
    about: 'Hey there! I am using CZ Chat.',
    avatarColor,
    avatarUrl: '',
    lastSeen: Date.now(),
    createdAt: Date.now(),
  };
}

export async function setPresence(
  selfUser: SelfUser,
  isOnline: boolean
): Promise<void> {
  const db = requireDb();
  try {
    await updateDoc(doc(db, 'cz_uids', selfUser.uid), {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal on unload/signout
  }
}

export async function updateMyProfile(
  selfUser: SelfUser,
  patch: { displayName: string; about: string; avatarUrl: string; mood?: string }
): Promise<SelfUser> {
  const db = requireDb();
  const displayName = patch.displayName.trim().slice(0, 40);
  const about = patch.about.trim().slice(0, 140);
  const mood = (patch.mood !== undefined ? patch.mood : selfUser.mood || '').trim().slice(0, 60);
  const avatarUrl = patch.avatarUrl || '';
  if (!displayName) {
    throw new Error('Display name cannot be empty.');
  }
  if (avatarUrl.length > 450_000) {
    throw new Error('Avatar image is too large (max 300KB).');
  }

  try {
    await updateDoc(doc(db, 'cz_uids', selfUser.uid), {
      displayName,
      about,
      mood,
      avatarUrl,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `cz_uids/${selfUser.uid}`);
  }

  return {
    ...selfUser,
    displayName,
    about,
    mood,
    avatarUrl,
    lastSeen: Date.now(),
  };
}

export async function createBurnerCzUid(
  selfUser: SelfUser,
  label: string
): Promise<BurnerUidItem> {
  const db = requireDb();
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += UID_CHARS[Math.floor(Math.random() * UID_CHARS.length)];
  }
  const burnerCzUid = `CZ-B${code.slice(0, 5)}`;
  const now = Date.now();
  const expiresAt = now + 24 * 60 * 60 * 1000;
  const cleanLabel = label.trim().slice(0, 32) || 'Temporary Burner';

  try {
    await setDoc(doc(db, 'cz_uids', burnerCzUid), {
      czUid: burnerCzUid,
      ownerUid: selfUser.authUid,
      displayName: selfUser.displayName.slice(0, 40),
      about: `${cleanLabel} • Auto-expires in 24h`.slice(0, 140),
      avatarColor: '#D4AF37',
      avatarUrl: '',
      isOnline: true,
      isBurner: true,
      expiresAt,
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `cz_uids/${burnerCzUid}`);
  }

  return {
    czUid: burnerCzUid,
    label: cleanLabel,
    createdAt: now,
    expiresAt,
  };
}

export async function deleteBurnerCzUid(burnerCzUid: string): Promise<void> {
  const db = requireDb();
  try {
    await deleteDoc(doc(db, 'cz_uids', burnerCzUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `cz_uids/${burnerCzUid}`);
  }
}

export async function fetchCzProfileByCzUid(
  czUid: string
): Promise<PublicUser | null> {
  const db = requireDb();
  const normalized = czUid.trim().toUpperCase();
  if (!/^CZ-[A-Z0-9]{4,12}$/.test(normalized)) return null;
  try {
    const snap = await getDoc(doc(db, 'cz_uids', normalized));
    if (!snap.exists()) return null;
    return mapCzDocToPublicUser(snap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `cz_uids/${normalized}`);
  }
}

export interface LookupResult {
  found: boolean;
  isSelf: boolean;
  user: PublicUser;
  relation:
    | 'self'
    | 'none'
    | 'friends'
    | 'outgoing_pending'
    | 'incoming_pending'
    | 'blocked';
  requestId: string | null;
}

export async function lookupUserByCzUid(
  selfUser: SelfUser,
  rawCzUid: string
): Promise<LookupResult> {
  const db = requireDb();
  const targetCzUid = rawCzUid.trim().toUpperCase();
  if (!/^CZ-[A-Z0-9]{4,12}$/.test(targetCzUid)) {
    throw new Error('Enter a valid CZ UID (example: CZ-7K4M9P).');
  }

  if (targetCzUid === selfUser.uid) {
    return {
      found: true,
      isSelf: true,
      user: {
        authUid: selfUser.authUid,
        uid: selfUser.uid,
        displayName: selfUser.displayName,
        about: selfUser.about,
        avatarColor: selfUser.avatarColor,
        avatarUrl: selfUser.avatarUrl,
        lastSeen: selfUser.lastSeen,
        isOnline: true,
      },
      relation: 'self',
      requestId: null,
    };
  }

  let snap;
  try {
    snap = await getDoc(doc(db, 'cz_uids', targetCzUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `cz_uids/${targetCzUid}`);
  }

  if (!snap.exists()) {
    throw new Error('No CZ Chat user found with this UID.');
  }

  const targetUser = mapCzDocToPublicUser(snap.data());
  const targetAuthUid = targetUser.authUid;

  let blockedByPeerSnap;
  let blockedByMeSnap;
  let reqSnap;
  try {
    [blockedByPeerSnap, blockedByMeSnap, reqSnap] = await Promise.all([
      getDoc(doc(db, 'blocks', `${targetAuthUid}__${selfUser.authUid}`)),
      getDoc(doc(db, 'blocks', `${selfUser.authUid}__${targetAuthUid}`)),
      getDoc(doc(db, 'friend_requests', pairId(selfUser.authUid, targetAuthUid))),
    ]);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `friend_requests/${pairId(selfUser.authUid, targetAuthUid)}`
    );
  }

  if (blockedByPeerSnap.exists()) {
    throw new Error('No CZ Chat user found with this UID.');
  }

  let relation: LookupResult['relation'] = 'none';
  let requestId: string | null = null;
  if (blockedByMeSnap.exists()) {
    relation = 'blocked';
  } else if (reqSnap.exists()) {
    const reqData = reqSnap.data();
    requestId = reqSnap.id;
    if (reqData.status === 'accepted') {
      relation = 'friends';
    } else if (reqData.status === 'pending') {
      relation =
        reqData.senderUid === selfUser.authUid
          ? 'outgoing_pending'
          : 'incoming_pending';
    }
  }

  return {
    found: true,
    isSelf: false,
    user: {
      ...targetUser,
      isOnline: !blockedByMeSnap.exists() && Boolean(targetUser.isOnline),
    },
    relation,
    requestId,
  };
}

export async function sendFriendRequest(
  selfUser: SelfUser,
  targetUser: PublicUser
): Promise<{ status: 'pending' | 'accepted'; requestId: string }> {
  const db = requireDb();
  const reqId = pairId(selfUser.authUid, targetUser.authUid);

  let blockedByMeSnap;
  let blockedByPeerSnap;
  let existingSnap;
  try {
    [blockedByMeSnap, blockedByPeerSnap, existingSnap] = await Promise.all([
      getDoc(doc(db, 'blocks', `${selfUser.authUid}__${targetUser.authUid}`)),
      getDoc(doc(db, 'blocks', `${targetUser.authUid}__${selfUser.authUid}`)),
      getDoc(doc(db, 'friend_requests', reqId)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `friend_requests/${reqId}`);
  }

  if (blockedByMeSnap.exists()) {
    throw new Error('Unblock this user before sending a friend request.');
  }
  if (blockedByPeerSnap.exists()) {
    throw new Error('Unable to send friend request to this user.');
  }

  const reqRef = doc(db, 'friend_requests', reqId);
  if (existingSnap.exists()) {
    const data = existingSnap.data();
    if (data.status === 'accepted') {
      throw new Error('You are already friends.');
    }
    if (data.status === 'pending') {
      if (data.senderUid === targetUser.authUid) {
        try {
          await updateDoc(reqRef, {
            status: 'accepted',
            updatedAt: serverTimestamp(),
          });
          return { status: 'accepted', requestId: reqId };
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `friend_requests/${reqId}`);
        }
      }
      throw new Error('Friend request already sent.');
    }
    // Previously declined -> refresh as new pending from self -> target
    try {
      await updateDoc(reqRef, {
        senderUid: selfUser.authUid,
        receiverUid: targetUser.authUid,
        senderCzUid: selfUser.uid,
        receiverCzUid: targetUser.uid,
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
      return { status: 'pending', requestId: reqId };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `friend_requests/${reqId}`);
    }
  }

  try {
    await setDoc(reqRef, {
      id: reqId,
      senderUid: selfUser.authUid,
      receiverUid: targetUser.authUid,
      senderCzUid: selfUser.uid,
      receiverCzUid: targetUser.uid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { status: 'pending', requestId: reqId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friend_requests/${reqId}`);
  }
}

export async function respondFriendRequest(
  requestId: string,
  action: 'accept' | 'decline' | 'cancel'
): Promise<void> {
  const db = requireDb();
  const ref = doc(db, 'friend_requests', requestId);
  try {
    if (action === 'cancel') {
      await deleteDoc(ref);
    } else {
      await updateDoc(ref, {
        status: action === 'accept' ? 'accepted' : 'declined',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      action === 'cancel' ? OperationType.DELETE : OperationType.UPDATE,
      `friend_requests/${requestId}`
    );
  }
}

export async function unfriendUser(
  selfAuthUid: string,
  peerAuthUid: string
): Promise<void> {
  const db = requireDb();
  const reqId = pairId(selfAuthUid, peerAuthUid);
  try {
    await deleteDoc(doc(db, 'friend_requests', reqId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friend_requests/${reqId}`);
  }
}

export async function blockUser(
  selfUser: SelfUser,
  peer: PublicUser
): Promise<void> {
  const db = requireDb();
  const bId = `${selfUser.authUid}__${peer.authUid}`;
  const reqId = pairId(selfUser.authUid, peer.authUid);

  try {
    await setDoc(doc(db, 'blocks', bId), {
      id: bId,
      blockerUid: selfUser.authUid,
      blockedUid: peer.authUid,
      blockerCzUid: selfUser.uid,
      blockedCzUid: peer.uid,
      createdAt: serverTimestamp(),
    });

    const reqSnap = await getDoc(doc(db, 'friend_requests', reqId));
    if (reqSnap.exists()) {
      const data = reqSnap.data();
      if (
        data.status === 'accepted' ||
        (data.status === 'pending' && data.senderUid === selfUser.authUid)
      ) {
        await deleteDoc(doc(db, 'friend_requests', reqId));
      } else if (
        data.status === 'pending' &&
        data.receiverUid === selfUser.authUid
      ) {
        await updateDoc(doc(db, 'friend_requests', reqId), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `blocks/${bId}`);
  }
}

export async function unblockUser(
  selfAuthUid: string,
  peerAuthUid: string
): Promise<void> {
  const db = requireDb();
  const bId = `${selfAuthUid}__${peerAuthUid}`;
  try {
    await deleteDoc(doc(db, 'blocks', bId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blocks/${bId}`);
  }
}

function todayDayString(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

function defaultLabelForMessageType(type: Exclude<ChatMessageType, 'system'>): string {
  switch (type) {
    case 'image':
      return 'Photo';
    case 'audio':
      return 'Voice message';
    case 'view_once':
      return 'View-once photo';
    case 'doodle':
      return 'Sketch doodle';
    case 'poll':
      return 'Poll';
    case 'game':
      return 'Mini-Game';
    case 'nudge':
      return 'Nudge!';
    case 'sound':
      return 'Sound effect';
    case 'walkie':
      return 'Walkie-Talkie';
    default:
      return 'Message';
  }
}

export async function sendChatMessage(
  selfUser: SelfUser,
  peer: PublicUser,
  payload: {
    type: Exclude<ChatMessageType, 'system'>;
    content: string;
    mediaData?: string;
    meta?: string;
    replyToId?: string;
    disappearSec?: number;
    vanishMode?: boolean;
  }
): Promise<void> {
  const db = requireDb();
  const convId = pairId(selfUser.authUid, peer.authUid);
  const [userA, userB] =
    selfUser.authUid < peer.authUid
      ? [selfUser.authUid, peer.authUid]
      : [peer.authUid, selfUser.authUid];
  const [userACzUid, userBCzUid] =
    selfUser.authUid < peer.authUid
      ? [selfUser.uid, peer.uid]
      : [peer.uid, selfUser.uid];

  const finalContent =
    payload.content.trim().slice(0, 4000) || defaultLabelForMessageType(payload.type);
  const mediaData = payload.mediaData || '';
  if (mediaData.length > 740_000) {
    throw new Error('Attachment is too large. Please choose a smaller file.');
  }
  const meta = (payload.meta || '').slice(0, 15900);

  const msgId = crypto.randomUUID();
  const convRef = doc(db, 'conversations', convId);
  const msgRef = doc(db, 'conversations', convId, 'messages', msgId);

  let convSnap;
  try {
    convSnap = await getDoc(convRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `conversations/${convId}`);
  }

  const today = todayDayString(0);
  const yesterday = todayDayString(-1);
  let nextStreak = 1;
  let effectiveDisappearSec = payload.disappearSec || 0;
  let effectiveVanish = Boolean(payload.vanishMode);

  if (convSnap.exists()) {
    const cData = convSnap.data();
    const prevDay = String(cData.streakDay || '');
    const prevStreak = Number(cData.streakCount || 0);
    if (prevDay === today) {
      nextStreak = Math.max(1, prevStreak);
    } else if (prevDay === yesterday) {
      nextStreak = prevStreak + 1;
    } else {
      nextStreak = 1;
    }
    if (payload.disappearSec === undefined) {
      effectiveDisappearSec = Number(cData.disappearSec || 0);
    }
    if (payload.vanishMode === undefined) {
      effectiveVanish = Boolean(cData.vanishMode);
    }
  }

  const ttlSec = effectiveVanish
    ? Math.min(effectiveDisappearSec > 0 ? effectiveDisappearSec : 90, 90)
    : effectiveDisappearSec;
  const expiresAt = ttlSec > 0 ? Date.now() + ttlSec * 1000 : 0;

  const batch = writeBatch(db);
  if (!convSnap.exists()) {
    batch.set(convRef, {
      id: convId,
      userA,
      userB,
      userACzUid,
      userBCzUid,
      typingA: false,
      typingB: false,
      lastMessageId: msgId,
      lastMessageText: finalContent,
      lastMessageType: payload.type,
      lastMessageSenderUid: selfUser.authUid,
      lastMessageStatus: 'sent',
      lastMessageDeleted: false,
      disappearSec: effectiveDisappearSec,
      vanishMode: effectiveVanish,
      streakCount: 1,
      streakDay: today,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(convRef, {
      lastMessageId: msgId,
      lastMessageText: finalContent,
      lastMessageType: payload.type,
      lastMessageSenderUid: selfUser.authUid,
      lastMessageStatus: 'sent',
      lastMessageDeleted: false,
      streakCount: nextStreak,
      streakDay: today,
      updatedAt: serverTimestamp(),
    });
  }

  const msgDoc: Record<string, unknown> = {
    id: msgId,
    senderUid: selfUser.authUid,
    receiverUid: peer.authUid,
    senderCzUid: selfUser.uid,
    receiverCzUid: peer.uid,
    type: payload.type,
    content: finalContent,
    mediaData,
    replyToId: (payload.replyToId || '').slice(0, 128),
    reactions: {},
    status: 'sent',
    deletedForEveryone: false,
    deletedForUids: [],
    starredByUids: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (meta) msgDoc.meta = meta;
  if (expiresAt > 0) msgDoc.expiresAt = expiresAt;

  batch.set(msgRef, msgDoc);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `conversations/${convId}/messages/${msgId}`
    );
  }
}

export async function updateInteractiveMessageData(
  convId: string,
  messageId: string,
  mediaData: string
): Promise<void> {
  const db = requireDb();
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', messageId), {
      mediaData: mediaData.slice(0, 740_000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `conversations/${convId}/messages/${messageId}`
    );
  }
}

export async function markViewOnceOpened(
  convId: string,
  messageId: string
): Promise<void> {
  const db = requireDb();
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', messageId), {
      content: 'Opened',
      mediaData: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `conversations/${convId}/messages/${messageId}`
    );
  }
}

export async function updateConversationSettings(
  selfUser: SelfUser,
  peer: PublicUser,
  patch: {
    disappearSec?: number;
    vanishMode?: boolean;
    clearedBothAt?: number;
  }
): Promise<void> {
  const db = requireDb();
  const convId = pairId(selfUser.authUid, peer.authUid);
  const convRef = doc(db, 'conversations', convId);
  const [userA, userB] =
    selfUser.authUid < peer.authUid
      ? [selfUser.authUid, peer.authUid]
      : [peer.authUid, selfUser.authUid];
  const [userACzUid, userBCzUid] =
    selfUser.authUid < peer.authUid
      ? [selfUser.uid, peer.uid]
      : [peer.uid, selfUser.uid];

  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      await setDoc(convRef, {
        id: convId,
        userA,
        userB,
        userACzUid,
        userBCzUid,
        typingA: false,
        typingB: false,
        lastMessageId: '',
        lastMessageText: '',
        lastMessageType: 'none',
        lastMessageSenderUid: '',
        lastMessageStatus: 'sent',
        lastMessageDeleted: false,
        ...(patch.disappearSec !== undefined ? { disappearSec: patch.disappearSec } : {}),
        ...(patch.vanishMode !== undefined ? { vanishMode: patch.vanishMode } : {}),
        ...(patch.clearedBothAt !== undefined
          ? { clearedBothAt: patch.clearedBothAt }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(convRef, {
        ...(patch.disappearSec !== undefined ? { disappearSec: patch.disappearSec } : {}),
        ...(patch.vanishMode !== undefined ? { vanishMode: patch.vanishMode } : {}),
        ...(patch.clearedBothAt !== undefined
          ? { clearedBothAt: patch.clearedBothAt, lastMessageText: 'Chat cleared' }
          : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function setTypingIndicator(
  selfUser: SelfUser,
  peerAuthUid: string,
  isTyping: boolean
): Promise<void> {
  const db = requireDb();
  const convId = pairId(selfUser.authUid, peerAuthUid);
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const isUserA = data.userA === selfUser.authUid;
    const current = isUserA ? Boolean(data.typingA) : Boolean(data.typingB);
    if (current === isTyping) return;
    await updateDoc(convRef, {
      ...(isUserA ? { typingA: isTyping } : { typingB: isTyping }),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

export async function markMessagesRead(
  selfAuthUid: string,
  convId: string,
  messages: ChatMessage[],
  lastMessageId?: string
): Promise<void> {
  const db = requireDb();
  const unread = messages.filter(
    (m) => m.receiverAuthUid === selfAuthUid && m.status !== 'read'
  );
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  let touchesLast = false;
  for (const m of unread) {
    batch.update(doc(db, 'conversations', convId, 'messages', m.id), {
      status: 'read',
      updatedAt: serverTimestamp(),
    });
    if (lastMessageId && m.id === lastMessageId) {
      touchesLast = true;
    }
  }
  try {
    await batch.commit();
  } catch {
    // Non-fatal
  }
  if (touchesLast) {
    try {
      await updateDoc(doc(db, 'conversations', convId), {
        lastMessageStatus: 'read',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if friendship/block prevents summary update
    }
  }
}

export async function reactToMessage(
  selfAuthUid: string,
  convId: string,
  msg: ChatMessage,
  emoji: string
): Promise<void> {
  const db = requireDb();
  const nextReactions = { ...(msg.reactions || {}) };
  if (!emoji || nextReactions[selfAuthUid] === emoji) {
    delete nextReactions[selfAuthUid];
  } else {
    nextReactions[selfAuthUid] = emoji;
  }
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msg.id), {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `conversations/${convId}/messages/${msg.id}`
    );
  }
}

export async function toggleStarMessage(
  selfAuthUid: string,
  convId: string,
  msg: ChatMessage
): Promise<void> {
  const db = requireDb();
  const current = [...(msg.starredByUids || [])];
  const idx = current.indexOf(selfAuthUid);
  if (idx === -1) {
    current.push(selfAuthUid);
  } else {
    current.splice(idx, 1);
  }
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msg.id), {
      starredByUids: current,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `conversations/${convId}/messages/${msg.id}`
    );
  }
}

export async function deleteChatMessage(
  selfAuthUid: string,
  convId: string,
  msg: ChatMessage,
  scope: 'me' | 'everyone',
  isLatest: boolean
): Promise<void> {
  const db = requireDb();
  const msgRef = doc(db, 'conversations', convId, 'messages', msg.id);
  try {
    if (scope === 'everyone' && msg.senderAuthUid === selfAuthUid) {
      const batch = writeBatch(db);
      batch.update(msgRef, {
        deletedForEveryone: true,
        content: 'This message was deleted',
        mediaData: '',
        updatedAt: serverTimestamp(),
      });
      if (isLatest) {
        batch.update(doc(db, 'conversations', convId), {
          lastMessageDeleted: true,
          lastMessageText: 'This message was deleted',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } else {
      const current = [...(msg.deletedForUids || [])];
      if (!current.includes(selfAuthUid)) {
        current.push(selfAuthUid);
      }
      await updateDoc(msgRef, {
        deletedForUids: current,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `conversations/${convId}/messages/${msg.id}`
    );
  }
}

export async function updateChatPreference(
  selfAuthUid: string,
  peerAuthUid: string,
  patch: {
    pinned?: boolean;
    muted?: boolean;
    archived?: boolean;
    clearChat?: boolean;
  },
  current?: {
    pinned: boolean;
    muted: boolean;
    archived: boolean;
    clearedAt: number;
  }
): Promise<void> {
  const db = requireDb();
  const prefId = `${selfAuthUid}__${peerAuthUid}`;
  const prefRef = doc(db, 'chat_preferences', prefId);

  const next = {
    pinned: patch.pinned !== undefined ? patch.pinned : current?.pinned ?? false,
    muted: patch.muted !== undefined ? patch.muted : current?.muted ?? false,
    archived:
      patch.archived !== undefined ? patch.archived : current?.archived ?? false,
    clearedAt: patch.clearChat ? Date.now() : current?.clearedAt ?? 0,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(prefRef);
    if (!snap.exists()) {
      await setDoc(prefRef, {
        id: prefId,
        userUid: selfAuthUid,
        peerUid: peerAuthUid,
        ...next,
      });
    } else {
      await updateDoc(prefRef, next);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chat_preferences/${prefId}`);
  }
}

export async function fetchAllStatuses(
  selfUser: SelfUser,
  friendAuthUids: string[]
): Promise<StatusItem[]> {
  const db = requireDb();
  const now = Date.now();
  const authors = [selfUser.authUid, ...friendAuthUids.slice(0, 25)];
  const results: StatusItem[] = [];

  await Promise.all(
    authors.map(async (authorUid) => {
      try {
        const q = query(
          collection(db, 'statuses'),
          where('authorUid', '==', authorUid),
          limit(20)
        );
        const snap = await getDocs(q);
        for (const d of snap.docs) {
          const r = d.data();
          if (Number(r.expiresAt || 0) <= now) continue;
          const viewedBy = Array.isArray(r.viewedByUids)
            ? (r.viewedByUids as string[])
            : [];
          results.push({
            id: r.id,
            authorAuthUid: String(r.authorUid || ''),
            authorUid: String(r.authorCzUid || ''),
            authorName: String(r.authorName || 'Friend'),
            authorAvatarColor: String(r.authorAvatarColor || '#008069'),
            authorAvatarUrl: String(r.authorAvatarUrl || ''),
            type:
              r.type === 'image'
                ? 'image'
                : r.type === 'audio'
                ? 'audio'
                : 'text',
            content: String(r.content || ''),
            bgColor: String(r.bgColor || '#008069'),
            mediaData: String(r.mediaData || ''),
            viewedByUids: viewedBy,
            viewedByMe: viewedBy.includes(selfUser.authUid),
            viewCount: viewedBy.length,
            createdAt: tsToMillis(r.createdAt),
            expiresAt: Number(r.expiresAt || 0),
          });
        }
      } catch {
        // Ignore if friendship changed mid-fetch
      }
    })
  );

  results.sort((a, b) => b.createdAt - a.createdAt);
  return results;
}

export async function postNewStatus(
  selfUser: SelfUser,
  payload: {
    type: 'text' | 'image' | 'audio';
    content: string;
    bgColor?: string;
    mediaData?: string;
  }
): Promise<void> {
  const db = requireDb();
  const id = crypto.randomUUID();
  const expiresAt = Date.now() + 1000 * 60 * 60 * 24;
  if (payload.mediaData && payload.mediaData.length > 690_000) {
    throw new Error('Status attachment is too large.');
  }

  try {
    await setDoc(doc(db, 'statuses', id), {
      id,
      authorUid: selfUser.authUid,
      authorCzUid: selfUser.uid,
      authorName: selfUser.displayName,
      authorAvatarColor: selfUser.avatarColor,
      authorAvatarUrl: selfUser.avatarUrl,
      type: payload.type,
      content: payload.content.trim().slice(0, 500),
      bgColor: payload.bgColor || '#008069',
      mediaData: payload.mediaData || '',
      viewedByUids: [],
      createdAt: serverTimestamp(),
      expiresAt,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `statuses/${id}`);
  }
}

export async function markStatusViewed(
  selfAuthUid: string,
  status: StatusItem
): Promise<void> {
  const db = requireDb();
  if (
    status.authorAuthUid === selfAuthUid ||
    status.viewedByUids.includes(selfAuthUid)
  ) {
    return;
  }
  const nextViewed = [...status.viewedByUids, selfAuthUid];
  try {
    await updateDoc(doc(db, 'statuses', status.id), {
      viewedByUids: nextViewed,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

export async function deleteStatusById(statusId: string): Promise<void> {
  const db = requireDb();
  try {
    await deleteDoc(doc(db, 'statuses', statusId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `statuses/${statusId}`);
  }
}

export interface PlainIceCandidate {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
}

export async function createCallSession(
  selfUser: SelfUser,
  peer: PublicUser,
  callId: string,
  callType: 'audio' | 'video',
  offerSdp: RTCSessionDescriptionInit,
  initialCallerCandidates: PlainIceCandidate[] = []
): Promise<void> {
  const db = requireDb();
  try {
    await setDoc(doc(db, 'calls', callId), {
      id: callId,
      callerUid: selfUser.authUid,
      calleeUid: peer.authUid,
      callerCzUid: selfUser.uid,
      calleeCzUid: peer.uid,
      callType,
      status: 'ringing',
      offerSdp: { type: offerSdp.type || 'offer', sdp: offerSdp.sdp || '' },
      answerSdp: {},
      callerCandidates: initialCallerCandidates.slice(0, 45),
      calleeCandidates: [],
      durationSec: 0,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `calls/${callId}`);
  }
}

export async function updateCallSession(
  callId: string,
  patch: Record<string, unknown>,
  strict = false
): Promise<void> {
  const db = requireDb();
  try {
    await updateDoc(doc(db, 'calls', callId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (strict) {
      handleFirestoreError(err, OperationType.UPDATE, `calls/${callId}`);
    }
  }
}

export function mapCallDocsToLogs(
  selfAuthUid: string,
  docs: Array<Record<string, unknown>>,
  profileMap: Map<string, PublicUser>
): CallLogItem[] {
  return docs
    .map((r) => {
      const isOutgoing = String(r.callerUid) === selfAuthUid;
      const peerAuthUid = isOutgoing
        ? String(r.calleeUid || '')
        : String(r.callerUid || '');
      const peerCzUid = isOutgoing
        ? String(r.calleeCzUid || '')
        : String(r.callerCzUid || '');
      const profile = profileMap.get(peerAuthUid);
      return {
        id: String(r.id || ''),
        direction: (isOutgoing ? 'outgoing' : 'incoming') as
          | 'incoming'
          | 'outgoing',
        peer: {
          authUid: peerAuthUid,
          uid: peerCzUid,
          displayName: profile?.displayName || peerCzUid || 'CZ User',
          avatarColor: profile?.avatarColor || pickAvatarColor(peerCzUid),
          avatarUrl: profile?.avatarUrl || '',
        },
        callType: (r.callType === 'video' ? 'video' : 'audio') as
          | 'audio'
          | 'video',
        status: (r.status as CallLogItem['status']) || 'ended',
        durationSec: Number(r.durationSec || 0),
        startedAt: tsToMillis(r.startedAt),
      };
    })
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 60);
}

export async function deleteMyAccountData(selfUser: SelfUser): Promise<void> {
  const db = requireDb();
  const emailKey = await deriveEmailKey(selfUser.email);

  // 1. Delete user's 24h status updates
  try {
    const statusSnap = await getDocs(
      query(collection(db, 'statuses'), where('authorUid', '==', selfUser.authUid), limit(50))
    );
    for (const d of statusSnap.docs) {
      await deleteDoc(d.ref).catch(() => {});
    }
  } catch {
    // Non-fatal
  }

  // 2. Delete user's chat preferences
  try {
    const prefSnap = await getDocs(
      query(
        collection(db, 'chat_preferences'),
        where('userUid', '==', selfUser.authUid),
        limit(100)
      )
    );
    for (const d of prefSnap.docs) {
      await deleteDoc(d.ref).catch(() => {});
    }
  } catch {
    // Non-fatal
  }

  // 3. Delete account identity documents atomically while auth token is active
  const batch = writeBatch(db);
  batch.delete(doc(db, 'cz_uids', selfUser.uid));
  batch.delete(doc(db, 'email_accounts', emailKey));
  batch.delete(doc(db, 'users', selfUser.authUid));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${selfUser.authUid}`);
  }
}

// --- UID-Only Group Chat Operations ---
export async function createGroupChat(
  selfUser: SelfUser,
  payload: {
    name: string;
    description?: string;
    members: PublicUser[];
  }
): Promise<GroupChat> {
  const db = requireDb();
  const groupId = crypto.randomUUID();
  const cleanName = payload.name.trim().slice(0, 50);
  if (!cleanName) throw new Error('Group name is required.');
  const cleanDesc = (payload.description || '').trim().slice(0, 160);

  const memberUids = Array.from(
    new Set([selfUser.authUid, ...payload.members.map((m) => m.authUid)])
  ).slice(0, 25);
  const memberCzUids = Array.from(
    new Set([selfUser.uid, ...payload.members.map((m) => m.uid)])
  ).slice(0, 25);
  const avatarColor = pickAvatarColor(groupId);

  try {
    await setDoc(doc(db, 'groups', groupId), {
      id: groupId,
      name: cleanName,
      description: cleanDesc,
      avatarColor,
      adminUid: selfUser.authUid,
      memberUids,
      memberCzUids,
      lastMessageText: `Group created by ${selfUser.displayName}`,
      lastMessageSenderName: selfUser.displayName.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `groups/${groupId}`);
  }

  return {
    id: groupId,
    name: cleanName,
    description: cleanDesc,
    avatarColor,
    adminUid: selfUser.authUid,
    memberUids,
    memberCzUids,
    lastMessageText: `Group created by ${selfUser.displayName}`,
    lastMessageSenderName: selfUser.displayName.slice(0, 40),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function sendGroupMessage(
  selfUser: SelfUser,
  groupId: string,
  payload: {
    type: GroupMessage['type'];
    content: string;
    mediaData?: string;
  }
): Promise<void> {
  const db = requireDb();
  const msgId = crypto.randomUUID();
  const content = payload.content.trim().slice(0, 4000) || payload.type;
  const mediaData = (payload.mediaData || '').slice(0, 695_000);
  const senderName = selfUser.displayName.slice(0, 40) || 'CZ User';

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId, 'messages', msgId), {
    id: msgId,
    senderUid: selfUser.authUid,
    senderCzUid: selfUser.uid,
    senderName,
    type: payload.type,
    content,
    mediaData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', groupId), {
    lastMessageText: content,
    lastMessageSenderName: senderName,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `groups/${groupId}/messages/${msgId}`);
  }
}

export async function voteGroupPoll(
  groupId: string,
  messageId: string,
  mediaData: string
): Promise<void> {
  const db = requireDb();
  try {
    await updateDoc(doc(db, 'groups', groupId, 'messages', messageId), {
      mediaData: mediaData.slice(0, 695_000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}/messages/${messageId}`);
  }
}

export async function deleteGroupChat(groupId: string): Promise<void> {
  const db = requireDb();
  try {
    await deleteDoc(doc(db, 'groups', groupId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `groups/${groupId}`);
  }
}


