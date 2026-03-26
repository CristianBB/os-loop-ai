/**
 * Scheduler route contracts.
 */

// --- Task ---

export interface BridgeSchedulerTask {
  readonly id: string;
  readonly schedule: string;
  readonly enabled: boolean;
  readonly lastRunAt: string | null;
  readonly nextRunAt: string | null;
  readonly metadata: Record<string, unknown>;
}

// --- GET /api/v1/scheduler/tasks ---

export interface BridgeSchedulerTaskListResponse {
  readonly tasks: readonly BridgeSchedulerTask[];
}

// --- POST /api/v1/scheduler/tasks ---

export interface BridgeSchedulerTaskCreateRequest {
  readonly id: string;
  readonly schedule: string;
  readonly enabled: boolean;
  readonly metadata: Record<string, unknown>;
}

// --- GET /api/v1/scheduler/tasks/:taskId ---
// Response is a single BridgeSchedulerTask

// --- PATCH /api/v1/scheduler/tasks/:taskId ---

export interface BridgeSchedulerTaskUpdateRequest {
  readonly schedule?: string;
  readonly enabled?: boolean;
  readonly metadata?: Record<string, unknown>;
}

// --- DELETE /api/v1/scheduler/tasks/:taskId ---
// Returns 204 or acknowledgement
