import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { Avatar, BrandLogo, Button, Card } from '../../components/ui';
import { useAppStore } from '../../stores/useAppStore';
import { useFirebase } from '../../contexts/FirebaseContext';
import {
  registerInvitedEmployee,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../../services/firebase';

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Incorrect email or password. Check your credentials or reset your password.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No Neuvo Haus account found for that email. Register with an admin invite first.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console. Use Continue with Google, or enable Email/Password under Authentication → Sign-in method.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing authentication.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account already exists with this email. Sign in instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  return raw;
}

export function LoginPage() {
  const navigate = useNavigate();
  const { loginDemo, employees, pushToast } = useAppStore();
  const { authStatus, authMessage } = useFirebase();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const result = await signInWithGoogle();
      if (result.status === 'active') {
        pushToast({
          title: `Welcome to NEUVO HQ, ${result.profile?.displayName ?? 'Colleague'}`,
          description: 'Live Neuvo Haus Firebase session active.',
          variant: 'success',
        });
        navigate('/app/office');
      } else {
        setErrorMsg(result.message ?? 'Your account is not authorized for Neuvo Haus.');
      }
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const result = await signInWithEmail(email, password);
      if (result.status === 'active') {
        pushToast({
          title: `Welcome back, ${result.profile?.displayName ?? 'Colleague'}`,
          description: 'Signed in to Neuvo Haus HQ.',
          variant: 'success',
        });
        navigate('/app/office');
      } else {
        setErrorMsg(result.message ?? 'Unable to activate session.');
      }
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await requestPasswordReset(email);
      setResetSent(true);
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      await resendVerificationEmail();
      setInfoMsg('Verification email re-sent. Check your inbox and sign in again.');
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    }
  };

  const statusBanner =
    authStatus === 'needs_verification' ||
    authStatus === 'not_invited' ||
    authStatus === 'inactive'
      ? authMessage
      : null;

  return (
    <div className="min-h-screen bg-[#F3F1EC] dark:bg-[#141514] text-[#252827] dark:text-[#F2F1ED] arch-grid flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link to="/">
            <BrandLogo />
          </Link>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-2">
            Neuvo Haus · Internal Digital Workplace
          </p>
        </div>

        <Card className="p-6 space-y-5">
          <div className="flex items-center gap-2 text-xs text-[#23865B] bg-[#23865B]/10 border border-[#23865B]/25 rounded-lg px-3 py-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Neuvo Haus Firebase Authentication · Invite-Only Access</span>
          </div>

          {(errorMsg || statusBanner) && (
            <div className="p-3 rounded-lg border border-[#D84A4A]/35 bg-[#D84A4A]/10 text-[#D84A4A] text-xs space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg || statusBanner}</span>
              </div>
              {authStatus === 'needs_verification' && (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="text-xs font-medium underline cursor-pointer"
                >
                  Resend verification email
                </button>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-lg border border-[#23865B]/30 bg-[#23865B]/10 text-[#23865B] text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {forgotMode ? (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <KeyRound className="w-4 h-4 text-[#982D35]" />
                <span>Reset Password</span>
              </div>
              {resetSent ? (
                <div className="p-3.5 rounded-lg border border-[#23865B]/30 bg-[#23865B]/10 text-[#23865B] text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Password reset email sent to <strong>{email}</strong>. Check your inbox to set
                    a new password.
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium block mb-1.5">Neuvo Haus email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] focus:outline-none focus:border-[#982D35]"
                      placeholder="name@neuvohaus.com"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy ? 'Sending...' : 'Send Reset Link'}
                  </Button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setResetSent(false);
                  setErrorMsg(null);
                }}
                className="text-xs text-[#982D35] dark:text-[#F5DADC] hover:underline cursor-pointer"
              >
                Return to sign in
              </button>
            </form>
          ) : (
            <>
              <div>
                <h1 className="text-lg font-semibold">Sign in to NEUVO HQ</h1>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1">
                  Sign in with your approved Neuvo Haus Google account or work email.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full justify-center py-2.5 font-medium"
                disabled={busy}
                onClick={handleGoogleSignIn}
              >
                <span className="w-4 h-4 rounded-full bg-[#982D35] text-white text-[10px] font-bold flex items-center justify-center">
                  G
                </span>
                <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
              </Button>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[#E5E2DC] dark:border-[#2D302D]" />
                <span className="px-3 text-[11px] text-[#777C78] dark:text-[#9EA39E]">
                  or email &amp; password
                </span>
                <div className="flex-1 border-t border-[#E5E2DC] dark:border-[#2D302D]" />
              </div>

              <form onSubmit={handleEmailSignIn} className="space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium">Work email</label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEmail('dniloy585@gmail.com');
                          setErrorMsg(null);
                        }}
                        className="text-[11px] px-2 py-0.5 rounded border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] hover:border-[#982D35]/60 text-[#252827] dark:text-[#F2F1ED] cursor-pointer"
                        title="Pre-fill Niloy's owner email"
                      >
                        Niloy
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEmail('shivam@neuvohaus.com');
                          setErrorMsg(null);
                        }}
                        className="text-[11px] px-2 py-0.5 rounded border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] hover:border-[#982D35]/60 text-[#252827] dark:text-[#F2F1ED] cursor-pointer"
                        title="Pre-fill Shivam's work email"
                      >
                        Shivam
                      </button>
                    </div>
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@neuvohaus.com"
                    className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] focus:outline-none focus:border-[#982D35]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setErrorMsg(null);
                      }}
                      className="text-xs text-[#982D35] dark:text-[#F5DADC] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] focus:outline-none focus:border-[#982D35]"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? 'Verifying...' : 'Sign In to NEUVO HQ'} <ArrowRight className="w-4 h-4" />
                </Button>
              </form>

              <div className="pt-4 border-t border-[#E5E2DC] dark:border-[#2D302D] space-y-2.5">
                <p className="text-[11px] font-medium text-[#777C78] dark:text-[#9EA39E]">
                  Offline Studio Preview (Local Browser Mode)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {employees.slice(0, 2).map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => {
                        loginDemo(emp.id);
                        navigate('/app/office');
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#161816] hover:border-[#982D35]/60 text-left transition-colors cursor-pointer"
                    >
                      <Avatar
                        src={emp.avatarUrl}
                        alt={emp.name}
                        initials={emp.initials}
                        color={emp.avatarColor}
                        status={emp.status}
                        size="xs"
                      />
                      <span className="text-xs font-medium truncate">{emp.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </Card>

        <p className="text-center text-xs text-[#777C78] dark:text-[#9EA39E]">
          Invited by a Neuvo Haus administrator?{' '}
          <Link
            to="/signup"
            className="text-[#982D35] dark:text-[#F5DADC] font-medium hover:underline"
          >
            Activate your account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function SignupPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await registerInvitedEmployee({
        displayName: name,
        email,
        password,
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F1EC] dark:bg-[#141514] text-[#252827] dark:text-[#F2F1ED] arch-grid flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link to="/">
            <BrandLogo />
          </Link>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-2">
            Neuvo Haus · Invite-Only Account Activation
          </p>
        </div>

        <Card className="p-6 space-y-5">
          <div className="flex items-start gap-2 text-xs text-[#777C78] dark:text-[#9EA39E] bg-[#FAF8F4] dark:bg-[#141514] border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg px-3 py-2.5">
            <Lock className="w-4 h-4 text-[#982D35] shrink-0 mt-0.5" />
            <span>
              NEUVO HQ is an internal workspace exclusively for Neuvo Haus. Your email must first be
              pre-approved in the admin allowlist before activation succeeds.
            </span>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg border border-[#D84A4A]/35 bg-[#D84A4A]/10 text-[#D84A4A] text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg border border-[#23865B]/30 bg-[#23865B]/10 text-[#23865B] text-xs flex items-start gap-2.5">
                <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Check your inbox to verify</p>
                  <p>{successMsg}</p>
                </div>
              </div>
              <Link to="/login" className="block">
                <Button className="w-full">
                  Go to Sign In <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-lg font-semibold">Activate your Neuvo Haus seat</h1>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1">
                  Use your approved email and choose a personal password to activate your account.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#777C78] dark:text-[#9EA39E]">Quick fill seat:</span>
                <button
                  type="button"
                  onClick={() => {
                    setName('Niloy Das');
                    setEmail('dniloy585@gmail.com');
                    setErrorMsg(null);
                  }}
                  className="px-2.5 py-1 rounded-md border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] hover:border-[#982D35]/60 text-[#252827] dark:text-[#F2F1ED] cursor-pointer"
                >
                  Niloy (Owner)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setName('Shivam');
                    setEmail('shivam@neuvohaus.com');
                    setErrorMsg(null);
                  }}
                  className="px-2.5 py-1 rounded-md border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] hover:border-[#982D35]/60 text-[#252827] dark:text-[#F2F1ED] cursor-pointer"
                >
                  Shivam (Dev Lead)
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-medium block mb-1.5">Full name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aarav Mehta"
                    className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] focus:outline-none focus:border-[#982D35]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1.5">Invited work email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@neuvohaus.com"
                    className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] focus:outline-none focus:border-[#982D35]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1.5">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] focus:outline-none focus:border-[#982D35]"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? 'Creating Account...' : 'Create Account & Verify Email'}{' '}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </form>
            </>
          )}
        </Card>

        <p className="text-center text-xs text-[#777C78] dark:text-[#9EA39E]">
          Already activated or signing in with Google?{' '}
          <Link
            to="/login"
            className="text-[#982D35] dark:text-[#F5DADC] font-medium hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export function OnboardingPage() {
  const navigate = useNavigate();
  const {
    organizations,
    currentOrganizationId,
    completeOnboarding,
    employees,
    currentUserId,
  } = useAppStore();

  const currentOrg =
    organizations.find((o) => o.id === currentOrganizationId) ?? organizations[0];
  const currentUser =
    employees.find((e) => e.id === currentUserId) ?? employees[0];

  const [step, setStep] = useState(1);
  const [userName, setUserName] = useState(currentUser.name);
  const [userTitle, setUserTitle] = useState(currentUser.title);

  const handleFinish = () => {
    completeOnboarding({
      orgName: 'Neuvo Haus',
      officeName: currentOrg.officeName,
      industry: currentOrg.industry,
      userName,
      userTitle,
    });
    navigate('/app/office');
  };

  return (
    <div className="min-h-screen bg-[#F3F1EC] dark:bg-[#141514] text-[#252827] dark:text-[#F2F1ED] arch-grid flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/">
            <BrandLogo />
          </Link>
          <span className="text-xs font-mono tabular-nums text-[#777C78] dark:text-[#9EA39E]">
            Step {step} of 2
          </span>
        </div>

        <Card className="p-6 space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-lg font-semibold">Complete your Neuvo Haus profile</h1>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1">
                  Your display name and job title appear on your cabin nameplate and team directory.
                </p>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1.5">Display name</label>
                <input
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1.5">Job title</label>
                <input
                  value={userTitle}
                  onChange={(e) => setUserTitle(e.target.value)}
                  className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                />
              </div>
              <Button className="w-full" onClick={() => setStep(2)}>
                Continue <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-lg font-semibold">Ready for Neuvo Haus HQ</h1>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1">
                  Enter the living studio floor plan, join meetings, and collaborate with your
                  department.
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#FAF8F4] dark:bg-[#141514] border border-[#E5E2DC] dark:border-[#2D302D] text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#777C78] dark:text-[#9EA39E]">Organisation</span>
                  <span className="font-semibold">Neuvo Haus</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777C78] dark:text-[#9EA39E]">Your seat</span>
                  <span className="font-semibold">
                    {userName} · {userTitle}
                  </span>
                </div>
              </div>
              <div className="flex gap-2.5 pt-2">
                <Button variant="outline" className="flex-1" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button className="flex-1" onClick={handleFinish}>
                  Enter NEUVO HQ <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
