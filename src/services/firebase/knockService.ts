import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  arrayUnion,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import { clampString, KnockDoc, sanitizeId } from './types';

const KNOCK_TTL_MS = 30_000;

export function subscribeMyKnocks(
  uid: string,
  onData: (knocks: KnockDoc[]) => void
): () => void {
  const safeUid = sanitizeId(uid);
  const path = 'knocks';
  let incomingList: KnockDoc[] = [];
  let outgoingList: KnockDoc[] = [];

  const emit = () => {
    const byId = new Map<string, KnockDoc>();
    [...incomingList, ...outgoingList].forEach((k) => byId.set(k.id, k));
    const sorted = Array.from(byId.values()).sort(
      (a, b) => (b.expiresAt ?? 0) - (a.expiresAt ?? 0)
    );
    onData(sorted);
  };

  const qIn = query(collection(db, path), where('receiverId', '==', safeUid), limit(25));
  const qOut = query(collection(db, path), where('senderId', '==', safeUid), limit(25));

  const unsubIn = onSnapshot(
    qIn,
    (snap) => {
      incomingList = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<KnockDoc, 'id'>),
      }));
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );

  const unsubOut = onSnapshot(
    qOut,
    (snap) => {
      outgoingList = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<KnockDoc, 'id'>),
      }));
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );

  return () => {
    unsubIn();
    unsubOut();
  };
}

export async function sendKnockRequest(payload: {
  receiverId: string;
  roomId: string;
  roomName: string;
  senderName: string;
  message?: string;
}): Promise<string> {
  const senderUid = auth.currentUser?.uid;
  if (!senderUid) throw new Error('Authentication required.');

  const knockId = sanitizeId(`knock_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowTs = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'knocks', knockId), {
    senderId: sanitizeId(senderUid),
    receiverId: sanitizeId(payload.receiverId),
    roomId: sanitizeId(payload.roomId),
    message: clampString(payload.message || '', 240),
    status: 'pending',
    createdAt: nowTs,
    expiresAt: Date.now() + KNOCK_TTL_MS,
    updatedAt: nowTs,
  });

  batch.set(doc(db, 'notifications', notifId), {
    recipientId: sanitizeId(payload.receiverId),
    type: 'knock_request',
    title: `${clampString(payload.senderName, 80)} is knocking at ${clampString(payload.roomName, 60)}`,
    message: clampString(
      payload.message || 'Tap Accept to swing your cabin door open or Decline quietly.',
      600
    ),
    referenceId: knockId,
    isRead: false,
    createdAt: nowTs,
  });

  try {
    await batch.commit();
    return knockId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `knocks/${knockId}`);
  }
}

export async function respondToKnock(payload: {
  knockId: string;
  roomId: string;
  senderId: string;
  roomName: string;
  responderName: string;
  decision: 'accepted' | 'rejected';
}): Promise<void> {
  const safeKnockId = sanitizeId(payload.knockId);
  const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowTs = serverTimestamp();

  const batch = writeBatch(db);
  batch.update(doc(db, 'knocks', safeKnockId), {
    status: payload.decision,
    updatedAt: nowTs,
  });

  if (payload.decision === 'accepted') {
    batch.update(doc(db, 'rooms', sanitizeId(payload.roomId)), {
      occupantIds: arrayUnion(sanitizeId(payload.senderId)),
      updatedAt: nowTs,
    });
  }

  batch.set(doc(db, 'notifications', notifId), {
    recipientId: sanitizeId(payload.senderId),
    type: payload.decision === 'accepted' ? 'knock_accepted' : 'knock_rejected',
    title:
      payload.decision === 'accepted'
        ? `${clampString(payload.responderName, 80)} opened the door`
        : `${clampString(payload.responderName, 80)} declined your knock`,
    message:
      payload.decision === 'accepted'
        ? `You may now step into ${clampString(payload.roomName, 80)}.`
        : `They are currently unavailable in ${clampString(payload.roomName, 80)}.`,
    referenceId: safeKnockId,
    isRead: false,
    createdAt: nowTs,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `knocks/${safeKnockId}`);
  }
}

export async function cancelKnockRequest(knockId: string): Promise<void> {
  const safeId = sanitizeId(knockId);
  try {
    await updateDoc(doc(db, 'knocks', safeId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `knocks/${safeId}`);
  }
}

export async function markKnockExpired(knockId: string): Promise<void> {
  const safeId = sanitizeId(knockId);
  try {
    await updateDoc(doc(db, 'knocks', safeId), {
      status: 'expired',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `knocks/${safeId}`);
  }
}

// Re-export setDoc helper unused warning prevention
export { setDoc };
