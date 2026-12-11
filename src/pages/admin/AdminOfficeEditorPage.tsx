import React, { useEffect, useRef, useState } from 'react';
import * as PIXI from 'pixi.js';
import { Plus, Save, RotateCcw, Trash2, Layers } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Button, Card, DemoIndicator } from '../../components/ui';
import { AdminNavTabs } from './AdminPages';
import { EntryPolicy, OfficeRoom, RoomType } from '../../types';
import { uid } from '../../utils/helpers';

const WORLD_W = 1240;
const WORLD_H = 760;
const GRID = 10;

function snap(val: number): number {
  return Math.round(val / GRID) * GRID;
}

export function AdminOfficeEditorPage() {
  const {
    rooms,
    employees,
    departments,
    organizations,
    currentOrganizationId,
    preferences,
    saveOfficeLayout,
    pushToast,
  } = useAppStore();

  const currentOrg =
    organizations.find((o) => o.id === currentOrganizationId) ?? organizations[0];

  const [draftRooms, setDraftRooms] = useState<OfficeRoom[]>(() =>
    rooms.map((r) => ({ ...r }))
  );
  const [floor, setFloor] = useState<number>(1);
  const [selectedId, setSelectedId] = useState<string | null>(
    rooms.find((r) => r.floor === 1)?.id ?? null
  );
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const worldRef = useRef<PIXI.Container | null>(null);
  const scaleRef = useRef(0.75);

  const dragRef = useRef<{
    mode: 'move' | 'resize' | null;
    roomId: string | null;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  }>({
    mode: null,
    roomId: null,
    startClientX: 0,
    startClientY: 0,
    origX: 0,
    origY: 0,
    origW: 0,
    origH: 0,
  });

  const darkMode = preferences.theme === 'dark';
  const floorRooms = draftRooms.filter((r) => r.floor === floor);
  const selectedRoom = draftRooms.find((r) => r.id === selectedId) ?? null;

  const updateDraftRoom = (id: string, patch: Partial<OfficeRoom>) => {
    setDraftRooms((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setHasUnsaved(true);
  };

  const handleAddRoom = () => {
    const newRoom: OfficeRoom = {
      id: uid('room'),
      name: `New Cabin ${floorRooms.length + 1}`,
      type: 'cabin',
      floor,
      departmentId: departments[0]?.id ?? null,
      ownerId: null,
      entryPolicy: 'knock',
      capacity: 3,
      occupantIds: [],
      description: 'Newly added architectural studio room.',
      locked: false,
      x: 60,
      y: 60,
      width: 220,
      height: 160,
      doorSide: 'bottom',
    };
    setDraftRooms((prev) => [...prev, newRoom]);
    setSelectedId(newRoom.id);
    setHasUnsaved(true);
  };

  const handleDeleteSelected = () => {
    if (!selectedId) return;
    setDraftRooms((prev) => prev.filter((r) => r.id !== selectedId));
    setSelectedId(null);
    setHasUnsaved(true);
  };

  const handleSave = () => {
    saveOfficeLayout(draftRooms);
    setHasUnsaved(false);
  };

  const handleCancel = () => {
    setDraftRooms(rooms.map((r) => ({ ...r })));
    setHasUnsaved(false);
    pushToast({ title: 'Unsaved layout edits discarded', variant: 'default' });
  };

  // Mount PixiJS Editor Canvas
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const app = new PIXI.Application({
      width: host.clientWidth || 820,
      height: host.clientHeight || 540,
      backgroundColor: darkMode ? 0x141514 : 0xf3f1ec,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    const view = app.view as HTMLCanvasElement;
    view.style.display = 'block';
    view.style.width = '100%';
    view.style.height = '100%';
    host.innerHTML = '';
    host.appendChild(view);

    const world = new PIXI.Container();
    app.stage.addChild(world);
    appRef.current = app;
    worldRef.current = world;

    const fit = () => {
      if (!hostRef.current || !worldRef.current || !appRef.current) return;
      const w = hostRef.current.clientWidth;
      const h = hostRef.current.clientHeight;
      if (w <= 0 || h <= 0) return;
      appRef.current.renderer.resize(w, h);
      const s = Math.min((w - 28) / WORLD_W, (h - 28) / WORLD_H);
      scaleRef.current = s;
      worldRef.current.scale.set(s);
      worldRef.current.position.set((w - WORLD_W * s) / 2, (h - WORLD_H * s) / 2);
    };

    fit();

    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag.mode || !drag.roomId) return;
      const dx = (e.clientX - drag.startClientX) / scaleRef.current;
      const dy = (e.clientY - drag.startClientY) / scaleRef.current;

      if (drag.mode === 'move') {
        const nextX = Math.max(20, Math.min(WORLD_W - drag.origW - 20, snap(drag.origX + dx)));
        const nextY = Math.max(20, Math.min(WORLD_H - drag.origH - 20, snap(drag.origY + dy)));
        setDraftRooms((prev) =>
          prev.map((r) => (r.id === drag.roomId ? { ...r, x: nextX, y: nextY } : r))
        );
        setHasUnsaved(true);
      } else if (drag.mode === 'resize') {
        const nextW = Math.max(140, Math.min(WORLD_W - drag.origX - 20, snap(drag.origW + dx)));
        const nextH = Math.max(110, Math.min(WORLD_H - drag.origY - 20, snap(drag.origH + dy)));
        setDraftRooms((prev) =>
          prev.map((r) => (r.id === drag.roomId ? { ...r, width: nextW, height: nextH } : r))
        );
        setHasUnsaved(true);
      }
    };

    const onUp = () => {
      dragRef.current.mode = null;
      dragRef.current.roomId = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(fit);
    ro.observe(host);

    return () => {
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      app.destroy(true, { children: true });
      appRef.current = null;
      worldRef.current = null;
    };
  }, [darkMode]);

  // Draw Editable Rooms
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    world.removeChildren();

    const slab = new PIXI.Graphics();
    slab.lineStyle(2, darkMode ? 0x3f433f : 0x3b3e3b, 0.9);
    slab.beginFill(darkMode ? 0x1b1d1b : 0xfaf8f4);
    slab.drawRoundedRect(16, 16, WORLD_W - 32, WORLD_H - 32, 8);
    slab.endFill();

    slab.lineStyle(1, darkMode ? 0x262926 : 0xece8e0, 1);
    for (let x = 40; x < WORLD_W - 20; x += 40) {
      slab.moveTo(x, 18);
      slab.lineTo(x, WORLD_H - 18);
    }
    for (let y = 40; y < WORLD_H - 20; y += 40) {
      slab.moveTo(18, y);
      slab.lineTo(WORLD_W - 18, y);
    }
    world.addChild(slab);

    floorRooms.forEach((room) => {
      const isSelected = room.id === selectedId;
      const container = new PIXI.Container();
      container.position.set(room.x, room.y);
      container.eventMode = 'static';
      container.cursor = 'move';

      const rect = new PIXI.Graphics();
      rect.lineStyle(isSelected ? 2.5 : 1.5, isSelected ? 0x982d35 : darkMode ? 0x525752 : 0x454946);
      rect.beginFill(
        isSelected
          ? darkMode
            ? 0x2c1d20
            : 0xfdf5f5
          : darkMode
          ? 0x212421
          : 0xffffff
      );
      rect.drawRoundedRect(0, 0, room.width, room.height, 6);
      rect.endFill();
      container.addChild(rect);

      const label = new PIXI.Text(
        room.name,
        new PIXI.TextStyle({
          fontFamily: 'Geist, Inter, sans-serif',
          fontSize: 13,
          fontWeight: '600',
          fill: darkMode ? '#F2F1ED' : '#252827',
        })
      );
      label.position.set(12, 12);
      container.addChild(label);

      const dims = new PIXI.Text(
        `${room.width}×${room.height} · ${room.type.toUpperCase()}`,
        new PIXI.TextStyle({
          fontFamily: 'Geist Mono, monospace',
          fontSize: 10,
          fill: darkMode ? '#9EA39E' : '#777C78',
        })
      );
      dims.position.set(12, 32);
      container.addChild(dims);

      container.on('pointerdown', (e) => {
        e.stopPropagation();
        setSelectedId(room.id);
        const orig = e.nativeEvent as PointerEvent;
        dragRef.current = {
          mode: 'move',
          roomId: room.id,
          startClientX: orig.clientX,
          startClientY: orig.clientY,
          origX: room.x,
          origY: room.y,
          origW: room.width,
          origH: room.height,
        };
      });

      // Resize Handle (bottom-right corner)
      const handle = new PIXI.Graphics();
      handle.beginFill(isSelected ? 0x982d35 : 0x9ea39e);
      handle.drawRoundedRect(room.width - 16, room.height - 16, 14, 14, 3);
      handle.endFill();
      handle.eventMode = 'static';
      handle.cursor = 'nwse-resize';

      handle.on('pointerdown', (e) => {
        e.stopPropagation();
        setSelectedId(room.id);
        const orig = e.nativeEvent as PointerEvent;
        dragRef.current = {
          mode: 'resize',
          roomId: room.id,
          startClientX: orig.clientX,
          startClientY: orig.clientY,
          origX: room.x,
          origY: room.y,
          origW: room.width,
          origH: room.height,
        };
      });

      container.addChild(handle);
      world.addChild(container);
    });
  }, [floorRooms, selectedId, darkMode]);

  return (
    <div className="max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Interactive Office Editor</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Drag rooms to reposition, pull the corner handle to resize, and configure studio spaces.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleAddRoom}>
            <Plus className="w-4 h-4" /> Add Room
          </Button>
          <Button variant="outline" size="sm" disabled={!hasUnsaved} onClick={handleCancel}>
            <RotateCcw className="w-4 h-4" /> Cancel
          </Button>
          <Button size="sm" disabled={!hasUnsaved} onClick={handleSave}>
            <Save className="w-4 h-4" /> Save Layout
          </Button>
        </div>
      </div>

      <AdminNavTabs />

      {/* Floor Switcher & Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="inline-flex items-center bg-[#FFFFFF] dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg p-1">
          <Layers className="w-3.5 h-3.5 text-[#777C78] mx-2" />
          {currentOrg.floors.map((fl) => (
            <button
              key={fl.id}
              type="button"
              onClick={() => {
                setFloor(fl.id);
                setSelectedId(draftRooms.find((r) => r.floor === fl.id)?.id ?? null);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                floor === fl.id
                  ? 'bg-[#982D35] text-white'
                  : 'text-[#777C78] dark:text-[#9EA39E] hover:text-[#252827] dark:hover:text-[#F2F1ED]'
              }`}
            >
              {fl.name}
            </button>
          ))}
        </div>
        <DemoIndicator
          label={
            hasUnsaved
              ? 'Unsaved edits — click Save Layout to persist locally'
              : 'All layout edits saved locally'
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* PixiJS Editor Canvas */}
        <div className="lg:col-span-8 h-[560px] rounded-xl border border-[#E5E2DC] dark:border-[#2D302D] overflow-hidden bg-[#F3F1EC] dark:bg-[#141514] shadow-arch">
          <div ref={hostRef} className="w-full h-full" />
        </div>

        {/* Selected Room Inspector */}
        <Card className="lg:col-span-4 p-5 space-y-4">
          {selectedRoom ? (
            <>
              <div className="flex items-center justify-between border-b border-[#E5E2DC] dark:border-[#2D302D] pb-3">
                <div>
                  <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">Selected Room</p>
                  <h2 className="text-sm font-semibold">{selectedRoom.name}</h2>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-[#D84A4A] hover:text-[#D84A4A]"
                  onClick={handleDeleteSelected}
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </Button>
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="font-medium block mb-1">Room name</label>
                  <input
                    value={selectedRoom.name}
                    onChange={(e) => updateDraftRoom(selectedRoom.id, { name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium block mb-1">Type</label>
                    <select
                      value={selectedRoom.type}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, { type: e.target.value as RoomType })
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    >
                      <option value="cabin">Cabin</option>
                      <option value="meeting">Meeting Room</option>
                      <option value="conference">Conference</option>
                      <option value="lounge">Lounge</option>
                      <option value="reception">Reception</option>
                      <option value="waiting">Waiting</option>
                      <option value="zone">Department Wing</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Entry policy</label>
                    <select
                      value={selectedRoom.entryPolicy}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, {
                          entryPolicy: e.target.value as EntryPolicy,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    >
                      <option value="open">Open Door</option>
                      <option value="knock">Knock Required</option>
                      <option value="private">Private</option>
                      <option value="dnd">Do Not Disturb</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium block mb-1">Department</label>
                    <select
                      value={selectedRoom.departmentId ?? ''}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, {
                          departmentId: e.target.value || null,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    >
                      <option value="">None</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Cabin owner</label>
                    <select
                      value={selectedRoom.ownerId ?? ''}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, { ownerId: e.target.value || null })
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    >
                      <option value="">Unassigned</option>
                      {employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium block mb-1">Door swing side</label>
                    <select
                      value={selectedRoom.doorSide}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, {
                          doorSide: e.target.value as OfficeRoom['doorSide'],
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    >
                      <option value="top">Top</option>
                      <option value="bottom">Bottom</option>
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                      <option value="none">No Door</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Capacity</label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={selectedRoom.capacity}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, { capacity: Number(e.target.value) || 1 })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#E5E2DC] dark:border-[#2D302D] font-mono tabular-nums">
                  <div>
                    <label className="text-[11px] text-[#777C78] block mb-1">X</label>
                    <input
                      type="number"
                      value={selectedRoom.x}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, { x: Number(e.target.value) || 20 })
                      }
                      className="w-full px-2 py-1.5 rounded border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#777C78] block mb-1">Y</label>
                    <input
                      type="number"
                      value={selectedRoom.y}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, { y: Number(e.target.value) || 20 })
                      }
                      className="w-full px-2 py-1.5 rounded border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#777C78] block mb-1">W</label>
                    <input
                      type="number"
                      value={selectedRoom.width}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, {
                          width: Math.max(140, Number(e.target.value) || 140),
                        })
                      }
                      className="w-full px-2 py-1.5 rounded border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#777C78] block mb-1">H</label>
                    <input
                      type="number"
                      value={selectedRoom.height}
                      onChange={(e) =>
                        updateDraftRoom(selectedRoom.id, {
                          height: Math.max(110, Number(e.target.value) || 110),
                        })
                      }
                      className="w-full px-2 py-1.5 rounded border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[#777C78] dark:text-[#9EA39E]">
              Click any room on the floor plan to inspect, move, or resize it.
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
