import React, { Suspense, lazy, useEffect, useCallback, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  Compass,
  Users,
  Video,
  MessageSquare,
  Bell,
  Settings,
  Shield,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  LogOut,
  UserCircle,
  ChevronDown,
  Menu,
  X,
  FolderKanban,
  Sparkles,
  ShieldCheck,
  Layers,
  Box,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore, SpatialOverlayType } from '../../stores/useSpatialStore';
import { useFirebase } from '../../contexts/FirebaseContext';
import { Avatar, BrandLogo } from '../ui';
import { PRESENCE_META, formatRelativeTime, getPresenceMeta } from '../../utils/helpers';
import { PresenceStatus } from '../../types';
import { SpatialHUD } from '../spatial/SpatialHUD';
import { ContextualOverlayHost } from '../spatial/ContextualOverlayHost';
import { RoomCallCoordinator } from '../calls/RoomCallCoordinator';
import { KnockSimulationBar } from '../notifications/KnockSimulationBar';

const VirtualHQCanvas = lazy(() => import('../../spatial/VirtualHQCanvas'));

const NAV_ITEMS = [
  { to: '/app/office', label: 'Living Office', icon: Building2 },
  { to: '/app', label: 'Office Overview', icon: Compass, end: true },
  { to: '/app/projects', label: 'Projects & Hub', icon: FolderKanban },
  { to: '/app/people', label: 'People', icon: Users },
  { to: '/app/meetings', label: 'Meetings', icon: Video },
  { to: '/app/messages', label: 'Messages', icon: MessageSquare },
  { to: '/app/notifications', label: 'Notifications', icon: Bell },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

function SpatialCanvasFallback() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#EFECE6] dark:bg-[#151615] text-[#191919] dark:text-[#F5F5F2]">
      <div className="w-10 h-10 rounded-xl bg-[#191919] dark:bg-[#F5F5F2] flex items-center justify-center mb-4">
        <span className="w-4 h-4 border border-[#F5F5F2] dark:border-[#191919] relative">
          <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-[#982D35]" />
        </span>
      </div>
      <p className="text-sm font-semibold tracking-tight">Entering NEUVO HQ 3D</p>
      <p className="text-xs text-[#777C78] dark:text-[#A0A0A0] mt-1">
        Preparing Neuvo Haus 3D architectural space...
      </p>
    </div>
  );
}

function resolveRouteOverlay(pathname: string): {
  overlay: SpatialOverlayType | null;
  adminSection?: 'overview' | 'office' | 'employees' | 'departments' | 'rooms' | 'invites';
} {
  if (pathname === '/app' || pathname === '/app/office') {
    return { overlay: null };
  }
  if (pathname.startsWith('/app/projects')) return { overlay: 'projects' };
  if (pathname.startsWith('/app/people')) return { overlay: 'people' };
  if (pathname.startsWith('/app/meetings')) return { overlay: 'meetings' };
  if (pathname.startsWith('/app/messages')) return { overlay: 'messages' };
  if (pathname.startsWith('/app/notifications')) return { overlay: 'notifications' };
  if (pathname.startsWith('/app/profile')) return { overlay: 'profile' };
  if (pathname.startsWith('/app/settings')) return { overlay: 'settings' };

  if (pathname.startsWith('/admin/office')) return { overlay: 'admin', adminSection: 'office' };
  if (pathname.startsWith('/admin/employees')) return { overlay: 'admin', adminSection: 'employees' };
  if (pathname.startsWith('/admin/departments')) return { overlay: 'admin', adminSection: 'departments' };
  if (pathname.startsWith('/admin/rooms')) return { overlay: 'admin', adminSection: 'rooms' };
  if (pathname.startsWith('/admin/invites')) return { overlay: 'admin', adminSection: 'invites' };
  if (pathname.startsWith('/admin')) return { overlay: 'admin', adminSection: 'overview' };

  return { overlay: null };
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();

  const {
    organizations,
    currentOrganizationId,
    setOrganization,
    departments,
    activeDepartmentFilter,
    setActiveDepartmentFilter,
    employees,
    currentUserId,
    switchDemoUser,
    setUserPresence,
    notifications,
    markAllNotificationsRead,
    conversations,
    preferences,
    toggleTheme,
    logout,
    rooms,
    setSelectedRoomId,
    setFloor,
    backendMode,
    pushToast,
    expireStaleKnocks,
  } = useAppStore();

  const { spaceDimension, setSpaceDimension, openOverlay, closeOverlay } = useSpatialStore();
  const { isFirebaseSession, userRole, needsWorkspaceBootstrap, bootstrapWorkspace } = useFirebase();

  const [bootstrapping, setBootstrapping] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  // Periodically expire pending door knocks after 30s
  useEffect(() => {
    const id = setInterval(() => {
      expireStaleKnocks();
    }, 3000);
    return () => clearInterval(id);
  }, [expireStaleKnocks]);

  // In 3D mode, sync deep-linked routes cleanly to floating contextual overlays
  useEffect(() => {
    if (spaceDimension !== '3d') return;
    const { overlay, adminSection } = resolveRouteOverlay(location.pathname);
    if (overlay) {
      openOverlay(overlay, { adminSection });
    }
  }, [location.pathname, openOverlay, spaceDimension]);

  const handleDismissToSpace = useCallback(() => {
    closeOverlay();
    if (location.pathname !== '/app/office' && location.pathname !== '/app') {
      navigate('/app/office', { replace: true });
    }
  }, [closeOverlay, location.pathname, navigate]);

  const handleSwitchDimension = (dim: '2d' | '3d') => {
    setSpaceDimension(dim);
    if (dim === '3d') {
      navigate('/app/office');
    }
  };

  // =========================================================================
  // 2D LIVING OFFICE MODE (Active Default) — shared values computed safely
  // =========================================================================
  const currentUser = employees.find((e) => e.id === currentUserId) ?? employees[0];
  const currentStatusMeta = getPresenceMeta(currentUser.status);

  const myNotifs = notifications.filter(
    (n) => n.userId === currentUserId || n.userId === 'all'
  );
  const unreadNotifs = myNotifs.filter((n) => !n.read).length;
  const unreadMsgs = conversations
    .filter((c) => c.participantIds.includes(currentUserId))
    .reduce((acc, c) => acc + c.unreadCount, 0);

  const searchResults = searchQuery.trim()
    ? {
        employees: employees.filter(
          (e) =>
            e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            e.title.toLowerCase().includes(searchQuery.toLowerCase())
        ),
        rooms: rooms.filter((r) =>
          r.name.toLowerCase().includes(searchQuery.toLowerCase())
        ),
      }
    : null;

  const isAdminRoute = location.pathname.startsWith('/admin');

  const handleSelectDept = (deptId: string) => {
    setActiveDepartmentFilter(deptId);
    if (location.pathname !== '/app/office' && location.pathname !== '/app') {
      navigate('/app/office');
    }
  };

  return (
    <>
      {spaceDimension === '3d' ? (
        <div className="relative w-screen h-screen overflow-hidden bg-[#EFECE6] dark:bg-[#151615] text-[#191919] dark:text-[#F5F5F2]">
          <Suspense fallback={<SpatialCanvasFallback />}>
            <VirtualHQCanvas />
          </Suspense>

          <SpatialHUD />
          <ContextualOverlayHost onDismissToSpace={handleDismissToSpace} />
        </div>
      ) : (
        <div className="min-h-screen flex bg-[#F5F5F2] dark:bg-[#141514] text-[#191919] dark:text-[#F2F1ED]">
      {/* Left Sidebar: Office Navigation + Departments */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-white dark:bg-[#1B1D1B] border-r border-[#E5E2DC] dark:border-[#2D302D] transition-all duration-150 ${
          collapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-[#E5E2DC] dark:border-[#2D302D]">
          <button
            type="button"
            onClick={() => navigate('/app/office')}
            className="text-left cursor-pointer"
          >
            <BrandLogo compact={collapsed} />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-md text-[#777C78] hover:text-[#191919] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#F5DADC]/65 dark:bg-[#982D35]/20 text-[#982D35] dark:text-[#F5DADC]'
                    : 'text-[#5C615D] dark:text-[#9EA39E] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] hover:text-[#191919] dark:hover:text-[#F2F1ED]'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </span>
              {!collapsed && label === 'Notifications' && unreadNotifs > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#982D35] dark:text-[#F5DADC] font-semibold">
                  {unreadNotifs}
                </span>
              )}
              {!collapsed && label === 'Messages' && unreadMsgs > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#982D35] dark:text-[#F5DADC] font-semibold">
                  {unreadMsgs}
                </span>
              )}
            </NavLink>
          ))}

          {!collapsed && (
            <div className="pt-4 mt-3 border-t border-[#E5E2DC] dark:border-[#2D302D] space-y-1">
              <div className="px-3 pb-1 flex items-center justify-between">
                <span className="text-xs font-medium text-[#777C78] dark:text-[#9EA39E]">
                  Departments
                </span>
                {activeDepartmentFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleSelectDept('all')}
                    className="text-[11px] text-[#982D35] dark:text-[#F5DADC] hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                )}
              </div>
              {departments.map((dept) => {
                const active = activeDepartmentFilter === dept.id;
                const count = employees.filter((e) => e.departmentId === dept.id).length;
                return (
                  <button
                    key={dept.id}
                    type="button"
                    onClick={() => handleSelectDept(active ? 'all' : dept.id)}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F3F1EC] dark:bg-[#242724] text-[#191919] dark:text-[#F2F1ED]'
                        : 'text-[#777C78] dark:text-[#9EA39E] hover:bg-[#F3F1EC]/70 dark:hover:bg-[#242724]/60 hover:text-[#191919] dark:hover:text-[#F2F1ED]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: dept.accentColor }}
                      />
                      <span className="truncate">{dept.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#777C78] dark:text-[#9EA39E]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-3 mt-3 border-t border-[#E5E2DC] dark:border-[#2D302D]">
            <NavLink
              to="/admin"
              className={() =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isAdminRoute
                    ? 'bg-[#F5DADC]/65 dark:bg-[#982D35]/20 text-[#982D35] dark:text-[#F5DADC]'
                    : 'text-[#5C615D] dark:text-[#9EA39E] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] hover:text-[#191919] dark:hover:text-[#F2F1ED]'
                }`
              }
            >
              <Shield className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Administration</span>}
            </NavLink>
          </div>
        </nav>

        {!collapsed &&
          (backendMode === 'firebase' ? (
            <div className="p-3.5 border-t border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC]/60 dark:bg-[#141514]/60 space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#23865B]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Neuvo Haus Live</span>
              </div>
              <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E]">
                Role:{' '}
                <span className="font-mono uppercase font-semibold text-[#191919] dark:text-[#F2F1ED]">
                  {userRole ?? 'member'}
                </span>
              </p>
              {needsWorkspaceBootstrap && (
                <button
                  type="button"
                  disabled={bootstrapping}
                  onClick={async () => {
                    setBootstrapping(true);
                    try {
                      await bootstrapWorkspace();
                      pushToast({
                        title: 'Neuvo Haus floor plan initialized',
                        variant: 'success',
                      });
                    } catch {
                      pushToast({ title: 'Bootstrap failed', variant: 'danger' });
                    } finally {
                      setBootstrapping(false);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#982D35] text-white hover:bg-[#7F242B] cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  {bootstrapping ? 'Setting up...' : 'Initialize Studio Rooms'}
                </button>
              )}
            </div>
          ) : (
            <div className="p-3.5 border-t border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC]/60 dark:bg-[#141514]/60">
              <label
                htmlFor="demo-seat-switcher"
                className="text-xs font-medium text-[#777C78] dark:text-[#9EA39E] block mb-1.5"
              >
                Local preview seat
              </label>
              <select
                id="demo-seat-switcher"
                value={currentUserId}
                onChange={(e) => switchDemoUser(e.target.value)}
                className="w-full text-xs rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-white dark:bg-[#1B1D1B] px-2.5 py-2 text-[#191919] dark:text-[#F2F1ED]"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} — {e.title}
                  </option>
                ))}
              </select>
            </div>
          ))}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white dark:bg-[#1B1D1B] border-b border-[#E5E2DC] dark:border-[#2D302D] px-4 md:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-md text-[#777C78] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {isFirebaseSession ? (
              <div className="text-xs font-semibold bg-[#F3F1EC] dark:bg-[#141514] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg px-3 py-1.5 text-[#191919] dark:text-[#F2F1ED] truncate">
                Neuvo Haus · Main Studio HQ
              </div>
            ) : (
              <select
                value={currentOrganizationId}
                onChange={(e) => setOrganization(e.target.value)}
                aria-label="Select company and office"
                className="text-xs font-semibold bg-[#F3F1EC] dark:bg-[#141514] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg px-3 py-1.5 text-[#191919] dark:text-[#F2F1ED] focus:outline-none focus:border-[#982D35] max-w-[240px] truncate"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} · {org.officeName}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Global Search */}
          <div className="relative hidden sm:block flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#777C78] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find a colleague, cabin, or meeting room..."
              className="w-full text-xs pl-8 pr-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC]/75 dark:bg-[#141514] text-[#191919] dark:text-[#F2F1ED] focus:outline-none focus:border-[#982D35]"
            />
            {searchOpen && searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl shadow-arch-float p-2 z-40 max-h-72 overflow-y-auto">
                {searchResults.rooms.length === 0 && searchResults.employees.length === 0 ? (
                  <p className="text-xs text-[#777C78] p-2">No matching people or rooms.</p>
                ) : (
                  <>
                    {searchResults.rooms.length > 0 && (
                      <div className="mb-2">
                        <p className="text-xs font-medium text-[#777C78] px-2 py-1">
                          Rooms & Cabins
                        </p>
                        {searchResults.rooms.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onMouseDown={() => {
                              setFloor(r.floor);
                              setSelectedRoomId(r.id);
                              setSearchQuery('');
                              navigate('/app/office');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-md text-xs hover:bg-[#F3F1EC] dark:hover:bg-[#242724] flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-medium">{r.name}</span>
                            <span className="text-xs text-[#777C78]">Floor {r.floor}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.employees.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-[#777C78] px-2 py-1">People</p>
                        {searchResults.employees.map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            onMouseDown={() => {
                              setSearchQuery('');
                              if (e.assignedCabinId) {
                                const cabin = rooms.find((r) => r.id === e.assignedCabinId);
                                if (cabin) setFloor(cabin.floor);
                                setSelectedRoomId(e.assignedCabinId);
                                navigate('/app/office');
                              } else {
                                navigate('/app/people');
                              }
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-md text-xs hover:bg-[#F3F1EC] dark:hover:bg-[#242724] flex items-center justify-between cursor-pointer"
                          >
                            <span className="flex items-center gap-2 font-medium">
                              <Avatar
                                initials={e.initials}
                                src={e.avatarUrl}
                                alt={e.name}
                                color={e.avatarColor}
                                status={e.status}
                                size="xs"
                              />
                              {e.name}
                            </span>
                            <span className="text-xs text-[#777C78]">{e.title}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Controls: 2D/3D Switcher, Theme, Notifications, Personal Status */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Prominent 2D / 3D Dimension Switcher */}
            <div
              className="inline-flex items-center p-0.5 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC] dark:bg-[#141514]"
              role="group"
              aria-label="Switch between 2D and 3D office view"
            >
              <button
                type="button"
                onClick={() => handleSwitchDimension('2d')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#982D35] text-white cursor-pointer"
                title="2D Living Office Floor Plan"
              >
                <Layers className="w-3.5 h-3.5" /> 2D
              </button>
              <button
                type="button"
                onClick={() => handleSwitchDimension('3d')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-[#777C78] dark:text-[#9EA39E] hover:text-[#191919] dark:hover:text-[#F2F1ED] cursor-pointer"
                title="Switch to 3D Virtual Headquarters"
              >
                <Box className="w-3.5 h-3.5" /> 3D
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-[#777C78] hover:text-[#191919] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
              title="Toggle light or dark mode"
              aria-label="Toggle light or dark mode"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg text-[#777C78] hover:text-[#191919] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#982D35]" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl shadow-arch-float overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#E5E2DC] dark:border-[#2D302D] flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifications</span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs text-[#982D35] dark:text-[#F5DADC] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
                    {myNotifs.slice(0, 6).map((n) => (
                      <div
                        key={n.id}
                        className={`p-3.5 text-xs ${
                          !n.read ? 'bg-[#F5DADC]/20 dark:bg-[#982D35]/10' : ''
                        }`}
                      >
                        <p className="font-medium text-[#191919] dark:text-[#F2F1ED]">{n.title}</p>
                        <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">{n.body}</p>
                        <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E] mt-1">
                          {formatRelativeTime(n.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate('/app/notifications');
                    }}
                    className="w-full py-2.5 text-center text-xs font-medium text-[#982D35] dark:text-[#F5DADC] border-t border-[#E5E2DC] dark:border-[#2D302D] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
                  >
                    Open notification centre
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-1.5 pr-2 py-1 rounded-lg hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
              >
                <Avatar
                  initials={currentUser.initials}
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  color={currentUser.avatarColor}
                  status={currentUser.status}
                  size="sm"
                />
                <div className="hidden lg:block text-left leading-tight">
                  <p className="text-xs font-semibold text-[#191919] dark:text-[#F2F1ED]">
                    {currentUser.name}
                  </p>
                  <p className={`text-[11px] font-medium ${currentStatusMeta.textClass}`}>
                    {currentStatusMeta.label}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#777C78] hidden lg:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl shadow-arch-float p-2.5 z-40 space-y-2">
                  <div className="px-2 py-1.5 border-b border-[#E5E2DC] dark:border-[#2D302D]">
                    <p className="text-xs font-semibold">{currentUser.name}</p>
                    <p className="text-xs text-[#777C78] dark:text-[#9EA39E] truncate">
                      {currentUser.email}
                    </p>
                  </div>
                  <div className="px-2 py-1">
                    <p className="text-xs font-medium text-[#777C78] dark:text-[#9EA39E] mb-1.5">
                      Set workplace status
                    </p>
                    <div className="grid grid-cols-2 gap-1">
                      {(Object.keys(PRESENCE_META) as PresenceStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setUserPresence(currentUser.id, st)}
                          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs text-left cursor-pointer ${
                            currentUser.status === st
                              ? 'bg-[#F5DADC]/65 dark:bg-[#982D35]/25 font-medium text-[#982D35] dark:text-[#F5DADC]'
                              : 'hover:bg-[#F3F1EC] dark:hover:bg-[#242724]'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${PRESENCE_META[st].dotClass}`}
                          />
                          <span className="truncate">{PRESENCE_META[st].label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="border-t border-[#E5E2DC] dark:border-[#2D302D] pt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/app/profile');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
                    >
                      <UserCircle className="w-3.5 h-3.5" /> Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/app/settings');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" /> Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                        navigate('/');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-[#D84A4A] hover:bg-[#D84A4A]/10 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-5 overflow-x-hidden">
          <Outlet />
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-72 bg-white dark:bg-[#1B1D1B] h-full border-r border-[#E5E2DC] dark:border-[#2D302D] flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E5E2DC] dark:border-[#2D302D]">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      isActive
                        ? 'bg-[#F5DADC]/65 dark:bg-[#982D35]/20 text-[#982D35] dark:text-[#F5DADC]'
                        : 'text-[#5C615D] dark:text-[#9EA39E]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" /> {label}
                </NavLink>
              ))}
              <NavLink
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-[#5C615D] dark:text-[#9EA39E]"
              >
                <Shield className="w-4 h-4" /> Administration
              </NavLink>
            </nav>
            <div className="p-3.5 border-t border-[#E5E2DC] dark:border-[#2D302D]">
              <label className="text-xs font-medium text-[#777C78] block mb-1.5">
                Demo perspective
              </label>
              <select
                value={currentUserId}
                onChange={(e) => {
                  switchDemoUser(e.target.value);
                  setMobileMenuOpen(false);
                }}
                className="w-full text-xs rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC] dark:bg-[#141514] px-2.5 py-2"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      </div>
      )}

      <RoomCallCoordinator />
      <KnockSimulationBar />
    </>
  );
}
