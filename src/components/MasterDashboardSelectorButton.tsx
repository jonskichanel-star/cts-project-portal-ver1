import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ChevronDown,
  ShieldCheck,
  Network,
  FileCheck2,
  Landmark,
  Briefcase,
  HardHat,
  Check,
  X,
  Crown
} from 'lucide-react';
import {
  DashboardRole,
  getContractorFromRole,
  makeContractorOrgRole
} from './Navbar';
import { getContractorTheme } from '../data/contractors';

interface MasterDashboardSelectorButtonProps {
  activeRole: DashboardRole;
  onSelectRole: (role: DashboardRole) => void;
  contractors: string[];
  contractorSiteCounts: Record<string, number>;
  totalProjectsCount: number;
  variant?: 'banner' | 'oversight';
  buttonLabel?: string;
}

export const MasterDashboardSelectorButton: React.FC<MasterDashboardSelectorButtonProps> = ({
  activeRole,
  onSelectRole,
  contractors,
  contractorSiteCounts,
  totalProjectsCount,
  variant = 'banner',
  buttonLabel = 'View Other Dashboard'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeContractorOrg = getContractorFromRole(activeRole);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const coreDashboards: Array<{
    role: DashboardRole;
    label: string;
    subtitle: string;
    count?: number;
    icon: React.ReactNode;
  }> = [
    {
      role: 'cts-admin',
      label: 'CTS Project Dashboard (Master)',
      subtitle: 'Master control · View & edit all dashboards',
      count: totalProjectsCount,
      icon: <ShieldCheck className="w-4 h-4 text-[#14B8A6] shrink-0" />
    },
    {
      role: 'cts-network-admin',
      label: 'CTS Project Dashboard (Network)',
      subtitle: 'Network site monitoring, KPIs & slide deck',
      count: totalProjectsCount,
      icon: <Network className="w-4 h-4 text-[#14B8A6] shrink-0" />
    },
    {
      role: 'wayleave-admin',
      label: 'Wayleave Monitor Dashboard',
      subtitle: 'Authority permits & corridor clearance',
      count: totalProjectsCount,
      icon: <FileCheck2 className="w-4 h-4 text-[#14B8A6] shrink-0" />
    },
    {
      role: 'finance-admin',
      label: 'Finance Dept Dashboard',
      subtitle: 'New PO uploads, VO values & billing',
      count: totalProjectsCount,
      icon: <Landmark className="w-4 h-4 text-[#14B8A6] shrink-0" />
    },
    {
      role: 'management-admin',
      label: 'Management Executive Dashboard',
      subtitle: 'Executive KPIs, RFS & contractor scorecard',
      count: totalProjectsCount,
      icon: <Briefcase className="w-4 h-4 text-[#14B8A6] shrink-0" />
    }
  ];

  const handleChoose = (role: DashboardRole) => {
    setIsOpen(false);
    onSelectRole(role);
  };

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        id={variant === 'banner' ? 'btn-master-select-dashboard' : 'btn-oversight-select-dashboard'}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className={
          variant === 'banner'
            ? 'h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/16 text-white border border-white/20 text-xs font-medium transition-colors duration-150 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer'
            : 'h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-white border border-white/20 font-medium text-[11px] inline-flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap cursor-pointer'
        }
      >
        <LayoutDashboard
          className={variant === 'banner' ? 'w-4 h-4 text-[#14B8A6]' : 'w-3.5 h-3.5 text-amber-400'}
        />
        <span>{buttonLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-white/70 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="glass-dropdown absolute right-0 mt-2 w-[340px] sm:w-[400px] text-white z-50 overflow-hidden"
        >
          {/* Popover Header */}
          <div className="px-4 py-3 border-b border-white/12 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white tracking-tight truncate">
                  Select Dashboard
                </p>
                <p className="text-[11px] text-white/65 truncate">
                  Master Admin full access across all CTS portals
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg hover:bg-white/10 text-white/65 hover:text-white transition-colors shrink-0 cursor-pointer"
              aria-label="Close dashboard selector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-h-[70vh] overflow-y-auto p-3 space-y-3">
            {/* Core Dashboards */}
            <div>
              <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">
                Core Dashboards
              </div>
              <div className="space-y-1">
                {coreDashboards.map((item) => {
                  const isActive = activeRole === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => handleChoose(item.role)}
                      className={`w-full text-left px-3 py-2 rounded-xl border transition-all duration-150 flex items-center justify-between gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-[#14B8A6]/18 border-[#14B8A6]/50 text-white'
                          : 'bg-transparent border-transparent hover:bg-white/8 text-white/85'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white/8 border border-white/10 flex items-center justify-center shrink-0">
                          {item.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-white/60 truncate">{item.subtitle}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {typeof item.count === 'number' && (
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/80 text-[11px] font-medium tabular-nums">
                            {item.count}
                          </span>
                        )}
                        {isActive && <Check className="w-3.5 h-3.5 text-[#14B8A6]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Contractor Portals */}
            {contractors.length > 0 && (
              <div className="pt-2.5 border-t border-white/12">
                <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">
                  Contractor Portals ({contractors.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {contractors.map((org) => {
                    const isOrgActive = activeContractorOrg === org;
                    const orgTheme = getContractorTheme(org);
                    const siteCount = contractorSiteCounts[org] ?? 0;
                    return (
                      <button
                        key={org}
                        type="button"
                        onClick={() => handleChoose(makeContractorOrgRole(org))}
                        className={`text-left px-2.5 py-2 rounded-xl border transition-all duration-150 flex items-center justify-between gap-2 cursor-pointer ${
                          isOrgActive
                            ? `${orgTheme.navActiveClass} font-semibold`
                            : 'bg-white/5 border-white/10 hover:bg-white/12 text-white/85'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${orgTheme.dotClass}`}
                          />
                          <span className="text-xs truncate">{org}</span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-white/80 text-[10px] font-semibold tabular-nums shrink-0">
                          {siteCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
