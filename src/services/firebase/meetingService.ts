import {
  arrayRemove,
  arrayUnion,
  collection,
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
import { clampString, MeetingDoc, MeetingStatus, sanitizeId } from './types';

export function subscribeMeetings(onData: (meetings: MeetingDoc[]) => void): () => void {
  const path = 'meetings';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MeetingDoc, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createMeeting(payload: {
  title: string;
  description?: string;
  roomId: string;
  scheduledAt: string;
  inviteeIds?: string[];
  status?: 'scheduled' | 'live';
}): Promise<string> {
  const organizerUid = auth.currentUser?.uid;
  if (!organizerUid) throw new Error('Authentication required.');

  const safeOrganizer = sanitizeId(organizerUid);
  const meetingId = sanitizeId(`mtg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const participants = Array.from(
    new Set([safeOrganizer, ...(payload.inviteeIds ?? []).map(sanitizeId)])
  ).slice(0, 50);
  const nowTs = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'meetings', meetingId), {
    title: clampString(payload.title, 140),
    description: clampString(payload.description || '', 1000),
    roomId: sanitizeId(payload.roomId),
    organizerId: safeOrganizer,
    participantIds: participants,
    scheduledAt: clampString(payload.scheduledAt || 'Live now', 64),
    status: payload.status ?? 'live',
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  // Notify invited colleagues
  for (const pid of participants.filter((id) => id !== safeOrganizer).slice(0, 15)) {
    const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: pid,
      type: 'meeting_invite',
      title: `Meeting invite: ${clampString(payload.title, 100)}`,
      message: `Scheduled for ${clampString(payload.scheduledAt, 64)}`,
      referenceId: meetingId,
      isRead: false,
      createdAt: nowTs,
    });
  }

  try {
    await batch.commit();
    return meetingId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `meetings/${meetingId}`);
  }
}

export async function updateMeeting(
  meetingId: string,
  patch: Partial<{
    title: string;
    description: string;
    roomId: string;
    participantIds: string[];
    scheduledAt: string;
    status: MeetingStatus;
  }>
): Promise<void> {
  const safeId = sanitizeId(meetingId);
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.title !== undefined) data.title = clampString(patch.title, 140);
  if (patch.description !== undefined) data.description = clampString(patch.description, 1000);
  if (patch.roomId !== undefined) data.roomId = sanitizeId(patch.roomId);
  if (patch.participantIds !== undefined) {
    data.participantIds = Array.from(new Set(patch.participantIds.map(sanitizeId))).slice(0, 50);
  }
  if (patch.scheduledAt !== undefined) data.scheduledAt = clampString(patch.scheduledAt, 64);
  if (patch.status !== undefined) data.status = patch.status;

  try {
    await updateDoc(doc(db, 'meetings', safeId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `meetings/${safeId}`);
  }
}

export async function joinMeetingRecord(meetingId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const safeId = sanitizeId(meetingId);
  try {
    await updateDoc(doc(db, 'meetings', safeId), {
      participantIds: arrayUnion(sanitizeId(uid)),
      status: 'live',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `meetings/${safeId}`);
  }
}

export async function leaveMeetingRecord(meetingId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const safeId = sanitizeId(meetingId);
  try {
    await updateDoc(doc(db, 'meetings', safeId), {
      participantIds: arrayRemove(sanitizeId(uid)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `meetings/${safeId}`);
  }
}
