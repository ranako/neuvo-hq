import React, { useEffect, useState } from 'react';
import {
  X,
  DoorOpen,
  Hand,
  Lock,
  Unlock,
  User,
  MessageSquare,
  Clock,
  Check,
  Ban,
  Video,
  Building2,
  Laptop,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../stores/useAppStore';
import { useCallStore } from '../../stores/useCallStore';
import { roomRtcManager } from '../../services/rtc/roomRtcManager';
import { Avatar, Button, PresenceLabel } from '../ui';
import { ENTRY_POLICY_META, ROOM_TYPE_LABEL } from '../../utils/helpers';
import { EntryPolicy } from '../../types';

export function CabinDetailDrawer() {
  const navigate = useNavigate();
  const {
    selectedRoomId,
    setSelectedRoomId,
    rooms,
    employees,
    departments,
    meetings,
    knocks,
    currentUserId,
    enterRoomDirect,
    leaveRoom,
    toggleRoomLock,
    updateRoomPolicy,
    sendKnockRequest,
    cancelKnock,
    respondToKnock,
    startOrOpenConversation,
    joinMeeting,
    setFloor,
    backendMode,
  } = useAppStore();

  const activeCallRoomId = useCallStore((s) => s.roomId);

  const [knockNote, setKnockNote] = useState('');
  const [knockAnimating, setKnockAnimating] = useState(false);
  const [tick, setTick] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Right Contextual Panel: when no room is selected, display live Office Context (in-office vs remote + live meetings)
  const room = selectedRoomId ? rooms.find((r) => r.id === selectedRoomId) : null;

  if (!room) {
    const inOfficeCount = employees.filter((e) => e.workMode === 'in_office').length;
    const remoteCount = employees.filter((e) => e.workMode === 'remote').length;
    const liveMeetings = meetings.filter((m) => m.status === 'live');

    return (
      <aside className="w-full lg:w-[348px] shrink-0 bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl flex flex-col overflow-hidden shadow-arch">
        <div className="px-5 py-4 border-b border-[#E5E2DC] dark:border-[#2D302D]">
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">Live Workplace Context</p>
          <h3 className="text-base font-semibold text-[#252827] dark:text-[#F2F1ED] mt-0.5">
            Who is in today
          </h3>
          <div className="flex items-center gap-4 mt-2.5 text-xs text-[#777C78] dark:text-[#9EA39E] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#23865B]" /> {inOfficeCount} In office
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Laptop className="w-3.5 h-3.5 text-[#3B6E8C]" /> {remoteCount} Remote
            </span>
          </div>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Team Roster Quick Jump */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#252827] dark:text-[#F2F1ED]">
              Team Workspaces
            </p>
            <div className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
              {employees.map((emp) => {
                const cabin = rooms.find((r) => r.id === emp.assignedCabinId);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => {
                      if (cabin) {
                        setFloor(cabin.floor);
                        setSelectedRoomId(cabin.id);
                      }
                    }}
                    className="w-full py-2.5 first:pt-1 flex items-center justify-between gap-2 text-left hover:bg-[#F3F1EC]/60 dark:hover:bg-[#242724]/50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        initials={emp.initials}
                        src={emp.avatarUrl}
                        alt={emp.name}
                        color={emp.avatarColor}
                        status={emp.status}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{emp.name}</p>
                        <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E] truncate">
                          {cabin?.name ?? emp.title}
                        </p>
                      </div>
                    </div>
                    <PresenceLabel status={emp.status} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Meetings */}
          <div className="space-y-2.5 pt-4 border-t border-[#E5E2DC] dark:border-[#2D302D]">
            <p className="text-xs font-semibold text-[#252827] dark:text-[#F2F1ED]">
              Active Meeting Rooms
            </p>
            {liveMeetings.length === 0 ? (
              <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">
                All conference and meeting rooms are currently open.
              </p>
            ) : (
              liveMeetings.map((m) => {
                const mRoom = rooms.find((r) => r.id === m.roomId);
                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-lg bg-[#F3F1EC]/75 dark:bg-[#141514] border border-[#E5E2DC] dark:border-[#2D302D] space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#252827] dark:text-[#F2F1ED]">
                        {m.title}
                      </span>
                      <span className="font-mono tabular-nums text-[#982D35] dark:text-[#F5DADC]">
                        {m.participantIds.length}/{mRoom?.capacity ?? 8}
                      </span>
                    </div>
                    <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">
                      {mRoom?.name ?? 'Conference Room'} · {m.scheduledTime}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        joinMeeting(m.id);
                        navigate('/app/meetings');
                      }}
                    >
                      <Video className="w-3.5 h-3.5" /> Step into Meeting
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>
    );
  }

  const owner = room.ownerId ? employees.find((e) => e.id === room.ownerId) : null;
  const dept = room.departmentId
    ? departments.find((d) => d.id === room.departmentId)
    : null;
  const roomMeeting = meetings.find((m) => m.roomId === room.id && m.status === 'live');
  const occupants = room.occupantIds
    .map((id) => employees.find((e) => e.id === id))
    .filter(Boolean);
  const isOwner = room.ownerId === currentUserId;
  const isInside = room.occupantIds.includes(currentUserId);
  const policyMeta = ENTRY_POLICY_META[room.entryPolicy];

  const myPendingKnock = knocks.find(
    (k) =>
      k.roomId === room.id &&
      k.requesterId === currentUserId &&
      k.status === 'pending' &&
      k.expiresAt > tick
  );

  const incomingPendingKnock = knocks.find(
    (k) => k.roomId === room.id && k.status === 'pending' && k.expiresAt > tick
  );

  const latestResolvedKnock = knocks.find(
    (k) =>
      k.roomId === room.id &&
      k.requesterId === currentUserId &&
      k.status !== 'pending' &&
      tick - k.createdAt < 60_000
  );

  const handleKnock = () => {
    const res = sendKnockRequest(room.id, knockNote);
    if (res.ok) {
      setKnockAnimating(true);
      setKnockNote('');
      setTimeout(() => setKnockAnimating(false), 1400);
    }
  };

  const handleMessageOwner = () => {
    if (!owner) return;
    startOrOpenConversation(owner.id);
    navigate('/app/messages');
  };

  return (
    <aside className="w-full lg:w-[348px] shrink-0 bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl flex flex-col overflow-hidden shadow-arch">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#E5E2DC] dark:border-[#2D302D] flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">
            {ROOM_TYPE_LABEL[room.type]}
            {dept ? ` · ${dept.name}` : ''}
          </p>
          <h3 className="text-base font-semibold text-[#252827] dark:text-[#F2F1ED] mt-0.5">
            {room.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setSelectedRoomId(null)}
          className="p-1.5 rounded-md text-[#777C78] hover:text-[#252827] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
          aria-label="Return to office overview"
          title="Show office overview"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-5 space-y-5 overflow-y-auto flex-1">
        <p className="text-xs leading-relaxed text-[#777C78] dark:text-[#9EA39E]">
          {room.description}
        </p>

        {/* Entry Policy & Occupancy */}
        <div className="grid grid-cols-2 gap-4 py-3 border-y border-[#E5E2DC] dark:border-[#2D302D]">
          <div>
            <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">Door policy</p>
            <p className={`text-xs font-semibold mt-1 ${policyMeta.textClass}`}>
              {policyMeta.label}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">Occupancy</p>
            <p className="text-xs font-semibold tabular-nums mt-1 text-[#252827] dark:text-[#F2F1ED]">
              {occupants.length} / {room.capacity} seats
            </p>
          </div>
        </div>

        {/* Live Meeting Banner inside Conference / Meeting Rooms */}
        {roomMeeting && (
          <div className="p-3.5 rounded-lg bg-[#F5DADC]/35 dark:bg-[#982D35]/15 border border-[#982D35]/30 space-y-2.5">
            <p className="text-xs font-semibold text-[#982D35] dark:text-[#F5DADC]">
              Live Meeting · {roomMeeting.title}
            </p>
            <p className="text-xs text-[#777C78] dark:text-[#D1D5DB]">
              {roomMeeting.description}
            </p>
            <Button
              size="sm"
              className="w-full"
              onClick={() => {
                joinMeeting(roomMeeting.id);
                navigate('/app/meetings');
              }}
            >
              <Video className="w-3.5 h-3.5" /> Join Meeting Room
            </Button>
          </div>
        )}

        {/* Cabin Owner Card */}
        {owner && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  initials={owner.initials}
                  src={owner.avatarUrl}
                  alt={owner.name}
                  color={owner.avatarColor}
                  status={owner.status}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#252827] dark:text-[#F2F1ED] truncate">
                    {owner.name}{' '}
                    {isOwner && (
                      <span className="text-xs font-normal text-[#982D35] dark:text-[#F5DADC]">
                        (You)
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#777C78] dark:text-[#9EA39E] truncate">
                    {owner.title} · {owner.workMode === 'remote' ? 'Remote' : 'In Studio'}
                  </p>
                </div>
              </div>
              <PresenceLabel status={owner.status} />
            </div>

            {!isOwner && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => navigate('/app/people')}
                >
                  <User className="w-3.5 h-3.5" /> Profile
                </Button>
                <Button variant="outline" size="sm" className="flex-1" onClick={handleMessageOwner}>
                  <MessageSquare className="w-3.5 h-3.5" /> Message
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Active Outgoing Knock State */}
        {myPendingKnock && (
          <div
            className={`p-4 rounded-lg border border-[#982D35]/40 bg-[#F5DADC]/35 dark:bg-[#982D35]/15 space-y-3 ${
              knockAnimating ? 'animate-knock' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#982D35] dark:text-[#F5DADC] inline-flex items-center gap-1.5">
                <Hand className="w-3.5 h-3.5" /> Knocking at the door
              </span>
              <span className="text-xs font-mono tabular-nums text-[#982D35] dark:text-[#F5DADC] inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {Math.max(0, Math.ceil((myPendingKnock.expiresAt - tick) / 1000))}s
              </span>
            </div>
            <p className="text-xs text-[#777C78] dark:text-[#D1D5DB]">
              Notice the ripple at {room.name}’s doorway. Test {owner?.name}’s response below or
              switch perspective in the sidebar:
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => respondToKnock(myPendingKnock.id, 'accepted')}
              >
                <Check className="w-3.5 h-3.5" /> Simulate Accept
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => respondToKnock(myPendingKnock.id, 'rejected')}
              >
                <Ban className="w-3.5 h-3.5" /> Reject
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => cancelKnock(myPendingKnock.id)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Incoming Knock for Owner */}
        {isOwner && incomingPendingKnock && (
          <div className="p-4 rounded-lg border border-[#982D35] bg-[#F5DADC]/35 dark:bg-[#982D35]/20 space-y-3">
            <p className="text-xs font-semibold text-[#252827] dark:text-[#F2F1ED]">
              {employees.find((e) => e.id === incomingPendingKnock.requesterId)?.name} is requesting
              to enter your cabin.
            </p>
            {incomingPendingKnock.note && (
              <p className="text-xs text-[#777C78] dark:text-[#D1D5DB]">
                “{incomingPendingKnock.note}”
              </p>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1"
                onClick={() => respondToKnock(incomingPendingKnock.id, 'accepted')}
              >
                Open Door
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => respondToKnock(incomingPendingKnock.id, 'rejected')}
              >
                Decline
              </Button>
            </div>
          </div>
        )}

        {/* Latest Knock Resolution */}
        {!myPendingKnock && latestResolvedKnock && (
          <div className="p-3 rounded-lg bg-[#F3F1EC] dark:bg-[#141514] border border-[#E5E2DC] dark:border-[#2D302D] text-xs text-[#777C78] dark:text-[#9EA39E]">
            Recent knock status:{' '}
            <span className="font-semibold capitalize text-[#252827] dark:text-[#F2F1ED]">
              {latestResolvedKnock.status}
            </span>
          </div>
        )}

        {/* Current Occupants */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold text-[#252827] dark:text-[#F2F1ED]">
            Currently Inside
          </h4>
          {occupants.length === 0 ? (
            <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">
              Space is currently unoccupied.
            </p>
          ) : (
            <div className="space-y-2">
              {occupants.map((emp) =>
                emp ? (
                  <div
                    key={emp.id}
                    className="flex items-center justify-between py-2 px-3 rounded-lg bg-[#F3F1EC]/75 dark:bg-[#141514]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        initials={emp.initials}
                        src={emp.avatarUrl}
                        alt={emp.name}
                        color={emp.avatarColor}
                        status={emp.status}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#252827] dark:text-[#F2F1ED] truncate">
                          {emp.name}
                        </p>
                        <p className="text-xs text-[#777C78] dark:text-[#9EA39E] truncate">
                          {emp.title}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null
              )}
            </div>
          )}
        </div>

        {/* Owner Entry Policy Controls */}
        {isOwner && (
          <div className="space-y-1.5 pt-3 border-t border-[#E5E2DC] dark:border-[#2D302D]">
            <label className="text-xs font-semibold text-[#252827] dark:text-[#F2F1ED] block">
              Door entry policy
            </label>
            <select
              value={room.entryPolicy}
              onChange={(e) => updateRoomPolicy(room.id, e.target.value as EntryPolicy)}
              className="w-full text-xs rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC]/75 dark:bg-[#141514] px-3 py-2 text-[#252827] dark:text-[#F2F1ED]"
            >
              <option value="open">Open Door</option>
              <option value="knock">Knock Required</option>
              <option value="private">Private</option>
              <option value="dnd">Do Not Disturb</option>
            </select>
          </div>
        )}

        {/* Optional Knock Note */}
        {!isOwner &&
          !isInside &&
          room.type === 'cabin' &&
          room.entryPolicy !== 'open' &&
          room.entryPolicy !== 'dnd' &&
          !myPendingKnock && (
            <div>
              <label className="text-xs font-medium text-[#777C78] dark:text-[#9EA39E] block mb-1.5">
                Optional note with knock
              </label>
              <input
                type="text"
                value={knockNote}
                onChange={(e) => setKnockNote(e.target.value)}
                placeholder="Quick question about the studio plan..."
                className="w-full text-xs rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC]/75 dark:bg-[#141514] px-3 py-2 text-[#252827] dark:text-[#F2F1ED] focus:outline-none focus:border-[#982D35]"
              />
            </div>
          )}

        {isInside && occupants.length >= 2 && (
          <div className="p-3 rounded-lg bg-[#23865B]/10 border border-[#23865B]/25 text-xs text-[#23865B] flex items-center justify-between gap-2">
            <span>Voice call active in this room</span>
            <button
              type="button"
              onClick={() => {
                if (activeCallRoomId === room.id) {
                  void roomRtcManager.switchToVideo();
                } else {
                  const me = employees.find((e) => e.id === currentUserId);
                  void roomRtcManager.joinRoomVoice({
                    roomId: room.id,
                    uid: currentUserId,
                    displayName: me?.name ?? 'Member',
                    isFirebase: backendMode === 'firebase',
                    initialMode: 'video',
                  });
                }
              }}
              className="font-semibold text-[#982D35] dark:text-[#F5DADC] hover:underline cursor-pointer shrink-0"
            >
              Open Video
            </button>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC]/60 dark:bg-[#141514]/60 flex gap-2">
        {isOwner ? (
          <>
            <Button variant="outline" className="flex-1" onClick={() => toggleRoomLock(room.id)}>
              {room.locked ? (
                <>
                  <Unlock className="w-4 h-4" /> Unlock
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" /> Lock
                </>
              )}
            </Button>
            {!isInside ? (
              <Button className="flex-1" onClick={() => enterRoomDirect(room.id, currentUserId)}>
                <DoorOpen className="w-4 h-4" /> Step Inside
              </Button>
            ) : occupants.length >= 2 ? (
              <Button className="flex-1" onClick={() => void roomRtcManager.switchToVideo()}>
                <Video className="w-4 h-4" /> Video Call
              </Button>
            ) : null}
          </>
        ) : isInside ? (
          <>
            {occupants.length >= 2 && (
              <Button className="flex-1" onClick={() => void roomRtcManager.switchToVideo()}>
                <Video className="w-4 h-4" /> Video Call
              </Button>
            )}
            <Button
              variant="outline"
              className={occupants.length >= 2 ? 'flex-1' : 'w-full'}
              onClick={() => leaveRoom(room.id, currentUserId)}
            >
              Leave {room.name}
            </Button>
          </>
        ) : room.entryPolicy === 'open' || room.type !== 'cabin' ? (
          <Button className="w-full" onClick={() => enterRoomDirect(room.id, currentUserId)}>
            <DoorOpen className="w-4 h-4" /> Enter {room.type === 'cabin' ? 'Cabin' : 'Space'}
          </Button>
        ) : room.entryPolicy === 'dnd' ? (
          <Button className="w-full" variant="outline" disabled>
            <Ban className="w-4 h-4" /> Do Not Disturb
          </Button>
        ) : (
          <Button className="w-full" disabled={Boolean(myPendingKnock)} onClick={handleKnock}>
            <Hand className="w-4 h-4" />
            {myPendingKnock ? 'Knocking...' : 'Knock on Door'}
          </Button>
        )}
      </div>
    </aside>
  );
}
