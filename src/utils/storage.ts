import { TelecomProject, QueuedOfflineAction, DailyUpdateLog, SitePhoto, MilestoneStage, FinanceUploadedPo, SavedContractorWorker } from '../types';
import { recalculateProjectMetrics } from './alertEngine';

export const PROJECTS_STORAGE_KEY = 'cts_project_management_data_v1';
export const FINANCE_POS_STORAGE_KEY = 'cts_finance_uploaded_pos_v1';
export const SAVED_WORKERS_STORAGE_KEY = 'cts_contractor_saved_workers_v1';
const PRODUCTION_CLEAN_RESET_FLAG_KEY = 'cts_production_clean_reset_20261201_v1';
const CUSTOM_CONTRACTORS_KEY = 'cts_custom_contractors_v1';
const CUSTOM_PROJECT_TYPES_KEY = 'cts_custom_project_types_v1';
const LEGACY_STORAGE_KEY = 'telecom_projects_data_v2_sabah';
export const OFFLINE_QUEUE_STORAGE_KEY = 'telecom_offline_queue_v1';
const SIMULATE_OFFLINE_KEY = 'telecom_simulate_offline_v1';
const SYNC_LOGS_KEY = 'telecom_sync_logs_v1';
export const LIVE_SYNC_CHANNEL_NAME = 'cts_dashboard_live_sync_v1';

const STORAGE_KEY = PROJECTS_STORAGE_KEY;
const OFFLINE_QUEUE_KEY = OFFLINE_QUEUE_STORAGE_KEY;

function ensureCleanProductionStorage(): void {
  try {
    if (localStorage.getItem(PRODUCTION_CLEAN_RESET_FLAG_KEY) !== 'true') {
      localStorage.removeItem(PROJECTS_STORAGE_KEY);
      localStorage.removeItem(FINANCE_POS_STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
      localStorage.removeItem(SYNC_LOGS_KEY);
      localStorage.removeItem(CUSTOM_CONTRACTORS_KEY);
      localStorage.removeItem(CUSTOM_PROJECT_TYPES_KEY);
      localStorage.setItem(PRODUCTION_CLEAN_RESET_FLAG_KEY, 'true');
    }
  } catch {
    // ignore storage access errors
  }
}

export function broadcastDashboardSync(source: 'projects' | 'financePos' | 'offlineQueue' | 'reset'): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(LIVE_SYNC_CHANNEL_NAME);
      channel.postMessage({ source, timestamp: Date.now() });
      channel.close();
    }
  } catch {
    // ignore BroadcastChannel unsupported environments
  }
}

export function getSimulateOffline(): boolean {
  try {
    return localStorage.getItem(SIMULATE_OFFLINE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSimulateOffline(simulate: boolean): void {
  try {
    localStorage.setItem(SIMULATE_OFFLINE_KEY, simulate ? 'true' : 'false');
  } catch (e) {
    console.error('Failed to set simulate offline', e);
  }
}

export function isCurrentlyOnline(): boolean {
  if (getSimulateOffline()) {
    return false;
  }
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export function loadProjects(): TelecomProject[] {
  try {
    ensureCleanProductionStorage();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: TelecomProject[] = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map(p => recalculateProjectMetrics(p));
  } catch (e) {
    console.warn('Error reading projects from localStorage, returning empty list', e);
    return [];
  }
}

export function saveProjects(projects: TelecomProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    broadcastDashboardSync('projects');
  } catch (e) {
    console.error('Failed to save projects to localStorage', e);
  }
}

export function loadFinancePos(): FinanceUploadedPo[] {
  try {
    ensureCleanProductionStorage();
    const raw = localStorage.getItem(FINANCE_POS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn('Failed to load finance POs from localStorage', e);
    return [];
  }
}

export function saveFinancePos(pos: FinanceUploadedPo[]): boolean {
  try {
    localStorage.setItem(FINANCE_POS_STORAGE_KEY, JSON.stringify(pos));
    broadcastDashboardSync('financePos');
    return true;
  } catch (e) {
    console.error('Failed to save finance POs to localStorage', e);
    return false;
  }
}

export function clearFinancePos(): void {
  try {
    localStorage.removeItem(FINANCE_POS_STORAGE_KEY);
    localStorage.setItem(FINANCE_POS_STORAGE_KEY, JSON.stringify([]));
    broadcastDashboardSync('financePos');
  } catch (e) {
    console.error('Failed to clear finance POs from localStorage', e);
  }
}

export function loadSavedContractorWorkers(): SavedContractorWorker[] {
  try {
    const raw = localStorage.getItem(SAVED_WORKERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn('Failed to load saved contractor workers from localStorage', e);
    return [];
  }
}

export function saveSavedContractorWorkers(workers: SavedContractorWorker[]): void {
  try {
    localStorage.setItem(SAVED_WORKERS_STORAGE_KEY, JSON.stringify(workers));
  } catch (e) {
    console.error('Failed to save contractor workers to localStorage', e);
  }
}

export function getOfflineQueue(): QueuedOfflineAction[] {
  try {
    ensureCleanProductionStorage();
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: QueuedOfflineAction[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    broadcastDashboardSync('offlineQueue');
  } catch (e) {
    console.error('Failed to save offline queue', e);
  }
}

export function addToOfflineQueue(action: QueuedOfflineAction): void {
  const current = getOfflineQueue();
  current.push(action);
  saveOfflineQueue(current);
}

export function getSyncLogs(): Array<{ timestamp: string; count: number; message: string }> {
  try {
    ensureCleanProductionStorage();
    const raw = localStorage.getItem(SYNC_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addSyncLog(message: string, count: number): void {
  try {
    const logs = getSyncLogs();
    logs.unshift({
      timestamp: new Date().toISOString(),
      count,
      message
    });
    localStorage.setItem(SYNC_LOGS_KEY, JSON.stringify(logs.slice(0, 30)));
  } catch (e) {
    console.error('Failed to add sync log', e);
  }
}

/**
 * Reconciles and applies all pending offline queue items into the active project state.
 */
export function processOfflineSync(
  projects: TelecomProject[],
  onSuccess?: (syncedCount: number) => void
): { updatedProjects: TelecomProject[]; syncedCount: number } {
  const queue = getOfflineQueue();
  if (queue.length === 0) {
    return { updatedProjects: projects, syncedCount: 0 };
  }

  let updatedList = [...projects];

  queue.forEach((action) => {
    const projectIndex = updatedList.findIndex(p => p.id === action.projectId);
    if (projectIndex === -1) return;

    const project = { ...updatedList[projectIndex] };

    if (action.type === 'DAILY_UPDATE') {
      const updateData = action.payload as {
        updateLog: DailyUpdateLog;
        stage: MilestoneStage;
        newPercentage: number;
        newCompletedQuantity?: number;
        updatedProjectStatus?: TelecomProject['projectStatus'];
      };

      if (updateData.updatedProjectStatus) {
        project.projectStatus = updateData.updatedProjectStatus;
      } else if (updateData.updateLog?.projectStatus) {
        project.projectStatus = updateData.updateLog.projectStatus;
      }

      // Mark update as synced
      const syncedLog: DailyUpdateLog = {
        ...updateData.updateLog,
        isSynced: true,
        photos: updateData.updateLog.photos.map(photo => ({
          ...photo,
          offlineQueued: false
        }))
      };

      // Add to recent updates
      project.recentUpdates = [syncedLog, ...project.recentUpdates];

      // Add any photos to the project photo gallery
      if (syncedLog.photos.length > 0) {
        project.photos = [...syncedLog.photos, ...project.photos];
      }

      // Update milestone stage progress
      const targetMilestone = { ...project.milestones[updateData.stage] };
      targetMilestone.percentage = Math.min(100, Math.max(0, updateData.newPercentage));
      if (updateData.newCompletedQuantity !== undefined) {
        targetMilestone.completedQuantity = updateData.newCompletedQuantity;
      }
      if (targetMilestone.percentage >= 100) {
        targetMilestone.actualCompletionDate = new Date().toISOString().split('T')[0];
        targetMilestone.status = 'completed';
      }

      project.milestones = {
        ...project.milestones,
        [updateData.stage]: targetMilestone
      };

      project.lastSyncAt = new Date().toISOString();
      updatedList[projectIndex] = recalculateProjectMetrics(project);
    } 
    else if (action.type === 'PHOTO_UPLOAD') {
      const photo = action.payload as SitePhoto;
      const syncedPhoto = { ...photo, offlineQueued: false };
      project.photos = [syncedPhoto, ...project.photos];
      project.lastSyncAt = new Date().toISOString();
      updatedList[projectIndex] = project;
    }
    else if (action.type === 'EDIT_STAGE_DEADLINE') {
      const { stage, deadline } = action.payload;
      if (project.milestones[stage]) {
        project.milestones = {
          ...project.milestones,
          [stage]: {
            ...project.milestones[stage],
            targetDeadline: deadline
          }
        };
        updatedList[projectIndex] = recalculateProjectMetrics(project);
      }
    }
    else if (action.type === 'CREATE_PROJECT') {
      const newProj = { ...(action.payload as TelecomProject), lastSyncAt: new Date().toISOString() };
      if (projectIndex === -1) {
        updatedList.unshift(recalculateProjectMetrics(newProj));
      } else {
        project.lastSyncAt = new Date().toISOString();
        updatedList[projectIndex] = recalculateProjectMetrics(project);
      }
    }
    else if (action.type === 'UPDATE_PROJECT') {
      const editedProj = { ...(action.payload as TelecomProject), lastSyncAt: new Date().toISOString() };
      updatedList[projectIndex] = recalculateProjectMetrics(editedProj);
    }
  });

  const syncedCount = queue.length;
  // Clear offline queue
  saveOfflineQueue([]);
  saveProjects(updatedList);
  addSyncLog(`Auto-synced ${syncedCount} queued field updates to central server.`, syncedCount);

  if (onSuccess) {
    onSuccess(syncedCount);
  }

  return { updatedProjects: updatedList, syncedCount };
}

/**
 * Clear all projects and reset workspace to empty state
 */
export function resetDataToDefaults(): TelecomProject[] {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(FINANCE_POS_STORAGE_KEY);
  localStorage.removeItem(LEGACY_STORAGE_KEY);
  localStorage.removeItem(OFFLINE_QUEUE_KEY);
  localStorage.removeItem(SYNC_LOGS_KEY);
  localStorage.removeItem(CUSTOM_CONTRACTORS_KEY);
  localStorage.removeItem(CUSTOM_PROJECT_TYPES_KEY);
  localStorage.setItem(PRODUCTION_CLEAN_RESET_FLAG_KEY, 'true');
  const fresh: TelecomProject[] = [];
  saveProjects(fresh);
  saveFinancePos([]);
  broadcastDashboardSync('reset');
  return fresh;
}
