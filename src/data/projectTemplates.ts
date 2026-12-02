import { ProjectType, ProjectStatusChoice } from '../types';

export interface ProjectTemplate {
  id: string;
  name: string;
  shortLabel: string;
  badge: string;
  projectType: ProjectType;
  projectStatus: ProjectStatusChoice;
  region: string;
  clientOperator: string;
  contractor: string;
  leadTechnician: string;
  poValue: string;
  description: string;
  siteAddress: string;
  coordinates: { lat: number; lng: number };
  startCoordinates: { lat: number; lng: number };
  endCoordinates: { lat: number; lng: number };
  durationDays: number;
  milestones: {
    holeTarget: number;
    poleTarget: number;
    poleAccessoriesTarget: number;
    cableTarget: number;
    splicingTarget: number;
  };
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [];
