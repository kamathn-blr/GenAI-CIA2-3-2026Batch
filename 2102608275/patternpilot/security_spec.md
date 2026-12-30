# PatternPilot Security Specification

## 1. Data Invariants
1. **Strict Per-User Isolation**: Every document in `/users/{userId}`, `/users/{userId}/analyses/{analysisId}`, and `/users/{userId}/bookmarks/{patternId}` belongs strictly to the authenticated user whose `request.auth.uid == userId`.
2. **PII Isolation**: User email addresses stored in `/users/{userId}` can only be read by the exact owner with a verified email (`email_verified == true`). Collection listing of `/users` is completely forbidden (`allow list: if false`).
3. **Parent Integrity**: Subcollection creates under `/users/{userId}/analyses` and `/users/{userId}/bookmarks` require the parent `/users/{userId}` document to exist with `uid == request.auth.uid`.
4. **Immutable Snapshots & Ownership**: `uid`, `ownerId`, and `createdAt` cannot be modified after creation. `analyses` and `bookmarks` are immutable (create/delete only).
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Strict Schema & Bounds**: Unknown shadow fields are rejected via `hasOnly()`. All strings, arrays, and IDs enforce explicit type, regex, and max-length checks synced with `firebase-blueprint.json`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user profile read**: User B attempts `get /users/userA`.
2. **User directory scraping**: Any user attempts `list /users`.
3. **Unverified email write**: Signed-in user with `email_verified: false` creates `/users/userA`.
4. **Identity spoofing on profile**: User A creates `/users/userA` with `uid: "userB"`.
5. **Shadow field on profile**: User A creates `/users/userA` with extra field `isAdmin: true`.
6. **Timestamp spoofing**: User A creates `/users/userA/analyses/a1` with backdated `createdAt`.
7. **Cross-user analysis list**: User B attempts `list /users/userA/analyses`.
8. **Owner mismatch on analysis**: User A creates `/users/userA/analyses/a1` with `ownerId: "userB"`.
9. **ID poisoning**: User A creates `/users/userA/analyses/${"x".repeat(200)}` or invalid chars.
10. **Payload bloat / value poisoning**: User A creates `/users/userA/analyses/a1` with `inputText` of length 10,000 (> 6000) or `keyClues` array of length 50 (> 12).
11. **Analysis mutation bypass**: User A attempts `update /users/userA/analyses/a1`.
12. **Bookmark ID mismatch**: User A creates `/users/userA/bookmarks/singleton` with `patternId: "observer"`.
