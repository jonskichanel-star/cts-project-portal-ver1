import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  X,
  Cloud,
  CloudOff,
  History,
  Search,
  RefreshCw,
  LogIn,
  LogOut,
  Download,
  CheckCircle2,
  FolderPlus,
  Edit3,
  Activity,
  FileCheck2,
  Landmark,
  Clock,
  FileText,
  Layers,
  ShieldCheck,
  ExternalLink,
  Trash2
} from 'lucide-react';
import type { DashboardHistoryLog, HistoryActionType } from '../services/firebaseSyncService';
import { isBootstrappedAdminUser } from '../services/firebaseSyncService';

interface FirebaseHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: User | null;
  isAuthLoading: boolean;
  isCloudSyncing: boolean;
  lastCloudSyncAt: string | null;
  historyLogs: DashboardHistoryLog[];
  projectsCount: number;
  financePosCount: number;
  connectError?: string | null;
  unauthorizedDomainHost?: string | null;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onManualCloudBackup: () => void;
  onSelectProject?: (projectId: string) => void;
}

const ACTION_META: Record<
  HistoryActionType,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  PROJECT_CREATED: {
    label: 'Project Created',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: <FolderPlus className="w-3.5 h-3.5 text-emerald-600" />
  },
  PROJECT_UPDATED: {
    label: 'Project Updated',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: <Edit3 className="w-3.5 h-3.5 text-blue-600" />
  },
  PROJECT_DELETED: {
    label: 'Project Deleted',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: <Trash2 className="w-3.5 h-3.5 text-rose-600" />
  },
  DAILY_UPDATE: {
    label: 'Daily Field Update',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: <Activity className="w-3.5 h-3.5 text-amber-600" />
  },
  CHECK_IN_OUT_LOGGED: {
    label: 'Site Check-In / Out',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    icon: <LogIn className="w-3.5 h-3.5 text-teal-600" />
  },
  STAGE_DEADLINE_UPDATED: {
    label: 'Stage Deadline',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: <Clock className="w-3.5 h-3.5 text-indigo-600" />
  },
  COMPLETION_DATE_UPDATED: {
    label: 'Completion Date',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
  },
  WAYLEAVE_UPDATED: {
    label: 'Wayleave Update',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    icon: <FileCheck2 className="w-3.5 h-3.5 text-teal-600" />
  },
  FINANCE_PO_UPLOADED: {
    label: 'Finance PO Upload',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: <Landmark className="w-3.5 h-3.5 text-emerald-600" />
  },
  FINANCE_PO_LINKED: {
    label: 'Finance PO Linked',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: <Landmark className="w-3.5 h-3.5 text-emerald-600" />
  },
  FINANCE_PO_UPDATED: {
    label: 'PO / VO Updated',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: <Landmark className="w-3.5 h-3.5 text-emerald-600" />
  },
  FINANCE_PO_DELETED: {
    label: 'Finance PO Removed',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: <Landmark className="w-3.5 h-3.5 text-rose-600" />
  },
  EOT_SUBMITTED: {
    label: 'EOT Submitted',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: <Clock className="w-3.5 h-3.5 text-amber-600" />
  },
  EOT_REVIEWED: {
    label: 'EOT Decision',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    icon: <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
  },
  HANDOVER_UPDATED: {
    label: 'Handover Docs',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    icon: <FileText className="w-3.5 h-3.5 text-cyan-600" />
  },
  GREENBOOK_SUBMITTED: {
    label: 'Greenbook Submitted',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
  },
  GREENBOOK_UPDATED: {
    label: 'Greenbook Flow',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
  },
  CATALOG_UPDATED: {
    label: 'Catalog Updated',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: <Layers className="w-3.5 h-3.5 text-slate-600" />
  },
  ACCESS_LIST_UPDATED: {
    label: 'Access List',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
  },
  WORKSPACE_SYNCED: {
    label: 'Cloud Sync',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: <Cloud className="w-3.5 h-3.5 text-blue-600" />
  },
  WORKSPACE_RESET: {
    label: 'Workspace Reset',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: <RefreshCw className="w-3.5 h-3.5 text-rose-600" />
  }
};

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-MY', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return iso;
  }
}

export const FirebaseHistoryDrawer: React.FC<FirebaseHistoryDrawerProps> = ({
  isOpen,
  onClose,
  firebaseUser,
  isAuthLoading,
  isCloudSyncing,
  lastCloudSyncAt,
  historyLogs,
  projectsCount,
  financePosCount,
  connectError,
  unauthorizedDomainHost,
  onSignInGoogle,
  onSignOutGoogle,
  onManualCloudBackup,
  onSelectProject
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [copiedHost, setCopiedHost] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return historyLogs.filter((log) => {
      if (actionFilter !== 'ALL' && log.actionType !== actionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        log.summary.toLowerCase().includes(q) ||
        (log.details && log.details.toLowerCase().includes(q)) ||
        (log.projectCode && log.projectCode.toLowerCase().includes(q)) ||
        (log.projectName && log.projectName.toLowerCase().includes(q)) ||
        (log.contractor && log.contractor.toLowerCase().includes(q)) ||
        log.actorName.toLowerCase().includes(q) ||
        log.dashboardLabel.toLowerCase().includes(q)
      );
    });
  }, [historyLogs, searchQuery, actionFilter]);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) return;
    const headers = [
      'Timestamp',
      'Action',
      'Dashboard',
      'Actor',
      'Project Code',
      'Project Name',
      'Contractor',
      'Summary',
      'Details'
    ];
    const escapeCell = (val?: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = filteredLogs.map((l) =>
      [
        l.createdAtIso,
        ACTION_META[l.actionType]?.label || l.actionType,
        l.dashboardLabel,
        l.actorName,
        l.projectCode || '',
        l.projectName || '',
        l.contractor || '',
        l.summary,
        l.details || ''
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cts-firebase-history-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  const isAdminAccount = isBootstrappedAdminUser(firebaseUser);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0B1424]/70 backdrop-blur-md">
      <div className="w-full max-w-2xl bg-white text-slate-900 h-full shadow-2xl flex flex-col border-l border-white/20">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/15 bg-[#0F1B2D]/95 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#14B8A6]/18 border border-[#14B8A6]/35 flex items-center justify-center shrink-0">
              <History className="w-4 h-4 text-[#2DD4BF]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold tracking-tight truncate">
                Firebase Cloud Sync &amp; Dashboard History
              </h2>
              <p className="text-xs text-white/65 truncate">
                Rekod sejarah semua dashboard disimpan secara automatik di Firebase Firestore
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Firebase History Drawer"
            className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cloud Connection Card */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
          {firebaseUser ? (
            <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                    <Cloud className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900 truncate">
                        {firebaseUser.displayName || firebaseUser.email}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Firebase Connected
                      </span>
                      {isAdminAccount && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                          Master Cloud Admin
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {firebaseUser.email}
                      {lastCloudSyncAt ? ` · Last synced ${formatDateTime(lastCloudSyncAt)}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    id="btn-firebase-manual-backup"
                    type="button"
                    onClick={onManualCloudBackup}
                    disabled={isCloudSyncing}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCloudSyncing ? 'animate-spin' : ''}`} />
                    <span>{isCloudSyncing ? 'Syncing...' : 'Sync Now'}</span>
                  </button>
                  <button
                    id="btn-firebase-signout"
                    type="button"
                    onClick={onSignOutGoogle}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
                    title="Disconnect Google Firebase account"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                <div className="bg-slate-50 rounded-lg py-1.5 px-2 border border-slate-200/70">
                  <div className="text-sm font-black text-slate-900 tabular-nums">
                    {projectsCount}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">Synced Sites</div>
                </div>
                <div className="bg-slate-50 rounded-lg py-1.5 px-2 border border-slate-200/70">
                  <div className="text-sm font-black text-slate-900 tabular-nums">
                    {financePosCount}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">Finance POs</div>
                </div>
                <div className="bg-slate-50 rounded-lg py-1.5 px-2 border border-slate-200/70">
                  <div className="text-sm font-black text-blue-700 tabular-nums">
                    {historyLogs.length}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">History Records</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                    <CloudOff className="w-5 h-5 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900">
                      Connect Google Account to Save All History in Firebase
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      Sign in with Google to enable real-time Firebase Firestore storage for all sites,
                      Finance POs, Wayleave updates, EOT decisions, and full dashboard history logs.
                    </p>
                  </div>
                </div>
                <button
                  id="btn-firebase-signin-drawer"
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={isAuthLoading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{isAuthLoading ? 'Connecting...' : 'Sign In with Google'}</span>
                </button>
              </div>

              {connectError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2.5 text-[11px] text-rose-800 space-y-2">
                  <p className="font-semibold leading-relaxed">{connectError}</p>
                  {unauthorizedDomainHost && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="px-2 py-0.5 rounded bg-white border border-rose-200 font-mono text-[11px] text-rose-900">
                        {unauthorizedDomainHost}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(unauthorizedDomainHost);
                          setCopiedHost(true);
                          setTimeout(() => setCopiedHost(false), 2000);
                        }}
                        className="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-800 text-white text-[10.5px] font-bold cursor-pointer"
                      >
                        {copiedHost ? 'Copied!' : 'Copy Domain'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Filter & Search Bar */}
          {firebaseUser && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search site code, contractor, actor, summary..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">All Actions ({historyLogs.length})</option>
                {Object.entries(ACTION_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredLogs.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 text-xs font-bold transition-colors shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          )}
        </div>

        {/* History Timeline List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {!firebaseUser ? (
            <div className="text-center py-12 px-4 space-y-2">
              <History className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">Firebase History Not Connected Yet</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Click &quot;Sign In with Google&quot; above. All existing sites on this device will
                automatically sync into Firebase Firestore along with every future dashboard change.
              </p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-2">
              <History className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No History Records Match</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Every create, edit, daily field update, Wayleave change, Finance PO action, and EOT
                decision is logged automatically in real time.
              </p>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const meta = ACTION_META[log.actionType] || ACTION_META.PROJECT_UPDATED;
              return (
                <div
                  key={log.id}
                  className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 space-y-2 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.badgeClass}`}
                      >
                        {meta.icon}
                        <span>{meta.label}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600">
                        {log.dashboardLabel}
                      </span>
                      {log.projectCode && (
                        <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                          {log.projectCode}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-medium text-slate-400 tabular-nums shrink-0">
                      {formatDateTime(log.createdAtIso)}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-slate-900 leading-relaxed">
                    {log.summary}
                  </p>

                  {log.details && (
                    <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5 leading-relaxed">
                      {log.details}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span>
                        By <strong className="text-slate-700">{log.actorName}</strong>
                      </span>
                      {log.contractor && (
                        <span>
                          · Contractor: <strong className="text-slate-700">{log.contractor}</strong>
                        </span>
                      )}
                    </div>
                    {log.projectId && onSelectProject && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(log.projectId!);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-bold"
                      >
                        <span>Open Site</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
