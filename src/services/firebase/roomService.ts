import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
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
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  ORGANIZATION_NAME,
  WORKSPACE_CONFIG_DOC_ID,
} from '../../firebase';
import {
  AccessPolicy,
  CabinDoc,
  clampString,
  OfficeFloorDoc,
  RoomDoc,
  RoomKind,
  sanitizeId,
} from './types';
import { INITIAL_DEPARTMENTS, INITIAL_ROOMS } from '../../data/mockData';

export function subscribeOfficeFloors(
  onData: (floors: OfficeFloorDoc[]) => void
): () => void {
  const path = 'officeFloors';
  const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OfficeFloorDoc, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeRooms(onData: (rooms: RoomDoc[]) => void): () => void {
  const path = 'rooms';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RoomDoc, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCabins(onData: (cabins: CabinDoc[]) => void): () => void {
  const path = 'cabins';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CabinDoc, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createRoom(payload: {
  id?: string;
  name: string;
  type: RoomKind;
  floorId: string;
  floor: number;
  departmentId?: string | null;
  description?: string;
  capacity: number;
  ownerId?: string | null;
  accessPolicy: AccessPolicy;
  x: number;
  y: number;
  width: number;
  height: number;
  doorSide: 'top' | 'bottom' | 'left' | 'right' | 'none';
}): Promise<string> {
  const roomId = sanitizeId(payload.id || `room_${Date.now()}`);
  const path = `rooms/${roomId}`;
  const nowTs = serverTimestamp();

  try {
    await setDoc(doc(db, 'rooms', roomId), {
      name: clampString(payload.name, 100),
      type: payload.type,
      floorId: sanitizeId(payload.floorId),
      floor: Math.max(1, Math.min(50, Math.round(payload.floor))),
      departmentId: payload.departmentId ? sanitizeId(payload.departmentId) : null,
      description: clampString(payload.description || '', 400),
      capacity: Math.max(1, Math.min(100, Math.round(payload.capacity))),
      ownerId: payload.ownerId ? sanitizeId(payload.ownerId) : null,
      accessPolicy: payload.accessPolicy,
      occupantIds: [],
      isActive: true,
      x: Math.max(0, Math.min(5000, Math.round(payload.x))),
      y: Math.max(0, Math.min(5000, Math.round(payload.y))),
      width: Math.max(40, Math.min(3000, Math.round(payload.width))),
      height: Math.max(40, Math.min(3000, Math.round(payload.height))),
      doorSide: payload.doorSide,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRoom(
  roomId: string,
  patch: Partial<{
    name: string;
    type: RoomKind;
    floorId: string;
    floor: number;
    departmentId: string | null;
    description: string;
    capacity: number;
    ownerId: string | null;
    accessPolicy: AccessPolicy;
    occupantIds: string[];
    isActive: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
    doorSide: 'top' | 'bottom' | 'left' | 'right' | 'none';
  }>
): Promise<void> {
  const safeId = sanitizeId(roomId);
  const path = `rooms/${safeId}`;
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) data.name = clampString(patch.name, 100);
  if (patch.type !== undefined) data.type = patch.type;
  if (patch.floorId !== undefined) data.floorId = sanitizeId(patch.floorId);
  if (patch.floor !== undefined) data.floor = Math.max(1, Math.min(50, Math.round(patch.floor)));
  if (patch.departmentId !== undefined) {
    data.departmentId = patch.departmentId ? sanitizeId(patch.departmentId) : null;
  }
  if (patch.description !== undefined) data.description = clampString(patch.description, 400);
  if (patch.capacity !== undefined) {
    data.capacity = Math.max(1, Math.min(100, Math.round(patch.capacity)));
  }
  if (patch.ownerId !== undefined) {
    data.ownerId = patch.ownerId ? sanitizeId(patch.ownerId) : null;
  }
  if (patch.accessPolicy !== undefined) data.accessPolicy = patch.accessPolicy;
  if (patch.occupantIds !== undefined) {
    data.occupantIds = patch.occupantIds.slice(0, 50).map(sanitizeId);
  }
  if (patch.isActive !== undefined) data.isActive = patch.isActive;
  if (patch.x !== undefined) data.x = Math.max(0, Math.min(5000, Math.round(patch.x)));
  if (patch.y !== undefined) data.y = Math.max(0, Math.min(5000, Math.round(patch.y)));
  if (patch.width !== undefined) data.width = Math.max(40, Math.min(3000, Math.round(patch.width)));
  if (patch.height !== undefined) data.height = Math.max(40, Math.min(3000, Math.round(patch.height)));
  if (patch.doorSide !== undefined) data.doorSide = patch.doorSide;

  try {
    await updateDoc(doc(db, 'rooms', safeId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoomAccessPolicy(
  roomId: string,
  accessPolicy: AccessPolicy
): Promise<void> {
  const safeId = sanitizeId(roomId);
  const path = `rooms/${safeId}`;
  try {
    await updateDoc(doc(db, 'rooms', safeId), {
      accessPolicy,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function enterOpenRoom(roomId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const safeId = sanitizeId(roomId);
  const path = `rooms/${safeId}`;
  try {
    await updateDoc(doc(db, 'rooms', safeId), {
      occupantIds: arrayUnion(sanitizeId(uid)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveRoomOccupancy(roomId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const safeId = sanitizeId(roomId);
  const path = `rooms/${safeId}`;
  try {
    await updateDoc(doc(db, 'rooms', safeId), {
      occupantIds: arrayRemove(sanitizeId(uid)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoom(roomId: string): Promise<void> {
  const safeId = sanitizeId(roomId);
  const path = `rooms/${safeId}`;
  try {
    await deleteDoc(doc(db, 'rooms', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Guarded one-time workspace bootstrapper for Neuvo Haus (Owner / Admin action only).
 * Uses `workspaceConfig/neuvo_haus` sentinel doc to prevent duplicate seeding.
 */
export async function bootstrapNeuvoHausOffice(): Promise<{ alreadySeeded: boolean }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');

  const configRef = doc(db, 'workspaceConfig', WORKSPACE_CONFIG_DOC_ID);
  const existingConfig = await getDoc(configRef);
  if (existingConfig.exists()) {
    return { alreadySeeded: true };
  }

  const batch = writeBatch(db);
  const nowTs = serverTimestamp();

  batch.set(configRef, {
    orgName: ORGANIZATION_NAME,
    officeName: 'Main Studio HQ',
    industry: 'Architecture & Digital Product Studio',
    seededBy: sanitizeId(uid),
    updatedAt: nowTs,
  });

  // 4 Core Departments
  for (const dept of INITIAL_DEPARTMENTS) {
    batch.set(doc(db, 'departments', sanitizeId(dept.id)), {
      name: clampString(dept.name, 80),
      code: clampString(dept.code, 12),
      description: clampString(dept.description, 400),
      accentColor: clampString(dept.accentColor, 24),
      managerId: dept.id === 'dept_mgmt' ? sanitizeId(uid) : null,
      memberIds: dept.id === 'dept_mgmt' ? [sanitizeId(uid)] : [],
      createdAt: nowTs,
      updatedAt: nowTs,
    });
  }

  // 2 Virtual Office Floors
  batch.set(doc(db, 'officeFloors', 'floor_1'), {
    name: 'Floor 1 — Studio & Cabins',
    description: 'Reception, private cabins, meeting suites, and studio lounge.',
    sortOrder: 1,
    createdAt: nowTs,
    updatedAt: nowTs,
  });
  batch.set(doc(db, 'officeFloors', 'floor_2'), {
    name: 'Floor 2 — Executive & Labs',
    description: 'Executive boardroom and prototyping lab.',
    sortOrder: 2,
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  // Match any already-active admins (e.g. Niloy, Shivam) to their assigned cabins
  const cabinOwnerByRoomId: Record<string, string> = {};
  try {
    const dirSnap = await getDocs(query(collection(db, 'directory'), limit(50)));
    dirSnap.docs.forEach((d) => {
      const data = d.data();
      if (data.assignedCabinId && typeof data.uid === 'string') {
        cabinOwnerByRoomId[sanitizeId(String(data.assignedCabinId))] = sanitizeId(data.uid);
      }
    });
  } catch {
    // fallback to current user's profile below
  }

  try {
    const selfSnap = await getDoc(doc(db, 'users', sanitizeId(uid)));
    if (selfSnap.exists()) {
      const selfCabin = selfSnap.data().assignedCabinId;
      if (selfCabin) {
        cabinOwnerByRoomId[sanitizeId(String(selfCabin))] = sanitizeId(uid);
      }
    }
  } catch {
    // ignore
  }

  // Initial Studio Rooms (preserving 2D coordinates & adding 3D-ready metadata)
  for (const room of INITIAL_ROOMS) {
    const rId = sanitizeId(room.id);
    const matchedOwnerUid = cabinOwnerByRoomId[rId] ?? null;
    const isActorCabin = matchedOwnerUid === sanitizeId(uid);
    batch.set(doc(db, 'rooms', rId), {
      name: clampString(room.name, 100),
      type: room.type,
      floorId: room.floor === 2 ? 'floor_2' : 'floor_1',
      floor: room.floor,
      departmentId: room.departmentId ? sanitizeId(room.departmentId) : null,
      description: clampString(room.description, 400),
      capacity: room.capacity,
      ownerId: matchedOwnerUid,
      accessPolicy: room.entryPolicy,
      occupantIds: isActorCabin ? [sanitizeId(uid)] : [],
      isActive: true,
      x: room.x,
      y: room.y,
      width: room.width,
      height: room.height,
      doorSide: room.doorSide,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
  }

  try {
    await batch.commit();
    return { alreadySeeded: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspaceConfig/neuvo_haus');
  }
}

/**
 * Syncs existing Firestore rooms to the 4-admin Neuvo Haus layout
 * (Niloy, Kenil, Shivam, Aatmaja) and removes legacy Paras/Hriday cabins.
 */
export async function syncFourAdminOfficeLayout(): Promise<{ updated: number; removed: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');

  const batch = writeBatch(db);
  const nowTs = serverTimestamp();
  let removed = 0;

  for (const legacyId of ['room_cabin_paras', 'room_cabin_hriday']) {
    const legacyRef = doc(db, 'rooms', legacyId);
    const snap = await getDoc(legacyRef);
    if (snap.exists()) {
      batch.delete(legacyRef);
      removed += 1;
    }
  }

  let updated = 0;
  for (const room of INITIAL_ROOMS) {
    const rId = sanitizeId(room.id);
    const roomRef = doc(db, 'rooms', rId);
    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      const isOwnerCabin = rId === 'room_cabin_niloy';
      batch.set(roomRef, {
        name: clampString(room.name, 100),
        type: room.type,
        floorId: room.floor === 2 ? 'floor_2' : 'floor_1',
        floor: room.floor,
        departmentId: room.departmentId ? sanitizeId(room.departmentId) : null,
        description: clampString(room.description, 400),
        capacity: room.capacity,
        ownerId: isOwnerCabin ? sanitizeId(uid) : null,
        accessPolicy: room.entryPolicy,
        occupantIds: isOwnerCabin ? [sanitizeId(uid)] : [],
        isActive: true,
        x: room.x,
        y: room.y,
        width: room.width,
        height: room.height,
        doorSide: room.doorSide,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      updated += 1;
    } else if (rId === 'room_creative_wing') {
      batch.update(roomRef, {
        x: room.x,
        y: room.y,
        width: room.width,
        height: room.height,
        updatedAt: nowTs,
      });
      updated += 1;
    }
  }

  try {
    await batch.commit();
    return { updated, removed };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'rooms');
  }
}

/**
 * Claims ownership of an admin's assigned cabin upon login and seats them inside.
 */
export async function claimAssignedCabinOnLogin(
  cabinId: string,
  uid: string
): Promise<void> {
  const safeCabinId = sanitizeId(cabinId);
  const safeUid = sanitizeId(uid);
  const roomRef = doc(db, 'rooms', safeCabinId);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) return;

  const data = snap.data() as RoomDoc;
  const alreadyOwner = data.ownerId === safeUid;
  const alreadySeated = Array.isArray(data.occupantIds) && data.occupantIds.includes(safeUid);
  if (alreadyOwner && alreadySeated) return;

  await updateDoc(roomRef, {
    ownerId: safeUid,
    occupantIds: arrayUnion(safeUid),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Removes the departing user from all occupied rooms on logout so the floor plan clears immediately.
 */
export async function vacateRoomsOnLogout(uid: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  try {
    const q = query(
      collection(db, 'rooms'),
      where('occupantIds', 'array-contains', safeUid),
      limit(20)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.update(d.ref, {
        occupantIds: arrayRemove(safeUid),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch {
    // Non-fatal cleanup during logout
  }
}
