import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  AnnouncementDoc,
  bootstrapNeuvoHausOffice,
  claimAssignedCabinOnLogin,
  ConversationDoc,
  DepartmentDoc,
  DirectoryProfileDoc,
  ensureTeamConversationJoined,
  getOwnUserProfile,
  isPresenceRecordOnline,
  KnowledgeArticleDoc,
  KnockDoc,
  MeetingDoc,
  NeuvoRole,
  NotificationDoc,
  PresenceRecord,
  ProjectDoc,
  recordAuditLog,
  resolveAndActivateUser,
  RoomDoc,
  startPresenceTracking,
  subscribeAllPresence,
  subscribeAnnouncements,
  subscribeDepartments,
  subscribeDirectoryProfiles,
  subscribeKnowledgeArticles,
  subscribeMeetings,
  subscribeMyConversations,
  subscribeMyKnocks,
  subscribeMyNotifications,
  subscribeProjectsForUser,
  subscribeRooms,
  subscribeToAuthChanges,
  syncFourAdminOfficeLayout,
  tsToMillis,
  UserProfileDoc,
} from '../services/firebase';
import { useAppStore } from '../stores/useAppStore';
import {
  AppNotification,
  Conversation,
  Department,
  Employee,
  KnockRequest,
  MeetingRoomSession,
  NotificationType,
  OfficeRoom,
  PresenceStatus,
  UserRole,
} from '../types';
import { getInitials } from '../utils/helpers';
import { CORE_ADMIN_SEATS } from '../data/mockData';

export type AuthGateStatus =
  | 'loading'
  | 'signed_out'
  | 'active'
  | 'needs_verification'
  | 'not_invited'
  | 'inactive';

interface FirebaseContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfileDoc | null;
  authStatus: AuthGateStatus;
  authMessage: string | null;
  isFirebaseSession: boolean;
  userRole: NeuvoRole | null;
  isOwner: boolean;
  isAdminOrOwner: boolean;
  projects: ProjectDoc[];
  announcements: AnnouncementDoc[];
  knowledgeArticles: KnowledgeArticleDoc[];
  presenceMap: Record<string, PresenceRecord>;
  needsWorkspaceBootstrap: boolean;
  refreshProfile: () => Promise<void>;
  bootstrapWorkspace: () => Promise<{ alreadySeeded: boolean }>;
  syncFourAdminLayout: () => Promise<{ updated: number; removed: number }>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

const AVATAR_PALETTE = ['#982D35', '#23865B', '#6B5876', '#B87424', '#3B6E8C', '#4E6B5C'];

function colorForUid(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) % AVATAR_PALETTE.length;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function mapRoleToUi(role: NeuvoRole): UserRole {
  if (role === 'owner' || role === 'administrator') return 'admin';
  if (role === 'manager') return 'manager';
  return 'member';
}

function mapPresenceToUi(
  record: PresenceRecord | undefined,
  workMode: 'in_office' | 'remote' | undefined,
  isCurrentUser: boolean,
  nowMs: number
): PresenceStatus {
  if (!record) {
    if (isCurrentUser) return workMode === 'remote' ? 'remote' : 'in_office';
    return 'offline';
  }
  if (!isCurrentUser && !isPresenceRecordOnline(record, nowMs)) {
    return 'offline';
  }
  if (record.connectionState === 'offline' || record.status === 'offline') return 'offline';
  if (record.status === 'in_meeting') return 'in_meeting';
  if (record.status === 'away') return 'away';
  if (record.status === 'busy' || record.status === 'dnd') return 'busy';
  if (record.location === 'remote' || workMode === 'remote') return 'remote';
  return 'in_office';
}

function mapNotifType(type: NotificationDoc['type']): NotificationType {
  if (type === 'new_message') return 'message';
  if (type === 'knock_request') return 'knock_request';
  if (type === 'knock_accepted') return 'knock_accepted';
  if (type === 'knock_rejected') return 'knock_rejected';
  if (type === 'meeting_invite' || type === 'meeting_updated') return 'meeting_invite';
  return 'announcement';
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthGateStatus>('loading');
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectDoc[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementDoc[]>([]);
  const [knowledgeArticles, setKnowledgeArticles] = useState<KnowledgeArticleDoc[]>([]);
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceRecord>>({});
  const [roomsLoadedCount, setRoomsLoadedCount] = useState<number | null>(null);

  const directoryRef = useRef<DirectoryProfileDoc[]>([]);
  const presenceRef = useRef<Record<string, PresenceRecord>>({});
  const profileRef = useRef<UserProfileDoc | null>(null);
  const prevOnlineUidsRef = useRef<Set<string> | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  const syncEmployeesToStore = useCallback(() => {
    const profile = profileRef.current;
    if (!profile) return;

    const dirList = directoryRef.current;
    const pMap = presenceRef.current;
    const nowMs = Date.now();

    const merged: Employee[] = dirList.map((d) => {
      const isMe = d.uid === profile.uid;
      const rec = pMap[d.uid];
      const workMode = d.workMode === 'remote' ? 'remote' : 'in_office';
      const seatFallback = CORE_ADMIN_SEATS.find(
        (s) => s.cabinId === d.assignedCabinId
      );
      return {
        id: d.uid,
        name: d.displayName || 'Neuvo Member',
        email: isMe ? profile.email : 'Protected · Neuvo Haus',
        title: d.jobTitle || 'Studio Member',
        departmentId: d.departmentId || 'dept_mgmt',
        role: mapRoleToUi(d.role),
        status: mapPresenceToUi(rec, workMode, isMe, nowMs),
        workMode,
        assignedCabinId: d.assignedCabinId ?? null,
        initials: getInitials(d.displayName || 'NM'),
        avatarColor: seatFallback?.avatarColor ?? colorForUid(d.uid),
        avatarUrl: d.photoURL || seatFallback?.avatarUrl || undefined,
        bio: d.bio || 'Member of Neuvo Haus HQ.',
        location: d.location || 'Neuvo Haus Studio',
        timezone: d.timezone || 'IST (UTC+5:30)',
      };
    });

    // Guarantee current signed-in user is always present in store even during initial sync
    if (!merged.some((e) => e.id === profile.uid)) {
      const workMode = profile.workMode === 'remote' ? 'remote' : 'in_office';
      merged.unshift({
        id: profile.uid,
        name: profile.displayName || 'Neuvo Member',
        email: profile.email,
        title: profile.jobTitle || 'Studio Member',
        departmentId: profile.departmentId || 'dept_mgmt',
        role: mapRoleToUi(profile.role),
        status: mapPresenceToUi(pMap[profile.uid], workMode, true, nowMs),
        workMode,
        assignedCabinId: profile.assignedCabinId ?? null,
        initials: getInitials(profile.displayName || 'NM'),
        avatarColor: colorForUid(profile.uid),
        avatarUrl: profile.photoURL || undefined,
        bio: profile.bio || 'Member of Neuvo Haus HQ.',
        location: profile.location || 'Neuvo Haus Studio',
        timezone: profile.timezone || 'IST (UTC+5:30)',
      });
    }

    // Detect live offline -> online transitions for colleagues (after initial snapshot settles)
    const currentOnlineUids = new Set(
      merged.filter((e) => e.id !== profile.uid && e.status !== 'offline').map((e) => e.id)
    );
    if (prevOnlineUidsRef.current !== null && dirList.length > 0) {
      for (const emp of merged) {
        if (
          emp.id !== profile.uid &&
          emp.status !== 'offline' &&
          !prevOnlineUidsRef.current.has(emp.id)
        ) {
          useAppStore.getState().pushToast({
            title: `${emp.name} is now online`,
            description: 'Live presence updated — their cabin is now reachable.',
            variant: 'success',
          });
        }
      }
      prevOnlineUidsRef.current = currentOnlineUids;
    } else if (dirList.length > 0) {
      prevOnlineUidsRef.current = currentOnlineUids;
    }

    useAppStore.getState().hydrateFirebaseState({
      employees: merged,
      currentUserId: profile.uid,
      isAuthenticated: true,
    });
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!firebaseUser) return;
    const latest = await getOwnUserProfile(firebaseUser.uid);
    if (latest) {
      profileRef.current = latest;
      setUserProfile(latest);
      useAppStore.getState().setBackendMode('firebase', latest.role);
      syncEmployeesToStore();
    }
  }, [firebaseUser, syncEmployeesToStore]);

  const bootstrapWorkspace = useCallback(async () => {
    const res = await bootstrapNeuvoHausOffice();
    if (!res.alreadySeeded) {
      await recordAuditLog({
        action: 'bootstrap_workspace',
        resourceType: 'workspaceConfig',
        resourceId: 'neuvo_haus',
        summary: 'Initialized Neuvo Haus departments, floors, and studio layout',
      });
    }
    return res;
  }, []);

  const syncFourAdminLayout = useCallback(async () => {
    const res = await syncFourAdminOfficeLayout();
    await recordAuditLog({
      action: 'sync_four_admin_layout',
      resourceType: 'rooms',
      resourceId: 'neuvo_haus_4_admins',
      summary: `Synced 4-admin floor plan (updated ${res.updated}, removed ${res.removed})`,
    });
    return res;
  }, []);

  // 1. Auth state listener
  useEffect(() => {
    let cancelled = false;
    const unsub = subscribeToAuthChanges(async (fbUser) => {
      if (cancelled) return;
      setFirebaseUser(fbUser);

      if (!fbUser) {
        profileRef.current = null;
        prevOnlineUidsRef.current = null;
        seenNotifIdsRef.current = null;
        setUserProfile(null);
        setAuthStatus('signed_out');
        setAuthMessage(null);
        setProjects([]);
        setAnnouncements([]);
        setKnowledgeArticles([]);
        setPresenceMap({});
        setRoomsLoadedCount(null);
        if (useAppStore.getState().backendMode === 'firebase') {
          useAppStore.getState().setBackendMode('local', null);
        }
        setAuthReady(true);
        return;
      }

      try {
        const result = await resolveAndActivateUser(fbUser);
        if (cancelled) return;
        setAuthStatus(result.status);
        setAuthMessage(result.message ?? null);

        if (result.status === 'active' && result.profile) {
          profileRef.current = result.profile;
          setUserProfile(result.profile);
          useAppStore.getState().setBackendMode('firebase', result.profile.role);
          syncEmployeesToStore();
        } else {
          profileRef.current = null;
          setUserProfile(null);
          if (useAppStore.getState().backendMode === 'firebase') {
            useAppStore.getState().setBackendMode('local', null);
          }
        }
      } catch (err) {
        console.error('Auth resolution error:', err);
        if (!cancelled) {
          setAuthStatus('signed_out');
          setAuthMessage(err instanceof Error ? err.message : 'Unable to verify session.');
        }
      } finally {
        if (!cancelled) {
          setAuthReady(true);
        }
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [syncEmployeesToStore]);

  // 2. Live Firestore & Realtime Presence subscriptions (STRICTLY gated on active verified user)
  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile || !userProfile.isActive) {
      return;
    }

    const uid = userProfile.uid;
    const isAdminOrOwner =
      userProfile.role === 'owner' || userProfile.role === 'administrator';

    // Ensure every active admin is automatically joined into the shared Neuvo Haus Team chat
    void ensureTeamConversationJoined().catch(() => {});

    const stopPresence = startPresenceTracking({
      initialStatus: 'available',
      initialLocation: userProfile.workMode === 'remote' ? 'remote' : 'personal_cabin',
      roomId: userProfile.assignedCabinId ?? null,
    });

    // Periodic staleness re-evaluator so crashed/closed tabs flip colleagues offline without reload
    const stalenessInterval = window.setInterval(() => {
      syncEmployeesToStore();
    }, 10_000);

    const unsubs: Array<() => void> = [
      stopPresence,
      () => window.clearInterval(stalenessInterval),
    ];

    unsubs.push(
      subscribeAllPresence((map) => {
        presenceRef.current = map;
        setPresenceMap(map);
        syncEmployeesToStore();
      })
    );

    unsubs.push(
      subscribeDirectoryProfiles((profiles) => {
        directoryRef.current = profiles;
        syncEmployeesToStore();
      })
    );

    unsubs.push(
      subscribeDepartments((docs: DepartmentDoc[]) => {
        const mapped: Department[] = docs.map((d) => ({
          id: d.id,
          name: d.name,
          code: d.code || d.name.slice(0, 3).toUpperCase(),
          description: d.description,
          accentColor: d.accentColor || '#982D35',
        }));
        if (mapped.length > 0) {
          useAppStore.getState().hydrateFirebaseState({ departments: mapped });
        }
      })
    );

    let autoBootstrapAttempted = false;
    let fourAdminSyncAttempted = false;
    let cabinClaimAttempted = false;

    unsubs.push(
      subscribeRooms((docs: RoomDoc[]) => {
        setRoomsLoadedCount(docs.length);

        // On a brand-new empty Firestore project, automatically bootstrap the 4-admin office once for Owners
        if (docs.length === 0 && isAdminOrOwner && !autoBootstrapAttempted) {
          autoBootstrapAttempted = true;
          void bootstrapNeuvoHausOffice().catch((err) => {
            console.warn('Auto workspace bootstrap skipped:', err);
          });
          return;
        }

        // Ensure Aatmaja's Cabin & 4-admin layout exist in Firestore even on workspaces seeded earlier
        if (
          docs.length > 0 &&
          isAdminOrOwner &&
          !fourAdminSyncAttempted &&
          !docs.some((r) => r.id === 'room_cabin_aatmaja')
        ) {
          fourAdminSyncAttempted = true;
          void syncFourAdminOfficeLayout().catch((err) => {
            console.warn('Auto 4-admin layout sync skipped:', err);
          });
        }

        // Automatically bind the signed-in admin's assigned cabin to their live Firebase UID
        if (userProfile.assignedCabinId && !cabinClaimAttempted) {
          const myCabin = docs.find((r) => r.id === userProfile.assignedCabinId);
          if (myCabin) {
            cabinClaimAttempted = true;
            if (myCabin.ownerId !== uid || !(myCabin.occupantIds ?? []).includes(uid)) {
              void claimAssignedCabinOnLogin(userProfile.assignedCabinId, uid).catch(() => {});
            }
          }
        }

        const mapped: OfficeRoom[] = docs.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          floor: r.floor,
          departmentId: r.departmentId ?? null,
          ownerId: r.ownerId ?? null,
          entryPolicy: r.accessPolicy,
          capacity: r.capacity,
          occupantIds: r.occupantIds ?? [],
          description: r.description ?? '',
          locked: r.accessPolicy === 'private' || r.accessPolicy === 'dnd',
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          doorSide: r.doorSide,
        }));
        useAppStore.getState().hydrateFirebaseState({ rooms: mapped });
      })
    );

    unsubs.push(
      subscribeMyKnocks(uid, (docs: KnockDoc[]) => {
        const mapped: KnockRequest[] = docs.map((k) => ({
          id: k.id,
          requesterId: k.senderId,
          targetOwnerId: k.receiverId,
          roomId: k.roomId,
          status: k.status,
          createdAt: tsToMillis(k.createdAt),
          expiresAt: k.expiresAt,
          note: k.message,
        }));
        useAppStore.getState().hydrateFirebaseState({ knocks: mapped });
      })
    );

    unsubs.push(
      subscribeMyConversations(uid, (docs: ConversationDoc[]) => {
        const mapped: Conversation[] = docs.map((c) => ({
          id: c.id,
          participantIds: c.participantIds,
          unreadCount: 0,
          lastMessageAt: tsToMillis(c.lastMessageAt ?? c.updatedAt),
          type: c.type,
          title: c.title,
          lastMessage: c.lastMessage,
        }));
        useAppStore.getState().hydrateFirebaseState({ conversations: mapped });
      })
    );

    unsubs.push(
      subscribeMeetings((docs: MeetingDoc[]) => {
        const mapped: MeetingRoomSession[] = docs.map((m) => ({
          id: m.id,
          roomId: m.roomId,
          title: m.title,
          hostId: m.organizerId,
          description: m.description ?? '',
          scheduledTime: m.scheduledAt,
          status:
            m.status === 'live'
              ? 'live'
              : m.status === 'scheduled'
              ? 'scheduled'
              : 'available',
          participantIds: m.participantIds ?? [],
        }));
        useAppStore.getState().hydrateFirebaseState({ meetings: mapped });
      })
    );

    unsubs.push(
      subscribeMyNotifications(uid, (docs: NotificationDoc[]) => {
        const mapped: AppNotification[] = docs.map((n) => ({
          id: n.id,
          userId: n.recipientId,
          type: mapNotifType(n.type),
          title: n.title,
          body: n.message,
          createdAt: tsToMillis(n.createdAt),
          read: n.isRead,
          relatedKnockId: n.type.startsWith('knock_') ? (n.referenceId ?? undefined) : undefined,
        }));

        if (seenNotifIdsRef.current === null) {
          seenNotifIdsRef.current = new Set(docs.map((d) => d.id));
        } else {
          for (const d of docs) {
            if (!seenNotifIdsRef.current.has(d.id)) {
              seenNotifIdsRef.current.add(d.id);
              if (!d.isRead && (d.type === 'new_message' || d.type === 'knock_accepted')) {
                useAppStore.getState().pushToast({
                  title: d.title,
                  description: d.message,
                  variant: d.type === 'knock_accepted' ? 'success' : 'default',
                });
              }
            }
          }
        }

        useAppStore.getState().hydrateFirebaseState({ notifications: mapped });
      })
    );

    unsubs.push(
      subscribeProjectsForUser(uid, isAdminOrOwner, (docs) => {
        setProjects(docs);
      })
    );

    unsubs.push(
      subscribeAnnouncements((docs) => {
        setAnnouncements(docs);
      })
    );

    unsubs.push(
      subscribeKnowledgeArticles((docs) => {
        setKnowledgeArticles(docs);
      })
    );

    return () => {
      unsubs.forEach((fn) => {
        try {
          fn();
        } catch {
          // ignore cleanup errors
        }
      });
    };
  }, [authReady, firebaseUser, userProfile, syncEmployeesToStore]);

  const userRole = userProfile?.role ?? null;
  const isOwner = userRole === 'owner';
  const isAdminOrOwner = userRole === 'owner' || userRole === 'administrator';
  const isFirebaseSession = Boolean(authReady && firebaseUser && userProfile?.isActive);
  const needsWorkspaceBootstrap = isFirebaseSession && isAdminOrOwner && roomsLoadedCount === 0;

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        authStatus,
        authMessage,
        isFirebaseSession,
        userRole,
        isOwner,
        isAdminOrOwner,
        projects,
        announcements,
        knowledgeArticles,
        presenceMap,
        needsWorkspaceBootstrap,
        refreshProfile,
        bootstrapWorkspace,
        syncFourAdminLayout,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
