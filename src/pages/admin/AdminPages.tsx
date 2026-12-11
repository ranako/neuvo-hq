import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Users,
  DoorOpen,
  Video,
  Plus,
  Pencil,
  Trash2,
  Layers,
  LayoutTemplate,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Avatar, Button, Card, Modal, PresenceLabel } from '../../components/ui';
import { ENTRY_POLICY_META, ROOM_TYPE_LABEL } from '../../utils/helpers';
import {
  Department,
  Employee,
  EntryPolicy,
  OfficeRoom,
  RoomType,
  UserRole,
  WorkMode,
} from '../../types';

export function AdminNavTabs() {
  const tabs = [
    { to: '/admin', label: 'Overview', end: true },
    { to: '/admin/office', label: 'Office Editor' },
    { to: '/admin/employees', label: 'Employees' },
    { to: '/admin/departments', label: 'Departments' },
    { to: '/admin/rooms', label: 'Rooms & Cabins' },
    { to: '/admin/invites', label: 'Invites & Governance' },
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E5E2DC] dark:border-[#2D302D] pb-3 mb-6">
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            `px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              isActive
                ? 'bg-[#982D35] text-white'
                : 'text-[#777C78] dark:text-[#9EA39E] hover:bg-[#FFFFFF] dark:hover:bg-[#1B1D1B] hover:text-[#252827] dark:hover:text-[#F2F1ED]'
            }`
          }
        >
          {t.label}
        </NavLink>
      ))}
    </div>
  );
}

export function AdminDashboardPage() {
  const { employees, rooms, departments, meetings } = useAppStore();
  const activeCount = employees.filter(
    (e) => e.status === 'in_office' || e.status === 'remote'
  ).length;
  const cabins = rooms.filter((r) => r.type === 'cabin');
  const occupiedCabins = cabins.filter((r) => r.occupantIds.length > 0).length;
  const meetingRooms = rooms.filter((r) => r.type === 'meeting' || r.type === 'conference');
  const liveMeetings = meetings.filter((m) => m.status === 'live').length;

  return (
    <div className="max-w-[1200px] mx-auto">
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight">Administration</h1>
        <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
          Manage Neuvo Haus employees, departments, private cabins, and architectural floor plans.
        </p>
      </div>
      <AdminNavTabs />

      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Total Employees',
              value: employees.length,
              sub: `${activeCount} active in studio or remote`,
              icon: Users,
            },
            {
              label: 'Occupied Cabins',
              value: occupiedCabins,
              sub: `of ${cabins.length} private cabins`,
              icon: DoorOpen,
            },
            {
              label: 'Meeting Rooms',
              value: meetingRooms.length,
              sub: `${liveMeetings} active right now`,
              icon: Video,
            },
            {
              label: 'Departments',
              value: departments.length,
              sub: `${rooms.length} mapped spaces`,
              icon: Layers,
            },
          ].map(({ label, value, sub, icon: Icon }) => (
            <Card key={label} className="p-5">
              <div className="flex items-center justify-between text-[#777C78] dark:text-[#9EA39E]">
                <span className="text-xs font-medium">{label}</span>
                <Icon className="w-4 h-4" />
              </div>
              <p className="text-2xl font-semibold tabular-nums mt-2">{value}</p>
              <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">{sub}</p>
            </Card>
          ))}
        </div>

        {/* Department Overview */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Department Overview</h2>
            <NavLink
              to="/admin/office"
              className="text-xs font-medium text-[#982D35] dark:text-[#F5DADC] hover:underline inline-flex items-center gap-1.5"
            >
              <LayoutTemplate className="w-3.5 h-3.5" /> Open Interactive Office Editor
            </NavLink>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] dark:border-[#2D302D] text-[#777C78] dark:text-[#9EA39E]">
                  <th className="py-2.5 pr-4 font-medium">Department</th>
                  <th className="py-2.5 px-4 font-medium">Code</th>
                  <th className="py-2.5 px-4 font-medium">Description</th>
                  <th className="py-2.5 px-4 font-medium text-right">People</th>
                  <th className="py-2.5 pl-4 font-medium text-right">Spaces</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
                {departments.map((d) => {
                  const empCount = employees.filter((e) => e.departmentId === d.id).length;
                  const roomCount = rooms.filter((r) => r.departmentId === d.id).length;
                  return (
                    <tr key={d.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#242724]/50">
                      <td className="py-3 pr-4 font-semibold">{d.name}</td>
                      <td className="py-3 px-4 font-mono text-[#777C78] dark:text-[#9EA39E]">
                        {d.code}
                      </td>
                      <td className="py-3 px-4 text-[#777C78] dark:text-[#9EA39E]">
                        {d.description}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{empCount}</td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums">{roomCount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function AdminEmployeesPage() {
  const { employees, departments, rooms, addEmployee, updateEmployee, deleteEmployee } =
    useAppStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    title: '',
    departmentId: departments[0]?.id ?? 'dept_dev',
    role: 'member' as UserRole,
    workMode: 'in_office' as WorkMode,
    assignedCabinId: '',
    location: 'Studio HQ',
    timezone: 'IST (UTC+5:30)',
    bio: '',
  });

  const cabins = rooms.filter((r) => r.type === 'cabin');

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      email: '',
      title: '',
      departmentId: departments[0]?.id ?? 'dept_dev',
      role: 'member',
      workMode: 'in_office',
      assignedCabinId: '',
      location: 'Studio HQ',
      timezone: 'IST (UTC+5:30)',
      bio: '',
    });
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      name: emp.name,
      email: emp.email,
      title: emp.title,
      departmentId: emp.departmentId,
      role: emp.role,
      workMode: emp.workMode,
      assignedCabinId: emp.assignedCabinId ?? '',
      location: emp.location,
      timezone: emp.timezone,
      bio: emp.bio,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      updateEmployee(editing.id, {
        ...form,
        assignedCabinId: form.assignedCabinId || null,
      });
    } else {
      addEmployee({
        ...form,
        status: form.workMode === 'remote' ? 'remote' : 'in_office',
        assignedCabinId: form.assignedCabinId || null,
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="max-w-[1200px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Employee Management</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Add team members, configure studio or remote seats, and assign digital cabins.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4" /> Add Employee
        </Button>
      </div>
      <AdminNavTabs />

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#161816] text-[#777C78] dark:text-[#9EA39E]">
                <th className="py-3 px-4 font-medium">Employee</th>
                <th className="py-3 px-4 font-medium">Department</th>
                <th className="py-3 px-4 font-medium">Work Mode</th>
                <th className="py-3 px-4 font-medium">Assigned Cabin</th>
                <th className="py-3 px-4 font-medium">Presence</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
              {employees.map((emp) => {
                const dept = departments.find((d) => d.id === emp.departmentId);
                const cabin = rooms.find((r) => r.id === emp.assignedCabinId);
                return (
                  <tr key={emp.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#242724]/50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          src={emp.avatarUrl}
                          alt={emp.name}
                          initials={emp.initials}
                          color={emp.avatarColor}
                          status={emp.status}
                          size="sm"
                        />
                        <div>
                          <p className="font-semibold">{emp.name}</p>
                          <p className="text-[#777C78] dark:text-[#9EA39E]">{emp.title}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">{dept?.name ?? '—'}</td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          emp.workMode === 'in_office'
                            ? 'text-[#23865B] font-medium'
                            : 'text-[#3B6E8C] font-medium'
                        }
                      >
                        {emp.workMode === 'in_office' ? 'In office' : 'Remote'}
                      </span>
                    </td>
                    <td className="py-3 px-4">{cabin?.name ?? 'Unassigned'}</td>
                    <td className="py-3 px-4">
                      <PresenceLabel status={emp.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(emp)}>
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-[#D84A4A] hover:text-[#D84A4A]"
                          onClick={() => deleteEmployee(emp.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Employee'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-medium block mb-1">Full name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Job title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Work mode</label>
              <select
                value={form.workMode}
                onChange={(e) => setForm({ ...form, workMode: e.target.value as WorkMode })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                <option value="in_office">In office (Physical Studio)</option>
                <option value="remote">Remote</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                <option value="admin">Admin</option>
                <option value="manager">Manager</option>
                <option value="member">Member</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Department</label>
              <select
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium block mb-1">Assigned cabin</label>
              <select
                value={form.assignedCabinId}
                onChange={(e) => setForm({ ...form, assignedCabinId: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                <option value="">None</option>
                {cabins.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Add Employee'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminDepartmentsPage() {
  const { departments, employees, rooms, addDepartment, updateDepartment, deleteDepartment } =
    useAppStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    description: '',
    accentColor: '#982D35',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', code: '', description: '', accentColor: '#982D35' });
    setModalOpen(true);
  };

  const openEdit = (d: Department) => {
    setEditing(d);
    setForm({
      name: d.name,
      code: d.code,
      description: d.description,
      accentColor: d.accentColor,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      updateDepartment(editing.id, form);
    } else {
      addDepartment({ ...form, code: form.code.toUpperCase() || 'DEP' });
    }
    setModalOpen(false);
  };

  return (
    <div className="max-w-[1200px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Department Management</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Organize studio wings, engineering teams, creative pods, and leadership.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4" /> Create Department
        </Button>
      </div>
      <AdminNavTabs />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {departments.map((d) => {
          const memberCount = employees.filter((e) => e.departmentId === d.id).length;
          const roomCount = rooms.filter((r) => r.departmentId === d.id).length;
          return (
            <Card key={d.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: d.accentColor }}
                    />
                    <h3 className="text-base font-semibold">{d.name}</h3>
                    <span className="text-xs font-mono text-[#777C78] dark:text-[#9EA39E]">
                      {d.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(d)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-[#D84A4A] hover:text-[#D84A4A]"
                      onClick={() => deleteDepartment(d.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] leading-relaxed">
                  {d.description}
                </p>
              </div>
              <div className="pt-3 border-t border-[#E5E2DC] dark:border-[#2D302D] flex items-center gap-4 text-xs text-[#777C78] dark:text-[#9EA39E] tabular-nums">
                <span>{memberCount} team members</span>
                <span aria-hidden="true">·</span>
                <span>{roomCount} mapped rooms</span>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create Department'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="text-xs font-medium block mb-1">Department name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Code</label>
              <input
                required
                maxLength={4}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="ENG"
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] font-mono"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Department' : 'Create Department'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminRoomsPage() {
  const { rooms, employees, departments, addRoom, updateRoom, deleteRoom } = useAppStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OfficeRoom | null>(null);
  const [form, setForm] = useState({
    name: '',
    type: 'cabin' as RoomType,
    floor: 1,
    departmentId: '',
    ownerId: '',
    entryPolicy: 'knock' as EntryPolicy,
    capacity: 3,
    description: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      type: 'cabin',
      floor: 1,
      departmentId: departments[0]?.id ?? '',
      ownerId: '',
      entryPolicy: 'knock',
      capacity: 3,
      description: '',
    });
    setModalOpen(true);
  };

  const openEdit = (r: OfficeRoom) => {
    setEditing(r);
    setForm({
      name: r.name,
      type: r.type,
      floor: r.floor,
      departmentId: r.departmentId ?? '',
      ownerId: r.ownerId ?? '',
      entryPolicy: r.entryPolicy,
      capacity: r.capacity,
      description: r.description,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      updateRoom(editing.id, {
        name: form.name,
        type: form.type,
        floor: form.floor,
        departmentId: form.departmentId || null,
        ownerId: form.ownerId || null,
        entryPolicy: form.entryPolicy,
        capacity: Number(form.capacity) || 3,
        description: form.description,
        locked: form.entryPolicy === 'private' || form.entryPolicy === 'dnd',
      });
    } else {
      addRoom({
        name: form.name,
        type: form.type,
        floor: form.floor,
        departmentId: form.departmentId || null,
        ownerId: form.ownerId || null,
        entryPolicy: form.entryPolicy,
        capacity: Number(form.capacity) || 3,
        occupantIds: [],
        description: form.description || 'Architectural workspace room.',
        locked: form.entryPolicy === 'private' || form.entryPolicy === 'dnd',
        x: 120,
        y: 120,
        width: 220,
        height: 160,
        doorSide: 'bottom',
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="max-w-[1200px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Room & Cabin Management</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Create cabins, assign owners, set door policies, and configure capacities.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4" /> Create Cabin / Room
        </Button>
      </div>
      <AdminNavTabs />

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#161816] text-[#777C78] dark:text-[#9EA39E]">
                <th className="py-3 px-4 font-medium">Room Name</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Floor</th>
                <th className="py-3 px-4 font-medium">Owner</th>
                <th className="py-3 px-4 font-medium">Policy</th>
                <th className="py-3 px-4 font-medium text-right">Capacity</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
              {rooms.map((r) => {
                const owner = employees.find((e) => e.id === r.ownerId);
                const policyMeta = ENTRY_POLICY_META[r.entryPolicy];
                return (
                  <tr key={r.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#242724]/50">
                    <td className="py-3 px-4 font-semibold">{r.name}</td>
                    <td className="py-3 px-4 text-[#777C78] dark:text-[#9EA39E]">
                      {ROOM_TYPE_LABEL[r.type]}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">F{r.floor}</td>
                    <td className="py-3 px-4">{owner?.name ?? 'Shared'}</td>
                    <td className={`py-3 px-4 font-medium ${policyMeta.textClass}`}>
                      {policyMeta.label}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {r.occupantIds.length}/{r.capacity}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-[#D84A4A] hover:text-[#D84A4A]"
                          onClick={() => deleteRoom(r.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create Cabin or Room'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-medium block mb-1">Room name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Studio Cabin 06"
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Room type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as RoomType })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                <option value="cabin">Employee Cabin</option>
                <option value="meeting">Meeting Room</option>
                <option value="conference">Conference Room</option>
                <option value="lounge">Common Lounge</option>
                <option value="reception">Reception</option>
                <option value="waiting">Waiting Area</option>
                <option value="zone">Department Wing</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Entry policy</label>
              <select
                value={form.entryPolicy}
                onChange={(e) => setForm({ ...form, entryPolicy: e.target.value as EntryPolicy })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                <option value="open">Open Door</option>
                <option value="knock">Knock Required</option>
                <option value="private">Private</option>
                <option value="dnd">Do Not Disturb</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Capacity</label>
              <input
                type="number"
                min={1}
                max={40}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Assigned owner</label>
              <select
                value={form.ownerId}
                onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                <option value="">None (Shared space)</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Department</label>
              <select
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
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
              <label className="text-xs font-medium block mb-1">Floor</label>
              <select
                value={form.floor}
                onChange={(e) => setForm({ ...form, floor: Number(e.target.value) })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                <option value={1}>Floor 1</option>
                <option value={2}>Floor 2</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Room' : 'Create Room'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
