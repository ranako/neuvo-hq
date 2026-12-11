import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import { clampString, ConversationDoc, sanitizeId } from './types';

export function subscribeMyConversations(
  uid: string,
  onData: (conversations: ConversationDoc[]) => void
): () => void {
  const safeUid = sanitizeId(uid);
  const path = 'conversations';
  const q = query(
    collection(db, path),
    where('participantIds', 'array-contains', safeUid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConversationDoc, 'id'>),
        }))
        .sort((a, b) => {
          const at = a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
          const bt = b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
          return bt - at;
        });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createOrOpenDirectConversation(otherUid: string): Promise<string> {
  const myUid = auth.currentUser?.uid;
  if (!myUid) throw new Error('Authentication required.');

  const safeMe = sanitizeId(myUid);
  const safeOther = sanitizeId(otherUid);
  const sorted = [safeMe, safeOther].sort();
  const deterministicId = sanitizeId(`dm_${sorted[0].slice(0, 24)}_${sorted[1].slice(0, 24)}`);

  // Check existing conversations containing me first
  const path = 'conversations';
  try {
    const q = query(
      collection(db, path),
      where('participantIds', 'array-contains', safeMe),
      limit(50)
    );
    const snap = await getDocs(q);
    const existing = snap.docs.find((d) => {
      const data = d.data() as Omit<ConversationDoc, 'id'>;
      return (
        data.type === 'direct' &&
        data.participantIds.length === 2 &&
        data.participantIds.includes(safeOther)
      );
    });
    if (existing) return existing.id;

    const nowTs = serverTimestamp();
    await setDoc(doc(db, path, deterministicId), {
      type: 'direct',
      title: '',
      participantIds: sorted,
      lastMessage: '',
      lastMessageAt: nowTs,
      createdBy: safeMe,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    return deterministicId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${deterministicId}`);
  }
}

export async function createGroupConversation(payload: {
  title: string;
  participantIds: string[];
}): Promise<string> {
  const myUid = auth.currentUser?.uid;
  if (!myUid) throw new Error('Authentication required.');

  const safeMe = sanitizeId(myUid);
  const uniqueMembers = Array.from(
    new Set([safeMe, ...payload.participantIds.map(sanitizeId)])
  ).slice(0, 50);

  if (uniqueMembers.length < 2) {
    throw new Error('A group conversation requires at least 2 participants.');
  }

  const convId = sanitizeId(`grp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowTs = serverTimestamp();
  const path = `conversations/${convId}`;

  try {
    await setDoc(doc(db, 'conversations', convId), {
      type: 'group',
      title: clampString(payload.title, 120),
      participantIds: uniqueMembers,
      lastMessage: '',
      lastMessageAt: nowTs,
      createdBy: safeMe,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGroupConversation(
  conversationId: string,
  patch: { title?: string; participantIds?: string[] }
): Promise<void> {
  const safeId = sanitizeId(conversationId);
  const path = `conversations/${safeId}`;
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.title !== undefined) data.title = clampString(patch.title, 120);
  if (patch.participantIds !== undefined) {
    data.participantIds = Array.from(new Set(patch.participantIds.map(sanitizeId))).slice(0, 50);
  }

  try {
    await updateDoc(doc(db, 'conversations', safeId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export const TEAM_CONVERSATION_ID = 'team_neuvo_haus';

/**
 * Ensures the shared "Neuvo Haus Team" group chat exists and includes the signed-in admin.
 */
export async function ensureTeamConversationJoined(): Promise<string> {
  const myUid = auth.currentUser?.uid;
  if (!myUid) throw new Error('Authentication required.');
  const safeMe = sanitizeId(myUid);
  const convRef = doc(db, 'conversations', TEAM_CONVERSATION_ID);

  try {
    const snap = await getDoc(convRef);
    const nowTs = serverTimestamp();
    if (!snap.exists()) {
      const memberSet = new Set<string>([safeMe]);
      try {
        const dirSnap = await getDocs(query(collection(db, 'directory'), limit(50)));
        dirSnap.docs.forEach((d) => {
          const data = d.data();
          if (data.isActive !== false && typeof data.uid === 'string') {
            memberSet.add(sanitizeId(data.uid));
          }
        });
      } catch {
        // Fallback to self-only creation when directory is empty
      }

      await setDoc(convRef, {
        type: 'group',
        title: 'Neuvo Haus Team',
        participantIds: Array.from(memberSet).slice(0, 50),
        lastMessage: 'Welcome to the live Neuvo Haus team channel.',
        lastMessageAt: nowTs,
        createdBy: safeMe,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      return TEAM_CONVERSATION_ID;
    }
    const existing = snap.data() as Omit<ConversationDoc, 'id'>;
    if (!existing.participantIds.includes(safeMe)) {
      await updateDoc(convRef, {
        participantIds: arrayUnion(safeMe),
        updatedAt: nowTs,
      });
    }
    return TEAM_CONVERSATION_ID;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${TEAM_CONVERSATION_ID}`);
  }
}
