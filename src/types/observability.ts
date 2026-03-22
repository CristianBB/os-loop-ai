import type { IsoDateString, UUIDv7 } from './common';
import type { AgentDecision, ExecutionResult } from './runtime';
import type { RuntimeEvent } from './events';
import type { PlannerContext } from './runtime';

export interface RunReplayRecord {
  readonly id: UUIDv7;
  readonly runId: UUIDv7;
  events: RuntimeEvent[];
  createdAt: IsoDateString;
}

export interface RuntimeEventLogRecord {
  readonly id: UUIDv7;
  readonly eventId: UUIDv7;
  readonly runId: UUIDv7;
  type: string;
  timestamp: IsoDateString;
  payload: Record<string, unknown>;
  persistedAt: IsoDateString;
}

export interface StepInspectionRecord {
  readonly id: UUIDv7;
  readonly runId: UUIDv7;
  stepNumber: number;
  decision: AgentDecision;
  result: ExecutionResult;
  plannerContextSnapshot: PlannerContext | null;
  duration: number;
}
