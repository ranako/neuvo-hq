import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import {
  clampString,
  DirectoryProfileDoc,
  NeuvoRole,
  sanitizeId,
  UserProfileDoc,
} from './types';

export async function getOwnUserProfile(uid: string): Promise<UserProfileDoc | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfileDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listAllUsersAdmin(): Promise<UserProfileDoc[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfileDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeDirectoryProfiles(
  onData: (profiles: DirectoryProfileDoc[]) => void
): () => void {
  const path = 'directory';
  const q = query(collection(db, path), where('isActive', '==', true), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as DirectoryProfileDoc));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Self-service employee profile update (only allowed non-privileged fields).
 * Atomically updates both `users/{uid}` and `directory/{uid}`.
 */
export async function updateOwnProfile(patch: {
  displayName?: string;
  photoURL?: string;
  jobTitle?: string;
  bio?: string;
  workMode?: 'in_office' | 'remote';
  location?: string;
  timezone?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');

  const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.displayName !== undefined) sanitized.displayName = clampString(patch.displayName, 100);
  if (patch.photoURL !== undefined) sanitized.photoURL = clampString(patch.photoURL, 512);
  if (patch.jobTitle !== undefined) sanitized.jobTitle = clampString(patch.jobTitle, 120);
  if (patch.bio !== undefined) sanitized.bio = clampString(patch.bio, 500);
  if (patch.workMode !== undefined) sanitized.workMode = patch.workMode;
  if (patch.location !== undefined) sanitized.location = clampString(patch.location, 120);
  if (patch.timezone !== undefined) sanitized.timezone = clampString(patch.timezone, 64);

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), sanitized);
  batch.update(doc(db, 'directory', uid), sanitized);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

/**
 * Administrative employee management update (Owner/Admin only; enforced by rules).
 */
export async function adminUpdateEmployee(
  targetUid: string,
  patch: {
    displayName?: string;
    departmentId?: string;
    role?: NeuvoRole;
    jobTitle?: string;
    workMode?: 'in_office' | 'remote';
    assignedCabinId?: string | null;
    isActive?: boolean;
  }
): Promise<void> {
  const safeUid = sanitizeId(targetUid);
  const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.displayName !== undefined) sanitized.displayName = clampString(patch.displayName, 100);
  if (patch.departmentId !== undefined) sanitized.departmentId = sanitizeId(patch.departmentId);
  if (patch.role !== undefined) sanitized.role = patch.role;
  if (patch.jobTitle !== undefined) sanitized.jobTitle = clampString(patch.jobTitle, 120);
  if (patch.workMode !== undefined) sanitized.workMode = patch.workMode;
  if (patch.assignedCabinId !== undefined) {
    sanitized.assignedCabinId = patch.assignedCabinId ? sanitizeId(patch.assignedCabinId) : null;
  }
  if (patch.isActive !== undefined) sanitized.isActive = patch.isActive;

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', safeUid), sanitized);
  batch.update(doc(db, 'directory', safeUid), sanitized);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${safeUid}`);
  }
}
