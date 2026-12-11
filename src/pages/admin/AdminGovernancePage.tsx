import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  DoorClosed,
  History,
  LayoutGrid,
  MailPlus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserX,
  Wifi,
} from 'lucide-react';
import { AdminNavTabs } from './AdminPages';
import { useFirebase } from '../../contexts/FirebaseContext';
import { useAppStore } from '../../stores/useAppStore';
import { Button, Card } from '../../components/ui';
import { CORE_ADMIN_SEATS, CoreAdminSeatConfig } from '../../data/mockData';
import {
  AuditLogDoc,
  createEmployeeInvite,
  deleteEmployeeInvite,
  EmployeeInviteDoc,
  isRealtimeDbConfigured,
  listAuditLogs,
  NeuvoRole,
  recordAuditLog,
  revokeEmployeeInvite,
  subscribeEmployeeInvites,
  tsToMillis,
} from '../../services/firebase';
import { formatRelativeTime } from '../../utils/helpers';

export function AdminGovernancePage() {
  const {
    isFirebaseSession,
    isOwner,
    isAdminOrOwner,
    userRole,
    needsWorkspaceBootstrap,
    bootstrapWorkspace,
    syncFourAdminLayout,
  } = useFirebase();
  const { departments, employees, pushToast } = useAppStore();

  const [invites, setInvites] = useState<EmployeeInviteDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDoc[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [syncingLayout, setSyncingLayout] = useState(false);
  const [seatEmails, setSeatEmails] = useState<Record<string, string>>({});
  const [approvingSeatId, setApprovingSeatId] = useState<string | null>(null);

  const [inviteForm, setInviteForm] = useState({
    email: '',
    inviteeName: '',
    role: 'administrator' as NeuvoRole,
    departmentId: departments[0]?.id ?? 'dept_dev',
    jobTitle: '',
  });

  // Live Firestore subscription for employee invites (zero-reload across all admins)
  useEffect(() => {
    if (!isFirebaseSession || !isAdminOrOwner) return;
    const unsub = subscribeEmployeeInvites((liveInvites) => {
      setInvites(liveInvites);
    });
    return () => unsub();
  }, [isFirebaseSession, isAdminOrOwner]);

  const loadAuditLogs = async () => {
    if (!isFirebaseSession || !isOwner) return;
    setLoadingLogs(true);
    try {
      const logs = await listAuditLogs();
      setAuditLogs(logs);
    } catch (err) {
      pushToast({
        title: 'Could not load audit logs',
        description: err instanceof Error ? err.message : 'Check permissions.',
        variant: 'danger',
      });
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    void loadAuditLogs();
  }, [isFirebaseSession, isOwner]);

  const handleBootstrap = async () => {
    setBootstrapping(true);
    try {
      const res = await bootstrapWorkspace();
      pushToast({
        title: res.alreadySeeded
          ? 'Neuvo Haus already initialized'
          : 'Neuvo Haus workspace initialized',
        description: res.alreadySeeded
          ? 'Departments and floor plan already exist in Firestore.'
          : '4 departments, 2 floors, and all 4 admin cabins created in Firestore.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Bootstrap failed',
        description: err instanceof Error ? err.message : 'Permission denied.',
        variant: 'danger',
      });
    } finally {
      setBootstrapping(false);
    }
  };

  const handleSyncFourAdminLayout = async () => {
    setSyncingLayout(true);
    try {
      const res = await syncFourAdminLayout();
      pushToast({
        title: '4-Admin floor plan synced',
        description: `Updated ${res.updated} room(s) and removed ${res.removed} legacy cabin(s).`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Layout sync failed',
        description: err instanceof Error ? err.message : 'Permission denied.',
        variant: 'danger',
      });
    } finally {
      setSyncingLayout(false);
    }
  };

  const handleApproveAdminSeat = async (seat: CoreAdminSeatConfig) => {
    const rawEmail = (seatEmails[seat.id] ?? seat.defaultEmail ?? '').trim().toLowerCase();
    if (!rawEmail || !rawEmail.includes('@')) {
      pushToast({
        title: 'Enter a valid personal Gmail',
        description: `Add ${seat.name}'s Gmail address to unlock their admin seat & cabin.`,
        variant: 'warning',
      });
      return;
    }

    setApprovingSeatId(seat.id);
    try {
      const targetRole: NeuvoRole = isOwner ? 'administrator' : 'manager';
      const id = await createEmployeeInvite({
        email: rawEmail,
        role: targetRole,
        departmentId: seat.departmentId,
        jobTitle: seat.jobTitle,
        inviteeName: seat.name,
        assignedCabinId: seat.cabinId,
      });
      await recordAuditLog({
        action: 'approve_admin_seat',
        resourceType: 'employeeInvites',
        resourceId: id,
        summary: `Approved ${seat.name} (${rawEmail}) as ${targetRole} for ${seat.cabinName}`,
      });
      setSeatEmails((prev) => ({ ...prev, [seat.id]: '' }));
      pushToast({
        title: `${seat.name} approved for NEUVO HQ`,
        description: `${rawEmail} can now sign in with Google or set a password on Activate Account.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: `Could not approve ${seat.name}`,
        description: err instanceof Error ? err.message : 'Only the Owner can grant Administrator role.',
        variant: 'danger',
      });
    } finally {
      setApprovingSeatId(null);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = await createEmployeeInvite({
        email: inviteForm.email,
        inviteeName: inviteForm.inviteeName || undefined,
        role: inviteForm.role,
        departmentId: inviteForm.departmentId,
        jobTitle: inviteForm.jobTitle || 'Studio Admin',
      });
      await recordAuditLog({
        action: 'create_invite',
        resourceType: 'employeeInvites',
        resourceId: id,
        summary: `Invited ${inviteForm.email} as ${inviteForm.role}`,
      });
      setInviteForm({
        email: '',
        inviteeName: '',
        role: isOwner ? 'administrator' : 'manager',
        departmentId: departments[0]?.id ?? 'dept_dev',
        jobTitle: '',
      });
      pushToast({ title: 'Admin email added to Neuvo Haus allowlist', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not create invite',
        description: err instanceof Error ? err.message : 'Check role rules.',
        variant: 'danger',
      });
    }
  };

  const handleRevoke = async (inv: EmployeeInviteDoc) => {
    try {
      await revokeEmployeeInvite(inv.id);
      await recordAuditLog({
        action: 'revoke_invite',
        resourceType: 'employeeInvites',
        resourceId: inv.id,
        summary: `Revoked invite for ${inv.email}`,
      });
      pushToast({ title: `Revoked invite for ${inv.email}`, variant: 'default' });
    } catch {
      pushToast({ title: 'Could not revoke invite', variant: 'danger' });
    }
  };

  const handleDeleteInvite = async (inv: EmployeeInviteDoc) => {
    try {
      await deleteEmployeeInvite(inv.id);
      pushToast({ title: 'Invite record removed', variant: 'default' });
    } catch {
      pushToast({ title: 'Could not delete invite', variant: 'danger' });
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Admin Roster &amp; Governance</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Manage personal Gmail access for Niloy, Kenil, Shivam, and Aatmaja with live real-time sync.
          </p>
        </div>
        {isFirebaseSession && isOwner && (
          <Button size="sm" variant="outline" onClick={() => void loadAuditLogs()} disabled={loadingLogs}>
            <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} /> Refresh Audit Log
          </Button>
        )}
      </div>

      <AdminNavTabs />

      {!isFirebaseSession ? (
        <Card className="p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-xl bg-[#F5DADC]/60 dark:bg-[#982D35]/20 text-[#982D35] dark:text-[#F5DADC] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold">Firebase Owner or Admin Sign-In Required</h2>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] max-w-md mx-auto">
            Admin allowlist invites, Firestore workspace initialization, and Owner audit logs
            require a live Neuvo Haus Firebase session.
          </p>
          <Link to="/login" className="inline-block">
            <Button>Sign in with Firebase Auth</Button>
          </Link>
        </Card>
      ) : !isAdminOrOwner ? (
        <Card className="p-6 text-xs text-[#777C78] dark:text-[#9EA39E]">
          Your current Neuvo Haus role is <strong className="uppercase">{userRole}</strong>. Only
          Owners and Administrators can manage employee invites and workspace governance.
        </Card>
      ) : (
        <div className="space-y-6">
          {/* 4-Admin Roster Setup Panel */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="w-4 h-4 text-[#982D35]" />
                  <span>Neuvo Haus 4-Admin Seats (Personal Gmail Allowlist)</span>
                </div>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1">
                  Enter each admin&apos;s personal Gmail once. They can sign in with Google or set their own password via{' '}
                  <strong className="text-[#252827] dark:text-[#F2F1ED]">Activate Account</strong>, and their private cabin links automatically.
                </p>
              </div>
              <span className="text-[11px] font-medium text-[#23865B] dark:text-[#4BB884]">
                Live Firestore sync active
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {CORE_ADMIN_SEATS.map((seat) => {
                const activeEmp = employees.find(
                  (e) =>
                    e.assignedCabinId === seat.cabinId ||
                    e.name.toLowerCase().includes(seat.name.split(' ')[0].toLowerCase())
                );
                const matchingInvite = invites.find(
                  (inv) =>
                    inv.status !== 'revoked' &&
                    (inv.assignedCabinId === seat.cabinId ||
                      inv.inviteeName?.toLowerCase() === seat.name.toLowerCase() ||
                      (seat.defaultEmail && inv.email.toLowerCase() === seat.defaultEmail))
                );
                const isOnline = activeEmp && activeEmp.status !== 'offline';
                const isSeated = Boolean(activeEmp);

                return (
                  <div
                    key={seat.id}
                    className="rounded-xl border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0 overflow-hidden"
                          style={{ backgroundColor: seat.avatarColor }}
                        >
                          {seat.avatarUrl ? (
                            <img
                              src={seat.avatarUrl}
                              alt={seat.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            seat.initials
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[#191919] dark:text-[#F2F1ED] truncate">
                              {seat.name}
                            </p>
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#E5E2DC]/70 dark:bg-[#242624] text-[#555] dark:text-[#A8ADA9]">
                              {seat.role === 'owner' ? 'Owner' : 'Admin'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E] flex items-center gap-1.5 mt-0.5">
                            <DoorClosed className="w-3 h-3 shrink-0" />
                            <span>{seat.cabinName} · {seat.jobTitle}</span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {isSeated ? (
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                              isOnline ? 'text-[#23865B]' : 'text-[#777C78]'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isOnline ? 'bg-[#23865B]' : 'bg-[#A0A0A0]'
                              }`}
                            />
                            {isOnline ? 'Active · Online' : 'Active · Offline'}
                          </span>
                        ) : matchingInvite ? (
                          <span className="text-[11px] font-medium text-[#D99A35]">
                            Invited · Pending
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-[#982D35]">
                            Needs Gmail
                          </span>
                        )}
                      </div>
                    </div>

                    {seat.role === 'owner' ? (
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-[#E5E2DC] dark:border-[#2D302D] text-[#777C78] dark:text-[#9EA39E]">
                        <span className="font-mono text-[11px]">{seat.defaultEmail}</span>
                        <span className="inline-flex items-center gap-1 text-[#23865B] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Bootstrapped Owner
                        </span>
                      </div>
                    ) : isSeated ? (
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-[#E5E2DC] dark:border-[#2D302D] text-[#777C78] dark:text-[#9EA39E]">
                        <span>{matchingInvite?.email || 'Verified Firebase admin account'}</span>
                        <span className="text-[#23865B] font-medium">Cabin linked</span>
                      </div>
                    ) : (
                      <div className="space-y-2 pt-1 border-t border-[#E5E2DC] dark:border-[#2D302D]">
                        {matchingInvite && (
                          <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E]">
                            Approved Gmail:{' '}
                            <strong className="font-mono text-[#191919] dark:text-[#F2F1ED]">
                              {matchingInvite.email}
                            </strong>{' '}
                            — waiting for first sign-in.
                          </p>
                        )}
                        <div className="flex items-center gap-2">
                          <input
                            type="email"
                            value={seatEmails[seat.id] ?? ''}
                            onChange={(e) =>
                              setSeatEmails((prev) => ({ ...prev, [seat.id]: e.target.value }))
                            }
                            placeholder={`${seat.name.toLowerCase()}@gmail.com`}
                            className="flex-1 min-w-0 text-xs px-3 py-1.5 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-white dark:bg-[#191B19]"
                          />
                          <Button
                            size="sm"
                            onClick={() => void handleApproveAdminSeat(seat)}
                            disabled={approvingSeatId === seat.id}
                          >
                            {approvingSeatId === seat.id
                              ? 'Saving...'
                              : matchingInvite
                              ? 'Update Gmail'
                              : 'Approve Gmail'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Workspace Bootstrap + Presence Engine Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Building2 className="w-4 h-4 text-[#982D35]" />
                  <span>Neuvo Haus Studio Layout</span>
                </div>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] leading-relaxed">
                  {needsWorkspaceBootstrap
                    ? 'Your Firestore database is currently empty. Initialize the 4 departments, 2 floors, and 4 admin cabins.'
                    : 'Keep your live Firestore floor plan aligned to the 4-admin roster (Niloy, Kenil, Shivam, Aatmaja) and remove legacy cabins.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleBootstrap} disabled={bootstrapping}>
                  <Sparkles className="w-4 h-4" />
                  {bootstrapping
                    ? 'Initializing...'
                    : needsWorkspaceBootstrap
                    ? 'Initialize Workspace'
                    : 'Verify Bootstrap'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void handleSyncFourAdminLayout()}
                  disabled={syncingLayout}
                >
                  <LayoutGrid className="w-4 h-4" />
                  {syncingLayout ? 'Syncing...' : 'Sync 4-Admin Floor Plan'}
                </Button>
              </div>
            </Card>

            <Card className="p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Wifi className="w-4 h-4 text-[#23865B]" />
                <span>Real-Time Presence &amp; Cabin Security</span>
              </div>
              <p className="text-xs text-[#777C78] dark:text-[#9EA39E] leading-relaxed">
                Active engine:{' '}
                <strong className="text-[#252827] dark:text-[#F2F1ED]">
                  {isRealtimeDbConfigured()
                    ? 'Firebase RTDB + 20s Firestore Heartbeat'
                    : 'Live Firestore Heartbeat (20s pulse · 45s auto-offline)'}
                </strong>
              </p>
              <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E]">
                Online-only cabin gating enforced in Firestore Security Rules · Your role:{' '}
                <span className="font-mono uppercase text-[#982D35] dark:text-[#F5DADC]">
                  {userRole}
                </span>
              </p>
            </Card>
          </div>

          {/* Custom Allowlist Invite Form */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MailPlus className="w-4 h-4 text-[#982D35]" />
              <span>Additional Allowlist Invites</span>
            </div>
            <form
              onSubmit={handleCreateInvite}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div className="lg:col-span-2">
                <label className="text-xs font-medium block mb-1">Personal Gmail</label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder="member@gmail.com"
                  className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Display name</label>
                <input
                  value={inviteForm.inviteeName}
                  onChange={(e) => setInviteForm({ ...inviteForm, inviteeName: e.target.value })}
                  placeholder="e.g. Shivam"
                  className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Role</label>
                <select
                  value={inviteForm.role}
                  onChange={(e) =>
                    setInviteForm({ ...inviteForm, role: e.target.value as NeuvoRole })
                  }
                  className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                >
                  {isOwner && <option value="administrator">Administrator</option>}
                  <option value="manager">Manager</option>
                  <option value="employee">Employee</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Job title</label>
                <input
                  value={inviteForm.jobTitle}
                  onChange={(e) => setInviteForm({ ...inviteForm, jobTitle: e.target.value })}
                  placeholder="Studio Admin"
                  className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
                <Button type="submit">Add to Allowlist</Button>
              </div>
            </form>

            {/* Invites Table */}
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E2DC] dark:border-[#2D302D] text-[#777C78]">
                    <th className="py-2.5 pr-4 font-medium">Name / Email</th>
                    <th className="py-2.5 px-4 font-medium">Role</th>
                    <th className="py-2.5 px-4 font-medium">Assigned Cabin</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 pl-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
                  {invites.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-[#777C78]">
                        No invites yet. Approve Kenil, Shivam, and Aatmaja&apos;s Gmail addresses above.
                      </td>
                    </tr>
                  ) : (
                    invites.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 pr-4">
                          <div className="font-medium">{inv.email}</div>
                          {inv.inviteeName && (
                            <div className="text-[11px] text-[#777C78]">{inv.inviteeName} · {inv.jobTitle}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono uppercase">{inv.role}</td>
                        <td className="py-2.5 px-4 text-[#777C78]">
                          {inv.assignedCabinId || '—'}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`font-medium ${
                              inv.status === 'accepted'
                                ? 'text-[#23865B]'
                                : inv.status === 'revoked'
                                ? 'text-[#D84A4A]'
                                : 'text-[#D99A35]'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-2.5 pl-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {inv.status === 'pending' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleRevoke(inv)}
                                title="Revoke invite"
                              >
                                <UserX className="w-3.5 h-3.5" /> Revoke
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-[#D84A4A]"
                              onClick={() => void handleDeleteInvite(inv)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Owner-Only Immutable Audit Logs */}
          {isOwner && (
            <Card className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <History className="w-4 h-4 text-[#982D35]" />
                <span>Immutable Governance Audit Log (Owner Only)</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E2DC] dark:border-[#2D302D] text-[#777C78]">
                      <th className="py-2 pr-4 font-medium">Action</th>
                      <th className="py-2 px-4 font-medium">Resource</th>
                      <th className="py-2 px-4 font-medium">Summary</th>
                      <th className="py-2 pl-4 font-medium text-right">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-[#777C78]">
                          No audit records logged yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-4 font-mono">{log.action}</td>
                          <td className="py-2.5 px-4 text-[#777C78]">
                            {log.resourceType}/{log.resourceId}
                          </td>
                          <td className="py-2.5 px-4">{log.summary || '—'}</td>
                          <td className="py-2.5 pl-4 text-right text-[#777C78] whitespace-nowrap">
                            {formatRelativeTime(tsToMillis(log.createdAt))}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
