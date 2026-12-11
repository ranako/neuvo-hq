export type PresenceStatus =
  | 'in_office'
  | 'remote'
  | 'in_meeting'
  | 'away'
  | 'busy'
  | 'offline';

export type WorkMode = 'in_office' | 'remote';

export type EntryPolicy = 'open' | 'knock' | 'private' | 'dnd';

export type RoomType =
  | 'reception'
  | 'waiting'
  | 'cabin'
  | 'meeting'
  | 'conference'
  | 'lounge'
  | 'zone';

export type UserRole = 'admin' | 'manager' | 'member';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  industry: string;
  officeName: string;
  floors: { id: number; name: string }[];
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string;
  accentColor: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  title: string;
  departmentId: string;
  role: UserRole;
  status: PresenceStatus;
  workMode: WorkMode;
  assignedCabinId: string | null;
  initials: string;
  avatarColor: string;
  avatarUrl?: string;
  bio: string;
  location: string;
  timezone: string;
}

export interface OfficeRoom {
  id: string;
  name: string;
  type: RoomType;
  floor: number;
  departmentId: string | null;
  ownerId: string | null;
  entryPolicy: EntryPolicy;
  capacity: number;
  occupantIds: string[];
  description: string;
  locked: boolean;
  // Architectural coordinates (base floorplan slab 1240x760)
  x: number;
  y: number;
  width: number;
  height: number;
  doorSide: 'top' | 'bottom' | 'left' | 'right' | 'none';
}

export type KnockStatus = 'pending' | 'accepted' | 'rejected' | 'expired' | 'cancelled';

export interface KnockRequest {
  id: string;
  requesterId: string;
  targetOwnerId: string;
  roomId: string;
  status: KnockStatus;
  createdAt: number;
  expiresAt: number;
  note?: string;
}

export type NotificationType =
  | 'knock_request'
  | 'knock_accepted'
  | 'knock_rejected'
  | 'knock_missed'
  | 'meeting_invite'
  | 'message'
  | 'announcement';

export interface AppNotification {
  id: string;
  userId: string; // recipient ID or 'all'
  type: NotificationType;
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
  relatedKnockId?: string;
  relatedRoomId?: string;
  relatedEmployeeId?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: number;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  unreadCount: number;
  lastMessageAt: number;
  type?: 'direct' | 'group';
  title?: string;
  lastMessage?: string;
}

export interface MeetingRoomSession {
  id: string;
  roomId: string;
  title: string;
  hostId: string;
  description: string;
  scheduledTime: string;
  status: 'live' | 'scheduled' | 'available';
  participantIds: string[];
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  knockSounds: boolean;
  desktopNotifications: boolean;
  emailDigest: boolean;
  autoAwayMinutes: number;
  defaultEntryPolicy: EntryPolicy;
  showPresenceOnFloorplan: boolean;
  allowDirectMessages: boolean;
  compactFloorLabels: boolean;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'default' | 'success' | 'warning' | 'danger';
}
