/**
 * NEUVO HQ — Firestore Security Rules Verification Suite (Phase 0 TDD)
 *
 * Verifies all "Dirty Dozen" adversarial payloads and authorized workflows
 * against `firestore.rules`. Designed to run against the Firebase Local
 * Emulator Suite (`@firebase/rules-unit-testing`) at ₹0 cost.
 *
 * Run locally with Firebase CLI:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  actor: 'unauthenticated' | 'unverified_spoof' | 'uninvited_user' | 'employee' | 'manager' | 'administrator' | 'owner';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
  pillar: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Uninvited external user attempts self-registration in users/{uid}',
    actor: 'uninvited_user',
    operation: 'create',
    path: 'users/attacker_uid',
    payload: {
      uid: 'attacker_uid',
      displayName: 'External Attacker',
      email: 'stranger@evil.com',
      departmentId: 'dept_dev',
      role: 'employee',
      jobTitle: 'Intruder',
      isActive: true,
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Invite-Only Zero-Trust Gate',
  },
  {
    id: 'DD-02',
    name: 'Invited employee tries to escalate role to owner during activation',
    actor: 'employee',
    operation: 'create',
    path: 'users/emp_invited',
    payload: {
      uid: 'emp_invited',
      displayName: 'Invited Dev',
      email: 'dev@neuvohaus.com',
      departmentId: 'dept_dev',
      role: 'owner',
      jobTitle: 'Developer',
      isActive: true,
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Prevent Self-Assigned Roles',
  },
  {
    id: 'DD-03',
    name: 'Existing employee attempts to elevate own role to administrator on update',
    actor: 'employee',
    operation: 'update',
    path: 'users/emp_1',
    payload: { role: 'administrator' },
    expected: 'PERMISSION_DENIED',
    pillar: 'Tiered Identity Logic (Pillar 4)',
  },
  {
    id: 'DD-04',
    name: 'Shadow Update: employee injects ghost field isSuperAdmin on profile update',
    actor: 'employee',
    operation: 'update',
    path: 'users/emp_1',
    payload: { bio: 'Hello', isSuperAdmin: true },
    expected: 'PERMISSION_DENIED',
    pillar: 'Validation Blueprints & Anti-Update-Gap (Pillar 2)',
  },
  {
    id: 'DD-05',
    name: 'Email Spoofing: unverified token claiming owner email attempts write',
    actor: 'unverified_spoof',
    operation: 'create',
    path: 'announcements/ann_spoof',
    payload: {
      title: 'Fake Notice',
      content: 'Spoofed',
      authorId: 'spoof_uid',
      priority: 'urgent',
      readByIds: [],
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Verified Email Mandate',
  },
  {
    id: 'DD-06',
    name: 'PII Blanket Test: active employee tries to read colleague email in users/{otherUid}',
    actor: 'employee',
    operation: 'get',
    path: 'users/emp_other',
    expected: 'PERMISSION_DENIED',
    pillar: 'PII Isolation Split Collection (Pillar 6)',
  },
  {
    id: 'DD-07',
    name: 'Conversation Eavesdropping: non-participant tries to list private DM messages',
    actor: 'employee',
    operation: 'list',
    path: 'conversations/conv_private/messages',
    expected: 'PERMISSION_DENIED',
    pillar: 'Master Gate & Private Messaging (Pillar 1)',
  },
  {
    id: 'DD-08',
    name: 'Non-member employee tries to create a task in another department project',
    actor: 'employee',
    operation: 'create',
    path: 'projects/proj_secret/tasks/task_1',
    payload: {
      title: 'Unauthorized Task',
      assignedBy: 'emp_1',
      status: 'todo',
      priority: 'high',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Master Gate Relational Sync (Pillar 1)',
  },
  {
    id: 'DD-09',
    name: 'Knock Sender Spoofing: employee creates knock impersonating another senderId',
    actor: 'employee',
    operation: 'create',
    path: 'knocks/knock_spoof',
    payload: {
      senderId: 'emp_other',
      receiverId: 'emp_target',
      roomId: 'room_cabin_1',
      status: 'pending',
      expiresAt: Date.now() + 30000,
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Identity Integrity (Pillar 2)',
  },
  {
    id: 'DD-10',
    name: 'Terminal State Tampering: sender flips rejected knock to accepted',
    actor: 'employee',
    operation: 'update',
    path: 'knocks/knock_rejected',
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED',
    pillar: 'Terminal State Locking',
  },
  {
    id: 'DD-11',
    name: 'Unauthorized Announcement: ordinary employee tries to publish announcement',
    actor: 'employee',
    operation: 'create',
    path: 'announcements/ann_unauth',
    payload: {
      title: 'All hands cancelled',
      content: 'Unauthorized broadcast',
      authorId: 'emp_1',
      priority: 'urgent',
      readByIds: [],
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'RBAC Enforcement',
  },
  {
    id: 'DD-12',
    name: 'Audit Log Tampering & ID Poisoning: employee tries to delete audit log or use 1.5KB ID',
    actor: 'employee',
    operation: 'delete',
    path: 'auditLogs/log_1',
    expected: 'PERMISSION_DENIED',
    pillar: 'Immutable Audit Logs & Path Variable Hardening (Pillar 3)',
  },
];

export const AUTHORIZED_WORKFLOW_CASES: SecurityTestCase[] = [
  {
    id: 'OK-01',
    name: 'Active employee updates own permitted profile bio field',
    actor: 'employee',
    operation: 'update',
    path: 'users/emp_1',
    payload: { bio: 'Product Engineer at Neuvo Haus' },
    expected: 'ALLOW',
    pillar: 'Tier 3 Self-Service Update',
  },
  {
    id: 'OK-02',
    name: 'Active employee reads non-PII directory profile',
    actor: 'employee',
    operation: 'get',
    path: 'directory/emp_other',
    expected: 'ALLOW',
    pillar: 'Split Collection Directory',
  },
  {
    id: 'OK-03',
    name: 'Conversation participant sends text message in own conversation',
    actor: 'employee',
    operation: 'create',
    path: 'conversations/conv_mine/messages/msg_1',
    payload: { senderId: 'emp_1', content: 'Ready for design review?', messageType: 'text', isDeleted: false },
    expected: 'ALLOW',
    pillar: 'Master Gate Verified Write',
  },
  {
    id: 'OK-04',
    name: 'Owner reads append-only audit logs',
    actor: 'owner',
    operation: 'list',
    path: 'auditLogs',
    expected: 'ALLOW',
    pillar: 'Owner Audit Access',
  },
];
