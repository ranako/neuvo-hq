import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  PhoneOff,
  Pin,
  PinOff,
  Users,
  MessageSquare,
  Send,
  Minimize2,
  RefreshCw,
  X,
} from 'lucide-react';
import { useCallStore } from '../../stores/useCallStore';
import { useAppStore } from '../../stores/useAppStore';
import { roomRtcManager } from '../../services/rtc/roomRtcManager';
import { Avatar } from '../ui';
import { formatCallDuration, StreamVideo } from './MediaStreamElements';
import type { Employee } from '../../types';

interface VideoCallStageProps {
  onLeaveRoom: () => void;
}

interface StageFeed {
  id: string;
  kind: 'screen' | 'participant';
  label: string;
  sublabel: string;
  stream: MediaStream | null;
  mirror: boolean;
  muted: boolean;
  employee?: Employee;
  micEnabled: boolean;
  isSpeaking: boolean;
  isLivePeer: boolean;
}

function hasLiveVideoTrack(stream: MediaStream | null | undefined): boolean {
  if (!stream) return false;
  return stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled);
}

function formatMessageTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function VideoCallStage({ onLeaveRoom }: VideoCallStageProps) {
  const {
    roomId,
    callMode,
    connectionState,
    micEnabled,
    camEnabled,
    screenSharing,
    pinnedFeedId,
    activeSpeakerId,
    speakingUserIds,
    rightPanelTab,
    unreadChatCount,
    callStartedAt,
    mediaError,
    localStream,
    localScreenStream,
    remoteStreams,
    remotePeerMeta,
    roomMessages,
    setPinnedFeedId,
    setRightPanelTab,
    setCallSession,
  } = useCallStore();

  const { rooms, employees, currentUserId } = useAppStore();
  const [now, setNow] = useState(() => Date.now());
  const [draftMsg, setDraftMsg] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (callMode !== 'video' || !roomId) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [callMode, roomId]);

  useEffect(() => {
    if (rightPanelTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [roomMessages.length, rightPanelTab]);

  const room = useMemo(
    () => (roomId ? rooms.find((r) => r.id === roomId) ?? null : null),
    [rooms, roomId]
  );

  const currentUser = useMemo(
    () => employees.find((e) => e.id === currentUserId) ?? employees[0],
    [employees, currentUserId]
  );

  // Build ordered participant list (current user + room occupants + any live WebRTC peers)
  const participants = useMemo(() => {
    if (!room) return [];
    const idSet = new Set<string>([
      ...room.occupantIds,
      currentUserId,
      ...Object.keys(remotePeerMeta),
    ]);
    const list: Employee[] = [];
    idSet.forEach((id) => {
      const emp = employees.find((e) => e.id === id);
      if (emp) {
        list.push(emp);
      } else if (remotePeerMeta[id]) {
        const meta = remotePeerMeta[id];
        const initials = meta.displayName
          .split(' ')
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        list.push({
          id,
          name: meta.displayName,
          initials: initials || 'NH',
          email: '',
          title: 'Neuvo Haus Member',
          role: 'member',
          departmentId: '',
          assignedCabinId: null,
          workMode: 'remote',
          status: 'in_office',
          avatarColor: '#4B5563',
          location: 'Remote',
          timezone: 'IST',
          bio: '',
        });
      }
    });
    // Put remote colleagues first, self last in strip (or self at top? Putting self first makes self-preview immediate)
    return list.sort((a, b) => {
      if (a.id === currentUserId) return -1;
      if (b.id === currentUserId) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [room, employees, currentUserId, remotePeerMeta]);

  // Build all available feeds (active screen shares + participant cameras/cards)
  const { screenFeeds, participantFeeds, featuredFeed } = useMemo(() => {
    const screens: StageFeed[] = [];

    if (screenSharing && localScreenStream) {
      screens.push({
        id: 'screen:local',
        kind: 'screen',
        label: 'Your Screen',
        sublabel: 'Presenting live',
        stream: localScreenStream,
        mirror: false,
        muted: true,
        employee: currentUser,
        micEnabled,
        isSpeaking: speakingUserIds.includes(currentUserId),
        isLivePeer: true,
      });
    }

    Object.entries(remotePeerMeta).forEach(([peerUid, meta]) => {
      const rStream = remoteStreams[peerUid];
      if (meta.screenSharing && hasLiveVideoTrack(rStream)) {
        const emp = participants.find((p) => p.id === peerUid);
        screens.push({
          id: `screen:${peerUid}`,
          kind: 'screen',
          label: `${emp?.name ?? meta.displayName}'s Screen`,
          sublabel: 'Presenting live',
          stream: rStream,
          mirror: false,
          muted: true, // Audio is played by StreamAudio in RoomCallCoordinator
          employee: emp,
          micEnabled: meta.micEnabled,
          isSpeaking: speakingUserIds.includes(peerUid),
          isLivePeer: true,
        });
      }
    });

    const pFeeds: StageFeed[] = participants.map((emp) => {
      const isSelf = emp.id === currentUserId;
      const meta = remotePeerMeta[emp.id];
      const rStream = remoteStreams[emp.id];

      const camStream = isSelf
        ? camEnabled && hasLiveVideoTrack(localStream)
          ? localStream
          : null
        : meta && !meta.screenSharing && hasLiveVideoTrack(rStream)
        ? rStream
        : null;

      const peerMic = isSelf ? micEnabled : meta ? meta.micEnabled : true;
      const isLivePeer = isSelf || Boolean(meta);

      return {
        id: `user:${emp.id}`,
        kind: 'participant',
        label: isSelf ? `${emp.name} (You)` : emp.name,
        sublabel: isSelf
          ? emp.title
          : isLivePeer
          ? emp.title
          : `${emp.title} · In room`,
        stream: camStream,
        mirror: isSelf,
        muted: true, // Remote audio is routed via StreamAudio to prevent double playback
        employee: emp,
        micEnabled: peerMic,
        isSpeaking: speakingUserIds.includes(emp.id),
        isLivePeer,
      };
    });

    const allFeeds = [...screens, ...pFeeds];

    // Stage resolution priority:
    // 1. User-pinned feed
    // 2. Active screen share (local or remote)
    // 3. Active speaker (preferring remote speaker)
    // 4. First remote participant (or self if alone)
    let resolved: StageFeed | null = null;
    if (pinnedFeedId) {
      resolved = allFeeds.find((f) => f.id === pinnedFeedId) ?? null;
    }
    if (!resolved && screens.length > 0) {
      resolved = screens[0];
    }
    if (!resolved && activeSpeakerId) {
      resolved = pFeeds.find((f) => f.id === `user:${activeSpeakerId}`) ?? null;
    }
    if (!resolved) {
      resolved =
        pFeeds.find((f) => f.id !== `user:${currentUserId}`) ??
        pFeeds[0] ??
        null;
    }

    return {
      screenFeeds: screens,
      participantFeeds: pFeeds,
      featuredFeed: resolved,
    };
  }, [
    screenSharing,
    localScreenStream,
    currentUser,
    micEnabled,
    speakingUserIds,
    currentUserId,
    remotePeerMeta,
    remoteStreams,
    participants,
    camEnabled,
    localStream,
    pinnedFeedId,
    activeSpeakerId,
  ]);

  if (callMode !== 'video' || !roomId || !room) return null;

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftMsg.trim();
    if (!text) return;
    setDraftMsg('');
    await roomRtcManager.sendChatMessage(text, {
      uid: currentUserId,
      displayName: currentUser?.name ?? 'Member',
    });
  };

  const connectionLabel =
    connectionState === 'connected'
      ? 'Live WebRTC'
      : connectionState === 'permission_denied'
      ? 'Listen Only'
      : connectionState === 'connecting'
      ? 'Connecting'
      : 'Local Studio Preview';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141514] text-[#F5F5F2] flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Video call in ${room.name}`}
    >
      {/* Top Architectural Header */}
      <header className="h-14 shrink-0 border-b border-white/10 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#171917]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#F5F5F2] flex items-center justify-center shrink-0">
            <span className="w-3.5 h-3.5 border border-[#141514] relative">
              <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 bg-[#982D35]" />
            </span>
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-[#F5F5F2] truncate">
              {room.name}
            </h2>
            <p className="text-[11px] text-[#A2A6A2] flex items-center gap-1.5 truncate">
              <span className="tabular-nums">
                {participants.length}{' '}
                {participants.length === 1 ? 'participant' : 'participants'}
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                {formatCallDuration(callStartedAt, now)}
              </span>
              <span>·</span>
              <span
                className={
                  connectionState === 'connected' ? 'text-[#4ADE80]' : 'text-[#A2A6A2]'
                }
              >
                {connectionLabel}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void roomRtcManager.switchToVoice()}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#F5F5F2] transition-colors cursor-pointer shrink-0"
          title="Return to the 2D/3D office while staying in voice call"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Back to Office (Voice)</span>
          <span className="sm:hidden">Voice Mode</span>
        </button>
      </header>

      {/* Media permission / hardware notice strip */}
      {mediaError && (
        <div className="px-4 sm:px-6 py-2 bg-[#982D35]/20 border-b border-[#982D35]/40 flex items-center justify-between gap-3 text-xs text-[#F5DADC]">
          <span className="truncate">{mediaError}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void roomRtcManager.retryMediaPermissions()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Retry
            </button>
            <button
              type="button"
              onClick={() => setCallSession({ mediaError: null })}
              className="p-1 text-white/70 hover:text-white cursor-pointer"
              aria-label="Dismiss media warning"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace: Left/Center Stage (~72%) + Right Strip / Chat (~28%) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 p-3 sm:p-4 overflow-hidden">
        {/* MAIN STAGE SCREEN */}
        <section className="flex-1 min-h-[260px] lg:min-h-0 relative rounded-2xl bg-[#1B1D1B] border border-white/10 overflow-hidden flex items-center justify-center">
          {featuredFeed ? (
            <>
              {featuredFeed.stream ? (
                <div
                  className={`w-full h-full ${
                    featuredFeed.kind === 'screen' ? 'bg-[#0D0E0D]' : 'bg-[#191B19]'
                  }`}
                >
                  <StreamVideo
                    stream={featuredFeed.stream}
                    fit={featuredFeed.kind === 'screen' ? 'contain' : 'cover'}
                    mirror={featuredFeed.mirror}
                    muted={featuredFeed.muted}
                  />
                </div>
              ) : (
                /* Studio Portrait Stage Card when camera is off */
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#202220] to-[#151715]">
                  <div
                    className={`rounded-full p-1.5 transition-shadow duration-150 ${
                      featuredFeed.isSpeaking
                        ? 'ring-2 ring-[#23865B] ring-offset-4 ring-offset-[#1B1D1B]'
                        : 'ring-1 ring-white/10'
                    }`}
                  >
                    {featuredFeed.employee && (
                      <Avatar
                        initials={featuredFeed.employee.initials}
                        src={featuredFeed.employee.avatarUrl}
                        alt={featuredFeed.employee.name}
                        color={featuredFeed.employee.avatarColor}
                        size="lg"
                      />
                    )}
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#F5F5F2]">
                    {featuredFeed.label}
                  </h3>
                  <p className="text-xs text-[#A2A6A2] mt-1">
                    {featuredFeed.sublabel}
                  </p>
                  <p className="mt-4 text-[11px] text-[#7D827D]">
                    {featuredFeed.id === `user:${currentUserId}`
                      ? 'Camera is off — turn on your camera or share your screen below.'
                      : featuredFeed.isLivePeer
                      ? 'Camera is off · Voice connected'
                      : 'Waiting for colleague camera stream'}
                  </p>
                </div>
              )}

              {/* Top-left stage status & unpin button */}
              <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                <div className="px-2.5 py-1 rounded-lg bg-[#141514]/85 border border-white/10 text-[11px] font-medium text-[#F5F5F2] flex items-center gap-1.5">
                  {featuredFeed.kind === 'screen' ? (
                    <>
                      <MonitorUp className="w-3.5 h-3.5 text-[#982D35]" />
                      <span>Presenting · {featuredFeed.label}</span>
                    </>
                  ) : pinnedFeedId === featuredFeed.id ? (
                    <>
                      <Pin className="w-3 h-3 text-[#982D35]" />
                      <span>Pinned · {featuredFeed.label}</span>
                    </>
                  ) : (
                    <span>Main Stage</span>
                  )}
                </div>

                {pinnedFeedId && (
                  <button
                    type="button"
                    onClick={() => setPinnedFeedId(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#141514]/85 hover:bg-[#232623] border border-white/15 text-[11px] font-medium text-[#F5F5F2] cursor-pointer"
                  >
                    <PinOff className="w-3 h-3" /> Unpin
                  </button>
                )}
              </div>

              {/* Bottom-left stage participant nameplate */}
              <div className="absolute bottom-3.5 left-3.5 px-3 py-1.5 rounded-lg bg-[#141514]/85 border border-white/10 flex items-center gap-2">
                {!featuredFeed.micEnabled && (
                  <MicOff className="w-3.5 h-3.5 text-[#F87171] shrink-0" />
                )}
                {featuredFeed.isSpeaking && featuredFeed.micEnabled && (
                  <span className="w-2 h-2 rounded-full bg-[#23865B] shrink-0" />
                )}
                <span className="text-xs font-medium text-[#F5F5F2]">
                  {featuredFeed.label}
                </span>
                {featuredFeed.sublabel && (
                  <span className="text-[11px] text-[#A2A6A2] hidden sm:inline">
                    · {featuredFeed.sublabel}
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-[#A2A6A2]">Preparing video stage...</p>
          )}
        </section>

        {/* RIGHT STRIP: PARTICIPANT VIDEOS + SIDE ROOM CHAT */}
        <aside className="w-full lg:w-[336px] xl:w-[364px] shrink-0 flex flex-col rounded-2xl bg-[#1A1C1A] border border-white/10 overflow-hidden max-h-[38vh] lg:max-h-none">
          {/* Segmented Tab Switcher */}
          <div className="p-2 border-b border-white/10 grid grid-cols-2 gap-1 bg-[#161816] shrink-0">
            <button
              type="button"
              onClick={() => setRightPanelTab('participants')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                rightPanelTab === 'participants'
                  ? 'bg-[#262926] text-[#F5F5F2]'
                  : 'text-[#9EA39E] hover:text-[#F5F5F2] hover:bg-white/5'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>People</span>
              <span className="font-mono tabular-nums text-[11px] text-[#A2A6A2]">
                ({participants.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setRightPanelTab('chat')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                rightPanelTab === 'chat'
                  ? 'bg-[#262926] text-[#F5F5F2]'
                  : 'text-[#9EA39E] hover:text-[#F5F5F2] hover:bg-white/5'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Room Chat</span>
              {unreadChatCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-semibold text-[#F5DADC] bg-[#982D35] px-1.5 py-0.2 rounded">
                  {unreadChatCount}
                </span>
              )}
            </button>
          </div>

          {rightPanelTab === 'participants' ? (
            /* Participant Video Strip */
            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 lg:grid-cols-1 gap-2.5 content-start">
              {/* Shared Screen Tiles (so users can pin/unpin between screen and people) */}
              {screenFeeds.map((screen) => {
                const isPinned = pinnedFeedId === screen.id;
                const isFeatured = featuredFeed?.id === screen.id;
                return (
                  <div
                    key={screen.id}
                    className={`group relative aspect-video rounded-xl overflow-hidden bg-[#0E0F0E] border transition-colors ${
                      isPinned
                        ? 'border-[#982D35]'
                        : isFeatured
                        ? 'border-white/30'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <StreamVideo
                      stream={screen.stream}
                      fit="contain"
                      mirror={false}
                      muted
                    />
                    <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-white truncate flex items-center gap-1.5">
                        <MonitorUp className="w-3 h-3 text-[#F5DADC] shrink-0" />
                        {screen.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPinnedFeedId(screen.id)}
                        className={`p-1 rounded-md text-xs transition-colors cursor-pointer ${
                          isPinned
                            ? 'bg-[#982D35] text-white'
                            : 'bg-black/60 text-white/80 hover:text-white hover:bg-black/85'
                        }`}
                        title={isPinned ? 'Unpin screen' : 'Pin screen to main stage'}
                        aria-label={isPinned ? 'Unpin screen' : 'Pin screen to main stage'}
                      >
                        {isPinned ? (
                          <PinOff className="w-3 h-3" />
                        ) : (
                          <Pin className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Individual Participant Video Tiles */}
              {participantFeeds.map((tile) => {
                const isPinned = pinnedFeedId === tile.id;
                const isFeatured = featuredFeed?.id === tile.id;
                return (
                  <div
                    key={tile.id}
                    className={`group relative aspect-video rounded-xl overflow-hidden bg-[#212421] border transition-colors ${
                      tile.isSpeaking
                        ? 'border-[#23865B] ring-1 ring-[#23865B]'
                        : isPinned
                        ? 'border-[#982D35]'
                        : isFeatured
                        ? 'border-white/30'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    {tile.stream ? (
                      <StreamVideo
                        stream={tile.stream}
                        fit="cover"
                        mirror={tile.mirror}
                        muted
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#232623] to-[#1A1C1A] p-2">
                        {tile.employee && (
                          <Avatar
                            initials={tile.employee.initials}
                            src={tile.employee.avatarUrl}
                            alt={tile.employee.name}
                            color={tile.employee.avatarColor}
                            size="md"
                          />
                        )}
                      </div>
                    )}

                    {/* Top-right Pin Button */}
                    <button
                      type="button"
                      onClick={() => setPinnedFeedId(tile.id)}
                      className={`absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-opacity cursor-pointer ${
                        isPinned
                          ? 'bg-[#982D35] text-white opacity-100'
                          : 'bg-[#141514]/80 text-white/90 hover:bg-[#141514] opacity-100 lg:opacity-0 lg:group-hover:opacity-100'
                      }`}
                      title={isPinned ? 'Unpin from stage' : 'Pin to main stage'}
                    >
                      {isPinned ? (
                        <>
                          <PinOff className="w-3 h-3" /> Pinned
                        </>
                      ) : (
                        <>
                          <Pin className="w-3 h-3" /> Pin
                        </>
                      )}
                    </button>

                    {/* Bottom Name & Mic Strip */}
                    <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-white truncate">
                        {tile.label}
                      </span>
                      <span className="shrink-0">
                        {!tile.micEnabled ? (
                          <MicOff className="w-3 h-3 text-[#F87171]" />
                        ) : tile.isSpeaking ? (
                          <span className="inline-block w-2 h-2 rounded-full bg-[#23865B]" />
                        ) : null}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Side Room Chat Panel */
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3 select-text">
                {roomMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
                    <MessageSquare className="w-6 h-6 text-[#686D68] mb-2" />
                    <p className="text-xs font-medium text-[#D2D5D2]">
                      In-room chat for {room.name}
                    </p>
                    <p className="text-[11px] text-[#8A8F8A] mt-1 leading-relaxed">
                      Share quick notes, decisions, or links with everyone inside this call.
                    </p>
                  </div>
                ) : (
                  roomMessages.map((msg) => {
                    const isMine = msg.senderId === currentUserId;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-0.5">
                          <span className="text-[10px] font-medium text-[#A2A6A2]">
                            {isMine ? 'You' : msg.senderName}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-[#6F746F]">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>
                        <div
                          className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed border break-words ${
                            isMine
                              ? 'bg-[#982D35]/28 border-[#982D35]/40 text-[#F5F5F2]'
                              : 'bg-white/6 border-white/10 text-[#EBECE9]'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={(e) => void handleSendChat(e)}
                className="p-2.5 border-t border-white/10 bg-[#161816] flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={draftMsg}
                  onChange={(e) => setDraftMsg(e.target.value)}
                  placeholder={`Message ${room.name}...`}
                  maxLength={1000}
                  className="flex-1 min-w-0 bg-[#212421] border border-white/10 focus:border-[#982D35] rounded-lg px-3 py-2 text-xs text-[#F5F5F2] placeholder:text-[#7D827D] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draftMsg.trim()}
                  className="p-2 rounded-lg bg-[#982D35] hover:bg-[#7F242B] disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors cursor-pointer shrink-0"
                  aria-label="Send message"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Architectural Controls Dock */}
      <footer className="h-[74px] shrink-0 border-t border-white/10 bg-[#171917] px-4 flex items-center justify-center">
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Mic Toggle */}
          <button
            type="button"
            onClick={() => void roomRtcManager.toggleMic()}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              micEnabled
                ? 'bg-[#242724] border-white/10 text-[#F5F5F2] hover:bg-[#2E322E]'
                : 'bg-[#982D35]/25 border-[#982D35]/50 text-[#F5DADC] hover:bg-[#982D35]/35'
            }`}
            title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
          >
            {micEnabled ? (
              <Mic className="w-4 h-4" />
            ) : (
              <MicOff className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">{micEnabled ? 'Mic On' : 'Muted'}</span>
          </button>

          {/* Camera Toggle */}
          <button
            type="button"
            onClick={() => void roomRtcManager.toggleCamera()}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              camEnabled
                ? 'bg-[#242724] border-white/10 text-[#F5F5F2] hover:bg-[#2E322E]'
                : 'bg-[#1D201D] border-white/10 text-[#A2A6A2] hover:text-[#F5F5F2] hover:bg-[#272B27]'
            }`}
            title={camEnabled ? 'Turn camera off' : 'Turn camera on'}
          >
            {camEnabled ? (
              <Video className="w-4 h-4" />
            ) : (
              <VideoOff className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {camEnabled ? 'Camera On' : 'Camera Off'}
            </span>
          </button>

          {/* Screen Share Toggle */}
          <button
            type="button"
            onClick={() => void roomRtcManager.toggleScreenShare()}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              screenSharing
                ? 'bg-[#982D35] border-[#982D35] text-white hover:bg-[#7F242B]'
                : 'bg-[#242724] border-white/10 text-[#F5F5F2] hover:bg-[#2E322E]'
            }`}
            title={screenSharing ? 'Stop sharing screen' : 'Share your screen onto the main stage'}
          >
            {screenSharing ? (
              <MonitorOff className="w-4 h-4" />
            ) : (
              <MonitorUp className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {screenSharing ? 'Stop Share' : 'Share Screen'}
            </span>
          </button>

          {/* Chat Toggle */}
          <button
            type="button"
            onClick={() =>
              setRightPanelTab(rightPanelTab === 'chat' ? 'participants' : 'chat')
            }
            className={`relative inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              rightPanelTab === 'chat'
                ? 'bg-white/15 border-white/25 text-white'
                : 'bg-[#242724] border-white/10 text-[#F5F5F2] hover:bg-[#2E322E]'
            }`}
            title="Toggle side room chat"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden md:inline">Chat</span>
            {unreadChatCount > 0 && (
              <span className="font-mono tabular-nums text-[10px] font-semibold bg-[#982D35] text-white px-1.5 rounded">
                {unreadChatCount}
              </span>
            )}
          </button>

          <div className="w-px h-6 bg-white/10 mx-1 hidden sm:block" />

          {/* Leave Room */}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#982D35] hover:bg-[#7F242B] text-white transition-colors cursor-pointer"
            title="Leave call and exit room"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Leave</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
