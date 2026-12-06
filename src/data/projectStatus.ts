import { ProjectStatusChoice } from '../types';

export const PROJECT_STATUS_OPTIONS: ProjectStatusChoice[] = [
  '1_Wayleave Application',
  '2_Pending Start Work',
  '3_Work In Progress',
  '4_Last Pole',
  '5_Completed Splicing',
  '6_Integrated',
  '7_Handover to Operation',
  '8_Project Closed',
  '10_On Hold / KIV'
];

export const CONTRACTOR_PROJECT_STATUS_OPTIONS: ProjectStatusChoice[] = [
  '1_Wayleave Application',
  '2_Pending Start Work',
  '3_Work In Progress',
  '4_Last Pole',
  '5_Completed Splicing',
  '6_Integrated'
];

export interface ProjectStatusMeta {
  code: string;
  title: string;
  badgeClass: string;
  dotClass: string;
  description: string;
}

export const PROJECT_STATUS_METAS: Record<ProjectStatusChoice, ProjectStatusMeta> = {
  '1_Wayleave Application': {
    code: '1',
    title: 'Wayleave Application',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
    description: 'Permit & local authority statutory approval submission'
  },
  '2_Pending Start Work': {
    code: '2',
    title: 'Pending Start Work',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-300',
    dotClass: 'bg-orange-500',
    description: 'Site mobilized, awaiting mobilization kickoff'
  },
  '3_Work In Progress': {
    code: '3',
    title: 'Work In Progress',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-300',
    dotClass: 'bg-blue-500',
    description: 'Civil and fiber optic installation actively underway'
  },
  '4_Last Pole': {
    code: '4',
    title: 'Last Pole',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-300',
    dotClass: 'bg-indigo-500',
    description: 'Final pole erected, route infrastructure structurally completed'
  },
  '5_Completed Splicing': {
    code: '5',
    title: 'Completed Splicing',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-300',
    dotClass: 'bg-purple-500',
    description: 'Joint enclosures spliced, ready for optical testing'
  },
  '6_Integrated': {
    code: '6',
    title: 'Integrated',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-300',
    dotClass: 'bg-teal-500',
    description: 'End-to-end link integrated into telecommunication network'
  },
  '7_Handover to Operation': {
    code: '7',
    title: 'Handover to Operation',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    dotClass: 'bg-emerald-500',
    description: 'As-built and acceptance documents submitted to NOC/O&M'
  },
  '8_Project Closed': {
    code: '8',
    title: 'Project Closed',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    dotClass: 'bg-slate-500',
    description: 'Final invoice acknowledged, project lifecycle completed'
  },
  '10_On Hold / KIV': {
    code: '10',
    title: 'On Hold / KIV',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-300',
    dotClass: 'bg-rose-500',
    description: 'Project temporarily paused or kept in view pending clearance or decision'
  }
};

export const getProjectStatusMeta = (status?: string): ProjectStatusMeta => {
  if (status && status in PROJECT_STATUS_METAS) {
    return PROJECT_STATUS_METAS[status as ProjectStatusChoice];
  }
  return {
    code: '-',
    title: status || 'Not Specified',
    badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
    description: ''
  };
};
