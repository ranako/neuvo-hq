import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import {
  clampString,
  sanitizeId,
  TaskDoc,
  TaskPriority,
  TaskStatus,
} from './types';

export function subscribeProjectTasks(
  projectId: string,
  onData: (tasks: TaskDoc[]) => void
): () => void {
  const safeProjId = sanitizeId(projectId);
  const path = `projects/${safeProjId}/tasks`;
  const q = query(
    collection(db, 'projects', safeProjId, 'tasks'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TaskDoc, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createTask(payload: {
  projectId: string;
  projectName?: string;
  title: string;
  description?: string;
  assignedTo?: string | null;
  priority: TaskPriority;
  dueDate?: string;
}): Promise<string> {
  const assignerUid = auth.currentUser?.uid;
  if (!assignerUid) throw new Error('Authentication required.');

  const safeProjId = sanitizeId(payload.projectId);
  const taskId = sanitizeId(`task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowTs = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'projects', safeProjId, 'tasks', taskId), {
    title: clampString(payload.title, 160),
    description: clampString(payload.description || '', 2000),
    assignedTo: payload.assignedTo ? sanitizeId(payload.assignedTo) : null,
    assignedBy: sanitizeId(assignerUid),
    status: 'todo',
    priority: payload.priority,
    dueDate: clampString(payload.dueDate || '', 32),
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  if (payload.assignedTo && payload.assignedTo !== assignerUid) {
    const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: sanitizeId(payload.assignedTo),
      type: 'task_assigned',
      title: `Task assigned: ${clampString(payload.title, 110)}`,
      message: `Project: ${clampString(payload.projectName || safeProjId, 100)} · Priority: ${payload.priority}`,
      referenceId: taskId,
      isRead: false,
      createdAt: nowTs,
    });
  }

  try {
    await batch.commit();
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${safeProjId}/tasks/${taskId}`);
  }
}

export async function updateTaskStatus(
  projectId: string,
  taskId: string,
  status: TaskStatus
): Promise<void> {
  const safeProjId = sanitizeId(projectId);
  const safeTaskId = sanitizeId(taskId);
  try {
    await updateDoc(doc(db, 'projects', safeProjId, 'tasks', safeTaskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `projects/${safeProjId}/tasks/${safeTaskId}`
    );
  }
}

export async function updateTask(
  projectId: string,
  taskId: string,
  patch: Partial<{
    title: string;
    description: string;
    assignedTo: string | null;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string;
  }>
): Promise<void> {
  const safeProjId = sanitizeId(projectId);
  const safeTaskId = sanitizeId(taskId);
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.title !== undefined) data.title = clampString(patch.title, 160);
  if (patch.description !== undefined) data.description = clampString(patch.description, 2000);
  if (patch.assignedTo !== undefined) {
    data.assignedTo = patch.assignedTo ? sanitizeId(patch.assignedTo) : null;
  }
  if (patch.status !== undefined) data.status = patch.status;
  if (patch.priority !== undefined) data.priority = patch.priority;
  if (patch.dueDate !== undefined) data.dueDate = clampString(patch.dueDate, 32);

  try {
    await updateDoc(doc(db, 'projects', safeProjId, 'tasks', safeTaskId), data);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `projects/${safeProjId}/tasks/${safeTaskId}`
    );
  }
}

export async function deleteTask(projectId: string, taskId: string): Promise<void> {
  const safeProjId = sanitizeId(projectId);
  const safeTaskId = sanitizeId(taskId);
  try {
    await deleteDoc(doc(db, 'projects', safeProjId, 'tasks', safeTaskId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `projects/${safeProjId}/tasks/${safeTaskId}`
    );
  }
}

export function computeProjectProgress(tasks: TaskDoc[]): number {
  if (tasks.length === 0) return 0;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  return Math.round((completed / tasks.length) * 100);
}
