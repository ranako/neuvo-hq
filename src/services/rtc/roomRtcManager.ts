import type { Unsubscribe } from 'firebase/firestore';
import {
  deleteRoomRtcSignal,
  joinRoomRtcPeer,
  leaveRoomRtcPeer,
  RoomCallMode,
  RoomRtcPeerState,
  RoomRtcSignalPacket,
  sendRoomCallMessage,
  sendRoomRtcSignal,
  subscribeIncomingRtcSignals,
  subscribeRoomCallMessages,
  subscribeRoomRtcPeers,
  updateRoomRtcPeer,
} from '../firebase/rtcSignalingService';
import { useCallStore } from '../../stores/useCallStore';
import { uid as makeLocalId } from '../../utils/helpers';

const RTC_CONFIGURATION: RTCConfiguration = {
  iceServers: [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
      ],
    },
  ],
};

interface PeerConnectionEntry {
  remoteUid: string;
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
  remoteStream: MediaStream;
  audioSender: RTCRtpSender | null;
  videoSender: RTCRtpSender | null;
}

interface AudioAnalyserEntry {
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  data: Uint8Array<ArrayBuffer>;
}

class RoomRtcManager {
  private roomId: string | null = null;
  private selfUid: string | null = null;
  private selfDisplayName = 'Member';
  private isFirebase = false;
  private sessionToken = 0;

  private localAudioTrack: MediaStreamTrack | null = null;
  private localCamTrack: MediaStreamTrack | null = null;
  private localScreenTrack: MediaStreamTrack | null = null;

  private peers = new Map<string, PeerConnectionEntry>();
  private unsubPeers: Unsubscribe | null = null;
  private unsubSignals: Unsubscribe | null = null;
  private unsubChat: Unsubscribe | null = null;

  private audioCtx: AudioContext | null = null;
  private analysers = new Map<string, AudioAnalyserEntry>();
  private speakingIntervalId: number | null = null;
  private unloadHandlerBound: (() => void) | null = null;

  public async joinRoomVoice(params: {
    roomId: string;
    uid: string;
    displayName: string;
    isFirebase: boolean;
    initialMode?: RoomCallMode;
  }): Promise<void> {
    const { roomId, uid, displayName, isFirebase, initialMode = 'voice' } = params;

    // Already connected to this exact room
    if (this.roomId === roomId && this.selfUid === uid) {
      if (initialMode === 'video' && useCallStore.getState().callMode !== 'video') {
        await this.switchToVideo();
      }
      return;
    }

    // Leave any prior room first
    if (this.roomId) {
      await this.leaveRoomCall(false);
    }

    const token = ++this.sessionToken;
    this.roomId = roomId;
    this.selfUid = uid;
    this.selfDisplayName = displayName;
    this.isFirebase = isFirebase;

    useCallStore.getState().setCallSession({
      roomId,
      callMode: initialMode,
      connectionState: isFirebase ? 'connecting' : 'local_preview',
      micEnabled: true,
      camEnabled: false,
      screenSharing: false,
      pinnedFeedId: null,
      activeSpeakerId: null,
      speakingUserIds: [],
      rightPanelTab: 'participants',
      unreadChatCount: 0,
      callStartedAt: Date.now(),
      mediaError: null,
      remoteStreams: {},
      remotePeerMeta: {},
      roomMessages: [],
      dismissedRoomId: null,
    });

    // Bind browser tab unload cleanup
    this.bindUnloadCleanup();

    // Acquire local microphone (gracefully fallback to listen-only if blocked)
    await this.acquireLocalAudio(token);
    if (token !== this.sessionToken) return;

    this.startSpeakingMonitor();

    // Wire real Firebase WebRTC signaling + room chat when in Firebase mode
    if (isFirebase) {
      try {
        const store = useCallStore.getState();
        await joinRoomRtcPeer(roomId, {
          displayName,
          callMode: store.callMode === 'video' ? 'video' : 'voice',
          micEnabled: store.micEnabled,
          camEnabled: store.camEnabled,
          screenSharing: store.screenSharing,
        });
        if (token !== this.sessionToken) return;

        useCallStore.getState().setCallSession({
          connectionState: store.mediaError ? 'permission_denied' : 'connected',
        });

        this.unsubPeers = subscribeRoomRtcPeers(
          roomId,
          (peers) => {
            if (token !== this.sessionToken) return;
            this.handlePeersSnapshot(peers);
          },
          () => {
            // Permission / transient disconnect handled gracefully
          }
        );

        this.unsubSignals = subscribeIncomingRtcSignals(
          roomId,
          uid,
          (signal) => {
            if (token !== this.sessionToken) return;
            void this.handleIncomingSignal(signal);
          },
          () => {
            // Non-fatal signaling listener error
          }
        );

        this.unsubChat = subscribeRoomCallMessages(
          roomId,
          (messages) => {
            if (token !== this.sessionToken) return;
            useCallStore.getState().setRoomMessages(messages, uid);
          },
          () => {
            // Non-fatal room chat error
          }
        );
      } catch {
        if (token !== this.sessionToken) return;
        // Graceful fallback to local media mode if signaling rules/network unavailable
        useCallStore.getState().setCallSession({
          connectionState: 'local_preview',
        });
      }
    }

    if (initialMode === 'video' && token === this.sessionToken) {
      await this.setCamEnabled(true);
    }
  }

  public async switchToVideo(): Promise<void> {
    if (!this.roomId) return;
    useCallStore.getState().setCallSession({
      callMode: 'video',
      rightPanelTab: 'participants',
    });
    await this.syncPeerMetadata({ callMode: 'video' });
    // Attempt to enable local camera automatically on switching to video stage
    if (!this.localCamTrack && !useCallStore.getState().camEnabled) {
      await this.setCamEnabled(true);
    }
  }

  public async switchToVoice(): Promise<void> {
    if (!this.roomId) return;
    // Turn off camera & screen share when dropping back to floating voice bar
    if (this.localScreenTrack) {
      await this.stopScreenShare();
    }
    if (this.localCamTrack) {
      await this.setCamEnabled(false);
    }
    useCallStore.getState().setCallSession({
      callMode: 'voice',
      pinnedFeedId: null,
    });
    await this.syncPeerMetadata({
      callMode: 'voice',
      camEnabled: false,
      screenSharing: false,
    });
  }

  public async toggleMic(): Promise<void> {
    const current = useCallStore.getState().micEnabled;
    await this.setMicEnabled(!current);
  }

  public async setMicEnabled(enabled: boolean): Promise<void> {
    if (!this.roomId) return;

    if (enabled && (!this.localAudioTrack || this.localAudioTrack.readyState !== 'live')) {
      const ok = await this.acquireLocalAudio(this.sessionToken);
      if (!ok) return;
    }

    if (this.localAudioTrack) {
      this.localAudioTrack.enabled = enabled;
    }

    useCallStore.getState().setCallSession({ micEnabled: enabled });
    await this.syncPeerMetadata({ micEnabled: enabled });
  }

  public async toggleCamera(): Promise<void> {
    const current = useCallStore.getState().camEnabled;
    await this.setCamEnabled(!current);
  }

  public async setCamEnabled(enabled: boolean): Promise<void> {
    if (!this.roomId) return;
    const token = this.sessionToken;

    if (enabled) {
      if (!navigator.mediaDevices?.getUserMedia) {
        useCallStore.getState().setCallSession({
          camEnabled: false,
          mediaError: 'Camera access is not supported in this browser.',
        });
        return;
      }
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user',
          },
          audio: false,
        });
        if (token !== this.sessionToken) {
          videoStream.getTracks().forEach((t) => t.stop());
          return;
        }
        const track = videoStream.getVideoTracks()[0];
        if (!track) return;

        // Clean any old camera track
        this.localCamTrack?.stop();
        this.localCamTrack = track;
        track.onended = () => {
          if (this.localCamTrack === track) {
            this.localCamTrack = null;
            this.rebuildLocalStream();
            useCallStore.getState().setCallSession({ camEnabled: false });
            void this.updateOutboundVideoTrackForAllPeers();
            void this.syncPeerMetadata({ camEnabled: false });
          }
        };

        this.rebuildLocalStream();
        useCallStore.getState().setCallSession({
          camEnabled: true,
          mediaError: null,
        });
        await this.updateOutboundVideoTrackForAllPeers();
        await this.syncPeerMetadata({ camEnabled: true });
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        const msg =
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'Camera permission blocked — your avatar remains visible to the room.'
            : name === 'NotFoundError'
            ? 'No camera device detected — using portrait view.'
            : 'Unable to start camera right now.';
        useCallStore.getState().setCallSession({
          camEnabled: false,
          mediaError: msg,
        });
      }
    } else {
      if (this.localCamTrack) {
        this.localCamTrack.onended = null;
        this.localCamTrack.stop();
        this.localCamTrack = null;
      }
      this.rebuildLocalStream();
      useCallStore.getState().setCallSession({ camEnabled: false });
      await this.updateOutboundVideoTrackForAllPeers();
      await this.syncPeerMetadata({ camEnabled: false });
    }
  }

  public async toggleScreenShare(): Promise<void> {
    if (useCallStore.getState().screenSharing) {
      await this.stopScreenShare();
    } else {
      await this.startScreenShare();
    }
  }

  public async startScreenShare(): Promise<void> {
    if (!this.roomId) return;
    const token = this.sessionToken;

    if (!navigator.mediaDevices?.getDisplayMedia) {
      useCallStore.getState().setCallSession({
        mediaError: 'Screen sharing is not supported in this browser.',
      });
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });

      if (token !== this.sessionToken) {
        displayStream.getTracks().forEach((t) => t.stop());
        return;
      }

      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      this.localScreenTrack?.stop();
      this.localScreenTrack = screenTrack;

      screenTrack.onended = () => {
        if (this.localScreenTrack === screenTrack) {
          void this.stopScreenShare();
        }
      };

      const prevMode = useCallStore.getState().callMode;
      useCallStore.getState().setCallSession({
        callMode: 'video',
        screenSharing: true,
        localScreenStream: new MediaStream([screenTrack]),
        mediaError: null,
      });

      await this.updateOutboundVideoTrackForAllPeers();
      await this.syncPeerMetadata({
        callMode: 'video',
        screenSharing: true,
      });

      if (prevMode !== 'video') {
        useCallStore.getState().setCallSession({ pinnedFeedId: null });
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      // User dismissing the browser picker is not an error
      if (name === 'AbortError' || name === 'NotAllowedError') {
        return;
      }
      useCallStore.getState().setCallSession({
        mediaError: 'Could not start screen sharing.',
      });
    }
  }

  public async stopScreenShare(): Promise<void> {
    if (this.localScreenTrack) {
      this.localScreenTrack.onended = null;
      this.localScreenTrack.stop();
      this.localScreenTrack = null;
    }
    const currentPinned = useCallStore.getState().pinnedFeedId;
    useCallStore.getState().setCallSession({
      screenSharing: false,
      localScreenStream: null,
      pinnedFeedId: currentPinned === 'screen:local' ? null : currentPinned,
    });
    await this.updateOutboundVideoTrackForAllPeers();
    await this.syncPeerMetadata({ screenSharing: false });
  }

  public async retryMediaPermissions(): Promise<void> {
    if (!this.roomId) return;
    useCallStore.getState().setCallSession({ mediaError: null });
    const audioOk = await this.acquireLocalAudio(this.sessionToken);
    if (audioOk) {
      useCallStore.getState().setCallSession({
        micEnabled: true,
        connectionState: this.isFirebase ? 'connected' : 'local_preview',
      });
      await this.syncPeerMetadata({ micEnabled: true });
    }
    if (useCallStore.getState().callMode === 'video') {
      await this.setCamEnabled(true);
    }
  }

  public async sendChatMessage(
    text: string,
    sender: { uid: string; displayName: string }
  ): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed || !this.roomId) return;

    if (this.isFirebase) {
      try {
        await sendRoomCallMessage(this.roomId, {
          senderName: sender.displayName,
          text: trimmed,
        });
        return;
      } catch {
        // Fall back to local display if Firestore write fails
      }
    }

    useCallStore.getState().appendLocalRoomMessage({
      id: makeLocalId('callmsg'),
      senderId: sender.uid,
      senderName: sender.displayName,
      text: trimmed,
      createdAt: Date.now(),
    });
  }

  public async leaveRoomCall(markDismissed = false): Promise<void> {
    const prevRoomId = this.roomId;
    const prevUid = this.selfUid;
    const wasFirebase = this.isFirebase;

    this.sessionToken++;
    this.roomId = null;
    this.selfUid = null;
    this.isFirebase = false;

    this.unbindUnloadCleanup();
    this.stopSpeakingMonitor();

    this.unsubPeers?.();
    this.unsubPeers = null;
    this.unsubSignals?.();
    this.unsubSignals = null;
    this.unsubChat?.();
    this.unsubChat = null;

    this.peers.forEach((entry) => {
      try {
        entry.pc.onicecandidate = null;
        entry.pc.ontrack = null;
        entry.pc.onnegotiationneeded = null;
        entry.pc.close();
      } catch {
        // ignore close errors
      }
    });
    this.peers.clear();

    if (this.localAudioTrack) {
      this.localAudioTrack.onended = null;
      this.localAudioTrack.stop();
      this.localAudioTrack = null;
    }
    if (this.localCamTrack) {
      this.localCamTrack.onended = null;
      this.localCamTrack.stop();
      this.localCamTrack = null;
    }
    if (this.localScreenTrack) {
      this.localScreenTrack.onended = null;
      this.localScreenTrack.stop();
      this.localScreenTrack = null;
    }

    useCallStore.getState().resetCallState(markDismissed ? prevRoomId : null);

    if (wasFirebase && prevRoomId && prevUid) {
      await leaveRoomRtcPeer(prevRoomId, prevUid);
    }
  }

  // =========================================================================
  // PRIVATE: MEDIA ACQUISITION & STREAM ASSEMBLY
  // =========================================================================

  private async acquireLocalAudio(token: number): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) {
      useCallStore.getState().setCallSession({
        micEnabled: false,
        connectionState: this.isFirebase ? 'permission_denied' : 'local_preview',
        mediaError: 'Microphone unavailable in this browser — listen-only mode active.',
      });
      return false;
    }

    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      if (token !== this.sessionToken) {
        audioStream.getTracks().forEach((t) => t.stop());
        return false;
      }

      const track = audioStream.getAudioTracks()[0];
      if (!track) return false;

      this.localAudioTrack?.stop();
      this.localAudioTrack = track;
      track.enabled = true;

      this.rebuildLocalStream();
      this.attachAudioAnalyser(this.selfUid ?? 'self', new MediaStream([track]));

      // Attach audio track to any already-established peer connections
      await this.updateOutboundAudioTrackForAllPeers();

      useCallStore.getState().setCallSession({
        micEnabled: true,
        mediaError: null,
        connectionState: this.isFirebase ? 'connected' : 'local_preview',
      });
      return true;
    } catch (err) {
      if (token !== this.sessionToken) return false;
      const name = err instanceof Error ? err.name : '';
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission blocked — connected in listen-only mode.'
          : name === 'NotFoundError'
          ? 'No microphone detected — connected in listen-only mode.'
          : 'Could not access microphone — listen-only mode active.';
      useCallStore.getState().setCallSession({
        micEnabled: false,
        connectionState: this.isFirebase ? 'permission_denied' : 'local_preview',
        mediaError: msg,
      });
      return false;
    }
  }

  private rebuildLocalStream(): void {
    const tracks: MediaStreamTrack[] = [];
    if (this.localAudioTrack && this.localAudioTrack.readyState === 'live') {
      tracks.push(this.localAudioTrack);
    }
    if (this.localCamTrack && this.localCamTrack.readyState === 'live') {
      tracks.push(this.localCamTrack);
    }
    useCallStore.getState().setCallSession({
      localStream: tracks.length > 0 ? new MediaStream(tracks) : null,
    });
  }

  private getOutboundVideoTrack(): MediaStreamTrack | null {
    if (this.localScreenTrack && this.localScreenTrack.readyState === 'live') {
      return this.localScreenTrack;
    }
    if (this.localCamTrack && this.localCamTrack.readyState === 'live') {
      return this.localCamTrack;
    }
    return null;
  }

  private async updateOutboundAudioTrackForAllPeers(): Promise<void> {
    const audioTrack =
      this.localAudioTrack && this.localAudioTrack.readyState === 'live'
        ? this.localAudioTrack
        : null;
    const outboundStream = new MediaStream(audioTrack ? [audioTrack] : []);
    for (const entry of this.peers.values()) {
      try {
        if (entry.audioSender) {
          await entry.audioSender.replaceTrack(audioTrack);
        } else if (audioTrack) {
          entry.audioSender = entry.pc.addTrack(audioTrack, outboundStream);
        }
      } catch {
        // Ignore transient closed-peer errors
      }
    }
  }

  private async updateOutboundVideoTrackForAllPeers(): Promise<void> {
    const videoTrack = this.getOutboundVideoTrack();
    const outboundStream = new MediaStream(videoTrack ? [videoTrack] : []);
    for (const entry of this.peers.values()) {
      try {
        if (entry.videoSender) {
          await entry.videoSender.replaceTrack(videoTrack);
        } else if (videoTrack) {
          entry.videoSender = entry.pc.addTrack(videoTrack, outboundStream);
        }
      } catch {
        // Ignore transient closed-peer errors
      }
    }
  }

  private async syncPeerMetadata(
    patch: Partial<{
      callMode: RoomCallMode;
      micEnabled: boolean;
      camEnabled: boolean;
      screenSharing: boolean;
    }>
  ): Promise<void> {
    if (!this.isFirebase || !this.roomId) return;
    try {
      await updateRoomRtcPeer(this.roomId, patch);
    } catch {
      // Non-fatal metadata update failure
    }
  }

  // =========================================================================
  // PRIVATE: WEBRTC PEER MESH (PERFECT NEGOTIATION OVER FIRESTORE)
  // =========================================================================

  private handlePeersSnapshot(peers: RoomRtcPeerState[]): void {
    if (!this.selfUid || !this.roomId) return;

    useCallStore.getState().setRemotePeerMetaList(peers, this.selfUid);

    const activeRemoteUids = new Set(
      peers.filter((p) => p.uid !== this.selfUid).map((p) => p.uid)
    );

    // Tear down peers that left
    for (const [remoteUid, entry] of this.peers.entries()) {
      if (!activeRemoteUids.has(remoteUid)) {
        this.detachAudioAnalyser(remoteUid);
        try {
          entry.pc.close();
        } catch {
          // ignore
        }
        this.peers.delete(remoteUid);
        useCallStore.getState().setRemoteStream(remoteUid, null);
      }
    }

    // Create peer connections for newly discovered remote peers
    for (const remoteUid of activeRemoteUids) {
      if (!this.peers.has(remoteUid)) {
        const entry = this.createPeerConnection(remoteUid);
        // Lexicographically smaller UID initiates initial offer even if both peers are listen-only
        if (this.selfUid < remoteUid) {
          void this.initiateOffer(entry);
        }
      }
    }
  }

  private createPeerConnection(remoteUid: string): PeerConnectionEntry {
    const pc = new RTCPeerConnection(RTC_CONFIGURATION);
    const polite = (this.selfUid ?? '') > remoteUid;
    const remoteStream = new MediaStream();

    const entry: PeerConnectionEntry = {
      remoteUid,
      pc,
      polite,
      makingOffer: false,
      ignoreOffer: false,
      pendingIce: [],
      remoteStream,
      audioSender: null,
      videoSender: null,
    };

    // Attach current local audio & video tracks
    const outboundStream = new MediaStream();
    if (this.localAudioTrack && this.localAudioTrack.readyState === 'live') {
      outboundStream.addTrack(this.localAudioTrack);
      entry.audioSender = pc.addTrack(this.localAudioTrack, outboundStream);
    }
    const outboundVideo = this.getOutboundVideoTrack();
    if (outboundVideo) {
      outboundStream.addTrack(outboundVideo);
      entry.videoSender = pc.addTrack(outboundVideo, outboundStream);
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate || !this.roomId) return;
      void sendRoomRtcSignal(this.roomId, {
        toUid: remoteUid,
        kind: 'ice',
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex,
      }).catch(() => {});
    };

    pc.ontrack = (event) => {
      const track = event.track;
      const existing = entry.remoteStream
        .getTracks()
        .find((t) => t.id === track.id);
      if (!existing) {
        entry.remoteStream.addTrack(track);
      }
      // Emit a fresh MediaStream reference so React video/audio elements update reliably
      const cloned = new MediaStream(entry.remoteStream.getTracks());
      useCallStore.getState().setRemoteStream(remoteUid, cloned);

      if (track.kind === 'audio') {
        this.attachAudioAnalyser(remoteUid, new MediaStream([track]));
      }

      track.onended = () => {
        entry.remoteStream.removeTrack(track);
        const remaining = entry.remoteStream.getTracks();
        useCallStore
          .getState()
          .setRemoteStream(remoteUid, remaining.length > 0 ? new MediaStream(remaining) : null);
      };
    };

    pc.onnegotiationneeded = () => {
      void this.initiateOffer(entry);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // ignore
        }
      }
    };

    this.peers.set(remoteUid, entry);
    return entry;
  }

  private async initiateOffer(entry: PeerConnectionEntry): Promise<void> {
    if (!this.roomId || entry.makingOffer) return;
    try {
      entry.makingOffer = true;
      const offer = await entry.pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      if (entry.pc.signalingState !== 'stable') return;
      await entry.pc.setLocalDescription(offer);
      if (entry.pc.localDescription?.sdp && this.roomId) {
        await sendRoomRtcSignal(this.roomId, {
          toUid: entry.remoteUid,
          kind: 'offer',
          sdp: entry.pc.localDescription.sdp,
        });
      }
    } catch {
      // Glare or closed peer handled cleanly
    } finally {
      entry.makingOffer = false;
    }
  }

  private async handleIncomingSignal(signal: RoomRtcSignalPacket): Promise<void> {
    if (!this.roomId || !signal.fromUid || signal.fromUid === this.selfUid) return;

    const currentRoomId = this.roomId;
    // Delete signal after claiming so Firestore stays tidy and zero-cost
    void deleteRoomRtcSignal(currentRoomId, signal.id);

    let entry = this.peers.get(signal.fromUid);
    if (!entry) {
      entry = this.createPeerConnection(signal.fromUid);
    }

    try {
      if (signal.kind === 'offer' && signal.sdp) {
        const offerCollision =
          entry.makingOffer || entry.pc.signalingState !== 'stable';
        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) return;

        await entry.pc.setRemoteDescription({
          type: 'offer',
          sdp: signal.sdp,
        });
        await this.flushPendingIce(entry);

        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        if (entry.pc.localDescription?.sdp && this.roomId) {
          await sendRoomRtcSignal(this.roomId, {
            toUid: signal.fromUid,
            kind: 'answer',
            sdp: entry.pc.localDescription.sdp,
          });
        }
      } else if (signal.kind === 'answer' && signal.sdp) {
        if (entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription({
            type: 'answer',
            sdp: signal.sdp,
          });
          await this.flushPendingIce(entry);
        }
      } else if (signal.kind === 'ice' && signal.candidate !== undefined) {
        const iceInit: RTCIceCandidateInit = {
          candidate: signal.candidate,
          sdpMid: signal.sdpMid ?? null,
          sdpMLineIndex: signal.sdpMLineIndex ?? null,
        };
        if (entry.pc.remoteDescription) {
          try {
            await entry.pc.addIceCandidate(iceInit);
          } catch {
            if (!entry.ignoreOffer) {
              // Ignore benign ICE race
            }
          }
        } else {
          entry.pendingIce.push(iceInit);
        }
      }
    } catch {
      // Resilient signaling handling
    }
  }

  private async flushPendingIce(entry: PeerConnectionEntry): Promise<void> {
    const queued = entry.pendingIce.splice(0, entry.pendingIce.length);
    for (const ice of queued) {
      try {
        await entry.pc.addIceCandidate(ice);
      } catch {
        // Ignore stale ICE candidates
      }
    }
  }

  // =========================================================================
  // PRIVATE: REAL WEB AUDIO SPEAKING LEVEL DETECTION
  // =========================================================================

  private ensureAudioContext(): AudioContext | null {
    if (this.audioCtx) return this.audioCtx;
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtxCtor) return null;
    try {
      this.audioCtx = new AudioCtxCtor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private attachAudioAnalyser(userId: string, stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    this.detachAudioAnalyser(userId);
    try {
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      source.connect(analyser);
      const buffer = new ArrayBuffer(analyser.frequencyBinCount);
      this.analysers.set(userId, {
        source,
        analyser,
        data: new Uint8Array(buffer),
      });
    } catch {
      // Browser audio context restriction
    }
  }

  private detachAudioAnalyser(userId: string): void {
    const prev = this.analysers.get(userId);
    if (prev) {
      try {
        prev.source.disconnect();
      } catch {
        // ignore
      }
      this.analysers.delete(userId);
    }
  }

  private startSpeakingMonitor(): void {
    if (this.speakingIntervalId !== null) return;
    this.speakingIntervalId = window.setInterval(() => {
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }

      const speaking: string[] = [];
      let loudestUid: string | null = null;
      let loudestRms = 0.032;
      const micEnabled = useCallStore.getState().micEnabled;

      this.analysers.forEach((entry, uid) => {
        if (uid === this.selfUid && !micEnabled) return;
        entry.analyser.getByteTimeDomainData(entry.data);
        let sumSq = 0;
        for (let i = 0; i < entry.data.length; i++) {
          const norm = (entry.data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / entry.data.length);
        if (rms > 0.032) {
          speaking.push(uid);
          if (rms > loudestRms) {
            loudestRms = rms;
            loudestUid = uid;
          }
        }
      });

      useCallStore.getState().setSpeakingState(speaking, loudestUid);
    }, 180);
  }

  private stopSpeakingMonitor(): void {
    if (this.speakingIntervalId !== null) {
      window.clearInterval(this.speakingIntervalId);
      this.speakingIntervalId = null;
    }
    this.analysers.forEach((entry) => {
      try {
        entry.source.disconnect();
      } catch {
        // ignore
      }
    });
    this.analysers.clear();
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private bindUnloadCleanup(): void {
    if (this.unloadHandlerBound) return;
    this.unloadHandlerBound = () => {
      if (this.isFirebase && this.roomId && this.selfUid) {
        void leaveRoomRtcPeer(this.roomId, this.selfUid);
      }
    };
    window.addEventListener('beforeunload', this.unloadHandlerBound);
  }

  private unbindUnloadCleanup(): void {
    if (this.unloadHandlerBound) {
      window.removeEventListener('beforeunload', this.unloadHandlerBound);
      this.unloadHandlerBound = null;
    }
  }
}

export const roomRtcManager = new RoomRtcManager();
