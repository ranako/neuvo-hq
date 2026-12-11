import { initializeApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import { getDatabase, Database } from 'firebase/database';
import firebaseConfig from '../firebase-applet-config.json';

export const BOOTSTRAPPED_OWNER_EMAIL = 'dniloy585@gmail.com';
export const BOOTSTRAPPED_OWNER_EMAILS = new Set([
  'dniloy585@gmail.com',
  'rshivam993909@gmail.com',
]);
export const ORGANIZATION_NAME = 'Neuvo Haus';
export const WORKSPACE_CONFIG_DOC_ID = 'neuvo_haus';

const rtdbUrl =
  (import.meta.env.VITE_FIREBASE_DATABASE_URL as string | undefined)?.trim() ||
  '';

export const app: FirebaseApp = initializeApp(
  rtdbUrl ? { ...firebaseConfig, databaseURL: rtdbUrl } : firebaseConfig
);

export const db: Firestore =
  firebaseConfig.firestoreDatabaseId &&
  firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);
export const auth: Auth = getAuth(app);

let rtdbInstance: Database | null = null;
if (rtdbUrl) {
  try {
    rtdbInstance = getDatabase(app, rtdbUrl);
  } catch (err) {
    console.warn('Realtime Database unavailable; falling back to Firestore presence:', err);
    rtdbInstance = null;
  }
}
export const rtdb: Database | null = rtdbInstance;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
