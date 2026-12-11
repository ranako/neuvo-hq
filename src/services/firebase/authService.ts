import { deleteApp, initializeApp } from 'firebase/app';
import {
  getAuth,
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
import firebaseConfig from '../../../firebase-applet-config.json';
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
  BOOTSTRAPPED_OWNER_EMAILS,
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

export const STUDIO_ADMIN_EMAILS = new Set([
  'niloy@neuvohaus.com',
  'kenil@neuvohaus.com',
  'shivam@neuvohaus.com',
  'aatmaja@neuvohaus.com',
]);

export interface ProvisionedAdminCredentials {
  uid: string;
  name: string;
  email: string;
  password: string;
  role: NeuvoRole;
  cabinName: string;
}

export function generateStrongStudioPassword(length = 12): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  let body = '';
  for (let i = 0; i < length; i += 1) {
    body += alphabet[bytes[i] % alphabet.length];
  }
  return `NH-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8)}`;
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
  const rawEmail = firebaseUser.email?.trim().toLowerCase() ?? '';
  const isProvisionedStudioAccount = STUDIO_ADMIN_EMAILS.has(rawEmail);

  if (!rawEmail || (!firebaseUser.emailVerified && !isProvisionedStudioAccount)) {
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

  // First-time sign-in: check bootstrapped Owners (Niloy / Shivam) OR pending admin-approved invite
  const normalizedEmail = rawEmail;
  const isBootstrappedOwner = BOOTSTRAPPED_OWNER_EMAILS.has(normalizedEmail);

  let assignedRole: NeuvoRole = 'administrator';
  let assignedDeptId = 'dept_mgmt';
  let assignedTitle = 'Founder & Owner';
  let assignedCabinId: string | null = null;
  let inviteeName: string | null = null;
  let inviteDocId: string | null = null;

  if (isBootstrappedOwner) {
    assignedRole = 'owner';
    if (normalizedEmail === 'rshivam993909@gmail.com') {
      assignedDeptId = 'dept_dev';
      assignedTitle = 'Development Owner & Admin';
      assignedCabinId = 'room_cabin_shivam';
      inviteeName = 'Shivam';
    } else {
      assignedDeptId = 'dept_mgmt';
      assignedTitle = 'Founder & Owner';
      assignedCabinId = 'room_cabin_niloy';
      inviteeName = 'Niloy Das';
    }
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

/**
 * Owner-only provisioning of real Firebase Auth Email+Password accounts for the
 * 4 Neuvo Haus admins (Niloy, Kenil, Shivam, Aatmaja) using an isolated secondary
 * Firebase App so the Owner's live session is never interrupted.
 * Passwords are generated in-memory via Web Crypto (or entered by the Owner) and
 * are NEVER hardcoded in source code or written to Firestore/localStorage.
 */
export async function provisionStudioAdminAccount(payload: {
  name: string;
  email: string;
  role: NeuvoRole;
  departmentId: string;
  jobTitle: string;
  cabinId: string;
  cabinName: string;
  customPassword?: string;
}): Promise<ProvisionedAdminCredentials> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Owner authentication required.');

  const cleanEmail = payload.email.trim().toLowerCase();
  const cleanName = clampString(payload.name, 100);
  const password = payload.customPassword?.trim() || generateStrongStudioPassword();

  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  const secondaryAppName = `neuvo-provision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  let newUid = '';
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    newUid = sanitizeId(cred.user.uid);
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }
    await signOut(secondaryAuth);
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }

  const inviteId = emailToInviteId(cleanEmail);
  const nowTs = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', newUid), {
    uid: newUid,
    displayName: cleanName,
    email: cleanEmail,
    photoURL: '',
    departmentId: sanitizeId(payload.departmentId),
    role: payload.role,
    jobTitle: clampString(payload.jobTitle, 120),
    bio: 'Administrator at Neuvo Haus HQ.',
    workMode: 'in_office',
    assignedCabinId: sanitizeId(payload.cabinId),
    location: 'Neuvo Haus Studio',
    timezone: 'IST (UTC+5:30)',
    isActive: true,
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  batch.set(doc(db, 'directory', newUid), {
    uid: newUid,
    displayName: cleanName,
    photoURL: '',
    departmentId: sanitizeId(payload.departmentId),
    role: payload.role,
    jobTitle: clampString(payload.jobTitle, 120),
    bio: 'Administrator at Neuvo Haus HQ.',
    workMode: 'in_office',
    assignedCabinId: sanitizeId(payload.cabinId),
    location: 'Neuvo Haus Studio',
    timezone: 'IST (UTC+5:30)',
    isActive: true,
    updatedAt: nowTs,
  });

  batch.set(doc(db, 'employeeInvites', inviteId), {
    email: cleanEmail,
    inviteeName: cleanName,
    role: payload.role,
    departmentId: sanitizeId(payload.departmentId),
    jobTitle: clampString(payload.jobTitle, 120),
    assignedCabinId: sanitizeId(payload.cabinId),
    invitedBy: sanitizeId(actorUid),
    status: 'accepted',
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${newUid}`);
  }

  // Bind private cabin ownership immediately unless it is the currently signed-in Owner's own cabin
  const actorEmail = auth.currentUser?.email?.trim().toLowerCase() ?? '';
  const isActorOwnCabin =
    (actorEmail === 'dniloy585@gmail.com' && payload.cabinId === 'room_cabin_niloy') ||
    (actorEmail === 'rshivam993909@gmail.com' && payload.cabinId === 'room_cabin_shivam');

  if (!isActorOwnCabin) {
    await claimAssignedCabinOnLogin(payload.cabinId, newUid).catch(() => {});
  }

  return {
    uid: newUid,
    name: cleanName,
    email: cleanEmail,
    password,
    role: payload.role,
    cabinName: payload.cabinName,
  };
}
