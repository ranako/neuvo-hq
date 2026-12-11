import React, { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface LightingAndEnvProps {
  isDark: boolean;
  isSoftwareGl: boolean;
}

export function LightingAndEnv({ isDark, isSoftwareGl }: LightingAndEnvProps) {
  const { gl, scene } = useThree();

  // Populate scene.environment using procedural RoomEnvironment PMREM (zero external HDR files)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = isDark ? 0.35 : 0.62;

    return () => {
      scene.environment = null;
      envRT.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, isDark]);

  const bgColor = isDark ? '#151615' : '#EFECE6';

  return (
    <>
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={[bgColor, 34, 82]} />

      {/* Natural soft sky-to-stone hemisphere ambient fill */}
      <hemisphereLight
        args={[
          isDark ? '#8B95A6' : '#F8FAFC',
          isDark ? '#2B2825' : '#D9D2C5',
          isDark ? 0.55 : 0.95,
        ]}
      />

      {/* Primary architectural sunlight angled through north-east clerestory & curtain glass */}
      <directionalLight
        position={[18, 26, 14]}
        intensity={isDark ? 1.05 : 1.75}
        color={isDark ? '#E8D9C5' : '#FFF7EA'}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={4}
        shadow-camera-far={72}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />

      {/* Subtle cool opposite fill to keep shadows sculptural and readable */}
      <directionalLight
        position={[-20, 14, -12]}
        intensity={isDark ? 0.32 : 0.42}
        color={isDark ? '#9EB1C9' : '#E3EAF4'}
      />

      {/* Warm interior courtyard pendant uplight accent */}
      <pointLight
        position={[0, 4.3, 1.5]}
        intensity={isDark ? 14 : 6}
        distance={22}
        decay={2}
        color="#FFEAD0"
      />
    </>
  );
}
