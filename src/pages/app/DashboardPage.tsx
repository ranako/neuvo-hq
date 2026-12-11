import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, Laptop, Video, Hand } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { OfficeFloorPlanCanvas } from '../../components/office/OfficeFloorPlanCanvas';
import { CabinDetailDrawer } from '../../components/cabins/CabinDetailDrawer';
import { Button } from '../../components/ui';

/**
 * Prioritises the living office environment over decorative dashboard cards:
 * entering /app immediately places you inside the sunlit 2D office floor plan
 * with a quiet ambient office presence header and the contextual inspector.
 */
export function DashboardPage() {
  const navigate = useNavigate();
  const {
    organizations,
    currentOrganizationId,
    currentFloor,
    employees,
    rooms,
    departments,
    meetings,
    knocks,
    currentUserId,
    selectedRoomId,
    setSelectedRoomId,
    activeDepartmentFilter,
    setUserPresence,
    sendKnockRequest,
    preferences,
  } = useAppStore();

  const org = organizations.find((o) => o.id === currentOrganizationId) ?? organizations[0];
  const me = employees.find((e) => e.id === currentUserId) ?? employees[0];
  const inOfficeCount = employees.filter((e) => e.workMode === 'in_office').length;
  const remoteCount = employees.filter((e) => e.workMode === 'remote').length;
  const liveMeetings = meetings.filter((m) => m.status === 'live').length;
  const floorRooms = rooms.filter((r) => r.floor === currentFloor);

  const handleQuickKnock = () => {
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
    <div className="h-full flex flex-col gap-4">
      {/* Quiet Architectural Studio Pulse Strip (no bulky dashboard cards) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight text-[#252827] dark:text-[#F2F1ED]">
            {org.name} — {org.officeName}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#777C78] dark:text-[#9EA39E] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#23865B]" /> {inOfficeCount} in office
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Laptop className="w-3.5 h-3.5 text-[#3B6E8C]" /> {remoteCount} remote
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5 text-[#982D35]" /> {liveMeetings} live meeting
              {liveMeetings === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleQuickKnock}>
            <Hand className="w-3.5 h-3.5" /> Knock on a Cabin
          </Button>
          <Button size="sm" onClick={() => navigate('/app/office')}>
            Full Floor Controls <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Central Living Office Canvas + Contextual Right Panel */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-[560px]">
        <div className="flex-1 min-w-0 h-[560px] lg:h-[calc(100vh-146px)]">
          <OfficeFloorPlanCanvas
            rooms={floorRooms}
            employees={employees}
            departments={departments}
            knocks={knocks}
            currentUserId={me.id}
            selectedRoomId={selectedRoomId}
            activeDepartmentFilter={activeDepartmentFilter}
            darkMode={preferences.theme === 'dark'}
            compactLabels={preferences.compactFloorLabels}
            showPresence={preferences.showPresenceOnFloorplan}
            onSelectRoom={(id) => setSelectedRoomId(id)}
            onQuickStatusChange={(st) => setUserPresence(me.id, st)}
            onQuickKnock={handleQuickKnock}
            onQuickMessage={() => navigate('/app/messages')}
            onQuickMeeting={() => navigate('/app/meetings')}
          />
        </div>
        <CabinDetailDrawer />
      </div>
    </div>
  );
}
