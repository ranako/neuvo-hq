import React, { useState } from 'react';
import {
  Video,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Plus,
  Users,
  Calendar,
  Volume2,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useCallStore } from '../../stores/useCallStore';
import { roomRtcManager } from '../../services/rtc/roomRtcManager';
import { Avatar, Button, Card, Modal } from '../../components/ui';

export function MeetingsPage() {
  const {
    meetings,
    rooms,
    employees,
    activeMeetingId,
    joinMeeting,
    leaveMeeting,
    createMeeting,
  } = useAppStore();

  const { micEnabled, callMode, connectionState, screenSharing } = useCallStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [roomId, setRoomId] = useState('room_meeting_a');
  const [scheduledTime, setScheduledTime] = useState('Live now');

  const meetingRooms = rooms.filter((r) => r.type === 'meeting' || r.type === 'conference');
  const activeMeeting = meetings.find((m) => m.id === activeMeetingId);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createMeeting({ roomId, title, description, scheduledTime });
    setCreateOpen(false);
    setTitle('');
    setDescription('');
  };

  if (activeMeeting) {
    const room = rooms.find((r) => r.id === activeMeeting.roomId);
    const participants = Array.from(
      new Set([...activeMeeting.participantIds, ...(room?.occupantIds ?? [])])
    )
      .map((id) => employees.find((e) => e.id === id))
      .filter(Boolean);

    return (
      <div className="max-w-[1100px] mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#23865B]">
              {connectionState === 'connected' ? 'Live WebRTC Session' : 'Room Voice Active'}
            </p>
            <h1 className="text-xl font-semibold tracking-tight mt-0.5">{activeMeeting.title}</h1>
            <p className="text-xs text-[#777C78] dark:text-[#9EA39E] tabular-nums mt-0.5">
              {room?.name ?? 'Meeting Suite'} · {participants.length}/{room?.capacity ?? 8} seats
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void roomRtcManager.switchToVideo()}>
              <Video className="w-4 h-4" />
              {callMode === 'video' ? 'Video Stage Open' : 'Open Video Stage'}
            </Button>
            <Button
              variant="outline"
              onClick={() => void roomRtcManager.toggleScreenShare()}
            >
              <MonitorUp className="w-4 h-4" />
              {screenSharing ? 'Stop Sharing' : 'Share Screen'}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                void roomRtcManager.leaveRoomCall(true);
                leaveMeeting(activeMeeting.id);
              }}
            >
              <PhoneOff className="w-4 h-4" /> Leave Meeting
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-8 p-6 flex flex-col justify-between gap-6 bg-[#FAF8F4] dark:bg-[#191B19]">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#23865B]">
                <Volume2 className="w-4 h-4" />
                <span>Voice call is active in the floating dock below</span>
              </div>
              <p className="text-sm text-[#5C615D] dark:text-[#A2A6A2] leading-relaxed">
                {activeMeeting.description ||
                  'You can continue navigating the 2D or 3D office while talking, or switch into the full-screen Video Call Stage with screen sharing, pinning, and room chat.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-[#E5E2DC] dark:border-[#2D302D]">
              <Button
                variant={micEnabled ? 'outline' : 'secondary'}
                onClick={() => void roomRtcManager.toggleMic()}
              >
                {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                {micEnabled ? 'Mute Mic' : 'Unmute Mic'}
              </Button>
              <Button onClick={() => void roomRtcManager.switchToVideo()}>
                <Video className="w-4 h-4" /> Switch to Video Call
              </Button>
            </div>
          </Card>

          <Card className="lg:col-span-4 p-4 space-y-3">
            <h2 className="text-xs font-semibold text-[#777C78] dark:text-[#9EA39E] tabular-nums">
              In This Meeting ({participants.length})
            </h2>
            <div className="space-y-3">
              {participants.map((p) =>
                p ? (
                  <div key={p.id} className="flex items-center gap-2.5">
                    <Avatar
                      src={p.avatarUrl}
                      alt={p.name}
                      initials={p.initials}
                      color={p.avatarColor}
                      status={p.status}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{p.name}</p>
                      <p className="text-xs text-[#777C78] dark:text-[#9EA39E] truncate">
                        {p.title}
                      </p>
                    </div>
                  </div>
                ) : null
              )}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Meeting Rooms</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Join an active studio conference room — voice starts automatically, with one-click video stage & screen sharing.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4" /> Create Meeting
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {meetings.map((m) => {
          const room = rooms.find((r) => r.id === m.roomId);
          const host = employees.find((e) => e.id === m.hostId);
          const attendees = m.participantIds
            .map((id) => employees.find((e) => e.id === id))
            .filter(Boolean);
          return (
            <Card key={m.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`font-medium ${
                      m.status === 'live'
                        ? 'text-[#23865B]'
                        : 'text-[#777C78] dark:text-[#9EA39E]'
                    }`}
                  >
                    {m.status === 'live'
                      ? 'Live session'
                      : m.status === 'scheduled'
                      ? 'Scheduled'
                      : 'Available'}
                  </span>
                  <span className="font-mono tabular-nums text-[#777C78] dark:text-[#9EA39E]">
                    {m.participantIds.length}/{room?.capacity ?? 8} seats
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-semibold">{m.title}</h3>
                  <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1 leading-relaxed">
                    {m.description}
                  </p>
                </div>

                {attendees.length > 0 && (
                  <div className="flex items-center gap-1.5 pt-1">
                    {attendees.slice(0, 4).map((p) =>
                      p ? (
                        <Avatar
                          key={p.id}
                          src={p.avatarUrl}
                          alt={p.name}
                          initials={p.initials}
                          color={p.avatarColor}
                          size="xs"
                        />
                      ) : null
                    )}
                    <span className="text-[11px] text-[#777C78] dark:text-[#9EA39E] ml-1">
                      {attendees.map((p) => p?.name.split(' ')[0]).join(', ')}
                    </span>
                  </div>
                )}

                <div className="text-xs text-[#777C78] dark:text-[#9EA39E] space-y-1.5 pt-2 border-t border-[#E5E2DC] dark:border-[#2D302D]">
                  <p className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {room?.name ?? 'Meeting Suite'} · Host: {host?.name}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>{m.scheduledTime}</span>
                  </p>
                </div>
              </div>
              <Button className="w-full" onClick={() => joinMeeting(m.id)}>
                <Video className="w-4 h-4" /> Join Meeting
              </Button>
            </Card>
          );
        })}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Meeting Session">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1.5">Meeting title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Design Critique"
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1.5">Meeting room</label>
            <select
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            >
              {meetingRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (Capacity {r.capacity})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1.5">Schedule</label>
            <input
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1.5">Agenda</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of what you'll discuss..."
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Start Meeting</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
