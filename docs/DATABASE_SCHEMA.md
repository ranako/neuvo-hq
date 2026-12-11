# NEUVO HQ — Firestore & Realtime Database Schema

Single-organisation internal digital workplace for **Neuvo Haus** (₹0 Spark Plan architecture, compatible with both the current 2D Living Office frontend and future 3D spatial frontend).

## 1. Cloud Firestore Collections

| Collection Path | Access & Isolation | Key Fields |
|---|---|---|
| `users/{userId}` | **PII Isolated**: Read by `self` or `owner`/`administrator`. Role & department immutable to non-admins. | `uid`, `displayName`, `email`, `photoURL`, `departmentId`, `role` (`owner` \| `administrator` \| `manager` \| `employee`), `jobTitle`, `bio`, `workMode`, `assignedCabinId`, `location`, `timezone`, `isActive`, `createdAt`, `updatedAt` |
| `directory/{userId}` | **Non-PII Workspace Directory**: Readable by active Neuvo Haus employees (`email` strictly excluded). | `uid`, `displayName`, `photoURL`, `departmentId`, `role`, `jobTitle`, `bio`, `workMode`, `assignedCabinId`, `location`, `timezone`, `isActive`, `updatedAt` |
| `employeeInvites/{inviteId}` | **Invite-Only Allowlist**: Managed by `owner`/`administrator`. `inviteId = email.toLowerCase().replace(/[^a-z0-9]/g, '_')`. Invited user can `get` only their own doc and mark `accepted` atomically with `users/{uid}` creation. | `email`, `role`, `departmentId`, `jobTitle`, `invitedBy`, `status` (`pending` \| `accepted` \| `revoked`), `createdAt`, `updatedAt` |
| `departments/{departmentId}` | Read by active employees; write by `owner`/`administrator`; department manager may update `description` & `memberIds`. | `name`, `code`, `description`, `accentColor`, `managerId`, `memberIds[]` (<=100), `createdAt`, `updatedAt` |
| `officeFloors/{floorId}` | Read by active employees; write by `owner`/`administrator`. | `name`, `description`, `sortOrder`, `createdAt`, `updatedAt` |
| `rooms/{roomId}` | Read by active employees; layout/policy by `owner`/`administrator`; cabin owner updates own `accessPolicy`/`occupantIds`; employees may enter/leave open rooms (self-only). | `name`, `type`, `floorId`, `floor`, `departmentId`, `description`, `capacity`, `ownerId`, `accessPolicy`, `occupantIds[]` (<=50), `isActive`, `x`, `y`, `width`, `height`, `doorSide`, `createdAt`, `updatedAt` |
| `cabins/{cabinId}` | Read by active employees; write by `owner`/`administrator`; assigned employee updates own `accessPolicy`/`description`. | `name`, `roomId`, `employeeId`, `departmentId`, `accessPolicy`, `description`, `isActive`, `createdAt`, `updatedAt` |
| `knocks/{knockId}` | Accessible strictly to `senderId`, `receiverId`, and `owner`/`administrator`. Terminal states (`accepted`, `rejected`, `cancelled`, `expired`) locked. | `senderId`, `receiverId`, `roomId`, `message`, `status`, `createdAt`, `expiresAt`, `updatedAt` |
| `conversations/{conversationId}` | Strictly restricted to `participantIds` (<=50). | `type` (`direct` \| `group`), `title`, `participantIds[]`, `lastMessage`, `lastMessageAt`, `createdBy`, `createdAt`, `updatedAt` |
| `conversations/{conversationId}/messages/{messageId}` | **Master Gate**: Synchronously verifies membership in parent conversation via `get()`. Paginated (`limit(30)` + `startAfter`). | `senderId`, `content`, `messageType` (`text` \| `system`), `createdAt`, `editedAt`, `isDeleted` |
| `projects/{projectId}` | Accessible strictly to `memberIds`, `ownerId`, assigned department manager, and `owner`/`administrator`. | `name`, `description`, `ownerId`, `memberIds[]` (<=100), `departmentId`, `status`, `startDate`, `deadline`, `createdAt`, `updatedAt` |
| `projects/{projectId}/tasks/{taskId}` | **Master Gate**: Verified against parent project. Managers manage full task; assignees update `status` only. | `title`, `description`, `assignedTo`, `assignedBy`, `status` (`todo` \| `in_progress` \| `in_review` \| `completed`), `priority`, `dueDate`, `createdAt`, `updatedAt` |
| `projects/{projectId}/discussions/{discussionId}` | **Master Gate**: Verified against parent project membership. | `authorId`, `content`, `createdAt`, `updatedAt` |
| `meetings/{meetingId}` | Read by active employees; organizer manages schedule/invites; employees join/leave self only. | `title`, `description`, `roomId`, `organizerId`, `participantIds[]` (<=50), `scheduledAt`, `status`, `createdAt`, `updatedAt` |
| `announcements/{announcementId}` | Created/edited by `owner`/`administrator`; employees append self to `readByIds`. | `title`, `content`, `authorId`, `priority`, `readByIds[]` (<=100), `createdAt`, `updatedAt` |
| `knowledgeArticles/{articleId}` | Read by active employees; authored by `manager` and above. | `title`, `category`, `content`, `authorId`, `departmentId`, `createdAt`, `updatedAt` |
| `notifications/{notificationId}` | Read/updated strictly by `recipientId` (and `owner`/`administrator` read). | `recipientId`, `type`, `title`, `message`, `referenceId`, `isRead`, `createdAt` |
| `auditLogs/{logId}` | **Immutable Append-Only**: `update` & `delete` permanently `false`. Readable strictly by `owner`. | `actorId`, `action`, `resourceType`, `resourceId`, `summary`, `createdAt` |
| `workspaceConfig/{configId}` | Single-org metadata & one-time bootstrap sentinel (`neuvo_haus`). | `orgName`, `officeName`, `industry`, `seededBy`, `updatedAt` |
| `presenceFallback/{userId}` | Lightweight fallback presence mirror used only when RTDB is not yet provisioned. | `uid`, `status`, `location`, `roomId`, `updatedAt` |

## 2. Firebase Realtime Database (`/presence/{uid}`)

```json
{
  "presence": {
    "<uid>": {
      "uid": "<uid>",
      "status": "available | busy | in_meeting | away | dnd | offline",
      "location": "personal_cabin | creative_studio | development | management | meeting_room | lounge | remote",
      "roomId": "room_cabin_niloy",
      "activity": "Reviewing architectural layout",
      "connectionState": "online | offline",
      "lastChanged": 1735000000000
    }
  }
}
```
