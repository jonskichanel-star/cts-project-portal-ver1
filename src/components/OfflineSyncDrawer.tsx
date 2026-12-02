import React from 'react';
import { QueuedOfflineAction } from '../types';
import { 
  X, 
  Wifi, 
  WifiOff, 
  RefreshCw, 
  Clock, 
  CheckCircle2, 
  HardHat, 
  Database, 
  ArrowUpCircle,
  FileText
} from 'lucide-react';
import { getSyncLogs } from '../utils/storage';

interface OfflineSyncDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isOnline: boolean;
  isSimulatingOffline: boolean;
  onToggleSimulateOffline: () => void;
  offlineQueue: QueuedOfflineAction[];
  onManualSync: () => void;
  isSyncing: boolean;
}

export const OfflineSyncDrawer: React.FC<OfflineSyncDrawerProps> = ({
  isOpen,
  onClose,
  isOnline,
  isSimulatingOffline,
  onToggleSimulateOffline,
  offlineQueue,
  onManualSync,
  isSyncing
}) => {
  if (!isOpen) return null;

  const syncLogs = getSyncLogs();

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#0B1424]/70 backdrop-blur-md flex justify-end">
      <div className="w-full max-w-md bg-white text-slate-900 h-full shadow-2xl flex flex-col border-l border-white/20">
        
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-white/15 bg-[#0F1B2D]/95 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
              isOnline
                ? 'bg-[#14B8A6]/18 border-[#14B8A6]/35 text-[#2DD4BF]'
                : 'bg-amber-400/18 border-amber-400/35 text-amber-300'
            }`}>
              {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-white">
                Offline Access &amp; Auto-Sync Engine
              </h2>
              <p className="text-xs text-white/65">
                Remote site offline cache with automatic synchronization
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
          
          {/* Connection State Card */}
          <div className={`p-4 rounded-xl border ${
            isOnline 
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900' 
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500 animate-ping'}`} />
                <h3 className="font-bold text-sm">
                  {isOnline ? 'Active Cloud Connection (Online)' : 'Remote Site Offline Mode Active'}
                </h3>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/70 font-semibold">
                {isOnline ? 'Live' : 'Local Cache'}
              </span>
            </div>
            <p className="text-[11px] opacity-90 leading-relaxed">
              {isOnline 
                ? 'All field updates and site audit photos are synchronized live to the telecommunication project management repository.'
                : 'Technicians can continue logging digging, pole erection, cable, and splicing progress. Updates are stored in encrypted browser storage and will auto-sync when back online.'}
            </p>

            {/* Offline Simulation Button */}
            <div className="mt-3 pt-3 border-t border-black/10 flex items-center justify-between">
              <span className="text-[11px] font-medium">Test Offline Experience:</span>
              <button
                id="btn-drawer-toggle-offline"
                onClick={onToggleSimulateOffline}
                className={`px-3 py-1 rounded-md text-xs font-bold transition-all shadow-xs ${
                  isSimulatingOffline 
                    ? 'bg-amber-600 text-white hover:bg-amber-700' 
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {isSimulatingOffline ? 'Disable Simulation (Go Online)' : 'Simulate Remote Offline'}
              </button>
            </div>
          </div>

          {/* Pending Sync Queue Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-600" />
                <span>Queued Offline Actions ({offlineQueue.length})</span>
              </h3>

              {offlineQueue.length > 0 && isOnline && (
                <button
                  onClick={onManualSync}
                  disabled={isSyncing}
                  className="px-2.5 py-1 rounded-md bg-blue-600 text-white font-bold flex items-center gap-1 hover:bg-blue-700"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Sync Queue Now</span>
                </button>
              )}
            </div>

            {offlineQueue.length === 0 ? (
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center text-slate-500">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5" />
                <p className="font-semibold text-slate-700">Offline Queue Empty</p>
                <p className="text-[11px] mt-0.5">All contractor field changes are synchronized.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {offlineQueue.map((item, idx) => (
                  <div key={item.id || idx} className="p-3 bg-white rounded-xl border border-slate-200 space-y-1 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100">
                        {item.type}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <p className="font-semibold text-slate-800 text-xs">
                      {item.payload?.stage || 'Field update'}
                      {item.payload?.newPercentage !== undefined && ` -> ${item.payload.newPercentage}%`}
                    </p>

                    {item.payload?.updateLog?.notes && (
                      <p className="text-[11px] text-slate-500 line-clamp-1 italic">
                        "{item.payload.updateLog.notes}"
                      </p>
                    )}

                    {item.payload?.updateLog?.photos?.length > 0 && (
                      <div className="text-[10px] text-indigo-600 font-medium">
                        + {item.payload.updateLog.photos.length} photo(s) pending upload
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sync History Audit Logs */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span>Recent Auto-Sync Activity</span>
            </h3>

            {syncLogs.length === 0 ? (
              <p className="text-slate-400 italic text-[11px]">No sync events recorded yet this session.</p>
            ) : (
              <div className="space-y-1.5">
                {syncLogs.map((log, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-800">{log.message}</p>
                      <p className="text-[10px] text-slate-400">
                        {new Date(log.timestamp).toLocaleString()}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                      {log.count} synced
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Auto-sync triggered on network reconnect
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-300"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
