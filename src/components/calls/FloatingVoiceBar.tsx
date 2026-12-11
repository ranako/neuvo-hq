import React, { useEffect, useState } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Video,
  Volume2,
  RefreshCw,
} from 'lucide-react';
import { useCallStore } from '../../stores/useCallStore';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore } from '../../stores/useSpatialStore';
import { roomRtcManager } from '../../services/rtc/roomRtcManager';
import { Avatar } from '../ui';
import { formatCallDuration } from './MediaStreamElements';

interface FloatingVoiceBarProps {
  onLeaveRoom: () => void;
}

export function FloatingVoiceBar({ onLeaveRoom }: FloatingVoiceBarProps) {
  const {
    roomId,
    callMode,
    connectionState,
    micEnabled,
    speakingUserIds,
    callStartedAt,
    mediaError,
  } = useCallStore();
  const { rooms, employees, currentUserId } = useAppStore();
  const spaceDimension = useSpatialStore((s) => s.spaceDimension);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (callMode !== 'voice' || !roomId) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [callMode, roomId]);

  if (callMode !== 'voice' || !roomId) return null;

  const room = rooms.find((r) => r.id === roomId);
  if (!room) return null;

  const participantIds = Array.from(new Set([...room.occupantIds, currentUserId]));
  const participants = participantIds
    .map((id) => employees.find((e) => e.id === id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const visibleAvatars = participants.slice(0, 5);
  const overflowCount = Math.max(0, participants.length - visibleAvatars.length);

  const statusText =
    connectionState === 'permission_denied'
      ? 'Listen only'
      : connectionState === 'connected'
      ? 'Live Audio'
      : connectionState === 'connecting'
      ? 'Connecting'
      : 'Voice Active';

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-[740px] ${
        spaceDimension === '3d' ? 'bottom-16' : 'bottom-5'
      }`}
      role="region"
      aria-label={`Voice call in ${room.name}`}
    >
      <div className="bg-white/98 dark:bg-[#191B19]/98 border border-[#E5E2DC] dark:border-[#2E312E] rounded-2xl shadow-arch-float px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
        {/* Room identity & status */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              micEnabled
                ? 'bg-[#23865B]/12 border-[#23865B]/30 text-[#23865B]'
                : 'bg-[#F3F1EC] dark:bg-[#232623] border-[#E5E2DC] dark:border-[#2E312E] text-[#777C78]'
            }`}
          >
            {micEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <MicOff className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold text-[#191919] dark:text-[#F5F5F2] truncate">
                {room.name}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#777C78] dark:text-[#9EA39E]">
                {formatCallDuration(callStartedAt, now)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#777C78] dark:text-[#9EA39E] truncate">
              <span
                className={
                  connectionState === 'connected'
                    ? 'text-[#23865B] font-medium'
                    : connectionState === 'permission_denied'
                    ? 'text-[#D99A35] font-medium'
                    : ''
                }
              >
                {statusText}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {participants.length} in room
              </span>
              {mediaError && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => void roomRtcManager.retryMediaPermissions()}
                    className="inline-flex items-center gap-1 text-[#982D35] dark:text-[#F5DADC] hover:underline font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-2.5 h-2.5" /> Retry mic
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Live participant avatars with real Web Audio speaking rings */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          {visibleAvatars.map((person) => {
            const isSpeaking = speakingUserIds.includes(person.id);
            return (
              <div
                key={person.id}
                title={person.id === currentUserId ? `${person.name} (You)` : person.name}
                className={`rounded-full transition-shadow duration-150 ${
                  isSpeaking
                    ? 'ring-2 ring-[#23865B] ring-offset-2 ring-offset-white dark:ring-offset-[#191B19]'
                    : ''
                }`}
              >
                <Avatar
                  initials={person.initials}
                  src={person.avatarUrl}
                  alt={person.name}
                  color={person.avatarColor}
                  size="xs"
                />
              </div>
            );
          })}
          {overflowCount > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-[#777C78] dark:text-[#9EA39E] pl-1">
              +{overflowCount}
            </span>
          )}
        </div>

        {/* Voice Controls */}
        <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
          <button
            type="button"
            onClick={() => void roomRtcManager.toggleMic()}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              micEnabled
                ? 'bg-[#F5F5F2] dark:bg-[#232623] border-[#E5E2DC] dark:border-[#323632] text-[#191919] dark:text-[#F5F5F2] hover:bg-[#ECEAE3] dark:hover:bg-[#2B2F2B]'
                : 'bg-[#982D35]/12 border-[#982D35]/35 text-[#982D35] dark:text-[#F5DADC] hover:bg-[#982D35]/20'
            }`}
            title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
          >
            {micEnabled ? (
              <Mic className="w-3.5 h-3.5" />
            ) : (
              <MicOff className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{micEnabled ? 'Mute' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => void roomRtcManager.switchToVideo()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#982D35] hover:bg-[#7F242B] text-white transition-colors cursor-pointer"
            title="Switch to full Video Call screen"
          >
            <Video className="w-3.5 h-3.5" />
            <span>Video Call</span>
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center justify-center p-2 rounded-xl border border-[#E5E2DC] dark:border-[#323632] text-[#777C78] hover:text-[#D84A4A] hover:border-[#D84A4A]/40 hover:bg-[#D84A4A]/8 transition-colors cursor-pointer"
            title="Leave room call"
            aria-label="Leave room call"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
