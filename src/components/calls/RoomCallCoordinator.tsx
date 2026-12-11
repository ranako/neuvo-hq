import React, { useCallback, useEffect, useMemo } from 'react';
import { useAppStore } from '../../stores/useAppStore';
import { useCallStore } from '../../stores/useCallStore';
import { roomRtcManager } from '../../services/rtc/roomRtcManager';
import { FloatingVoiceBar } from './FloatingVoiceBar';
import { VideoCallStage } from './VideoCallStage';
import { StreamAudio } from './MediaStreamElements';

export function RoomCallCoordinator() {
  const {
    rooms,
    employees,
    meetings,
    currentUserId,
    backendMode,
    activeCabinSession,
    activeMeetingId,
    leaveRoom,
    leaveMeeting,
    closeCabinSession,
  } = useAppStore();

  const {
    roomId: activeCallRoomId,
    dismissedRoomId,
    remoteStreams,
    setDismissedRoomId,
  } = useCallStore();

  const currentUser = useMemo(
    () => employees.find((e) => e.id === currentUserId) ?? employees[0],
    [employees, currentUserId]
  );

  // Determine if the user is currently inside an occupied room (or active meeting / cabin session)
  const targetCallRoomId = useMemo(() => {
    if (activeMeetingId) {
      const m = meetings.find((item) => item.id === activeMeetingId);
      if (m) return m.roomId;
    }
    if (activeCabinSession?.roomId) {
      return activeCabinSession.roomId;
    }
    const occupiedRoom = rooms.find(
      (r) => r.occupantIds.includes(currentUserId) && r.occupantIds.length >= 2
    );
    return occupiedRoom?.id ?? null;
  }, [activeMeetingId, meetings, activeCabinSession, rooms, currentUserId]);

  // Clear dismissed lock once the user is no longer in that dismissed room
  useEffect(() => {
    if (dismissedRoomId && targetCallRoomId !== dismissedRoomId) {
      setDismissedRoomId(null);
    }
  }, [dismissedRoomId, targetCallRoomId, setDismissedRoomId]);

  // Auto-join Floating Voice Bar on entering any occupied room; auto-leave on exit
  useEffect(() => {
    if (targetCallRoomId && targetCallRoomId !== dismissedRoomId) {
      if (activeCallRoomId !== targetCallRoomId) {
        void roomRtcManager.joinRoomVoice({
          roomId: targetCallRoomId,
          uid: currentUserId,
          displayName: currentUser?.name ?? 'Member',
          isFirebase: backendMode === 'firebase',
          initialMode: 'voice',
        });
      }
    } else if (!targetCallRoomId && activeCallRoomId) {
      void roomRtcManager.leaveRoomCall(false);
    }
  }, [
    targetCallRoomId,
    dismissedRoomId,
    activeCallRoomId,
    currentUserId,
    currentUser?.name,
    backendMode,
  ]);

  // Clean up browser media tracks & signaling if user logs out / unmounts AppShell
  useEffect(() => {
    return () => {
      void roomRtcManager.leaveRoomCall(false);
    };
  }, []);

  const handleLeaveRoom = useCallback(() => {
    const leavingRoomId = useCallStore.getState().roomId;
    void roomRtcManager.leaveRoomCall(true);

    if (leavingRoomId) {
      leaveRoom(leavingRoomId, currentUserId);
      if (activeCabinSession?.roomId === leavingRoomId) {
        closeCabinSession();
      }
      if (activeMeetingId) {
        const activeMeeting = meetings.find((m) => m.id === activeMeetingId);
        if (activeMeeting?.roomId === leavingRoomId) {
          leaveMeeting(activeMeetingId);
        }
      }
    }
  }, [
    leaveRoom,
    currentUserId,
    activeCabinSession,
    closeCabinSession,
    activeMeetingId,
    meetings,
    leaveMeeting,
  ]);

  return (
    <>
      {/* Hidden WebRTC remote audio elements so voice stays live across Voice Bar & Video Stage */}
      {Object.entries(remoteStreams).map(([peerUid, stream]) => (
        <StreamAudio key={peerUid} stream={stream} />
      ))}

      <FloatingVoiceBar onLeaveRoom={handleLeaveRoom} />
      <VideoCallStage onLeaveRoom={handleLeaveRoom} />
    </>
  );
}
