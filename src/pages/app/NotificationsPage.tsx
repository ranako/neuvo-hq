import React, { useState } from 'react';
import { Bell, Check, CheckCheck, Hand, X } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Button, Card, EmptyState } from '../../components/ui';
import { formatRelativeTime } from '../../utils/helpers';

const TYPE_LABELS: Record<string, string> = {
  knock_request: 'Knock Request',
  knock_accepted: 'Request Accepted',
  knock_rejected: 'Request Declined',
  knock_missed: 'Missed Request',
  meeting_invite: 'Meeting Invitation',
  message: 'Direct Message',
  announcement: 'Announcement',
};

export function NotificationsPage() {
  const {
    notifications,
    knocks,
    currentUserId,
    markNotificationRead,
    markAllNotificationsRead,
    respondToKnock,
  } = useAppStore();

  const [filter, setFilter] = useState<'all' | 'unread' | 'knocks'>('all');

  const items = notifications
    .filter((n) => n.userId === currentUserId || n.userId === 'all')
    .filter((n) => {
      if (filter === 'unread') return !n.read;
      if (filter === 'knocks') return n.type.startsWith('knock_');
      return true;
    });

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Notification Centre</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Knock requests, door decisions, meeting invitations, and studio announcements.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex bg-[#FFFFFF] dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg p-1 text-xs">
            {(['all', 'unread', 'knocks'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-md capitalize cursor-pointer transition-colors ${
                  filter === f
                    ? 'bg-[#982D35] text-white font-medium'
                    : 'text-[#777C78] dark:text-[#9EA39E] hover:text-[#252827] dark:hover:text-[#F2F1ED]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={markAllNotificationsRead}>
            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-5 h-5" />}
          title="All caught up"
          description="No notifications match the selected filter."
        />
      ) : (
        <Card className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
          {items.map((n) => {
            const relatedKnock = n.relatedKnockId
              ? knocks.find((k) => k.id === n.relatedKnockId)
              : null;
            const canRespond =
              n.type === 'knock_request' &&
              relatedKnock &&
              relatedKnock.status === 'pending' &&
              relatedKnock.expiresAt > Date.now();

            return (
              <div
                key={n.id}
                className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !n.read ? 'bg-[#F5DADC]/20 dark:bg-[#982D35]/10' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#777C78] dark:text-[#9EA39E]">
                    {n.type === 'knock_request' && (
                      <Hand className="w-3.5 h-3.5 text-[#982D35] dark:text-[#F5DADC]" />
                    )}
                    <span className="font-medium text-[#982D35] dark:text-[#F5DADC]">
                      {TYPE_LABELS[n.type] ?? n.type}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(n.createdAt)}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#252827] dark:text-[#F2F1ED]">
                    {n.title}
                  </p>
                  <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">{n.body}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canRespond && relatedKnock ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() => respondToKnock(relatedKnock.id, 'accepted')}
                      >
                        <Check className="w-3.5 h-3.5" /> Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => respondToKnock(relatedKnock.id, 'rejected')}
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </Button>
                    </>
                  ) : (
                    !n.read && (
                      <Button size="sm" variant="ghost" onClick={() => markNotificationRead(n.id)}>
                        Mark read
                      </Button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
