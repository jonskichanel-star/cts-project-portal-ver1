# Firestore Security Specification — CTS Project Dashboard

## 1. Security Model & Roles
- **Authentication**: Firebase Google Sign-In (`request.auth != null && request.auth.token.email_verified == true`). Unverified or anonymous tokens are denied globally.
- **Bootstrapped Admin**: `jonskichanel@gmail.com` (verified email claim) and any UID listed in `/admins/{uid}`.
- **Standard Member**: Any verified Google user accessing their own scoped workspace (`ownerId == request.auth.uid`).
- **Default Deny**: Global catch-all `match /{document=**} { allow read, write: if false; }` at the bottom of `firestore.rules`.

## 2. Data Invariants
1. **Identity Binding**: Every document in `/projects`, `/financePos`, `/historyLogs`, and `/catalogs` MUST have `ownerId == request.auth.uid` on creation and `ownerId` is strictly immutable on updates.
2. **Server Timestamps**: `createdAt` MUST equal `request.time` on creation and is strictly immutable on update. `updatedAt` MUST equal `request.time` on create and update.
3. **Strict Schema Enforcement**: Every collection enforces `keys().hasOnly(...)` and `keys().hasAll(...)` to reject unexpected or injected fields.
4. **Privilege Escalation Prevention**: Users creating `/users/{userId}` can only assign `role == 'member'` (unless already `isAdmin()`), and cannot update their own `role`. Only `isAdmin()` can write to `/admins/{userId}`.
5. **Immutable Audit History**: `/historyLogs/{logId}` documents are append-only (`allow update: if false;`), and only admins can delete history records.
6. **PII Isolation**: `/users/{userId}` can only be read (`get`) by the document owner or admin; `list` is restricted strictly to `isBootstrappedAdmin()` (no `get()`/`exists()` inside `allow list`).
7. **Secure Collection Listing (No `get()`/`exists()` in `allow list`)**: Every `allow list` rule evaluates `resource.data.ownerId == request.auth.uid || isBootstrappedAdmin()`, guaranteeing zero cross-user data leakage and full compatibility with Firestore query evaluation.
8. **Size & Type Bounds**: All string fields have explicit `size() <= maxLength` checks matching `firebase-blueprint.json`; `overallProgress` is bounded `0..100`; lists (`photos`, `recentUpdates`, `eotApplications`, `voPos`, `handoverDocuments`, `customContractors`, `customProjectTypes`) are explicitly capped in length so documents stay well below Firestore's 1MB limit.

## 3. Adversarial "Dirty Dozen" Payloads (Must All Be DENIED)
1. **Unauthenticated Read/Write**: Reading `/projects` or writing `/historyLogs` with `request.auth == null`.
2. **Unverified Email Token**: Authenticated user with `email_verified == false` attempting to read or create any document.
3. **Self-Admin Privilege Escalation**: Non-admin user creating `/users/{uid}` with `role: 'admin'` or updating `role` from `'member'` to `'admin'`.
4. **Admin Collection Tampering**: Non-admin user attempting to create `/admins/{uid}` to promote themselves.
5. **Cross-Tenant Data Exfiltration (Get)**: User B reading User A's `/projects/{id}`, `/financePos/{id}`, `/historyLogs/{id}`, or `/users/{userA}`.
6. **Cross-Tenant Blanket Listing**: User B querying `/users` or querying `/projects` without `where('ownerId', '==', userB.uid)`.
7. **Ownership Hijacking on Create**: User B creating a `/projects/{id}` document with `ownerId: userA.uid`.
8. **Ownership / Timestamp Tampering on Update**: Owner updating a `/projects/{id}` document while altering `ownerId` or `createdAt` or forging `updatedAt != request.time`.
9. **Audit History Tampering**: Non-admin (or even owner) attempting to `update` or `delete` an existing `/historyLogs/{logId}` entry.
10. **Shadow Field Injection**: Creating or updating a project with an undeclared field (e.g., `isAdminOverride: true` or `rawSecret: 'abc'`).
11. **Value Poisoning / Out-of-Range Progress**: Writing `overallProgress: 999` or `overallProgress: -5` or invalid `status: 'Hacked'`.
12. **Oversized Payload / Malformed ID DoS**: Creating a document with an invalid ID containing slashes/spaces/dots (`../admin`) or an oversized `description` (>2000 chars) or >100 `recentUpdates` items.
