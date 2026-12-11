import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { markPresenceOfflineNow } from './presenceService';
import { claimAssignedCabinOnLogin, vacateRoomsOnLogout } from './roomService';
import {
  auth,
  BOOTSTRAPPED_OWNER_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../../firebase';
import {
  clampString,
  emailToInviteId,
  EmployeeInviteDoc,
  NeuvoRole,
  sanitizeId,
  UserProfileDoc,
} from './types';

export interface AuthSessionResult {
  firebaseUser: FirebaseUser;
  profile: UserProfileDoc | null;
  status: 'active' | 'needs_verification' | 'not_invited' | 'inactive';
  message?: string;
}

const googleProvider = new GoogleAuthProvider();

export function subscribeToAuthChanges(
  callback: (user: FirebaseUser | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<AuthSessionResult> {
  const credential = await signInWithPopup(auth, googleProvider);
  return resolveAndActivateUser(credential.user);
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<AuthSessionResult> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return resolveAndActivateUser(credential.user);
}

export async function registerInvitedEmployee(payload: {
  displayName: string;
  email: string;
  password: string;
}): Promise<{ needsVerification: boolean; message: string }> {
  const credential = await createUserWithEmailAndPassword(
    auth,
    payload.email.trim(),
    payload.password
  );
  const cleanName = clampString(payload.displayName, 100);
  if (cleanName) {
    await updateProfile(credential.user, { displayName: cleanName });
  }
  await sendEmailVerification(credential.user);
  return {
    needsVerification: true,
    message:
      'Verification email sent. Verify your inbox link, then sign in to activate your Neuvo Haus invite.',
  };
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('No authenticated user session.');
  await sendEmailVerification(auth.currentUser);
}

export async function logoutUser(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (uid) {
    await Promise.allSettled([
      markPresenceOfflineNow(),
      vacateRoomsOnLogout(uid),
    ]);
  }
  await signOut(auth);
}

/**
 * Resolves the signed-in Firebase user against Neuvo Haus's invite-only allowlist
 * and active employee profiles. Enforced on the server by Firestore Security Rules.
 */
export async function resolveAndActivateUser(
  firebaseUser: FirebaseUser
): Promise<AuthSessionResult> {
  if (!firebaseUser.emailVerified || !firebaseUser.email) {
    return {
      firebaseUser,
      profile: null,
      status: 'needs_verification',
      message: 'Please verify your Neuvo Haus email address before accessing the workplace.',
    };
  }

  const uid = sanitizeId(firebaseUser.uid);
  const userRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (existingSnap.exists()) {
    const profile = existingSnap.data() as UserProfileDoc;
    if (!profile.isActive) {
      await signOut(auth);
      return {
        firebaseUser,
        profile,
        status: 'inactive',
        message: 'Your Neuvo Haus employee account has been deactivated by an administrator.',
      };
    }
    if (profile.assignedCabinId) {
      void claimAssignedCabinOnLogin(profile.assignedCabinId, uid).catch(() => {});
    }
    return { firebaseUser, profile, status: 'active' };
  }

  // First-time sign-in: check bootstrapped Owner OR pending admin-approved invite
  const normalizedEmail = firebaseUser.email.trim().toLowerCase();
  const isBootstrappedOwner = normalizedEmail === BOOTSTRAPPED_OWNER_EMAIL;

  let assignedRole: NeuvoRole = 'administrator';
  let assignedDeptId = 'dept_mgmt';
  let assignedTitle = 'Founder & Owner';
  let assignedCabinId: string | null = null;
  let inviteeName: string | null = null;
  let inviteDocId: string | null = null;

  if (isBootstrappedOwner) {
    assignedRole = 'owner';
    assignedDeptId = 'dept_mgmt';
    assignedTitle = 'Founder & Owner';
    assignedCabinId = 'room_cabin_niloy';
    inviteeName = 'Niloy Das';
  } else {
    inviteDocId = emailToInviteId(normalizedEmail);
    const inviteRef = doc(db, 'employeeInvites', inviteDocId);
    let inviteSnap;
    try {
      inviteSnap = await getDoc(inviteRef);
    } catch {
      inviteSnap = null;
    }

    if (!inviteSnap || !inviteSnap.exists()) {
      await signOut(auth);
      return {
        firebaseUser,
        profile: null,
        status: 'not_invited',
        message:
          'Registration is invite-only for Neuvo Haus employees. Ask an Owner or Administrator to add your email to the allowlist.',
      };
    }

    const invite = inviteSnap.data() as Omit<EmployeeInviteDoc, 'id'>;
    if (invite.status !== 'pending') {
      await signOut(auth);
      return {
        firebaseUser,
        profile: null,
        status: 'not_invited',
        message: `Invite status is "${invite.status}". Contact a Neuvo Haus administrator.`,
      };
    }

    assignedRole = invite.role;
    assignedDeptId = invite.departmentId;
    assignedTitle = invite.jobTitle;
    assignedCabinId = invite.assignedCabinId ?? null;
    inviteeName = invite.inviteeName ?? null;
  }

  const displayName = clampString(
    firebaseUser.displayName || inviteeName || normalizedEmail.split('@')[0],
    100
  );
  const photoURL = clampString(firebaseUser.photoURL || '', 512);
  const nowTs = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(userRef, {
    uid,
    displayName,
    email: normalizedEmail,
    photoURL,
    departmentId: assignedDeptId,
    role: assignedRole,
    jobTitle: clampString(assignedTitle, 120),
    bio: 'Administrator at Neuvo Haus HQ.',
    workMode: 'in_office',
    assignedCabinId: assignedCabinId ? sanitizeId(assignedCabinId) : null,
    location: 'Neuvo Haus Studio',
    timezone: 'IST (UTC+5:30)',
    isActive: true,
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  batch.set(doc(db, 'directory', uid), {
    uid,
    displayName,
    photoURL,
    departmentId: assignedDeptId,
    role: assignedRole,
    jobTitle: clampString(assignedTitle, 120),
    bio: 'Administrator at Neuvo Haus HQ.',
    workMode: 'in_office',
    assignedCabinId: assignedCabinId ? sanitizeId(assignedCabinId) : null,
    location: 'Neuvo Haus Studio',
    timezone: 'IST (UTC+5:30)',
    isActive: true,
    updatedAt: nowTs,
  });

  if (inviteDocId) {
    batch.update(doc(db, 'employeeInvites', inviteDocId), {
      status: 'accepted',
      updatedAt: nowTs,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  if (assignedCabinId) {
    void claimAssignedCabinOnLogin(assignedCabinId, uid).catch(() => {});
  }

  const createdSnap = await getDoc(userRef);
  return {
    firebaseUser,
    profile: createdSnap.data() as UserProfileDoc,
    status: 'active',
  };
}

// ============================================================================
// INVITE-ONLY ALLOWLIST MANAGEMENT (Owner / Administrator only)
// ============================================================================

export function subscribeEmployeeInvites(
  onData: (invites: EmployeeInviteDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'employeeInvites';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EmployeeInviteDoc, 'id'>),
        }))
      );
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function listEmployeeInvites(): Promise<EmployeeInviteDoc[]> {
  const path = 'employeeInvites';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<EmployeeInviteDoc, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createEmployeeInvite(payload: {
  email: string;
  inviteeName?: string;
  role: NeuvoRole;
  departmentId: string;
  jobTitle: string;
  assignedCabinId?: string | null;
}): Promise<string> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Authentication required.');

  const cleanEmail = payload.email.trim().toLowerCase();
  const inviteId = emailToInviteId(cleanEmail);
  const path = `employeeInvites/${inviteId}`;
  const nowTs = serverTimestamp();

  const body: Record<string, unknown> = {
    email: cleanEmail,
    role: payload.role,
    departmentId: sanitizeId(payload.departmentId),
    jobTitle: clampString(payload.jobTitle || 'Studio Admin', 120),
    invitedBy: sanitizeId(actorUid),
    status: 'pending',
    createdAt: nowTs,
    updatedAt: nowTs,
  };
  if (payload.inviteeName?.trim()) {
    body.inviteeName = clampString(payload.inviteeName, 100);
  }
  if (payload.assignedCabinId?.trim()) {
    body.assignedCabinId = sanitizeId(payload.assignedCabinId);
  }

  try {
    await setDoc(doc(db, 'employeeInvites', inviteId), body);
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeEmployeeInvite(inviteId: string): Promise<void> {
  const path = `employeeInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'employeeInvites', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEmployeeInvite(inviteId: string): Promise<void> {
  const path = `employeeInvites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'employeeInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
