import {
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
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import {
  clampString,
  ProjectDiscussionDoc,
  ProjectDoc,
  ProjectStatus,
  sanitizeId,
} from './types';

export function subscribeProjectsForUser(
  uid: string,
  isAdminOrOwner: boolean,
  onData: (projects: ProjectDoc[]) => void
): () => void {
  const path = 'projects';
  const q = isAdminOrOwner
    ? query(collection(db, path), limit(50))
    : query(
        collection(db, path),
        where('memberIds', 'array-contains', sanitizeId(uid)),
        limit(50)
      );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProjectDoc, 'id'>),
        }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createProject(payload: {
  name: string;
  description?: string;
  departmentId: string;
  memberIds?: string[];
  status?: ProjectStatus;
  startDate?: string;
  deadline?: string;
}): Promise<string> {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) throw new Error('Authentication required.');

  const safeOwner = sanitizeId(ownerUid);
  const projectId = sanitizeId(`proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const members = Array.from(
    new Set([safeOwner, ...(payload.memberIds ?? []).map(sanitizeId)])
  ).slice(0, 100);
  const nowTs = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'projects', projectId), {
    name: clampString(payload.name, 120),
    description: clampString(payload.description || '', 1500),
    ownerId: safeOwner,
    memberIds: members,
    departmentId: sanitizeId(payload.departmentId),
    status: payload.status ?? 'active',
    startDate: clampString(payload.startDate || '', 32),
    deadline: clampString(payload.deadline || '', 32),
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  for (const mId of members.filter((id) => id !== safeOwner).slice(0, 15)) {
    const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: mId,
      type: 'project_invite',
      title: `Added to project: ${clampString(payload.name, 100)}`,
      message: clampString(payload.description || 'You were added to a Neuvo Haus project.', 240),
      referenceId: projectId,
      isRead: false,
      createdAt: nowTs,
    });
  }

  try {
    await batch.commit();
    return projectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${projectId}`);
  }
}

export async function updateProject(
  projectId: string,
  patch: Partial<{
    name: string;
    description: string;
    memberIds: string[];
    status: ProjectStatus;
    startDate: string;
    deadline: string;
  }>
): Promise<void> {
  const safeId = sanitizeId(projectId);
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) data.name = clampString(patch.name, 120);
  if (patch.description !== undefined) data.description = clampString(patch.description, 1500);
  if (patch.memberIds !== undefined) {
    data.memberIds = Array.from(new Set(patch.memberIds.map(sanitizeId))).slice(0, 100);
  }
  if (patch.status !== undefined) data.status = patch.status;
  if (patch.startDate !== undefined) data.startDate = clampString(patch.startDate, 32);
  if (patch.deadline !== undefined) data.deadline = clampString(patch.deadline, 32);

  try {
    await updateDoc(doc(db, 'projects', safeId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${safeId}`);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  const safeId = sanitizeId(projectId);
  try {
    await deleteDoc(doc(db, 'projects', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${safeId}`);
  }
}

export function subscribeProjectDiscussions(
  projectId: string,
  onData: (items: ProjectDiscussionDoc[]) => void
): () => void {
  const safeProjId = sanitizeId(projectId);
  const path = `projects/${safeProjId}/discussions`;
  const q = query(
    collection(db, 'projects', safeProjId, 'discussions'),
    orderBy('createdAt', 'asc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProjectDiscussionDoc, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function postProjectDiscussion(
  projectId: string,
  content: string
): Promise<string> {
  const authorUid = auth.currentUser?.uid;
  if (!authorUid) throw new Error('Authentication required.');

  const safeProjId = sanitizeId(projectId);
  const discId = sanitizeId(`disc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowTs = serverTimestamp();

  try {
    await setDoc(doc(db, 'projects', safeProjId, 'discussions', discId), {
      authorId: sanitizeId(authorUid),
      content: clampString(content, 2000),
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    return discId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `projects/${safeProjId}/discussions/${discId}`
    );
  }
}
