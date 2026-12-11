import React from 'react';
import { X, Navigation } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore } from '../../stores/useSpatialStore';
import {
  CABIN_SLOTS,
  getOrderedCabinRooms,
  STATIC_STATIONS,
  WORLD_BOUNDS,
} from '../../spatial/config/worldLayout';

const MAP_W = 280;
const MAP_H = 210;

function worldToMap(wx: number, wz: number): { x: number; y: number } {
  const nx = (wx + WORLD_BOUNDS.halfWidth) / (WORLD_BOUNDS.halfWidth * 2);
  const nz = (wz + WORLD_BOUNDS.halfDepth) / (WORLD_BOUNDS.halfDepth * 2);
  return {
    x: 12 + nx * (MAP_W - 24),
    y: 12 + nz * (MAP_H - 24),
  };
}

export function SpatialMiniMap() {
  const rooms = useAppStore((s) => s.rooms);
  const employees = useAppStore((s) => s.employees);
  const minimapOpen = useSpatialStore((s) => s.minimapOpen);
  const setMinimapOpen = useSpatialStore((s) => s.setMinimapOpen);
  const playerPosition = useSpatialStore((s) => s.playerPosition);
  const playerYaw = useSpatialStore((s) => s.playerYaw);
  const requestTeleport = useSpatialStore((s) => s.requestTeleport);

  if (!minimapOpen) return null;

  const cabinRooms = getOrderedCabinRooms(rooms);
  const playerDot = worldToMap(playerPosition[0], playerPosition[2]);

  return (
    <div
      className="fixed bottom-16 right-5 z-30 w-[304px] rounded-xl border border-[#E5E2DC] dark:border-[#2E302E] bg-[#F5F5F2]/96 dark:bg-[#191919]/95 shadow-arch-float overflow-hidden pointer-events-auto"
      role="region"
      aria-label="Spatial floor map"
    >
      <div className="px-3.5 py-2.5 border-b border-[#E5E2DC] dark:border-[#2E302E] flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-tight text-[#191919] dark:text-[#F5F5F2]">
            Neuvo Haus · Floor 01
          </p>
          <p className="text-[10px] text-[#777C78] dark:text-[#A0A0A0]">
            Click any room to walk directly there
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMinimapOpen(false)}
          className="p-1 rounded-md text-[#777C78] hover:text-[#191919] dark:hover:text-[#F5F5F2] cursor-pointer"
          aria-label="Close floor map"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3">
        <div
          className="relative rounded-lg border border-[#E5E2DC] dark:border-[#2E302E] bg-[#ECEAE4] dark:bg-[#131413] overflow-hidden"
          style={{ width: MAP_W, height: MAP_H }}
        >
          {/* Architectural Grid Lines */}
          <svg
            width={MAP_W}
            height={MAP_H}
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="absolute inset-0 pointer-events-none"
          >
            {/* Central Courtyard Rug outline */}
            <rect
              x={worldToMap(-4.4, -1.6).x}
              y={worldToMap(-4.4, -1.6).y}
              width={worldToMap(4.4, 4.6).x - worldToMap(-4.4, -1.6).x}
              height={worldToMap(4.4, 4.6).y - worldToMap(-4.4, -1.6).y}
              rx={4}
              fill="rgba(152, 45, 53, 0.06)"
              stroke="rgba(152, 45, 53, 0.25)"
              strokeWidth="1"
            />
            {/* North Meeting Suites outlines */}
            <rect
              x={worldToMap(-14.2, -16).x}
              y={worldToMap(-14.2, -16).y}
              width={worldToMap(-3.0, -8.4).x - worldToMap(-14.2, -16).x}
              height={worldToMap(-3.0, -8.4).y - worldToMap(-14.2, -16).y}
              rx={3}
              fill="rgba(25, 25, 25, 0.05)"
              stroke="rgba(120, 120, 115, 0.35)"
              strokeWidth="1"
            />
            <rect
              x={worldToMap(3.0, -16).x}
              y={worldToMap(3.0, -16).y}
              width={worldToMap(14.2, -8.4).x - worldToMap(3.0, -16).x}
              height={worldToMap(14.2, -8.4).y - worldToMap(3.0, -16).y}
              rx={3}
              fill="rgba(25, 25, 25, 0.05)"
              stroke="rgba(120, 120, 115, 0.35)"
              strokeWidth="1"
            />
            {/* Cabin footprints */}
            {CABIN_SLOTS.map((slot, idx) => {
              const tl = worldToMap(slot.center[0] - slot.size[0] / 2, slot.center[2] - slot.size[1] / 2);
              const br = worldToMap(slot.center[0] + slot.size[0] / 2, slot.center[2] + slot.size[1] / 2);
              return (
                <rect
                  key={`fp_${idx}`}
                  x={tl.x}
                  y={tl.y}
                  width={br.x - tl.x}
                  height={br.y - tl.y}
                  rx={2}
                  fill="rgba(184, 147, 106, 0.14)"
                  stroke="rgba(120, 120, 115, 0.4)"
                  strokeWidth="1"
                />
              );
            })}
          </svg>

          {/* Clickable Static Stations */}
          {STATIC_STATIONS.map((st) => {
            const pt = worldToMap(st.position[0], st.position[2]);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => requestTeleport(st.standPoint, st.standYaw)}
                title={`Walk to ${st.label}`}
                style={{ left: pt.x, top: pt.y }}
                className="absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[9px] font-medium bg-[#F5F5F2]/95 dark:bg-[#222422]/95 text-[#191919] dark:text-[#F5F5F2] border border-[#D4D1C9] dark:border-[#3A3D3A] hover:border-[#982D35] hover:text-[#982D35] transition-colors cursor-pointer whitespace-nowrap"
              >
                {st.label.split(' ')[0]}
              </button>
            );
          })}

          {/* Clickable Employee Cabins */}
          {cabinRooms.map((cabin, idx) => {
            const slot = CABIN_SLOTS[idx];
            if (!slot) return null;
            const pt = worldToMap(slot.center[0], slot.center[2]);
            const shortName = cabin.name.replace("'s Cabin", '').split(' ')[0];
            const owner =
              (cabin.ownerId ? employees.find((e) => e.id === cabin.ownerId) : null) ??
              employees.find((e) => e.assignedCabinId === cabin.id) ??
              null;
            const isOnline = Boolean(owner && owner.status !== 'offline');
            const statusDot = !isOnline
              ? 'bg-[#A0A0A0]'
              : cabin.entryPolicy === 'dnd' || cabin.locked
              ? 'bg-[#982D35]'
              : cabin.entryPolicy === 'open'
              ? 'bg-[#23865B]'
              : 'bg-[#D99A35]';

            return (
              <button
                key={cabin.id}
                type="button"
                onClick={() => requestTeleport(slot.standPoint, slot.standYaw)}
                title={`Walk to ${cabin.name} (${isOnline ? 'Online' : 'Offline'})`}
                style={{ left: pt.x, top: pt.y }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium bg-white/95 dark:bg-[#1E201E]/95 text-[#191919] dark:text-[#F5F5F2] border border-[#D4D1C9] dark:border-[#3A3D3A] hover:border-[#982D35] transition-colors cursor-pointer"
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot}`} />
                <span>{shortName}</span>
              </button>
            );
          })}

          {/* Live Player Position & Heading Indicator */}
          <div
            style={{
              left: playerDot.x,
              top: playerDot.y,
              transform: `translate(-50%, -50%) rotate(${-playerYaw}rad)`,
            }}
            className="absolute pointer-events-none z-10"
          >
            <div className="w-5 h-5 rounded-full bg-[#982D35]/18 flex items-center justify-center">
              <Navigation className="w-3 h-3 text-[#982D35] fill-[#982D35]" />
            </div>
          </div>
        </div>

        {/* Quick Legend */}
        <div className="mt-2.5 flex items-center justify-between text-[10px] text-[#777C78] dark:text-[#A0A0A0]">
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#23865B]" /> Open
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99A35]" /> Knock
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#982D35]" /> Private / DND
          </span>
        </div>
      </div>
    </div>
  );
}
