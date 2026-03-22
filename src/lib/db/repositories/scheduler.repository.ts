import type { UUIDv7, IsoDateString, ScheduledTask, ScheduledRun, ScheduledRunStatus } from '@/types';
import { DexieRepository } from './base.repository';
import type { ScheduledTaskRepository, ScheduledRunRepository } from './interfaces';

export class DexieScheduledTaskRepository
  extends DexieRepository<ScheduledTask>
  implements ScheduledTaskRepository
{
  async getEnabled(): Promise<ScheduledTask[]> {
    return this.table.filter((t) => t.enabled === true).toArray();
  }

  async getDueBy(timestamp: IsoDateString): Promise<ScheduledTask[]> {
    return this.table.where('nextRunAt').belowOrEqual(timestamp).toArray();
  }
}

export class DexieScheduledRunRepository
  extends DexieRepository<ScheduledRun>
  implements ScheduledRunRepository
{
  async getByTaskId(taskId: UUIDv7): Promise<ScheduledRun[]> {
    return this.table.where('taskId').equals(taskId).toArray();
  }

  async getByStatus(status: ScheduledRunStatus): Promise<ScheduledRun[]> {
    return this.table.where('status').equals(status).toArray();
  }
}
