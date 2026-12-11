import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore, SpatialOverlayType } from '../../stores/useSpatialStore';
import {
  CABIN_SLOTS,
  CabinSlotConfig,
  getOrderedCabinRooms,
  STATIC_STATIONS,
} from '../config/worldLayout';
import {
  SPATIAL_PALETTE,
  createConcretePlasterTexture,
  createOakWoodTexture,
  createSignageTexture,
} from '../utils/materials';
import { ArchitecturalFigure } from './ColleagueAvatars';
import { Employee, OfficeRoom } from '../../types';

interface OfficeZonesProps {
  isDark: boolean;
  isSoftwareGl: boolean;
}

/**
 * Minimal architectural floor hotspot ring that highlights cleanly when hovered or approached.
 */
function InteractionRing({
  position,
  active,
  radius = 0.85,
  color = SPATIAL_PALETTE.neuvoRed,
}: {
  position: [number, number, number];
  active: boolean;
  radius?: number;
  color?: string;
}) {
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (!ringRef.current) return;
    const targetScale = active ? 1.08 : 0.92;
    const s = THREE.MathUtils.damp(ringRef.current.scale.x, targetScale, 8, Math.min(delta, 0.05));
    ringRef.current.scale.set(s, s, 1);
  });

  return (
    <mesh
      ref={ringRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[position[0], 0.018, position[2]]}
    >
      <ringGeometry args={[radius - 0.06, radius, 36]} />
      <meshBasicMaterial
        color={active ? color : '#777C78'}
        transparent
        opacity={active ? 0.72 : 0.24}
        depthWrite={false}
      />
    </mesh>
  );
}

/**
 * Reusable composite architectural planter with honed stone vessel & sculptural olive plant.
 */
function ArchitecturalPlanter({
  position,
  isDark,
  scale = 1,
}: {
  position: [number, number, number];
  isDark: boolean;
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.32, 0]}>
        <cylinderGeometry args={[0.32, 0.26, 0.64, 16]} />
        <meshStandardMaterial color={isDark ? '#2E302E' : '#DED9CF'} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.06, 14]} />
        <meshStandardMaterial color="#3A3129" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.96, 0]}>
        <cylinderGeometry args={[0.035, 0.05, 0.68, 8]} />
        <meshStandardMaterial color="#5A4738" roughness={0.88} />
      </mesh>
      <mesh position={[0, 1.48, 0]}>
        <dodecahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial color={isDark ? '#3B4E3A' : '#5E745A'} roughness={0.84} />
      </mesh>
      <mesh position={[0.24, 1.24, 0.14]}>
        <dodecahedronGeometry args={[0.26, 1]} />
        <meshStandardMaterial color={isDark ? '#324432' : '#51674E'} roughness={0.86} />
      </mesh>
    </group>
  );
}

/**
 * Individual glass-walled architectural employee cabin with animated pivoting oak door,
 * desk, display, chair, nameplate, status strip, and seated colleague avatar.
 */
function PrivateGlassCabin({
  slot,
  room,
  owner,
  hasPendingKnock,
  isNear,
  isDark,
  isSoftwareGl,
  oakTex,
  onSelect,
}: {
  slot: CabinSlotConfig;
  room: OfficeRoom;
  owner: Employee | null;
  hasPendingKnock: boolean;
  isNear: boolean;
  isDark: boolean;
  isSoftwareGl: boolean;
  oakTex: THREE.CanvasTexture;
  onSelect: (roomId: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const doorPivotRef = useRef<THREE.Group>(null);
  const knockRingRef = useRef<THREE.Mesh>(null);
  const knockPhaseRef = useRef(0);

  const [cx, , cz] = slot.center;
  const [w, d] = slot.size;
  const wallH = 3.25;
  const isEastFacing = slot.doorSide === 'east';
  const frontX = isEastFacing ? w / 2 : -w / 2;

  const ownerIsOnline = Boolean(owner && owner.status !== 'offline');

  const plaqueTex = useMemo(
    () =>
      createSignageTexture(
        room.name,
        owner
          ? ownerIsOnline
            ? `${owner.title} · Online`
            : `${owner.title} · Offline`
          : 'Private Suite · Offline',
        {
          bg: isDark ? '#1A1C1A' : '#1F201F',
          fg: '#F5F5F2',
          accent: !ownerIsOnline
            ? '#777C78'
            : room.entryPolicy === 'dnd' || room.locked
            ? SPATIAL_PALETTE.neuvoRed
            : room.entryPolicy === 'open'
            ? '#23865B'
            : '#D99A35',
        }
      ),
    [room.name, room.entryPolicy, room.locked, owner, ownerIsOnline, isDark]
  );

  useEffect(() => {
    return () => {
      plaqueTex.dispose();
    };
  }, [plaqueTex]);

  const doorOpen = ownerIsOnline && room.entryPolicy === 'open' && !room.locked;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (doorPivotRef.current) {
      const targetAngle = doorOpen ? (isEastFacing ? -1.12 : 1.12) : 0;
      doorPivotRef.current.rotation.y = THREE.MathUtils.damp(
        doorPivotRef.current.rotation.y,
        targetAngle,
        6,
        dt
      );
    }

    if (knockRingRef.current) {
      if (hasPendingKnock) {
        knockPhaseRef.current = (knockPhaseRef.current + dt * 1.4) % 1;
        const sc = 0.6 + knockPhaseRef.current * 1.1;
        knockRingRef.current.scale.set(sc, sc, 1);
        const mat = knockRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - knockPhaseRef.current) * 0.78;
        knockRingRef.current.visible = true;
      } else {
        knockRingRef.current.visible = false;
      }
    }
  });

  const trimColor = isDark ? '#151615' : SPATIAL_PALETTE.darkMullion;
  const accentStripColor = !ownerIsOnline
    ? '#777C78'
    : room.entryPolicy === 'dnd' || room.locked
    ? SPATIAL_PALETTE.neuvoRed
    : room.entryPolicy === 'open'
    ? '#23865B'
    : '#C89132';

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(room.id);
  };

  const ownerIsPresent = ownerIsOnline;

  return (
    <group
      position={[cx, 0, cz]}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Subtle cabin oak flooring inset */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} receiveShadow={!isSoftwareGl}>
        <planeGeometry args={[w - 0.16, d - 0.16]} />
        <meshStandardMaterial
          map={oakTex}
          color={isDark ? '#8C7154' : '#DEC3A4'}
          roughness={0.68}
          metalness={0.03}
        />
      </mesh>

      {/* Static RigidBody for Cabin Perimeter Walls (solid back + side partitions, doorway gap) */}
      <RigidBody type="fixed" colliders={false}>
        {/* North partition */}
        <CuboidCollider args={[w / 2, wallH / 2, 0.08]} position={[0, wallH / 2, -d / 2]} />
        {/* South partition */}
        <CuboidCollider args={[w / 2, wallH / 2, 0.08]} position={[0, wallH / 2, d / 2]} />
        {/* Front glass sides flanking the 1.2m door opening */}
        <CuboidCollider args={[0.08, wallH / 2, 0.95]} position={[frontX, wallH / 2, -d / 2 + 0.95]} />
        <CuboidCollider args={[0.08, wallH / 2, 0.95]} position={[frontX, wallH / 2, d / 2 - 0.95]} />
        {/* Interior desk collider */}
        <CuboidCollider args={[0.55, 0.45, 1.15]} position={[isEastFacing ? -0.9 : 0.9, 0.45, 0]} />
      </RigidBody>

      {/* North & South Architectural Glass/Plaster Partition Walls */}
      <mesh position={[0, wallH / 2, -d / 2]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[w, wallH, 0.12]} />
        <meshStandardMaterial color={isDark ? '#252726' : '#ECE9E3'} roughness={0.85} />
      </mesh>
      <mesh position={[0, wallH / 2, d / 2]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[w, wallH, 0.12]} />
        <meshStandardMaterial color={isDark ? '#252726' : '#ECE9E3'} roughness={0.85} />
      </mesh>

      {/* Top Charcoal Architectural Beam */}
      <mesh position={[frontX, wallH - 0.08, 0]}>
        <boxGeometry args={[0.14, 0.16, d]} />
        <meshStandardMaterial color={trimColor} roughness={0.38} metalness={0.45} />
      </mesh>
      {/* Door Frame Posts */}
      <mesh position={[frontX, wallH / 2, -0.66]}>
        <boxGeometry args={[0.11, wallH, 0.08]} />
        <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.45} />
      </mesh>
      <mesh position={[frontX, wallH / 2, 0.66]}>
        <boxGeometry args={[0.11, wallH, 0.08]} />
        <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.45} />
      </mesh>

      {/* Left & Right Glass Front Panels */}
      <mesh position={[frontX, wallH / 2, -d / 2 + 0.95]}>
        <boxGeometry args={[0.04, wallH - 0.22, 1.85]} />
        <meshPhysicalMaterial
          color={isDark ? '#8FA3AF' : '#DFE8EE'}
          transparent
          opacity={isSoftwareGl ? 0.22 : 0.28}
          roughness={0.08}
          metalness={0.08}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[frontX, wallH / 2, d / 2 - 0.95]}>
        <boxGeometry args={[0.04, wallH - 0.22, 1.85]} />
        <meshPhysicalMaterial
          color={isDark ? '#8FA3AF' : '#DFE8EE'}
          transparent
          opacity={isSoftwareGl ? 0.22 : 0.28}
          roughness={0.08}
          metalness={0.08}
          depthWrite={false}
        />
      </mesh>

      {/* Animated Pivoting Natural Oak Door */}
      <group ref={doorPivotRef} position={[frontX, 0, -0.6]}>
        <mesh position={[0, 1.15, 0.6]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.07, 2.3, 1.18]} />
          <meshStandardMaterial map={oakTex} roughness={0.55} metalness={0.04} />
        </mesh>
        {/* Slim brushed steel door handle */}
        <mesh position={[isEastFacing ? 0.06 : -0.06, 1.08, 1.02]}>
          <boxGeometry args={[0.04, 0.34, 0.03]} />
          <meshStandardMaterial color="#B8BCBE" roughness={0.28} metalness={0.8} />
        </mesh>
        {/* Subtle vertical door policy accent strip */}
        <mesh position={[isEastFacing ? 0.042 : -0.042, 1.65, 1.02]}>
          <boxGeometry args={[0.014, 0.42, 0.03]} />
          <meshStandardMaterial
            color={accentStripColor}
            emissive={accentStripColor}
            emissiveIntensity={0.45}
            roughness={0.35}
          />
        </mesh>
      </group>

      {/* Architectural Cabin Nameplate Plaque beside Door */}
      <mesh
        position={[frontX + (isEastFacing ? 0.07 : -0.07), 1.62, 1.18]}
        rotation={[0, isEastFacing ? Math.PI / 2 : -Math.PI / 2, 0]}
      >
        <planeGeometry args={[0.88, 0.28]} />
        <meshStandardMaterial map={plaqueTex} roughness={0.45} />
      </mesh>

      {/* Interior Oak Desk + Monitor + Ergonomic Chair */}
      <group position={[isEastFacing ? -0.85 : 0.85, 0, 0]}>
        {/* Tabletop */}
        <mesh position={[0, 0.74, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[0.92, 0.06, 2.1]} />
          <meshStandardMaterial map={oakTex} roughness={0.52} />
        </mesh>
        {/* Slim charcoal frame legs */}
        <mesh position={[0, 0.36, -0.92]}>
          <boxGeometry args={[0.82, 0.72, 0.05]} />
          <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.36, 0.92]}>
          <boxGeometry args={[0.82, 0.72, 0.05]} />
          <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.4} />
        </mesh>
        {/* Architectural Display Monitor */}
        <mesh position={[isEastFacing ? 0.14 : -0.14, 1.08, 0]}>
          <boxGeometry args={[0.04, 0.44, 0.78]} />
          <meshStandardMaterial color="#18191A" roughness={0.22} metalness={0.55} />
        </mesh>
        <mesh position={[isEastFacing ? 0.11 : -0.11, 1.08, 0]}>
          <boxGeometry args={[0.01, 0.38, 0.72]} />
          <meshStandardMaterial
            color="#263038"
            emissive="#8FA9BA"
            emissiveIntensity={0.28}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[isEastFacing ? 0.14 : -0.14, 0.84, 0]}>
          <boxGeometry args={[0.08, 0.16, 0.12]} />
          <meshStandardMaterial color="#9FA4A6" roughness={0.3} metalness={0.75} />
        </mesh>
      </group>

      {/* Ergonomic Chair + Seated Colleague Avatar */}
      <group
        position={[isEastFacing ? -1.68 : 1.68, 0, 0]}
        rotation={[0, isEastFacing ? Math.PI / 2 : -Math.PI / 2, 0]}
      >
        <mesh position={[0, 0.44, 0]}>
          <boxGeometry args={[0.52, 0.08, 0.52]} />
          <meshStandardMaterial color="#252726" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.76, -0.23]}>
          <boxGeometry args={[0.48, 0.62, 0.07]} />
          <meshStandardMaterial color="#252726" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.44, 10]} />
          <meshStandardMaterial color="#7C8082" roughness={0.35} metalness={0.7} />
        </mesh>

        {owner && ownerIsPresent && (
          <ArchitecturalFigure
            coatColor={owner.avatarColor || '#323635'}
            presenceStatus={owner.status}
            seated
            castShadow={!isSoftwareGl}
            showPresenceRing
          />
        )}
      </group>

      {/* Interior Corner Planter */}
      <ArchitecturalPlanter
        position={[isEastFacing ? -2.0 : 2.0, 0, -1.85]}
        isDark={isDark}
        scale={0.72}
      />

      {/* Overhead Minimal Linear Pendant */}
      <mesh position={[isEastFacing ? -0.85 : 0.85, wallH - 0.55, 0]}>
        <boxGeometry args={[0.08, 0.06, 1.55]} />
        <meshStandardMaterial
          color="#FFF7E6"
          emissive="#FFE7BD"
          emissiveIntensity={0.65}
          roughness={0.3}
        />
      </mesh>

      {/* Doorway Approach / Hover Highlight Ring */}
      <InteractionRing
        position={[frontX + (isEastFacing ? 1.15 : -1.15), 0, 0]}
        active={hovered || isNear}
        radius={0.78}
        color={accentStripColor}
      />

      {/* Live Expanding Knock Ripple at Doorway */}
      <mesh
        ref={knockRingRef}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[frontX + (isEastFacing ? 0.95 : -0.95), 0.024, 0]}
      >
        <ringGeometry args={[0.42, 0.54, 36]} />
        <meshBasicMaterial color={SPATIAL_PALETTE.neuvoRed} transparent opacity={0.7} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function OfficeZones({ isDark, isSoftwareGl }: OfficeZonesProps) {
  const rooms = useAppStore((s) => s.rooms);
  const employees = useAppStore((s) => s.employees);
  const knocks = useAppStore((s) => s.knocks);
  const meetings = useAppStore((s) => s.meetings);
  const setSelectedRoomId = useAppStore((s) => s.setSelectedRoomId);

  const openOverlay = useSpatialStore((s) => s.openOverlay);
  const nearbyId = useSpatialStore((s) => s.nearbyInteractable?.id ?? null);

  const [hoveredStation, setHoveredStation] = useState<string | null>(null);

  const oakTex = useMemo(() => createOakWoodTexture('light'), []);
  const walnutTex = useMemo(() => createOakWoodTexture('walnut'), []);
  const plasterTex = useMemo(() => createConcretePlasterTexture(isDark), [isDark]);

  const brandSignTex = useMemo(
    () =>
      createSignageTexture('NEUVO HAUS', 'DIGITAL HEADQUARTERS · FLOOR 01', {
        bg: isDark ? '#1A1B1A' : '#191919',
        fg: '#F5F5F2',
        accent: SPATIAL_PALETTE.neuvoRed,
        width: 640,
        height: 170,
      }),
    [isDark]
  );

  const noticeSignTex = useMemo(
    () =>
      createSignageTexture('NOTICEBOARD', 'ANNOUNCEMENTS & STUDIO HUB', {
        bg: '#1E201F',
        fg: '#F5F5F2',
        accent: SPATIAL_PALETTE.neuvoRed,
      }),
    []
  );

  const commsSignTex = useMemo(
    () =>
      createSignageTexture('COMMUNICATIONS', 'DIRECT & TEAM CHANNELS', {
        bg: '#1E201F',
        fg: '#F5F5F2',
        accent: '#23865B',
      }),
    []
  );

  const studioSignTex = useMemo(
    () =>
      createSignageTexture('CREATIVE STUDIO', 'DEPARTMENTS & PROJECTS', {
        bg: '#1E201F',
        fg: '#F5F5F2',
        accent: '#6B5876',
      }),
    []
  );

  const atelierSignTex = useMemo(
    () =>
      createSignageTexture('ATELIER SUITE', 'MEETING ROOM · 6 SEATS', {
        bg: '#1E201F',
        fg: '#F5F5F2',
        accent: '#D99A35',
      }),
    []
  );

  const confSignTex = useMemo(
    () =>
      createSignageTexture('CONFERENCE HALL', 'EXECUTIVE BOARDROOM · 12 SEATS', {
        bg: '#1E201F',
        fg: '#F5F5F2',
        accent: SPATIAL_PALETTE.neuvoRed,
      }),
    []
  );

  useEffect(() => {
    return () => {
      oakTex.dispose();
      walnutTex.dispose();
      plasterTex.dispose();
      brandSignTex.dispose();
      noticeSignTex.dispose();
      commsSignTex.dispose();
      studioSignTex.dispose();
      atelierSignTex.dispose();
      confSignTex.dispose();
    };
  }, [
    oakTex,
    walnutTex,
    plasterTex,
    brandSignTex,
    noticeSignTex,
    commsSignTex,
    studioSignTex,
    atelierSignTex,
    confSignTex,
  ]);

  const cabinRooms = useMemo(() => getOrderedCabinRooms(rooms), [rooms]);

  const now = Date.now();
  const trimColor = isDark ? '#151615' : SPATIAL_PALETTE.darkMullion;
  const stoneSurface = isDark ? '#2B2D2C' : '#E7E3DA';
  const fabricLinen = isDark ? '#383A38' : '#E5E0D6';

  const triggerStation = (overlay: SpatialOverlayType, roomId?: string) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (roomId) setSelectedRoomId(roomId);
    openOverlay(overlay, { roomId: roomId ?? null });
  };

  const stationHover = (id: string) => ({
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHoveredStation(id);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      setHoveredStation((prev) => (prev === id ? null : prev));
      document.body.style.cursor = 'auto';
    },
  });

  // Find live meeting participants to place inside Conference Hall / Atelier Suite
  const conferenceRoom = rooms.find((r) => r.id === 'room_conference') ?? rooms.find((r) => r.type === 'conference');
  const atelierRoom = rooms.find((r) => r.id === 'room_meeting_a') ?? rooms.find((r) => r.type === 'meeting');
  const conferenceLive = meetings.find((m) => m.roomId === conferenceRoom?.id && m.status === 'live');
  const conferenceParticipants = (conferenceLive?.participantIds ?? conferenceRoom?.occupantIds ?? [])
    .map((id) => employees.find((e) => e.id === id))
    .filter((e): e is Employee => Boolean(e))
    .slice(0, 4);

  return (
    <group name="office_zones">
      {/* =====================================================================
          1. SOUTH ATRIUM: RECEPTION DESK MONOLITH + BRAND WALL
      ===================================================================== */}
      <group
        position={[0, 0, 12.8]}
        onClick={triggerStation('reception')}
        {...stationHover('station_reception')}
      >
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[2.3, 0.6, 0.55]} position={[0, 0.6, 0]} />
          {/* Travertine Reception Monolith */}
          <mesh position={[0, 0.54, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
            <boxGeometry args={[4.4, 1.08, 0.96]} />
            <meshStandardMaterial map={plasterTex} color={stoneSurface} roughness={0.78} />
          </mesh>
          {/* Floating Natural Oak Counter Top */}
          <mesh position={[0, 1.11, -0.05]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[4.52, 0.07, 1.08]} />
            <meshStandardMaterial map={oakTex} roughness={0.5} />
          </mesh>
          {/* Subtle Deep Neuvo Red Architectural Accent Inlay */}
          <mesh position={[0, 0.14, -0.49]}>
            <boxGeometry args={[4.4, 0.05, 0.02]} />
            <meshStandardMaterial color={SPATIAL_PALETTE.neuvoRed} roughness={0.45} />
          </mesh>
          {/* Concierge Display & Minimal Ceramic Vessel */}
          <mesh position={[-0.7, 1.38, 0.08]}>
            <boxGeometry args={[0.64, 0.36, 0.04]} />
            <meshStandardMaterial color="#18191A" roughness={0.25} metalness={0.55} />
          </mesh>
          <mesh position={[1.45, 1.32, -0.1]}>
            <cylinderGeometry args={[0.1, 0.13, 0.38, 16]} />
            <meshStandardMaterial color={SPATIAL_PALETTE.offWhite} roughness={0.55} />
          </mesh>
        </RigidBody>

        {/* Architectural NEUVO HAUS Feature Signage Mounted on South Backdrop Wall */}
        <mesh position={[0, 2.75, 4.18]} rotation={[0, Math.PI, 0]}>
          <boxGeometry args={[4.2, 1.15, 0.08]} />
          <meshStandardMaterial map={brandSignTex} roughness={0.42} />
        </mesh>

        <InteractionRing
          position={[0, 0, -1.65]}
          active={hoveredStation === 'station_reception' || nearbyId === 'station_reception'}
          radius={0.95}
        />
      </group>

      {/* =====================================================================
          2. ARCHITECTURAL NOTICEBOARD MONOLITH (South-West Atrium)
      ===================================================================== */}
      <group
        position={[-8.0, 0, 13.8]}
        onClick={triggerStation('noticeboard')}
        {...stationHover('station_noticeboard')}
      >
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.4, 1.25, 0.28]} position={[0, 1.25, 0]} />
          {/* Concrete Monolith Body */}
          <mesh position={[0, 1.28, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
            <boxGeometry args={[2.7, 2.56, 0.36]} />
            <meshStandardMaterial map={plasterTex} color={stoneSurface} roughness={0.82} />
          </mesh>
          {/* Walnut Frame Trim */}
          <mesh position={[0, 2.58, 0]}>
            <boxGeometry args={[2.76, 0.08, 0.42]} />
            <meshStandardMaterial map={walnutTex} roughness={0.55} />
          </mesh>
          {/* Header Signage */}
          <mesh position={[0, 2.15, -0.19]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[2.2, 0.44]} />
            <meshStandardMaterial map={noticeSignTex} roughness={0.45} />
          </mesh>
          {/* Minimalist Pinned Architectural Cards */}
          {[-0.68, 0, 0.68].map((px, i) => (
            <mesh key={`card_${i}`} position={[px, 1.32, -0.195]}>
              <boxGeometry args={[0.56, 0.72, 0.02]} />
              <meshStandardMaterial
                color={i === 1 ? '#F7F5F0' : '#ECE8DF'}
                roughness={0.72}
              />
            </mesh>
          ))}
          {/* Accent Pin Line */}
          <mesh position={[0, 1.62, -0.21]}>
            <boxGeometry args={[0.52, 0.04, 0.015]} />
            <meshStandardMaterial color={SPATIAL_PALETTE.neuvoRed} roughness={0.4} />
          </mesh>
        </RigidBody>

        <InteractionRing
          position={[0, 0, -1.6]}
          active={hoveredStation === 'station_noticeboard' || nearbyId === 'station_noticeboard'}
        />
      </group>

      {/* =====================================================================
          3. COMMUNICATION CONSOLE KIOSK (South-East Atrium)
      ===================================================================== */}
      <group
        position={[8.0, 0, 13.8]}
        onClick={triggerStation('messages')}
        {...stationHover('station_comms')}
      >
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[0.65, 0.9, 0.45]} position={[0, 0.9, 0]} />
          {/* Pedestal Base */}
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[1.1, 0.12, 0.72]} />
            <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.5} />
          </mesh>
          {/* Architectural Stele */}
          <mesh position={[0, 1.05, 0]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[0.92, 1.9, 0.24]} />
            <meshStandardMaterial color={isDark ? '#202221' : '#252625'} roughness={0.45} metalness={0.35} />
          </mesh>
          {/* Illuminated Interface Screen */}
          <mesh position={[0, 1.32, -0.13]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.78, 0.98]} />
            <meshStandardMaterial
              color="#222D2B"
              emissive="#4A7A6B"
              emissiveIntensity={0.32}
              roughness={0.2}
            />
          </mesh>
          {/* Top Signage Strip */}
          <mesh position={[0, 1.88, -0.13]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.82, 0.24]} />
            <meshStandardMaterial map={commsSignTex} roughness={0.4} />
          </mesh>
        </RigidBody>

        <InteractionRing
          position={[0, 0, -1.6]}
          active={hoveredStation === 'station_comms' || nearbyId === 'station_comms'}
          color="#23865B"
        />
      </group>

      {/* =====================================================================
          4. CENTRAL COURTYARD LOUNGE (Open Architectural Gathering Pavilion)
      ===================================================================== */}
      <group position={[0, 0, 1.5]}>
        {/* Woven Architectural Area Rug */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow={!isSoftwareGl}>
          <planeGeometry args={[8.8, 6.2]} />
          <meshStandardMaterial color={isDark ? '#262826' : '#DFDBD1'} roughness={0.94} />
        </mesh>
        {/* Subtle Deep Neuvo Red Rug Trim Bars */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.013, -3.02]}>
          <planeGeometry args={[8.8, 0.09]} />
          <meshStandardMaterial color={SPATIAL_PALETTE.neuvoRed} roughness={0.8} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.013, 3.02]}>
          <planeGeometry args={[8.8, 0.09]} />
          <meshStandardMaterial color={SPATIAL_PALETTE.neuvoRed} roughness={0.8} />
        </mesh>

        {/* Travertine Plinth Coffee Table */}
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.15, 0.22, 0.65]} position={[0, 0.22, 0]} />
          <mesh position={[0, 0.2, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
            <boxGeometry args={[2.2, 0.36, 1.2]} />
            <meshStandardMaterial map={plasterTex} color={stoneSurface} roughness={0.76} />
          </mesh>
          {/* Architectural art book & ceramic tray */}
          <mesh position={[-0.45, 0.41, 0.1]}>
            <boxGeometry args={[0.52, 0.05, 0.38]} />
            <meshStandardMaterial color={SPATIAL_PALETTE.neuvoRed} roughness={0.65} />
          </mesh>
          <mesh position={[0.45, 0.42, -0.08]}>
            <cylinderGeometry args={[0.18, 0.18, 0.05, 20]} />
            <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.3} />
          </mesh>
        </RigidBody>

        {/* North & South Minimal Linen Architectural Sofas */}
        {[-2.05, 2.05].map((sz, i) => (
          <RigidBody key={`sofa_${i}`} type="fixed" colliders={false} position={[0, 0, sz]}>
            <CuboidCollider args={[1.65, 0.4, 0.46]} position={[0, 0.4, 0]} />
            {/* Oak plinth base */}
            <mesh position={[0, 0.12, 0]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[3.2, 0.18, 0.92]} />
              <meshStandardMaterial map={oakTex} roughness={0.58} />
            </mesh>
            {/* Seat cushion */}
            <mesh position={[0, 0.34, 0]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[3.1, 0.26, 0.86]} />
              <meshStandardMaterial color={fabricLinen} roughness={0.88} />
            </mesh>
            {/* Backrest */}
            <mesh position={[0, 0.62, i === 0 ? -0.34 : 0.34]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[3.1, 0.42, 0.18]} />
              <meshStandardMaterial color={fabricLinen} roughness={0.88} />
            </mesh>
          </RigidBody>
        ))}

        {/* Four Corner Sculptural Olive Planters framing the Lounge */}
        <ArchitecturalPlanter position={[-4.2, 0, -2.9]} isDark={isDark} scale={0.95} />
        <ArchitecturalPlanter position={[4.2, 0, -2.9]} isDark={isDark} scale={0.95} />
        <ArchitecturalPlanter position={[-4.2, 0, 2.9]} isDark={isDark} scale={0.95} />
        <ArchitecturalPlanter position={[4.2, 0, 2.9]} isDark={isDark} scale={0.95} />
      </group>

      {/* =====================================================================
          5. PERSONAL WORKSTATION ALCOVE (South-West Gallery)
      ===================================================================== */}
      <group
        position={[-8.8, 0, 8.2]}
        onClick={triggerStation('workstation')}
        {...stationHover('station_workstation')}
      >
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[0.55, 0.45, 1.15]} position={[0, 0.45, 0]} />
          <mesh position={[0, 0.74, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
            <boxGeometry args={[0.96, 0.06, 2.2]} />
            <meshStandardMaterial map={oakTex} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.36, -0.96]}>
            <boxGeometry args={[0.86, 0.72, 0.05]} />
            <meshStandardMaterial color={trimColor} roughness={0.42} metalness={0.45} />
          </mesh>
          <mesh position={[0, 0.36, 0.96]}>
            <boxGeometry args={[0.86, 0.72, 0.05]} />
            <meshStandardMaterial color={trimColor} roughness={0.42} metalness={0.45} />
          </mesh>
          {/* Dual Ultrawide Architectural Displays */}
          <mesh position={[-0.14, 1.08, -0.46]} rotation={[0, 0.14, 0]}>
            <boxGeometry args={[0.04, 0.42, 0.74]} />
            <meshStandardMaterial color="#18191A" roughness={0.22} metalness={0.55} />
          </mesh>
          <mesh position={[-0.14, 1.08, 0.46]} rotation={[0, -0.14, 0]}>
            <boxGeometry args={[0.04, 0.42, 0.74]} />
            <meshStandardMaterial color="#18191A" roughness={0.22} metalness={0.55} />
          </mesh>
          {/* Warm Brass/Oak Task Lamp */}
          <mesh position={[-0.18, 1.02, -0.92]}>
            <cylinderGeometry args={[0.02, 0.02, 0.52, 8]} />
            <meshStandardMaterial color="#B5936B" roughness={0.35} metalness={0.6} />
          </mesh>
          <mesh position={[-0.08, 1.28, -0.92]}>
            <cylinderGeometry args={[0.12, 0.16, 0.1, 14]} />
            <meshStandardMaterial
              color="#FFF4DF"
              emissive="#FFE1AC"
              emissiveIntensity={0.55}
              roughness={0.35}
            />
          </mesh>
        </RigidBody>

        <InteractionRing
          position={[1.55, 0, 0]}
          active={hoveredStation === 'station_workstation' || nearbyId === 'station_workstation'}
        />
      </group>

      {/* =====================================================================
          6. CREATIVE STUDIO & DEPARTMENT PAVILION (South-East Wing)
      ===================================================================== */}
      <group
        position={[15.4, 0, 9.6]}
        onClick={triggerStation('department')}
        {...stationHover('station_creative_studio')}
      >
        {/* Studio Oak Floor Zone */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} receiveShadow={!isSoftwareGl}>
          <planeGeometry args={[8.2, 6.8]} />
          <meshStandardMaterial
            map={oakTex}
            color={isDark ? '#7B644B' : '#DFC7AB'}
            roughness={0.72}
          />
        </mesh>

        {/* Twin Studio Collaboration Tables */}
        {[-1.55, 1.55].map((tz, i) => (
          <RigidBody key={`studio_tbl_${i}`} type="fixed" colliders={false} position={[0, 0, tz]}>
            <CuboidCollider args={[1.8, 0.42, 0.62]} position={[0, 0.42, 0]} />
            <mesh position={[0, 0.76, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
              <boxGeometry args={[3.5, 0.07, 1.15]} />
              <meshStandardMaterial map={oakTex} roughness={0.52} />
            </mesh>
            <mesh position={[-1.55, 0.37, 0]}>
              <boxGeometry args={[0.06, 0.74, 1.0]} />
              <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.4} />
            </mesh>
            <mesh position={[1.55, 0.37, 0]}>
              <boxGeometry args={[0.06, 0.74, 1.0]} />
              <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.4} />
            </mesh>
            {/* Minimalist architectural scale blocks on drafting table */}
            <mesh position={[-0.6, 0.9, 0.08]}>
              <boxGeometry args={[0.42, 0.22, 0.3]} />
              <meshStandardMaterial color={stoneSurface} roughness={0.7} />
            </mesh>
            <mesh position={[0.45, 0.96, -0.1]}>
              <boxGeometry args={[0.26, 0.34, 0.24]} />
              <meshStandardMaterial color={i === 0 ? SPATIAL_PALETTE.neuvoRed : '#6B5876'} roughness={0.6} />
            </mesh>
          </RigidBody>
        ))}

        {/* Studio Pin-Up Wall Monolith & Signage */}
        <RigidBody type="fixed" colliders={false} position={[3.6, 0, 0]}>
          <CuboidCollider args={[0.15, 1.4, 2.5]} position={[0, 1.4, 0]} />
          <mesh position={[0, 1.45, 0]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[0.24, 2.9, 4.8]} />
            <meshStandardMaterial map={plasterTex} color={stoneSurface} roughness={0.82} />
          </mesh>
          <mesh position={[-0.14, 2.32, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[2.2, 0.56]} />
            <meshStandardMaterial map={studioSignTex} roughness={0.4} />
          </mesh>
        </RigidBody>

        <InteractionRing
          position={[-3.3, 0, 0]}
          active={hoveredStation === 'station_creative_studio' || nearbyId === 'station_creative_studio'}
          radius={1.0}
          color="#6B5876"
        />
      </group>

      {/* =====================================================================
          7. NORTH PAVILION: ATELIER MEETING SUITE & CONFERENCE HALL
      ===================================================================== */}
      {[
        {
          id: 'station_meeting_atelier',
          x: -8.6,
          room: atelierRoom,
          signTex: atelierSignTex,
          tableLen: 4.4,
          participants: [] as Employee[],
          accent: '#D99A35',
        },
        {
          id: 'station_conference',
          x: 8.6,
          room: conferenceRoom,
          signTex: confSignTex,
          tableLen: 5.8,
          participants: conferenceParticipants,
          accent: SPATIAL_PALETTE.neuvoRed,
        },
      ].map((suite) => (
        <group
          key={suite.id}
          position={[suite.x, 0, -12.2]}
          onClick={triggerStation('meetings', suite.room?.id)}
          {...stationHover(suite.id)}
        >
          {/* Suite Oak Floor Inset */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} receiveShadow={!isSoftwareGl}>
            <planeGeometry args={[11.2, 7.6]} />
            <meshStandardMaterial
              map={oakTex}
              color={isDark ? '#7E654B' : '#DEC6AA'}
              roughness={0.68}
            />
          </mesh>

          {/* Glass Front Partition with Wide Central Open Entry */}
          <RigidBody type="fixed" colliders={false}>
            <CuboidCollider args={[2.2, 1.7, 0.08]} position={[-3.4, 1.7, 3.8]} />
            <CuboidCollider args={[2.2, 1.7, 0.08]} position={[3.4, 1.7, 3.8]} />
            <CuboidCollider args={[0.08, 1.7, 3.8]} position={[-5.6, 1.7, 0]} />
            <CuboidCollider args={[0.08, 1.7, 3.8]} position={[5.6, 1.7, 0]} />
            {/* Conference Table Collider */}
            <CuboidCollider args={[suite.tableLen / 2, 0.42, 0.85]} position={[0, 0.42, -0.2]} />
          </RigidBody>

          {/* Glass Frontage Panes */}
          <mesh position={[-3.4, 1.7, 3.8]}>
            <boxGeometry args={[4.4, 3.3, 0.05]} />
            <meshPhysicalMaterial
              color={isDark ? '#8FA3AF' : '#DFE8EE'}
              transparent
              opacity={isSoftwareGl ? 0.2 : 0.25}
              roughness={0.08}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[3.4, 1.7, 3.8]}>
            <boxGeometry args={[4.4, 3.3, 0.05]} />
            <meshPhysicalMaterial
              color={isDark ? '#8FA3AF' : '#DFE8EE'}
              transparent
              opacity={isSoftwareGl ? 0.2 : 0.25}
              roughness={0.08}
              depthWrite={false}
            />
          </mesh>
          {/* Side Partitions */}
          <mesh position={[-5.6, 1.7, 0]}>
            <boxGeometry args={[0.08, 3.3, 7.6]} />
            <meshStandardMaterial color={isDark ? '#252726' : '#ECE9E3'} roughness={0.85} />
          </mesh>
          <mesh position={[5.6, 1.7, 0]}>
            <boxGeometry args={[0.08, 3.3, 7.6]} />
            <meshStandardMaterial color={isDark ? '#252726' : '#ECE9E3'} roughness={0.85} />
          </mesh>
          {/* Top Fascia Beam */}
          <mesh position={[0, 3.35, 3.8]}>
            <boxGeometry args={[11.3, 0.16, 0.14]} />
            <meshStandardMaterial color={trimColor} roughness={0.38} metalness={0.45} />
          </mesh>

          {/* Suite Signage Plaque */}
          <mesh position={[-2.2, 1.85, 3.86]}>
            <planeGeometry args={[1.45, 0.42]} />
            <meshStandardMaterial map={suite.signTex} roughness={0.4} />
          </mesh>

          {/* Long Architectural Walnut Conference Table */}
          <mesh position={[0, 0.76, -0.2]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
            <boxGeometry args={[suite.tableLen, 0.07, 1.65]} />
            <meshStandardMaterial map={walnutTex} roughness={0.44} metalness={0.05} />
          </mesh>
          <mesh position={[-suite.tableLen * 0.34, 0.37, -0.2]}>
            <boxGeometry args={[0.14, 0.74, 1.1]} />
            <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh position={[suite.tableLen * 0.34, 0.37, -0.2]}>
            <boxGeometry args={[0.14, 0.74, 1.1]} />
            <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.5} />
          </mesh>

          {/* Conference Chairs */}
          {[-1.6, -0.55, 0.55, 1.6].map((cx, ci) => (
            <React.Fragment key={`chair_${suite.id}_${ci}`}>
              <mesh position={[cx, 0.46, -1.28]}>
                <boxGeometry args={[0.48, 0.08, 0.48]} />
                <meshStandardMaterial color="#252726" roughness={0.7} />
              </mesh>
              <mesh position={[cx, 0.46, 0.88]}>
                <boxGeometry args={[0.48, 0.08, 0.48]} />
                <meshStandardMaterial color="#252726" roughness={0.7} />
              </mesh>
            </React.Fragment>
          ))}

          {/* Live Seated Meeting Participants */}
          {suite.participants.map((emp, pIdx) => (
            <group
              key={emp.id}
              position={[-1.4 + pIdx * 1.15, 0, -1.3]}
              rotation={[0, 0, 0]}
            >
              <ArchitecturalFigure
                coatColor={emp.avatarColor || '#4A5568'}
                presenceStatus="in_meeting"
                seated
                castShadow={!isSoftwareGl}
                showPresenceRing
              />
            </group>
          ))}

          {/* Wall-mounted Presentation Screen */}
          <mesh position={[5.48, 1.75, -0.2]} rotation={[0, -Math.PI / 2, 0]}>
            <boxGeometry args={[2.8, 1.48, 0.06]} />
            <meshStandardMaterial color="#18191A" roughness={0.25} metalness={0.5} />
          </mesh>
          <mesh position={[5.44, 1.75, -0.2]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[2.64, 1.32]} />
            <meshStandardMaterial
              color="#22272A"
              emissive={suite.participants.length > 0 ? '#982D35' : '#4C6573'}
              emissiveIntensity={0.22}
              roughness={0.2}
            />
          </mesh>

          <InteractionRing
            position={[0, 0, 4.4]}
            active={hoveredStation === suite.id || nearbyId === suite.id}
            radius={1.05}
            color={suite.accent}
          />
        </group>
      ))}

      {/* =====================================================================
          8. FOUR PRIVATE GLASS ADMIN CABINS (Niloy, Shivam, Kenil, Aatmaja)
      ===================================================================== */}
      {cabinRooms.map((room, idx) => {
        const slot = CABIN_SLOTS[idx];
        if (!slot) return null;
        const owner =
          (room.ownerId ? employees.find((e) => e.id === room.ownerId) : null) ??
          employees.find((e) => e.assignedCabinId === room.id) ??
          null;
        const hasPendingKnock = knocks.some(
          (k) => k.roomId === room.id && k.status === 'pending' && k.expiresAt > now
        );
        return (
          <PrivateGlassCabin
            key={room.id}
            slot={slot}
            room={room}
            owner={owner}
            hasPendingKnock={hasPendingKnock}
            isNear={nearbyId === `cabin_${room.id}`}
            isDark={isDark}
            isSoftwareGl={isSoftwareGl}
            oakTex={oakTex}
            onSelect={(roomId) => {
              setSelectedRoomId(roomId);
              openOverlay('cabin', { roomId });
            }}
          />
        );
      })}
    </group>
  );
}
