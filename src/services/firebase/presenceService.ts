import {
  onDisconnect,
  onValue,
  ref,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
  update as rtdbUpdate,
} from 'firebase/database';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  rtdb,
} from '../../firebase';
import {
  clampString,
  PresenceRecord,
  RealtimePresenceStatus,
  sanitizeId,
  tsToMillis,
  VirtualLocation,
} from './types';

export const PRESENCE_HEARTBEAT_MS = 20_000;
export const PRESENCE_STALE_MS = 45_000;

let activePresenceState: {
  status: RealtimePresenceStatus;
  location: VirtualLocation;
  roomId: string | null;
} = {
  status: 'available',
  location: 'personal_cabin',
  roomId: null,
};

export function isRealtimeDbConfigured(): boolean {
  return rtdb !== null;
}

/**
 * Determines whether a colleague's presence record represents an actively online session.
 * Automatically treats stale heartbeats (>45s old) as offline so crashed tabs never stay "Online".
 */
export function isPresenceRecordOnline(
  record: PresenceRecord | undefined,
  now = Date.now()
): boolean {
  if (!record) return false;
  if (record.status === 'offline' || record.connectionState === 'offline') return false;
  if (rtdb && record.connectionState === 'online') return true;
  if (!record.lastChanged) return false;
  return now - record.lastChanged <= PRESENCE_STALE_MS;
}

async function writeFirestorePresenceHeartbeat(
  safeUid: string,
  state: {
    status: RealtimePresenceStatus;
    location: VirtualLocation;
    roomId: string | null;
  }
): Promise<void> {
  await setDoc(doc(db, 'presenceFallback', safeUid), {
    uid: safeUid,
    status: state.status,
    location: state.location,
    roomId: state.roomId ? sanitizeId(state.roomId) : null,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Marks the current user offline immediately (called on logout and tab unload).
 */
export async function markPresenceOfflineNow(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeUid = sanitizeId(uid);

  activePresenceState = {
    ...activePresenceState,
    status: 'offline',
    roomId: null,
  };

  if (rtdb) {
    try {
      await rtdbUpdate(ref(rtdb, `presence/${safeUid}`), {
        uid: safeUid,
        status: 'offline',
        roomId: '',
        connectionState: 'offline',
        lastChanged: rtdbServerTimestamp(),
      });
    } catch {
      // ignore disconnect errors
    }
  }

  try {
    await writeFirestorePresenceHeartbeat(safeUid, activePresenceState);
  } catch {
    // ignore disconnect errors
  }
}

/**
 * Starts real-time presence tracking + 20-second heartbeat for the authenticated admin.
 * Writes to Firestore `presenceFallback/{uid}` (authoritative for Firestore Security Rules)
 * and mirrors to RTDB `.info/connected` + `onDisconnect` when configured.
 */
export function startPresenceTracking(options?: {
  initialStatus?: RealtimePresenceStatus;
  initialLocation?: VirtualLocation;
  roomId?: string | null;
}): () => void {
  const uid = auth.currentUser?.uid;
  if (!uid) return () => {};
  const safeUid = sanitizeId(uid);

  activePresenceState = {
    status: options?.initialStatus ?? 'available',
    location: options?.initialLocation ?? 'personal_cabin',
    roomId: options?.roomId ? sanitizeId(options.roomId) : null,
  };

  const pushHeartbeat = () => {
    if (!auth.currentUser || auth.currentUser.uid !== uid) return;
    if (activePresenceState.status === 'offline') return;
    void writeFirestorePresenceHeartbeat(safeUid, activePresenceState).catch(() => {});
  };

  // Immediate online publish
  pushHeartbeat();

  // Keep presence alive every 20s so other connected screens & Firestore rules know user is live
  const heartbeatId = window.setInterval(pushHeartbeat, PRESENCE_HEARTBEAT_MS);

  // Refresh immediately when tab regains visibility
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      pushHeartbeat();
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  // Best-effort instant offline transition on tab close
  const handlePageHide = () => {
    void markPresenceOfflineNow();
  };
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('beforeunload', handlePageHide);

  let unsubRtdb: (() => void) | null = null;
  if (rtdb) {
    const userPresenceRef = ref(rtdb, `presence/${safeUid}`);
    const connectedRef = ref(rtdb, '.info/connected');

    unsubRtdb = onValue(connectedRef, (snap) => {
      if (snap.val() !== true) return;
      void onDisconnect(userPresenceRef)
        .set({
          uid: safeUid,
          status: 'offline',
          location: activePresenceState.location,
          roomId: '',
          connectionState: 'offline',
          lastChanged: rtdbServerTimestamp(),
        })
        .then(() =>
          rtdbSet(userPresenceRef, {
            uid: safeUid,
            status: activePresenceState.status,
            location: activePresenceState.location,
            roomId: activePresenceState.roomId ?? '',
            connectionState: 'online',
            lastChanged: rtdbServerTimestamp(),
          })
        );
    });
  }

  return () => {
    window.clearInterval(heartbeatId);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('beforeunload', handlePageHide);
    unsubRtdb?.();
  };
}

export async function updateMyPresence(payload: {
  status: RealtimePresenceStatus;
  location?: VirtualLocation;
  roomId?: string | null;
  activity?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const safeUid = sanitizeId(uid);

  activePresenceState = {
    status: payload.status,
    location: payload.location ?? activePresenceState.location,
    roomId: payload.roomId !== undefined ? payload.roomId : activePresenceState.roomId,
  };

  if (rtdb) {
    const userPresenceRef = ref(rtdb, `presence/${safeUid}`);
    const patch: Record<string, unknown> = {
      uid: safeUid,
      status: activePresenceState.status,
      location: activePresenceState.location,
      connectionState: activePresenceState.status === 'offline' ? 'offline' : 'online',
      lastChanged: rtdbServerTimestamp(),
    };
    if (payload.roomId !== undefined) {
      patch.roomId = payload.roomId ? sanitizeId(payload.roomId) : '';
    }
    if (payload.activity !== undefined) {
      patch.activity = clampString(payload.activity, 140);
    }
    await rtdbUpdate(userPresenceRef, patch);
  }

  const path = `presenceFallback/${safeUid}`;
  try {
    await writeFirestorePresenceHeartbeat(safeUid, activePresenceState);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAllPresence(
  onData: (records: Record<string, PresenceRecord>) => void
): () => void {
  if (rtdb) {
    const presenceRef = ref(rtdb, 'presence');
    return onValue(presenceRef, (snapshot) => {
      const val = (snapshot.val() as Record<string, PresenceRecord> | null) ?? {};
      onData(val);
    });
  }

  const path = 'presenceFallback';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, PresenceRecord> = {};
      snap.docs.forEach((d) => {
        const raw = d.data();
        map[d.id] = {
          uid: raw.uid,
          status: raw.status,
          location: raw.location,
          roomId: raw.roomId ?? null,
          lastChanged: tsToMillis(raw.updatedAt),
        };
      });
      onData(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
