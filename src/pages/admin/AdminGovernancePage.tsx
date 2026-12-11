import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  History,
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
import {
  AuditLogDoc,
  createEmployeeInvite,
  deleteEmployeeInvite,
  EmployeeInviteDoc,
  isRealtimeDbConfigured,
  listAuditLogs,
  listEmployeeInvites,
  NeuvoRole,
  recordAuditLog,
  revokeEmployeeInvite,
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
  } = useFirebase();
  const { departments, pushToast } = useAppStore();

  const [invites, setInvites] = useState<EmployeeInviteDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);

  const [inviteForm, setInviteForm] = useState({
    email: '',
    role: 'employee' as NeuvoRole,
    departmentId: departments[0]?.id ?? 'dept_dev',
    jobTitle: '',
  });

  const loadData = async () => {
    if (!isFirebaseSession || !isAdminOrOwner) return;
    setLoading(true);
    try {
      const invList = await listEmployeeInvites();
      setInvites(invList);
      if (isOwner) {
        const logs = await listAuditLogs();
        setAuditLogs(logs);
      }
    } catch (err) {
      pushToast({
        title: 'Could not load governance data',
        description: err instanceof Error ? err.message : 'Check permissions.',
        variant: 'danger',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [isFirebaseSession, isAdminOrOwner, isOwner]);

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
          : '4 departments, 2 floors, and all studio rooms created in Firestore.',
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

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = await createEmployeeInvite({
        email: inviteForm.email,
        role: inviteForm.role,
        departmentId: inviteForm.departmentId,
        jobTitle: inviteForm.jobTitle || 'Studio Member',
      });
      await recordAuditLog({
        action: 'create_invite',
        resourceType: 'employeeInvites',
        resourceId: id,
        summary: `Invited ${inviteForm.email} as ${inviteForm.role}`,
      });
      setInviteForm({
        email: '',
        role: 'employee',
        departmentId: departments[0]?.id ?? 'dept_dev',
        jobTitle: '',
      });
      pushToast({ title: 'Employee added to Neuvo Haus allowlist', variant: 'success' });
      await loadData();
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
      await loadData();
    } catch {
      pushToast({ title: 'Could not revoke invite', variant: 'danger' });
    }
  };

  const handleDeleteInvite = async (inv: EmployeeInviteDoc) => {
    try {
      await deleteEmployeeInvite(inv.id);
      pushToast({ title: 'Invite record removed', variant: 'default' });
      await loadData();
    } catch {
      pushToast({ title: 'Could not delete invite', variant: 'danger' });
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Invites &amp; Governance</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Control Neuvo Haus invite-only access, initialize studio rooms, and review audit logs.
          </p>
        </div>
        {isFirebaseSession && isAdminOrOwner && (
          <Button size="sm" variant="outline" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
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
            Employee allowlist invites, Firestore workspace initialization, and Owner audit logs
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
          {/* Workspace Bootstrap + Presence Engine Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Building2 className="w-4 h-4 text-[#982D35]" />
                  <span>Neuvo Haus Studio Bootstrap</span>
                </div>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] leading-relaxed">
                  {needsWorkspaceBootstrap
                    ? 'Your Firestore database is currently empty. Run the guarded one-time initializer to provision the 4 Neuvo Haus departments, 2 floors, and full studio room layout.'
                    : 'Neuvo Haus departments and architectural rooms are synced in Firestore.'}
                </p>
              </div>
              <div>
                <Button onClick={handleBootstrap} disabled={bootstrapping}>
                  <Sparkles className="w-4 h-4" />
                  {bootstrapping
                    ? 'Initializing...'
                    : needsWorkspaceBootstrap
                    ? 'Initialize Neuvo Haus Workspace'
                    : 'Verify Studio Bootstrap'}
                </Button>
              </div>
            </Card>

            <Card className="p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Wifi className="w-4 h-4 text-[#23865B]" />
                <span>Presence Engine (Spark ₹0 Tier)</span>
              </div>
              <p className="text-xs text-[#777C78] dark:text-[#9EA39E] leading-relaxed">
                Active mode:{' '}
                <strong className="text-[#252827] dark:text-[#F2F1ED]">
                  {isRealtimeDbConfigured()
                    ? 'Firebase Realtime Database (.info/connected + onDisconnect)'
                    : 'Firestore Presence Fallback (add VITE_FIREBASE_DATABASE_URL for automatic disconnect detection)'}
                </strong>
              </p>
              <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E]">
                Role enforcement: Server-side Firestore Security Rules · Your role:{' '}
                <span className="font-mono uppercase text-[#982D35] dark:text-[#F5DADC]">
                  {userRole}
                </span>
              </p>
            </Card>
          </div>

          {/* Invite Employee Form */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <MailPlus className="w-4 h-4 text-[#982D35]" />
                <span>Pre-Approve Employee (Invite-Only Allowlist)</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[#777C78] dark:text-[#9EA39E]">Quick fill:</span>
                <button
                  type="button"
                  onClick={() =>
                    setInviteForm({
                      email: 'shivam@neuvohaus.com',
                      role: isOwner ? 'administrator' : 'manager',
                      departmentId: 'dept_dev',
                      jobTitle: 'Development Lead',
                    })
                  }
                  className="px-2.5 py-1 rounded-md border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] hover:border-[#982D35]/60 text-[#252827] dark:text-[#F2F1ED] cursor-pointer"
                >
                  Shivam (Dev Lead)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setInviteForm({
                      email: 'niloy@neuvohaus.com',
                      role: isOwner ? 'administrator' : 'manager',
                      departmentId: 'dept_mgmt',
                      jobTitle: 'Founder / Creative Lead',
                    })
                  }
                  className="px-2.5 py-1 rounded-md border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] hover:border-[#982D35]/60 text-[#252827] dark:text-[#F2F1ED] cursor-pointer"
                >
                  Niloy (Work Email)
                </button>
              </div>
            </div>
            <form
              onSubmit={handleCreateInvite}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div className="lg:col-span-2">
                <label className="text-xs font-medium block mb-1">Employee email</label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder="colleague@neuvohaus.com"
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
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  {isOwner && <option value="administrator">Administrator</option>}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Department</label>
                <select
                  value={inviteForm.departmentId}
                  onChange={(e) => setInviteForm({ ...inviteForm, departmentId: e.target.value })}
                  className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Job title</label>
                <input
                  value={inviteForm.jobTitle}
                  onChange={(e) => setInviteForm({ ...inviteForm, jobTitle: e.target.value })}
                  placeholder="Product Designer"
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
                    <th className="py-2.5 pr-4 font-medium">Email</th>
                    <th className="py-2.5 px-4 font-medium">Role</th>
                    <th className="py-2.5 px-4 font-medium">Job Title</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 pl-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
                  {invites.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-[#777C78]">
                        No employee invites yet. Add an email above to invite a teammate.
                      </td>
                    </tr>
                  ) : (
                    invites.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 pr-4 font-medium">{inv.email}</td>
                        <td className="py-2.5 px-4 font-mono uppercase">{inv.role}</td>
                        <td className="py-2.5 px-4 text-[#777C78]">{inv.jobTitle}</td>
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
