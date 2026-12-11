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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  BackendNotificationType,
  clampString,
  NotificationDoc,
  sanitizeId,
} from './types';

export function subscribeMyNotifications(
  uid: string,
  onData: (notifications: NotificationDoc[]) => void
): () => void {
  const safeUid = sanitizeId(uid);
  const path = 'notifications';
  const q = query(
    collection(db, path),
    where('recipientId', '==', safeUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationDoc, 'id'>),
        }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createNotification(payload: {
  recipientId: string;
  type: BackendNotificationType;
  title: string;
  message: string;
  referenceId?: string | null;
}): Promise<string> {
  const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      recipientId: sanitizeId(payload.recipientId),
      type: payload.type,
      title: clampString(payload.title, 160),
      message: clampString(payload.message, 600),
      referenceId: payload.referenceId ? sanitizeId(payload.referenceId) : null,
      isRead: false,
      createdAt: serverTimestamp(),
    });
    return notifId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const safeId = sanitizeId(notificationId);
  try {
    await updateDoc(doc(db, 'notifications', safeId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${safeId}`);
  }
}

export async function markAllNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  const batch = writeBatch(db);
  notificationIds.slice(0, 50).forEach((id) => {
    batch.update(doc(db, 'notifications', sanitizeId(id)), { isRead: true });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}
