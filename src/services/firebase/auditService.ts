import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import { AuditLogDoc, clampString, sanitizeId } from './types';

export async function recordAuditLog(payload: {
  action: string;
  resourceType: string;
  resourceId: string;
  summary?: string;
}): Promise<string> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) return '';

  const logId = sanitizeId(`audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorId: sanitizeId(actorUid),
      action: clampString(payload.action, 80),
      resourceType: clampString(payload.resourceType, 64),
      resourceId: clampString(payload.resourceId, 128),
      summary: clampString(payload.summary || '', 300),
      createdAt: serverTimestamp(),
    });
    return logId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${logId}`);
  }
}

export async function listAuditLogs(): Promise<AuditLogDoc[]> {
  const path = 'auditLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuditLogDoc, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
