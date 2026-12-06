import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Crown,
  HardHat,
  Mail,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  AlertCircle,
  Lock,
  KeyRound,
  Loader2,
  Cloud
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';
import {
  type AccessListEntry,
  type AccessRole,
  type AccessStatus,
  DEFAULT_MAX_USERS_PER_CONTRACTOR,
  isValidEmailAddress,
  normalizeEmailKey
} from '../services/firebaseSyncService';

interface AccessListPageProps {
  entries: AccessListEntry[];
  contractors: string[];
  maxUsersPerContractor: number;
  currentAdminEmail: string;
  isSaving?: boolean;
  onBackToDashboard: () => void;
  onAddUser: (payload: {
    email: string;
    role: AccessRole;
    contractor: string;
  }) => Promise<void>;
  onToggleStatus: (email: string, nextStatus: AccessStatus) => Promise<void>;
  onRemoveUser: (email: string) => Promise<void>;
  onUpdateMaxUsersPerContractor: (nextMax: number) => Promise<void>;
  portalUsersCount?: number;
  totalPortalAccounts?: number;
  isActivatingPortals?: boolean;
  portalActivationProgress?: string | null;
  portalActivationError?: string | null;
  onActivatePortalAccounts?: () => Promise<void>;
}

export const AccessListPage: React.FC<AccessListPageProps> = ({
  entries,
  contractors,
  maxUsersPerContractor,
  currentAdminEmail,
  isSaving = false,
  onBackToDashboard,
  onAddUser,
  onToggleStatus,
  onRemoveUser,
  onUpdateMaxUsersPerContractor,
  portalUsersCount = 0,
  totalPortalAccounts = 34,
  isActivatingPortals = false,
  portalActivationProgress = null,
  portalActivationError = null,
  onActivatePortalAccounts
}) => {
  // Add User Form State
  const [emailInput, setEmailInput] = useState('');
  const [roleInput, setRoleInput] = useState<AccessRole>('contractor');
  const [contractorInput, setContractorInput] = useState<string>(contractors[0] || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmittingUser, setIsSubmittingUser] = useState(false);

  // Max Users Setting State
  const [maxUsersDraft, setMaxUsersDraft] = useState<string>(
    String(maxUsersPerContractor || DEFAULT_MAX_USERS_PER_CONTRACTOR)
  );
  const [isSavingLimit, setIsSavingLimit] = useState(false);
  const [limitFeedback, setLimitFeedback] = useState<string | null>(null);

  // Directory Filter & Row Action State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterContractor, setFilterContractor] = useState<string>('ALL');
  const [filterRole, setFilterRole] = useState<'ALL' | AccessRole>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | AccessStatus>('ALL');
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  // Keep draft synced when Firestore setting changes externally
  React.useEffect(() => {
    setMaxUsersDraft(String(maxUsersPerContractor || DEFAULT_MAX_USERS_PER_CONTRACTOR));
  }, [maxUsersPerContractor]);

  // Ensure contractor dropdown stays valid when new contractors are loaded
  React.useEffect(() => {
    if (!contractorInput && contractors.length > 0) {
      setContractorInput(contractors[0]);
    }
  }, [contractors, contractorInput]);

  // All contractors including any contractor present in existing entries + live system contractors
  const allAvailableContractors = useMemo(() => {
    const merged = new Set<string>(contractors);
    entries.forEach((e) => {
      if (e.role === 'contractor' && e.contractor.trim()) {
        merged.add(e.contractor.trim());
      }
    });
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [contractors, entries]);

  // Active user counts per contractor (used to enforce max users per contractor)
  const activeCountByContractor = useMemo(() => {
    const map: Record<string, number> = {};
    allAvailableContractors.forEach((c) => {
      map[c] = 0;
    });
    entries.forEach((e) => {
      if (e.role === 'contractor' && e.status === 'active' && e.contractor) {
        map[e.contractor] = (map[e.contractor] || 0) + 1;
      }
    });
    return map;
  }, [allAvailableContractors, entries]);

  const totalCountByContractor = useMemo(() => {
    const map: Record<string, number> = {};
    entries.forEach((e) => {
      if (e.role === 'contractor' && e.contractor) {
        map[e.contractor] = (map[e.contractor] || 0) + 1;
      }
    });
    return map;
  }, [entries]);

  const summary = useMemo(() => {
    const total = entries.length;
    const masterAdmins = entries.filter(
      (e) => e.role === 'master_admin' && e.status === 'active'
    ).length;
    const activeContractors = entries.filter(
      (e) => e.role === 'contractor' && e.status === 'active'
    ).length;
    const disabled = entries.filter((e) => e.status === 'disabled').length;
    return { total, masterAdmins, activeContractors, disabled };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filterRole !== 'ALL' && entry.role !== filterRole) return false;
      if (filterStatus !== 'ALL' && entry.status !== filterStatus) return false;
      if (filterContractor !== 'ALL' && entry.contractor !== filterContractor) return false;
      if (q) {
        const matchesEmail = entry.email.toLowerCase().includes(q);
        const matchesContractor = entry.contractor.toLowerCase().includes(q);
        const matchesRole = entry.role.toLowerCase().includes(q);
        if (!matchesEmail && !matchesContractor && !matchesRole) return false;
      }
      return true;
    });
  }, [entries, searchQuery, filterRole, filterStatus, filterContractor]);

  const selectedContractorActiveCount =
    roleInput === 'contractor' && contractorInput
      ? activeCountByContractor[contractorInput] || 0
      : 0;
  const isSelectedContractorAtCap =
    roleInput === 'contractor' &&
    Boolean(contractorInput) &&
    selectedContractorActiveCount >= maxUsersPerContractor;

  const handleSaveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLimitFeedback(null);
    const parsed = Number(maxUsersDraft);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      setLimitFeedback('Enter a whole number between 1 and 100.');
      return;
    }
    setIsSavingLimit(true);
    try {
      await onUpdateMaxUsersPerContractor(parsed);
      setLimitFeedback(`Updated limit to ${parsed} user${parsed === 1 ? '' : 's'} per contractor.`);
    } catch (err) {
      setLimitFeedback(err instanceof Error ? err.message : 'Failed to update limit.');
    } finally {
      setIsSavingLimit(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const normalizedEmail = normalizeEmailKey(emailInput);
    if (!isValidEmailAddress(normalizedEmail)) {
      setFormError('Please enter a valid email address (e.g. name@company.com or user@gmail.com).');
      return;
    }

    const existingEntry = entries.find((item) => item.email === normalizedEmail);
    if (
      normalizedEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      roleInput !== 'master_admin'
    ) {
      setFormError('Primary bootstrapped Master Admin role cannot be downgraded.');
      return;
    }

    if (roleInput === 'contractor') {
      if (!contractorInput.trim()) {
        setFormError('Please select a contractor organization.');
        return;
      }

      const currentCount = activeCountByContractor[contractorInput] || 0;
      const alreadyCountedForSameOrg =
        existingEntry &&
        existingEntry.role === 'contractor' &&
        existingEntry.contractor === contractorInput &&
        existingEntry.status === 'active';

      if (!alreadyCountedForSameOrg && currentCount >= maxUsersPerContractor) {
        setFormError(
          `${contractorInput} has reached the maximum of ${maxUsersPerContractor} active user${
            maxUsersPerContractor === 1 ? '' : 's'
          }. Disable/remove an existing user or increase the per-contractor limit.`
        );
        return;
      }
    }

    setIsSubmittingUser(true);
    try {
      await onAddUser({
        email: normalizedEmail,
        role: roleInput,
        contractor: roleInput === 'contractor' ? contractorInput : ''
      });
      setEmailInput('');
      setFormSuccess(
        existingEntry
          ? `Updated access permissions for ${normalizedEmail}.`
          : `Added ${normalizedEmail} to the authorised Access List.`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save access entry.');
    } finally {
      setIsSubmittingUser(false);
    }
  };

  const handleToggleRowStatus = async (entry: AccessListEntry) => {
    setRowError(null);
    if (entry.email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      setRowError('Primary bootstrapped Master Admin cannot be disabled.');
      return;
    }

    const nextStatus: AccessStatus = entry.status === 'active' ? 'disabled' : 'active';

    // Enforce max users per contractor when re-enabling a disabled contractor user
    if (nextStatus === 'active' && entry.role === 'contractor' && entry.contractor) {
      const currentActive = activeCountByContractor[entry.contractor] || 0;
      if (currentActive >= maxUsersPerContractor) {
        setRowError(
          `Cannot enable ${entry.email}: ${entry.contractor} already has ${currentActive}/${maxUsersPerContractor} active users.`
        );
        return;
      }
    }

    setBusyEmail(entry.email);
    try {
      await onToggleStatus(entry.email, nextStatus);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleConfirmRemove = async (email: string) => {
    setRowError(null);
    setBusyEmail(email);
    try {
      await onRemoveUser(email);
      setConfirmRemoveEmail(null);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Failed to remove user.');
    } finally {
      setBusyEmail(null);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
      {/* Page Header (Glass Panel) */}
      <div className="glass-panel text-white px-6 py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/18 text-amber-200 border border-amber-400/35">
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              <span>Master Admin Only</span>
            </span>
            <span className="text-xs text-white/65 font-medium">
              Signed in as {currentAdminEmail}
            </span>
          </div>
          <h2 className="text-[24px] leading-snug font-semibold tracking-tight flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#14B8A6] shrink-0" />
            <span>Access List &amp; User Permissions</span>
          </h2>
          <p className="text-[14px] text-white/70 max-w-2xl">
            Manage authorised emails for Google and company email passwordless login. Contractor accounts are restricted to their assigned portal and data.
          </p>
        </div>

        <button
          id="btn-access-list-back"
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-white/25 bg-white/8 hover:bg-white/15 text-white text-xs font-medium transition-colors duration-150 self-start md:self-center shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>
      </div>

      {/* Username & Password Direct Firebase Access Activation Card */}
      {onActivatePortalAccounts && (
        <section className="solid-surface text-slate-900 p-5 sm:p-6 border-l-4 border-l-[#14B8A6]">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 mt-0.5">
                <KeyRound className="w-5 h-5 text-[#0F766E]" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-slate-900">
                    Username &amp; Password Direct Firebase Access (No Registration / No Google Login)
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                      portalUsersCount >= totalPortalAccounts
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    <Cloud className="w-3 h-3" />
                    <span className="tabular-nums">
                      {portalUsersCount} / {totalPortalAccounts} Active
                    </span>
                  </span>
                </div>
                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Activate all {totalPortalAccounts} portal usernames &amp; passwords (CTS Admin, Network, Wayleave, Finance, Management, Maribumi, Fiberhome, Seri Pancar, Seri Yakin, Huawei &amp; Redhoway) so users can sign in using <strong>only their username &amp; password</strong> and automatically read/save live Firebase data without registering or connecting Google.
                </p>
              </div>
            </div>

            <button
              id="btn-activate-portal-accounts-firebase"
              type="button"
              disabled={isActivatingPortals}
              onClick={() => void onActivatePortalAccounts()}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isActivatingPortals ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{portalActivationProgress || 'Activating...'}</span>
                </>
              ) : (
                <>
                  <Cloud className="w-4 h-4 text-[#2DD4BF]" />
                  <span>
                    {portalUsersCount >= totalPortalAccounts
                      ? `Re-Sync All ${totalPortalAccounts} Portal Accounts`
                      : `Activate All ${totalPortalAccounts} Portal Accounts in Firebase`}
                  </span>
                </>
              )}
            </button>
          </div>

          {portalActivationError && (
            <div className="mt-3 flex items-start gap-2 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{portalActivationError}</span>
            </div>
          )}
        </section>
      )}

      {/* Summary KPI Row (Glass KPI Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-glass-card relative overflow-hidden p-5">
          <span className="absolute inset-x-0 top-0 h-[3px] bg-[#14B8A6]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/70">Total Listed Emails</span>
            <span className="w-8 h-8 rounded-full bg-[#14B8A6]/18 border border-[#14B8A6]/30 text-[#2DD4BF] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[32px] leading-none font-bold text-white mt-3 tabular-nums">{summary.total}</p>
        </div>
        <div className="kpi-glass-card relative overflow-hidden p-5">
          <span className="absolute inset-x-0 top-0 h-[3px] bg-emerald-400" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/70">Active Master Admins</span>
            <span className="w-8 h-8 rounded-full bg-emerald-400/18 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
              <Crown className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[32px] leading-none font-bold text-white mt-3 tabular-nums">
            {summary.masterAdmins}
          </p>
        </div>
        <div className="kpi-glass-card relative overflow-hidden p-5">
          <span className="absolute inset-x-0 top-0 h-[3px] bg-amber-400" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/70">Active Contractor Users</span>
            <span className="w-8 h-8 rounded-full bg-amber-400/18 border border-amber-400/30 text-amber-300 flex items-center justify-center">
              <HardHat className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[32px] leading-none font-bold text-white mt-3 tabular-nums">
            {summary.activeContractors}
          </p>
        </div>
        <div className="kpi-glass-card relative overflow-hidden p-5">
          <span className={`absolute inset-x-0 top-0 h-[3px] ${summary.disabled > 0 ? 'bg-rose-500' : 'bg-emerald-400'}`} />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/70">Disabled Accounts</span>
            <span className={`w-8 h-8 rounded-full flex items-center justify-center ${summary.disabled > 0 ? 'bg-rose-500/20 border border-rose-400/35 text-rose-300' : 'bg-emerald-400/18 border border-emerald-400/30 text-emerald-300'}`}>
              <ShieldOff className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[32px] leading-none font-bold text-white mt-3 tabular-nums">
            {summary.disabled}
          </p>
        </div>
      </div>

      {/* Add User Form + Editable Max Users Per Contractor Settings (Solid Light Surfaces) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-slate-900">
        {/* Add Authorised User Form */}
        <section className="lg:col-span-2 solid-surface p-5 sm:p-6">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center">
              <UserPlus className="w-4 h-4 text-[#0F766E]" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Add Authorised User</h3>
              <p className="text-xs text-slate-500">
                New contractors added anywhere in the system appear automatically in the dropdown below.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Email Input */}
              <div className="sm:col-span-2">
                <label
                  htmlFor="access-email-input"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Email Address (Gmail or Company Email)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="access-email-input"
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      setFormError(null);
                      setFormSuccess(null);
                    }}
                    placeholder="engineer@contractor.com.my or user@gmail.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Role Dropdown */}
              <div>
                <label
                  htmlFor="access-role-select"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Role
                </label>
                <select
                  id="access-role-select"
                  value={roleInput}
                  onChange={(e) => {
                    setRoleInput(e.target.value as AccessRole);
                    setFormError(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="contractor">contractor — Contractor Portal Only</option>
                  <option value="master_admin">master_admin — Full Access (All Dashboards)</option>
                </select>
              </div>

              {/* Contractor Dropdown (dynamically synced with system contractors) */}
              <div>
                <label
                  htmlFor="access-contractor-select"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Contractor Organization
                </label>
                {roleInput === 'master_admin' ? (
                  <div className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500 flex items-center gap-2">
                    <Crown className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>All CTS Dashboards &amp; Contractors</span>
                  </div>
                ) : (
                  <select
                    id="access-contractor-select"
                    value={contractorInput}
                    onChange={(e) => {
                      setContractorInput(e.target.value);
                      setFormError(null);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {allAvailableContractors.length === 0 && (
                      <option value="">No contractors available</option>
                    )}
                    {allAvailableContractors.map((org) => {
                      const used = activeCountByContractor[org] || 0;
                      const isFull = used >= maxUsersPerContractor;
                      return (
                        <option key={org} value={org}>
                          {org} ({used}/{maxUsersPerContractor} users{isFull ? ' — FULL' : ''})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            </div>

            {roleInput === 'contractor' && contractorInput && (
              <div
                className={`text-xs px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                  isSelectedContractorAtCap
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <span className="font-medium">
                  <strong>{contractorInput}</strong> active seats:{' '}
                  <strong className="tabular-nums">
                    {selectedContractorActiveCount} / {maxUsersPerContractor}
                  </strong>
                </span>
                {isSelectedContractorAtCap && (
                  <span className="font-bold text-rose-700">Limit reached</span>
                )}
              </div>
            )}

            {formError && (
              <div className="flex items-start gap-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div className="flex items-start gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formSuccess}</span>
              </div>
            )}

            <div className="flex items-center justify-end">
              <button
                id="btn-add-access-user"
                type="submit"
                disabled={isSubmittingUser || isSaving}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-60 text-slate-950 text-xs font-semibold shadow-xs transition-colors duration-150 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isSubmittingUser ? 'Saving...' : 'Add to Access List'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Editable Max Users Per Contractor Settings Card */}
        <section className="solid-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
                <Settings2 className="w-4 h-4 text-amber-700" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Contractor Seat Limit</h3>
                <p className="text-xs text-slate-500">Default 5 users per contractor (editable)</p>
              </div>
            </div>

            <form onSubmit={handleSaveLimit} className="space-y-3">
              <div>
                <label
                  htmlFor="max-users-per-contractor-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Max Active Users Per Contractor
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="max-users-per-contractor-input"
                    type="number"
                    min={1}
                    max={100}
                    value={maxUsersDraft}
                    onChange={(e) => {
                      setMaxUsersDraft(e.target.value);
                      setLimitFeedback(null);
                    }}
                    className="w-24 h-10 px-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] focus:bg-white"
                  />
                  <button
                    id="btn-save-max-users"
                    type="submit"
                    disabled={isSavingLimit}
                    className="flex-1 h-10 px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1E2A4A] disabled:opacity-60 text-white text-xs font-semibold transition-colors duration-150 cursor-pointer"
                  >
                    {isSavingLimit ? 'Saving...' : 'Save Limit'}
                  </button>
                </div>
              </div>
              {limitFeedback && (
                <p className="text-xs font-semibold text-emerald-700">{limitFeedback}</p>
              )}
            </form>

            {/* Live Per-Contractor Seat Usage */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Contractor Seat Usage
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {allAvailableContractors.map((org) => {
                  const active = activeCountByContractor[org] || 0;
                  const total = totalCountByContractor[org] || 0;
                  const atCap = active >= maxUsersPerContractor;
                  return (
                    <div
                      key={org}
                      className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-[#F7F9FC] border border-slate-200/80"
                    >
                      <span className="font-medium text-slate-700 truncate pr-2">{org}</span>
                      <span
                        className={`font-semibold tabular-nums shrink-0 ${
                          atCap ? 'text-rose-700' : 'text-slate-600'
                        }`}
                      >
                        {active}/{maxUsersPerContractor}
                        {total > active ? ` (+${total - active} off)` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Authorised Users Directory Table */}
      <section className="solid-surface text-slate-900 overflow-hidden">
        <div className="p-4 sm:p-5 bg-[#F7F9FC] border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">
              Authorised Users Directory ({filteredEntries.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified on every login. Disabled or removed emails are blocked immediately on next sign-in.
            </p>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search email or contractor..."
                className="h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 w-52 focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6]"
              />
            </div>

            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value as 'ALL' | AccessRole)}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6]"
            >
              <option value="ALL">All Roles</option>
              <option value="master_admin">master_admin</option>
              <option value="contractor">contractor</option>
            </select>

            <select
              value={filterContractor}
              onChange={(e) => setFilterContractor(e.target.value)}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 max-w-[180px] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6]"
            >
              <option value="ALL">All Contractors</option>
              {allAvailableContractors.map((org) => (
                <option key={org} value={org}>
                  {org}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | AccessStatus)}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6]"
            >
              <option value="ALL">All Statuses</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
        </div>

        {rowError && (
          <div className="mx-4 sm:mx-5 mt-4 flex items-start gap-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{rowError}</span>
          </div>
        )}

        <div className="overflow-x-auto bg-white">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#F7F9FC] shadow-[inset_0_-1px_0_#E2E8F0]">
              <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                <th className="py-3 px-4 sm:px-5">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Contractor</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Added / Updated</th>
                <th className="py-3 px-4 sm:px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No access list entries match your filter.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const isBootstrapped =
                    entry.email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                  const isBusy = busyEmail === entry.email;
                  const isConfirmingRemove = confirmRemoveEmail === entry.email;

                  return (
                    <tr
                      key={entry.email}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        entry.status === 'disabled' ? 'opacity-70 bg-slate-50/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 sm:px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{entry.email}</span>
                          {isBootstrapped && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                              <Lock className="w-2.5 h-2.5" />
                              Primary Admin
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {entry.role === 'master_admin' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            <Crown className="w-3 h-3 text-blue-600" />
                            master_admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <HardHat className="w-3 h-3 text-amber-600" />
                            contractor
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {entry.role === 'master_admin' ? (
                          <span className="text-slate-500 font-medium">All CTS Portals</span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            {entry.contractor || '—'}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {entry.status === 'active' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <UserCheck className="w-3 h-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <ShieldOff className="w-3 h-3" />
                            Disabled
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-slate-500">
                        <div>{entry.addedBy}</div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {entry.updatedAtIso
                            ? new Date(entry.updatedAtIso).toLocaleDateString()
                            : '—'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 sm:px-5 text-right">
                        {isBootstrapped ? (
                          <span className="text-[11px] font-semibold text-slate-400">Protected</span>
                        ) : isConfirmingRemove ? (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleConfirmRemove(entry.email)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px]"
                            >
                              {isBusy ? 'Removing...' : 'Confirm Remove'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRemoveEmail(null)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleRowStatus(entry)}
                              className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] transition-colors ${
                                entry.status === 'active'
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {isBusy
                                ? '...'
                                : entry.status === 'active'
                                ? 'Disable'
                                : 'Enable'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRemoveEmail(entry.email)}
                              title="Remove user from Access List"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 font-bold text-[11px] transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
};
