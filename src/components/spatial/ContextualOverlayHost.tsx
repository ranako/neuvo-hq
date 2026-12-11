import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  ArrowLeft,
  Building2,
  Laptop,
  MapPin,
  Users,
  FolderKanban,
  Video,
  MessageSquare,
  Bell,
  Settings,
  UserCircle,
  Shield,
  LogOut,
  Map,
  Sparkles,
  ShieldCheck,
  Megaphone,
  Briefcase,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore, SpatialOverlayType } from '../../stores/useSpatialStore';
import { useFirebase } from '../../contexts/FirebaseContext';
import { getCabinTeleportTarget, STATIC_STATIONS } from '../../spatial/config/worldLayout';
import { Avatar, Button, PresenceLabel } from '../ui';
import { CabinDetailDrawer } from '../cabins/CabinDetailDrawer';
import { PeoplePage } from '../../pages/app/PeoplePage';
import { MeetingsPage } from '../../pages/app/MeetingsPage';
import { MessagesPage } from '../../pages/app/MessagesPage';
import { NotificationsPage } from '../../pages/app/NotificationsPage';
import { ProfilePage, SettingsPage } from '../../pages/app/ProfileAndSettingsPages';
import { WorkspaceHubPage } from '../../pages/app/WorkspaceHubPage';
import {
  AdminDashboardPage,
  AdminDepartmentsPage,
  AdminEmployeesPage,
  AdminRoomsPage,
} from '../../pages/admin/AdminPages';
import { AdminOfficeEditorPage } from '../../pages/admin/AdminOfficeEditorPage';
import { AdminGovernancePage } from '../../pages/admin/AdminGovernancePage';
import { formatRelativeTime } from '../../utils/helpers';

const OVERLAY_META: Record<
  Exclude<SpatialOverlayType, 'pause' | 'cabin'>,
  { title: string; subtitle: string; maxWidth: string }
> = {
  reception: {
    title: 'Reception & Welcome',
    subtitle: 'Neuvo Haus · Digital Headquarters',
    maxWidth: 'max-w-3xl',
  },
  noticeboard: {
    title: 'Architectural Noticeboard',
    subtitle: 'Company Announcements & Knowledge Hub',
    maxWidth: 'max-w-5xl',
  },
  workstation: {
    title: 'Personal Workstation',
    subtitle: 'Assigned Tasks, Focus Hub & Studio Resources',
    maxWidth: 'max-w-5xl',
  },
  department: {
    title: 'Creative Studio & Departments',
    subtitle: 'Department Rosters, Cabins & Active Projects',
    maxWidth: 'max-w-5xl',
  },
  projects: {
    title: 'Projects, Tasks & Hub',
    subtitle: 'Neuvo Haus Collaborative Workspace',
    maxWidth: 'max-w-5xl',
  },
  meetings: {
    title: 'Meeting Suites',
    subtitle: 'Atelier Meeting Room & Conference Hall',
    maxWidth: 'max-w-5xl',
  },
  messages: {
    title: 'Communication Console',
    subtitle: 'Direct & Group Team Messaging',
    maxWidth: 'max-w-5xl',
  },
  people: {
    title: 'People Directory',
    subtitle: 'Colleagues, Live Presence & Cabin Locations',
    maxWidth: 'max-w-5xl',
  },
  notifications: {
    title: 'Notification Centre',
    subtitle: 'Door Knocks, Meetings & Studio Alerts',
    maxWidth: 'max-w-3xl',
  },
  profile: {
    title: 'Personal Profile',
    subtitle: 'Identity, Role & Work Mode',
    maxWidth: 'max-w-3xl',
  },
  settings: {
    title: 'Workspace Settings',
    subtitle: 'Appearance, Notifications & Door Policies',
    maxWidth: 'max-w-3xl',
  },
  admin: {
    title: 'Headquarters Administration',
    subtitle: 'Employees, Departments, Rooms & Governance',
    maxWidth: 'max-w-6xl',
  },
};

function ReceptionPanel({ onDismiss }: { onDismiss: () => void }) {
  const { employees, rooms, notifications, meetings, setSelectedRoomId } = useAppStore();
  const { openOverlay, requestTeleport } = useSpatialStore();

  const inOffice = employees.filter((e) => e.workMode === 'in_office').length;
  const remote = employees.filter((e) => e.workMode === 'remote').length;
  const liveMeetings = meetings.filter((m) => m.status === 'live').length;
  const announcements = notifications
    .filter((n) => n.type === 'announcement' || n.userId === 'all')
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Studio Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E]">
          <p className="text-[11px] text-[#777C78] dark:text-[#A0A0A0]">In Studio</p>
          <p className="text-xl font-semibold tabular-nums mt-1 flex items-center gap-2 text-[#191919] dark:text-[#F5F5F2]">
            <Building2 className="w-4 h-4 text-[#23865B]" /> {inOffice}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E]">
          <p className="text-[11px] text-[#777C78] dark:text-[#A0A0A0]">Working Remotely</p>
          <p className="text-xl font-semibold tabular-nums mt-1 flex items-center gap-2 text-[#191919] dark:text-[#F5F5F2]">
            <Laptop className="w-4 h-4 text-[#3B6E8C]" /> {remote}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E]">
          <p className="text-[11px] text-[#777C78] dark:text-[#A0A0A0]">Live Sessions</p>
          <p className="text-xl font-semibold tabular-nums mt-1 flex items-center gap-2 text-[#191919] dark:text-[#F5F5F2]">
            <Video className="w-4 h-4 text-[#982D35]" /> {liveMeetings}
          </p>
        </div>
      </div>

      {/* Quick Walk-To Destinations */}
      <div className="space-y-2.5">
        <p className="text-xs font-semibold text-[#191919] dark:text-[#F5F5F2]">
          Walk Directly To A Space
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STATIC_STATIONS.filter((s) => s.id !== 'station_reception').map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                requestTeleport(st.standPoint, st.standYaw);
                onDismiss();
              }}
              className="flex items-center justify-between p-3 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E] hover:border-[#982D35]/60 text-left transition-colors cursor-pointer"
            >
              <div>
                <p className="text-xs font-semibold text-[#191919] dark:text-[#F5F5F2]">
                  {st.label}
                </p>
                <p className="text-[11px] text-[#777C78] dark:text-[#A0A0A0] mt-0.5">
                  {st.subtitle}
                </p>
              </div>
              <MapPin className="w-3.5 h-3.5 text-[#777C78] shrink-0" />
            </button>
          ))}
        </div>
      </div>

      {/* Private Cabins Directory */}
      <div className="space-y-2.5">
        <p className="text-xs font-semibold text-[#191919] dark:text-[#F5F5F2]">
          Private Cabins
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {rooms
            .filter((r) => r.type === 'cabin')
            .slice(0, 5)
            .map((cabin) => {
              const owner = employees.find((e) => e.id === cabin.ownerId);
              return (
                <div
                  key={cabin.id}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {owner && (
                      <Avatar
                        initials={owner.initials}
                        src={owner.avatarUrl}
                        alt={owner.name}
                        color={owner.avatarColor}
                        status={owner.status}
                        size="xs"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{cabin.name}</p>
                      <p className="text-[10px] text-[#777C78] dark:text-[#A0A0A0] truncate">
                        {owner?.title ?? 'Studio Suite'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const target = getCabinTeleportTarget(cabin.id, rooms);
                        if (target) requestTeleport(target.position, target.yaw);
                        onDismiss();
                      }}
                      className="px-2 py-1 rounded-md text-[11px] font-medium border border-[#E5E2DC] dark:border-[#2E302E] hover:border-[#982D35] cursor-pointer"
                    >
                      Walk
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoomId(cabin.id);
                        openOverlay('cabin', { roomId: cabin.id });
                      }}
                      className="px-2 py-1 rounded-md text-[11px] font-medium bg-[#191919] text-[#F5F5F2] dark:bg-[#F5F5F2] dark:text-[#191919] cursor-pointer"
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Recent Studio Announcements */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#191919] dark:text-[#F5F5F2]">
            Latest Studio Announcements
          </p>
          <button
            type="button"
            onClick={() => openOverlay('noticeboard')}
            className="text-xs text-[#982D35] dark:text-[#F09BA1] hover:underline cursor-pointer"
          >
            Open Noticeboard
          </button>
        </div>
        <div className="space-y-2">
          {announcements.map((a) => (
            <div
              key={a.id}
              className="p-3.5 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold">{a.title}</p>
                <span className="text-[10px] text-[#777C78]">
                  {formatRelativeTime(a.createdAt)}
                </span>
              </div>
              <p className="text-xs text-[#777C78] dark:text-[#A0A0A0] mt-1">{a.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DepartmentStudioPanel({ onDismiss }: { onDismiss: () => void }) {
  const { departments, employees, rooms, setSelectedRoomId } = useAppStore();
  const { requestTeleport, openOverlay } = useSpatialStore();
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');

  const visibleEmployees =
    selectedDeptId === 'all'
      ? employees
      : employees.filter((e) => e.departmentId === selectedDeptId);

  return (
    <div className="space-y-6">
      {/* Department Selector */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedDeptId('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
            selectedDeptId === 'all'
              ? 'bg-[#191919] text-[#F5F5F2] border-[#191919] dark:bg-[#F5F5F2] dark:text-[#191919]'
              : 'border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E] text-[#777C78]'
          }`}
        >
          All Departments ({employees.length})
        </button>
        {departments.map((dept) => (
          <button
            key={dept.id}
            type="button"
            onClick={() => setSelectedDeptId(dept.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-2 cursor-pointer ${
              selectedDeptId === dept.id
                ? 'bg-[#191919] text-[#F5F5F2] border-[#191919] dark:bg-[#F5F5F2] dark:text-[#191919]'
                : 'border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E] text-[#191919] dark:text-[#F5F5F2]'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: dept.accentColor }}
            />
            {dept.name}
          </button>
        ))}
      </div>

      {/* Team Members in Department */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visibleEmployees.map((emp) => {
          const cabin = rooms.find((r) => r.id === emp.assignedCabinId);
          return (
            <div
              key={emp.id}
              className="p-3.5 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    initials={emp.initials}
                    src={emp.avatarUrl}
                    alt={emp.name}
                    color={emp.avatarColor}
                    status={emp.status}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{emp.name}</p>
                    <p className="text-[11px] text-[#777C78] dark:text-[#A0A0A0] truncate">
                      {emp.title}
                    </p>
                  </div>
                </div>
                <PresenceLabel status={emp.status} />
              </div>
              {cabin && (
                <div className="flex items-center gap-2 pt-2 border-t border-[#E5E2DC] dark:border-[#2E302E]">
                  <button
                    type="button"
                    onClick={() => {
                      const target = getCabinTeleportTarget(cabin.id, rooms);
                      if (target) requestTeleport(target.position, target.yaw);
                      onDismiss();
                    }}
                    className="flex-1 py-1.5 rounded-lg text-[11px] font-medium border border-[#E5E2DC] dark:border-[#2E302E] hover:border-[#982D35] cursor-pointer"
                  >
                    Walk to {cabin.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRoomId(cabin.id);
                      openOverlay('cabin', { roomId: cabin.id });
                    }}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-medium bg-[#191919] text-[#F5F5F2] dark:bg-[#F5F5F2] dark:text-[#191919] cursor-pointer"
                  >
                    Knock
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Projects & Tasks Workspace */}
      <div className="pt-4 border-t border-[#E5E2DC] dark:border-[#2E302E]">
        <WorkspaceHubPage />
      </div>
    </div>
  );
}

function WorkstationPanel() {
  const { employees, currentUserId } = useAppStore();
  const { openOverlay } = useSpatialStore();
  const me = employees.find((e) => e.id === currentUserId) ?? employees[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E]">
        <div className="flex items-center gap-3">
          <Avatar
            initials={me.initials}
            src={me.avatarUrl}
            alt={me.name}
            color={me.avatarColor}
            status={me.status}
            size="md"
          />
          <div>
            <p className="text-sm font-semibold text-[#191919] dark:text-[#F5F5F2]">
              {me.name}’s Workstation
            </p>
            <p className="text-xs text-[#777C78] dark:text-[#A0A0A0]">
              {me.title} · {me.location}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => openOverlay('profile')}>
            <UserCircle className="w-3.5 h-3.5" /> Edit Profile
          </Button>
          <Button size="sm" variant="outline" onClick={() => openOverlay('messages')}>
            <MessageSquare className="w-3.5 h-3.5" /> Messages
          </Button>
        </div>
      </div>

      <WorkspaceHubPage />
    </div>
  );
}

function AdminOverlaySuite() {
  const activeAdminSection = useSpatialStore((s) => s.activeAdminSection);
  const setActiveAdminSection = useSpatialStore((s) => s.setActiveAdminSection);

  const tabs: {
    id: 'overview' | 'employees' | 'departments' | 'rooms' | 'office' | 'invites';
    label: string;
  }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'employees', label: 'Employees' },
    { id: 'departments', label: 'Departments' },
    { id: 'rooms', label: 'Rooms & Cabins' },
    { id: 'office', label: 'Layout Editor' },
    { id: 'invites', label: 'Invites & Audit' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5 pb-3 border-b border-[#E5E2DC] dark:border-[#2E302E]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveAdminSection(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              activeAdminSection === tab.id
                ? 'bg-[#191919] text-[#F5F5F2] dark:bg-[#F5F5F2] dark:text-[#191919]'
                : 'text-[#777C78] hover:text-[#191919] dark:hover:text-[#F5F5F2] hover:bg-[#E5E2DC]/50 dark:hover:bg-[#262826]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeAdminSection === 'overview' && <AdminDashboardPage />}
      {activeAdminSection === 'employees' && <AdminEmployeesPage />}
      {activeAdminSection === 'departments' && <AdminDepartmentsPage />}
      {activeAdminSection === 'rooms' && <AdminRoomsPage />}
      {activeAdminSection === 'office' && <AdminOfficeEditorPage />}
      {activeAdminSection === 'invites' && <AdminGovernancePage />}
    </div>
  );
}

function PauseMenuOverlay({ onResume }: { onResume: () => void }) {
  const navigate = useNavigate();
  const {
    employees,
    currentUserId,
    switchDemoUser,
    backendMode,
    logout,
    pushToast,
  } = useAppStore();
  const { openOverlay, setMinimapOpen } = useSpatialStore();
  const { userRole, needsWorkspaceBootstrap, bootstrapWorkspace } = useFirebase();
  const [bootstrapping, setBootstrapping] = useState(false);

  const navActions: {
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    action: () => void;
  }[] = [
    {
      label: 'Reception & Directory',
      desc: 'Studio pulse & quick walk shortcuts',
      icon: Building2,
      action: () => openOverlay('reception'),
    },
    {
      label: 'People & Cabins',
      desc: 'Find colleagues & walk to their doors',
      icon: Users,
      action: () => openOverlay('people'),
    },
    {
      label: 'Projects & Tasks',
      desc: 'Studio projects, sprints & docs',
      icon: FolderKanban,
      action: () => openOverlay('projects'),
    },
    {
      label: 'Meeting Suites',
      desc: 'Atelier Room & Conference Hall',
      icon: Video,
      action: () => openOverlay('meetings'),
    },
    {
      label: 'Messages',
      desc: 'Direct & group team channels',
      icon: MessageSquare,
      action: () => openOverlay('messages'),
    },
    {
      label: 'Noticeboard',
      desc: 'Company announcements & guides',
      icon: Megaphone,
      action: () => openOverlay('noticeboard'),
    },
    {
      label: 'Personal Workstation',
      desc: 'Your tasks & daily focus',
      icon: Briefcase,
      action: () => openOverlay('workstation'),
    },
    {
      label: 'Notifications',
      desc: 'Incoming door knocks & alerts',
      icon: Bell,
      action: () => openOverlay('notifications'),
    },
    {
      label: 'Settings',
      desc: 'Theme, audio & door policies',
      icon: Settings,
      action: () => openOverlay('settings'),
    },
    {
      label: 'Administration',
      desc: 'Manage team, rooms & governance',
      icon: Shield,
      action: () => openOverlay('admin'),
    },
  ];

  return (
    <div className="w-full max-w-2xl rounded-2xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/98 dark:bg-[#191919]/96 shadow-arch-float overflow-hidden">
      <div className="px-6 py-5 border-b border-[#E5E2DC] dark:border-[#2E302E] flex items-center justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#777C78] dark:text-[#A0A0A0]">
            Neuvo Haus · Digital Headquarters
          </p>
          <h2 className="text-lg font-semibold text-[#191919] dark:text-[#F5F5F2] mt-0.5">
            Spatial Navigation
          </h2>
        </div>
        <button
          type="button"
          onClick={onResume}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#191919] text-[#F5F5F2] dark:bg-[#F5F5F2] dark:text-[#191919] hover:opacity-90 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Return to 3D Space
        </button>
      </div>

      <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {navActions.map(({ label, desc, icon: Icon, action }) => (
            <button
              key={label}
              type="button"
              onClick={action}
              className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E] hover:border-[#982D35]/60 text-left transition-colors cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-[#F5F5F2] dark:bg-[#262826] flex items-center justify-center shrink-0 text-[#191919] dark:text-[#F5F5F2]">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#191919] dark:text-[#F5F5F2]">
                  {label}
                </p>
                <p className="text-[11px] text-[#777C78] dark:text-[#A0A0A0] mt-0.5 truncate">
                  {desc}
                </p>
              </div>
            </button>
          ))}
        </div>

        {/* Session Footer: Live Firebase Status OR Local Preview Perspective Switcher */}
        <div className="pt-4 border-t border-[#E5E2DC] dark:border-[#2E302E] flex flex-wrap items-center justify-between gap-3">
          {backendMode === 'firebase' ? (
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#23865B]">
                <ShieldCheck className="w-4 h-4" /> Neuvo Haus Live ({userRole ?? 'member'})
              </span>
              {needsWorkspaceBootstrap && (
                <button
                  type="button"
                  disabled={bootstrapping}
                  onClick={async () => {
                    setBootstrapping(true);
                    try {
                      await bootstrapWorkspace();
                      pushToast({ title: 'Studio rooms initialized', variant: 'success' });
                    } catch {
                      pushToast({ title: 'Bootstrap failed', variant: 'danger' });
                    } finally {
                      setBootstrapping(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#982D35] text-white cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  {bootstrapping ? 'Setting up...' : 'Initialize Studio Rooms'}
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label
                htmlFor="pause-seat-switcher"
                className="text-xs text-[#777C78] dark:text-[#A0A0A0]"
              >
                Preview seat:
              </label>
              <select
                id="pause-seat-switcher"
                value={currentUserId}
                onChange={(e) => switchDemoUser(e.target.value)}
                className="text-xs rounded-lg border border-[#E5E2DC] dark:border-[#2E302E] bg-white dark:bg-[#1E201E] px-2.5 py-1.5 text-[#191919] dark:text-[#F5F5F2]"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} — {e.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMinimapOpen(true);
                onResume();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E5E2DC] dark:border-[#2E302E] hover:border-[#982D35] cursor-pointer"
            >
              <Map className="w-3.5 h-3.5" /> Floor Map
            </button>
            <button
              type="button"
              onClick={() => {
                onResume();
                logout();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#982D35] dark:text-[#F09BA1] border border-[#982D35]/30 hover:bg-[#982D35]/10 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ContextualOverlayHost({ onDismissToSpace }: { onDismissToSpace: () => void }) {
  const activeOverlay = useSpatialStore((s) => s.activeOverlay);
  const activeCabinRoomId = useSpatialStore((s) => s.activeCabinRoomId);
  const requestTeleport = useSpatialStore((s) => s.requestTeleport);
  const rooms = useAppStore((s) => s.rooms);

  if (!activeOverlay) return null;

  // Pause Menu (Esc)
  if (activeOverlay === 'pause') {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#191919]/30"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onDismissToSpace();
        }}
      >
        <PauseMenuOverlay onResume={onDismissToSpace} />
      </div>
    );
  }

  // Floating Cabin Inspection & Knock Panel (anchored cleanly to right side so 3D cabin remains visible!)
  if (activeOverlay === 'cabin') {
    const targetRoomId = activeCabinRoomId ?? useAppStore.getState().selectedRoomId;
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-end p-4 sm:p-6 bg-[#191919]/16"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onDismissToSpace();
        }}
      >
        <div className="flex flex-col max-h-[86vh] gap-2">
          <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/96 dark:bg-[#191919]/95 shadow-arch">
            <button
              type="button"
              onClick={() => {
                if (targetRoomId) {
                  const target = getCabinTeleportTarget(targetRoomId, rooms);
                  if (target) requestTeleport(target.position, target.yaw);
                }
                onDismissToSpace();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#191919] dark:text-[#F5F5F2] hover:text-[#982D35] cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" /> Walk to Doorway
            </button>
            <button
              type="button"
              onClick={onDismissToSpace}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#777C78] hover:text-[#191919] dark:hover:text-[#F5F5F2] cursor-pointer"
            >
              Return to 3D <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-y-auto rounded-xl shadow-arch-float">
            <CabinDetailDrawer />
          </div>
        </div>
      </div>
    );
  }

  const meta = OVERLAY_META[activeOverlay];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#191919]/28"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onDismissToSpace();
      }}
    >
      <div
        className={`w-full ${meta.maxWidth} max-h-[86vh] flex flex-col rounded-2xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/98 dark:bg-[#161716]/97 text-[#191919] dark:text-[#F5F5F2] shadow-arch-float overflow-hidden`}
      >
        {/* Crisp Minimal Architectural Panel Header */}
        <div className="px-6 py-4 border-b border-[#E5E2DC] dark:border-[#2E302E] bg-white/90 dark:bg-[#1B1D1B]/95 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] text-[#777C78] dark:text-[#A0A0A0]">{meta.subtitle}</p>
            <h2 className="text-base font-semibold tracking-tight text-[#191919] dark:text-[#F5F5F2]">
              {meta.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onDismissToSpace}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2] dark:bg-[#232523] hover:border-[#982D35] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>3D Space</span>
            <span className="hidden sm:inline text-[10px] font-mono text-[#777C78] ml-0.5">
              ESC
            </span>
          </button>
        </div>

        {/* Scrollable Live SaaS Module Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {activeOverlay === 'reception' && <ReceptionPanel onDismiss={onDismissToSpace} />}
          {activeOverlay === 'noticeboard' && <WorkspaceHubPage />}
          {activeOverlay === 'workstation' && <WorkstationPanel />}
          {activeOverlay === 'department' && (
            <DepartmentStudioPanel onDismiss={onDismissToSpace} />
          )}
          {activeOverlay === 'projects' && <WorkspaceHubPage />}
          {activeOverlay === 'meetings' && <MeetingsPage />}
          {activeOverlay === 'messages' && <MessagesPage />}
          {activeOverlay === 'people' && <PeoplePage />}
          {activeOverlay === 'notifications' && <NotificationsPage />}
          {activeOverlay === 'profile' && <ProfilePage />}
          {activeOverlay === 'settings' && <SettingsPage />}
          {activeOverlay === 'admin' && <AdminOverlaySuite />}
        </div>
      </div>
    </div>
  );
}
