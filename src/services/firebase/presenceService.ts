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

export function isRealtimeDbConfigured(): boolean {
  return rtdb !== null;
}

/**
 * Starts connection monitoring for the authenticated employee.
 * Uses Firebase Realtime Database (`.info/connected` + `onDisconnect`) when configured,
 * and falls back gracefully to Firestore `presenceFallback/{uid}` if RTDB is not yet enabled.
 */
export function startPresenceTracking(options?: {
  initialStatus?: RealtimePresenceStatus;
  initialLocation?: VirtualLocation;
  roomId?: string | null;
}): () => void {
  const uid = auth.currentUser?.uid;
  if (!uid) return () => {};
  const safeUid = sanitizeId(uid);
  const status = options?.initialStatus ?? 'available';
  const location = options?.initialLocation ?? 'personal_cabin';
  const roomId = options?.roomId ? sanitizeId(options.roomId) : '';

  if (rtdb) {
    const userPresenceRef = ref(rtdb, `presence/${safeUid}`);
    const connectedRef = ref(rtdb, '.info/connected');

    const unsub = onValue(connectedRef, (snap) => {
      if (snap.val() !== true) return;
      void onDisconnect(userPresenceRef)
        .set({
          uid: safeUid,
          status: 'offline',
          location,
          roomId,
          connectionState: 'offline',
          lastChanged: rtdbServerTimestamp(),
        })
        .then(() =>
          rtdbSet(userPresenceRef, {
            uid: safeUid,
            status,
            location,
            roomId,
            connectionState: 'online',
            lastChanged: rtdbServerTimestamp(),
          })
        );
    });

    return () => {
      unsub();
    };
  }

  // Fallback: write initial presence once to Firestore presenceFallback (no polling)
  void setDoc(
    doc(db, 'presenceFallback', safeUid),
    {
      uid: safeUid,
      status,
      location,
      roomId: roomId || null,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch((error) => {
    console.warn('Presence fallback init error:', error);
  });

  const handleBeforeUnload = () => {
    // Best-effort offline update; real reliable disconnect requires RTDB onDisconnect
  };
  window.addEventListener('beforeunload', handleBeforeUnload);
  return () => {
    window.removeEventListener('beforeunload', handleBeforeUnload);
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

  if (rtdb) {
    const userPresenceRef = ref(rtdb, `presence/${safeUid}`);
    const patch: Record<string, unknown> = {
      uid: safeUid,
      status: payload.status,
      location: payload.location ?? 'personal_cabin',
      connectionState: payload.status === 'offline' ? 'offline' : 'online',
      lastChanged: rtdbServerTimestamp(),
    };
    if (payload.roomId !== undefined) {
      patch.roomId = payload.roomId ? sanitizeId(payload.roomId) : '';
    }
    if (payload.activity !== undefined) {
      patch.activity = clampString(payload.activity, 140);
    }
    await rtdbUpdate(userPresenceRef, patch);
    return;
  }

  const path = `presenceFallback/${safeUid}`;
  try {
    await setDoc(doc(db, 'presenceFallback', safeUid), {
      uid: safeUid,
      status: payload.status,
      location: payload.location ?? 'personal_cabin',
      roomId: payload.roomId ? sanitizeId(payload.roomId) : null,
      updatedAt: serverTimestamp(),
    });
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
