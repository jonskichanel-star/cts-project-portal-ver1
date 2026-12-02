import React from 'react';
import { WorkStageAlert, TelecomProject } from '../types';
import { 
  X, 
  AlertTriangle, 
  ShieldAlert, 
  Calendar, 
  MapPin, 
  ArrowRight,
  CheckCircle2,
  Clock,
  Layers
} from 'lucide-react';

interface AlertsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: WorkStageAlert[];
  onSelectProject: (projectId: string) => void;
}

export const AlertsDrawer: React.FC<AlertsDrawerProps> = ({
  isOpen,
  onClose,
  alerts,
  onSelectProject
}) => {
  if (!isOpen) return null;

  const criticalAlerts = alerts.filter(a => a.severity === 'critical');
  const majorAlerts = alerts.filter(a => a.severity === 'warning');

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#0B1424]/70 backdrop-blur-md flex justify-end">
      <div className="w-full max-w-md bg-white text-slate-900 h-full shadow-2xl flex flex-col border-l border-white/20">
        
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-white/15 bg-[#0F1B2D]/95 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-rose-500/20 border border-rose-400/35 text-rose-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-white">
                CTS RFS Target Alerts
              </h2>
              <p className="text-xs text-white/65">
                Major (≤30d RFS) · Critical (≤14d / Past RFS)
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

        {/* Summary Threshold Strip */}
        <div className="px-4 py-2.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
            <span className="w-2 h-2 rounded-full bg-rose-600" />
            <span>CRITICAL (≤14d RFS / Past RFS): {criticalAlerts.length}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span>MAJOR (≤30d RFS Target): {majorAlerts.length}</span>
          </span>
        </div>

        {/* Alerts Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          
          {alerts.length === 0 ? (
            <div className="text-center py-16 px-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">All CTS RFS Targets On Track</h3>
              <p className="text-slate-500 mt-1">
                No sites are within 30 days (MAJOR) or 14 days (CRITICAL) of CTS RFS Target.
              </p>
            </div>
          ) : (
            <>
              {/* CRITICAL Alerts Section (14 Days before RFS Date / Past RFS) */}
              {criticalAlerts.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-rose-700 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>CRITICAL — ≤14 Days to RFS / Past RFS ({criticalAlerts.length})</span>
                    </span>
                  </div>

                  {criticalAlerts.map((alert) => {
                    const isPastDue = alert.daysLateOrRemaining < 0;
                    const isToday = alert.daysLateOrRemaining === 0;
                    const badgeCountdown = isPastDue
                      ? `${Math.abs(alert.daysLateOrRemaining)}d overdue`
                      : isToday
                      ? 'RFS Today'
                      : `${alert.daysLateOrRemaining}d to RFS`;

                    return (
                      <div 
                        key={alert.id}
                        className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/70 space-y-2 shadow-xs hover:border-rose-300 transition-all"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-600 text-white tracking-wider">
                                {alert.alertLabel || 'CRITICAL'}
                              </span>
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-200 text-rose-900">
                                {alert.projectCode}
                              </span>
                            </div>
                            <h4 className="font-bold text-slate-900 text-xs mt-1">
                              {alert.projectName}
                            </h4>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-700 text-white whitespace-nowrap">
                            {badgeCountdown}
                          </span>
                        </div>

                        <div className="p-2 rounded-lg bg-white/85 border border-rose-100 space-y-1">
                          <div className="flex items-center justify-between font-semibold text-slate-800">
                            <span>{alert.alertType === 'rfs_target' ? 'CTS RFS Date' : `Stage: ${alert.stage}`}</span>
                            <span className="text-rose-600">{alert.percentage}% done</span>
                          </div>
                          <p className="text-slate-600 text-[11px]">
                            {alert.message}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-slate-500 flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            <span>{alert.region}</span>
                          </span>
                          
                          <button
                            onClick={() => {
                              onSelectProject(alert.projectId);
                              onClose();
                            }}
                            className="text-rose-700 hover:text-rose-900 font-bold flex items-center gap-1 text-[11px]"
                          >
                            <span>Inspect Site</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* MAJOR Alerts Section (30 Days before RFS Target / Approaching) */}
              {majorAlerts.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <span className="font-bold text-amber-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>MAJOR — 30 Days Before RFS Target ({majorAlerts.length})</span>
                  </span>

                  {majorAlerts.map((alert) => (
                    <div 
                      key={alert.id}
                      className="p-3.5 rounded-xl border border-amber-300 bg-amber-50/70 space-y-2 shadow-xs hover:border-amber-400 transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-600 text-white tracking-wider">
                              {alert.alertLabel || 'MAJOR'}
                            </span>
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-950">
                              {alert.projectCode}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-900 text-xs mt-1">
                            {alert.projectName}
                          </h4>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-600 text-white whitespace-nowrap">
                          Due in {alert.daysLateOrRemaining === 0 ? 'today' : `${alert.daysLateOrRemaining}d`}
                        </span>
                      </div>

                      <div className="p-2 rounded-lg bg-white/85 border border-amber-100 space-y-1">
                        <div className="flex items-center justify-between font-semibold text-slate-800">
                          <span>{alert.alertType === 'rfs_target' ? 'CTS RFS Target' : `Stage: ${alert.stage}`}</span>
                          <span className="text-amber-700">{alert.percentage}% done</span>
                        </div>
                        <p className="text-slate-700 text-[11px]">
                          {alert.message}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-slate-500 flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          <span>{alert.region}</span>
                        </span>
                        
                        <button
                          onClick={() => {
                            onSelectProject(alert.projectId);
                            onClose();
                          }}
                          className="text-amber-800 hover:text-amber-950 font-bold flex items-center gap-1 text-[11px]"
                        >
                          <span>Review Site</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-slate-500 text-xs">
            RFS Alerts: 30d MAJOR • 14d CRITICAL
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-300 transition-colors"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
