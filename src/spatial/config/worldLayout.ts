import { OfficeRoom } from '../../types';
import { SpatialInteractable, SpatialOverlayType } from '../../stores/useSpatialStore';

export const WORLD_BOUNDS = {
  halfWidth: 23.2,
  halfDepth: 17.2,
  wallHeight: 5.2,
} as const;

export const PLAYER_SPAWN: [number, number, number] = [0, 0, 8.8];

export interface CabinSlotConfig {
  slotIndex: number;
  center: [number, number, number];
  size: [number, number]; // width (x), depth (z)
  doorSide: 'east' | 'west';
  standPoint: [number, number, number]; // Where player stands outside door to knock
  standYaw: number;
}

/**
 * 4 symmetrical architectural glass-walled private cabins flanking the West and East wings:
 * - West Wing: Niloy's Cabin, Shivam's Cabin
 * - East Wing: Kenil's Cabin, Aatmaja's Cabin (next to Creative Studio)
 */
export const CABIN_SLOT_ORDER = [
  'room_cabin_niloy',
  'room_cabin_shivam',
  'room_cabin_kenil',
  'room_cabin_aatmaja',
] as const;

export const CABIN_SLOTS: CabinSlotConfig[] = [
  {
    slotIndex: 0,
    center: [-16.6, 0, -5.2],
    size: [5.6, 5.2],
    doorSide: 'east',
    standPoint: [-12.5, 0, -5.2],
    standYaw: Math.PI / 2,
  },
  {
    slotIndex: 1,
    center: [-16.6, 0, 1.4],
    size: [5.6, 5.2],
    doorSide: 'east',
    standPoint: [-12.5, 0, 1.4],
    standYaw: Math.PI / 2,
  },
  {
    slotIndex: 2,
    center: [16.6, 0, -5.2],
    size: [5.6, 5.2],
    doorSide: 'west',
    standPoint: [12.5, 0, -5.2],
    standYaw: -Math.PI / 2,
  },
  {
    slotIndex: 3,
    center: [16.6, 0, 1.4],
    size: [5.6, 5.2],
    doorSide: 'west',
    standPoint: [12.5, 0, 1.4],
    standYaw: -Math.PI / 2,
  },
];

export function getOrderedCabinRooms(rooms: OfficeRoom[]): OfficeRoom[] {
  const cabins = rooms.filter((r) => r.type === 'cabin');
  const orderMap = new Map<string, number>(
    CABIN_SLOT_ORDER.map((id, idx) => [id, idx])
  );
  return [...cabins]
    .sort((a, b) => {
      const ia = orderMap.get(a.id) ?? 99;
      const ib = orderMap.get(b.id) ?? 99;
      if (ia !== ib) return ia - ib;
      return a.name.localeCompare(b.name);
    })
    .slice(0, CABIN_SLOTS.length);
}

export interface WorldZoneDef {
  id: string;
  name: string;
  subtitle: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  teleportTo: [number, number, number];
  teleportYaw?: number;
  category: 'common' | 'meeting' | 'studio' | 'station';
}

export const WORLD_ZONES: WorldZoneDef[] = [
  {
    id: 'zone_reception',
    name: 'Atrium & Reception',
    subtitle: 'Neuvo Haus · Main Entrance',
    bounds: { minX: -11, maxX: 11, minZ: 7.5, maxZ: 16.5 },
    teleportTo: [0, 0, 9.2],
    teleportYaw: Math.PI,
    category: 'common',
  },
  {
    id: 'zone_lounge',
    name: 'Central Courtyard Lounge',
    subtitle: 'Open Gathering Pavilion',
    bounds: { minX: -10, maxX: 10, minZ: -6.5, maxZ: 7.5 },
    teleportTo: [0, 0, 4.6],
    teleportYaw: 0,
    category: 'common',
  },
  {
    id: 'zone_meeting_atelier',
    name: 'Atelier Meeting Suite',
    subtitle: 'North-West Glass Pavilion',
    bounds: { minX: -16, maxX: -2.2, minZ: -16.5, maxZ: -8.2 },
    teleportTo: [-8.6, 0, -7.8],
    teleportYaw: 0,
    category: 'meeting',
  },
  {
    id: 'zone_conference',
    name: 'Conference Hall',
    subtitle: 'North-East Executive Boardroom',
    bounds: { minX: 2.2, maxX: 16, minZ: -16.5, maxZ: -8.2 },
    teleportTo: [8.6, 0, -7.8],
    teleportYaw: 0,
    category: 'meeting',
  },
  {
    id: 'zone_creative_studio',
    name: 'Creative Studio & Departments',
    subtitle: 'East Design & Engineering Wing',
    bounds: { minX: 10, maxX: 22.5, minZ: 5.5, maxZ: 15.5 },
    teleportTo: [11.2, 0, 9.2],
    teleportYaw: -Math.PI / 2,
    category: 'studio',
  },
  {
    id: 'zone_west_cabins',
    name: 'West Cabin Gallery',
    subtitle: 'Private Leadership & Engineering Suites',
    bounds: { minX: -22.5, maxX: -10, minZ: -8.2, maxZ: 11.5 },
    teleportTo: [-11.5, 0, 1.4],
    teleportYaw: Math.PI / 2,
    category: 'common',
  },
  {
    id: 'zone_east_cabins',
    name: 'East Cabin Gallery',
    subtitle: 'Private Creative & Design Suites',
    bounds: { minX: 10, maxX: 22.5, minZ: -8.2, maxZ: 5.5 },
    teleportTo: [11.5, 0, -1.8],
    teleportYaw: -Math.PI / 2,
    category: 'common',
  },
];

export interface StaticStationConfig {
  id: string;
  label: string;
  subtitle: string;
  actionHint: string;
  overlay: SpatialOverlayType;
  position: [number, number, number];
  standPoint: [number, number, number];
  standYaw: number;
  radius: number;
  roomIdHint?: string;
}

export const STATIC_STATIONS: StaticStationConfig[] = [
  {
    id: 'station_reception',
    label: 'Reception Desk',
    subtitle: 'Company overview & announcements',
    actionHint: 'Open Reception',
    overlay: 'reception',
    position: [0, 0, 12.8],
    standPoint: [0, 0, 10.6],
    standYaw: Math.PI,
    radius: 3.4,
  },
  {
    id: 'station_noticeboard',
    label: 'Architectural Noticeboard',
    subtitle: 'Company announcements & Knowledge Hub',
    actionHint: 'Read Noticeboard',
    overlay: 'noticeboard',
    position: [-8.0, 0, 13.8],
    standPoint: [-8.0, 0, 11.4],
    standYaw: Math.PI,
    radius: 3.2,
  },
  {
    id: 'station_comms',
    label: 'Communication Console',
    subtitle: 'Direct & group team messaging',
    actionHint: 'Open Messages',
    overlay: 'messages',
    position: [8.0, 0, 13.8],
    standPoint: [8.0, 0, 11.4],
    standYaw: Math.PI,
    radius: 3.2,
  },
  {
    id: 'station_workstation',
    label: 'Personal Workstation',
    subtitle: 'Assigned tasks, profile & focus tools',
    actionHint: 'Open Workstation',
    overlay: 'workstation',
    position: [-8.8, 0, 8.2],
    standPoint: [-6.8, 0, 8.2],
    standYaw: Math.PI / 2,
    radius: 2.9,
  },
  {
    id: 'station_creative_studio',
    label: 'Creative Studio & Departments',
    subtitle: 'Projects, tasks & department teams',
    actionHint: 'Open Studio Workspace',
    overlay: 'department',
    position: [15.4, 0, 9.6],
    standPoint: [11.6, 0, 9.6],
    standYaw: -Math.PI / 2,
    radius: 4.4,
  },
  {
    id: 'station_meeting_atelier',
    label: 'Atelier Meeting Suite',
    subtitle: 'Design critiques & team huddles',
    actionHint: 'View & Join Meetings',
    overlay: 'meetings',
    position: [-8.6, 0, -12.2],
    standPoint: [-8.6, 0, -7.8],
    standYaw: 0,
    radius: 4.6,
    roomIdHint: 'room_meeting_a',
  },
  {
    id: 'station_conference',
    label: 'Conference Hall',
    subtitle: 'All-hands & client reviews',
    actionHint: 'Enter Conference Hall',
    overlay: 'meetings',
    position: [8.6, 0, -12.2],
    standPoint: [8.6, 0, -7.8],
    standYaw: 0,
    radius: 4.8,
    roomIdHint: 'room_conference',
  },
];

/**
 * Builds the complete list of live interactable targets (static architectural stations + dynamic cabins).
 */
export function buildSpatialInteractables(rooms: OfficeRoom[]): SpatialInteractable[] {
  const list: SpatialInteractable[] = STATIC_STATIONS.map((st) => ({
    id: st.id,
    label: st.label,
    subtitle: st.subtitle,
    actionHint: st.actionHint,
    overlay: st.overlay,
    targetRoomId: st.roomIdHint,
    position: st.position,
    radius: st.radius,
  }));

  const cabinRooms = getOrderedCabinRooms(rooms);
  cabinRooms.forEach((cabin, idx) => {
    const slot = CABIN_SLOTS[idx];
    if (!slot) return;
    list.push({
      id: `cabin_${cabin.id}`,
      label: cabin.name,
      subtitle:
        cabin.entryPolicy === 'open'
          ? 'Open door · Walk right in'
          : cabin.entryPolicy === 'dnd'
          ? 'Do Not Disturb'
          : 'Knock to request entry',
      actionHint: cabin.entryPolicy === 'open' ? 'Inspect or Enter Cabin' : 'Inspect or Knock',
      overlay: 'cabin',
      targetRoomId: cabin.id,
      position: slot.standPoint,
      radius: 3.4,
    });
  });

  return list;
}

export function resolveZoneAtPosition(
  x: number,
  z: number,
  rooms: OfficeRoom[]
): { name: string; subtitle: string } {
  const cabinRooms = getOrderedCabinRooms(rooms);
  for (let i = 0; i < cabinRooms.length; i++) {
    const slot = CABIN_SLOTS[i];
    const [cx, , cz] = slot.center;
    const [w, d] = slot.size;
    if (
      x >= cx - w / 2 - 1.2 &&
      x <= cx + w / 2 + 1.2 &&
      z >= cz - d / 2 - 0.5 &&
      z <= cz + d / 2 + 0.5
    ) {
      return { name: cabinRooms[i].name, subtitle: 'Private Cabin Suite' };
    }
  }

  for (const zone of WORLD_ZONES) {
    const { minX, maxX, minZ, maxZ } = zone.bounds;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      return { name: zone.name, subtitle: zone.subtitle };
    }
  }

  return { name: 'Main Studio Gallery', subtitle: 'Neuvo Haus · Floor 1' };
}

export function getCabinTeleportTarget(
  roomId: string,
  rooms: OfficeRoom[]
): { position: [number, number, number]; yaw: number } | null {
  const cabinRooms = getOrderedCabinRooms(rooms);
  const idx = cabinRooms.findIndex((r) => r.id === roomId);
  if (idx >= 0 && CABIN_SLOTS[idx]) {
    return {
      position: CABIN_SLOTS[idx].standPoint,
      yaw: CABIN_SLOTS[idx].standYaw,
    };
  }
  const station = STATIC_STATIONS.find((s) => s.roomIdHint === roomId);
  if (station) {
    return { position: station.standPoint, yaw: station.standYaw };
  }
  return null;
}
