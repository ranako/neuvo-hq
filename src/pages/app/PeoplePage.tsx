import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Hand,
  MessageSquare,
  MapPin,
  X,
  Users,
  Building2,
  Globe,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore } from '../../stores/useSpatialStore';
import { getCabinTeleportTarget } from '../../spatial/config/worldLayout';
import { Avatar, Button, Card, EmptyState, PresenceLabel } from '../../components/ui';
import { Employee } from '../../types';

export function PeoplePage() {
  const navigate = useNavigate();
  const {
    employees,
    departments,
    rooms,
    currentUserId,
    sendKnockRequest,
    startOrOpenConversation,
    setSelectedRoomId,
    setFloor,
  } = useAppStore();
  const { requestTeleport, openOverlay, closeOverlay } = useSpatialStore();

  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [drawerEmp, setDrawerEmp] = useState<Employee | null>(null);

  const inOfficeCount = employees.filter((e) => e.workMode === 'in_office').length;
  const remoteCount = employees.filter((e) => e.workMode === 'remote').length;

  const filtered = employees.filter((e) => {
    const matchQ =
      e.name.toLowerCase().includes(query.toLowerCase()) ||
      e.title.toLowerCase().includes(query.toLowerCase());
    const matchDept = deptFilter === 'all' || e.departmentId === deptFilter;
    const matchStatus = statusFilter === 'all' || e.status === statusFilter;
    return matchQ && matchDept && matchStatus;
  });

  return (
    <div className="max-w-[1200px] mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">People & Studio Presence</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5 tabular-nums">
            {employees.length} team members · {inOfficeCount} in office · {remoteCount} remote
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#777C78] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people..."
              className="text-xs pl-8 pr-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FFFFFF] dark:bg-[#1B1D1B] w-48 focus:outline-none focus:border-[#982D35]"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter by department"
            className="text-xs px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FFFFFF] dark:bg-[#1B1D1B]"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="text-xs px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FFFFFF] dark:bg-[#1B1D1B]"
          >
            <option value="all">All Statuses</option>
            <option value="in_office">In office</option>
            <option value="remote">Remote</option>
            <option value="in_meeting">In meeting</option>
            <option value="away">Away</option>
            <option value="busy">Busy</option>
            <option value="offline">Offline</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No matching team members"
          description="Try clearing your search or presence status filter."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setQuery('');
                setDeptFilter('all');
                setStatusFilter('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((emp) => {
            const dept = departments.find((d) => d.id === emp.departmentId);
            const cabin = rooms.find((r) => r.id === emp.assignedCabinId);
            const isMe = emp.id === currentUserId;
            return (
              <Card key={emp.id} className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setDrawerEmp(emp)}
                      className="flex items-center gap-3 text-left group cursor-pointer min-w-0"
                    >
                      <Avatar
                        src={emp.avatarUrl}
                        alt={emp.name}
                        initials={emp.initials}
                        color={emp.avatarColor}
                        status={emp.status}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold group-hover:text-[#982D35] dark:group-hover:text-[#F5DADC] truncate">
                          {emp.name}{' '}
                          {isMe && (
                            <span className="text-xs font-normal text-[#982D35] dark:text-[#F5DADC]">
                              (You)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#777C78] dark:text-[#9EA39E] truncate">
                          {emp.title}
                        </p>
                      </div>
                    </button>
                    <PresenceLabel status={emp.status} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#777C78] dark:text-[#9EA39E]">
                    <span className="inline-flex items-center gap-1">
                      {emp.workMode === 'in_office' ? (
                        <>
                          <Building2 className="w-3 h-3 text-[#23865B]" /> In Studio
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3 text-[#3B6E8C]" /> Remote
                        </>
                      )}
                    </span>
                    {dept && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{dept.name}</span>
                      </>
                    )}
                    {cabin && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[#982D35] dark:text-[#F5DADC] font-medium">
                          <MapPin className="w-3 h-3" /> {cabin.name}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 pt-3 border-t border-[#E5E2DC] dark:border-[#2D302D]">
                  {cabin && !isMe && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => {
                        sendKnockRequest(cabin.id);
                        setFloor(cabin.floor);
                        setSelectedRoomId(cabin.id);
                        const target = getCabinTeleportTarget(cabin.id, rooms);
                        if (target) requestTeleport(target.position, target.yaw);
                        openOverlay('cabin', { roomId: cabin.id });
                        navigate('/app/office');
                      }}
                    >
                      <Hand className="w-3.5 h-3.5" /> Knock
                    </Button>
                  )}
                  {!isMe && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        startOrOpenConversation(emp.id);
                        navigate('/app/messages');
                      }}
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> Message
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setDrawerEmp(emp)}>
                    Profile
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Employee Profile Drawer */}
      {drawerEmp && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#1B1D1B] h-full border-l border-[#E5E2DC] dark:border-[#2D302D] p-6 flex flex-col justify-between overflow-y-auto shadow-arch-float">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar
                    src={drawerEmp.avatarUrl}
                    alt={drawerEmp.name}
                    initials={drawerEmp.initials}
                    color={drawerEmp.avatarColor}
                    status={drawerEmp.status}
                    size="lg"
                  />
                  <div>
                    <h3 className="text-base font-semibold">{drawerEmp.name}</h3>
                    <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">{drawerEmp.title}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerEmp(null)}
                  aria-label="Close profile drawer"
                  className="p-1.5 rounded-md hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <PresenceLabel status={drawerEmp.status} />
                <span aria-hidden="true" className="text-[#E5E2DC] dark:text-[#2D302D]">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-[#777C78] dark:text-[#9EA39E]">
                  {drawerEmp.workMode === 'in_office' ? (
                    <>
                      <Building2 className="w-3.5 h-3.5 text-[#23865B]" /> Physical Studio Seat
                    </>
                  ) : (
                    <>
                      <Globe className="w-3.5 h-3.5 text-[#3B6E8C]" /> Remote Desk
                    </>
                  )}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[#777C78] dark:text-[#C9CDC9]">
                {drawerEmp.bio}
              </p>

              <div className="space-y-3 text-xs border-t border-[#E5E2DC] dark:border-[#2D302D] pt-4">
                <div className="flex justify-between">
                  <span className="text-[#777C78] dark:text-[#9EA39E]">Email</span>
                  <span>{drawerEmp.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777C78] dark:text-[#9EA39E]">Department</span>
                  <span>
                    {departments.find((d) => d.id === drawerEmp.departmentId)?.name ?? 'Unassigned'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777C78] dark:text-[#9EA39E]">Location</span>
                  <span>{drawerEmp.location}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777C78] dark:text-[#9EA39E]">Timezone</span>
                  <span>{drawerEmp.timezone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777C78] dark:text-[#9EA39E]">Assigned Cabin</span>
                  <span>
                    {rooms.find((r) => r.id === drawerEmp.assignedCabinId)?.name ?? 'None'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-4 border-t border-[#E5E2DC] dark:border-[#2D302D]">
              {drawerEmp.assignedCabinId && (
                <Button
                  className="flex-1"
                  onClick={() => {
                    const cabin = rooms.find((r) => r.id === drawerEmp.assignedCabinId);
                    if (cabin) {
                      setFloor(cabin.floor);
                      const target = getCabinTeleportTarget(cabin.id, rooms);
                      if (target) requestTeleport(target.position, target.yaw);
                    }
                    setSelectedRoomId(drawerEmp.assignedCabinId);
                    setDrawerEmp(null);
                    closeOverlay();
                    navigate('/app/office');
                  }}
                >
                  Walk to 3D Cabin
                </Button>
              )}
              {drawerEmp.id !== currentUserId && (
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    startOrOpenConversation(drawerEmp.id);
                    setDrawerEmp(null);
                    navigate('/app/messages');
                  }}
                >
                  Message
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
