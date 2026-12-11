import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { useAppStore } from '../stores/useAppStore';
import { detectSoftwareWebGL } from './utils/materials';
import { LightingAndEnv } from './scene/LightingAndEnv';
import { ArchitecturalShell } from './scene/ArchitecturalShell';
import { OfficeZones } from './scene/OfficeZones';
import { PlayerController } from './scene/PlayerController';

export default function VirtualHQCanvas() {
  const theme = useAppStore((s) => s.preferences.theme);
  const isDark = theme === 'dark';
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);

  const handleCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      const dom = gl.domElement;
      const onLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onRestored = () => {
        setContextLost(false);
      };
      dom.addEventListener('webglcontextlost', onLost, false);
      dom.addEventListener('webglcontextrestored', onRestored, false);
    },
    []
  );

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  if (contextLost) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#F5F5F2] dark:bg-[#151615] text-[#191919] dark:text-[#F5F5F2] p-6">
        <p className="text-sm font-semibold">3D graphics context paused</p>
        <p className="text-xs text-[#777C78] mt-1 max-w-sm text-center">
          Your browser reclaimed the WebGL context. Click below to restore the Neuvo Haus virtual space.
        </p>
        <button
          type="button"
          onClick={() => {
            setContextLost(false);
            setCanvasKey((k) => k + 1);
          }}
          className="mt-4 px-4 py-2 rounded-lg text-xs font-medium bg-[#191919] text-[#F5F5F2] dark:bg-[#F5F5F2] dark:text-[#191919] cursor-pointer"
        >
          Restore 3D Space
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden select-none bg-[#EFECE6] dark:bg-[#151615]">
      <Canvas
        key={canvasKey}
        shadows={!isSoftwareGl}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        camera={{ fov: 44, near: 0.15, far: 140, position: [0, 4.4, 15.8] }}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: isDark ? 1.0 : 1.06,
        }}
        onCreated={handleCreated}
      >
        <LightingAndEnv isDark={isDark} isSoftwareGl={isSoftwareGl} />
        <Suspense fallback={null}>
          <Physics gravity={[0, -22, 0]} timeStep="vary">
            <ArchitecturalShell isDark={isDark} isSoftwareGl={isSoftwareGl} />
            <OfficeZones isDark={isDark} isSoftwareGl={isSoftwareGl} />
            <PlayerController isSoftwareGl={isSoftwareGl} />
          </Physics>
        </Suspense>
      </Canvas>
    </div>
  );
}
