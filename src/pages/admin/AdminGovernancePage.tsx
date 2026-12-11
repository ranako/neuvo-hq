import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  DoorClosed,
  History,
  KeyRound,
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
  ProvisionedAdminCredentials,
  provisionStudioAdminAccount,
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
  const [seatPasswords, setSeatPasswords] = useState<Record<string, string>>({});
  const [provisioningSeatId, setProvisioningSeatId] = useState<string | null>(null);
  const [provisioningAll, setProvisioningAll] = useState(false);
  const [issuedCredentials, setIssuedCredentials] = useState<ProvisionedAdminCredentials[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const formatProvisionError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Enable Email/Password once in Firebase Console → Authentication → Sign-in method, then click Generate again.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'This Studio Login ID already has a Firebase password account.';
    }
    return raw;
  };

  const handleProvisionSeat = async (seat: CoreAdminSeatConfig) => {
    if (!isOwner) {
      pushToast({
        title: 'Owner access required',
        description: 'Only Niloy (Owner) can provision admin login credentials.',
        variant: 'warning',
      });
      return;
    }

    setProvisioningSeatId(seat.id);
    try {
      const creds = await provisionStudioAdminAccount({
        name: seat.name,
        email: seat.studioEmail,
        role: seat.role,
        departmentId: seat.departmentId,
        jobTitle: seat.jobTitle,
        cabinId: seat.cabinId,
        cabinName: seat.cabinName,
        customPassword: seatPasswords[seat.id]?.trim() || undefined,
      });
      await recordAuditLog({
        action: 'provision_admin_credentials',
        resourceType: 'users',
        resourceId: creds.uid,
        summary: `Provisioned Firebase login ID (${creds.email}) for ${seat.name} (${seat.cabinName})`,
      });
      setIssuedCredentials((prev) => [
        ...prev.filter((c) => c.email !== creds.email),
        creds,
      ]);
      setSeatPasswords((prev) => ({ ...prev, [seat.id]: '' }));
      pushToast({
        title: `Credentials created for ${seat.name}`,
        description: `Copy ${creds.email} and the generated password from the credentials card below.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: `Could not create credentials for ${seat.name}`,
        description: formatProvisionError(err),
        variant: 'danger',
      });
    } finally {
      setProvisioningSeatId(null);
    }
  };

  const handleProvisionAllSeats = async () => {
    if (!isOwner) return;
    setProvisioningAll(true);
    const created: ProvisionedAdminCredentials[] = [];
    let skipped = 0;
    let firstError: string | null = null;

    for (const seat of CORE_ADMIN_SEATS) {
      try {
        const creds = await provisionStudioAdminAccount({
          name: seat.name,
          email: seat.studioEmail,
          role: seat.role,
          departmentId: seat.departmentId,
          jobTitle: seat.jobTitle,
          cabinId: seat.cabinId,
          cabinName: seat.cabinName,
          customPassword: seatPasswords[seat.id]?.trim() || undefined,
        });
        created.push(creds);
        await recordAuditLog({
          action: 'provision_admin_credentials',
          resourceType: 'users',
          resourceId: creds.uid,
          summary: `Provisioned Firebase login ID (${creds.email}) for ${seat.name}`,
        });
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.includes('auth/email-already-in-use')) {
          skipped += 1;
        } else {
          firstError = formatProvisionError(err);
          break;
        }
      }
    }

    if (created.length > 0) {
      setIssuedCredentials((prev) => {
        const next = [...prev];
        created.forEach((c) => {
          const idx = next.findIndex((x) => x.email === c.email);
          if (idx >= 0) next[idx] = c;
          else next.push(c);
        });
        return next;
      });
      pushToast({
        title: `Created ${created.length} admin account${created.length === 1 ? '' : 's'}`,
        description:
          skipped > 0
            ? `${skipped} already existed. Copy the newly generated passwords below.`
            : 'Copy the one-time IDs & passwords below and share them privately.',
        variant: 'success',
      });
    } else if (firstError) {
      pushToast({
        title: 'Credential generation paused',
        description: firstError,
        variant: 'danger',
      });
    } else if (skipped > 0) {
      pushToast({
        title: 'All 4 Studio IDs already exist',
        description: 'Each admin can sign in with their @neuvohaus.com ID and password.',
        variant: 'default',
      });
    }

    setProvisioningAll(false);
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      pushToast({ title: 'Copy manually from the card', variant: 'default' });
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
          {/* 4-Admin Login IDs & Password Provisioning Panel */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <KeyRound className="w-4 h-4 text-[#982D35]" />
                  <span>Neuvo Haus 4-Admin Login IDs &amp; Passwords</span>
                </div>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1">
                  No personal Gmail needed. Generate ready-to-use Firebase login IDs and secure passwords for Niloy, Kenil, Shivam, and Aatmaja in one click.
                </p>
              </div>
              {isOwner && (
                <Button
                  size="sm"
                  onClick={() => void handleProvisionAllSeats()}
                  disabled={provisioningAll || Boolean(provisioningSeatId)}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {provisioningAll ? 'Generating Accounts...' : 'Generate All 4 IDs & Passwords'}
                </Button>
              )}
            </div>

            {issuedCredentials.length > 0 && (
              <div className="rounded-xl border border-[#23865B]/35 bg-[#23865B]/8 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#191919] dark:text-[#F2F1ED]">
                      One-Time Issued Credentials (Copy &amp; Share Privately)
                    </p>
                    <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E]">
                      Passwords are generated securely in your browser and stored only as hashes in Firebase Auth — never saved in code or Firestore.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void handleCopyText(
                        'all',
                        issuedCredentials
                          .map((c) => `${c.name} (${c.cabinName})\nID: ${c.email}\nPassword: ${c.password}`)
                          .join('\n\n')
                      )
                    }
                  >
                    {copiedKey === 'all' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#23865B]" /> Copied All
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy All
                      </>
                    )}
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {issuedCredentials.map((cred) => (
                    <div
                      key={cred.email}
                      className="rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-white dark:bg-[#191B19] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-[#191919] dark:text-[#F2F1ED]">
                          {cred.name} <span className="text-[10px] font-normal text-[#777C78]">· {cred.cabinName}</span>
                        </p>
                        <p className="text-[11px] font-mono text-[#4B4F4C] dark:text-[#C8CCC8] truncate">
                          ID: {cred.email}
                        </p>
                        <p className="text-[11px] font-mono font-semibold text-[#982D35] dark:text-[#F5DADC] select-all">
                          Pass: {cred.password}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void handleCopyText(
                            cred.email,
                            `${cred.name} — NEUVO HQ\nLogin ID: ${cred.email}\nPassword: ${cred.password}`
                          )
                        }
                      >
                        {copiedKey === cred.email ? (
                          <Check className="w-3.5 h-3.5 text-[#23865B]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {CORE_ADMIN_SEATS.map((seat) => {
                const studioInvite = invites.find(
                  (inv) => inv.email.toLowerCase() === seat.studioEmail
                );
                const activeEmp = employees.find(
                  (e) =>
                    e.email?.toLowerCase() === seat.studioEmail ||
                    e.assignedCabinId === seat.cabinId
                );
                const isOnline = activeEmp && activeEmp.status !== 'offline';
                const hasStudioLogin = Boolean(
                  studioInvite?.status === 'accepted' ||
                    employees.some((e) => e.email?.toLowerCase() === seat.studioEmail)
                );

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
                          <p className="text-[11px] font-mono text-[#4B4F4C] dark:text-[#C8CCC8] mt-0.5 truncate">
                            {seat.studioEmail}
                          </p>
                          <p className="text-[11px] text-[#777C78] dark:text-[#9EA39E] flex items-center gap-1.5 mt-0.5">
                            <DoorClosed className="w-3 h-3 shrink-0" />
                            <span>{seat.cabinName} · {seat.jobTitle}</span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {hasStudioLogin || activeEmp ? (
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
                            {isOnline ? 'Online' : 'Offline'}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-[#982D35]">
                            Ready to generate
                          </span>
                        )}
                      </div>
                    </div>

                    {hasStudioLogin ? (
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E5E2DC] dark:border-[#2D302D] text-[#777C78] dark:text-[#9EA39E]">
                        <span className="inline-flex items-center gap-1 text-[#23865B] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> ID &amp; Password Active
                        </span>
                        <span className="text-[11px]">Cabin linked</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pt-2 border-t border-[#E5E2DC] dark:border-[#2D302D]">
                        <input
                          type="text"
                          value={seatPasswords[seat.id] ?? ''}
                          onChange={(e) =>
                            setSeatPasswords((prev) => ({ ...prev, [seat.id]: e.target.value }))
                          }
                          placeholder="Optional custom pass (or leave blank to auto-generate)"
                          className="flex-1 min-w-0 text-xs px-3 py-1.5 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-white dark:bg-[#191B19]"
                        />
                        <Button
                          size="sm"
                          onClick={() => void handleProvisionSeat(seat)}
                          disabled={!isOwner || provisioningAll || provisioningSeatId === seat.id}
                        >
                          {provisioningSeatId === seat.id ? 'Creating...' : 'Create ID & Pass'}
                        </Button>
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
