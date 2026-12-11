import React, { useEffect, useRef, useState } from 'react';
import * as PIXI from 'pixi.js';
import { ZoomIn, ZoomOut, Maximize2, Hand, MessageSquare, Video } from 'lucide-react';
import { Department, Employee, KnockRequest, OfficeRoom, PresenceStatus } from '../../types';
import { getPresenceMeta } from '../../utils/helpers';

interface Props {
  rooms: OfficeRoom[];
  employees: Employee[];
  departments: Department[];
  knocks: KnockRequest[];
  currentUserId: string;
  selectedRoomId: string | null;
  highlightedRoomIds?: string[];
  activeDepartmentFilter?: string;
  darkMode: boolean;
  compactLabels?: boolean;
  showPresence?: boolean;
  onSelectRoom: (roomId: string) => void;
  onQuickStatusChange?: (status: PresenceStatus) => void;
  onQuickKnock?: () => void;
  onQuickMessage?: () => void;
  onQuickMeeting?: () => void;
}

const WORLD_W = 1240;
const WORLD_H = 760;

interface AnimatedDoorRef {
  roomId: string;
  leaf: PIXI.Graphics;
  ripple: PIXI.Graphics;
  baseAngle: number;
  openDelta: number;
  currentAngle: number;
  targetAngle: number;
  isKnocking: boolean;
  doorX: number;
  doorY: number;
}

function drawPlant(g: PIXI.Graphics, x: number, y: number, radius: number, darkMode: boolean) {
  // Subtle shadow
  g.lineStyle(0);
  g.beginFill(darkMode ? 0x000000 : 0x252827, darkMode ? 0.28 : 0.07);
  g.drawCircle(x + 2, y + 3, radius + 1);
  g.endFill();

  // Stone planter pot
  g.lineStyle(1, darkMode ? 0x4b4e49 : 0xc8c2b8, 1);
  g.beginFill(darkMode ? 0x2f312e : 0xe9e4dc);
  g.drawCircle(x, y, radius * 0.72);
  g.endFill();

  // Organic sage olive leaves
  const leafColor = darkMode ? 0x466651 : 0x6f8f76;
  const leafLight = darkMode ? 0x5c8068 : 0x89a88f;
  g.lineStyle(0);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6 + 0.25;
    const lx = x + Math.cos(a) * (radius * 0.48);
    const ly = y + Math.sin(a) * (radius * 0.48);
    g.beginFill(i % 2 === 0 ? leafColor : leafLight, 0.92);
    g.drawEllipse(lx, ly, radius * 0.42, radius * 0.25);
    g.endFill();
  }
  g.beginFill(darkMode ? 0x3b5745 : 0x5d7d64, 0.95);
  g.drawCircle(x, y, radius * 0.25);
  g.endFill();
}

export function OfficeFloorPlanCanvas({
  rooms,
  employees,
  departments,
  knocks,
  currentUserId,
  selectedRoomId,
  highlightedRoomIds = [],
  activeDepartmentFilter = 'all',
  darkMode,
  compactLabels = false,
  showPresence = true,
  onSelectRoom,
  onQuickStatusChange,
  onQuickKnock,
  onQuickMessage,
  onQuickMeeting,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const worldRef = useRef<PIXI.Container | null>(null);
  const doorsRef = useRef<AnimatedDoorRef[]>([]);
  const hoveredRoomIdRef = useRef<string | null>(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [hoveredRoom, setHoveredRoom] = useState<OfficeRoom | null>(null);

  const currentUser = employees.find((e) => e.id === currentUserId);

  const cameraRef = useRef({
    scale: 0.85,
    x: 40,
    y: 20,
    dragging: false,
    lastX: 0,
    lastY: 0,
    dragDistance: 0,
  });

  const applyCamera = () => {
    const world = worldRef.current;
    if (!world) return;
    world.scale.set(cameraRef.current.scale);
    world.position.set(cameraRef.current.x, cameraRef.current.y);
    setZoomPct(Math.round(cameraRef.current.scale * 100));
  };

  const fitToViewport = () => {
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scaleX = (rect.width - 48) / WORLD_W;
    const scaleY = (rect.height - 96) / WORLD_H;
    const scale = Math.max(0.42, Math.min(1.15, Math.min(scaleX, scaleY)));
    cameraRef.current.scale = scale;
    cameraRef.current.x = (rect.width - WORLD_W * scale) / 2;
    cameraRef.current.y = Math.max(18, (rect.height - 48 - WORLD_H * scale) / 2);
    applyCamera();
  };

  const zoomBy = (factor: number) => {
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const prev = cameraRef.current.scale;
    const next = Math.max(0.42, Math.min(2.0, prev * factor));
    cameraRef.current.x = cx - ((cx - cameraRef.current.x) * next) / prev;
    cameraRef.current.y = cy - ((cy - cameraRef.current.y) * next) / prev;
    cameraRef.current.scale = next;
    applyCamera();
  };

  // Mount PixiJS Application + Smooth Door & Knock Ticker
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const app = new PIXI.Application({
      width: host.clientWidth || 960,
      height: host.clientHeight || 620,
      backgroundColor: darkMode ? 0x141514 : 0xf3f1ec,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    const view = app.view as HTMLCanvasElement;
    view.style.display = 'block';
    view.style.width = '100%';
    view.style.height = '100%';
    view.style.cursor = 'grab';
    host.innerHTML = '';
    host.appendChild(view);

    const world = new PIXI.Container();
    app.stage.addChild(world);

    appRef.current = app;
    worldRef.current = world;
    fitToViewport();

    let elapsed = 0;
    const onTick = (delta: number) => {
      elapsed += delta * 0.06;
      for (const d of doorsRef.current) {
        let goal = d.targetAngle;
        if (hoveredRoomIdRef.current === d.roomId && Math.abs(goal) < 0.05) {
          goal = d.openDelta * 0.35; // subtly crack door ajar on hover
        }
        // Smooth door opening/closing lerp
        d.currentAngle += (goal - d.currentAngle) * Math.min(1, 0.16 * delta);
        const knockJitter = d.isKnocking ? Math.sin(elapsed * 18) * 0.09 : 0;
        d.leaf.rotation = d.baseAngle + d.currentAngle + knockJitter;

        // Visible door knock acoustic ripples
        d.ripple.clear();
        if (d.isKnocking) {
          const phase1 = (elapsed * 0.9) % 1;
          const phase2 = (elapsed * 0.9 + 0.5) % 1;
          for (const p of [phase1, phase2]) {
            const rad = 8 + p * 34;
            const alpha = (1 - p) * 0.72;
            d.ripple.lineStyle(2, 0x982d35, alpha);
            d.ripple.drawCircle(d.doorX, d.doorY, rad);
          }
        }
      }
    };
    app.ticker.add(onTick);

    const onPointerDown = (e: PointerEvent) => {
      cameraRef.current.dragging = true;
      cameraRef.current.lastX = e.clientX;
      cameraRef.current.lastY = e.clientY;
      cameraRef.current.dragDistance = 0;
      view.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!cameraRef.current.dragging) return;
      const dx = e.clientX - cameraRef.current.lastX;
      const dy = e.clientY - cameraRef.current.lastY;
      cameraRef.current.lastX = e.clientX;
      cameraRef.current.lastY = e.clientY;
      cameraRef.current.dragDistance += Math.hypot(dx, dy);
      cameraRef.current.x += dx;
      cameraRef.current.y += dy;
      applyCamera();
    };

    const onPointerUp = () => {
      cameraRef.current.dragging = false;
      view.style.cursor = 'grab';
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = view.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      const prev = cameraRef.current.scale;
      const next = Math.max(0.42, Math.min(2.0, prev * factor));
      cameraRef.current.x = mx - ((mx - cameraRef.current.x) * next) / prev;
      cameraRef.current.y = my - ((my - cameraRef.current.y) * next) / prev;
      cameraRef.current.scale = next;
      applyCamera();
    };

    view.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    view.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      if (!hostRef.current || !appRef.current) return;
      const w = hostRef.current.clientWidth;
      const h = hostRef.current.clientHeight;
      if (w > 0 && h > 0) {
        appRef.current.renderer.resize(w, h);
      }
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      view.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      view.removeEventListener('wheel', onWheel);
      app.ticker.remove(onTick);
      app.destroy(true, { children: true });
      appRef.current = null;
      worldRef.current = null;
      doorsRef.current = [];
    };
  }, [darkMode]);

  // Draw Living Architectural Office Scene
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    world.removeChildren();
    doorsRef.current = [];

    const now = Date.now();
    const pendingKnockRoomIds = new Set(
      knocks
        .filter((k) => k.status === 'pending' && k.expiresAt > now)
        .map((k) => k.roomId)
    );

    const palette = darkMode
      ? {
          slabShadow: 0x000000,
          slab: 0x1b1d1b,
          tileGrid: 0x232623,
          wallOuter: 0x454a45,
          wallRoom: 0x3f4440,
          glassWall: 0x5c7580,
          windowPane: 0x708b99,
          daylight: 0x9eb8c2,
          roomFill: 0x202320,
          roomFillWarm: 0x232521,
          roomFillHover: 0x282b28,
          roomFillSelected: 0x2c2021,
          wood: 0x4a3f32,
          woodStroke: 0x615343,
          chair: 0x353936,
          sofa: 0x373936,
          rug: 0x272925,
          screen: 0x111312,
          doorLeaf: 0x8b6c4c,
          textPrimary: '#F2F1ED',
          textSecondary: '#9EA39E',
          corridorLabel: '#4A4F4A',
        }
      : {
          slabShadow: 0x252827,
          slab: 0xfaf8f4,
          tileGrid: 0xefeae1,
          wallOuter: 0x353835,
          wallRoom: 0x3f433f,
          glassWall: 0x8ca9b5,
          windowPane: 0xb9cfd8,
          daylight: 0xfff8eb,
          roomFill: 0xffffff,
          roomFillWarm: 0xfdfbf7,
          roomFillHover: 0xf9f6f0,
          roomFillSelected: 0xfdf4f5,
          wood: 0xe3d1b7,
          woodStroke: 0xcab393,
          chair: 0xd9d5cd,
          sofa: 0xeae5dc,
          rug: 0xf4efe6,
          screen: 0x3b403e,
          doorLeaf: 0x9b7752,
          textPrimary: '#252827',
          textSecondary: '#777C78',
          corridorLabel: '#BDB8AE',
        };

    // 1. Soft Architectural Building Drop Shadow & Warm Stone Floor Slab
    const slab = new PIXI.Graphics();
    slab.beginFill(palette.slabShadow, darkMode ? 0.35 : 0.07);
    slab.drawRoundedRect(24, 26, WORLD_W - 32, WORLD_H - 32, 10);
    slab.endFill();

    slab.lineStyle(3.5, palette.wallOuter, 1);
    slab.beginFill(palette.slab);
    slab.drawRoundedRect(16, 16, WORLD_W - 32, WORLD_H - 32, 8);
    slab.endFill();

    // Subtle travertine stone architectural tile grid (48px)
    slab.lineStyle(1, palette.tileGrid, 0.9);
    for (let x = 48; x < WORLD_W - 20; x += 48) {
      slab.moveTo(x, 19);
      slab.lineTo(x, WORLD_H - 19);
    }
    for (let y = 48; y < WORLD_H - 20; y += 48) {
      slab.moveTo(19, y);
      slab.lineTo(WORLD_W - 19, y);
    }

    // Perimeter Architectural Windows (North, East, South glazing) + Soft Natural Daylight Wash
    slab.lineStyle(0);
    slab.beginFill(palette.daylight, darkMode ? 0.04 : 0.45);
    slab.drawRect(22, 20, WORLD_W - 44, 22);
    slab.drawRect(WORLD_W - 44, 22, 24, WORLD_H - 44);
    slab.endFill();

    // Window glazing bars on North & East exterior walls
    const drawWindowRun = (x1: number, y1: number, x2: number, y2: number, vertical = false) => {
      slab.lineStyle(4, palette.windowPane, 0.95);
      slab.moveTo(x1, y1);
      slab.lineTo(x2, y2);
      slab.lineStyle(1.5, palette.wallOuter, 0.85);
      if (vertical) {
        slab.moveTo(x1 - 2, y1);
        slab.lineTo(x2 - 2, y2);
        slab.moveTo(x1 + 2, y1);
        slab.lineTo(x2 + 2, y2);
      } else {
        slab.moveTo(x1, y1 - 2);
        slab.lineTo(x2, y2 - 2);
        slab.moveTo(x1, y1 + 2);
        slab.lineTo(x2, y2 + 2);
      }
    };
    drawWindowRun(90, 16, 260, 16);
    drawWindowRun(370, 16, 780, 16);
    drawWindowRun(880, 16, 1170, 16);
    drawWindowRun(WORLD_W - 16, 70, WORLD_W - 16, 250, true);
    drawWindowRun(WORLD_W - 16, 320, WORLD_W - 16, 460, true);
    drawWindowRun(WORLD_W - 16, 540, WORLD_W - 16, 690, true);
    drawWindowRun(90, WORLD_H - 16, 250, WORLD_H - 16);
    drawWindowRun(370, WORLD_H - 16, 780, WORLD_H - 16);

    // Subtle corridor stone runners & architectural greenery
    drawPlant(slab, 308, 52, 13, darkMode);
    drawPlant(slab, 308, 412, 14, darkMode);
    drawPlant(slab, 830, 232, 12, darkMode);
    drawPlant(slab, 830, 488, 13, darkMode);
    drawPlant(slab, 308, 704, 14, darkMode);

    world.addChild(slab);

    // Architectural wayfinding floor typography
    const corridorStyle = new PIXI.TextStyle({
      fontFamily: 'Geist Mono, monospace',
      fontSize: 9.5,
      letterSpacing: 3,
      fill: palette.corridorLabel,
    });
    const walkwayText = new PIXI.Text('NORTH GALLERY CORRIDOR', corridorStyle);
    walkwayText.position.set(355, 226);
    world.addChild(walkwayText);

    const southText = new PIXI.Text('STUDIO PROMENADE', corridorStyle);
    southText.position.set(355, 465);
    world.addChild(southText);

    // 2. Render each Architectural Space / Cabin / Meeting Suite
    rooms.forEach((room) => {
      const container = new PIXI.Container();
      container.position.set(room.x, room.y);
      container.eventMode = 'static';
      container.cursor = 'pointer';

      const isSelected = room.id === selectedRoomId;
      const isHighlighted = highlightedRoomIds.includes(room.id);
      const isKnocking = pendingKnockRoomIds.has(room.id);
      const isDimmed =
        activeDepartmentFilter !== 'all' &&
        room.departmentId !== activeDepartmentFilter;

      container.alpha = isDimmed ? 0.36 : 1;

      const owner =
        (room.ownerId ? employees.find((e) => e.id === room.ownerId) : null) ??
        (room.type === 'cabin' ? employees.find((e) => e.assignedCabinId === room.id) : null) ??
        null;
      const dept = room.departmentId
        ? departments.find((d) => d.id === room.departmentId)
        : null;

      const bg = new PIXI.Graphics();

      const drawRoomShell = (hovered: boolean) => {
        bg.clear();

        // Soft ambient drop shadow inside the floor slab
        bg.lineStyle(0);
        bg.beginFill(palette.slabShadow, darkMode ? 0.2 : 0.045);
        bg.drawRoundedRect(2, 3, room.width, room.height, 5);
        bg.endFill();

        const isGlassFront =
          room.type === 'conference' || room.type === 'meeting' || room.type === 'cabin';
        const borderColor = isSelected || isKnocking
          ? 0x982d35
          : isHighlighted
          ? 0x23865b
          : hovered
          ? 0x982d35
          : palette.wallRoom;
        const borderWidth = isSelected || isHighlighted || isKnocking ? 2.5 : hovered ? 2 : 1.75;
        const baseFill =
          room.type === 'lounge' || room.type === 'waiting'
            ? palette.roomFillWarm
            : palette.roomFill;
        const fill = isSelected
          ? palette.roomFillSelected
          : hovered
          ? palette.roomFillHover
          : baseFill;

        bg.lineStyle(borderWidth, borderColor, 1);
        bg.beginFill(fill);
        bg.drawRoundedRect(0, 0, room.width, room.height, 4);
        bg.endFill();

        // Subtle glass partition highlight along doorway wall for cabins & meeting rooms
        if (isGlassFront && !isSelected && !hovered) {
          bg.lineStyle(2.5, palette.glassWall, 0.55);
          if (room.doorSide === 'bottom') {
            bg.moveTo(14, room.height);
            bg.lineTo(room.width - 14, room.height);
          } else if (room.doorSide === 'top') {
            bg.moveTo(14, 0);
            bg.lineTo(room.width - 14, 0);
          } else if (room.doorSide === 'left') {
            bg.moveTo(0, 14);
            bg.lineTo(0, room.height - 14);
          }
        }

        // Architectural Interior Furnishings (warm oak, linen, chairs, monitors, plants)
        if (room.type === 'cabin') {
          // Subtle woven area rug
          bg.lineStyle(0);
          bg.beginFill(palette.rug, 0.9);
          bg.drawRoundedRect(room.width - 134, 48, 118, room.height - 64, 5);
          bg.endFill();

          // Warm oak executive desk
          const deskW = Math.min(96, room.width * 0.44);
          const deskH = 38;
          const dx = room.width - deskW - 22;
          const dy = Math.max(58, room.height / 2 - deskH / 2 + 12);

          bg.lineStyle(1, palette.woodStroke, 1);
          bg.beginFill(palette.wood);
          bg.drawRoundedRect(dx, dy, deskW, deskH, 3);
          bg.endFill();

          // Slim monitor + keyboard
          bg.lineStyle(0);
          bg.beginFill(palette.screen, 0.85);
          bg.drawRoundedRect(dx + deskW / 2 - 16, dy + 6, 32, 4, 1.5);
          bg.beginFill(palette.chair, 0.9);
          bg.drawRoundedRect(dx + deskW / 2 - 11, dy + 15, 22, 6, 1.5);
          bg.endFill();

          // Executive swivel chair
          bg.lineStyle(1, palette.woodStroke, 0.85);
          bg.beginFill(palette.chair);
          bg.drawCircle(dx + deskW / 2, dy + deskH + 12, 9);
          bg.endFill();

          // Two guest chairs across desk
          bg.drawCircle(dx + 20, dy - 11, 6.5);
          bg.drawCircle(dx + deskW - 20, dy - 11, 6.5);

          // Small corner plant
          drawPlant(bg, room.width - 18, 22, 9, darkMode);
        } else if (room.type === 'conference') {
          // Woven carpet inlay
          bg.lineStyle(0);
          bg.beginFill(palette.rug, 0.8);
          bg.drawRoundedRect(30, 56, room.width - 60, room.height - 76, 8);
          bg.endFill();

          // Large oak boardroom table
          const tw = room.width * 0.62;
          const th = 58;
          const tx = (room.width - tw) / 2;
          const ty = (room.height - th) / 2 + 16;

          bg.lineStyle(1.2, palette.woodStroke, 1);
          bg.beginFill(palette.wood);
          bg.drawRoundedRect(tx, ty, tw, th, 14);
          bg.endFill();

          // Chairs around conference table (highlight occupied seats)
          const occCount = room.occupantIds.length;
          let chairIdx = 0;
          for (let i = 0; i < 5; i++) {
            const cx = tx + 24 + (i * (tw - 48)) / 4;
            for (const cy of [ty - 13, ty + th + 13]) {
              const occupied = chairIdx < occCount;
              bg.lineStyle(1, occupied ? 0x982d35 : palette.woodStroke, 1);
              bg.beginFill(occupied ? 0xf5dadc : palette.chair);
              bg.drawCircle(cx, cy, 7);
              bg.endFill();
              chairIdx++;
            }
          }

          // Wall-mounted presentation screen on East wall
          bg.lineStyle(0);
          bg.beginFill(palette.screen, 0.85);
          bg.drawRoundedRect(room.width - 10, ty + 4, 4, th - 8, 2);
          bg.endFill();
          drawPlant(bg, room.width - 22, 26, 10, darkMode);
        } else if (room.type === 'meeting') {
          const tw = room.width * 0.54;
          const th = 46;
          const tx = (room.width - tw) / 2;
          const ty = (room.height - th) / 2 + 14;

          bg.lineStyle(0);
          bg.beginFill(palette.rug, 0.8);
          bg.drawRoundedRect(tx - 24, ty - 24, tw + 48, th + 48, 8);
          bg.endFill();

          bg.lineStyle(1.2, palette.woodStroke, 1);
          bg.beginFill(palette.wood);
          bg.drawRoundedRect(tx, ty, tw, th, 10);
          bg.endFill();

          const occCount = room.occupantIds.length;
          let chairIdx = 0;
          for (let i = 0; i < 3; i++) {
            const cx = tx + 24 + (i * (tw - 48)) / 2;
            for (const cy of [ty - 12, ty + th + 12]) {
              const occupied = chairIdx < occCount;
              bg.lineStyle(1, occupied ? 0x982d35 : palette.woodStroke, 1);
              bg.beginFill(occupied ? 0xf5dadc : palette.chair);
              bg.drawCircle(cx, cy, 6.5);
              bg.endFill();
              chairIdx++;
            }
          }
          // Presentation display
          bg.lineStyle(0);
          bg.beginFill(palette.screen, 0.85);
          bg.drawRoundedRect(room.width - 10, ty + 4, 4, th - 8, 2);
          bg.endFill();
        } else if (room.type === 'lounge') {
          // Warm lounge rug
          bg.lineStyle(0);
          bg.beginFill(palette.rug, 0.95);
          bg.drawRoundedRect(20, 74, room.width - 42, room.height - 134, 8);
          bg.endFill();

          // L-shaped linen sofa
          bg.lineStyle(1, palette.woodStroke, 0.9);
          bg.beginFill(palette.sofa);
          bg.drawRoundedRect(28, 88, 30, 108, 6);
          bg.drawRoundedRect(28, 168, 128, 30, 6);
          bg.endFill();

          // Round oak coffee table
          bg.lineStyle(1, palette.woodStroke, 1);
          bg.beginFill(palette.wood);
          bg.drawCircle(116, 126, 22);
          bg.endFill();

          // Espresso bar counter along south wall
          bg.drawRoundedRect(28, room.height - 44, room.width - 78, 22, 4);
          for (let i = 0; i < 3; i++) {
            bg.beginFill(palette.chair);
            bg.drawCircle(54 + i * 44, room.height - 54, 6);
            bg.endFill();
          }
          drawPlant(bg, room.width - 24, room.height - 28, 12, darkMode);
        } else if (room.type === 'waiting') {
          bg.lineStyle(0);
          bg.beginFill(palette.rug, 0.9);
          bg.drawRoundedRect(22, 62, room.width - 46, room.height - 80, 6);
          bg.endFill();

          bg.lineStyle(1, palette.woodStroke, 0.9);
          bg.beginFill(palette.sofa);
          bg.drawRoundedRect(30, 74, 114, 24, 5);
          bg.drawRoundedRect(30, 126, 114, 24, 5);
          bg.endFill();

          bg.beginFill(palette.wood);
          bg.drawRoundedRect(48, 104, 78, 16, 3);
          bg.endFill();
          drawPlant(bg, room.width - 28, 112, 11, darkMode);
        } else if (room.type === 'reception') {
          // Travertine architectural reception desk
          bg.lineStyle(1.2, palette.woodStroke, 1);
          bg.beginFill(palette.wood);
          bg.drawRoundedRect(26, room.height - 62, room.width - 72, 26, 8);
          bg.endFill();
          bg.lineStyle(0);
          bg.beginFill(palette.screen, 0.8);
          bg.drawRoundedRect(56, room.height - 53, 24, 4, 1);
          bg.drawRoundedRect(108, room.height - 53, 24, 4, 1);
          bg.endFill();
          bg.lineStyle(1, palette.woodStroke, 0.8);
          bg.beginFill(palette.chair);
          bg.drawCircle(68, room.height - 24, 7);
          bg.drawCircle(120, room.height - 24, 7);
          bg.endFill();
          drawPlant(bg, room.width - 24, 30, 10, darkMode);
        } else if (room.type === 'zone') {
          // Individual employee desks in studio bays
          const cols = room.width > 280 ? 3 : 2;
          const deskW = 64;
          const deskH = 26;
          const gapX = (room.width - 40 - cols * deskW) / Math.max(1, cols - 1);
          for (const rowY of [68, room.height - 52]) {
            for (let c = 0; c < cols; c++) {
              const dx = 20 + c * (deskW + gapX);
              bg.lineStyle(1, palette.woodStroke, 1);
              bg.beginFill(palette.wood);
              bg.drawRoundedRect(dx, rowY, deskW, deskH, 3);
              bg.endFill();
              bg.lineStyle(0);
              bg.beginFill(palette.screen, 0.8);
              bg.drawRoundedRect(dx + deskW / 2 - 11, rowY + 5, 22, 3.5, 1);
              bg.endFill();
              bg.lineStyle(1, palette.woodStroke, 0.8);
              bg.beginFill(palette.chair);
              bg.drawCircle(dx + deskW / 2, rowY + deskH + 9, 6);
              bg.endFill();
            }
          }
          drawPlant(bg, room.width - 18, 22, 9, darkMode);
        }

        // Architectural door threshold gap & swing arc guide
        if (room.doorSide !== 'none') {
          const doorLen = 28;
          bg.lineStyle(1, isSelected || isKnocking ? 0x982d35 : palette.wallRoom, 0.32);
          if (room.doorSide === 'bottom') {
            const dx = Math.min(54, room.width * 0.25);
            bg.arc(dx, room.height, doorLen, -Math.PI / 2, 0);
          } else if (room.doorSide === 'top') {
            const dx = Math.min(54, room.width * 0.25);
            bg.arc(dx, 0, doorLen, 0, Math.PI / 2);
          } else if (room.doorSide === 'right') {
            const dy = room.height * 0.45;
            bg.arc(room.width, dy, doorLen, Math.PI, Math.PI * 1.5);
          } else if (room.doorSide === 'left') {
            const dy = room.height * 0.45;
            bg.arc(0, dy, doorLen, 0, Math.PI / 2);
          }
        }
      };

      drawRoomShell(false);
      container.addChild(bg);

      // 3. Animated Door Leaf + Knock Ripple Layer
      if (room.doorSide !== 'none') {
        const doorLen = 28;
        let doorX = 0;
        let doorY = 0;
        let baseAngle = 0;
        let openDelta = -1.15;

        if (room.doorSide === 'bottom') {
          doorX = Math.min(54, room.width * 0.25);
          doorY = room.height;
          baseAngle = 0; // closed pointing right along bottom wall
          openDelta = -1.18; // swings inward (up)
        } else if (room.doorSide === 'top') {
          doorX = Math.min(54, room.width * 0.25);
          doorY = 0;
          baseAngle = 0;
          openDelta = 1.18; // swings inward (down)
        } else if (room.doorSide === 'right') {
          doorX = room.width;
          doorY = room.height * 0.45;
          baseAngle = Math.PI / 2;
          openDelta = 1.18; // swings inward (left)
        } else if (room.doorSide === 'left') {
          doorX = 0;
          doorY = room.height * 0.45;
          baseAngle = Math.PI / 2;
          openDelta = -1.18; // swings inward (right)
        }

        const ownerOnlineForDoor = Boolean(owner && owner.status !== 'offline');
        const isOpenState =
          room.type === 'cabin' && !ownerOnlineForDoor
            ? false
            : room.entryPolicy === 'open' ||
              (isSelected && !room.locked && room.entryPolicy !== 'dnd') ||
              room.occupantIds.length > 1;

        const doorLeaf = new PIXI.Graphics();
        doorLeaf.position.set(doorX, doorY);
        doorLeaf.lineStyle(3.2, isKnocking ? 0x982d35 : palette.doorLeaf, 1);
        doorLeaf.moveTo(0, 0);
        doorLeaf.lineTo(doorLen, 0);
        // Brass door handle dot
        doorLeaf.lineStyle(0);
        doorLeaf.beginFill(isKnocking ? 0x982d35 : 0xc9a86a);
        doorLeaf.drawCircle(doorLen - 6, 0, 2.2);
        doorLeaf.endFill();

        const targetAngle = isOpenState ? openDelta : 0;
        doorLeaf.rotation = baseAngle + targetAngle;
        container.addChild(doorLeaf);

        const ripple = new PIXI.Graphics();
        container.addChild(ripple);

        doorsRef.current.push({
          roomId: room.id,
          leaf: doorLeaf,
          ripple,
          baseAngle,
          openDelta,
          currentAngle: isSelected ? 0 : targetAngle, // animate open smoothly when selected!
          targetAngle,
          isKnocking,
          doorX,
          doorY,
        });

        // Visible Doorway "Knocking..." indicator
        if (isKnocking) {
          const knockTag = new PIXI.Container();
          const tagBg = new PIXI.Graphics();
          tagBg.beginFill(0x982d35);
          tagBg.drawRoundedRect(0, 0, 82, 20, 5);
          tagBg.endFill();
          knockTag.addChild(tagBg);

          const tagTxt = new PIXI.Text(
            'Knocking...',
            new PIXI.TextStyle({
              fontFamily: 'Geist, sans-serif',
              fontSize: 10,
              fontWeight: '600',
              fill: '#FFFFFF',
            })
          );
          tagTxt.position.set(11, 3.5);
          knockTag.addChild(tagTxt);
          knockTag.position.set(Math.max(8, doorX - 24), Math.max(8, doorY - 26));
          container.addChild(knockTag);
        }
      }

      // 4. Room Architectural Typography
      const titleText = new PIXI.Text(
        room.name,
        new PIXI.TextStyle({
          fontFamily: 'Geist, sans-serif',
          fontSize: compactLabels ? 11.5 : 13,
          fontWeight: '600',
          fill: palette.textPrimary,
        })
      );
      titleText.position.set(14, 12);
      container.addChild(titleText);

      const policyShort =
        room.entryPolicy === 'dnd'
          ? 'Do Not Disturb'
          : room.entryPolicy === 'private'
          ? 'Private'
          : room.entryPolicy === 'knock'
          ? 'Knock'
          : 'Open';

      const cabinOwnerOnline = Boolean(owner && owner.status !== 'offline');
      const subStr =
        room.type === 'cabin'
          ? cabinOwnerOnline
            ? `Online · ${policyShort}`
            : 'Offline · Locked'
          : room.type === 'conference' || room.type === 'meeting'
          ? `${room.occupantIds.length}/${room.capacity} seats · ${
              room.occupantIds.length > 0 ? 'In use' : 'Available'
            }`
          : dept
          ? `${dept.name} · ${policyShort}`
          : `Shared · ${room.occupantIds.length}/${room.capacity}`;

      const subText = new PIXI.Text(
        subStr,
        new PIXI.TextStyle({
          fontFamily: 'Geist, sans-serif',
          fontSize: 10,
          fontWeight: room.type === 'cabin' && cabinOwnerOnline ? '600' : '400',
          fill:
            room.type === 'cabin' && cabinOwnerOnline
              ? '#23865B'
              : room.type === 'conference' && room.occupantIds.length > 0
              ? '#982D35'
              : palette.textSecondary,
        })
      );
      subText.position.set(14, 29);
      container.addChild(subText);

      // 5. Real Professional Portrait Avatars placed at workspaces
      const occupantEmployees = room.occupantIds
        .map((id) => employees.find((e) => e.id === id))
        .filter((e): e is Employee => Boolean(e));

      const displayList =
        occupantEmployees.length > 0 ? occupantEmployees : owner ? [owner] : [];

      displayList.slice(0, 4).forEach((emp, idx) => {
        const av = new PIXI.Container();
        const isPresentInside = room.occupantIds.includes(emp.id);
        const radius = 17;

        // Place avatars thoughtfully near desks/tables
        let ax = 36 + idx * 42;
        let ay = 80;
        if (room.type === 'cabin' && idx === 0) {
          ax = 46;
          ay = Math.min(room.height - 46, 94);
        } else if (room.type === 'conference' || room.type === 'meeting') {
          ax = room.width * 0.32 + idx * 46;
          ay = room.height * 0.56;
        }

        const statusMeta = getPresenceMeta(emp.status);
        const isRemote = emp.workMode === 'remote' || emp.status === 'remote';

        // Outer architectural shadow & presence halo
        const frame = new PIXI.Graphics();
        frame.beginFill(0x000000, darkMode ? 0.35 : 0.1);
        frame.drawCircle(1, 2, radius + 2);
        frame.endFill();

        // Crisp white/surface ring (tinted slate-blue for remote teammates)
        frame.lineStyle(2.5, isRemote ? 0x3b6e8c : darkMode ? 0x2d302d : 0xffffff, 1);
        const fallbackHex = parseInt(emp.avatarColor.replace('#', ''), 16) || 0x982d35;
        frame.beginFill(fallbackHex, isPresentInside ? 1 : 0.45);
        frame.drawCircle(0, 0, radius);
        frame.endFill();
        av.addChild(frame);

        if (emp.avatarUrl) {
          const tex = PIXI.Texture.from(emp.avatarUrl);
          const sprite = new PIXI.Sprite(tex);
          sprite.anchor.set(0.5);
          sprite.width = radius * 2;
          sprite.height = radius * 2;
          sprite.alpha = isPresentInside ? 1 : 0.5;

          const mask = new PIXI.Graphics();
          mask.beginFill(0xffffff);
          mask.drawCircle(0, 0, radius - 1);
          mask.endFill();
          av.addChild(mask);
          sprite.mask = mask;
          av.addChild(sprite);
        } else {
          const initText = new PIXI.Text(
            emp.initials,
            new PIXI.TextStyle({
              fontFamily: 'Geist, sans-serif',
              fontSize: 10.5,
              fontWeight: '600',
              fill: '#FFFFFF',
            })
          );
          initText.anchor.set(0.5);
          av.addChild(initText);
        }

        // Presence indicator dot
        if (showPresence) {
          const dot = new PIXI.Graphics();
          dot.lineStyle(2, darkMode ? 0x1b1d1b : 0xffffff, 1);
          dot.beginFill(statusMeta.hex);
          dot.drawCircle(radius - 4, radius - 4, 5);
          dot.endFill();
          av.addChild(dot);
        }

        // Subtle name tag beneath avatar for owner/first person
        if (idx === 0) {
          const firstName = emp.name.split(' ')[0];
          const nameLabel = new PIXI.Text(
            isRemote ? `${firstName} · Remote` : firstName,
            new PIXI.TextStyle({
              fontFamily: 'Geist, sans-serif',
              fontSize: 9.5,
              fontWeight: '500',
              fill: isRemote ? '#3B6E8C' : palette.textSecondary,
            })
          );
          nameLabel.anchor.set(0.5, 0);
          nameLabel.position.set(0, radius + 4);
          av.addChild(nameLabel);
        }

        av.position.set(ax, ay);
        container.addChild(av);
      });

      container.on('pointerover', () => {
        hoveredRoomIdRef.current = room.id;
        drawRoomShell(true);
        setHoveredRoom(room);
      });
      container.on('pointerout', () => {
        if (hoveredRoomIdRef.current === room.id) hoveredRoomIdRef.current = null;
        drawRoomShell(false);
        setHoveredRoom((prev) => (prev?.id === room.id ? null : prev));
      });
      container.on('pointertap', () => {
        if (cameraRef.current.dragDistance < 8) {
          onSelectRoom(room.id);
        }
      });

      world.addChild(container);
    });
  }, [
    rooms,
    employees,
    departments,
    knocks,
    selectedRoomId,
    highlightedRoomIds,
    activeDepartmentFilter,
    darkMode,
    compactLabels,
    showPresence,
    onSelectRoom,
  ]);

  return (
    <div className="relative w-full h-full min-h-[540px] rounded-xl border border-[#E5E2DC] dark:border-[#2D302D] bg-[#F3F1EC] dark:bg-[#141514] overflow-hidden shadow-arch">
      <div ref={hostRef} className="w-full h-full" />

      {/* Subtle Architectural Hover Tooltip */}
      {hoveredRoom && (
        <div className="pointer-events-none absolute top-3.5 left-3.5 bg-white/95 dark:bg-[#1B1D1B]/95 backdrop-blur-sm border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg px-3.5 py-2 shadow-arch">
          <p className="text-xs font-semibold text-[#252827] dark:text-[#F2F1ED]">
            {hoveredRoom.name}
          </p>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] tabular-nums">
            {hoveredRoom.occupantIds.length}/{hoveredRoom.capacity} inside · Click to open
          </p>
        </div>
      )}

      {/* Floating Quick Actions Dock (Communication & Status) */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 hidden sm:flex items-center gap-1.5 bg-white/95 dark:bg-[#1B1D1B]/95 backdrop-blur-md border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl px-2 py-1.5 shadow-arch-float">
        {currentUser && onQuickStatusChange && (
          <div className="flex items-center gap-1 pr-2 border-r border-[#E5E2DC] dark:border-[#2D302D]">
            {(['in_office', 'remote', 'busy', 'away'] as PresenceStatus[]).map((st) => {
              const meta = getPresenceMeta(st);
              const active = currentUser.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => onQuickStatusChange(st)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F3F1EC] dark:bg-[#272A27] text-[#252827] dark:text-[#F2F1ED]'
                      : 'text-[#777C78] dark:text-[#9EA39E] hover:text-[#252827] dark:hover:text-[#F2F1ED]'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {onQuickKnock && (
          <button
            type="button"
            onClick={onQuickKnock}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#982D35] text-white hover:bg-[#7E242B] whitespace-nowrap transition-colors cursor-pointer"
          >
            <Hand className="w-3.5 h-3.5" /> Knock
          </button>
        )}

        {onQuickMessage && (
          <button
            type="button"
            onClick={onQuickMessage}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#252827] dark:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#272A27] whitespace-nowrap transition-colors cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#777C78]" /> Message
          </button>
        )}

        {onQuickMeeting && (
          <button
            type="button"
            onClick={onQuickMeeting}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#252827] dark:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#272A27] whitespace-nowrap transition-colors cursor-pointer"
          >
            <Video className="w-3.5 h-3.5 text-[#777C78]" /> Meet
          </button>
        )}
      </div>

      {/* Zoom & Fit Controls */}
      <div className="absolute bottom-3.5 right-3.5 flex items-center gap-1 bg-white/95 dark:bg-[#1B1D1B]/95 backdrop-blur-sm border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg p-1 shadow-arch">
        <button
          type="button"
          onClick={() => zoomBy(0.85)}
          className="p-1.5 rounded-md text-[#777C78] hover:text-[#252827] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#272A27] cursor-pointer"
          title="Zoom out"
          aria-label="Zoom out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="px-2 text-xs font-mono tabular-nums text-[#777C78] dark:text-[#9EA39E] select-none">
          {zoomPct}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(1.18)}
          className="p-1.5 rounded-md text-[#777C78] hover:text-[#252827] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#272A27] cursor-pointer"
          title="Zoom in"
          aria-label="Zoom in"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <div className="w-px h-4 bg-[#E5E2DC] dark:bg-[#2D302D] mx-0.5" />
        <button
          type="button"
          onClick={fitToViewport}
          className="p-1.5 rounded-md text-[#777C78] hover:text-[#252827] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#272A27] cursor-pointer"
          title="Fit floor plan"
          aria-label="Fit floor plan"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Subtle Presence Legend (Top Right) */}
      <div className="absolute top-3.5 right-3.5 hidden xl:flex items-center gap-3.5 bg-white/90 dark:bg-[#1B1D1B]/90 backdrop-blur-sm border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg px-3 py-1.5 text-xs text-[#777C78] dark:text-[#9EA39E]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#23865B]" /> In office
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#3B6E8C]" /> Remote
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#982D35]" /> In meeting
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#D84A4A]" /> Busy
        </span>
      </div>
    </div>
  );
}
