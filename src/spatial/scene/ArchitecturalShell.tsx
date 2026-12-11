import React, { useEffect, useMemo } from 'react';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import {
  SPATIAL_PALETTE,
  createConcretePlasterTexture,
  createOakWoodTexture,
  createTravertineFloorTexture,
} from '../utils/materials';
import { WORLD_BOUNDS } from '../config/worldLayout';

interface ArchitecturalShellProps {
  isDark: boolean;
  isSoftwareGl: boolean;
}

const COLUMN_POSITIONS: [number, number][] = [
  [-11.2, -7.8],
  [11.2, -7.8],
  [-11.2, 5.2],
  [11.2, 5.2],
  [-11.2, 12.6],
  [11.2, 12.6],
];

const EXTERIOR_TREES: [number, number, number][] = [
  [-28, 0, -18],
  [-18, 0, -23],
  [-6, 0, -24],
  [7, 0, -24],
  [19, 0, -22],
  [28, 0, -16],
  [-29, 0, -4],
  [-29, 0, 10],
  [29, 0, -4],
  [29, 0, 10],
];

export function ArchitecturalShell({ isDark, isSoftwareGl }: ArchitecturalShellProps) {
  const floorTex = useMemo(() => createTravertineFloorTexture(isDark), [isDark]);
  const plasterTex = useMemo(() => createConcretePlasterTexture(isDark), [isDark]);
  const oakTex = useMemo(() => createOakWoodTexture('light'), []);

  useEffect(() => {
    return () => {
      floorTex.dispose();
      plasterTex.dispose();
      oakTex.dispose();
    };
  }, [floorTex, plasterTex, oakTex]);

  const wallHeight = WORLD_BOUNDS.wallHeight;
  const hw = WORLD_BOUNDS.halfWidth;
  const hd = WORLD_BOUNDS.halfDepth;

  const plasterColor = isDark ? '#272928' : '#ECE9E2';
  const trimColor = isDark ? '#141514' : SPATIAL_PALETTE.darkMullion;
  const stoneExterior = isDark ? '#1C1D1C' : '#DDD9D0';

  return (
    <group name="architectural_shell">
      {/* Main Honed Travertine Interior Floor Slab + Physics Collider */}
      <RigidBody type="fixed" colliders={false} name="floor_slab">
        <CuboidCollider args={[hw + 1, 0.25, hd + 1]} position={[0, -0.25, 0]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={!isSoftwareGl}>
          <planeGeometry args={[hw * 2, hd * 2]} />
          <meshStandardMaterial map={floorTex} roughness={0.78} metalness={0.04} />
        </mesh>
      </RigidBody>

      {/* Exterior Architectural Terrace Ground Plane (eliminates void beyond curtain glass) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow={!isSoftwareGl}>
        <planeGeometry args={[140, 120]} />
        <meshStandardMaterial color={stoneExterior} roughness={0.92} metalness={0.0} />
      </mesh>

      {/* Subtle North Reflecting Water Strip outside the glass pavilion */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -20.2]}>
        <planeGeometry args={[46, 3.2]} />
        <meshStandardMaterial
          color={isDark ? '#1D292F' : '#CBD6DA'}
          roughness={0.12}
          metalness={0.35}
        />
      </mesh>

      {/* Minimalist Architectural Exterior Cypress / Olive Trees */}
      {EXTERIOR_TREES.map(([tx, , tz], idx) => {
        const scale = 0.85 + (idx % 3) * 0.2;
        return (
          <group key={`ext_tree_${idx}`} position={[tx, 0, tz]} scale={scale}>
            {/* Stone planter plinth */}
            <mesh position={[0, 0.35, 0]}>
              <cylinderGeometry args={[0.9, 1.0, 0.7, 16]} />
              <meshStandardMaterial color={isDark ? '#2B2C2B' : '#D5D0C6'} roughness={0.85} />
            </mesh>
            {/* Trunk */}
            <mesh position={[0, 1.65, 0]}>
              <cylinderGeometry args={[0.12, 0.18, 2.2, 8]} />
              <meshStandardMaterial color="#5E4D3E" roughness={0.9} />
            </mesh>
            {/* Layered sculptural canopy */}
            <mesh position={[0, 3.3, 0]}>
              <dodecahedronGeometry args={[1.35, 1]} />
              <meshStandardMaterial
                color={isDark ? '#324231' : '#667C61'}
                roughness={0.88}
                metalness={0.0}
              />
            </mesh>
            <mesh position={[0.6, 2.75, 0.3]}>
              <dodecahedronGeometry args={[0.85, 1]} />
              <meshStandardMaterial
                color={isDark ? '#2B3A2A' : '#596F55'}
                roughness={0.88}
                metalness={0.0}
              />
            </mesh>
          </group>
        );
      })}

      {/* Perimeter Physics Boundaries + Architectural Curtain Glass & Mullions */}
      <RigidBody type="fixed" colliders={false} name="perimeter_walls">
        {/* North wall collider */}
        <CuboidCollider args={[hw + 0.5, wallHeight / 2, 0.25]} position={[0, wallHeight / 2, -hd]} />
        {/* South wall collider */}
        <CuboidCollider args={[hw + 0.5, wallHeight / 2, 0.25]} position={[0, wallHeight / 2, hd]} />
        {/* West wall collider */}
        <CuboidCollider args={[0.25, wallHeight / 2, hd + 0.5]} position={[-hw, wallHeight / 2, 0]} />
        {/* East wall collider */}
        <CuboidCollider args={[0.25, wallHeight / 2, hd + 0.5]} position={[hw, wallHeight / 2, 0]} />

        {/* Low Architectural Concrete Plinths along all 4 perimeters */}
        <mesh position={[0, 0.22, -hd]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[hw * 2, 0.44, 0.34]} />
          <meshStandardMaterial map={plasterTex} color={plasterColor} roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.22, hd]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[hw * 2, 0.44, 0.34]} />
          <meshStandardMaterial map={plasterTex} color={plasterColor} roughness={0.85} />
        </mesh>
        <mesh position={[-hw, 0.22, 0]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[0.34, 0.44, hd * 2]} />
          <meshStandardMaterial map={plasterTex} color={plasterColor} roughness={0.85} />
        </mesh>
        <mesh position={[hw, 0.22, 0]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[0.34, 0.44, hd * 2]} />
          <meshStandardMaterial map={plasterTex} color={plasterColor} roughness={0.85} />
        </mesh>

        {/* South Architectural Feature Solid Wall behind Reception / Noticeboard / Console */}
        <mesh position={[0, wallHeight / 2, hd]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[hw * 2, wallHeight, 0.3]} />
          <meshStandardMaterial map={plasterTex} color={plasterColor} roughness={0.86} />
        </mesh>

        {/* Subtle Top Perimeter Fascia Beams */}
        <mesh position={[0, wallHeight - 0.16, -hd]}>
          <boxGeometry args={[hw * 2 + 0.4, 0.32, 0.42]} />
          <meshStandardMaterial color={trimColor} roughness={0.42} metalness={0.35} />
        </mesh>
        <mesh position={[-hw, wallHeight - 0.16, 0]}>
          <boxGeometry args={[0.42, 0.32, hd * 2 + 0.4]} />
          <meshStandardMaterial color={trimColor} roughness={0.42} metalness={0.35} />
        </mesh>
        <mesh position={[hw, wallHeight - 0.16, 0]}>
          <boxGeometry args={[0.42, 0.32, hd * 2 + 0.4]} />
          <meshStandardMaterial color={trimColor} roughness={0.42} metalness={0.35} />
        </mesh>
      </RigidBody>

      {/* Perimeter Curtain-Wall Glass Panes (North, West, East) */}
      <mesh position={[0, wallHeight / 2 + 0.1, -hd]}>
        <boxGeometry args={[hw * 2 - 0.4, wallHeight - 0.65, 0.05]} />
        <meshPhysicalMaterial
          color={isDark ? '#8DA3B0' : '#DCE7EE'}
          transparent
          opacity={isSoftwareGl ? 0.18 : 0.22}
          roughness={0.08}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[-hw, wallHeight / 2 + 0.1, 0]}>
        <boxGeometry args={[0.05, wallHeight - 0.65, hd * 2 - 0.4]} />
        <meshPhysicalMaterial
          color={isDark ? '#8DA3B0' : '#DCE7EE'}
          transparent
          opacity={isSoftwareGl ? 0.16 : 0.2}
          roughness={0.08}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[hw, wallHeight / 2 + 0.1, 0]}>
        <boxGeometry args={[0.05, wallHeight - 0.65, hd * 2 - 0.4]} />
        <meshPhysicalMaterial
          color={isDark ? '#8DA3B0' : '#DCE7EE'}
          transparent
          opacity={isSoftwareGl ? 0.16 : 0.2}
          roughness={0.08}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>

      {/* Slim Architectural Mullions along North Curtain Wall */}
      {Array.from({ length: 11 }).map((_, idx) => {
        const mx = -20 + idx * 4;
        return (
          <mesh key={`north_mullion_${idx}`} position={[mx, wallHeight / 2, -hd]}>
            <boxGeometry args={[0.09, wallHeight, 0.14]} />
            <meshStandardMaterial color={trimColor} roughness={0.38} metalness={0.45} />
          </mesh>
        );
      })}

      {/* Slim Architectural Mullions along West & East Walls */}
      {Array.from({ length: 9 }).map((_, idx) => {
        const mz = -14 + idx * 3.5;
        return (
          <React.Fragment key={`side_mullion_${idx}`}>
            <mesh position={[-hw, wallHeight / 2, mz]}>
              <boxGeometry args={[0.14, wallHeight, 0.09]} />
              <meshStandardMaterial color={trimColor} roughness={0.38} metalness={0.45} />
            </mesh>
            <mesh position={[hw, wallHeight / 2, mz]}>
              <boxGeometry args={[0.14, wallHeight, 0.09]} />
              <meshStandardMaterial color={trimColor} roughness={0.38} metalness={0.45} />
            </mesh>
          </React.Fragment>
        );
      })}

      {/* Structural Architectural Concrete Columns */}
      {COLUMN_POSITIONS.map(([cx, cz], idx) => (
        <RigidBody key={`col_${idx}`} type="fixed" colliders={false} position={[cx, 0, cz]}>
          <CuboidCollider args={[0.36, wallHeight / 2, 0.36]} position={[0, wallHeight / 2, 0]} />
          <mesh
            position={[0, wallHeight / 2, 0]}
            castShadow={!isSoftwareGl}
            receiveShadow={!isSoftwareGl}
          >
            <boxGeometry args={[0.64, wallHeight, 0.64]} />
            <meshStandardMaterial map={plasterTex} color={plasterColor} roughness={0.82} />
          </mesh>
          {/* Minimal dark plinth collar */}
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[0.68, 0.16, 0.68]} />
            <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.3} />
          </mesh>
        </RigidBody>
      ))}

      {/* Suspended Natural Oak Acoustic Ceiling Baffles above Central Courtyard */}
      <group position={[0, wallHeight - 0.25, 1.5]}>
        {Array.from({ length: 13 }).map((_, idx) => {
          const bz = -6 + idx * 1.0;
          return (
            <mesh key={`baffle_${idx}`} position={[0, 0, bz]}>
              <boxGeometry args={[14.5, 0.22, 0.09]} />
              <meshStandardMaterial map={oakTex} roughness={0.62} metalness={0.05} />
            </mesh>
          );
        })}
        {/* Cross suspension rails */}
        <mesh position={[-5.2, 0.16, 0]}>
          <boxGeometry args={[0.08, 0.08, 13.4]} />
          <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[5.2, 0.16, 0]}>
          <boxGeometry args={[0.08, 0.08, 13.4]} />
          <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.5} />
        </mesh>
      </group>
    </group>
  );
}
