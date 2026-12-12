/**
 * Dirty Dozen security rule regression specification for CZ Chat Firestore rules.
 * Run against Firebase Emulator Suite when testing locally with @firebase/rules-unit-testing.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Reject non-owner PII read on users/{victimUid}',
    collectionPath: 'users/victimUid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Reject collection scraping on cz_uids',
    collectionPath: 'cz_uids',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Reject shadow field injection on cz_uids create',
    collectionPath: 'cz_uids/CZ-TEST99',
    operation: 'create',
    payload: { czUid: 'CZ-TEST99', ownerUid: 'attacker', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Reject unverified email write on users/{uid}',
    collectionPath: 'users/unverifiedUid',
    operation: 'create',
    payload: { uid: 'unverifiedUid', czUid: 'CZ-ABC123', email: 'a@gmail.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Reject UID directory hijack update by non-owner',
    collectionPath: 'cz_uids/CZ-VICTIM',
    operation: 'update',
    payload: { displayName: 'Hijacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Reject creating friend request pre-accepted',
    collectionPath: 'friend_requests/attacker__victim',
    operation: 'create',
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Reject sender self-accepting pending friend request',
    collectionPath: 'friend_requests/attacker__victim',
    operation: 'update',
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Reject blocked peer creating friend request',
    collectionPath: 'friend_requests/attacker__victim',
    operation: 'create',
    payload: { status: 'pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Reject stranger creating conversation without friendship',
    collectionPath: 'conversations/attacker__victim',
    operation: 'create',
    payload: { userA: 'attacker', userB: 'victim' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Reject message with spoofed senderUid',
    collectionPath: 'conversations/attacker__victim/messages/msg1',
    operation: 'create',
    payload: { senderUid: 'victim', receiverUid: 'attacker', content: 'spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Reject oversized malformed document ID poisoning',
    collectionPath: `conversations/${'a'.repeat(300)}`,
    operation: 'create',
    payload: { id: 'a'.repeat(300) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Reject mutating terminal declined call back to ringing',
    collectionPath: 'calls/call1',
    operation: 'update',
    payload: { status: 'ringing' },
    expected: 'PERMISSION_DENIED',
  },
];
