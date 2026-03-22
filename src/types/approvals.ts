import type { IsoDateString, UUIDv7 } from './common';

export type ApprovalResolver = 'user' | 'timeout' | 'policy';

export interface ApprovalRequest {
  readonly id: UUIDv7;
  readonly runId: UUIDv7;
  action: string;
  reason: string;
  options: string[];
  requestedAt: IsoDateString;
}

export interface ApprovalDecisionRecord {
  readonly id: UUIDv7;
  readonly requestId: UUIDv7;
  decision: string;
  resolvedBy: ApprovalResolver;
  resolvedAt: IsoDateString;
}
