import React, { useEffect, useState } from 'react';
import { Hand, Check, X, Clock } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Avatar, Button } from '../ui';

export function KnockSimulationBar() {
  const { knocks, currentUserId, employees, rooms, respondToKnock, expireStaleKnocks } =
    useAppStore();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      expireStaleKnocks();
    }, 1000);
    return () => clearInterval(timer);
  }, [expireStaleKnocks]);

  const incoming = knocks.filter(
    (k) => k.targetOwnerId === currentUserId && k.status === 'pending' && k.expiresAt > now
  );

  if (incoming.length === 0) return null;

  return (
    <div className="fixed top-16 right-4 z-50 flex flex-col gap-2 w-84 max-w-[calc(100vw-2rem)]">
      {incoming.map((k) => {
        const requester = employees.find((e) => e.id === k.requesterId);
        const room = rooms.find((r) => r.id === k.roomId);
        const remaining = Math.max(0, Math.ceil((k.expiresAt - now) / 1000));
        return (
          <div
            key={k.id}
            className="animate-knock bg-white dark:bg-[#1B1D1B] border-2 border-[#982D35] rounded-xl shadow-arch-float p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[#982D35] dark:text-[#F5DADC]">
                <Hand className="w-4 h-4" />
                <span className="text-xs font-semibold">Knock at Your Door</span>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#777C78] dark:text-[#9EA39E] inline-flex items-center gap-1">
                <Clock className="w-3 h-3" /> {remaining}s
              </span>
            </div>
            <div className="flex items-start gap-3">
              {requester && (
                <Avatar
                  initials={requester.initials}
                  src={requester.avatarUrl}
                  alt={requester.name}
                  color={requester.avatarColor}
                  status={requester.status}
                  size="sm"
                />
              )}
              <div>
                <p className="text-sm font-semibold text-[#252827] dark:text-[#F2F1ED]">
                  {requester?.name ?? 'A colleague'} is requesting to enter your cabin.
                </p>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
                  {k.note ? `“${k.note}”` : `Waiting outside ${room?.name ?? 'your cabin'}`}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1"
                onClick={() => respondToKnock(k.id, 'accepted')}
              >
                <Check className="w-3.5 h-3.5" /> Accept
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => respondToKnock(k.id, 'rejected')}
              >
                <X className="w-3.5 h-3.5" /> Reject
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
