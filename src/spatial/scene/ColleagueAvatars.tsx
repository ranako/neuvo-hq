import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { PresenceStatus } from '../../types';

export function getPresenceHex(status: PresenceStatus): string {
  switch (status) {
    case 'in_office':
      return '#23865B';
    case 'remote':
      return '#3B6E8C';
    case 'in_meeting':
      return '#982D35';
    case 'busy':
      return '#C2414B';
    case 'away':
      return '#D99A35';
    default:
      return '#8B908C';
  }
}

interface ArchitecturalFigureProps {
  coatColor: string;
  accentColor?: string;
  presenceStatus?: PresenceStatus;
  seated?: boolean;
  isMovingRef?: React.MutableRefObject<number>; // 0 = idle, 0..1 walk, >1 run
  castShadow?: boolean;
  showPresenceRing?: boolean;
}

/**
 * Composite 9-part stylized architectural miniature figure (grounded at y = 0).
 * Minimal, clean proportions inspired by architectural scale maquettes — never cartoonish.
 */
export function ArchitecturalFigure({
  coatColor,
  accentColor = '#F5F5F2',
  presenceStatus = 'in_office',
  seated = false,
  isMovingRef,
  castShadow = false,
  showPresenceRing = false,
}: ArchitecturalFigureProps) {
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const torsoGroupRef = useRef<THREE.Group>(null);
  const phaseRef = useRef(Math.random() * Math.PI * 2);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const speed = isMovingRef ? isMovingRef.current : 0;

    if (speed > 0.08 && !seated) {
      phaseRef.current += dt * (speed > 1.2 ? 12.5 : 8.2);
      const swing = Math.sin(phaseRef.current) * (speed > 1.2 ? 0.65 : 0.44);
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.72;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.72;
      if (torsoGroupRef.current) {
        torsoGroupRef.current.position.y = Math.abs(Math.cos(phaseRef.current)) * 0.045;
      }
    } else {
      // Gentle architectural idle breath
      phaseRef.current += dt * 1.6;
      const damp = 1 - Math.exp(-10 * dt);
      if (leftLegRef.current) leftLegRef.current.rotation.x *= 1 - damp;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= 1 - damp;
      if (leftArmRef.current) leftArmRef.current.rotation.x *= 1 - damp;
      if (rightArmRef.current) rightArmRef.current.rotation.x *= 1 - damp;
      if (torsoGroupRef.current) {
        torsoGroupRef.current.position.y = seated ? -0.34 : Math.sin(phaseRef.current) * 0.012;
      }
    }
  });

  const statusHex = getPresenceHex(presenceStatus);

  return (
    <group name="architectural_figure">
      {/* Grounded contact shadow disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <circleGeometry args={[0.34, 24]} />
        <meshBasicMaterial color="#191919" transparent opacity={0.18} depthWrite={false} />
      </mesh>

      {/* Subtle status floor ring for colleagues */}
      {showPresenceRing && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]}>
          <ringGeometry args={[0.38, 0.45, 28]} />
          <meshBasicMaterial color={statusHex} transparent opacity={0.78} depthWrite={false} />
        </mesh>
      )}

      <group ref={torsoGroupRef} position={[0, seated ? -0.34 : 0, 0]}>
        {/* Left & Right Legs (grounded at y = 0 when standing) */}
        <mesh
          ref={leftLegRef}
          position={[-0.1, seated ? 0.56 : 0.42, seated ? 0.14 : 0]}
          rotation={[seated ? -Math.PI / 2.2 : 0, 0, 0]}
          castShadow={castShadow}
        >
          <capsuleGeometry args={[0.075, 0.56, 6, 12]} />
          <meshStandardMaterial color="#252726" roughness={0.72} />
        </mesh>
        <mesh
          ref={rightLegRef}
          position={[0.1, seated ? 0.56 : 0.42, seated ? 0.14 : 0]}
          rotation={[seated ? -Math.PI / 2.2 : 0, 0, 0]}
          castShadow={castShadow}
        >
          <capsuleGeometry args={[0.075, 0.56, 6, 12]} />
          <meshStandardMaterial color="#252726" roughness={0.72} />
        </mesh>

        {/* Minimal tailored torso / architectural jacket */}
        <mesh position={[0, 1.06, 0]} castShadow={castShadow}>
          <capsuleGeometry args={[0.19, 0.44, 8, 16]} />
          <meshStandardMaterial color={coatColor} roughness={0.62} metalness={0.04} />
        </mesh>

        {/* Crisp inner shirt collar accent */}
        <mesh position={[0, 1.33, 0.05]}>
          <cylinderGeometry args={[0.11, 0.13, 0.12, 16]} />
          <meshStandardMaterial color={accentColor} roughness={0.65} />
        </mesh>

        {/* Left & Right Arms */}
        <mesh
          ref={leftArmRef}
          position={[-0.25, 1.04, seated ? 0.14 : 0]}
          rotation={[seated ? -0.75 : 0, 0, 0.08]}
          castShadow={castShadow}
        >
          <capsuleGeometry args={[0.062, 0.44, 6, 12]} />
          <meshStandardMaterial color={coatColor} roughness={0.65} />
        </mesh>
        <mesh
          ref={rightArmRef}
          position={[0.25, 1.04, seated ? 0.14 : 0]}
          rotation={[seated ? -0.75 : 0, 0, -0.08]}
          castShadow={castShadow}
        >
          <capsuleGeometry args={[0.062, 0.44, 6, 12]} />
          <meshStandardMaterial color={coatColor} roughness={0.65} />
        </mesh>

        {/* Neck */}
        <mesh position={[0, 1.42, 0]}>
          <cylinderGeometry args={[0.065, 0.075, 0.1, 12]} />
          <meshStandardMaterial color="#DFC3AC" roughness={0.65} />
        </mesh>

        {/* Head */}
        <mesh position={[0, 1.59, 0]} castShadow={castShadow}>
          <sphereGeometry args={[0.155, 18, 18]} />
          <meshStandardMaterial color="#E5CBB5" roughness={0.58} />
        </mesh>

        {/* Minimal Hair Cap */}
        <mesh position={[0, 1.64, -0.025]}>
          <sphereGeometry args={[0.16, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshStandardMaterial color="#232120" roughness={0.78} />
        </mesh>

        {/* Subtle status lapel pin on front of jacket */}
        <mesh position={[0.09, 1.18, 0.185]}>
          <sphereGeometry args={[0.024, 10, 10]} />
          <meshStandardMaterial
            color={statusHex}
            emissive={statusHex}
            emissiveIntensity={0.45}
            roughness={0.3}
          />
        </mesh>
      </group>
    </group>
  );
}
