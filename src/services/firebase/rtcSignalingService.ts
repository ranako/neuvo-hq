import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';

export type RoomCallMode = 'voice' | 'video';

export interface RoomRtcPeerState {
  uid: string;
  displayName: string;
  callMode: RoomCallMode;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
  joinedAt: number;
  updatedAt: number;
}

export interface RoomRtcSignalPacket {
  id: string;
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice';
  sdp?: string;
  candidate?: string;
  sdpMid?: string;
  sdpMLineIndex?: number;
  createdAt: number;
}

export interface RoomCallChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return Date.now();
}

export async function joinRoomRtcPeer(
  roomId: string,
  payload: {
    displayName: string;
    callMode: RoomCallMode;
    micEnabled: boolean;
    camEnabled: boolean;
    screenSharing: boolean;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `rooms/${roomId}/rtcPeers/${uid}`;
  const ref = doc(db, 'rooms', roomId, 'rtcPeers', uid);
  const safeName = payload.displayName.trim().slice(0, 100) || 'Member';
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        displayName: safeName,
        callMode: payload.callMode,
        micEnabled: payload.micEnabled,
        camEnabled: payload.camEnabled,
        screenSharing: payload.screenSharing,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        displayName: safeName,
        callMode: payload.callMode,
        micEnabled: payload.micEnabled,
        camEnabled: payload.camEnabled,
        screenSharing: payload.screenSharing,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateRoomRtcPeer(
  roomId: string,
  patch: Partial<{
    displayName: string;
    callMode: RoomCallMode;
    micEnabled: boolean;
    camEnabled: boolean;
    screenSharing: boolean;
  }>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `rooms/${roomId}/rtcPeers/${uid}`;
  const ref = doc(db, 'rooms', roomId, 'rtcPeers', uid);
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.displayName !== undefined) {
    cleanPatch.displayName = patch.displayName.trim().slice(0, 100) || 'Member';
  }
  if (patch.callMode !== undefined) cleanPatch.callMode = patch.callMode;
  if (patch.micEnabled !== undefined) cleanPatch.micEnabled = patch.micEnabled;
  if (patch.camEnabled !== undefined) cleanPatch.camEnabled = patch.camEnabled;
  if (patch.screenSharing !== undefined) cleanPatch.screenSharing = patch.screenSharing;

  try {
    await updateDoc(ref, cleanPatch);
  } catch (err) {
    // Ignore benign not-found during rapid leave races
    if (err instanceof Error && err.message.toLowerCase().includes('no document to update')) {
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function leaveRoomRtcPeer(roomId: string, uid?: string): Promise<void> {
  const targetUid = uid ?? auth.currentUser?.uid;
  if (!targetUid) return;
  const ref = doc(db, 'rooms', roomId, 'rtcPeers', targetUid);
  try {
    await deleteDoc(ref);
  } catch {
    // Cleanup errors during disconnect are non-fatal
  }
}

export function subscribeRoomRtcPeers(
  roomId: string,
  onPeers: (peers: RoomRtcPeerState[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'rooms', roomId, 'rtcPeers'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const peers: RoomRtcPeerState[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? 'Member'),
          callMode: data.callMode === 'video' ? 'video' : 'voice',
          micEnabled: Boolean(data.micEnabled),
          camEnabled: Boolean(data.camEnabled),
          screenSharing: Boolean(data.screenSharing),
          joinedAt: toMillis(data.joinedAt),
          updatedAt: toMillis(data.updatedAt),
        };
      });
      onPeers(peers);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function sendRoomRtcSignal(
  roomId: string,
  payload: {
    toUid: string;
    kind: 'offer' | 'answer' | 'ice';
    sdp?: string;
    candidate?: string;
    sdpMid?: string | null;
    sdpMLineIndex?: number | null;
  }
): Promise<void> {
  const fromUid = auth.currentUser?.uid;
  if (!fromUid || fromUid === payload.toUid) return;
  const path = `rooms/${roomId}/rtcSignals`;

  const docBody: Record<string, unknown> = {
    fromUid,
    toUid: payload.toUid,
    kind: payload.kind,
    createdAt: serverTimestamp(),
  };

  if (payload.sdp !== undefined) {
    docBody.sdp = payload.sdp.slice(0, 16000);
  }
  if (payload.candidate !== undefined) {
    docBody.candidate = payload.candidate.slice(0, 2048);
  }
  if (typeof payload.sdpMid === 'string' && payload.sdpMid.length > 0) {
    docBody.sdpMid = payload.sdpMid.slice(0, 64);
  }
  if (typeof payload.sdpMLineIndex === 'number' && payload.sdpMLineIndex >= 0 && payload.sdpMLineIndex <= 64) {
    docBody.sdpMLineIndex = payload.sdpMLineIndex;
  }

  try {
    await addDoc(collection(db, 'rooms', roomId, 'rtcSignals'), docBody);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeIncomingRtcSignals(
  roomId: string,
  myUid: string,
  onSignal: (signal: RoomRtcSignalPacket) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomId, 'rtcSignals'),
    where('toUid', '==', myUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const d = change.doc;
        const data = d.data();
        onSignal({
          id: d.id,
          fromUid: String(data.fromUid ?? ''),
          toUid: String(data.toUid ?? ''),
          kind:
            data.kind === 'offer' || data.kind === 'answer' ? data.kind : 'ice',
          sdp: typeof data.sdp === 'string' ? data.sdp : undefined,
          candidate: typeof data.candidate === 'string' ? data.candidate : undefined,
          sdpMid: typeof data.sdpMid === 'string' ? data.sdpMid : undefined,
          sdpMLineIndex:
            typeof data.sdpMLineIndex === 'number' ? data.sdpMLineIndex : undefined,
          createdAt: toMillis(data.createdAt),
        });
      });
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function deleteRoomRtcSignal(roomId: string, signalId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'rtcSignals', signalId));
  } catch {
    // Signal already deleted or expired
  }
}

export async function sendRoomCallMessage(
  roomId: string,
  payload: { senderName: string; text: string }
): Promise<void> {
  const senderId = auth.currentUser?.uid;
  const trimmed = payload.text.trim();
  if (!senderId || !trimmed) return;
  const path = `rooms/${roomId}/callChat`;
  try {
    await addDoc(collection(db, 'rooms', roomId, 'callChat'), {
      senderId,
      senderName: payload.senderName.trim().slice(0, 100) || 'Member',
      text: trimmed.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeRoomCallMessages(
  roomId: string,
  onMessages: (messages: RoomCallChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomId, 'callChat'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const messages: RoomCallChatMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          senderId: String(data.senderId ?? ''),
          senderName: String(data.senderName ?? 'Member'),
          text: String(data.text ?? ''),
          createdAt: toMillis(data.createdAt),
        };
      });
      onMessages(messages);
    },
    (err) => {
      onError?.(err);
    }
  );
}
