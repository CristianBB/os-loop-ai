import type { UUIDv7 } from '@/types';
import type { WorkspaceRun, WorkspaceRunStatus } from '@/types/workspace-run';
import type { UserInputRequest } from '@/types/workspace-run';
import type { BridgeJobRef } from '@/types/workspace-run';
import type { WorkspaceRunCheckpoint } from '@/types/workspace-run';
import type { WorkspaceRunEvent } from '@/types/workspace-run';
import { isActiveStatus, isTerminalStatus } from '@/lib/workspace-run/workspace-run-state-machine';
import type {
  WorkspaceRunRecord,
  UserInputRequestRecord,
  BridgeJobRefRecord,
  WorkspaceRunCheckpointRecord,
  WorkspaceRunEventRecord,
} from '../records/workspace-run-records';
import {
  toWorkspaceRunRecord,
  fromWorkspaceRunRecord,
  toUserInputRequestRecord,
  fromUserInputRequestRecord,
  toBridgeJobRefRecord,
  fromBridgeJobRefRecord,
  toWorkspaceRunCheckpointRecord,
  fromWorkspaceRunCheckpointRecord,
  toWorkspaceRunEventRecord,
  fromWorkspaceRunEventRecord,
} from '../mappers/workspace-run.mapper';
import { DexieRepository } from './base.repository';
import type {
  WorkspaceRunRepository,
  UserInputRequestRepository,
  BridgeJobRefRepository,
  WorkspaceRunCheckpointRepository,
  WorkspaceRunEventRepository,
} from './interfaces';

export class DexieWorkspaceRunRepository
  extends DexieRepository<WorkspaceRunRecord>
  implements WorkspaceRunRepository
{
  async get(id: string): Promise<WorkspaceRun | undefined> {
    const record = await this.table.get(id);
    return record ? fromWorkspaceRunRecord(record) : undefined;
  }

  async getAll(): Promise<WorkspaceRun[]> {
    const records = await this.table.toArray();
    return records.map(fromWorkspaceRunRecord);
  }

  async put(entity: WorkspaceRun): Promise<string> {
    return this.table.put(toWorkspaceRunRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: WorkspaceRun[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toWorkspaceRunRecord), { allKeys: true }) as Promise<string[]>;
  }

  async listByWorkspace(workspaceId: UUIDv7): Promise<WorkspaceRun[]> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    return records.map(fromWorkspaceRunRecord);
  }

  async listByStatus(status: WorkspaceRunStatus): Promise<WorkspaceRun[]> {
    const records = await this.table.where('status').equals(status).toArray();
    return records.map(fromWorkspaceRunRecord);
  }

  async listActive(workspaceId: UUIDv7): Promise<WorkspaceRun[]> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    return records.filter(r => isActiveStatus(r.status as WorkspaceRunStatus)).map(fromWorkspaceRunRecord);
  }

  async getActiveByWorkspace(workspaceId: UUIDv7): Promise<WorkspaceRun | undefined> {
    const active = await this.listActive(workspaceId);
    return active[0];
  }

  async getUnresolvedDirtyByWorkspace(workspaceId: UUIDv7): Promise<WorkspaceRun | undefined> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    const match = records.find(
      r => isTerminalStatus(r.status as WorkspaceRunStatus)
        && r.recovery.dirty
        && r.recovery.reviewRequired,
    );
    return match ? fromWorkspaceRunRecord(match) : undefined;
  }
}

export class DexieUserInputRequestRepository
  extends DexieRepository<UserInputRequestRecord>
  implements UserInputRequestRepository
{
  async get(id: string): Promise<UserInputRequest | undefined> {
    const record = await this.table.get(id);
    return record ? fromUserInputRequestRecord(record) : undefined;
  }

  async getAll(): Promise<UserInputRequest[]> {
    const records = await this.table.toArray();
    return records.map(fromUserInputRequestRecord);
  }

  async put(entity: UserInputRequest): Promise<string> {
    return this.table.put(toUserInputRequestRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: UserInputRequest[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toUserInputRequestRecord), { allKeys: true }) as Promise<string[]>;
  }

  async listByRun(runId: UUIDv7): Promise<UserInputRequest[]> {
    const records = await this.table.where('runId').equals(runId).toArray();
    return records.map(fromUserInputRequestRecord);
  }

  async listByWorkspace(workspaceId: UUIDv7): Promise<UserInputRequest[]> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    return records.map(fromUserInputRequestRecord);
  }

  async listPendingByRun(runId: UUIDv7): Promise<UserInputRequest[]> {
    const records = await this.table.where('runId').equals(runId).toArray();
    return records.filter(r => r.status === 'pending').map(fromUserInputRequestRecord);
  }
}

export class DexieBridgeJobRefRepository
  extends DexieRepository<BridgeJobRefRecord>
  implements BridgeJobRefRepository
{
  async get(id: string): Promise<BridgeJobRef | undefined> {
    const record = await this.table.get(id);
    return record ? fromBridgeJobRefRecord(record) : undefined;
  }

  async getAll(): Promise<BridgeJobRef[]> {
    const records = await this.table.toArray();
    return records.map(fromBridgeJobRefRecord);
  }

  async put(entity: BridgeJobRef): Promise<string> {
    return this.table.put(toBridgeJobRefRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: BridgeJobRef[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toBridgeJobRefRecord), { allKeys: true }) as Promise<string[]>;
  }

  async listByRun(runId: UUIDv7): Promise<BridgeJobRef[]> {
    const records = await this.table.where('runId').equals(runId).toArray();
    return records.map(fromBridgeJobRefRecord);
  }

  async listByWorkspace(workspaceId: UUIDv7): Promise<BridgeJobRef[]> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    return records.map(fromBridgeJobRefRecord);
  }

  async listActiveByRun(runId: UUIDv7): Promise<BridgeJobRef[]> {
    const records = await this.table.where('runId').equals(runId).toArray();
    return records.filter(r => r.status === 'queued' || r.status === 'running').map(fromBridgeJobRefRecord);
  }

  async getByBridgeRunId(bridgeRunId: string): Promise<BridgeJobRef | undefined> {
    const record = await this.table.where('bridgeRunId').equals(bridgeRunId).first();
    return record ? fromBridgeJobRefRecord(record) : undefined;
  }
}

export class DexieWorkspaceRunCheckpointRepository
  extends DexieRepository<WorkspaceRunCheckpointRecord>
  implements WorkspaceRunCheckpointRepository
{
  async get(id: string): Promise<WorkspaceRunCheckpoint | undefined> {
    const record = await this.table.get(id);
    return record ? fromWorkspaceRunCheckpointRecord(record) : undefined;
  }

  async getAll(): Promise<WorkspaceRunCheckpoint[]> {
    const records = await this.table.toArray();
    return records.map(fromWorkspaceRunCheckpointRecord);
  }

  async put(entity: WorkspaceRunCheckpoint): Promise<string> {
    return this.table.put(toWorkspaceRunCheckpointRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: WorkspaceRunCheckpoint[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toWorkspaceRunCheckpointRecord), { allKeys: true }) as Promise<string[]>;
  }

  async listByRun(runId: UUIDv7): Promise<WorkspaceRunCheckpoint[]> {
    const records = await this.table.where('runId').equals(runId).toArray();
    return records.map(fromWorkspaceRunCheckpointRecord);
  }

  async getLatestByRun(runId: UUIDv7): Promise<WorkspaceRunCheckpoint | undefined> {
    const records = await this.table
      .where('runId')
      .equals(runId)
      .toArray();
    if (records.length === 0) return undefined;
    records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return fromWorkspaceRunCheckpointRecord(records[0]);
  }
}

export class DexieWorkspaceRunEventRepository
  extends DexieRepository<WorkspaceRunEventRecord>
  implements WorkspaceRunEventRepository
{
  async get(id: string): Promise<WorkspaceRunEvent | undefined> {
    const record = await this.table.get(id);
    return record ? fromWorkspaceRunEventRecord(record) : undefined;
  }

  async getAll(): Promise<WorkspaceRunEvent[]> {
    const records = await this.table.toArray();
    return records.map(fromWorkspaceRunEventRecord);
  }

  async put(entity: WorkspaceRunEvent): Promise<string> {
    return this.table.put(toWorkspaceRunEventRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: WorkspaceRunEvent[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toWorkspaceRunEventRecord), { allKeys: true }) as Promise<string[]>;
  }

  async listByRun(runId: UUIDv7): Promise<WorkspaceRunEvent[]> {
    const records = await this.table.where('runId').equals(runId).toArray();
    return records.map(fromWorkspaceRunEventRecord);
  }

  async listRecentByWorkspace(workspaceId: UUIDv7, limit = 50): Promise<WorkspaceRunEvent[]> {
    const records = await this.table
      .where('workspaceId')
      .equals(workspaceId)
      .toArray();
    records.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return records.slice(0, limit).map(fromWorkspaceRunEventRecord);
  }
}
