import type { IsoDateString, UUIDv7 } from './common';
import type { AgentDocumentType } from './agent';

export interface AgentChangeLog {
  readonly id: UUIDv7;
  readonly runId: UUIDv7 | null;
  readonly documentType: AgentDocumentType;
  readonly documentId: UUIDv7;
  initiatedBy: 'agent' | 'user';
  previousSnapshot: Record<string, unknown>;
  newSnapshot: Record<string, unknown>;
  patch: Record<string, unknown>;
  previousVersion: number;
  newVersion: number;
  createdAt: IsoDateString;
}
