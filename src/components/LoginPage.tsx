import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Loader2,
  LogIn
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
import { getContractorTheme } from '../data/contractors';
import maribumiLogoWhite from '../assets/images/maribumi_logo_white_1796294210794.jpg';
import fiberhomeLogoWhite from '../assets/images/fiberhome_logo_white_1796294212398.jpg';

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

interface ContractorLogoMeta {
  src: string;
  imgClass: string;
}

const CONTRACTOR_PORTAL_LOGOS: Record<string, ContractorLogoMeta> = {
  maribumi: {
    src: maribumiLogoWhite,
    imgClass: 'w-full h-full object-cover scale-[1.12]'
  },
  fiberhome: {
    src: fiberhomeLogoWhite,
    imgClass: 'w-full h-full object-cover scale-[1.12]'
  },
  'seri pancar': {
    src: '/assets/aistudio/seri_pancar_logo_8a27ae5d.png',
    imgClass: 'w-full h-full object-cover scale-[1.12]'
  },
  huawei: {
    src: '/assets/aistudio/f5a67e1f-caf9-4b91-88e0-9ff2be3a24d2_29639d5b.webp',
    imgClass: 'w-full h-full object-cover scale-[1.11]'
  },
  redhoway: {
    src: '/assets/aistudio/rw_07d05f61.webp',
    imgClass: 'w-full h-full object-cover scale-[1.07]'
  }
};

function getContractorLogo(contractorName?: string): ContractorLogoMeta | undefined {
  if (!contractorName) return undefined;
  return CONTRACTOR_PORTAL_LOGOS[contractorName.trim().toLowerCase()];
}

function getCorePortalRingClass(role: DashboardRole): string {
  if (role === 'cts-admin') return 'ring-blue-400/75';
  if (role === 'cts-network-admin') return 'ring-cyan-400/75';
  if (role === 'wayleave-admin') return 'ring-teal-400/75';
  if (role === 'finance-admin') return 'ring-emerald-400/75';
  if (role === 'management-admin') return 'ring-indigo-400/75';
  return 'ring-slate-400/60';
}

export const LoginPage: React.FC<LoginPageProps> = ({
  contractors,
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

  const selectedContractorTheme = useMemo(() => {
    return selectedPortal.contractorName ? getContractorTheme(selectedPortal.contractorName) : null;
  }, [selectedPortal.contractorName]);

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

      {/* Centered Top Brand Header + Two-Column Split Cards */}
      <div className="relative z-10 w-full max-w-[1160px] mx-auto px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-5 mb-6 text-center sm:text-left">
          <div className="w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-2xl bg-white border border-white/40 shadow-2xl p-2.5 flex items-center justify-center shrink-0">
            <img
              src="/cts-logo.png"
              alt="CTS Company Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="text-3xl sm:text-[40px] font-extrabold text-white tracking-tight leading-tight drop-shadow-sm">
            CTS Project Dashboard
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT CARD: Portal Directory */}
          <div className="lg:col-span-7 bg-slate-800/75 backdrop-blur-xl rounded-2xl border border-white/15 shadow-2xl p-6 sm:p-7 text-slate-100 flex flex-col justify-between">
            <div>
              {/* 01. Operations & Oversight Dashboards */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <h2 className="text-[13px] font-bold text-white tracking-wide">
                    01. Operations &amp; Oversight Dashboards
                  </h2>
                  <span className="text-xs font-medium text-slate-300/80">
                    Auto-detect by username
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {corePortals.map((portal) => {
                    const isSelected = selectedPortal.role === portal.role;
                    return (
                      <button
                        key={portal.id}
                        id={`btn-select-portal-${portal.role}`}
                        type="button"
                        onClick={() => handleSelectPortal(portal)}
                        className={`group relative rounded-xl border px-3 py-3.5 flex flex-col items-center justify-center text-center transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                          isSelected
                            ? 'border-teal-400 bg-teal-500/18 ring-1 ring-teal-400/40 shadow-lg'
                            : 'border-white/12 bg-slate-900/45 hover:border-teal-400/45 hover:bg-slate-900/70'
                        }`}
                      >
                        <div
                          className={`w-14 h-14 rounded-full bg-white p-2 shadow-md ring-2 ${getCorePortalRingClass(
                            portal.role
                          )} flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105`}
                        >
                          <img
                            src="/cts-logo.png"
                            alt={`${portal.displayName} logo`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <span className="text-[12px] font-semibold text-white leading-snug mt-2.5 line-clamp-2">
                          {portal.displayName}
                        </span>
                        {isSelected && (
                          <span className="absolute top-2 right-2">
                            <Check className="w-3.5 h-3.5 text-teal-300" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 02. Contractor Organization Portals */}
              <div className="mt-6">
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <h2 className="text-[13px] font-bold text-white tracking-wide inline-flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>02. Contractor Organization Portals</span>
                  </h2>
                  <span className="text-xs font-medium text-slate-300/80">
                    Isolated site access per contractor
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {contractorPortals.map((portal) => {
                    const isSelected = selectedPortal.role === portal.role;
                    const logoMeta = getContractorLogo(portal.contractorName);
                    const cTheme = getContractorTheme(portal.contractorName || portal.displayName);

                    if (logoMeta) {
                      return (
                        <button
                          key={portal.id}
                          id={`btn-select-portal-${portal.id}`}
                          type="button"
                          aria-label={portal.portalName}
                          title={portal.portalName}
                          onClick={() => handleSelectPortal(portal)}
                          className={`group relative rounded-xl border px-3 py-3 flex flex-col items-center justify-center text-center transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                            isSelected
                              ? cTheme.loginSelectedClass
                              : `border-white/12 bg-slate-900/45 ${cTheme.loginHoverClass}`
                          }`}
                        >
                          <div
                            className={`w-14 h-14 rounded-full overflow-hidden bg-white shadow-md ring-2 ${cTheme.loginRingClass} flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105`}
                          >
                            <img
                              src={logoMeta.src}
                              alt={`${portal.displayName} logo`}
                              referrerPolicy="no-referrer"
                              className={logoMeta.imgClass}
                            />
                          </div>
                          <span className="inline-flex items-center justify-center gap-1.5 text-[12px] font-semibold text-white leading-snug mt-2 max-w-full">
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full shrink-0 ${cTheme.dotClass}`}
                            />
                            <span className="truncate">{portal.displayName}</span>
                          </span>
                          {isSelected && (
                            <span className="absolute top-2 right-2">
                              <Check className={`w-3.5 h-3.5 ${cTheme.loginAccentTextClass}`} />
                            </span>
                          )}
                        </button>
                      );
                    }

                    return (
                      <button
                        key={portal.id}
                        id={`btn-select-portal-${portal.id}`}
                        type="button"
                        onClick={() => handleSelectPortal(portal)}
                        className={`group relative rounded-xl border px-3 py-3 flex flex-col items-center justify-center text-center transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                          isSelected
                            ? cTheme.loginSelectedClass
                            : `border-white/12 bg-slate-900/45 ${cTheme.loginHoverClass}`
                        }`}
                      >
                        <div
                          className={`w-14 h-14 rounded-full bg-slate-700/75 ring-2 ${cTheme.loginRingClass} flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105`}
                        >
                          <Building2 className={`w-6 h-6 ${cTheme.loginAccentTextClass}`} />
                        </div>
                        <span className="inline-flex items-center justify-center gap-1.5 text-[12px] font-semibold text-white leading-snug mt-2 max-w-full">
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full shrink-0 ${cTheme.dotClass}`}
                          />
                          <span className="truncate">{portal.displayName}</span>
                        </span>
                        {isSelected && (
                          <span className="absolute top-2 right-2">
                            <Check className={`w-3.5 h-3.5 ${cTheme.loginAccentTextClass}`} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Info Footer */}
            <div className="mt-5 pt-4 border-t border-white/10 space-y-1 text-xs text-slate-300/80">
              <p>Select any dashboard above to target your sign-in portal</p>
              <p>All field updates &amp; approvals sync across authorized portals</p>
            </div>
          </div>

          {/* RIGHT CARD: Selected Portal Sign-In Form + Google Cloud Sync */}
          <div
            className="lg:col-span-5 relative overflow-hidden bg-slate-800/75 backdrop-blur-xl rounded-2xl border border-white/15 shadow-2xl p-6 sm:p-8 text-slate-100 flex flex-col justify-between gap-6"
            style={
              selectedContractorTheme
                ? { borderTopColor: selectedContractorTheme.hex, borderTopWidth: '3px' }
                : undefined
            }
          >
            <div className="space-y-5">
              {/* Selected Portal Header */}
              <div>
                <p
                  className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                    selectedContractorTheme
                      ? selectedContractorTheme.loginAccentTextClass
                      : 'text-teal-300'
                  }`}
                >
                  {selectedContractorTheme && (
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 ${selectedContractorTheme.dotClass}`}
                    />
                  )}
                  <span>Selected Dashboard Portal</span>
                </p>
                <h2 className="text-[20px] sm:text-[22px] font-bold text-white tracking-tight mt-1 leading-snug">
                  {selectedPortal.portalName}
                </h2>
                <p className="text-[13px] text-slate-300 leading-relaxed mt-1.5">
                  {selectedPortal.description}
                </p>
              </div>

              <div className="border-t border-white/10" />

              {/* Loading / Verifying Access Indicator */}
              {isCheckingAccess ? (
                <div className="py-10 text-center space-y-3">
                  <Loader2 className="w-7 h-7 text-teal-400 animate-spin mx-auto" />
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Verifying authorised access...
                    </p>
                    <p className="text-xs text-slate-300 mt-1">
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
                      className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs font-medium leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{displayedError}</span>
                    </div>
                  )}

                  {/* Username & Password Form */}
                  <form onSubmit={handlePortalSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="input-login-username"
                        className="block text-xs font-semibold text-slate-200 mb-1.5"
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
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-900/65 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 transition-all font-mono"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="input-login-password"
                        className="block text-xs font-semibold text-slate-200 mb-1.5"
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
                          className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-slate-900/65 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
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
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer select-none">
                        <input
                          id="checkbox-keep-signed-in"
                          type="checkbox"
                          checked={keepSignedIn}
                          onChange={(e) => setKeepSignedIn(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-500 bg-slate-900 text-teal-500 focus:ring-teal-400 accent-teal-500"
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
                          className="text-xs font-semibold text-teal-300 hover:text-teal-200 cursor-pointer"
                        >
                          Clear fields
                        </button>
                      )}
                    </div>

                    <button
                      id="btn-portal-sign-in"
                      type="submit"
                      disabled={isBusy}
                      className={`w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl disabled:opacity-60 text-sm font-bold shadow-lg transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        selectedContractorTheme
                          ? selectedContractorTheme.loginCtaClass
                          : 'bg-teal-500 hover:bg-teal-400 active:bg-teal-600 text-slate-950'
                      }`}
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
                  <div className="rounded-xl border border-white/15 bg-slate-900/55 px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {firebaseUserEmail ? (
                        <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <CloudOff className="w-4 h-4 text-teal-300 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          Firebase Cloud History Sync
                        </p>
                        <p className="text-[11px] text-slate-300/80 truncate">
                          {firebaseUserEmail
                            ? `Connected: ${firebaseUserEmail}`
                            : 'Portal username/password auto-syncs · Or connect Admin Google'}
                        </p>
                      </div>
                    </div>

                    {firebaseUserEmail ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Connected</span>
                      </span>
                    ) : (
                      <button
                        id="btn-login-google"
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleGoogleClick()}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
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
