import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { clampString, DepartmentDoc, sanitizeId } from './types';

export function subscribeDepartments(
  onData: (departments: DepartmentDoc[]) => void
): () => void {
  const path = 'departments';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DepartmentDoc, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function listDepartments(): Promise<DepartmentDoc[]> {
  const path = 'departments';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DepartmentDoc, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDepartment(payload: {
  id?: string;
  name: string;
  code?: string;
  description: string;
  accentColor?: string;
  managerId?: string | null;
  memberIds?: string[];
}): Promise<string> {
  const deptId = sanitizeId(payload.id || `dept_${Date.now()}`);
  const path = `departments/${deptId}`;
  const nowTs = serverTimestamp();

  try {
    await setDoc(doc(db, 'departments', deptId), {
      name: clampString(payload.name, 80),
      code: clampString(payload.code || payload.name.slice(0, 3).toUpperCase(), 12),
      description: clampString(payload.description, 400),
      accentColor: clampString(payload.accentColor || '#982D35', 24),
      managerId: payload.managerId ? sanitizeId(payload.managerId) : null,
      memberIds: (payload.memberIds ?? []).slice(0, 100).map(sanitizeId),
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    return deptId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDepartment(
  deptId: string,
  patch: Partial<{
    name: string;
    code: string;
    description: string;
    accentColor: string;
    managerId: string | null;
    memberIds: string[];
  }>
): Promise<void> {
  const safeId = sanitizeId(deptId);
  const path = `departments/${safeId}`;
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) data.name = clampString(patch.name, 80);
  if (patch.code !== undefined) data.code = clampString(patch.code, 12);
  if (patch.description !== undefined) data.description = clampString(patch.description, 400);
  if (patch.accentColor !== undefined) data.accentColor = clampString(patch.accentColor, 24);
  if (patch.managerId !== undefined) {
    data.managerId = patch.managerId ? sanitizeId(patch.managerId) : null;
  }
  if (patch.memberIds !== undefined) {
    data.memberIds = patch.memberIds.slice(0, 100).map(sanitizeId);
  }

  try {
    await updateDoc(doc(db, 'departments', safeId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDepartment(deptId: string): Promise<void> {
  const safeId = sanitizeId(deptId);
  const path = `departments/${safeId}`;
  try {
    await deleteDoc(doc(db, 'departments', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
