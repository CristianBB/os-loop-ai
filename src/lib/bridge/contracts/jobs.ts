/**
 * Bridge job contract types.
 *
 * These types mirror the exact JSON shapes returned by the bridge's
 * GET /api/v1/system/jobs and GET /api/v1/system/jobs/:jobId routes.
 */

export type BridgeJobKind = 'install' | 'command' | 'tool_run';

export type BridgeJobStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'terminated'
  | 'recovering'
  | 'unknown';

export interface BridgeJobSummaryInfo {
  readonly command: string;
  readonly toolId: string | null;
}

export interface BridgeJobSummary {
  readonly jobId: string;
  readonly requestId: string;
  readonly kind: BridgeJobKind;
  readonly status: BridgeJobStatus;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly queuedAt?: string | null;
  readonly summary: BridgeJobSummaryInfo;
}

export interface BridgeJobDetail extends BridgeJobSummary {
  readonly finishedAt: string | null;
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly failureReason: string | null;
  readonly recoveryHint: string | null;
  readonly partialOutput: boolean;
}

export interface BridgeJobListResponse {
  readonly jobs: BridgeJobSummary[];
  readonly activeJobs: number;
  readonly maxConcurrentJobs: number;
}
