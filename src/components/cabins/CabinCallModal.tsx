import React, { useState } from 'react';
import { Mic, MicOff, Video, VideoOff, MonitorUp, PhoneOff, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Avatar, Button, DemoIndicator } from '../ui';

export function CabinCallModal() {
  const { activeCabinSession, closeCabinSession, rooms, employees } = useAppStore();
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [screenOn, setScreenOn] = useState(false);

  if (!activeCabinSession) return null;
  const room = rooms.find((r) => r.id === activeCabinSession.roomId);
  const participants = activeCabinSession.participantIds
    .map((id) => employees.find((e) => e.id === id))
    .filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#252827]/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl shadow-arch-float overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E2DC] dark:border-[#2D302D] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#252827] dark:text-[#F2F1ED]">
              {room?.name ?? 'Cabin Session'} — Door Opened
            </h3>
            <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
              Simulated in-cabin conversation
            </p>
          </div>
          <DemoIndicator label="Visual Demo Only · No Live Audio/Video" />
        </div>

        <div className="p-6 bg-[#F3F1EC] dark:bg-[#141514] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {participants.map((p) =>
              p ? (
                <div
                  key={p.id}
                  className="aspect-video rounded-xl bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] flex flex-col items-center justify-center relative p-4 shadow-arch"
                >
                  <Avatar
                    initials={p.initials}
                    src={p.avatarUrl}
                    alt={p.name}
                    color={p.avatarColor}
                    status={p.status}
                    size="lg"
                  />
                  <p className="text-sm font-semibold text-[#252827] dark:text-[#F2F1ED] mt-3">
                    {p.name}
                  </p>
                  <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">{p.title}</p>
                  <span className="absolute bottom-2.5 left-3 text-xs font-mono text-[#777C78] dark:text-[#9EA39E]">
                    {camOn ? 'Camera preview simulated' : 'Camera off'}
                  </span>
                </div>
              ) : null
            )}
          </div>

          {screenOn && (
            <div className="p-5 rounded-lg border border-dashed border-[#982D35]/40 bg-[#F5DADC]/25 dark:bg-[#982D35]/15 text-center text-xs text-[#982D35] dark:text-[#F5DADC]">
              Screen sharing preview active (Frontend-only visual simulation)
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E5E2DC] dark:border-[#2D302D] flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-[#777C78] dark:text-[#9EA39E]">
            <ShieldCheck className="w-4 h-4 text-[#23865B]" />
            <span>Private cabin session</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={micOn ? 'outline' : 'secondary'}
              size="sm"
              onClick={() => setMicOn(!micOn)}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              {micOn ? 'Mute' : 'Unmute'}
            </Button>
            <Button
              variant={camOn ? 'outline' : 'secondary'}
              size="sm"
              onClick={() => setCamOn(!camOn)}
            >
              {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              {camOn ? 'Camera' : 'Off'}
            </Button>
            <Button
              variant={screenOn ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setScreenOn(!screenOn)}
            >
              <MonitorUp className="w-4 h-4" /> Share
            </Button>
            <Button variant="danger" size="sm" onClick={closeCabinSession}>
              <PhoneOff className="w-4 h-4" /> Leave Cabin
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
