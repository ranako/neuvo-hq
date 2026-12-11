import { create } from 'zustand';
import type {
  RoomCallChatMessage,
  RoomCallMode,
  RoomRtcPeerState,
} from '../services/firebase/rtcSignalingService';

export type CallConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'local_preview'
  | 'permission_denied';

export type CallRightTab = 'participants' | 'chat';

interface CallState {
  roomId: string | null;
  callMode: 'idle' | RoomCallMode;
  connectionState: CallConnectionState;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
  pinnedFeedId: string | null;
  activeSpeakerId: string | null;
  speakingUserIds: string[];
  rightPanelTab: CallRightTab;
  unreadChatCount: number;
  callStartedAt: number | null;
  mediaError: string | null;
  localStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  remotePeerMeta: Record<string, RoomRtcPeerState>;
  roomMessages: RoomCallChatMessage[];
  dismissedRoomId: string | null;

  // State setters used by RoomRtcManager & UI
  setCallSession: (patch: Partial<CallState>) => void;
  setPinnedFeedId: (feedId: string | null) => void;
  setRightPanelTab: (tab: CallRightTab) => void;
  setSpeakingState: (speakingUserIds: string[], activeSpeakerId: string | null) => void;
  setRemoteStream: (peerUid: string, stream: MediaStream | null) => void;
  setRemotePeerMetaList: (peers: RoomRtcPeerState[], selfUid: string) => void;
  setRoomMessages: (messages: RoomCallChatMessage[], selfUid?: string) => void;
  appendLocalRoomMessage: (msg: RoomCallChatMessage) => void;
  setDismissedRoomId: (roomId: string | null) => void;
  resetCallState: (dismissedRoomId?: string | null) => void;
}

const INITIAL_CALL_STATE = {
  roomId: null as string | null,
  callMode: 'idle' as 'idle' | RoomCallMode,
  connectionState: 'idle' as CallConnectionState,
  micEnabled: true,
  camEnabled: false,
  screenSharing: false,
  pinnedFeedId: null as string | null,
  activeSpeakerId: null as string | null,
  speakingUserIds: [] as string[],
  rightPanelTab: 'participants' as CallRightTab,
  unreadChatCount: 0,
  callStartedAt: null as number | null,
  mediaError: null as string | null,
  localStream: null as MediaStream | null,
  localScreenStream: null as MediaStream | null,
  remoteStreams: {} as Record<string, MediaStream>,
  remotePeerMeta: {} as Record<string, RoomRtcPeerState>,
  roomMessages: [] as RoomCallChatMessage[],
  dismissedRoomId: null as string | null,
};

export const useCallStore = create<CallState>()((set, get) => ({
  ...INITIAL_CALL_STATE,

  setCallSession: (patch) => set((s) => ({ ...s, ...patch })),

  setPinnedFeedId: (feedId) =>
    set((s) => ({
      pinnedFeedId: s.pinnedFeedId === feedId ? null : feedId,
    })),

  setRightPanelTab: (tab) =>
    set((s) => ({
      rightPanelTab: tab,
      unreadChatCount: tab === 'chat' ? 0 : s.unreadChatCount,
    })),

  setSpeakingState: (speakingUserIds, activeSpeakerId) => {
    const prev = get();
    const sameList =
      prev.speakingUserIds.length === speakingUserIds.length &&
      prev.speakingUserIds.every((id, i) => id === speakingUserIds[i]);
    if (sameList && prev.activeSpeakerId === activeSpeakerId) return;
    set({
      speakingUserIds,
      activeSpeakerId: activeSpeakerId ?? prev.activeSpeakerId,
    });
  },

  setRemoteStream: (peerUid, stream) =>
    set((s) => {
      const next = { ...s.remoteStreams };
      if (stream) {
        next[peerUid] = stream;
      } else {
        delete next[peerUid];
      }
      return { remoteStreams: next };
    }),

  setRemotePeerMetaList: (peers, selfUid) =>
    set(() => {
      const map: Record<string, RoomRtcPeerState> = {};
      peers.forEach((p) => {
        if (p.uid !== selfUid) {
          map[p.uid] = p;
        }
      });
      return { remotePeerMeta: map };
    }),

  setRoomMessages: (messages, selfUid) =>
    set((s) => {
      const prevCount = s.roomMessages.length;
      const added = Math.max(0, messages.length - prevCount);
      const latestIsOther =
        added > 0 && messages[messages.length - 1]?.senderId !== selfUid;
      const shouldIncrement =
        s.callMode === 'video' &&
        s.rightPanelTab !== 'chat' &&
        prevCount > 0 &&
        latestIsOther;
      return {
        roomMessages: messages,
        unreadChatCount: shouldIncrement ? s.unreadChatCount + added : s.unreadChatCount,
      };
    }),

  appendLocalRoomMessage: (msg) =>
    set((s) => ({
      roomMessages: [...s.roomMessages, msg],
    })),

  setDismissedRoomId: (roomId) => set({ dismissedRoomId: roomId }),

  resetCallState: (dismissedRoomId = null) =>
    set({
      ...INITIAL_CALL_STATE,
      dismissedRoomId,
    }),
}));
