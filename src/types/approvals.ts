import type { IsoDateString, UUIDv7 } from './common';

export type ApprovalResolver = 'user' | 'timeout' | 'policy';

export type ApprovalStatus = 'pending' | 'approved' | 'denied' | 'cancelled' | 'consumed' | 'resume_failed';

export interface ApprovalRequest {
  readonly id: UUIDv7;
  readonly runId: UUIDv7;
  readonly sessionId: UUIDv7;
  action: string;
  reason: string;
  options: string[];
  status: ApprovalStatus;
  gatedAction: Record<string, unknown> | null;
  requestedAt: IsoDateString;
}

export interface ApprovalDecisionRecord {
  readonly id: UUIDv7;
  readonly requestId: UUIDv7;
  decision: string;
  resolvedBy: ApprovalResolver;
  resolvedAt: IsoDateString;
}
