import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Map,
  Menu,
  Sun,
  Moon,
  LogOut,
  UserCircle,
  Settings,
  Eye,
  Compass,
  Shield,
  ChevronDown,
  CornerDownLeft,
  Keyboard,
  Box,
  Layers,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore } from '../../stores/useSpatialStore';
import { Avatar } from '../ui';
import { PRESENCE_META, getPresenceMeta } from '../../utils/helpers';
import { PresenceStatus } from '../../types';
import { SpatialMiniMap } from './SpatialMiniMap';

export function SpatialHUD() {
  const navigate = useNavigate();
  const {
    employees,
    currentUserId,
    setUserPresence,
    notifications,
    preferences,
    toggleTheme,
    logout,
    setSelectedRoomId,
  } = useAppStore();

  const {
    activeOverlay,
    openOverlay,
    currentZoneName,
    currentZoneSubtitle,
    nearbyInteractable,
    minimapOpen,
    toggleMinimap,
    controlsExpanded,
    toggleControlsExpanded,
    cameraMode,
    toggleCameraMode,
    spaceDimension,
    setSpaceDimension,
  } = useSpatialStore();

  const [presenceOpen, setPresenceOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const currentUser = employees.find((e) => e.id === currentUserId) ?? employees[0];
  const statusMeta = getPresenceMeta(currentUser.status);
  const unreadNotifs = notifications.filter(
    (n) => (n.userId === currentUserId || n.userId === 'all') && !n.read
  ).length;

  const handleTriggerNearby = () => {
    if (!nearbyInteractable) return;
    if (nearbyInteractable.targetRoomId) {
      setSelectedRoomId(nearbyInteractable.targetRoomId);
    }
    openOverlay(nearbyInteractable.overlay, {
      roomId: nearbyInteractable.targetRoomId ?? null,
      departmentId: nearbyInteractable.targetDepartmentId ?? null,
    });
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* =====================================================================
          TOP-LEFT: Compact NEUVO HQ Identity + Current Spatial Zone
      ===================================================================== */}
      <div className="fixed top-4 left-4 sm:top-5 sm:left-5 flex items-center gap-3 pointer-events-auto">
        <button
          type="button"
          onClick={() => openOverlay('pause')}
          title="Open HQ Menu (Esc)"
          className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/94 dark:bg-[#191919]/92 text-[#191919] dark:text-[#F5F5F2] shadow-arch hover:border-[#982D35]/60 transition-colors cursor-pointer"
        >
          <span className="w-6 h-6 rounded-md bg-[#191919] dark:bg-[#F5F5F2] flex items-center justify-center shrink-0">
            <span className="w-2.5 h-2.5 border border-[#F5F5F2] dark:border-[#191919] relative">
              <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 bg-[#982D35]" />
            </span>
          </span>
          <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
            NEUVO HQ
          </span>
        </button>

        <div className="inline-flex items-center p-1 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/94 dark:bg-[#191919]/92 shadow-arch">
          <button
            type="button"
            onClick={() => setSpaceDimension('2d')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              spaceDimension === '2d'
                ? 'bg-[#982D35] text-[#F5F5F2]'
                : 'text-[#777C78] dark:text-[#A0A0A0] hover:text-[#191919] dark:hover:text-[#F5F5F2]'
            }`}
            title="Switch to 2D Living Office floor plan"
          >
            <Layers className="w-3.5 h-3.5" /> 2D
          </button>
          <button
            type="button"
            onClick={() => setSpaceDimension('3d')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              spaceDimension === '3d'
                ? 'bg-[#191919] text-[#F5F5F2] dark:bg-[#F5F5F2] dark:text-[#191919]'
                : 'text-[#777C78] dark:text-[#A0A0A0] hover:text-[#191919] dark:hover:text-[#F5F5F2]'
            }`}
            title="Switch to 3D Virtual Space"
          >
            <Box className="w-3.5 h-3.5" /> 3D
          </button>
        </div>

        <div className="hidden md:flex flex-col px-3.5 py-1.5 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/92 dark:bg-[#191919]/90 shadow-arch">
          <span className="text-xs font-semibold text-[#191919] dark:text-[#F5F5F2] leading-tight">
            {currentZoneName}
          </span>
          <span className="text-[10px] text-[#777C78] dark:text-[#A0A0A0] leading-tight mt-0.5">
            {currentZoneSubtitle}
          </span>
        </div>
      </div>

      {/* =====================================================================
          TOP-RIGHT: Presence Switcher, Notifications, User Profile Menu
      ===================================================================== */}
      <div className="fixed top-4 right-4 sm:top-5 sm:right-5 flex items-center gap-2 pointer-events-auto">
        {/* Presence Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setPresenceOpen((v) => !v);
              setProfileOpen(false);
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/94 dark:bg-[#191919]/92 text-xs font-medium text-[#191919] dark:text-[#F5F5F2] shadow-arch hover:border-[#982D35]/60 transition-colors cursor-pointer"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dotClass}`} />
            <span className="hidden sm:inline">{statusMeta.label}</span>
            <ChevronDown className="w-3 h-3 text-[#777C78]" />
          </button>

          {presenceOpen && (
            <div className="absolute right-0 mt-2 w-48 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/98 dark:bg-[#191919]/96 shadow-arch-float p-1.5 z-40">
              <p className="px-2.5 py-1 text-[10px] font-medium text-[#777C78] dark:text-[#A0A0A0]">
                Presence Status
              </p>
              {(Object.keys(PRESENCE_META) as PresenceStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setUserPresence(currentUser.id, st);
                    setPresenceOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
                    currentUser.status === st
                      ? 'bg-[#191919] text-[#F5F5F2] dark:bg-[#F5F5F2] dark:text-[#191919] font-medium'
                      : 'text-[#191919] dark:text-[#F5F5F2] hover:bg-[#E5E2DC]/60 dark:hover:bg-[#2A2C2A]'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${PRESENCE_META[st].dotClass}`} />
                  <span>{PRESENCE_META[st].label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications */}
        <button
          type="button"
          onClick={() => {
            setPresenceOpen(false);
            setProfileOpen(false);
            openOverlay('notifications');
          }}
          aria-label="Open notifications"
          className="relative flex items-center justify-center w-9 h-9 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/94 dark:bg-[#191919]/92 text-[#191919] dark:text-[#F5F5F2] shadow-arch hover:border-[#982D35]/60 transition-colors cursor-pointer"
        >
          <Bell className="w-4 h-4" />
          {unreadNotifs > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#982D35] text-[#F5F5F2] text-[10px] font-mono tabular-nums font-semibold flex items-center justify-center">
              {unreadNotifs > 9 ? '9+' : unreadNotifs}
            </span>
          )}
        </button>

        {/* User Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setPresenceOpen(false);
            }}
            aria-label="Open profile menu"
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/94 dark:bg-[#191919]/92 text-[#191919] dark:text-[#F5F5F2] shadow-arch hover:border-[#982D35]/60 transition-colors cursor-pointer"
          >
            <Avatar
              initials={currentUser.initials}
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              color={currentUser.avatarColor}
              size="xs"
            />
            <span className="hidden md:inline text-xs font-medium max-w-[100px] truncate">
              {currentUser.name.split(' ')[0]}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/98 dark:bg-[#191919]/96 shadow-arch-float p-1.5 z-40">
              <div className="px-2.5 py-2 border-b border-[#E5E2DC] dark:border-[#2E302E] mb-1">
                <p className="text-xs font-semibold text-[#191919] dark:text-[#F5F5F2] truncate">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-[#777C78] dark:text-[#A0A0A0] truncate">
                  {currentUser.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  openOverlay('profile');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[#191919] dark:text-[#F5F5F2] hover:bg-[#E5E2DC]/60 dark:hover:bg-[#2A2C2A] cursor-pointer"
              >
                <UserCircle className="w-3.5 h-3.5 text-[#777C78]" /> Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  openOverlay('settings');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[#191919] dark:text-[#F5F5F2] hover:bg-[#E5E2DC]/60 dark:hover:bg-[#2A2C2A] cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#777C78]" /> Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  openOverlay('admin');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[#191919] dark:text-[#F5F5F2] hover:bg-[#E5E2DC]/60 dark:hover:bg-[#2A2C2A] cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#777C78]" /> Administration
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleTheme();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[#191919] dark:text-[#F5F5F2] hover:bg-[#E5E2DC]/60 dark:hover:bg-[#2A2C2A] cursor-pointer"
              >
                {preferences.theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-[#777C78]" /> Light Architecture
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-[#777C78]" /> Evening Architecture
                  </>
                )}
              </button>
              <div className="my-1 border-t border-[#E5E2DC] dark:border-[#2E302E]" />
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                  navigate('/');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[#982D35] dark:text-[#F09BA1] hover:bg-[#982D35]/10 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          BOTTOM-CENTER: Contextual World Interaction Prompt
      ===================================================================== */}
      {!activeOverlay && nearbyInteractable && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={handleTriggerNearby}
            className="group flex items-center gap-3 px-4 py-2.5 rounded-xl border border-[#191919]/15 dark:border-[#F5F5F2]/20 bg-[#191919]/92 dark:bg-[#F5F5F2]/94 text-[#F5F5F2] dark:text-[#191919] shadow-arch-float hover:border-[#982D35] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#982D35] text-[#F5F5F2] text-xs font-mono font-semibold">
              E
            </span>
            <div className="text-left">
              <p className="text-xs font-semibold leading-tight">
                {nearbyInteractable.actionHint} · {nearbyInteractable.label}
              </p>
              <p className="text-[10px] opacity-75 leading-tight mt-0.5">
                {nearbyInteractable.subtitle}
              </p>
            </div>
            <CornerDownLeft className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
          </button>
        </div>
      )}

      {/* =====================================================================
          BOTTOM-LEFT: Subtle Movement Controls Guide
      ===================================================================== */}
      <div className="fixed bottom-4 left-4 sm:bottom-5 sm:left-5 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={toggleControlsExpanded}
          title="Toggle controls hint"
          className="flex items-center justify-center w-8 h-8 rounded-lg border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/92 dark:bg-[#191919]/90 text-[#777C78] hover:text-[#191919] dark:hover:text-[#F5F5F2] shadow-arch cursor-pointer"
          aria-label="Toggle controls guide"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        {controlsExpanded && (
          <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-lg border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/92 dark:bg-[#191919]/90 text-[11px] text-[#777C78] dark:text-[#A0A0A0] shadow-arch">
            <span>
              <strong className="font-mono text-[#191919] dark:text-[#F5F5F2]">WASD</strong> Move
            </span>
            <span>
              <strong className="font-mono text-[#191919] dark:text-[#F5F5F2]">Shift</strong> Run
            </span>
            <span>
              <strong className="font-mono text-[#191919] dark:text-[#F5F5F2]">Space</strong> Jump
            </span>
            <span>
              <strong className="font-mono text-[#191919] dark:text-[#F5F5F2]">Drag</strong> Orbit
            </span>
            <span>
              <strong className="font-mono text-[#191919] dark:text-[#F5F5F2]">Scroll</strong> Zoom
            </span>
            <span>
              <strong className="font-mono text-[#191919] dark:text-[#F5F5F2]">E</strong> Interact
            </span>
          </div>
        )}
      </div>

      {/* =====================================================================
          BOTTOM-RIGHT: Compact Spatial Tools (Viewpoint, Floor Map, Menu)
      ===================================================================== */}
      <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={toggleCameraMode}
          title="Switch camera perspective (V)"
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium shadow-arch transition-colors cursor-pointer ${
            cameraMode === 'overview'
              ? 'border-[#982D35] bg-[#191919] text-[#F5F5F2]'
              : 'border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/94 dark:bg-[#191919]/92 text-[#191919] dark:text-[#F5F5F2] hover:border-[#982D35]/60'
          }`}
        >
          {cameraMode === 'overview' ? (
            <Compass className="w-3.5 h-3.5" />
          ) : (
            <Eye className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">
            {cameraMode === 'overview' ? 'Follow View' : 'Overview'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleMinimap}
          title="Toggle spatial floor map (M)"
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium shadow-arch transition-colors cursor-pointer ${
            minimapOpen
              ? 'border-[#982D35] bg-[#191919] text-[#F5F5F2]'
              : 'border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/94 dark:bg-[#191919]/92 text-[#191919] dark:text-[#F5F5F2] hover:border-[#982D35]/60'
          }`}
        >
          <Map className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Map</span>
        </button>

        <button
          type="button"
          onClick={() => openOverlay('pause')}
          title="Open HQ Menu (Esc)"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/94 dark:bg-[#191919]/92 text-xs font-medium text-[#191919] dark:text-[#F5F5F2] shadow-arch hover:border-[#982D35]/60 transition-colors cursor-pointer"
        >
          <Menu className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Menu</span>
        </button>
      </div>

      {/* Optional Interactive Architectural Mini-Map */}
      <SpatialMiniMap />
    </div>
  );
}
