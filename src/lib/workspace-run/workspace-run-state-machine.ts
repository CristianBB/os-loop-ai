import type { WorkspaceRunStatus } from '@/types/workspace-run';

export const TERMINAL_STATUSES: ReadonlySet<WorkspaceRunStatus> = new Set([
  'completed',
  'failed',
  'cancelled',
]);

export const ACTIVE_STATUSES: ReadonlySet<WorkspaceRunStatus> = new Set([
  'queued',
  'running',
  'waiting_user_input',
  'waiting_approval',
  'waiting_bridge_job',
  'paused',
  'recovering',
]);

const TRANSITION_MAP: ReadonlyMap<WorkspaceRunStatus, ReadonlySet<WorkspaceRunStatus>> = new Map([
  ['queued', new Set<WorkspaceRunStatus>(['running', 'cancelled', 'failed'])],
  ['running', new Set<WorkspaceRunStatus>([
    'waiting_user_input', 'waiting_approval', 'waiting_bridge_job',
    'paused', 'completed', 'failed', 'cancelled', 'recovering',
  ])],
  ['waiting_user_input', new Set<WorkspaceRunStatus>(['running', 'cancelled', 'failed', 'recovering'])],
  ['waiting_approval', new Set<WorkspaceRunStatus>(['running', 'cancelled', 'failed', 'recovering'])],
  ['waiting_bridge_job', new Set<WorkspaceRunStatus>(['running', 'cancelled', 'failed', 'recovering'])],
  ['paused', new Set<WorkspaceRunStatus>(['running', 'cancelled', 'failed', 'recovering'])],
  ['recovering', new Set<WorkspaceRunStatus>(['running', 'failed', 'cancelled'])],
  ['completed', new Set<WorkspaceRunStatus>()],
  ['failed', new Set<WorkspaceRunStatus>()],
  ['cancelled', new Set<WorkspaceRunStatus>()],
]);

export function isTerminalStatus(status: WorkspaceRunStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

export function isActiveStatus(status: WorkspaceRunStatus): boolean {
  return ACTIVE_STATUSES.has(status);
}

export function isValidTransition(from: WorkspaceRunStatus, to: WorkspaceRunStatus): boolean {
  if (from === to) return false;
  const allowed = TRANSITION_MAP.get(from);
  return allowed !== undefined && allowed.has(to);
}
