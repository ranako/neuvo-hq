import { EntryPolicy, PresenceStatus, RoomType } from '../types';

export const PRESENCE_META: Record<
  PresenceStatus,
  { label: string; color: string; hex: number; dotClass: string; textClass: string }
> = {
  in_office: {
    label: 'In office',
    color: '#23865B',
    hex: 0x23865b,
    dotClass: 'bg-[#23865B]',
    textClass: 'text-[#23865B] dark:text-[#4BB382]',
  },
  remote: {
    label: 'Remote',
    color: '#3B6E8C',
    hex: 0x3b6e8c,
    dotClass: 'bg-[#3B6E8C]',
    textClass: 'text-[#3B6E8C] dark:text-[#7BB1D1]',
  },
  in_meeting: {
    label: 'In meeting',
    color: '#982D35',
    hex: 0x982d35,
    dotClass: 'bg-[#982D35]',
    textClass: 'text-[#982D35] dark:text-[#F5DADC]',
  },
  away: {
    label: 'Away',
    color: '#D99A35',
    hex: 0xd99a35,
    dotClass: 'bg-[#D99A35]',
    textClass: 'text-[#B27B1E] dark:text-[#E7B55C]',
  },
  busy: {
    label: 'Busy',
    color: '#D84A4A',
    hex: 0xd84a4a,
    dotClass: 'bg-[#D84A4A]',
    textClass: 'text-[#D84A4A] dark:text-[#F07D7D]',
  },
  offline: {
    label: 'Offline',
    color: '#8F948F',
    hex: 0x8f948f,
    dotClass: 'bg-[#8F948F]',
    textClass: 'text-[#777C78] dark:text-[#9EA39E]',
  },
};

export function getPresenceMeta(status: string) {
  if (status === 'available') return PRESENCE_META.in_office;
  if (status === 'dnd') return PRESENCE_META.busy;
  return PRESENCE_META[status as PresenceStatus] ?? PRESENCE_META.in_office;
}

export const ENTRY_POLICY_META: Record<
  EntryPolicy,
  { label: string; description: string; textClass: string }
> = {
  open: {
    label: 'Open Door',
    description: 'Colleagues can walk right in without knocking.',
    textClass: 'text-[#23865B] dark:text-[#4BB382]',
  },
  knock: {
    label: 'Knock Required',
    description: 'Visitors must knock and receive permission to enter.',
    textClass: 'text-[#B27B1E] dark:text-[#E7B55C]',
  },
  private: {
    label: 'Private',
    description: 'Restricted to owner and approved visitors.',
    textClass: 'text-[#982D35] dark:text-[#F5DADC]',
  },
  dnd: {
    label: 'Do Not Disturb',
    description: 'Deep focus mode. Knocking is paused.',
    textClass: 'text-[#D84A4A] dark:text-[#F07D7D]',
  },
};

export const ROOM_TYPE_LABEL: Record<RoomType, string> = {
  reception: 'Reception',
  waiting: 'Waiting Area',
  cabin: 'Private Cabin',
  meeting: 'Meeting Room',
  conference: 'Conference Room',
  lounge: 'Common Lounge',
  zone: 'Studio Desks',
};

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}
