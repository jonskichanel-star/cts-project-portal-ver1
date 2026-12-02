import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  FileCheck2,
  Landmark,
  Loader2,
  LogIn,
  Network,
  ShieldCheck
} from 'lucide-react';
import type { DashboardRole } from './Navbar';
import {
  AuthSession,
  DashboardPortalMeta,
  authenticatePortalUserViaServer,
  findPortalByUsername,
  getContractorDashboardPortals,
  getCoreDashboardPortals
} from '../utils/auth';
import { getSavedRememberDevice } from '../firebase';

interface LoginPageProps {
  projectsCount: number;
  contractors: string[];
  contractorSiteCounts: Record<string, number>;
  firebaseUserEmail: string | null;
  isCheckingAccess: boolean;
  isSigningInGoogle: boolean;
  authError: string | null;
  onClearAuthError: () => void;
  onPortalLoginSuccess: (
    session: AuthSession,
    firebaseBridge?: { email: string; password: string },
    keepSignedIn?: boolean
  ) => void;
  onSignInWithGoogle: (rememberDevice: boolean) => Promise<void>;
}

function renderPortalIcon(role: DashboardRole, isSelected: boolean): React.ReactNode {
  if (role === 'cts-admin') {
    return (
      <ShieldCheck
        className={`w-[18px] h-[18px] shrink-0 ${isSelected ? 'text-blue-600' : 'text-blue-600'}`}
      />
    );
  }
  if (role === 'cts-network-admin') {
    return <Network className="w-[18px] h-[18px] shrink-0 text-cyan-600" />;
  }
  if (role === 'wayleave-admin') {
    return <FileCheck2 className="w-[18px] h-[18px] shrink-0 text-teal-600" />;
  }
  if (role === 'finance-admin') {
    return <Landmark className="w-[18px] h-[18px] shrink-0 text-emerald-600" />;
  }
  if (role === 'management-admin') {
    return <Briefcase className="w-[18px] h-[18px] shrink-0 text-indigo-600" />;
  }
  return <Building2 className="w-[18px] h-[18px] shrink-0 text-amber-600" />;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  projectsCount,
  contractors,
  contractorSiteCounts,
  firebaseUserEmail,
  isCheckingAccess,
  isSigningInGoogle,
  authError,
  onClearAuthError,
  onPortalLoginSuccess,
  onSignInWithGoogle
}) => {
  const corePortals = useMemo(() => getCoreDashboardPortals(), []);
  const contractorPortals = useMemo(
    () => getContractorDashboardPortals(contractors),
    [contractors]
  );
  const allPortals = useMemo(
    () => [...corePortals, ...contractorPortals],
    [corePortals, contractorPortals]
  );

  const [selectedRole, setSelectedRole] = useState<DashboardRole>('cts-admin');
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [keepSignedIn, setKeepSignedIn] = useState<boolean>(() => getSavedRememberDevice());
  const [isSubmittingPortal, setIsSubmittingPortal] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedPortal: DashboardPortalMeta = useMemo(() => {
    return allPortals.find((p) => p.role === selectedRole) || corePortals[0];
  }, [allPortals, corePortals, selectedRole]);

  const displayedError = localError || authError;
  const isBusy = isSubmittingPortal || isSigningInGoogle || isCheckingAccess;

  const handleSelectPortal = (portal: DashboardPortalMeta) => {
    setSelectedRole(portal.role);
    setLocalError(null);
    onClearAuthError();
    if (username.trim()) {
      const matched = findPortalByUsername(username, contractors);
      if (matched && matched.role !== portal.role) {
        setUsername('');
        setPassword('');
      }
    }
  };

  const handleUsernameChange = (nextVal: string) => {
    setUsername(nextVal);
    setLocalError(null);
    onClearAuthError();

    const matched = findPortalByUsername(nextVal, contractors);
    if (matched && matched.role !== selectedRole) {
      setSelectedRole(matched.role);
    }
  };

  const handlePortalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearAuthError();

    const cleanUsername = username.trim().toLowerCase();
    const cleanPassword = password.trim();
    if (!cleanUsername || !cleanPassword) {
      setLocalError('Please enter both your username and password.');
      return;
    }

    setIsSubmittingPortal(true);
    try {
      const result = await authenticatePortalUserViaServer(
        cleanUsername,
        cleanPassword,
        keepSignedIn
      );
      if (!result.ok || !result.session) {
        setLocalError(
          result.error || 'Invalid username or password. Please verify your portal credentials.'
        );
        return;
      }
      onPortalLoginSuccess(result.session, result.firebaseBridge, keepSignedIn);
    } finally {
      setIsSubmittingPortal(false);
    }
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    onClearAuthError();
    await onSignInWithGoogle(keepSignedIn);
  };

  return (
    <div className="min-h-screen exec-canvas text-white flex flex-col justify-center relative overflow-hidden">
      {/* Ambient Executive Glows (same background as existing login page) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 -left-24 w-[480px] h-[480px] rounded-full bg-[#14B8A6]/18 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/3 -right-32 w-[520px] h-[520px] rounded-full bg-blue-500/16 blur-[140px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-36 left-1/3 w-[440px] h-[440px] rounded-full bg-teal-400/12 blur-[130px]"
      />

      {/* Two-Column Split Cards */}
      <div className="relative z-10 w-full max-w-[1160px] mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT CARD: Brand Header + Portal Directory */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-white/25 shadow-2xl p-6 sm:p-8 text-slate-900 flex flex-col justify-between">
            <div>
              {/* Brand Header with CTS Logo */}
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200/90 shadow-xs p-2 flex items-center justify-center shrink-0">
                  <img
                    src="/cts-logo.png"
                    alt="CTS Company Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <h1 className="text-[22px] sm:text-[24px] font-bold text-slate-950 tracking-tight leading-tight">
                    CTS Project Dashboard
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 tabular-nums">
                    CTS Horizon Infrastructure Portal · {projectsCount} Active Site
                    {projectsCount !== 1 ? 's' : ''} · {contractors.length} Contractor Organization
                    {contractors.length !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 my-5" />

              {/* 01. Operations & Oversight Dashboards */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="text-[13px] font-bold text-slate-900">
                    01. Operations &amp; Oversight Dashboards
                  </h2>
                  <span className="text-xs font-medium text-slate-500">
                    Auto-detect by username
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {corePortals.map((portal) => {
                    const isSelected = selectedPortal.role === portal.role;
                    return (
                      <button
                        key={portal.id}
                        id={`btn-select-portal-${portal.role}`}
                        type="button"
                        onClick={() => handleSelectPortal(portal)}
                        className={`text-left rounded-xl border p-3.5 transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/45 ring-1 ring-blue-600/20 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5">{renderPortalIcon(portal.role, isSelected)}</div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13.5px] font-bold text-slate-900 leading-snug">
                                {portal.displayName}
                              </span>
                              {isSelected && (
                                <Check className="w-4 h-4 text-slate-900 shrink-0" />
                              )}
                            </div>
                            <p className="text-[12px] text-slate-500 leading-relaxed mt-1 line-clamp-2">
                              {portal.description}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 02. Contractor Organization Portals */}
              <div className="mt-6">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="text-[13px] font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>02. Contractor Organization Portals</span>
                  </h2>
                  <span className="text-xs font-medium text-slate-500">
                    Isolated site access per contractor
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {contractorPortals.map((portal) => {
                    const isSelected = selectedPortal.role === portal.role;
                    const siteCount =
                      (portal.contractorName && contractorSiteCounts[portal.contractorName]) || 0;
                    return (
                      <button
                        key={portal.id}
                        id={`btn-select-portal-${portal.id}`}
                        type="button"
                        onClick={() => handleSelectPortal(portal)}
                        className={`text-left rounded-xl border px-3.5 py-3 transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/45 ring-1 ring-blue-600/20 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[13px] font-bold text-slate-900 truncate">
                            {portal.displayName}
                          </span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                        </div>
                        <p className="text-[11.5px] text-slate-500 mt-1 truncate tabular-nums">
                          {siteCount} assigned site{siteCount !== 1 ? 's' : ''} ·{' '}
                          <span className="font-mono">{portal.usernameSummary}</span>
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Info Footer */}
            <div className="mt-6 pt-4 border-t border-slate-100 space-y-1 text-xs text-slate-500">
              <p>Select any dashboard above to target your sign-in portal</p>
              <p>All field updates &amp; approvals sync across authorized portals</p>
            </div>
          </div>

          {/* RIGHT CARD: Selected Portal Sign-In Form + Google Cloud Sync + Access Directory */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-white/25 shadow-2xl p-6 sm:p-8 text-slate-900 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              {/* Selected Portal Header */}
              <div>
                <p className="text-xs font-semibold text-blue-600">Selected Dashboard Portal</p>
                <h2 className="text-[20px] sm:text-[22px] font-bold text-slate-950 tracking-tight mt-1 leading-snug">
                  {selectedPortal.portalName}
                </h2>
                <p className="text-[13px] text-slate-500 leading-relaxed mt-1.5">
                  {selectedPortal.description}
                </p>
              </div>

              <div className="border-t border-slate-100" />

              {/* Loading / Verifying Access Indicator */}
              {isCheckingAccess ? (
                <div className="py-10 text-center space-y-3">
                  <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Verifying authorised access...
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Checking Firebase Cloud account permissions
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Error Banner */}
                  {displayedError && (
                    <div
                      id="login-error-banner"
                      role="alert"
                      className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{displayedError}</span>
                    </div>
                  )}

                  {/* Username & Password Form */}
                  <form onSubmit={handlePortalSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="input-login-username"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Username
                      </label>
                      <input
                        id="input-login-username"
                        type="text"
                        autoComplete="username"
                        value={username}
                        onChange={(e) => handleUsernameChange(e.target.value)}
                        placeholder={selectedPortal.usernames[0]}
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600 transition-all font-mono"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="input-login-password"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="input-login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setLocalError(null);
                            onClearAuthError();
                          }}
                          placeholder="Enter portal password"
                          className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600 transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                        <input
                          id="checkbox-keep-signed-in"
                          type="checkbox"
                          checked={keepSignedIn}
                          onChange={(e) => setKeepSignedIn(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 accent-blue-600"
                        />
                        <span>Keep me signed in</span>
                      </label>

                      {(username || password) && (
                        <button
                          type="button"
                          onClick={() => {
                            setUsername('');
                            setPassword('');
                            setLocalError(null);
                            onClearAuthError();
                          }}
                          className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                        >
                          Clear fields
                        </button>
                      )}
                    </div>

                    <button
                      id="btn-portal-sign-in"
                      type="submit"
                      disabled={isBusy}
                      className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 active:bg-slate-900 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors duration-150 cursor-pointer whitespace-nowrap"
                    >
                      {isSubmittingPortal ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>Verifying credentials...</span>
                        </>
                      ) : (
                        <>
                          <LogIn className="w-4 h-4 shrink-0" />
                          <span className="truncate">
                            Sign In to {selectedPortal.displayName}
                          </span>
                        </>
                      )}
                    </button>
                  </form>

                  {/* Firebase Cloud History Sync Bar */}
                  <div className="rounded-xl border border-blue-200/90 bg-blue-50/45 px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {firebaseUserEmail ? (
                        <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <CloudOff className="w-4 h-4 text-blue-600 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          Firebase Cloud History Sync
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {firebaseUserEmail
                            ? `Connected: ${firebaseUserEmail}`
                            : 'Portal username/password auto-syncs · Or connect Admin Google'}
                        </p>
                      </div>
                    </div>

                    {firebaseUserEmail ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Connected</span>
                      </span>
                    ) : (
                      <button
                        id="btn-login-google"
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleGoogleClick()}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {isSigningInGoogle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{isSigningInGoogle ? 'Connecting...' : 'Connect Google'}</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
