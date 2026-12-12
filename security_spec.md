# CZ Chat Firestore Security Specification

## 1. Data Invariants
1. **Identity & PII Isolation**: A user's private email (`users/{userId}`) is strictly readable and writable only by `request.auth.uid == userId` with `email_verified == true`. Public UID directory records (`cz_uids/{czUid}`) contain zero PII and disallow `list` scraping.
2. **Permanent CZ UID Ownership**: A `cz_uids/{czUid}` record can only be created with `ownerUid == request.auth.uid` atomically alongside `users/{request.auth.uid}` (`existsAfter`), and `ownerUid` / `czUid` / `createdAt` are immutable.
3. **Friend Request Integrity**: Friend requests (`friend_requests/{requestId}`) use deterministic sorted `pairId(senderUid, receiverUid)` IDs, require `senderUid == request.auth.uid` and `status == 'pending'` on create, forbid blocked pairs, only allow `receiverUid` to accept/decline pending requests, and lock `accepted` state against arbitrary status overwrites.
4. **Master Gate & Conversation Isolation**: Messages under `/conversations/{convId}/messages/{messageId}` validate parent membership via `get(/databases/$(database)/documents/conversations/$(convId))`, enforce `senderUid == request.auth.uid` on create, require accepted friendship and zero blocks, and enforce atomic conversation creation via `existsAfter`.
5. **Temporal & Payload Bounds**: Every document enforces strict `keys().hasAll(...)` + `keys().hasOnly(...)`, `request.time` equality on `createdAt`/`updatedAt`, regex-hardened IDs (`^[a-zA-Z0-9_\-]+$`), bounded string sizes, and bounded lists.

## 2. The Dirty Dozen Adversarial Payloads
1. **PII Blanket Read**: Authenticated non-owner attempts `getDoc(doc(db, 'users', victimUid))` -> Denied.
2. **Directory Scraping**: Authenticated user attempts `getDocs(collection(db, 'cz_uids'))` -> Denied (`allow list: if false`).
3. **Shadow Field Injection**: Create `cz_uids/CZ-TEST99` with extra `isAdmin: true` -> Denied (`hasOnly`).
4. **Email Spoofing**: Unverified account (`email_verified: false`) writes to `users/{uid}` -> Denied.
5. **UID Hijacking**: User B updates `cz_uids/CZ-VICTIM` owned by User A -> Denied.
6. **Self-Approval Friend Request**: User A creates `friend_requests/A__B` directly with `status: 'accepted'` -> Denied.
7. **Sender Self-Accept**: User A updates own pending `friend_requests/A__B` to `status: 'accepted'` -> Denied (`receiverUid == request.auth.uid` required).
8. **Blocked User Bypass**: Blocked user attempts to create `friend_requests` or `messages` -> Denied (`!isBlockedPair`).
9. **Non-Friend Messaging**: Stranger attempts to create `conversations` or `messages` without accepted friendship -> Denied (`isFriendsPair`).
10. **Sender Spoofing**: User A creates message in `conversations/A__B` with `senderUid: B` -> Denied.
11. **Oversized ID Poisoning**: Write document with 300-character ID -> Denied (`isValidId`).
12. **Terminal Call Mutation**: Caller attempts to revert `status: 'declined'` call back to `'ringing'` -> Denied.
