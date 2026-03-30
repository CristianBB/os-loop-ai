import type { UUIDv7, RunCheckpoint, CheckpointPhase } from '@/types';
import { DexieRepository } from './base.repository';
import type { RunCheckpointRepository } from './interfaces';

export class DexieRunCheckpointRepository
  extends DexieRepository<RunCheckpoint>
  implements RunCheckpointRepository
{
  async getByRunId(runId: UUIDv7): Promise<RunCheckpoint[]> {
    return this.table.where('runId').equals(runId).toArray();
  }

  async getLatestByRunId(runId: UUIDv7): Promise<RunCheckpoint | undefined> {
    const checkpoints = await this.table
      .where('runId')
      .equals(runId)
      .sortBy('createdAt');
    return checkpoints.length > 0 ? checkpoints[checkpoints.length - 1] : undefined;
  }

  async getBySessionId(sessionId: UUIDv7): Promise<RunCheckpoint[]> {
    return this.table.where('sessionId').equals(sessionId).toArray();
  }

  async getByPhase(phase: CheckpointPhase): Promise<RunCheckpoint[]> {
    return this.table.where('phase').equals(phase).toArray();
  }

  async deleteByRunId(runId: UUIDv7): Promise<void> {
    await this.table.where('runId').equals(runId).delete();
  }
}
