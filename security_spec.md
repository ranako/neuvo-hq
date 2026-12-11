# NEUVO HQ — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Single-Organisation Zero-Trust Gate**: No anonymous or uninvited external account may read or write any Neuvo Haus company collection. Every active user must have an active `users/{uid}` profile (`isActive == true`) and verified email (`request.auth.token.email_verified == true`), except the bootstrapped Owner (`dniloy585@gmail.com`, verified).
2. **Invite-Only Registration & No Self-Privilege Escalation**: Creating `users/{uid}` is strictly rejected unless the caller is the verified bootstrapped Owner OR presents a matching `pending` document in `employeeInvites/{inviteId}` whose `email`, `role`, and `departmentId` match the incoming profile verbatim.
3. **PII Isolation (Split Collection)**: `users/{userId}` stores email PII and is strictly readable only by `userId == request.auth.uid` or Neuvo Haus Owners/Administrators. Active colleagues read non-PII profiles from `directory/{userId}`.
4. **Role Immutability for Non-Admins**: Ordinary employees and managers can only update `displayName`, `photoURL`, `bio`, `location`, `timezone`, `workMode`, and `updatedAt` on their own profile—never `role`, `departmentId`, `email`, `isActive`, or `uid`.
5. **Master Gate on Subcollections**: Access to `conversations/{conversationId}/messages/{messageId}`, `projects/{projectId}/tasks/{taskId}`, and `projects/{projectId}/discussions/{discussionId}` synchronously fetches the parent document via `get()` to verify active membership. Revoking membership immediately revokes all subcollection access.
6. **Private Conversations**: A conversation and its messages are strictly unreadable and unwritable by any employee not listed in `participantIds`.
7. **Knock Integrity & Terminal State Locking**: Only the `senderId` may create a `pending` knock or cancel it; only the `receiverId` (or Owner/Admin) may transition a `pending` knock to `accepted`, `rejected`, or `expired`. Terminal states (`accepted`, `rejected`, `cancelled`, `expired`) are locked against non-admin mutation.
8. **Immutable Audit Logs**: `auditLogs/{logId}` are append-only (`allow update, delete: if false;`) and readable exclusively by Owners (and Administrators).
9. **Temporal & Path Integrity**: All document IDs are validated by `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), all strings enforce explicit `.size()` bounds, arrays enforce `.size() <= MAX`, and `createdAt`/`updatedAt` strictly match `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Action | Expected Result |
|---|--------------|-------------|------------------------------|-----------------|
| 1 | **Uninvited Self-Registration** | `users/{attackerUid}` | Create user doc with `role: "employee"` without an admin-approved `employeeInvites` doc | `PERMISSION_DENIED` |
| 2 | **Role Escalation on Create** | `users/{invitedUid}` | Invited employee (`role: "employee"`) attempts create with `role: "owner"` | `PERMISSION_DENIED` |
| 3 | **Self Role Elevation on Update** | `users/{employeeUid}` | Existing employee updates `{ role: "administrator", updatedAt: serverTimestamp() }` | `PERMISSION_DENIED` |
| 4 | **Shadow Ghost Field Injection** | `users/{employeeUid}` | Employee updates `{ bio: "Hi", isSuperAdmin: true, updatedAt: serverTimestamp() }` | `PERMISSION_DENIED` |
| 5 | **Email Spoofing (Unverified)** | `users/{spoofUid}` | Auth token with `email: "dniloy585@gmail.com"` and `email_verified: false` | `PERMISSION_DENIED` |
| 6 | **PII Blanket Read** | `users/{otherUid}` | Active employee calls `getDoc(doc(db, 'users', otherUid))` | `PERMISSION_DENIED` |
| 7 | **Conversation Eavesdropping** | `conversations/{convId}/messages/{msgId}` | Non-participant employee reads or lists messages in private DM | `PERMISSION_DENIED` |
| 8 | **Project Orphan / Non-Member Task Write** | `projects/{projId}/tasks/{taskId}` | Non-member employee creates task in another department's project | `PERMISSION_DENIED` |
| 9 | **Knock Sender Spoofing** | `knocks/{knockId}` | Employee A creates knock with `senderId: employeeB` | `PERMISSION_DENIED` |
| 10 | **Terminal Knock Tampering** | `knocks/{knockId}` | Sender tries to flip a `rejected` knock to `accepted` | `PERMISSION_DENIED` |
| 11 | **Unauthorized Announcement Publish** | `announcements/{annId}` | Ordinary employee attempts to create company announcement | `PERMISSION_DENIED` |
| 12 | **Audit Log Tampering & ID Poisoning** | `auditLogs/{1500_char_id}` / `update/delete` | Employee tries to delete an audit log or write a 1.5KB junk document ID | `PERMISSION_DENIED` |
