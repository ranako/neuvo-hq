import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RigidBody, CapsuleCollider, RapierRigidBody } from '@react-three/rapier';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore } from '../../stores/useSpatialStore';
import {
  PLAYER_SPAWN,
  WORLD_BOUNDS,
  buildSpatialInteractables,
  resolveZoneAtPosition,
} from '../config/worldLayout';
import { ArchitecturalFigure } from './ColleagueAvatars';

interface PlayerControllerProps {
  isSoftwareGl: boolean;
}

// Pre-allocated vectors for zero-GC useFrame loop
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

function isTypingInFormField(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || (el as HTMLElement).isContentEditable;
}

export function PlayerController({ isSoftwareGl }: PlayerControllerProps) {
  const { camera, gl } = useThree();
  const bodyRef = useRef<RapierRigidBody>(null);
  const avatarGroupRef = useRef<THREE.Group>(null);
  const isMovingRef = useRef(0);

  const rooms = useAppStore((s) => s.rooms);
  const employees = useAppStore((s) => s.employees);
  const currentUserId = useAppStore((s) => s.currentUserId);
  const setSelectedRoomId = useAppStore((s) => s.setSelectedRoomId);

  const currentUser = useMemo(
    () => employees.find((e) => e.id === currentUserId) ?? employees[0],
    [employees, currentUserId]
  );

  const interactables = useMemo(() => buildSpatialInteractables(rooms), [rooms]);

  // Mutable input & orbit camera state (never triggers React re-renders)
  const keysRef = useRef<Record<string, boolean>>({});
  const cameraYawRef = useRef(0); // 0 looks North (-Z)
  const cameraPitchRef = useRef(0.36);
  const cameraDistanceRef = useRef(7.4);
  const targetDistanceRef = useRef(7.4);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const avatarYawRef = useRef(Math.PI);
  const jumpCooldownRef = useRef(0);
  const hudSyncTimerRef = useRef(0);
  const smoothedLookRef = useRef(new THREE.Vector3(PLAYER_SPAWN[0], 1.4, PLAYER_SPAWN[2]));

  // Keyboard & Pointer Orbit Controls
  useEffect(() => {
    const dom = gl.domElement;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingInFormField()) return;
      const code = e.code;
      const spatial = useSpatialStore.getState();

      // Esc toggles pause menu or closes active overlay
      if (code === 'Escape') {
        e.preventDefault();
        if (spatial.activeOverlay) {
          spatial.closeOverlay();
        } else {
          spatial.openOverlay('pause');
        }
        return;
      }

      // M toggles spatial mini-map
      if (code === 'KeyM' && !spatial.activeOverlay) {
        e.preventDefault();
        spatial.toggleMinimap();
        return;
      }

      // V toggles camera perspective (Third-person <-> Architectural Overview)
      if (code === 'KeyV' && !spatial.activeOverlay) {
        e.preventDefault();
        spatial.toggleCameraMode();
        return;
      }

      // E interacts with nearby world object
      if (code === 'KeyE' && !spatial.activeOverlay) {
        const nearby = spatial.nearbyInteractable;
        if (nearby) {
          e.preventDefault();
          if (nearby.targetRoomId) {
            setSelectedRoomId(nearby.targetRoomId);
          }
          spatial.openOverlay(nearby.overlay, {
            roomId: nearby.targetRoomId ?? null,
            departmentId: nearby.targetDepartmentId ?? null,
          });
        }
        return;
      }

      if (spatial.activeOverlay) return;

      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        code === 'Space'
      ) {
        if (code === 'Space') e.preventDefault();
        keysRef.current[code] = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    const handleBlur = () => {
      keysRef.current = {};
      draggingRef.current = false;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (useSpatialStore.getState().activeOverlay) return;
      if (e.button === 0 || e.button === 2) {
        draggingRef.current = true;
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      cameraYawRef.current -= dx * 0.0055;
      cameraPitchRef.current = THREE.MathUtils.clamp(
        cameraPitchRef.current + dy * 0.0045,
        0.16,
        1.12
      );
    };

    const handlePointerUp = () => {
      draggingRef.current = false;
    };

    const handleWheel = (e: WheelEvent) => {
      if (useSpatialStore.getState().activeOverlay) return;
      e.preventDefault();
      targetDistanceRef.current = THREE.MathUtils.clamp(
        targetDistanceRef.current + e.deltaY * 0.006,
        3.8,
        15.5
      );
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('wheel', handleWheel, { passive: false });
    dom.addEventListener('contextmenu', handleContextMenu);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [gl, setSelectedRoomId]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const body = bodyRef.current;
    if (!body) return;

    const spatial = useSpatialStore.getState();

    // 1. Handle one-shot teleport requests from Mini-Map / People Directory
    if (spatial.teleportRequest) {
      const [tx, ty, tz] = spatial.teleportRequest.position;
      body.setTranslation({ x: tx, y: ty + 0.05, z: tz }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (spatial.teleportRequest.yaw !== undefined) {
        cameraYawRef.current = spatial.teleportRequest.yaw;
        avatarYawRef.current = spatial.teleportRequest.yaw + Math.PI;
      }
      spatial.clearTeleportRequest();
    }

    const pos = body.translation();
    const vel = body.linvel();

    // Safety clamp inside studio pavilion if physics ever pushes past perimeter
    if (
      Math.abs(pos.x) > WORLD_BOUNDS.halfWidth + 2 ||
      Math.abs(pos.z) > WORLD_BOUNDS.halfDepth + 2 ||
      pos.y < -2
    ) {
      body.setTranslation({ x: PLAYER_SPAWN[0], y: 0.2, z: PLAYER_SPAWN[2] }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }

    // 2. Movement Vector relative to camera yaw
    const keys = keysRef.current;
    const controlsActive = !spatial.activeOverlay;
    const forwardInput =
      controlsActive
        ? (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0)
        : 0;
    const strafeInput =
      controlsActive
        ? (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)
        : 0;
    const isRunning = controlsActive && Boolean(keys.ShiftLeft || keys.ShiftRight);

    _forward.set(-Math.sin(cameraYawRef.current), 0, -Math.cos(cameraYawRef.current));
    _right.set(Math.cos(cameraYawRef.current), 0, -Math.sin(cameraYawRef.current));
    _moveDir
      .set(0, 0, 0)
      .addScaledVector(_forward, forwardInput)
      .addScaledVector(_right, strafeInput);

    const hasMovement = _moveDir.lengthSq() > 0.001;
    const maxSpeed = isRunning ? 9.2 : 5.2;

    if (hasMovement) {
      _moveDir.normalize();
      const vx = THREE.MathUtils.damp(vel.x, _moveDir.x * maxSpeed, 12, dt);
      const vz = THREE.MathUtils.damp(vel.z, _moveDir.z * maxSpeed, 12, dt);
      body.setLinvel({ x: vx, y: vel.y, z: vz }, true);

      // Smoothly rotate character toward movement direction
      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      let diff = targetYaw - avatarYawRef.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      avatarYawRef.current += diff * (1 - Math.exp(-12 * dt));
      isMovingRef.current = isRunning ? 1.5 : 0.85;
    } else {
      const vx = THREE.MathUtils.damp(vel.x, 0, 14, dt);
      const vz = THREE.MathUtils.damp(vel.z, 0, 14, dt);
      body.setLinvel({ x: vx, y: vel.y, z: vz }, true);
      isMovingRef.current = 0;
    }

    // 3. Spacebar Jump (grounded check)
    jumpCooldownRef.current = Math.max(0, jumpCooldownRef.current - dt);
    const isGrounded = pos.y <= 0.16 && Math.abs(vel.y) < 0.35;
    if (controlsActive && keys.Space && isGrounded && jumpCooldownRef.current <= 0) {
      body.setLinvel({ x: vel.x, y: 7.4, z: vel.z }, true);
      jumpCooldownRef.current = 0.38;
    }

    if (avatarGroupRef.current) {
      avatarGroupRef.current.rotation.y = avatarYawRef.current;
    }

    // 4. Smooth Third-Person / Architectural Overview Camera
    cameraDistanceRef.current = THREE.MathUtils.damp(
      cameraDistanceRef.current,
      targetDistanceRef.current,
      9,
      dt
    );

    if (spatial.cameraMode === 'overview') {
      _desiredCamPos.set(pos.x * 0.45, 22, pos.z * 0.45 + 18);
      _lookTarget.set(pos.x * 0.5, 0.5, pos.z * 0.5 - 2);
    } else {
      const dist = cameraDistanceRef.current;
      const pitch = cameraPitchRef.current;
      const yaw = cameraYawRef.current;
      const horiz = Math.cos(pitch) * dist;
      const vert = Math.sin(pitch) * dist;

      _desiredCamPos.set(
        pos.x + Math.sin(yaw) * horiz,
        Math.max(1.2, pos.y + 1.45 + vert),
        pos.z + Math.cos(yaw) * horiz
      );
      _lookTarget.set(pos.x, pos.y + 1.38, pos.z);
    }

    const camSmooth = 1 - Math.exp(-8.5 * dt);
    camera.position.lerp(_desiredCamPos, camSmooth);
    smoothedLookRef.current.lerp(_lookTarget, camSmooth);
    camera.lookAt(smoothedLookRef.current);

    // 5. Throttled HUD & Proximity Zone Sync (~6Hz — zero per-frame React overhead)
    hudSyncTimerRef.current += dt;
    if (hudSyncTimerRef.current >= 0.16) {
      hudSyncTimerRef.current = 0;

      const zone = resolveZoneAtPosition(pos.x, pos.z, rooms);
      spatial.setCurrentZone(zone.name, zone.subtitle);

      // Find nearest interactable within its trigger radius
      let closest = null;
      let closestDistSq = Infinity;
      for (let i = 0; i < interactables.length; i++) {
        const item = interactables[i];
        const dx = pos.x - item.position[0];
        const dz = pos.z - item.position[2];
        const dSq = dx * dx + dz * dz;
        if (dSq <= item.radius * item.radius && dSq < closestDistSq) {
          closestDistSq = dSq;
          closest = item;
        }
      }
      spatial.setNearbyInteractable(closest);

      if (spatial.minimapOpen) {
        spatial.updatePlayerSnapshot([pos.x, pos.y, pos.z], cameraYawRef.current);
      }
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      type="dynamic"
      colliders={false}
      position={PLAYER_SPAWN}
      enabledRotations={[false, false, false]}
      linearDamping={0.4}
      name="player_controller"
    >
      <CapsuleCollider args={[0.52, 0.32]} position={[0, 0.84, 0]} />
      <group ref={avatarGroupRef}>
        <ArchitecturalFigure
          coatColor={currentUser?.avatarColor || '#191919'}
          accentColor="#F5F5F2"
          presenceStatus={currentUser?.status || 'in_office'}
          isMovingRef={isMovingRef}
          castShadow={!isSoftwareGl}
        />
      </group>
    </RigidBody>
  );
}
