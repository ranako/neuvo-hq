import {
  collection,
  doc,
  DocumentSnapshot,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import { clampString, MessageDoc, sanitizeId } from './types';

const PAGE_SIZE = 30;

export function subscribeRecentMessages(
  conversationId: string,
  onData: (messages: MessageDoc[], oldestDoc: DocumentSnapshot | null) => void
): () => void {
  const safeConvId = sanitizeId(conversationId);
  const path = `conversations/${safeConvId}/messages`;
  const q = query(
    collection(db, 'conversations', safeConvId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(PAGE_SIZE)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MessageDoc, 'id'>),
        }))
        .reverse();
      const oldest = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onData(list, oldest);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function loadOlderMessages(
  conversationId: string,
  cursor: DocumentSnapshot
): Promise<{ messages: MessageDoc[]; nextCursor: DocumentSnapshot | null }> {
  const safeConvId = sanitizeId(conversationId);
  const path = `conversations/${safeConvId}/messages`;
  try {
    const q = query(
      collection(db, 'conversations', safeConvId, 'messages'),
      orderBy('createdAt', 'desc'),
      startAfter(cursor),
      limit(PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const messages = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MessageDoc, 'id'>),
      }))
      .reverse();
    const nextCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return { messages, nextCursor };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendMessage(payload: {
  conversationId: string;
  content: string;
  recipientIds?: string[];
  senderName?: string;
}): Promise<string> {
  const senderUid = auth.currentUser?.uid;
  if (!senderUid) throw new Error('Authentication required.');

  const cleanContent = clampString(payload.content, 4000);
  if (!cleanContent) throw new Error('Message cannot be empty.');

  const safeConvId = sanitizeId(payload.conversationId);
  const msgId = sanitizeId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowTs = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'conversations', safeConvId, 'messages', msgId), {
    senderId: sanitizeId(senderUid),
    content: cleanContent,
    messageType: 'text',
    createdAt: nowTs,
    editedAt: null,
    isDeleted: false,
  });

  batch.update(doc(db, 'conversations', safeConvId), {
    lastMessage: cleanContent.slice(0, 500),
    lastMessageAt: nowTs,
    updatedAt: nowTs,
  });

  // Optional notification to other participants (capped to keep batch tiny)
  const recipients = (payload.recipientIds ?? [])
    .filter((id) => id !== senderUid)
    .slice(0, 10);
  for (const rId of recipients) {
    const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: sanitizeId(rId),
      type: 'new_message',
      title: `New message from ${clampString(payload.senderName || 'Colleague', 80)}`,
      message: cleanContent.slice(0, 200),
      referenceId: safeConvId,
      isRead: false,
      createdAt: nowTs,
    });
  }

  try {
    await batch.commit();
    return msgId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `conversations/${safeConvId}/messages/${msgId}`
    );
  }
}

export async function editMessage(
  conversationId: string,
  messageId: string,
  newContent: string
): Promise<void> {
  const safeConvId = sanitizeId(conversationId);
  const safeMsgId = sanitizeId(messageId);
  const cleanContent = clampString(newContent, 4000);
  if (!cleanContent) throw new Error('Edited message cannot be empty.');

  try {
    await updateDoc(doc(db, 'conversations', safeConvId, 'messages', safeMsgId), {
      content: cleanContent,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `conversations/${safeConvId}/messages/${safeMsgId}`
    );
  }
}

export async function softDeleteMessage(
  conversationId: string,
  messageId: string
): Promise<void> {
  const safeConvId = sanitizeId(conversationId);
  const safeMsgId = sanitizeId(messageId);
  try {
    await updateDoc(doc(db, 'conversations', safeConvId, 'messages', safeMsgId), {
      content: '[Message deleted]',
      isDeleted: true,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `conversations/${safeConvId}/messages/${safeMsgId}`
    );
  }
}
