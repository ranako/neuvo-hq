import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, Map, Search, Layers, Box } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore } from '../../stores/useSpatialStore';
import { useChatDrawerStore } from '../../stores/useChatDrawerStore';
import { OfficeFloorPlanCanvas } from '../../components/office/OfficeFloorPlanCanvas';
import { CabinDetailDrawer } from '../../components/cabins/CabinDetailDrawer';
import { Avatar, Button, Card } from '../../components/ui';
import { ENTRY_POLICY_META, ROOM_TYPE_LABEL } from '../../utils/helpers';

export function OfficePage() {
  const navigate = useNavigate();
  const {
    organizations,
    currentOrganizationId,
    currentFloor,
    setFloor,
    rooms,
    employees,
    departments,
    knocks,
    currentUserId,
    selectedRoomId,
    setSelectedRoomId,
    activeDepartmentFilter,
    setActiveDepartmentFilter,
    setUserPresence,
    sendKnockRequest,
    preferences,
  } = useAppStore();
  const { spaceDimension, setSpaceDimension } = useSpatialStore();
  const openChatDrawer = useChatDrawerStore((s) => s.openDrawer);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'map' | 'list'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'map'
  );

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) {
        setViewMode('list');
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const currentOrg =
    organizations.find((o) => o.id === currentOrganizationId) ?? organizations[0];

  const floorRooms = useMemo(() => {
    return rooms.filter((r) => r.floor === currentFloor);
  }, [rooms, currentFloor]);

  const listRooms = useMemo(() => {
    if (activeDepartmentFilter === 'all') return floorRooms;
    return floorRooms.filter((r) => r.departmentId === activeDepartmentFilter);
  }, [floorRooms, activeDepartmentFilter]);

  const highlightedRoomIds = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return floorRooms
      .filter((r) => {
        const owner = employees.find((e) => e.id === r.ownerId);
        return (
          r.name.toLowerCase().includes(q) ||
          (owner && owner.name.toLowerCase().includes(q))
        );
      })
      .map((r) => r.id);
  }, [floorRooms, employees, search]);

  const handleQuickKnock = () => {
    const selected = rooms.find((r) => r.id === selectedRoomId);
    if (
      selected &&
      selected.type === 'cabin' &&
      selected.ownerId &&
      selected.ownerId !== currentUserId &&
      selected.entryPolicy !== 'dnd'
    ) {
      sendKnockRequest(selected.id);
      return;
    }
    const target = rooms.find(
      (r) =>
        r.floor === currentFloor &&
        r.type === 'cabin' &&
        r.ownerId &&
        r.ownerId !== currentUserId &&
        r.entryPolicy === 'knock'
    );
    if (target) {
      setSelectedRoomId(target.id);
      sendKnockRequest(target.id);
    }
  };

  return (
    <div className="h-full flex flex-col gap-3.5">
      {/* Slim Architectural Office Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Floor Selector */}
          <div className="inline-flex items-center bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg p-1 shadow-arch">
            <Layers className="w-3.5 h-3.5 text-[#777C78] mx-2 shrink-0" />
            {currentOrg.floors.map((fl) => (
              <button
                key={fl.id}
                type="button"
                onClick={() => setFloor(fl.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  currentFloor === fl.id
                    ? 'bg-[#982D35] text-white'
                    : 'text-[#777C78] dark:text-[#9EA39E] hover:text-[#252827] dark:hover:text-[#F2F1ED]'
                }`}
              >
                {fl.name}
              </button>
            ))}
          </div>

          <select
            value={activeDepartmentFilter}
            onChange={(e) => setActiveDepartmentFilter(e.target.value)}
            aria-label="Highlight department"
            className="text-xs bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg px-3 py-2 text-[#252827] dark:text-[#F2F1ED]"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#777C78] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Locate desk or cabin..."
              className="text-xs pl-8 pr-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-white dark:bg-[#1B1D1B] w-48 focus:outline-none focus:border-[#982D35]"
            />
          </div>

          <div className="inline-flex bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg p-1">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 rounded-md text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-[#F5DADC]/70 dark:bg-[#982D35]/25 text-[#982D35] dark:text-[#F5DADC] font-medium'
                  : 'text-[#777C78] dark:text-[#9EA39E]'
              }`}
            >
              <Map className="w-3.5 h-3.5" /> Floor Plan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#F5DADC]/70 dark:bg-[#982D35]/25 text-[#982D35] dark:text-[#F5DADC] font-medium'
                  : 'text-[#777C78] dark:text-[#9EA39E]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Room List
            </button>
          </div>

          <div className="inline-flex bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg p-1 shadow-arch">
            <button
              type="button"
              onClick={() => setSpaceDimension('2d')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                spaceDimension === '2d'
                  ? 'bg-[#982D35] text-white'
                  : 'text-[#777C78] dark:text-[#9EA39E] hover:text-[#191919] dark:hover:text-[#F5F5F2]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> 2D
            </button>
            <button
              type="button"
              onClick={() => setSpaceDimension('3d')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                spaceDimension === '3d'
                  ? 'bg-[#191919] text-[#F5F5F2] dark:bg-[#F5F5F2] dark:text-[#191919]'
                  : 'text-[#777C78] dark:text-[#9EA39E] hover:text-[#191919] dark:hover:text-[#F5F5F2]'
              }`}
            >
              <Box className="w-3.5 h-3.5" /> 3D
            </button>
          </div>
        </div>
      </div>

      {/* Main Living Office Canvas + Contextual Right Panel */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-[560px]">
        <div className="flex-1 min-w-0">
          {viewMode === 'map' ? (
            <div className="h-[580px] lg:h-[calc(100vh-146px)]">
              <OfficeFloorPlanCanvas
                rooms={floorRooms}
                employees={employees}
                departments={departments}
                knocks={knocks}
                currentUserId={currentUserId}
                selectedRoomId={selectedRoomId}
                highlightedRoomIds={highlightedRoomIds}
                activeDepartmentFilter={activeDepartmentFilter}
                darkMode={preferences.theme === 'dark'}
                compactLabels={preferences.compactFloorLabels}
                showPresence={preferences.showPresenceOnFloorplan}
                onSelectRoom={(id) => setSelectedRoomId(id)}
                onQuickStatusChange={(st) => setUserPresence(currentUserId, st)}
                onQuickKnock={handleQuickKnock}
                onQuickMessage={() => openChatDrawer()}
                onQuickMeeting={() => navigate('/app/meetings')}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {listRooms.map((room) => {
                const owner =
                  employees.find((e) => e.id === room.ownerId) ??
                  (room.type === 'cabin'
                    ? employees.find((e) => e.assignedCabinId === room.id)
                    : undefined);
                const policyMeta = ENTRY_POLICY_META[room.entryPolicy];
                const isSelected = selectedRoomId === room.id;
                const isMatch = highlightedRoomIds.includes(room.id);
                return (
                  <Card
                    key={room.id}
                    className={`p-4 transition-colors ${
                      isSelected
                        ? 'border-[#982D35]'
                        : isMatch
                        ? 'border-[#23865B]'
                        : 'hover:border-[#982D35]/60'
                    }`}
                  >
                    <div
                      onClick={() => setSelectedRoomId(room.id)}
                      className="space-y-3 cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelectedRoomId(room.id);
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">
                            {ROOM_TYPE_LABEL[room.type]} ·{' '}
                            <span className="tabular-nums">
                              {room.occupantIds.length}/{room.capacity}
                            </span>
                          </p>
                          <h3 className="text-sm font-semibold mt-0.5">{room.name}</h3>
                        </div>
                        <span className={`text-xs font-medium whitespace-nowrap ${policyMeta.textClass}`}>
                          {policyMeta.label}
                        </span>
                      </div>
                      <p className="text-xs text-[#777C78] dark:text-[#9EA39E] line-clamp-2">
                        {room.description}
                      </p>
                      <div className="flex items-center justify-between pt-2.5 border-t border-[#E5E2DC] dark:border-[#2D302D]">
                        {owner ? (
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar
                              initials={owner.initials}
                              src={owner.avatarUrl}
                              alt={owner.name}
                              color={owner.avatarColor}
                              status={owner.status}
                              size="xs"
                            />
                            <span className="text-xs truncate">{owner.name}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-[#777C78] dark:text-[#9EA39E]">
                            Shared Space
                          </span>
                        )}
                        <Button size="sm" variant="ghost">
                          Inspect
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <CabinDetailDrawer />
      </div>
    </div>
  );
}
