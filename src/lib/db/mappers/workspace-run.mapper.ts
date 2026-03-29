import type { WorkspaceRun } from '@/types/workspace-run';
import type { UserInputRequest } from '@/types/workspace-run';
import type { BridgeJobRef } from '@/types/workspace-run';
import type { WorkspaceRunCheckpoint } from '@/types/workspace-run';
import type { WorkspaceRunEvent } from '@/types/workspace-run';
import type {
  WorkspaceRunRecord,
  UserInputRequestRecord,
  BridgeJobRefRecord,
  WorkspaceRunCheckpointRecord,
  WorkspaceRunEventRecord,
} from '../records/workspace-run-records';

export function toWorkspaceRunRecord(domain: WorkspaceRun): WorkspaceRunRecord {
  return { ...domain };
}

export function fromWorkspaceRunRecord(record: WorkspaceRunRecord): WorkspaceRun {
  return { ...record };
}

export function toUserInputRequestRecord(domain: UserInputRequest): UserInputRequestRecord {
  return { ...domain };
}

export function fromUserInputRequestRecord(record: UserInputRequestRecord): UserInputRequest {
  return { ...record };
}

export function toBridgeJobRefRecord(domain: BridgeJobRef): BridgeJobRefRecord {
  return { ...domain };
}

export function fromBridgeJobRefRecord(record: BridgeJobRefRecord): BridgeJobRef {
  return { ...record };
}

export function toWorkspaceRunCheckpointRecord(domain: WorkspaceRunCheckpoint): WorkspaceRunCheckpointRecord {
  return { ...domain };
}

export function fromWorkspaceRunCheckpointRecord(record: WorkspaceRunCheckpointRecord): WorkspaceRunCheckpoint {
  return { ...record };
}

export function toWorkspaceRunEventRecord(domain: WorkspaceRunEvent): WorkspaceRunEventRecord {
  return { ...domain };
}

export function fromWorkspaceRunEventRecord(record: WorkspaceRunEventRecord): WorkspaceRunEvent {
  return { ...record };
}
