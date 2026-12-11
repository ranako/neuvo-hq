import { Timestamp } from 'firebase/firestore';

export type NeuvoRole = 'owner' | 'administrator' | 'manager' | 'employee';
export type AccessPolicy = 'open' | 'knock' | 'private' | 'dnd';
export type RoomKind =
  | 'reception'
  | 'waiting'
  | 'cabin'
  | 'meeting'
  | 'conference'
  | 'lounge'
  | 'zone';
export type KnockState = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired';
export type RealtimePresenceStatus =
  | 'available'
  | 'busy'
  | 'in_meeting'
  | 'away'
  | 'dnd'
  | 'offline';
export type VirtualLocation =
  | 'personal_cabin'
  | 'creative_studio'
  | 'development'
  | 'management'
  | 'meeting_room'
  | 'lounge'
  | 'remote';

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';
export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type MeetingStatus = 'scheduled' | 'live' | 'completed' | 'cancelled';
export type AnnouncementPriority = 'normal' | 'important' | 'urgent';
export type BackendNotificationType =
  | 'new_message'
  | 'knock_request'
  | 'knock_accepted'
  | 'knock_rejected'
  | 'meeting_invite'
  | 'meeting_updated'
  | 'task_assigned'
  | 'task_updated'
  | 'project_invite'
  | 'announcement';

// Blueprint-synchronized validation helpers
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function sanitizeId(id: string): string {
  const cleaned = id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

export function emailToInviteId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 128);
}

export function clampString(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export function tsToMillis(ts: Timestamp | number | null | undefined): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  return typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  departmentId: string;
  role: NeuvoRole;
  jobTitle: string;
  bio?: string;
  workMode?: 'in_office' | 'remote';
  assignedCabinId?: string | null;
  location?: string;
  timezone?: string;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DirectoryProfileDoc {
  uid: string;
  displayName: string;
  photoURL?: string;
  departmentId: string;
  role: NeuvoRole;
  jobTitle: string;
  bio?: string;
  workMode?: 'in_office' | 'remote';
  assignedCabinId?: string | null;
  location?: string;
  timezone?: string;
  isActive: boolean;
  updatedAt: Timestamp;
}

export interface EmployeeInviteDoc {
  id: string;
  email: string;
  inviteeName?: string;
  role: NeuvoRole;
  departmentId: string;
  jobTitle: string;
  assignedCabinId?: string | null;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DepartmentDoc {
  id: string;
  name: string;
  code?: string;
  description: string;
  accentColor?: string;
  managerId?: string | null;
  memberIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface OfficeFloorDoc {
  id: string;
  name: string;
  description?: string;
  sortOrder: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RoomDoc {
  id: string;
  name: string;
  type: RoomKind;
  floorId: string;
  floor: number;
  departmentId?: string | null;
  description?: string;
  capacity: number;
  ownerId?: string | null;
  accessPolicy: AccessPolicy;
  occupantIds: string[];
  isActive: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  doorSide: 'top' | 'bottom' | 'left' | 'right' | 'none';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CabinDoc {
  id: string;
  name: string;
  roomId: string;
  employeeId: string;
  departmentId: string;
  accessPolicy: AccessPolicy;
  description?: string;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface KnockDoc {
  id: string;
  senderId: string;
  receiverId: string;
  roomId: string;
  message?: string;
  status: KnockState;
  createdAt: Timestamp;
  expiresAt: number;
  updatedAt: Timestamp;
}

export interface ConversationDoc {
  id: string;
  type: 'direct' | 'group';
  title?: string;
  participantIds: string[];
  lastMessage?: string;
  lastMessageAt?: Timestamp | null;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MessageDoc {
  id: string;
  senderId: string;
  content: string;
  messageType: 'text' | 'system';
  createdAt: Timestamp;
  editedAt?: Timestamp | null;
  isDeleted: boolean;
}

export interface ProjectDoc {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  memberIds: string[];
  departmentId: string;
  status: ProjectStatus;
  startDate?: string;
  deadline?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaskDoc {
  id: string;
  title: string;
  description?: string;
  assignedTo?: string | null;
  assignedBy: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProjectDiscussionDoc {
  id: string;
  authorId: string;
  content: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MeetingDoc {
  id: string;
  title: string;
  description?: string;
  roomId: string;
  organizerId: string;
  participantIds: string[];
  scheduledAt: string;
  status: MeetingStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AnnouncementDoc {
  id: string;
  title: string;
  content: string;
  authorId: string;
  priority: AnnouncementPriority;
  readByIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface KnowledgeArticleDoc {
  id: string;
  title: string;
  category: string;
  content: string;
  authorId: string;
  departmentId?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NotificationDoc {
  id: string;
  recipientId: string;
  type: BackendNotificationType;
  title: string;
  message: string;
  referenceId?: string | null;
  isRead: boolean;
  createdAt: Timestamp;
}

export interface AuditLogDoc {
  id: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary?: string;
  createdAt: Timestamp;
}

export interface PresenceRecord {
  uid: string;
  status: RealtimePresenceStatus;
  location: VirtualLocation;
  roomId?: string | null;
  activity?: string;
  connectionState?: 'online' | 'offline';
  lastChanged: number;
}
