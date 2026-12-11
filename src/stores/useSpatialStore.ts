import { create } from 'zustand';

export type SpatialOverlayType =
  | 'cabin'
  | 'reception'
  | 'noticeboard'
  | 'messages'
  | 'meetings'
  | 'projects'
  | 'workstation'
  | 'department'
  | 'people'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'admin'
  | 'pause';

export interface SpatialInteractable {
  id: string;
  label: string;
  subtitle: string;
  actionHint: string;
  overlay: SpatialOverlayType;
  targetRoomId?: string;
  targetDepartmentId?: string;
  position: [number, number, number];
  radius: number;
}

interface SpatialState {
  spaceDimension: '2d' | '3d';
  activeOverlay: SpatialOverlayType | null;
  activeCabinRoomId: string | null;
  activeDepartmentId: string | null;
  activeAdminSection: 'overview' | 'office' | 'employees' | 'departments' | 'rooms' | 'invites';

  currentZoneName: string;
  currentZoneSubtitle: string;
  nearbyInteractable: SpatialInteractable | null;

  // Throttled transform snapshot for MiniMap only (60fps movement lives inside Three refs)
  playerPosition: [number, number, number];
  playerYaw: number;

  // One-shot teleport target consumed by PlayerController
  teleportRequest: { position: [number, number, number]; yaw?: number; nonce: number } | null;

  // Minimal HUD toggles
  minimapOpen: boolean;
  controlsExpanded: boolean;
  cameraMode: 'third_person' | 'overview';

  // Actions
  openOverlay: (
    overlay: SpatialOverlayType,
    opts?: {
      roomId?: string | null;
      departmentId?: string | null;
      adminSection?: SpatialState['activeAdminSection'];
    }
  ) => void;
  closeOverlay: () => void;
  setActiveAdminSection: (section: SpatialState['activeAdminSection']) => void;
  setCurrentZone: (name: string, subtitle?: string) => void;
  setNearbyInteractable: (item: SpatialInteractable | null) => void;
  updatePlayerSnapshot: (position: [number, number, number], yaw: number) => void;
  requestTeleport: (position: [number, number, number], yaw?: number) => void;
  clearTeleportRequest: () => void;
  toggleMinimap: () => void;
  setMinimapOpen: (open: boolean) => void;
  toggleControlsExpanded: () => void;
  toggleCameraMode: () => void;
  setSpaceDimension: (dim: '2d' | '3d') => void;
  toggleSpaceDimension: () => void;
}

export const useSpatialStore = create<SpatialState>()((set) => ({
  spaceDimension: '2d',
  activeOverlay: null,
  activeCabinRoomId: null,
  activeDepartmentId: null,
  activeAdminSection: 'overview',

  currentZoneName: 'Atrium & Reception',
  currentZoneSubtitle: 'Neuvo Haus · Main Studio HQ',
  nearbyInteractable: null,

  playerPosition: [0, 0, 8.2],
  playerYaw: 0,
  teleportRequest: null,

  minimapOpen: false,
  controlsExpanded: true,
  cameraMode: 'third_person',

  openOverlay: (overlay, opts) =>
    set((s) => ({
      activeOverlay: overlay,
      activeCabinRoomId:
        opts?.roomId !== undefined ? opts.roomId : overlay === 'cabin' ? s.activeCabinRoomId : null,
      activeDepartmentId:
        opts?.departmentId !== undefined
          ? opts.departmentId
          : overlay === 'department'
          ? s.activeDepartmentId
          : null,
      activeAdminSection: opts?.adminSection ?? s.activeAdminSection,
    })),

  closeOverlay: () =>
    set({
      activeOverlay: null,
    }),

  setActiveAdminSection: (section) => set({ activeAdminSection: section }),

  setCurrentZone: (name, subtitle) =>
    set((s) =>
      s.currentZoneName === name && (!subtitle || s.currentZoneSubtitle === subtitle)
        ? s
        : {
            currentZoneName: name,
            currentZoneSubtitle: subtitle ?? s.currentZoneSubtitle,
          }
    ),

  setNearbyInteractable: (item) =>
    set((s) => {
      if (s.nearbyInteractable?.id === item?.id) return s;
      return { nearbyInteractable: item };
    }),

  updatePlayerSnapshot: (position, yaw) =>
    set({
      playerPosition: position,
      playerYaw: yaw,
    }),

  requestTeleport: (position, yaw) =>
    set({
      teleportRequest: { position, yaw, nonce: Date.now() + Math.random() },
    }),

  clearTeleportRequest: () => set({ teleportRequest: null }),

  toggleMinimap: () => set((s) => ({ minimapOpen: !s.minimapOpen })),
  setMinimapOpen: (open) => set({ minimapOpen: open }),
  toggleControlsExpanded: () => set((s) => ({ controlsExpanded: !s.controlsExpanded })),
  toggleCameraMode: () =>
    set((s) => ({
      cameraMode: s.cameraMode === 'third_person' ? 'overview' : 'third_person',
    })),
  setSpaceDimension: (dim) => set({ spaceDimension: dim, activeOverlay: null }),
  toggleSpaceDimension: () =>
    set((s) => ({
      spaceDimension: s.spaceDimension === '3d' ? '2d' : '3d',
      activeOverlay: null,
    })),
}));
