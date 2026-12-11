import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import {
  AnnouncementDoc,
  AnnouncementPriority,
  clampString,
  KnowledgeArticleDoc,
  sanitizeId,
} from './types';

export function subscribeAnnouncements(
  onData: (items: AnnouncementDoc[]) => void
): () => void {
  const path = 'announcements';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AnnouncementDoc, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function publishAnnouncement(payload: {
  title: string;
  content: string;
  priority: AnnouncementPriority;
  notifyMemberIds?: string[];
}): Promise<string> {
  const authorUid = auth.currentUser?.uid;
  if (!authorUid) throw new Error('Authentication required.');

  const safeAuthor = sanitizeId(authorUid);
  const annId = sanitizeId(`ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowTs = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'announcements', annId), {
    title: clampString(payload.title, 160),
    content: clampString(payload.content, 4000),
    authorId: safeAuthor,
    priority: payload.priority,
    readByIds: [safeAuthor],
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  for (const rId of (payload.notifyMemberIds ?? []).filter((id) => id !== safeAuthor).slice(0, 25)) {
    const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: sanitizeId(rId),
      type: 'announcement',
      title: `Announcement: ${clampString(payload.title, 120)}`,
      message: clampString(payload.content, 240),
      referenceId: annId,
      isRead: false,
      createdAt: nowTs,
    });
  }

  try {
    await batch.commit();
    return annId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${annId}`);
  }
}

export async function updateAnnouncement(
  announcementId: string,
  patch: Partial<{ title: string; content: string; priority: AnnouncementPriority }>
): Promise<void> {
  const safeId = sanitizeId(announcementId);
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.title !== undefined) data.title = clampString(patch.title, 160);
  if (patch.content !== undefined) data.content = clampString(patch.content, 4000);
  if (patch.priority !== undefined) data.priority = patch.priority;

  try {
    await updateDoc(doc(db, 'announcements', safeId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${safeId}`);
  }
}

export async function markAnnouncementRead(announcementId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeId = sanitizeId(announcementId);
  try {
    await updateDoc(doc(db, 'announcements', safeId), {
      readByIds: arrayUnion(sanitizeId(uid)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${safeId}`);
  }
}

export async function deleteAnnouncement(announcementId: string): Promise<void> {
  const safeId = sanitizeId(announcementId);
  try {
    await deleteDoc(doc(db, 'announcements', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${safeId}`);
  }
}

// ============================================================================
// KNOWLEDGE HUB ARTICLES
// ============================================================================

export function subscribeKnowledgeArticles(
  onData: (items: KnowledgeArticleDoc[]) => void
): () => void {
  const path = 'knowledgeArticles';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<KnowledgeArticleDoc, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createKnowledgeArticle(payload: {
  title: string;
  category: string;
  content: string;
  departmentId?: string | null;
}): Promise<string> {
  const authorUid = auth.currentUser?.uid;
  if (!authorUid) throw new Error('Authentication required.');

  const articleId = sanitizeId(`kb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowTs = serverTimestamp();
  try {
    await setDoc(doc(db, 'knowledgeArticles', articleId), {
      title: clampString(payload.title, 160),
      category: clampString(payload.category || 'Studio Guide', 64),
      content: clampString(payload.content, 8000),
      authorId: sanitizeId(authorUid),
      departmentId: payload.departmentId ? sanitizeId(payload.departmentId) : null,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    return articleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `knowledgeArticles/${articleId}`);
  }
}
