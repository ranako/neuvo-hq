import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  INITIAL_CONVERSATIONS,
  INITIAL_DEPARTMENTS,
  INITIAL_EMPLOYEES,
  INITIAL_MEETINGS,
  INITIAL_MESSAGES,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORGANIZATIONS,
  INITIAL_PREFERENCES,
  INITIAL_ROOMS,
} from '../data/mockData';
import {
  AppNotification,
  ChatMessage,
  Conversation,
  Department,
  Employee,
  EntryPolicy,
  KnockRequest,
  MeetingRoomSession,
  OfficeRoom,
  Organization,
  PresenceStatus,
  ToastItem,
  UserPreferences,
} from '../types';
import { getInitials, uid } from '../utils/helpers';
import * as fb from '../services/firebase';
import type { NeuvoRole, RealtimePresenceStatus, VirtualLocation } from '../services/firebase';

export interface ActiveCabinSession {
  roomId: string;
  participantIds: string[];
  startedAt: number;
}

function mapUiStatusToRealtime(
  status: PresenceStatus,
  roomType?: OfficeRoom['type']
): { status: RealtimePresenceStatus; location: VirtualLocation } {
  const defaultLoc: VirtualLocation =
    roomType === 'meeting' || roomType === 'conference'
      ? 'meeting_room'
      : roomType === 'lounge'
      ? 'lounge'
      : 'personal_cabin';
  if (status === 'remote') return { status: 'available', location: 'remote' };
  if (status === 'in_office') return { status: 'available', location: defaultLoc };
  if (status === 'in_meeting') return { status: 'in_meeting', location: 'meeting_room' };
  if (status === 'away') return { status: 'away', location: defaultLoc };
  if (status === 'busy') return { status: 'busy', location: defaultLoc };
  return { status: 'offline', location: defaultLoc };
}

function mapUiRoleToNeuvo(role: Employee['role']): NeuvoRole {
  if (role === 'admin') return 'administrator';
  if (role === 'manager') return 'manager';
  return 'employee';
}

function extractErrorMsg(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed?.error) return String(parsed.error);
    } catch {
      return err.message;
    }
  }
  return 'Permission denied or network unavailable.';
}

interface AppState {
  backendMode: 'local' | 'firebase';
  firebaseRole: NeuvoRole | null;
  isAuthenticated: boolean;
  currentUserId: string;
  organizations: Organization[];
  currentOrganizationId: string;
  currentFloor: number;

  departments: Department[];
  employees: Employee[];
  rooms: OfficeRoom[];
  knocks: KnockRequest[];
  notifications: AppNotification[];
  conversations: Conversation[];
  messages: ChatMessage[];
  meetings: MeetingRoomSession[];
  preferences: UserPreferences;

  // Ephemeral workspace state
  selectedRoomId: string | null;
  activeDepartmentFilter: string;
  activeCabinSession: ActiveCabinSession | null;
  activeMeetingId: string | null;
  toasts: ToastItem[];

  // Backend Sync & Auth Actions
  setBackendMode: (mode: 'local' | 'firebase', role?: NeuvoRole | null) => void;
  hydrateFirebaseState: (
    patch: Partial<
      Pick<
        AppState,
        | 'currentUserId'
        | 'isAuthenticated'
        | 'departments'
        | 'employees'
        | 'rooms'
        | 'knocks'
        | 'notifications'
        | 'conversations'
        | 'meetings'
      >
    >
  ) => void;
  loginDemo: (employeeId?: string) => void;
  loginWithEmail: (email: string) => void;
  signupDemo: (name: string, email: string) => void;
  completeOnboarding: (payload: {
    orgName: string;
    officeName: string;
    industry: string;
    userName: string;
    userTitle: string;
  }) => void;
  logout: () => void;
  switchDemoUser: (employeeId: string) => void;
  setOrganization: (orgId: string) => void;
  setFloor: (floor: number) => void;

  // Selection, Filters & Presence
  setSelectedRoomId: (roomId: string | null) => void;
  setActiveDepartmentFilter: (deptId: string) => void;
  setUserPresence: (employeeId: string, status: PresenceStatus) => void;

  // Cabin & Knock Workflow
  enterRoomDirect: (roomId: string, employeeId: string) => void;
  leaveRoom: (roomId: string, employeeId: string) => void;
  toggleRoomLock: (roomId: string) => void;
  updateRoomPolicy: (roomId: string, policy: EntryPolicy) => void;
  sendKnockRequest: (roomId: string, note?: string) => { ok: boolean; reason?: string };
  respondToKnock: (knockId: string, decision: 'accepted' | 'rejected') => void;
  cancelKnock: (knockId: string) => void;
  expireStaleKnocks: () => void;
  closeCabinSession: () => void;

  // Messaging
  startOrOpenConversation: (otherEmployeeId: string) => string;
  sendMessage: (conversationId: string, text: string) => void;
  markConversationRead: (conversationId: string) => void;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Meetings
  createMeeting: (payload: {
    roomId: string;
    title: string;
    description: string;
    scheduledTime: string;
  }) => void;
  joinMeeting: (meetingId: string) => void;
  leaveMeeting: (meetingId: string) => void;

  // Admin CRUD
  addEmployee: (emp: Omit<Employee, 'id' | 'initials' | 'avatarColor'>) => void;
  updateEmployee: (id: string, patch: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;

  addDepartment: (dept: Omit<Department, 'id'>) => void;
  updateDepartment: (id: string, patch: Partial<Department>) => void;
  deleteDepartment: (id: string) => void;

  addRoom: (room: Omit<OfficeRoom, 'id'>) => void;
  updateRoom: (id: string, patch: Partial<OfficeRoom>) => void;
  deleteRoom: (id: string) => void;
  saveOfficeLayout: (rooms: OfficeRoom[]) => void;

  // Preferences & Toasts
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  toggleTheme: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  resetDemoData: () => void;
}

const KNOCK_EXPIRY_MS = 30_000;

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      backendMode: 'local',
      firebaseRole: null,
      isAuthenticated: false,
      currentUserId: 'emp_niloy',
      organizations: INITIAL_ORGANIZATIONS,
      currentOrganizationId: 'org_neuvo_haus',
      currentFloor: 1,

      departments: INITIAL_DEPARTMENTS,
      employees: INITIAL_EMPLOYEES,
      rooms: INITIAL_ROOMS,
      knocks: [],
      notifications: INITIAL_NOTIFICATIONS,
      conversations: INITIAL_CONVERSATIONS,
      messages: INITIAL_MESSAGES,
      meetings: INITIAL_MEETINGS,
      preferences: INITIAL_PREFERENCES,

      selectedRoomId: 'room_cabin_shivam',
      activeDepartmentFilter: 'all',
      activeCabinSession: null,
      activeMeetingId: null,
      toasts: [],

      setBackendMode: (mode, role = null) => {
        if (mode === 'local' && get().backendMode === 'firebase') {
          set({
            backendMode: 'local',
            firebaseRole: null,
            isAuthenticated: false,
            currentUserId: 'emp_niloy',
            departments: INITIAL_DEPARTMENTS,
            employees: INITIAL_EMPLOYEES,
            rooms: INITIAL_ROOMS,
            knocks: [],
            notifications: INITIAL_NOTIFICATIONS,
            conversations: INITIAL_CONVERSATIONS,
            messages: INITIAL_MESSAGES,
            meetings: INITIAL_MEETINGS,
          });
        } else {
          set({ backendMode: mode, firebaseRole: role });
        }
      },

      hydrateFirebaseState: (patch) => {
        set((s) => ({ ...s, ...patch }));
      },

      loginDemo: (employeeId = 'emp_niloy') => {
        const emp = get().employees.find((e) => e.id === employeeId) ?? get().employees[0];
        set({ backendMode: 'local', firebaseRole: null, isAuthenticated: true, currentUserId: emp.id });
        get().pushToast({
          title: `Stepped into office as ${emp.name}`,
          description: 'Frontend-only local demo session active.',
          variant: 'success',
        });
      },

      loginWithEmail: (email) => {
        const match = get().employees.find(
          (e) => e.email.toLowerCase() === email.trim().toLowerCase()
        );
        const target = match ?? get().employees[0];
        set({ isAuthenticated: true, currentUserId: target.id });
        get().pushToast({
          title: `Welcome back, ${target.name}`,
          description: 'Simulated local sign-in.',
          variant: 'success',
        });
      },

      signupDemo: (name, email) => {
        const cleanName = name.trim() || 'Alex Morgan';
        const newEmp: Employee = {
          id: uid('emp'),
          name: cleanName,
          email: email.trim() || 'alex@neuvohaus.com',
          title: 'Workspace Member',
          departmentId: 'dept_mgmt',
          role: 'admin',
          status: 'in_office',
          workMode: 'in_office',
          assignedCabinId: null,
          initials: getInitials(cleanName),
          avatarColor: '#982D35',
          bio: 'New member at Neuvo Haus.',
          location: 'Studio HQ',
          timezone: 'IST (UTC+5:30)',
        };
        set((s) => ({
          employees: [...s.employees, newEmp],
          isAuthenticated: true,
          currentUserId: newEmp.id,
        }));
        get().pushToast({
          title: 'Demo account created',
          description: 'Complete your digital office setup.',
          variant: 'success',
        });
      },

      completeOnboarding: ({ orgName, officeName, industry, userName, userTitle }) => {
        set((s) => {
          const updatedOrgs = s.organizations.map((org) =>
            org.id === s.currentOrganizationId
              ? {
                  ...org,
                  name: orgName.trim() || org.name,
                  officeName: officeName.trim() || org.officeName,
                  industry: industry.trim() || org.industry,
                }
              : org
          );
          const updatedEmps = s.employees.map((e) =>
            e.id === s.currentUserId
              ? {
                  ...e,
                  name: userName.trim() || e.name,
                  title: userTitle.trim() || e.title,
                  initials: getInitials(userName.trim() || e.name),
                }
              : e
          );
          return {
            organizations: updatedOrgs,
            employees: updatedEmps,
            isAuthenticated: true,
          };
        });
        get().pushToast({
          title: 'Your NEUVO HQ is ready',
          description: 'Welcome to your living digital office.',
          variant: 'success',
        });
      },

      logout: () => {
        const wasFirebase = get().backendMode === 'firebase';
        if (wasFirebase) {
          void fb.logoutUser().catch(() => {});
        }
        set({
          backendMode: 'local',
          firebaseRole: null,
          isAuthenticated: false,
          selectedRoomId: null,
          activeCabinSession: null,
          activeMeetingId: null,
        });
      },

      switchDemoUser: (employeeId) => {
        const emp = get().employees.find((e) => e.id === employeeId);
        if (!emp) return;
        set({ currentUserId: employeeId });
        get().pushToast({
          title: `Switched seat to ${emp.name}`,
          description: `${emp.title} — test knocks and door responses from their perspective.`,
          variant: 'default',
        });
      },

      setOrganization: (orgId) => {
        set({
          currentOrganizationId: orgId,
          currentFloor: 1,
          selectedRoomId: null,
          activeDepartmentFilter: 'all',
        });
      },

      setFloor: (floor) => set({ currentFloor: floor, selectedRoomId: null }),

      setSelectedRoomId: (roomId) => set({ selectedRoomId: roomId }),

      setActiveDepartmentFilter: (deptId) => set({ activeDepartmentFilter: deptId }),

      setUserPresence: (employeeId, status) => {
        if (get().backendMode === 'firebase' && employeeId === get().currentUserId) {
          const currentRoom = get().rooms.find((r) => r.occupantIds.includes(employeeId));
          const mapped = mapUiStatusToRealtime(status, currentRoom?.type);
          void fb
            .updateMyPresence({
              status: mapped.status,
              location: mapped.location,
              roomId: currentRoom?.id ?? null,
            })
            .catch((err) => {
              get().pushToast({
                title: 'Presence update failed',
                description: extractErrorMsg(err),
                variant: 'danger',
              });
            });
          if (status === 'remote' || status === 'in_office') {
            void fb.updateOwnProfile({ workMode: status }).catch(() => {});
          }
        }
        set((s) => ({
          employees: s.employees.map((e) =>
            e.id === employeeId
              ? {
                  ...e,
                  status,
                  workMode:
                    status === 'remote'
                      ? 'remote'
                      : status === 'in_office'
                      ? 'in_office'
                      : e.workMode,
                }
              : e
          ),
        }));
      },

      enterRoomDirect: (roomId, employeeId) => {
        const room = get().rooms.find((r) => r.id === roomId);
        if (!room) return;
        if (room.type === 'cabin') {
          const owner =
            (room.ownerId ? get().employees.find((e) => e.id === room.ownerId) : null) ??
            get().employees.find((e) => e.assignedCabinId === room.id) ??
            null;
          const resolvedOwnerId = owner?.id ?? room.ownerId;
          if (resolvedOwnerId !== employeeId) {
            if (!owner || owner.status === 'offline') {
              get().pushToast({
                title: `${owner?.name ?? 'Cabin owner'} is currently offline`,
                description: `You can enter or knock on ${room.name} once they come online.`,
                variant: 'warning',
              });
              return;
            }
          }
        }
        if (get().backendMode === 'firebase' && employeeId === get().currentUserId) {
          const prevRooms = get().rooms.filter(
            (r) => r.id !== roomId && r.occupantIds.includes(employeeId)
          );
          prevRooms.forEach((pr) => {
            void fb.leaveRoomOccupancy(pr.id).catch(() => {});
          });
          void fb
            .enterOpenRoom(roomId)
            .then(() => {
              const mapped = mapUiStatusToRealtime('in_office', room.type);
              return fb.updateMyPresence({
                status: mapped.status,
                location: mapped.location,
                roomId,
              });
            })
            .catch((err) => {
              get().pushToast({
                title: `Could not enter ${room.name}`,
                description: extractErrorMsg(err),
                variant: 'danger',
              });
            });
        }
        set((s) => ({
          rooms: s.rooms.map((r) => {
            const withoutUser = r.occupantIds.filter((id) => id !== employeeId);
            if (r.id === roomId) {
              return { ...r, occupantIds: [...withoutUser, employeeId] };
            }
            return { ...r, occupantIds: withoutUser };
          }),
        }));
        const updated = get().rooms.find((r) => r.id === roomId);
        if (updated && updated.type === 'cabin' && updated.ownerId !== employeeId) {
          set({
            activeCabinSession: {
              roomId,
              participantIds: updated.occupantIds,
              startedAt: Date.now(),
            },
          });
        }
        get().pushToast({
          title: `Entered ${room.name}`,
          description: 'Your location on the office floor plan has been updated.',
          variant: 'success',
        });
      },

      leaveRoom: (roomId, employeeId) => {
        if (get().backendMode === 'firebase' && employeeId === get().currentUserId) {
          void fb.leaveRoomOccupancy(roomId).catch(() => {});
        }
        set((s) => ({
          rooms: s.rooms.map((r) =>
            r.id === roomId
              ? { ...r, occupantIds: r.occupantIds.filter((id) => id !== employeeId) }
              : r
          ),
          activeCabinSession:
            s.activeCabinSession?.roomId === roomId ? null : s.activeCabinSession,
        }));
      },

      toggleRoomLock: (roomId) => {
        const target = get().rooms.find((r) => r.id === roomId);
        const nextPolicy: EntryPolicy = target && !target.locked ? 'private' : 'knock';
        if (get().backendMode === 'firebase' && target) {
          void fb.updateRoomAccessPolicy(roomId, nextPolicy).catch((err) => {
            get().pushToast({
              title: 'Could not update door lock',
              description: extractErrorMsg(err),
              variant: 'danger',
            });
          });
        }
        set((s) => ({
          rooms: s.rooms.map((r) =>
            r.id === roomId
              ? {
                  ...r,
                  locked: !r.locked,
                  entryPolicy: !r.locked ? 'private' : 'knock',
                }
              : r
          ),
        }));
        const room = get().rooms.find((r) => r.id === roomId);
        if (room) {
          get().pushToast({
            title: room.locked ? `${room.name} door closed & locked` : `${room.name} unlocked`,
            description: room.locked
              ? 'Entry policy switched to Private.'
              : 'Entry policy switched to Knock Required.',
            variant: 'default',
          });
        }
      },

      updateRoomPolicy: (roomId, policy) => {
        if (get().backendMode === 'firebase') {
          void fb.updateRoomAccessPolicy(roomId, policy).catch((err) => {
            get().pushToast({
              title: 'Could not update door policy',
              description: extractErrorMsg(err),
              variant: 'danger',
            });
          });
        }
        set((s) => ({
          rooms: s.rooms.map((r) =>
            r.id === roomId
              ? { ...r, entryPolicy: policy, locked: policy === 'private' || policy === 'dnd' }
              : r
          ),
        }));
      },

      sendKnockRequest: (roomId, note) => {
        const state = get();
        const room = state.rooms.find((r) => r.id === roomId);
        const requester = state.employees.find((e) => e.id === state.currentUserId);
        const targetOwner =
          (room?.ownerId ? state.employees.find((e) => e.id === room.ownerId) : null) ??
          (room?.type === 'cabin'
            ? state.employees.find((e) => e.assignedCabinId === room.id)
            : null) ??
          null;
        const resolvedOwnerId = targetOwner?.id ?? room?.ownerId ?? null;
        if (!room || !requester || !resolvedOwnerId) {
          return { ok: false, reason: 'Room has no assigned owner to knock on.' };
        }
        if (resolvedOwnerId === requester.id) {
          return { ok: false, reason: 'This is your own cabin.' };
        }
        if (!targetOwner || targetOwner.status === 'offline') {
          get().pushToast({
            title: `${targetOwner?.name ?? 'Cabin owner'} is offline`,
            description: `You can knock on ${room.name} once they sign in and come online.`,
            variant: 'warning',
          });
          return { ok: false, reason: 'Cabin owner is currently offline.' };
        }
        if (room.entryPolicy === 'dnd') {
          return { ok: false, reason: 'Cabin is currently in Do Not Disturb mode.' };
        }
        const duplicate = state.knocks.find(
          (k) =>
            k.roomId === roomId &&
            k.requesterId === requester.id &&
            k.status === 'pending' &&
            k.expiresAt > Date.now()
        );
        if (duplicate) {
          get().pushToast({
            title: 'Knock already pending',
            description: 'Wait for a response or cancel your current knock.',
            variant: 'warning',
          });
          return { ok: false, reason: 'You already have a pending knock request for this cabin.' };
        }

        if (state.backendMode === 'firebase') {
          void fb
            .sendKnockRequest({
              receiverId: resolvedOwnerId,
              roomId,
              roomName: room.name,
              senderName: requester.name,
              message: note,
            })
            .catch((err) => {
              get().pushToast({
                title: 'Knock request failed',
                description: extractErrorMsg(err),
                variant: 'danger',
              });
            });
          get().pushToast({
            title: `Knocked on ${room.name}`,
            description: `Waiting for ${targetOwner.name} to respond (30s timeout).`,
            variant: 'default',
          });
          return { ok: true };
        }

        const now = Date.now();
        const knock: KnockRequest = {
          id: uid('knock'),
          requesterId: requester.id,
          targetOwnerId: resolvedOwnerId,
          roomId,
          status: 'pending',
          createdAt: now,
          expiresAt: now + KNOCK_EXPIRY_MS,
          note,
        };

        const notif: AppNotification = {
          id: uid('notif'),
          userId: resolvedOwnerId,
          type: 'knock_request',
          title: `${requester.name} is requesting to enter your cabin.`,
          body: note?.trim()
            ? `"${note.trim()}" — Expires in 30 seconds (Local Simulation).`
            : `Knocking on ${room.name}. Expires in 30 seconds (Local Simulation).`,
          createdAt: now,
          read: false,
          relatedKnockId: knock.id,
          relatedRoomId: room.id,
          relatedEmployeeId: requester.id,
        };

        set((s) => ({
          knocks: [knock, ...s.knocks],
          notifications: [notif, ...s.notifications],
        }));

        get().pushToast({
          title: `Knocked on ${room.name}`,
          description: `Waiting for ${targetOwner.name} to respond (30s timeout).`,
          variant: 'default',
        });

        return { ok: true };
      },

      respondToKnock: (knockId, decision) => {
        const state = get();
        const knock = state.knocks.find((k) => k.id === knockId);
        if (!knock || knock.status !== 'pending') return;

        const room = state.rooms.find((r) => r.id === knock.roomId);
        const owner = state.employees.find((e) => e.id === knock.targetOwnerId);
        const requester = state.employees.find((e) => e.id === knock.requesterId);

        if (state.backendMode === 'firebase') {
          void fb
            .respondToKnock({
              knockId,
              roomId: knock.roomId,
              senderId: knock.requesterId,
              roomName: room?.name ?? 'Cabin',
              responderName: owner?.name ?? 'Owner',
              decision,
            })
            .catch((err) => {
              get().pushToast({
                title: 'Could not respond to knock',
                description: extractErrorMsg(err),
                variant: 'danger',
              });
            });
          get().pushToast({
            title:
              decision === 'accepted'
                ? `Door opened to ${room?.name ?? 'cabin'}`
                : 'Knock request declined',
            description:
              decision === 'accepted'
                ? `${requester?.name ?? 'Visitor'} joined ${owner?.name ?? 'owner'}.`
                : `${owner?.name ?? 'Owner'} declined the entry request.`,
            variant: decision === 'accepted' ? 'success' : 'warning',
          });
          return;
        }

        const now = Date.now();
        const notif: AppNotification = {
          id: uid('notif'),
          userId: knock.requesterId,
          type: decision === 'accepted' ? 'knock_accepted' : 'knock_rejected',
          title:
            decision === 'accepted'
              ? `${owner?.name ?? 'Owner'} accepted your knock`
              : `${owner?.name ?? 'Owner'} declined your knock`,
          body:
            decision === 'accepted'
              ? `Door opened — you have entered ${room?.name ?? 'the cabin'}.`
              : `${owner?.name ?? 'Owner'} is unable to meet right now.`,
          createdAt: now,
          read: false,
          relatedKnockId: knock.id,
          relatedRoomId: knock.roomId,
        };

        set((s) => {
          const updatedKnocks = s.knocks.map((k) =>
            k.id === knockId ? { ...k, status: decision } : k
          );
          let updatedRooms = s.rooms;
          let session = s.activeCabinSession;

          if (decision === 'accepted' && room) {
            updatedRooms = s.rooms.map((r) => {
              const cleaned = r.occupantIds.filter((id) => id !== knock.requesterId);
              if (r.id === knock.roomId) {
                const nextOcc = Array.from(
                  new Set([...cleaned, knock.targetOwnerId, knock.requesterId])
                );
                return { ...r, occupantIds: nextOcc };
              }
              return { ...r, occupantIds: cleaned };
            });
            const targetRoom = updatedRooms.find((r) => r.id === knock.roomId);
            session = {
              roomId: knock.roomId,
              participantIds: targetRoom?.occupantIds ?? [knock.targetOwnerId, knock.requesterId],
              startedAt: now,
            };
          }

          return {
            knocks: updatedKnocks,
            rooms: updatedRooms,
            notifications: [
              notif,
              ...s.notifications.map((n) =>
                n.relatedKnockId === knockId ? { ...n, read: true } : n
              ),
            ],
            activeCabinSession: session,
          };
        });

        get().pushToast({
          title:
            decision === 'accepted'
              ? `Door opened to ${room?.name ?? 'cabin'}`
              : 'Knock request declined',
          description:
            decision === 'accepted'
              ? `${requester?.name ?? 'Visitor'} joined ${owner?.name ?? 'owner'}.`
              : `${owner?.name ?? 'Owner'} declined the entry request.`,
          variant: decision === 'accepted' ? 'success' : 'warning',
        });
      },

      cancelKnock: (knockId) => {
        if (get().backendMode === 'firebase') {
          void fb.cancelKnockRequest(knockId).catch(() => {});
        }
        set((s) => ({
          knocks: s.knocks.map((k) => (k.id === knockId ? { ...k, status: 'cancelled' } : k)),
        }));
        get().pushToast({
          title: 'Knock request cancelled',
          variant: 'default',
        });
      },

      expireStaleKnocks: () => {
        const now = Date.now();
        const stale = get().knocks.filter((k) => k.status === 'pending' && k.expiresAt <= now);
        if (stale.length === 0) return;

        if (get().backendMode === 'firebase') {
          stale.forEach((k) => {
            void fb.markKnockExpired(k.id).catch(() => {});
          });
          return;
        }

        const missedNotifs: AppNotification[] = stale.flatMap((k) => {
          const room = get().rooms.find((r) => r.id === k.roomId);
          const requester = get().employees.find((e) => e.id === k.requesterId);
          return [
            {
              id: uid('notif'),
              userId: k.requesterId,
              type: 'knock_missed' as const,
              title: `Knock on ${room?.name ?? 'cabin'} expired`,
              body: 'No response within 30 seconds.',
              createdAt: now,
              read: false,
              relatedKnockId: k.id,
              relatedRoomId: k.roomId,
            },
            {
              id: uid('notif'),
              userId: k.targetOwnerId,
              type: 'knock_missed' as const,
              title: `Missed knock from ${requester?.name ?? 'a colleague'}`,
              body: `Request for ${room?.name ?? 'your cabin'} timed out after 30 seconds.`,
              createdAt: now,
              read: false,
              relatedKnockId: k.id,
              relatedRoomId: k.roomId,
            },
          ];
        });

        set((s) => ({
          knocks: s.knocks.map((k) =>
            k.status === 'pending' && k.expiresAt <= now ? { ...k, status: 'expired' } : k
          ),
          notifications: [...missedNotifs, ...s.notifications],
        }));
      },

      closeCabinSession: () => {
        const session = get().activeCabinSession;
        if (!session) return;
        const userId = get().currentUserId;
        const room = get().rooms.find((r) => r.id === session.roomId);
        if (room && room.ownerId !== userId) {
          get().leaveRoom(session.roomId, userId);
        } else {
          set({ activeCabinSession: null });
        }
      },

      startOrOpenConversation: (otherEmployeeId) => {
        const currentUserId = get().currentUserId;
        const existing = get().conversations.find(
          (c) =>
            (c.type ?? 'direct') === 'direct' &&
            c.participantIds.length === 2 &&
            c.participantIds.includes(currentUserId) &&
            c.participantIds.includes(otherEmployeeId)
        );
        if (existing) return existing.id;

        if (get().backendMode === 'firebase') {
          const sorted = [fb.sanitizeId(currentUserId), fb.sanitizeId(otherEmployeeId)].sort();
          const deterministicId = fb.sanitizeId(
            `dm_${sorted[0].slice(0, 24)}_${sorted[1].slice(0, 24)}`
          );
          void fb.createOrOpenDirectConversation(otherEmployeeId).catch((err) => {
            get().pushToast({
              title: 'Could not start conversation',
              description: extractErrorMsg(err),
              variant: 'danger',
            });
          });
          return deterministicId;
        }

        const conv: Conversation = {
          id: uid('conv'),
          participantIds: [currentUserId, otherEmployeeId],
          unreadCount: 0,
          lastMessageAt: Date.now(),
        };
        set((s) => ({ conversations: [conv, ...s.conversations] }));
        return conv.id;
      },

      sendMessage: (conversationId, text) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        const senderId = get().currentUserId;
        const sender = get().employees.find((e) => e.id === senderId);
        const conv = get().conversations.find((c) => c.id === conversationId);

        if (get().backendMode === 'firebase') {
          void fb
            .sendMessage({
              conversationId,
              content: trimmed,
              recipientIds: conv?.participantIds ?? [],
              senderName: sender?.name ?? 'Colleague',
            })
            .catch((err) => {
              get().pushToast({
                title: 'Message failed to send',
                description: extractErrorMsg(err),
                variant: 'danger',
              });
            });
          return;
        }

        const now = Date.now();
        const msg: ChatMessage = {
          id: uid('msg'),
          conversationId,
          senderId,
          text: trimmed,
          createdAt: now,
        };

        const recipientId = conv?.participantIds.find((id) => id !== senderId);
        const notif: AppNotification | null = recipientId
          ? {
              id: uid('notif'),
              userId: recipientId,
              type: 'message',
              title: `New message from ${sender?.name ?? 'Colleague'}`,
              body: trimmed.slice(0, 90),
              createdAt: now,
              read: false,
              relatedEmployeeId: senderId,
            }
          : null;

        set((s) => ({
          messages: [...s.messages, msg],
          conversations: s.conversations.map((c) =>
            c.id === conversationId ? { ...c, lastMessageAt: now } : c
          ),
          notifications: notif ? [notif, ...s.notifications] : s.notifications,
        }));
      },

      markConversationRead: (conversationId) => {
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === conversationId ? { ...c, unreadCount: 0 } : c
          ),
        }));
      },

      markNotificationRead: (id) => {
        if (get().backendMode === 'firebase') {
          void fb.markNotificationRead(id).catch(() => {});
        }
        set((s) => ({
          notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        }));
      },

      markAllNotificationsRead: () => {
        if (get().backendMode === 'firebase') {
          const unreadIds = get()
            .notifications.filter((n) => !n.read)
            .map((n) => n.id);
          void fb.markAllNotificationsRead(unreadIds).catch(() => {});
        }
        set((s) => ({
          notifications: s.notifications.map((n) => ({ ...n, read: true })),
        }));
      },

      createMeeting: ({ roomId, title, description, scheduledTime }) => {
        const hostId = get().currentUserId;
        if (get().backendMode === 'firebase') {
          void fb
            .createMeeting({
              roomId,
              title: title.trim() || 'Team Sync',
              description: description.trim() || 'Collaborative workspace session.',
              scheduledAt: scheduledTime.trim() || 'Live now',
              status: 'live',
            })
            .then((id) => {
              set({ activeMeetingId: id });
              void fb.enterOpenRoom(roomId).catch(() => {});
              get().pushToast({
                title: `Meeting "${title.trim() || 'Team Sync'}" created`,
                description: 'Saved live in Neuvo Haus Firestore.',
                variant: 'success',
              });
            })
            .catch((err) => {
              get().pushToast({
                title: 'Could not create meeting',
                description: extractErrorMsg(err),
                variant: 'danger',
              });
            });
          return;
        }

        const meeting: MeetingRoomSession = {
          id: uid('meet'),
          roomId,
          title: title.trim() || 'Team Sync',
          hostId,
          description: description.trim() || 'Collaborative workspace session.',
          scheduledTime: scheduledTime.trim() || 'Live now',
          status: 'live',
          participantIds: [hostId],
        };
        set((s) => ({
          meetings: [meeting, ...s.meetings],
          activeMeetingId: meeting.id,
          rooms: s.rooms.map((r) =>
            r.id === roomId
              ? { ...r, occupantIds: Array.from(new Set([...r.occupantIds, hostId])) }
              : r
          ),
        }));
        get().pushToast({
          title: `Meeting "${meeting.title}" started`,
          description: 'Frontend-only visual meeting simulation.',
          variant: 'success',
        });
      },

      joinMeeting: (meetingId) => {
        const userId = get().currentUserId;
        const target = get().meetings.find((m) => m.id === meetingId);
        if (get().backendMode === 'firebase') {
          void fb.joinMeetingRecord(meetingId).catch((err) => {
            get().pushToast({
              title: 'Could not join meeting',
              description: extractErrorMsg(err),
              variant: 'danger',
            });
          });
          if (target) {
            void fb.enterOpenRoom(target.roomId).catch(() => {});
          }
          set({ activeMeetingId: meetingId });
          get().setUserPresence(userId, 'in_meeting');
          return;
        }

        set((s) => ({
          meetings: s.meetings.map((m) =>
            m.id === meetingId
              ? {
                  ...m,
                  status: 'live',
                  participantIds: Array.from(new Set([...m.participantIds, userId])),
                }
              : m
          ),
          rooms: target
            ? s.rooms.map((r) =>
                r.id === target.roomId
                  ? { ...r, occupantIds: Array.from(new Set([...r.occupantIds, userId])) }
                  : r
              )
            : s.rooms,
          activeMeetingId: meetingId,
        }));
        get().setUserPresence(userId, 'in_meeting');
      },

      leaveMeeting: (meetingId) => {
        const userId = get().currentUserId;
        const target = get().meetings.find((m) => m.id === meetingId);
        const emp = get().employees.find((e) => e.id === userId);
        if (get().backendMode === 'firebase') {
          void fb.leaveMeetingRecord(meetingId).catch(() => {});
          if (target) {
            void fb.leaveRoomOccupancy(target.roomId).catch(() => {});
          }
          set((s) => ({
            activeMeetingId: s.activeMeetingId === meetingId ? null : s.activeMeetingId,
          }));
          get().setUserPresence(userId, emp?.workMode === 'remote' ? 'remote' : 'in_office');
          return;
        }

        set((s) => ({
          meetings: s.meetings.map((m) => {
            if (m.id !== meetingId) return m;
            const remaining = m.participantIds.filter((id) => id !== userId);
            return {
              ...m,
              participantIds: remaining,
              status: remaining.length === 0 ? 'available' : m.status,
            };
          }),
          rooms: target
            ? s.rooms.map((r) =>
                r.id === target.roomId
                  ? { ...r, occupantIds: r.occupantIds.filter((id) => id !== userId) }
                  : r
              )
            : s.rooms,
          activeMeetingId: s.activeMeetingId === meetingId ? null : s.activeMeetingId,
        }));
        get().setUserPresence(userId, emp?.workMode === 'remote' ? 'remote' : 'in_office');
      },

      addEmployee: (emp) => {
        const colors = ['#982D35', '#23865B', '#6B5876', '#B87424', '#3B6E8C'];
        const newEmp: Employee = {
          ...emp,
          id: uid('emp'),
          initials: getInitials(emp.name),
          avatarColor: colors[get().employees.length % colors.length],
        };
        set((s) => ({
          employees: [...s.employees, newEmp],
          rooms: newEmp.assignedCabinId
            ? s.rooms.map((r) =>
                r.id === newEmp.assignedCabinId ? { ...r, ownerId: newEmp.id } : r
              )
            : s.rooms,
        }));
        get().pushToast({ title: `Added ${newEmp.name}`, variant: 'success' });
      },

      updateEmployee: (id, patch) => {
        if (get().backendMode === 'firebase') {
          const isSelf = id === get().currentUserId;
          const hasAdminFields =
            patch.role !== undefined ||
            patch.departmentId !== undefined ||
            patch.assignedCabinId !== undefined;

          if (isSelf && !hasAdminFields) {
            void fb
              .updateOwnProfile({
                displayName: patch.name,
                jobTitle: patch.title,
                bio: patch.bio,
                workMode: patch.workMode,
                location: patch.location,
                timezone: patch.timezone,
              })
              .then(() => get().pushToast({ title: 'Profile saved to Firebase', variant: 'success' }))
              .catch((err) =>
                get().pushToast({
                  title: 'Could not save profile',
                  description: extractErrorMsg(err),
                  variant: 'danger',
                })
              );
          } else {
            void fb
              .adminUpdateEmployee(id, {
                displayName: patch.name,
                departmentId: patch.departmentId,
                role: patch.role ? mapUiRoleToNeuvo(patch.role) : undefined,
                jobTitle: patch.title,
                workMode: patch.workMode,
                assignedCabinId: patch.assignedCabinId,
              })
              .then(() => {
                if (patch.assignedCabinId) {
                  void fb.updateRoom(patch.assignedCabinId, { ownerId: id }).catch(() => {});
                }
                void fb.recordAuditLog({
                  action: 'update_employee',
                  resourceType: 'users',
                  resourceId: id,
                  summary: `Updated employee profile (${patch.name ?? id})`,
                });
                get().pushToast({ title: 'Employee updated in Firestore', variant: 'success' });
              })
              .catch((err) =>
                get().pushToast({
                  title: 'Could not update employee',
                  description: extractErrorMsg(err),
                  variant: 'danger',
                })
              );
          }
          return;
        }

        set((s) => ({
          employees: s.employees.map((e) =>
            e.id === id
              ? {
                  ...e,
                  ...patch,
                  initials: patch.name ? getInitials(patch.name) : e.initials,
                }
              : e
          ),
          rooms:
            patch.assignedCabinId !== undefined
              ? s.rooms.map((r) => {
                  if (r.id === patch.assignedCabinId) return { ...r, ownerId: id };
                  if (r.ownerId === id && r.id !== patch.assignedCabinId)
                    return { ...r, ownerId: null };
                  return r;
                })
              : s.rooms,
        }));
        get().pushToast({ title: 'Employee updated', variant: 'success' });
      },

      deleteEmployee: (id) => {
        if (id === get().currentUserId) {
          get().pushToast({
            title: 'Cannot remove active user',
            description: 'Switch demo perspective before deleting this record.',
            variant: 'warning',
          });
          return;
        }
        if (get().backendMode === 'firebase') {
          void fb
            .adminUpdateEmployee(id, { isActive: false })
            .then(() => {
              void fb.recordAuditLog({
                action: 'deactivate_employee',
                resourceType: 'users',
                resourceId: id,
                summary: `Deactivated employee account ${id}`,
              });
              get().pushToast({ title: 'Employee deactivated in Firestore', variant: 'default' });
            })
            .catch((err) =>
              get().pushToast({
                title: 'Could not deactivate employee',
                description: extractErrorMsg(err),
                variant: 'danger',
              })
            );
          return;
        }
        set((s) => ({
          employees: s.employees.filter((e) => e.id !== id),
          rooms: s.rooms.map((r) => ({
            ...r,
            ownerId: r.ownerId === id ? null : r.ownerId,
            occupantIds: r.occupantIds.filter((o) => o !== id),
          })),
        }));
        get().pushToast({ title: 'Employee removed', variant: 'default' });
      },

      addDepartment: (dept) => {
        if (get().backendMode === 'firebase') {
          void fb
            .createDepartment({
              name: dept.name,
              code: dept.code,
              description: dept.description,
              accentColor: dept.accentColor,
            })
            .then((newId) => {
              void fb.recordAuditLog({
                action: 'create_department',
                resourceType: 'departments',
                resourceId: newId,
                summary: `Created department "${dept.name}"`,
              });
              get().pushToast({ title: `Department "${dept.name}" created`, variant: 'success' });
            })
            .catch((err) =>
              get().pushToast({
                title: 'Could not create department',
                description: extractErrorMsg(err),
                variant: 'danger',
              })
            );
          return;
        }
        set((s) => ({ departments: [...s.departments, { ...dept, id: uid('dept') }] }));
        get().pushToast({ title: `Department "${dept.name}" created`, variant: 'success' });
      },

      updateDepartment: (id, patch) => {
        if (get().backendMode === 'firebase') {
          void fb
            .updateDepartment(id, patch)
            .then(() => {
              void fb.recordAuditLog({
                action: 'update_department',
                resourceType: 'departments',
                resourceId: id,
                summary: `Updated department ${patch.name ?? id}`,
              });
              get().pushToast({ title: 'Department updated', variant: 'success' });
            })
            .catch((err) =>
              get().pushToast({
                title: 'Could not update department',
                description: extractErrorMsg(err),
                variant: 'danger',
              })
            );
          return;
        }
        set((s) => ({
          departments: s.departments.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        }));
        get().pushToast({ title: 'Department updated', variant: 'success' });
      },

      deleteDepartment: (id) => {
        if (get().backendMode === 'firebase') {
          void fb
            .deleteDepartment(id)
            .then(() => {
              void fb.recordAuditLog({
                action: 'delete_department',
                resourceType: 'departments',
                resourceId: id,
                summary: `Deleted department ${id}`,
              });
              get().pushToast({ title: 'Department deleted', variant: 'default' });
            })
            .catch((err) =>
              get().pushToast({
                title: 'Could not delete department',
                description: extractErrorMsg(err),
                variant: 'danger',
              })
            );
          return;
        }
        set((s) => ({
          departments: s.departments.filter((d) => d.id !== id),
          rooms: s.rooms.map((r) => (r.departmentId === id ? { ...r, departmentId: null } : r)),
        }));
        get().pushToast({ title: 'Department deleted', variant: 'default' });
      },

      addRoom: (room) => {
        if (get().backendMode === 'firebase') {
          void fb
            .createRoom({
              name: room.name,
              type: room.type,
              floorId: room.floor === 2 ? 'floor_2' : 'floor_1',
              floor: room.floor,
              departmentId: room.departmentId,
              description: room.description,
              capacity: room.capacity,
              ownerId: room.ownerId,
              accessPolicy: room.entryPolicy,
              x: room.x,
              y: room.y,
              width: room.width,
              height: room.height,
              doorSide: room.doorSide,
            })
            .then((newId) => {
              void fb.recordAuditLog({
                action: 'create_room',
                resourceType: 'rooms',
                resourceId: newId,
                summary: `Created room "${room.name}"`,
              });
              get().pushToast({ title: `Room "${room.name}" created`, variant: 'success' });
            })
            .catch((err) =>
              get().pushToast({
                title: 'Could not create room',
                description: extractErrorMsg(err),
                variant: 'danger',
              })
            );
          return;
        }
        set((s) => ({ rooms: [...s.rooms, { ...room, id: uid('room') }] }));
        get().pushToast({ title: `Room "${room.name}" added`, variant: 'success' });
      },

      updateRoom: (id, patch) => {
        if (get().backendMode === 'firebase') {
          void fb
            .updateRoom(id, {
              name: patch.name,
              type: patch.type,
              floor: patch.floor,
              floorId: patch.floor ? (patch.floor === 2 ? 'floor_2' : 'floor_1') : undefined,
              departmentId: patch.departmentId,
              ownerId: patch.ownerId,
              accessPolicy: patch.entryPolicy,
              capacity: patch.capacity,
              description: patch.description,
              x: patch.x,
              y: patch.y,
              width: patch.width,
              height: patch.height,
              doorSide: patch.doorSide,
            })
            .then(() => {
              void fb.recordAuditLog({
                action: 'update_room',
                resourceType: 'rooms',
                resourceId: id,
                summary: `Updated room ${patch.name ?? id}`,
              });
              get().pushToast({ title: 'Room updated in Firestore', variant: 'success' });
            })
            .catch((err) =>
              get().pushToast({
                title: 'Could not update room',
                description: extractErrorMsg(err),
                variant: 'danger',
              })
            );
          return;
        }
        set((s) => ({
          rooms: s.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        }));
        get().pushToast({ title: 'Room updated', variant: 'success' });
      },

      deleteRoom: (id) => {
        if (get().backendMode === 'firebase') {
          void fb
            .deleteRoom(id)
            .then(() => {
              void fb.recordAuditLog({
                action: 'delete_room',
                resourceType: 'rooms',
                resourceId: id,
                summary: `Deleted room ${id}`,
              });
              get().pushToast({ title: 'Room removed', variant: 'default' });
            })
            .catch((err) =>
              get().pushToast({
                title: 'Could not delete room',
                description: extractErrorMsg(err),
                variant: 'danger',
              })
            );
          return;
        }
        set((s) => ({
          rooms: s.rooms.filter((r) => r.id !== id),
          selectedRoomId: s.selectedRoomId === id ? null : s.selectedRoomId,
        }));
        get().pushToast({ title: 'Room removed', variant: 'default' });
      },

      saveOfficeLayout: (rooms) => {
        if (get().backendMode === 'firebase') {
          Promise.all(
            rooms.map((r) =>
              fb.updateRoom(r.id, {
                x: r.x,
                y: r.y,
                width: r.width,
                height: r.height,
                doorSide: r.doorSide,
              })
            )
          )
            .then(() => {
              void fb.recordAuditLog({
                action: 'save_office_layout',
                resourceType: 'rooms',
                resourceId: 'floorplan',
                summary: `Saved architectural layout for ${rooms.length} spaces`,
              });
              get().pushToast({
                title: 'Office layout saved to Firestore',
                description: 'Floor plan geometry synced live across Neuvo Haus.',
                variant: 'success',
              });
            })
            .catch((err) => {
              get().pushToast({
                title: 'Could not save layout',
                description: extractErrorMsg(err),
                variant: 'danger',
              });
            });
          return;
        }
        set({ rooms });
        get().pushToast({
          title: 'Office layout saved locally',
          description: 'Floor plan geometry persisted in browser storage.',
          variant: 'success',
        });
      },

      updatePreferences: (patch) => {
        set((s) => ({ preferences: { ...s.preferences, ...patch } }));
      },

      toggleTheme: () => {
        set((s) => ({
          preferences: {
            ...s.preferences,
            theme: s.preferences.theme === 'light' ? 'dark' : 'light',
          },
        }));
      },

      pushToast: (toast) => {
        const id = uid('toast');
        set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
        setTimeout(() => {
          get().dismissToast(id);
        }, 4200);
      },

      dismissToast: (id) => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      },

      resetDemoData: () => {
        localStorage.removeItem('neuvo-hq-living-office-v2');
        set({
          isAuthenticated: true,
          currentUserId: 'emp_niloy',
          organizations: INITIAL_ORGANIZATIONS,
          currentOrganizationId: 'org_neuvo_haus',
          currentFloor: 1,
          departments: INITIAL_DEPARTMENTS,
          employees: INITIAL_EMPLOYEES,
          rooms: INITIAL_ROOMS,
          knocks: [],
          notifications: INITIAL_NOTIFICATIONS,
          conversations: INITIAL_CONVERSATIONS,
          messages: INITIAL_MESSAGES,
          meetings: INITIAL_MEETINGS,
          preferences: INITIAL_PREFERENCES,
          selectedRoomId: 'room_cabin_shivam',
          activeDepartmentFilter: 'all',
          activeCabinSession: null,
          activeMeetingId: null,
        });
        get().pushToast({
          title: 'Living office restored',
          description: 'Neuvo Haus reset to its default studio layout.',
          variant: 'success',
        });
      },
    }),
    {
      name: 'neuvo-hq-living-office-v2',
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        currentUserId: state.currentUserId,
        organizations: state.organizations,
        currentOrganizationId: state.currentOrganizationId,
        currentFloor: state.currentFloor,
        departments: state.departments,
        employees: state.employees,
        rooms: state.rooms,
        knocks: state.knocks,
        notifications: state.notifications,
        conversations: state.conversations,
        messages: state.messages,
        meetings: state.meetings,
        preferences: state.preferences,
      }),
    }
  )
);
